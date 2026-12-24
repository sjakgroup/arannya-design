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
      this.showLoading(true, 'Loading users...');
      const { success, data: users, error } = await UserManagementService.getUsers(this.companyId);
      
      if (!success) throw new Error(error);
      
      this.renderUsers(users);
    } catch (error) {
      console.error('Error loading users:', error);
      this.showError('Failed to load users');
    } finally {
      this.showLoading(false);
    }
  }

  renderUsers(users) {
    const container = document.getElementById('usersContainer');
    if (!container) return;

    if (!users || users.length === 0) {
      container.innerHTML = `
        <div class="alert alert-info">
          No users found. Click the "Add User" button to create a new user.
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-responsive">
        <table class="table table-hover">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users.map(user => this.renderUserRow(user)).join('')}
          </tbody>
        </table>
      </div>
    `;

    // Add event listeners to action buttons
    container.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', () => this.showUserForm(btn.dataset.userId));
    });

    container.querySelectorAll('.btn-toggle-status').forEach(btn => {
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
        <td>
          <span class="badge bg-${user.role === 'admin' ? 'primary' : 'info'}">
            ${user.role}
          </span>
        </td>
        <td>
          <span class="badge bg-${statusClass} btn-toggle-status" 
                style="cursor: pointer;" 
                data-user-id="${user.id}" 
                data-current-status="${user.is_active}">
            ${statusText}
          </span>
        </td>
        <td>
          <button class="btn btn-sm btn-outline-primary btn-edit me-2" 
                  data-user-id="${user.id}">
            <i class="bi bi-pencil"></i> Edit
          </button>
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
      this.showError(error.message || 'Failed to load user form');
    }
  }

  renderFactoryCheckboxes(factories) {
    if (!factories || factories.length === 0) {
      return '<div class="text-muted">No factories available</div>';
    }
    
    return `
      <div class="mb-3">
        <label class="form-label">Factory Access</label>
        <div class="row g-2">
          ${factories.map(factory => `
            <div class="col-md-6">
              <div class="form-check">
                <input class="form-check-input" type="checkbox" 
                       name="factories" value="${factory.id}" 
                       id="factory_${factory.id}">
                <label class="form-check-label" for="factory_${factory.id}">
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
    const submitBtn = form.querySelector('button[type="submit"]');
    const errorDiv = form.querySelector('.form-errors');
    
    try {
      // Disable submit button
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Saving...';
      
      // Clear previous errors
      if (errorDiv) errorDiv.textContent = '';
      
      // Get form data
      const formData = new FormData(form);
      const userData = {
        firstName: formData.get('first_name'),
        lastName: formData.get('last_name'),
        email: formData.get('email'),
        password: formData.get('password'),
        role: formData.get('role') || 'user',
        companyId: this.companyId,
        createdBy: this.currentUser.id,
        factories: Array.from(formData.getAll('factories')).map(id => parseInt(id))
      };
      
      // Client-side validation
      if (!userData.email || !userData.firstName || !userData.lastName) {
        throw new Error('Please fill in all required fields');
      }
      
      if (!form.dataset.userId && !userData.password) {
        throw new Error('Password is required for new users');
      }
      
      if (userData.password && userData.password.length < 6) {
        throw new Error('Password must be at least 6 characters');
      }
      
      // Call the appropriate service method
      let result;
      if (form.dataset.userId) {
        // Update existing user
        const { password, ...updateData } = userData;
        result = await UserManagementService.updateUser(form.dataset.userId, updateData);
      } else {
        // Create new user
        result = await UserManagementService.createUser(userData);
      }
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to save user');
      }
      
      // Refresh user list
      await this.loadUsers();
      
      // Close modal
      const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
      if (modal) modal.hide();
      
      this.showSuccess(`User ${form.dataset.userId ? 'updated' : 'created'} successfully!`);
    } catch (error) {
      console.error('Form submission error:', error);
      if (errorDiv) {
        errorDiv.textContent = error.message || 'An error occurred. Please try again.';
        errorDiv.classList.remove('d-none');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = form.dataset.userId ? 'Update User' : 'Create User';
    }
  }

  async toggleUserStatus(button) {
    if (!button || !button.dataset.userId) return;
    
    const userId = button.dataset.userId;
    const currentStatus = button.dataset.currentStatus === 'true';
    const newStatus = !currentStatus;
    
    try {
      const { success, error } = await UserManagementService.toggleUserStatus(userId, newStatus);
      
      if (!success) throw new Error(error);
      
      // Update UI
      button.classList.remove(`bg-${currentStatus ? 'success' : 'secondary'}`);
      button.classList.add(`bg-${newStatus ? 'success' : 'secondary'}`);
      button.textContent = newStatus ? 'Active' : 'Inactive';
      button.dataset.currentStatus = newStatus;
      
      this.showSuccess(`User ${newStatus ? 'activated' : 'deactivated'} successfully`);
    } catch (error) {
      console.error('Error toggling user status:', error);
      this.showError('Failed to update user status');
    }
  }

  // Utility methods
  showLoading(show, message = 'Loading...') {
    const loadingElement = document.getElementById('loadingOverlay');
    if (loadingElement) {
      loadingElement.textContent = message;
      loadingElement.style.display = show ? 'flex' : 'none';
    }
  }

  showError(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger alert-dismissible fade show';
    alertDiv.role = 'alert';
    alertDiv.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    const container = document.getElementById('alertsContainer') || document.body;
    container.prepend(alertDiv);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      alertDiv.remove();
    }, 5000);
  }

  showSuccess(message) {
    const toast = document.createElement('div');
    toast.className = 'toast align-items-center text-white bg-success border-0';
    toast.role = 'alert';
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          <i class="bi bi-check-circle me-2"></i>${message}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    
    const toastContainer = document.getElementById('toastContainer') || document.body;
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
  if (document.getElementById('usersContainer')) {
    new UserManagement();
  }
});
