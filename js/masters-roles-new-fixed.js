// Import Supabase client
import { supabase } from './config.js';

// Masters System Roles Management
class MastersRolesManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.initialize();
  }

  async initialize() {
    await this.initializeEventListeners();
    await this.loadRoles();
  }

  async initializeEventListeners() {
    console.log('Initializing event listeners for System Roles...');
    
    // Add Role Button
    const addRoleBtn = document.getElementById('mastersAddRoleBtn');
    if (addRoleBtn) {
      addRoleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.showAddForm();
      });
    }
    
    // Form Submission
    const form = document.getElementById('mastersRoleForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await this.handleFormSubmit(e);
      });
    }
    
    // Close and Cancel Buttons
    const closeBtn = document.getElementById('closeMastersRoleForm');
    const cancelBtn = document.getElementById('mastersCancelRoleForm');
    
    if (closeBtn) closeBtn.addEventListener('click', () => this.hideForm());
    if (cancelBtn) cancelBtn.addEventListener('click', () => this.hideForm());
    
    console.log('Event listeners initialized');
  }

  showAddForm() {
    this.currentRole = null;
    const formContainer = document.getElementById('mastersRoleFormContainer');
    const formTitle = document.getElementById('mastersRoleFormTitle');
    
    if (!formContainer || !formTitle) {
      console.error('Form elements not found');
      return;
    }
    
    formTitle.textContent = 'Add New Role';
    document.getElementById('mastersRoleForm').reset();
    document.getElementById('mastersRoleId').value = '';
    document.getElementById('mastersRoleStatus').checked = true;
    
    // Show form with animation
    formContainer.style.display = 'block';
    setTimeout(() => formContainer.style.opacity = '1', 10);
    
    // Focus on first input
    const firstInput = formContainer.querySelector('input, textarea, select');
    if (firstInput) firstInput.focus();
  }

  hideForm() {
    const formContainer = document.getElementById('mastersRoleFormContainer');
    if (formContainer) {
      formContainer.style.opacity = '0';
      setTimeout(() => formContainer.style.display = 'none', 300);
    }
  }

  async handleFormSubmit(e) {
    e.preventDefault();
    
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerHTML;
    
    try {
      // Show loading state
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Saving...';
      
      // Get form data
      const formData = new FormData(form);
      const roleData = {
        name: formData.get('mastersRoleName').trim(),
        key: formData.get('mastersRoleKey').trim().toUpperCase(),
        description: formData.get('mastersRoleDescription').trim(),
        status: document.getElementById('mastersRoleStatus').checked,
        updated_at: new Date().toISOString()
      };
      
      // Validate
      if (!roleData.name || !roleData.key) {
        throw new Error('Please fill in all required fields');
      }
      
      // Ensure key has ROLE_ prefix
      if (!roleData.key.startsWith('ROLE_')) {
        roleData.key = `ROLE_${roleData.key}`;
      }
      
      // Save to Supabase
      const id = document.getElementById('mastersRoleId').value;
      let result;
      
      if (id) {
        // Update existing role
        const { data, error } = await supabase
          .from('system_roles')
          .update(roleData)
          .eq('id', id)
          .select();
          
        if (error) throw error;
        result = { action: 'updated', data };
      } else {
        // Create new role
        roleData.created_at = new Date().toISOString();
        const { data, error } = await supabase
          .from('system_roles')
          .insert([roleData])
          .select();
          
        if (error) throw error;
        result = { action: 'created', data };
      }
      
      // Show success message
      this.showNotification(`Role ${result.action} successfully!`, 'success');
      
      // Reset form and hide it
      form.reset();
      this.hideForm();
      
      // Refresh roles list
      await this.loadRoles();
      
    } catch (error) {
      console.error('Error saving role:', error);
      this.showNotification(error.message || 'Failed to save role', 'error');
    } finally {
      // Reset button state
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }
  
  async loadRoles() {
    try {
      console.log('Loading system roles from Supabase...');
      
      const { data: roles, error } = await supabase
        .from('system_roles')
        .select('*')
        .order('name');
        
      if (error) throw error;
      
      this.roles = roles || [];
      console.log(`Successfully loaded ${this.roles.length} roles`);
      this.renderRoles();
      
    } catch (error) {
      console.error('Error loading roles:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      this.showNotification('Failed to load roles: ' + (error.message || 'Unknown error'), 'error');
    }
  }
  
  renderRoles() {
    const tbody = document.getElementById('rolesTableBody');
    console.log('Rendering roles. Table body element:', tbody);
    
    if (!tbody) {
      console.error('Table body with ID "rolesTableBody" not found');
      return;
    }
    
    if (this.roles.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center">No roles found</td></tr>';
      return;
    }
    
    tbody.innerHTML = this.roles.map(role => {
      const createdAt = role.created_at ? new Date(role.created_at).toLocaleString() : 'N/A';
      const updatedAt = role.updated_at ? new Date(role.updated_at).toLocaleString() : 'N/A';
      
      return `
      <tr data-id="${role.id}">
        <td>${role.id}</td>
        <td>${this.escapeHtml(role.name)}</td>
        <td><code>${this.escapeHtml(role.key)}</code></td>
        <td>${this.escapeHtml(role.description || 'N/A')}</td>
        <td>
          <span class="badge ${role.status ? 'bg-success' : 'bg-secondary'}">
            ${role.status ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td>${createdAt}</td>
        <td>${updatedAt}</td>
        <td class="text-nowrap">
          <button class="btn btn-sm btn-outline-primary edit-role me-1" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i> Edit
          </button>
          <button class="btn btn-sm btn-outline-danger delete-role" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `;
    }).join('');

    // Add event listeners for edit/delete buttons
    tbody.querySelectorAll('.edit-role').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const roleId = e.currentTarget.dataset.id;
        this.editRole(roleId);
      });
    });

    tbody.querySelectorAll('.delete-role').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const roleId = e.currentTarget.dataset.id;
        this.confirmDelete(roleId);
      });
    });
  }
  
  async editRole(id) {
    const role = this.roles.find(r => r.id == id);
    if (!role) return;
    
    this.currentRole = role;
    const formContainer = document.getElementById('mastersRoleFormContainer');
    const formTitle = document.getElementById('mastersRoleFormTitle');
    
    if (!formContainer || !formTitle) return;
    
    // Fill form with role data
    document.getElementById('mastersRoleId').value = role.id;
    document.getElementById('mastersRoleName').value = role.name || '';
    document.getElementById('mastersRoleKey').value = role.key || '';
    document.getElementById('mastersRoleDescription').value = role.description || '';
    document.getElementById('mastersRoleStatus').checked = role.status !== false;
    
    // Update UI
    formTitle.textContent = 'Edit Role';
    formContainer.style.display = 'block';
    setTimeout(() => formContainer.style.opacity = '1', 10);
    
    // Scroll to form
    formContainer.scrollIntoView({ behavior: 'smooth' });
  }
  
  async confirmDelete(id) {
    if (!confirm('Are you sure you want to delete this role?')) return;
    
    try {
      const { error } = await supabase
        .from('system_roles')
        .delete()
        .eq('id', id);
        
      if (error) throw error;
      
      this.showNotification('Role deleted successfully', 'success');
      await this.loadRoles();
      
    } catch (error) {
      console.error('Error deleting role:', error);
      this.showNotification('Failed to delete role', 'error');
    }
  }
  
  showNotification(message, type = 'info') {
    // You can implement a proper notification system here
    alert(`${type.toUpperCase()}: ${message}`);
  }
  
  escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe.toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  console.log('Initializing System Roles Manager...');
  window.mastersRolesManager = new MastersRolesManager();
});
