/**
 * Tab Management System
 * Handles tab switching and initialization across the application
 */

class TabManager {
  constructor() {
    this.initialized = false;
    this.tabInstances = new Map();
  }

  /**
   * Initialize all tab containers on the page
   */
  init() {
    if (this.initialized) return;
    
    // Find all tab containers
    const tabContainers = document.querySelectorAll('.tabs-container');
    
    tabContainers.forEach((container, index) => {
      const containerId = container.id || `tabs-${index}`;
      this.tabInstances.set(containerId, new TabContainer(container));
    });
    
    this.initialized = true;
    console.log('TabManager initialized with', this.tabInstances.size, 'tab containers');
  }

  /**
   * Switch to a specific tab in a container
   * @param {string} containerId - The ID of the tab container
   * @param {string} tabId - The ID of the tab to switch to
   */
  switchTab(containerId, tabId) {
    const container = this.tabInstances.get(containerId);
    if (container) {
      container.switchToTab(tabId);
    } else {
      console.warn(`Tab container not found: ${containerId}`);
    }
  }
}

class TabContainer {
  constructor(container) {
    this.container = container;
    this.id = container.id || `tabs-${Date.now()}`;
    this.tabs = [];
    this.panes = [];
    
    this.init();
  }

  init() {
    if (!this.container) return;

    // Find all tab buttons and panes
    this.tabs = Array.from(this.container.querySelectorAll('.tab-btn'));
    this.panes = Array.from(this.container.querySelectorAll('.tab-pane'));

    // Add click handlers
    this.tabs.forEach(tab => {
      tab.addEventListener('click', (e) => this.handleTabClick(e, tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.handleTabClick(e, tab);
        }
      });
    });

    // Show first tab by default if none is active
    const activeTab = this.tabs.find(tab => tab.classList.contains('active'));
    if (!activeTab && this.tabs.length > 0) {
      this.activateTab(this.tabs[0]);
    }
  }

  handleTabClick(e, tab) {
    e.preventDefault();
    e.stopPropagation();
    this.activateTab(tab);
  }

  activateTab(tab) {
    if (!tab) return;

    // Get the target tab ID
    const targetId = tab.getAttribute('data-tab') || 
                    tab.getAttribute('data-target') || 
                    tab.getAttribute('href')?.replace('#', '');

    if (!targetId) {
      console.warn('No target specified for tab', tab);
      return;
    }

    // Deactivate all tabs
    this.tabs.forEach(t => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });

    // Hide all panes
    this.panes.forEach(pane => {
      pane.style.display = 'none';
      pane.classList.remove('active');
    });

    // Activate the selected tab
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    tab.focus();

    // Show the corresponding pane
    const targetPane = document.getElementById(targetId);
    if (targetPane) {
      targetPane.style.display = 'block';
      targetPane.classList.add('active');
      
      // Store active tab in localStorage
      localStorage.setItem(`activeTab_${this.id}`, targetId);
      
      // Dispatch custom event
      const event = new CustomEvent('tabChanged', {
        detail: {
          tabId: targetId,
          tabElement: tab,
          paneElement: targetPane,
          container: this.container
        }
      });
      window.dispatchEvent(event);
    }
  }

  switchToTab(tabId) {
    const tab = this.tabs.find(t => {
      const tabTarget = t.getAttribute('data-tab') || 
                       t.getAttribute('data-target') || 
                       t.getAttribute('href')?.replace('#', '');
      return tabTarget === tabId;
    });
    
    if (tab) {
      this.activateTab(tab);
    } else {
      console.warn(`Tab not found: ${tabId}`);
    }
  }
}

// Create and export a singleton instance
const tabManager = new TabManager();

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => tabManager.init());
} else {
  tabManager.init();
}

// Make available globally
window.tabManager = tabManager;

export default tabManager;
  
  // Initialize all tab containers
  document.querySelectorAll('[data-tabs]').forEach(container => {
    if (!container._tabsInitialized) {
      const tabs = new Tabs(container);
      container._tabsInitialized = true;
      
      // Force show first tab if none is active
      const activeTabs = container.querySelectorAll('.tab-btn.active');
      if (activeTabs.length === 0 && tabs.tabButtons.length > 0) {
        tabs.showTab(tabs.tabButtons[0]);
      }
    }
  });
});

// File upload handling
document.addEventListener('DOMContentLoaded', function() {
  const fileInput = document.getElementById('company-logo');
  const fileNameDisplay = document.getElementById('file-name');
  
  if (fileInput && fileNameDisplay) {
    fileInput.addEventListener('change', function(e) {
      if (this.files && this.files.length > 0) {
        const file = this.files[0];
        const fileSizeMB = file.size / (1024 * 1024); // Convert to MB
        
        // Check file type
        const validTypes = ['image/jpeg', 'image/png', 'image/gif'];
        if (!validTypes.includes(file.type)) {
          alert('Please select a valid image file (JPG, PNG, or GIF)');
          this.value = '';
          fileNameDisplay.textContent = 'No file chosen';
          return;
        }
        
        // Check file size (max 2MB)
        if (fileSizeMB > 2) {
          alert('File size should not exceed 2MB');
          this.value = '';
          fileNameDisplay.textContent = 'No file chosen';
          return;
        }
        
        fileNameDisplay.textContent = file.name;
        
        // Optional: Preview the image
        const reader = new FileReader();
        reader.onload = function(e) {
          // You can add image preview functionality here if needed
          // For example: document.getElementById('logo-preview').src = e.target.result;
        };
        reader.readAsDataURL(file);
      }
    });
  }
  
  // Form submission handling
  const companyForm = document.getElementById('company-form');
  if (companyForm) {
    companyForm.addEventListener('submit', function(e) {
      e.preventDefault();
      
      // Basic form validation
      const companyName = document.getElementById('company-name').value.trim();
      const businessEmail = document.getElementById('business-email').value.trim();
      const gstNumber = document.getElementById('gst-number').value.trim();
      
      if (!companyName) {
        alert('Please enter company name');
        return;
      }
      
      if (!businessEmail) {
        alert('Please enter business email');
        return;
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
        alert('Please enter a valid email address');
        return;
      }
      
      // GST validation (basic format check for Indian GST)
      if (gstNumber && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstNumber)) {
        alert('Please enter a valid GST number');
        return;
      }
      
      // Collect form data
      const formData = new FormData();
      
      // Add file if selected
      if (fileInput.files.length > 0) {
        formData.append('logo', fileInput.files[0]);
      }
      
      // Add other form data
      formData.append('companyName', companyName);
      formData.append('businessEmail', businessEmail);
      formData.append('businessPhone', document.getElementById('business-phone').value.trim());
      formData.append('gstNumber', gstNumber);
      formData.append('streetAddress', document.getElementById('street-address').value.trim());
      formData.append('addressLine2', document.getElementById('address-line2').value.trim());
      formData.append('city', document.getElementById('city').value.trim());
      formData.append('state', document.getElementById('state').value.trim());
      formData.append('postalCode', document.getElementById('postal-code').value.trim());
      formData.append('country', document.getElementById('country').value);
      
      // Here you would typically send the data to your server
      console.log('Form data to be submitted:', Object.fromEntries(formData));
      
      // Show success message
      alert('Company information saved successfully!');
      
      // You can add AJAX/fetch code here to submit the form data to your server
      /*
      fetch('/api/company/update', {
        method: 'POST',
        body: formData
      })
      .then(response => response.json())
      .then(data => {
        alert('Company information saved successfully!');
      })
      .catch(error => {
        console.error('Error:', error);
        alert('An error occurred while saving. Please try again.');
      });
      */
    });
  }
});
