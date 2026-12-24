import { AdminUserService } from './admin-user-service.js';

export class AdminUserUI {
  constructor() {
    this.modal = document.getElementById('userModal');
    this.userForm = document.getElementById('userForm');
    this.usersContainer = document.getElementById('usersContainer');
    this.initialize();
  }

  async initialize() {
    this.setupEventListeners();
    await this.loadUsers();
    this.setupModal();
  }

  setupEventListeners() {
    // Add user button
    document.addEventListener('click', (e) => {
      if (e.target.closest('#addUserBtn')) {
        this.showUserModal();
      }
    });

    // Form submission
    if (this.userForm) {
      this.userForm.addEventListener('submit', (e) => this.handleFormSubmit(e));
    }
  }

  setupModal() {
    if (!this.modal) return;

    // Initialize modal if using Bootstrap
    if (typeof bootstrap !== 'undefined') {
      this.bootstrapModal = new bootstrap.Modal(this.modal);
    }

    // Reset form when modal is hidden
    this.modal.addEventListener('hidden.bs.modal', () => {
      this.userForm.reset();
      this.userForm.dataset.userId = '';
      this.userForm.querySelector('.modal-title').textContent = 'Add New User';
    });
  }

  async loadUsers() {
    if (!this.usersContainer) return;

    this.showLoading(true);
    
    try {
      const { success, users, error } = await AdminUserService.getUsersWithAccess();
      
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
    if (!this.usersContainer) return;

    if (!users || users.length === 0) {
      this.usersContainer.innerHTML = `
        <div class="alert alert-info">
          No users found. Click the "Add User" button to create a new user.
        </div>
      `;
      return;
    }

    this.usersContainer.innerHTML = `
      <div class="table-responsive">
        <table class="table table-hover align-middle">
          <thead class="table-light">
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
            ${users.map(user => this.renderUserRow(user)).join('')}
          </tbody>
        </table>
      </div>
    `;

    // Add event listeners to action buttons
    this.usersContainer.querySelectorAll('.btn-edit').forEach(btn => {
      btn.addEventListener('click', () => this.showUserModal(btn.dataset.userId));
    });

    this.usersContainer.querySelectorAll('.btn-toggle-status').forEach(btn => {
      btn.addEventListener('click', () => this.toggleUserStatus(btn));
    });
  }

  renderUserRow(user) {
    const statusClass = user.is_active ? 'success' : 'secondary';
    const statusText = user.is_active ? 'Active' : 'Inactive';
    const factories = user.factory_access?.map(f => f.name).join(', ') || 'None';
    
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
        <td>${factories}</td>
        <td>
          <button class="btn btn-sm btn-outline-primary btn-edit me-2" 
                  data-user-id="${user.id}">
            <i class="bi bi-pencil"></i> Edit
          </button>
        </td>
      </tr>
    `;
  }

  async showUserModal(userId = null) {
    if (!this.modal) return;

    try {
      const { success: factoriesSuccess, factories } = await AdminUserService.getFactoriesForDropdown();
      
      if (!factoriesSuccess) throw new Error('Failed to load factories');

      // Set up form fields
      const form = this.userForm;
      const title = form.querySelector('.modal-title');
      const passwordField = form.querySelector('#passwordField');
      
      if (userId) {
        // Edit mode
        const { success, users } = await AdminUserService.getUsersWithAccess();
        if (!success) throw new Error('Failed to load user data');
        
        const user = users.find(u => u.id === userId);
        if (!user) throw new Error('User not found');
        
        title.textContent = 'Edit User';
        form.dataset.userId = userId;
        
        // Fill form with user data
        form.elements['first_name'].value = user.first_name || '';
        form.elements['last_name'].value = user.last_name || '';
        form.elements['email'].value = user.email || '';
        form.elements['role'].value = user.role || 'user';
        
        // Hide password field for existing users
        if (passwordField) passwordField.style.display = 'none';
        
        // Check factories
        if (user.factory_access) {
          user.factory_access.forEach(factory => {
            const checkbox = form.querySelector(`input[type="checkbox"][value="${factory.id}"]`);
            if (checkbox) checkbox.checked = true;
          });
        }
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
      
      // Show modal
      if (this.bootstrapModal) {
        this.bootstrapModal.show();
      } else {
        this.modal.style.display = 'block';
      }
    } catch (error) {
      console.error('Error showing user modal:', error);
      this.showError(error.message);
    }
  }

  renderFactoryCheckboxes(factories) {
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
    const userId = form.dataset.userId;
    const isEdit = !!userId;
    
    // Get form data
    const formData = new FormData(form);
    const userData = {
      first_name: formData.get('first_name'),
      last_name: formData.get('last_name'),
      email: formData.get('email'),
      role: formData.get('role'),
      factories: Array.from(formData.getAll('factories')).map(id => parseInt(id)),
      created_by: (await supabase.auth.getUser()).data.user.id
    };
    
    // Add password only for new users
    if (!isEdit) {
      userData.password = formData.get('password');
    }
    
    try {
      this.showLoading(true, 'Saving user...');
      
      let result;
      if (isEdit) {
        result = await AdminUserService.updateUser(userId, userData);
      } else {
        result = await AdminUserService.createUserWithoutConfirmation(userData);
      }
      
      if (!result.success) throw new Error(result.error);
      
      // Refresh user list
      await this.loadUsers();
      
      // Close modal
      if (this.bootstrapModal) {
        this.bootstrapModal.hide();
      } else {
        this.modal.style.display = 'none';
      }
      
      this.showSuccess(`User ${isEdit ? 'updated' : 'created'} successfully!`);
    } catch (error) {
      console.error('Error saving user:', error);
      this.showError(error.message || 'Failed to save user');
    } finally {
      this.showLoading(false);
    }
  }

  async toggleUserStatus(button) {
    if (!button || !button.dataset.userId) return;
    
    const userId = button.dataset.userId;
    const currentStatus = button.dataset.currentStatus === 'true';
    const newStatus = !currentStatus;
    
    try {
      const { success, error } = await AdminUserService.toggleUserStatus(userId, newStatus);
      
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

  showLoading(show, message = 'Loading...') {
    // Implement loading state
    const loadingElement = document.getElementById('loadingOverlay');
    if (loadingElement) {
      loadingElement.textContent = message;
      loadingElement.style.display = show ? 'flex' : 'none';
    }
  }

  showError(message) {
    // Implement error display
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
    // Implement success message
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

// Initialize the UI when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('usersContainer')) {
    new AdminUserUI();
  }
});
