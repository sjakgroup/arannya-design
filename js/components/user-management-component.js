import { UserService } from '../services/user-service.js';

export class UserManagementComponent {
  constructor() {
    this.currentUser = null;
    this.companyId = null;
    this.factories = [];
    this.init();
  }

  async init() {
    try {
      // Get current user session
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) throw error;
      this.currentUser = user;

      // Get user profile for company ID
      const { data: profile } = await supabase
        .from('profiles')
        .select('company_id, role')
        .eq('id', user.id)
        .single();

      if (!profile) throw new Error('User profile not found');
      this.companyId = profile.company_id;

      // Load initial data
      await Promise.all([
        this.loadFactories(),
        this.loadUsers()
      ]);

      this.setupEventListeners();
    } catch (error) {
      console.error('Initialization error:', error);
      this.showError('Failed to initialize user management');
    }
  }

  async loadFactories() {
    try {
      const { data, error } = await supabase
        .from('factories')
        .select('id, name')
        .eq('company_id', this.companyId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;
      this.factories = data || [];
      this.renderFactoryCheckboxes();
    } catch (error) {
      console.error('Error loading factories:', error);
      this.showError('Failed to load factories');
    }
  }

  async loadUsers() {
    try {
      this.showLoading(true, 'Loading users...');
      const { success, data: users, error } = await UserService.getUsers(this.companyId);
      
      if (!success) throw new Error(error);
      this.renderUsers(users);
    } catch (error) {
      console.error('Error loading users:', error);
      this.showError('Failed to load users');
    } finally {
      this.showLoading(false);
    }
  }

  renderFactoryCheckboxes() {
    const container = document.getElementById('factoriesContainer');
    if (!container) return;

    if (this.factories.length === 0) {
      container.innerHTML = '<div class="text-muted">No factories available</div>';
      return;
    }

    container.innerHTML = this.factories.map(factory => `
      <div class="form-check mb-2">
        <input class="form-check-input" type="checkbox" 
               name="factories" value="${factory.id}" id="factory-${factory.id}">
        <label class="form-check-label" for="factory-${factory.id}">
          ${factory.name}
        </label>
      </div>
    `).join('');
  }

  renderUsers(users) {
    const container = document.getElementById('usersContainer');
    if (!container) return;

    if (!users || users.length === 0) {
      container.innerHTML = `
        <div class="alert alert-info">
          No users found. Click the "Add User" button to create a new user.
        </div>`;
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
              <th>Factories</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users.map(user => `
              <tr>
                <td>${user.first_name} ${user.last_name}</td>
                <td>${user.email}</td>
                <td><span class="badge bg-primary">${user.role}</span></td>
                <td>
                  <span class="badge ${user.is_active ? 'bg-success' : 'bg-secondary'}">
                    ${user.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>
                  ${user.factories.length > 0 
                    ? user.factories.map(f => f.name).join(', ')
                    : '<span class="text-muted">No access</span>'}
                </td>
                <td>
                  <button class="btn btn-sm btn-outline-primary edit-user" 
                          data-user-id="${user.id}">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-danger delete-user" 
                          data-user-id="${user.id}"
                          ${user.id === this.currentUser.id ? 'disabled' : ''}>
                    <i class="fas fa-trash"></i>
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`;
  }

  async handleFormSubmit(event) {
    event.preventDefault();
    
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn.innerHTML;
    
    try {
      // Show loading state
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Processing...';
      
      // Get form data
      const formData = new FormData(form);
      const userData = {
        firstName: formData.get('firstName').trim(),
        lastName: formData.get('lastName').trim(),
        email: formData.get('email').trim(),
        password: formData.get('password'),
        role: formData.get('role'),
        phone: formData.get('phone')?.trim() || null,
        companyId: this.companyId,
        createdBy: this.currentUser.id,
        factories: Array.from(form.querySelectorAll('input[name="factories"]:checked')).map(cb => cb.value)
      };

      // Validate form data
      const validation = this.validateUserData(userData);
      if (!validation.isValid) {
        throw new Error(validation.errors.join('\n'));
      }

      // Create user
      const { success, data, error } = await UserService.createUser(userData);
      
      if (!success) throw new Error(error);
      
      // Show success message
      this.showNotification('User created successfully!', 'success');
      
      // Reset form and close modal
      form.reset();
      const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
      if (modal) modal.hide();
      
      // Refresh user list
      await this.loadUsers();
      
    } catch (error) {
      console.error('Error creating user:', error);
      this.showError(error.message || 'Failed to create user');
    } finally {
      // Reset button state
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }

  validateUserData(userData) {
    const errors = [];
    
    // Required fields
    const requiredFields = {
      firstName: 'First name is required',
      lastName: 'Last name is required',
      email: 'Email is required',
      password: 'Password is required',
      role: 'Role is required'
    };
    
    Object.entries(requiredFields).forEach(([field, message]) => {
      if (!userData[field]) {
        errors.push(message);
      }
    });
    
    // Email validation
    if (userData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userData.email)) {
      errors.push('Please enter a valid email address');
    }
    
    // Password validation
    if (userData.password) {
      if (userData.password.length < 8) {
        errors.push('Password must be at least 8 characters long');
      }
      if (!/[A-Z]/.test(userData.password)) {
        errors.push('Password must contain at least one uppercase letter');
      }
      if (!/[a-z]/.test(userData.password)) {
        errors.push('Password must contain at least one lowercase letter');
      }
      if (!/[0-9]/.test(userData.password)) {
        errors.push('Password must contain at least one number');
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  setupEventListeners() {
    // Add user button
    document.addEventListener('click', (e) => {
      if (e.target.closest('#addUserBtn')) {
        const modal = new bootstrap.Modal(document.getElementById('userModal'));
        modal.show();
      }
      
      // Delete user button
      if (e.target.closest('.delete-user')) {
        const userId = e.target.closest('.delete-user').dataset.userId;
        this.confirmDeleteUser(userId);
      }
      
      // Edit user button
      if (e.target.closest('.edit-user')) {
        const userId = e.target.closest('.edit-user').dataset.userId;
        this.editUser(userId);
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

  async confirmDeleteUser(userId) {
    if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }
    
    try {
      const { success, error } = await UserService.deleteUser(userId);
      
      if (!success) throw new Error(error);
      
      this.showNotification('User deleted successfully', 'success');
      await this.loadUsers();
    } catch (error) {
      console.error('Error deleting user:', error);
      this.showError(error.message || 'Failed to delete user');
    }
  }

  async editUser(userId) {
    // Implementation for editing a user
    console.log('Edit user:', userId);
    // TODO: Implement edit user functionality
  }

  showLoading(show, message = 'Loading...') {
    const loadingElement = document.getElementById('loadingIndicator');
    if (!loadingElement) return;
    
    if (show) {
      loadingElement.innerHTML = `
        <div class="d-flex justify-content-center align-items-center py-5">
          <div class="spinner-border text-primary" role="status">
            <span class="visually-hidden">${message}</span>
          </div>
          <span class="ms-2">${message}</span>
        </div>`;
      loadingElement.style.display = 'block';
    } else {
      loadingElement.style.display = 'none';
    }
  }

  showError(message) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-danger alert-dismissible fade show';
    alert.role = 'alert';
    alert.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    const container = document.querySelector('.main-content') || document.body;
    container.insertBefore(alert, container.firstChild);
    
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      const bsAlert = new bootstrap.Alert(alert);
      bsAlert.close();
    }, 5000);
  }

  showNotification(message, type = 'success') {
    const toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) return;
    
    const toastId = `toast-${Date.now()}`;
    const toast = document.createElement('div');
    toast.id = toastId;
    toast.className = `toast align-items-center text-white bg-${type} border-0`;
    toast.role = 'alert';
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          ${message}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    
    toastContainer.appendChild(toast);
    
    const bsToast = new bootstrap.Toast(toast, {
      autohide: true,
      delay: 5000
    });
    
    bsToast.show();
    
    // Remove toast from DOM after it's hidden
    toast.addEventListener('hidden.bs.toast', () => {
      toast.remove();
    });
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.userManagement = new UserManagementComponent();
});
