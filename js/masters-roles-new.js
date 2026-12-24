// Import Supabase client
import { supabase } from '/js/config.js';

// Masters System Roles Management
class MastersRolesManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.initialize();
  }

  async initialize() {
    await this.loadRoles();
    await this.initializeEventListeners();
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
      
      // Get form data - NO VALIDATION
      const formData = new FormData(form);
      const roleName = formData.get('mastersRoleName').trim();
      const roleData = {
        name: roleName,
        description: formData.get('mastersRoleDescription').trim(),
        updated_at: new Date().toISOString()
      };
      
      // Only add key if it exists in loaded roles (meaning column exists)
      if (this.roles.length > 0 && this.roles[0].hasOwnProperty('key')) {
        roleData.key = `ROLE_${roleName.toUpperCase().replace(/\s+/g, '_')}`;
      }
      
      // Add is_active if checkbox exists and is checked
      const statusCheckbox = document.getElementById('mastersRoleStatus');
      if (statusCheckbox) {
        roleData.is_active = statusCheckbox.checked;
        // Also add status for backward compatibility
        roleData.status = statusCheckbox.checked;
      }
      
      // Add is_system_role if the checkbox exists
      const isSystemRoleCheckbox = document.getElementById('mastersIsSystemRole');
      if (isSystemRoleCheckbox) {
        roleData.is_system_role = isSystemRoleCheckbox.checked;
      }
      
      // Get role ID if editing
      const roleId = form.querySelector('#mastersRoleId').value;
      
      let result;
      if (roleId) {
        // Update existing role - only include fields that exist in database
        const updateData = {
          name: roleData.name,
          description: roleData.description,
          updated_at: roleData.updated_at
        };
        
        // Only add key if it exists in loaded roles
        if (this.roles.length > 0 && this.roles[0].hasOwnProperty('key')) {
          updateData.key = roleData.key;
        }
        
        // Only add is_active if it was successfully loaded (meaning column exists)
        if (this.roles.length > 0 && this.roles[0].hasOwnProperty('is_active')) {
          updateData.is_active = roleData.is_active;
          // Also add status for backward compatibility
          updateData.status = roleData.status;
        }
        
        const { data, error } = await supabase
          .from('system_roles')
          .update(updateData)
          .eq('id', roleId)
          .select();
          
        if (error) throw error;
        result = { action: 'updated', data };
      } else {
        // Create new role - only include fields that exist in database
        const insertData = {
          name: roleData.name,
          description: roleData.description,
          created_at: new Date().toISOString(),
          updated_at: roleData.updated_at
        };
        
        // Only add key if it exists in loaded roles
        if (this.roles.length > 0 && this.roles[0].hasOwnProperty('key')) {
          insertData.key = roleData.key;
        }
        
        // Only add is_active if it was successfully loaded (meaning column exists)
        if (this.roles.length > 0 && this.roles[0].hasOwnProperty('is_active')) {
          insertData.is_active = roleData.is_active;
          // Also add status for backward compatibility
          insertData.status = roleData.status;
        }
        
        const { data, error } = await supabase
          .from('system_roles')
          .insert([insertData])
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
      console.log('Supabase client:', supabase ? 'Initialized' : 'Not initialized');
      
      // Wait for Supabase to be properly initialized
      if (!supabase || typeof supabase.from !== 'function') {
        console.warn('Supabase client not properly initialized, waiting...');
        
        // Wait for up to 5 seconds for Supabase to initialize
        let attempts = 0;
        const maxAttempts = 50;
        
        while ((!supabase || typeof supabase.from !== 'function') && attempts < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 100));
          attempts++;
        }
        
        if (!supabase || typeof supabase.from !== 'function') {
          throw new Error('Supabase client failed to initialize after waiting');
        }
        
        console.log('Supabase client initialized after waiting');
      }
      
      // Add a timeout to prevent hanging
      // Try with correct columns first (is_active instead of status)
      let roles, error;
      
      const result = await supabase
        .from('system_roles')
        .select('id, name, description, created_at, updated_at, is_active')
        .order('name');
      
      roles = result.data;
      error = result.error;
      
      // If is_active column doesn't exist, try without it
      if (error && error.message && error.message.includes('column')) {
        console.warn('is_active column does not exist, trying with minimal columns...');
        const fallbackResult = await supabase
          .from('system_roles')
          .select('id, name, description, created_at, updated_at')
          .order('name');
        
        roles = fallbackResult.data;
        error = fallbackResult.error;
        
        // Add default values for missing columns
        if (roles && !error) {
          roles = roles.map(role => ({
            ...role,
            is_active: true, // Default is_active
            status: true, // For backward compatibility
            key: `ROLE_${role.name.toUpperCase().replace(/\s+/g, '_')}` // Default key
          }));
        }
      } else if (roles && !error) {
        // Add backward compatibility fields
        roles = roles.map(role => ({
          ...role,
          status: role.is_active !== false, // Map is_active to status
          key: role.key || `ROLE_${role.name.toUpperCase().replace(/\s+/g, '_')}` // Add key if missing
        }));
      }
        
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
      
      // Show empty state
      const tbody = document.getElementById('mastersRolesTableBody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center">Error loading roles. Please refresh the page.</td></tr>';
      }
    }
  }
  
  renderRoles() {
    const tbody = document.getElementById('mastersRolesTableBody');
    if (!tbody) return;
    
    if (this.roles.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center">No roles found</td></tr>';
      return;
    }
    
    tbody.innerHTML = this.roles.map(role => `
      <tr data-id="${role.id}">
        <td>${role.id}</td>
        <td>${this.escapeHtml(role.name)}</td>
        <td>${this.escapeHtml(role.key || 'N/A')}</td>
        <td>${this.escapeHtml(role.description || 'N/A')}</td>
        <td>
          <span class="badge ${role.is_active !== false ? 'bg-success' : 'bg-danger'}">
            ${role.is_active !== false ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td>${role.created_at ? new Date(role.created_at).toLocaleDateString() : 'N/A'}</td>
        <td>${role.updated_at ? new Date(role.updated_at).toLocaleDateString() : 'N/A'}</td>
        <td class="actions">
          <button class="btn-icon edit-role-btn" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-role-btn text-danger" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
    
    // Add event listeners for edit/delete buttons
    const editButtons = tbody.querySelectorAll('.edit-role-btn');
    const deleteButtons = tbody.querySelectorAll('.delete-role-btn');
    
    // Only add listeners if they don't already exist
    if (editButtons.length > 0) {
      editButtons.forEach(btn => {
        if (!btn.hasAttribute('data-listener-added')) {
          btn.addEventListener('click', (e) => this.editRole(e.target.closest('button').dataset.id));
          btn.setAttribute('data-listener-added', 'true');
        }
      });
    }
    
    if (deleteButtons.length > 0) {
      deleteButtons.forEach(btn => {
        if (!btn.hasAttribute('data-listener-added')) {
          btn.addEventListener('click', (e) => this.deleteRole(e.target.closest('button').dataset.id));
          btn.setAttribute('data-listener-added', 'true');
        }
      });
    }
  }
  
  editRole(roleId) {
    const role = this.roles.find(r => r.id == roleId);
    if (!role) return;
    
    this.currentRole = role;
    const formContainer = document.getElementById('mastersRoleFormContainer');
    const formTitle = document.getElementById('mastersRoleFormTitle');
    
    if (!formContainer || !formTitle) return;
    
    // Fill form with role data
    document.getElementById('mastersRoleId').value = role.id;
    document.getElementById('mastersRoleName').value = role.name || '';
    document.getElementById('mastersRoleDescription').value = role.description || '';
    
    // Handle status checkbox - default to true if is_active doesn't exist
    const statusCheckbox = document.getElementById('mastersRoleStatus');
    if (statusCheckbox) {
      statusCheckbox.checked = role.is_active !== false; // Default to true if undefined
    }
    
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

// Make class available globally
window.MastersRolesManager = MastersRolesManager;

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  console.log('Initializing System Roles Manager...');
  window.mastersRolesManager = new MastersRolesManager();
});
