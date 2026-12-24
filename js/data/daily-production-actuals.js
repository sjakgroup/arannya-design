(function() {
  const pageSize = 500;
  const batchSize = 100;
  const hourlySlots = 12;

  function getCompanyId() {
    if (typeof window.tenantContext?.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    return window.tenantContext.getCompanyId();
  }

  function getTenantScope() {
    const companyId = getCompanyId();
    if (!companyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    if (typeof window.tenantContext?.getSelectedUnitId !== 'function') {
      throw new Error('Manufacturing unit selection is unavailable. Refresh the application and try again.');
    }
    const unitId = window.tenantContext.getSelectedUnitId();
    if (!unitId) {
      throw new Error('Select one manufacturing unit before loading or saving daily actuals.');
    }
    return { companyId, unitId };
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  async function loadRows(query, label) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) {
        const migrationHint = /daily production actuals/i.test(label)
          ? ' Run database/migrations/079_daily_production_actuals.sql in the Supabase SQL Editor, then refresh the schema cache.'
          : '';
        throw new Error(`Could not load ${label}: ${error.message}.${migrationHint}`);
      }
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  function resolveActualManpower(savedValue, plannedValue) {
    const planned = Number(plannedValue);
    const hasPlanned = Number.isSafeInteger(planned) && planned >= 0;
    const fallback = hasPlanned ? planned : 0;
    const hasSaved = savedValue !== null && savedValue !== undefined && savedValue !== '';
    const saved = Number(savedValue);
    if (!hasSaved) return { value: fallback, wasOutlier: false };
    if (!Number.isSafeInteger(saved) || saved < 0) {
      return { value: fallback, wasOutlier: true };
    }
    if (planned > 0 && saved > planned * 10) {
      return { value: planned, wasOutlier: true };
    }
    return { value: saved, wasOutlier: false };
  }

  async function listUnits() {
    const companyId = getCompanyId();
    const client = await getClient();
    return loadRows(
      client.from('factory_capacity_master')
        .select('id, unit_name, is_active')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('unit_name', { ascending: true }),
      'manufacturing units'
    );
  }

  async function listThroughDate(allocationIds, productionDate) {
    const scope = getTenantScope();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(productionDate || ''))) {
      throw new Error('Choose a valid production date.');
    }
    const ids = [...new Set((allocationIds || []).map(String).filter(Boolean))];
    if (!ids.length) return [];
    const client = await getClient();
    const rows = [];
    for (let start = 0; start < ids.length; start += batchSize) {
      const idBatch = ids.slice(start, start + batchSize);
      const result = await loadRows(
        client.from('daily_production_actuals')
          .select('id, company_id, unit_id, factory_allocation_id, floor_id, line_number, production_date, actual_hours, actual_manpower, actual_output, rework_pcs, hourly_output')
          .eq('company_id', scope.companyId)
          .eq('unit_id', scope.unitId)
          .in('factory_allocation_id', idBatch)
          .lte('production_date', productionDate)
          .order('production_date', { ascending: true })
          .order('id', { ascending: true }),
        'daily production actuals'
      );
      rows.push(...result);
    }
    return rows;
  }

  function normalizeEntry(entry, scope, productionDate) {
    const allocationId = String(entry?.factoryAllocationId || '');
    const floorId = String(entry?.floorId || '');
    const lineNumber = Number(entry?.lineNumber);
    const actualHours = Number(entry?.actualHours);
    const actualManpower = Number(entry?.actualManpower);
    const actualOutput = Number(entry?.actualOutput);
    const reworkPcs = Number(entry?.reworkPcs);
    const hourlyOutput = Array.isArray(entry?.hourlyOutput) ? entry.hourlyOutput : [];
    if (!allocationId || !floorId || !Number.isInteger(lineNumber) || lineNumber < 1) {
      throw new Error('A saved actual must be linked to a configured allocation, floor, and line.');
    }
    if (!Number.isInteger(actualHours) || actualHours < 1 || actualHours > 14 ||
        !Number.isInteger(actualManpower) || actualManpower < 0 ||
        !Number.isInteger(actualOutput) || actualOutput < 0 ||
        !Number.isInteger(reworkPcs) || reworkPcs < 0 ||
        hourlyOutput.length !== hourlySlots ||
        hourlyOutput.some(value => !Number.isInteger(Number(value)) || Number(value) < 0)) {
      throw new Error('Daily actual values are invalid. Check hours, manpower, pcs, rework, and all 12 hourly entries.');
    }
    const normalizedHourlyOutput = hourlyOutput.map(Number);
    if (normalizedHourlyOutput.reduce((sum, value) => sum + value, 0) !== actualOutput) {
      throw new Error('Hourly output must add up to the consolidated daily output.');
    }
    return {
      company_id: scope.companyId,
      unit_id: scope.unitId,
      factory_allocation_id: allocationId,
      floor_id: floorId,
      line_number: lineNumber,
      production_date: productionDate,
      actual_hours: actualHours,
      actual_manpower: actualManpower,
      actual_output: actualOutput,
      rework_pcs: reworkPcs,
      hourly_output: normalizedHourlyOutput,
      updated_at: new Date().toISOString()
    };
  }

  async function saveForDate(entries, productionDate) {
    const scope = getTenantScope();
    if (window.hasPermission?.('production_planning_edit') !== true) {
      throw new Error('You do not have permission to save daily production actuals.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(productionDate || ''))) {
      throw new Error('Choose a valid production date.');
    }
    if (!Array.isArray(entries) || !entries.length) {
      throw new Error('There are no line actuals to save for the selected date and unit.');
    }
    const rows = entries.map(entry => normalizeEntry(entry, scope, productionDate));
    const keys = new Set(rows.map(row =>
      `${row.factory_allocation_id}:${row.floor_id}:${row.line_number}`
    ));
    if (keys.size !== rows.length) {
      throw new Error('Duplicate line entries were found for the same allocation. Refresh Line Plan and try again.');
    }
    const client = await getClient();
    const allocationIds = [...new Set(rows.map(row => row.factory_allocation_id))];
    const verifiedAllocations = [];
    for (let start = 0; start < allocationIds.length; start += batchSize) {
      const ids = allocationIds.slice(start, start + batchSize);
      const result = await loadRows(
        client.from('factory_allocations')
          .select('id')
          .eq('company_id', scope.companyId)
          .eq('unit_id', scope.unitId)
          .in('id', ids),
        'allocations for daily actuals'
      );
      verifiedAllocations.push(...result.map(row => String(row.id)));
    }
    if (verifiedAllocations.length !== allocationIds.length) {
      throw new Error('One or more line allocations do not belong to the selected manufacturing unit.');
    }
    for (let start = 0; start < rows.length; start += batchSize) {
      const batch = rows.slice(start, start + batchSize);
      const { error } = await client.from('daily_production_actuals')
        .upsert(batch, {
          onConflict: 'company_id,unit_id,factory_allocation_id,floor_id,line_number,production_date'
        });
      if (error) throw new Error(`Could not save daily production actuals: ${error.message}`);
    }
    window.dispatchEvent(new CustomEvent('daily-production-actuals:updated', {
      detail: {
        companyId: String(scope.companyId),
        unitId: String(scope.unitId),
        productionDate,
        records: rows.map(row => ({
          ...row,
          planned: true,
          allocationId: row.factory_allocation_id,
          unitId: row.unit_id,
          lineNo: row.line_number,
          todayOutput: row.actual_output,
          hourlyActual: row.hourly_output,
          actualManpower: row.actual_manpower
        }))
      }
    }));
    return rows.length;
  }

  window.dailyProductionActualsApi = {
    listUnits,
    listThroughDate,
    resolveActualManpower,
    saveForDate
  };
})();
