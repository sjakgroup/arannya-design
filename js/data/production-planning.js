(function() {
  const pageSize = 500;

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please select your company and try again.');
    return companyId;
  }

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  async function loadRows(query, tableName) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load ${tableName}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  async function loadRelatedPOData(client, companyId, purchaseOrders) {
    const purchaseOrderIds = purchaseOrders.map(order => order.id);
    if (!purchaseOrderIds.length) {
      return { poColorRows: [], linkedPlans: [] };
    }

    let deliveryRows = [];
    try {
      deliveryRows = await loadRows(
        client.from('po_delivery_schedules')
          .select('purchase_order_id, color, total_quantity')
          .eq('company_id', companyId)
          .in('purchase_order_id', purchaseOrderIds),
        'PO delivery schedules'
      );
    } catch (error) {
      if (!/relation .* does not exist|could not find the table|schema cache/i.test(error.message)) {
        throw error;
      }
      deliveryRows = [];
    }

    const [poColorRows, linkedPlans] = await Promise.all([
      loadRows(
        client.from('po_color_quantities')
          .select('po_id, color, total_quantity')
          .eq('company_id', companyId)
          .in('po_id', purchaseOrderIds),
        'PO color quantities'
      ),
      loadRows(
        client.from('production_plans')
          .select('id, factory_allocation_id, purchase_order_id, allocation_color, order_quantity, approval_status')
          .eq('company_id', companyId)
          .in('purchase_order_id', purchaseOrderIds),
        'production plans linked to purchase orders'
      )
    ]);
    const scheduledColorRows = new Map();
    (deliveryRows || []).forEach(row => {
      const poId = String(row.purchase_order_id || row.po_id || '');
      const color = String(row.color || '').trim();
      if (!poId || !color) return;
      const key = `${poId}::${color.toLocaleLowerCase()}`;
      const current = scheduledColorRows.get(key) || {
        po_id: poId,
        color,
        total_quantity: 0
      };
      current.total_quantity += Number(row.total_quantity || 0);
      scheduledColorRows.set(key, current);
    });
    const legacyColorRows = new Map();
    (poColorRows || []).forEach(row => {
      const poId = String(row.po_id || '');
      const color = String(row.color || '').trim();
      if (!poId || !color) return;
      const key = `${poId}::${color.toLocaleLowerCase()}`;
      const current = legacyColorRows.get(key) || {
        po_id: poId,
        color,
        total_quantity: 0
      };
      current.total_quantity += Number(row.total_quantity || 0);
      legacyColorRows.set(key, current);
    });
    legacyColorRows.forEach((legacyRow, key) => {
      const scheduledRow = scheduledColorRows.get(key);
      if (!scheduledRow || scheduledRow.total_quantity <= 0) {
        scheduledColorRows.set(key, legacyRow);
      }
    });
    return { poColorRows: [...scheduledColorRows.values()], linkedPlans };
  }

  async function listForStyle(styleOrderId) {
    if (!styleOrderId) throw new Error('Select a style order before loading its purchase orders.');
    return listForStyles([styleOrderId]);
  }

  async function listForStyles(styleOrderIds) {
    const ids = [...new Set((styleOrderIds || []).filter(Boolean))];
    if (!ids.length) return { purchaseOrders: [], poColorRows: [], linkedPlans: [] };
    const companyId = getCompanyId();
    const client = await getClient();
    const purchaseOrders = await loadRows(
      client.from('purchase_orders')
        .select('id, po_number, total_quantity, fob_date, ex_factory_date')
        .eq('company_id', companyId)
        .in('style_order_id', ids)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      'purchase orders'
    );
    const related = await loadRelatedPOData(client, companyId, purchaseOrders);
    return { purchaseOrders, ...related };
  }

  async function listFactoryAllocationPurchaseOrders(styleOrders) {
    const ids = [...new Set((styleOrders || []).map(order => order?.id).filter(Boolean))];
    if (!ids.length) return [];
    const companyId = getCompanyId();
    const client = await getClient();
    const purchaseOrders = await loadRows(
      client.from('purchase_orders')
        .select('id, style_order_id, po_number, total_quantity, fob_date, ex_factory_date')
        .eq('company_id', companyId)
        .in('style_order_id', ids)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      'purchase orders for factory allocation'
    );
    const purchaseOrderIds = purchaseOrders.map(order => order.id);
    const deliveryRows = purchaseOrderIds.length
      ? await loadRows(
        client.from('po_delivery_schedules')
          .select('purchase_order_id, color, total_quantity')
          .eq('company_id', companyId)
          .in('purchase_order_id', purchaseOrderIds)
          .order('id', { ascending: true }),
        'purchase-order color quantities for factory allocation'
      )
      : [];
    const legacyColorRows = purchaseOrderIds.length
      ? await loadRows(
        client.from('po_color_quantities')
          .select('po_id, color, total_quantity')
          .eq('company_id', companyId)
          .in('po_id', purchaseOrderIds)
          .order('id', { ascending: true }),
        'legacy purchase-order color quantities for factory allocation'
      )
      : [];
    const colorsByPurchaseOrder = new Map();
    deliveryRows.forEach(row => {
      const color = String(row.color || '').trim();
      if (!color) return;
      const key = color.toLocaleLowerCase();
      if (!colorsByPurchaseOrder.has(row.purchase_order_id)) {
        colorsByPurchaseOrder.set(row.purchase_order_id, new Map());
      }
      const colors = colorsByPurchaseOrder.get(row.purchase_order_id);
      const current = colors.get(key) || { color, quantity: 0 };
      current.quantity += Number(row.total_quantity || 0);
      colors.set(key, current);
    });
    const legacyColorsByPurchaseOrder = new Map();
    legacyColorRows.forEach(row => {
      const color = String(row.color || '').trim();
      if (!color) return;
      const key = color.toLocaleLowerCase();
      if (!legacyColorsByPurchaseOrder.has(row.po_id)) {
        legacyColorsByPurchaseOrder.set(row.po_id, new Map());
      }
      const colors = legacyColorsByPurchaseOrder.get(row.po_id);
      const current = colors.get(key) || { color, quantity: 0 };
      current.quantity += Number(row.total_quantity || 0);
      colors.set(key, current);
    });
    legacyColorsByPurchaseOrder.forEach((legacyColors, purchaseOrderId) => {
      const scheduledColors = colorsByPurchaseOrder.get(purchaseOrderId);
      legacyColors.forEach((legacyColor, colorKey) => {
        if (!scheduledColors?.has(colorKey) || scheduledColors.get(colorKey).quantity <= 0) {
          if (!colorsByPurchaseOrder.has(purchaseOrderId)) {
            colorsByPurchaseOrder.set(purchaseOrderId, new Map());
          }
          colorsByPurchaseOrder.get(purchaseOrderId).set(colorKey, legacyColor);
        }
      });
    });
    return purchaseOrders.map(order => ({
      ...order,
      colorQuantities: [...(colorsByPurchaseOrder.get(order.id)?.values() || [])]
    }));
  }

  async function listFactoryAllocationStyleColors(styleOrders) {
    const ids = [...new Set((styleOrders || []).map(order => order?.id).filter(Boolean))];
    if (!ids.length) return [];
    const client = await getClient();
    const colors = [];
    for (let batchStart = 0; batchStart < ids.length; batchStart += 200) {
      const batch = ids.slice(batchStart, batchStart + 200);
      colors.push(...await loadRows(
        client.from('color_variants')
          .select('style_order_id, name, quantity')
          .in('style_order_id', batch)
          .order('id', { ascending: true }),
        'style colors for factory allocation'
      ));
    }
    return colors;
  }

  async function syncFactoryAllocationColor(styleOrderId, color) {
    if (!styleOrderId) throw new Error('Select a style order before synchronizing its allocation color.');
    const canonicalColor = String(color || '').trim();
    if (!canonicalColor) return 0;
    const companyId = getCompanyId();
    const client = await getClient();
    const rows = await loadRows(
      client.from('factory_allocations')
        .select('id, color')
        .eq('company_id', companyId)
        .eq('style_order_id', styleOrderId)
        .order('id', { ascending: true }),
      'factory allocations'
    );
    const staleIds = rows
      .filter(row => String(row.color || '').trim() !== canonicalColor)
      .map(row => row.id)
      .filter(Boolean);
    for (let offset = 0; offset < staleIds.length; offset += 200) {
      const batch = staleIds.slice(offset, offset + 200);
      const { error } = await client.from('factory_allocations')
        .update({ color: canonicalColor })
        .eq('company_id', companyId)
        .eq('style_order_id', styleOrderId)
        .in('id', batch);
      if (error) throw new Error(`Factory allocation colors could not be synchronized: ${error.message}`);
    }
    return staleIds.length;
  }

  async function listPurchaseOrdersByIds(purchaseOrderIds) {
    if (!purchaseOrderIds.length) return [];
    const companyId = getCompanyId();
    const client = await getClient();
    return loadRows(
      client.from('purchase_orders')
        .select('id, po_number')
        .eq('company_id', companyId)
        .in('id', purchaseOrderIds),
      'purchase orders'
    );
  }

  async function getSetting() {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('companies')
      .select('po_wise_planning_enabled')
      .eq('id', companyId)
      .single();
    if (error) throw new Error(`Could not load company planning settings: ${error.message}`);
    if (typeof data?.po_wise_planning_enabled !== 'boolean') {
      throw new Error('Company PO-wise planning setting is unavailable. Run migration 014 in the Supabase SQL Editor.');
    }
    return data.po_wise_planning_enabled;
  }

  async function setSetting(enabled) {
    if (typeof enabled !== 'boolean') throw new Error('Choose whether PO-wise planning should be enabled.');
    const companyId = getCompanyId();
    const client = await getClient();
    const { error } = await client.from('companies')
      .update({ po_wise_planning_enabled: enabled })
      .eq('id', companyId)
      .select('id')
      .single();
    if (error) throw new Error(`Could not save company planning settings: ${error.message}`);
  }

  async function listAllPlans() {
    const companyId = getCompanyId();
    const client = await getClient();
    const plans = await loadRows(
      client.from('production_plans')
        .select('*')
        .eq('company_id', companyId)
        .is('ppc_deallocated_at', null)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true }),
      'production plans'
    );
    const creatorIds = [...new Set(plans.map(plan => plan.created_by).filter(Boolean))];
    const creators = creatorIds.length
      ? await loadRows(
        client.from('profiles')
          .select('id, full_name, email')
          .eq('company_id', companyId)
          .in('id', creatorIds),
        'production plan creators'
      )
      : [];
    const creatorNames = new Map(creators.map(creator => [
      creator.id,
      creator.full_name || creator.email || ''
    ]));
    return plans.map(plan => ({
      ...plan,
      creator_name: creatorNames.get(plan.created_by) || ''
    }));
  }

  async function listFactoryManpowerPlans() {
    const companyId = getCompanyId();
    const client = await getClient();
    return loadRows(
      client.from('factory_manpower_plans')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false }),
      'factory manpower plans'
    );
  }

  async function listFactoryAllocationPlanLinks() {
    const companyId = getCompanyId();
    const client = await getClient();
    return loadRows(
      client.from('production_plans')
        .select('id, factory_allocation_id, approval_status')
        .eq('company_id', companyId)
        .not('factory_allocation_id', 'is', null)
        .order('created_at', { ascending: false }),
      'production plans linked to factory allocations'
    );
  }

  async function assertFactoryAllocationHasNoProductionPlan(client, companyId, allocationId) {
    const { data, error } = await client.from('production_plans')
      .select('id')
      .eq('company_id', companyId)
      .eq('factory_allocation_id', allocationId)
      .limit(1)
      .maybeSingle();
    if (error) {
      throw new Error(`Could not verify the linked Production Plan lock: ${error.message}`);
    }
    if (data) {
      throw new Error('Locked · Production Plan already saved.');
    }
  }

  async function saveFactoryManpowerPlan(planData) {
    const companyId = getCompanyId();
    const allocationId = planData?.factory_allocation_id;
    if (!allocationId) throw new Error('Select a factory allocation before saving manpower.');
    const client = await getClient();
    if (Number(planData.planned_quantity) === 0) {
      await assertFactoryAllocationHasNoProductionPlan(client, companyId, allocationId);
    }
    const { data, error } = await client.from('factory_manpower_plans')
      .upsert({ ...planData, company_id: companyId }, {
        onConflict: 'company_id,factory_allocation_id'
      })
      .select('*')
      .single();
    if (error) throw new Error(`Could not save manpower plan: ${error.message}`);
    return data;
  }

  async function deleteFactoryManpowerPlan(allocationId) {
    const companyId = getCompanyId();
    if (!allocationId) throw new Error('Select a factory allocation before deleting its manpower plan.');
    const client = await getClient();
    await assertFactoryAllocationHasNoProductionPlan(client, companyId, allocationId);
    const { data, error } = await client.from('factory_manpower_plans')
      .delete()
      .eq('company_id', companyId)
      .eq('factory_allocation_id', allocationId)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Could not delete manpower plan: ${error.message}`);
    if (!data) throw new Error('This manpower plan no longer exists. Refresh the table and try again.');
    return data;
  }

  async function countPlans() {
    const companyId = getCompanyId();
    const client = await getClient();
    const plans = await loadRows(
      client.from('production_plans')
        .select('id')
        .eq('company_id', companyId)
        .order('id', { ascending: true }),
      'production plans'
    );
    return plans.length;
  }

  async function resetCompanyPlanning() {
    getCompanyId();
    if (window.hasPermission?.('production_planning_edit') !== true) {
      throw new Error('You do not have permission to reset production planning.');
    }
    const client = await getClient();
    const { data, error } = await client.rpc('reset_current_company_production_planning');
    if (error) {
      throw new Error(`Could not reset production planning: ${error.message}`);
    }
    if (!data || typeof data !== 'object') {
      throw new Error('The production planning reset did not return a confirmation.');
    }
    return data;
  }

  async function listPlansForWipReport(filters = {}) {
    const companyId = getCompanyId();
    const client = await getClient();
    let query = client.from('production_plans')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true });
    if (filters.startDate) query = query.gte('start_date', filters.startDate);
    if (filters.endDate) query = query.lte('start_date', filters.endDate);
    if (filters.style && filters.style !== 'all') query = query.eq('style', filters.style);
    return loadRows(query, 'production plans for WIP report');
  }

  async function savePlan(planData, planId) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Could not verify plan creator: ${userError.message}`);
    const scopedPlan = {
      ...planData,
      company_id: companyId,
      ...(user?.id ? { created_by: user.id } : {})
    };
    if (planId) {
      const { data, error } = await client.from('production_plans')
        .update(scopedPlan)
        .eq('id', planId)
        .eq('company_id', companyId)
        .select()
        .single();
      if (error) throw new Error(`Could not update production plan: ${error.message}`);
      return data;
    }
    const { data, error } = await client.from('production_plans')
      .insert([scopedPlan])
      .select()
      .single();
    if (error) throw new Error(`Could not save production plan: ${error.message}`);
    return data;
  }

  function normalizeDateOnly(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    if (!match) return '';
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (date.getUTCFullYear() !== Number(match[1]) ||
        date.getUTCMonth() !== Number(match[2]) - 1 ||
        date.getUTCDate() !== Number(match[3])) return '';
    return `${match[1]}-${match[2]}-${match[3]}`;
  }

  async function syncFactoryAllocationPlannedPcd(allocationId, plannedPcdValue) {
    if (!allocationId) throw new Error('The saved Production Plan has no linked factory allocation.');
    const plannedPcd = normalizeDateOnly(plannedPcdValue);
    if (!plannedPcd) throw new Error('The saved Production Plan has no valid cutting start date.');

    const companyId = getCompanyId();
    const client = await getClient();
    const { data: allocation, error: loadError } = await client.from('factory_allocations')
      .select('est_pcd_date')
      .eq('id', allocationId)
      .eq('company_id', companyId)
      .single();
    if (loadError) throw new Error(`Could not load the linked factory allocation: ${loadError.message}`);

    const estdPcd = normalizeDateOnly(allocation.est_pcd_date);
    const variance = estdPcd
      ? Math.round((Date.parse(`${plannedPcd}T00:00:00Z`) - Date.parse(`${estdPcd}T00:00:00Z`)) / 86400000)
      : 0;
    const { data, error } = await client.from('factory_allocations')
      .update({ planned_pcd: plannedPcd, variance })
      .eq('id', allocationId)
      .eq('company_id', companyId)
      .select('id, planned_pcd, variance')
      .single();
    if (error) throw new Error(`Could not sync Planned PCD to the factory allocation: ${error.message}`);
    return data;
  }

  function getAllocationTenantScope() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    if (typeof window.tenantContext.getSelectedUnitId !== 'function') {
      throw new Error('Manufacturing-unit information is unavailable. Refresh the application and try again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    const unitId = window.tenantContext.getSelectedUnitId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    if (!unitId) throw new Error('Select one manufacturing unit before splitting an order.');
    return { companyId, unitId };
  }

  async function createFactoryAllocationSplit(parentAllocationId, splitQuantity, purchaseOrderId) {
    if (!parentAllocationId) throw new Error('Select a parent allocation to split.');
    if (!Number.isInteger(splitQuantity) || splitQuantity <= 0) {
      throw new Error('Enter a whole split quantity greater than zero.');
    }
    const scope = getAllocationTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('create_factory_allocation_split', {
      p_parent_allocation_id: parentAllocationId,
      p_split_quantity: splitQuantity,
      p_purchase_order_id: purchaseOrderId || null,
      p_unit_id: scope.unitId
    });
    if (error) {
      throw new Error(`Could not create the factory allocation split: ${error.message}`);
    }
    if (!data || !data.id) {
      throw new Error('The database did not confirm the allocation split. Refresh and verify the order before retrying.');
    }
    return data;
  }

  async function resetFactoryAllocationGroup(parentAllocationId, orderQuantity) {
    if (!parentAllocationId) throw new Error('Select an allocation group to reset.');
    if (!Number.isSafeInteger(orderQuantity) || orderQuantity <= 0) {
      throw new Error('The current Style Order quantity must be a positive whole number.');
    }
    const scope = getAllocationTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('reset_factory_allocation_group_fresh', {
      p_parent_allocation_id: parentAllocationId,
      p_order_quantity: orderQuantity,
      p_unit_id: scope.unitId
    });
    if (error) {
      throw new Error(`Could not reset the allocation group to the current Style Order quantity: ${error.message}`);
    }
    if (!data?.allocation || data.allocation.status !== 'pending' ||
        Number(data.allocation.order_quantity) !== orderQuantity) {
      throw new Error('The database did not confirm the fresh allocation reset. Refresh and verify the order.');
    }
    return data;
  }

  async function listFactoryAllocationMidrunHoldBalances(allocationIds) {
    const ids = [...new Set((allocationIds || []).filter(Boolean))];
    if (!ids.length) return [];
    const companyId = getCompanyId();
    const client = await getClient();
    const holds = [];
    for (let offset = 0; offset < ids.length; offset += pageSize) {
      const chunk = ids.slice(offset, offset + pageSize);
      holds.push(...await loadRows(
        client.from('factory_allocation_midrun_holds')
          .select('held_allocation_id, order_quantity, produced_quantity, held_quantity')
          .eq('company_id', companyId)
          .in('held_allocation_id', chunk)
          .order('decided_at', { ascending: false }),
        'mid-run hold balance quantities'
      ));
    }
    return holds;
  }

  async function deleteFactoryAllocationSplit(allocationId) {
    if (!allocationId) throw new Error('Select a split allocation to delete.');
    const scope = getAllocationTenantScope();
    const client = await getClient();
    const { data, error } = await client.rpc('delete_factory_allocation_split', {
      p_child_allocation_id: allocationId,
      p_unit_id: scope.unitId
    });
    if (error) {
      throw new Error(`Could not delete the factory allocation split: ${error.message}`);
    }
    if (data !== true) throw new Error('The split could not be deleted. Refresh the allocation and try again.');
    return true;
  }

  async function listApprovals() {
    const companyId = getCompanyId();
    const client = await getClient();
    const storedPlans = await loadRows(
      client.from('production_plans')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true }),
      'production plans for approval review'
    );
    const purchaseOrderIds = [...new Set(storedPlans.map(plan => plan.purchase_order_id).filter(Boolean))];
    const reviewerIds = [...new Set(storedPlans.map(plan => plan.reviewed_by).filter(Boolean))];
    const reviewers = reviewerIds.length
      ? await loadRows(
        client.from('profiles')
          .select('id, full_name, email')
          .eq('company_id', companyId)
          .in('id', reviewerIds),
        'production plan reviewers'
      )
      : [];
    const reviewersById = new Map(reviewers.map(reviewer => [
      reviewer.id,
      reviewer.full_name || reviewer.email || 'Reviewer'
    ]));
    const plans = storedPlans.map(plan => ({
      ...plan,
      reviewer_name: reviewersById.get(plan.reviewed_by) || ''
    }));
    if (!purchaseOrderIds.length) {
      return { plans, purchaseOrders: [], poColorRows: [], allPOPlans: storedPlans };
    }

    const [purchaseOrders, poColorRows] = await Promise.all([
      loadRows(
        client.from('purchase_orders')
          .select('id, po_number, total_quantity')
          .eq('company_id', companyId)
          .in('id', purchaseOrderIds),
        'purchase orders for style plan approvals'
      ),
      loadRows(
        client.from('po_color_quantities')
          .select('po_id, color, total_quantity')
          .eq('company_id', companyId)
          .in('po_id', purchaseOrderIds),
        'PO color quantities for style plan approvals'
      )
    ]);
    return { plans, purchaseOrders, poColorRows, allPOPlans: storedPlans };
  }

  async function submitPlanForReview(planId) {
    if (!planId) throw new Error('Select a production plan to submit.');
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Could not verify plan creator: ${userError.message}`);
    const { error } = await client.from('production_plans')
      .update({
        approval_status: 'pending',
        approval_requested_at: new Date().toISOString(),
        approval_comment: null,
        reviewed_by: user?.id || null,
        reviewed_at: null
      })
      .eq('id', planId)
      .eq('company_id', companyId)
      .select('id')
      .single();
    if (error) throw new Error(`Could not submit the style plan for review: ${error.message}`);
  }

  async function reviewPlan(planId, status, comment) {
    if (!['approved', 'pending', 'rejected', 'changes_requested'].includes(status)) {
      throw new Error('Choose a valid style plan review action.');
    }
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: { user }, error: userError } = await client.auth.getUser();
    if (userError) throw new Error(`Could not verify reviewer: ${userError.message}`);
    let query = client.from('production_plans')
      .update({
        approval_status: status,
        approval_comment: comment || null,
        reviewed_by: user?.id || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', planId)
      .eq('company_id', companyId);
    if (status === 'pending') query = query.eq('approval_status', 'approved');
    const { error } = await query.select('id').single();
    if (error) throw new Error(`Could not update style plan approval: ${error.message}`);
  }

  async function deletePlan(planId) {
    if (!planId) throw new Error('Select a production plan to delete.');
    const companyId = getCompanyId();
    const client = await getClient();
    const scope = getAllocationTenantScope();
    const { data: plan, error: planError } = await client.from('production_plans')
      .select('id, factory_allocation_id, purchase_order_id')
      .eq('id', planId)
      .eq('company_id', companyId)
      .maybeSingle();
    if (planError) throw new Error(`Could not load the production plan before deletion: ${planError.message}`);
    if (!plan) throw new Error('The selected production plan is no longer available.');

    if (plan.factory_allocation_id) {
      const { data: allocation, error: allocationError } = await client.from('factory_allocations')
        .select('id, parent_allocation_id, style_order_id, unit_id')
        .eq('id', plan.factory_allocation_id)
        .eq('company_id', companyId)
        .maybeSingle();
      if (allocationError) throw new Error(`Could not load the linked factory allocation: ${allocationError.message}`);
      if (allocation) {
        const parentAllocationId = allocation.parent_allocation_id || allocation.id;
        let currentOrderQuantity = 0;
        if (allocation.style_order_id) {
          const { data: styleOrder, error: styleOrderError } = await client.from('style_orders')
            .select('order_quantity')
            .eq('id', allocation.style_order_id)
            .eq('company_id', companyId)
            .maybeSingle();
          if (styleOrderError) throw new Error(`Could not load the linked Style Order: ${styleOrderError.message}`);
          currentOrderQuantity = Number(styleOrder?.order_quantity || 0);
        }
        if (!currentOrderQuantity) {
          const { data: parentAllocation, error: parentError } = await client.from('factory_allocations')
            .select('original_order_quantity, order_quantity')
            .eq('id', parentAllocationId)
            .eq('company_id', companyId)
            .maybeSingle();
          if (parentError) throw new Error(`Could not load the allocation quantity: ${parentError.message}`);
          currentOrderQuantity = Number(parentAllocation?.original_order_quantity || parentAllocation?.order_quantity || 0);
        }
        if (Number.isSafeInteger(currentOrderQuantity) && currentOrderQuantity > 0) {
          try {
            const { error: resetError } = await client.rpc('reset_factory_allocation_group_fresh', {
              p_parent_allocation_id: parentAllocationId,
              p_order_quantity: currentOrderQuantity,
              p_unit_id: scope.unitId
            });
            if (resetError) throw resetError;
          } catch (resetError) {
            const { data: parentGroup, error: parentGroupError } = await client.from('factory_allocations')
              .select('id')
              .eq('id', parentAllocationId)
              .eq('company_id', companyId)
              .maybeSingle();
            if (parentGroupError) throw new Error(`Could not load the allocation group: ${parentGroupError.message}`);
            if (!parentGroup) throw new Error('The linked allocation group is no longer available.');

            const { error: childResetError } = await client.from('factory_allocations')
              .update({
                status: 'cancelled',
                order_quantity: 0,
                allocation_quantity: 0,
                factory_name: '',
                floor_name: '',
                lines_required: 0,
                start_date: null,
                end_date: null,
                planned_pcd: null,
                daily_output: 0
              })
              .eq('parent_allocation_id', parentAllocationId)
              .eq('company_id', companyId);
            if (childResetError) throw new Error(`Could not cancel split allocations: ${childResetError.message}`);

            const { error: parentResetError } = await client.from('factory_allocations')
              .update({
                unit_id: allocation.unit_id || scope.unitId,
                original_order_quantity: currentOrderQuantity,
                order_quantity: currentOrderQuantity,
                allocation_quantity: 0,
                factory_name: '',
                floor_name: '',
                lines_required: 0,
                start_date: null,
                end_date: null,
                planned_pcd: null,
                daily_output: 0,
                variance: 0,
                status: 'pending',
                fabric_cutting_status: null,
                trims_status: null,
                packing_status: null,
                ppc_notification_type: 'none',
                ppc_notification_status: 'none',
                ppc_decided_by: null,
                ppc_decided_at: null
              })
              .eq('id', parentAllocationId)
              .eq('company_id', companyId);
            if (parentResetError) throw new Error(`Could not return the allocation to fresh/unallocated state: ${parentResetError.message}`);

            await client.from('production_plans')
              .update({ factory_allocation_id: null })
              .eq('company_id', companyId)
              .in('factory_allocation_id', [
                parentAllocationId,
                ...(plan.factory_allocation_id ? [plan.factory_allocation_id] : [])
              ])
              .then(() => {});
          }
        }
      }
    }

    const { error } = await client.from('production_plans')
      .delete()
      .eq('id', planId)
      .eq('company_id', companyId);
    if (error) throw new Error(`Could not delete production plan: ${error.message}`);
  }

  window.productionPlanningApi = {
    getSetting,
    setSetting,
    listForStyle,
    listForStyles,
    listFactoryAllocationPurchaseOrders,
    listFactoryAllocationStyleColors,
    syncFactoryAllocationColor,
    listPurchaseOrdersByIds,
    listAllPlans,
    listFactoryManpowerPlans,
    listFactoryAllocationPlanLinks,
    saveFactoryManpowerPlan,
    deleteFactoryManpowerPlan,
    countPlans,
    resetCompanyPlanning,
    listPlansForWipReport,
    savePlan,
    syncFactoryAllocationPlannedPcd,
    createFactoryAllocationSplit,
    resetFactoryAllocationGroup,
    listFactoryAllocationMidrunHoldBalances,
    deleteFactoryAllocationSplit,
    listApprovals,
    submitPlanForReview,
    reviewPlan,
    deletePlan
  };
})();
