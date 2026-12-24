(function () {
  const pageSize = 1000;

  async function getContext() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    const client = await window.ensureSupabaseClient();
    return { companyId, client };
  }

  async function list({ activeOnly = false } = {}) {
    const { companyId, client } = await getContext();
    const groups = [];
    let from = 0;

    while (true) {
      let query = client
        .from('size_groups')
        .select('id, name, sizes, is_active, created_at')
        .eq('company_id', companyId)
        .order('name', { ascending: true })
        .range(from, from + pageSize - 1);

      if (activeOnly) query = query.eq('is_active', true);

      const { data, error } = await query;
      if (error) throw new Error(`Could not load size groups: ${error.message}`);
      groups.push(...(data || []));
      if (!data || data.length < pageSize) return groups;
      from += pageSize;
    }
  }

  async function create(name, sizes) {
    const { companyId, client } = await getContext();
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Could not verify your signed-in user: ${userError.message}`);
    if (!user) throw new Error('Your session has expired. Sign in again before adding a Size Group.');

    const { data, error } = await client
      .from('size_groups')
      .insert({
        company_id: companyId,
        created_by: user.id,
        name,
        sizes,
        is_active: true
      })
      .select('id, name, sizes, is_active, created_at')
      .single();
    if (error) {
      const migrationRequired = error.code === '42703' || error.code === 'PGRST204';
      const policyBlocked = error.code === '42501';
      const detail = migrationRequired
        ? 'The Size Groups database schema is not ready. Run database/migrations/012_scope_size_groups_master.sql in the Supabase SQL Editor, then retry.'
        : policyBlocked
          ? 'Supabase blocked this insert. Run migration 012 in the Supabase SQL Editor to install the company-scoped Size Groups policies.'
          : `Could not create size group: ${error.message}`;
      throw new Error(detail);
    }
    return data;
  }

  async function update(id, name, sizes) {
    const { companyId, client } = await getContext();
    const { data, error } = await client
      .from('size_groups')
      .update({ name, sizes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId)
      .select('id, name, sizes, is_active, created_at')
      .single();
    if (error) throw new Error(`Could not update size group: ${error.message}`);
    return data;
  }

  async function setActive(id, isActive) {
    const { companyId, client } = await getContext();
    const { error } = await client
      .from('size_groups')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('company_id', companyId);
    if (error) throw new Error(`Could not update size group status: ${error.message}`);
  }

  window.sizeGroupsApi = { list, create, update, setActive };
})();
