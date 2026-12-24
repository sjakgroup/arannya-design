import { UserManagementService } from '../services/user-management-service.js';

export class UserManagement {
  constructor() {
    this.currentUser = null;
    this.companyId = null;
    this.init();
  }

  async init() {
    try {
      // Get current user session
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = '/login.html';
        return;
      }
      this.currentUser = user;

      // Get user profile to get company ID
      const { data: profile } = await supabase
        .from('users')
        .select('company_id')
        .eq('auth_user_id', user.id)
        .single();

      if (!profile) {
        throw new Error('User profile not found');
      }

      this.companyId = profile.company_id;
      this.setupEventListeners();
      await this.loadUsers();
    } catch (error) {
      console.error('Initialization error:', error);
      this.showError('Failed to initialize user management');
    }
  }

  setupEventListeners() {
    // Add user button
    document.addEventListener('click', (e) => {
      if (e.target.closest('#addUserBtn')) {
        this.showUserForm();
      }
    });

    // Form submission
    const form = document.getElementById('userForm');
    if (form) {
      form.addEventListener('submit', (e) => this.handleFormSubmit(e));
    }

    // Close modal handler
    const modal = document.getElementById('userModal');
    if (modal) {
      modal.addEventListener('hidden.bs.modal', () => {
        const form = document.getElementById('userForm');
        if (form) form.reset();
      });
    }
  }

  async loadUsers() {
    try {
      console.log('Loading users for company ID:', this.companyId);
      this.showLoading(true, 'Loading users...');
      
      const { success, data: users, error } = await UserManagementService.getUsers(this.companyId);
      
      console.log('Users API response:', { success, users, error });
      
      if (!success) {
        console.error('Error loading users:', error);
        this.showError('Failed to load users: ' + (error || 'Unknown error'));
        return;
      }
      
      this.renderUsers(users);
    } catch (error) {
      console.error('Error in loadUsers:', error);
      this.showError('An error occurred while loading users: ' + error.message);
    } finally {
      this.showLoading(false);
    }
  }

  renderUsers(users) {
    const table = document.getElementById('usersTable');
    if (!table) {
      console.error('Could not find users table');
      return;
    }

    const tbody = table.querySelector('tbody');
    if (!tbody) {
      console.error('Could not find tbody in users table');
      return;
    }

    if (!users || users.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center">
            <div class="alert alert-info m-0">
              No users found. Click the "Add User" button to create a new user.
            </div>
          </td>
        </tr>
      `;
      return;
    }

    // Clear existing rows and add new ones
    tbody.innerHTML = users.map(user => this.renderUserRow(user)).join('');

    // Add event listeners to action buttons
    tbody.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', () => this.showUserForm(btn.dataset.userId));
    });

    tbody.querySelectorAll('.btn-toggle-status').forEach(btn => {
      btn.addEventListener('click', () => this.toggleUserStatus(btn));
    });
  }

  renderUserRow(user) {
    const statusClass = user.is_active ? 'success' : 'secondary';
    const statusText = user.is_active ? 'Active' : 'Inactive';
    
    return `
      <tr>
        <td>${user.first_name} ${user.last_name}</td>
        <td>${user.email}</td>
        <td>${user.phone || 'N/A'}</td>
        <td>${user.role || 'User'}</td>
        <td>
          <span class="status-badge ${user.is_active ? 'active' : 'inactive'}">
            ${statusText}
          </span>
        </td>
        <td>
          <button class="btn-icon edit-user" data-user-id="${user.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-user" data-user-id="${user.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `;
  }

  showLoading(show, message = 'Loading...') {
    const tbody = document.querySelector('#usersTable tbody');
    if (!tbody) return;

    if (show) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center">
            <div class="spinner-border text-primary" role="status">
              <span class="visually-hidden">${message}</span>
            </div>
            <p class="mt-2">${message}</p>
          </td>
        </tr>
      `;
    } else if (!show && tbody.children.length === 1 && tbody.querySelector('.spinner-border')) {
      // Only clear if showing loading state
      tbody.innerHTML = '';
    }
  }

  showError(message) {
    const tbody = document.querySelector('#usersTable tbody');
    if (!tbody) {
      console.error('Could not find users table tbody');
      return;
    }
    
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center text-danger">
          ${message}
        </td>
      </tr>
    `;
  }

  async showUserForm(userId = null) {
    try {
      const modal = new bootstrap.Modal(document.getElementById('userModal'));
      const form = document.getElementById('userForm');
      const title = form.querySelector('.modal-title');
      const passwordField = form.querySelector('#passwordField');
      
      // Load factories for the company
      const { success: factoriesSuccess, data: factories } = await UserManagementService.getFactories(this.companyId);
      if (!factoriesSuccess) throw new Error('Failed to load factories');

      if (userId) {
        // Edit mode
        title.textContent = 'Edit User';
        form.dataset.userId = userId;
        
        // Load user data
        const { data: user } = await supabase
          .from('users')
          .select('*')
          .eq('auth_user_id', userId)
          .single();
        
        if (!user) throw new Error('User not found');
        
        // Fill form
        form.elements['first_name'].value = user.first_name || '';
        form.elements['last_name'].value = user.last_name || '';
        form.elements['email'].value = user.email || '';
        form.elements['role'].value = user.role || 'user';
        
        // Hide password field for existing users
        if (passwordField) passwordField.style.display = 'none';
      } else {
        // Add mode
        title.textContent = 'Add New User';
        form.reset();
        form.dataset.userId = '';
        if (passwordField) passwordField.style.display = 'block';
      }
      
      // Update factories checkboxes
      const factoriesContainer = form.querySelector('#factoriesContainer');
      if (factoriesContainer) {
        factoriesContainer.innerHTML = this.renderFactoryCheckboxes(factories);
      }
      
      modal.show();
    } catch (error) {
      console.error('Error showing user form:', error);
      this.showError('Failed to load user form: ' + error.message);
    }
  }

  renderFactoryCheckboxes(factories) {
    if (!factories || factories.length === 0) {
      return '<div class="alert alert-info">No factories available</div>';
    }
    
    return `
      <div class="mb-3">
        <label class="form-label">Factory Access</label>
        <div class="row">
          ${factories.map(factory => `
            <div class="col-md-6 mb-2">
              <div class="form-check">
                <input class="form-check-input" type="checkbox" name="factories" value="${factory.id}" id="factory-${factory.id}">
                <label class="form-check-label" for="factory-${factory.id}">
                  ${factory.name}
                </label>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  async handleFormSubmit(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const userId = form.dataset.userId || null;
    
    const userData = {
      firstName: formData.get('first_name'),
      lastName: formData.get('last_name'),
      email: formData.get('email'),
      role: formData.get('role'),
      companyId: this.companyId,
      createdBy: this.currentUser.id,
      factories: Array.from(formData.getAll('factories')).map(id => parseInt(id))
    };

    // Only include password for new users
    if (!userId) {
      userData.password = formData.get('password');
    }

    try {
      this.showLoading(true, userId ? 'Updating user...' : 'Creating user...');
      
      let result;
      if (userId) {
        result = await UserManagementService.updateUser(userId, userData);
      } else {
        result = await UserManagementService.createUser(userData);
      }

      if (!result.success) {
        throw new Error(result.error || 'Failed to save user');
      }

      // Hide modal and refresh user list
      const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
      if (modal) modal.hide();
      
      await this.loadUsers();
      this.showSuccess(userId ? 'User updated successfully' : 'User created successfully');
    } catch (error) {
      console.error('Error saving user:', error);
      this.showError('Failed to save user: ' + error.message);
    } finally {
      this.showLoading(false);
    }
  }

  async toggleUserStatus(btn) {
    const userId = btn.dataset.userId;
    const currentStatus = btn.dataset.currentStatus === 'true';
    const newStatus = !currentStatus;

    if (!confirm(`Are you sure you want to ${newStatus ? 'activate' : 'deactivate'} this user?`)) {
      return;
    }

    try {
      this.showLoading(true, 'Updating user status...');
      
      const { error } = await supabase
        .from('users')
        .update({ is_active: newStatus })
        .eq('auth_user_id', userId);

      if (error) throw error;

      // Update button appearance
      btn.dataset.currentStatus = newStatus;
      btn.className = `status-badge ${newStatus ? 'active' : 'inactive'}`;
      btn.textContent = newStatus ? 'Active' : 'Inactive';
      
      this.showSuccess(`User ${newStatus ? 'activated' : 'deactivated'} successfully`);
    } catch (error) {
      console.error('Error toggling user status:', error);
      this.showError('Failed to update user status: ' + error.message);
    } finally {
      this.showLoading(false);
    }
  }

  showSuccess(message) {
    // Create toast element
    const toastContainer = document.querySelector('.toast-container');
    if (!toastContainer) return;

    const toastId = 'toast-' + Date.now();
    const toast = document.createElement('div');
    toast.className = 'toast align-items-center text-white bg-success border-0';
    toast.role = 'alert';
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    toast.id = toastId;
    
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          ${message}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;

    toastContainer.appendChild(toast);
    
    // Initialize and show toast
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
    
    // Remove from DOM after hiding
    toast.addEventListener('hidden.bs.toast', () => {
      toast.remove();
    });
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('usersTable')) {
    new UserManagement();
  } else {
    console.error('Could not find users table element');
  }
});
