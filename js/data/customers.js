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
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  async function list() {
    const companyId = getCompanyId();
    const client = await getClient();
    const customers = [];

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('customers')
        .select('*')
        .eq('company_id', companyId)
        .order('name', { ascending: true })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Customers could not be loaded: ${error.message}`);
      customers.push(...(data || []));
      if (!data || data.length < pageSize) return customers;
    }
  }

  async function getById(customerId) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('customers')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', customerId)
      .range(0, 0);
    if (error) throw new Error(`Customer details could not be loaded: ${error.message}`);
    return data?.[0] || null;
  }

  async function create(customer) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('customers')
      .insert([{ ...customer, company_id: companyId }])
      .select('id')
      .single();
    if (error) throw new Error(`Customer could not be created: ${error.message}`);
    if (!data?.id) throw new Error('The saved customer did not return an ID.');
    return data;
  }

  async function update(customerId, changes) {
    const companyId = getCompanyId();
    const client = await getClient();
    const safeChanges = { ...changes };
    delete safeChanges.id;
    delete safeChanges.company_id;
    const { data, error } = await client.from('customers')
      .update(safeChanges)
      .eq('company_id', companyId)
      .eq('id', customerId)
      .select('id')
      .range(0, 0);
    if (error) throw new Error(`Customer could not be updated: ${error.message}`);
    if (!data?.[0]?.id) throw new Error('No matching customer was updated. Refresh and try again.');
    return data[0];
  }

  window.customersData = { list, getById, create, update };
})();
