// Import Supabase client
import { supabase, ensureSupabaseInitialized } from './config.js';

// Masters System Roles Management
class MastersRolesManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.initializeEventListeners();
    this.loadRoles();
  }

  initializeEventListeners() {
    console.log('Initializing event listeners for System Roles...');
    
    // Direct event listener for Add Role button
    const addRoleBtn = document.getElementById('mastersAddRoleBtn');
    if (addRoleBtn) {
      addRoleBtn.addEventListener('click', (e) => {
        console.log('Add Role button clicked directly');
        e.preventDefault();
        e.stopPropagation();
        this.showAddForm();
      });
    } else {
      console.error('Could not find Add Role button');
    }
    
    // Form submission
    const form = document.getElementById('mastersRoleForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        console.log('Role form submitted');
        this.saveRole();
      });
    } else {
      console.error('Could not find role form');
    }
    
    // Close button
    const closeBtn = document.getElementById('closeMastersRoleForm');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.hideForm();
      });
    }
    
    // Cancel button
    const cancelBtn = document.getElementById('mastersCancelRoleForm');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.hideForm();
      });
    }
  } listener to`, selector);
        return true;
      } else if (retryCount < maxRetries) {
        console.log(`Element not found (${selector}), retrying... (${retryCount + 1}/${maxRetries})`);
        setTimeout(() => safeAddListener(selector, event, handler, retryCount + 1, maxRetries), 500);
        return false;
      } else {
        console.warn(`Could not find element for selector after ${maxRetries} attempts:`, selector);
        return false;
      }
    };

    // Add Role Button - using event delegation on document level
    document.addEventListener('click', (e) => {
      const addBtn = e.target.closest('#mastersAddRoleBtn');
      if (addBtn) {
        console.log('Add Role button clicked');
        e.preventDefault();
        e.stopPropagation();
        this.showAddForm();
      }
    }, true); // Use capture phase to ensure we catch the event
    
    // Form Submission with retry logic
    const initForm = (retryCount = 0, maxRetries = 3) => {
      const form = document.getElementById('mastersRoleForm');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          console.log('Role form submitted');
          this.saveRole();
        });
      } else if (retryCount < maxRetries) {
        console.log(`Form not found, retrying... (${retryCount + 1}/${maxRetries})`);
        setTimeout(() => initForm(retryCount + 1, maxRetries), 500);
      } else {
        console.warn('Could not find role form after maximum retries');
      }
    };
    initForm();

    // Close and Cancel buttons with retry logic
    const initButtons = () => {
      safeAddListener('#closeMastersRoleForm', 'click', (e) => {
        e.preventDefault();
        this.hideForm();
      });
      
      safeAddListener('#mastersCancelRoleForm', 'click', (e) => {
        e.preventDefault();
        this.hideForm();
      });
      
      // Set up table event delegation with retry logic
      const setupTableEvents = (retryCount = 0, maxRetries = 3) => {
        const rolesTable = document.querySelector('#mastersRolesTable');
        if (rolesTable) {
          rolesTable.addEventListener('click', (e) => {
            // Edit button
            const editBtn = e.target.closest('.edit-role-btn');
            if (editBtn) {
              const id = parseInt(editBtn.getAttribute('data-id'));
              console.log('Edit role clicked:', id);
              e.preventDefault();
              this.editRole(id);
              return;
            }
            
            // Delete button
            const deleteBtn = e.target.closest('.delete-role-btn');
            if (deleteBtn) {
              const id = parseInt(deleteBtn.getAttribute('data-id'));
              console.log('Delete role clicked:', id);
              e.preventDefault();
              this.confirmDelete(id);
            }
          });
          console.log('Table event listeners initialized');
        } else if (retryCount < maxRetries) {
          console.log(`Table not found, retrying... (${retryCount + 1}/${maxRetries})`);
          setTimeout(() => setupTableEvents(retryCount + 1, maxRetries), 500);
        } else {
          console.warn('Could not find roles table for event delegation after maximum retries');
        }
      };
      
      setupTableEvents();
    };
    
    // Initialize buttons with a small delay to ensure DOM is ready
    setTimeout(initButtons, 100);
    
    console.log('Event listeners initialization started');
  }

  async loadRoles() {
    try {
      console.log('Loading system roles from Supabase...');
      
      const tableBody = document.getElementById('mastersRolesTableBody');
      if (!tableBody) {
        console.error('Could not find table body with ID "mastersRolesTableBody"');
        return;
      }
      
      // Show loading state
      tableBody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center">
            <div class="spinner-border text-primary" role="status">
              <span class="visually-hidden">Loading...</span>
            </div>
          </td>
        </tr>`;

      // Ensure Supabase client is properly initialized
      console.log('Ensuring Supabase client is initialized...');
      const initializedSupabase = await ensureSupabaseInitialized();
      
      // Debug: Check Supabase connection
      console.log('Supabase client:', initializedSupabase);
      
      // Verify Supabase client is properly initialized
      if (!initializedSupabase || typeof initializedSupabase.from !== 'function') {
        throw new Error('Supabase client is not properly initialized. Please check your configuration.');
      }
      
      // Debug: List all tables to verify connection
      try {
        const { data: tables, error: tablesError } = await initializedSupabase
          .from('pg_tables')
          .select('tablename')
          .eq('schemaname', 'public');
        
        if (!tablesError) {
          console.log('Available tables in public schema:', tables.map(t => t.tablename));
        } else {
          console.warn('Could not list tables (permission issue?):', tablesError);
        }
      } catch (e) {
        console.warn('Error listing tables:', e);
      }

      // Fetch roles from Supabase with retry logic
      console.log('Querying system_roles table...');
      let data, error, status, statusText;
      
      try {
        const result = await initializedSupabase
          .from('system_roles')
          .select('*')
          .order('name', { ascending: true });
        
        data = result.data;
        error = result.error;
        status = result.status;
        statusText = result.statusText;
      } catch (fetchError) {
        console.error('Network or Supabase fetch error:', fetchError);
        throw new Error(`Network error: ${fetchError.message}. Please check your internet connection and Supabase configuration.`);
      }
      
      console.log('Query status:', { status, statusText });
      
      if (error) {
        console.error('Supabase error:', error);
        throw new Error(`Database error: ${error.message}. Code: ${error.code || 'Unknown'}`);
      }
      
      console.log('System roles loaded:', data);
      console.log('First role data structure:', data && data[0] ? Object.keys(data[0]) : 'No data');
      this.roles = data || [];
      
      // If no roles found, check if the table exists
      if (this.roles.length === 0) {
        console.warn('No roles found in system_roles table');
        
        // Try alternative table names if they exist
        const alternativeTables = ['roles', 'user_roles', 'role'];
        for (const table of alternativeTables) {
          console.log(`Trying alternative table: ${table}`);
          try {
            const { data: altData } = await initializedSupabase
              .from(table)
              .select('*')
              .limit(1);
            
            if (altData && altData.length > 0) {
              console.log(`Found data in ${table} table. Please update the query to use this table.`);
              break;
            }
          } catch (altError) {
            console.warn(`Error checking ${table} table:`, altError);
          }
        }
      }
      
      this.renderRoles();
    } catch (error) {
      console.error('Error in loadRoles:', error);
      this.showNotification(`Failed to load roles: ${error.message}`, 'error');
      
      // Show error state in table
      const tableBody = document.getElementById('mastersRolesTableBody');
      if (tableBody) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="8" class="text-center text-danger">
              <div class="mb-2">
                <i class="fas fa-exclamation-triangle"></i> 
                Failed to load roles: ${error.message}
              </div>
              <div class="small text-muted mb-2">
                Please check:
                <ul class="list-unstyled">
                  <li>• Internet connection</li>
                  <li>• Supabase configuration</li>
                  <li>• Database permissions</li>
                </ul>
              </div>
              <button class="btn btn-sm btn-primary" onclick="window.location.reload()">
                <i class="fas fa-sync-alt"></i> Refresh Page
              </button>
              <button class="btn btn-sm btn-secondary ms-2" onclick="window.mastersRolesManager?.loadRoles()">
                <i class="fas fa-redo"></i> Retry Loading
              </button>
            </td>
          </tr>`;
      }
    }
  }

  renderRoles() {
    const tbody = document.getElementById('mastersRolesTableBody');
    if (!tbody) return;

    console.log('Rendering roles, count:', this.roles.length);
    if (this.roles.length > 0) {
      console.log('First role data:', this.roles[0]);
      console.log('First role keys:', Object.keys(this.roles[0]));
    }

    if (this.roles.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="text-center">No roles found</td></tr>';
      return;
    }

    tbody.innerHTML = this.roles.map(role => `
      <tr data-id="${role.id}">
        <td>${role.id}</td>
        <td>${this.escapeHtml(role.name)}</td>
        <td><code>${this.escapeHtml(role.key)}</code></td>
        <td>${this.escapeHtml(role.description || 'N/A')}</td>
        <td><span class="badge ${role.status ? 'bg-success' : 'bg-secondary'}">
          ${role.status ? 'Active' : 'Inactive'}
        </span></td>
        <td>${role.created_at ? new Date(role.created_at).toLocaleDateString() : 'N/A'}</td>
        <td>${role.updated_at ? new Date(role.updated_at).toLocaleDateString() : 'N/A'}</td>
        <td class="actions">
          <button class="btn-icon edit-role-btn" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-role-btn text-danger" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  showAddForm() {
    console.log('showAddForm called');
    this.currentRole = null;
    const formContainer = document.getElementById('mastersRoleFormContainer');
    const formTitle = document.getElementById('mastersRoleFormTitle');
    
    if (!formContainer) {
      console.error('Form container not found!');
      return;
    }
    
    formTitle.textContent = 'Add New Role';
    document.getElementById('mastersRoleForm').reset();
    document.getElementById('mastersRoleId').value = '';
    document.getElementById('mastersRoleStatus').checked = true;
    
    // Show the form with animation
    formContainer.style.display = 'block';
    formContainer.style.opacity = 0;
    formContainer.style.transition = 'opacity 0.3s ease-in-out';
    
    // Force reflow to enable transition
    void formContainer.offsetWidth;
    
    // Fade in
    formContainer.style.opacity = 1;
    
    // Scroll to form
    formContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    
    // Focus on the first input field
    setTimeout(() => {
      const firstInput = formContainer.querySelector('input, textarea, select');
      if (firstInput) {
        firstInput.focus();
      }
    }, 100);
  });
  }

  editRole(id) {
    const role = this.roles.find(r => r.id === id);
    if (!role) return;

    this.currentRole = role;
    const formContainer = document.getElementById('mastersRoleFormContainer');
    const formTitle = document.getElementById('mastersRoleFormTitle');
    
    formTitle.textContent = 'Edit Role';
    document.getElementById('mastersRoleId').value = role.id;
    document.getElementById('mastersRoleName').value = role.name;
    document.getElementById('mastersRoleKey').value = role.key;
    document.getElementById('mastersRoleDescription').value = role.description || '';
    document.getElementById('mastersRoleStatus').checked = role.status !== false;
    
    formContainer.style.display = 'block';
    formContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  hideForm() {
    document.getElementById('mastersRoleFormContainer').style.display = 'none';
  }

  async saveRole() {
    const id = document.getElementById(`mastersRoleId`).value;
    const name = document.getElementById(`mastersRoleName`).value.trim();
    let key = document.getElementById(`mastersRoleKey`).value.trim();
    const description = document.getElementById(`mastersRoleDescription`).value.trim();
    const status = document.getElementById(`mastersRoleStatus`).checked;

    // Validate
    if (!name || !key) {
      this.showNotification(`Please fill in all required fields`, `error`);
      return;
    }

    // Ensure key is uppercase and has ROLE_ prefix
    key = key.toUpperCase();
    if (!key.startsWith(`ROLE_`)) {
      key = `ROLE_${key}`;
    }

    try {
      // Ensure Supabase client is initialized
      const initializedSupabase = await ensureSupabaseInitialized();
      
      const roleData = { 
        name, 
        key, 
        description, 
        status,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      if (id) {
        // Update existing role in Supabase
        const { error } = await initializedSupabase
          .from(`system_roles`)
          .update(roleData)
          .eq(`id`, id);

        if (error) throw error;
        this.showNotification(`Role updated successfully`);
      } else {
        // Create new role in Supabase
        const { data, error } = await initializedSupabase
          .from(`system_roles`)
          .insert([roleData])
          .select();

        if (error) throw error;
        this.showNotification(`Role added successfully`);
      }

      // Refresh the roles list
      await this.loadRoles();
      this.hideForm();
    } catch (error) {
      console.error(`Error saving role:`, error);
      this.showNotification(`Failed to save role: ${error.message}`, `error`);
    }
  }

    // Ensure key is uppercase and has ROLE_ prefix
    key = key.toUpperCase();
    if (!key.startsWith('ROLE_')) {
      key = `ROLE_${key}`;
    }

    try {
      if (id) {
        // Update existing role
        const index = this.roles.findIndex(r => r.id === parseInt(id));
        if (index !== -1) {
          this.roles[index] = { 
            ...this.roles[index], 
            name, 
            key, 
            description, 
            status 
          };
        }
        this.showNotification('Role updated successfully');
      } else {
        // Create new role
        const newId = this.roles.length > 0 ? Math.max(...this.roles.map(r => r.id)) + 1 : 1;
        const newRole = { 
          id: newId, 
          name, 
          key,
          description, 
          status 
        };
        
        this.roles.push(newRole);
        this.showNotification('Role added successfully');
      }

      this.hideForm();
      this.renderRoles();
    } catch (error) {
      console.error('Error saving role:', error);
      this.showNotification('Failed to save role', 'error');
    }
  }

  async confirmDelete(id) {
    if (!confirm(`Are you sure you want to delete this role? This action cannot be undone.`)) {
      return;
    }

    try {
      // Ensure Supabase client is initialized
      const initializedSupabase = await ensureSupabaseInitialized();
      
      // Delete role from Supabase
      const { error } = await initializedSupabase
        .from(`system_roles`)
        .delete()
        .eq(`id`, id);

      if (error) throw error;
      
      // Update local state
      this.roles = this.roles.filter(r => r.id !== id);
      this.renderRoles();
      this.showNotification('Role deleted successfully');
    } catch (error) {
      console.error('Error deleting role:', error);
      this.showNotification('Failed to delete role: ' + error.message, 'error');
    }
  }

  escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  showNotification(message, type = 'success') {
    // Simple notification - you can replace with a more sophisticated notification system
    const notification = document.createElement('div');
    notification.className = 'alert alert-' + (type === 'error' ? 'danger' : 'success') + ' alert-dismissible fade show';
    notification.role = 'alert';
    notification.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    // Add to the top of the page
    const container = document.querySelector('.main-content');
    container.insertBefore(notification, container.firstChild);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      notification.remove();
    }, 5000);
  }
}

// Global variable to track if we've initialized
let isRolesManagerInitialized = false;

// Function to initialize the roles manager
function initializeRolesManager() {
  // Don't initialize if already initialized
  if (isRolesManagerInitialized) {
    console.log('Roles Manager already initialized');
    return;
  }
  
  console.log('Initializing System Roles Manager...');
  
  // Create a new instance
  window.mastersRolesManager = new MastersRolesManager();
  isRolesManagerInitialized = true;
  
  // Set up a global click handler for the Add Role button
  document.addEventListener('click', function handleAddRoleClick(e) {
    const addBtn = e.target.closest && e.target.closest('#mastersAddRoleBtn');
    if (addBtn) {
      console.log('Add Role button clicked (global handler)');
      e.preventDefault();
      e.stopPropagation();
      if (window.mastersRolesManager) {
        window.mastersRolesManager.showAddForm();
      }
    }
  }, true); // Use capture phase
  
  console.log('System Roles Manager initialized with global click handler');
}

// Check if we're on the system-roles tab
function isSystemRolesTabActive() {
  const systemRolesPanel = document.getElementById('system-roles');
  return systemRolesPanel && !systemRolesPanel.hidden;
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  console.log('DOM loaded, setting up System Roles tab...');
  
  // Initialize immediately if on the system-roles tab
  if (isSystemRolesTabActive()) {
    console.log('System Roles tab is active on page load');
    initializeRolesManager();
  }
  
  // Set up a simple interval to check for tab activation
  let checkTabInterval = setInterval(() => {
    const systemRolesTab = document.querySelector('.tab-btn[data-tab="system-roles"]');
    if (systemRolesTab) {
      console.log('Found System Roles tab, setting up click handler');
      
      // Add click handler to the tab
      systemRolesTab.addEventListener('click', () => {
        console.log('System Roles tab clicked');
        if (!isRolesManagerInitialized) {
          initializeRolesManager();
        }
      });
      
      // Clear the interval once we've set up the handler
      clearInterval(checkTabInterval);
    }
  }, 500); // Check every 500ms
  
  // Also check for URL hash changes
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#system-roles' && !isRolesManagerInitialized) {
      console.log('Hash changed to system-roles');
      initializeRolesManager();
    }
  });
});



