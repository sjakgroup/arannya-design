// Dashboard Improvements
class DashboardEnhancer {
  constructor() {
    this.initializeComponents();
    this.setupEventListeners();
    this.initializeLazyLoading();
    this.initializeTooltips();
    this.initializeModals();
    this.initializeTabs();
    this.setupFormValidations();
    this.initializeDataTables();
    this.setupResponsiveElements();
  }

  initializeComponents() {
    // Initialize components only if they exist on the page
    this.components = {
      factorySelector: document.getElementById('factory-selector-container'),
      userProfile: document.querySelector('.user-profile'),
      modals: document.querySelectorAll('.modal'),
      tabs: {
        container: document.querySelector('.tabs-container'),
        headers: document.querySelectorAll('.tabs-header .tab-btn'),
        panes: document.querySelectorAll('.tabs-content .tab-pane')
      },
      forms: {
        userForm: document.getElementById('addUserForm'),
        companyForm: document.getElementById('company-form')
      },
      tables: document.querySelectorAll('.data-table')
    };
  }

  setupEventListeners() {
    // Toggle sidebar
    const sidebarToggle = document.querySelector('.sidebar-toggle');
    if (sidebarToggle) {
      sidebarToggle.addEventListener('click', () => {
        document.body.classList.toggle('sidebar-collapsed');
      });
    }

    // Handle tab switching
    if (this.components.tabs.headers.length) {
      this.components.tabs.headers.forEach(header => {
        header.addEventListener('click', (e) => {
          e.preventDefault();
          const tabId = header.getAttribute('data-tab');
          this.switchTab(tabId);
        });
      });
    }

    // Initialize all tooltips
    if (window.bootstrap && window.bootstrap.Tooltip) {
      const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
      tooltipTriggerList.map(function (tooltipTriggerEl) {
        return new window.bootstrap.Tooltip(tooltipTriggerEl);
      });
    }
  }

  initializeLazyLoading() {
    // Lazy load images
    if ('loading' in HTMLImageElement.prototype) {
      const images = document.querySelectorAll('img[loading="lazy"]');
      images.forEach(img => {
        img.src = img.dataset.src;
      });
    } else {
      // Fallback for browsers that don't support native lazy loading
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/lazysizes/5.3.2/lazysizes.min.js';
      document.body.appendChild(script);
    }
  }

  initializeTooltips() {
    // Initialize tooltips using Tippy.js if available
    if (window.tippy) {
      tippy('[data-tippy-content]', {
        animation: 'fade',
        arrow: true,
        theme: 'light',
        delay: [100, 0]
      });
    }
  }

  initializeModals() {
    // Close modals when clicking outside
    this.components.modals.forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.style.display = 'none';
        }
      });
    });

    // Close buttons for modals
    document.querySelectorAll('.modal .close, .modal .close-modal').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal');
        if (modal) modal.style.display = 'none';
      });
    });
  }

  initializeTabs() {
    // Activate first tab by default if none is active
    if (!document.querySelector('.tab-btn.active') && this.components.tabs.headers[0]) {
      this.components.tabs.headers[0].classList.add('active');
      const firstTabId = this.components.tabs.headers[0].getAttribute('data-tab');
      const firstPane = document.getElementById(firstTabId);
      if (firstPane) firstPane.style.display = 'block';
    }
  }

  switchTab(tabId) {
    // Hide all tab panes
    this.components.tabs.panes.forEach(pane => {
      pane.style.display = 'none';
    });

    // Remove active class from all tab buttons
    this.components.tabs.headers.forEach(header => {
      header.classList.remove('active');
    });

    // Show the selected tab pane and mark its header as active
    const selectedPane = document.getElementById(tabId);
    const selectedHeader = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    
    if (selectedPane) selectedPane.style.display = 'block';
    if (selectedHeader) selectedHeader.classList.add('active');

    // Trigger custom event for tab change
    window.dispatchEvent(new CustomEvent('tabChanged', { detail: { tabId } }));
  }

  setupFormValidations() {
    // Initialize form validations
    if (this.components.forms.userForm) {
      this.components.forms.userForm.addEventListener('submit', (e) => {
        if (!this.validateForm(this.components.forms.userForm)) {
          e.preventDefault();
        }
      });
    }

    if (this.components.forms.companyForm) {
      this.components.forms.companyForm.addEventListener('submit', (e) => {
        if (!this.validateForm(this.components.forms.companyForm)) {
          e.preventDefault();
        }
      });
    }
  }

  validateForm(form) {
    let isValid = true;
    const requiredFields = form.querySelectorAll('[required]');
    
    requiredFields.forEach(field => {
      if (!field.value.trim()) {
        this.showError(field, 'This field is required');
        isValid = false;
      } else {
        this.clearError(field);
      }

      // Email validation
      if (field.type === 'email' && field.value) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(field.value)) {
          this.showError(field, 'Please enter a valid email address');
          isValid = false;
        }
      }
    });

    return isValid;
  }

  showError(field, message) {
    const formGroup = field.closest('.form-group') || field.closest('.form-field');
    if (!formGroup) return;

    let errorElement = formGroup.querySelector('.error-message');
    if (!errorElement) {
      errorElement = document.createElement('div');
      errorElement.className = 'error-message text-danger mt-1';
      formGroup.appendChild(errorElement);
    }
    
    errorElement.textContent = message;
    field.classList.add('is-invalid');
  }

  clearError(field) {
    const formGroup = field.closest('.form-group') || field.closest('.form-field');
    if (!formGroup) return;

    const errorElement = formGroup.querySelector('.error-message');
    if (errorElement) {
      errorElement.remove();
    }
    
    field.classList.remove('is-invalid');
  }

  initializeDataTables() {
    // Initialize DataTables if available
    if (window.DataTable && this.components.tables.length) {
      this.components.tables.forEach(table => {
        if (!table.classList.contains('no-datatable')) {
          new DataTable(table, {
            responsive: true,
            pageLength: 10,
            lengthMenu: [5, 10, 25, 50, 100],
            language: {
              search: "_INPUT_",
              searchPlaceholder: "Search...",
              lengthMenu: "Show _MENU_ entries",
              info: "Showing _START_ to _END_ of _TOTAL_ entries",
              infoEmpty: "No entries found",
              infoFiltered: "(filtered from _MAX_ total entries)",
              paginate: {
                first: "First",
                last: "Last",
                next: "Next",
                previous: "Previous"
              }
            }
          });
        }
      });
    }
  }

  setupResponsiveElements() {
    // Make tables responsive
    this.components.tables.forEach(table => {
      const wrapper = document.createElement('div');
      wrapper.className = 'table-responsive';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    });

    // Handle responsive menu toggle
    const menuToggle = document.querySelector('.menu-toggle');
    if (menuToggle) {
      menuToggle.addEventListener('click', () => {
        document.body.classList.toggle('menu-open');
      });
    }
  }

  // Utility method to show loading state
  static showLoading(element, show = true) {
    if (!element) return;
    
    const loadingClass = 'is-loading';
    if (show) {
      element.classList.add(loadingClass);
      element.setAttribute('disabled', 'disabled');
    } else {
      element.classList.remove(loadingClass);
      element.removeAttribute('disabled');
    }
  }

  // Utility method to show toast notifications
  static showToast(message, type = 'info', duration = 5000) {
    const toast = document.createElement('div');
    toast.className = `toast-notification toast-${type}`;
    toast.innerHTML = `
      <div class="toast-message">${message}</div>
      <button class="toast-close">&times;</button>
    `;
    
    document.body.appendChild(toast);
    
    // Add show class after a small delay for animation
    setTimeout(() => toast.classList.add('show'), 10);
    
    // Auto remove after duration
    const timeout = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, duration);
    
    // Close button
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
      clearTimeout(timeout);
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    });
  }
}

// Initialize when DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
  window.dashboardEnhancer = new DashboardEnhancer();
  
  // Show a welcome message
  DashboardEnhancer.showToast('Dashboard initialized successfully', 'success');
});
