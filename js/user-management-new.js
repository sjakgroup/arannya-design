// User Management Module
export class UserManagement {
  constructor() {
    this.factories = [];
    this.initEventListeners();
    this.loadDepartments();
    this.loadUsers();
    this.loadFactories();
  }

  async loadDepartments() {
    try {
      const { data: departments, error } = await window.supabase
        .from('departments')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      
      const departmentSelect = document.getElementById('department');
      if (departmentSelect) {
        departmentSelect.innerHTML = '<option value="">Select Department</option>';
        departments.forEach(dept => {
          const option = document.createElement('option');
          option.value = dept.id;
          option.textContent = dept.name;
          departmentSelect.appendChild(option);
        });
      }
    } catch (error) {
      console.error('Error loading departments:', error);
      this.showError('Failed to load departments');
    }
  }

  async loadFactories() {
    console.log('Loading factories...');
    const container = document.getElementById('factoriesList');
    
    try {
      const { data: factories, error } = await window.supabase
        .from('factories')
        .select('id, name, is_active, manager_name')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      
      this.factories = Array.isArray(factories) ? factories : [];
      console.log(`Loaded ${this.factories.length} active factories`);
      
      // Render the factories in the UI
      if (container) {
        if (this.factories.length > 0) {
          this.renderFactories();
        } else {
          container.innerHTML = '<div class="no-factories">No active factories found</div>';
        }
      }
      
      return this.factories;
    } catch (error) {
      console.error('Error loading factories:', error);
      if (container) {
        container.innerHTML = `
          <div class="error-message">
            <i class="fas fa-exclamation-triangle"></i>
            <span>Failed to load factories. Please try again later.</span>
          </div>`;
      }
      return [];
    }
  }

  renderFactories() {
    const container = document.getElementById('factoriesList');
    if (!container) {
      console.error('Factories container not found');
      return;
    }

    if (!this.factories || this.factories.length === 0) {
      container.innerHTML = `
        <div class="no-factories" style="padding: 15px; text-align: center; color: #64748b; font-style: italic;">
          No active factories found. Please add factories in the settings first.
        </div>`;
      return;
    }

    container.innerHTML = `
      <div style="max-height: 200px; overflow-y: auto; padding-right: 8px;">
        ${this.factories.map(factory => `
          <div class="factory-item" style="display: flex; align-items: center; padding: 10px; margin-bottom: 8px; background: white; border-radius: 6px; border: 1px solid #e2e8f0; transition: all 0.2s;">
            <input type="checkbox" 
                  id="factory_${factory.id}" 
                  name="factories" 
                  value="${factory.id}"
                  class="factory-checkbox"
                  style="margin-right: 10px; width: 18px; height: 18px; cursor: pointer;">
            <label for="factory_${factory.id}" style="margin: 0; cursor: pointer; flex: 1; font-size: 14px; color: #334155;">
              <div style="font-weight: 500;">${factory.name}</div>
              ${factory.manager_name ? `
                <div style="font-size: 12px; color: #64748b; margin-top: 2px;">
                  <i class="fas fa-user-tie" style="margin-right: 4px;"></i>${factory.manager_name}
                </div>
              ` : ''}
            </label>
          </div>
        `).join('')}
      </div>
      <style>
        .factory-item:hover {
          border-color: #94a3b8;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .factory-checkbox:checked + label {
          color: #2563eb;
        }
      </style>
    `;
  }

  async loadUsers() {
    try {
      console.log('Loading users with factory access...');
      const { data: users, error } = await window.supabase
        .from('users')
        .select(`
          *,
          department:departments(name),
          user_factories!inner(
            factory_id,
            factory:factories(id, name)
          )
        `);

      if (error) {
        console.error('Error loading users:', error);
        throw error;
      }
      
      console.log(`Loaded ${users.length} users with factory access`);
      this.renderUsers(users);
    } catch (error) {
      console.error('Error loading users:', error);
      this.showError('Failed to load users');
    }
  }

  renderUsers(users) {
    const tbody = document.querySelector('#usersTable tbody');
    if (!tbody) {
      console.error('Users table body not found');
      return;
    }

    tbody.innerHTML = users.map(user => {
      const factoryCount = user.user_factories?.length || 0;
      const factoryNames = user.user_factories
        ?.map(uf => uf.factory?.name || 'Unknown')
        .filter(Boolean)
        .join(', ');
      
      const factoryText = factoryCount > 0 
        ? `<span title="${factoryNames}">${factoryCount} ${factoryCount === 1 ? 'factory' : 'factories'}</span>`
        : 'No access';
      
      return `
        <tr>
          <td>${user.first_name} ${user.last_name}</td>
          <td>${user.email}</td>
          <td>${user.phone || 'N/A'}</td>
          <td>${user.role}</td>
          <td class="factory-access">${factoryText}</td>
          <td><span class="status-badge ${user.is_active ? 'active' : 'inactive'}">
            ${user.is_active ? 'Active' : 'Inactive'}
          </span></td>
          <td class="actions">
            <button class="btn-icon edit-user" data-user-id="${user.id}">
              <i class="fas fa-edit"></i>
            </button>
            <button class="btn-icon delete-user" data-user-id="${user.id}">
              <i class="fas fa-trash"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  initEventListeners() {
    // Edit user button
    document.addEventListener('click', async (e) => {
      if (e.target.closest('.edit-user')) {
        const userId = e.target.closest('.edit-user').dataset.userId;
        const user = await this.getUserById(userId);
        if (user) {
          this.showUserModal(user);
        }
      }
      
      // Delete user button
      if (e.target.closest('.delete-user')) {
        if (confirm('Are you sure you want to delete this user?')) {
          const userId = e.target.closest('.delete-user').dataset.userId;
          await this.deleteUser(userId);
        }
      }
      
      // Form submission
      if (e.target.closest('#userForm')) {
        e.preventDefault();
        this.handleUserSubmit(e);
      }
    });
  }

  async showUserModal(user = null) {
    const modal = document.getElementById('userModal');
    if (!modal) {
      console.error('User modal not found');
      return;
    }

    // Show loading state for factories
    const factoriesList = document.getElementById('factoriesList');
    if (factoriesList) {
      factoriesList.innerHTML = `
        <div class="loading-factories" style="padding: 20px; text-align: center; color: #64748b;">
          <i class="fas fa-spinner fa-spin" style="margin-right: 8px;"></i> Loading factories...
        </div>`;
    }

    try {
      // Ensure factories are loaded
      if (!this.factories || this.factories.length === 0) {
        await this.loadFactories();
      }

      const form = modal.querySelector('form');
      if (!form) {
        console.error('Form not found in modal');
        return;
      }

      if (user) {
        // Populate form for editing
        form.dataset.userId = user.id;
        form.querySelector('#firstName').value = user.first_name || '';
        form.querySelector('#lastName').value = user.last_name || '';
        form.querySelector('#email').value = user.email || '';
        form.querySelector('#phone').value = user.phone || '';
        form.querySelector('#jobTitle').value = user.job_title || '';
        form.querySelector('#department').value = user.department_id || '';
        form.querySelector('#role').value = user.role || '';
        
        // Set status radio button
        const statusInput = form.querySelector(`input[name="status"][value="${user.is_active ? 'active' : 'inactive'}"]`);
        if (statusInput) statusInput.checked = true;
        
        // Load user's factory access
        if (user.id) {
          try {
            console.log(`Loading factory access for user ${user.id}`);
            const { data: userFactories, error } = await window.supabase
              .from('user_factories')
              .select('factory_id')
              .eq('user_id', user.id);
              
            if (error) throw error;
            
            console.log(`User has access to ${userFactories?.length || 0} factories`);
            
            // Reset all checkboxes first
            const checkboxes = form.querySelectorAll('input[name="factories"]');
            checkboxes.forEach(checkbox => {
              checkbox.checked = false;
            });
            
            // Check the ones the user has access to
            if (userFactories && userFactories.length > 0) {
              const factoryIds = userFactories.map(uf => uf.factory_id);
              console.log('Factory IDs user has access to:', factoryIds);
              
              checkboxes.forEach(checkbox => {
                if (factoryIds.includes(checkbox.value)) {
                  checkbox.checked = true;
                  console.log(`Checked factory ${checkbox.value}`);
                }
              });
            }
          } catch (error) {
            console.error('Error loading user factories:', error);
            this.showError('Failed to load factory access. Please try again.');
          }
        }
        
        modal.querySelector('.modal-title').textContent = 'Edit User';
        const submitBtn = modal.querySelector('.submit-btn');
        if (submitBtn) submitBtn.textContent = 'Update User';
      } else {
        // Reset form for new user
        form.reset();
        form.removeAttribute('data-user-id');
        
        // Reset factory checkboxes for new user
        const checkboxes = form.querySelectorAll('input[name="factories"]');
        checkboxes.forEach(checkbox => {
          checkbox.checked = false;
        });
        
        // Set default status to active for new users
        const activeStatus = form.querySelector('input[name="status"][value="active"]');
        if (activeStatus) activeStatus.checked = true;
        
        modal.querySelector('.modal-title').textContent = 'Add New User';
        const submitBtn = modal.querySelector('.submit-btn');
        if (submitBtn) submitBtn.textContent = 'Create User';
      }

      // Show modal
      modal.classList.add('show');
      document.body.classList.add('modal-open');
      
    } catch (error) {
      console.error('Error in showUserModal:', error);
      this.showError('Failed to load user form. Please try again.');
    }
  }

  async handleUserSubmit(e) {
    e.preventDefault();
    
    const form = e.target.closest('form');
    if (!form) {
      console.error('Form not found');
      return;
    }

    const userId = form.dataset.userId;
    const formData = new FormData(form);

    const submitBtn = form.querySelector('.submit-btn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    }

    // Get all form values
    const userData = {
      first_name: formData.get('firstName'),
      last_name: formData.get('lastName'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      job_title: formData.get('jobTitle'),
      department_id: formData.get('department'),
      role: formData.get('role'),
      is_active: formData.get('status') === 'active'
    };

    // Get selected factory IDs
    const selectedFactories = Array.from(form.querySelectorAll('input[name="factories"]:checked'))
      .map(checkbox => checkbox.value);

    try {
      let result;
      
      // Start a transaction
      const { error: beginError } = await window.supabase.rpc('begin');
      if (beginError) throw beginError;
      
      try {
        if (userId) {
          // Update existing user
          const { data, error } = await window.supabase
            .from('users')
            .update(userData)
            .eq('id', userId)
            .select();
            
          if (error) throw error;
          result = data?.[0];
        } else {
          // Create new user
          const { data, error } = await window.supabase
            .from('users')
            .insert([userData])
            .select();
            
          if (error) throw error;
          result = data?.[0];
        }
        
        if (!result) throw new Error('Failed to save user: No data returned');
        
        // Update factory access
        // First, remove all existing factory associations
        const { error: deleteError } = await window.supabase
          .from('user_factories')
          .delete()
          .eq('user_id', result.id);
          
        if (deleteError) throw deleteError;
        
        // Then add the new ones if any
        if (selectedFactories.length > 0) {
          const factoryInserts = selectedFactories.map(factoryId => ({
            user_id: result.id,
            factory_id: factoryId
          }));
          
          const { error: insertError } = await window.supabase
            .from('user_factories')
            .insert(factoryInserts);
            
          if (insertError) throw insertError;
        }
        
        // Commit the transaction
        const { error: commitError } = await window.supabase.rpc('commit');
        if (commitError) throw commitError;
        
        // Show success message and reload users
        this.showSuccess(`User ${userId ? 'updated' : 'created'} successfully`);
        this.loadUsers();
        this.closeModal('userModal');
        
      } catch (error) {
        // Rollback on error
        await window.supabase.rpc('rollback');
        throw error;
      }
      
    } catch (error) {
      console.error('Error saving user:', error);
      this.showError(`Failed to ${userId ? 'update' : 'create'} user: ${error.message || 'Unknown error'}`);
    } finally {
      // Re-enable submit button
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = userId ? 'Update User' : 'Create User';
      }
    }
  }

  async getUserById(userId) {
    try {
      const { data: user, error } = await window.supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();
        
      if (error) throw error;
      return user;
    } catch (error) {
      console.error('Error getting user:', error);
      this.showError('Failed to load user data');
      return null;
    }
  }

  async deleteUser(userId) {
    try {
      // Start a transaction
      const { error: beginError } = await window.supabase.rpc('begin');
      if (beginError) throw beginError;
      
      try {
        // First delete user's factory associations
        const { error: deleteFactoriesError } = await window.supabase
          .from('user_factories')
          .delete()
          .eq('user_id', userId);
          
        if (deleteFactoriesError) throw deleteFactoriesError;
        
        // Then delete the user
        const { error: deleteUserError } = await window.supabase
          .from('users')
          .delete()
          .eq('id', userId);
          
        if (deleteUserError) throw deleteUserError;
        
        // Commit the transaction
        const { error: commitError } = await window.supabase.rpc('commit');
        if (commitError) throw commitError;
        
        // Reload users
        this.showSuccess('User deleted successfully');
        this.loadUsers();
        
      } catch (error) {
        // Rollback on error
        await window.supabase.rpc('rollback');
        throw error;
      }
      
    } catch (error) {
      console.error('Error deleting user:', error);
      this.showError('Failed to delete user');
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('show');
      document.body.classList.remove('modal-open');
    }
  }

  showSuccess(message) {
    // Implement your success notification
    console.log('Success:', message);
    // You can replace this with a toast notification or alert
    alert(message);
  }

  showError(message) {
    // Implement your error notification
    console.error('Error:', message);
    // You can replace this with a toast notification or alert
    alert('Error: ' + message);
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.userManagement = new UserManagement();
});
