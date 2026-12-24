(function () {
  const pageSize = 500;

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    return window.tenantContext.getCompanyId();
  }

  function getClient() {
    const client = window.supabaseClient || window.supabase;
    if (!client || typeof client.from !== 'function') {
      throw new Error('Database connection is unavailable.');
    }
    return client;
  }

  async function loadRows(query, label) {
    const rows = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw new Error(`${label} could not be loaded: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }

  function normalizeMilestoneName(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function getRelevantRule(card, rules, definitionsById) {
    const cardRules = rules.filter((rule) => rule.card_id === card.id);
    const priorities = [
      (name) => name.includes('exfactory'),
      (name) => name.includes('preshipment'),
      (name) => name.includes('finalinspection')
    ];
    for (const matchesName of priorities) {
      const rule = cardRules.find((candidate) =>
        matchesName(normalizeMilestoneName(definitionsById.get(candidate.milestone_definition_id)))
      );
      if (rule) return rule;
    }
    return null;
  }

  async function getDateContext(order) {
    const companyId = getCompanyId();
    const client = getClient();
    if (!order || !order.customerId) {
      throw new Error('Select a customer before confirming this order.');
    }

    const customers = await loadRows(
      client.from('customers')
        .select('id, fob_buffer_days')
        .eq('company_id', companyId)
        .eq('id', order.customerId)
        .order('id', { ascending: true }),
      'Customer FOB buffer'
    );
    const customer = customers[0] || null;
    if (!customer || customer.fob_buffer_days === null || !Number.isInteger(Number(customer.fob_buffer_days)) || Number(customer.fob_buffer_days) < 0) {
      throw new Error('This customer has no valid FOB buffer. Apply migration 082 and update the customer record.');
    }

    const styleTypes = await loadRows(
      client.from('style_types')
        .select('id, code, name, production_lead_time')
        .eq('company_id', companyId)
        .order('display_order', { ascending: true })
        .order('id', { ascending: true }),
      'Style types'
    );
    const styleType = styleTypes.find((item) =>
      item.code === order.styleType || item.name === order.styleType
    );

    let milestoneOffsetDays = 0;
    let milestoneConfigured = false;
    if (styleType) {
      const [cards, departments] = await Promise.all([
        loadRows(
          client.from('buyer_lead_time_cards')
            .select('id, department_id')
            .eq('company_id', companyId)
            .eq('customer_id', order.customerId)
            .eq('style_type_id', styleType.id)
            .eq('status', 'active')
            .order('created_at', { ascending: true })
            .order('id', { ascending: true }),
          'Buyer milestone templates'
        ),
        loadRows(
          client.from('customer_departments')
            .select('id, name')
            .eq('company_id', companyId)
            .eq('customer_id', order.customerId)
            .eq('is_active', true)
            .order('name', { ascending: true })
            .order('id', { ascending: true }),
          'Customer departments'
        )
      ]);
      if (cards.length) {
        const cardIds = cards.map((card) => card.id);
        const rules = await loadRows(
          client.from('buyer_lead_time_card_milestones')
            .select('card_id, milestone_definition_id, offset_days, display_order')
            .eq('company_id', companyId)
            .in('card_id', cardIds)
            .order('display_order', { ascending: true })
            .order('id', { ascending: true }),
          'Buyer milestone rules'
        );
        const definitionIds = [...new Set(rules.map((rule) => rule.milestone_definition_id))];
        const definitions = definitionIds.length
          ? await loadRows(
            client.from('milestone_definitions')
              .select('id, name')
              .eq('company_id', companyId)
              .in('id', definitionIds)
              .order('id', { ascending: true }),
            'Milestone definitions'
          )
          : [];
        const definitionsById = new Map(definitions.map((definition) => [definition.id, definition.name]));
        const department = departments.find((item) =>
          (order.departmentId && item.id === order.departmentId)
          || item.name === order.department
        );
        const departmentCard = department
          ? cards.find((card) => card.department_id === department.id)
          : null;
        const allDepartmentsCard = cards.find((card) => card.department_id === null);
        const cardsToCheck = departmentCard && departmentCard !== allDepartmentsCard
          ? [departmentCard, allDepartmentsCard].filter(Boolean)
          : [allDepartmentsCard].filter(Boolean);

        for (const card of cardsToCheck) {
          const rule = getRelevantRule(card, rules, definitionsById);
          if (!rule) continue;
          const offset = Number(rule.offset_days);
          if (!Number.isInteger(offset) || offset < 0) {
            throw new Error('The matching buyer milestone has an invalid day offset.');
          }
          milestoneOffsetDays = offset;
          milestoneConfigured = true;
          break;
        }
      }
    }

    const leadTime = Number(styleType && styleType.production_lead_time);
    return {
      fobBufferDays: Number(customer.fob_buffer_days),
      milestoneOffsetDays,
      milestoneConfigured,
      leadTimeDays: Number.isInteger(leadTime) && leadTime > 0 ? leadTime : null
    };
  }

  function isDateOnly(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  async function confirmOrder(styleOrderId, values) {
    const companyId = getCompanyId();
    const client = getClient();
    const quantity = Number(values.orderQuantity);
    const fobPrice = Number(values.fobPriceEur);
    const exchangeRate = Number(values.exchangeRate);
    const margin = values.estimatedGrossMarginPerPcInr === '' || values.estimatedGrossMarginPerPcInr == null
      ? null
      : Number(values.estimatedGrossMarginPerPcInr);

    if (!styleOrderId) throw new Error('The selected style order is unavailable.');
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Order Quantity must be greater than zero.');
    if (!Number.isFinite(fobPrice) || fobPrice <= 0) throw new Error('FOB Price must be greater than zero.');
    if (!isDateOnly(values.orderConfirmationDate)) throw new Error('Enter a valid Order Confirmation Date.');
    if (!isDateOnly(values.fobDate)) throw new Error('Enter a valid FOB Date.');
    if (!isDateOnly(values.exFactoryDate)) throw new Error('Ex-Factory Date could not be calculated.');
    if (values.estPcdDate && !isDateOnly(values.estPcdDate)) throw new Error('Enter a valid Est PCD Date.');
    if (margin !== null && !Number.isFinite(margin)) throw new Error('Gross Margin / pc must be a valid INR amount.');

    const existingRows = await loadRows(
      client.from('style_orders')
        .select('*')
        .eq('company_id', companyId)
        .eq('id', styleOrderId)
        .order('id', { ascending: true }),
      'Style order'
    );
    const existing = existingRows[0] || null;
    if (!existing) throw new Error('The selected style order was not found in your company.');
    if (!('order_confirmed_at' in existing)) {
      throw new Error('Apply migration 083 in the Supabase SQL Editor to record the actual confirmation timestamp.');
    }
    const currentStage = String(existing.order_stage || '').toLowerCase().replace(/[\s_]+/g, '-');
    if (['confirmed', 'confirmed-order', 'confirm-order'].includes(currentStage)) {
      throw new Error('This style order is already confirmed. Refresh the planner and try again.');
    }

    const metadata = existing.merchandising_meta && typeof existing.merchandising_meta === 'object'
      ? { ...existing.merchandising_meta }
      : {};
    metadata.estimatedGrossMarginPerPcInr = margin;
    metadata.estPcdDateOverride = Boolean(values.estPcdDateOverride);

    const update = {
      order_quantity: quantity,
      fob_price: fobPrice,
      order_confirmation_date: values.orderConfirmationDate,
      fob_date: values.fobDate,
      ex_factory_date: values.exFactoryDate,
      est_pcd_date: values.estPcdDate || null,
      order_stage: 'confirmed',
      status: 'active',
      merchandising_meta: metadata
    };
    if ('quantity' in existing) update.quantity = quantity;
    if ('number_of_pcs' in existing) update.number_of_pcs = quantity;
    if ('fob_currency' in existing) update.fob_currency = 'EUR';
    if ('exchange_rate' in existing && Number.isFinite(exchangeRate) && exchangeRate >= 0) {
      update.exchange_rate = exchangeRate;
    }
    if ('updated_at' in existing) update.updated_at = new Date().toISOString();

    const { data, error } = await client.from('style_orders')
      .update(update)
      .eq('company_id', companyId)
      .eq('id', styleOrderId)
      .select('*')
      .range(0, 0);
    if (error) throw new Error(`Order confirmation could not be saved: ${error.message}`);
    if (!data?.[0] || data[0].order_stage !== 'confirmed' || !data[0].order_confirmed_at) {
      throw new Error('The database did not confirm the style order update. Refresh and verify the order.');
    }

    return {
      orderQuantity: quantity,
      fobPriceEur: fobPrice,
      orderConfirmationDate: values.orderConfirmationDate,
      fobDate: values.fobDate,
      exFactoryDate: values.exFactoryDate,
      estPcdDate: values.estPcdDate || '',
      estimatedGrossMarginPerPcInr: margin,
      estPcdDateOverride: Boolean(values.estPcdDateOverride),
      exchangeRate: Number.isFinite(exchangeRate) ? exchangeRate : 0,
      orderConfirmedAt: data[0].order_confirmed_at,
      status: 'Confirm Order'
    };
  }

  window.orderConfirmationData = { getDateContext, confirmOrder };
})();
