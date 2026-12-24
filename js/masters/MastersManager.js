 export class MastersManager {
  constructor() {
    this.initializeTabs();
    this.initializeEventListeners();
  }

  initializeTabs() {
    // Initialize tab switching
    const tabButtons = document.querySelectorAll('.masters-tab');
    tabButtons.forEach(button => {
      button.addEventListener('click', (e) => {
        const tabId = e.currentTarget.getAttribute('data-tab');
        this.switchTab(tabId);
      });
    });
  }

  initializeEventListeners() {
    // Search functionality
    const searchInput = document.querySelector('.masters-search input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.handleSearch(e.target.value);
      });
    }

    // Add New button
    const addButton = document.querySelector('.masters-add-btn');
    if (addButton) {
      addButton.addEventListener('click', () => {
        this.handleAddNew();
      });
    }
  }

  switchTab(tabId) {
    // Update active tab
    document.querySelectorAll('.masters-tab').forEach(tab => {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === tabId);
    });

    // Show corresponding content
    document.querySelectorAll('.masters-tab-pane').forEach(pane => {
      pane.style.display = pane.id === tabId ? 'block' : 'none';
    });

    // Load data for the selected tab
    this.loadTabData(tabId);
  }

  async loadTabData(tabId) {
    const contentDiv = document.getElementById(tabId);
    if (!contentDiv) return;

    try {
      // Show loading state
      contentDiv.innerHTML = `
        <div class="masters-loading">
          <div class="spinner-border text-primary" role="status">
            <span class="visually-hidden">Loading...</span>
          </div>
          <p>Loading ${tabId.replace('-', ' ')}...</p>
        </div>
      `;

      // Here you would fetch data from your API
      // For now, we'll simulate an API call
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Update content based on tab
      switch(tabId) {
        case 'departments':
          this.renderDepartments(contentDiv);
          break;
        case 'system-roles':
          this.renderSystemRoles(contentDiv);
          break;
        // Add more cases for other tabs
        default:
          contentDiv.innerHTML = `
            <div class="masters-empty">
              <i class="fas fa-cog"></i>
              <h4>${tabId.replace('-', ' ').charAt(0).toUpperCase() + tabId.replace('-', ' ').slice(1)}</h4>
              <p>This section is under development</p>
            </div>
          `;
      }
    } catch (error) {
      console.error(`Error loading ${tabId} data:`, error);
      contentDiv.innerHTML = `
        <div class="alert alert-danger">
          <i class="fas fa-exclamation-triangle me-2"></i>
          Failed to load ${tabId.replace('-', ' ')}. Please try again later.
        </div>
      `;
    }
  }

  renderMachineList(container) {
    // Example data - replace with actual API call
    const machines = [
      { id: 1, name: 'Sewing Machine 1', status: 'active', lastMaintenance: '2023-10-15' },
      { id: 2, name: 'Cutting Machine 1', status: 'maintenance', lastMaintenance: '2023-09-20' },
      { id: 3, name: 'Packing Machine 1', status: 'inactive', lastMaintenance: '2023-10-01' },
    ];

    container.innerHTML = `
      <div class="table-responsive">
        <table class="masters-table">
          <thead>
            <tr>
              <th>Machine Name</th>
              <th>Status</th>
              <th>Last Maintenance</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${machines.map(machine => `
              <tr>
                <td>${machine.name}</td>
                <td>
                  <span class="status-badge ${machine.status === 'active' ? 'status-active' : 
                    machine.status === 'maintenance' ? 'status-warning' : 'status-inactive'}">
                    ${machine.status.charAt(0).toUpperCase() + machine.status.slice(1)}
                  </span>
                </td>
                <td>${machine.lastMaintenance}</td>
                <td class="text-end">
                  <button class="btn btn-sm btn-outline-primary me-1 edit-machine" data-id="${machine.id}">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-danger delete-machine" data-id="${machine.id}">
                    <i class="fas fa-trash"></i>
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  renderDepartments(container) {
    // Example data - replace with actual API call
    const departments = [
      { id: 1, name: 'Production', code: 'DEPT-001', manager: 'John Doe', status: true },
      { id: 2, name: 'Quality Control', code: 'DEPT-002', manager: 'Jane Smith', status: true },
      { id: 3, name: 'Maintenance', code: 'DEPT-003', manager: 'Robert Johnson', status: false },
    ];

    container.innerHTML = `
      <div class="table-responsive">
        <table class="masters-table">
          <thead>
            <tr>
              <th>Department Code</th>
              <th>Department Name</th>
              <th>Manager</th>
              <th>Status</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${departments.map(dept => `
              <tr>
                <td>${dept.code}</td>
                <td>${dept.name}</td>
                <td>${dept.manager}</td>
                <td>
                  <span class="status-badge ${dept.status ? 'status-active' : 'status-inactive'}">
                    ${dept.status ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td class="text-end">
                  <button class="btn btn-sm btn-outline-primary me-1 edit-department" data-id="${dept.id}">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-danger delete-department" data-id="${dept.id}">
                    <i class="fas fa-trash"></i>
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  handleSearch(query) {
    console.log('Searching for:', query);
    // Implement search functionality
    // This would typically filter the current view's data
  }

  handleAddNew() {
    const activeTab = document.querySelector('.masters-tab.active')?.getAttribute('data-tab');
    console.log('Add new item in:', activeTab);
    
    // Show appropriate form/modal based on active tab
    switch(activeTab) {
      case 'departments':
        this.showDepartmentModal();
        break;
      case 'system-roles':
        this.showSystemRoleModal();
        break;
      default:
        alert(`Add new item in ${activeTab}`);
    }
  }

  showDepartmentModal(departmentId = null) {
    // Implementation for showing department add/edit modal
    console.log('Showing department modal for ID:', departmentId);
    // Add modal implementation here
  }

  showMachineModal(machineId = null) {
    // Implementation for showing machine add/edit modal
    console.log('Showing machine modal for ID:', machineId);
    // Add modal implementation here
  }

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <i class="fas ${type === 'success' ? 'fa-check-circle' : 
        type === 'error' ? 'fa-exclamation-circle' : 
        type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i>
      <div class="toast-body">
        <div class="toast-title">${type.charAt(0).toUpperCase() + type.slice(1)}</div>
        <div class="toast-message">${message}</div>
      </div>
    `;
    
    const container = document.querySelector('.toast-container');
    if (!container) {
      const toastContainer = document.createElement('div');
      toastContainer.className = 'toast-container';
      document.body.appendChild(toastContainer);
      container = toastContainer;
    }
    
    container.appendChild(toast);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.addEventListener('transitionend', () => toast.remove());
    }, 5000);
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.mastersManager = new MastersManager();
});
