(function () {
  function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const state = {
    initialized: false,
    loading: false,
    data: null,
    view: 'buyer-cards',
    selectedCardId: null,
    orderDate: localDateString(new Date()),
    editingId: null,
    cardDraft: null,
    ruleDraftId: null
  };

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function root() {
    return document.getElementById('milestones-page');
  }

  function showMessage(message, isError) {
    const element = root()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
    if (isError && typeof window.showToast === 'function') window.showToast(message, 'error');
  }

  function selectedCard() {
    return state.data?.cards.find(card => card.id === state.selectedCardId) || null;
  }

  function addDays(value, days) {
    const date = new Date(`${value}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(days));
    return date.toISOString().slice(0, 10);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(date);
  }

  function filteredCards() {
    const page = root();
    const search = (page?.querySelector('[data-card-filter="search"]')?.value || '').trim().toLowerCase();
    const buyerId = page?.querySelector('[data-card-filter="buyer"]')?.value || '';
    return state.data.cards.filter(card => {
      const matchesBuyer = !buyerId || card.customer_id === buyerId;
      const searchable = `${card.buyerName} ${card.departmentName} ${card.styleTypeName}`.toLowerCase();
      return matchesBuyer && (!search || searchable.includes(search));
    });
  }

  function renderBuyerOptions() {
    const page = root();
    const filter = page?.querySelector('[data-card-filter="buyer"]');
    const select = page?.querySelector('[data-form="card"] [name="customer_id"]');
    if (!filter || !select) return;
    const previousFilter = filter.value;
    const previousBuyer = select.value;
    const allBuyers = state.data.buyers;
    const buyerOptions = allBuyers.map(buyer =>
      `<option value="${escapeHtml(buyer.id)}">${escapeHtml(buyer.name)}</option>`
    ).join('');
    const activeBuyers = allBuyers.filter(buyer => buyer.is_active !== false);
    filter.innerHTML = `<option value="">All Buyers</option>${buyerOptions}`;
    select.innerHTML = `<option value="">Select buyer</option>${activeBuyers.map(buyer =>
      `<option value="${escapeHtml(buyer.id)}">${escapeHtml(buyer.name)}${buyer.is_active === false ? ' (Inactive)' : ''}</option>`
    ).join('')}`;
    filter.value = previousFilter;
    select.value = previousBuyer;
    renderBuyerDepartments(select.value);
  }

  function renderBuyerDepartments(customerId, selectedDepartmentId) {
    const select = root()?.querySelector('[data-form="card"] [name="department_id"]');
    if (!select) return;
    const departments = state.data.buyerDepartments.filter(department =>
      department.customer_id === customerId
      && (department.is_active !== false || department.id === selectedDepartmentId)
    );
    select.innerHTML = `<option value="">All Departments</option>${departments.map(department =>
      `<option value="${escapeHtml(department.id)}">${escapeHtml(department.name)}</option>`
    ).join('')}`;
    select.value = selectedDepartmentId || '';
  }

  function renderStyleTypes(selectedId) {
    const select = root()?.querySelector('[data-form="card"] [name="style_type_id"]');
    if (!select) return;
    const styleTypes = state.data.styleTypes.filter(item => String(item.status || '').toLowerCase() === 'active');
    select.innerHTML = `<option value="">Select garment type</option>${styleTypes.map(item =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    ).join('')}`;
    select.value = selectedId || '';
  }

  function renderCardList() {
    const page = root();
    const holder = page?.querySelector('[data-role="buyer-card-list"]');
    if (!holder) return;
    const cards = filteredCards();
    page.querySelector('[data-role="buyer-card-count"]').textContent = String(cards.length);
    if (!cards.length) {
      holder.innerHTML = `<div class="buyer-lead-time-list-empty">${
        state.data.cards.length
          ? 'No buyer cards match these filters.'
          : 'No buyer lead-time cards have been created yet.'
      }${state.data.cards.length ? '' : '<br><button type="button" class="milestones-button milestones-button-primary" data-action="create-card">Create first buyer card</button>'}</div>`;
      return;
    }

    holder.innerHTML = cards.map(card => {
      const totalDays = Number(card.pre_prod_days) + Number(card.production_days) + Number(card.finishing_dispatch_days);
      const selectedClass = card.id === state.selectedCardId ? ' is-selected' : '';
      const preProdWidth = (Number(card.pre_prod_days) / totalDays) * 100;
      const productionWidth = (Number(card.production_days) / totalDays) * 100;
      const dispatchWidth = (Number(card.finishing_dispatch_days) / totalDays) * 100;
      return `<button type="button" class="buyer-lead-time-card${selectedClass}" data-action="select-card" data-card-id="${escapeHtml(card.id)}" aria-pressed="${card.id === state.selectedCardId}">
        <span class="buyer-lead-time-card-top"><span><span class="buyer-lead-time-card-title">${escapeHtml(card.buyerName)}</span><span class="buyer-lead-time-card-meta">${escapeHtml(card.departmentName)} · ${escapeHtml(card.styleTypeName)}</span></span><span class="buyer-lead-time-card-days">${escapeHtml(totalDays)}<small> days</small></span></span>
        <span class="buyer-lead-time-phase-bar" aria-hidden="true"><span style="width:${preProdWidth}%"></span><span style="width:${productionWidth}%"></span><span style="width:${dispatchWidth}%"></span></span>
        <span class="buyer-lead-time-card-phase-labels"><span>Pre-prod ${escapeHtml(card.pre_prod_days)}d</span><span>Production ${escapeHtml(card.production_days)}d</span><span>Dispatch ${escapeHtml(card.finishing_dispatch_days)}d</span></span>
        <span class="buyer-lead-time-card-footer"><span>${card.milestones.length} buyer-specific rules</span><span class="buyer-lead-time-badge${card.status === 'active' ? '' : ' is-inactive'}">${escapeHtml(card.status)}</span></span>
      </button>`;
    }).join('');
  }

  function ruleTargetDate(rule, pcdDate, fobDate) {
    const reference = rule.reference_date === 'FOB Date' ? fobDate : pcdDate;
    return addDays(reference, (rule.direction === 'before' ? -1 : 1) * Number(rule.offset_days));
  }

  function renderBuyerDetail() {
    const page = root();
    const holder = page?.querySelector('[data-role="buyer-detail"]');
    const card = selectedCard();
    if (!holder) return;
    if (!card) {
      holder.innerHTML = '<div class="buyer-lead-time-detail-empty"><strong>Select a buyer card</strong><br>Each card has its own lead-time phases and milestone dates.</div>';
      return;
    }

    const totalDays = Number(card.pre_prod_days) + Number(card.production_days) + Number(card.finishing_dispatch_days);
    const pcdDate = addDays(state.orderDate, Number(card.pre_prod_days));
    const fobDate = addDays(state.orderDate, totalDays);
    const rules = [...card.milestones].sort((left, right) => left.display_order - right.display_order);
    const rows = rules.length ? rules.map(rule => `<tr>
      <td><strong class="milestones-name">${escapeHtml(rule.name)}</strong></td>
      <td><span class="milestones-category-badge${rule.category === 'PPM Readiness' ? ' is-ppm' : ' is-shipment'}">${escapeHtml(rule.category)}</span></td>
      <td>${escapeHtml(rule.departmentName || '—')}</td>
      <td><span class="milestones-badge ${rule.is_required ? 'is-required' : 'is-optional'}">${rule.is_required ? 'Required' : 'Optional'}</span></td>
      <td><input class="buyer-lead-time-rule-control" type="number" min="0" max="120" value="${escapeHtml(rule.offset_days)}" aria-label="Days offset for ${escapeHtml(rule.name)}" data-rule-id="${escapeHtml(rule.id)}" data-rule-field="offset_days"></td>
      <td><select class="buyer-lead-time-rule-control" aria-label="Timing for ${escapeHtml(rule.name)}" data-rule-id="${escapeHtml(rule.id)}" data-rule-field="direction"><option value="before"${rule.direction === 'before' ? ' selected' : ''}>Before</option><option value="after"${rule.direction === 'after' ? ' selected' : ''}>After</option></select></td>
      <td><select class="buyer-lead-time-rule-control" aria-label="Reference date for ${escapeHtml(rule.name)}" data-rule-id="${escapeHtml(rule.id)}" data-rule-field="reference_date"><option value="PCD Date"${rule.reference_date === 'PCD Date' ? ' selected' : ''}>PCD</option><option value="FOB Date"${rule.reference_date === 'FOB Date' ? ' selected' : ''}>FOB</option></select></td>
      <td><span class="buyer-lead-time-rule-date">${escapeHtml(formatDate(ruleTargetDate(rule, pcdDate, fobDate)))}</span></td>
      <td><label class="milestones-inline-checkbox"><input type="checkbox" data-rule-id="${escapeHtml(rule.id)}" data-rule-field="is_required"${rule.is_required ? ' checked' : ''}><span>Required</span></label></td>
      <td><button type="button" class="milestones-icon-button is-danger" data-action="remove-card-rule" data-rule-id="${escapeHtml(rule.id)}" aria-label="Remove ${escapeHtml(rule.name)}">&times;</button></td>
    </tr>`).join('') : '<tr><td colspan="10" class="buyer-lead-time-table-empty">No milestones configured for this buyer card.</td></tr>';

    holder.innerHTML = `<header class="buyer-lead-time-detail-header">
      <div><h2>${escapeHtml(card.buyerName)} · ${escapeHtml(card.styleTypeName)}</h2><p>${escapeHtml(card.departmentName)} · ${escapeHtml(totalDays)} calendar days from order confirmation to FOB</p></div>
      <div class="buyer-lead-time-detail-actions"><span class="buyer-lead-time-badge${card.status === 'active' ? '' : ' is-inactive'}">${escapeHtml(card.status)}</span><button type="button" class="milestones-button milestones-button-secondary" data-action="edit-card">Edit Card</button></div>
    </header>
    <section class="buyer-lead-time-simulator" aria-label="Buyer-specific date simulator">
      <div class="buyer-lead-time-simulator-title">Buyer-Specific Date Preview<small>Milestone target dates use this card's lead time and rule settings.</small></div>
      <div class="buyer-lead-time-simulator-controls">
        <label>Order confirmation<input type="date" value="${escapeHtml(state.orderDate)}" data-action="order-date"></label>
        <span class="buyer-lead-time-sim-date">PCD <strong>${escapeHtml(formatDate(pcdDate))}</strong></span>
        <span class="buyer-lead-time-sim-date is-fob">FOB <strong>${escapeHtml(formatDate(fobDate))}</strong></span>
      </div>
    </section>
    <div class="buyer-lead-time-rules-wrap"><table class="buyer-lead-time-rules buyer-lead-time-buyer-rules">
      <thead><tr><th>Milestone</th><th>Category</th><th>Department</th><th>Default</th><th>Days</th><th>Timing</th><th>Reference</th><th>Target Date</th><th>Required for Buyer</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <footer class="buyer-lead-time-detail-footer"><span>${rules.length} rule${rules.length === 1 ? '' : 's'} configured only for ${escapeHtml(card.buyerName)}</span><div class="buyer-lead-time-detail-actions"><button type="button" class="milestones-button milestones-button-secondary" data-action="add-card-rule">Add / Configure Milestone</button><button type="button" class="milestones-button milestones-button-primary" data-action="save-card-rules">Save Buyer Rules</button></div></footer>`;
  }

  function renderBuyerSummary() {
    const page = root();
    if (!page || !state.data) return;
    const activeCards = state.data.cards.filter(card => card.status === 'active');
    const average = activeCards.length
      ? Math.round(activeCards.reduce((sum, card) => sum + Number(card.pre_prod_days) + Number(card.production_days) + Number(card.finishing_dispatch_days), 0) / activeCards.length)
      : null;
    const rulesCount = state.data.cards.reduce((sum, card) => sum + card.milestones.length, 0);
    page.querySelector('[data-kpi="active-cards"]').textContent = String(activeCards.length);
    page.querySelector('[data-kpi="average-days"]').textContent = average === null ? '—' : `${average}d`;
    page.querySelector('[data-kpi="card-rules"]').textContent = String(rulesCount);
  }

  function renderMasterSummary() {
    const page = root();
    if (!page || !state.data) return;
    const active = state.data.milestoneDefinitions.filter(definition => definition.is_active !== false);
    page.querySelector('[data-kpi="total"]').textContent = String(active.length);
    page.querySelector('[data-kpi="required"]').textContent = String(active.filter(item => item.required_by_default).length);
    page.querySelector('[data-kpi="system"]').textContent = String(active.filter(item => item.is_system).length);
  }

  function getMasterFilters() {
    const page = root();
    return {
      search: (page?.querySelector('[data-filter="search"]')?.value || '').trim().toLowerCase(),
      category: page?.querySelector('[data-filter="category"]')?.value || '',
      department: page?.querySelector('[data-filter="department"]')?.value || ''
    };
  }

  function renderMasterDepartments() {
    const select = root()?.querySelector('[data-filter="department"]');
    if (!select) return;
    const selected = select.value;
    const names = new Set(state.data.departments
      .filter(department => department.is_active !== false)
      .map(department => department.name)
      .filter(Boolean));
    select.innerHTML = `<option value="">All Departments</option>${[...names].sort((a, b) => a.localeCompare(b)).map(name =>
      `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
    ).join('')}`;
    select.value = selected;
  }

  function renderMasterRows() {
    const page = root();
    const body = page?.querySelector('[data-role="milestone-rows"]');
    const empty = page?.querySelector('[data-role="empty"]');
    if (!body || !empty) return;
    const filters = getMasterFilters();
    const definitions = state.data.milestoneDefinitions
      .filter(item => item.is_active !== false)
      .filter(item => !filters.category || item.category === filters.category)
      .filter(item => !filters.department || item.department_name === filters.department)
      .filter(item => {
        const searchText = `${item.name} ${item.description || ''} ${item.department_name || ''}`.toLowerCase();
        return !filters.search || searchText.includes(filters.search);
      })
      .sort((left, right) => Number(left.display_order) - Number(right.display_order) || left.name.localeCompare(right.name));

    body.innerHTML = definitions.map(definition => {
      const protectedDefinition = Boolean(definition.is_system);
      const categoryClass = definition.category === 'PPM Readiness' ? ' is-ppm' : ' is-shipment';
      const reference = definition.date_calculation_reference || '';
      const calculation = reference
        ? `${Number(definition.default_offset_days) || 0} days ${definition.default_direction === 'after' ? 'after' : 'before'} ${reference}`
        : 'Default';
      return `<tr>
        <td class="milestones-order-cell">${escapeHtml(definition.display_order)}</td>
        <td><strong class="milestones-name">${escapeHtml(definition.name)}</strong>${protectedDefinition ? '<span class="milestones-system-label"><i class="fas fa-lock" aria-hidden="true"></i> System</span>' : ''}${definition.description ? `<small class="milestones-description">${escapeHtml(definition.description)}</small>` : ''}</td>
        <td><span class="milestones-category-badge${categoryClass}">${escapeHtml(definition.category)}</span></td>
        <td>${escapeHtml(definition.department_name || '—')}</td>
        <td><span class="milestones-badge ${definition.required_by_default ? 'is-required' : 'is-optional'}">${definition.required_by_default ? 'Required' : 'Optional'}</span></td>
        <td class="milestones-calculation">${escapeHtml(calculation)}</td>
        <td class="milestones-actions">
          <button type="button" class="milestones-icon-button" data-action="edit-milestone" data-id="${escapeHtml(definition.id)}" aria-label="Edit ${escapeHtml(definition.name)}"${protectedDefinition ? ' disabled title="System milestones cannot be edited"' : ''}><i class="fas fa-pen-to-square" aria-hidden="true"></i></button>
          <button type="button" class="milestones-icon-button is-danger" data-action="delete-milestone" data-id="${escapeHtml(definition.id)}" aria-label="Delete ${escapeHtml(definition.name)}"${protectedDefinition || definition.is_used ? ` disabled title="${protectedDefinition ? 'System milestones cannot be deleted' : 'Milestone is in use by buyer cards'}"` : ''}><i class="fas fa-trash-can" aria-hidden="true"></i></button>
        </td>
      </tr>`;
    }).join('');
    empty.hidden = definitions.length > 0;
    page.querySelector('[data-role="list-count"]').textContent = `${definitions.length} milestone${definitions.length === 1 ? '' : 's'} found`;
    page.querySelector('[data-role="list-total"]').textContent = String(definitions.length);
  }

  function render() {
    if (!state.data) return;
    renderBuyerOptions();
    renderStyleTypes();
    renderBuyerSummary();
    renderCardList();
    renderBuyerDetail();
    renderMasterSummary();
    renderMasterDepartments();
    renderMasterRows();
    setView(state.view);
  }

  function setView(view) {
    const page = root();
    if (!page) return;
    state.view = view;
    page.querySelectorAll('[data-view-tab]').forEach(tab => {
      const selected = tab.dataset.viewTab === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.classList.toggle('is-active', selected);
    });
    page.querySelectorAll('[data-view-panel]').forEach(panel => {
      panel.hidden = panel.dataset.viewPanel !== view;
    });
    const cardAction = page.querySelector('[data-action="create-card"]');
    if (cardAction) cardAction.hidden = view !== 'buyer-cards';
  }

  function openModal(name) {
    const modal = root()?.querySelector(`[data-modal="${name}"]`);
    if (modal) modal.hidden = false;
  }

  function closeModals() {
    root()?.querySelectorAll('[data-modal]').forEach(modal => {
      modal.hidden = true;
    });
    state.editingId = null;
    state.cardDraft = null;
    state.ruleDraftId = null;
  }

  function createCardDraft(card) {
    if (card) return { ...card, milestones: card.milestones.map(rule => ({ ...rule })) };
    const milestones = state.data.milestoneDefinitions
      .filter(definition => definition.is_active && definition.default_for_new_card)
      .map(definition => ({
        id: `draft-${definition.id}`,
        milestone_definition_id: definition.id,
        name: definition.name,
        category: definition.category,
        departmentName: definition.department_name,
        offset_days: definition.default_offset_days,
        direction: definition.default_direction,
        reference_date: definition.default_reference_date,
        is_required: definition.required_by_default,
        display_order: definition.display_order
      }));
    return {
      id: null,
      customer_id: '',
      department_id: '',
      style_type_id: '',
      pre_prod_days: 30,
      production_days: 45,
      finishing_dispatch_days: 15,
      status: 'active',
      milestones
    };
  }

  function openCardModal(card) {
    const page = root();
    const form = page?.querySelector('[data-form="card"]');
    if (!form) return;
    state.cardDraft = createCardDraft(card);
    form.reset();
    renderBuyerOptions();
    form.elements.customer_id.value = state.cardDraft.customer_id || '';
    renderBuyerDepartments(state.cardDraft.customer_id || '', state.cardDraft.department_id || '');
    renderStyleTypes(state.cardDraft.style_type_id || '');
    form.elements.pre_prod_days.value = state.cardDraft.pre_prod_days;
    form.elements.production_days.value = state.cardDraft.production_days;
    form.elements.finishing_dispatch_days.value = state.cardDraft.finishing_dispatch_days;
    form.elements.status.value = state.cardDraft.status;
    page.querySelector('[data-role="card-modal-title"]').textContent = card
      ? 'Edit Buyer Lead Time Card'
      : 'Create Buyer Lead Time Card';
    openModal('card');
  }

  function openRuleModal(rule) {
    const card = selectedCard();
    const form = root()?.querySelector('[data-form="card-rule"]');
    if (!card || !form) return;
    state.ruleDraftId = rule?.milestone_definition_id || null;
    form.reset();
    const selectableDefinitions = state.data.milestoneDefinitions.filter(definition =>
      definition.is_active !== false
      && (!card.milestones.some(item => item.milestone_definition_id === definition.id)
        || definition.id === state.ruleDraftId)
    );
    form.elements.milestone_definition_id.innerHTML = `<option value="">Select milestone</option>${selectableDefinitions.map(definition =>
      `<option value="${escapeHtml(definition.id)}">${escapeHtml(definition.name)} · ${escapeHtml(definition.department_name || 'No department')}</option>`
    ).join('')}`;
    form.elements.milestone_definition_id.value = state.ruleDraftId || '';
    form.elements.offset_days.value = rule?.offset_days ?? 7;
    form.elements.direction.value = rule?.direction || 'before';
    form.elements.reference_date.value = rule?.reference_date || 'PCD Date';
    form.elements.is_required.checked = rule ? Boolean(rule.is_required) : true;
    root().querySelector('[data-role="rule-buyer-context"]').textContent =
      `Buyer: ${card.buyerName} · ${card.departmentName} · ${card.styleTypeName}`;
    if (state.ruleDraftId) form.elements.milestone_definition_id.disabled = true;
    else form.elements.milestone_definition_id.disabled = false;
    openModal('card-rule');
  }

  function openDefinitionModal(definition) {
    const page = root();
    const form = page?.querySelector('[data-form="milestone"]');
    if (!form) return;
    state.editingId = definition?.id || null;
    form.reset();
    const departmentSelect = form.elements.responsible_department_id;
    const departments = state.data.departments
      .filter(item => item.is_active !== false)
      .sort((left, right) => String(left.name).localeCompare(String(right.name)));
    departmentSelect.innerHTML = `<option value="">No department assigned</option>${departments.map(item =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    ).join('')}`;
    form.elements.name.value = definition?.name || '';
    form.elements.category.value = definition?.category || '';
    departmentSelect.value = definition?.responsible_department_id || '';
    form.elements.linked_style_date.value = definition?.linked_style_date || 'None';
    form.elements.display_order.value = definition?.display_order ?? (state.data.milestoneDefinitions.reduce(
      (highest, item) => Math.max(highest, Number(item.display_order) || 0),
      0
    ) + 1);
    form.elements.description.value = definition?.description || '';
    form.elements.required_by_default.checked = Boolean(definition?.required_by_default);
    form.elements.assigned_person_only.checked = Boolean(definition?.assigned_person_only);
    form.elements.date_calculation_reference.value = definition?.date_calculation_reference || '';
    form.elements.default_offset_days.value = definition?.default_offset_days ?? 0;
    const direction = form.querySelector(`[name="default_direction"][value="${definition?.default_direction === 'after' ? 'after' : 'before'}"]`);
    if (direction) direction.checked = true;
    page.querySelector('[data-role="modal-title"]').textContent = definition ? 'Edit Milestone' : 'Create New Milestone';
    page.querySelector('[data-role="save-button"]').textContent = definition ? 'Update Milestone' : 'Create Milestone';
    updatePreview();
    openModal('milestone');
  }

  function updatePreview() {
    const form = root()?.querySelector('[data-form="milestone"]');
    const preview = root()?.querySelector('[data-role="preview"]');
    if (!form || !preview) return;
    const reference = form.elements.date_calculation_reference.value;
    const offsetValue = form.elements.default_offset_days.value;
    const direction = form.querySelector('[name="default_direction"]:checked')?.value;
    preview.textContent = reference && offsetValue !== '' && direction
      ? `Target date will be calculated as ${offsetValue} day${Number(offsetValue) === 1 ? '' : 's'} ${direction} ${reference}.`
      : 'Using system default calculation';
  }

  function readDefinitionForm(form) {
    const values = new FormData(form);
    const departmentId = values.get('responsible_department_id') || null;
    const existing = state.data.milestoneDefinitions.find(item => item.id === state.editingId);
    return {
      name: values.get('name'),
      category: values.get('category'),
      linked_style_date: values.get('linked_style_date'),
      display_order: Number(values.get('display_order')),
      responsible_department_id: departmentId,
      department_name: state.data.departments.find(item => item.id === departmentId)?.name || '',
      description: values.get('description'),
      required_by_default: values.get('required_by_default') === 'on',
      assigned_person_only: values.get('assigned_person_only') === 'on',
      date_calculation_reference: values.get('date_calculation_reference'),
      default_offset_days: Number(values.get('default_offset_days')),
      default_direction: values.get('default_direction'),
      default_for_new_card: Boolean(existing?.default_for_new_card)
    };
  }

  async function saveDefinition(event) {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('[type="submit"]');
    const editingId = state.editingId;
    button.disabled = true;
    button.textContent = editingId ? 'Updating...' : 'Creating...';
    try {
      const saved = editingId
        ? await window.milestonesApi.update(editingId, readDefinitionForm(form))
        : await window.milestonesApi.create(readDefinitionForm(form));
      await reload(saved.id);
      closeModals();
      showMessage(editingId ? 'Milestone updated successfully.' : 'Milestone created successfully.', false);
    } catch (error) {
      showMessage(error.message || 'Could not save milestone.', true);
    } finally {
      button.disabled = false;
      button.textContent = editingId ? 'Update Milestone' : 'Create Milestone';
    }
  }

  async function saveCard(event) {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('[type="submit"]');
    const values = new FormData(form);
    state.cardDraft = {
      ...state.cardDraft,
      customer_id: values.get('customer_id'),
      department_id: values.get('department_id') || null,
      style_type_id: values.get('style_type_id'),
      pre_prod_days: Number(values.get('pre_prod_days')),
      production_days: Number(values.get('production_days')),
      finishing_dispatch_days: Number(values.get('finishing_dispatch_days')),
      status: values.get('status')
    };
    button.disabled = true;
    button.textContent = 'Saving...';
    try {
      const savedId = await window.milestonesApi.saveCard(state.cardDraft);
      await reload(savedId);
      state.selectedCardId = savedId;
      closeModals();
      render();
      showMessage('Buyer lead-time card saved. Its milestone settings are specific to this buyer selection.', false);
    } catch (error) {
      showMessage(error.message || 'Could not save buyer lead-time card.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Save Buyer Card';
    }
  }

  async function saveCardRule(event) {
    event.preventDefault();
    const form = event.target;
    const card = selectedCard();
    const definitionId = form.elements.milestone_definition_id.value;
    const definition = state.data.milestoneDefinitions.find(item => item.id === definitionId);
    if (!card || !definition) return;
    const values = new FormData(form);
    const updatedRule = {
      id: card.milestones.find(rule => rule.milestone_definition_id === definitionId)?.id || `draft-${definitionId}`,
      milestone_definition_id: definitionId,
      name: definition.name,
      category: definition.category,
      departmentName: definition.department_name || '',
      offset_days: Number(values.get('offset_days')),
      direction: values.get('direction'),
      reference_date: values.get('reference_date'),
      is_required: values.get('is_required') === 'on',
      display_order: card.milestones.find(rule => rule.milestone_definition_id === definitionId)?.display_order ?? card.milestones.length
    };
    const existingIndex = card.milestones.findIndex(rule => rule.milestone_definition_id === definitionId);
    if (existingIndex >= 0) card.milestones[existingIndex] = updatedRule;
    else card.milestones.push(updatedRule);
    closeModals();
    renderBuyerDetail();
  }

  async function saveBuyerRules() {
    const card = selectedCard();
    if (!card) return;
    try {
      const savedId = await window.milestonesApi.saveCard(card);
      await reload(savedId);
      state.selectedCardId = savedId;
      render();
      showMessage(`Milestone rules saved for ${card.buyerName}. Other buyers' rules were not changed.`, false);
      if (typeof window.showToast === 'function') window.showToast('Buyer-specific milestone rules saved.', 'success');
    } catch (error) {
      showMessage(error.message || 'Could not save buyer milestone rules.', true);
    }
  }

  async function reload(selectCardId) {
    const data = await window.milestonesApi.load();
    state.data = data;
    state.selectedCardId = selectCardId && data.cards.some(card => card.id === selectCardId)
      ? selectCardId
      : data.cards.some(card => card.id === state.selectedCardId)
        ? state.selectedCardId
        : data.cards[0]?.id || null;
    render();
    return data;
  }

  async function deleteMilestone(id) {
    const definition = state.data.milestoneDefinitions.find(item => item.id === id);
    if (!definition || definition.is_system || definition.is_used) return;
    if (!window.confirm(`Delete "${definition.name}"? This cannot be undone.`)) return;
    try {
      await window.milestonesApi.remove(id);
      await reload();
      showMessage('Milestone deleted successfully.', false);
    } catch (error) {
      showMessage(error.message || 'Could not delete milestone.', true);
    }
  }

  function handleChange(event) {
    const target = event.target;
    if (target.matches('[data-card-filter="buyer"]')) {
      renderCardList();
      return;
    }
    if (target.matches('[data-form="card"] [name="customer_id"]')) {
      renderBuyerDepartments(target.value);
      return;
    }
    if (target.matches('[data-action="order-date"]')) {
      if (target.value) state.orderDate = target.value;
      renderBuyerDetail();
      return;
    }
    if (target.matches('[data-rule-field]')) {
      const rule = selectedCard()?.milestones.find(item => item.id === target.dataset.ruleId);
      if (!rule) return;
      rule[target.dataset.ruleField] = target.dataset.ruleField === 'is_required'
        ? target.checked
        : target.dataset.ruleField === 'offset_days'
          ? Number(target.value)
          : target.value;
      renderBuyerDetail();
      return;
    }
    if (target.matches('[data-filter="category"], [data-filter="department"]')) renderMasterRows();
    if (target.closest('[data-form="milestone"]')) updatePreview();
  }

  function handleClick(event) {
    const page = root();
    const target = event.target;
    const tab = target.closest('[data-view-tab]');
    if (tab && page.contains(tab)) {
      setView(tab.dataset.viewTab);
      return;
    }
    const button = target.closest('[data-action]');
    if (!button || !page?.contains(button)) return;
    const action = button.dataset.action;
    if (!state.data && action !== 'close-modal') {
      showMessage('Milestone and buyer data is still loading. Try again when loading finishes.', true);
      return;
    }
    if (action === 'create-card') {
      openCardModal(null);
    } else if (action === 'edit-card') {
      openCardModal(selectedCard());
    } else if (action === 'select-card') {
      state.selectedCardId = button.dataset.cardId;
      renderCardList();
      renderBuyerDetail();
    } else if (action === 'add-card-rule') {
      openRuleModal(null);
    } else if (action === 'edit-card-rule') {
      const rule = selectedCard()?.milestones.find(item => item.id === button.dataset.ruleId);
      if (rule) openRuleModal(rule);
    } else if (action === 'remove-card-rule') {
      const card = selectedCard();
      if (!card) return;
      card.milestones = card.milestones.filter(rule => rule.id !== button.dataset.ruleId);
      card.milestones.forEach((rule, index) => {
        rule.display_order = index;
      });
      renderBuyerDetail();
    } else if (action === 'save-card-rules') {
      void saveBuyerRules();
    } else if (action === 'add-milestone') {
      openDefinitionModal(null);
    } else if (action === 'edit-milestone') {
      const definition = state.data.milestoneDefinitions.find(item => item.id === button.dataset.id);
      if (definition && !definition.is_system) openDefinitionModal(definition);
    } else if (action === 'delete-milestone') {
      void deleteMilestone(button.dataset.id);
    } else if (action === 'close-modal') {
      closeModals();
    }
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    showMessage('Loading buyer-specific lead times and milestone definitions...', false);
    try {
      if (!window.milestonesApi) throw new Error('Milestones data service is unavailable. Refresh the page and try again.');
      await reload();
      showMessage('', false);
    } catch (error) {
      showMessage(error.message || 'Could not load buyer lead times and milestones.', true);
    } finally {
      state.loading = false;
    }
  }

  function init() {
    const page = root();
    if (!page) return;
    if (!state.initialized) {
      page.addEventListener('click', handleClick);
      page.addEventListener('submit', event => {
        const form = event.target;
        if (form.matches('[data-form="card"]')) void saveCard(event);
        else if (form.matches('[data-form="card-rule"]')) void saveCardRule(event);
        else if (form.matches('[data-form="milestone"]')) void saveDefinition(event);
      });
      page.addEventListener('input', event => {
        if (event.target.matches('[data-card-filter="search"]')) renderCardList();
        if (event.target.matches('[data-filter="search"]')) renderMasterRows();
        if (event.target.closest('[data-form="milestone"]')) updatePreview();
      });
      page.addEventListener('change', handleChange);
      page.addEventListener('click', event => {
        if (event.target.matches('[data-modal]')) closeModals();
      });
      page.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeModals();
      });
      state.initialized = true;
    }
    void load();
  }

  window.milestonesModule = { init };
})();
