(function() {
  const pageSize = 500;

  async function loadRows(createQuery, tableName) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await createQuery().range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load ${tableName}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  async function loadCompanyTable(client, companyId, tableName) {
    return loadRows(
      () => client.from(tableName)
          .select('*')
          .eq('company_id', companyId)
          .order('created_at', { ascending: false }),
      tableName
    );
  }

  async function loadInvoices(client, companyId) {
    const invoices = await loadCompanyTable(client, companyId, 'invoices');
    const itemsByInvoice = new Map(invoices.map(invoice => [String(invoice.id), []]));
    const invoiceIds = invoices.map(invoice => invoice.id);
    for (let offset = 0; offset < invoiceIds.length; offset += 100) {
      const ids = invoiceIds.slice(offset, offset + 100);
      const items = await loadRows(
        () => client.from('invoice_items')
            .select('*')
            .in('invoice_id', ids),
        'invoice items'
      );
      items.forEach(item => itemsByInvoice.get(String(item.invoice_id))?.push(item));
    }
    return invoices.map(invoice => ({
      ...invoice,
      invoice_items: itemsByInvoice.get(String(invoice.id)) || []
    }));
  }

  async function saveCapacityTargets(records) {
    if (!window.tenantContext?.getCompanyId || !window.tenantContext?.getSelectedUnitId) {
      throw new Error('Company and manufacturing-unit information is unavailable. Please sign in again and select one unit.');
    }
    const companyId = window.tenantContext.getCompanyId();
    const unitId = window.tenantContext.getSelectedUnitId();
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    if (!Array.isArray(records) || !records.length) return [];

    const saved = [];
    for (const [index, record] of records.entries()) {
      const payload = {
        company_id: companyId,
        unit_id: unitId,
        customer_id: record.customerId,
        department_id: record.departmentId || null,
        target_month: record.targetMonth,
        offered_quantity: record.offeredQuantity,
        last_change_reason: record.changeReason,
        updated_at: new Date().toISOString()
      };
      const query = record.id
        ? client.from('marketing_capacity_targets')
            .update(payload)
            .eq('company_id', companyId)
            .eq('id', record.id)
        : client.from('marketing_capacity_targets')
            .insert(payload);
      const { data, error } = await query.select('*').single();
      if (error) {
        const progress = saved.length
          ? `${saved.length} target(s) were saved before this error. Refresh to see the saved values. `
          : '';
        const saveError = new Error(`${progress}Could not save ${record.targetMonth} capacity target: ${error.message}`);
        saveError.savedRecords = saved;
        throw saveError;
      }
      if (!data) {
        const saveError = new Error(`Capacity target save returned no record for ${record.targetMonth}.`);
        saveError.savedRecords = saved;
        throw saveError;
      }
      saved.push(data);
    }
    return saved;
  }

  async function loadCompanyRowsByDate(client, companyId, tableName, dateColumn) {
    return loadRows(
      () => client.from(tableName)
          .select('*')
          .eq('company_id', companyId)
          .order(dateColumn, { ascending: false }),
      tableName
    );
  }

  async function loadCapacityTargetAudit() {
    if (!window.tenantContext?.getCompanyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    const [baselines, changes] = await Promise.all([
      loadCompanyRowsByDate(client, companyId, 'marketing_capacity_target_baselines', 'baseline_at'),
      loadCompanyRowsByDate(client, companyId, 'marketing_capacity_target_changes', 'changed_at')
    ]);
    return { baselines, changes };
  }

  async function loadSeasons(client, companyId) {
    const seasons = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await client
        .from('seasons')
        .select('id, name, year, is_active')
        .eq('company_id', companyId)
        .order('year', { ascending: false })
        .order('name', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load seasons: ${error.message}`);
      seasons.push(...(data || []));
      if (!data || data.length < pageSize) return seasons;
    }
  }

  async function loadBusinessDistribution() {
    if (!window.tenantContext?.getCompanyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    const [customers, invoices] = await Promise.all([
      loadCompanyTable(client, companyId, 'customers'),
      loadInvoices(client, companyId)
    ]);
    return { customers, invoices };
  }

  async function load() {
    if (!window.tenantContext?.getCompanyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    if (!window.ppcDashboardApi?.load) {
      throw new Error('Production planning data is unavailable. Refresh the application and retry.');
    }

    const [planning, seasons] = await Promise.all([
      window.ppcDashboardApi.load(),
      loadSeasons(client, companyId)
    ]);
    const [customersResult, departmentsResult, targetsResult, baselinesResult, changesResult, invoicesResult] = await Promise.allSettled([
      loadCompanyTable(client, companyId, 'customers'),
      loadCompanyTable(client, companyId, 'customer_departments'),
      loadCompanyTable(client, companyId, 'marketing_capacity_targets'),
      loadCompanyRowsByDate(client, companyId, 'marketing_capacity_target_baselines', 'baseline_at'),
      loadCompanyRowsByDate(client, companyId, 'marketing_capacity_target_changes', 'changed_at'),
      loadInvoices(client, companyId)
    ]);
    const warnings = [...(planning.warnings || [])];
    const optionalData = {};
    [
      ['customers', customersResult],
      ['customer_departments', departmentsResult],
      ['marketing_capacity_targets', targetsResult],
      ['marketing_capacity_target_baselines', baselinesResult],
      ['marketing_capacity_target_changes', changesResult],
      ['invoices', invoicesResult]
    ].forEach(([name, result]) => {
      if (result.status === 'fulfilled') {
        optionalData[name] = result.value;
      } else {
        optionalData[name] = null;
        warnings.push(result.reason instanceof Error
          ? result.reason.message
          : `Could not load ${name}.`);
      }
    });
    const purchaseOrders = window.productionPlanningApi?.listFactoryAllocationPurchaseOrders
      ? await window.productionPlanningApi.listFactoryAllocationPurchaseOrders(planning.style_orders || [])
      : [];
    return { ...planning, ...optionalData, warnings, seasons, purchaseOrders };
  }

  window.threeTPlanDashboardApi = { load, saveCapacityTargets, loadCapacityTargetAudit, loadBusinessDistribution };
})();
