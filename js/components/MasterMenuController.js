/**
 * Master Menu Visibility Controller
 * Controls which master menu tabs are visible based on user permissions
 */
class MasterMenuController {
    constructor() {
        this.userPermissions = {};
        this.masterTabs = {};
        this.init();
    }

    async init() {
        console.log(' Initializing Master Menu Controller...');
        
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setup());
        } else {
            this.setup();
        }
    }

    async setup() {
        // Get current user permissions
        await this.loadUserPermissions();
        
        // Identify all master tabs in the system
        this.identifyMasterTabs();
        
        // Apply permissions to show/hide tabs
        this.applyPermissions();
        
        console.log(' Master Menu Controller initialized');
        console.log(' User permissions:', this.userPermissions);
        console.log(' Found master tabs:', Object.keys(this.masterTabs));
    }

    async loadUserPermissions() {
        const permissions = window.currentUserPermissions;
        this.userPermissions = permissions && typeof permissions === 'object' ? permissions : {};
        this.userRole = window.currentUserRole || null;
    }

    identifyMasterTabs() {
        // Find all master tabs in the system
        const masterTabs = {
            // Main navigation items
            'dashboard': {
                element: document.querySelector('[data-section="dashboard"]') ||
                         document.querySelector('#dashboard') ||
                         document.querySelector('button[data-section*="dashboard"]') ||
                         document.querySelector('button[onclick*="dashboard"]') ||
                         document.querySelector('[onclick*="dashboard"]') ||
                         document.querySelector('a[href*="dashboard"]') ||
                         document.querySelector('.nav-item[data-section="dashboard"]'),
                permissions: ['dashboard_view'],
                name: 'Dashboard'
            },
            'documentation-shipping': {
                element: document.querySelector('[data-section="documentation-shipping"]') ||
                         document.querySelector('#documentation-shipping') ||
                         document.querySelector('button[data-section*="documentation-shipping"]') ||
                         document.querySelector('button[onclick*="documentation-shipping"]') ||
                         document.querySelector('[onclick*="documentation-shipping"]') ||
                         document.querySelector('a[href*="documentation-shipping"]') ||
                         document.querySelector('.nav-item[data-section="documentation-shipping"]'),
                permissions: ['documentation_shipping_view'],
                name: 'Documentation Shipping',
                forceVisible: true
            },
            // Masters section tabs
            'companies': {
                element: document.querySelector('[data-tab="companies"]') || 
                         document.querySelector('#companies') ||
                         document.querySelector('button[data-tab*="companies"]') ||
                         document.querySelector('button[onclick*="companies"]') ||
                         document.querySelector('[onclick*="companies"]') ||
                         document.querySelector('a[href*="companies"]') ||
                         document.querySelector('[data-panel="companies"]') ||
                         document.querySelector('#companies-panel') ||
                         document.querySelector('.tab-pane[data-tab="companies"]'),
                permissions: ['master_companies_view'],
                name: 'Companies'
            },
            'suppliers': {
                element: document.querySelector('[data-tab="suppliers"]') || 
                         document.querySelector('#suppliers') ||
                         document.querySelector('button[data-tab*="suppliers"]') ||
                         document.querySelector('button[onclick*="suppliers"]') ||
                         document.querySelector('[onclick*="suppliers"]') ||
                         document.querySelector('a[href*="suppliers"]') ||
                         document.querySelector('[data-panel="suppliers"]') ||
                         document.querySelector('#suppliers-panel') ||
                         document.querySelector('.tab-pane[data-tab="suppliers"]'),
                permissions: ['suppliers_view', 'master_suppliers_view'],
                name: 'Suppliers'
            },
            'customers': {
                element: document.querySelector('[data-tab="customers"]') || 
                         document.querySelector('#customers') ||
                         document.querySelector('button[data-tab*="customers"]') ||
                         document.querySelector('button[onclick*="customers"]') ||
                         document.querySelector('[onclick*="customers"]') ||
                         document.querySelector('a[href*="customers"]') ||
                         document.querySelector('[data-panel="customers"]') ||
                         document.querySelector('#customers-panel') ||
                         document.querySelector('.tab-pane[data-tab="customers"]'),
                permissions: ['master_customers_view'],
                name: 'Customers'
            },
            'products': {
                element: document.querySelector('[data-tab="products"]') || 
                         document.querySelector('#products') ||
                         document.querySelector('button[data-tab*="products"]') ||
                         document.querySelector('button[onclick*="products"]') ||
                         document.querySelector('[onclick*="products"]') ||
                         document.querySelector('a[href*="products"]') ||
                         document.querySelector('[data-panel="products"]') ||
                         document.querySelector('#products-panel') ||
                         document.querySelector('.tab-pane[data-tab="products"]'),
                permissions: ['master_products_view'],
                name: 'Products'
            },
            'categories': {
                element: document.querySelector('[data-tab="categories"]') || 
                         document.querySelector('#categories') ||
                         document.querySelector('button[data-tab*="categories"]') ||
                         document.querySelector('button[onclick*="categories"]') ||
                         document.querySelector('[onclick*="categories"]') ||
                         document.querySelector('a[href*="categories"]') ||
                         document.querySelector('[data-panel="categories"]') ||
                         document.querySelector('#categories-panel') ||
                         document.querySelector('.tab-pane[data-tab="categories"]'),
                permissions: ['master_categories_view'],
                name: 'Categories'
            },
            'direct-cost-categories': {
                element: document.querySelector('[data-card-id="direct-cost-categories-2024"]') ||
                         document.querySelector('[onclick*="direct-cost-categories"]') ||
                         document.querySelector('a[href*="direct-cost-categories"]') ||
                         document.querySelector('.master-card[onclick*="direct-cost-categories"]'),
                permissions: ['master_direct_cost_categories_view'],
                name: 'Direct Cost Categories',
                forceVisible: true // Always show this card
            },
            'units': {
                element: document.querySelector('[data-tab="units"]') || 
                         document.querySelector('#units') ||
                         document.querySelector('button[data-tab*="units"]') ||
                         document.querySelector('button[onclick*="units"]') ||
                         document.querySelector('[onclick*="units"]') ||
                         document.querySelector('a[href*="units"]') ||
                         document.querySelector('[data-panel="units"]') ||
                         document.querySelector('#units-panel') ||
                         document.querySelector('.tab-pane[data-tab="units"]'),
                permissions: ['master_units_view'],
                name: 'Units'
            },
            'taxes': {
                element: document.querySelector('[data-tab="taxes"]') || 
                         document.querySelector('#taxes') ||
                         document.querySelector('button[data-tab*="taxes"]') ||
                         document.querySelector('button[onclick*="taxes"]') ||
                         document.querySelector('[onclick*="taxes"]') ||
                         document.querySelector('a[href*="taxes"]') ||
                         document.querySelector('[data-panel="taxes"]') ||
                         document.querySelector('#taxes-panel') ||
                         document.querySelector('.tab-pane[data-tab="taxes"]'),
                permissions: ['master_taxes_view'],
                name: 'Taxes'
            },
            'banks': {
                element: document.querySelector('[data-tab="banks"]') || 
                         document.querySelector('#banks') ||
                         document.querySelector('button[data-tab*="banks"]') ||
                         document.querySelector('button[onclick*="banks"]') ||
                         document.querySelector('[onclick*="banks"]') ||
                         document.querySelector('a[href*="banks"]') ||
                         document.querySelector('[data-panel="banks"]') ||
                         document.querySelector('#banks-panel') ||
                         document.querySelector('.tab-pane[data-tab="banks"]'),
                permissions: ['master_banks_view'],
                name: 'Banks'
            },
            'accounts': {
                element: document.querySelector('[data-tab="accounts"]') || 
                         document.querySelector('#accounts') ||
                         document.querySelector('button[data-tab*="accounts"]') ||
                         document.querySelector('button[onclick*="accounts"]') ||
                         document.querySelector('[onclick*="accounts"]') ||
                         document.querySelector('a[href*="accounts"]') ||
                         document.querySelector('[data-panel="accounts"]') ||
                         document.querySelector('#accounts-panel') ||
                         document.querySelector('.tab-pane[data-tab="accounts"]'),
                permissions: ['master_accounts_view'],
                name: 'Accounts'
            },
            'designations': {
                element: document.querySelector('[data-tab="designations"]') || 
                         document.querySelector('#designations') ||
                         document.querySelector('button[data-tab*="designations"]') ||
                         document.querySelector('button[onclick*="designations"]') ||
                         document.querySelector('[onclick*="designations"]') ||
                         document.querySelector('a[href*="designations"]') ||
                         document.querySelector('[data-panel="designations"]') ||
                         document.querySelector('#designations-panel') ||
                         document.querySelector('.tab-pane[data-tab="designations"]'),
                permissions: ['master_designations_view'],
                name: 'Designations'
            },
            'shifts': {
                element: document.querySelector('[data-tab="shifts"]') || 
                         document.querySelector('#shifts') ||
                         document.querySelector('button[data-tab*="shifts"]') ||
                         document.querySelector('button[onclick*="shifts"]') ||
                         document.querySelector('[onclick*="shifts"]') ||
                         document.querySelector('a[href*="shifts"]') ||
                         document.querySelector('[data-panel="shifts"]') ||
                         document.querySelector('#shifts-panel') ||
                         document.querySelector('.tab-pane[data-tab="shifts"]'),
                permissions: ['master_shifts_view'],
                name: 'Shifts'
            },
            'holidays': {
                element: document.querySelector('[data-tab="holidays"]') || 
                         document.querySelector('#holidays') ||
                         document.querySelector('button[data-tab*="holidays"]') ||
                         document.querySelector('button[onclick*="holidays"]') ||
                         document.querySelector('[onclick*="holidays"]') ||
                         document.querySelector('a[href*="holidays"]') ||
                         document.querySelector('[data-panel="holidays"]') ||
                         document.querySelector('#holidays-panel') ||
                         document.querySelector('.tab-pane[data-tab="holidays"]'),
                permissions: ['master_holidays_view'],
                name: 'Holidays'
            },
            'leaves': {
                element: document.querySelector('[data-tab="leaves"]') || 
                         document.querySelector('#leaves') ||
                         document.querySelector('button[data-tab*="leaves"]') ||
                         document.querySelector('button[onclick*="leaves"]') ||
                         document.querySelector('[onclick*="leaves"]') ||
                         document.querySelector('a[href*="leaves"]') ||
                         document.querySelector('[data-panel="leaves"]') ||
                         document.querySelector('#leaves-panel') ||
                         document.querySelector('.tab-pane[data-tab="leaves"]'),
                permissions: ['master_leaves_view'],
                name: 'Leave Types'
            }
        };

        this.masterTabs = masterTabs;

        this.identifyFactoryTabs();

        // Log identified tabs
        Object.entries(this.masterTabs).forEach(([key, tab]) => {
            if (tab.element) {
                console.log(` Found tab: ${key} -> ${tab.name}`, tab.element);
            } else {
                console.log(` Tab not found: ${key} -> ${tab.name}`);
            }
        });
    }

    identifyFactoryTabs() {
        // Find all factory-related tabs in the system
        const factoryTabs = {
            'factories': {
                element: document.querySelector('[data-tab="factories"]') || 
                         document.querySelector('#factories') ||
                         document.querySelector('button[data-tab*="factories"]'),
                permissions: ['factories_view'],
                name: 'Factories'
            },
        };

        // Add factory tabs to master tabs
        Object.entries(factoryTabs).forEach(([key, tab]) => {
            if (tab.element) {
                this.masterTabs[key] = tab;
                console.log(`🏭 Found factory tab: ${key} -> ${tab.name}`, tab.element);
            } else {
                console.log(`❌ Factory tab not found: ${key} -> ${tab.name}`);
            }
        });
    }

    applyPermissions() {
        console.log(' Applying permissions to master tabs...');
        
        Object.entries(this.masterTabs).forEach(([tabKey, tab]) => {
            if (!tab.element) {
                // Silently skip missing tabs - they may not exist in current UI
                return;
            }

            const hasPermission = tab.permissions.some(perm => this.userPermissions[perm] === true);
            
            if (hasPermission) {
                // Show the tab
                this.showTab(tab.element, tab.name);
            } else {
                // Hide the tab
                this.hideTab(tab.element, tab.name);
            }
        });

        // Also hide/show tab content panels
        this.applyPermissionsToPanels();
    }

    showTab(tabElement, tabName) {
        // Make tab visible
        tabElement.style.display = '';
        tabElement.style.visibility = 'visible';
        tabElement.classList.remove('hidden-by-permission');
        
        // Add visual indicator
        tabElement.setAttribute('data-permission', 'granted');
        tabElement.setAttribute('title', `${tabName} - Access Granted`);
        
        console.log(` Showing tab: ${tabName}`);
    }

    hideTab(tabElement, tabName) {
        // Hide the tab
        tabElement.style.display = 'none';
        tabElement.style.visibility = 'hidden';
        tabElement.classList.add('hidden-by-permission');
        
        // Add visual indicator
        tabElement.setAttribute('data-permission', 'denied');
        tabElement.setAttribute('title', `${tabName} - Access Denied (No Permission)`);
        
        console.log(` Hiding tab: ${tabName}`);
    }

    applyPermissionsToPanels() {
        // Find and hide/show tab content panels
        Object.entries(this.masterTabs).forEach(([tabKey, tab]) => {
            // Find corresponding panel
            const panel = document.querySelector(`#${tabKey}`) || 
                         document.querySelector(`[data-panel="${tabKey}"]`) ||
                         document.querySelector(`.tab-pane[data-tab="${tabKey}"]`);

            if (!panel) {
                // Silently skip missing panels - they may not exist in current UI
                return;
            }

            // Check if user has required permissions
            const hasPermission = tab.permissions.some(perm => this.userPermissions[perm] === true);
            
            if (hasPermission) {
                // Show the panel
                panel.style.display = '';
                panel.classList.remove('hidden-by-permission');
                console.log(` Showing panel: ${tabKey}`);
            } else {
                // Hide the panel
                panel.style.display = 'none';
                panel.classList.add('hidden-by-permission');
                console.log(` Hiding panel: ${tabKey}`);
            }
        });
    }

    // Public method to refresh permissions (call when user role changes)
    async refreshPermissions() {
        console.log(' Refreshing master menu permissions...');
        await this.loadUserPermissions();
        this.applyPermissions();
    }

    // Public method to check if user has specific permission
    hasPermission(permissionId) {
        return this.userPermissions[permissionId] === true;
    }

    // Public method to get user's visible tabs
    getVisibleTabs() {
        return Object.entries(this.masterTabs)
            .filter(([key, tab]) => tab.permissions.some(perm => this.userPermissions[perm]))
            .map(([key, tab]) => ({ key, name: tab.name, element: tab.element }));
    }
}

// Auto-initialize when script loads
window.masterMenuController = new MasterMenuController();

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = MasterMenuController;
}
