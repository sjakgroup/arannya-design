// fix-menu.js - Fixes menu functionality and ensures all menu items are clickable
document.addEventListener('DOMContentLoaded', function() {
    console.log('Menu fix script loaded');
    
    // Function to initialize menu functionality
    function initializeMenu() {
        // Get all menu items
        const menuItems = document.querySelectorAll('.sidebar-menu a, .nav-link, [data-target]');
        const contentSections = document.querySelectorAll('.content-section');
        
        // Function to hide all content sections
        function hideAllSections() {
            contentSections.forEach(section => {
                if (section) section.style.display = 'none';
            });
        }
        
        // Function to show a specific section
        function showSection(sectionId) {
            const section = document.getElementById(sectionId);
            if (section) {
                section.style.display = 'block';
                // Update URL without page reload
                window.history.pushState(null, '', `#${sectionId}`);
                console.log('Showing section:', sectionId);
            }
        }
        
        // Add click event listeners to menu items
        menuItems.forEach(item => {
            // Skip if already has a click handler
            if (item.hasAttribute('data-menu-handler')) return;
            
            item.setAttribute('data-menu-handler', 'true');
            
            item.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                
                // Get the target section ID from data-target or href
                let targetId = this.getAttribute('data-target') || 
                              this.getAttribute('href')?.replace('#', '');
                
                if (!targetId) {
                    console.warn('Menu item has no target:', this);
                    return;
                }
                
                console.log('Menu item clicked, target:', targetId);
                
                // Remove active class from all menu items
                menuItems.forEach(i => {
                    i.classList.remove('active');
                    i.setAttribute('aria-selected', 'false');
                });
                
                // Add active class to clicked item
                this.classList.add('active');
                this.setAttribute('aria-selected', 'true');
                
                // Show the target section
                hideAllSections();
                showSection(targetId);
                
                // Store the active section in session storage
                sessionStorage.setItem('activeSection', targetId);
            });
        });
        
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
                        item.setAttribute('aria-selected', 'true');
                    } else {
                        item.classList.remove('active');
                        item.setAttribute('aria-selected', 'false');
                    }
                });
            }
        });
        
        // Show the initial section based on URL hash or default to first section
        function showInitialSection() {
            const hash = window.location.hash.replace('#', '');
            const defaultSection = contentSections.length > 0 ? contentSections[0].id : null;
            const activeSection = sessionStorage.getItem('activeSection');
            
            hideAllSections();
            
            if (hash && document.getElementById(hash)) {
                showSection(hash);
                setActiveMenuItem(hash);
            } else if (activeSection && document.getElementById(activeSection)) {
                showSection(activeSection);
                setActiveMenuItem(activeSection);
            } else if (defaultSection) {
                showSection(defaultSection);
                setActiveMenuItem(defaultSection);
            }
        }
        
        // Helper function to set active menu item
        function setActiveMenuItem(sectionId) {
            menuItems.forEach(item => {
                const target = item.getAttribute('data-target') || 
                              item.getAttribute('href')?.replace('#', '');
                if (target === sectionId) {
                    item.classList.add('active');
                    item.setAttribute('aria-selected', 'true');
                } else {
                    item.classList.remove('active');
                    item.setAttribute('aria-selected', 'false');
                }
            });
        }
        
        // Initialize the page
        showInitialSection();
    }
    
    // Initialize the menu
    initializeMenu();
    
    // Re-initialize menu when dynamic content is loaded
    const initObserver = () => {
        try {
            const targetNode = document.body;
            
            // Ensure the target node exists and is a valid Node
            if (!targetNode) {
                console.warn('Target node for MutationObserver is null or undefined');
                return null;
            }
            
            if (!(targetNode instanceof Node)) {
                console.warn('Target node is not a valid DOM Node:', targetNode);
                return null;
            }
            
            // Check if the node is connected to the DOM
            if (!document.body.contains(targetNode)) {
                console.warn('Target node is not connected to the DOM');
                return null;
            }
            
            // Debounce function to prevent multiple rapid reinitializations
            const debounce = (func, delay) => {
                let timeoutId;
                return function() {
                    const context = this;
                    const args = arguments;
                    clearTimeout(timeoutId);
                    timeoutId = setTimeout(() => func.apply(context, args), delay);
                };
            };
            
            // Debounced menu initialization
            const debouncedInitializeMenu = debounce(() => {
                try {
                    console.log('Reinitializing menu due to DOM changes...');
                    initializeMenu();
                } catch (e) {
                    console.warn('Error in debounced menu initialization:', e);
                }
            }, 100);
            
            const observer = new MutationObserver((mutations) => {
                try {
                    let shouldReinitialize = false;
                    
                    mutations.forEach((mutation) => {
                        if (mutation.addedNodes && mutation.addedNodes.length > 0) {
                            shouldReinitialize = true;
                        }
                        
                        // Also check for attribute changes that might affect layout
                        if (mutation.type === 'attributes' && 
                            (mutation.attributeName === 'class' || 
                             mutation.attributeName === 'style')) {
                            shouldReinitialize = true;
                        }
                    });
                    
                    if (shouldReinitialize) {
                        debouncedInitializeMenu();
                    }
                } catch (error) {
                    console.warn('Error processing mutations:', error);
                }
            });
            
            // Configuration for the observer
            const config = {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['class', 'style']
            };
            
            // Start observing with error handling
            try {
                if (targetNode instanceof Node) {
                    observer.observe(targetNode, config);
                    console.log('MutationObserver started successfully');
                    return observer;
                } else {
                    console.warn('Cannot observe: target is not a valid Node', targetNode);
                    return null;
                }
            } catch (error) {
                console.error('Failed to start observing:', error);
                observer.disconnect();
                return null;
            }
            
        } catch (error) {
            console.error('Failed to initialize MutationObserver:', error);
            return null;
        }
    };
    
    // Initialize observer when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            const observer = initObserver();
            
            // Clean up observer when page unloads
            if (observer) {
                window.addEventListener('unload', () => {
                    observer.disconnect();
                });
            }
        });
    } else {
        const observer = initObserver();
        
        // Clean up observer when page unloads
        if (observer) {
            window.addEventListener('unload', () => {
                observer.disconnect();
            });
        }
    }
    
    // Make sure the menu is accessible
    document.addEventListener('keydown', function(e) {
        // Handle keyboard navigation for menu items
        if (e.key === 'Enter' || e.key === ' ') {
            const activeElement = document.activeElement;
            if (activeElement && (activeElement.matches('.sidebar-menu a, .nav-link, [data-target]'))) {
                activeElement.click();
            }
        }
    });
    
    console.log('Menu fix script initialized');
});

// Function to show a specific section programmatically
function showSectionById(sectionId) {
    const section = document.getElementById(sectionId);
    if (section) {
        // Hide all sections
        document.querySelectorAll('.content-section').forEach(s => {
            s.style.display = 'none';
        });
        
        // Show the target section
        section.style.display = 'block';
        
        // Update URL
        window.history.pushState(null, '', `#${sectionId}`);
        
        // Update active menu item
        const menuItems = document.querySelectorAll('.sidebar-menu a, .nav-link, [data-target]');
        menuItems.forEach(item => {
            const target = item.getAttribute('data-target') || 
                          item.getAttribute('href')?.replace('#', '');
            if (target === sectionId) {
                item.classList.add('active');
                item.setAttribute('aria-selected', 'true');
            } else {
                item.classList.remove('active');
                item.setAttribute('aria-selected', 'false');
            }
        });
        
        // Store the active section
        sessionStorage.setItem('activeSection', sectionId);
        
        return true;
    }
    return false;
}
