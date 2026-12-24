// Role Form Manager Class - Direct Supabase Connection
import { supabase, TABLES } from './config.js';

export class RoleFormManager {
    constructor() {
        this.availablePermissions = [];
        this.init();
    }

    async init() {
        console.log('Initializing Role Form Manager with direct Supabase connection...');
        await this.loadPermissions();
        this.setupFormHandlers();
    }

    async loadPermissions() {
        try {
            console.log('Loading permissions from Supabase...');
            
            // Fetch permissions directly from permissions table
            const { data: permissionsData, error } = await supabase
                .from(TABLES.PERMISSIONS)
                .select('*')
                .order('name');
            
            if (error) {
                console.error('Error fetching permissions:', error);
                // Fallback to default permissions if table doesn't exist
                this.availablePermissions = this.getDefaultPermissions();
            } else {
                this.availablePermissions = permissionsData || this.getDefaultPermissions();
            }
            
            console.log('Permissions loaded successfully:', this.availablePermissions.length);
        } catch (error) {
            console.error('Error loading permissions:', error);
            this.availablePermissions = this.getDefaultPermissions();
        }
    }

    getDefaultPermissions() {
        return [
            // Main Modules
            { id: 'dashboard', name: 'Dashboard', description: 'Access main dashboard and overview' },
            { id: 'user_management', name: 'User Management', description: 'Create, edit, and delete users' },
            { id: 'role_management', name: 'Role Management', description: 'Create, edit, and delete roles' },
            { id: 'factories', name: 'Factories', description: 'Manage factories and locations' },
            { id: 'departments', name: 'Departments', description: 'Manage departments' },
            { id: 'reports', name: 'Reports', description: 'View and generate reports' },
            { id: 'settings', name: 'System Settings', description: 'Modify system configuration' },
            
            // Masters Sub-Modules
            { id: 'master_companies', name: 'Masters - Companies', description: 'Manage company information' },
            { id: 'master_suppliers', name: 'Masters - Suppliers', description: 'Manage supplier details' },
            { id: 'master_customers', name: 'Masters - Customers', description: 'Manage customer database' },
            { id: 'master_products', name: 'Masters - Products', description: 'Manage product catalog' },
            { id: 'master_categories', name: 'Masters - Categories', description: 'Manage product categories' },
            { id: 'master_units', name: 'Masters - Units', description: 'Manage measurement units' },
            { id: 'master_taxes', name: 'Masters - Taxes', description: 'Manage tax configurations' },
            { id: 'master_banks', name: 'Masters - Banks', description: 'Manage bank details' },
            { id: 'master_accounts', name: 'Masters - Accounts', description: 'Manage financial accounts' },
            { id: 'master_designations', name: 'Masters - Designations', description: 'Manage job designations' },
            { id: 'master_shifts', name: 'Masters - Shifts', description: 'Manage work shifts' },
            { id: 'master_holidays', name: 'Masters - Holidays', description: 'Manage holiday calendar' },
            { id: 'master_leaves', name: 'Masters - Leave Types', description: 'Manage leave policies' },
            { id: 'master_grades', name: 'Masters - Grades', description: 'Manage employee grades' },
            { id: 'master_skills', name: 'Masters - Skills', description: 'Manage skills database' },
            
            // Additional System Permissions
            { id: 'audit_logs', name: 'Audit Logs', description: 'View system audit logs' },
            { id: 'data_export', name: 'Data Export', description: 'Export system data' }
        ];
    }

    setupFormHandlers() {
        const form = document.getElementById('roleForm');
        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleFormSubmit(e);
            });
        }
    }

    showForm(roleData = null) {
        console.log('Showing role form...', roleData);
        
        const modal = document.getElementById('roleModal');
        const form = document.getElementById('roleForm');
        const modalTitle = document.querySelector('#roleModal .modal-title');
        const submitBtn = form.querySelector('.submit-btn');
        
        if (!modal || !form) {
            console.error('Modal or form not found');
            return;
        }

        // Reset form
        form.reset();
        
        // Set modal title and button text based on whether we're editing
        if (roleData) {
            modalTitle.textContent = 'Edit Role';
            submitBtn.textContent = 'Update Role';
            
            // Populate form with role data
            form.querySelector('#roleName').value = roleData.name || '';
            form.querySelector('#roleDescription').value = roleData.description || '';
            form.querySelector('#roleStatus').value = roleData.status || 'active';
            
            // Store role ID for editing
            form.dataset.roleId = roleData.id;
        } else {
            modalTitle.textContent = 'Add New Role';
            submitBtn.textContent = 'Create Role';
            
            // Remove role ID if it exists
            delete form.dataset.roleId;
        }
        
        // Load permissions checkboxes
        this.renderPermissionsCheckboxes(roleData ? roleData.permissions : []);
        
        // Show modal
        modal.classList.add('show');
        document.body.classList.add('modal-open');
    }

    renderPermissionsCheckboxes(selectedPermissions = []) {
        const permissionsList = document.getElementById('permissionsList');
        if (!permissionsList) return;

        if (this.availablePermissions.length === 0) {
            permissionsList.innerHTML = `
                <div class="no-permissions">
                    <i class="fas fa-lock" style="font-size: 24px; color: #ccc; margin-bottom: 8px;"></i>
                    <p>No permissions available</p>
                </div>
            `;
            return;
        }

        // Group permissions by category
        const mainModules = this.availablePermissions.filter(p => 
            !p.id.startsWith('master_') && !['audit_logs', 'data_export'].includes(p.id)
        );
        const masterModules = this.availablePermissions.filter(p => p.id.startsWith('master_'));
        const systemModules = this.availablePermissions.filter(p => 
            ['audit_logs', 'data_export'].includes(p.id)
        );

        let html = '';

        // Main Modules Section
        if (mainModules.length > 0) {
            html += '<div style="margin-bottom: 16px;"><strong style="color: #1e293b; font-size: 14px; display: block; margin-bottom: 8px;">📱 Main Modules</strong>';
            html += mainModules.map(permission => `
                <div class="permission-item">
                    <input type="checkbox" 
                           id="perm_${permission.id}" 
                           name="permissions" 
                           value="${permission.id}"
                           ${selectedPermissions.includes(permission.id) ? 'checked' : ''}>
                    <label for="perm_${permission.id}">
                        <strong>${this.escapeHtml(permission.name)}</strong>
                        <br>
                        <small style="color: #64748b;">${this.escapeHtml(permission.description)}</small>
                    </label>
                </div>
            `).join('');
            html += '</div>';
        }

        // Masters Section
        if (masterModules.length > 0) {
            html += '<div style="margin-bottom: 16px;"><strong style="color: #1e293b; font-size: 14px; display: block; margin-bottom: 8px;">🏢 Masters (Individual Tabs)</strong>';
            html += masterModules.map(permission => `
                <div class="permission-item" style="background: #f0f9ff; border-color: #0284c7;">
                    <input type="checkbox" 
                           id="perm_${permission.id}" 
                           name="permissions" 
                           value="${permission.id}"
                           ${selectedPermissions.includes(permission.id) ? 'checked' : ''}>
                    <label for="perm_${permission.id}">
                        <strong style="color: #0c4a6e;">${this.escapeHtml(permission.name)}</strong>
                        <br>
                        <small style="color: #64748b;">${this.escapeHtml(permission.description)}</small>
                    </label>
                </div>
            `).join('');
            html += '</div>';
        }

        // System Permissions Section
        if (systemModules.length > 0) {
            html += '<div style="margin-bottom: 16px;"><strong style="color: #1e293b; font-size: 14px; display: block; margin-bottom: 8px;">⚙️ System Permissions</strong>';
            html += systemModules.map(permission => `
                <div class="permission-item" style="background: #fef3c7; border-color: #f59e0b;">
                    <input type="checkbox" 
                           id="perm_${permission.id}" 
                           name="permissions" 
                           value="${permission.id}"
                           ${selectedPermissions.includes(permission.id) ? 'checked' : ''}>
                    <label for="perm_${permission.id}">
                        <strong style="color: #92400e;">${this.escapeHtml(permission.name)}</strong>
                        <br>
                        <small style="color: #64748b;">${this.escapeHtml(permission.description)}</small>
                    </label>
                </div>
            `).join('');
            html += '</div>';
        }

        // Add select all/clear all buttons
        html += `
            <div style="margin-top: 16px; padding-top: 12px; border-top: 1px solid #e2e8f0; display: flex; gap: 8px;">
                <button type="button" onclick="this.selectAllPermissions()" style="padding: 6px 12px; border: 1px solid #d1d5db; background: #f9fafb; border-radius: 4px; font-size: 12px; cursor: pointer;">
                    Select All
                </button>
                <button type="button" onclick="this.clearAllPermissions()" style="padding: 6px 12px; border: 1px solid #d1d5db; background: #f9fafb; border-radius: 4px; font-size: 12px; cursor: pointer;">
                    Clear All
                </button>
            </div>
        `;

        permissionsList.innerHTML = html;

        // Add select all/clear all functionality
        setTimeout(() => {
            const selectAllBtn = permissionsList.querySelector('button[onclick*="selectAllPermissions"]');
            const clearAllBtn = permissionsList.querySelector('button[onclick*="clearAllPermissions"]');
            
            if (selectAllBtn) {
                selectAllBtn.onclick = () => {
                    permissionsList.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = true);
                };
            }
            
            if (clearAllBtn) {
                clearAllBtn.onclick = () => {
                    permissionsList.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
                };
            }
        }, 100);
    }

    async handleFormSubmit(event) {
        const form = event.target;
        const submitBtn = form.querySelector('.submit-btn');
        const originalText = submitBtn.textContent;
        
        try {
            // Disable submit button and show loading
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
            
            // Get form data
            const formData = new FormData(form);
            const roleData = {
                name: formData.get('roleName'),
                description: formData.get('roleDescription'),
                status: formData.get('roleStatus'),
                permissions: formData.getAll('permissions')
            };
            
            // Validate form data
            if (!this.validateRoleData(roleData)) {
                return;
            }
            
            console.log('Submitting role data:', roleData);
            
            // Check if we're editing or creating
            const roleId = form.dataset.roleId;
            if (roleId) {
                // Update existing role
                await this.updateRole(parseInt(roleId), roleData);
            } else {
                // Create new role
                await this.createRole(roleData);
            }
            
            // Close modal and refresh table
            this.closeModal();
            
            // Refresh the roles table
            if (window.roleManagement) {
                await window.roleManagement.loadRoles();
            }
            
            // Show success message
            this.showSuccess(roleId ? 'Role updated successfully' : 'Role created successfully');
            
        } catch (error) {
            console.error('Error submitting role form:', error);
            this.showError('Failed to save role. Please try again.');
        } finally {
            // Re-enable submit button
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    }

    validateRoleData(roleData) {
        const errors = [];
        
        if (!roleData.name || roleData.name.trim().length === 0) {
            errors.push('Role name is required');
        }
        
        if (roleData.name && roleData.name.length > 100) {
            errors.push('Role name must be less than 100 characters');
        }
        
        if (roleData.description && roleData.description.length > 500) {
            errors.push('Description must be less than 500 characters');
        }
        
        if (!roleData.permissions || roleData.permissions.length === 0) {
            errors.push('At least one permission must be selected');
        }
        
        if (errors.length > 0) {
            this.showError(errors.join('. '));
            return false;
        }
        
        return true;
    }

    async createRole(roleData) {
        try {
            console.log('Creating role in Supabase:', roleData);
            
            // Insert new role into system_roles table
            const { data: newRole, error: roleError } = await supabase
                .from(TABLES.SYSTEM_ROLES)
                .insert({
                    name: roleData.name,
                    description: roleData.description,
                    is_active: roleData.status === 'active',
                    created_at: new Date().toISOString()
                })
                .select()
                .single();
            
            if (roleError) {
                console.error('Error creating role:', roleError);
                throw new Error(`Failed to create role: ${roleError.message}`);
            }
            
            console.log('Role created successfully:', newRole);
            
            // Insert role permissions
            if (roleData.permissions && roleData.permissions.length > 0) {
                const permissionMappings = roleData.permissions.map(permissionId => ({
                    role_id: newRole.id,
                    permission_id: permissionId,
                    created_at: new Date().toISOString()
                }));
                
                const { error: permError } = await supabase
                    .from(TABLES.ROLE_PERMISSIONS)
                    .insert(permissionMappings);
                
                if (permError) {
                    console.error('Error creating role permissions:', permError);
                    throw new Error(`Failed to create role permissions: ${permError.message}`);
                }
            }
            
            return newRole;
        } catch (error) {
            console.error('Error in createRole:', error);
            throw error;
        }
    }

    async updateRole(roleId, roleData) {
        try {
            console.log('Updating role in Supabase:', roleId, roleData);
            
            // Update role in system_roles table
            const { data: updatedRole, error: roleError } = await supabase
                .from(TABLES.SYSTEM_ROLES)
                .update({
                    name: roleData.name,
                    description: roleData.description,
                    is_active: roleData.status === 'active',
                    updated_at: new Date().toISOString()
                })
                .eq('id', roleId)
                .select()
                .single();
            
            if (roleError) {
                console.error('Error updating role:', roleError);
                throw new Error(`Failed to update role: ${roleError.message}`);
            }
            
            console.log('Role updated successfully:', updatedRole);
            
            // Delete existing role permissions
            const { error: deleteError } = await supabase
                .from(TABLES.ROLE_PERMISSIONS)
                .delete()
                .eq('role_id', roleId);
            
            if (deleteError) {
                console.error('Error deleting existing permissions:', deleteError);
                throw new Error(`Failed to update role permissions: ${deleteError.message}`);
            }
            
            // Insert new role permissions
            if (roleData.permissions && roleData.permissions.length > 0) {
                const permissionMappings = roleData.permissions.map(permissionId => ({
                    role_id: roleId,
                    permission_id: permissionId,
                    created_at: new Date().toISOString()
                }));
                
                const { error: permError } = await supabase
                    .from(TABLES.ROLE_PERMISSIONS)
                    .insert(permissionMappings);
                
                if (permError) {
                    console.error('Error creating role permissions:', permError);
                    throw new Error(`Failed to create role permissions: ${permError.message}`);
                }
            }
            
            return updatedRole;
        } catch (error) {
            console.error('Error in updateRole:', error);
            throw error;
        }
    }

    closeModal() {
        const modal = document.getElementById('roleModal');
        if (modal) {
            modal.classList.remove('show');
            document.body.classList.remove('modal-open');
        }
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
