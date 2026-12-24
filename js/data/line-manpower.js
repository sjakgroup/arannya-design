/* Line-level manpower assignments data layer (Smart Line Planner).
 * Table: line_manpower_assignments (migration 071).
 * Headcount model per designation per line.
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

  function throwManpowerError(action, error) {
    const message = String(error?.message || error || 'Unknown database error');
    const missingTable = /line_manpower_assignments/i.test(message) &&
      (/does not exist|schema cache|could not find.*table/i.test(message) || error?.code === 'PGRST205');
    if (missingTable) {
      throw new Error('Line manpower storage is not installed. Run database/migrations/071_line_manpower_assignments.sql in the Supabase SQL Editor, then refresh the schema cache and reload the app.');
    }
    throw new Error(`${action}: ${message}`);
  }

  async function listActive() {
    const scope = getTenantScope();
    const client = await getClient();
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      let query = client.from('line_manpower_assignments')
        .select('*')
        .eq('company_id', scope.companyId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (scope.unitId) query = query.eq('unit_id', scope.unitId);
      const { data, error } = await query;
      if (error) throwManpowerError('Could not load line manpower assignments', error);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  async function assign(entries) {
    if (!Array.isArray(entries) || !entries.length) return [];
    const scope = getTenantScope();
    const client = await getClient();
    const payload = entries.map(entry => ({
      company_id: scope.companyId,
      unit_id: entry.unitId || entry.unit_id || scope.unitId,
      factory_allocation_id: entry.factoryAllocationId || entry.factory_allocation_id || null,
      floor_id: entry.floorId || entry.floor_id || null,
      factory_id: entry.factoryId || entry.factory_id || null,
      line_number: Number(entry.lineNumber ?? entry.line_number),
      designation_id: entry.designationId || entry.designation_id,
      headcount: Number(entry.headcount),
      status: 'active',
      notes: entry.notes || null
    })).filter(e => e.unit_id && e.line_number > 0 && e.designation_id && e.headcount > 0);
    if (!payload.length) return [];
    const { data, error } = await client.from('line_manpower_assignments')
      .insert(payload).select('id');
    if (error) throwManpowerError('Could not assign line manpower', error);
    return data || [];
  }

  async function releaseForAllocation(factoryAllocationId, releasedOn) {
    if (!factoryAllocationId) return 0;
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.from('line_manpower_assignments')
      .update({ status: 'released', released_on: releasedOn || new Date().toISOString().slice(0, 10) })
      .eq('company_id', scope.companyId)
      .eq('factory_allocation_id', factoryAllocationId)
      .eq('status', 'active')
      .select('id');
    if (error) throwManpowerError('Could not release line manpower', error);
    return (data || []).length;
  }

  async function releaseAssignments(ids, releasedOn) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (!list.length) return [];
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.from('line_manpower_assignments')
      .update({ status: 'released', released_on: releasedOn || new Date().toISOString().slice(0, 10) })
      .eq('company_id', scope.companyId)
      .eq('status', 'active')
      .in('id', list)
      .select('id');
    if (error) throwManpowerError('Could not release line manpower assignments', error);
    return data || [];
  }

  async function releaseForLine({ unitId, floorId, lineNumber }, releasedOn) {
    const scope = getTenantScope();
    const client = await getClient();
    let query = client.from('line_manpower_assignments')
      .update({ status: 'released', released_on: releasedOn || new Date().toISOString().slice(0, 10) })
      .eq('company_id', scope.companyId)
      .eq('status', 'active');
    if (unitId) query = query.eq('unit_id', unitId);
    if (floorId) query = query.eq('floor_id', floorId);
    if (lineNumber) query = query.eq('line_number', lineNumber);
    const { data, error } = await query.select('id');
    if (error) throwManpowerError('Could not release line manpower', error);
    return (data || []).length;
  }

  // Available pool per designation: active employees minus active
  // Undo support: flip released rows back to active (planner rollback).
  async function reactivate(ids) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    if (!list.length) return 0;
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.from('line_manpower_assignments')
      .update({ status: 'active', released_on: null })
      .eq('company_id', scope.companyId)
      .eq('status', 'released')
      .in('id', list)
      .select('id');
    if (error) throwManpowerError('Could not restore line manpower', error);
    return (data || []).length;
  }

  // line-assigned headcount.
  async function poolSummary() {
    const scope = getTenantScope();
    const client = await getClient();
    const [employeesRes, assignments] = await Promise.all([
      client.from('manpower_employees')
        .select('designation_id, manpower_designations!inner(designation_name, is_active)')
        .eq('company_id', scope.companyId)
        .eq('is_active', true)
        .range(0, 4999),
      listActive()
    ]);
    if (employeesRes.error) throw new Error(`Could not load manpower roster: ${employeesRes.error.message}`);
    const byDesignation = new Map();
    (employeesRes.data || []).forEach(emp => {
      const key = String(emp.designation_id || '');
      const name = emp.manpower_designations?.designation_name || 'Unknown';
      if (!byDesignation.has(key)) byDesignation.set(key, { designationId: key, name, total: 0, assigned: 0 });
      byDesignation.get(key).total += 1;
    });
    assignments.forEach(a => {
      const key = String(a.designation_id || '');
      if (!byDesignation.has(key)) {
        byDesignation.set(key, { designationId: key, name: 'Designation', total: 0, assigned: 0 });
      }
      byDesignation.get(key).assigned += Number(a.headcount) || 0;
    });
    return [...byDesignation.values()].map(d => ({ ...d, available: Math.max(0, d.total - d.assigned) }));
  }

  window.lineManpowerApi = {
    listActive,
    assign,
    releaseAssignments,
    releaseForAllocation,
    releaseForLine,
    reactivate,
    poolSummary
  };
})();
