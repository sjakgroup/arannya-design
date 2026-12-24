// Factory List Loader for Masters Section
class FactoryListLoader {
  constructor() {
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    
    console.log('Initializing Factory List Loader...');
    
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.setupFactoryList());
    } else {
      this.setupFactoryList();
    }
    
    this.initialized = true;
  }

  async setupFactoryList() {
    // Check if factory recruitment tab exists
    const factoryTab = document.getElementById('factory-recruitment');
    if (!factoryTab) {
      console.log('Factory recruitment tab not found');
      return;
    }

    // Replace coming-soon content with factory list
    const comingSoon = factoryTab.querySelector('.coming-soon');
    if (comingSoon) {
      comingSoon.outerHTML = `
        <div class="factory-list-container">
          <div class="section-header">
            <h2>Factory List</h2>
            <p class="text-muted">Manage factory locations and recruitment</p>
            <button class="btn btn-primary" id="addFactoryBtn">
              <i class="fas fa-plus"></i> Add Factory
            </button>
          </div>
          
          <div class="card">
            <div class="card-body">
              <div class="table-responsive">
                <table class="table table-hover">
                  <thead>
                    <tr>
                      <th>Factory Name</th>
                      <th>Location</th>
                      <th>Contact Person</th>
                      <th>Phone</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody id="factoryTableBody">
                    <tr>
                      <td colspan="6" class="text-center py-4">
                        <div class="spinner-border text-primary" role="status">
                          <span class="visually-hidden">Loading...</span>
                        </div>
                        <p class="mt-2">Loading factory list...</p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // Load factory data
    await this.loadFactoryData();
    
    // Setup event listeners
    this.setupEventListeners();
  }

  async loadFactoryData() {
    try {
      console.log('Loading factory data...');
      
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;

      // Get user's profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('company_id')
        .eq('auth_user_id', user.id)
        .single();

      if (profileError || !profile) {
        console.error('No profile found:', profileError);
        this.showEmptyState();
        return;
      }

      // Load factories
      const { data: factories, error } = await supabase
        .from('factories')
        .select('*')
        .eq('company_id', profile.company_id)
        .order('name');

      if (error) throw error;

      console.log(`Loaded ${factories?.length || 0} factories`);
      
      this.renderFactoryList(factories || []);

    } catch (error) {
      console.error('Error loading factory data:', error);
      this.showErrorState(error.message);
    }
  }

  renderFactoryList(factories) {
    const tbody = document.getElementById('factoryTableBody');
    if (!tbody) return;

    if (factories.length === 0) {
      this.showEmptyState();
      return;
    }

    tbody.innerHTML = factories.map(factory => `
      <tr>
        <td>
          <div class="d-flex align-items-center">
            <div class="factory-avatar me-3">
              <i class="fas fa-industry"></i>
            </div>
            <div>
              <h6 class="mb-0">${factory.name}</h6>
              <small class="text-muted">${factory.address || 'No address'}</small>
            </div>
          </div>
        </td>
        <td>${factory.location || 'N/A'}</td>
        <td>${factory.contact_person || 'N/A'}</td>
        <td>${factory.contact_phone || 'N/A'}</td>
        <td>
          <span class="badge ${factory.status === 'active' ? 'bg-success' : 'bg-secondary'}">
            ${factory.status || 'Unknown'}
          </span>
        </td>
        <td>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-primary" onclick="editFactory('${factory.id}')">
              <i class="fas fa-edit"></i>
            </button>
            <button class="btn btn-outline-danger" onclick="deleteFactory('${factory.id}')">
              <i class="fas fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  showEmptyState() {
    const tbody = document.getElementById('factoryTableBody');
    if (!tbody) return;

    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4">
          <i class="fas fa-warehouse fa-2x text-muted mb-2"></i>
          <h5 class="text-muted">No Factories Found</h5>
          <p class="text-muted">Get started by adding your first factory</p>
          <button class="btn btn-primary" onclick="addNewFactory()">
            <i class="fas fa-plus"></i> Add Factory
          </button>
        </td>
      </tr>
    `;
  }

  showErrorState(message) {
    const tbody = document.getElementById('factoryTableBody');
    if (!tbody) return;

    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4">
          <i class="fas fa-exclamation-triangle fa-2x text-danger mb-2"></i>
          <h5 class="text-danger">Error Loading Factories</h5>
          <p class="text-muted">${message}</p>
          <button class="btn btn-primary" onclick="location.reload()">
            <i class="fas fa-sync"></i> Retry
          </button>
        </td>
      </tr>
    `;
  }

  setupEventListeners() {
    // Add factory button
    const addBtn = document.getElementById('addFactoryBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => this.addNewFactory());
    }

    // Listen for factory changes
    document.addEventListener('factoryChanged', (e) => {
      console.log('Factory changed, reloading list...');
      this.loadFactoryData();
    });
  }

  addNewFactory() {
    console.log('Add new factory clicked');
    // TODO: Implement add factory modal
    alert('Add Factory functionality coming soon!');
  }
}

// Global functions for button clicks
window.editFactory = (factoryId) => {
  console.log('Edit factory:', factoryId);
  alert('Edit Factory functionality coming soon!');
};

window.deleteFactory = (factoryId) => {
  console.log('Delete factory:', factoryId);
  if (confirm('Are you sure you want to delete this factory?')) {
    alert('Delete Factory functionality coming soon!');
  }
};

window.addNewFactory = () => {
  console.log('Add new factory');
  alert('Add Factory functionality coming soon!');
};

// Initialize factory list loader
const factoryListLoader = new FactoryListLoader();
factoryListLoader.init();

// Export for use in other modules
window.factoryListLoader = factoryListLoader;
