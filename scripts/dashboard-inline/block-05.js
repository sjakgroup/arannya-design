
    // Import the Supabase configuration
    import { supabase } from '../../js/config.js';

    window.permissionsLoaded = false;
    const tabSelectors = '.tabs-header [data-tab], [role="tablist"] [data-tab], .style-orders-tab-btn, .master-tab, .customer-tab-btn, .profile-tab-btn, .category-tab-btn, .vendor-tab-btn, .nav-tab';
    const permissionSlug = value => String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const getTabDetails = (button, sectionId) => {
      const tabId = button.dataset.tab ||
        button.getAttribute('onclick')?.match(/\(['"]([^'"]+)['"]\)/)?.[1] ||
        button.textContent.trim();
      const tabSlug = permissionSlug(tabId);
      const screen = (window.permissionScreenCatalog || []).find(item => item.id === sectionId);
      const basePermission = screen?.permission || permissionSlug(sectionId);
      const knownScreen = (window.permissionScreenCatalog || []).find(item =>
        item.id === `${sectionId}-${tabSlug}` ||
        item.id === `${sectionId}-${tabSlug.replace(/_/g, '-')}` ||
        item.id === tabSlug
      );
      const tabPermission = sectionId === 'customer-profile'
        ? (window.permissionScreenCatalog || []).find(item => item.id === 'customers')?.permission || basePermission
        : tabSlug
          ? knownScreen?.permission || `${basePermission}_tab_${tabSlug}`
          : null;
      return {
        tabId,
        permission: tabPermission,
        panel: [
          button.getAttribute('aria-controls'),
          `tab-${tabId}`,
          tabId,
          `${tabId}-tab`,
          `${tabSlug}-tab`,
          `${tabSlug}-tab-content`
        ].map(id => id && document.getElementById(id))
          .find(panel => panel && document.getElementById(`${sectionId}-section`)?.contains(panel))
      };
    };

    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target.parentElement;
      const tabButton = target?.closest(tabSelectors);
      if (!tabButton) return;

      const section = tabButton.closest('.content-section');
      const sectionId = section?.id.replace(/-section$/, '');
      if (!sectionId) return;
      const { permission } = getTabDetails(tabButton, sectionId);
      const hasGeneralSettingsAccess = sectionId === 'settings' && window.hasPermission('settings');
      const hasNoPermissionState = Object.keys(window.currentUserPermissions || {}).length === 0;
      if (!permission || (!window.hasPermission(permission) && !hasGeneralSettingsAccess && !hasNoPermissionState)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        window.showAppNotification?.('You do not have permission to access this tab.', 'error');
      }
    }, true);

    window.applyScreenPermissionsToUI = function() {
      let activeScreenDenied = false;
      let firstAllowedItem = null;

      document.querySelectorAll('.nav-item[data-section]').forEach(item => {
        const allowed = window.hasScreenPermission?.(item.dataset.section) === true;
        item.style.display = allowed ? '' : 'none';

        const section = document.getElementById(`${item.dataset.section}-section`);
        if (!allowed && section) {
          section.style.display = 'none';
          if (item.classList.contains('active')) activeScreenDenied = true;
        }
        if (allowed && !item.hidden && !firstAllowedItem) {
          firstAllowedItem = item;
        }
      });

      const styleTypesSection = document.getElementById('style-types-section');
      if (styleTypesSection && !window.hasPermission('style_types')) {
        styleTypesSection.style.display = 'none';
      }

      document.querySelectorAll('.nav-item[data-section]').forEach(item => {
        const sectionId = item.dataset.section;
        const section = document.getElementById(`${sectionId}-section`);
        if (!section) return;

        const tabGroups = new Map();
        section.querySelectorAll(tabSelectors).forEach(button => {
          const { permission, panel } = getTabDetails(button, sectionId);
          const allowed = permission !== null && window.hasPermission(permission);
          button.hidden = !allowed;
          button.style.display = allowed ? '' : 'none';
          if (panel && !allowed && (panel.classList.contains('active') || panel.style.display === 'block')) {
            panel.style.display = 'none';
          }

          const group = button.closest(
            '.style-orders-tabs-nav, .style-orders-tabs-header, .tabs-header, .tabs-nav, .tab-nav, .nav-tabs, [role="tablist"]'
          ) || button.parentElement;
          if (!tabGroups.has(group)) tabGroups.set(group, []);
          tabGroups.get(group).push({ button, allowed });
        });

        tabGroups.forEach(tabs => {
          if (!tabs.some(tab => tab.button.classList.contains('active') && tab.allowed)) {
            const firstAllowedTab = tabs.find(tab => tab.allowed)?.button;
            if (firstAllowedTab) {
              firstAllowedTab.click();
            } else {
              tabs.forEach(({ button }) => {
                const { panel } = getTabDetails(button, sectionId);
                if (panel) panel.style.display = 'none';
              });
            }
          }
        });

        if (sectionId === 'style-orders') {
          const statusTabs = [...section.querySelectorAll('.style-orders-tab-btn')]
            .filter(button => !button.closest('.style-orders-tabs-nav'));
          const styleOrdersList = section.querySelector('.style-orders-container');
          if (styleOrdersList) {
            styleOrdersList.style.display = statusTabs.some(button => button.style.display !== 'none') ? '' : 'none';
          }
        }
      });

      document.querySelectorAll('[data-report-permission]').forEach(item => {
        const allowed = window.hasPermission(`${item.dataset.reportPermission}_view`) ||
          window.hasPermission(item.dataset.reportPermission);
        item.style.display = allowed ? '' : 'none';
      });

      if (activeScreenDenied && firstAllowedItem) {
        firstAllowedItem.click();
      }
    };

    window.resolveAssignedSystemRole = async function(client, assignedRole, companyId) {
      const systemRoles = [];
      const pageSize = 500;
      const assignedValue = String(assignedRole).trim();
      const normalizeRoleName = value => {
        let normalized = String(value || '')
          .trim()
          .toLowerCase()
          .replace(/^role[_\s-]+/, '')
          .replace(/[^a-z0-9]/g, '');
        if (normalized === 'administrator') normalized = 'admin';
        if (normalized === 'superadministrator') normalized = 'superadmin';
        return normalized;
      };
      const hasConfiguredPermissions = role => {
        const permissions = role?.permissions;
        if (Array.isArray(permissions)) return permissions.length > 0;
        if (permissions && typeof permissions === 'object') {
          return Object.values(permissions).some(value => value === true);
        }
        if (typeof permissions === 'string') {
          try {
            const parsed = JSON.parse(permissions);
            return Array.isArray(parsed)
              ? parsed.length > 0
              : parsed && typeof parsed === 'object' &&
                Object.values(parsed).some(value => value === true);
          } catch (error) {
            return false;
          }
        }
        return false;
      };
      const readAllRoles = async (table, columns, destination, label) => {
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await client
            .from(table)
            .select(columns)
            .eq('company_id', companyId)
            .order('name')
            .range(offset, offset + pageSize - 1);
          if (error) throw new Error(`Could not load ${label}: ${error.message}`);
          destination.push(...(data || []));
          if (!data || data.length < pageSize) break;
        }
      };

      await readAllRoles('system_roles', '*', systemRoles, 'system roles');

      const allRoles = systemRoles;
      const byId = allRoles.find(role => String(role.id) === assignedValue);
      if (byId) return byId;

      const assignedName = normalizeRoleName(assignedValue);
      if (!assignedName) return null;

      const exactMatches = allRoles.filter(role =>
        String(role.name || '').trim().toLowerCase() === assignedValue.toLowerCase() ||
        String(role.key || '').trim().toLowerCase() === assignedValue.toLowerCase()
      );
      const configuredExactMatches = exactMatches.filter(hasConfiguredPermissions);
      if (configuredExactMatches.length === 1) return configuredExactMatches[0];

      const normalizedMatches = allRoles.filter(role =>
        normalizeRoleName(role.name) === assignedName
        || normalizeRoleName(role.key) === assignedName
      );
      const configuredMatches = normalizedMatches.filter(hasConfiguredPermissions);
      if (configuredMatches.length === 1) return configuredMatches[0];
      if (configuredMatches.length > 1) {
        throw new Error(`Multiple configured roles match "${assignedValue}". Please remove the duplicate or assign this user a specific role ID.`);
      }

      if (exactMatches.length === 1) return exactMatches[0];
      if (normalizedMatches.length === 1) return normalizedMatches[0];
      if (exactMatches.length > 1 || normalizedMatches.length > 1) {
        throw new Error(`Multiple roles match "${assignedValue}", but none has configured permissions.`);
      }
      return null;
    };

    let loadUserPermissionsPromise = null;
    const ensureCompanyApproval = async function(client, profile) {
      if (!profile?.company_id) return;

      const { data: company, error: companyError } = await client
        .from('companies')
        .select('id, name, approval_status')
        .eq('id', profile.company_id)
        .maybeSingle();

      if (companyError) throw companyError;
      if (!company) {
        throw new Error('Your company record was not found. Please contact your supervisor.');
      }

      const status = company.approval_status || 'pending';
      if (status !== 'approved') {
        if (client?.auth?.signOut) {
          await client.auth.signOut();
        }
        throw new Error('Registration submitted! Your account is currently PENDING Supervisor authentication. You cannot log in until approved.');
      }
      return company;
    };

    const loadUserPermissionsFromDB = async function() {
      try {
        const client = await ensureSupabaseClient();
        if (!client) throw new Error('Database connection is unavailable.');

        const { data: { user }, error: userError } = await client.auth.getUser();
        if (userError) throw userError;
        if (!user?.email) throw new Error('You are not authenticated.');

        const { data: profile, error: profileError } = await client
          .from('profiles')
          .select('id, role, company_id')
          .eq('id', user.id)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profile?.company_id) {
          await client.auth.signOut();
          throw new Error('Your company registration is pending Supervisor approval, or your account is not linked to an approved company.');
        }
        const company = await ensureCompanyApproval(client, profile);
        document.querySelectorAll('.brand-name').forEach(element => {
          element.textContent = company.name;
        });
        document.title = `${company.name} | Information & Engineering Tool`;
        window.tenantContext.setProfile(profile);

        const isBootstrapAdmin =
          user.email.trim().toLowerCase() === 'prod.poojaintl@gmail.com';
        let roleData = null;
        if (!isBootstrapAdmin && profile.role) {
          roleData = await window.resolveAssignedSystemRole(
            client,
            profile.role,
            profile.company_id
          );
          if (!roleData) throw new Error('The assigned role could not be found.');
        }

        const bootstrapAdminPermissions = {};
        if (isBootstrapAdmin) {
          bootstrapAdminPermissions.all = true;
          (window.permissionScreenCatalog || []).forEach(screen => {
            screen.actions.forEach(action => {
              bootstrapAdminPermissions[`${screen.permission}_${action}`] = true;
              if (action === 'view') {
                (screen.aliases || []).forEach(alias => {
                  bootstrapAdminPermissions[alias] = true;
                });
              }
            });
          });
        }

        window.currentUserPermissions = isBootstrapAdmin
          ? bootstrapAdminPermissions
          : roleData?.permissions || {};
        window.currentUserRole = roleData?.name || null;
        window.currentUserCompanyId = profile.company_id || null;
        window.permissionsLoaded = true;
        window.applyScreenPermissionsToUI();
        window.masterMenuController?.refreshPermissions();
        await window.loadSupervisorApprovals?.();
        return window.currentUserPermissions;
      } catch (error) {
        console.error('Error loading user permissions:', error);
        window.currentUserPermissions = {};
        window.currentUserRole = null;
        window.currentUserCompanyId = null;
        window.tenantContext.clear();
        window.permissionsLoaded = false;
        window.applyScreenPermissionsToUI();
        window.showAppNotification?.(`Permissions could not be loaded: ${error.message}`, 'error');
        throw error;
      }
    };

    window.loadUserPermissionsFromDB = function() {
      if (!loadUserPermissionsPromise) {
        loadUserPermissionsPromise = loadUserPermissionsFromDB().finally(() => {
          loadUserPermissionsPromise = null;
        });
      }
      return loadUserPermissionsPromise;
    };

    function escapeHtml(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    window.loadSupervisorApprovals = async function() {
      const section = document.getElementById('supervisorApprovalsSection');
      const list = document.getElementById('supervisorApprovalsList');
      if (!section || !list) return;

      try {
        const client = await ensureSupabaseClient();
        const { data: { user }, error: userError } = await client.auth.getUser();
        if (userError) throw userError;

        if (!user?.email || user.email.trim().toLowerCase() !== 'missionsjak2022@gmail.com') {
          section.style.display = 'none';
          return;
        }

        const { data: companies, error } = await client
          .from('companies')
          .select('id, name, email, created_at')
          .eq('approval_status', 'pending')
          .order('created_at', { ascending: false });

        if (error) throw error;

        section.style.display = 'block';
        if (!companies || companies.length === 0) {
          list.innerHTML = '<div style="padding:16px; background:#f9fafb; border:1px solid #e5e7eb; border-radius:10px; color:#6b7280;">No pending company registrations.</div>';
          return;
        }

        list.innerHTML = companies.map(company => `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:16px; background:#fff; border:1px solid #e5e7eb; border-radius:12px; padding:16px 18px; box-shadow:0 1px 2px rgba(0,0,0,.03);">
            <div>
              <div style="font-weight:700; color:#111827; margin-bottom:4px;">${escapeHtml(company.name || 'Unnamed company')}</div>
              <div style="font-size:0.82rem; color:#6b7280;">${escapeHtml(company.email || 'No email')}</div>
              <div style="font-size:0.75rem; color:#9ca3af; margin-top:4px;">Submitted: ${escapeHtml(new Date(company.created_at).toLocaleString())}</div>
            </div>
            <button type="button" data-approve-company="${escapeHtml(company.id)}" style="border:none; background:#16a34a; color:#fff; padding:9px 14px; border-radius:8px; cursor:pointer; font-weight:600;">Approve</button>
          </div>
        `).join('');

        list.querySelectorAll('[data-approve-company]').forEach(button => {
          button.addEventListener('click', async () => {
            const companyId = button.getAttribute('data-approve-company');
            if (!companyId) return;
            button.disabled = true;
            button.textContent = 'Approving...';
            try {
              const { data, error: approveError } = await client.rpc('approve_company', { p_company_id: companyId });
              if (approveError) throw approveError;
              if (!data) throw new Error('Company approval failed.');
              await window.loadSupervisorApprovals();
            } catch (error) {
              console.error('Approve company error:', error);
              button.disabled = false;
              button.textContent = 'Approve';
              if (typeof window.showAppNotification === 'function') {
                window.showAppNotification?.(`Could not approve company: ${error.message}`, 'error');
              }
            }
          });
        });
      } catch (error) {
        console.error('Error loading supervisor approvals:', error);
        section.style.display = 'none';
      }
    };

    // Store the current factory context
    let currentFactory = {
      id: null,
      name: null,
      canManage: false
    };
    
    // Function to get user's accessible factories
    async function getUserFactories() {
      try {
        // Ensure we have a valid Supabase client
        const supabase = await ensureSupabaseClient();
        
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        
        // Call the get_user_factories function we created in SQL
        const { data: factories, error } = await supabase.rpc('get_user_factories', {
          p_user_id: user.id
        });
        
        if (error) throw error;
        return factories || [];
      } catch (error) {
        console.error('Error getting user factories:', error);
        showNotification('Failed to load factories', 'error');
        return [];
      }
    }
    
    // Load factories for the factory access section and populate the dropdown
    async function loadFactories() {
      const factoryDropdown = document.getElementById('factoryDropdown');
      const factoryAccessList = document.getElementById('factoryAccessList');
      
      if (!factoryDropdown) {
        console.error('Factory dropdown element not found');
        return;
      }
      
      try {
        // Ensure we have a valid Supabase client
        const supabase = await ensureSupabaseClient();
        
        // Debug: Log authentication state
        console.log('Checking authentication state...');
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          console.error('Session error:', sessionError);
          throw new Error('Authentication error. Please log in again.');
        }
        
        if (!session) {
          console.error('No active session found');
          throw new Error('Not authenticated. Please log in.');
        }
        
        console.log('Authenticated user:', session.user);
        
        // Debug: Get user role and permissions
        const { data: userData, error: userError } = await supabase
          .from('profiles')
          .select('role, company_id')
          .eq('email', session.user.email)
          .maybeSingle();
          
        if (userError) {
          console.error('Error fetching user profile:', userError);
          throw new Error(`Failed to load company information: ${userError.message}`);
        }
        
        if (!userData) {
          console.error('No user data found for session user');
          throw new Error('User profile not found. Please contact your administrator.');
        }
        
        if (!userData.company_id) {
          console.error('No company ID found for user:', userData);
          throw new Error('Your account is not associated with any company. Please contact your administrator.');
        }
        window.tenantContext.setProfile(userData);
        
        console.log('User profile data:', userData);
        
        // Load user permissions based on their role
        let userPermissions = {};
        let userRoleName = '';
        
        if (userData.role) {
          const roleData = await window.resolveAssignedSystemRole(
            supabase,
            userData.role,
            userData.company_id
          );
          if (!roleData) {
            throw new Error('The assigned role could not be found. Access is denied.');
          }

          userPermissions = roleData.permissions || {};
          userRoleName = roleData.name || '';
        } else {
          showNotification('No role is assigned to your account. Screen access is denied.', 'error');
        }
        
        // Store permissions and role globally for access control
        window.currentUserPermissions = userPermissions;
        window.currentUserRole = userRoleName;
        window.currentUserCompanyId = userData.company_id;
        window.permissionsLoaded = true;
        window.applyScreenPermissionsToUI();
        window.masterMenuController?.refreshPermissions();
        
        console.log('🛡️ Permission system initialized');
        
        // Function to control UI elements based on permissions
        window.applyPermissionsToUI = function() {
          console.log('🎨 Applying permissions to UI elements...');
          
          // User Management permissions
          const userManagementPermissions = {
            add: window.hasPermission('user_management_add'),
            edit: window.hasPermission('user_management_edit'),
            delete: window.hasPermission('user_management_delete'),
            view: window.hasPermission('user_management_view')
          };
          
          console.log('👤 User Management Permissions:', userManagementPermissions);
          
          // Control Add User button
          const addUserBtns = document.querySelectorAll('#addUserBtn');
          addUserBtns.forEach(btn => {
            if (userManagementPermissions.add) {
              btn.style.display = 'flex';
              btn.disabled = false;
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
            }
          });
          
          // Control Edit buttons in user table
          const editUserBtns = document.querySelectorAll('.action-btn.edit[data-user-id]');
          editUserBtns.forEach(btn => {
            if (userManagementPermissions.edit) {
              btn.style.display = 'flex';
              btn.disabled = false;
              btn.title = 'Edit User';
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
              btn.title = 'No permission to edit users';
            }
          });
          
          // Control Delete buttons in user table
          const deleteUserBtns = document.querySelectorAll('.action-btn.delete[data-user-id]');
          deleteUserBtns.forEach(btn => {
            if (userManagementPermissions.delete) {
              btn.style.display = 'flex';
              btn.disabled = false;
              btn.title = 'Delete User';
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
              btn.title = 'No permission to delete users';
            }
          });
          
          // Control Status toggle buttons
          const statusToggleBtns = document.querySelectorAll('.status-toggle[data-user-id]');
          statusToggleBtns.forEach(btn => {
            if (userManagementPermissions.edit) {
              btn.style.display = 'flex';
              btn.disabled = false;
              btn.title = 'Toggle User Status';
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
              btn.title = 'No permission to edit users';
            }
          });
          
          // Role Management permissions
          const roleManagementPermissions = {
            add: window.hasPermission('role_management_add'),
            edit: window.hasPermission('role_management_edit'),
            delete: window.hasPermission('role_management_delete'),
            view: window.hasPermission('role_management_view')
          };
          
          console.log('🔑 Role Management Permissions:', roleManagementPermissions);
          console.log('🔍 Current user permissions object:', window.currentUserPermissions);
          console.log('🔍 Checking specific permissions:');
          console.log('  - role_management_add:', window.hasPermission('role_management_add'));
          console.log('  - role_management_view:', window.hasPermission('role_management_view'));
          
          // Control Add Role button
          const addRoleBtns = document.querySelectorAll('#addRoleBtn, .add-role-btn');
          addRoleBtns.forEach(btn => {
            if (roleManagementPermissions.add) {
              btn.style.display = 'flex';
              btn.disabled = false;
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
            }
          });
          
          // Control Edit Role buttons
          const editRoleBtns = document.querySelectorAll('.edit-role, .edit-role-btn');
          editRoleBtns.forEach(btn => {
            if (roleManagementPermissions.edit) {
              btn.style.display = 'flex';
              btn.disabled = false;
              btn.title = 'Edit Role';
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
              btn.title = 'No permission to edit roles';
            }
          });
          
          // Control Delete Role buttons
          const deleteRoleBtns = document.querySelectorAll('.delete-role, .delete-role-btn');
          deleteRoleBtns.forEach(btn => {
            if (roleManagementPermissions.delete) {
              btn.style.display = 'flex';
              btn.disabled = false;
              btn.title = 'Delete Role';
            } else {
              btn.style.display = 'none';
              btn.disabled = true;
              btn.title = 'No permission to delete roles';
            }
          });
          
          console.log('✅ UI permissions applied successfully');
        };
        
        // Apply Factory Dropdown permissions
        window.applyFactoryDropdownPermissions = function() {
          console.log('🏭 Applying factory dropdown permissions...');
          
          const hasFactoryAccess = window.hasPermission('settings_factories') ||
            window.hasPermission('factories');
          const factoryDropdown = document.getElementById('factoryDropdown');
          const factorySwitcher = document.querySelector('.location-switcher-dropdown');
          
          console.log('🔍 Factory access permission:', hasFactoryAccess);
          
          if (factoryDropdown) {
            if (hasFactoryAccess) {
              factoryDropdown.style.display = 'block';
              factoryDropdown.disabled = false;
              console.log('✅ Factory dropdown shown');
            } else {
              factoryDropdown.style.display = 'none';
              factoryDropdown.disabled = true;
              console.log('❌ Factory dropdown hidden');
            }
          }
          
          if (factorySwitcher) {
            if (hasFactoryAccess) {
              factorySwitcher.style.display = 'block';
              console.log('✅ Factory switcher shown');
            } else {
              factorySwitcher.style.display = 'none';
              console.log('❌ Factory switcher hidden');
            }
          }
        };
        
        // Apply Settings tab permissions
        window.applySettingsTabPermissions = function() {
          console.log('🎛️ Applying Settings tab permissions...');
          
          const hasNoPermissionState = Object.keys(window.currentUserPermissions || {}).length === 0;
          const hasSettingsAccess = window.hasPermission('settings');
          console.log('🔍 General settings access:', hasSettingsAccess, 'No permission state:', hasNoPermissionState);
          
          const settingsPermissions = {
            company: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_company'),
            user_profile: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_user_profile'),
            factories: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_factories'),
            email: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_email'),
            integrations: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_integrations'),
            tv_display: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_tv_display'),
            attendance: hasNoPermissionState || hasSettingsAccess || window.hasPermission('settings_attendance')
          };
          
          console.log('⚙️ Settings Permissions:', settingsPermissions);
          console.log('🔍 Checking Settings permissions:');
          console.log('  - settings (general):', hasSettingsAccess);
          console.log('  - settings_company:', window.hasPermission('settings_company'));
          console.log('  - settings_factories:', window.hasPermission('settings_factories'));
          
          // Control each Settings tab
          const settingsTabs = {
            'company': settingsPermissions.company,
            'user-profile': settingsPermissions.user_profile,
            'factories': settingsPermissions.factories,
            'email': settingsPermissions.email,
            'integrations': settingsPermissions.integrations,
            'tv-display': settingsPermissions.tv_display,
            'attendance': settingsPermissions.attendance
          };
          
          Object.keys(settingsTabs).forEach(tabId => {
            const tabButton = document.querySelector(`.tabs-header button[data-tab="${tabId}"]`);
            const tabPanel = document.getElementById(tabId);
            
            if (settingsTabs[tabId]) {
              // Show tab
              if (tabButton) tabButton.style.display = 'flex';
              if (tabPanel) tabPanel.style.display = '';
            } else {
              // Hide tab
              if (tabButton) tabButton.style.display = 'none';
              if (tabPanel) tabPanel.style.display = 'none';
            }
          });
          
          console.log('✅ Settings tab permissions applied');
        };
        
        // Apply permissions to UI elements after function is defined
        window.applyPermissionsToUI();
        
        // Apply Settings tab permissions
        if (typeof window.applySettingsTabPermissions === 'function') {
          window.applySettingsTabPermissions();
        }
        
        // Apply Factory Dropdown permissions
        if (typeof window.applyFactoryDropdownPermissions === 'function') {
          window.applyFactoryDropdownPermissions();
        }
        
        // Update active navigation state for different pages/views
        function updateActiveNavigation(pageId) {
          console.log('🧭 Updating active navigation to:', pageId);
          
          // Remove active class from all navigation items
          const allNavItems = document.querySelectorAll('.nav-item, .sub-nav-item, .breadcrumb-item');
          allNavItems.forEach(item => {
            item.classList.remove('active');
          });
          
          // Add active class to current page navigation based on pageId
          switch(pageId) {
            case 'fabric-items-page':
              const fabricItemsNav = document.querySelector('[onclick*="fabric-items"], [data-section*="fabric-items"]');
              if (fabricItemsNav) fabricItemsNav.classList.add('active');
              break;
            case 'fabric-form-page':
              const fabricFormNav = document.querySelector('[onclick*="fabric-form"], [data-section*="fabric-form"]');
              if (fabricFormNav) fabricFormNav.classList.add('active');
              break;
            case 'fabric-base-group-form-page':
              const fabricGroupFormNav = document.querySelector('[onclick*="fabric-base-group-form"], [data-section*="fabric-base-group-form"]');
              if (fabricGroupFormNav) fabricGroupFormNav.classList.add('active');
              break;
            default:
              console.log('No specific navigation handler for page:', pageId);
          }
        }
        
        // Hide/show navigation items based on permissions
        function updateNavigationBasedOnPermissions() {
          document.querySelectorAll('.nav-item[data-section]').forEach(item => {
            const allowed = window.hasScreenPermission(item.dataset.section);
            item.style.display = allowed ? '' : 'none';
          });

          document.querySelectorAll('button[onclick*="showSection"]').forEach(button => {
            const match = button.getAttribute('onclick').match(/showSection\('([^']+)'\)/);
            if (match) {
              button.style.display = window.hasScreenPermission(match[1]) ? '' : 'none';
            }
          });
        }
        
        updateNavigationBasedOnPermissions();
        const firstAllowedNav = Array.from(document.querySelectorAll('.nav-item[data-section]'))
          .find(item => !item.hidden && item.style.display !== 'none');
        if (firstAllowedNav) firstAllowedNav.click();
        
        if (!userData.company_id) {
          console.error('No company associated with user');
          throw new Error('Your account is not associated with any company');
        }
        
        console.log('Starting to load factories...');
        // Show loading state
        factoryDropdown.innerHTML = '<option value="" selected>Factory</option>';
        factoryDropdown.disabled = true;
        if (factoryAccessList) {
          factoryAccessList.innerHTML = '<div class="loading-factories"><i class="fas fa-spinner fa-spin"></i> Loading your factories...</div>';
        }
        
        // Use the session we already have
        if (!session) {
          console.error('No active session or error getting session:', sessionError);
          throw new Error('You are not authenticated. Please log in again.');
        }
        
        console.log('User session:', session.user.id);
        
        // Get user's company ID (use the one we already have from the profile)
        const companyId = userData.company_id;
        console.log('Using company ID from profile:', companyId);
        
        let factories = [];
        let errorMessage = '';
        
        try {
          console.log('Attempting to load factories...');
          
          // First, get user's factory access
          console.log('Fetching factory access for user ID:', session.user.id);
          console.log('User email from session:', session.user.email);
          
          const userFactoryIds = [];
          const factoryAccessPageSize = 500;
          for (let offset = 0; ; offset += factoryAccessPageSize) {
            const { data: userAccess, error: accessError } = await supabase
              .from('user_factory_access')
              .select('factory_id')
              .eq('user_id', session.user.id)
              .range(offset, offset + factoryAccessPageSize - 1);
            if (accessError) {
              console.error('Error fetching user factory access:', accessError);
              throw accessError;
            }
            userFactoryIds.push(...(userAccess || []).map(access => access.factory_id));
            if (!userAccess || userAccess.length < factoryAccessPageSize) break;
          }
          
          console.log('User has access to factories:', userFactoryIds);
          console.log('Number of factories assigned:', userFactoryIds.length);
          
          // Then fetch only those factories
          console.log('Fetching factories for company ID:', companyId);
          let factoriesQuery = supabase
            .from('factories')
            .select('*')
            .eq('company_id', companyId)
            .order('name', { ascending: true });
          
          // If user has specific factory access, filter by those factories
          if (userFactoryIds.length > 0) {
            console.log('Filtering factories by user access:', userFactoryIds);
            factoriesQuery = factoriesQuery.in('id', userFactoryIds);
          }
          
          const factoriesData = [];
          const factoryPageSize = 500;
          for (let offset = 0; ; offset += factoryPageSize) {
            const { data: factoryPage, error: factoriesError } = await factoriesQuery
              .range(offset, offset + factoryPageSize - 1);
            if (factoriesError) {
              console.error('Error fetching factories:', factoriesError);
              throw factoriesError;
            }
            factoriesData.push(...(factoryPage || []));
            if (!factoryPage || factoryPage.length < factoryPageSize) break;
          }
          
          if (factoriesData && factoriesData.length > 0) {
            console.log(`Successfully loaded ${factoriesData.length} factories`);
            if (factoriesData.some(factory => typeof factory.name !== 'string' || !factory.name.trim())) {
              throw new Error('A factory is missing its name in the master data. Please correct the factory record.');
            }
            factories = factoriesData.map(f => ({
              id: f.id,
              name: f.name,
              address: f.address || '',
              city: f.city || '',
              state: f.state || '',
              country: f.country || '',
              postal_code: f.postal_code || '',
              phone: f.phone || '',
              email: f.email || '',
              is_active: f.is_active !== undefined ? f.is_active : true,
              company_id: f.company_id,
              manager_id: f.manager_id,
              can_manage: true
            }));
            
            console.log('Mapped factories:', factories);
          } else {
            console.log('No factories found in the database');
            factoryDropdown.innerHTML = '<option value="" selected>No factories found</option>';
            factoryDropdown.disabled = true;
            if (factoryAccessList) {
              factoryAccessList.textContent = 'No factories are configured for your company.';
            }
            return [];
          }
          
        } catch (loadError) {
          console.error('Error loading factories:', loadError);
          errorMessage = loadError.message || 'Failed to load factories';
          factoryDropdown.replaceChildren(new Option(`Unable to load factories: ${errorMessage}`, ''));
          factoryDropdown.disabled = true;
          if (factoryAccessList) {
            factoryAccessList.textContent = `Error loading factories: ${errorMessage}`;
          }
          return [];
        }
        
        try {
          // Clear existing options and add default
          factoryDropdown.innerHTML = '<option value="" selected>Factory</option>';
          
          if (factories && factories.length > 0) {
            console.log('Populating dropdown with', factories.length, 'factories');
            
            // Add factories to the dropdown
            factories.forEach(factory => {
              try {
                const option = document.createElement('option');
                option.value = factory.id;
                option.textContent = factory.name;
                option.dataset.canManage = factory.can_manage || true;
                factoryDropdown.appendChild(option);
              } catch (err) {
                console.error('Error adding factory to dropdown:', err, factory);
              }
            });
            
            // Update factory access list if it exists
            if (factoryAccessList) {
              factoryAccessList.innerHTML = '';
              factories.forEach(factory => {
                try {
                  const div = document.createElement('div');
                  div.className = 'form-check';
                  const input = document.createElement('input');
                  input.className = 'form-check-input';
                  input.type = 'checkbox';
                  input.name = 'factories';
                  input.value = factory.id;
                  input.id = `factory-${factory.id}`;
                  input.checked = factory.is_active;
                  const label = document.createElement('label');
                  label.className = 'form-check-label';
                  label.htmlFor = input.id;
                  label.textContent = factory.name;
                  div.append(input, label);
                  factoryAccessList.appendChild(div);
                } catch (err) {
                  console.error('Error creating factory access list item:', err, factory);
                }
              });
            }
            
            // Enable the dropdown
            factoryDropdown.disabled = false;
            
            // If there's only one factory, select it by default
            if (factories.length === 1) {
              factoryDropdown.value = factories[0].id;
              // Trigger change event to update the UI
              factoryDropdown.dispatchEvent(new Event('change'));
            } else {
              // Try to restore previously selected factory
              const savedFactoryId = sessionStorage.getItem('selectedFactoryId');
              if (savedFactoryId && factories.find(f => f.id === savedFactoryId)) {
                factoryDropdown.value = savedFactoryId;
                factoryDropdown.dispatchEvent(new Event('change'));
              }
            }
            
            console.log('Successfully populated factory dropdown');
          } else {
            console.log('No factories to display');
            factoryDropdown.innerHTML = '<option value="" selected>No factories found</option>';
            factoryDropdown.disabled = true;
            if (factoryAccessList) {
              factoryAccessList.textContent = 'No factories are configured for your company.';
            }
          }
        } catch (innerError) {
          console.error('Error populating factory dropdown:', innerError);
          factoryDropdown.replaceChildren(new Option('Unable to load factories. Please try again.', ''));
          factoryDropdown.disabled = true;
          if (factoryAccessList) {
            factoryAccessList.textContent = 'Error loading the factory list. Please try again.';
          }
        }
        
        // Enable the dropdown
        factoryDropdown.disabled = false;
        
        // If we have a current factory, try to select it
        if (currentFactory && currentFactory.id) {
          const option = Array.from(factoryDropdown.options).find(
            opt => opt.value === currentFactory.id
          );
          if (option) {
            factoryDropdown.value = currentFactory.id;
            // Trigger change event to update the UI
            factoryDropdown.dispatchEvent(new Event('change'));
          }
        }
        
        return factories;
      } catch (error) {
        console.error('Error in loadFactories:', error);
        const errorMessage = error.message || 'Unknown error occurred';
        console.log('Error details:', errorMessage);
        
        if (factoryDropdown) {
          factoryDropdown.innerHTML = `<option value="" disabled selected>Error: ${errorMessage}</option>`;
        }
        
        if (factoryAccessList) {
          factoryAccessList.innerHTML = `
            <div class="alert alert-danger">
              <i class="fas fa-exclamation-triangle"></i> 
              Failed to load factories: ${errorMessage}
            </div>`;
        }
        
        // Check if function exists before calling
        if (typeof updateUIForFactoryAccess === 'function') {
          updateUIForFactoryAccess(false);
        }
        
        throw error; // Re-throw to be caught by the outer catch
      } finally {
        if (factoryDropdown) {
          factoryDropdown.disabled = false;
        }
      }
    }
    function updateUIForFactoryAccess(hasAccess) {
      // Get all elements that should be hidden when no factory is selected
      const factoryDependentElements = document.querySelectorAll('[data-requires-factory]');
      
      factoryDependentElements.forEach(element => {
        if (hasAccess) {
          element.style.display = '';
        } else {
          element.style.display = 'none';
        }
      });
      
      // Update page title or other UI elements if needed
      const pageTitle = document.querySelector('.page-title');
      if (pageTitle && currentFactory && currentFactory.name) {
        pageTitle.textContent = `${currentFactory.name} - Dashboard`;
      }
    }
    
    // Handle factory selection change
    function setupFactoryDropdownListener() {
      const factoryDropdown = document.getElementById('factoryDropdown');
      if (!factoryDropdown) return;
      
      factoryDropdown.addEventListener('change', async function() {
        const selectedFactoryId = this.value;
        const selectedOption = this.options[this.selectedIndex];
        
        if (!selectedFactoryId) {
          // No factory selected, clear the context
          currentFactory = { id: null, name: null, canManage: false };
          updateUIForFactoryAccess(false);
          localStorage.removeItem('currentFactory');
          sessionStorage.removeItem('selectedFactoryId');
          return;
        }
        
        try {
          // Update current factory context
          currentFactory = {
            id: selectedFactoryId,
            name: selectedOption.text,
            canManage: selectedOption.dataset.canManage === 'true'
          };
          
          // Store the selected factory in localStorage
          localStorage.setItem('currentFactory', JSON.stringify(currentFactory));
          
          // Also store in sessionStorage for BaseFactoryAwareManager
          sessionStorage.setItem('selectedFactoryId', selectedFactoryId);
          
          // Update UI based on factory access
          updateUIForFactoryAccess(true);
          
          // Dispatch an event that other components can listen to
          const event = new CustomEvent('factoryChanged', { 
            detail: { 
              factoryId: selectedFactoryId,
              factoryName: currentFactory.name,
              canManage: currentFactory.canManage
            }
          });
          window.dispatchEvent(event);
          
          // Show success message
          showNotification(`Switched to ${currentFactory.name}`, 'success');
          
          // You might want to reload data that's specific to the selected factory
          // For example: loadFactoryData(selectedFactoryId);
          
        } catch (error) {
          console.error('Error switching factory:', error);
          showNotification('Failed to switch factory', 'error');
        }
      });
    }
    
    // Helper function to show notifications
    function showNotification(message, type = 'info') {
      if (window.showAppNotification) {
        window.showAppNotification(message, type);
        return;
      }

      const notification = document.createElement('div');
      notification.textContent = message;
      notification.setAttribute('role', 'alert');
      const color = type === 'success' ? '#059669' : type === 'warning' ? '#d97706' : type === 'error' ? '#dc2626' : '#2563eb';
      notification.style.cssText = `position:fixed;top:20px;right:20px;z-index:10000;padding:12px 18px;border-radius:6px;color:white;background:${color};`;
      document.body.appendChild(notification);
      setTimeout(() => notification.remove(), 3000);
      // For now, let's use alert as a fallback
      alert(`${type.toUpperCase()}: ${message}`);
    }
    
    // Load saved factory from localStorage if available
    function loadSavedFactory() {
      try {
        const savedFactory = localStorage.getItem('currentFactory');
        if (savedFactory) {
          currentFactory = JSON.parse(savedFactory);
          return true;
        }
      } catch (error) {
        console.error('Error loading saved factory:', error);
        localStorage.removeItem('currentFactory');
      }
      return false;
    }
    
    // Force show Suppliers card (override any permission-based hiding)
    function forceShowSuppliersCard() {
      setTimeout(() => {
        const suppliersCard = document.querySelector('.suppliers-card');
        if (suppliersCard) {
          console.log('?? Forcefully showing suppliers card...');
          suppliersCard.style.display = 'block !important';
          suppliersCard.style.visibility = 'visible !important';
          suppliersCard.style.opacity = '1';
          suppliersCard.style.position = 'relative';
          suppliersCard.style.zIndex = '10';
          suppliersCard.classList.remove('hidden-by-permission');
          suppliersCard.removeAttribute('data-permission');
          suppliersCard.removeAttribute('title');
          console.log('? Suppliers card forced to show');
        }
      }, 1000);

      // Additional force show after permissions load
      setTimeout(() => {
        const suppliersCard = document.querySelector('.suppliers-card');
        if (suppliersCard) {
          console.log('?? Double-check: Force showing suppliers card again...');
          suppliersCard.style.display = 'block';
          suppliersCard.style.visibility = 'visible';
          suppliersCard.style.opacity = '1';
          suppliersCard.style.pointerEvents = 'auto';
          suppliersCard.style.cursor = 'pointer';
        }
      }, 1000);
    }

    // Global loadProcesses function
    async function loadProcesses() {
      console.log('Loading processes...');
      try {
        // Get user profile to get company_id
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('User not authenticated');

        const { data: profile, error: profileError } = await supabase
          .from('user_profiles')
          .select('company_id')
          .eq('user_id', user.id)
          .single();

        if (profileError) throw profileError;
        if (!profile) throw new Error('User profile not found');

        const { data: processesData, error } = await supabase
          .from('processes')
          .select('*')
          .eq('company_id', profile.company_id)
          .order('created_at', { ascending: false });

        if (error) throw error;

        console.log('Processes loaded:', processesData);
        
        // Update dashboard cards if they exist
        const totalElement = document.querySelector('.dashboard-cards div:nth-child(1) div:nth-child(1)');
        const activeElement = document.querySelector('.dashboard-cards div:nth-child(2) div:nth-child(1)');
        const completedElement = document.querySelector('.dashboard-cards div:nth-child(3) div:nth-child(1)');
        const pendingElement = document.querySelector('.dashboard-cards div:nth-child(4) div:nth-child(1)');

        if (processesData && totalElement) totalElement.textContent = processesData.length;
        if (processesData && activeElement) activeElement.textContent = processesData.filter(p => p.status === 'active').length;
        if (processesData && completedElement) completedElement.textContent = processesData.filter(p => p.status === 'completed').length;
        if (processesData && pendingElement) pendingElement.textContent = processesData.filter(p => p.status === 'pending').length;
        
      } catch (error) {
        console.error('Error in loadProcesses:', error);
        
        // Use mock data if database fails
        const mockProcesses = [
          { name: 'Cutting Process', status: 'active' },
          { name: 'Sewing Process', status: 'active' },
          { name: 'Quality Check', status: 'pending' },
          { name: 'Packaging', status: 'completed' }
        ];
        
        // Update dashboard cards with mock data
        const totalElement = document.querySelector('.dashboard-cards div:nth-child(1) div:nth-child(1)');
        const activeElement = document.querySelector('.dashboard-cards div:nth-child(2) div:nth-child(1)');
        const completedElement = document.querySelector('.dashboard-cards div:nth-child(3) div:nth-child(1)');
        const pendingElement = document.querySelector('.dashboard-cards div:nth-child(4) div:nth-child(1)');

        if (totalElement) totalElement.textContent = mockProcesses.length;
        if (activeElement) activeElement.textContent = mockProcesses.filter(p => p.status === 'active').length;
        if (completedElement) completedElement.textContent = mockProcesses.filter(p => p.status === 'completed').length;
        if (pendingElement) pendingElement.textContent = mockProcesses.filter(p => p.status === 'pending').length;
      }
    }

  // Initialize dashboard when DOM is loaded
  document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Dashboard DOM loaded, initializing...');
    setupFactoryDropdownListener();
    loadFactories().catch(error => {
      console.error('Could not initialize the company factory dropdown:', error);
      window.showAppNotification?.(`Factories could not be loaded: ${error.message}`, 'error');
    });
    
    // Initialize auto-formatting for fabric fields
    initializeAutoFormatting();
    
    // Initialize all dashboard modules will be called after function definition
    // initializeDashboard();
    
    // Force show suppliers card
    forceShowSuppliersCard();
    
    // Load saved calculation preview data
    setTimeout(() => {
      loadSavedCalculationPreview();
    }, 3000);
    
    // Run auto-test for process calculation - DISABLED to prevent unwanted navigation
    // setTimeout(() => {
    //   autoTestProcessCalculation();
    // }, 2000);
  });  

  // Initialize user management
const addUserForm = document.getElementById('addUserForm');
if (addUserForm) {
  // Update hidden field with selected factories before form submission
  addUserForm.addEventListener('change', function() {
    const checkboxes = document.querySelectorAll('input[name="factories"]:checked');
    const selectedValues = Array.from(checkboxes).map(checkbox => checkbox.value);
    const selectedFactoriesField = document.getElementById('selectedFactories');
    if (selectedFactoriesField) {
      selectedFactoriesField.value = JSON.stringify(selectedValues);
    }
  });
  
  addUserForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    // Basic form validation
    const firstName = document.getElementById('userFirstName')?.value;
    const lastName = document.getElementById('userLastName')?.value;
    const email = document.getElementById('userEmail')?.value;
    const password = document.getElementById('userPassword')?.value;
    const role = document.getElementById('userSystemRole')?.value;
    
    if (!firstName || !lastName || !email || !password || !role) {
      showToast('Please fill in all required fields', 'error');
      return;
    }
    
    // Prepare form data
    const departmentValue = document.getElementById('userDepartment')?.value;
    
    const formData = {
      firstName,
      lastName,
      email,
      password,
      role,
      jobTitle: document.getElementById('userJobTitle')?.value || '',
      // Only include department if it's a valid UUID
      ...(isValidUUID(departmentValue) && { department: departmentValue }),
      phone: document.getElementById('userPhone')?.value || '',
      companyKey: document.getElementById('companySecretKey')?.value || ''
    };
    
    console.log('Form data being submitted:', formData);
    
    // Validate form before submission
    const formDataForValidation = new FormData();
    formDataForValidation.append('secretKey', document.getElementById('companySecretKey').value);
    formDataForValidation.append('email', email);
    formDataForValidation.append('password', password);
    formDataForValidation.append('firstName', firstName);
    formDataForValidation.append('lastName', lastName);
    formDataForValidation.append('systemRole', role);
    
    const validationErrors = await validateForm(addUserForm, formDataForValidation);
    if (validationErrors.length > 0) {
      showToast(validationErrors.join(', '), 'error');
      return;
    }
    
    try {
      // Show success message
      showToast('User created successfully!', 'success');
      addUserForm.reset();
      
      // If showUserList function exists, call it
      if (typeof showUserList === 'function') {
        showUserList();
      }
    } catch (error) {
      console.error('Error:', error);
      showToast('Error creating user: ' + (error.message || 'Unknown error occurred'), 'error');
    }
  });
}
  