// Import required modules
import { supabase } from './config.js';
import { showLoading, showNotification } from './utils.js';

// Factory Management Class
export class FactoryManager {
  constructor() {
    this.factories = [];
    this.managers = [];
    this.currentUser = null;
    this.currentCompany = null;
    this.init();
  }

  // Initialize the factory manager
  async init() {
    try {
      // Get current user
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        window.location.href = '/login.html';
        return;
      }
      this.currentUser = user;

      // Get user's company
      const { data: userData, error: userDataError } = await supabase
        .from('users')
        .select('company_id, role')
        .eq('auth_user_id', user.id)
        .single();

      if (userDataError || !userData) {
        showNotification('User company not found', 'error');
        return;
      }
      
      this.currentCompany = userData.company_id;
      this.isAdmin = userData.role === 'admin';

      // Load initial data
      await Promise.all([
        this.loadManagers(),
        this.loadFactories()
      ]);

      // Setup event listeners
      this.setupEventListeners();
    } catch (error) {
      console.error('Initialization error:', error);
      showNotification('Failed to initialize factory manager', 'error');
    }
  }

  // Load all factories for the current company
  async loadFactories() {
    try {
      showLoading(true);
      
      const { data: factories, error } = await supabase
        .from('factories')
        .select(`
          *,
          users!factories_created_by_fkey(first_name, last_name)
        `)
        .eq('company_id', this.currentCompany)
        .order('name');

      if (error) throw error;

      this.factories = factories || [];
      this.renderFactories();
      return this.factories;
    } catch (error) {
      console.error('Error loading factories:', error);
      showNotification('Failed to load factories', 'error');
      throw error;
    } finally {
      showLoading(false);
    }
  }

  // Load all managers for the current company
  async loadManagers() {
    try {
      const { data: managers, error } = await supabase
        .from('users')
        .select('id, first_name, last_name, email, role')
        .eq('company_id', this.currentCompany)
        .in('role', ['admin', 'manager'])
        .order('first_name');

      if (error) throw error;

      this.managers = managers || [];
      this.populateManagerDropdown();
      return this.managers;
    } catch (error) {
      console.error('Error loading managers:', error);
      showNotification('Failed to load managers', 'error');
      throw error;
    }
  }

  // Create or update a factory
  async saveFactory(factoryData) {
    try {
      showLoading(true);
      
      const factoryToSave = {
        ...factoryData,
        company_id: this.currentCompany,
        updated_by: this.currentUser.id,
        updated_at: new Date().toISOString()
      };

      let savedFactory;

      if (factoryData.id) {
        // Update existing factory
        const { data, error } = await supabase
          .from('factories')
          .update(factoryToSave)
          .eq('id', factoryData.id)
          .select()
          .single();

        if (error) throw error;
        savedFactory = data;

        // Update local state
        const index = this.factories.findIndex(f => f.id === factoryData.id);
        if (index !== -1) {
          this.factories[index] = { ...savedFactory };
        }
      } else {
        // Create new factory
        const { data, error } = await supabase
          .from('factories')
          .insert([{
            ...factoryToSave,
            created_by: this.currentUser.id,
            created_at: new Date().toISOString()
          }])
          .select()
          .single();

        if (error) throw error;
        savedFactory = data;
        this.factories.push(savedFactory);
      }

      this.renderFactories();
      showNotification('Factory saved successfully!', 'success');
      this.resetForm();
      $('#factoryModal').modal('hide');
      return savedFactory;
    } catch (error) {
      console.error('Error saving factory:', error);
      showNotification(`Failed to save factory: ${error.message}`, 'error');
      throw error;
    } finally {
      showLoading(false);
    }
  }

  // Delete a factory
  async deleteFactory(factoryId) {
    try {
      showLoading(true);
      
      const { error } = await supabase
        .from('factories')
        .delete()
        .eq('id', factoryId)
        .eq('company_id', this.currentCompany);

      if (error) throw error;

      // Update local state
      this.factories = this.factories.filter(f => f.id !== factoryId);
      this.renderFactories();
      showNotification('Factory deleted successfully', 'success');
      $('#deleteModal').modal('hide');
    } catch (error) {
      console.error('Error deleting factory:', error);
      showNotification('Failed to delete factory', 'error');
      throw error;
    } finally {
      showLoading(false);
    }
  }

  // Render factories table
  renderFactories() {
    const tbody = document.getElementById('factoriesTableBody');
    if (!tbody) return;

    if (this.factories.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4">
            <p class="text-muted mb-0">No factories found. Click the "Add Factory" button to create one.</p>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = this.factories.map(factory => `
      <tr>
        <td>
          <div class="d-flex align-items-center">
            <i class="fas fa-industry me-2 text-primary"></i>
            <div>
              <h6 class="mb-0">${escapeHtml(factory.name)}</h6>
              <small class="text-muted">${factory.code || 'No code'}</small>
            </div>
          </div>
        </td>
        <td>${factory.city ? escapeHtml(`${factory.city}, ${factory.state || ''}`) : '-'}</td>
        <td>${factory.manager_name || 'Not assigned'}</td>
        <td>
          <span class="badge ${factory.status === 'active' ? 'bg-success' : factory.status === 'inactive' ? 'bg-secondary' : 'bg-warning'}">
            ${factory.status ? factory.status.charAt(0).toUpperCase() + factory.status.slice(1) : 'Unknown'}
          </span>
        </td>
        <td>${formatDate(factory.updated_at)}</td>
        <td class="table-actions">
          <button class="btn btn-sm btn-outline-primary edit-factory" data-id="${factory.id}">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger delete-factory" data-id="${factory.id}">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  // Populate manager dropdown
  populateManagerDropdown() {
    const select = document.getElementById('managerName');
    if (!select) return;

    // Clear existing options except the first one
    while (select.options.length > 1) {
      select.remove(1);
    }

    // Add managers to dropdown
    this.managers.forEach(manager => {
      const option = document.createElement('option');
      option.value = `${manager.first_name} ${manager.last_name}`;
      option.textContent = `${manager.first_name} ${manager.last_name} (${manager.role})`;
      select.appendChild(option);
    });
  }

  // Reset factory form
  resetForm() {
    const form = document.getElementById('factoryForm');
    if (form) {
      form.reset();
      form.dataset.id = '';
      document.getElementById('factoryModalLabel').textContent = 'Add New Factory';
    }
  }

  // Setup event listeners
  setupEventListeners() {
    // Add Factory button
    document.getElementById('addFactoryBtn')?.addEventListener('click', () => {
      this.resetForm();
      $('#factoryModal').modal('show');
    });

    // Save Factory form
    document.getElementById('factoryForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const form = e.target;
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalText = submitBtn.innerHTML;
      
      try {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span> Saving...';

        const formData = {
          id: form.dataset.id || null,
          name: form.querySelector('#factoryName').value,
          code: form.querySelector('#factoryCode').value,
          manager_name: form.querySelector('#managerName').value,
          contact_email: form.querySelector('#contactEmail').value,
          phone_number: form.querySelector('#phoneNumber').value,
          status: form.querySelector('#status').value,
          address: form.querySelector('#address').value,
          city: form.querySelector('#city').value,
          state: form.querySelector('#state').value,
          postal_code: form.querySelector('#postalCode').value,
          country: form.querySelector('#country').value,
          timezone: form.querySelector('#timezone').value,
          opening_date: form.querySelector('#openingDate').value,
          area: form.querySelector('#area').value ? parseInt(form.querySelector('#area').value) : null,
          notes: form.querySelector('#notes').value
        };

        await this.saveFactory(formData);
      } catch (error) {
        console.error('Form submission error:', error);
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    });

    // Edit factory button
    document.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.edit-factory');
      if (editBtn) {
        const factoryId = editBtn.dataset.id;
        this.editFactory(factoryId);
      }
    });

    // Delete factory button
    document.addEventListener('click', (e) => {
      const deleteBtn = e.target.closest('.delete-factory');
      if (deleteBtn) {
        const factoryId = deleteBtn.dataset.id;
        document.getElementById('deleteFactoryId').value = factoryId;
        $('#deleteModal').modal('show');
      }
    });

    // Confirm delete button
    document.getElementById('confirmDeleteBtn')?.addEventListener('click', async () => {
      const factoryId = document.getElementById('deleteFactoryId').value;
      if (factoryId) {
        await this.deleteFactory(factoryId);
      }
    });
  }

  // Edit factory
  async editFactory(factoryId) {
    try {
      const factory = this.factories.find(f => f.id === factoryId);
      if (!factory) throw new Error('Factory not found');

      const form = document.getElementById('factoryForm');
      if (!form) return;

      // Set form data
      form.dataset.id = factory.id;
      form.querySelector('#factoryName').value = factory.name || '';
      form.querySelector('#factoryCode').value = factory.code || '';
      form.querySelector('#managerName').value = factory.manager_name || '';
      form.querySelector('#contactEmail').value = factory.contact_email || '';
      form.querySelector('#phoneNumber').value = factory.phone_number || '';
      form.querySelector('#status').value = factory.status || 'active';
      form.querySelector('#address').value = factory.address || '';
      form.querySelector('#city').value = factory.city || '';
      form.querySelector('#state').value = factory.state || '';
      form.querySelector('#postalCode').value = factory.postal_code || '';
      form.querySelector('#country').value = factory.country || '';
      form.querySelector('#timezone').value = factory.timezone || '';
      form.querySelector('#openingDate').value = factory.opening_date ? factory.opening_date.split('T')[0] : '';
      form.querySelector('#area').value = factory.area || '';
      form.querySelector('#notes').value = factory.notes || '';

      // Update modal title
      document.getElementById('factoryModalLabel').textContent = 'Edit Factory';
      
      // Show modal
      $('#factoryModal').modal('show');
    } catch (error) {
      console.error('Error editing factory:', error);
      showNotification('Failed to load factory details', 'error');
    }
  }
}

// Helper function to escape HTML
function escapeHtml(unsafe) {
  if (typeof unsafe !== 'string') return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Helper function to format date
function formatDate(dateString) {
  if (!dateString) return '-';
  
  const options = { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  };
  
  return new Date(dateString).toLocaleDateString('en-US', options);
}

// Initialize the Factory Manager when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Only initialize on the factories page
  if (document.getElementById('factoriesTable')) {
    window.factoryManager = new FactoryManager();
  }
});
