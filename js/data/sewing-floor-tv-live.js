(function() {
  function getTenantScope() {
    const tenantContext = window.tenantContext;
    if (typeof tenantContext?.getCompanyId !== 'function' ||
        typeof tenantContext?.getSelectedUnitId !== 'function') {
      throw new Error('Company and manufacturing-unit context are unavailable. Please sign in again.');
    }
    const companyId = tenantContext.getCompanyId();
    const unitId = tenantContext.getSelectedUnitId();
    if (!companyId || !unitId) {
      throw new Error('Select a manufacturing unit before subscribing to live floor data.');
    }
    return { companyId: String(companyId), unitId: String(unitId) };
  }

  async function subscribe(onUpdate, onStatus) {
    if (typeof onUpdate !== 'function') {
      throw new Error('A live floor data update handler is required.');
    }
    const scope = getTenantScope();
    const client = await window.ensureSupabaseClient();
    if (!client?.channel || typeof client.removeChannel !== 'function') {
      throw new Error('Live database subscriptions are unavailable in this client.');
    }

    const channel = client.channel(`sewing-floor-tv:${scope.companyId}:${scope.unitId}`);
    ['daily_production_actuals', 'factory_allocations', 'production_plans'].forEach(table => {
      channel.on('postgres_changes', {
        event: '*',
        schema: 'public',
        table,
        filter: `company_id=eq.${scope.companyId}`
      }, payload => onUpdate({
        table: payload.table,
        event: payload.eventType
      }));
    });

    channel.subscribe((status, error) => {
      if (typeof onStatus === 'function') onStatus(status, error);
    });

    let closed = false;
    return async function unsubscribe() {
      if (closed) return;
      closed = true;
      const result = await client.removeChannel(channel);
      if (result === 'error') {
        throw new Error('The live floor data subscription could not be closed cleanly.');
      }
    };
  }

  window.sewingFloorTvLiveApi = { subscribe };
})();
