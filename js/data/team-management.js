(function () {
  const pageSize = 500;

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    return companyId;
  }

  async function getClient() {
    if (typeof window.ensureSupabaseClient !== 'function') {
      throw new Error('Database connection is unavailable.');
    }
    const client = await window.ensureSupabaseClient();
    if (!client || typeof client.from !== 'function') {
      throw new Error('Database connection is unavailable. Refresh and retry.');
    }
    return client;
  }

  async function loadRows(query, label) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw new Error(`${label} could not be loaded: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  function companyQuery(client, companyId, table, columns, orderColumn) {
    return loadRows(
      client.from(table)
        .select(columns)
        .eq('company_id', companyId)
        .order(orderColumn, { ascending: true })
        .order('id', { ascending: true }),
      table
    );
  }

  async function loadWorkspace() {
    const companyId = getCompanyId();
    const client = await getClient();
    const [
      teams,
      members,
      teamDepartments,
      profiles,
      roles,
      customers,
      departments,
      styleOrders
    ] = await Promise.all([
      companyQuery(client, companyId, 'team_groups', 'id, company_id, name, description, is_active, created_at', 'name'),
      companyQuery(client, companyId, 'team_group_members', 'id, team_group_id, user_id, is_lead', 'team_group_id'),
      companyQuery(client, companyId, 'team_group_departments', 'id, team_group_id, customer_id, department_id', 'team_group_id'),
      companyQuery(client, companyId, 'profiles', 'id, company_id, full_name, email, is_active', 'full_name'),
      companyQuery(client, companyId, 'system_roles', 'id, name, key', 'name'),
      companyQuery(client, companyId, 'customers', 'id, name, is_active', 'name'),
      companyQuery(client, companyId, 'customer_departments', 'id, customer_id, name, code, is_active', 'name'),
      companyQuery(
        client,
        companyId,
        'style_orders',
        'id, style_number, style_name, customer_id, customer, department_id, department, order_quantity, fob_date, order_stage',
        'style_number'
      )
    ]);

    return { teams, members, teamDepartments, profiles, roles, customers, departments, styleOrders };
  }

  async function loadStyleOrderTeamFilters() {
    const companyId = getCompanyId();
    const client = await getClient();
    const [teams, teamDepartments, buyerDepartments] = await Promise.all([
      companyQuery(client, companyId, 'team_groups', 'id, company_id, name, is_active', 'name'),
      companyQuery(client, companyId, 'team_group_departments', 'id, team_group_id, customer_id, department_id', 'team_group_id'),
      companyQuery(client, companyId, 'customer_departments', 'id, customer_id, name', 'name')
    ]);
    const activeTeamIds = new Set(teams
      .filter(team => team.is_active !== false)
      .map(team => team.id));
    const assignedDepartments = teamDepartments.filter(item => activeTeamIds.has(item.team_group_id));
    return {
      teams: teams.filter(team => activeTeamIds.has(team.id)),
      teamDepartments: assignedDepartments,
      buyerDepartments
    };
  }

  function resolveStyleOrderTeamId(styleOrder, filterData) {
    const customerId = styleOrder?.customer_id;
    if (!customerId) return '';
    let departmentId = styleOrder.department_id;
    if (!departmentId) {
      const departmentName = String(styleOrder.department || '').trim().toLowerCase();
      if (!departmentName) return '';
      const matches = (filterData?.buyerDepartments || []).filter(department =>
        department.customer_id === customerId
        && String(department.name || '').trim().toLowerCase() === departmentName
      );
      if (matches.length !== 1) return '';
      departmentId = matches[0].id;
    }
    return (filterData?.teamDepartments || []).find(item =>
      item.customer_id === customerId && item.department_id === departmentId
    )?.team_group_id || '';
  }

  async function createTeam(input) {
    const companyId = getCompanyId();
    const client = await getClient();
    const name = String(input.name || '').trim();
    const description = String(input.description || '').trim();
    if (!name) throw new Error('Enter a team group name.');
    if (name.length > 120) throw new Error('Team group names must be 120 characters or fewer.');
    if (description.length > 500) throw new Error('Descriptions must be 500 characters or fewer.');

    const { data, error } = await client.rpc('create_team_group', {
      p_name: name,
      p_description: description,
      p_is_active: input.is_active !== false,
      p_lead_user_id: input.leadUserId || null
    });
    if (error) throw new Error(`Team group could not be created: ${error.message}`);
    if (typeof data !== 'string' || !data) {
      throw new Error('The saved team group did not return an ID.');
    }
    return { id: data, company_id: companyId };
  }

  async function updateTeamStatus(teamId, isActive) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('team_groups')
      .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', teamId)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Team group status could not be updated: ${error.message}`);
    if (!data?.id) throw new Error('No matching team group was updated. Refresh and retry.');
  }

  async function addMember(teamGroupId, userId) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('team_group_members')
      .insert({ company_id: companyId, team_group_id: teamGroupId, user_id: userId })
      .select('id')
      .single();
    if (error) throw new Error(`Member could not be added: ${error.message}`);
    if (!data?.id) throw new Error('The added member was not confirmed by the database.');
  }

  async function setLead(memberId) {
    const client = await getClient();
    const { error } = await client.rpc('set_team_group_lead', { p_member_id: memberId });
    if (error) throw new Error(`Team lead could not be changed: ${error.message}`);
  }

  async function removeMember(teamGroupId, userId) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('team_group_members')
      .delete()
      .eq('company_id', companyId)
      .eq('team_group_id', teamGroupId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Member could not be removed: ${error.message}`);
    if (!data?.id) throw new Error('No matching team member was removed. Refresh and retry.');
  }

  async function assignDepartments(teamGroupId, departments) {
    if (!departments.length) throw new Error('Select at least one buyer department.');
    const companyId = getCompanyId();
    const client = await getClient();
    const rows = departments.map(department => ({
      company_id: companyId,
      team_group_id: teamGroupId,
      customer_id: department.customer_id,
      department_id: department.id
    }));
    const { data, error } = await client.from('team_group_departments')
      .insert(rows)
      .select('id');
    if (error) throw new Error(`Buyer departments could not be assigned: ${error.message}`);
    if (!data || data.length !== rows.length) {
      throw new Error('Not all selected buyer departments were assigned. Refresh and check the team.');
    }
  }

  async function removeDepartment(teamGroupId, departmentId) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('team_group_departments')
      .delete()
      .eq('company_id', companyId)
      .eq('team_group_id', teamGroupId)
      .eq('department_id', departmentId)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Buyer department could not be removed: ${error.message}`);
    if (!data?.id) throw new Error('No matching buyer department was removed. Refresh and retry.');
  }

  window.teamManagementData = {
    loadWorkspace,
    loadStyleOrderTeamFilters,
    resolveStyleOrderTeamId,
    createTeam,
    updateTeamStatus,
    addMember,
    setLead,
    removeMember,
    assignDepartments,
    removeDepartment
  };
})();
