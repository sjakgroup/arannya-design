/* Allocation audit trail data layer (Smart Line Planner).
 * Table: factory_allocation_events (migration 072). Append-only.
 */
(function() {
  const pageSize = 500;

  function getTenantScope() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    return {
      companyId: window.tenantContext.getCompanyId(),
      unitId: window.tenantContext.getSelectedUnitId?.() || null
    };
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  async function currentActor(client) {
    try {
      const { data } = await client.auth.getUser();
      const user = data?.user;
      if (!user) return { actorId: null, actorName: null };
      const meta = user.user_metadata || {};
      const name = [meta.full_name, meta.name, user.email].filter(Boolean).join(' ') || null;
      return { actorId: user.id, actorName: name };
    } catch (e) {
      return { actorId: null, actorName: null };
    }
  }

  const EVENT_FIELDS = [
    'factory_allocation_id', 'parent_allocation_id', 'style_order_id',
    'event_type', 'previous_unit_id', 'previous_factory_name',
    'previous_floor_name', 'previous_line_number',
    'previous_start_date', 'previous_end_date', 'previous_quantity',
    'new_unit_id', 'new_factory_name', 'new_floor_name', 'new_line_number',
    'new_start_date', 'new_end_date', 'new_quantity',
    'transferred_quantity', 'reason', 'meta'
  ];

  // Append one audit event. Best-effort by contract — callers should
  // .catch() so a logging failure never blocks a planning change.
  async function log(event) {
    if (!event || !event.event_type) return null;
    const scope = getTenantScope();
    const client = await getClient();
    const actor = await currentActor(client);
    const payload = { company_id: scope.companyId, unit_id: event.unit_id || scope.unitId || null };
    EVENT_FIELDS.forEach(field => {
      if (event[field] !== undefined) payload[field] = event[field];
    });
    payload.actor_id = actor.actorId;
    payload.actor_name = actor.actorName;
    const { data, error } = await client.from('factory_allocation_events')
      .insert(payload).select('id').single();
    if (error) {
      // Table may not exist until migration 072 is applied — fail soft.
      if (/factory_allocation_events/.test(error.message || '') && /does not exist|schema cache/i.test(error.message || '')) {
        return null;
      }
      throw new Error(`Could not write allocation audit event: ${error.message}`);
    }
    return data?.id || null;
  }

  // History for one allocation (newest first), paginated.
  async function listForAllocation(factoryAllocationId) {
    const scope = getTenantScope();
    const client = await getClient();
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('factory_allocation_events')
        .select('*')
        .eq('company_id', scope.companyId)
        .eq('factory_allocation_id', factoryAllocationId)
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) {
        if (/factory_allocation_events/.test(error.message || '') && /does not exist|schema cache/i.test(error.message || '')) return [];
        throw new Error(`Could not load allocation history: ${error.message}`);
      }
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  // History for one customer order across all its allocations.
  async function listForOrder(styleOrderId) {
    const scope = getTenantScope();
    const client = await getClient();
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client.from('factory_allocation_events')
        .select('*')
        .eq('company_id', scope.companyId)
        .eq('style_order_id', styleOrderId)
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (error) {
        if (/factory_allocation_events/.test(error.message || '') && /does not exist|schema cache/i.test(error.message || '')) return [];
        throw new Error(`Could not load order allocation history: ${error.message}`);
      }
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  window.allocationEventsApi = { log, listForAllocation, listForOrder };
})();
