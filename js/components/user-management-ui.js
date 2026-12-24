import { UserManagementService } from '../services/user-management-service.js';

export class UserManagementUI {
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

            // Get user profile to verify admin role
            const { data: profile } = await supabase
                .from('users')
                .select('company_id, role')
                .eq('auth_user_id', user.id)
                .single();

            if (!profile || profile.role !== 'admin') {
                window.location.href = '/dashboard.html';
                return;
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
        // Add User button
        document.getElementById('addUserBtn')?.addEventListener('click', () => this.showUserForm());
        
        // User form submission
        document.getElementById('userForm')?.addEventListener('submit', (e) => this.handleFormSubmit(e));
        
        // Close modal handler
        const modal = document.getElementById('userModal');
        if (modal) {
            modal.addEventListener('hidden.bs.modal', () => {
                const form = document.getElementById('userForm');
                if (form) form.reset();
                document.getElementById('userId').value = '';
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
                </div>`;
            return;
        }

        const tableHtml = `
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
                        ${users.map(user => `
                            <tr>
                                <td>${user.first_name} ${user.last_name}</td>
                                <td>${user.email}</td>
                                <td>${user.role}</td>
                                <td>
                                    <span class="badge ${user.is_active ? 'bg-success' : 'bg-secondary'}">
                                        ${user.is_active ? 'Active' : 'Inactive'}
                                    </span>
                                    ${user.requires_password_reset ? 
                                        '<span class="badge bg-warning ms-1">Reset Required</span>' : ''}
                                </td>
                                <td>
                                    <button class="btn btn-sm btn-outline-primary edit-user" 
                                            data-user-id="${user.id}">
                                        <i class="fas fa-edit"></i>
                                    </button>
                                    <button class="btn btn-sm btn-outline-danger delete-user ms-1" 
                                            data-user-id="${user.id}">
                                        <i class="fas fa-trash"></i>
                                    </button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>`;

        container.innerHTML = tableHtml;

        // Add event listeners to action buttons
        container.querySelectorAll('.edit-user').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleEditUser(e));
        });

        container.querySelectorAll('.delete-user').forEach(btn => {
            btn.addEventListener('click', (e) => this.handleDeleteUser(e));
        });
    }

    showUserForm(user = null) {
        const modal = new bootstrap.Modal(document.getElementById('userModal'));
        const form = document.getElementById('userForm');
        
        if (user) {
            // Edit mode
            document.getElementById('userId').value = user.id;
            document.getElementById('firstName').value = user.first_name || '';
            document.getElementById('lastName').value = user.last_name || '';
            document.getElementById('email').value = user.email || '';
            document.getElementById('role').value = user.role || 'user';
            document.getElementById('isActive').checked = user.is_active !== false;
            
            // Update modal title and submit button
            document.getElementById('userModalLabel').textContent = 'Edit User';
            document.querySelector('#userForm button[type="submit"]').textContent = 'Update User';
            
            // Hide password fields for editing
            document.getElementById('passwordFields').classList.add('d-none');
        } else {
            // Add new user mode
            form.reset();
            document.getElementById('userId').value = '';
            document.getElementById('userModalLabel').textContent = 'Add New User';
            document.querySelector('#userForm button[type="submit"]').textContent = 'Add User';
            document.getElementById('passwordFields').classList.remove('d-none');
        }
        
        modal.show();
    }

    async handleFormSubmit(e) {
        e.preventDefault();
        
        const form = e.target;
        const userId = form.userId.value;
        const formData = {
            firstName: form.firstName.value.trim(),
            lastName: form.lastName.value.trim(),
            email: form.email.value.trim(),
            role: form.role.value,
            isActive: form.isActive.checked,
            companyId: this.companyId,
            createdBy: this.currentUser.id
        };

        // Add password only for new users
        if (!userId && form.password) {
            formData.password = form.password.value;
        }

        try {
            this.showLoading(true, 'Saving user...');
            
            let result;
            if (userId) {
                // Update existing user
                result = await UserManagementService.updateUser(userId, formData);
            } else {
                // Create new user
                result = await UserManagementService.createUser(formData);
            }

            if (!result.success) {
                throw new Error(result.error || 'Failed to save user');
            }

            // Close modal and refresh user list
            const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
            modal.hide();
            
            await this.loadUsers();
            this.showSuccess(`User ${userId ? 'updated' : 'created'} successfully`);
            
        } catch (error) {
            console.error('Error saving user:', error);
            this.showError(error.message || 'Failed to save user');
        } finally {
            this.showLoading(false);
        }
    }

    async handleEditUser(e) {
        const userId = e.currentTarget.dataset.userId;
        if (!userId) return;

        try {
            this.showLoading(true, 'Loading user details...');
            
            const { data: user, error } = await supabase
                .from('users')
                .select('*')
                .eq('id', userId)
                .single();

            if (error) throw error;
            
            this.showUserForm(user);
            
        } catch (error) {
            console.error('Error loading user:', error);
            this.showError('Failed to load user details');
        } finally {
            this.showLoading(false);
        }
    }

    async handleDeleteUser(e) {
        const userId = e.currentTarget.dataset.userId;
        if (!userId || !confirm('Are you sure you want to delete this user?')) {
            return;
        }

        try {
            this.showLoading(true, 'Deleting user...');
            
            const { error } = await supabase
                .from('users')
                .update({ 
                    is_active: false,
                    updated_at: new Date().toISOString()
                })
                .eq('id', userId);

            if (error) throw error;
            
            await this.loadUsers();
            this.showSuccess('User deactivated successfully');
            
        } catch (error) {
            console.error('Error deleting user:', error);
            this.showError('Failed to delete user');
        } finally {
            this.showLoading(false);
        }
    }

    showLoading(show, message = '') {
        const loadingIndicator = document.getElementById('loadingIndicator');
        if (loadingIndicator) {
            loadingIndicator.style.display = show ? 'block' : 'none';
            if (message) {
                loadingIndicator.textContent = message;
            }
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
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            alertDiv.remove();
        }, 5000);
    }

    showSuccess(message) {
        const alertDiv = document.createElement('div');
        alertDiv.className = 'alert alert-success alert-dismissible fade show';
        alertDiv.role = 'alert';
        alertDiv.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        `;
        
        const container = document.getElementById('alertsContainer') || document.body;
        container.prepend(alertDiv);
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            alertDiv.remove();
        }, 5000);
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('usersContainer')) {
        new UserManagementUI();
    }
});
