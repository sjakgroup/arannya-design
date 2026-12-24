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
        const migrationHint = /line_wip_line_settings|daily_production_actuals/i.test(label)
          ? ' Run database/migrations/085_line_wip_hourly_tracking.sql in the Supabase SQL Editor, then refresh the schema cache.'
          : '';
        throw new Error(`Could not load ${label}: ${error.message}.${migrationHint}`);
      }
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  function chunks(values) {
    const result = [];
    for (let index = 0; index < values.length; index += batchSize) {
      result.push(values.slice(index, index + batchSize));
    }
    return result;
  }

  function normalizeDate(value) {
    const date = String(value || '');
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date) {
      throw new Error('Choose a valid production date.');
    }
    return date;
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

  async function validateUnits(unitIds) {
    const requested = [...new Set(unitIds.map(String).filter(Boolean))];
    if (!requested.length) throw new Error('Select at least one manufacturing unit.');
    const available = new Set((await listUnits()).map(unit => String(unit.id)));
    if (requested.some(unitId => !available.has(unitId))) {
      throw new Error('One or more selected units are unavailable in your company master data.');
    }
    return requested;
  }

  async function listLineSettings(unitIds) {
    const companyId = getCompanyId();
    const client = await getClient();
    const units = unitIds?.length ? await validateUnits(unitIds) : [];
    const unitBatches = units.length ? chunks(units) : [null];
    const rows = [];
    for (const batch of unitBatches) {
      let query = client.from('line_wip_line_settings')
        .select('id, company_id, unit_id, floor_id, line_number, report_section, required_machine_count')
        .eq('company_id', companyId)
        .order('unit_id', { ascending: true })
        .order('floor_id', { ascending: true })
        .order('line_number', { ascending: true });
      if (batch) query = query.in('unit_id', batch);
      rows.push(...await loadRows(query, 'Line WIP line settings'));
    }
    return rows;
  }

  async function listActualsForDate(unitIds, allocationIds, productionDate) {
    const companyId = getCompanyId();
    const date = normalizeDate(productionDate);
    const units = await validateUnits(unitIds || []);
    const allocations = [...new Set((allocationIds || []).map(String).filter(Boolean))];
    if (!allocations.length) return [];
    const client = await getClient();
    const rows = [];
    for (const unitBatch of chunks(units)) {
      for (const allocationBatch of chunks(allocations)) {
        const query = client.from('daily_production_actuals')
          .select('id, company_id, unit_id, factory_allocation_id, floor_id, line_number, production_date, actual_hours, actual_manpower, actual_output, rework_pcs, hourly_output')
          .eq('company_id', companyId)
          .eq('production_date', date)
          .in('unit_id', unitBatch)
          .in('factory_allocation_id', allocationBatch)
          .order('id', { ascending: true });
        rows.push(...await loadRows(query, 'Line WIP daily production actuals'));
      }
    }
    return { rows, warning: '' };
  }

  async function listActualsForDateRange(unitIds, allocationIds, fromDate, toDate) {
    const companyId = getCompanyId();
    const from = normalizeDate(fromDate);
    const to = normalizeDate(toDate);
    if (from > to) throw new Error('Start date cannot be after end date.');
    const units = await validateUnits(unitIds || []);
    const allocations = [...new Set((allocationIds || []).map(String).filter(Boolean))];
    if (!allocations.length) return { rows: [], warning: '' };
    const client = await getClient();
    const rows = [];
    for (const unitBatch of chunks(units)) {
      for (const allocationBatch of chunks(allocations)) {
        const query = client.from('daily_production_actuals')
          .select('id, company_id, unit_id, factory_allocation_id, floor_id, line_number, production_date, actual_hours, actual_manpower, actual_output, rework_pcs, hourly_output')
          .eq('company_id', companyId)
          .gte('production_date', from)
          .lte('production_date', to)
          .in('unit_id', unitBatch)
          .in('factory_allocation_id', allocationBatch)
          .order('production_date', { ascending: true })
          .order('id', { ascending: true });
        rows.push(...await loadRows(query, 'Line WIP daily production actuals'));
      }
    }
    return { rows, warning: '' };
  }

  async function validateFloors(client, companyId, entries) {
    const floorIds = [...new Set(entries.map(entry => entry.floor_id))];
    const floors = await loadRows(
      client.from('units')
        .select('id, factory_capacity_master_id, factory_id')
        .eq('company_id', companyId)
        .in('id', floorIds),
      'manufacturing floors'
    );
    const floorUnits = new Map(floors.map(floor => [
      String(floor.id),
      String(floor.factory_capacity_master_id || floor.factory_id || '')
    ]));
    if (entries.some(entry => floorUnits.get(entry.floor_id) !== entry.unit_id)) {
      throw new Error('One or more selected lines do not belong to their manufacturing unit.');
    }
  }

  function assertEditPermission() {
    if (window.hasPermission?.('production_planning_edit') !== true) {
      throw new Error('You do not have permission to edit Line WIP tracking data.');
    }
  }

  async function saveLineSettings(entries) {
    assertEditPermission();
    if (!Array.isArray(entries) || !entries.length) {
      throw new Error('There are no Line WIP settings to save.');
    }
    const companyId = getCompanyId();
    const rows = entries.map(entry => {
      const unitId = String(entry?.unitId || '');
      const floorId = String(entry?.floorId || '');
      const lineNumber = Number(entry?.lineNumber);
      const requiredMachineCount = Number(entry?.requiredMachineCount);
      const section = String(entry?.section || '');
      if (!unitId || !floorId || !Number.isSafeInteger(lineNumber) || lineNumber < 1 ||
          !Number.isSafeInteger(requiredMachineCount) || requiredMachineCount < 0 ||
          !['LINE', 'PART_RATE'].includes(section)) {
        throw new Error('Line section and required-machine settings are invalid.');
      }
      return {
        company_id: companyId,
        unit_id: unitId,
        floor_id: floorId,
        line_number: lineNumber,
        report_section: section,
        required_machine_count: requiredMachineCount,
        updated_at: new Date().toISOString()
      };
    });
    const uniqueKeys = new Set(rows.map(row =>
      `${row.unit_id}:${row.floor_id}:${row.line_number}`
    ));
    if (uniqueKeys.size !== rows.length) {
      throw new Error('Duplicate Line WIP settings were found.');
    }
    const client = await getClient();
    await validateUnits(rows.map(row => row.unit_id));
    await validateFloors(client, companyId, rows);
    for (const batch of chunks(rows)) {
      const { error } = await client.from('line_wip_line_settings')
        .upsert(batch, { onConflict: 'company_id,unit_id,floor_id,line_number' });
      if (error) {
        throw new Error(`Could not save Line WIP settings: ${error.message}. Run database/migrations/085_line_wip_hourly_tracking.sql in the Supabase SQL Editor if needed.`);
      }
    }
    return rows.length;
  }

  async function saveTrackingForDate(entries, productionDate) {
    assertEditPermission();
    const date = normalizeDate(productionDate);
    if (!Array.isArray(entries) || !entries.length) {
      throw new Error('There are no line tracking values to save.');
    }
    const companyId = getCompanyId();
    const rows = entries.map(entry => {
      const unitId = String(entry?.unitId || '');
      const allocationId = String(entry?.factoryAllocationId || '');
      const floorId = String(entry?.floorId || '');
      const lineNumber = Number(entry?.lineNumber);
      const aqcMachineCount = Number(entry?.aqcMachineCount);
      const supporterCount = Number(entry?.supporterCount);
      const actualHours = Number(entry?.shiftHours);
      const reworkPcs = Number(entry?.reworkPcs ?? 0);
      const hourlyOutput = Array.isArray(entry?.hourlyOutput) ? entry.hourlyOutput : [];
      const remark = String(entry?.remark || '').trim();
      if (!unitId || !allocationId || !floorId ||
          !Number.isSafeInteger(lineNumber) || lineNumber < 1 ||
          !Number.isSafeInteger(aqcMachineCount) || aqcMachineCount < 0 ||
          !Number.isSafeInteger(supporterCount) || supporterCount < 0 ||
          !Number.isSafeInteger(reworkPcs) || reworkPcs < 0 ||
          !Number.isSafeInteger(actualHours) || actualHours < 1 || actualHours > 14 ||
          hourlyOutput.length !== hourlySlots ||
          hourlyOutput.some(value => !Number.isSafeInteger(Number(value)) || Number(value) < 0)) {
        throw new Error('Line tracking values are invalid. Check manpower, shift hours, and all 12 hourly entries.');
      }
      const normalizedHourlyOutput = hourlyOutput.map(Number);
      const actualOutput = normalizedHourlyOutput.reduce((sum, value) => sum + value, 0);
      const actualManpower = Math.max(1, aqcMachineCount + supporterCount);
      const completedHoursOverride = entry?.completedHoursOverride === null ||
        entry?.completedHoursOverride === undefined || entry?.completedHoursOverride === ''
        ? null
        : Number(entry.completedHoursOverride);
      if (completedHoursOverride !== null &&
          (!Number.isSafeInteger(completedHoursOverride) || completedHoursOverride < 0 || completedHoursOverride > 12)) {
        throw new Error('Completed-hours override must be between 0 and 12.');
      }
      return {
        company_id: companyId,
        unit_id: unitId,
        factory_allocation_id: allocationId,
        floor_id: floorId,
        line_number: lineNumber,
        production_date: date,
        actual_hours: actualHours,
        actual_manpower: actualManpower,
        actual_output: actualOutput,
        rework_pcs: reworkPcs,
        hourly_output: normalizedHourlyOutput,
        aqc_machine_count: aqcMachineCount,
        supporter_count: supporterCount,
        completed_hours_override: completedHoursOverride,
        remark,
        updated_at: new Date().toISOString()
      };
    });
    const uniqueKeys = new Set(rows.map(row =>
      `${row.unit_id}:${row.factory_allocation_id}:${row.floor_id}:${row.line_number}`
    ));
    if (uniqueKeys.size !== rows.length) {
      throw new Error('Duplicate line tracking entries were found.');
    }

    const client = await getClient();
    await validateUnits(rows.map(row => row.unit_id));
    await validateFloors(client, companyId, rows);
    const allocationIds = [...new Set(rows.map(row => row.factory_allocation_id))];
    const allocations = [];
    for (const allocationBatch of chunks(allocationIds)) {
      allocations.push(...await loadRows(
        client.from('factory_allocations')
          .select('id, unit_id')
          .eq('company_id', companyId)
          .in('id', allocationBatch),
        'Line WIP allocations'
      ));
    }
    const allocationUnits = new Map(allocations.map(allocation => [
      String(allocation.id),
      String(allocation.unit_id || '')
    ]));
    if (rows.some(row => allocationUnits.get(row.factory_allocation_id) !== row.unit_id)) {
      throw new Error('One or more line bookings do not belong to the selected manufacturing unit.');
    }
    for (const batch of chunks(rows)) {
      const { error } = await client.from('daily_production_actuals')
        .upsert(batch, {
          onConflict: 'company_id,unit_id,factory_allocation_id,floor_id,line_number,production_date'
        });
      if (error) {
        throw new Error(`Could not save Line WIP tracking data: ${error.message}. Run database/migrations/085_line_wip_hourly_tracking.sql in the Supabase SQL Editor if needed.`);
      }
    }
    return rows.length;
  }

  window.lineWipReportApi = {
    listUnits,
    listLineSettings,
    listActualsForDate,
    listActualsForDateRange,
    saveLineSettings,
    saveTrackingForDate
  };
})();
