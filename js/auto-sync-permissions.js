// AUTO SYNC PERMISSIONS SYSTEM - ERO Admin Style
// Dynamic Role Form with exact ERO Admin UI

// 1. Load permissions dynamically from database
async function loadPermissionsFromDatabase() {
    try {
        console.log('Loading permissions from database...');
        
        // Wait for Supabase to be available
        let attempts = 0;
        const maxAttempts = 10;
        
        while ((!window.supabase || typeof window.supabase.from !== 'function') && attempts < maxAttempts) {
            console.log(`Waiting for Supabase client for permissions... attempt ${attempts + 1}`);
            await new Promise(resolve => setTimeout(resolve, 500));
            attempts++;
        }
        
        if (!window.supabase || typeof window.supabase.from !== 'function') {
            console.error('Supabase client not available for permissions, using fallback');
            loadFallbackPermissions();
            return;
        }

        // Load permissions grouped by category
        const { data: permissions, error } = await window.supabase
            .from('permissions_by_category')
            .select('*')
            .order('category, sort_order, action');

        if (error) {
            console.error('Error loading permissions:', error);
            loadFallbackPermissions();
            return;
        }

        // Group permissions by category
        const permissionsByCategory = {};
        permissions.forEach(perm => {
            if (!permissionsByCategory[perm.category]) {
                permissionsByCategory[perm.category] = [];
            }
            
            // Find existing screen or add new one
            let screen = permissionsByCategory[perm.category].find(s => s.screen_key === perm.screen_key);
            if (!screen) {
                screen = {
                    screen_key: perm.screen_key,
                    screen_name: perm.screen_name,
                    icon: perm.icon,
                    permissions: []
                };
                permissionsByCategory[perm.category].push(screen);
            }
            
            screen.permissions.push({
                id: perm.permission_id,
                action: perm.action,
                permission_name: perm.permission_name,
                description: perm.description
            });
        });

        // Render permissions UI with exact ERO Admin styling
        renderPermissionsUI(permissionsByCategory);
        
        console.log('Successfully loaded permissions from database');
        
    } catch (error) {
        console.error('Error loading permissions:', error);
        loadFallbackPermissions();
    }
}

// 2. Render permissions UI - Exact ERO Admin Style
function renderPermissionsUI(permissionsByCategory) {
    const container = document.getElementById('permissionsContainer');
    if (!container) return;
    
    let html = '';
    
    // Category Icons (exact ERO Admin mapping)
    const categoryIcons = {
        'Masters': 'fas fa-cogs',
        'Settings': 'fas fa-cog',
        'User Management': 'fas fa-users',
        'T&A Tracking': 'fas fa-clock',
        'Finance': 'fas fa-dollar-sign',
        'Orders': 'fas fa-shopping-cart',
        'Reports': 'fas fa-chart-bar'
    };
    
    Object.entries(permissionsByCategory).forEach(([category, screens]) => {
        const categoryIcon = categoryIcons[category] || 'fas fa-folder';
        
        html += `
            <!-- ${category} Category -->
            <div class="permission-category">
                <div class="category-header">
                    <div class="form-check">
                        <input class="form-check-input category-checkbox" type="checkbox" id="category_${category.replace(/\s+/g, '_')}" data-category="${category}">
                        <label class="form-check-label fw-bold" for="category_${category.replace(/\s+/g, '_')}">
                            <i class="${categoryIcon} me-2"></i>${category}
                        </label>
                    </div>
                </div>
                <div class="category-screens">
        `;
        
        screens.forEach(screen => {
            html += `
                <!-- Screen: ${screen.screen_name} -->
                <div class="screen-section">
                    <div class="screen-header">
                        <div class="form-check">
                            <input class="form-check-input screen-checkbox" type="checkbox" id="screen_${screen.screen_key}" data-screen="${screen.screen_key}" data-category="${category}">
                            <label class="form-check-label" for="screen_${screen.screen_key}">
                                <i class="${screen.icon || 'fas fa-file'} me-1"></i>${screen.screen_name}
                            </label>
                        </div>
                    </div>
                    <div class="screen-permissions">
            `;
            
            // Add 4 core permissions: View, Create, Edit, Delete
            const coreActions = ['view', 'create', 'edit', 'delete'];
            const actionIcons = {
                'view': 'fas fa-eye',
                'create': 'fas fa-plus',
                'edit': 'fas fa-edit',
                'delete': 'fas fa-trash'
            };
            
            coreActions.forEach(action => {
                const permission = screen.permissions.find(p => p.action === action);
                if (permission) {
                    html += `
                        <div class="form-check">
                            <input class="form-check-input permission-checkbox" 
                                   type="checkbox" 
                                   id="perm_${permission.id}" 
                                   data-permission-id="${permission.id}"
                                   data-screen="${screen.screen_key}"
                                   data-category="${category}"
                                   data-action="${permission.action}">
                            <label class="form-check-label" for="perm_${permission.id}">
                                <i class="${actionIcons[action]} me-1"></i>${permission.permission_name}
                            </label>
                            <small class="d-block text-muted">${permission.description || ''}</small>
                        </div>
                    `;
                }
            });
            
            html += `
                    </div>
                </div>
            `;
        });
        
        html += `
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
    
    // Initialize permission management
    initPermissionsManagement();
}

// 3. Initialize permission management - Exact ERO Admin behavior
function initPermissionsManagement() {
    // Category checkbox functionality
    const categoryCheckboxes = document.querySelectorAll('.category-checkbox');
    const screenCheckboxes = document.querySelectorAll('.screen-checkbox');
    const permissionCheckboxes = document.querySelectorAll('.permission-checkbox');
    
    // Handle category checkbox changes
    categoryCheckboxes.forEach(categoryCheckbox => {
        categoryCheckbox.addEventListener('change', function() {
            const category = this.dataset.category;
            const categoryScreens = document.querySelectorAll(`.screen-checkbox[data-category="${category}"]`);
            const categoryPermissions = document.querySelectorAll(`.permission-checkbox[data-category="${category}"]`);
            const isChecked = this.checked;
            
            // Check/uncheck all screens and permissions in this category
            categoryScreens.forEach(screenCheckbox => screenCheckbox.checked = isChecked);
            categoryPermissions.forEach(permissionCheckbox => permissionCheckbox.checked = isChecked);
            
            console.log(`Category ${category} ${isChecked ? 'enabled' : 'disabled'}`);
        });
    });
    
    // Handle screen checkbox changes
    screenCheckboxes.forEach(screenCheckbox => {
        screenCheckbox.addEventListener('change', function() {
            const screen = this.dataset.screen;
            const category = this.dataset.category;
            const screenPermissions = document.querySelectorAll(`.permission-checkbox[data-screen="${screen}"]`);
            const categoryCheckbox = document.querySelector(`.category-checkbox[data-category="${category}"]`);
            const categoryScreens = document.querySelectorAll(`.screen-checkbox[data-category="${category}"]`);
            const isChecked = this.checked;
            
            // Check/uncheck all permissions for this screen
            screenPermissions.forEach(permissionCheckbox => permissionCheckbox.checked = isChecked);
            
            // Update category checkbox state
            const allScreensChecked = Array.from(categoryScreens).every(s => s.checked);
            categoryCheckbox.checked = allScreensChecked;
            
            console.log(`Screen ${screen} ${isChecked ? 'enabled' : 'disabled'}`);
        });
    });
    
    // Handle individual permission checkbox changes
    permissionCheckboxes.forEach(permissionCheckbox => {
        permissionCheckbox.addEventListener('change', function() {
            const screen = this.dataset.screen;
            const category = this.dataset.category;
            const screenCheckbox = document.querySelector(`.screen-checkbox[data-screen="${screen}"]`);
            const categoryCheckbox = document.querySelector(`.category-checkbox[data-category="${category}"]`);
            const screenPermissions = document.querySelectorAll(`.permission-checkbox[data-screen="${screen}"]`);
            const categoryScreens = document.querySelectorAll(`.screen-checkbox[data-category="${category}"]`);
            
            // Update screen checkbox state
            const allScreenPermissionsChecked = Array.from(screenPermissions).every(p => p.checked);
            screenCheckbox.checked = allScreenPermissionsChecked;
            
            // Update category checkbox state
            const allScreensChecked = Array.from(categoryScreens).every(s => s.checked);
            categoryCheckbox.checked = allScreensChecked;
            
            console.log(`Permission ${this.id} ${this.checked ? 'enabled' : 'disabled'}`);
        });
    });
}

// 4. Global permission functions - Exact ERO Admin style
window.selectAllPermissions = function() {
    const allCheckboxes = document.querySelectorAll('.permission-checkbox, .screen-checkbox, .category-checkbox');
    allCheckboxes.forEach(checkbox => checkbox.checked = true);
    showToast('All permissions selected', 'success');
};

window.clearAllPermissions = function() {
    const allCheckboxes = document.querySelectorAll('.permission-checkbox, .screen-checkbox, .category-checkbox');
    allCheckboxes.forEach(checkbox => checkbox.checked = false);
    showToast('All permissions cleared', 'info');
};

window.showSelectedPermissions = function() {
    const selectedPermissions = document.querySelectorAll('.permission-checkbox:checked');
    const selectedScreens = document.querySelectorAll('.screen-checkbox:checked');
    const selectedCategories = document.querySelectorAll('.category-checkbox:checked');
    
    let message = `Selected: ${selectedPermissions.length} permissions, ${selectedScreens.length} screens, ${selectedCategories.length} categories\n\n`;
    
    selectedCategories.forEach(category => {
        const categoryName = category.closest('.category-header').querySelector('.form-check-label').textContent.trim();
        message += `✓ ${categoryName}\n`;
    });
    
    selectedScreens.forEach(screen => {
        const screenName = document.querySelector(`label[for="${screen.id}"]`).textContent.trim();
        message += `  - ${screenName}\n`;
    });
    
    selectedPermissions.forEach(permission => {
        const label = document.querySelector(`label[for="${permission.id}"]`);
        if (label) {
            const permissionName = label.textContent.trim();
            message += `    • ${permissionName}\n`;
        }
    });
    
    alert(message || 'No permissions selected');
};

// 5. Get selected permissions for saving
window.getSelectedPermissions = function() {
    const selectedPermissions = [];
    const selectedCheckboxes = document.querySelectorAll('.permission-checkbox:checked');
    
    selectedCheckboxes.forEach(checkbox => {
        selectedPermissions.push({
            id: checkbox.dataset.permissionId,
            screen: checkbox.dataset.screen,
            category: checkbox.dataset.category,
            action: checkbox.dataset.action,
            name: document.querySelector(`label[for="${checkbox.id}"]`).textContent.trim()
        });
    });
    
    return selectedPermissions;
};

// 6. Set permissions from role data
window.setRolePermissions = function(permissions) {
    // First clear all permissions
    clearAllPermissions();
    
    // Then set the provided permissions
    if (permissions && Array.isArray(permissions)) {
        permissions.forEach(permission => {
            const checkbox = document.getElementById(`perm_${permission.id}`);
            if (checkbox) {
                checkbox.checked = true;
                
                // Also check screen and category checkboxes
                const screenCheckbox = document.querySelector(`.screen-checkbox[data-screen="${permission.screen}"]`);
                const categoryCheckbox = document.querySelector(`.category-checkbox[data-category="${permission.category}"]`);
                
                if (screenCheckbox) {
                    const screenPermissions = document.querySelectorAll(`.permission-checkbox[data-screen="${permission.screen}"]`);
                    const allScreenPermissionsChecked = Array.from(screenPermissions).every(p => p.checked || p.id === `perm_${permission.id}`);
                    if (allScreenPermissionsChecked) {
                        screenCheckbox.checked = true;
                    }
                }
                
                if (categoryCheckbox) {
                    const categoryScreens = document.querySelectorAll(`.screen-checkbox[data-category="${permission.category}"]`);
                    const allCategoryScreensChecked = Array.from(categoryScreens).every(s => s.checked);
                    if (allCategoryScreensChecked) {
                        categoryCheckbox.checked = true;
                    }
                }
            }
        });
    }
    
    console.log('Role permissions set:', permissions);
};

// 7. Fallback permissions for when database is not available
function loadFallbackPermissions() {
    console.log('Loading fallback permissions...');
    
    const fallbackPermissions = {
        'Masters': [
            {
                screen_key: 'machine_list',
                screen_name: 'Machine List',
                icon: 'fas fa-cogs',
                permissions: [
                    { id: 'fallback_view_machine', action: 'view', permission_name: 'View Machine List', description: 'Can view machine list' },
                    { id: 'fallback_create_machine', action: 'create', permission_name: 'Create Machine', description: 'Can add new machines' },
                    { id: 'fallback_edit_machine', action: 'edit', permission_name: 'Edit Machine', description: 'Can edit machine details' },
                    { id: 'fallback_delete_machine', action: 'delete', permission_name: 'Delete Machine', description: 'Can delete machines' }
                ]
            },
            {
                screen_key: 'factory_recruitment',
                screen_name: 'Factory Recruitment',
                icon: 'fas fa-industry',
                permissions: [
                    { id: 'fallback_view_recruitment', action: 'view', permission_name: 'View Recruitment', description: 'Can view recruitment drives' },
                    { id: 'fallback_create_recruitment', action: 'create', permission_name: 'Create Recruitment', description: 'Can create recruitment drives' },
                    { id: 'fallback_edit_recruitment', action: 'edit', permission_name: 'Edit Recruitment', description: 'Can edit recruitment drives' },
                    { id: 'fallback_delete_recruitment', action: 'delete', permission_name: 'Delete Recruitment', description: 'Can delete recruitment drives' }
                ]
            }
        ],
        'Settings': [
            {
                screen_key: 'company',
                screen_name: 'Company',
                icon: 'fas fa-building',
                permissions: [
                    { id: 'fallback_view_company', action: 'view', permission_name: 'View Company', description: 'Can view company settings' },
                    { id: 'fallback_edit_company', action: 'edit', permission_name: 'Edit Company', description: 'Can edit company settings' }
                ]
            }
        ]
    };
    
    renderPermissionsUI(fallbackPermissions);
}

// 8. Auto-load permissions when modal opens
function setupAutoPermissionLoading() {
    const roleModal = document.getElementById('roleModal');
    if (roleModal) {
        roleModal.addEventListener('show.bs.modal', function() {
            loadPermissionsFromDatabase();
        });
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    setupAutoPermissionLoading();
});

console.log('Auto Sync Permissions System loaded successfully!');
