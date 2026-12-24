(function() {
  const pageSize = 500;
  const profileBatchSize = 200;
  const assignmentIdFields = [
    'merchandiser_id',
    'assigned_merchandiser_id',
    'assigned_to_user_id',
    'assigned_user_id',
    'account_manager_id',
    'salesperson_id',
    'owner_id',
    'created_by'
  ];
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const assignmentFields = assignmentIdFields.concat([
    'merchandiser_name',
    'assigned_merchandiser_name',
    'assigned_to_name',
    'account_manager_name',
    'merchandiser',
    'assigned_merchandiser',
    'assigned_to',
    'salesperson',
    'owner'
  ]);

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    return companyId;
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  async function loadRows(query, tableName) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load ${tableName}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  async function loadProfiles(client, companyId, profileIds) {
    const uniqueIds = [...new Set(profileIds.filter(Boolean))];
    const profiles = [];
    for (let index = 0; index < uniqueIds.length; index += profileBatchSize) {
      const ids = uniqueIds.slice(index, index + profileBatchSize);
      const batch = await loadRows(
        client.from('profiles')
          .select('id, full_name, email')
          .eq('company_id', companyId)
          .in('id', ids),
        'assigned merchandiser profiles'
      );
      profiles.push(...batch);
    }
    return profiles;
  }

  async function loadMarketingPlanData(client, companyId) {
    const [departmentsResult, targetsResult, teamsResult, teamDepartmentsResult] = await Promise.allSettled([
      loadRows(
        client.from('customer_departments')
          .select('id, customer_id, name, is_active, monthly_capacity')
          .eq('company_id', companyId)
          .order('id', { ascending: true }),
        'Marketing Plan departments'
      ),
      loadRows(
        client.from('marketing_capacity_targets')
          .select('customer_id, department_id, target_month, offered_quantity')
          .eq('company_id', companyId)
          .order('target_month', { ascending: true }),
        'Marketing Plan offered capacity'
      ),
      loadRows(
        client.from('team_groups')
          .select('id, name, is_active')
          .eq('company_id', companyId)
          .order('name', { ascending: true }),
        'Marketing Plan teams'
      ),
      loadRows(
        client.from('team_group_departments')
          .select('team_group_id, customer_id, department_id')
          .eq('company_id', companyId)
          .order('customer_id', { ascending: true }),
        'Marketing Plan team assignments'
      )
    ]);
    const results = [departmentsResult, targetsResult, teamsResult, teamDepartmentsResult];
    const errors = results
      .filter(result => result.status === 'rejected')
      .map(result => result.reason instanceof Error ? result.reason.message : 'Marketing Plan capacity data could not be loaded.');
    return {
      departments: departmentsResult.status === 'fulfilled' ? departmentsResult.value : [],
      targets: targetsResult.status === 'fulfilled' ? targetsResult.value : [],
      teams: teamsResult.status === 'fulfilled' ? teamsResult.value : [],
      teamDepartments: teamDepartmentsResult.status === 'fulfilled' ? teamDepartmentsResult.value : [],
      error: errors.join(' ')
    };
  }

  async function loadTATrackingData() {
    if (!window.taTrackingData || typeof window.taTrackingData.loadWorkbench !== 'function') {
      return { data: null, error: 'T&A tracking data is unavailable. Refresh the application and retry.' };
    }
    try {
      return {
        data: await window.taTrackingData.loadWorkbench({ seedMilestones: false }),
        error: ''
      };
    } catch (error) {
      return {
        data: null,
        error: error instanceof Error ? error.message : 'T&A overdue tasks could not be loaded.'
      };
    }
  }

  async function listForHome() {
    const companyId = getCompanyId();
    const client = await getClient();
    if (!window.customersData || typeof window.customersData.list !== 'function') {
      throw new Error('Customer team data is unavailable. Refresh the application and retry.');
    }
    const [orders, purchaseOrders, customers, marketingPlan, taTracking] = await Promise.all([
      loadRows(
        client.from('style_orders')
          .select('*')
          .eq('company_id', companyId)
          .order('id', { ascending: true }),
        'style orders'
      ),
      loadRows(
        client.from('purchase_orders')
          .select('id, style_order_id, po_number, total_quantity, fob_date, ex_factory_date, transport_mode')
          .eq('company_id', companyId)
          .order('id', { ascending: true }),
        'purchase orders'
      ),
      window.customersData.list(),
      loadMarketingPlanData(client, companyId),
      loadTATrackingData()
    ]);
    const profileIds = orders.flatMap(order =>
      assignmentFields.map(field => order[field]).filter(value =>
        typeof value === 'string' && uuidPattern.test(value.trim())
      )
    );
    const profiles = await loadProfiles(client, companyId, profileIds);
    return { orders, purchaseOrders, profiles, customers, marketingPlan, taTracking };
  }

  window.homePerformanceData = { listForHome };
})();
