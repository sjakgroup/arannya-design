(function() {
  const pageSize = 500;

  async function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    try {
      const companyId = window.tenantContext.getCompanyId();
      if (companyId) return companyId;
    } catch (error) {
      if (!window.tenantContext.setProfile) throw error;
    }

    const client = await getClient();
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError) throw new Error(`Could not verify the signed-in user: ${authError.message}`);
    if (!authData?.user?.id) throw new Error('Your session is not authenticated. Please sign in again.');
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, company_id')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (profileError) throw new Error(`Could not load company information: ${profileError.message}`);
    if (!profile?.company_id) throw new Error('Your account is not linked to a company. Please sign in again or contact your administrator.');
    window.tenantContext.setProfile(profile);
    return window.tenantContext.getCompanyId();
  }

  async function getClient() {
    const client = typeof window.ensureSupabaseClient === 'function'
      ? await window.ensureSupabaseClient()
      : window.supabaseClient;
    if (!client) throw new Error('Database connection is unavailable.');
    if (typeof client.from !== 'function') throw new Error('Database client is not initialized. Refresh the application and retry.');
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

  function companyRows(client, companyId, tableName, selectColumns, orderColumn) {
    return loadRows(
      client.from(tableName)
        .select(selectColumns)
        .eq('company_id', companyId)
        .order(orderColumn, { ascending: true })
        .order('id', { ascending: true }),
      tableName
    );
  }

  async function load() {
    const companyId = await getCompanyId();
    const client = await getClient();
    const [customers, buyerDepartments, departments, profiles, milestones, approvalTasks, assignments] =
      await Promise.all([
        companyRows(client, companyId, 'customers', '*', 'name'),
        companyRows(client, companyId, 'customer_departments', '*', 'name'),
        companyRows(client, companyId, 'departments', '*', 'name'),
        companyRows(client, companyId, 'profiles', 'id, full_name, email, department, is_active', 'full_name'),
        companyRows(client, companyId, 'milestone_definitions', 'id, name, category, responsible_department_id, is_active, display_order', 'display_order'),
        companyRows(client, companyId, 'task_allocation_tasks', 'id, name, section, display_order, is_active', 'display_order'),
        companyRows(client, companyId, 'task_allocation_assignments', '*', 'task_type')
      ]);
    return { customers, buyerDepartments, departments, profiles, milestones, approvalTasks, assignments };
  }

  async function saveAssignment(assignment) {
    const companyId = await getCompanyId();
    const client = await getClient();
    if (!assignment.task_type || !assignment.task_id || !assignment.customer_id || !assignment.department_id) {
      throw new Error('Task, buyer, and buyer department are required.');
    }
    const payload = {
      company_id: companyId,
      task_type: assignment.task_type,
      task_id: assignment.task_id,
      customer_id: assignment.customer_id,
      department_id: assignment.department_id,
      responsible_department_id: assignment.responsible_department_id || null,
      assignee_user_id: assignment.assignee_user_id || null,
      assignee_name: assignment.assignee_name || ''
    };
    const { error } = await client.from('task_allocation_assignments')
      .upsert(payload, {
        onConflict: 'company_id,task_type,task_id,customer_id,department_id'
      });
    if (error) throw new Error(`Could not save task assignment: ${error.message}`);
  }

  async function clearAssignment(assignment) {
    const companyId = await getCompanyId();
    const client = await getClient();
    const { error } = await client.from('task_allocation_assignments')
      .delete()
      .eq('company_id', companyId)
      .eq('task_type', assignment.task_type)
      .eq('task_id', assignment.task_id)
      .eq('customer_id', assignment.customer_id)
      .eq('department_id', assignment.department_id);
    if (error) throw new Error(`Could not clear task assignment: ${error.message}`);
  }

  async function createMilestoneTask(input) {
    const companyId = await getCompanyId();
    const client = await getClient();
    const name = String(input?.name || '').trim();
    const category = String(input?.category || '').trim();
    const offsetDays = Math.max(0, Math.min(120, Math.trunc(Number(input?.default_offset_days) || 0)));
    const displayOrder = Math.max(0, Math.trunc(Number(input?.display_order) || 0));
    if (!name) throw new Error('Enter a task name.');
    if (!category) throw new Error('Enter a stage / group for the task.');
    const { data, error } = await client.from('milestone_definitions').insert({
      company_id: companyId,
      name,
      category,
      department_name: '',
      description: '',
      linked_style_date: 'None',
      responsible_department_id: null,
      assigned_person_only: false,
      date_calculation_reference: '',
      required_by_default: true,
      default_for_new_card: false,
      default_offset_days: offsetDays,
      default_direction: 'before',
      default_reference_date: 'PCD Date',
      display_order: displayOrder,
      is_active: true,
      is_system: false
    }).select('*').single();
    if (error) throw new Error(`Could not create task: ${error.message}`);
    if (!data?.id) throw new Error('The created task did not return an ID.');
    return data;
  }

  window.taskAllocationData = { load, saveAssignment, clearAssignment, createMilestoneTask };
})();
