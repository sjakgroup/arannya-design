// menu-handler.js - Handles all menu interactions

document.addEventListener('DOMContentLoaded', function() {
    console.log('Menu handler initialized');
    
    // Initialize menu items
    const menuItems = document.querySelectorAll('.sidebar-menu a, .nav-link');
    const contentSections = document.querySelectorAll('.content-section');
    
    // Function to hide all content sections
    function hideAllSections() {
        contentSections.forEach(section => {
            section.style.display = 'none';
        });
    }
    
    // Function to show a specific section
    function showSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) {
            section.style.display = 'block';
            // Update URL without page reload
            history.pushState(null, '', `#${sectionId}`);
        }
    }
    
    // Add click event listeners to menu items
    menuItems.forEach(item => {
        item.addEventListener('click', function(e) {
            e.preventDefault();
            
            // Get the target section ID from data-target or href
            let targetId = this.getAttribute('data-target') || 
                          this.getAttribute('href')?.replace('#', '');
            
            if (!targetId) return;
            
            // Remove active class from all menu items
            menuItems.forEach(i => i.classList.remove('active'));
            
            // Add active class to clicked item
            this.classList.add('active');
            
            // Show the target section
            hideAllSections();
            showSection(targetId);
            
            // Trigger any section-specific initialization
            initializeSection(targetId);
        });
    });
    
    // Function to initialize section-specific functionality
    function initializeSection(sectionId) {
        console.log('Initializing section:', sectionId);
        
        switch(sectionId) {
            case 'user-management-section':
                // Initialize user management if the function exists
                if (typeof window.initializeUserManagement === 'function') {
                    window.initializeUserManagement();
                }
                break;
            case 'factories-section':
                // Initialize factories if the function exists
                if (typeof window.initializeFactories === 'function') {
                    window.initializeFactories();
                }
                break;
            // Add more sections as needed
        }
    }
    
    // Handle browser back/forward buttons
    window.addEventListener('popstate', function() {
        const sectionId = window.location.hash.replace('#', '');
        if (sectionId) {
            hideAllSections();
            showSection(sectionId);
            
            // Update active menu item
            menuItems.forEach(item => {
                const target = item.getAttribute('data-target') || 
                              item.getAttribute('href')?.replace('#', '');
                if (target === sectionId) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            });
        }
    });
    
    // Show the initial section based on URL hash or default to first section
    function showInitialSection() {
        const hash = window.location.hash.replace('#', '');
        const defaultSection = contentSections.length > 0 ? contentSections[0].id : null;
        
        hideAllSections();
        
        if (hash && document.getElementById(hash)) {
            showSection(hash);
        } else if (defaultSection) {
            showSection(defaultSection);
        }
    }
    
    // Initialize the page
    showInitialSection();
});

// Helper function to show a section by ID
export function showSectionById(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        document.querySelectorAll('.content-section').forEach(s => {
            s.style.display = 'none';
        });
        section.style.display = 'block';
        
        // Update URL
        history.pushState(null, '', `#${sectionId}`);
        
        // Update active menu item
        document.querySelectorAll('.sidebar-menu a, .nav-link').forEach(item => {
            const target = item.getAttribute('data-target') || 
                          item.getAttribute('href')?.replace('#', '');
            if (target === sectionId) {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });
        
        // Initialize the section
        if (typeof initializeSection === 'function') {
            initializeSection(sectionId);
        }
    }
}
