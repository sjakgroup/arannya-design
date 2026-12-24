// New Tab Manager with Strict Visibility Control
function initializeTabManager(force = false) {
  // Prevent multiple initializations unless forced
  if (window.tabManagerInitialized && !force) {
    console.log('Tab manager already initialized, skipping...');
    return;
  }
  
  console.log('Initializing tab manager...');
  
  // Mark that the tab manager is ready
  window.tabManagerReady = true;
  window.tabManagerInitialized = true;
  
  // Initialize all tab containers
  const containers = document.querySelectorAll('.tabs-container');
  if (containers.length === 0) {
    console.log('No tab containers found, will retry...');
    setTimeout(() => initializeTabManager(true), 100); // Retry after a short delay
    return;
  }

  console.log(`Found ${containers.length} tab containers`);
  
  // Add a small delay to ensure DOM is ready
  setTimeout(() => {
    initializeContainers(containers);
  }, 50);
}

function initializeContainers(containers) {
  // Initialize each tab container
  containers.forEach((container, index) => {
    const sectionId = container.closest('.content-section')?.id || `section-${index}`;
    console.log(`Initializing tab container in ${sectionId}`);
    
    // Add a longer delay for settings-section to ensure DOM is fully ready
    const delay = sectionId === 'settings-section' ? 500 : 50;
    
    setTimeout(() => {
      const tabButtons = container.querySelectorAll('.tab-btn');
      // Look for panels in tabs-content within the same container
      const tabsContent = container.querySelector('.tabs-content');
      const panels = tabsContent ? tabsContent.querySelectorAll('.tab-pane') : container.querySelectorAll('.tab-pane');
      const currentSectionId = container.closest('.content-section')?.id || 'unknown';
      console.log('Tabs content element:', tabsContent);
      console.log('Container element:', container);
      
      // Debug: Check if tabs-content exists and what it contains
      if (tabsContent) {
        console.log('Tabs-content found. Direct children:', tabsContent.children.length);
        const allTabPanes = tabsContent.querySelectorAll('.tab-pane');
        console.log('All tab panes in tabs-content:', allTabPanes.length);
        allTabPanes.forEach((pane, i) => {
          console.log(`  Tab pane ${i}: id="${pane.id}", class="${pane.className}"`);
        });
      } else {
        console.log('No tabs-content found in container');
        // Fallback: look for tab-panes anywhere in container
        const allPanes = container.querySelectorAll('.tab-pane');
        console.log('Fallback search found panes:', allPanes.length);
      }
      
      // Debug: List all found panels
      panels.forEach((panel, panelIndex) => {
        console.log(`Panel ${panelIndex}: ID="${panel.id}", class="${panel.className}"`);
      });
      
      // Check for overlays covering the tabs
      const tabHeader = container.querySelector('.tabs-header');
      if (tabHeader) {
        const rect = tabHeader.getBoundingClientRect();
        console.log(`Tab header position:`, rect);
        
        // Check what's at this position
        const elementsAtPoint = document.elementsFromPoint(rect.left + 10, rect.top + 10);
        console.log(`Elements at tab header position:`, elementsAtPoint);
        
        elementsAtPoint.forEach((el, i) => {
          const style = window.getComputedStyle(el);
          console.log(`Element ${i}:`, {
            tagName: el.tagName,
            className: el.className,
            zIndex: style.zIndex,
            pointerEvents: style.pointerEvents,
            position: style.position,
            display: style.display
          });
        });
      }
      
      // First, hide all panels and remove active classes for this container
      panels.forEach(panel => {
        console.log(`Initial hiding panel: ${panel.id}`);
        panel.style.display = 'none';
        panel.style.visibility = 'hidden';
        panel.style.position = 'absolute';
        panel.style.opacity = '0';
        panel.style.pointerEvents = 'none';
        panel.classList.remove('active');
      });
      
      // Deactivate all tabs in this container
      const tabs = container.querySelectorAll('.tab-btn');
      // Use the already declared tabsContent and panels variables
      console.log(`Found ${tabs.length} tabs and ${panels.length} panels`);
      
      // Deactivate all tabs in this container
      tabs.forEach(tab => {
        tab.classList.remove('active');
        tab.setAttribute('aria-selected', 'false');
      });
    
    // Show selected tab and activate its button
    function showTab(container, tabId) {
      console.log(`showTab called with tabId: ${tabId}`);
      
      // Hide all panels in this container
      const panels = container.querySelectorAll('.tab-pane');
      panels.forEach(panel => {
        console.log(`Hiding panel: ${panel.id}`);
        // Use consistent hiding method
        panel.style.display = 'none';
        panel.style.visibility = 'hidden';
        panel.style.position = 'absolute';
        panel.style.opacity = '0';
        panel.style.pointerEvents = 'none';
        panel.classList.remove('active');
      });
      
      // Deactivate all tabs in this container
      const tabs = container.querySelectorAll('.tab-btn');
      tabs.forEach(tab => {
        tab.classList.remove('active');
        tab.setAttribute('aria-selected', 'false');
      });
      
      // Show selected tab and activate its button
      const panel = document.getElementById(tabId);
      const tab = container.querySelector(`[data-tab="${tabId}"]`);
      
      console.log(`Looking for panel with ID: ${tabId}`);
      console.log(`Looking for tab with data-tab: ${tabId}`);
      console.log('Found panel:', panel);
      console.log('Found tab:', tab);
      
      if (panel) {
        console.log(`Showing panel: ${tabId}`);
        // Reset all inline styles first
        panel.style.display = '';
        panel.style.visibility = '';
        panel.style.position = '';
        panel.style.opacity = '';
        panel.style.pointerEvents = '';
        panel.classList.add('active');
        
        // Scroll to top
        window.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      } else {
        console.error(`Panel not found for tab: ${tabId}`);
      }
      
      if (tab) {
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
      } else {
        console.warn(`Tab button not found for tab: ${tabId}`);
        // Try to find any tab button in this container and activate the first one
        const anyTab = container.querySelector('.tab-btn');
        if (anyTab) {
          const fallbackTabId = anyTab.getAttribute('data-tab');
          if (fallbackTabId && fallbackTabId !== tabId) {
            console.log(`Trying fallback tab: ${fallbackTabId}`);
            showTab(container, fallbackTabId);
            return;
          }
        }
      }
      
      // Store active tab per section
      const currentSectionId = container.closest('.content-section')?.id || 'unknown';
      localStorage.setItem(`activeTab_${currentSectionId}`, tabId);
    }
  
    // Add click handlers to all tab buttons in this container
    tabButtons.forEach((tab, index) => {
      console.log(`Setting up click handler for tab ${index}: ${tab.getAttribute('data-tab')}`);
      
      // Check if the tab is clickable
      const computedStyle = window.getComputedStyle(tab);
      console.log(`Tab computed style pointer-events: ${computedStyle.pointerEvents}`);
      console.log(`Tab computed style z-index: ${computedStyle.zIndex}`);
      console.log(`Tab computed style position: ${computedStyle.position}`);
      console.log(`Tab computed style display: ${computedStyle.display}`);
      
      // Check if any parent has pointer-events: none
      let parent = tab.parentElement;
      while (parent) {
        const parentStyle = window.getComputedStyle(parent);
        if (parentStyle.pointerEvents === 'none') {
          console.log(`Parent with pointer-events: none found:`, parent);
        }
        parent = parent.parentElement;
      }
      
      // Remove any existing click handlers to prevent duplicates
      const newTab = tab.cloneNode(true);
      tab.parentNode.replaceChild(newTab, tab);
      
      newTab.addEventListener('click', function(e) {
        console.log('=== TAB CLICKED ===');
        console.log('Event:', e);
        console.log('This:', this);
        console.log('Data-tab:', this.getAttribute('data-tab'));
        
        e.preventDefault();
        e.stopPropagation();
        
        const tabId = this.getAttribute('data-tab');
        console.log(`Tab clicked: ${tabId} in ${currentSectionId}`);
        
        // Remove visual feedback alert - tabs should switch smoothly
        
        showTab(container, tabId);
      });
    });
    
    // Initial load for this container
    let defaultTab = 'company';
    
    // Set different default tabs for different sections
    if (currentSectionId === 'masters-section') {
      defaultTab = 'departments';
} else if (currentSectionId === 'settings-section') {
      defaultTab = 'company';
    }
    
    const tabId = window.location.hash.substring(1) || 
                 localStorage.getItem(`activeTab_${currentSectionId}`) || 
                 defaultTab;
    
    // Small delay to ensure all elements are loaded
    setTimeout(() => {
      console.log(`Initial load - showing tab: ${tabId} in ${currentSectionId}`);
      try {
        showTab(container, tabId);
      } catch (error) {
        console.error('Error showing tab:', error);
        // Try to show the first available tab if the default one fails
        if (tabButtons.length > 0) {
          const firstTabId = tabButtons[0].getAttribute('data-tab');
          if (firstTabId) {
            console.log(`Falling back to first tab: ${firstTabId}`);
            showTab(container, firstTabId);
          }
        }
      }
    });
    }); // End of setTimeout
  }); // End of containers.forEach
  
  console.log('Tab manager initialization complete');
}

// Initialize tab manager when document is ready
function initTabManagerOnReady() {
  // Initialize immediately if document is already loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeTabManager);
  } else {
    initializeTabManager();
  }

  // Re-initialize tab manager when navigating to different sections
  document.addEventListener('click', (e) => {
    try {
      const tabBtn = e.target.closest('.tab-btn');
      const navLink = e.target.closest('.nav-link');
      
      if (navLink && navLink.getAttribute('data-section')) {
        // When clicking a section link, reinitialize tab manager after a short delay
        // to ensure the new section is fully loaded
        setTimeout(() => {
          initializeTabManager(true);
        }, 100);
      } else if (tabBtn) {
        // For tab buttons, ensure the tab manager is initialized
        const container = tabBtn.closest('.tabs-container');
        if (container) {
          initializeTabManager(true);
        }
      }
    } catch (error) {
      console.error('Error handling tab manager click event:', error);
    }
  });

  // Add error boundary for tab switching
  window.addEventListener('error', (event) => {
    if (event.message && event.message.includes('observe') && event.message.includes('MutationObserver')) {
      console.warn('MutationObserver error caught, attempting to recover...');
      event.preventDefault();
      // Try to reinitialize the tab manager
      setTimeout(() => {
        initializeTabManager(true);
      }, 100);
    }
  });
}

// Start the initialization
initTabManagerOnReady();

// Make initializeTabManager available globally for manual initialization if needed
window.initializeTabManager = initializeTabManager;
