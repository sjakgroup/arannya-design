
    // Import the Supabase configuration
    import { supabase, setSupabaseClient } from '../../js/config.js';
    
    document.addEventListener('DOMContentLoaded', function() {
      // Make supabase globally available
      window.supabase = supabase;
      
      // Update the config.js supabase client with the properly initialized one
      setSupabaseClient(supabase);

      // Initialize UI components
      initUI();
      
      // Initialize tab switching
      setupTabSwitching();
      
      // Load user data
      loadUserData();
    });

    function setupTabSwitching() {
      const navList = document.querySelector('.nav-items');
      if (!navList) return;

      document.addEventListener('click', async function(event) {
        const target = event.target instanceof Element ? event.target : event.target.parentElement;
        const tab = target?.closest('#settings-section [data-tab]');
        if (!tab) return;

        const permission = `settings_${tab.dataset.tab.replace(/-/g, '_')}`;
        if (!window.hasPermission('settings') && !window.hasPermission(permission)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          window.showAppNotification?.('You do not have permission to access this settings screen.', 'error');
        }
      }, true);
      
      navList.addEventListener('click', async function(e) {
          const item = e.target instanceof Element
            ? e.target.closest('.nav-item[data-section]')
            : null;
          if (!item || !navList.contains(item)) return;
          e.preventDefault();

          const section = item.getAttribute('data-section');
          if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
            try {
              await window.loadUserPermissionsFromDB();
              if (typeof window.applyPermissionsToUI === 'function') {
                window.applyPermissionsToUI();
              }
            } catch (error) {
              return;
            }
          }
          if (!window.hasScreenPermission || !window.hasScreenPermission(section)) {
            window.showAppNotification?.('You do not have permission to access this screen.', 'error');
            return;
          }
          
          // Remove active class from all nav items
          navList.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
          // Add active class to clicked nav item
          item.classList.add('active');
          
          // Hide all content sections
          document.querySelectorAll('.content-section').forEach(section => {
            section.style.display = 'none';
          });
          
          // Get the section and tab to activate
          const tabToActivate = item.getAttribute('data-tab');
          
          const targetSection = document.getElementById(`${section}-section`);
          
          if (targetSection) {
            targetSection.style.display = 'block';

            // Load data for documentation shipping section
            if (section === 'documentation-shipping') {
              loadDocumentationShippingData();
            }

            // Handle tabbed sections
            if (section === 'settings' || section === 'masters') {
              // Ensure the tab container is visible and initialized
              const tabContainer = targetSection.querySelector('.tabs-container');
              if (tabContainer) {
                // Let the tab manager handle the tab switching
                if (tabToActivate) {
                  const tabButton = tabContainer.querySelector(`.tab-btn[data-tab="${tabToActivate}"]`);
                  if (tabButton) {
                    tabButton.click();
                  }
                } else {
                  // If no specific tab is requested, activate the first tab
                  const firstTab = Array.from(tabContainer.querySelectorAll('.tab-btn'))
                    .find(button => !button.hidden && button.style.display !== 'none');
                  if (firstTab) {
                    firstTab.click();
                  }
                }
              }
            } else if (section === 'factory-plan') {
              const tabContainer = targetSection.querySelector('.tabs-container');
              const activeTab = tabContainer?.querySelector('.tab-btn.active') ||
                tabContainer?.querySelector('.tab-btn:not([hidden])');
              if (activeTab) activeTab.click();
            } else if (section === 'ppc-dashboard') {
              if (typeof window.PPCDashboard?.load === 'function') {
                await window.PPCDashboard.load();
              }
            } else if (section === 'production-plan-vs-allocation') {
              if (typeof window.ProductionPlanVsAllocation?.load === 'function') {
                await window.ProductionPlanVsAllocation.load();
              }
            } else if (section === 'line-plan') {
              if (typeof window.LinePlan?.load === 'function') {
                await window.LinePlan.load();
              }
            } else if (section === 'daily-actual-input-mis-report') {
              if (typeof window.DailyActualInputMIS?.load === 'function') {
                await window.DailyActualInputMIS.load();
              }
            } else if (section === 'line-wip-efficiency-hourly-report') {
              if (typeof window.LineWipEfficiencyHourlyReport?.load === 'function') {
                await window.LineWipEfficiencyHourlyReport.load();
              }
            } else if (section === 'sewing-floor-tv-command') {
              if (typeof window.SewingFloorTvCommand?.load === 'function') {
                await window.SewingFloorTvCommand.load();
              }
            } else if (section === 'ta-tracking') {
              if (typeof window.TATrackingPage?.load === 'function') {
                await window.TATrackingPage.load();
              }
            }
          }
      });

      // Master Data Tab Functionality
      function initializeMasterTabs() {
        const masterTabButtons = document.querySelectorAll('#masters-section .tab-btn');
        
        masterTabButtons.forEach(button => {
          button.addEventListener('click', function() {
            const tabName = this.getAttribute('data-tab');
            
            // Remove active class from all tabs and panes
            document.querySelectorAll('#masters-section .tab-btn').forEach(btn => btn.classList.remove('active'));
            document.querySelectorAll('#masters-section .tab-pane').forEach(pane => pane.classList.remove('active'));
            
            // Add active class to clicked tab
            this.classList.add('active');
            
            // Show corresponding tab pane
            const targetPane = document.getElementById(tabName);
            if (targetPane) {
              targetPane.classList.add('active');
            }
            
            // Show form when tab is clicked
            showMasterForm(tabName);
          });
        });
      }
      


      function showMasterForm(tabName) {
        // Hide all forms first
        const allForms = document.querySelectorAll('#masters-section .card[id*="FormContainer"]');
        allForms.forEach(form => form.style.display = 'none');

        // Show the appropriate form based on the tab
        switch(tabName) {
          case 'departments':
            const deptForm = document.getElementById('mastersDepartmentFormContainer');
            if (deptForm) {
              deptForm.style.display = 'block';
            }
            break;
          case 'system-roles':
            // Find and show system roles form
            const roleForm = document.querySelector('#masters-section #system-roles .card[id*="FormContainer"]');
            if (roleForm) {
              roleForm.style.display = 'block';
            }
            break;
        }
      }

      // Show dashboard by default
      const dashboardItem = document.querySelector('.nav-item[data-section="home"]');
      if (dashboardItem) {
        dashboardItem.click();
      }
    }

    function updateUserIdentity(user) {
      const email = user?.email || '';
      const metadata = user?.user_metadata || {};
      const metadataName = metadata.full_name || metadata.name || metadata.display_name;
      const emailName = email.split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b[a-z]/g, letter => letter.toUpperCase());
      const displayName = metadataName || emailName || 'User';
      const displayNameTargets = [
        document.getElementById('userDisplayName'),
        document.getElementById('sidebarUserDisplayName')
      ];
      const emailTargets = [
        document.getElementById('userEmail'),
        document.getElementById('sidebarUserEmail')
      ];

      displayNameTargets.forEach(element => {
        if (element) element.textContent = displayName;
      });
      emailTargets.forEach(element => {
        if (element) element.textContent = email || 'Email unavailable';
      });

      const avatarUrl = metadata.avatar_url ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=000000&color=fff`;
      [document.getElementById('userAvatar'), document.getElementById('sidebarUserAvatar')]
        .forEach(element => {
          if (element) element.src = avatarUrl;
        });
    }

    async function loadUserData() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        
        if (error) throw error;
        
        if (user) {
          updateUserIdentity(user);
        }
      } catch (error) {
        console.error('Error loading user data:', error.message);
      }
    }

    // Bulk Action Functions - Define globally before DOM loads
    function toggleAllRoles(checked) {
      console.log('🔘 Toggle all roles:', checked);
      const checkboxes = document.querySelectorAll('.role-checkbox');
      checkboxes.forEach(checkbox => {
        checkbox.checked = checked;
      });
      updateBulkActions();
    }

    function updateBulkActions() {
      const selectedCheckboxes = document.querySelectorAll('.role-checkbox:checked');
      const selectedCount = selectedCheckboxes.length;
      const bulkEditBtn = document.getElementById('bulkEditBtn');
      const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
      const bulkPrintBtn = document.getElementById('bulkPrintBtn');
      
      // Update button states based on selection
      if (bulkEditBtn) bulkEditBtn.disabled = selectedCount === 0;
      if (bulkDeleteBtn) bulkDeleteBtn.disabled = selectedCount === 0;
      if (bulkPrintBtn) bulkPrintBtn.disabled = selectedCount === 0;
      
      console.log(`📊 Selected ${selectedCount} roles for bulk actions`);
    }

    // Role Management Functions
    // Global roles array to maintain state
    let rolesData = [
      {
        id: 1,
        name: 'Company Admin',
        description: 'Full administrative access to all system features',
        permissions: ['user_management', 'role_management', 'factory_management', 'reports'],
        status: 'active',
        userCount: 3,
        createdAt: '2024-01-15T10:30:00Z'
      },
      {
        id: 2,
        name: 'IE Manager',
        description: 'Industrial Engineering management and oversight',
        permissions: ['factory_management', 'reports', 'department_management'],
        status: 'active',
        userCount: 5,
        createdAt: '2024-01-16T14:20:00Z'
      },
      {
        id: 3,
        name: 'HR Manager',
        description: 'Human resources and employee management',
        permissions: ['user_management', 'reports'],
        status: 'active',
        userCount: 2,
        createdAt: '2024-01-17T09:15:00Z'
      },
      {
        id: 4,
        name: 'IE Staff',
        description: 'Industrial Engineering staff member',
        permissions: ['factory_access', 'reports'],
        status: 'active',
        userCount: 15,
        createdAt: '2024-01-18T11:45:00Z'
      },
      {
        id: 5,
        name: 'Training Coordinator',
        description: 'Training and development coordinator',
        permissions: ['reports', 'training_management'],
        status: 'inactive',
        userCount: 1,
        createdAt: '2024-01-19T16:30:00Z'
      },
      {
        id: 6,
        name: 'System Auditor',
        description: 'Audit and compliance management',
        permissions: ['audit_logs', 'reports'],
        status: 'active',
        userCount: 2,
        createdAt: '2024-01-20T08:00:00Z'
      }
    ];

    function escapeRoleHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }

    async function loadRoles() {
      console.log('Loading roles...');
      const rolesTableBody = document.getElementById('rolesTableBody');
      
      if (!rolesTableBody) {
        console.error('Roles table body not found');
        return;
      }
      if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
        try {
          await window.loadUserPermissionsFromDB();
        } catch (error) {
          rolesTableBody.innerHTML = `<tr><td colspan="5" class="text-center">Permissions could not be loaded: ${escapeRoleHtml(error.message)}</td></tr>`;
          return;
        }
      }
      if (!window.hasPermission('role_management')) {
        rolesTableBody.innerHTML = '<tr><td colspan="5" class="text-center">You do not have permission to view roles.</td></tr>';
        return;
      }

      // Show loading state
      rolesTableBody.innerHTML = `
        <tr>
          <td colspan="5" style="padding: 40px; text-align: center;">
            <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
              <i class="fas fa-spinner fa-spin" style="font-size: 24px; color: #6b7280;"></i>
              <span style="color: #6b7280; font-size: 14px;">Loading roles...</span>
            </div>
          </td>
        </tr>
      `;

      try {
        // Direct Supabase connection - no API endpoints
        const startTime = performance.now();
        
        // Import supabase from config (same as User Management)
        const supabase = await ensureSupabaseClient();
        
        console.log('✅ Supabase client validated, proceeding with database operations');
        
        const roles = [];
        const pageSize = 500;
        for (let from = 0; ; from += pageSize) {
          const { data, error } = await supabase
            .from('system_roles')
            .select('*')
            .eq('company_id', window.tenantContext.getCompanyId())
            .order('name')
            .range(from, from + pageSize - 1);
          if (error) throw error;
          roles.push(...(data || []));
          if (!data || data.length < pageSize) break;
        }

        const endTime = performance.now();
        console.log(`⚡ Role data loaded in ${(endTime - startTime).toFixed(2)}ms`);
        console.log('✅ Roles loaded successfully from database:', roles.length);
        
        // Make roles globally accessible
        window.roles = roles;

        // Render roles table with real database data
        if (roles.length === 0) {
          rolesTableBody.innerHTML = `
            <tr>
              <td colspan="5" style="padding: 40px; text-align: center;">
                <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
                  <i class="fas fa-shield-alt" style="font-size: 48px; color: #d1d5db;"></i>
                  <div>
                    <h3 style="margin: 0 0 8px 0; color: #374151; font-size: 18px; font-weight: 600;">No roles found</h3>
                    <p style="margin: 0; color: #6b7280; font-size: 14px;">Get started by creating your first role</p>
                  </div>
                  <button type="button" data-role-action="add" style="display: ${window.hasPermission('role_management_add') ? 'inline-flex' : 'none'}; padding: 10px 20px; background: #2563eb; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 500;">
                    <i class="fas fa-plus" style="margin-right: 8px;"></i>
                    Add Role
                  </button>
                </div>
              </td>
            </tr>
          `;
          const addRoleButton = rolesTableBody.querySelector('[data-role-action="add"]');
          if (addRoleButton) addRoleButton.addEventListener('click', showAddRoleForm);
          return;
        }

        rolesTableBody.innerHTML = roles.map(role => `
          <tr style="border-bottom: 1px solid #f3f4f6;" data-role-id="${escapeRoleHtml(role.id)}">
            <td style="padding: 16px;">
              <div style="font-weight: 600; color: #111827;">${escapeRoleHtml(role.name)}</div>
            </td>
            <td style="padding: 16px; font-size: 15px; color: #000000; font-weight: 400;">${escapeRoleHtml(role.description || 'No description')}</td>
            <td style="padding: 16px; font-size: 15px; color: #000000; font-weight: 400;">${formatAccessLevel(role.name, role.permissions)}</td>
            <td style="padding: 16px;">
              <span class="status-badge ${role.is_active ? 'active' : 'inactive'}" style="padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500; ${
                role.is_active 
                  ? 'background-color: #e8f5e9; color: #2e7d32;' 
                  : 'background-color: #f8d7da; color: #721c24;'
              }">
                ${role.is_active ? 'Active' : 'Inactive'}
              </span>
            </td>
            <td style="padding: 16px;">
              <div style="display: flex; gap: 8px;">
                <button class="btn-icon edit-role" data-role-action="edit" data-role-id="${escapeRoleHtml(role.id)}" style="display: ${window.hasPermission('role_management_edit') ? 'inline-flex' : 'none'}; background: none; border: none; cursor: pointer; padding: 6px; border-radius: 4px; color: #1976d2;" title="Edit Role">
                  <i class="fas fa-edit"></i>
                </button>
                <button class="btn-icon delete-role" data-role-action="delete" data-role-id="${escapeRoleHtml(role.id)}" style="display: ${window.hasPermission('role_management_delete') ? 'inline-flex' : 'none'}; background: none; border: none; cursor: pointer; padding: 6px; border-radius: 4px; color: #d32f2f;" title="Delete Role">
                  <i class="fas fa-trash"></i>
                </button>
              </div>
            </td>
          </tr>
        `).join('');

        rolesTableBody.querySelectorAll('button[data-role-action]').forEach(button => {
          button.addEventListener('click', () => {
            if (button.dataset.roleAction === 'edit') editRole(button.dataset.roleId);
            if (button.dataset.roleAction === 'delete') deleteRole(button.dataset.roleId);
          });
        });
        
        console.log('🎨 Roles table rendered with database data');
        
      } catch (error) {
        console.error('❌ Error loading roles from database:', error);
        rolesTableBody.innerHTML = `
          <tr>
            <td colspan="5" style="padding: 40px; text-align: center;">
              <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
                <i class="fas fa-exclamation-triangle" style="font-size: 24px; color: #ef4444;"></i>
                <span style="color: #ef4444; font-size: 14px;">Failed to load roles from database: ${escapeRoleHtml(error.message)}</span>
                <button onclick="loadRoles()" style="padding: 8px 16px; background: #1976d2; color: white; border: none; border-radius: 4px; cursor: pointer;">Retry</button>
              </div>
            </td>
          </tr>
        `;
      }
    }

    // Helper function to format role permissions
    function formatAccessLevel(roleName, permissions) {
      console.log('🔍 Determining access level for role:', roleName, permissions);
      
      // Check permissions count and type
      let permissionCount = 0;
      if (permissions) {
        if (typeof permissions === 'object' && permissions !== null && !Array.isArray(permissions)) {
          permissionCount = Object.values(permissions).filter(value => value === true).length;
        } else if (Array.isArray(permissions)) {
          permissionCount = permissions.length;
        } else if (typeof permissions === 'string') {
          try {
            const parsed = JSON.parse(permissions);
            if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
              permissionCount = Object.values(parsed).filter(value => value === true).length;
            } else if (Array.isArray(parsed)) {
              permissionCount = parsed.length;
            }
          } catch (e) {
            console.error('Error parsing permissions for access level:', e);
          }
        }
      }
      
      console.log('📊 Permission count for access level:', permissionCount);
      
      // Determine access level based on permission count
      if (permissionCount >= 10) {
        return '<span style="display: inline-block; background: #dc2626; color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">Full Access</span>';
      } else if (permissionCount >= 5) {
        return '<span style="display: inline-block; background: #f59e0b; color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">Advanced Access</span>';
      } else if (permissionCount >= 2) {
        return '<span style="display: inline-block; background: #3b82f6; color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">Basic Access</span>';
      } else if (permissionCount >= 1) {
        return '<span style="display: inline-block; background: #6b7280; color: white; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">Limited Access</span>';
      } else {
        return '<span style="display: inline-block; background: #e5e7eb; color: #6b7280; padding: 4px 12px; border-radius: 12px; font-size: 12px; font-weight: 600;">No Access</span>';
      }
    }

    function formatRolePermissions(permissions) {
      console.log('🔍 Formatting permissions for role:', permissions);
      
      if (!permissions) {
        console.log('❌ No permissions data found');
        return '<span style="color: #999; font-size: 12px;">No permissions</span>';
      }
      
      let parsedPermissions = permissions;
      
      // Handle object permissions (convert to array of keys)
      if (typeof permissions === 'object' && permissions !== null && !Array.isArray(permissions)) {
        console.log('📋 Permissions is object, extracting keys:', permissions);
        parsedPermissions = Object.keys(permissions).filter(key => 
          key !== 'users' && key !== 'reports' && key !== 'factories'
        );
        console.log('🔑 Extracted permission keys:', parsedPermissions);
      }
      // Handle JSON string permissions
      else if (typeof permissions === 'string') {
        try {
          parsedPermissions = JSON.parse(permissions);
          console.log('📋 Parsed permissions from JSON:', parsedPermissions);
          // Extract keys from the JSON object
          if (typeof parsedPermissions === 'object' && parsedPermissions !== null && !Array.isArray(parsedPermissions)) {
            parsedPermissions = Object.keys(parsedPermissions).filter(key => 
              key !== 'users' && key !== 'reports' && key !== 'factories'
            );
            console.log('🔑 Extracted permission keys:', parsedPermissions);
          }
        } catch (e) {
          console.error('Error parsing permissions JSON:', e);
          return '<span style="color: #999; font-size: 12px;">Invalid permissions</span>';
        }
      }
      
      if (!Array.isArray(parsedPermissions)) {
        console.log('❌ Permissions is not an array:', parsedPermissions);
        return '<span style="color: #999; font-size: 12px;">No permissions</span>';
      }
      
      console.log('✅ Final permissions array:', parsedPermissions);
      
      if (parsedPermissions.length === 0) {
        return '<span style="color: #999; font-size: 12px;">No permissions</span>';
      }
      
      return parsedPermissions.map(perm => `
        <span style="display: inline-block; background: #e3f2fd; color: #1976d2; padding: 2px 8px; border-radius: 12px; font-size: 11px;">
          ${perm.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
        </span>
      `).join('');
    }

    // Role Management Event Handlers
    function initRoleManagement() {
      console.log('Initializing role management...');
      
      // Get DOM elements
      const rolesTableBody = document.getElementById('rolesTableBody');
      const addRoleFormView = document.getElementById('addRoleFormView');
      const addRoleBtn = document.getElementById('addRoleBtn') || document.querySelector('.btn-add-role');
      const cancelAddRole = document.getElementById('cancelAddRole');
      const cancelFormBtn = document.getElementById('cancelFormBtn');
      const addRoleForm = document.getElementById('addRoleForm');
      // Add Role button visibility is enforced on click (hasPermission check below);
      // do not hide it here because permissions may not be loaded yet at init.
      
      // Load roles initially
      loadRoles();
      
      // Add Role button
      if (addRoleBtn) {
        addRoleBtn.addEventListener('click', function(e) {
          console.log('🔘 Add Role button clicked!', e);
          console.log('Button element:', addRoleBtn);
          
          if (!window.hasPermission('role_management_add')) {
            showNotification('You do not have permission to add roles.', 'error');
            return;
          }
          
          showAddRoleForm();
        });
      }
      
      // Cancel buttons
      if (cancelAddRole) {
        cancelAddRole.addEventListener('click', showRoleList);
      }
      if (cancelFormBtn) {
        cancelFormBtn.addEventListener('click', showRoleList);
      }
      
      // Cancel button event listener
      const cancelRoleBtn = document.getElementById('cancelRoleBtn');
      if (cancelRoleBtn) {
        cancelRoleBtn.addEventListener('click', showRoleList);
      }
      
      // Form submission
      if (addRoleForm) {
        addRoleForm.addEventListener('submit', handleAddRole);
      }
      
      // Search functionality
      const roleSearchInput = document.getElementById('roleSearchInput');
      if (roleSearchInput) {
        roleSearchInput.addEventListener('input', function() {
          filterRoles(this.value);
        });
      }

      // Status filter
      const statusFilter = document.getElementById('statusFilter');
      if (statusFilter) {
        statusFilter.addEventListener('change', function() {
          filterRolesByStatus(this.value);
        });
      }

      // Individual checkbox event listeners
      document.addEventListener('change', function(e) {
        if (e.target.classList.contains('role-checkbox')) {
          updateBulkActions();
          
          // Update select all checkbox state
          const allCheckboxes = document.querySelectorAll('.role-checkbox');
          const checkedCheckboxes = document.querySelectorAll('.role-checkbox:checked');
          const selectAllCheckbox = document.getElementById('selectAllRoles');
          
          if (selectAllCheckbox) {
            if (checkedCheckboxes.length === 0) {
              selectAllCheckbox.checked = false;
              selectAllCheckbox.indeterminate = false;
            } else if (checkedCheckboxes.length === allCheckboxes.length) {
              selectAllCheckbox.checked = true;
              selectAllCheckbox.indeterminate = false;
            } else {
              selectAllCheckbox.checked = false;
              selectAllCheckbox.indeterminate = true;
            }
          }
        }
      });

      // Status tabs
      const statusTabs = document.querySelectorAll('.status-tab');
      statusTabs.forEach(tab => {
        tab.addEventListener('click', function() {
          // Update active tab
          statusTabs.forEach(t => t.classList.remove('active'));
          this.classList.add('active');
          
          // Filter roles by status
          const status = this.getAttribute('data-status');
          filterRolesByStatus(status);
        });
      });
    }

    function showRoleFormInsideCard() {
      const roleManagementCard = document.querySelector('#role-management-section .card');
      const roleManagementCardBody = roleManagementCard?.querySelector('.card-body');
      const addRoleFormView = document.getElementById('addRoleFormView');

      if (!roleManagementCard || !roleManagementCardBody || !addRoleFormView) {
        console.error('Role management card or form view was not found.');
        return false;
      }

      if (addRoleFormView.parentElement !== roleManagementCard) {
        roleManagementCard.appendChild(addRoleFormView);
      }
      roleManagementCardBody.style.display = 'none';
      addRoleFormView.style.display = 'block';
      return true;
    }

    // Show form and hide list
    function showAddRoleForm() {
      if (!window.hasPermission('role_management_add')) {
        showNotification('You do not have permission to add roles.', 'error');
        return;
      }
      console.log('showAddRoleForm called!');
      
      // Get DOM elements
      const addRoleFormView = document.getElementById('addRoleFormView');
      const addRoleForm = document.getElementById('addRoleForm');
      
      console.log('Form view element:', addRoleFormView);
      console.log('Form element:', addRoleForm);
      
      // Reset form
      if (addRoleForm) {
        // Reset form fields
        addRoleForm.reset();
        
        // Reset form title
        const formTitle = addRoleFormView.querySelector('h2');
        if (formTitle) formTitle.textContent = 'Add New Role';
        
        // Reset submit button text
        const submitBtnText = document.getElementById('submitBtnText');
        if (submitBtnText) submitBtnText.textContent = 'Create Role';
        
        console.log('Hiding role management card and showing form...');

        if (showRoleFormInsideCard()) {
          console.log('Found form view, showing role form');
          // Scroll to top of form
          addRoleFormView.scrollIntoView({ behavior: 'smooth' });
        }
        
        // Load permissions checkboxes
        setTimeout(() => {
          loadPermissionsCheckboxes([]);
        }, 100);
        
        // Set focus to first input field
        const firstInput = addRoleForm.querySelector('input:not([type="hidden"]), select, textarea');
        if (firstInput) firstInput.focus();
        
        console.log('Add role form should be visible now');
      } else {
        console.log('addRoleForm element not found!');
      }
    }

    // Show list and hide form
    function showRoleList() {
      const addRoleFormView = document.getElementById('addRoleFormView');
      const addRoleForm = document.getElementById('addRoleForm');
      const roleManagementCard = document.querySelector('#role-management-section .card');
      const roleManagementCardBody = roleManagementCard?.querySelector('.card-body');
      
      console.log('Showing role management card and hiding form...');
      
      if (roleManagementCardBody) {
        roleManagementCardBody.style.display = '';
      }
      
      // Hide the form view
      if (addRoleFormView) {
        addRoleFormView.style.display = 'none';
      }
      
      // Reset form when hiding
      if (addRoleForm) {
        addRoleForm.reset();
        
        // Reset form title and button
        const formTitle = addRoleFormView.querySelector('h2');
        if (formTitle) formTitle.textContent = 'Add New Role';
        
        const submitBtnText = document.getElementById('submitBtnText');
        if (submitBtnText) submitBtnText.textContent = 'Create Role';
        
        // Clear form attributes
        addRoleForm.removeAttribute('data-action');
        addRoleForm.removeAttribute('data-role-id');
      }
      
      // Reload roles to refresh the list
      loadRoles();
    }

    function loadPermissionsCheckboxes(selectedPermissions = [], requiredAction = 'add') {
      console.log('🔄 loadPermissionsCheckboxes called with:', selectedPermissions);
      console.log('🔍 selectedPermissions type:', typeof selectedPermissions);
      console.log('🔍 selectedPermissions length:', selectedPermissions.length);
      
      // Check if user has permission to edit roles
      if (!window.hasPermission(`role_management_${requiredAction}`)) {
        const permissionsList = document.getElementById('permissionsList') || document.getElementById('permissionsContainer');
        if (permissionsList) {
          permissionsList.innerHTML = `
            <div class="alert alert-warning">
              <i class="fas fa-exclamation-triangle me-2"></i>
              You do not have permission to ${requiredAction} roles.
            </div>
          `;
        }
        return;
      }
      
      // Use correct container ID that exists in edit form
      const permissionsList = document.getElementById('permissionsList') || document.getElementById('permissionsContainer');
      console.log('📋 permissionsList found:', !!permissionsList);
      if (!permissionsList) {
        console.error('❌ permissionsList not found!');
        return;
      }

      const availableScreens = window.permissionScreenCatalog || [];
      const actionOptions = ['view', 'add', 'edit', 'delete', 'print'];
      const menuSelect = document.getElementById('permissionMenuSelect');
      const selectedValues = Array.isArray(selectedPermissions)
        ? selectedPermissions
        : Object.entries(selectedPermissions || {})
          .filter(([, enabled]) => enabled === true)
          .map(([permission]) => permission);
      const selectedPermissionSet = new Set(selectedValues);
      const isSelected = permission => selectedPermissionSet.has(permission) ||
        (selectedPermissions && selectedPermissions[permission] === true);
      const syncPersistedPermissions = () => {
        const form = document.getElementById('addRoleForm');
        if (!form) return;
        form.querySelectorAll('[data-persisted-permission]').forEach(input => input.remove());
        selectedPermissionSet.forEach(permission => {
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.name = 'permissions';
          input.value = permission;
          input.checked = true;
          input.hidden = true;
          input.dataset.persistedPermission = 'true';
          form.appendChild(input);
        });
      };
      const actionClass = action => `permission-action-${action}`;
      const slug = value => String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const getMenuDefinition = navItem => {
        const id = navItem.dataset.section;
        const screen = availableScreens.find(item => item.id === id);
        const permission = screen?.permission || slug(id);
        const section = document.getElementById(`${id}-section`);
        const rows = [{
          name: screen?.name || navItem.querySelector('span')?.textContent.trim() || id,
          permission,
          aliases: screen?.aliases || []
        }];
        const tabButtons = section
          ? [...section.querySelectorAll(
            '.tabs-header [data-tab], [role="tablist"] [data-tab], .style-orders-tab-btn, .master-tab, .customer-tab-btn, .profile-tab-btn, .category-tab-btn, .vendor-tab-btn, .nav-tab'
          )]
          : [];
        const usedPermissions = new Set();

        tabButtons.forEach(button => {
          const tabId = button.dataset.tab || button.getAttribute('onclick')?.match(/\(['"]([^'"]+)['"]\)/)?.[1] ||
            button.textContent.trim();
          const tabSlug = slug(tabId);
          if (!tabSlug) return;
          const knownScreen = availableScreens.find(item =>
            item.id === `${id}-${tabSlug}` ||
            item.id === `${id}-${tabSlug.replace(/_/g, '-')}` ||
            item.id === tabSlug
          );
          const tabPermission = knownScreen?.permission || `${permission}_tab_${tabSlug}`;
          if (usedPermissions.has(tabPermission)) return;
          usedPermissions.add(tabPermission);
          rows.push({
            name: button.textContent.trim().replace(/\s+/g, ' ') || tabId,
            permission: tabPermission,
            aliases: knownScreen?.aliases || []
          });
        });

        const childScreens = availableScreens.filter(item => {
          if (item.id === id || usedPermissions.has(item.permission)) return false;
          if (item.group === 'Master tabs') return id === 'masters';
          if (item.group === 'Settings tabs') return id === 'settings';
          if (item.group === 'Report screens') return id === 'reports';
          if (item.group === 'Operational screens') {
            const owners = {
              'customer-profile': 'customers',
              products: 'home',
              components: 'home',
              'style-types': 'style-orders',
              'style-orders-milestones': 'style-orders',
              'prod-plan': 'factory-plan',
              'direct-cost-categories': 'masters'
            };
            return owners[item.id] === id;
          }
          return false;
        });
        childScreens.forEach(screen => {
          if (!usedPermissions.has(screen.permission)) {
            rows.push({ name: screen.name, permission: screen.permission, aliases: screen.aliases || [] });
            usedPermissions.add(screen.permission);
          }
        });

        return { id, name: rows[0].name, permission, aliases: rows[0].aliases, rows, navItem };
      };
      const menus = [...document.querySelectorAll('.nav-item[data-section]')]
        .map(getMenuDefinition);

      if (menuSelect) {
        const selectedMenu = menuSelect.value;
        menuSelect.innerHTML = menus.map(menu =>
          `<option value="${escapeRoleHtml(menu.id)}">${escapeRoleHtml(menu.name)}</option>`
        ).join('');
        if (menus.some(menu => menu.id === selectedMenu)) menuSelect.value = selectedMenu;
        else if (menus.length) menuSelect.value = menus[0].id;
      }

      const renderSelectedMenu = () => {
        const selectedMenu = menus.find(menu => menu.id === menuSelect?.value) || menus[0];
        if (!selectedMenu) {
          permissionsList.innerHTML = '<p class="permission-empty">No menus are available.</p>';
          return;
        }

        let permissionsHTML = `
          <div class="permission-toolbar">
            <div class="permission-menu-summary">
              <strong>${escapeRoleHtml(selectedMenu.name)}</strong>
              <span class="permission-selection-count" data-selection-count></span>
            </div>
            <div class="permission-toolbar-actions">
              <button type="button" class="permission-toolbar-button" data-select-all>Select all</button>
              <button type="button" class="permission-toolbar-button" data-clear-all>Clear all</button>
            </div>
          </div>
          <div class="permission-groups">
            <section class="permission-group">
              <header class="permission-group-header">
                <div>
                  <h3>${escapeRoleHtml(selectedMenu.name)}</h3>
                  <span class="permission-group-meta">Menu, pages and tabs</span>
                </div>
              </header>
              <div class="permission-screen-list">
        `;

        selectedMenu.rows.forEach((screen, index) => {
          const permissionKey = screen.permission;
          const aliases = screen.aliases || [];
          permissionsHTML += `
            <div class="permission-screen-row" data-permission-screen="${escapeRoleHtml(screen.name.toLowerCase())}">
              <div class="permission-screen-name">
                ${index === 0 ? '<span class="permission-level-badge">Menu</span>' : '<span class="permission-level-badge permission-level-child">Page / tab</span>'}
                ${escapeRoleHtml(screen.name)}
              </div>
              <div class="permission-action-list">
          `;

          actionOptions.forEach(action => {
            const permissionId = `${permissionKey}_${action}`;
            const actionAliases = [
              ...aliases.map(alias => `${alias}_${action}`),
              ...(action === 'view' ? aliases : [])
            ];
            const checked = isSelected(permissionId) || actionAliases.some(isSelected);
            const inputId = `perm_${permissionId}`;
            permissionsHTML += `
              <label class="permission-action ${actionClass(action)}" for="${escapeRoleHtml(inputId)}">
                <input type="checkbox" id="${escapeRoleHtml(inputId)}" name="permissionEditor" value="${escapeRoleHtml(permissionId)}"
                  data-permission-checkbox ${checked ? 'checked' : ''}>
                <span>${action.charAt(0).toUpperCase() + action.slice(1)}</span>
              </label>
            `;
          });
          permissionsHTML += '</div></div>';
        });
        permissionsHTML += '</div></section></div>';
        permissionsList.innerHTML = permissionsHTML;

        const updatePermissionSummary = () => {
          const count = permissionsList.querySelectorAll('[data-permission-checkbox]:checked').length;
          const countLabel = permissionsList.querySelector('[data-selection-count]');
          if (countLabel) countLabel.textContent = `${count} permission${count === 1 ? '' : 's'} selected`;
        };

        permissionsList.querySelectorAll('[data-permission-checkbox]').forEach(checkbox => {
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) selectedPermissionSet.add(checkbox.value);
            else selectedPermissionSet.delete(checkbox.value);
            syncPersistedPermissions();
            updatePermissionSummary();
          });
        });
        permissionsList.querySelector('[data-select-all]')?.addEventListener('click', () => {
          permissionsList.querySelectorAll('[data-permission-checkbox]').forEach(checkbox => {
            checkbox.checked = true;
            selectedPermissionSet.add(checkbox.value);
          });
          syncPersistedPermissions();
          updatePermissionSummary();
        });
        permissionsList.querySelector('[data-clear-all]')?.addEventListener('click', () => {
          permissionsList.querySelectorAll('[data-permission-checkbox]').forEach(checkbox => {
            checkbox.checked = false;
            selectedPermissionSet.delete(checkbox.value);
          });
          syncPersistedPermissions();
          updatePermissionSummary();
        });
        syncPersistedPermissions();
        updatePermissionSummary();
      };

      if (menuSelect) menuSelect.onchange = renderSelectedMenu;
      renderSelectedMenu();
      console.log(' Permissions checkboxes rendered');
    }

    // Helper functions for select all/clear all
    function selectAllPermissions() {
      console.log('🔘 Selecting all permissions');
      const permissionCheckboxes = document.querySelectorAll('#permissionsList [data-permission-checkbox]');
      permissionCheckboxes.forEach(checkbox => {
        checkbox.checked = true;
      });
      document.querySelectorAll('#permissionsList [data-group-select]').forEach(checkbox => {
        checkbox.checked = true;
        checkbox.indeterminate = false;
      });
      document.querySelector('#permissionsList [data-selection-count]')?.replaceChildren(
        document.createTextNode(`${permissionCheckboxes.length} permissions selected`)
      );
      showNotification('All permissions selected', 'success');
    }

    function clearAllPermissions() {
      console.log('🗑️ Clearing all permissions');
      const permissionCheckboxes = document.querySelectorAll('#permissionsList [data-permission-checkbox]');
      permissionCheckboxes.forEach(checkbox => {
        checkbox.checked = false;
      });
      document.querySelectorAll('#permissionsList [data-group-select]').forEach(checkbox => {
        checkbox.checked = false;
        checkbox.indeterminate = false;
      });
      document.querySelector('#permissionsList [data-selection-count]')?.replaceChildren(
        document.createTextNode('0 permissions selected')
      );
      showNotification('All permissions cleared', 'info');
    }

    async function handleAddRole(e) {
      e.preventDefault();
      
      const form = e.target;
      const action = form.getAttribute('data-action') || 'create';
      if (!window.hasPermission(action === 'update' ? 'role_management_edit' : 'role_management_add')) {
        showNotification('You do not have permission to save this role.', 'error');
        return;
      }
      const submitBtn = form.querySelector('#saveRoleBtn, button[type="submit"]');
      if (!submitBtn) {
        showNotification('Could not find the role save button. Please refresh and try again.', 'error');
        return;
      }
      const originalText = submitBtn.innerHTML;
      const roleId = form.getAttribute('data-role-id');
      
      try {
        // Disable submit button and show loading
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
        
        console.log('🚀 handleAddRole called with action:', action, 'roleId:', roleId);
        
        // Get form data
        const formData = new FormData(form);
        const companyId = window.tenantContext.getCompanyId();
        
        // Collect both main permissions and sub-permissions
        const selectedPermissions = [];
        form.querySelectorAll('input[name="permissions"]:checked').forEach(checkbox => {
          selectedPermissions.push(checkbox.value);
        });
        form.querySelectorAll('input[name="subPermissions"]:checked').forEach(checkbox => {
          selectedPermissions.push(checkbox.value);
        });
        
        const roleData = {
          name: formData.get('roleName'),
          key: `${companyId}:${String(formData.get('roleName')).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`,
          description: formData.get('roleDescription'),
          status: formData.get('roleStatus'),
          permissions: selectedPermissions
        };
        
        console.log('📝 Form data collected:', roleData);
        
        // Validate form data
        if (!roleData.name || roleData.name.trim().length === 0) {
          console.error('❌ Validation failed: Role name is required');
          throw new Error('Role name is required');
        }
        
        if (!roleData.permissions || roleData.permissions.length === 0) {
          console.error('❌ Validation failed: At least one permission must be selected');
          throw new Error('At least one permission must be selected');
        }
        
        console.log('✅ Form validation passed');
        
        console.log('Submitting role data:', roleData, 'Action:', action);
        
        if (action === 'update') {
          // Update existing role in Supabase
          console.log('🔄 Updating role in Supabase:', roleId, roleData);
          
          const { data: updatedRole, error: updateError } = await supabase
            .from('system_roles')
            .update({
              name: roleData.name,
              key: roleData.key,
              description: roleData.description,
              is_active: roleData.status === 'active',
              updated_at: new Date().toISOString()
            })
            .eq('id', roleId)
            .eq('company_id', companyId)
            .select()
            .single();
          
          if (updateError) {
            console.error('❌ Error updating role:', updateError);
            throw new Error(`Failed to update role: ${updateError.message}`);
          }
          
          console.log('✅ Role updated successfully:', updatedRole);
          
          // Update role permissions by storing them in the permissions field
          if (roleData.permissions && roleData.permissions.length > 0) {
            // Convert permissions array to object format
            const permissionsObject = {};
            roleData.permissions.forEach(perm => {
              permissionsObject[perm] = true;
            });
            
            const { error: permError } = await supabase
              .from('system_roles')
              .update({
                key: roleData.key,
                permissions: permissionsObject,
                updated_at: new Date().toISOString()
              })
              .eq('id', roleId)
              .eq('company_id', companyId);
            
            if (permError) {
              console.error('❌ Error updating permissions:', permError);
              throw new Error(`Failed to update permissions: ${permError.message}`);
            }
          }
          
          showNotification('Role updated successfully!', 'success');
        } else {
          // Add new role to Supabase
          console.log('🆕 Adding new role to Supabase...');
          
          const { data: newRole, error: insertError } = await supabase
            .from('system_roles')
            .insert({
              name: roleData.name,
              key: roleData.key,
              company_id: companyId,
              description: roleData.description,
              is_active: roleData.status === 'active',
              permissions: roleData.permissions && roleData.permissions.length > 0 ? 
                roleData.permissions.reduce((obj, perm) => { obj[perm] = true; return obj; }, {}) : null,
              created_at: new Date().toISOString()
            })
            .select()
            .single();
          
          if (insertError) {
            console.error('❌ Error creating role:', insertError);
            throw new Error(`Failed to create role: ${insertError.message}`);
          }
          
          console.log('✅ Role created successfully:', newRole);
          
          showNotification('Role created successfully!', 'success');
        }
        
        console.log('🎯 Role creation process completed');
        
        // Return to list view and refresh table
        showRoleList();
        
      } catch (error) {
        console.error('Error submitting role form:', error);
        showNotification(error.message || 'Failed to save role', 'error');
      } finally {
        // Re-enable submit button
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    }

    // Add new role to the roles array
    function addRoleToArray(roleData) {
      // Get the current roles from the database-loaded array, not hardcoded rolesData
      const currentRoles = window.roles || [];
      console.log('📝 Current roles in database:', currentRoles.length, currentRoles);
      
      const newRole = {
        id: Date.now(), // Generate temporary ID
        ...roleData,
        userCount: 0,
        createdAt: new Date().toISOString()
      };
      
      // Add to the roles array that's actually being used
      currentRoles.push(newRole);
      console.log('✅ New role added to array:', newRole);
      console.log('📊 Total roles after adding:', currentRoles.length);
    }

    // Update existing role in the roles array
    function updateRoleInArray(roleId, updatedData) {
      // Use database-loaded roles array, not hardcoded rolesData
      const currentRoles = window.roles || [];
      const roleIndex = currentRoles.findIndex(r => r.id === roleId);
      if (roleIndex !== -1) {
        // Update the role data in the global array
        currentRoles[roleIndex] = {
          ...currentRoles[roleIndex],
          ...updatedData
        };
        console.log('✅ Role updated in database array:', currentRoles[roleIndex]);
      } else {
        console.error('❌ Role not found for update:', roleId);
      }
    }

    function editRole(roleId) {
      console.log('🔍 Editing role:', roleId);
      
      if (!window.hasPermission('role_management_edit')) {
        showNotification('You do not have permission to edit roles.', 'error');
        return;
      }
      
      console.log('📋 Available roles in window.roles:', window.roles);
      
      // Find the role data from the database-loaded roles array
      const role = window.roles ? window.roles.find(r => r.id === roleId) : null;
      
      if (role) {
        console.log('✅ Role found for editing:', role);
        showEditRoleForm(role);
      } else {
        console.error('❌ Role not found:', roleId);
        console.error('📊 Available role IDs:', window.roles ? window.roles.map(r => r.id) : 'No roles');
        showNotification('Role not found', 'error');
      }
    }

    // Show edit form with role data
    function showEditRoleForm(roleData) {
      console.log('🎭 showEditRoleForm called with:', roleData);
      
      // Get DOM elements
      const addRoleFormView = document.getElementById('addRoleFormView');
      const addRoleForm = document.getElementById('addRoleForm');
      
      console.log('🔍 DOM Elements Check:');
      console.log('  - addRoleFormView found:', !!addRoleFormView);
      console.log('  - addRoleForm found:', !!addRoleForm);
      console.log('  - addRoleFormView current display:', addRoleFormView ? addRoleFormView.style.display : 'N/A');
      console.log('  - addRoleForm current display:', addRoleForm ? addRoleForm.style.display : 'N/A');
      
      if (!addRoleFormView || !addRoleForm) {
        console.error('❌ Form elements not found - addRoleFormView:', !!addRoleFormView, 'addRoleForm:', !!addRoleForm);
        return;
      }
      
      console.log('✅ Form elements found, proceeding with edit...');
      
      // Check if user has edit permission and disable fields if not
      const hasEditPermission = window.hasPermission('role_management_edit');
      console.log('🔐 User has role_management_edit permission:', hasEditPermission);
      
      // Update form title
      const formTitle = addRoleFormView.querySelector('h2');
      if (formTitle) {
        console.log('📝 Updating form title to: Edit Role');
        formTitle.textContent = hasEditPermission ? 'Edit Role' : 'View Role Details';
      } else {
        console.log('⚠️ Form title element not found');
      }
      
      // Populate form with role data using correct element IDs
      const nameField = addRoleForm.querySelector('#roleManagementName') || document.getElementById('roleManagementName');
      const descField = addRoleForm.querySelector('#roleManagementDescription') || document.getElementById('roleManagementDescription');
      const statusField = addRoleForm.querySelector('#roleManagementStatus') || document.getElementById('roleManagementStatus');
      
      // Disable fields if user doesn't have edit permission
      if (nameField) nameField.disabled = !hasEditPermission;
      if (descField) descField.disabled = !hasEditPermission;
      if (statusField) statusField.disabled = !hasEditPermission;
      
      console.log('🔍 Form fields found:', {
        nameField: !!nameField,
        descField: !!descField,
        statusField: !!statusField
      });
      
      if (nameField) {
        console.log('📝 Setting name field to:', roleData.name);
        nameField.value = roleData.name || '';
      } else {
        console.log('⚠️ Name field not found');
      }
      
      if (descField) {
        console.log('📝 Setting description field to:', roleData.description);
        descField.value = roleData.description || '';
      } else {
        console.log('⚠️ Description field not found');
      }
      
      if (statusField) {
        console.log('📝 Setting status field to:', roleData.status || 'active');
        statusField.value = roleData.status || 'active';
      } else {
        console.log('⚠️ Status field not found');
      }
      
      // Update submit button text and state
      const submitBtnText = document.getElementById('submitBtnText');
      const submitBtn = addRoleForm.querySelector('button[type="submit"]');
      if (submitBtnText) {
        console.log('📝 Updating submit button text to:', hasEditPermission ? 'Update Role' : 'Close');
        submitBtnText.textContent = hasEditPermission ? 'Update Role' : 'Close';
      } else {
        console.log('⚠️ Submit button text element not found');
      }
      
      if (submitBtn) {
        submitBtn.disabled = !hasEditPermission;
        if (!hasEditPermission) {
          submitBtn.onclick = function() {
            // Just close the form instead of submitting
            clearPermissionForm();
          };
        }
      }
      
      // Store role ID for editing
      console.log('📝 Setting form attributes - action: update, roleId:', roleData.id);
      addRoleForm.setAttribute('data-action', 'update');
      addRoleForm.setAttribute('data-role-id', roleData.id);
      
      // Show the edit form inside the role management card.
      console.log('🎬 Showing edit form...');
      if (showRoleFormInsideCard()) {
        console.log('✅ Showing form view - setting display to block');
        addRoleFormView.style.visibility = 'visible';
        addRoleFormView.style.opacity = '1';
        addRoleFormView.style.position = 'static';
        
        // Scroll to top of form
        addRoleFormView.scrollIntoView({ behavior: 'smooth' });
        
        // Verify form is visible after scroll
        setTimeout(() => {
          console.log('🔍 Form visibility check after scroll:');
          console.log('  - Form display style:', addRoleFormView.style.display);
          console.log('  - Form visibility style:', addRoleFormView.style.visibility);
          console.log('  - Form offset width:', addRoleFormView.offsetWidth);
          console.log('  - Form offset height:', addRoleFormView.offsetHeight);
          console.log('  - Form is in viewport:', isElementInViewport(addRoleFormView));
        }, 500);
      } else {
        console.log('❌ Form view not found');
      }
      
      console.log('🎯 Edit form should be visible now');
      
      // Load permissions checkboxes with selected permissions
      let permissionsArray = [];
      if (roleData.permissions) {
        if (typeof roleData.permissions === 'string') {
          try {
            const parsed = JSON.parse(roleData.permissions);
            // Get all permission keys that are true
            permissionsArray = Object.keys(parsed).filter(key => 
              parsed[key] === true
            );
            console.log('📝 Parsed permissions from JSON:', permissionsArray);
          } catch (e) {
            console.error('Error parsing permissions JSON:', e);
            // If parsing fails, try to use string as array
            permissionsArray = roleData.permissions.split(',').map(p => p.trim());
            console.log('📝 Using split permissions:', permissionsArray);
          }
        } else if (Array.isArray(roleData.permissions)) {
          permissionsArray = roleData.permissions;
          console.log('📝 Using permissions array:', permissionsArray);
        } else if (typeof roleData.permissions === 'object') {
          // Handle object permissions - get all keys with true values
          permissionsArray = Object.keys(roleData.permissions).filter(key => 
            roleData.permissions[key] === true
          );
          console.log('📝 Using object permissions:', permissionsArray);
        }
      } else {
        // If no permissions, create empty array
        permissionsArray = [];
        console.log('📝 No permissions found, using empty array');
      }
      
      console.log('🔄 Loading permissions checkboxes with:', permissionsArray);
      setTimeout(() => {
        loadPermissionsCheckboxes(permissionsArray, 'edit');
      }, 100);
      
      // Set focus to first input field
      setTimeout(() => {
        const firstInput = addRoleForm.querySelector('input:not([type="hidden"]), select, textarea');
        if (firstInput) {
          console.log('🎯 Setting focus to first input field');
          firstInput.focus();
        } else {
          console.log('⚠️ No input field found to focus');
        }
      }, 200);
      
      console.log('Edit role form setup complete');
    }

    // Helper function to check if element is in viewport
    function isElementInViewport(el) {
      const rect = el.getBoundingClientRect();
      return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
        rect.right <= (window.innerWidth || document.documentElement.clientWidth)
      );
    }

    
    function showSelectedPermissions() {
      const selectedCheckboxes = document.querySelectorAll('#permissionsList input[type="checkbox"]:checked');
      const selectedPermissions = Array.from(selectedCheckboxes).map(cb => cb.value || cb.id);
      
      console.log('👁️ Selected permissions:', selectedPermissions);
      
      if (selectedPermissions.length === 0) {
        showNotification('No permissions selected', 'warning');
      } else {
        showNotification(`${selectedPermissions.length} permission${selectedPermissions.length !== 1 ? 's' : ''} selected`, 'info');
      }
    }

    function deleteRole(roleId) {
      // Check delete permission first
      if (!window.hasPermission('role_management_delete')) {
        showNotification('You do not have permission to delete roles.', 'error');
        return;
      }
      
      if (confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
        console.log('Deleting role:', roleId);
        // Simulate deletion
        setTimeout(() => {
          showNotification('Role deleted successfully', 'success');
          loadRoles();
        }, 500);
      }
    }

    // Print role function
    function printRole(roleId) {
      console.log('🖨️ Printing role:', roleId);
      
      // Find the role data
      const role = window.roles ? window.roles.find(r => r.id === roleId) : null;
      
      if (!role) {
        console.error('❌ Role not found for printing:', roleId);
        showNotification('Role not found', 'error');
        return;
      }
      
      console.log('📄 Creating printable content for role:', role.name);
      
      // Create a new window for printing
      const printWindow = window.open('', '_blank', 'width=800,height=600');
      
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Role Details - ${role.name}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 20px;
              padding: 20px;
              background: white;
            }
            .header {
              text-align: center;
              margin-bottom: 30px;
              padding-bottom: 20px;
              border-bottom: 2px solid #2563eb;
            }
            .role-info {
              margin-bottom: 20px;
            }
            .info-row {
              display: flex;
              margin-bottom: 10px;
              align-items: flex-start;
            }
            .info-label {
              font-weight: bold;
              width: 150px;
              color: #374151;
            }
            .info-value {
              flex: 1;
              color: #1f2937;
            }
            .permissions-section {
              margin-top: 20px;
            }
            .permissions-title {
              font-weight: bold;
              margin-bottom: 10px;
              color: #2563eb;
            }
            .permission-item {
              background: #f8fafc;
              padding: 8px;
              margin-bottom: 5px;
              border-radius: 4px;
              border-left: 3px solid #2563eb;
            }
            .footer {
              margin-top: 30px;
              text-align: center;
              font-size: 12px;
              color: #6b7280;
            }
            @media print {
              body { margin: 0; padding: 15px; }
              .no-print { display: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Role Details</h1>
            <p style="color: #6b7280; font-size: 14px;">Generated on: ${new Date().toLocaleDateString()}</p>
          </div>
          
          <div class="role-info">
            <div class="info-row">
              <span class="info-label">Role Name:</span>
              <span class="info-value">${role.name}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Description:</span>
              <span class="info-value">${role.description || 'No description'}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Status:</span>
              <span class="info-value">${role.is_active ? 'Active' : 'Inactive'}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Created:</span>
              <span class="info-value">${role.created_at ? new Date(role.created_at).toLocaleDateString() : 'N/A'}</span>
            </div>
          </div>
          
          <div class="permissions-section">
            <h3 class="permissions-title">Permissions</h3>
            ${formatRolePermissionsForPrint(role.permissions)}
          </div>
          
          <div class="footer no-print">
            <p>This is a system-generated document</p>
          </div>
        </body>
        </html>
      `);
      
      // Wait for content to load, then print
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
      printWindow.close();
      
      showNotification('Role sent to printer', 'success');
    }

    // Helper function to format permissions for printing
    function formatRolePermissionsForPrint(permissions) {
      if (!permissions) return '<p>No permissions assigned</p>';
      
      let permissionsHTML = '';
      if (typeof permissions === 'string') {
        try {
          const parsed = JSON.parse(permissions);
          Object.keys(parsed).forEach(key => {
            if (key !== 'users' && key !== 'reports' && key !== 'factories') {
              permissionsHTML += `
                <div class="permission-item">
                  <strong>${key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</strong>
                </div>
              `;
            }
          });
        } catch (e) {
          permissionsHTML = '<p>Error loading permissions</p>';
        }
      } else if (Array.isArray(permissions)) {
        permissions.forEach(perm => {
          permissionsHTML += `
            <div class="permission-item">
              <strong>${perm.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</strong>
            </div>
          `;
        });
      }
      
      return permissionsHTML;
    }

    function getSelectedRoleIds() {
      const selectedCheckboxes = document.querySelectorAll('.role-checkbox:checked');
      return Array.from(selectedCheckboxes).map(cb => cb.value);
    }

    function bulkEditRoles() {
      const selectedIds = getSelectedRoleIds();
      console.log('📝 Bulk editing roles:', selectedIds);
      
      if (selectedIds.length === 0) {
        showNotification('Please select at least one role to edit', 'error');
        return;
      }
      
      if (selectedIds.length === 1) {
        // If only one role selected, open edit form
        editRole(selectedIds[0]);
      } else {
        // If multiple roles selected, show message
        showNotification(`Bulk editing ${selectedIds.length} roles is not supported yet. Please edit roles one by one.`, 'warning');
      }
    }

    function bulkDeleteRoles() {
      const selectedIds = getSelectedRoleIds();
      console.log('🗑️ Bulk deleting roles:', selectedIds);
      
      if (selectedIds.length === 0) {
        showNotification('Please select at least one role to delete', 'error');
        return;
      }
      
      if (confirm(`Are you sure you want to delete ${selectedIds.length} role${selectedIds.length !== 1 ? 's' : ''}? This action cannot be undone.`)) {
        // Simulate bulk deletion
        setTimeout(() => {
          showNotification(`${selectedIds.length} role${selectedIds.length !== 1 ? 's' : ''} deleted successfully`, 'success');
          // Clear selections
          document.querySelectorAll('.role-checkbox:checked').forEach(cb => cb.checked = false);
          updateBulkActions();
          loadRoles();
        }, 1000);
      }
    }

    function bulkPrintRoles() {
      const selectedIds = getSelectedRoleIds();
      console.log('🖨️ Bulk printing roles:', selectedIds);
      
      if (selectedIds.length === 0) {
        showNotification('Please select at least one role to print', 'error');
        return;
      }
      
      // Find selected roles
      const selectedRoles = window.roles ? window.roles.filter(r => selectedIds.includes(r.id)) : [];
      
      if (selectedRoles.length === 0) {
        showNotification('No valid roles found for printing', 'error');
        return;
      }
      
      // Create a new window for printing multiple roles
      const printWindow = window.open('', '_blank', 'width=800,height=600');
      
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Roles Report - ${selectedRoles.length} Roles</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              margin: 20px;
              padding: 20px;
              background: white;
            }
            .header {
              text-align: center;
              margin-bottom: 30px;
              padding-bottom: 20px;
              border-bottom: 2px solid #2563eb;
            }
            .role-card {
              margin-bottom: 25px;
              padding: 20px;
              border: 1px solid #e5e7eb;
              border-radius: 8px;
              background: #f9fafb;
            }
            .role-title {
              font-size: 18px;
              font-weight: bold;
              color: #2563eb;
              margin-bottom: 10px;
            }
            .role-info {
              margin-bottom: 15px;
            }
            .info-row {
              display: flex;
              margin-bottom: 8px;
              align-items: flex-start;
            }
            .info-label {
              font-weight: bold;
              width: 120px;
              color: #374151;
            }
            .info-value {
              flex: 1;
              color: #1f2937;
            }
            .permissions-section {
              margin-top: 15px;
            }
            .permissions-title {
              font-weight: bold;
              margin-bottom: 8px;
              color: #2563eb;
            }
            .permission-item {
              background: #f8fafc;
              padding: 6px;
              margin-bottom: 4px;
              border-radius: 4px;
              border-left: 3px solid #2563eb;
            }
            .footer {
              margin-top: 30px;
              text-align: center;
              font-size: 12px;
              color: #6b7280;
            }
            @media print {
              body { margin: 0; padding: 15px; }
              .no-print { display: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Roles Report</h1>
            <p style="color: #6b7280; font-size: 14px;">Generated on: ${new Date().toLocaleDateString()} | Total: ${selectedRoles.length} roles</p>
          </div>
          
          ${selectedRoles.map((role, index) => `
            <div class="role-card">
              <div class="role-title">${index + 1}. ${role.name}</div>
              <div class="role-info">
                <div class="info-row">
                  <span class="info-label">Description:</span>
                  <span class="info-value">${role.description || 'No description'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Status:</span>
                  <span class="info-value">${role.is_active ? 'Active' : 'Inactive'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Created:</span>
                  <span class="info-value">${role.created_at ? new Date(role.created_at).toLocaleDateString() : 'N/A'}</span>
                </div>
                <div class="info-row">
                  <span class="info-label">Users:</span>
                  <span class="info-value">${role.user_count || 0}</span>
                </div>
              </div>
              
              <div class="permissions-section">
                <h4 class="permissions-title">Permissions</h4>
                ${formatRolePermissionsForPrint(role.permissions)}
              </div>
            </div>
          `).join('')}
          
          <div class="footer no-print">
            <p>This is a system-generated document</p>
          </div>
        </body>
        </html>
      `);
      
      // Wait for content to load, then print
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
      printWindow.close();
      
      showNotification(`${selectedRoles.length} role${selectedRoles.length !== 1 ? 's' : ''} sent to printer`, 'success');
    }

    function filterRoles(searchTerm) {
      console.log('Filtering roles by:', searchTerm);
      const rolesTableBody = document.getElementById('rolesTableBody');
      if (!rolesTableBody) return;
      
      const rows = rolesTableBody.querySelectorAll('tr');
      const term = searchTerm.toLowerCase().trim();
      
      rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        if (text.includes(term) || term === '') {
          row.style.display = '';
        } else {
          row.style.display = 'none';
        }
      });
    }

    function filterRolesByStatus(status) {
      console.log('Filtering roles by status:', status);
      const rolesTableBody = document.getElementById('rolesTableBody');
      if (!rolesTableBody) return;
      
      const rows = rolesTableBody.querySelectorAll('tr');
      
      rows.forEach(row => {
        if (status === '') {
          row.style.display = '';
        } else {
          const statusCell = row.querySelector('td:nth-child(4)'); // Status column
          if (statusCell) {
            const cellText = statusCell.textContent.toLowerCase().trim();
            if (cellText.includes(status.toLowerCase())) {
              row.style.display = '';
            } else {
              row.style.display = 'none';
            }
          }
        }
      });
    }

    function showNotification(message, type = 'info') {
      // Simple notification system
      const notification = document.createElement('div');
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        border-radius: 8px;
        color: white;
        font-weight: 500;
        z-index: 10000;
        max-width: 300px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      `;
      
      if (type === 'success') {
        notification.style.background = '#10b981';
      } else if (type === 'error') {
        notification.style.background = '#ef4444';
      } else {
        notification.style.background = '#3b82f6';
      }
      
      notification.textContent = message;
      document.body.appendChild(notification);
      
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 3000);
    }
    window.showAppNotification = showNotification;

    // Initialize role management when DOM is ready
    document.addEventListener('DOMContentLoaded', function() {
      initRoleManagement();
      initializeChecklists();
    });

    // Permission Item Action Functions
    function addPermissionItem(permissionId) {
      console.log('➕ Adding permission item:', permissionId);
      showNotification(`Adding permission: ${permissionId}`, 'info');
      // This would normally open a modal or form to add a new permission
    }

    function editPermissionItem(permissionId) {
      console.log('📝 Editing permission item:', permissionId);
      showNotification(`Editing permission: ${permissionId}`, 'info');
      // This would normally open a modal or form with the permission data
    }

    function deletePermissionItem(permissionId) {
      console.log('🗑️ Deleting permission item:', permissionId);
      if (confirm(`Are you sure you want to delete permission "${permissionId}"?`)) {
        showNotification(`Permission "${permissionId}" deleted successfully`, 'success');
        // This would normally delete the permission from database
      }
    }

    // Make functions globally accessible for onclick handlers
    window.editRole = editRole;
    window.deleteRole = deleteRole;
    window.printRole = printRole;
    window.loadRoles = loadRoles;
    window.loadStylesDropdown = loadStylesDropdown;
    window.selectAllPermissions = selectAllPermissions;
    window.clearAllPermissions = clearAllPermissions;
    window.showSelectedPermissions = showSelectedPermissions;
    window.handleDashboardChecklist = handleDashboardChecklist;
    window.handleUserChecklist = handleUserChecklist;
    window.handleRoleChecklist = handleRoleChecklist;
    window.initializeChecklists = initializeChecklists;
    window.togglePermissionEditor = togglePermissionEditor;
    window.addNewPermission = addNewPermission;
    window.updatePermission = updatePermission;
    window.deletePermission = deletePermission;
    window.clearPermissionForm = clearPermissionForm;
    window.editPermission = editPermission;
    window.addPermissionItem = addPermissionItem;
    window.editPermissionItem = editPermissionItem;
    window.deletePermissionItem = deletePermissionItem;

    // Checklist Functions for All Screens
    function handleDashboardChecklist() {
      console.log('📋 Dashboard checklist changed');
      const checkboxes = document.querySelectorAll('input[name="dashboard-checklist"]:checked');
      const selectedItems = Array.from(checkboxes).map(cb => cb.value);
      console.log('✅ Dashboard items checked:', selectedItems);
      showNotification(`${selectedItems.length} dashboard item${selectedItems.length !== 1 ? 's' : ''} checked`, 'info');
    }

    function handleUserChecklist() {
      console.log('👥 User checklist changed');
      const checkboxes = document.querySelectorAll('input[name="user-checklist"]:checked');
      const selectedItems = Array.from(checkboxes).map(cb => cb.value);
      console.log('✅ User management items checked:', selectedItems);
      showNotification(`${selectedItems.length} user management item${selectedItems.length !== 1 ? 's' : ''} checked`, 'info');
    }

    function handleRoleChecklist() {
      console.log('🛡️ Role checklist changed');
      const checkboxes = document.querySelectorAll('input[name="role-checklist"]:checked');
      const selectedItems = Array.from(checkboxes).map(cb => cb.value);
      console.log('✅ Role management items checked:', selectedItems);
      showNotification(`${selectedItems.length} role management item${selectedItems.length !== 1 ? 's' : ''} checked`, 'info');
    }

    // Initialize checklist event listeners
    function initializeChecklists() {
      console.log('🔧 Initializing all checklists...');
      
      // Dashboard checklist
      const dashboardCheckboxes = document.querySelectorAll('input[name="dashboard-checklist"]');
      dashboardCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', handleDashboardChecklist);
      });
      
      // User management checklist
      const userCheckboxes = document.querySelectorAll('input[name="user-checklist"]');
      userCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', handleUserChecklist);
      });
      
      // Role management checklist
      const roleCheckboxes = document.querySelectorAll('input[name="role-checklist"]');
      roleCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', handleRoleChecklist);
      });
      
      console.log('✅ All checklists initialized');
    }

    // Permission Editor Functions
    let currentEditingPermission = null;

    function togglePermissionEditor() {
      console.log('🔧 Toggling permission editor');
      const editor = document.getElementById('permissionEditor');
      
      if (editor.style.display === 'none' || editor.style.display === '') {
        console.log('📝 Opening permission editor');
        editor.style.display = 'block';
        showNotification('Permission editor opened', 'info');
      } else {
        console.log('📝 Closing permission editor');
        editor.style.display = 'none';
        clearPermissionForm();
        showNotification('Permission editor closed', 'info');
      }
    }

    function addNewPermission() {
      console.log('➕ Adding new permission');
      
      const name = document.getElementById('permissionNameInput').value.trim();
      const description = document.getElementById('permissionDescInput').value.trim();
      const type = document.getElementById('permissionTypeInput').value;
      
      if (!name) {
        showNotification('Permission name is required', 'error');
        return;
      }
      
      if (!description) {
        showNotification('Permission description is required', 'error');
        return;
      }
      
      // Create new permission object
      const newPermission = {
        id: Date.now(),
        name: name,
        description: description,
        type: type,
        created_at: new Date().toISOString()
      };
      
      console.log('✅ New permission created:', newPermission);
      
      // Add to permissions list (this would normally save to database)
      showNotification(`Permission "${name}" added successfully`, 'success');
      clearPermissionForm();
      
      // Refresh permissions list
      loadPermissionsCheckboxes([]);
    }

    function updatePermission() {
      console.log('🔄 Updating permission');
      
      if (!currentEditingPermission) {
        showNotification('No permission selected for editing', 'warning');
        return;
      }
      
      const name = document.getElementById('permissionNameInput').value.trim();
      const description = document.getElementById('permissionDescInput').value.trim();
      const type = document.getElementById('permissionTypeInput').value;
      
      if (!name) {
        showNotification('Permission name is required', 'error');
        return;
      }
      
      // Update permission object
      currentEditingPermission.name = name;
      currentEditingPermission.description = description;
      currentEditingPermission.type = type;
      
      console.log('✅ Permission updated:', currentEditingPermission);
      showNotification(`Permission "${name}" updated successfully`, 'success');
      clearPermissionForm();
    }

    function deletePermission() {
      console.log('🗑️ Deleting permission');
      
      if (!currentEditingPermission) {
        showNotification('No permission selected for deletion', 'warning');
        return;
      }
      
      if (confirm(`Are you sure you want to delete permission "${currentEditingPermission.name}"?`)) {
        console.log('✅ Permission deleted:', currentEditingPermission);
        showNotification(`Permission "${currentEditingPermission.name}" deleted successfully`, 'success');
        clearPermissionForm();
      }
    }

    function clearPermissionForm() {
      console.log('🧹 Clearing permission form');
      document.getElementById('permissionNameInput').value = '';
      document.getElementById('permissionDescInput').value = '';
      document.getElementById('permissionTypeInput').value = 'page';
      currentEditingPermission = null;
    }

    function editPermission(permissionId) {
      console.log('📝 Editing permission:', permissionId);
      
      // Find permission data (this would normally come from database)
      const permission = { id: permissionId, name: 'Sample Permission', description: 'Sample description', type: 'page' };
      
      currentEditingPermission = permission;
      
      // Populate form fields
      document.getElementById('permissionNameInput').value = permission.name;
      document.getElementById('permissionDescInput').value = permission.description;
      document.getElementById('permissionTypeInput').value = permission.type;
      
      // Show editor if not visible
      const editor = document.getElementById('permissionEditor');
      if (editor.style.display === 'none') {
        togglePermissionEditor();
      }
      
      showNotification(`Editing permission "${permission.name}"`, 'info');
    }

    function initUI() {
      // User profile dropdown toggle
      const userProfile = document.querySelector('.user-profile');
      if (userProfile) {
        userProfile.addEventListener('click', function(e) {
          e.stopPropagation();
          this.classList.toggle('active');
        });
      }
      
      // Close dropdown when clicking outside
      document.addEventListener('click', function() {
        const dropdown = document.querySelector('.user-profile.active');
        if (dropdown) {
          dropdown.classList.remove('active');
        }
      });
    }

    // Function to initialize user dropdown
    function initUserDropdown() {
      console.log('Initializing user dropdown...');
      
      // Function to close all dropdowns
      const closeAllDropdowns = () => {
        const activeDropdowns = document.querySelectorAll('.user-profile.active');
        console.log('Closing all dropdowns. Found active:', activeDropdowns.length);
        activeDropdowns.forEach(dropdown => {
          dropdown.classList.remove('active');
        });
      };

      // Handle clicks on the document
      document.addEventListener('click', function(e) {
        const target = e.target instanceof Element ? e.target : e.target.parentElement;
        if (!target) return;

        // Check if click is on logout button (handle this first)
        const logoutBtn = target.closest('#dropdownLogoutBtn, #sidebarLogoutBtn');
        if (logoutBtn) {
          console.log('Logout button clicked');
          e.preventDefault();
          e.stopPropagation();
          handleLogout(logoutBtn);
          return;
        }

        const profileSettingsLink = target.closest('#profileSettingsLink');
        if (profileSettingsLink) {
          e.preventDefault();
          e.stopPropagation();
          closeAllDropdowns();
          openProfileSettings();
          return;
        }

        const helpSupportButton = target.closest('#helpSupportBtn');
        if (helpSupportButton) {
          e.preventDefault();
          e.stopPropagation();
          window.showAppNotification?.('For help and support, please contact your system administrator.', 'info');
          return;
        }
        
        // Check if click is on user profile or its children
        const userProfile = target.closest('.user-profile');
        if (userProfile) {
          console.log('User profile clicked');
          e.preventDefault();
          e.stopPropagation();
          
          const isActive = userProfile.classList.contains('active');
          console.log('Dropdown is currently:', isActive ? 'open' : 'closed');
          
          closeAllDropdowns();
          
          if (!isActive) {
            console.log('Opening dropdown');
            userProfile.classList.add('active');
            
            // Add a one-time click handler to close when clicking outside
            const clickOutsideHandler = (event) => {
              if (!userProfile.contains(event.target)) {
                console.log('Clicked outside, closing dropdown');
                userProfile.classList.remove('active');
                document.removeEventListener('click', clickOutsideHandler);
              }
            };
            
            // Add the event listener with a small delay to avoid immediate close
            setTimeout(() => {
              document.addEventListener('click', clickOutsideHandler);
            }, 10);
          }
          return;
        }
        
        // Close dropdowns when clicking outside
        closeAllDropdowns();
      }, true); // Use capture phase to ensure we catch the event first
      
      // Add keyboard navigation support
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
          closeAllDropdowns();
        }
      });
      
      console.log('User dropdown initialization complete');
      
      // Log the dropdown element for debugging
      const dropdownMenu = document.querySelector('.dropdown-menu');
      console.log('Dropdown menu element:', dropdownMenu);
      console.log('User profile element:', document.querySelector('.user-profile'));
    }
    
    // Check authentication state
    async function checkAuthState() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Error checking auth state:', error);
          return false;
        }
        
        if (!session) {
          console.log('No active session');
          return false;
        }
        
        console.log('User is authenticated:', session.user.email);
        return true;
      } catch (error) {
        console.error('Error in checkAuthState:', error);
        return false;
      }
    }
    
    // Initialize the application when the DOM is fully loaded
    document.addEventListener('DOMContentLoaded', async function() {
      console.log('Initializing dashboard...');
      
      // Check authentication state first
      await checkAuthState();

      // Load processes for the processes card (commented out - function not implemented yet)
      // loadProcesses();

      // Initialize other components...
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.error('Error checking session:', sessionError);
        window.location.href = 'index.html';
        return;
      }
      
      if (!session) {
        console.log('No active session, redirecting to login');
        window.location.href = 'index.html';
        return;
      }
      
      console.log('User is authenticated, initializing UI...');
      
      // Initialize user dropdown (handles all dropdown functionality)
      initUserDropdown();
      
      // Set up auth state change listener
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        console.log('Auth state changed:', event);
        
        if (event === 'SIGNED_OUT') {
          console.log('User signed out, redirecting to login...');
          // Clear all auth related data
          localStorage.removeItem('sb-auth-token');
          sessionStorage.clear();
          window.location.href = 'index.html';
        }
      });
      
      // Clean up listener when page unloads
      window.addEventListener('unload', () => {
        if (subscription) {
          subscription.unsubscribe();
        }
      });
      
      // Load user data
      if (session.user) {
        updateUserIdentity(session.user);
      }
    });

    async function openProfileSettings() {
      if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
        try {
          await window.loadUserPermissionsFromDB();
          window.applyPermissionsToUI?.();
        } catch (error) {
          return;
        }
      }

      const hasProfileSettingsAccess =
        window.hasPermission?.('settings') || window.hasPermission?.('settings_user_profile');
      if (!window.hasScreenPermission?.('settings') || !hasProfileSettingsAccess) {
        window.showAppNotification?.('You do not have permission to access Profile Settings.', 'error');
        return;
      }

      const settingsNav = document.querySelector('.nav-item[data-section="settings"]');
      if (!settingsNav || settingsNav.hidden) {
        window.showAppNotification?.('Profile Settings is unavailable for your account.', 'error');
        return;
      }

      settingsNav.dataset.tab = 'user-profile';
      settingsNav.click();
      delete settingsNav.dataset.tab;
    }

    // Handle logout functionality
    async function handleLogout(logoutButton) {
      const originalContent = logoutButton.innerHTML;
      logoutButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Logging out...';
      logoutButton.disabled = true;
      
      try {
        document.querySelectorAll('.user-profile.active').forEach(dropdown => {
          dropdown.classList.remove('active');
        });
        
        const client = await window.ensureSupabaseClient();
        if (!client?.auth?.signOut) {
          throw new Error('Authentication service is unavailable. Please refresh and try again.');
        }
        const { error } = await client.auth.signOut();
        if (error) {
          throw error;
        }
        window.location.replace('index.html');
      } catch (error) {
        logoutButton.disabled = false;
        logoutButton.innerHTML = originalContent;
        showNotification(`Could not sign out: ${error.message || 'Please try again.'}`, 'error');
      }
    }

    // Company Logo Upload Functionality
    document.addEventListener('DOMContentLoaded', function() {
      const logoUpload = document.getElementById('logo-upload');
      const logoPreview = document.getElementById('logo-preview');
      const uploadLogoBtn = document.getElementById('upload-logo-btn');
      const removeLogoBtn = document.getElementById('remove-logo-btn');
      const logoPlaceholder = document.querySelector('.logo-placeholder');

      // Handle upload button click
      if (uploadLogoBtn) {
        uploadLogoBtn.addEventListener('click', () => {
          logoUpload.click();
        });
      }

      // Handle file selection
      if (logoUpload) {
        logoUpload.addEventListener('change', (e) => {
          const file = e.target.files[0];
          if (file) {
            // Check file size (2MB max)
            if (file.size > 2 * 1024 * 1024) {
              alert('File size should not exceed 2MB');
              return;
            }
            
            // Check file type
            const validTypes = ['image/jpeg', 'image/png', 'image/gif'];
            if (!validTypes.includes(file.type)) {
              alert('Please select a valid image file (JPG, PNG, GIF)');
              return;
            }

            const reader = new FileReader();
            reader.onload = (event) => {
              if (logoPreview) {
                logoPreview.src = event.target.result;
                logoPreview.style.display = 'block';
              }
              if (logoPlaceholder) logoPlaceholder.style.display = 'none';
              if (removeLogoBtn) removeLogoBtn.style.display = 'inline-flex';
            };
            reader.readAsDataURL(file);
          }
        });
      }

      // Handle remove logo
      if (removeLogoBtn) {
        removeLogoBtn.addEventListener('click', () => {
          if (logoPreview) {
            logoPreview.src = '';
            logoPreview.style.display = 'none';
          }
          if (logoUpload) logoUpload.value = '';
          if (logoPlaceholder) logoPlaceholder.style.display = 'block';
          removeLogoBtn.style.display = 'none';
        });
      }
    });

    // Factory Management is now handled by the FactoryManager class in factories.js
    
    // User Management
    // User Management
    document.addEventListener('DOMContentLoaded', function() {
      console.log('DOM fully loaded, initializing user management...');
      
      // Get DOM elements
      const userListView = document.getElementById('userListView');
      const addUserFormView = document.getElementById('addUserFormView');
      const addUserBtn = document.getElementById('addUserBtn');
      const cancelAddUser = document.getElementById('cancelAddUser');
      const cancelFormBtn = document.getElementById('cancelForm');
      const usersTableBody = document.querySelector('#userListView tbody');
      const addUserForm = document.getElementById('addUserForm');
      
      // Load system roles into the user form dropdown (for both Add and Edit)
      async function loadSystemRolesForUserForm() {
        console.log('🚀 loadSystemRolesForUserForm() called');
        
        const roleSelect = document.getElementById('userSystemRole');
        if (!roleSelect) {
          console.warn('⚠️ userSystemRole element not found in DOM');
          return;
        }
        
        console.log('✅ Found userSystemRole element');
        
        try {
          console.log('🔧 Loading system roles for user form...');

          // First try to use the global roles array (synced with Role Management)
          let roles = window.roles;

          if (!roles || roles.length === 0) {
            console.log('🔄 Global roles not available, loading from database...');
            // Use the global ensureSupabaseClient function
            const supabase = await window.ensureSupabaseClient();

            // Load roles from database - try multiple tables
            let rolesData = null;
            let error = null;

            // Try 1: system_roles table
            console.log('🔍 Trying system_roles table...');
            const result1 = await supabase
              .from('system_roles')
              .select('id, name, is_active')
              .order('name');
            
            if (!result1.error && result1.data && result1.data.length > 0) {
              rolesData = result1.data;
              console.log('✅ Found roles in system_roles table:', rolesData);
            } else {
              console.log('⚠️ system_roles table query failed or empty:', result1.error);
              
              // Try 2: roles table with is_system_role filter
              console.log('🔍 Trying roles table with is_system_role filter...');
              const result2 = await supabase
                .from('roles')
                .select('id, name, is_system_role')
                .eq('is_system_role', true)
                .order('name');
              
              if (!result2.error && result2.data && result2.data.length > 0) {
                rolesData = result2.data;
                console.log('✅ Found roles in roles table:', rolesData);
              } else {
                console.log('⚠️ roles table query failed or empty:', result2.error);
                
                // Try 3: roles table without filter
                console.log('🔍 Trying roles table without filter...');
                const result3 = await supabase
                  .from('roles')
                  .select('id, name')
                  .order('name');
                
                if (!result3.error && result3.data && result3.data.length > 0) {
                  rolesData = result3.data;
                  console.log('✅ Found roles in roles table (no filter):', rolesData);
                } else {
                  console.log('⚠️ All database queries failed, using fallback');
                  error = result3.error || new Error('No roles found in any table');
                }
              }
            }

            if (error || !rolesData || rolesData.length === 0) {
              console.error('❌ Error loading system roles from database:', error);
              // Use fallback roles if database fails
              roles = [
                { id: 'admin', name: 'Admin', is_active: true },
                { id: 'super-admin', name: 'Super Admin', is_active: true },
                { id: 'manager', name: 'Manager', is_active: true },
                { id: 'user', name: 'User', is_active: true }
              ];
              console.log('🔄 Using fallback roles:', roles);
            } else {
              // Filter only active roles on client side
              roles = rolesData.filter(role => role.is_active !== false);
              console.log('📋 Loaded roles from database, filtered to active ones:', roles);
            }

            // Update global roles array to sync with Role Management
            window.roles = roles;
          } else {
            console.log('✅ Using cached roles from Role Management:', roles);
          }
          
          console.log('✅ Roles to populate in dropdown:', roles);
          
          // Clear and repopulate dropdown
          const currentValue = roleSelect.value; // Preserve current selection
          roleSelect.innerHTML = '<option value="">Select Role</option>';
          
          // Add roles to dropdown
          roles.forEach(role => {
            const option = document.createElement('option');
            option.value = role.id;
            option.textContent = role.name;
            option.title = `Role: ${role.name}${role.description ? ' - ' + role.description : ''}`;
            roleSelect.appendChild(option);
          });
          
          console.log(`✅ Successfully populated ${roles.length} roles in dropdown`);
          
          // Restore the previously selected value if it exists
          if (currentValue) {
            roleSelect.value = currentValue;
          }
          
          console.log(`✅ Added ${roles.length} roles to dropdown`);
          
          // Add event listener to refresh roles when Role Management updates
          if (!window.roleFormRefreshListener) {
            window.roleFormRefreshListener = true;
            
            // Listen for role management updates
            const observer = new MutationObserver(() => {
              console.log('🔄 Role Management updated, refreshing user form roles...');
              loadSystemRolesForUserForm();
            });
            
            // Observe the roles table for changes
            const rolesTable = document.getElementById('rolesTableBody');
            if (rolesTable) {
              observer.observe(rolesTable, { childList: true, subtree: true });
            }
          }
          
        } catch (error) {
          console.error('Error loading system roles:', error);
          // Add a default option if loading fails
          roleSelect.innerHTML = '<option value="">Select Role</option><option value="">Error loading roles</option>';
        }
      }
      
      // Auto-load roles when page loads
      document.addEventListener('DOMContentLoaded', () => {
        // Wait a bit for everything to initialize
        setTimeout(() => {
          loadSystemRolesForUserForm();
        }, 1000);
      });
      
      // Refresh roles when switching to User Management section
      function refreshRolesForUserForm() {
        console.log('🔄 Refreshing roles for user form...');
        loadSystemRolesForUserForm();
      }
      
      // Add refresh button click handler for role management sync
      document.addEventListener('click', (e) => {
        // Update page title when clicking navigation items
        const navItem = e.target.closest('.nav-item[data-section]');
        if (navItem) {
          const section = navItem.getAttribute('data-section');
          updatePageTitle(section);
        }
        
        // If user clicks on User Management nav, refresh roles
        if (e.target.closest('[data-section="user-management"]')) {
          setTimeout(() => {
            refreshRolesForUserForm();
          }, 500);
        }
        
        // If user saves a role in Role Management, refresh the user form roles
        if (e.target.closest('button[onclick*="saveRole"], button[onclick*="updateRole"]')) {
          setTimeout(() => {
            refreshRolesForUserForm();
          }, 1000);
        }
      });
      
      // Load departments into the user form dropdown
      async function loadDepartmentsForUserForm() {
        const departmentSelect = document.getElementById('userDepartment');
        if (!departmentSelect) return;
        
        try {
          const client = typeof window.ensureSupabaseClient === 'function'
            ? await window.ensureSupabaseClient()
            : supabase;
          if (!client?.from) throw new Error('Database connection is unavailable.');

          let companyId = null;
          if (window.tenantContext && typeof window.tenantContext.getCompanyId === 'function') {
            try {
              companyId = window.tenantContext.getCompanyId();
            } catch (_) {
              companyId = null;
            }
          }

          // Tenant context is authoritative; retain the session fallbacks for legacy startup paths.
          if (!companyId) {
          const userProfile = JSON.parse(sessionStorage.getItem('userProfile') || '{}');
          if (userProfile.company_id) {
            companyId = userProfile.company_id;
          } else {
            // Try to get from the global user data
            if (window.currentUser && window.currentUser.company_id) {
              companyId = window.currentUser.company_id;
            } else {
              // Get from the session user
              const { data: { user } } = await supabase.auth.getUser();
              if (user && user.user_metadata && user.user_metadata.company_id) {
                companyId = user.user_metadata.company_id;
              }
            }
          }
          }
          
          if (!companyId) {
            const { data: sessionData, error: sessionError } = await client.auth.getSession();
            if (sessionError) throw new Error(`Could not verify the signed-in session: ${sessionError.message}`);
            const sessionUserId = sessionData?.session?.user?.id;
            if (!sessionUserId) throw new Error('Company information is unavailable. Please sign in again.');
            const { data: profile, error: profileError } = await client
              .from('profiles')
              .select('company_id')
              .eq('id', sessionUserId)
              .maybeSingle();
            if (profileError) throw new Error(`Could not load your company: ${profileError.message}`);
            if (!profile?.company_id) throw new Error('Company information is unavailable. Please sign in again.');
            window.tenantContext?.setProfile(profile);
            companyId = profile.company_id;
          }

          if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
          
          console.log('Using company ID:', companyId);
          
          // Fetch departments from Supabase (all active departments)
          const { data: departments, error } = await client
            .from('departments')
            .select('id, name, code, is_active')
            .eq('company_id', companyId)
            .order('name');
            
          if (error) throw error;
          const activeDepartments = (departments || []).filter(department =>
            department.is_active !== false
          );

          // Clear existing options (except the first one)
          departmentSelect.innerHTML = '<option value="">Select Department</option>';

          // Add departments to dropdown
          activeDepartments.forEach(dept => {
            const option = document.createElement('option');
            option.value = dept.id;
            option.textContent = `${dept.name} (${dept.code || 'No Code'})`;
            departmentSelect.appendChild(option);
          });
          window.companyDepartments = activeDepartments.map(dept => ({
            id: dept.id,
            name: dept.name,
            code: dept.code || '',
            is_active: true
          }));

          console.log(`Loaded ${activeDepartments.length} departments into dropdown`);

        } catch (error) {
          console.error('Error loading departments:', error);
          window.companyDepartments = [];
          const message = error instanceof Error ? error.message : 'Departments could not be loaded.';
          departmentSelect.innerHTML = `<option value="">${String(message).replace(/[<>&"]/g, character => ({
            '<': '&lt;',
            '>': '&gt;',
            '&': '&amp;',
            '"': '&quot;'
          })[character])}</option>`;
        }
      }
      
      // Show the form above the user directory.
      async function showAddUserForm() {
        console.log('showAddUserForm called');
        // Hide any open edit forms or modals
        const editForms = document.querySelectorAll('.edit-user-form');
        editForms.forEach(form => form.style.display = 'none');
        
        // Reset the form
        if (addUserForm) {
          // Reset form fields
          addUserForm.reset();
          
          // Clear any validation errors
          document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
          
          // Reset the form title
          const formTitle = addUserFormView.querySelector('h2');
          if (formTitle) formTitle.textContent = 'Add New User';
          const formDescription = addUserFormView.querySelector('.user-form-panel-heading p');
          if (formDescription) formDescription.textContent = 'Create a user account and configure organization access.';
          const submitButton = addUserForm.querySelector('button[type="submit"]');
          if (submitButton) submitButton.innerHTML = '<i class="fas fa-check" aria-hidden="true"></i> Create User';
          addUserForm.removeAttribute('data-action');
          addUserForm.removeAttribute('data-user-id');
          const passwordInput = addUserForm.querySelector('#userPassword');
          if (passwordInput) {
            passwordInput.required = true;
            passwordInput.type = 'password';
            passwordInput.placeholder = 'Minimum 8 characters';
            const passwordGroup = passwordInput.closest('.form-group');
            if (passwordGroup) passwordGroup.style.display = '';
          }
          const securitySection = addUserForm.querySelector('.user-security-fields')?.closest('.form-section');
          if (securitySection) securitySection.style.display = '';
          const passwordToggle = addUserForm.querySelector('#userPassword + .toggle-password');
          if (passwordToggle) {
            const icon = passwordToggle.querySelector('i');
            if (icon) {
              icon.classList.add('fa-eye');
              icon.classList.remove('fa-eye-slash');
            }
            passwordToggle.setAttribute('aria-label', 'Show password');
            passwordToggle.title = 'Show password';
          }
          
          const userManagementSection = document.getElementById('user-management-section');
          if (userManagementSection) userManagementSection.classList.add('user-form-mode');
          if (userListView) {
            userListView.style.display = 'none';
            userListView.classList.add('user-form-open');
          }
          if (addUserFormView) {
            addUserFormView.style.display = 'block';
            // Scroll to top of the form
            addUserFormView.scrollIntoView({ behavior: 'smooth' });
          }
          
          console.log('🔄 Form is now visible, loading dropdown data...');
          
          // Load factories for the factory access section
          loadFactoriesForUserForm();
          
          // Load departments for the department dropdown
          loadDepartmentsForUserForm();
          
          // Load system roles for the role dropdown
          console.log('🔍 Calling loadSystemRolesForUserForm from showAddUserForm...');
          await loadSystemRolesForUserForm();
          
          console.log('✅ showAddUserForm completed');
          
          // Set focus to the first input field
          const firstInput = addUserForm.querySelector('input:not([type="hidden"]), select, textarea');
          if (firstInput) firstInput.focus();
          
          console.log('Add user form should be visible now');
        } else {
          console.error('Add user form not found');
        }
      }
      
      // Show list and hide form
      function showUserList() {
        const userManagementSection = document.getElementById('user-management-section');
        if (userManagementSection) userManagementSection.classList.remove('user-form-mode');
        if (userListView) {
          userListView.style.display = 'block';
          userListView.classList.remove('user-form-open');
        }
        if (addUserFormView) addUserFormView.style.display = 'none';
        // Reset form when hiding
        if (addUserForm) addUserForm.reset();
        // Reload users to refresh the list
        loadUsers();
        
        // Initialize the user management section
        function initUserManagement() {
          // Initialize any user management specific functionality here
          console.log('User management initialized');
        }
        
        // Call the initialization
        initUserManagement();
      }
      
      // Initialize event listeners
      function initEventListeners() {
        console.log('Initializing event listeners...');
        
        // Add User button
        if (addUserBtn) {
          console.log('Found addUserBtn, adding click event');
          addUserBtn.addEventListener('click', async function() {
            if (!window.hasPermission('user_management_add')) {
              showNotification('You do not have permission to add users.', 'error');
              return;
            }
            await showAddUserForm();
          });
        } else {
          console.error('Add User button not found');
        }
        
        // Cancel buttons
        if (cancelAddUser) {
          cancelAddUser.addEventListener('click', showUserList);
        }
        
        if (cancelFormBtn) {
          cancelFormBtn.addEventListener('click', showUserList);
        }

        const generatePasswordBtn = document.getElementById('generateUserPasswordBtn');
        if (generatePasswordBtn) {
          generatePasswordBtn.addEventListener('click', () => {
            const passwordInput = document.getElementById('userPassword');
            if (!passwordInput) return;
            if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
              showToast('Secure password generation is not available in this browser.', 'error');
              return;
            }

            const randomIndex = (maximum) => {
              const range = 0x100000000;
              const limit = Math.floor(range / maximum) * maximum;
              const value = new Uint32Array(1);
              do {
                window.crypto.getRandomValues(value);
              } while (value[0] >= limit);
              return value[0] % maximum;
            };
            const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
            const lowercase = 'abcdefghijkmnopqrstuvwxyz';
            const digits = '23456789';
            const symbols = '!@#$%&*';
            const allCharacters = uppercase + lowercase + digits + symbols;
            const generated = [
              uppercase[randomIndex(uppercase.length)],
              lowercase[randomIndex(lowercase.length)],
              digits[randomIndex(digits.length)],
              symbols[randomIndex(symbols.length)]
            ];
            while (generated.length < 16) {
              generated.push(allCharacters[randomIndex(allCharacters.length)]);
            }
            for (let index = generated.length - 1; index > 0; index--) {
              const swapIndex = randomIndex(index + 1);
              [generated[index], generated[swapIndex]] = [generated[swapIndex], generated[index]];
            }

            passwordInput.value = generated.join('');
            passwordInput.type = 'text';
            passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
            const toggle = addUserForm.querySelector('#userPassword + .toggle-password');
            if (toggle) {
              const icon = toggle.querySelector('i');
              if (icon) {
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
              }
              toggle.setAttribute('aria-label', 'Hide password');
              toggle.title = 'Hide password';
            }
            passwordInput.focus();
          });
        }
        
        // Form submission
        if (addUserForm) {
          addUserForm.addEventListener('submit', handleAddUser);
        } else {
          console.error('Add User form not found for event listener');
        }
        
        // Toggle password visibility
        const togglePasswordBtns = document.querySelectorAll('.toggle-password');
        togglePasswordBtns.forEach(btn => {
          btn.addEventListener('click', function() {
            const input = this.previousElementSibling;
            if (input) {
              const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
              input.setAttribute('type', type);
              const icon = this.querySelector('i');
              if (icon) {
                icon.classList.toggle('fa-eye');
                icon.classList.toggle('fa-eye-slash');
              }
              const fieldName = 'password';
              const action = type === 'password' ? 'Show' : 'Hide';
              this.setAttribute('aria-label', `${action} ${fieldName}`);
              this.title = `${action} ${fieldName}`;
            }
          });
        });
      }
      
      // Initialize the user management section
      function initializeUserManagement() {
        console.log('Initializing user management...');
        initEventListeners();
        showUserList();
      }
      
      // Start the user management
      initializeUserManagement();
      
      // Populate role dropdown
      async function populateRoleDropdown(roles) {
        const roleDropdown = document.getElementById('roleFilter');
        if (!roleDropdown) {
          console.error('Role dropdown not found');
          return;
        }
        
        console.log('Populating role dropdown with data:', roles);
        
        // Clear existing options except first one
        roleDropdown.innerHTML = '<option value="">All Roles</option>';
        
        // Filter active roles and add role options
        const activeRoles = roles.filter(role => role.is_active !== false);
        console.log('Active roles to populate:', activeRoles);
        
        activeRoles.forEach(role => {
          const option = document.createElement('option');
          option.value = role.id;
          option.textContent = role.name || role.role_name; // Handle both field names
          roleDropdown.appendChild(option);
        });
        
        console.log('Role dropdown populated with:', roles.length, 'roles');
      }
      
      // Populate department dropdown
      function populateDepartmentDropdown(departments) {
        const deptDropdown = document.getElementById('departmentFilter');
        if (!deptDropdown) {
          console.error('Department dropdown not found');
          return;
        }
        
        console.log('Populating department dropdown with data:', departments);
        
        // Clear existing options except first one
        deptDropdown.innerHTML = '<option value="">All Departments</option>';
        
        // Add department options
        departments.forEach(dept => {
          const option = document.createElement('option');
          option.value = dept.id;
          option.textContent = dept.name;
          deptDropdown.appendChild(option);
        });
        
        console.log('Department dropdown populated with:', departments.length, 'departments');
      }
      
      // Search functionality
      function initSearchFunctionality() {
        const searchInput = document.getElementById('userSearchInput');
        const roleFilter = document.getElementById('roleFilter');
        const deptFilter = document.getElementById('departmentFilter');
        
        if (searchInput) {
          searchInput.addEventListener('input', filterUsers);
          console.log('Search input listener attached');
        } else {
          console.error('Search input not found');
        }
        
        if (roleFilter) {
          roleFilter.addEventListener('change', filterUsers);
          console.log('Role filter listener attached');
        } else {
          console.error('Role filter not found');
        }
        
        if (deptFilter) {
          deptFilter.addEventListener('change', filterUsers);
          console.log('Department filter listener attached');
        } else {
          console.error('Department filter not found');
        }
        
        console.log('Search functionality initialized');
      }
      
      // Filter users based on search and filters
      function filterUsers() {
        const searchTerm = document.getElementById('userSearchInput')?.value.toLowerCase() || '';
        const selectedRoleId = document.getElementById('roleFilter')?.value || '';
        const selectedDeptId = document.getElementById('departmentFilter')?.value || '';
        
        console.log('Filtering users:', { searchTerm, selectedRoleId, selectedDeptId });
        
        const rows = document.querySelectorAll('#userListView tbody tr');
        console.log('Found rows:', rows.length);
        
        // Get role and department names from dropdowns for comparison
        const selectedRoleName = selectedRoleId ? 
          Array.from(document.getElementById('roleFilter').options)
            .find(opt => opt.value === selectedRoleId)?.textContent?.toLowerCase() : '';
        
        const selectedDeptName = selectedDeptId ? 
          Array.from(document.getElementById('departmentFilter').options)
            .find(opt => opt.value === selectedDeptId)?.textContent?.toLowerCase() : '';
        
        console.log('Filtering by names:', { selectedRoleName, selectedDeptName });
        
        rows.forEach(row => {
          const name = row.cells[0]?.textContent.toLowerCase() || '';
          const email = row.cells[1]?.textContent.toLowerCase() || '';
          const role = row.cells[2]?.textContent.toLowerCase() || '';
          const department = row.cells[3]?.textContent.toLowerCase() || '';
          
          const matchesSearch = name.includes(searchTerm) || email.includes(searchTerm);
          const matchesRole = !selectedRoleName || role.includes(selectedRoleName);
          const matchesDept = !selectedDeptName || department.includes(selectedDeptName);
          
          row.style.display = matchesSearch && matchesRole && matchesDept ? '' : 'none';
          
          if (matchesSearch && matchesRole && matchesDept) {
            console.log('Row matches:', { name, role, department });
          }
        });
      }
      
      // Update main dashboard stat cards with real data
      function updateDashboardStats(users, departments, factories, roles) {
        // Update Total Users
        const totalUsersElement = document.getElementById('dashboardTotalUsers');
        if (totalUsersElement) {
          totalUsersElement.textContent = users?.length || 0;
        }
        
        // Update Departments
        const departmentsElement = document.getElementById('dashboardDepartments');
        if (departmentsElement) {
          departmentsElement.textContent = departments?.length || 0;
        }
        
        // Update Factories
        const factoriesElement = document.getElementById('dashboardFactories');
        if (factoriesElement) {
          factoriesElement.textContent = factories?.length || 0;
        }
        
        // Update Admin Roles (count of roles)
        const adminRolesElement = document.getElementById('dashboardAdminRoles');
        if (adminRolesElement) {
          adminRolesElement.textContent = roles?.length || 0;
        }
        
        console.log('Dashboard stats updated:', {
          users: users?.length || 0,
          departments: departments?.length || 0,
          factories: factories?.length || 0,
          roles: roles?.length || 0
        });
      }

      // Update Management Dashboard stat cards with real data
      function updateManagementDeskStats(users, departments, factories, roles) {
        // Update Total Orders in Hand
        const mgmtTotalOrdersElement = document.getElementById('mgmtTotalOrders');
        if (mgmtTotalOrdersElement) {
          mgmtTotalOrdersElement.textContent = 0;
        }

        // Update Total Orders Value
        const mgmtOrdersValueElement = document.getElementById('mgmtOrdersValue');
        if (mgmtOrdersValueElement) {
          mgmtOrdersValueElement.textContent = '₹0';
        }

        // Update Active Enquiries Count
        const mgmtEnquiriesCountElement = document.getElementById('mgmtEnquiriesCount');
        if (mgmtEnquiriesCountElement) {
          mgmtEnquiriesCountElement.textContent = 0;
        }

        // Update Active Enquiries Value
        const mgmtEnquiriesValueElement = document.getElementById('mgmtEnquiriesValue');
        if (mgmtEnquiriesValueElement) {
          mgmtEnquiriesValueElement.textContent = '₹0';
        }

        // Update This Month Shipments
        const mgmtMonthShipmentsElement = document.getElementById('mgmtMonthShipments');
        if (mgmtMonthShipmentsElement) {
          mgmtMonthShipmentsElement.textContent = 0;
        }

        // Update This Month Shipment Value
        const mgmtMonthShipmentValueElement = document.getElementById('mgmtMonthShipmentValue');
        if (mgmtMonthShipmentValueElement) {
          mgmtMonthShipmentValueElement.textContent = '₹0';
        }

        // Update YTD On-Time Delivery
        const mgmtOnTimeDeliveryElement = document.getElementById('mgmtOnTimeDelivery');
        if (mgmtOnTimeDeliveryElement) {
          mgmtOnTimeDeliveryElement.textContent = '0%';
        }

        // Update Total Orders in Hand (duplicate card)
        const mgmtTotalOrdersHandElement = document.getElementById('mgmtTotalOrdersHand');
        if (mgmtTotalOrdersHandElement) {
          mgmtTotalOrdersHandElement.textContent = 0;
        }

        console.log('Management Dashboard stats updated with order and shipment data');
      }

      // Quarter data for Management Dashboard (will be fetched from database)
      let quarterData = {
        Q1: {
          totalOrders: 0,
          ordersValue: 0,
          enquiriesCount: 0,
          enquiriesValue: 0,
          monthShipments: 0,
          monthShipmentValue: 0,
          onTimeDelivery: 0
        },
        Q2: {
          totalOrders: 0,
          ordersValue: 0,
          enquiriesCount: 0,
          enquiriesValue: 0,
          monthShipments: 0,
          monthShipmentValue: 0,
          onTimeDelivery: 0
        },
        Q3: {
          totalOrders: 0,
          ordersValue: 0,
          enquiriesCount: 0,
          enquiriesValue: 0,
          monthShipments: 0,
          monthShipmentValue: 0,
          onTimeDelivery: 0
        },
        Q4: {
          totalOrders: 0,
          ordersValue: 0,
          enquiriesCount: 0,
          enquiriesValue: 0,
          monthShipments: 0,
          monthShipmentValue: 0,
          onTimeDelivery: 0
        }
      };

      // Fetch real quarterly data from database
      async function fetchQuarterlyData() {
        try {
          const supabase = await ensureSupabaseClient();
          const { data: { session } } = await supabase.auth.getSession();
          
          if (!session) {
            console.error('No active session');
            return;
          }

          // Get current user's company ID
          const { data: currentUser, error: userError } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', session.user.id)
            .maybeSingle();

          if (userError || !currentUser || !currentUser.company_id) {
            console.error('Error fetching current user or company:', userError);
            return;
          }

          if (!window.tenantContext) {
            throw new Error('Company context is unavailable. Please sign in again.');
          }
          window.tenantContext.setProfile(currentUser);

          const companyId = currentUser.company_id;

          // Try to fetch from different possible table names
          let orders = [];
          let tableName = 'orders';
          
          // Try 'style_orders' table first (this is the main table)
          let { data: styleOrdersData, error: styleOrdersError } = await supabase
            .from('style_orders')
            .select('*')
            .eq('company_id', companyId);

          if (!styleOrdersError && styleOrdersData) {
            orders = styleOrdersData;
            tableName = 'style_orders';
          } else {
            console.log('Error fetching from style_orders table, trying orders table:', styleOrdersError);
            
            // Try 'orders' table
            let { data: ordersData, error: ordersError } = await supabase
              .from('orders')
              .select('*')
              .eq('company_id', companyId);

            if (ordersError) {
              console.log('Error fetching from orders table, trying enquiries table:', ordersError);
              
              // Try 'enquiries' table
              const { data: enquiriesData, error: enquiriesError } = await supabase
                .from('enquiries')
                .select('*')
                .eq('company_id', companyId);
                
              if (!enquiriesError && enquiriesData) {
                orders = enquiriesData;
                tableName = 'enquiries';
              } else {
                console.error('Error fetching from enquiries table:', enquiriesError);
                return;
              }
            } else {
              orders = ordersData || [];
              tableName = 'orders';
            }
          }

          console.log(`Fetched ${orders.length} records from ${tableName} table`);
          
          // Store orders data globally for popup functions
          window.ordersData = orders || [];
          
          console.log('Sample order data:', JSON.stringify(orders[0], null, 2));
          console.log('All order stages:', JSON.stringify(orders.map(o => ({ style_number: o.style_number, order_stage: o.order_stage, status: o.status, quantity: o.quantity, fob_price: o.fob_price })), null, 2));
          
          // Debug: Show first few orders in detail
          orders.slice(0, 3).forEach((order, index) => {
            console.log(`Order ${index + 1}:`, JSON.stringify({
              style_number: order.style_number,
              order_stage: order.order_stage,
              status: order.status,
              quantity: order.quantity,
              fob_price: order.fob_price,
              fob_date: order.fob_date,
              created_at: order.created_at
            }, null, 2));
          });

          // Calculate quarterly statistics
          const currentYear = new Date().getFullYear();
          
          // Initialize quarterly data
          const quarterlyStats = {
            Q1: { totalOrders: 0, ordersValue: 0, enquiriesCount: 0, enquiriesValue: 0, shipments: 0, shipmentValue: 0, onTimeDeliveries: 0, totalDeliveries: 0 },
            Q2: { totalOrders: 0, ordersValue: 0, enquiriesCount: 0, enquiriesValue: 0, shipments: 0, shipmentValue: 0, onTimeDeliveries: 0, totalDeliveries: 0 },
            Q3: { totalOrders: 0, ordersValue: 0, enquiriesCount: 0, enquiriesValue: 0, shipments: 0, shipmentValue: 0, onTimeDeliveries: 0, totalDeliveries: 0 },
            Q4: { totalOrders: 0, ordersValue: 0, enquiriesCount: 0, enquiriesValue: 0, shipments: 0, shipmentValue: 0, onTimeDeliveries: 0, totalDeliveries: 0 }
          };

          // Also calculate overall stats for home screen
          let overallStats = {
            totalEnquiries: 0,
            totalEnquiriesValue: 0,
            totalConfirmedOrders: 0,
            totalConfirmedValue: 0,
            totalShipments: 0,
            totalShipmentValue: 0
          };

          // Process each order/enquiry
          orders.forEach((order, index) => {
            const orderDate = new Date(order.fob_date || order.created_at || order.date);
            const orderYear = orderDate.getFullYear();
            
            // Determine quarter
            const month = orderDate.getMonth() + 1; // 1-12
            let quarter;
            if (month >= 1 && month <= 3) quarter = 'Q1';
            else if (month >= 4 && month <= 6) quarter = 'Q2';
            else if (month >= 7 && month <= 9) quarter = 'Q3';
            else quarter = 'Q4';

            // Check if it's an enquiry or confirmed order
            // Try multiple possible status field names
            const status = order.status || order.order_status || order.enquiry_status || order.order_stage || 'unknown';
            const statusLower = status.toLowerCase();
            
            // Handle various status formats
            const isEnquiry = statusLower === 'enquiry' || 
                            statusLower === 'pending' || 
                            statusLower === 'active' ||
                            statusLower === 'active-enquiry' ||
                            statusLower === 'active enquiry';
                            
            const isOrder = statusLower === 'confirmed' || 
                          statusLower === 'order' || 
                          statusLower === 'approved' ||
                          statusLower === 'confirmed-order' ||
                          statusLower === 'confirmed order';
                          
            const isShipped = statusLower === 'shipped' || 
                            statusLower === 'delivered' || 
                            statusLower === 'completed' ||
                            statusLower === 'complete';

            const quantity = parseInt(order.quantity) || parseInt(order.order_quantity) || 0;
            const fobPrice = parseFloat(order.fob_price) || parseFloat(order.price) || 0;
            const exchangeRate = parseFloat(order.exchange_rate) || 88; // Default to 88 if not provided
            
            // Calculate from quantity * FOB Price (USD) * Currency Rate (INR), with fallback to stored value fields
            const value = (quantity * fobPrice * exchangeRate) ||
                         parseFloat(order.value) || 
                         parseFloat(order.total_value) || 
                         parseFloat(order.amount) || 
                         parseFloat(order.order_value) ||
                         (quantity * 1000);

            // Debug logging for ALL orders
            console.log(`Processing order ${index + 1}:`, JSON.stringify({
              id: order.id,
              style_number: order.style_number,
              status: status,
              statusLower: statusLower,
              isEnquiry: isEnquiry,
              isOrder: isOrder,
              isShipped: isShipped,
              quantity: quantity,
              fobPrice: fobPrice,
              value: value,
              quarter: quarter,
              orderYear: orderYear
            }, null, 2));

            // Overall stats (all time)
            if (isEnquiry) {
              overallStats.totalEnquiries += 1;
              overallStats.totalEnquiriesValue += value;
            }

            if (isOrder) {
              overallStats.totalConfirmedOrders += 1;
              overallStats.totalConfirmedValue += value;
            }

            if (isShipped) {
              overallStats.totalShipments += 1;
              overallStats.totalShipmentValue += value;
            }

            // Quarterly stats (all years included)
            if (isEnquiry) {
              quarterlyStats[quarter].enquiriesCount += 1;
              quarterlyStats[quarter].enquiriesValue += value;
            }

            if (isOrder) {
              quarterlyStats[quarter].totalOrders += 1;
              quarterlyStats[quarter].ordersValue += value;
            }

            if (isShipped) {
              quarterlyStats[quarter].shipments += 1;
              quarterlyStats[quarter].shipmentValue += value;
              quarterlyStats[quarter].totalDeliveries += 1;
              
              // Check on-time delivery (assuming delivery_date field exists)
              if (order.delivery_date && order.fob_date) {
                const deliveryDate = new Date(order.delivery_date);
                const fobDate = new Date(order.fob_date);
                if (deliveryDate <= fobDate) {
                  quarterlyStats[quarter].onTimeDeliveries += 1;
                }
              }
            }
          });

          // Calculate on-time delivery percentage
          Object.keys(quarterlyStats).forEach(quarter => {
            const stats = quarterlyStats[quarter];
            const onTimeDelivery = stats.totalDeliveries > 0 
              ? Math.round((stats.onTimeDeliveries / stats.totalDeliveries) * 100)
              : 0;

            quarterData[quarter] = {
              totalOrders: stats.totalOrders,
              ordersValue: stats.ordersValue,
              enquiriesCount: stats.enquiriesCount,
              enquiriesValue: stats.enquiriesValue,
              monthShipments: stats.shipments,
              monthShipmentValue: stats.shipmentValue,
              onTimeDelivery: onTimeDelivery
            };
          });

          console.log('Quarterly data fetched from database:', quarterData);
          console.log('Overall stats:', overallStats);
          console.log('Total orders processed:', orders.length);
          
          // Update home screen with overall stats
          updateHomeScreenStats(overallStats);
          
          // Update the UI with the fetched data
          updateQuarterData(currentQuarter);
          
        } catch (error) {
          console.error('Error fetching quarterly data:', error);
        }
      }

      // Update home screen stats
      function updateHomeScreenStats(stats) {
        // Check if style orders tabs page is visible - if so, skip updating metric cards
        // to avoid overwriting tab-specific values
        const styleOrderTabsPage = document.getElementById('styleOrderTabsPage');
        if (styleOrderTabsPage && styleOrderTabsPage.style.display !== 'none') {
          console.log('Style orders tabs page is visible, skipping metric card update in updateHomeScreenStats');
          return;
        }

        // Reset labels to default
        const volumeLabelEl = document.getElementById('enquiryVolumeLabel');
        const valueLabelEl = document.getElementById('enquiryValueLabel');
        const stylesLabelEl = document.getElementById('activeStylesLabel');
        const conversionLabelEl = document.getElementById('conversionRateLabel');
        
        if (volumeLabelEl) volumeLabelEl.textContent = 'Enquiry Volume';
        if (valueLabelEl) valueLabelEl.textContent = 'Enquiry Value';
        if (stylesLabelEl) stylesLabelEl.textContent = 'Active Styles';
        if (conversionLabelEl) conversionLabelEl.textContent = 'Conversion Rate';
        
        // Update Enquiry Volume (Total Enquiries)
        const enquiryVolumeEl = document.getElementById('enquiryVolumeCount');
        if (enquiryVolumeEl) {
          enquiryVolumeEl.textContent = stats.totalEnquiries.toLocaleString();
          console.log('Updated enquiry volume to:', stats.totalEnquiries.toLocaleString());
        }

        // Update Enquiry Value
        const enquiryValueEl = document.getElementById('enquiryValueCount');
        if (enquiryValueEl) {
          const formattedValue = '₹' + (stats.totalEnquiriesValue / 10000000).toFixed(2) + 'Cr';
          enquiryValueEl.textContent = formattedValue;
          console.log('Updated enquiry value to:', formattedValue);
        }

        // Update Active Styles (Active Enquiries)
        const activeStylesEl = document.getElementById('activeStylesCount');
        if (activeStylesEl) {
          activeStylesEl.textContent = stats.totalEnquiries;
          console.log('Updated active styles to:', stats.totalEnquiries);
        }

        // Update Conversion Rate
        const conversionRateEl = document.getElementById('conversionRateValue');
        if (conversionRateEl) {
          const conversionRate = stats.totalEnquiries > 0 
            ? ((stats.totalConfirmedOrders / stats.totalEnquiries) * 100).toFixed(1)
            : 0;
          conversionRateEl.textContent = conversionRate + '%';
          console.log('Updated conversion rate to:', conversionRate + '%');
        }

        console.log('Home screen stats updated:', stats);
      }

      // Load Home section data
      window.loadHomeData = async function loadHomeData() {
        try {
          if (typeof window.loadUserPermissionsFromDB === 'function') {
            await window.loadUserPermissionsFromDB();
          }
          if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
            throw new Error('Company information is unavailable. Please sign in again.');
          }
          window.tenantContext.getCompanyId();
          if (typeof window.loadHomePerformance !== 'function') {
            throw new Error('Home dashboard did not load. Refresh the page and try again.');
          }
          await window.loadHomePerformance();
        } catch (error) {
          console.error('Home dashboard initialization failed:', error);
          window.showAppNotification?.(
            `Home dashboard could not be loaded: ${error.message || 'Please try again.'}`,
            'error'
          );
        }
      };

      // Capacity Utilization data by quarter and metric
      const capacityUtilizationData = {
        Q1: {
          planning: [75, 80, 85],
          shipping: [70, 75, 80],
          pcb: [65, 70, 75],
          minute: [72, 78, 82]
        },
        Q2: {
          planning: [82, 88, 90],
          shipping: [78, 82, 85],
          pcb: [75, 78, 80],
          minute: [80, 85, 88]
        },
        Q3: {
          planning: [88, 85, 82],
          shipping: [85, 80, 78],
          pcb: [80, 75, 72],
          minute: [88, 82, 78]
        },
        Q4: {
          planning: [90, 92, 95],
          shipping: [85, 88, 90],
          pcb: [82, 85, 88],
          minute: [90, 92, 94]
        }
      };

      let currentQuarter = 'Q1';
      let currentMetric = 'planning';

      // Update Management Dashboard based on selected quarter
      function updateQuarterData(quarter) {
        currentQuarter = quarter;
        const data = quarterData[quarter];

        // Update Total Orders in Hand
        const mgmtTotalOrdersElement = document.getElementById('mgmtTotalOrders');
        if (mgmtTotalOrdersElement) {
          mgmtTotalOrdersElement.textContent = data.totalOrders;
        }

        // Update Total Orders Value
        const mgmtOrdersValueElement = document.getElementById('mgmtOrdersValue');
        if (mgmtOrdersValueElement) {
          mgmtOrdersValueElement.textContent = '₹' + (data.ordersValue / 10000000).toFixed(2) + 'Cr';
        }

        // Update Active Enquiries Count
        const mgmtEnquiriesCountElement = document.getElementById('mgmtEnquiriesCount');
        if (mgmtEnquiriesCountElement) {
          mgmtEnquiriesCountElement.textContent = data.enquiriesCount;
        }

        // Update Active Enquiries Value
        const mgmtEnquiriesValueElement = document.getElementById('mgmtEnquiriesValue');
        if (mgmtEnquiriesValueElement) {
          mgmtEnquiriesValueElement.textContent = '₹' + (data.enquiriesValue / 10000000).toFixed(2) + 'Cr';
        }

        // Update This Month Shipments
        const mgmtMonthShipmentsElement = document.getElementById('mgmtMonthShipments');
        if (mgmtMonthShipmentsElement) {
          mgmtMonthShipmentsElement.textContent = data.monthShipments;
        }

        // Update This Month Shipment Value
        const mgmtMonthShipmentValueElement = document.getElementById('mgmtMonthShipmentValue');
        if (mgmtMonthShipmentValueElement) {
          mgmtMonthShipmentValueElement.textContent = '₹' + (data.monthShipmentValue / 10000000).toFixed(2) + 'Cr';
        }

        // Update YTD On-Time Delivery
        const mgmtOnTimeDeliveryElement = document.getElementById('mgmtOnTimeDelivery');
        if (mgmtOnTimeDeliveryElement) {
          mgmtOnTimeDeliveryElement.textContent = data.onTimeDelivery + '%';
        }

        // Update quarter button active state
        document.querySelectorAll('.quarter-btn').forEach(btn => {
          btn.classList.remove('active');
          if (btn.dataset.quarter === quarter) {
            btn.classList.add('active');
          }
        });

        console.log('Quarter data updated:', quarter, data);
      }

      // Update Capacity Utilization chart based on selected metric
      function updateCapacityChart(metric) {
        currentMetric = metric;
        const data = capacityUtilizationData[currentQuarter][metric];

        // Update the chart lines
        const svg = document.querySelector('.chart-line svg');
        if (svg) {
          // Convert data to SVG coordinates
          const height = 200;
          const width = 400;
          const points = data.map((value, index) => {
            const x = (index / (data.length - 1)) * width;
            const y = height - (value / 100) * height;
            return `${x},${y}`;
          }).join(' ');

          // Update the polyline for the selected metric
          const polylines = svg.querySelectorAll('polyline');
          const colors = {
            planning: '#3b82f6',
            shipping: '#10b981',
            pcb: '#f59e0b',
            minute: '#8b5cf6'
          };

          // Hide all lines except the selected one
          polylines.forEach((polyline, index) => {
            const metrics = ['planning', 'shipping', 'pcb', 'minute'];
            if (metrics[index] === metric) {
              polyline.setAttribute('points', points);
              polyline.style.opacity = '1';
              polyline.style.strokeWidth = '3';
            } else {
              polyline.style.opacity = '0.2';
              polyline.style.strokeWidth = '1';
            }
          });
        }

        // Update metric button active state
        document.querySelectorAll('.metric-btn').forEach(btn => {
          btn.classList.remove('active');
          if (btn.dataset.metric === metric) {
            btn.classList.add('active');
          }
        });

        console.log('Capacity chart updated:', metric, data);
      }

      // Initialize metric buttons (will be added to the chart legend)
      function initializeMetricButtons() {
        const legend = document.querySelector('.chart-legend');
        if (legend) {
          const buttonsDiv = document.createElement('div');
          buttonsDiv.className = 'metric-buttons';
          buttonsDiv.innerHTML = `
            <button class="metric-btn" data-metric="planning">Planning</button>
            <button class="metric-btn" data-metric="shipping">Shipping</button>
            <button class="metric-btn" data-metric="pcb">PCB</button>
            <button class="metric-btn" data-metric="minute">Minute</button>
          `;
          legend.appendChild(buttonsDiv);

          // Add click handlers
          buttonsDiv.querySelectorAll('.metric-btn').forEach(btn => {
            btn.addEventListener('click', () => {
              const metric = btn.dataset.metric;
              updateCapacityChart(metric);
            });
          });

          // Set initial active state
          buttonsDiv.querySelector('.metric-btn[data-metric="planning"]').classList.add('active');
        }
      }

      // Initialize on page load
      function initializeDashboard() {
        console.log('🏠 initializeDashboard called');
        
        // Load user permissions from database
        if (typeof window.loadUserPermissionsFromDB === 'function') {
          window.loadUserPermissionsFromDB().then(() => {
            console.log('✅ Permissions loaded, applying to UI');
            if (typeof window.applyPermissionsToUI === 'function') {
              window.applyPermissionsToUI();
            }
          });
        }
        
        // Initialize quarter buttons
        document.querySelectorAll('.quarter-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const quarter = btn.dataset.quarter;
            updateQuarterData(quarter);
            updateCapacityChart(currentMetric);
          });
        });

        // Initialize metric buttons
        initializeMetricButtons();

        // Fetch real quarterly data from database
        fetchQuarterlyData();

        // Set initial state
        updateQuarterData('Q1');
        updateCapacityChart('planning');

        // Set initial active state for Q1 button
        const q1Btn = document.querySelector('.quarter-btn[data-quarter="Q1"]');
        if (q1Btn) {
          q1Btn.classList.add('active');
        }
        
        // Load home section data
        console.log('🏠 Calling loadHomeData from initializeDashboard');
        if (typeof window.loadHomeData === 'function') {
          window.loadHomeData();
        } else {
          console.error('❌ loadHomeData function not available in initializeDashboard');
        }
      }

      // Check if DOM is already loaded
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeDashboard);
      } else {
        // DOM already loaded, initialize immediately
        setTimeout(initializeDashboard, 100);
      }
      
      // Update metric cards with real user counts
      function updateMetricCards(total, active, inactive, deleted) {
        const metrics = {
          userTotalMetric: total,
          userActiveMetric: active,
          userInactiveMetric: inactive,
          userDeletedMetric: deleted
        };
        Object.entries(metrics).forEach(([id, value]) => {
          const element = document.getElementById(id);
          if (element) element.textContent = value;
        });

        const rolesCount = document.getElementById('roleFilter')?.options.length - 1 || 0; // Subtract 1 for "All Roles" option
        const rolesMetric = document.getElementById('userRolesMetric');
        if (rolesMetric) rolesMetric.textContent = rolesCount;
        updateStatusTabs(active, inactive, deleted);
        
        console.log('Metric cards updated:', { total, active, inactive, deleted, roles: rolesCount });
      }
      
      // Update status tabs with real user counts
      function updateStatusTabs(active, inactive, deleted) {
        const activeTab = document.getElementById('activeUserTabCount');
        if (activeTab) {
          activeTab.textContent = active;
        }
        
        const inactiveTab = document.getElementById('inactiveUserTabCount');
        if (inactiveTab) {
          inactiveTab.textContent = inactive;
        }
        
        console.log('Status tabs updated:', { active, inactive, deleted });
      }
      
      // Load users from the database
      async function loadUsers() {
        const usersTableBody = document.querySelector('#userListView tbody');
        if (!usersTableBody) {
          console.error('Users table body not found');
          return;
        }
        if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
          try {
            await window.loadUserPermissionsFromDB();
          } catch (error) {
            usersTableBody.innerHTML = `<tr><td colspan="6" class="text-center">Permissions could not be loaded: ${escapeRoleHtml(error.message || error)}</td></tr>`;
            return;
          }
        }
        if (!window.hasPermission('user_management')) {
          usersTableBody.innerHTML = '<tr><td colspan="6" class="text-center">You do not have permission to view users.</td></tr>';
          return;
        }

        try {
          console.log('Starting to load users...');
          
          // Ensure we have a valid Supabase client first
          const supabase = await ensureSupabaseClient();
          
          const { data: { session } } = await supabase.auth.getSession();
          if (!session) {
            console.error('No active session');
            window.location.href = 'index.html'; // Redirect to login
            return;
          }
          
          console.log('Session user ID:', session.user.id);
          
          // Get current user's company ID
          console.log('Fetching users for session user ID:', session.user.id);
          
          // First, get the current user's company ID
          const { data: currentUser, error: userError } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('email', session.user.email)
            .maybeSingle();
            
          if (userError || !currentUser) {
            console.error('Error fetching current user:', userError);
            throw new Error('Failed to load user information');
          }
          
          if (!currentUser.company_id) {
            console.error('No company associated with the current user');
            usersTableBody.innerHTML = '<tr><td colspan="7" class="text-center">Your account is not associated with any company. Please contact support.</td></tr>';
            return;
          }
          
          console.log('Fetching users for company ID:', currentUser.company_id);
          
          // Fetch factories, departments, and roles for dropdowns
          console.log('Fetching dropdown data...');
          
          // Try different table names for departments
          const [factoriesDropdownData, departmentsDropdownData, rolesDropdownData] = await Promise.all([
            supabase.from('factories').select('id, name').eq('company_id', currentUser.company_id).order('name'),
            supabase.from('departments').select('id, name').eq('company_id', currentUser.company_id).order('name'),
            supabase.from('system_roles').select('id, name, is_active').eq('company_id', currentUser.company_id).order('name')
          ]);
          
          console.log('Dropdown data fetched:', {
            factories: factoriesDropdownData.data?.length || 0,
            departments: departmentsDropdownData.data?.length || 0,
            departmentsData: departmentsDropdownData.data,
            currentUserCompanyId: currentUser.company_id,
            departmentCompanyIds: departmentsDropdownData.data?.map(d => d.company_id),
            roles: rolesDropdownData.data?.length || 0,
            rolesData: rolesDropdownData.data
          });
          
          // If department table is empty, try alternative table name
          if (!departmentsDropdownData.data || departmentsDropdownData.data.length === 0) {
            console.log('Trying alternative department table name...');
            const { data: altDepartments } = await supabase.from('departments').select('id, name').eq('company_id', currentUser.company_id).order('name');
            console.log('Alternative departments data:', altDepartments);
            populateDepartmentDropdown(altDepartments || []);
          } else {
            populateDepartmentDropdown(departmentsDropdownData.data || []);
          }
          
          // Populate dropdowns
          populateRoleDropdown(rolesDropdownData.data || []);
          
          const users = [];
          const pageSize = 500;
          for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await supabase
              .from('profiles')
              .select('*')
              .eq('company_id', currentUser.company_id)
              .order('created_at', { ascending: false })
              .range(offset, offset + pageSize - 1);
            if (error) throw new Error(`Failed to load company users: ${error.message}`);
            users.push(...(data || []));
            if (!data || data.length < pageSize) break;
          }
          
          // Update main dashboard stats
          updateDashboardStats(users, departmentsDropdownData.data, factoriesDropdownData.data, rolesDropdownData.data);
          
          // Update Management Desk stats
          updateManagementDeskStats(users, departmentsDropdownData.data, factoriesDropdownData.data, rolesDropdownData.data);
            
          // Ensure users is an array before proceeding
          if (!Array.isArray(users)) {
            console.error('Unexpected response format from users query:', users);
            usersTableBody.innerHTML = `
              <tr>
                <td colspan="8" class="text-center text-danger">
                  Error loading users: Unexpected response format.
                  <button class="btn btn-sm btn-outline-primary ms-2" onclick="loadUsers()">
                    <i class="fas fa-sync-alt me-1"></i> Retry
                  </button>
                </td>
              </tr>`;
            return;
          }
          
          // Clear existing rows and show loading
          usersTableBody.innerHTML = `
            <tr>
              <td colspan="8" class="text-center">
                <div class="spinner-border text-primary" role="status">
                  <span class="visually-hidden">Loading...</span>
                </div>
                <p>Loading users...</p>
              </td>
            </tr>`;
          
          if (!users || users.length === 0) {
            usersTableBody.innerHTML = `
              <tr>
                <td colspan="8" class="text-center">
                  <div class="alert alert-info mb-0">
                    <i class="fas fa-info-circle me-2"></i>
                    No users found in your company.
                  </div>
                </td>
              </tr>`;
            return;
          }
          
          // Clear and populate the table
          usersTableBody.innerHTML = '';
          
          // Fetch factories and departments for display (with error handling)
          let factories = [];
          let departments = [];
          
          try {
            const factoriesData = await supabase.from('factories').select('id, name').order('name');
            factories = factoriesData.data || [];
          } catch (factoryError) {
            console.warn('Could not load factories:', factoryError.message);
          }
          
          try {
            const departmentsData = await supabase.from('departments').select('id, name').order('name');
            departments = departmentsData.data || [];
          } catch (departmentError) {
            console.warn('Could not load departments:', departmentError.message);
          }
          
          // Count users by status for metric cards
          let totalUsers = 0;
          let activeUsers = 0;
          let inactiveUsers = 0;
          let deletedUsers = 0;
          
          users.forEach(user => {
            totalUsers++;
            if (user.is_active === true) {
              activeUsers++;
            } else if (user.is_active === false) {
              inactiveUsers++;
            } else if (user.deleted_at || user.is_deleted) {
              deletedUsers++;
            }
          });
          
          console.log('User counts:', {
            total: totalUsers,
            active: activeUsers,
            inactive: inactiveUsers,
            deleted: deletedUsers
          });
          
          // Update metric cards with real data
          updateMetricCards(totalUsers, activeUsers, inactiveUsers, deletedUsers);
          
          users.forEach(user => {
            console.log('Processing user:', user); // Debug log for each user
            const row = document.createElement('tr');
            
            // Get department name
            const department = departments.find(d => d.id === user.department);
            const departmentName = department ? department.name : (user.department || 'N/A');
            
            // Get factory names
            let factoryNames = 'N/A';
            if (user.location_access && Array.isArray(user.location_access) && user.location_access.length > 0) {
              const userFactories = factories.filter(f => user.location_access.includes(f.id));
              factoryNames = userFactories.map(f => f.name || `Factory ${f.id}`).join(', ');
            }
            
            // Debug log for status
            console.log('User status debug:', {
              userId: user.id,
              is_active: user.is_active,
              is_active_type: typeof user.is_active,
              is_active_value: JSON.stringify(user.is_active)
            });
            
            // Fix role display - use actual role names from system_roles table
            let roleName = user.role;
            if (user.role && window.roles && window.roles.length > 0) {
              // Find role by ID from the loaded system roles
              const matchingRole = window.roles.find(r => r.id === user.role || r.id === String(user.role));
              roleName = matchingRole ? matchingRole.name : user.role;
              
              // Debug: Show what we found
              console.log('🔍 Role matching:', {
                userRoleId: user.role,
                matchingRole: matchingRole,
                finalRoleName: roleName
              });
            } else if (user.role) {
              // If no roles loaded or it's a simple string, use the role value directly
              // Capitalize first letter
              roleName = user.role.charAt(0).toUpperCase() + user.role.slice(1);
              console.log('🔍 Using role value directly:', roleName);
            } else {
              roleName = 'No Role';
            }
            
            console.log('Final user data:', {
              name: user.full_name || '',
              email: user.email || '',
              role: roleName,
              department: departmentName,
              phone: user.phone || 'N/A',
              factories: factoryNames,
              isActive: user.is_active
            });
            
            const nameCell = document.createElement('td');
            nameCell.textContent = user.full_name || '—';

            const emailCell = document.createElement('td');
            emailCell.textContent = user.email || '—';

            const roleCell = document.createElement('td');
            const roleBadge = document.createElement('span');
            roleBadge.className = 'user-role-pill';
            roleBadge.textContent = roleName;
            roleCell.appendChild(roleBadge);

            const departmentCell = document.createElement('td');
            const jobTitle = document.createElement('div');
            jobTitle.className = 'user-job-title';
            jobTitle.textContent = user.job_title || '—';
            const departmentLabel = document.createElement('div');
            departmentLabel.className = 'user-department-name';
            departmentLabel.textContent = departmentName;
            departmentCell.append(jobTitle, departmentLabel);

            const phoneCell = document.createElement('td');
            phoneCell.textContent = user.phone || 'N/A';

            const factoryCell = document.createElement('td');
            const accessList = document.createElement('div');
            accessList.className = 'user-location-list';
            const accessibleFactories = user.location_access && Array.isArray(user.location_access)
              ? factories.filter(factory => user.location_access.includes(factory.id))
              : [];
            if (accessibleFactories.length) {
              accessibleFactories.forEach(factory => {
                const accessBadge = document.createElement('span');
                accessBadge.className = 'user-location-chip';
                accessBadge.textContent = factory.name || `Factory ${factory.id}`;
                accessList.appendChild(accessBadge);
              });
            } else {
              const noAccess = document.createElement('span');
              noAccess.className = 'user-location-empty';
              noAccess.textContent = 'N/A';
              accessList.appendChild(noAccess);
            }
            factoryCell.appendChild(accessList);

            const actionsCell = document.createElement('td');
            actionsCell.className = 'actions-cell';
            const actions = document.createElement('div');
            actions.className = 'user-actions';

            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.className = 'action-btn edit';
            editButton.dataset.userId = user.id;
            editButton.title = 'Edit';
            editButton.setAttribute('aria-label', `Edit ${user.full_name || 'user'}`);
            const editIcon = document.createElement('i');
            editIcon.className = 'fas fa-edit';
            editButton.appendChild(editIcon);

            const statusButton = document.createElement('button');
            statusButton.type = 'button';
            statusButton.className = `action-btn toggle${user.is_active ? ' is-active' : ''}`;
            statusButton.dataset.userId = user.id;
            statusButton.dataset.userStatus = String(Boolean(user.is_active));
            statusButton.title = user.is_active ? 'Deactivate' : 'Activate';
            statusButton.setAttribute('aria-label', `${statusButton.title} ${user.full_name || 'user'}`);
            const statusIcon = document.createElement('i');
            statusIcon.className = `fas ${user.is_active ? 'fa-check-circle' : 'fa-times-circle'}`;
            statusButton.appendChild(statusIcon);

            const statusBadge = document.createElement('span');
            statusBadge.className = `user-status-pill ${user.is_active ? 'is-active' : 'is-inactive'}`;
            const statusDot = document.createElement('span');
            statusDot.className = 'user-status-dot';
            const statusLabel = document.createElement('span');
            statusLabel.textContent = user.is_active ? 'Active' : 'Inactive';
            statusBadge.append(statusDot, statusLabel);

            actions.append(statusBadge, editButton, statusButton);
            actionsCell.appendChild(actions);
            row.append(nameCell, emailCell, roleCell, departmentCell, phoneCell, factoryCell, actionsCell);
            usersTableBody.appendChild(row);
          });
          
          // Add event listeners to action buttons
          addUserActionListeners();
          
          // Apply permissions to the newly created buttons
          if (typeof window.applyPermissionsToUI === 'function') {
            window.applyPermissionsToUI();
          }
          
        } catch (error) {
          console.error('Error loading users:', error);
          usersTableBody.innerHTML = '<tr><td colspan="8" class="text-center text-danger">Error loading users. Please try again.</td></tr>';
        }
      }
      
      // Load factories for the user form
      async function loadFactoriesForUserForm() {
        const factoryAccessList = document.getElementById('factoryAccessList');
        if (!factoryAccessList) return;
        
        try {
          const companyId = window.tenantContext.getCompanyId();
          const factories = [];
          const pageSize = 500;
          for (let offset = 0; ; offset += pageSize) {
            const { data: page, error } = await supabase
              .from('factories')
              .select('id, name, is_active')
              .eq('company_id', companyId)
              .order('name', { ascending: true })
              .range(offset, offset + pageSize - 1);
            if (error) throw error;
            factories.push(...(page || []));
            if (!page || page.length < pageSize) break;
          }
          
          factoryAccessList.replaceChildren();
          if (!factories?.length) {
            const emptyState = document.createElement('p');
            emptyState.className = 'user-factory-empty';
            const infoIcon = document.createElement('i');
            infoIcon.className = 'fas fa-circle-info';
            infoIcon.setAttribute('aria-hidden', 'true');
            const message = document.createElement('span');
            message.textContent = 'No factories are configured for this company yet.';
            emptyState.append(infoIcon, message);
            factoryAccessList.appendChild(emptyState);
            return;
          }

          factories.forEach(factory => {
            const item = document.createElement('div');
            item.className = 'form-check';

            const checkbox = document.createElement('input');
            checkbox.className = 'form-check-input';
            checkbox.type = 'checkbox';
            checkbox.name = 'factories';
            checkbox.value = factory.id;
            checkbox.id = `factory-${factory.id}`;
            checkbox.disabled = !factory.is_active;

            const factoryIcon = document.createElement('span');
            factoryIcon.className = 'user-factory-icon';
            const icon = document.createElement('i');
            icon.className = 'fas fa-industry';
            icon.setAttribute('aria-hidden', 'true');
            factoryIcon.appendChild(icon);

            const label = document.createElement('label');
            label.className = 'form-check-label';
            label.htmlFor = checkbox.id;
            const factoryName = document.createElement('span');
            factoryName.className = 'user-factory-name';
            factoryName.textContent = factory.name || 'Factory';
            const factoryStatus = document.createElement('small');
            factoryStatus.className = 'user-factory-status';
            factoryStatus.textContent = factory.is_active ? 'Active' : 'Inactive';
            label.append(factoryName, factoryStatus);

            item.append(checkbox, factoryIcon, label);
            factoryAccessList.appendChild(item);
          });
        } catch (error) {
          console.error('Error loading factories:', error);
          const errorState = document.createElement('p');
          errorState.className = 'user-factory-error';
          errorState.setAttribute('role', 'alert');
          const errorIcon = document.createElement('i');
          errorIcon.className = 'fas fa-circle-exclamation';
          errorIcon.setAttribute('aria-hidden', 'true');
          const errorMessage = document.createElement('span');
          errorMessage.textContent = `Factories could not be loaded: ${error.message}`;
          errorState.append(errorIcon, errorMessage);
          factoryAccessList.replaceChildren(errorState);
        }
      }
      
      // Open edit user form
      async function openEditUserForm(userId) {
        try {
          if (!window.hasPermission('user_management_edit')) {
            showNotification('You do not have permission to edit users.', 'error');
            return;
          }
          
          // Show loading state
          showLoading(true);
          
          // Get user data
          const { data: user, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single();
            
          if (error) throw error;
          
          // Get user's factory access
          const { data: userAccess } = await supabase
            .from('user_factory_access')
            .select('factory_id')
            .eq('user_id', userId);
          
          // Get the form and its elements
          const addUserForm = document.getElementById('addUserForm');
          if (!addUserForm) {
            throw new Error('Add user form not found');
          }
          
          // Populate form fields
          const firstNameInput = addUserForm.querySelector('#userFirstName');
          const lastNameInput = addUserForm.querySelector('#userLastName');
          const emailInput = addUserForm.querySelector('#userEmail');
          const phoneInput = addUserForm.querySelector('#userPhone');
          const roleSelect = addUserForm.querySelector('#userSystemRole');
          const departmentSelect = addUserForm.querySelector('#userDepartment');
          const jobTitleInput = addUserForm.querySelector('#userJobTitle');
          const passwordInput = addUserForm.querySelector('#userPassword');
          
          // Store department value to set after dropdown is loaded
          const userDepartment = user.department || '';
          
          // Load departments for the department dropdown
          await loadDepartmentsForUserForm();
          
          // Set department value after dropdown is populated
          if (userDepartment && departmentSelect) {
            const departmentOption = Array.from(departmentSelect.options).find(option =>
              option.value === userDepartment ||
              option.textContent.split(' (')[0].trim().toLowerCase() === String(userDepartment).trim().toLowerCase()
            );
            departmentSelect.value = departmentOption?.value || '';
          }
          
          // Set values if elements exist (AFTER dropdowns are populated)
          console.log('🔍 Setting form values:', {
            firstNameInput: !!firstNameInput,
            lastNameInput: !!lastNameInput,
            emailInput: !!emailInput,
            phoneInput: !!phoneInput,
            roleSelect: !!roleSelect,
            departmentSelect: !!departmentSelect,
            jobTitleInput: !!jobTitleInput,
            user: user,
            userRole: user.role
          });
          
          if (firstNameInput) {
            const nameParts = (user.full_name || '').split(' ');
            firstNameInput.value = nameParts[0] || '';
            console.log('✅ First name set:', firstNameInput.value);
          }
          if (lastNameInput) {
            const nameParts = (user.full_name || '').split(' ');
            lastNameInput.value = nameParts.slice(1).join(' ') || '';
            console.log('✅ Last name set:', lastNameInput.value);
          }
          if (emailInput) {
            emailInput.value = user.email || '';
            console.log('✅ Email set:', emailInput.value);
          }
          if (phoneInput) {
            phoneInput.value = user.phone || '';
            console.log('✅ Phone set:', phoneInput.value);
          }
          if (roleSelect) {
            roleSelect.value = user.role || '';
            console.log('✅ Role set:', roleSelect.value, '(user.role was:', user.role, ')');
          }
          if (jobTitleInput) {
            jobTitleInput.value = user.job_title || '';
            console.log('✅ Job title set:', jobTitleInput.value);
          }
          
          // Make password field not required for editing
          if (passwordInput) {
            passwordInput.required = false;
            passwordInput.closest('.form-group').style.display = 'none';
          }
          const securitySection = addUserForm.querySelector('.user-security-fields')?.closest('.form-section');
          if (securitySection) securitySection.style.display = 'none';
          
          // Set form action and user ID
          addUserForm.setAttribute('data-action', 'update');
          addUserForm.setAttribute('data-user-id', userId);
          
          console.log('Form attributes set:', {
            action: addUserForm.dataset.action,
            userId: addUserForm.dataset.userId,
            formElement: addUserForm
          });
          
          // Make password field optional for editing
          const passwordField = addUserForm.querySelector('#userPassword');
          if (passwordField) {
            passwordField.removeAttribute('required');
            passwordField.placeholder = 'Leave blank to keep current password';
          }
          
          // Update form title and button text
          document.querySelector('#addUserFormView .section-header h2').textContent = 'Edit User';
          document.querySelector('#addUserFormView .section-header p').textContent = `Update user account for ${user.full_name || ''}`;
          document.querySelector('#addUserFormView button[type="submit"]').textContent = 'Update User';
          
          const userManagementSection = document.getElementById('user-management-section');
          if (userManagementSection) userManagementSection.classList.add('user-form-mode');
          userListView.style.display = 'none';
          userListView.classList.add('user-form-open');
          addUserFormView.style.display = 'block';
          
          // Debug: Check if values are still set after showing form
          setTimeout(() => {
            console.log('🔍 Form values after showing:', {
              firstName: firstNameInput?.value,
              lastName: lastNameInput?.value,
              email: emailInput?.value,
              phone: phoneInput?.value,
              role: roleSelect?.value,
              department: departmentSelect?.value,
              jobTitle: jobTitleInput?.value,
              // Additional debugging
              roleSelectOptions: roleSelect?.options ? Array.from(roleSelect.options).map(opt => ({value: opt.value, text: opt.text})) : [],
              roleSelectSelectedIndex: roleSelect?.selectedIndex,
              userRoleFromDB: user.role,
              userRoleType: typeof user.role
            });
            
            // Check if role value exists in dropdown options
            if (roleSelect && roleSelect.value && roleSelect.options.length > 0) {
              const selectedOption = roleSelect.options[roleSelect.selectedIndex];
              const optionExists = Array.from(roleSelect.options).some(opt => opt.value === roleSelect.value);
              console.log('🔍 Role validation:', {
                selectedValue: roleSelect.value,
                selectedText: selectedOption?.text,
                optionExists: optionExists,
                allOptions: Array.from(roleSelect.options).map(opt => ({value: opt.value, text: opt.text}))
              });
            }
          }, 100);
          
          // Load factories and check the ones the user has access to
          await loadFactoriesForUserForm();
          
          // Check the factories the user has access to
          if (user.location_access && user.location_access.length > 0) {
            document.querySelectorAll('input[name="factories"]').forEach(checkbox => {
              checkbox.checked = user.location_access.includes(checkbox.value);
            });
          }
          
          // Scroll to top
          addUserFormView.scrollIntoView({ behavior: 'smooth' });
          
        } catch (error) {
          console.error('Error loading user data:', error);
          showToast('Failed to load user data. Please try again.', 'error');
          showUserList();
        } finally {
          showLoading(false);
        }
      }
      
      // Show loading state
      function showLoading(show) {
        const loadingOverlay = document.getElementById('loadingOverlay');
        if (loadingOverlay) {
          loadingOverlay.style.display = show ? 'flex' : 'none';
        } else if (show) {
          // Create loading overlay if it doesn't exist
          const overlay = document.createElement('div');
          overlay.id = 'loadingOverlay';
          overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
          `;
          overlay.innerHTML = `
            <div style="background: white; padding: 20px; border-radius: 8px; display: flex; flex-direction: column; align-items: center;">
              <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
              </div>
              <p class="mt-2">Loading...</p>
            </div>
          `;
          document.body.appendChild(overlay);
        }
      }
      
      // Toggle user active status
      async function toggleUserStatus(userId, currentStatus, buttonElement) {
        // Check edit permission first
        if (!window.hasPermission('user_management_edit')) {
          showNotification('You do not have permission to edit users.', 'error');
          return;
        }
        
        if (!buttonElement) {
          console.error('Button element is null');
          showToast('Error: Could not find user action button', 'error');
          return;
        }

        // Convert currentStatus to boolean if it's a string
        const currentStatusBool = currentStatus === true || currentStatus === 'true';
        const newStatus = !currentStatusBool;
        
        const row = buttonElement.closest('tr');
        if (!row) {
          console.error('Could not find user row');
          showToast('Error: Could not find user row', 'error');
          return;
        }
        
        const statusIcon = buttonElement.querySelector('i');
        buttonElement.disabled = true;
        if (statusIcon) statusIcon.className = 'fas fa-spinner fa-spin';

        try {
          
          console.log(`Updating user ${userId} status from ${currentStatus} to ${newStatus}`);
          
          // Update user status in the database
          const { data, error } = await supabase
            .from('profiles')
            .update({ 
              is_active: newStatus,
              updated_at: new Date().toISOString()
            })
            .eq('id', userId)
            .select();
            
          if (error) {
            console.error('Supabase update error:', error);
            throw error;
          }
          
          console.log('Update response:', data);
          
          const statusBadge = row.querySelector('.user-status-pill');
          if (statusBadge) {
            statusBadge.className = `user-status-pill ${newStatus ? 'is-active' : 'is-inactive'}`;
            statusBadge.lastElementChild.textContent = newStatus ? 'Active' : 'Inactive';
          }

          const actionButton = row.querySelector(`[data-user-id="${userId}"][data-user-status]`);
          if (actionButton) {
            actionButton.dataset.userStatus = String(newStatus);
            actionButton.classList.toggle('is-active', newStatus);
            const icon = actionButton.querySelector('i');
            if (icon) {
              icon.className = `fas ${newStatus ? 'fa-check-circle' : 'fa-times-circle'}`;
            }
            actionButton.title = newStatus ? 'Deactivate' : 'Activate';
            actionButton.setAttribute('aria-label', `${actionButton.title} user`);
          }
          
          showToast(`User ${newStatus ? 'activated' : 'deactivated'} successfully`, 'success');
          await loadUsers();
          
        } catch (error) {
          console.error('Error toggling user status:', error);
          showToast('Failed to update user status: ' + (error.message || 'Please try again'), 'error');
          // Reload the users to ensure UI is in sync with the database
          loadUsers();
        } finally {
          buttonElement.disabled = false;
        }
      }
      
      // Delete user
      async function deleteUser(userId, buttonElement) {
        // Check delete permission first
        if (!window.hasPermission('user_management_delete')) {
          showNotification('You do not have permission to delete users.', 'error');
          return;
        }
        
        if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
          return;
        }
        
        if (!buttonElement) {
          console.error('Button element is null');
          showToast('Error: Could not find user action button', 'error');
          return;
        }
        
        const row = buttonElement.closest('tr');
        if (!row) {
          console.error('Could not find user row');
          showToast('Error: Could not find user row', 'error');
          return;
        }
        
        try {
          // Show loading state
          const loadingHTML = `
            <td colspan="6" class="text-center">
              <div class="spinner-border spinner-border-sm" role="status">
                <span class="visually-hidden">Loading...</span>
              </div> Deleting user...
            </td>`;
          row.innerHTML = loadingHTML;
          
          // First, try to delete from the users table
          const { error: deleteError } = await supabase
            .from('profiles')
            .delete()
            .eq('id', userId);
            
          if (deleteError) throw deleteError;
          
          // If we get here, the user was deleted from the profiles table
          // Now try to delete from auth.users using the profile ID (which equals auth user ID)
          try {
            await supabase.auth.admin.deleteUser(userId);
          } catch (authError) {
            console.warn('Could not delete auth user (this might be expected):', authError);
            // Continue even if auth user deletion fails
          }
          
          // Remove the row from the table
          row.remove();
          
          // If no users left, show a message
          const usersTableBody = document.getElementById('usersTableBody');
          if (usersTableBody && usersTableBody.querySelectorAll('tr').length === 0) {
            usersTableBody.innerHTML = '<tr><td colspan="6" class="text-center">No users found</td></tr>';
          }
          
          showToast('User deleted successfully', 'success');
          
        } catch (error) {
          console.error('Error deleting user:', error);
          
          if (error.message && error.message.includes('permission denied')) {
            showToast('Permission denied: You do not have permission to delete users', 'error');
          } else {
            showToast('Failed to delete user: ' + (error.message || 'Please try again'), 'error');
          }
          
          // Reload the users to ensure UI is in sync with the database
          loadUsers();
        }
      }
      
      // Add event listeners to user action buttons
      function addUserActionListeners() {
        // Edit user
        document.querySelectorAll('.action-btn.edit').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const userId = e.currentTarget.dataset.userId;
            console.log('Edit button clicked for user ID:', userId);
            openEditUserForm(userId);
          });
        });
        
        // Toggle user status
        document.querySelectorAll('.action-btn.toggle').forEach(btn => {
          btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const userId = e.currentTarget.dataset.userId;
            const currentStatus = e.currentTarget.dataset.userStatus === 'true';
            toggleUserStatus(userId, currentStatus, e.currentTarget);
          });
        });
        
        // Initialize search functionality
        initSearchFunctionality();
      }
      
      // Handle form submission
      // Function to validate UUID format
      function isValidUUID(uuid) {
        if (!uuid) return false;
        return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid);
      }
      
      // Show toast notification
      function showToast(message, type = 'success') {
        const toastContainer = document.getElementById('toastContainer') || createToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast show align-items-center text-white bg-${type} border-0`;
        toast.setAttribute('role', 'alert');
        toast.setAttribute('aria-live', 'assertive');
        toast.setAttribute('aria-atomic', 'true');
        
        toast.innerHTML = `
          <div class="d-flex">
            <div class="toast-body">
              ${message}
            </div>
            <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
          </div>
        `;
        
        toastContainer.appendChild(toast);
        
        // Auto remove toast after 5 seconds
        setTimeout(() => {
          toast.classList.remove('show');
          setTimeout(() => toast.remove(), 300);
        }, 5000);
      }
      
      // Create toast container if it doesn't exist
      function createToastContainer() {
        const container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container position-fixed bottom-0 end-0 p-3';
        container.style.zIndex = '1100'; // Above modals
        document.body.appendChild(container);
        return container;
      }
      
      // Function to validate form fields with better error handling
      async function validateForm(formElement, formData) {
        console.log('Validating form data');
        
        // Map of field names to their display names
        const fieldLabels = {
          email: 'Email',
          password: 'Password',
          firstName: 'First Name',
          lastName: 'Last Name',
          systemRole: 'System Role'
        };
        
        const missingFields = [];
        let errorMessage = '';
        
        // Check required fields
        Object.entries(fieldLabels).forEach(([field, label]) => {
          // Skip password check for edit mode if it's not being updated
          if (field === 'password' && formElement.getAttribute('data-action') === 'update' && !formData.get('password')) {
            return;
          }
          
          const value = formData.get(field);
          if (!value || !value.toString().trim()) {
            missingFields.push(label);
          }
        });
        
        // Additional validations
        const email = formData.get('email')?.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errorMessage = 'Please enter a valid email address';
        }
        
        const password = formData.get('password')?.trim();
        if (password && password.length < 8) {
          errorMessage = 'Password must be at least 8 characters long';
        }
        
        if (missingFields.length > 0) {
          errorMessage = `Please fill in: ${missingFields.join(', ')}`;
        }
        
        // Highlight invalid fields
        if (errorMessage) {
          // Clear previous error states
          document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
          
          // Add error class to missing fields
          missingFields.forEach(label => {
            const fieldName = Object.entries(fieldLabels).find(([_, l]) => l === label)?.[0];
            if (fieldName) {
              const input = formElement.querySelector(`[name="${fieldName}"]`);
              if (input) {
                input.classList.add('is-invalid');
                // Add event listener to remove error state when user starts typing
                const removeError = () => {
                  input.classList.remove('is-invalid');
                  input.removeEventListener('input', removeError);
                };
                input.addEventListener('input', removeError);
              }
            }
          });
          
          return [errorMessage];
        }
        
        return [];
      }
    
      // End of validateForm function
      
      // Add toast styles if not already present
      if (!document.getElementById('toast-styles')) {
        const style = document.createElement('style');
        style.id = 'toast-styles';
        style.textContent = `
          .toast-container {
            z-index: 1100;
          }
          .toast {
            transition: opacity 0.3s ease-in-out;
          }
          .toast.show {
            opacity: 1;
          }
        `;
        document.head.appendChild(style);
      }
      
      // Live company departments. Populated by loadDepartmentsForUserForm.
      function getDepartments() {
        return Array.isArray(window.companyDepartments) ? window.companyDepartments : [];
      }
      
      // Simple function to populate department dropdown
      function populateDepartmentDropdown(departments) {
        const departmentSelect = document.getElementById('userDepartment');
        if (!departmentSelect) return;
        
        const departmentOptions = departments && departments.length ? departments : getDepartments();
        departmentSelect.innerHTML = '<option value="">Select Department (Optional)</option>';
        
        departmentOptions.forEach(dept => {
          const option = document.createElement('option');
          option.value = dept.id;
          option.textContent = dept.name;
          departmentSelect.appendChild(option);
        });
      }
      
      // Function to populate any department dropdown by ID
      function populateDepartmentDropdownById(selectId) {
        const selectElement = document.getElementById(selectId);
        if (!selectElement) return;
        
        const departments = getDepartments();
        selectElement.innerHTML = ''; // Clear existing options
        
        departments.forEach(dept => {
          const option = document.createElement('option');
          option.value = dept.id;
          option.textContent = dept.name;
          selectElement.appendChild(option);
        });
      }
      
      // Initialize department dropdowns when the page loads
      document.addEventListener('DOMContentLoaded', () => {
        // Department dropdowns use live company master data.
        loadDepartmentsForUserForm();
        populateDepartmentDropdownById('department');
      });
      window.addEventListener('department-master-changed', () => {
        void loadDepartmentsForUserForm();
      });
      
      // Add CSS for error states if not already present
      const style = document.createElement('style');
      style.textContent = `
        .is-invalid {
          border-color: #dc3545 !important;
          padding-right: calc(1.5em + 0.75rem) !important;
          background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' width='12' height='12' fill='none' stroke='%23dc3545'%3e%3ccircle cx='6' cy='6' r='4.5'/%3e%3cpath stroke-linejoin='round' d='M5.8 3.6h.4L6 6.5z'/%3e%3ccircle cx='6' cy='8.2' r='.6' fill='%23dc3545' stroke='none'/%3e%3c/svg%3e") !important;
          background-repeat: no-repeat !important;
          background-position: right calc(0.375em + 0.1875rem) center !important;
          background-size: calc(0.75em + 0.375rem) calc(0.75em + 0.375rem) !important;
        }
        .is-invalid:focus {
          border-color: #dc3545 !important;
          box-shadow: 0 0 0 0.25rem rgba(220, 53, 69, 0.25) !important;
        }
        .invalid-feedback {
          display: none;
          width: 100%;
          margin-top: 0.25rem;
          font-size: 0.875em;
          color: #dc3545;
        }
        .is-invalid ~ .invalid-feedback {
          display: block;
        }
      `;
      document.head.appendChild(style);
      
      // Password validation function
      function validatePassword(password) {
        const requirements = {
          minLength: password.length >= 8,
          hasNumber: /\d/.test(password),
          hasSpecialChar: /[!@#$%^&*(),.?":{}|<>]/.test(password),
          hasUpperLower: /[a-z]/.test(password) && /[A-Z]/.test(password)
        };
        
        // Calculate strength score (0-4)
        const strength = Object.values(requirements).filter(Boolean).length;
        
        return {
          isValid: requirements.minLength,
          strength: strength,
          requirements: requirements
        };
      }
      
      // Update password strength UI
      function updatePasswordStrength(password) {
        const strengthBar = document.getElementById('passwordStrengthBar');
        const passwordHint = document.getElementById('passwordHint');
        
        // Reset UI
        strengthBar.className = 'password-strength-bar';
        strengthBar.style.width = '0';
        strengthBar.parentElement.setAttribute('aria-valuenow', '0');
        
        if (!password) {
          passwordHint.textContent = 'Enter a password to check strength';
          passwordHint.style.color = '#6c757d';
          updateRequirementUI('lengthRequirement', false);
          updateRequirementUI('numberRequirement', false);
          updateRequirementUI('specialCharRequirement', false);
          updateRequirementUI('caseRequirement', false);
          return false;
        }
        
        const { isValid, strength, requirements } = validatePassword(password);
        strengthBar.style.width = `${strength * 25}%`;
        strengthBar.parentElement.setAttribute('aria-valuenow', String(strength));
        
        // Update strength bar and hint
        if (strength <= 1) {
          strengthBar.className = 'password-strength-bar password-strength-weak';
          passwordHint.textContent = 'Weak password';
          passwordHint.style.color = '#dc3545';
        } else if (strength <= 3) {
          strengthBar.className = 'password-strength-bar password-strength-medium';
          passwordHint.textContent = 'Medium strength';
          passwordHint.style.color = '#ffc107';
        } else {
          strengthBar.className = 'password-strength-bar password-strength-strong';
          passwordHint.textContent = 'Strong password';
          passwordHint.style.color = '#28a745';
        }
        
        // Update requirement indicators
        updateRequirementUI('lengthRequirement', requirements.minLength);
        updateRequirementUI('numberRequirement', requirements.hasNumber);
        updateRequirementUI('specialCharRequirement', requirements.hasSpecialChar);
        updateRequirementUI('caseRequirement', requirements.hasUpperLower);
        
        return isValid;
      }
      
      // Update requirement UI helper
      function updateRequirementUI(elementId, isMet) {
        const element = document.getElementById(elementId);
        if (element) {
          element.className = isMet ? 'requirement-met' : 'requirement-not-met';
          element.innerHTML = (isMet ? '✓ ' : '• ') + element.textContent.replace(/^[•✓]\s*/, '');
        }
      }
      
      // Initialize password strength checker
      function initPasswordStrengthChecker() {
        const passwordField = document.querySelector('input[name="password"]');
        if (passwordField) {
          // Real-time validation
          passwordField.addEventListener('input', function() {
            updatePasswordStrength(this.value);
          });
          
          // Initial validation check
          updatePasswordStrength(passwordField.value);
        }
      }
      
      // Call this when the page loads
      document.addEventListener('DOMContentLoaded', function() {
        initPasswordStrengthChecker();
      });
      
      // Initialize lastSubmissionTime at module level
      let lastSubmissionTime = 0;
      let signUpRateLimitUntil = 0;
      let isUserCreationInProgress = false;
      
      async function handleAddUser(event) {
        event.preventDefault();
        
        const form = event.target;
        const requiredPermission = form.dataset.action === 'update'
          ? 'user_management_edit'
          : 'user_management_add';
        if (!window.hasPermission(requiredPermission)) {
          showNotification(`You do not have permission to ${form.dataset.action === 'update' ? 'edit' : 'add'} users.`, 'error');
          return;
        }
        const submitBtn = form.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn.innerHTML;
        const passwordField = form.querySelector('input[name="password"]');
        if (isUserCreationInProgress) return;
        isUserCreationInProgress = true;
        
        // Clear previous error states and notifications
        document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
        const existingAlerts = document.querySelectorAll('.alert');
        existingAlerts.forEach(alert => alert.remove());
        
        try {
          // Check rate limiting (at least 1 second between submissions)
          const now = Date.now();
          if (now - lastSubmissionTime < 1000) {
            throw new Error('Please wait a moment before trying again');
          }
          lastSubmissionTime = now;
          
          // Show loading state
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating User...';
          
          // Get form data
          const formData = new FormData(form);
          
          // Validate form before submission
          const validationErrors = await validateForm(form, formData);
          if (validationErrors.length > 0) {
            showToast(validationErrors.join(', '), 'error');
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnText;
            return;
          }
          const email = formData.get('email')?.trim();
          const password = formData.get('password');
          const firstName = formData.get('firstName')?.trim();
          const lastName = formData.get('lastName')?.trim();
          const phone = formData.get('phone')?.trim();
          const systemRole = formData.get('systemRole');
          const department = formData.get('department');
          const jobTitle = formData.get('jobTitle')?.trim();
          
          // Check if it's edit mode
          const isEditMode = form.dataset.action === 'update' || form.dataset.userId;
          
          console.log('Edit mode detection:', {
            formAction: form.dataset.action,
            formUserId: form.dataset.userId,
            isEditMode: isEditMode
          });
          
          // Basic validation - password is optional in edit mode
          if (!email || !firstName || !lastName || !systemRole) {
            throw new Error('Please fill in all required fields');
          }

          // Get current user's company ID
          const companyId = window.tenantContext.getCompanyId();

          // Check if it's edit mode
          if (isEditMode) {
            // Update existing user
            const userId = form.dataset.userId;
            if (!userId) {
              throw new Error('Could not identify the user being updated. Close and reopen the user form.');
            }

            const { data: userData, error: userError } = await supabase
              .from('profiles')
              .update({
                full_name: `${firstName} ${lastName}`,
                email: email,
                phone: phone || null,
                department: department || '',
                job_title: jobTitle || null,
                role: systemRole,
                location_access: (() => {
                  // Get selected locations or factories
                  const selectedLocations = [];
                  document.querySelectorAll('input[name="locations[]"]:checked').forEach(cb => {
                    selectedLocations.push(cb.value);
                  });
                  // If no locations, try factories
                  if (selectedLocations.length === 0) {
                    document.querySelectorAll('input[name="factories"]:checked').forEach(cb => {
                      selectedLocations.push(cb.value);
                    });
                  }
                  return selectedLocations.length > 0 ? selectedLocations : null;
                })(),
                updated_at: new Date().toISOString()
              })
              .eq('id', userId)
              .eq('company_id', companyId)
              .select('id')
              .maybeSingle();
            
            console.log('Supabase update result:', { userData, userError });
            
            if (userError) {
              console.error('Update failed:', userError);
              throw new Error(`Failed to update user: ${userError.message}`);
            }
            if (!userData?.id) {
              throw new Error('No matching user profile was updated. Refresh and try again.');
            }
            
            console.log('User updated successfully:', userData);
            
            // Show success message
            const successDiv = document.createElement('div');
            successDiv.className = 'alert alert-success mt-3';
            successDiv.textContent = 'User updated successfully!';
            form.insertBefore(successDiv, form.lastElementChild);
            
            // Return to user list after delay
            setTimeout(() => {
              showUserList();
              loadUsers();
            }, 1500);
            
            return;
          }

          const createdUserData = await window.companyUserData.createUser({
            email,
            password,
            firstName,
            lastName,
            phone,
            role: systemRole,
            department,
            jobTitle
          });
              
              // Get selected factories
              const selectedFactories = Array.from(
                document.querySelectorAll('input[name="factories"]:checked')
              ).map(checkbox => checkbox.value);
              
              // Save factory access if any factories are selected
              if (selectedFactories && selectedFactories.length > 0) {
                try {
                  // Get current user ID for created_by field
                  const { data: { user: currentUser } } = await supabase.auth.getUser();
                  
                  // Filter out any invalid factory IDs
                  const validFactoryIds = selectedFactories.filter(factoryId => 
                    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(factoryId)
                  );
                  
                  if (validFactoryIds.length > 0) {
                    console.log('Saving factory access for', validFactoryIds.length, 'factories');
                    
                    const factoryAccessPromises = validFactoryIds.map(factoryId => 
                      supabase
                        .from('user_factory_access')
                        .insert([{
                          user_id: createdUserData.id,
                          factory_id: factoryId,
                          created_by: currentUser.id,
                          created_at: new Date().toISOString()
                        }])
                    );
                    
                    await Promise.all(factoryAccessPromises);
                  }
                } catch (error) {
                  console.error('Error saving factory access:', error);
                  // Don't fail the entire operation, just log and continue
                  showToast('User created, but there was an error saving factory access', 'warning');
                }
              }
            
            // Show success message and reset form
            showToast('User created successfully. They can sign in with the password you set; email verification is not required.', 'success');
            if (form) form.reset();
            
            // Switch back to user list view
            const userListView = document.getElementById('userListView');
            const addUserFormView = document.getElementById('addUserFormView');
            if (userListView && addUserFormView) {
              const userManagementSection = document.getElementById('user-management-section');
              if (userManagementSection) userManagementSection.classList.remove('user-form-mode');
              userListView.style.display = 'block';
              userListView.classList.remove('user-form-open');
              addUserFormView.style.display = 'none';
            }
            
            // Reload the user list
            if (typeof loadUsers === 'function') {
              await loadUsers();
            }
            
          } catch (error) {
            console.error('Error in user creation:', error);
            // Show error message near the submit button
            const errorDiv = document.createElement('div');
            errorDiv.className = 'alert alert-danger mt-3';
            errorDiv.textContent = error.message || 'Failed to create user. Please try again.';
            form.insertBefore(errorDiv, form.lastElementChild);
            
            // Scroll to the error message
            errorDiv.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } finally {
            // Re-enable submit button
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnText;
            isUserCreationInProgress = false;
          }
        }
      
      // Add event listener for the form submission if not already added
      const userForm = document.getElementById('addUserForm');
      if (userForm && !userForm.hasAttribute('data-listener-added')) {
        userForm.addEventListener('submit', handleAddUser);
        userForm.setAttribute('data-listener-added', 'true');
      }
      
      // Close the user management module
      return {
        showAddUserForm,
        showUserList,
        handleAddUser
      };
    });
    
    document.addEventListener('DOMContentLoaded', function() {
      // Make sure menu items are clickable
      // Add click handlers for menu items
      const menuItems = document.querySelectorAll('.nav-item');
      menuItems.forEach(item => {
        item.addEventListener('click', function(e) {
          e.preventDefault();
          const target = this.getAttribute('data-target');
          if (target) {
            // Hide all content sections
            document.querySelectorAll('.content-section').forEach(section => {
              section.style.display = 'none';
            });
            // Show target section
            const targetSection = document.getElementById(target);
            if (targetSection) {
              targetSection.style.display = 'block';
            }
          }
        });
      });
    });
      
  