// User Management Module
import { supabase } from './config.js';

export class UserManagement {
  constructor() {
    this.factories = [];
    this.roles = [];
    this.initEventListeners();
    this.loadDepartments();
    this.loadUsers();
    this.loadFactories();
    this.loadRoles(); // Load roles dynamically
  }

  async loadRoles() {
    try {
      console.log('Loading roles from database...');
      const { data: roles, error } = await supabase
        .from('roles')
        .select('*')
        .order('name', { ascending: true });

      if (error) {
        console.error('Error loading roles:', error);
        this.roles = [];
        return;
      }

      this.roles = roles || [];
      console.log('Roles loaded successfully from database:', this.roles.length);
      
      // Update role dropdown in user form
      this.updateRoleDropdown();
      
    } catch (error) {
      console.error('Error in loadRoles:', error);
      this.roles = [];
    }
  }

  updateRoleDropdown() {
    const roleSelect = document.getElementById('role') || document.querySelector('select[name="role"]');
    if (!roleSelect) return;

    // Clear existing options
    roleSelect.innerHTML = '<option value="">Select Role</option>';

    // Add roles from database
    this.roles.forEach(role => {
      const option = document.createElement('option');
      option.value = role.id;
      option.textContent = role.name;
      roleSelect.appendChild(option);
    });

    console.log('Role dropdown updated with', this.roles.length, 'roles from database');
  }

  async loadDepartments() {
    try {
      const { data: departments, error } = await window.supabase
        .from('departments')
        .select('*')
        .order('name', { ascending: true });

      if (error) throw error;
      
      const departmentSelect = document.getElementById('userDepartment') || document.getElementById('department');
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
      // Don't block the user form if departments are not configured yet
      const departmentSelect = document.getElementById('userDepartment') || document.getElementById('department');
      if (departmentSelect) {
        departmentSelect.innerHTML = '<option value="">Departments not configured</option>';
      }
      this.showError('Departments not available. Please set up the departments table in Supabase.');
    }
  }

  async loadFactories() {
    console.log('Loading factories...');
    const container = document.getElementById('factoryAccessList') || document.getElementById('factoriesList');
    
    try {
      // First, get the current user's company
      const { data: { user: authUser }, error: authError } = await window.supabase.auth.getUser();
      if (authError) throw authError;
      
      const { data: currentUser, error: profileError } = await window.supabase
        .from('users')
        .select('company_id')
        .or(`email.eq.${authUser.email},auth_user_id.eq.${authUser.id}`)
        .single();
        
      if (profileError || !currentUser) throw new Error('Failed to load user profile');
      if (!currentUser.company_id) throw new Error('User is not associated with any company');
      
      // Get all active factories for the company
      const { data: factories, error } = await window.supabase
        .from('factories')
        .select('id, factory_name, name, is_active, manager_name, company_id')
        .eq('is_active', true)
        .eq('company_id', currentUser.company_id)
        .order('factory_name', { ascending: true });

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }
      
      this.factories = Array.isArray(factories) ? factories : [];
      console.log(`Loaded ${this.factories.length} active factories for company ${currentUser.company_id}`, this.factories);
      
      // Render the factories in the UI
      if (container) {
        if (this.factories.length > 0) {
          this.renderFactories();
        } else {
          container.innerHTML = '<div class="no-factories">No active factories found for your company</div>';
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
    const container = document.getElementById('factoryAccessList') || document.getElementById('factoriesList');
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
              <div style="font-weight: 500;">${factory.factory_name || factory.name || `Factory ${factory.id}`}</div>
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
      console.log('Loading all users in company...');
      
      // Get current authenticated user
      const { data: { user: authUser }, error: userError } = await window.supabase.auth.getUser();
      if (userError) {
        console.error('Auth error:', userError);
        throw userError;
      }
      
      console.log('Current auth user:', authUser);
      
      // Get current user's profile from public.users
      const { data: currentUser, error: profileError } = await window.supabase
        .from('users')
        .select('*')
        .or(`email.eq.${authUser.email},auth_user_id.eq.${authUser.id}`)
        .single();
        
      if (profileError || !currentUser) {
        console.error('Failed to load user profile:', profileError);
        throw new Error('Failed to load user profile');
      }
      
      console.log('Current user profile:', currentUser);
      
      if (!currentUser.company_id) {
        throw new Error('Current user is not associated with any company');
      }
      
      // Get all users in the company from public.users
      const { data: companyUsers, error: usersError } = await window.supabase
        .from('users')
        .select('*')
        .eq('company_id', currentUser.company_id);
        
      if (usersError) {
        console.error('Error loading company users:', usersError);
        throw usersError;
      }
      
      if (!companyUsers || companyUsers.length === 0) {
        console.log('No users found in the company');
        this.renderUsers([]);
        return;
      }
      
      console.log(`Found ${companyUsers.length} users in company ${currentUser.company_id}`, companyUsers);
      
      // Get auth data for these users
      const authUserIds = companyUsers.map(u => u.auth_user_id).filter(Boolean);
      let authUsers = [];
      
      if (authUserIds.length > 0) {
        const { data: { users }, error: authError } = await window.supabase.auth.admin.listUsers();
        if (!authError && users) {
          authUsers = users.filter(user => authUserIds.includes(user.id));
          console.log(`Found ${authUsers.length} auth users`, authUsers);
        } else {
          console.error('Error loading auth users:', authError);
        }
      }
      
      // Merge the data
      const mergedUsers = companyUsers.map(user => {
        const authData = authUsers.find(au => au.id === user.auth_user_id) || {};
        return {
          ...user,
          email: authData.email || user.email,
          last_sign_in_at: authData.last_sign_in_at,
          created_at: authData.created_at || user.created_at,
          is_active: user.is_active !== false // Default to true if not set
        };
      });
      
      console.log('Merged users data:', mergedUsers);
      this.renderUsers(mergedUsers);
      
    } catch (error) {
      console.error('Error in loadUsers:', error);
      this.showError(`Failed to load users: ${error.message}. Please check database connection and permissions.`);
      this.renderUsers([]); // Render empty state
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
        </tr>`;
    }).join('');
  }

  // Function to close the modal
  closeModal() {
    const modal = document.getElementById('userModal');
    if (modal) {
      modal.classList.remove('show');
      document.body.classList.remove('modal-open');
    }
  }

  initEventListeners() {
    // Close modal when clicking the close button or outside the modal
    document.addEventListener('click', (e) => {
      // Close button
      if (e.target.closest('.close-modal') || e.target.id === 'closeModal') {
        e.preventDefault();
        this.closeModal();
        return;
      }
      
      // Close when clicking outside the modal content
      if (e.target.classList.contains('modal')) {
        this.closeModal();
        return;
      }
      
      // Add User Button
      const addUserBtn = e.target.closest('.add-user-btn');
      if (addUserBtn) {
        e.preventDefault();
        this.showUserModal();
        return;
      }
      
      // Edit User Button
      const editBtn = e.target.closest('.edit-user');
      if (editBtn) {
        e.preventDefault();
        const userId = editBtn.dataset.userId;
        // Find the user and show in modal
        const user = this.users?.find(u => u.id === userId);
        if (user) {
          this.showUserModal(user);
        }
        return;
      }
      
      // Delete User Button
      const deleteBtn = e.target.closest('.delete-user');
      if (deleteBtn) {
        e.preventDefault();
        const userId = deleteBtn.dataset.userId;
        if (confirm('Are you sure you want to delete this user?')) {
          this.deleteUser(userId);
        }
        return;
      }
      
      // Cancel button in the form
      const cancelBtn = e.target.closest('#cancelBtn');
      if (cancelBtn) {
        e.preventDefault();
        this.closeModal();
        return;
      }
    });
    
    // Check if user has factory access
    hasFactoryAccess(user) {
        // Check if user has any factory-related permissions
        const factoryPermissions = ['factories_view', 'factories_add', 'factories_edit', 'factories_delete'];
        
        return factoryPermissions.some(perm => {
            // Check user permissions (from master menu controller or loaded permissions)
            const userPermissions = window.masterMenuController?.userPermissions || this.userPermissions || {};
            return userPermissions[perm] === true;
        });
    }

    // Handle form submission
    const userForm = document.getElementById('userForm');
    if (userForm) {
      userForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleUserSubmit(e);
      });
    }
    
    // Close modal with Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.closeModal();
      }
    });
  }

  async showUserModal(user = null) {
        console.log('Showing user modal');
        const modal = document.getElementById('userModal');
        if (!modal) {
            console.error('User modal not found');
            return;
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
      }
    } catch (error) {
      console.error('Error in showUserModal:', error);
      this.showError('Failed to open user form. Please try again.');
    }
  }

  showSuccess(message) {
    // Implement your success notification
    console.log('Success:', message);
    alert(message); // Replace with your notification system
  }

  showError(message) {
    // Implement your error notification
    console.error('Error:', message);
    alert('Error: ' + message); // Replace with your notification system
  }

  async handleUserSubmit(e) {
    const form = e.target.closest('form');
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn?.innerHTML || 'Submit';
    
    try {
      // Show loading state
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
      }

      const formData = new FormData(form);
      const userId = form.dataset.userId;
      const isEdit = !!userId;

      // Get selected factories
      const factoryCheckboxes = Array.from(form.querySelectorAll('input[name="factories"]:checked'));
      const factoryIds = factoryCheckboxes.map(cb => cb.value);

      // Prepare user data
      const userData = {
        first_name: formData.get('firstName'),
        last_name: formData.get('lastName'),
        email: formData.get('email'),
        phone: formData.get('phone'),
        job_title: formData.get('jobTitle'),
        department_id: formData.get('department'),
        role: formData.get('role'),
        is_active: formData.get('status') === 'active',
        is_admin_created: true, // Mark as admin-created user
        email_confirmed_at: new Date().toISOString() // Mark email as verified
      };

      // For new users, we need to create an auth user first
      if (!isEdit) {
        const password = formData.get('password');
        const { data: authData, error: authError } = await window.supabase.auth.admin.createUser({
          email: userData.email,
          password: password,
          email_confirm: true, // Skip email verification
          user_metadata: {
            first_name: userData.first_name,
            last_name: userData.last_name,
            job_title: userData.job_title,
            role: userData.role
          }
        });

        if (authError) throw authError;
        
        // Use the auth user ID for our database record
        userId = authData.user.id;
        userData.id = userId;
      }

      // Save user data to your users table
      const { data: user, error: userError } = isEdit
        ? await window.supabase
            .from('users')
            .update(userData)
            .eq('id', userId)
            .select()
        : await window.supabase
            .from('users')
            .insert([userData])
            .select();

      if (userError) throw userError;

      // Update factory access
      if (factoryIds.length > 0) {
        // First, remove all existing factory access
        const { error: deleteError } = await window.supabase
          .from('user_factories')
          .delete()
          .eq('user_id', userId);

        if (deleteError) throw deleteError;

        // Then add the new factory access
        const userFactories = factoryIds.map(factoryId => ({
          user_id: userId,
          factory_id: factoryId
        }));

        const { error: insertError } = await window.supabase
          .from('user_factories')
          .insert(userFactories);

        if (insertError) throw insertError;
      }

      this.showSuccess(`User ${isEdit ? 'updated' : 'created'} successfully`);
      this.loadUsers(); // Refresh the users list
      this.closeModal();
      
    } catch (error) {
      console.error('Error saving user:', error);
      this.showError(error.message || 'Failed to save user');
    } finally {
      // Reset button state
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    }
  }

  closeModal() {
    const modal = document.getElementById('userModal');
    if (modal) {
      modal.classList.remove('show');
      document.body.classList.remove('modal-open');
    }
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.userManagement = new UserManagement();
});
