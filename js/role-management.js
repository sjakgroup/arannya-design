// Role Management Class - Direct Supabase Connection
import { supabase, TABLES } from './config.js';

export class RoleManagement {
    constructor() {
        this.roles = [];
        this.init();
    }

    async init() {
        console.log('Initializing Role Management with direct Supabase connection...');
        await this.loadRoles();
        this.setupEventListeners();
    }

    async loadRoles() {
        try {
            console.log('Loading roles directly from Supabase...');
            
            // Fetch roles directly from system_roles table without filtering
            const { data: rolesData, error: rolesError } = await supabase
                .from(TABLES.SYSTEM_ROLES)
                .select('*')
                .order('created_at', { ascending: false });
            
            if (rolesError) {
                console.error('Error fetching roles:', rolesError);
                throw new Error(`Failed to fetch roles: ${rolesError.message}`);
            }
            
            // Filter only active roles on client side
            this.roles = (rolesData || []).filter(role => role.is_active !== false);
            console.log('Roles loaded:', this.roles.length);
            console.log('📋 Raw role data:', this.roles.map(r => ({ 
                id: r.id, 
                type: typeof r.id, 
                name: r.name, 
                is_active: r.is_active,
                permissions: r.permissions 
            })));
            
            // Fetch user role mappings to count users per role
            await this.loadUsersCount();
            
            this.renderRolesTable();
            console.log('Roles loaded successfully:', this.roles.length);
        } catch (error) {
            console.error('Error loading roles:', error);
            this.showError('Failed to load roles: ' + error.message);
        }
    }

    async loadUsersCount() {
        try {
            console.log('Loading user role counts...');
            
            // Fetch user role mappings directly
            const { data: userRoles, error: userRolesError } = await supabase
                .from(TABLES.USER_ROLES)
                .select('role_id');
            
            if (userRolesError) {
                console.error('Error fetching user roles:', userRolesError);
                this.roleUserCounts = {};
                return;
            }
            
            // Count users per role
            this.roleUserCounts = {};
            (userRoles || []).forEach(userRole => {
                const roleId = userRole.role_id;
                if (roleId) {
                    this.roleUserCounts[roleId] = (this.roleUserCounts[roleId] || 0) + 1;
                }
            });
            
            console.log('User counts per role:', this.roleUserCounts);
        } catch (error) {
            console.error('Error loading users count:', error);
            this.roleUserCounts = {};
        }
    }

    renderRolesTable() {
        const tbody = document.getElementById('rolesTableBody');
        if (!tbody) return;

        if (this.roles.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 20px;">
                        <div class="no-roles">
                            <i class="fas fa-users-cog" style="font-size: 48px; color: #ccc; margin-bottom: 16px;"></i>
                            <p style="color: #666;">No roles found. Create your first role to get started.</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = this.roles.map(role => `
            <tr>
                <td>
                    <strong>${this.escapeHtml(role.name)}</strong>
                </td>
                <td>
                    ${this.escapeHtml(role.description || 'No description')}
                </td>
                <td>
                    <div class="permissions-display">
                        ${this.formatPermissions(role.permissions || role.permission_list)}
                    </div>
                </td>
                <td>
                    <span class="user-count" style="background: #f0f9ff; color: #0369a1; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500;">
                        ${this.roleUserCounts[role.id] || 0} users
                    </span>
                </td>
                <td>
                    <span class="status-badge ${role.is_active !== false ? 'active' : 'inactive'}">
                        ${role.is_active !== false ? 'Active' : 'Inactive'}
                    </span>
                </td>
                <td>
                    ${this.formatDate(role.created_at)}
                </td>
                <td>
                    <button class="btn-icon edit-role" onclick="window.roleManagement.editRole('${role.id}')" title="Edit Role">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon delete-role" onclick="window.roleManagement.deleteRole('${role.id}')" title="Delete Role">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    async loadRolePermissions(roleId) {
        try {
            console.log('Loading permissions for role:', roleId);
            
            const { data: rolePermissions, error } = await supabase
                .from(TABLES.ROLE_PERMISSIONS)
                .select('permission_id')
                .eq('role_id', roleId);
            
            if (error) {
                console.error('Error loading role permissions:', error);
                return [];
            }
            
            const permissionIds = (rolePermissions || []).map(rp => rp.permission_id);
            console.log('Role permissions loaded:', permissionIds);
            
            // Update checkboxes
            permissionIds.forEach(permId => {
                const checkbox = document.getElementById(`perm_${permId}`);
                if (checkbox) {
                    checkbox.checked = true;
                }
            });
            
            return permissionIds;
        } catch (error) {
            console.error('Error loading role permissions:', error);
            return [];
        }
    }

    setupEventListeners() {
        // Add any global event listeners here
    }

    editRole(roleId) {
        console.log('🔍 Looking for role with ID:', roleId, 'Type:', typeof roleId);
        console.log('📋 Available roles:', this.roles.map(r => ({ id: r.id, type: typeof r.id, name: r.name })));
        
        const role = this.roles.find(r => r.id === roleId || r.id == roleId);
        if (!role) {
            console.error('❌ Role not found:', roleId);
            console.error('🔍 Available role IDs:', this.roles.map(r => r.id));
            return;
        }

        console.log('✅ Found role to edit:', role);
        
        // Populate form with role data
        const form = document.getElementById('roleForm');
        if (form) {
            form.querySelector('#roleName').value = role.name;
            form.querySelector('#roleDescription').value = role.description || '';
            form.querySelector('#roleStatus').value = role.is_active ? 'active' : 'inactive';
            
            // Update modal title
            const modalTitle = document.querySelector('#roleModal .modal-title');
            if (modalTitle) {
                modalTitle.textContent = 'Edit Role';
            }
            
            // Update submit button text
            const submitBtn = form.querySelector('.submit-btn');
            if (submitBtn) {
                submitBtn.textContent = 'Update Role';
            }
            
            // Store current role ID for form submission
            form.dataset.roleId = roleId;
            
            // Load current permissions for this role
            await this.loadRolePermissions(roleId);
            
            // Show modal
            const modal = document.getElementById('roleModal');
            if (modal) {
                modal.classList.add('show');
                document.body.classList.add('modal-open');
            }
        }
    }

    async deleteRole(roleId) {
        const role = this.roles.find(r => r.id === roleId);
        if (!role) {
            console.error('Role not found:', roleId);
            return;
        }

        // Check if role has users
        const userCount = this.roleUserCounts[roleId] || 0;
        if (userCount > 0) {
            alert(`Cannot delete role "${role.name}" because it is assigned to ${userCount} user(s). Please reassign or remove users from this role first.`);
            return;
        }

        if (confirm(`Are you sure you want to delete the role "${role.name}"? This action cannot be undone.`)) {
            try {
                console.log('Deleting role:', role);
                
                // Delete role permissions first
                const { error: permDeleteError } = await supabase
                    .from(TABLES.ROLE_PERMISSIONS)
                    .delete()
                    .eq('role_id', roleId);
                
                if (permDeleteError) {
                    console.error('Error deleting role permissions:', permDeleteError);
                    throw new Error(`Failed to delete role permissions: ${permDeleteError.message}`);
                }
                
                // Delete role from system_roles table
                const { error: roleDeleteError } = await supabase
                    .from(TABLES.SYSTEM_ROLES)
                    .delete()
                    .eq('id', roleId);
                
                if (roleDeleteError) {
                    console.error('Error deleting role:', roleDeleteError);
                    throw new Error(`Failed to delete role: ${roleDeleteError.message}`);
                }
                
                // Remove role from array
                this.roles = this.roles.filter(r => r.id !== roleId);
                
                // Re-render table
                this.renderRolesTable();
                
                // Show success message
                this.showSuccess(`Role "${role.name}" deleted successfully`);
                
            } catch (error) {
                console.error('Error deleting role:', error);
                this.showError('Failed to delete role: ' + error.message);
            }
        }
    }

    formatPermissions(permissions) {
        if (!permissions) return '<span style="color: #999;">No permissions</span>';
        
        try {
            let perms = [];
            
            // Handle different permission formats
            if (typeof permissions === 'string') {
                if (permissions.startsWith('@{')) {
                    // Parse PowerShell-like object format
                    const cleanPerms = permissions.replace('@{', '').replace('}', '');
                    const pairs = cleanPerms.split('; ');
                    perms = pairs.map(pair => pair.split('=')[0]).filter(p => p && p !== 'users' && p !== 'reports' && p !== 'factories');
                } else {
                    // JSON string
                    perms = JSON.parse(permissions);
                    if (Array.isArray(perms)) {
                        perms = perms;
                    } else if (typeof perms === 'object') {
                        perms = Object.keys(perms);
                    }
                }
            } else if (Array.isArray(permissions)) {
                perms = permissions;
            } else if (typeof permissions === 'object') {
                perms = Object.keys(permissions);
            }
            
            // Filter out system keys and format
            const displayPerms = perms.filter(perm => 
                perm && 
                perm !== 'users' && 
                perm !== 'reports' && 
                perm !== 'factories' &&
                !perm.includes('System.Object')
            ).slice(0, 3); // Show max 3 permissions
            
            if (displayPerms.length === 0) {
                return '<span style="color: #999;">No permissions</span>';
            }
            
            return displayPerms.map(perm => `
                <span class="permission-tag" style="display: inline-block; background: #e3f2fd; color: #1976d2; padding: 2px 8px; border-radius: 12px; font-size: 11px; margin: 2px;">
                    ${this.formatPermission(perm)}
                </span>
            `).join('');
            
        } catch (error) {
            console.error('Error parsing permissions:', error);
            return '<span style="color: #999;">Invalid permissions</span>';
        }
    }

    formatPermission(permission) {
        // Convert snake_case to readable format
        return permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    }

    formatDate(dateString) {
        if (!dateString) return 'N/A';
        
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showSuccess(message) {
        // Simple success notification - replace with your preferred notification system
        const notification = document.createElement('div');
        notification.className = 'notification success';
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #4CAF50;
            color: white;
            padding: 16px 24px;
            border-radius: 4px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            z-index: 10000;
            max-width: 300px;
        `;
        notification.innerHTML = `
            <i class="fas fa-check-circle" style="margin-right: 8px;"></i>
            ${message}
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }

    showError(message) {
        // Simple error notification - replace with your preferred notification system
        const notification = document.createElement('div');
        notification.className = 'notification error';
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #f44336;
            color: white;
            padding: 16px 24px;
            border-radius: 4px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            z-index: 10000;
            max-width: 300px;
        `;
        notification.innerHTML = `
            <i class="fas fa-exclamation-circle" style="margin-right: 8px;"></i>
            ${message}
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }
}
