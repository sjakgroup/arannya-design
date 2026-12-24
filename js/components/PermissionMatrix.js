/**
 * PermissionMatrix Component
 * A grid-based permission editor for role-based access control
 */

export class PermissionMatrix {
  constructor(containerId, options = {}) {
    this.container = document.getElementById(containerId);
    if (!this.container) {
      console.error(`Container with ID "${containerId}" not found`);
      return;
    }

    // Default options
    this.options = {
      modules: [
        { id: 'dashboard', name: 'Dashboard' },
        { id: 'user_management', name: 'User Management' },
        { id: 'role_management', name: 'Role Management' },
        { id: 'factories', name: 'Factories' },
        { id: 'departments', name: 'Departments' },
        { id: 'masters', name: 'Masters', subModules: [
          { id: 'master_companies', name: 'Companies' },
          { id: 'master_suppliers', name: 'Suppliers' },
          { id: 'master_customers', name: 'Customers' },
          { id: 'master_products', name: 'Products' },
          { id: 'master_categories', name: 'Categories' },
          { id: 'master_units', name: 'Units' },
          { id: 'master_taxes', name: 'Taxes' },
          { id: 'master_banks', name: 'Banks' },
          { id: 'master_accounts', name: 'Accounts' },
          { id: 'master_designations', name: 'Designations' },
          { id: 'master_shifts', name: 'Shifts' },
          { id: 'master_holidays', name: 'Holidays' },
          { id: 'master_leaves', name: 'Leave Types' },
          { id: 'master_grades', name: 'Grades' },
          { id: 'master_skills', name: 'Skills' }
        ]},
        { id: 'reports', name: 'Reports' },
        { id: 'settings', name: 'System Settings' }
      ],
      actions: [
        { id: 'view', name: 'View' },
        { id: 'add', name: 'Add' },
        { id: 'edit', name: 'Edit' },
        { id: 'delete', name: 'Delete' },
        { id: 'approve', name: 'Approve' },
      ],
      ...options
    };

    this.currentRole = null;
    this.permissions = {};
    this.initialized = false;

    this.initialize();
  }

  async initialize() {
    this.renderLoading();
    await this.loadRoles();
    this.render();
    this.initialized = true;
  }

  async loadRoles() {
    try {
      const { data: roles, error } = await supabase
        .from('roles')
        .select('*')
        .order('name');

      if (error) throw error;
      this.roles = roles;
    } catch (error) {
      console.error('Error loading roles:', error);
      this.showError('Failed to load roles');
    }
  }

  async loadRolePermissions(roleId) {
    try {
      const { data: role, error } = await supabase
        .from('roles')
        .select('*')
        .eq('id', roleId)
        .single();

      if (error) throw error;
      
      this.currentRole = role;
      this.permissions = role.permissions || {};
      
      // Ensure all modules and sub-modules exist in permissions
      this.options.modules.forEach(module => {
        if (!this.permissions[module.id]) {
          this.permissions[module.id] = [];
        }
        // Add sub-modules for masters
        if (module.subModules) {
          module.subModules.forEach(subModule => {
            if (!this.permissions[subModule.id]) {
              this.permissions[subModule.id] = [];
            }
          });
        }
      });
      
      return this.permissions;
    } catch (error) {
      console.error('Error loading role permissions:', error);
      this.showError('Failed to load role permissions');
      return {};
    }
  }

  async savePermissions() {
    if (!this.currentRole) return;
    
    try {
      const { error } = await supabase
        .from('roles')
        .update({
          permissions: this.permissions,
          updated_at: new Date().toISOString()
        })
        .eq('id', this.currentRole.id);

      if (error) throw error;
      
      this.showSuccess('Permissions saved successfully');
      return true;
    } catch (error) {
      console.error('Error saving permissions:', error);
      this.showError('Failed to save permissions');
      return false;
    }
  }

  togglePermission(moduleId, actionId) {
    if (!this.permissions[moduleId]) {
      this.permissions[moduleId] = [];
    }
    
    const actionIndex = this.permissions[moduleId].indexOf(actionId);
    if (actionIndex === -1) {
      this.permissions[moduleId].push(actionId);
    } else {
      this.permissions[moduleId].splice(actionIndex, 1);
    }
    
    // Update UI
    this.updateCheckbox(moduleId, actionId);
  }

  toggleAllModuleActions(moduleId, checked) {
    if (!this.permissions[moduleId]) {
      this.permissions[moduleId] = [];
    }
    
    if (checked) {
      // Add all actions
      this.permissions[moduleId] = [...this.options.actions.map(a => a.id)];
    } else {
      // Remove all actions
      this.permissions[moduleId] = [];
    }
    
    // Update all checkboxes for this module
    this.options.actions.forEach(action => {
      this.updateCheckbox(moduleId, action.id);
    });
  }

  toggleAllActionForAllModules(actionId, checked) {
    this.options.modules.forEach(module => {
      if (!this.permissions[module.id]) {
        this.permissions[module.id] = [];
      }
      
      const actionIndex = this.permissions[module.id].indexOf(actionId);
      
      if (checked && actionIndex === -1) {
        this.permissions[module.id].push(actionId);
      } else if (!checked && actionIndex !== -1) {
        this.permissions[module.id].splice(actionIndex, 1);
      }
      
      // Also handle sub-modules
      if (module.subModules) {
        module.subModules.forEach(subModule => {
          if (!this.permissions[subModule.id]) {
            this.permissions[subModule.id] = [];
          }
          
          const subActionIndex = this.permissions[subModule.id].indexOf(actionId);
          
          if (checked && subActionIndex === -1) {
            this.permissions[subModule.id].push(actionId);
          } else if (!checked && subActionIndex !== -1) {
            this.permissions[subModule.id].splice(subActionIndex, 1);
          }
        });
      }
    });
    
    // Update all checkboxes for this action
    this.options.modules.forEach(module => {
      this.updateCheckbox(module.id, actionId);
      if (module.subModules) {
        module.subModules.forEach(subModule => {
          this.updateCheckbox(subModule.id, actionId);
        });
      }
    });
  }

  updateCheckbox(moduleId, actionId) {
    const checkbox = document.getElementById(`perm-${moduleId}-${actionId}`);
    if (checkbox) {
      const isChecked = this.permissions[moduleId]?.includes(actionId) || false;
      checkbox.checked = isChecked;
      
      // Update row and column headers
      this.updateSelectAllForModule(moduleId);
      this.updateSelectAllForAction(actionId);
    }
  }

  updateSelectAllForModule(moduleId) {
    // Find if this is a sub-module or main module
    let module = this.options.modules.find(m => m.id === moduleId);
    let isSubModule = false;
    
    if (!module) {
      // Check if it's a sub-module
      for (let mainModule of this.options.modules) {
        if (mainModule.subModules) {
          module = mainModule.subModules.find(sm => sm.id === moduleId);
          if (module) {
            isSubModule = true;
            break;
          }
        }
      }
    }
    
    if (!module) return;
    
    const allChecked = this.options.actions.every(action => 
      this.permissions[moduleId]?.includes(action.id)
    );
    
    const someChecked = this.options.actions.some(action => 
      this.permissions[moduleId]?.includes(action.id)
    );
    
    const selectAllCheckbox = document.getElementById(`select-all-${moduleId}`);
    if (selectAllCheckbox) {
      selectAllCheckbox.checked = allChecked;
      selectAllCheckbox.indeterminate = someChecked && !allChecked;
    }
  }

  updateSelectAllForAction(actionId) {
    // Collect all modules and sub-modules
    const allModules = [];
    this.options.modules.forEach(module => {
      allModules.push(module);
      if (module.subModules) {
        allModules.push(...module.subModules);
      }
    });
    
    const allChecked = allModules.every(module => 
      this.permissions[module.id]?.includes(actionId)
    );
    
    const someChecked = allModules.some(module => 
      this.permissions[module.id]?.includes(actionId)
    );
    
    const selectAllCheckbox = document.getElementById(`select-all-action-${actionId}`);
    if (selectAllCheckbox) {
      selectAllCheckbox.checked = allChecked;
      selectAllCheckbox.indeterminate = someChecked && !allChecked;
    }
  }

  renderLoading() {
    this.container.innerHTML = `
      <div class="text-center py-5">
        <div class="spinner-border text-primary" role="status">
          <span class="visually-hidden">Loading...</span>
        </div>
        <p class="mt-2">Loading permission matrix...</p>
      </div>
    `;
  }

  renderError(message) {
    this.container.innerHTML = `
      <div class="alert alert-danger">
        <i class="fas fa-exclamation-triangle me-2"></i>
        ${message}
      </div>
    `;
  }

  render() {
    if (!this.roles || this.roles.length === 0) {
      return this.renderError('No roles found. Please add roles first.');
    }

    this.container.innerHTML = `
      <div class="permission-matrix-container">
        <div class="row mb-3">
          <div class="col-md-4">
            <label class="form-label">Select Role</label>
            <select id="role-selector" class="form-select">
              <option value="">-- Select a role --</option>
              ${this.roles.map(role => `
                <option value="${role.id}" ${this.currentRole?.id === role.id ? 'selected' : ''}>
                  ${role.name}
                </option>
              `).join('')}
            </select>
          </div>
          <div class="col-md-8 d-flex align-items-end">
            <div class="d-flex">
              <button id="save-permissions" class="btn btn-primary me-2" disabled>
                <i class="fas fa-save me-1"></i> Save Permissions
              </button>
              <button id="reset-permissions" class="btn btn-outline-secondary" disabled>
                <i class="fas fa-undo me-1"></i> Reset
              </button>
            </div>
          </div>
        </div>
        
        <div id="permission-matrix-wrapper" class="table-responsive">
          <div class="alert alert-info">
            <i class="fas fa-info-circle me-2"></i>
            Select a role to edit its permissions
          </div>
        </div>
      </div>
    `;

    // Add event listeners
    this.setupEventListeners();
    
    // If we have a current role, render the matrix
    if (this.currentRole) {
      this.renderMatrix();
    }
  }

  renderMatrix() {
    const wrapper = document.getElementById('permission-matrix-wrapper');
    if (!wrapper) return;

    let tableRows = '';
    
    this.options.modules.forEach(module => {
      // Main module row
      const isModuleEnabled = this.permissions[module.id]?.length > 0;
      tableRows += `
        <tr class="main-module">
          <td class="fw-bold ${module.subModules ? 'text-primary' : ''}">
            ${module.name}
            ${module.subModules ? '<i class="fas fa-chevron-down ms-2"></i>' : ''}
          </td>
          ${this.options.actions.map(action => {
            const isChecked = this.permissions[module.id]?.includes(action.id) || false;
            return `
              <td class="text-center">
                <div class="form-check d-flex justify-content-center">
                  <input 
                    class="form-check-input permission-checkbox" 
                    type="checkbox" 
                    id="perm-${module.id}-${action.id}"
                    data-module="${module.id}" 
                    data-action="${action.id}"
                    ${isChecked ? 'checked' : ''}
                  >
                </div>
              </td>
            `;
          }).join('')}
          <td class="text-center">
            <div class="form-check d-flex justify-content-center">
              <input 
                class="form-check-input select-all-module" 
                type="checkbox" 
                id="select-all-${module.id}"
                data-module="${module.id}"
                ${isModuleEnabled ? 'checked' : ''}
                ${isModuleEnabled && this.permissions[module.id]?.length < this.options.actions.length ? 'indeterminate' : ''}
              >
            </div>
          </td>
        </tr>
      `;
      
      // Sub-modules rows (if any)
      if (module.subModules) {
        module.subModules.forEach(subModule => {
          const isSubModuleEnabled = this.permissions[subModule.id]?.length > 0;
          tableRows += `
            <tr class="sub-module">
              <td class="ps-4 text-muted">
                <i class="fas fa-angle-right me-2"></i>${subModule.name}
              </td>
              ${this.options.actions.map(action => {
                const isChecked = this.permissions[subModule.id]?.includes(action.id) || false;
                return `
                  <td class="text-center">
                    <div class="form-check d-flex justify-content-center">
                      <input 
                        class="form-check-input permission-checkbox" 
                        type="checkbox" 
                        id="perm-${subModule.id}-${action.id}"
                        data-module="${subModule.id}" 
                        data-action="${action.id}"
                        ${isChecked ? 'checked' : ''}
                      >
                    </div>
                  </td>
                `;
              }).join('')}
              <td class="text-center">
                <div class="form-check d-flex justify-content-center">
                  <input 
                    class="form-check-input select-all-module" 
                    type="checkbox" 
                    id="select-all-${subModule.id}"
                    data-module="${subModule.id}"
                    ${isSubModuleEnabled ? 'checked' : ''}
                    ${isSubModuleEnabled && this.permissions[subModule.id]?.length < this.options.actions.length ? 'indeterminate' : ''}
                  >
                </div>
              </td>
            </tr>
          `;
        });
      }
    });

    wrapper.innerHTML = `
      <style>
        .main-module td {
          background-color: #f8f9fa;
          font-weight: 600;
        }
        .sub-module td {
          background-color: #fafbff;
        }
        .sub-module td:first-child {
          border-left: 3px solid #dee2e6;
        }
      </style>
      <table class="table table-bordered table-hover">
        <thead class="table-light">
          <tr>
            <th>Module / Tab</th>
            ${this.options.actions.map(action => `
              <th class="text-center">
                <div>${action.name}</div>
                <div class="form-check d-flex justify-content-center">
                  <input 
                    class="form-check-input select-all-action" 
                    type="checkbox" 
                    id="select-all-action-${action.id}"
                    data-action="${action.id}"
                  >
                </div>
              </th>
            `).join('')}
            <th class="text-center">
              <div>Select All</div>
              <div class="form-check d-flex justify-content-center">
                <input class="form-check-input" type="checkbox" id="select-all-global">
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    `;

    // Collect all modules and sub-modules for updates
    const allModules = [];
    this.options.modules.forEach(module => {
      allModules.push(module);
      if (module.subModules) {
        allModules.push(...module.subModules);
      }
    });
    
    // Update select all states
    allModules.forEach(module => this.updateSelectAllForModule(module.id));
    this.options.actions.forEach(action => this.updateSelectAllForAction(action.id));
    
    // Enable save and reset buttons
    document.getElementById('save-permissions').disabled = false;
    document.getElementById('reset-permissions').disabled = false;
  }

  setupEventListeners() {
    // Role selector change
    const roleSelector = document.getElementById('role-selector');
    if (roleSelector) {
      roleSelector.addEventListener('change', async (e) => {
        const roleId = e.target.value;
        if (roleId) {
          await this.loadRolePermissions(roleId);
          this.renderMatrix();
        } else {
          this.currentRole = null;
          this.permissions = {};
          document.getElementById('permission-matrix-wrapper').innerHTML = `
            <div class="alert alert-info">
              <i class="fas fa-info-circle me-2"></i>
              Select a role to edit its permissions
            </div>
          `;
          document.getElementById('save-permissions').disabled = true;
          document.getElementById('reset-permissions').disabled = true;
        }
      });
    }

    // Save button click
    const saveButton = document.getElementById('save-permissions');
    if (saveButton) {
      saveButton.addEventListener('click', async () => {
        saveButton.disabled = true;
        saveButton.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span> Saving...';
        
        const success = await this.savePermissions();
        
        saveButton.disabled = false;
        saveButton.innerHTML = '<i class="fas fa-save me-1"></i> Save Permissions';
        
        if (success) {
          this.showSuccess('Permissions saved successfully');
        }
      });
    }

    // Reset button click
    const resetButton = document.getElementById('reset-permissions');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        if (this.currentRole) {
          this.loadRolePermissions(this.currentRole.id).then(() => {
            this.renderMatrix();
            this.showInfo('Permissions reset to last saved state');
          });
        }
      });
    }

    // Delegate checkbox events
    this.container.addEventListener('change', (e) => {
      // Individual permission checkbox
      if (e.target.matches('.permission-checkbox')) {
        const moduleId = e.target.dataset.module;
        const actionId = e.target.dataset.action;
        this.togglePermission(moduleId, actionId);
      }
      
      // Select all for module
      if (e.target.matches('.select-all-module')) {
        const moduleId = e.target.dataset.module;
        this.toggleAllModuleActions(moduleId, e.target.checked);
      }
      
      // Select all for action
      if (e.target.matches('.select-all-action')) {
        const actionId = e.target.dataset.action;
        this.toggleAllActionForAllModules(actionId, e.target.checked);
      }
      
      // Global select all
      if (e.target.matches('#select-all-global')) {
        const allModules = [];
        this.options.modules.forEach(module => {
          allModules.push(module);
          if (module.subModules) {
            allModules.push(...module.subModules);
          }
        });
        
        allModules.forEach(module => {
          this.toggleAllModuleActions(module.id, e.target.checked);
        });
      }
    });
  }

  showSuccess(message) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-success alert-dismissible fade show';
    alert.role = 'alert';
    alert.innerHTML = `
      <i class="fas fa-check-circle me-2"></i>
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    const container = this.container.querySelector('.permission-matrix-container');
    if (container) {
      container.insertBefore(alert, container.firstChild);
      
      // Auto-dismiss after 5 seconds
      setTimeout(() => {
        const bsAlert = new bootstrap.Alert(alert);
        bsAlert.close();
      }, 5000);
    }
  }

  showError(message) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-danger alert-dismissible fade show';
    alert.role = 'alert';
    alert.innerHTML = `
      <i class="fas fa-exclamation-triangle me-2"></i>
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    const container = this.container.querySelector('.permission-matrix-container');
    if (container) {
      container.insertBefore(alert, container.firstChild);
    }
  }

  showInfo(message) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-info alert-dismissible fade show';
    alert.role = 'alert';
    alert.innerHTML = `
      <i class="fas fa-info-circle me-2"></i>
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    const container = this.container.querySelector('.permission-matrix-container');
    if (container) {
      container.insertBefore(alert, container.firstChild);
      
      // Auto-dismiss after 5 seconds
      setTimeout(() => {
        const bsAlert = new bootstrap.Alert(alert);
        bsAlert.close();
      }, 5000);
    }
  }
}

// Auto-initialize if data-permission-matrix attribute is present
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-permission-matrix]').forEach(container => {
    const options = JSON.parse(container.dataset.permissionMatrixOptions || '{}');
    new PermissionMatrix(container.id, options);
  });
});
