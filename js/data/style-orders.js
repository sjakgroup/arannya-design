(function () {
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

  async function getById(styleOrderId) {
    if (!styleOrderId) throw new Error('The selected style order is unavailable.');
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('style_orders')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', styleOrderId)
      .range(0, 0);
    if (error) throw new Error(`Style order could not be loaded: ${error.message}`);
    return data?.[0] || null;
  }

  async function create(styleOrder) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Your sign-in could not be verified: ${userError.message}`);
    if (!user) throw new Error('You are not signed in. Sign in again to save this style order.');

    const { data, error } = await client.from('style_orders')
      .insert([{
        ...styleOrder,
        style_image: null,
        status: 'active',
        priority: 'normal',
        created_by: user.id,
        company_id: companyId
      }])
      .select('id')
      .range(0, 0);
    if (error) throw new Error(`Style order could not be created: ${error.message}`);
    if (!data?.[0]?.id) throw new Error('The saved style order did not return an ID.');
    return data[0];
  }

  async function update(styleOrderId, changes) {
    if (!styleOrderId) throw new Error('The selected style order is unavailable.');
    const companyId = getCompanyId();
    const client = await getClient();
    const safeChanges = { ...changes };
    delete safeChanges.id;
    delete safeChanges.company_id;
    delete safeChanges.created_by;

    const { data, error } = await client.from('style_orders')
      .update(safeChanges)
      .eq('company_id', companyId)
      .eq('id', styleOrderId)
      .select('id')
      .range(0, 0);
    if (error) throw new Error(`Style order could not be updated: ${error.message}`);
    if (!data?.[0]?.id || data[0].id !== styleOrderId) {
      throw new Error('The selected style order was not updated. Refresh and try again.');
    }
    return data[0];
  }

  window.styleOrdersData = { getById, create, update };
})();
