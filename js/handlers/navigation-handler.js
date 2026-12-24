// Navigation Handler for Dashboard
class NavigationHandler {
    constructor() {
        this.currentScreen = 'dashboard';
        this.init();
    }

    init() {
        this.setupNavigationHandlers();
        this.showDefaultScreen();
    }

    setupNavigationHandlers() {
        // Handle navigation clicks
        document.addEventListener('click', (e) => {
            const navItem = e.target.closest('.nav-item[data-section]');
            if (navItem) {
                e.preventDefault();
                const screenId = navItem.dataset.section;
                this.switchToScreen(screenId);
            }
        });
    }

    switchToScreen(screenId) {
        // Hide all screens
        document.querySelectorAll('.content-section').forEach(section => {
            section.style.display = 'none';
        });

        // Show target screen
        const targetScreen = document.getElementById(`${screenId}-section`);
        if (targetScreen) {
            targetScreen.style.display = 'block';
            this.currentScreen = screenId;
            this.updateActiveNavItem(screenId);
            this.updatePageTitle(screenId);
        } else {
            console.warn(`Screen not found: ${screenId}-section`);
        }
    }

    updateActiveNavItem(screenId) {
        // Remove active class from all nav items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });

        // Add active class to current nav item
        const activeItem = document.querySelector(`[data-section="${screenId}"]`);
        if (activeItem) {
            activeItem.classList.add('active');
        }
    }

    updatePageTitle(screenId) {
        const titles = {
            'home': 'Home',
            'management-desk': 'Management Desk',
            'dashboard': 'Dashboard',
            'user-management': 'User Management',
            'role-management': 'Role Management',
            'audit-logs': 'Audit Logs',
            'style-orders': 'Style Orders',
            'ta-templates': 'T&A Templates',
            'capacity-planning': 'Capacity Planning',
            'expenses': 'Expenses',
            'masters': 'Masters',
            'settings': 'Settings'
        };

        const title = titles[screenId] || 'Dashboard';
        document.title = `${title} - ERO`;

        // Update page header
        const pageHeader = document.querySelector('.page-header h1');
        if (pageHeader) {
            pageHeader.textContent = title;
        }
    }

    showDefaultScreen() {
        // Show dashboard by default
        this.switchToScreen('dashboard');
    }

    // Public method to programmatically navigate
    navigate(screenId) {
        this.switchToScreen(screenId);
    }

    // Get current screen
    getCurrentScreen() {
        return this.currentScreen;
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.navigationHandler = new NavigationHandler();
});

// Export for use in other modules
window.NavigationHandler = NavigationHandler;
