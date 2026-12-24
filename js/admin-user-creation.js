// =============================================
// FRONTEND INTEGRATION - ADMIN USER CREATION SYSTEM
// =============================================

// =============================================
// CONFIGURATION
// =============================================
const SUPABASE_URL = 'https://olwcqqwlhkfcfwkdsyyn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9sd2NxcXdsaGtmY2Z3a2RzeXluIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY4MDQ4MjIsImV4cCI6MjA4MjM4MDgyMn0.JKKOWG7ntUFfyrV7LWZXPgJl09IXKLb5_TF8M_zMD74';

// Initialize Supabase
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// =============================================
// AUTHENTICATION FUNCTIONS
// =============================================

// Login without Supabase auth
async function loginUser(email, password) {
    try {
        const { data, error } = await supabase.rpc('authenticate_user', {
            p_email: email,
            p_password: password
        });
        
        if (error) {
            console.error('Login error:', error);
            return { success: false, message: error.message };
        }
        
        if (data && data.length > 0 && data[0].success) {
            // Store user data and permissions
            localStorage.setItem('user', JSON.stringify(data[0].user_data));
            localStorage.setItem('isAuthenticated', 'true');
            
            // Get user permissions
            const permissions = await getUserPermissions(data[0].user_id);
            localStorage.setItem('permissions', JSON.stringify(permissions));
            
            return { 
                success: true, 
                user: data[0].user_data,
                permissions: permissions
            };
        }
        
        return { success: false, message: data[0].message };
    } catch (error) {
        console.error('Login error:', error);
        return { success: false, message: error.message };
    }
}

// Logout function
function logoutUser() {
    localStorage.removeItem('user');
    localStorage.removeItem('permissions');
    localStorage.removeItem('isAuthenticated');
    window.location.href = '/login.html';
}

// Check if user is authenticated
function isAuthenticated() {
    return localStorage.getItem('isAuthenticated') === 'true';
}

// Get current user
function getCurrentUser() {
    const userData = localStorage.getItem('user');
    return userData ? JSON.parse(userData) : null;
}

// =============================================
// ROLE MANAGEMENT FUNCTIONS
// =============================================

// Populate role dropdown for edit form
async function populateRoleDropdown() {
    console.log('🚀 populateRoleDropdown function called');
    
    try {
        console.log('🔍 Populating role dropdown from roles table...');
        
        // Helper function to populate a dropdown
        const populateDropdown = (selectElementId, roles) => {
            console.log(`🔍 Attempting to populate dropdown: ${selectElementId}`);
            const selectElement = document.getElementById(selectElementId);
            if (!selectElement) {
                console.warn(`⚠️ Dropdown ${selectElementId} not found in DOM`);
                return;
            }
            
            console.log(`✅ Found dropdown ${selectElementId}, clearing and adding ${roles.length} roles`);
            selectElement.innerHTML = '<option value="">Select Role</option>';
            roles.forEach(role => {
                const option = document.createElement('option');
                option.value = role.id;
                option.textContent = role.name;
                if (role.description) {
                    option.title = role.description;
                }
                selectElement.appendChild(option);
            });
            console.log(`✅ Successfully populated ${selectElementId} with ${roles.length} options`);
        };
        
        let roles = [];
        
        // Try to query roles table with is_system_role column
        try {
            console.log('🔍 Attempting to query roles table with is_system_role filter...');
            const { data, error } = await supabase
                .from('roles')
                .select('*')
                .eq('is_system_role', true)
                .order('name', { ascending: true });
            
            if (error) {
                console.warn('⚠️ Error querying roles with is_system_role column:', error.message);
                // Fallback: try without is_system_role filter
                console.log('🔍 Trying fallback: query all roles without filter...');
                const { data: allRoles, error: allRolesError } = await supabase
                    .from('roles')
                    .select('*')
                    .order('name', { ascending: true });
                
                if (allRolesError) {
                    console.error('❌ Error querying all roles:', allRolesError);
                    throw allRolesError;
                }
                
                roles = allRoles || [];
                console.log(`✅ Using all roles from table (no is_system_role column): ${roles.length} roles`);
            } else {
                roles = data || [];
                console.log(`✅ Found ${roles.length} system roles with is_system_role=true`);
            }
        } catch (queryError) {
            console.error('❌ Failed to query roles table:', queryError);
            
            // Final fallback: use hardcoded roles
            console.log('🔨 Using hardcoded fallback roles');
            roles = [
                { id: 'admin', name: 'Admin', description: 'System administrator' },
                { id: 'super-admin', name: 'Super Admin', description: 'Full system access' },
                { id: 'manager', name: 'Manager', description: 'Factory manager' },
                { id: 'user', name: 'User', description: 'Regular user' }
            ];
        }
        
        console.log(`🔍 Final roles to populate:`, roles);
        
        // Populate both role dropdowns (create and edit forms)
        populateDropdown('role', roles);
        populateDropdown('editRole', roles);
        
        console.log(`✅ Successfully populated ${roles.length} roles in dropdowns`);
        return roles.length;
        
    } catch (error) {
        console.error('❌ Error populating role dropdown:', error);
        
        // Ultimate fallback: hardcoded roles
        console.log('🔨 Using ultimate fallback roles');
        const fallbackRoles = [
            { id: 'admin', name: 'Admin', description: 'System administrator' },
            { id: 'super-admin', name: 'Super Admin', description: 'Full system access' },
            { id: 'manager', name: 'Manager', description: 'Factory manager' },
            { id: 'user', name: 'User', description: 'Regular user' }
        ];
        
        const populateDropdown = (selectElementId, roles) => {
            const selectElement = document.getElementById(selectElementId);
            if (!selectElement) {
                console.warn(`⚠️ Could not find dropdown ${selectElementId} for fallback`);
                return;
            }
            
            console.log(`🔨 Populating ${selectElementId} with fallback roles`);
            selectElement.innerHTML = '<option value="">Select Role</option>';
            roles.forEach(role => {
                const option = document.createElement('option');
                option.value = role.id;
                option.textContent = role.name;
                if (role.description) {
                    option.title = role.description;
                }
                selectElement.appendChild(option);
            });
        };
        
        populateDropdown('role', fallbackRoles);
        populateDropdown('editRole', fallbackRoles);
        
        console.log(`✅ Used fallback roles: ${fallbackRoles.length} roles`);
        return fallbackRoles.length;
    }
}

// =============================================
// COMPANY SECRET KEY VALIDATION
// =============================================

// Validate company secret key against database
async function validateCompanySecretKey(secretKey) {
    try {
        console.log('Validating company secret key...');
        
        if (!secretKey || secretKey.trim() === '') {
            return { valid: false, message: 'Company Secret Key is required' };
        }
        
        // Check against companies table (both secret_key and company_secret_key columns)
        const { data: companies, error } = await supabase
            .from('companies')
            .select('id, name, secret_key, company_secret_key')
            .eq('is_active', true);
        
        if (error) {
            console.error('Error validating secret key:', error);
            return { valid: false, message: 'Database error during validation' };
        }
        
        if (!companies || companies.length === 0) {
            return { valid: false, message: 'No active companies found' };
        }
        
        // Check if provided secret key matches any company's secret key
        const isValidKey = companies.some(company => 
            company.secret_key === secretKey || company.company_secret_key === secretKey
        );
        
        if (isValidKey) {
            console.log('✅ Company secret key validated successfully');
            return { valid: true, message: 'Secret key validated' };
        } else {
            console.log('❌ Invalid company secret key');
            return { valid: false, message: 'Invalid Company Secret Key' };
        }
        
    } catch (error) {
        console.error('Exception in secret key validation:', error);
        return { valid: false, message: 'Validation failed: ' + error.message };
    }
}

// =============================================
// ADMIN USER MANAGEMENT FUNCTIONS
// =============================================

// Admin updates existing user
async function updateUser(userId, userData) {
    try {
        const currentUser = getCurrentUser();
        
        // Check if current user is admin
        if (!isAdmin(currentUser)) {
            return { success: false, message: 'Only admins can update users' };
        }
        
        console.log('Updating user with data:', { userId, ...userData });
        
        // Validate company secret key first
        if (userData.companySecretKey) {
            const keyValidation = await validateCompanySecretKey(userData.companySecretKey);
            if (!keyValidation.valid) {
                return { success: false, message: keyValidation.message };
            }
        } else {
            return { success: false, message: 'Company Secret Key is required for user update' };
        }
        
        // Update user in database
        const { data: updatedUser, error: updateError } = await supabase
            .from('users')
            .update({
                email: userData.email,
                first_name: userData.firstName,
                last_name: userData.lastName,
                phone: userData.phone || null,
                role: userData.role,
                updated_at: new Date().toISOString()
            })
            .eq('id', userId)
            .select()
            .single();

        if (updateError) {
            console.error('Update error:', updateError);
            return { success: false, message: updateError.message };
        }
        
        console.log('User updated successfully:', updatedUser);
        
        return { 
            success: true, 
            message: 'User updated successfully',
            userId: updatedUser.id
        };
        
    } catch (error) {
        console.error('Update user error:', error);
        return { success: false, message: error.message };
    }
}

// Admin creates new user
async function createUser(userData) {
    try {
        const currentUser = getCurrentUser();
        
        // Check if current user is admin
        if (!isAdmin(currentUser)) {
            return { success: false, message: 'Only admins can create users' };
        }
        
        console.log('Creating user with data:', userData);
        
        // Validate company secret key first
        if (userData.companySecretKey) {
            const keyValidation = await validateCompanySecretKey(userData.companySecretKey);
            if (!keyValidation.valid) {
                return { success: false, message: keyValidation.message };
            }
        } else {
            return { success: false, message: 'Company Secret Key is required for user creation' };
        }
        
        // Store role name directly (not ID) for consistency with display
        const { data: newUser, error: insertError } = await supabase
            .from('users')
            .insert({
                email: userData.email,
                first_name: userData.firstName,
                last_name: userData.lastName,
                phone: userData.phone || null,
                role: userData.role, // Store role name directly
                is_active: true,
                created_at: new Date().toISOString()
            })
            .select()
            .single();

        if (insertError) {
            console.error('Direct insert error:', insertError);
            
            // Fallback to stored procedure if direct insert fails
            console.log('Trying stored procedure fallback...');
            const { data, error } = await supabase.rpc('admin_create_user', {
                p_email: userData.email,
                p_first_name: userData.firstName,
                p_last_name: userData.lastName,
                p_password: userData.password,
                p_phone: userData.phone || null,
                p_role_name: userData.role || 'User'
            });
            
            if (error) {
                console.error('Stored procedure error:', error);
                return { success: false, message: error.message };
            }
            
            if (data && data.length > 0) {
                return { 
                    success: data[0].success, 
                    message: data[0].message,
                    userId: data[0].user_id
                };
            }
            
            return { success: false, message: 'Unknown error occurred' };
        }
        
        console.log('User created successfully:', newUser);
        
        // If we get here, direct insert worked
        return { 
            success: true, 
            message: 'User created successfully',
            userId: newUser.id
        };
        
    } catch (error) {
        console.error('Create user error:', error);
        return { success: false, message: error.message };
    }
}

// Get user permissions
async function getUserPermissions(userId) {
    try {
        const { data, error } = await supabase.rpc('get_user_permissions', {
            p_user_id: userId
        });
        
        if (error) {
            console.error('Get permissions error:', error);
            return {};
        }
        
        return data || {};
    } catch (error) {
        console.error('Get permissions error:', error);
        return {};
    }
}

// =============================================
// PERMISSION CHECKING FUNCTIONS
// =============================================

// Check if user is admin
function isAdmin(user) {
    if (!user) return false;
    return user.role === 'Admin' || user.role === 'Super Admin';
}

// Check if user has specific permission
function hasPermission(permission) {
    const permissions = JSON.parse(localStorage.getItem('permissions') || '{}');
    return permissions[permission] === true;
}

// Check if user can access factory
function canAccessFactory(factoryId) {
    const permissions = JSON.parse(localStorage.getItem('permissions') || '{}');
    const factories = permissions.factories || [];
    return factories.includes(factoryId);
}

// =============================================
// UI HELPER FUNCTIONS
// =============================================

// Show/hide elements based on user role
function setupUIBasedOnRole() {
    const user = getCurrentUser();
    
    if (!user) return;
    
    // Hide/show admin-only elements
    const adminElements = document.querySelectorAll('.admin-only');
    adminElements.forEach(element => {
        element.style.display = isAdmin(user) ? 'block' : 'none';
    });
    
    // Hide/show user-only elements
    const userElements = document.querySelectorAll('.user-only');
    userElements.forEach(element => {
        element.style.display = isAuthenticated() ? 'block' : 'none';
    });
    
    // Update user info display
    const userInfoElements = document.querySelectorAll('.user-info');
    userInfoElements.forEach(element => {
        element.textContent = `${user.first_name} ${user.last_name} (${user.role})`;
    });
}

// =============================================
// FORM HANDLERS
// =============================================

// Login form handler
async function handleLogin(event) {
    event.preventDefault();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    // Show loading state
    const submitBtn = document.querySelector('#loginForm button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = 'Logging in...';
    submitBtn.disabled = true;
    
    try {
        const result = await loginUser(email, password);
        
        if (result.success) {
            alert('Login successful!');
            window.location.href = '/dashboard.html';
        } else {
            alert(result.message);
        }
    } catch (error) {
        alert('Login failed: ' + error.message);
    } finally {
        // Reset button state
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

// Create user form handler
async function handleCreateUser(event) {
    event.preventDefault();
    
    const formData = new FormData(event.target);
    const userData = {
        email: formData.get('email'),
        firstName: formData.get('firstName'),
        lastName: formData.get('lastName'),
        password: formData.get('password'),
        phone: formData.get('phone'),
        role: formData.get('role')
    };
    
    // Show loading state
    const submitBtn = document.querySelector('#createUserForm button[type="submit"]');
    const originalText = submitBtn.textContent;
    submitBtn.textContent = 'Creating user...';
    submitBtn.disabled = true;
    
    try {
        const result = await createUser(userData);
        
        if (result.success) {
            alert('User created successfully!');
            event.target.reset();
            // Refresh user list if exists
            loadUserList();
        } else {
            alert(result.message);
        }
    } catch (error) {
        alert('Failed to create user: ' + error.message);
    } finally {
        // Reset button state
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
    }
}

// =============================================
// USER LIST MANAGEMENT
// =============================================

// Load all users (admin only)
async function loadUserList() {
    try {
        const currentUser = getCurrentUser();
        
        if (!isAdmin(currentUser)) {
            console.log('Only admins can view user list');
            return;
        }
        
        // This would require an additional function to list users
        // For now, you can create a simple function in SQL
        const { data, error } = await supabase
            .from('users')
            .select('id, email, first_name, last_name, role, is_active, created_at')
            .order('created_at', { ascending: false });
        
        if (error) {
            console.error('Load users error:', error);
            return;
        }
        
        await displayUserList(data);
    } catch (error) {
        console.error('Load users error:', error);
    }
}

// Display user list in table
async function displayUserList(users) {
    const userListElement = document.getElementById('userList');
    
    if (!userListElement) return;
    
    userListElement.innerHTML = '';
    
    // Get all roles for mapping
    const { data: roles } = await supabase
        .from('roles')
        .select('id, name')
        .eq('is_system_role', true);
    
    // Create role mapping from ID to name
    const roleMap = {};
    if (roles) {
        roles.forEach(role => {
            roleMap[role.id] = role.name;
        });
    }
    
    // Create mapping for old role values (1, 2) to role names
    const oldRoleMapping = {
        '1': 'Admin',
        '2': 'Super Admin'
    };
    
    users.forEach(user => {
        const row = document.createElement('tr');
        
        // Get role name from role mapping
        let roleName = user.role;
        if (user.role && roleMap[user.role]) {
            // If role matches UUID format
            roleName = roleMap[user.role];
        } else if (user.role && oldRoleMapping[user.role]) {
            // If role matches old format (1, 2)
            roleName = oldRoleMapping[user.role];
        }
        
        row.innerHTML = `
            <td>${user.email}</td>
            <td>${user.first_name} ${user.last_name}</td>
            <td>${roleName}</td>
            <td>${user.is_active ? 'Active' : 'Inactive'}</td>
            <td>${new Date(user.created_at).toLocaleDateString()}</td>
            <td>
                <button onclick="editUser('${user.id}')" class="btn btn-sm btn-primary">Edit</button>
                <button onclick="toggleUserStatus('${user.id}', ${user.is_active})" class="btn btn-sm btn-warning">
                    ${user.is_active ? 'Deactivate' : 'Activate'}
                </button>
            </td>
        `;
        userListElement.appendChild(row);
    });
}

// =============================================
// INITIALIZATION
// =============================================

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    // Setup UI based on current user role
    setupUIBasedOnRole();
    
    // Setup form handlers
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }
    
    const createUserForm = document.getElementById('createUserForm');
    if (createUserForm) {
        createUserForm.addEventListener('submit', handleCreateUser);
    }
    
    // Load user list if on admin page
    if (window.location.pathname.includes('admin') || window.location.pathname.includes('user-management')) {
        loadUserList();
    }
    
    // Load roles dynamically for role dropdowns
    setTimeout(() => {
        populateRoleDropdown();
    }, 1000);
});

// =============================================
// UTILITY FUNCTIONS
// =============================================

// Format date for display
function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

// Validate email format
function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

// Strong password validation
function validatePassword(password) {
    // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
    const re = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{8,}$/;
    return re.test(password);
}

// Show success message
function showSuccess(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-success';
    alertDiv.textContent = message;
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
        alertDiv.remove();
    }, 3000);
}

// Show error message
function showError(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger';
    alertDiv.textContent = message;
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
        alertDiv.remove();
    }, 3000);
}

// Export functions for global use
window.authSystem = {
    loginUser,
    logoutUser,
    createUser,
    updateUser,
    isAuthenticated,
    getCurrentUser,
    isAdmin,
    hasPermission,
    canAccessFactory,
    loadUserList,
    populateRoleDropdown,
    validateCompanySecretKey
};
