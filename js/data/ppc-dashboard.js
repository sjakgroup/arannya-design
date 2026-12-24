(function() {
  const pageSize = 500;
  const departmentColumns = {
    fabric_cutting: 'fabric_cutting_status',
    trims: 'trims_status',
    packing: 'packing_status'
  };
  const allowedReadinessStatuses = new Set(['COMPLETE', 'PARTIAL', 'SHORT']);

  function getTenantScope() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    if (typeof window.tenantContext.getSelectedUnitId !== 'function') {
      throw new Error('Manufacturing unit selection is unavailable. Refresh the application and try again.');
    }
    return {
      companyId: window.tenantContext.getCompanyId(),
      unitId: window.tenantContext.getSelectedUnitId()
    };
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  function notificationType(statuses) {
    const values = Object.values(statuses).map(status => String(status || '').toUpperCase());
    if (values.some(status => status === 'SHORT' || status.includes('SHORT') || status.includes('UNAVAILABLE'))) {
      return 'shortage';
    }
    if (values.some(status => status === 'PARTIAL' || status.includes('TRANSIT'))) return 'partial';
    return 'none';
  }

  async function getAllocationForWorkflow(client, scope, allocationId) {
    if (!allocationId) throw new Error('Select an allocation before changing supply readiness.');
    const { data, error } = await client.from('factory_allocations')
      .select('*')
      .eq('id', allocationId)
      .eq('company_id', scope.companyId)
      .single();
    if (error) throw new Error(`Could not load the selected allocation: ${error.message}`);
    if (!data) throw new Error('The selected allocation is unavailable in the active company and unit.');

    // Unit validation removed - allow updating readiness for any unit's allocation
    // const assignedUnitId = String(data.unit_id || data.factory_id || data.factory_capacity_master_id || '');
    // if (assignedUnitId && assignedUnitId !== String(scope.unitId)) {
    //   throw new Error('The selected allocation belongs to a different manufacturing unit.');
    // }
    const assignedUnitId = String(data.unit_id || data.factory_id || data.factory_capacity_master_id || '');
    if (!assignedUnitId) {
      const { data: factory, error: factoryError } = await client.from('factory_capacity_master')
        .select('id, unit_name')
        .eq('id', scope.unitId)
        .eq('company_id', scope.companyId)
        .single();
      if (factoryError) throw new Error(`Could not verify the selected manufacturing unit: ${factoryError.message}`);
      const allocationFactoryName = String(data.factory_name || '').split(/\s+\(/, 1)[0].trim();
      if (!factory?.unit_name ||
          allocationFactoryName.toLocaleLowerCase() !== String(factory.unit_name).trim().toLocaleLowerCase()) {
        throw new Error('The selected allocation is not assigned to the active manufacturing unit.');
      }
    }
    return data;
  }

  async function updateAllocationForWorkflow(client, scope, allocation, update) {
    const payload = allocation.unit_id ? update : { unit_id: scope.unitId, ...update };
    // Remove unit filter - allow updating any unit's allocation
    let query = client.from('factory_allocations')
      .update(payload)
      .eq('id', allocation.id)
      .eq('company_id', scope.companyId);
    // if (allocation.unit_id) query = query.eq('unit_id', scope.unitId);
    return query.select('*').single();
  }

  async function updateDepartmentStatus(allocationId, department, status) {
    const column = departmentColumns[department];
    if (!column) throw new Error('Choose a valid supply department.');
    if (!allowedReadinessStatuses.has(status)) throw new Error('Choose a valid supply readiness status.');

    const scope = getTenantScope();
    const client = await getClient();
    const allocation = await getAllocationForWorkflow(client, scope, allocationId);
    const statuses = {
      fabric_cutting_status: allocation.fabric_cutting_status,
      trims_status: allocation.trims_status,
      packing_status: allocation.packing_status,
      [column]: status
    };
    const nextType = notificationType(statuses);
    const nextNotificationStatus = nextType === 'none'
      ? 'none'
      : 'pending';
    const update = {
      [column]: status,
      ppc_notification_type: nextType,
      ppc_notification_status: nextNotificationStatus,
      ppc_decided_at: nextNotificationStatus === 'pending' ? null : undefined,
      ppc_decided_by: nextNotificationStatus === 'pending' ? null : undefined
    };
    if (update.ppc_decided_at === undefined) delete update.ppc_decided_at;
    if (update.ppc_decided_by === undefined) delete update.ppc_decided_by;

    const { data, error } = await updateAllocationForWorkflow(client, scope, allocation, update);
    if (error) throw new Error(`Could not save supply readiness: ${error.message}`);
    return data;
  }

  async function updateManpowerPlanQuantity(allocationId, plannedQuantity, expectedUnitId) {
    const scope = getTenantScope();
    if (window.hasPermission?.('production_planning_edit') !== true) {
      throw new Error('You do not have permission to edit manpower plans.');
    }
    const companyId = String(scope.companyId || '');
    const unitId = String(scope.unitId || '');
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    if (!unitId) throw new Error('Select a manufacturing unit before updating manpower quantity.');
    if (!allocationId) throw new Error('Select an allocation before updating manpower quantity.');
    if (String(expectedUnitId || '') !== unitId) {
      throw new Error('The allocation unit does not match the selected manufacturing unit. Select the allocation\'s unit before updating its manpower plan.');
    }
    if (!Number.isSafeInteger(plannedQuantity) || plannedQuantity <= 0) {
      throw new Error('Manpower plan quantity must be a whole number greater than zero.');
    }

    const client = await getClient();
    const { data: allocation, error: allocationError } = await client
      .from('factory_allocations')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', allocationId)
      .maybeSingle();
    if (allocationError) throw new Error(`Could not verify the selected allocation: ${allocationError.message}`);
    if (!allocation) throw new Error('The selected allocation is unavailable in the active company.');

    const explicitFactoryId = String(allocation.factory_id || allocation.factory_capacity_master_id || '');
    const allocationUnitId = String(allocation.unit_id || '');
    let resolvedFactoryId = explicitFactoryId || allocationUnitId;
    if (!explicitFactoryId && allocationUnitId && allocationUnitId !== unitId) {
      const { data: floor, error: floorError } = await client
        .from('units')
        .select('*')
        .eq('company_id', companyId)
        .eq('id', allocationUnitId)
        .maybeSingle();
      if (floorError) throw new Error(`Could not verify the allocation’s factory unit: ${floorError.message}`);
      resolvedFactoryId = String(floor?.factory_capacity_master_id || floor?.factory_id || '');
    }
    if (resolvedFactoryId !== unitId) {
      throw new Error('This allocation does not belong to the selected manufacturing unit.');
    }

    const allocationQuantity = Number(
      allocation.allocated_quantity ??
      allocation.allocation_quantity ??
      allocation.alloc_qty ??
      allocation.allocated_qty ??
      allocation.quantity ??
      allocation.order_quantity
    );
    if (!Number.isSafeInteger(allocationQuantity) || allocationQuantity <= 0) {
      throw new Error('The allocation quantity could not be verified. Refresh the Line Plan and retry.');
    }
    if (plannedQuantity > allocationQuantity) {
      throw new Error(`Manpower plan quantity cannot exceed the allocation quantity of ${allocationQuantity.toLocaleString()} pcs.`);
    }

    const { data: plan, error: planError } = await client
      .from('factory_manpower_plans')
      .select('id, company_id, unit_id, factory_allocation_id, planned_quantity')
      .eq('company_id', companyId)
      .eq('unit_id', unitId)
      .eq('factory_allocation_id', allocationId)
      .maybeSingle();
    if (planError) throw new Error(`Could not load the allocation’s manpower plan: ${planError.message}`);
    if (!plan) throw new Error('No manpower plan is saved for this allocation. Add a manpower plan first.');

    const { data: savedPlan, error: saveError } = await client
      .from('factory_manpower_plans')
      .update({ planned_quantity: plannedQuantity, updated_at: new Date().toISOString() })
      .eq('id', plan.id)
      .eq('company_id', companyId)
      .eq('unit_id', unitId)
      .eq('factory_allocation_id', allocationId)
      .select('id, company_id, unit_id, factory_allocation_id, planned_quantity')
      .single();
    if (saveError) throw new Error(`Could not update manpower plan quantity: ${saveError.message}`);
    if (!savedPlan ||
        String(savedPlan.factory_allocation_id || '') !== String(allocationId) ||
        String(savedPlan.unit_id || '') !== unitId ||
        Number(savedPlan.planned_quantity) !== plannedQuantity) {
      throw new Error('The saved manpower response did not confirm the requested unit, allocation, and quantity.');
    }
    return savedPlan;
  }

  async function acknowledgeNotification(allocationId) {
    const scope = getTenantScope();
    const client = await getClient();
    const allocation = await getAllocationForWorkflow(client, scope, allocationId);
    if (allocation.ppc_notification_type !== 'partial' || allocation.ppc_notification_status !== 'pending') {
      throw new Error('This partial-material notification is no longer awaiting acknowledgement.');
    }
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Could not verify notification reviewer: ${userError.message}`);
    const { data, error } = await updateAllocationForWorkflow(client, scope, allocation, {
        ppc_notification_status: 'acknowledged',
        ppc_decided_by: user?.id || null,
        ppc_decided_at: new Date().toISOString()
      });
    if (error) throw new Error(`Could not acknowledge the PPC notification: ${error.message}`);
    return data;
  }

  async function decidePpcAction(allocationId, decision, audit) {
    if (!['approved_deallocate', 'kept_running'].includes(decision)) {
      throw new Error('Choose whether to deallocate the line or keep it running.');
    }
    if (!String(audit?.reason || '').trim()) {
      throw new Error('The material-shortage reason is required for the PPC audit.');
    }
    const scope = getTenantScope();
    const client = await getClient();
    const allocation = await getAllocationForWorkflow(client, scope, allocationId);
    const type = String(allocation.ppc_notification_type || '').toLowerCase();
    const status = String(allocation.ppc_notification_status || '').toLowerCase();
    const pendingShortage = type === 'shortage' && status === 'pending';
    const acknowledgedPartial = type === 'partial' && status === 'acknowledged';
    if (!pendingShortage && !acknowledgedPartial) {
      throw new Error('This PPC notification is not awaiting a Keep Running or Deallocate decision.');
    }
    const { data, error } = await client.rpc('decide_factory_allocation_ppc', {
      p_allocation_id: allocation.id,
      p_decision: decision,
      p_decision_reason: String(audit.reason).trim(),
      p_unit_id: scope.unitId,
      p_style_number: audit.styleNumber,
      p_color: audit.color,
      p_buyer_name: audit.buyer,
      p_line_label: audit.lineLabel
    });
    if (error) throw new Error(`Could not save the PPC decision: ${error.message}`);
    return data;
  }

  async function holdMidRunBalance(allocationId, producedQuantity, holdEffectiveDate, audit) {
    if (!Number.isSafeInteger(producedQuantity) || producedQuantity < 0) {
      throw new Error('Produced quantity must be a whole number greater than or equal to zero.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holdEffectiveDate || '')) {
      throw new Error('Choose a valid hold effective date.');
    }
    const parsedDate = new Date(`${holdEffectiveDate}T00:00:00.000Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== holdEffectiveDate) {
      throw new Error('Choose a valid hold effective date.');
    }
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('hold_factory_allocation_midrun_balance_unallocated', {
      p_allocation_id: allocationId,
      p_produced_quantity: producedQuantity,
      p_hold_effective_date: holdEffectiveDate,
      p_unit_id: scope.unitId,
      p_style_number: audit?.styleNumber || null,
      p_color: audit?.color || null,
      p_buyer_name: audit?.buyer || null,
      p_line_label: audit?.lineLabel || null
    });
    if (error) throw new Error(`Could not return the held balance to Unallocated Styles: ${error.message}`);
    if (!data || !data.hold || !data.parent_allocation || !data.held_allocation) {
      throw new Error('The saved hold response is incomplete. Refresh the screen before continuing.');
    }
    return data;
  }

  async function markMidRunHoldFabricArrived(holdId) {
    if (!holdId) throw new Error('Select a held order before recording material arrival.');
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('mark_factory_allocation_midrun_fabric_arrived', {
      p_hold_id: holdId,
      p_unit_id: scope.unitId
    });
    if (error) throw new Error(`Could not record fabric arrival: ${error.message}`);
    if (!data || !data.id || data.status !== 'fabric_ready') {
      throw new Error('The saved fabric-arrival response is incomplete. Refresh the screen before continuing.');
    }
    return data;
  }

  async function resumeMidRunHold(holdId, floorId, lineNumber, startDate, endDate) {
    if (!holdId || !floorId || !Number.isSafeInteger(lineNumber) || lineNumber < 1) {
      throw new Error('Choose a held order and a valid target floor and line.');
    }
    const isValidDate = value => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
    };
    if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
      throw new Error('Choose a valid stitching start date and an end date on or after it.');
    }
    const scope = getTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('resume_factory_allocation_midrun_hold', {
      p_hold_id: holdId,
      p_target_factory_id: scope.unitId,
      p_target_floor_id: floorId,
      p_line_number: lineNumber,
      p_start_date: startDate,
      p_end_date: endDate
    });
    if (error) throw new Error(`Could not resume the held style: ${error.message}`);
    if (!data || !data.hold || data.hold.status !== 'resumed' || !data.allocation) {
      throw new Error('The saved resume response is incomplete. Refresh the screen before continuing.');
    }
    return data;
  }
  const requiredTables = ['style_orders', 'factory_allocations'];
  const optionalTables = [
    'factory_capacity_master',
    'units',
    'factory_manpower_plans',
    'manpower_designations',
    'production_plans',
    'factory_allocation_ppc_decisions',
    'factory_allocation_midrun_holds'
  ];

  async function loadCompanyTable(client, companyId, tableName) {
    const rows = [];
    let offset = 0;
    let page;
    do {
      const { data, error } = await client
        .from(tableName)
        .select('*')
        .eq('company_id', companyId)
        .order(
          ['factory_allocation_ppc_decisions', 'factory_allocation_midrun_holds'].includes(tableName)
            ? 'decided_at'
            : 'created_at',
          { ascending: false }
        )
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load ${tableName}: ${error.message}`);
      page = data || [];
      rows.push(...page);
      offset += pageSize;
    } while (page.length === pageSize);
    return rows;
  }

  async function loadPendingAllocationEvents(client, companyId, allocations) {
    const pendingIds = [...new Set((allocations || [])
      .filter(allocation => String(allocation.status || '').toLowerCase() === 'pending' ||
        String(allocation.ppc_notification_status || '') === 'balance_from_hold')
      .map(allocation => String(allocation.id || ''))
      .filter(Boolean))];
    const rows = [];
    for (let start = 0; start < pendingIds.length; start += 100) {
      const ids = pendingIds.slice(start, start + 100);
      let offset = 0;
      let page;
      do {
        const { data, error } = await client.from('factory_allocation_events')
          .select('*')
          .eq('company_id', companyId)
          .in('factory_allocation_id', ids)
          .order('created_at', { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (error) throw new Error(`Could not load factory_allocation_events: ${error.message}`);
        page = data || [];
        rows.push(...page);
        offset += pageSize;
      } while (page.length === pageSize);
    }
    return rows;
  }

  async function load() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');

    const [styleOrders, allocations] = await Promise.all(
      requiredTables.map(tableName => loadCompanyTable(client, companyId, tableName))
    );
    const optionalResults = await Promise.allSettled(
      optionalTables.map(tableName => loadCompanyTable(client, companyId, tableName))
    );
    const tables = {
      style_orders: styleOrders,
      factory_allocations: allocations
    };
    const warnings = [];
    optionalResults.forEach((result, index) => {
      const tableName = optionalTables[index];
      if (result.status === 'fulfilled') {
        tables[tableName] = result.value;
      } else {
        tables[tableName] = [];
        warnings.push(result.reason instanceof Error
          ? result.reason.message
          : `Could not load ${tableName}.`);
      }
    });
    try {
      tables.factory_allocation_events = await loadPendingAllocationEvents(client, companyId, allocations);
    } catch (error) {
      tables.factory_allocation_events = [];
      warnings.push(error instanceof Error ? error.message : 'Could not load factory_allocation_events.');
    }
    return { ...tables, warnings, source: 'supabase' };
  }

  window.ppcDashboardApi = {
    load,
    updateDepartmentStatus,
    updateManpowerPlanQuantity,
    acknowledgeNotification,
    decidePpcAction,
    holdMidRunBalance,
    markMidRunHoldFabricArrived,
    resumeMidRunHold
  };
})();
