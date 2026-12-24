(function () {
  const pageSize = 500;
  const confirmedStages = ['confirmed', 'complete', 'completed'];
  const createsForValues = ['whole_style', 'each_colorway', 'each_fabric'];
  const dueRuleValues = ['after_order_confirmation', 'before_fob_date'];
  const approvedByValues = ['Buyer', 'Internal', 'Agency'];
  const standardTypes = [
    { name: 'E-COM SAMPLE', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 1 },
    { name: 'FIT Sample approval', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 1 },
    { name: 'GCS Approval', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 3, samples_reusable: true },
    { name: 'Photo Shoot Sample', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 1 },
    { name: 'pilot sample approval', category: 'Samples & Fits', approved_by: 'Internal', due_days: 35, samples_required: 1, samples_reusable: true },
    { name: 'PP sample approval', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 2 },
    { name: 'PPM/Size set approval', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 1 },
    { name: 'shipment sample approval', category: 'Samples & Fits', approved_by: 'Buyer', due_days: 35, samples_required: 2 },
    { name: 'Bulk Fabric/lot Approval', category: 'Fabric & colour', approved_by: 'Buyer', due_days: 30, samples_required: 1 },
    { name: 'FOB approval', category: 'Fabric & colour', approved_by: 'Buyer', due_days: 50, samples_required: 1 },
    { name: 'Lab Dip Approval', category: 'Fabric & colour', approved_by: 'Buyer', due_days: 15, samples_required: 1, auto_add_on_confirm: true },
    { name: 'print/Emb. approval', category: 'Trims & embellishment', approved_by: 'Buyer', due_days: 30, samples_required: 1, critical_before_ppm: true },
    { name: 'trims approval', category: 'Trims & embellishment', approved_by: 'Buyer', due_days: 30, samples_required: 1 },
    { name: 'FPT approval', category: 'Lab tests', approved_by: 'Buyer', due_days: 45, samples_required: 1 },
    { name: 'GPT Sample', category: 'Lab tests', approved_by: 'Buyer', due_days: 25, samples_required: 2 },
    { name: 'In-line Inspection', category: 'Inspections & audits', approved_by: 'Buyer', due_days: 30, samples_required: 1 }
  ].map(type => ({
    customer_id: null,
    creates_for: 'whole_style',
    auto_add_on_confirm: false,
    critical_before_ppm: false,
    due_rule: 'after_order_confirmation',
    samples_reusable: false,
    instructions: '',
    is_active: true,
    ...type
  }));

  function getCompanyId() {
    if (!window.tenantContext || typeof window.tenantContext.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    return companyId;
  }

  async function getClient() {
    if (typeof window.ensureSupabaseClient !== 'function') {
      throw new Error('Database connection is unavailable.');
    }
    const client = await window.ensureSupabaseClient();
    if (!client || typeof client.from !== 'function') {
      throw new Error('Database connection is unavailable. Refresh and retry.');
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

  function companyRows(client, companyId, table, columns, orderColumn) {
    return loadRows(
      client.from(table)
        .select(columns)
        .eq('company_id', companyId)
        .order(orderColumn, { ascending: true })
        .order('id', { ascending: true }),
      table
    );
  }

  function companyOrderRows(client, companyId, styleOrderId) {
    return loadRows(
      client.from('style_order_approvals')
        .select('id, company_id, style_order_id, approval_type_id, scope_type, scope_key, scope_label, status, approved_at, approved_by, remarks, added_manually, due_date, department_id, assigned_to, description, samples_submitted, submitted_files, approved_files, activity_history, created_at, updated_at')
        .eq('company_id', companyId)
        .eq('style_order_id', styleOrderId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      'style order approvals'
    );
  }

  async function loadWorkspace() {
    const companyId = getCompanyId();
    const client = await getClient();
    const [types, customers, orders] = await Promise.all([
      companyRows(
        client,
        companyId,
        'approval_types',
        'id, company_id, customer_id, name, category, approved_by, creates_for, auto_add_on_confirm, critical_before_ppm, due_days, due_rule, samples_required, samples_reusable, instructions, is_active, created_at, updated_at',
        'category'
      ),
      companyRows(client, companyId, 'customers', 'id, name, is_active', 'name'),
      loadRows(
        client.from('style_orders')
          .select('id, company_id, style_number, style_name, customer_id, customer, season, color, order_stage, order_confirmation_date, fob_date, order_quantity')
          .eq('company_id', companyId)
          .in('order_stage', confirmedStages)
          .order('style_number', { ascending: true })
          .order('id', { ascending: true }),
        'confirmed style orders'
      )
    ]);
    return { types, customers, orders };
  }

  function normalizeType(input) {
    const name = String(input?.name || '').trim();
    const category = String(input?.category || '').trim();
    const dueDays = Number(input?.due_days);
    const samplesRequired = Number(input?.samples_required);
    if (!name) throw new Error('Enter an approval name.');
    if (name.length > 120) throw new Error('Approval names must be 120 characters or fewer.');
    if (!category) throw new Error('Enter an approval category.');
    if (category.length > 80) throw new Error('Categories must be 80 characters or fewer.');
    if (!approvedByValues.includes(input.approved_by)) throw new Error('Choose a valid approval authority.');
    if (!createsForValues.includes(input.creates_for)) throw new Error('Choose what the approval applies to.');
    if (!dueRuleValues.includes(input.due_rule)) throw new Error('Choose a valid due-date rule.');
    if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 180) {
      throw new Error('Due days must be a whole number between 0 and 180.');
    }
    if (!Number.isInteger(samplesRequired) || samplesRequired < 0 || samplesRequired > 50) {
      throw new Error('Samples required must be a whole number between 0 and 50.');
    }
    const instructions = String(input.instructions || '').trim();
    if (instructions.length > 2000) throw new Error('Instructions must be 2,000 characters or fewer.');
    return {
      customer_id: input.customer_id || null,
      name,
      category,
      approved_by: input.approved_by,
      creates_for: input.creates_for,
      auto_add_on_confirm: Boolean(input.auto_add_on_confirm),
      critical_before_ppm: Boolean(input.critical_before_ppm),
      due_days: dueDays,
      due_rule: input.due_rule,
      samples_required: samplesRequired,
      samples_reusable: Boolean(input.samples_reusable),
      instructions,
      is_active: input.is_active !== false
    };
  }

  async function createType(input) {
    const companyId = getCompanyId();
    const client = await getClient();
    const payload = { ...normalizeType(input), company_id: companyId };
    const { data, error } = await client.from('approval_types')
      .insert(payload)
      .select('id')
      .single();
    if (error) throw new Error(`Approval type could not be created: ${error.message}`);
    if (!data?.id) throw new Error('The saved approval type did not return an ID.');
    return data.id;
  }

  async function addStandardTypes() {
    const companyId = getCompanyId();
    const client = await getClient();
    const existingTypes = await companyRows(
      client,
      companyId,
      'approval_types',
      'name, category',
      'category'
    );
    const existingKeys = new Set(existingTypes.map(type =>
      `${String(type.category || '').trim().toLowerCase()}\u0000${String(type.name || '').trim().toLowerCase()}`
    ));
    const missingTypes = standardTypes.filter(type =>
      !existingKeys.has(`${type.category.toLowerCase()}\u0000${type.name.toLowerCase()}`)
    );
    if (!missingTypes.length) return 0;

    const rows = missingTypes.map(type => ({
      ...normalizeType(type),
      company_id: companyId
    }));
    const { data, error } = await client.from('approval_types')
      .insert(rows)
      .select('id');
    if (error) throw new Error(`Standard approval activities could not be added: ${error.message}`);
    if (!data || data.length !== rows.length) {
      throw new Error('Not all standard approval activities were added. Refresh and check the approval types.');
    }
    return data.length;
  }

  async function updateType(id, input) {
    if (!id) throw new Error('Select an approval type to update.');
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('approval_types')
      .update({ ...normalizeType(input), updated_at: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Approval type could not be updated: ${error.message}`);
    if (!data?.id) throw new Error('No matching approval type was updated. Refresh and retry.');
  }

  async function setTypeActive(id, isActive) {
    const companyId = getCompanyId();
    const client = await getClient();
    const { data, error } = await client.from('approval_types')
      .update({ is_active: Boolean(isActive), updated_at: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Approval type status could not be changed: ${error.message}`);
    if (!data?.id) throw new Error('No matching approval type was updated. Refresh and retry.');
  }

  async function getOrder(client, companyId, styleOrderId, allowUnconfirmed) {
    const { data, error } = await client.from('style_orders')
      .select('id, company_id, style_number, style_name, customer_id, customer, season, color, order_stage, order_confirmation_date, fob_date, order_quantity')
      .eq('company_id', companyId)
      .eq('id', styleOrderId)
      .maybeSingle();
    if (error) throw new Error(`Style order could not be loaded: ${error.message}`);
    if (!data) throw new Error('The selected style order was not found in your company.');
    if (!allowUnconfirmed && !confirmedStages.includes(String(data.order_stage || '').toLowerCase())) {
      throw new Error('Approvals are available only for confirmed or completed style orders.');
    }
    return data;
  }

  function dueDateFor(type, order) {
    const base = type.due_rule === 'before_fob_date'
      ? order.fob_date
      : order.order_confirmation_date;
    const dateValue = String(base || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return null;
    const date = new Date(`${dateValue}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + (type.due_rule === 'before_fob_date'
      ? -Number(type.due_days || 0)
      : Number(type.due_days || 0)));
    return date.toISOString().slice(0, 10);
  }

  async function getActorId(client) {
    if (!client.auth || typeof client.auth.getUser !== 'function') {
      throw new Error('The signed-in user could not be verified. Sign in again and retry.');
    }
    const { data, error } = await client.auth.getUser();
    if (error) throw new Error(`The signed-in user could not be verified: ${error.message}`);
    const userId = data?.user?.id;
    if (!userId) throw new Error('The signed-in user could not be verified. Sign in again and retry.');
    return userId;
  }

  async function validateAssignment(client, companyId, departmentId, assignedTo) {
    if (departmentId) {
      const { data, error } = await client.from('departments')
        .select('id')
        .eq('company_id', companyId)
        .eq('id', departmentId)
        .eq('is_active', true)
        .maybeSingle();
      if (error) throw new Error(`Departments could not be checked: ${error.message}`);
      if (!data) throw new Error('Choose an active department from your company.');
    }
    if (assignedTo) {
      const { data, error } = await client.from('profiles')
        .select('id')
        .eq('company_id', companyId)
        .eq('id', assignedTo)
        .maybeSingle();
      if (error) throw new Error(`Company users could not be checked: ${error.message}`);
      if (!data) throw new Error('Choose a user from your company.');
    }
  }

  async function loadScopes(client, companyId, order, createsFor) {
    if (createsFor === 'whole_style') {
      return [{ scope_type: 'whole_style', scope_key: 'whole', scope_label: 'Whole style' }];
    }
    if (createsFor === 'each_colorway') {
      const colors = await loadRows(
        client.from('color_variants')
          .select('id, name')
          .eq('style_order_id', order.id)
          .order('id', { ascending: true }),
        'style colorways'
      );
      if (!colors.length) throw new Error('No color variants are set up for this style order.');
      return colors.map(color => ({
        scope_type: 'colorway',
        scope_key: color.id,
        scope_label: String(color.name || '').trim() || 'Unnamed colorway'
      }));
    }
    const materials = await loadRows(
      client.from('style_order_material_requirements')
        .select('id, material_name')
        .eq('company_id', companyId)
        .eq('style_order_id', order.id)
        .order('material_name', { ascending: true })
        .order('id', { ascending: true }),
      'style order fabrics'
    );
    const uniqueMaterials = new Map();
    materials.forEach(material => {
      const name = String(material.material_name || '').trim();
      const key = name.toLowerCase();
      if (name && !uniqueMaterials.has(key)) {
        uniqueMaterials.set(key, {
          scope_type: 'fabric',
          scope_key: material.id,
          scope_label: name
        });
      }
    });
    if (!uniqueMaterials.size) throw new Error('No style order fabric requirements are set up for this order.');
    return [...uniqueMaterials.values()];
  }

  async function addTemplateInstances(client, companyId, order, template, addedManually) {
    const scopes = await loadScopes(client, companyId, order, template.creates_for);
    const rows = scopes.map(scope => ({
      company_id: companyId,
      style_order_id: order.id,
      approval_type_id: template.id,
      ...scope,
      due_date: dueDateFor(template, order),
      added_manually: Boolean(addedManually)
    }));
    const { error } = await client.from('style_order_approvals')
      .upsert(rows, {
        onConflict: 'company_id,style_order_id,approval_type_id,scope_type,scope_key',
        ignoreDuplicates: true
      });
    if (error) throw new Error(`Style order approvals could not be generated: ${error.message}`);
  }

  async function loadForOrder(styleOrderId) {
    if (!styleOrderId) throw new Error('Select a confirmed style order.');
    const companyId = getCompanyId();
    const client = await getClient();
    const [order, types] = await Promise.all([
      getOrder(client, companyId, styleOrderId, true),
      companyRows(
        client,
        companyId,
        'approval_types',
        'id, company_id, customer_id, name, category, approved_by, creates_for, auto_add_on_confirm, critical_before_ppm, due_days, due_rule, samples_required, samples_reusable, instructions, is_active',
        'category'
      )
    ]);
    const isConfirmed = confirmedStages.includes(String(order.order_stage || '').toLowerCase());
    const applicableTypes = isConfirmed ? types.filter(type =>
      type.is_active !== false
      && type.auto_add_on_confirm
      && (!type.customer_id || type.customer_id === order.customer_id)
    ) : [];
    for (const type of applicableTypes) {
      await addTemplateInstances(client, companyId, order, type, false);
    }
    const rows = await companyOrderRows(client, companyId, order.id);
    return { order, types, rows };
  }

  async function addOptionalToOrder(styleOrderId, approvalTypeId) {
    if (!styleOrderId || !approvalTypeId) throw new Error('Select a style order and optional approval type.');
    const companyId = getCompanyId();
    const client = await getClient();
    const [order, templateResult] = await Promise.all([
      getOrder(client, companyId, styleOrderId),
      client.from('approval_types')
        .select('id, customer_id, creates_for, auto_add_on_confirm, is_active')
        .eq('company_id', companyId)
        .eq('id', approvalTypeId)
        .maybeSingle()
    ]);
    if (templateResult.error) throw new Error(`Approval type could not be loaded: ${templateResult.error.message}`);
    const template = templateResult.data;
    if (!template || template.is_active === false) throw new Error('The selected approval type is unavailable or inactive.');
    if (template.auto_add_on_confirm) throw new Error('This approval is already configured to add automatically.');
    if (template.customer_id && template.customer_id !== order.customer_id) {
      throw new Error('This approval type is not configured for the selected buyer.');
    }
    await addTemplateInstances(client, companyId, order, template, true);
  }

  async function setOrderApprovalStatus(id, status) {
    if (!id || !['pending', 'approved'].includes(status)) {
      throw new Error('Choose a valid approval status.');
    }
    const companyId = getCompanyId();
    const client = await getClient();
    let approvedBy = null;
    let approvedAt = null;
    if (status === 'approved') {
      if (!client.auth || typeof client.auth.getUser !== 'function') {
        throw new Error('The signed-in user could not be verified. Sign in again and retry.');
      }
      const { data, error: authError } = await client.auth.getUser();
      if (authError) throw new Error(`The signed-in user could not be verified: ${authError.message}`);
      approvedBy = data?.user?.id || null;
      if (!approvedBy) throw new Error('The signed-in user could not be verified. Sign in again and retry.');
      approvedAt = new Date().toISOString();
    }
    const { data, error } = await client.from('style_order_approvals')
      .update({
        status,
        approved_at: approvedAt,
        approved_by: approvedBy,
        updated_at: new Date().toISOString()
      })
      .eq('company_id', companyId)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Approval status could not be saved: ${error.message}`);
    if (!data?.id) throw new Error('No matching approval was updated. Refresh and retry.');
  }

  async function loadAssignmentOptions() {
    const companyId = getCompanyId();
    const client = await getClient();
    const departments = await companyRows(client, companyId, 'departments', 'id, name, is_active', 'name');
    let profiles = [];
    let profilesError = '';
    try {
      profiles = await companyRows(client, companyId, 'profiles', 'id, full_name', 'full_name');
    } catch (error) {
      profilesError = error instanceof Error ? error.message : 'Company users could not be loaded.';
    }
    return {
      departments: departments.filter(department => department.is_active !== false),
      profiles: profiles.filter(profile => String(profile.full_name || '').trim()),
      profilesError
    };
  }

  async function addApprovalToOrder(styleOrderId, approvalTypeId, options) {
    if (!styleOrderId || !approvalTypeId) throw new Error('Select an approval type and style order.');
    const companyId = getCompanyId();
    const client = await getClient();
    const [order, typeResult] = await Promise.all([
      getOrder(client, companyId, styleOrderId, true),
      client.from('approval_types')
        .select('id, customer_id, name, category, approved_by, creates_for, critical_before_ppm, due_days, due_rule, is_active')
        .eq('company_id', companyId)
        .eq('id', approvalTypeId)
        .maybeSingle()
    ]);
    if (typeResult.error) throw new Error(`Approval type could not be loaded: ${typeResult.error.message}`);
    const type = typeResult.data;
    if (!type || type.is_active === false) throw new Error('The selected approval type is unavailable or inactive.');
    if (type.customer_id && type.customer_id !== order.customer_id) {
      throw new Error('This approval type is not configured for the selected buyer.');
    }

    const scopeType = options?.creates_for || type.creates_for;
    if (!createsForValues.includes(scopeType)) throw new Error('Choose a valid approval scope.');
    const dueDate = String(options?.due_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(`${dueDate}T00:00:00Z`))) {
      throw new Error('Choose a valid due date.');
    }
    const departmentId = options?.department_id || null;
    const assignedTo = options?.assigned_to || null;
    await validateAssignment(client, companyId, departmentId, assignedTo);
    const description = String(options?.description || '').trim();
    if (description.length > 2000) throw new Error('Description must be 2,000 characters or fewer.');

    const scopes = await loadScopes(client, companyId, order, scopeType);
    const actorId = await getActorId(client);
    const now = new Date().toISOString();
    const rows = scopes.map(scope => ({
      company_id: companyId,
      style_order_id: order.id,
      approval_type_id: type.id,
      ...scope,
      status: 'pending',
      due_date: dueDate,
      department_id: departmentId,
      assigned_to: assignedTo,
      description,
      added_manually: true,
      activity_history: [{
        action: 'Added manually',
        occurred_at: now,
        actor_user_id: actorId
      }]
    }));
    const { data, error } = await client.from('style_order_approvals')
      .upsert(rows, {
        onConflict: 'company_id,style_order_id,approval_type_id,scope_type,scope_key',
        ignoreDuplicates: true
      })
      .select('id');
    if (error) throw new Error(`Approval could not be added to the style order: ${error.message}`);
    return data?.length || 0;
  }

  async function deleteManualApproval(id) {
    if (!id) throw new Error('Select a style order approval to delete.');
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: current, error: loadError } = await client.from('style_order_approvals')
      .select('id, added_manually, submitted_files, approved_files')
      .eq('company_id', companyId)
      .eq('id', id)
      .maybeSingle();
    if (loadError) throw new Error(`Approval could not be loaded: ${loadError.message}`);
    if (!current) throw new Error('This approval is no longer available. Refresh and retry.');
    if (current.added_manually !== true) throw new Error('Only manually added approvals can be deleted.');

    const files = [
      ...(Array.isArray(current.submitted_files) ? current.submitted_files : []),
      ...(Array.isArray(current.approved_files) ? current.approved_files : [])
    ];
    const filePaths = [];
    for (const file of files) {
      const path = typeof file?.path === 'string' ? file.path : '';
      if (!path) continue;
      if (!path.startsWith(`${companyId}/`)) {
        throw new Error('This approval contains a file outside your company and cannot be deleted.');
      }
      filePaths.push(path);
    }

    const { data, error } = await client.from('style_order_approvals')
      .delete()
      .eq('company_id', companyId)
      .eq('id', id)
      .eq('added_manually', true)
      .select('id')
      .maybeSingle();
    if (error) throw new Error(`Approval could not be deleted: ${error.message}`);
    if (!data?.id) throw new Error('This approval changed before it could be deleted. Refresh and retry.');

    let fileCleanupError = '';
    if (filePaths.length) {
      if (!client.storage || typeof client.storage.from !== 'function') {
        fileCleanupError = 'Approval was deleted, but its files could not be removed because file storage is unavailable.';
      } else {
        const { error: cleanupError } = await client.storage.from('style-order-approval-files').remove(filePaths);
        if (cleanupError) {
          fileCleanupError = `Approval was deleted, but its files could not be removed: ${cleanupError.message}`;
        }
      }
    }
    return { fileCleanupError };
  }

  function validateFiles(files) {
    const allowedExtensions = /\.(pdf|jpe?g|png|webp|doc|docx|xls|xlsx)$/i;
    for (const file of files) {
      if (typeof File === 'undefined' || !(file instanceof File)) {
        throw new Error('Choose a valid file to upload.');
      }
      if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} exceeds the 25 MB file limit.`);
      if (!allowedExtensions.test(file.name)) {
        throw new Error(`${file.name} is not a supported file type.`);
      }
    }
  }

  async function uploadApprovalFiles(client, companyId, styleOrderId, approvalId, files, actorId) {
    if (!files.length) return [];
    if (!client.storage || typeof client.storage.from !== 'function') {
      throw new Error('Approval file storage is unavailable. Apply the approval workflow migration and retry.');
    }
    validateFiles(files);
    const uploaded = [];
    if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') {
      throw new Error('Secure file identifiers are unavailable in this browser.');
    }
    const mimeTypes = {
      pdf: 'application/pdf',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
    try {
      for (const file of files) {
        const safeName = file.name.replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-120) || 'attachment';
        const objectPath = `${companyId}/${styleOrderId}/${approvalId}/${crypto.randomUUID()}-${safeName}`;
        const extension = file.name.split('.').pop().toLowerCase();
        const contentType = file.type || mimeTypes[extension];
        const { error } = await client.storage.from('style-order-approval-files')
          .upload(objectPath, file, { upsert: false, contentType });
        if (error) throw new Error(`Could not upload ${file.name}: ${error.message}`);
        uploaded.push({
          path: objectPath,
          name: file.name,
          size: file.size,
          type: contentType,
          uploaded_at: new Date().toISOString(),
          uploaded_by: actorId
        });
      }
      return uploaded;
    } catch (error) {
      if (uploaded.length) {
        const { error: cleanupError } = await client.storage.from('style-order-approval-files')
          .remove(uploaded.map(file => file.path));
        if (cleanupError) {
          throw new Error(`${error instanceof Error ? error.message : 'File upload failed.'} Cleanup also failed: ${cleanupError.message}`);
        }
      }
      throw error;
    }
  }

  async function recordOrderApprovalAction(id, input) {
    if (!id) throw new Error('Select a style order approval.');
    const status = input?.status;
    if (!['pending', 'submitted', 'approved', 'rejected'].includes(status)) {
      throw new Error('Choose a valid approval status.');
    }
    const companyId = getCompanyId();
    const client = await getClient();
    const { data: current, error: loadError } = await client.from('style_order_approvals')
      .select('id, company_id, style_order_id, status, approved_at, approved_by, remarks, samples_submitted, submitted_files, approved_files, activity_history, updated_at')
      .eq('company_id', companyId)
      .eq('id', id)
      .maybeSingle();
    if (loadError) throw new Error(`Approval could not be loaded: ${loadError.message}`);
    if (!current) throw new Error('This approval is no longer available. Refresh and retry.');

    const actorId = await getActorId(client);
    const notes = String(input?.notes || '').trim();
    if (notes.length > 2000) throw new Error('Notes must be 2,000 characters or fewer.');
    const samplesSubmitted = input?.samples_submitted == null
      ? Number(current.samples_submitted || 0)
      : Number(input.samples_submitted);
    if (!Number.isInteger(samplesSubmitted) || samplesSubmitted < 0 || samplesSubmitted > 100) {
      throw new Error('Samples submitted must be a whole number between 0 and 100.');
    }
    const files = Array.from(input?.files || []);
    const uploadedFiles = await uploadApprovalFiles(
      client,
      companyId,
      current.style_order_id,
      id,
      files,
      actorId
    );
    const fileField = input?.file_kind === 'approved' ? 'approved_files' : 'submitted_files';
    const nextFiles = [...(current[fileField] || []), ...uploadedFiles];
    const occurredAt = new Date().toISOString();
    const history = Array.isArray(current.activity_history) ? current.activity_history : [];
    const actionLabel = status === 'submitted'
      ? input?.action_label === 'resubmitted' ? 'Resubmitted for approval' : 'Submitted for approval'
      : status === 'approved'
        ? 'Approved'
        : status === 'rejected'
          ? 'Rejected'
          : 'Reopened as pending';
    const event = {
      action: input?.decision ? `${actionLabel}: ${String(input.decision).slice(0, 80)}` : actionLabel,
      occurred_at: occurredAt,
      actor_user_id: actorId,
      notes,
      file_names: uploadedFiles.map(file => file.name)
    };
    const update = {
      status,
      approved_at: status === 'approved' ? occurredAt : null,
      approved_by: status === 'approved' ? actorId : null,
      samples_submitted: samplesSubmitted,
      [fileField]: nextFiles,
      activity_history: [...history, event],
      remarks: notes ? `${String(current.remarks || '').trim()}${current.remarks ? '\n' : ''}${notes}`.slice(0, 2000) : current.remarks || '',
      updated_at: occurredAt
    };
    try {
      const { data, error } = await client.from('style_order_approvals')
        .update(update)
        .eq('company_id', companyId)
        .eq('id', id)
        .eq('updated_at', current.updated_at)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(`Approval status could not be saved: ${error.message}`);
      if (!data?.id) throw new Error('This approval changed while you were editing it. Refresh and retry.');
    } catch (error) {
      if (uploadedFiles.length) {
        const { error: cleanupError } = await client.storage.from('style-order-approval-files')
          .remove(uploadedFiles.map(file => file.path));
        if (cleanupError) {
          throw new Error(`${error instanceof Error ? error.message : 'Approval could not be saved.'} Uploaded files could not be cleaned up: ${cleanupError.message}`);
        }
      }
      throw error;
    }
  }

  async function createApprovalFileUrl(path) {
    const companyId = getCompanyId();
    if (typeof path !== 'string' || !path.startsWith(`${companyId}/`)) {
      throw new Error('This file is not available in your company.');
    }
    const client = await getClient();
    const { data, error } = await client.storage.from('style-order-approval-files')
      .createSignedUrl(path, 60);
    if (error) throw new Error(`Approval file could not be opened: ${error.message}`);
    if (!data?.signedUrl) throw new Error('Approval file link could not be created.');
    return data.signedUrl;
  }

  window.approvalManagementData = {
    loadWorkspace,
    createType,
    addStandardTypes,
    updateType,
    setTypeActive,
    loadForOrder,
    addOptionalToOrder,
    setOrderApprovalStatus,
    loadAssignmentOptions,
    addApprovalToOrder,
    deleteManualApproval,
    recordOrderApprovalAction,
    createApprovalFileUrl
  };
})();
