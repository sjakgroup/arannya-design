// Dashboard Integration with Dynamic Role Management
// This file replaces hardcoded role checks with dynamic role loading

// =============================================
// IMPORTS
// =============================================
import { supabase, ensureSupabaseInitialized } from './config.js';

// =============================================
// HELPER FUNCTIONS
// =============================================

// Get current user
function getCurrentUser() {
    const userData = localStorage.getItem('user');
    return userData ? JSON.parse(userData) : null;
}

// Check if user is admin (dynamic role checking)
async function isAdmin(user) {
    if (!user) return false;
    
    try {
        // Import role service for dynamic role checking
        const { roleService } = await import('./services/roleService.js');
        
        // Check if user has admin role
        const hasAdminRole = await roleService.hasRole(user.id, 'ROLE_ADMIN');
        const hasSuperAdminRole = await roleService.hasRole(user.id, 'ROLE_SUPER_ADMIN');
        
        return hasAdminRole || hasSuperAdminRole;
        
    } catch (error) {
        console.error('Error checking admin role:', error);
        // Fallback to legacy role checking
        return user.role === 'Company Admin' || user.role === 'Super Admin';
    }
}

// Update user display in dashboard
function updateUserDisplay(user) {
    // Update user name and email in dashboard
    const userDisplayName = document.getElementById('userDisplayName');
    const userEmail = document.getElementById('userEmail');
    
    if (userDisplayName) {
        userDisplayName.textContent = user.first_name + ' ' + user.last_name;
    }
    
    if (userEmail) {
        userEmail.textContent = user.email;
    }
}

// Show success message
function showSuccess(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-success alert-dismissible fade show';
    alertDiv.innerHTML = message + '<button type="button" class="btn-close" data-bs-dismiss="alert"></button>';
    
    const container = document.querySelector('.main-content') || document.body;
    container.insertBefore(alertDiv, container.firstChild);
    
    setTimeout(() => alertDiv.remove(), 5000);
}

// Show error message
function showError(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger alert-dismissible fade show';
    alertDiv.innerHTML = message + '<button type="button" class="btn-close" data-bs-dismiss="alert"></button>';
    
    const container = document.querySelector('.main-content') || document.body;
    container.insertBefore(alertDiv, container.firstChild);
    
    setTimeout(() => alertDiv.remove(), 5000);
}

// =============================================
// USER MANAGEMENT FUNCTIONS
// =============================================

// Admin creates new user
async function createUser(userData) {
    try {
        const currentUser = getCurrentUser();
        
        // Check if current user is admin
        if (!await isAdmin(currentUser)) {
            return { success: false, message: 'Only admins can create users' };
        }
        
        const { data, error } = await supabase.rpc('admin_create_user', {
            p_email: userData.email,
            p_first_name: userData.firstName,
            p_last_name: userData.lastName,
            p_password: userData.password,
            p_role_id: userData.roleId,
            p_company_id: currentUser.company_id
        });
        
        if (error) throw error;
        
        showSuccess('User created successfully');
        return { success: true, data };
        
    } catch (error) {
        console.error('Error creating user:', error);
        showError('Failed to create user: ' + error.message);
        return { success: false, message: error.message };
    }
}

// Load user list
async function loadUserList() {
    try {
        const currentUser = getCurrentUser();
        
        if (!await isAdmin(currentUser)) {
            console.log('Only admins can view user list');
            return;
        }
        
        const { data, error } = await supabase
            .from('users')
            .select('id, first_name, last_name, email, role, created_at')
            .eq('company_id', currentUser.company_id)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        const userListView = document.getElementById('userListView');
        if (userListView) {
            const tbody = userListView.querySelector('tbody');
            if (tbody) {
                tbody.innerHTML = data.map(user => `
                    <tr>
                        <td>${user.first_name} ${user.last_name}</td>
                        <td>${user.email}</td>
                        <td>${user.role}</td>
                        <td>${new Date(user.created_at).toLocaleDateString()}</td>
                        <td>
                            <button class="btn btn-sm btn-primary" onclick="editUser('${user.id}')">Edit</button>
                            <button class="btn btn-sm btn-danger" onclick="deleteUser('${user.id}')">Delete</button>
                        </td>
                    </tr>
                `).join('');
            }
        }
        
    } catch (error) {
        console.error('Error loading user list:', error);
        showError('Failed to load users');
    }
}

// =============================================
// ROLE MANAGEMENT FUNCTIONS
// =============================================

// Load roles dynamically for user forms
async function loadRolesForUserForms() {
    try {
        const { roleService } = await import('./services/roleService.js');
        
        // Load roles for add user form
        const addResult = await roleService.populateRoleDropdown('userSystemRole', {
            includeEmpty: true,
            emptyText: 'Select Role',
            useSystemRoles: true,
            valueField: 'id',
            textField: 'name',
            showDescription: true
        });
        
        if (addResult.success) {
            console.log('✅ Add user form roles loaded dynamically');
        }
        
        // Load roles for edit user form (if it exists)
        const editResult = await roleService.populateRoleDropdown('editUserSystemRole', {
            includeEmpty: true,
            emptyText: 'Select Role',
            useSystemRoles: true,
            valueField: 'id',
            textField: 'name',
            showDescription: true
        });
        
        if (editResult.success) {
            console.log('✅ Edit user form roles loaded dynamically');
        }
        
    } catch (error) {
        console.error('Error loading roles for user forms:', error);
        showError('Failed to load roles');
    }
}

// =============================================
// INITIALIZATION
// =============================================

// Initialize dashboard with dynamic role management
async function initializeDashboard() {
    console.log('Initializing dashboard with dynamic role management...');
    
    try {
        // Load current user
        const currentUser = getCurrentUser();
        if (currentUser) {
            updateUserDisplay(currentUser);
        }
        
        // Load roles dynamically
        await loadRolesForUserForms();
        
        // Setup UI based on user role
        if (currentUser && !await isAdmin(currentUser)) {
            // Hide admin-only elements
            const adminElements = document.querySelectorAll('.admin-only');
            adminElements.forEach(function(element) {
                element.style.display = 'none';
            });
        }
        
        // Load user list if admin
        if (currentUser && await isAdmin(currentUser)) {
            loadUserList();
        }
        
        console.log('✅ Dashboard initialized with dynamic role management');
        
    } catch (error) {
        console.error('Error initializing dashboard:', error);
        showError('Failed to initialize dashboard');
    }
}

// =============================================
// EVENT LISTENERS
// =============================================

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initializeDashboard();
});

// =============================================
// EXPORTS
// =============================================

export {
    getCurrentUser,
    isAdmin,
    updateUserDisplay,
    createUser,
    loadUserList,
    loadRolesForUserForms,
    initializeDashboard
};
