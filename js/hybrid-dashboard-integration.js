// =============================================
// DASHBOARD INTEGRATION - HYBRID AUTH SYSTEM
// =============================================

// Add this to your existing dashboard.html
// Place it before the closing </body> tag

<script>
// =============================================
// HYBRID AUTHENTICATION CONFIGURATION
// =============================================

const SUPABASE_URL = 'https://bdveqlrtqfxxcxhbglkg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJkdmVxbHJ0cWZ4eGN4aGJnbGtnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY4MzQ0MzksImV4cCI6MjA3MjQxMDQzOX0.n9hY8_J5GVQA9zaktbCCkF_MlpqYwD2Z-YBoy31TaZ8';

// Initialize Supabase
if (!window.supabase) {
    window.supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// =============================================
// HYBRID AUTHENTICATION FUNCTIONS
// =============================================

// Get current user (from either system)
function getCurrentUser() {
    // First try admin system
    const adminUser = localStorage.getItem('user');
    if (adminUser && localStorage.getItem('isAuthenticated') === 'true') {
        return JSON.parse(adminUser);
    }
    
    // Then try Supabase auth
    const supabaseUser = supabase.auth.user;
    if (supabaseUser) {
        return {
            id: supabaseUser.id,
            email: supabaseUser.email,
            first_name: supabaseUser.user_metadata?.first_name || 'User',
            last_name: supabaseUser.user_metadata?.last_name || '',
            role: supabaseUser.user_metadata?.role || 'User',
            auth_type: 'supabase'
        };
    }
    
    return null;
}

// Check if user is admin (from either system)
function isAdmin(user) {
    if (!user) return false;
    
    if (user.auth_type === 'supabase') {
        // Check Supabase user role
        return user.role === 'Company Admin' || user.role === 'Super Admin';
    } else {
        // Check admin system role
        return user.role === 'Company Admin' || user.role === 'Super Admin';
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
        
        const { data, error } = await supabase.rpc('admin_create_user', {
            p_email: userData.email,
            p_first_name: userData.firstName,
            p_last_name: userData.lastName,
            p_password: userData.password,
            p_phone: userData.phone || null,
            p_role_name: userData.role || 'IE Staff'
        });
        
        if (error) {
            console.error('Create user error:', error);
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
    } catch (error) {
        console.error('Create user error:', error);
        return { success: false, message: error.message };
    }
}

// Update user display in dashboard
function updateUserDisplay(user) {
    const userDisplayName = document.getElementById('userDisplayName');
    const userEmail = document.getElementById('userEmail');
    
    if (userDisplayName && user) {
        userDisplayName.textContent = user.first_name + ' ' + user.last_name;
    }
    
    if (userEmail && user) {
        userEmail.textContent = user.email;
    }
}

// Show success message
function showSuccess(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-success';
    alertDiv.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 9999; padding: 15px; border-radius: 5px; background: #d4edda; color: #155724; border: 1px solid #c3e6cb;';
    alertDiv.textContent = message;
    document.body.appendChild(alertDiv);
    
    setTimeout(function() {
        alertDiv.remove();
    }, 3000);
}

// Show error message
function showError(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger';
    alertDiv.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 9999; padding: 15px; border-radius: 5px; background: #f8d7da; color: #721c24; border: 1px solid #f5c6cb;';
    alertDiv.textContent = message;
    document.body.appendChild(alertDiv);
    
    setTimeout(function() {
        alertDiv.remove();
    }, 3000);
}

// =============================================
// USER MANAGEMENT INTEGRATION
// =============================================

function integrateUserCreation() {
    const addUserForm = document.getElementById('addUserForm');
    const addUserBtn = document.getElementById('addUserBtn');
    const cancelAddUser = document.getElementById('cancelAddUser');
    const userListView = document.getElementById('userListView');
    const addUserFormView = document.getElementById('addUserFormView');
    
    // Check if current user is admin
    const currentUser = getCurrentUser();
    if (!isAdmin(currentUser)) {
        // Hide add user button if not admin
        if (addUserBtn) {
            addUserBtn.style.display = 'none';
        }
        return;
    }
    
    // Handle add user button click
    if (addUserBtn) {
        addUserBtn.addEventListener('click', function() {
            if (userListView) userListView.style.display = 'none';
            if (addUserFormView) addUserFormView.style.display = 'block';
        });
    }
    
    // Handle cancel button
    if (cancelAddUser) {
        cancelAddUser.addEventListener('click', function() {
            if (userListView) userListView.style.display = 'block';
            if (addUserFormView) addUserFormView.style.display = 'none';
            if (addUserForm) addUserForm.reset();
        });
    }
    
    // Handle form submission
    if (addUserForm) {
        addUserForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const formData = new FormData(addUserForm);
            const userData = {
                email: formData.get('email'),
                firstName: formData.get('firstName'),
                lastName: formData.get('lastName'),
                password: formData.get('password'),
                phone: formData.get('phone'),
                role: formData.get('role') || 'IE Staff'
            };
            
            // Validate required fields
            if (!userData.email || !userData.firstName || !userData.lastName || !userData.password) {
                showError('Please fill in all required fields');
                return;
            }
            
            // Validate email
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(userData.email)) {
                showError('Please enter a valid email address');
                return;
            }
            
            // Validate password
            if (userData.password.length < 8) {
                showError('Password must be at least 8 characters long');
                return;
            }
            
            // Show loading state
            const submitBtn = addUserForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.textContent = 'Creating User...';
            submitBtn.disabled = true;
            
            try {
                const result = await createUser(userData);
                
                if (result.success) {
                    showSuccess('User created successfully!');
                    addUserForm.reset();
                    
                    // Switch back to list view
                    if (userListView) userListView.style.display = 'block';
                    if (addUserFormView) addUserFormView.style.display = 'none';
                    
                    // Refresh user list
                    loadUserList();
                } else {
                    showError(result.message);
                }
            } catch (error) {
                showError('Failed to create user: ' + error.message);
            } finally {
                // Reset button state
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        });
    }
}

// Load user list from database
async function loadUserList() {
    try {
        const currentUser = getCurrentUser();
        
        if (!isAdmin(currentUser)) {
            console.log('Only admins can view user list');
            return;
        }
        
        // Get users from database
        const { data, error } = await supabase
            .from('users')
            .select('id, email, first_name, last_name, phone, role, is_active, created_at')
            .order('created_at', { ascending: false });
        
        if (error) {
            console.error('Load users error:', error);
            return;
        }
        
        // Update user table
        updateUserTable(data);
    } catch (error) {
        console.error('Load users error:', error);
    }
}

// Update user table in dashboard
function updateUserTable(users) {
    const tableBody = document.querySelector('#userListView tbody');
    
    if (!tableBody) return;
    
    tableBody.innerHTML = '';
    
    users.forEach(function(user) {
        const row = document.createElement('tr');
        row.style.borderBottom = '1px solid #e2e8f0';
        row.innerHTML = 
            '<td style="padding: 12px;">' + user.first_name + ' ' + user.last_name + '</td>' +
            '<td style="padding: 12px;">' + user.email + '</td>' +
            '<td style="padding: 12px;">' + (user.phone || 'N/A') + '</td>' +
            '<td style="padding: 12px;">N/A</td>' +
            '<td style="padding: 12px;">' + user.role + '</td>' +
            '<td style="padding: 12px;">N/A</td>' +
            '<td style="padding: 12px;">N/A</td>' +
            '<td style="padding: 12px; text-align: center;">' +
                '<button style="background: none; border: none; color: #EF4444; cursor: pointer; margin: 0 5px;" title="Delete">' +
                    '<i class="fas fa-trash"></i>' +
                '</button>' +
            '</td>';
        tableBody.appendChild(row);
    });
}

// =============================================
// INITIALIZATION
// =============================================

document.addEventListener('DOMContentLoaded', function() {
    // Check if user is authenticated (from either system)
    const currentUser = getCurrentUser();
    
    if (currentUser) {
        // Update user display
        updateUserDisplay(currentUser);
        
        // Integrate user creation
        integrateUserCreation();
        
        // Load user list
        loadUserList();
        
        // Setup UI based on role
        if (!isAdmin(currentUser)) {
            // Hide admin-only elements
            const adminElements = document.querySelectorAll('.admin-only');
            adminElements.forEach(function(element) {
                element.style.display = 'none';
            });
        }
    } else {
        // No user found - redirect to login
        window.location.href = '/';
    }
});

// Make functions globally available
window.dashboardAuth = {
    getCurrentUser,
    isAdmin,
    createUser,
    loadUserList
};

</script>
