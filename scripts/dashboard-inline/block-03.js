
    // Global permission checking function - must be defined before other scripts use it
    window.hasPermission = function(permission) {
      const permissions = window.currentUserPermissions;
      if (!permissions || !permission) return false;
      const normalizedRole = String(window.currentUserRole || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      if (['admin', 'administrator', 'superadmin', 'superadministrator', 'companyadmin'].includes(normalizedRole)) {
        return true;
      }
      const isActionPermission = /_(view|add|edit|delete)$/.test(permission);

      if (Array.isArray(permissions)) {
        return permissions.includes('all') ||
          permissions.includes(permission) ||
          (!isActionPermission && permissions.includes(`${permission}_view`));
      }

      if (typeof permissions !== 'object') return false;
      if (permissions.all === true) return true;
      if (permissions[permission] === true) return true;

      // A legacy base permission grants screen access only, never add/edit/delete.
      return !isActionPermission &&
        permissions[`${permission}_view`] === true;
    };

    window.permissionScreenCatalog = [
      { id: 'home', name: 'Dashboard', group: 'Main screens', permission: 'dashboard', aliases: ['dashboard', 'home'], actions: ['view'] },
      { id: 'management-desk', name: 'Management Desk', group: 'Main screens', permission: 'management_desk', actions: ['view'] },
      { id: 'ppc-dashboard', name: 'PPC Dashboard', group: 'Main screens', permission: 'ppc_dashboard', aliases: ['three-t-plan-dashboard'], actions: ['view'] },
      { id: 'production-plan-vs-allocation', name: 'Production Plan Vs Allocation', group: 'Main screens', permission: 'production_planning', actions: ['view', 'add', 'edit'] },
      { id: 'line-plan', name: 'Line Plan', group: 'Main screens', permission: 'production_planning', actions: ['view'] },
      { id: 'daily-actual-input-mis-report', name: 'Daily Actual Input & MIS', group: 'Main screens', permission: 'production_planning', actions: ['view', 'edit'] },
      { id: 'style-orders', name: 'Style Orders', group: 'Main screens', permission: 'style_orders', actions: ['view'] },
      { id: 'style-orders-v2', name: 'Style Orders V2', group: 'Main screens', permission: 'style_orders', actions: ['view'] },
      { id: 'marketing-capacity-plan', name: 'Capacity Planner', group: 'Main screens', permission: 'marketing_capacity', actions: ['view'] },
      { id: 'customers', name: 'Customers', group: 'Main screens', permission: 'customers', aliases: ['customer_management'], actions: ['view'] },
      { id: 'ta-tracking', name: 'T&A Tracker', group: 'Operational screens', permission: 'ta_templates', aliases: ['style-orders-milestones'], actions: ['view', 'edit'] },
      { id: 'factory-plan', name: 'Factory Plan', group: 'Main screens', permission: 'factory_plan', actions: ['view'] },
      { id: 'tools', name: 'Tools', group: 'Main screens', permission: 'tools', actions: ['view'] },
      { id: 'documentation-shipping', name: 'Documentation & Shipping', group: 'Main screens', permission: 'documentation_shipping', actions: ['view'] },
      { id: 'reports', name: 'Reports', group: 'Main screens', permission: 'reports', actions: ['view'] },
      { id: 'expenses', name: 'Expenses', group: 'Main screens', permission: 'expenses', actions: ['view'] },
      { id: 'masters', name: 'Masters', group: 'Main screens', permission: 'masters', aliases: ['factory_management'], actions: ['view'] },
      { id: 'settings', name: 'Settings', group: 'Main screens', permission: 'settings', actions: ['view'] },
      { id: 'user-management', name: 'User Management', group: 'Administration', permission: 'user_management', actions: ['view', 'add', 'edit', 'delete'] },
      { id: 'role-management', name: 'Roles & Permissions', group: 'Administration', permission: 'role_management', aliases: ['roles-permissions'], actions: ['view', 'add', 'edit', 'delete'] },
      { id: 'team-management', name: 'Teams', group: 'Administration', permission: 'team_management', actions: ['view', 'add', 'edit', 'delete'] },
      { id: 'audit-logs', name: 'Audit Logs', group: 'Administration', permission: 'audit_logs', actions: ['view'] },
      { id: 'report-wip', name: 'WIP Report', group: 'Report screens', permission: 'report_wip', actions: ['view'] },
      { id: 'line-wip-efficiency-hourly-report', name: 'Line WIP, Eff% & Hourly Tracking Report', group: 'Report screens', permission: 'reports', actions: ['view'] },
      { id: 'sewing-floor-tv-command', name: 'Live Sewing Floor TV Command', group: 'Report screens', permission: 'reports', actions: ['view'] },
      { id: 'report-stitch-plan', name: 'Consolidated Stitch Plan Report', group: 'Report screens', permission: 'report_stitch_plan', actions: ['view'] },
      { id: 'report-style-plan', name: 'Style Plan', group: 'Report screens', permission: 'report_style_plan', actions: ['view'] },
      { id: 'products', name: 'Products', group: 'Operational screens', permission: 'products', actions: ['view'] },
      { id: 'components', name: 'Components', group: 'Operational screens', permission: 'components', actions: ['view'] },
      { id: 'customer-profile', name: 'Customer Profile', group: 'Operational screens', permission: 'customer_profile', actions: ['view'] },
      { id: 'style-types', name: 'Style Types', group: 'Operational screens', permission: 'style_types', actions: ['view'] },
      { id: 'prod-plan', name: 'Production Planning', group: 'Operational screens', permission: 'production_planning', actions: ['view'] },
      { id: 'direct-cost-categories', name: 'Direct Cost Categories', group: 'Operational screens', permission: 'direct_cost_categories', actions: ['view'] },
      { id: 'master-costing', name: 'Costing Master', group: 'Master tabs', permission: 'master_costing', actions: ['view'] },
      { id: 'master-factory', name: 'Factory Master', group: 'Master tabs', permission: 'master_factory', actions: ['view'] },
      { id: 'master-manpower', name: 'Manpower Master', group: 'Master tabs', permission: 'master_manpower', actions: ['view'] },
      { id: 'master-machine', name: 'Machine Master', group: 'Master tabs', permission: 'master_machine', actions: ['view'] },
      { id: 'settings-company', name: 'Company Settings', group: 'Settings tabs', permission: 'settings_company', actions: ['view'] },
      { id: 'settings-user-profile', name: 'User Profile Settings', group: 'Settings tabs', permission: 'settings_user_profile', aliases: ['settings_user-profile'], actions: ['view'] },
      { id: 'settings-factories', name: 'Factory Settings', group: 'Settings tabs', permission: 'settings_factories', aliases: ['factories'], actions: ['view'] },
      { id: 'settings-email', name: 'Email Settings', group: 'Settings tabs', permission: 'settings_email', actions: ['view'] },
      { id: 'settings-integrations', name: 'Integrations', group: 'Settings tabs', permission: 'settings_integrations', actions: ['view'] },
      { id: 'settings-tv-display', name: 'TV Display', group: 'Settings tabs', permission: 'settings_tv_display', actions: ['view'] },
      { id: 'settings-attendance', name: 'Attendance Settings', group: 'Settings tabs', permission: 'settings_attendance', actions: ['view'] }
    ];

    window.hasScreenPermission = function(screenId) {
      const normalizedId = String(screenId || '').replace(/-section$/, '');
      const screen = window.permissionScreenCatalog.find(item =>
        item.id === normalizedId || (item.aliases || []).includes(normalizedId)
      );
      if (!screen) return false;

      const permissionsObject = window.currentUserPermissions || {};
      const hasNoPermissionState = Object.keys(permissionsObject).length === 0;
      if (screen.id === 'settings' && hasNoPermissionState) return true;

      if (screen.id === 'masters' && window.permissionScreenCatalog
        .filter(item => item.group === 'Master tabs')
        .some(item => window.hasPermission(item.permission))) {
        return true;
      }
      if (screen.id === 'settings' && window.permissionScreenCatalog
        .filter(item => item.group === 'Settings tabs')
        .some(item => window.hasPermission(item.permission))) {
        return true;
      }
      if (screen.id === 'reports' && window.permissionScreenCatalog
        .filter(item => item.group === 'Report screens')
        .some(item => window.hasPermission(item.permission))) {
        return true;
      }
      return [screen.permission, ...(screen.aliases || [])]
        .some(permission => window.hasPermission(permission));
    };

    window.currentUserPermissions = {};
    window.currentUserRole = null;
    window.currentUserCompanyId = null;
    window.permissionsLoaded = false;
  