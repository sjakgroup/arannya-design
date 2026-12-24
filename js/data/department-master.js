(function() {
  const pageSize = 500;
  const columns = 'id, company_id, name, code, description, is_active, created_at, updated_at';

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
    if (!client || typeof client.from !== 'function') {
      throw new Error('Database connection is unavailable. Refresh the application and retry.');
    }
    return client;
  }

  function normalize(input) {
    const name = String(input?.name || '').trim();
    const code = String(input?.code || '').trim().toUpperCase();
    const description = String(input?.description || '').trim();
    if (!name) throw new Error('Enter a department name.');
    if (!code) throw new Error('Enter a department code.');
    if (name.length > 100) throw new Error('Department name must be 100 characters or fewer.');
    if (code.length > 10) throw new Error('Department code must be 10 characters or fewer.');
    if (description.length > 500) throw new Error('Description must be 500 characters or fewer.');
    return { name, code, description: description || null };
  }

  async function list() {
    const companyId = getCompanyId();
    const client = await getClient();
    const departments = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('departments')
        .select(columns)
        .eq('company_id', companyId)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Departments could not be loaded: ${error.message}`);
      departments.push(...(data || []));
      if (!data || data.length < pageSize) return departments;
    }
  }

  async function create(input) {
    const companyId = getCompanyId();
    const client = await getClient();
    const values = normalize(input);
    const { data, error } = await client.from('departments')
      .insert({
        ...values,
        company_id: companyId,
        is_active: input.is_active !== false
      })
      .select(columns)
      .single();
    if (error) throw new Error(`Department could not be created: ${error.message}`);
    if (!data?.id) throw new Error('The saved department did not return an ID.');
    return data;
  }

  async function update(id, input) {
    if (!id) throw new Error('Select a department to update.');
    const companyId = getCompanyId();
    const client = await getClient();
    const values = normalize(input);
    const { data, error } = await client.from('departments')
      .update({ ...values, is_active: input.is_active !== false })
      .eq('company_id', companyId)
      .eq('id', id)
      .select(columns)
      .maybeSingle();
    if (error) throw new Error(`Department could not be updated: ${error.message}`);
    if (!data?.id) throw new Error('No matching department was updated. Refresh and try again.');
    return data;
  }

  window.departmentMasterData = { list, create, update };
})();
