import { supabase } from '../supabaseClient.js';

export class MastersManager {
  constructor() {
    console.log('Initializing MastersManager...');
    this.currentTab = 'departments'; // Default tab
    this.initializeTabs();
    this.initializeEventListeners();
    this.loadInitialData();
  }

  initializeEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        const tabName = e.currentTarget.getAttribute('data-tab');
        this.switchTab(tabName);
      });
    });

    // Search functionality
    const searchInput = document.querySelector('.tabs-container input[type="search"]');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.handleSearch(e.target.value);
      });
    }

    // Add New button
    const addButton = document.querySelector('.tabs-container .btn-primary');
    if (addButton) {
      addButton.addEventListener('click', () => {
        this.handleAddNew();
      });
    }
  }

  initializeTabs() {
    // Show the first tab by default if no tab is active
    const activeTab = document.querySelector('.tab-btn.active');
    if (activeTab) {
      this.switchTab(activeTab.getAttribute('data-tab'));
    } else if (document.querySelector('.tab-btn')) {
      this.switchTab(document.querySelector('.tab-btn').getAttribute('data-tab'));
    }
  }

  switchTab(tabName) {
    console.log(`Switching to tab: ${tabName}`);
    this.currentTab = tabName;
    
    // Update active tab
    document.querySelectorAll('.tab-btn').forEach(tab => {
      const isActive = tab.getAttribute('data-tab') === tabName;
      tab.classList.toggle('active', isActive);
    });

    // Show corresponding content
    document.querySelectorAll('.tab-pane').forEach(pane => {
      pane.style.display = pane.id === tabName ? 'block' : 'none';
    });

    // Load data for the selected tab
    this.loadTabData(tabName);
  }

  async loadInitialData() {
    try {
      // Load data for the current tab
      await this.loadTabData(this.currentTab);
    } catch (error) {
      console.error('Error loading initial data:', error);
      this.showError('Failed to load data. Please try again.');
    }
  }

  async loadTabData(tabName) {
    console.log(`Loading data for ${tabName}...`);
    const contentDiv = document.getElementById(tabName);
    if (!contentDiv) return;

    try {
      // Show loading state
      const loadingId = `${tabName}-loading`;
      let loadingDiv = document.getElementById(loadingId);
      
      if (!loadingDiv) {
        loadingDiv = document.createElement('div');
        loadingDiv.id = loadingId;
        loadingDiv.className = 'loading-state';
        loadingDiv.innerHTML = `
          <div class="text-center py-4">
            <div class="spinner-border text-primary" role="status">
              <span class="visually-hidden">Loading...</span>
            </div>
            <p class="mt-2">Loading ${tabName.replace('-', ' ')} data...</p>
          </div>
        `;
        contentDiv.innerHTML = '';
        contentDiv.appendChild(loadingDiv);
      }

      // Here you would load data specific to the tab from Supabase
      // Example:
      // const { data, error } = await supabase
      //   .from(tabName)
      //   .select('*')
      //   .order('created_at', { ascending: false });
      
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // For now, just show a message
      contentDiv.innerHTML = `
        <div class="alert alert-info">
          <i class="fas fa-info-circle me-2"></i>
          ${tabName.replace('-', ' ').charAt(0).toUpperCase() + tabName.replace('-', ' ').slice(1)} content will be loaded here.
        </div>
      `;
      
    } catch (error) {
      console.error(`Error loading ${tabName} data:`, error);
      contentDiv.innerHTML = `
        <div class="alert alert-danger">
          <i class="fas fa-exclamation-triangle me-2"></i>
          Failed to load ${tabName.replace('-', ' ')} data. Please try again later.
        </div>
      `;
    }
  }

  handleAddNew() {
    console.log(`Add new item in ${this.currentTab}`);
    // Show appropriate form/modal based on current tab
    switch(this.currentTab) {
      case 'departments':
        // Show add department modal
        const addDeptModal = new bootstrap.Modal(document.getElementById('addDepartmentModal'));
        addDeptModal.show();
        break;
      case 'system-roles':
        // Show add role modal
        document.getElementById('modalRoleTitle').textContent = 'Add New Role';
        document.getElementById('roleForm').reset();
        document.getElementById('roleId').value = '';
        const roleModal = new bootstrap.Modal(document.getElementById('roleModal'));
        roleModal.show();
        break;
      // Add more cases for other tabs
      default:
        alert(`Add new item in ${this.currentTab}`);
    }
  }

  handleSearch(query) {
    console.log(`Searching in ${this.currentTab} for:`, query);
    // Implement search functionality for the current tab
    // This would typically filter the displayed items
  }

  showError(message) {
    console.error('Error:', message);
    // You can replace this with a toast notification
    const toast = document.createElement('div');
    toast.className = 'toast align-items-center text-white bg-danger border-0 position-fixed bottom-0 end-0 m-3';
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          <i class="fas fa-exclamation-circle me-2"></i>
          ${message}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    document.body.appendChild(toast);
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
    
    // Remove toast after it's hidden
    toast.addEventListener('hidden.bs.toast', () => {
      toast.remove();
    });
  }

  showSuccess(message) {
    console.log('Success:', message);
    // You can replace this with a toast notification
    const toast = document.createElement('div');
    toast.className = 'toast align-items-center text-white bg-success border-0 position-fixed bottom-0 end-0 m-3';
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');
    toast.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          <i class="fas fa-check-circle me-2"></i>
          ${message}
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    document.body.appendChild(toast);
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
    
    // Remove toast after it's hidden
    toast.addEventListener('hidden.bs.toast', () => {
      toast.remove();
    });
  }
}

// Initialize the manager when the DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
  // Only initialize if we're on the masters page
  if (document.getElementById('page-masters')) {
    window.mastersManager = new MastersManager();
  }
});
