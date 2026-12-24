// Modern User Management Controller
// Note: supabase should be available globally from config.js

class UserManagementController {
    constructor() {
        this.supabase = supabase;
        this.users = [];
        this.roles = [];
        this.factories = [];
        this.selectedUser = null;
        this.isEditing = false;
        this.currentUser = null;
        this.currentCompany = null;
        this.init();
    }

    async init() {
        // Wait for authentication to be ready
        await this.waitForAuth();
        await this.getCurrentUser();
        await this.getCurrentCompany();
        this.setupEventListeners();
        await this.loadInitialData();
        this.render();
    }

    async waitForAuth() {
        // Wait up to 5 seconds for authentication to be ready
        let attempts = 0;
        const maxAttempts = 50; // 5 seconds with 100ms intervals
        
        while (attempts < maxAttempts) {
            try {
                const { data: { session }, error } = await this.supabase.auth.getSession();
                if (!error && session) {
                    return;
                }
            } catch (error) {
                // Session not ready yet, continue waiting
            }
            
            await new Promise(resolve => setTimeout(resolve, 100));
            attempts++;
        }
        
        console.log('Auth session timeout, proceeding with initialization');
    }

    async getCurrentUser() {
        try {
            // First try to get session
            const { data: { session }, error: sessionError } = await this.supabase.auth.getSession();
            
            if (sessionError || !session) {
                console.log('No active session found');
                return;
            }
            
            // Then get user
            const { data: { user }, error } = await this.supabase.auth.getUser();
            if (error) {
                console.log('Error getting user:', error.message);
                return;
            }
            
            this.currentUser = user;
            console.log('Current user loaded:', user?.id);
        } catch (error) {
            console.error('Error getting current user:', error);
        }
    }

    async getCurrentCompany() {
        if (!this.currentUser) return null;
        
        try {
            const { data: userData, error } = await this.supabase
                .from('users')
                .select('company_id, companies(*)')
                .eq('auth_user_id', this.currentUser.id)
                .single();

            if (error) throw error;
            this.currentCompany = userData.companies;
            return this.currentCompany;
        } catch (error) {
            console.error('Error getting current company:', error);
            return null;
        }
    }

    setupEventListeners() {
        // Add user button
        document.getElementById('addUserBtn')?.addEventListener('click', () => {
            this.showAddUserForm();
        });

        // Search users
        document.getElementById('searchUsers')?.addEventListener('input', (e) => {
            this.filterUsers(e.target.value);
        });

        // User form submission
        document.getElementById('userForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleUserSubmit();
        });

        // Cancel user form
        document.getElementById('cancelUserBtn')?.addEventListener('click', () => {
            this.hideUserForm();
        });

        // Factory checkboxes change
        document.addEventListener('change', (e) => {
            if (e.target.classList.contains('factory-checkbox')) {
                this.updateSelectedFactories();
            }
        });
    }

    async loadInitialData() {
        try {
            this.showLoading(true);
            
            // Check if we have authentication and company data
            if (!this.currentUser) {
                console.log('No current user, skipping data load');
                this.showLoading(false);
                return;
            }
            
            if (!this.currentCompany) {
                console.log('No current company, skipping data load');
                this.showLoading(false);
                return;
            }
            
            // Load data in parallel
            const [users, roles, factories] = await Promise.all([
                this.getUsers(),
                this.getRoles(),
                this.getFactories()
            ]);

            this.users = users || [];
            this.roles = roles || [];
            this.factories = factories || [];
            
            this.showLoading(false);
        } catch (error) {
            console.error('Error loading initial data:', error);
            // Don't show error for auth-related issues
            if (!error.message.includes('Auth') && !error.message.includes('session')) {
                this.showError('Failed to load user data');
            }
            this.showLoading(false);
        }
    }

    async getUsers() {
        if (!this.currentCompany) {
            throw new Error('No company found');
        }

        try {
            const { data, error } = await this.supabase
                .from('users')
                .select(`
                    *,
                    roles(name, permissions),
                    user_factories(
                        factories(id, factory_name, factory_code)
                    )
                `)
                .eq('company_id', this.currentCompany.id)
                .eq('is_active', true)
                .order('created_at', { ascending: false });

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error fetching users:', error);
            throw error;
        }
    }

    async getRoles() {
        try {
            const { data, error } = await this.supabase
                .from('roles')
                .select('*')
                .order('name');

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error fetching roles:', error);
            throw error;
        }
    }

    async getFactories() {
        if (!this.currentCompany) {
            throw new Error('No company found');
        }

        try {
            const { data, error } = await this.supabase
                .from('factories')
                .select('*')
                .eq('company_id', this.currentCompany.id)
                .eq('is_active', true)
                .order('factory_name');

            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error fetching factories:', error);
            throw error;
        }
    }

    render() {
        this.renderUserList();
        this.renderUserForm();
        this.updateStats();
    }

    renderUserList() {
        const container = document.getElementById('userList');
        if (!container) return;

        if (this.users.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-users"></i>
                    <h3>No users found</h3>
                    <p>Get started by adding your first user</p>
                    <button class="btn btn-primary" onclick="userManagement.showAddUserForm()">
                        <i class="fas fa-plus"></i> Add User
                    </button>
                </div>
            `;
            return;
        }

        const usersHTML = this.users.map(user => `
            <div class="user-card" data-user-id="${user.id}">
                <div class="user-avatar">
                    <i class="fas fa-user"></i>
                </div>
                <div class="user-info">
                    <h4>${user.first_name} ${user.last_name}</h4>
                    <p class="user-email">${user.email}</p>
                    <p class="user-phone">${user.phone || 'No phone'}</p>
                    <div class="user-badges">
                        <span class="role-badge ${this.getRoleClass(user.roles?.name)}">
                            ${user.roles?.name || 'No Role'}
                        </span>
                        <span class="factory-count-badge">
                            ${user.user_factories?.length || 0} factories
                        </span>
                    </div>
                </div>
                <div class="user-actions">
                    <button class="btn btn-sm btn-outline-primary" onclick="userManagement.editUser('${user.id}')">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="userManagement.deleteUser('${user.id}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');

        container.innerHTML = usersHTML;
    }

    renderUserForm() {
        const formContainer = document.getElementById('userFormContainer');
        if (!formContainer) return;

        const rolesHTML = this.roles.map(role => `
            <option value="${role.id}" ${this.selectedUser?.role_id === role.id ? 'selected' : ''}>
                ${role.name}
            </option>
        `).join('');

        const factoriesHTML = this.factories.map(factory => `
            <div class="factory-checkbox-item">
                <label class="checkbox-label">
                    <input type="checkbox" 
                           class="factory-checkbox" 
                           value="${factory.id}"
                           ${this.isFactorySelected(factory.id) ? 'checked' : ''}>
                    <span class="checkmark"></span>
                    <span class="factory-name">${factory.factory_name} (${factory.factory_code})</span>
                </label>
            </div>
        `).join('');

        formContainer.innerHTML = `
            <form id="userForm" class="user-form">
                <div class="form-header">
                    <h3>${this.isEditing ? 'Edit User' : 'Add New User'}</h3>
                    <button type="button" class="btn-close" onclick="userManagement.hideUserForm()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                
                <div class="form-grid">
                    <div class="form-group">
                        <label for="firstName">First Name *</label>
                        <input type="text" id="firstName" name="firstName" required
                               value="${this.selectedUser?.first_name || ''}">
                    </div>
                    
                    <div class="form-group">
                        <label for="lastName">Last Name *</label>
                        <input type="text" id="lastName" name="lastName" required
                               value="${this.selectedUser?.last_name || ''}">
                    </div>
                    
                    <div class="form-group">
                        <label for="email">Email *</label>
                        <input type="email" id="email" name="email" required
                               value="${this.selectedUser?.email || ''}">
                    </div>
                    
                    <div class="form-group">
                        <label for="phone">Phone</label>
                        <input type="tel" id="phone" name="phone"
                               value="${this.selectedUser?.phone || ''}">
                    </div>
                    
                    <div class="form-group">
                        <label for="role">Role *</label>
                        <select id="role" name="role" required>
                            <option value="">Select Role</option>
                            ${rolesHTML}
                        </select>
                    </div>
                    
                    ${!this.isEditing ? `
                    <div class="form-group">
                        <label for="password">Password *</label>
                        <input type="password" id="password" name="password" required
                               placeholder="Enter password">
                    </div>
                    ` : ''}
                </div>
                
                <div class="form-section">
                    <h4>Factory Access</h4>
                    <div class="factory-checkboxes">
                        ${factoriesHTML}
                    </div>
                </div>
                
                <div class="form-actions">
                    <button type="button" id="cancelUserBtn" class="btn btn-outline-secondary">
                        Cancel
                    </button>
                    <button type="submit" class="btn btn-primary">
                        ${this.isEditing ? 'Update User' : 'Create User'}
                    </button>
                </div>
            </form>
        `;
    }

    async handleUserSubmit() {
        const formData = new FormData(document.getElementById('userForm'));
        const userData = {
            firstName: formData.get('firstName'),
            lastName: formData.get('lastName'),
            email: formData.get('email'),
            phone: formData.get('phone'),
            roleId: formData.get('role'),
            factoryIds: this.getSelectedFactoryIds()
        };

        if (!this.isEditing) {
            userData.password = formData.get('password');
        }

        try {
            this.showLoading(true);
            
            if (this.isEditing) {
                await this.userService.updateUser(this.selectedUser.id, userData);
                this.showSuccess('User updated successfully');
            } else {
                await this.userService.createUser(userData);
                this.showSuccess('User created successfully');
            }

            await this.loadInitialData();
            this.hideUserForm();
            this.showLoading(false);
        } catch (error) {
            console.error('Error saving user:', error);
            this.showError(error.message || 'Failed to save user');
            this.showLoading(false);
        }
    }

    showAddUserForm() {
        this.selectedUser = null;
        this.isEditing = false;
        this.renderUserForm();
        document.getElementById('userFormContainer').style.display = 'block';
    }

    editUser(userId) {
        this.selectedUser = this.users.find(u => u.id === userId);
        this.isEditing = true;
        this.renderUserForm();
        document.getElementById('userFormContainer').style.display = 'block';
    }

    async deleteUser(userId) {
        if (!confirm('Are you sure you want to deactivate this user?')) return;

        try {
            this.showLoading(true);
            await this.userService.deactivateUser(userId);
            this.showSuccess('User deactivated successfully');
            await this.loadInitialData();
            this.showLoading(false);
        } catch (error) {
            console.error('Error deleting user:', error);
            this.showError(error.message || 'Failed to deactivate user');
            this.showLoading(false);
        }
    }

    hideUserForm() {
        document.getElementById('userFormContainer').style.display = 'none';
        this.selectedUser = null;
        this.isEditing = false;
    }

    filterUsers(searchTerm) {
        const filtered = this.users.filter(user => 
            user.first_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            user.last_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            user.email.toLowerCase().includes(searchTerm.toLowerCase())
        );
        
        this.renderFilteredUsers(filtered);
    }

    renderFilteredUsers(filteredUsers) {
        const container = document.getElementById('userList');
        if (!container) return;

        if (filteredUsers.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-search"></i>
                    <h3>No users found</h3>
                    <p>Try adjusting your search criteria</p>
                </div>
            `;
            return;
        }

        // Re-render with filtered users
        const originalUsers = this.users;
        this.users = filteredUsers;
        this.renderUserList();
        this.users = originalUsers;
    }

    updateStats() {
        const totalUsers = this.users.length;
        const activeUsers = this.users.filter(u => u.is_active).length;
        const adminUsers = this.users.filter(u => u.roles?.name === 'Admin').length;

        document.getElementById('totalUsers') && (document.getElementById('totalUsers').textContent = totalUsers);
        document.getElementById('activeUsers') && (document.getElementById('activeUsers').textContent = activeUsers);
        document.getElementById('adminUsers') && (document.getElementById('adminUsers').textContent = adminUsers);
    }

    // Helper methods
    getRoleClass(roleName) {
        const roleClasses = {
            'Super Admin': 'role-super-admin',
            'Admin': 'role-admin',
            'User': 'role-user'
        };
        return roleClasses[roleName] || 'role-default';
    }

    isFactorySelected(factoryId) {
        if (!this.selectedUser) return false;
        return this.selectedUser.user_factories?.some(uf => uf.factories.id === factoryId);
    }

    getSelectedFactoryIds() {
        const checkboxes = document.querySelectorAll('.factory-checkbox:checked');
        return Array.from(checkboxes).map(cb => cb.value);
    }

    updateSelectedFactories() {
        // This can be used for real-time updates if needed
    }

    // UI Helper methods
    showLoading(show) {
        const loader = document.getElementById('userManagementLoader');
        if (loader) loader.style.display = show ? 'block' : 'none';
    }

    showError(message) {
        // Show error notification
        console.error(message);
        alert(message); // Replace with better notification system
    }

    showSuccess(message) {
        // Show success notification
        console.log(message);
        alert(message); // Replace with better notification system
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.userManagement = new UserManagementController();
});

// Export for use in other modules
window.UserManagementController = UserManagementController;
