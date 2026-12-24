// Screen Access Control Service
// Note: supabase should be available globally from config.js

class AccessControlService {
    constructor() {
        this.supabase = supabase;
        this.currentUser = null;
        this.userPermissions = new Set();
        this.userRole = null;
        this.init();
    }

    async init() {
        await this.loadUserPermissions();
        this.setupRouteProtection();
        this.setupMenuProtection();
    }

    async loadUserPermissions() {
        try {
            // First check if we have a session
            const { data: { session }, error: sessionError } = await this.supabase.auth.getSession();
            if (sessionError || !session) {
                console.log('No active session for permissions check');
                return;
            }
            
            // Get current auth user
            const { data: { user }, error: authError } = await this.supabase.auth.getUser();
            if (authError) {
                console.log('Auth error for permissions:', authError.message);
                return;
            }
            this.currentUser = user;

            // Get user's internal data
            const { data: userData, error: userError } = await this.supabase
                .from('users')
                .select('role_id, system_roles!inner(id, name, permissions)')
                .eq('auth_user_id', user.id)
                .single();

            if (userError) {
                console.log('User data error:', userError.message);
                return;
            }

            this.userRole = userData.system_roles;
            
            // Parse permissions from role
            if (this.userRole?.permissions) {
                Object.keys(this.userRole.permissions).forEach(permission => {
                    if (this.userRole.permissions[permission]) {
                        this.userPermissions.add(permission);
                    }
                });
            }

            console.log('User permissions loaded:', this.userPermissions);
        } catch (error) {
            // Don't log auth errors as they're expected during initialization
            if (!error.message.includes('Auth') && !error.message.includes('session')) {
                console.error('Error loading user permissions:', error);
            }
        }
    }

    // Check if user has specific permission
    hasPermission(permission) {
        return this.userPermissions.has(permission);
    }

    // Check if user can access specific screen
    canAccessScreen(screenId) {
        const screenPermissions = {
            'dashboard': 'dashboard_view',
            'user-management': 'user_management_view',
            'roles-permissions': 'role_management_view',
            'factories': 'factories_view',
            'reports': 'reports_view',
            'companies': 'master_companies_view',
            'audit-logs': 'audit_logs_view',
            'masters': 'master_companies_view'
        };

        const requiredPermission = screenPermissions[screenId];
        return requiredPermission ? this.hasPermission(requiredPermission) : false;
    }

    // Setup route protection
    setupRouteProtection() {
        // Protect navigation menu items
        this.protectNavigationItems();
        
        // Protect section visibility
        this.protectSections();
        
        // Protect action buttons
        this.protectActionButtons();
    }

    protectNavigationItems() {
        const navItems = document.querySelectorAll('.nav-item[data-screen]');
        
        navItems.forEach(item => {
            const screenId = item.dataset.screen;
            if (!this.canAccessScreen(screenId)) {
                item.style.display = 'none';
                item.setAttribute('aria-hidden', 'true');
            }
        });
    }

    protectSections() {
        const sections = document.querySelectorAll('.content-section[id$="-section"]');
        
        sections.forEach(section => {
            const screenId = section.id.replace('-section', '');
            if (!this.canAccessScreen(screenId)) {
                section.style.display = 'none';
            }
        });
    }

    protectActionButtons() {
        // Protect add user button
        const addUserBtn = document.getElementById('addUserBtn');
        if (addUserBtn && !this.hasPermission('can_create_users')) {
            addUserBtn.style.display = 'none';
        }

        // Protect edit buttons
        const editButtons = document.querySelectorAll('.btn-edit[data-permission]');
        editButtons.forEach(btn => {
            const permission = btn.dataset.permission;
            if (!this.hasPermission(permission)) {
                btn.style.display = 'none';
            }
        });

        // Protect delete buttons
        const deleteButtons = document.querySelectorAll('.btn-delete[data-permission]');
        deleteButtons.forEach(btn => {
            const permission = btn.dataset.permission;
            if (!this.hasPermission(permission)) {
                btn.style.display = 'none';
            }
        });
    }

    // Setup menu protection for dynamic content
    setupMenuProtection() {
        // Watch for DOM changes and protect new elements
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.type === 'childList') {
                    this.protectNavigationItems();
                    this.protectActionButtons();
                }
            });
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    // Show access denied message
    showAccessDenied(screenName = 'this screen') {
        const message = `You don't have permission to access ${screenName}. Please contact your administrator.`;
        
        // Create modal
        const modal = document.createElement('div');
        modal.className = 'access-denied-modal';
        modal.innerHTML = `
            <div class="access-denied-content">
                <div class="access-denied-icon">
                    <i class="fas fa-lock"></i>
                </div>
                <h3>Access Denied</h3>
                <p>${message}</p>
                <button class="btn btn-primary" onclick="this.closest('.access-denied-modal').remove()">
                    OK
                </button>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Auto remove after 5 seconds
        setTimeout(() => {
            if (modal.parentNode) {
                modal.remove();
            }
        }, 5000);
    }

    // Redirect to dashboard if no access
    redirectToDashboard() {
        const currentSection = document.querySelector('.content-section:not([style*="display: none"])');
        if (currentSection && currentSection.id !== 'dashboard-section') {
            // Hide current section
            currentSection.style.display = 'none';
            
            // Show dashboard
            const dashboardSection = document.getElementById('dashboard-section');
            if (dashboardSection) {
                dashboardSection.style.display = 'block';
            }
            
            // Update navigation
            this.updateActiveNav('dashboard');
        }
    }

    updateActiveNav(screenId) {
        // Remove active class from all nav items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        
        // Add active class to current nav item
        const activeNavItem = document.querySelector(`[data-screen="${screenId}"]`);
        if (activeNavItem) {
            activeNavItem.classList.add('active');
        }
    }

    // Get user role information
    getUserRole() {
        return this.userRole;
    }

    // Get all user permissions
    getUserPermissions() {
        return Array.from(this.userPermissions);
    }

    // Check if user is super admin
    isSuperAdmin() {
        return this.userRole?.name === 'Super Admin';
    }

    // Check if user is admin
    isAdmin() {
        return this.userRole?.name === 'Admin' || this.isSuperAdmin();
    }

    // Refresh permissions (useful after role changes)
    async refreshPermissions() {
        this.userPermissions.clear();
        await this.loadUserPermissions();
        this.setupRouteProtection();
    }
}

// Screen Access Controller
class ScreenAccessController {
    constructor() {
        this.accessControl = new AccessControlService();
        this.init();
    }

    init() {
        this.setupNavigationHandlers();
        this.setupTabHandlers();
        this.setupModalHandlers();
    }

    setupNavigationHandlers() {
        // Handle navigation clicks
        document.addEventListener('click', (e) => {
            const navItem = e.target.closest('.nav-item[data-screen]');
            if (navItem) {
                const screenId = navItem.dataset.screen;
                this.handleNavigation(screenId);
            }
        });
    }

    setupTabHandlers() {
        // Handle tab clicks
        document.addEventListener('click', (e) => {
            const tabBtn = e.target.closest('.tab-btn[data-screen]');
            if (tabBtn) {
                const screenId = tabBtn.dataset.screen;
                this.handleTabSwitch(screenId);
            }
        });
    }

    setupModalHandlers() {
        // Handle modal triggers
        document.addEventListener('click', (e) => {
            const modalTrigger = e.target.closest('[data-modal][data-permission]');
            if (modalTrigger) {
                const permission = modalTrigger.dataset.permission;
                if (!this.accessControl.hasPermission(permission)) {
                    e.preventDefault();
                    this.accessControl.showAccessDenied('this feature');
                }
            }
        });
    }

    handleNavigation(screenId) {
        if (!this.accessControl.canAccessScreen(screenId)) {
            this.accessControl.showAccessDenied(screenId);
            return false;
        }
        
        this.switchToScreen(screenId);
        return true;
    }

    handleTabSwitch(screenId) {
        if (!this.accessControl.canAccessScreen(screenId)) {
            this.accessControl.showAccessDenied(screenId);
            return false;
        }
        
        this.switchToTab(screenId);
        return true;
    }

    switchToScreen(screenId) {
        // Hide all sections
        document.querySelectorAll('.content-section').forEach(section => {
            section.style.display = 'none';
        });
        
        // Show target section
        const targetSection = document.getElementById(`${screenId}-section`);
        if (targetSection) {
            targetSection.style.display = 'block';
        }
        
        // Update navigation
        this.accessControl.updateActiveNav(screenId);
        
        // Update page title
        this.updatePageTitle(screenId);
    }

    switchToTab(screenId) {
        // Hide all tab contents
        document.querySelectorAll('.tab-content').forEach(content => {
            content.style.display = 'none';
        });
        
        // Show target tab content
        const targetTab = document.getElementById(`${screenId}-tab`);
        if (targetTab) {
            targetTab.style.display = 'block';
        }
        
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        const activeTabBtn = document.querySelector(`[data-screen="${screenId}"]`);
        if (activeTabBtn) {
            activeTabBtn.classList.add('active');
        }
    }

    updatePageTitle(screenId) {
        const titles = {
            'dashboard': 'Dashboard',
            'user-management': 'User Management',
            'roles-permissions': 'Roles & Permissions',
            'factories': 'Factory Management',
            'reports': 'Reports',
            'companies': 'Company Management',
            'audit-logs': 'Audit Logs',
            'masters': 'Masters'
        };
        
        const title = titles[screenId] || 'Dashboard';
        document.title = `${title} - ERO`;
        
        // Update page header
        const pageHeader = document.querySelector('.page-header h1');
        if (pageHeader) {
            pageHeader.textContent = title;
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.screenAccessController = new ScreenAccessController();
    window.accessControlService = window.screenAccessController.accessControl;
});

// Export for use in other modules
window.AccessControlService = AccessControlService;
window.ScreenAccessController = ScreenAccessController;
