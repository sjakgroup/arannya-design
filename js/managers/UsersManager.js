import { BaseFactoryAwareManager } from './BaseFactoryAwareManager.js';
import { supabase } from '../config.js';

export class UsersManager extends BaseFactoryAwareManager {
  constructor() {
    super('users');
    this.initializeEventListeners();
  }

  initializeEventListeners() {
    // Add user form submission
    const addUserForm = document.getElementById('addUserForm');
    if (addUserForm) {
      addUserForm.addEventListener('submit', (e) => this.handleAddUser(e));
    }

    // Edit/delete user click handlers
    document.addEventListener('click', (e) => {
      if (e.target.closest('.edit-user')) {
        this.handleEditUser(e);
      } else if (e.target.closest('.delete-user')) {
        this.handleDeleteUser(e);
      } else if (e.target.closest('.reset-password')) {
        this.handleResetPassword(e);
      }
    });
  }

  async handleAddUser(e) {
    e.preventDefault();
    
    if (!this.factoryId) {
      this.showToast('Please select a factory first', 'error');
      return;
    }

    const formData = new FormData(e.target);
    const userData = {
      first_name: formData.get('first_name'),
      last_name: formData.get('last_name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      role: formData.get('role'),
      factory_id: this.factoryId,
      is_active: formData.get('is_active') === 'on',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    // Handle password if provided
    const password = formData.get('password');
    if (password) {
      userData.password = password;
    }

    try {
      const { data, error } = await supabase
        .from('users')
        .insert([userData])
        .select();

      if (error) throw error;

      this.showToast('User added successfully');
      this.loadItems();
      e.target.reset();
      
      // Close modal if using one
      const modal = bootstrap.Modal.getInstance(document.getElementById('addUserModal'));
      if (modal) modal.hide();
    } catch (error) {
      console.error('Error adding user:', error);
      this.showToast(`Error adding user: ${error.message}`, 'error');
    }
  }

  async handleEditUser(e) {
    const userId = e.target.closest('.edit-user')?.dataset?.id;
    if (!userId) return;

    try {
      const { data: user, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;
      
      // Store the current role for comparison
      const currentRole = user.role || 'No Role';
      
      // Populate form with user data
      const form = document.getElementById('editUserForm');
      if (form) {
        form.elements['id'].value = user.id;
        form.elements['first_name'].value = user.first_name || '';
        form.elements['last_name'].value = user.last_name || '';
        form.elements['email'].value = user.email || '';
        form.elements['phone'].value = user.phone || '';
        form.elements['role'].value = user.role || '';
        form.elements['is_active'].checked = user.is_active !== false;
        
        // Add change handler for role field
        const roleSelect = form.elements['role'];
        if (roleSelect) {
          // Store current role as data attribute
          roleSelect.dataset.originalRole = currentRole;
          
          // Add change event listener for role field
          roleSelect.removeEventListener('change', this.handleRoleChange);
          roleChangeHandler = (e) => this.handleRoleChange(e, user);
          roleSelect.addEventListener('change', roleChangeHandler);
        }
        
        // Show the edit modal
        const modal = new bootstrap.Modal(document.getElementById('editUserModal'));
        modal.show();
      }
    } catch (error) {
      console.error('Error editing user:', error);
      this.showToast('Error loading user details', 'error');
    }
  }

  async handleDeleteUser(e) {
    const userId = e.target.closest('.delete-user')?.dataset?.id;
    if (!userId || !confirm('Are you sure you want to delete this user?')) return;

    try {
      const { error } = await supabase
        .from('users')
        .delete()
        .eq('id', userId);

      if (error) throw error;

      this.showToast('User deleted successfully');
      this.loadItems();
    } catch (error) {
      console.error('Error deleting user:', error);
      this.showToast(`Error deleting user: ${error.message}`, 'error');
    }
  }

  async handleResetPassword(e) {
    const userId = e.target.closest('.reset-password')?.dataset?.id;
    if (!userId) return;

    const newPassword = prompt('Enter new password:');
    if (!newPassword) return;

    try {
      const { error } = await supabase.auth.admin.updateUserById(userId, {
        password: newPassword
      });

      if (error) throw error;
      this.showToast('Password reset successfully');
    } catch (error) {
      console.error('Error resetting password:', error);
      this.showToast(`Error resetting password: ${error.message}`, 'error');
    }
  }

  // Handle role change with confirmation
  async handleRoleChange(e, user) {
    const roleSelect = e.target;
    const newRoleId = roleSelect.value;
    const oldRoleId = roleSelect.dataset.originalRole || 'No Role';
    
    // Get role names for display
    const { data: roles } = await supabase
      .from('system_roles')
      .select('id, name');
      
    const oldRole = roles?.find(r => r.id === oldRoleId)?.name || oldRoleId;
    const newRole = roles?.find(r => r.id === newRoleId)?.name || newRoleId;
    
    // Show confirmation dialog
    const confirmed = confirm(`Are you sure you want to change ${user.first_name}'s role from "${oldRole}" to "${newRole}"?`);
    
    if (!confirmed) {
      // Revert the select to its original value
      roleSelect.value = oldRoleId;
      return;
    }
    
    // Update the original role for next change
    roleSelect.dataset.originalRole = newRoleId;
    
    // Show loading state
    const originalHTML = roleSelect.nextElementSibling?.innerHTML;
    if (roleSelect.nextElementSibling) {
      roleSelect.nextElementSibling.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>';
    }
    
    try {
      // Update the role in the database
      const { error } = await supabase
        .from('users')
        .update({ role: newRoleId })
        .eq('id', user.id);
        
      if (error) throw error;
      
      this.showToast('Role updated successfully');
    } catch (error) {
      console.error('Error updating role:', error);
      this.showToast(`Error updating role: ${error.message}`, 'error');
      // Revert the select on error
      roleSelect.value = oldRoleId;
    } finally {
      // Restore the original HTML
      if (roleSelect.nextElementSibling) {
        roleSelect.nextElementSibling.innerHTML = originalHTML || '';
      }
    }
  }
  
  renderItems() {
    const container = document.getElementById('usersTableBody');
    if (!container) return;

    if (this.items.length === 0) {
      container.innerHTML = `
        <tr>
          <td colspan="6" class="text-center">
            No users found for the selected factory.
          </td>
        </tr>`;
      return;
    }

    container.innerHTML = this.items.map(user => `
      <tr>
        <td>
          <div class="d-flex align-items-center">
            <div class="avatar me-2">${(user.first_name?.[0] || 'U').toUpperCase()}</div>
            <div>
              <div class="fw-bold">${user.first_name || ''} ${user.last_name || ''}</div>
              <div class="text-muted small">${user.email || 'No email'}</div>
            </div>
          </div>
        </td>
        <td>${user.role || 'No role'}</td>
        <td>${user.phone || 'N/A'}</td>
        <td>
          <span class="badge ${user.is_active !== false ? 'bg-success' : 'bg-secondary'}">
            ${user.is_active !== false ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary edit-user" data-id="${user.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger delete-user" data-id="${user.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
          <button class="btn btn-sm btn-outline-warning reset-password" data-id="${user.id}" title="Reset Password">
            <i class="fas fa-key"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('usersTableBody')) {
    new UsersManager();
  }
});
