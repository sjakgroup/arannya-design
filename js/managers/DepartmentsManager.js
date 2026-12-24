import { BaseFactoryAwareManager } from './BaseFactoryAwareManager.js';
import { supabase } from '../config.js';

/**
 * Manages departments for the selected factory
 */
export class DepartmentsManager extends BaseFactoryAwareManager {
  constructor() {
    super('departments', { orderBy: 'name', ascending: true });
  }

  /**
   * Override loadItems to handle both factory-specific and global departments
   */
  async loadItems() {
    try {
      this.log('Loading departments...');
      
      // Load both factory-specific and global departments
      let query = supabase
        .from(this.tableName)
        .select('*')
        .order(this.orderBy, { ascending: this.ascending });

      // If factory is selected, load both factory departments and global departments
      if (this.factoryId) {
        query = query.or(`factory_id.eq.${this.factoryId},factory_id.is.null`);
      } else {
        // If no factory selected, only load global departments
        query = query.is('factory_id', null);
      }

      const { data, error } = await query;
      
      if (error) throw error;
      
      this.items = data || [];
      this.log(`Loaded ${this.items.length} departments`);
      this.renderItems();
      
      return this.items;
    } catch (error) {
      this.log('Error loading departments:', error);
      this.items = [];
      this.renderItems();
      throw error;
    }
  }

  /**
   * Render departments in the masters table
   */
  renderItems() {
    const tableBody = document.getElementById('mastersDepartmentsTableBody');
    if (!tableBody) {
      console.warn('mastersDepartmentsTableBody not found');
      return;
    }

    if (this.items.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center">
            <div class="text-muted py-4">
              <i class="fas fa-building fa-2x mb-2"></i>
              <p>No departments found</p>
              <small>Click "Add Department" to create your first department</small>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = this.items.map(department => `
      <tr>
        <td>${department.code || ''}</td>
        <td>${department.name || ''}</td>
        <td>${department.description || ''}</td>
        <td class="text-center">
          <span class="badge ${department.is_active ? 'bg-success' : 'bg-secondary'}">
            ${department.is_active ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="text-center">
          <div class="btn-group btn-group-sm" role="group">
            <button type="button" class="btn btn-outline-primary btn-sm" onclick="editDepartment('${department.id}')">
              <i class="fas fa-edit"></i>
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" onclick="deleteDepartment('${department.id}')">
              <i class="fas fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  /**
   * Set up event listeners for department operations
   */
  setupEventListeners() {
    super.setupEventListeners();
    
    // Add department form submission
    const addDepartmentForm = document.getElementById('addDepartmentForm');
    if (addDepartmentForm && !addDepartmentForm.dataset.initialized) {
      addDepartmentForm.dataset.initialized = 'true';
      addDepartmentForm.addEventListener('submit', (e) => this.handleAddDepartment(e));
    }

    // Edit department modal save
    const editDepartmentForm = document.getElementById('editDepartmentForm');
    if (editDepartmentForm && !editDepartmentForm.dataset.initialized) {
      editDepartmentForm.dataset.initialized = 'true';
      editDepartmentForm.addEventListener('submit', (e) => this.handleUpdateDepartment(e));
    }

    // Handle department actions
    document.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.edit-department');
      const deleteBtn = e.target.closest('.delete-department');
      
      if (editBtn) {
        e.preventDefault();
        this.showEditModal(editBtn.dataset.id);
      } else if (deleteBtn) {
        e.preventDefault();
        this.handleDeleteDepartment(deleteBtn.dataset.id);
      }
    });
  }

  /**
   * Handle department creation
   * @param {Event} e - Form submit event
   */
  async handleAddDepartment(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    
    try {
      // Show loading state
      const submitBtn = form.querySelector('button[type="submit"]');
      const originalBtnText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Saving...';
      
      // Prepare department data
      const departmentData = {
        name: formData.get('name').trim(),
        code: formData.get('code').trim(),
        description: formData.get('description')?.trim() || null,
        manager_id: formData.get('manager_id') || null,
        is_active: formData.get('is_active') === 'on',
        notes: formData.get('notes')?.trim() || null
      };
      
      // Validate required fields
      if (!departmentData.name) {
        throw new Error('Department name is required');
      }
      
      // Create the department
      await this.createItem(departmentData);
      
      // Reset form and close modal
      form.reset();
      const modal = bootstrap.Modal.getInstance(form.closest('.modal'));
      if (modal) modal.hide();
      
    } catch (error) {
      this.showError(error.message || 'Failed to add department');
    } finally {
      // Reset button state
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Add Department';
      }
    }
  }

  /**
   * Show the edit department modal with pre-filled data
   * @param {string} departmentId - The ID of the department to edit
   */
  async showEditModal(departmentId) {
    try {
      // Show loading state
      const modal = new bootstrap.Modal(document.getElementById('editDepartmentModal'));
      const modalElement = document.getElementById('editDepartmentModal');
      
      // Set loading state
      const modalBody = modalElement.querySelector('.modal-body');
      const originalContent = modalBody.innerHTML;
      modalBody.innerHTML = `
        <div class="text-center my-5">
          <div class="spinner-border text-primary" role="status">
            <span class="visually-hidden">Loading...</span>
          </div>
          <p class="mt-2">Loading department details...</p>
        </div>
      `;
      
      modal.show();
      
      // Find the department in the local items first
      let department = this.items.find(d => d.id === departmentId);
      
      // If not found locally, try to fetch it
      if (!department) {
        const { data, error } = await supabase
          .from('departments')
          .select('*')
          .eq('id', departmentId)
          .single();
          
        if (error) throw error;
        department = data;
      }
      
      if (!department) {
        throw new Error('Department not found');
      }
      
      // Populate the edit form
      const form = document.getElementById('editDepartmentForm');
      if (form) {
        form.elements['id'].value = department.id;
        form.elements['name'].value = department.name || '';
        form.elements['code'].value = department.code || '';
        form.elements['description'].value = department.description || '';
        form.elements['manager_id'].value = department.manager_id || '';
        form.elements['is_active'].checked = department.is_active !== false;
        form.elements['notes'].value = department.notes || '';
        
        // Restore the form to the modal body
        modalBody.innerHTML = originalContent;
      }
      
    } catch (error) {
      this.showError(error.message || 'Failed to load department details');
      const modal = bootstrap.Modal.getInstance(document.getElementById('editDepartmentModal'));
      if (modal) modal.hide();
    }
  }
  
  editDepartment(id) {
    // This assumes you have an edit form with the same fields as the add form
    const form = document.getElementById('editDepartmentForm');
    if (form) {
      form.elements['id'].value = department.id;
      form.elements['name'].value = department.name || '';
      form.elements['code'].value = department.code || '';
      
      // Show the edit modal
      const modal = new bootstrap.Modal(document.getElementById('editDepartmentModal'));
      modal.show();
    }
  }

  /**
   * Handle department deletion
   * @param {string} departmentId - The ID of the department to delete
   */
  async handleDeleteDepartment(departmentId) {
    if (!confirm('Are you sure you want to delete this department? This action cannot be undone.')) {
      return;
    }
    
    try {
      // Show loading state
      const deleteButton = document.querySelector(`.delete-department[data-id="${departmentId}"]`);
      if (deleteButton) {
        const originalHtml = deleteButton.innerHTML;
        deleteButton.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>';
        deleteButton.disabled = true;
        
        // Delete the department
        await this.deleteItem(departmentId);
        
        // Reset button state
        deleteButton.innerHTML = originalHtml;
        deleteButton.disabled = false;
      } else {
        // Fallback if button not found
        await this.deleteItem(departmentId);
      }
    } catch (error) {
      this.showError(error.message || 'Failed to delete department');
    }
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Only initialize if we're on a departments page
  if (document.getElementById('departmentsContainer') || document.getElementById('mastersDepartmentsTableBody')) {
    const manager = new DepartmentsManager();
    
    // Expose manager to window for debugging
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') {
      window.departmentsManager = manager;
    }
  }
});

// Export for ES modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DepartmentsManager };
}
