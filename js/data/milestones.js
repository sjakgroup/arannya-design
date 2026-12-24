(function () {
  const pageSize = 500;
  const validCategories = ['PPM Readiness', 'Shipment Readiness'];
  const validStyleDates = ['None', 'Est. PCD Date', 'Ex-Factory Date', 'FOB Date'];
  const validCalculationReferences = ['', 'Order Confirmation Date', 'PCD Date', 'FOB Date'];

  const defaultMilestones = [
    { name: 'Order Confirmation', category: 'PPM Readiness', default_offset_days: 0, default_direction: 'before', default_reference_date: 'PCD Date', date_calculation_reference: '', required_by_default: true, default_for_new_card: false, display_order: 1 },
    { name: 'Lab Dip Approval', category: 'PPM Readiness', default_offset_days: 5, default_direction: 'after', default_reference_date: 'PCD Date', date_calculation_reference: 'Order Confirmation Date', required_by_default: true, default_for_new_card: false, display_order: 2 },
    { name: 'PCD', category: 'Shipment Readiness', default_offset_days: 7, default_direction: 'after', default_reference_date: 'PCD Date', date_calculation_reference: 'PCD Date', required_by_default: true, default_for_new_card: false, display_order: 2 },
    { name: 'Fabric In-House', category: 'PPM Readiness', default_offset_days: 30, default_direction: 'after', default_reference_date: 'PCD Date', date_calculation_reference: 'Order Confirmation Date', required_by_default: true, default_for_new_card: false, display_order: 3 },
    { name: 'Trim In-House', category: 'PPM Readiness', default_offset_days: 5, default_direction: 'before', default_reference_date: 'PCD Date', date_calculation_reference: 'PCD Date', required_by_default: true, default_for_new_card: false, display_order: 4 },
    { name: 'PP Sample Approval', category: 'PPM Readiness', default_offset_days: 7, default_direction: 'before', default_reference_date: 'PCD Date', date_calculation_reference: 'PCD Date', required_by_default: true, default_for_new_card: false, display_order: 5 },
    { name: 'Cutting Start', category: 'Shipment Readiness', default_offset_days: 0, default_direction: 'before', default_reference_date: 'PCD Date', date_calculation_reference: '', required_by_default: true, default_for_new_card: false, display_order: 6 },
    { name: 'Production Complete', category: 'Shipment Readiness', default_offset_days: 0, default_direction: 'before', default_reference_date: 'FOB Date', date_calculation_reference: '', required_by_default: true, default_for_new_card: false, display_order: 7 },
    { name: 'Final Inspection', category: 'Shipment Readiness', default_offset_days: 0, default_direction: 'before', default_reference_date: 'FOB Date', date_calculation_reference: '', required_by_default: true, default_for_new_card: false, display_order: 8 },
    { name: 'Shipment', category: 'Shipment Readiness', default_offset_days: 5, default_direction: 'after', default_reference_date: 'FOB Date', date_calculation_reference: 'FOB Date', required_by_default: true, default_for_new_card: false, display_order: 9, is_system: true },
    { name: 'PPM Complete', category: 'PPM Readiness', default_offset_days: 0, default_direction: 'before', default_reference_date: 'PCD Date', date_calculation_reference: 'PCD Date', required_by_default: true, default_for_new_card: false, display_order: 999, is_system: true },
    { name: 'Shipment Complete', category: 'Shipment Readiness', default_offset_days: 5, default_direction: 'before', default_reference_date: 'FOB Date', date_calculation_reference: 'FOB Date', required_by_default: true, default_for_new_card: false, display_order: 999, is_system: true }
  ];

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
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

  function loadCompanyTable(client, companyId, tableName, orderColumn) {
    return loadRows(
      client.from(tableName)
        .select('*')
        .eq('company_id', companyId)
        .order(orderColumn, { ascending: true })
        .order('id', { ascending: true }),
      tableName
    );
  }

  async function load(options) {
    const companyId = getCompanyId();
    const client = await getClient();
    const [
      buyers,
      buyerDepartments,
      departments,
      styleTypes,
      cards,
      cardRules
    ] = await Promise.all([
      loadCompanyTable(client, companyId, 'customers', 'name'),
      loadCompanyTable(client, companyId, 'customer_departments', 'name'),
      loadCompanyTable(client, companyId, 'departments', 'name'),
      loadCompanyTable(client, companyId, 'style_types', 'display_order'),
      loadCompanyTable(client, companyId, 'buyer_lead_time_cards', 'created_at'),
      loadCompanyTable(client, companyId, 'buyer_lead_time_card_milestones', 'display_order')
    ]);
    let definitions = await loadCompanyTable(client, companyId, 'milestone_definitions', 'display_order');

    if (options?.seedDefaults !== false) {
      let definitionsChanged = false;
      const existingNames = new Set(definitions.map(definition => definition.name.toLocaleLowerCase()));
      const missingMilestones = defaultMilestones.filter(definition =>
        !existingNames.has(definition.name.toLocaleLowerCase())
      );
      if (missingMilestones.length) {
        const { error } = await client.from('milestone_definitions').upsert(
          missingMilestones.map(definition => ({
            ...definition,
            company_id: companyId,
            is_system: definition.is_system === true,
            is_active: true
          })),
          { onConflict: 'company_id,name', ignoreDuplicates: true }
        );
        if (error) throw new Error(`Could not initialize milestone definitions: ${error.message}`);
        definitionsChanged = true;
      }

      const legacyShipment = definitions.find(definition =>
        definition.name === 'Shipment' &&
        definition.is_system &&
        Number(definition.default_offset_days) === 10 &&
        definition.default_direction === 'before' &&
        definition.default_reference_date === 'FOB Date' &&
        !definition.date_calculation_reference
      );
      if (legacyShipment) {
        const { error } = await client.from('milestone_definitions')
          .update({
            default_offset_days: 5,
            default_direction: 'after',
            default_reference_date: 'FOB Date',
            date_calculation_reference: 'FOB Date',
            display_order: 9
          })
          .eq('company_id', companyId)
          .eq('id', legacyShipment.id);
        if (error) throw new Error(`Could not update the default Shipment milestone: ${error.message}`);
        definitionsChanged = true;
      }

      if (definitionsChanged) {
        definitions = await loadCompanyTable(client, companyId, 'milestone_definitions', 'display_order');
      }
    }
    if (!definitions.length && options?.seedDefaults !== false) {
      throw new Error('No milestone definitions are available for this company.');
    }

    const departmentNames = new Map(departments.map(department => [department.id, department.name]));
    const buyersById = new Map(buyers.map(buyer => [buyer.id, buyer]));
    const buyerDepartmentsById = new Map(buyerDepartments.map(department => [department.id, department]));
    const styleTypesById = new Map(styleTypes.map(styleType => [styleType.id, styleType]));
    const usedDefinitionIds = new Set(cardRules.map(rule => rule.milestone_definition_id));
    const definitionsById = new Map();
    const milestoneDefinitions = definitions.map(definition => {
      const legacyDepartmentMatches = definition.responsible_department_id
        ? []
        : departments.filter(department => department.name === definition.department_name);
      const responsibleDepartmentId = definition.responsible_department_id
        || (legacyDepartmentMatches.length === 1 ? legacyDepartmentMatches[0].id : null);
      const withDepartment = {
        ...definition,
        responsible_department_id: responsibleDepartmentId,
        department_name: departmentNames.get(responsibleDepartmentId)
          || definition.department_name
          || '',
        is_used: usedDefinitionIds.has(definition.id)
      };
      definitionsById.set(definition.id, withDepartment);
      return withDepartment;
    });

    const rulesByCardId = new Map();
    cardRules.forEach(rule => {
      if (!rulesByCardId.has(rule.card_id)) rulesByCardId.set(rule.card_id, []);
      const definition = definitionsById.get(rule.milestone_definition_id);
      rulesByCardId.get(rule.card_id).push({
        ...rule,
        name: definition?.name || 'Unavailable milestone',
        category: definition?.category || '',
        departmentName: definition?.department_name || '',
        responsible_department_id: definition?.responsible_department_id || null
      });
    });

    return {
      buyers,
      buyerDepartments,
      departments,
      styleTypes,
      milestoneDefinitions,
      cards: cards.map(card => ({
        ...card,
        buyerName: buyersById.get(card.customer_id)?.name || 'Unavailable buyer',
        departmentName: card.department_id
          ? buyerDepartmentsById.get(card.department_id)?.name || 'Unavailable department'
          : 'All Departments',
        styleTypeName: styleTypesById.get(card.style_type_id)?.name || 'Unavailable garment type',
        milestones: (rulesByCardId.get(card.id) || [])
          .sort((left, right) => left.display_order - right.display_order)
      }))
    };
  }

  async function saveCard(card) {
    const companyId = getCompanyId();
    const client = await getClient();
    if (!card || !card.customer_id || !card.style_type_id) {
      throw new Error('Select a buyer and garment type before saving.');
    }
    if (!Array.isArray(card.milestones)) {
      throw new Error('Milestone rules are unavailable. Reload the page and try again.');
    }

    const { data, error } = await client.rpc('save_buyer_lead_time_card', {
      p_card_id: card.id || null,
      p_customer_id: card.customer_id,
      p_department_id: card.department_id || null,
      p_style_type_id: card.style_type_id,
      p_pre_prod_days: Number(card.pre_prod_days),
      p_production_days: Number(card.production_days),
      p_finishing_dispatch_days: Number(card.finishing_dispatch_days),
      p_status: card.status || 'active',
      p_milestones: card.milestones.map((rule, displayOrder) => ({
        milestone_id: rule.milestone_definition_id,
        offset_days: Number(rule.offset_days),
        direction: rule.direction,
        reference_date: rule.reference_date,
        is_required: Boolean(rule.is_required),
        display_order: displayOrder
      }))
    });
    if (error) throw new Error(`Could not save buyer lead-time card: ${error.message}`);
    if (typeof data !== 'string' || !data) {
      throw new Error('The saved buyer lead-time card did not return an ID.');
    }
    return data;
  }

  async function resolveForActivity(customerId, departmentId, styleTypeId) {
    if (!customerId || !styleTypeId) {
      throw new Error('Buyer and garment type are required to load buyer lead time.');
    }
    const { cards } = await load();
    const matchingCards = cards.filter(card =>
      card.customer_id === customerId
      && card.style_type_id === styleTypeId
      && card.status === 'active'
    );
    if (departmentId) {
      const departmentCard = matchingCards.find(card => card.department_id === departmentId);
      if (departmentCard) return departmentCard;
    }
    return matchingCards.find(card => card.department_id === null) || null;
  }

  function buildPayload(input, companyId) {
    const name = String(input?.name || '').trim();
    const category = String(input?.category || '');
    const linkedStyleDate = String(input?.linked_style_date || 'None');
    const dateCalculationReference = String(input?.date_calculation_reference || '');
    const offsetDays = Number(input?.default_offset_days);
    const displayOrder = Number(input?.display_order);
    const direction = String(input?.default_direction || '');
    const departmentId = input?.responsible_department_id || null;

    if (!name) throw new Error('Enter a milestone name.');
    if (!validCategories.includes(category)) throw new Error('Choose a valid milestone category.');
    if (!validStyleDates.includes(linkedStyleDate)) throw new Error('Choose a valid linked style date.');
    if (!validCalculationReferences.includes(dateCalculationReference)) throw new Error('Choose a valid reference date.');
    if (!Number.isInteger(offsetDays) || offsetDays < 0 || offsetDays > 365) {
      throw new Error('Days offset must be a whole number between 0 and 365.');
    }
    if (!Number.isInteger(displayOrder) || displayOrder < 0) {
      throw new Error('Display order must be a whole number greater than or equal to zero.');
    }
    if (!['before', 'after'].includes(direction)) throw new Error('Choose whether the target is before or after its reference date.');

    return {
      company_id: companyId,
      name,
      category,
      linked_style_date: linkedStyleDate,
      responsible_department_id: departmentId,
      department_name: String(input?.department_name || ''),
      description: String(input?.description || '').trim(),
      required_by_default: Boolean(input?.required_by_default),
      assigned_person_only: Boolean(input?.assigned_person_only),
      date_calculation_reference: dateCalculationReference,
      default_offset_days: offsetDays,
      default_direction: direction,
      default_reference_date: ['PCD Date', 'FOB Date'].includes(dateCalculationReference)
        ? dateCalculationReference
        : 'PCD Date',
      default_for_new_card: Boolean(input?.default_for_new_card),
      display_order: displayOrder
    };
  }

  async function create(input) {
    const companyId = getCompanyId();
    const client = await getClient();
    const payload = buildPayload(input, companyId);
    const { data, error } = await client.from('milestone_definitions')
      .insert({ ...payload, is_active: true, is_system: false })
      .select('*')
      .single();
    if (error) throw new Error(`Could not create milestone: ${error.message}`);
    if (!data?.id) throw new Error('The created milestone did not return an ID.');
    return data;
  }

  async function update(id, input) {
    const companyId = getCompanyId();
    const client = await getClient();
    if (!id) throw new Error('Select a milestone to update.');
    const { data: existing, error: existingError } = await client.from('milestone_definitions')
      .select('id,is_system,default_for_new_card')
      .eq('company_id', companyId)
      .eq('id', id)
      .single();
    if (existingError) throw new Error(`Could not load milestone for update: ${existingError.message}`);
    if (!existing) throw new Error('The milestone was not found in your company.');
    if (existing.is_system) throw new Error('System milestones cannot be edited.');

    const payload = {
      ...buildPayload(input, companyId),
      default_for_new_card: Boolean(existing.default_for_new_card)
    };
    const { data, error } = await client.from('milestone_definitions')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(`Could not update milestone: ${error.message}`);
    if (!data?.id) throw new Error('The updated milestone did not return an ID.');
    return data;
  }

  async function remove(id) {
    const companyId = getCompanyId();
    const client = await getClient();
    if (!id) throw new Error('Select a milestone to delete.');
    const { data: existing, error: existingError } = await client.from('milestone_definitions')
      .select('id,is_system')
      .eq('company_id', companyId)
      .eq('id', id)
      .single();
    if (existingError) throw new Error(`Could not load milestone for deletion: ${existingError.message}`);
    if (!existing) throw new Error('The milestone was not found in your company.');
    if (existing.is_system) throw new Error('System milestones cannot be deleted.');

    const { data: references, error: referenceError } = await client.from('buyer_lead_time_card_milestones')
      .select('id')
      .eq('company_id', companyId)
      .eq('milestone_definition_id', id)
      .limit(1);
    if (referenceError) throw new Error(`Could not check milestone usage: ${referenceError.message}`);
    if (references?.length) {
      throw new Error('This milestone is used by a buyer lead-time card and cannot be deleted.');
    }

    const { data, error } = await client.from('milestone_definitions')
      .delete()
      .eq('company_id', companyId)
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw new Error(`Could not delete milestone: ${error.message}`);
    if (!data?.id) throw new Error('The milestone could not be confirmed as deleted.');
  }

  window.milestonesApi = { load, saveCard, resolveForActivity, create, update, remove };
})();
