(function () {
  const pageSize = 500;

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    return companyId;
  }

  async function getClient() {
    if (typeof window.ensureSupabaseClient !== 'function') {
      throw new Error('Database connection is unavailable.');
    }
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

  function companyRows(client, companyId, tableName, columns, orderColumn, styleOrderId) {
    let query = client.from(tableName)
      .select(columns)
      .eq('company_id', companyId);
    if (styleOrderId) query = query.eq('style_order_id', styleOrderId);
    return loadRows(
      query
        .order(orderColumn, { ascending: true })
        .order('id', { ascending: true }),
      tableName
    );
  }

  async function load(styleOrderId) {
    if (!styleOrderId) throw new Error('Open a style order before loading its milestones.');
    if (!window.milestonesApi || typeof window.milestonesApi.load !== 'function') {
      throw new Error('Milestone setup is unavailable. Refresh the application and retry.');
    }
    const companyId = getCompanyId();
    const client = await getClient();
    const ordersQuery = client.from('style_orders')
      .select('id, style_number, style_name, customer_id, customer, department_id, department, style_type, order_stage, est_pcd_date, fob_date, order_confirmation_date, product_category, color, season')
      .eq('company_id', companyId)
      .eq('id', styleOrderId)
      .order('id', { ascending: true });
    const [orders, milestoneData, statuses, events, profiles] = await Promise.all([
      loadRows(ordersQuery, 'confirmed style order'),
      window.milestonesApi.load(),
      companyRows(client, companyId, 'style_milestone_states', 'style_order_id, milestone_definition_id, status, target_date_override, completed_on, assignee_user_id, updated_by, updated_at', 'style_order_id', styleOrderId),
      companyRows(client, companyId, 'style_milestone_events', 'style_order_id, milestone_definition_id, status, target_date, completed_on, assignee_user_id, comment, created_by, created_at', 'created_at', styleOrderId),
      companyRows(client, companyId, 'profiles', 'id, full_name, email', 'full_name')
    ]);
    let assignments = [];
    let assignmentError = '';
    try {
      assignments = await companyRows(
        client,
        companyId,
        'task_allocation_assignments',
        'task_type, task_id, customer_id, department_id, responsible_department_id, assignee_user_id, assignee_name',
        'task_type'
      );
    } catch (error) {
      assignmentError = error instanceof Error ? error.message : 'Task Allocation assignments could not be loaded.';
    }

    return {
      orders,
      buyers: milestoneData.buyers,
      buyerDepartments: milestoneData.buyerDepartments,
      departments: milestoneData.departments,
      styleTypes: milestoneData.styleTypes,
      cards: milestoneData.cards,
      statuses,
      events,
      profiles,
      assignments,
      assignmentError
    };
  }

  async function listStyleOrders() {
    const companyId = getCompanyId();
    const client = await getClient();
    return loadRows(
      client.from('style_orders')
        .select('id, style_number, style_name, customer_id, customer, department_id, department, style_type, order_stage, est_pcd_date, fob_date, order_confirmation_date, product_category, color, season')
        .eq('company_id', companyId)
        .order('style_number', { ascending: true })
        .order('id', { ascending: true }),
      'style orders'
    );
  }

  async function loadWorkbench(options) {
    if (!window.milestonesApi || typeof window.milestonesApi.load !== 'function') {
      throw new Error('Milestone setup is unavailable. Refresh the application and retry.');
    }
    const companyId = getCompanyId();
    const client = await getClient();
    const [orders, milestoneData, statuses, events, profiles] = await Promise.all([
      loadRows(
        client.from('style_orders')
          .select('id, style_number, style_name, customer_id, customer, department_id, department, style_type, order_stage, est_pcd_date, fob_date, order_confirmation_date, product_category, color, season')
          .eq('company_id', companyId)
          .order('style_number', { ascending: true })
          .order('id', { ascending: true }),
        'style orders'
      ),
      window.milestonesApi.load({ seedDefaults: options?.seedMilestones !== false }),
      companyRows(
        client,
        companyId,
        'style_milestone_states',
        'style_order_id, milestone_definition_id, status, target_date_override, completed_on, assignee_user_id, updated_by, updated_at',
        'style_order_id'
      ),
      companyRows(
        client,
        companyId,
        'style_milestone_events',
        'style_order_id, milestone_definition_id, status, target_date, completed_on, assignee_user_id, comment, created_by, created_at',
        'created_at'
      ),
      companyRows(client, companyId, 'profiles', 'id, full_name, email', 'full_name')
    ]);
    let assignments = [];
    let assignmentError = '';
    try {
      assignments = await companyRows(
        client,
        companyId,
        'task_allocation_assignments',
        'task_type, task_id, customer_id, department_id, responsible_department_id, assignee_user_id, assignee_name',
        'task_type'
      );
    } catch (error) {
      assignmentError = error instanceof Error ? error.message : 'Task Allocation assignments could not be loaded.';
    }

    let teamOrderFilters = { teams: [], teamDepartments: [], buyerDepartments: [] };
    let teamFilterError = '';
    try {
      if (typeof window.teamManagementData?.loadStyleOrderTeamFilters !== 'function') {
        throw new Error('Team filter data service is unavailable. Refresh the application and retry.');
      }
      teamOrderFilters = await window.teamManagementData.loadStyleOrderTeamFilters();
    } catch (error) {
      teamFilterError = error instanceof Error ? error.message : 'Style Order teams could not be loaded.';
    }

    return {
      ...milestoneData,
      ...teamOrderFilters,
      orders,
      statuses,
      events,
      profiles,
      assignments,
      assignmentError,
      teamFilterError
    };
  }

  async function save(input) {
    const companyId = getCompanyId();
    const client = await getClient();
    const comment = String(input.comment || '').trim();
    if (!input.style_order_id || !input.milestone_definition_id) {
      throw new Error('Select a style and milestone before saving.');
    }
    if (!['pending', 'in_progress', 'completed', 'blocked', 'not_applicable'].includes(input.status)) {
      throw new Error('Choose a valid milestone status.');
    }
    if (input.status === 'completed' && !input.completed_on) {
      throw new Error('Enter the completion date before marking this milestone completed.');
    }
    if (comment.length > 2000) throw new Error('Comments must be 2,000 characters or fewer.');

    const { error } = await client.rpc('save_style_milestone_activity', {
      p_company_id: companyId,
      p_unit_id: null,
      p_style_order_id: input.style_order_id,
      p_milestone_definition_id: input.milestone_definition_id,
      p_status: input.status,
      p_target_date: input.target_date || null,
      p_target_date_override: input.target_date_override || null,
      p_completed_on: input.completed_on || null,
      p_assignee_user_id: input.assignee_user_id || null,
      p_comment: comment
    });
    if (error) throw new Error(`Could not save milestone update: ${error.message}`);
  }

  window.taTrackingData = { load, listStyleOrders, loadWorkbench, save };
})();
