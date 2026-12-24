(function () {
  const containerId = 'approval-management-container';
  const state = {
    initialized: false,
    loading: false,
    saving: false,
    types: [],
    customers: [],
    orders: [],
    selectedOrderId: '',
    orderData: null,
    activeTab: 'types',
    orderFilter: 'all',
    drawerType: null
  };

  function container() {
    return document.getElementById(containerId);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function notify(message, type) {
    if (typeof window.showAppNotification === 'function') {
      window.showAppNotification(message, type || 'info');
    } else if (typeof window.showToast === 'function') {
      window.showToast(message, type || 'info');
    } else {
      showMessage(message, type === 'error');
    }
  }

  function showMessage(message, isError) {
    const element = container()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('is-info', !isError);
    element.hidden = !message;
  }

  function customerName(customerId) {
    return state.customers.find(customer => customer.id === customerId)?.name
      || (customerId ? 'Buyer unavailable' : 'All customers');
  }

  function createsLabel(value) {
    return ({
      whole_style: 'Whole style',
      each_colorway: 'Each colorway',
      each_fabric: 'Each fabric'
    })[value] || 'Whole style';
  }

  function dueRuleLabel(value) {
    return value === 'before_fob_date' ? 'before FOB date' : 'after confirmation';
  }

  function formatDate(value) {
    const dateValue = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return '—';
    const date = new Date(`${dateValue}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(date);
  }

  function dueDateFor(type, order) {
    const base = type.due_rule === 'before_fob_date'
      ? order.fob_date
      : order.order_confirmation_date;
    const dateValue = String(base || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return '';
    const date = new Date(`${dateValue}T00:00:00Z`);
    const days = Number(type.due_days) || 0;
    date.setUTCDate(date.getUTCDate() + (type.due_rule === 'before_fob_date' ? -days : days));
    return date.toISOString().slice(0, 10);
  }

  function effectiveOrderStatus(row, type, order) {
    if (!type || !order) return row.status || 'pending';
    const dueDate = row.due_date || dueDateFor(type, order);
    if (row.status === 'pending' && dueDate
      && String(dueDate).slice(0, 10) < new Date().toISOString().slice(0, 10)) {
      return 'overdue';
    }
    return row.status || 'pending';
  }

  function selectedOrder() {
    return state.orders.find(order => order.id === state.selectedOrderId) || null;
  }

  function renderTypeFilters() {
    const root = container();
    const select = root.querySelector('[data-filter="category"]');
    const selected = select.value;
    const categories = [...new Set(state.types.map(type => String(type.category || '').trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
    select.innerHTML = `<option value="">All categories</option>${categories.map(category =>
      `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`
    ).join('')}`;
    select.value = categories.includes(selected) ? selected : '';
  }

  function filteredTypes() {
    const root = container();
    const search = (root.querySelector('[data-filter="search"]').value || '').trim().toLowerCase();
    const category = root.querySelector('[data-filter="category"]').value;
    const creates = root.querySelector('[data-filter="creates"]').value;
    return state.types.filter(type => {
      if (category && type.category !== category) return false;
      if (creates && type.creates_for !== creates) return false;
      if (search) {
        const searchable = `${type.name} ${type.category} ${customerName(type.customer_id)} ${type.approved_by}`.toLowerCase();
        if (!searchable.includes(search)) return false;
      }
      return true;
    }).sort((left, right) =>
      String(left.category || '').localeCompare(String(right.category || ''))
      || String(left.name || '').localeCompare(String(right.name || ''))
    );
  }

  function renderTypeMetrics() {
    const active = state.types.filter(type => type.is_active !== false);
    const categories = new Set(state.types.map(type => String(type.category || '').trim()).filter(Boolean));
    container().querySelector('[data-kpi="types"]').textContent = String(state.types.length);
    container().querySelector('[data-kpi="active"]').textContent = String(active.length);
    container().querySelector('[data-kpi="critical"]').textContent =
      String(active.filter(type => type.critical_before_ppm).length);
    container().querySelector('[data-kpi="categories"]').textContent = String(categories.size);
  }

  function renderTypes() {
    const body = container().querySelector('[data-role="type-rows"]');
    const rows = filteredTypes();
    if (!rows.length) {
      body.innerHTML = `<tr><td class="approval-empty" colspan="9">${
        state.types.length ? 'No approval types match these filters.' : 'No approval types yet. Add the first type to get started.'
      }</td></tr>`;
      return;
    }
    let previousCategory = '';
    body.innerHTML = rows.map(type => {
      const categoryHeading = previousCategory !== type.category
        ? `<tr class="approval-category-row"><td colspan="9">${escapeHtml(type.category)}</td></tr>`
        : '';
      previousCategory = type.category;
      return `${categoryHeading}<tr>
        <td><span class="approval-table-primary">${escapeHtml(type.name)}</span>
          <span class="approval-table-secondary">${type.auto_add_on_confirm ? 'Auto-add on confirmation' : 'Optional manual add'}</span></td>
        <td><span class="approval-pill">${escapeHtml(createsLabel(type.creates_for))}</span></td>
        <td>${escapeHtml(type.approved_by)}</td>
        <td>${escapeHtml(customerName(type.customer_id))}</td>
        <td>${escapeHtml(type.due_days)} days ${escapeHtml(dueRuleLabel(type.due_rule))}</td>
        <td>${Number(type.samples_required) ? `${escapeHtml(type.samples_required)} pcs${type.samples_reusable ? ' · reusable' : ''}` : '—'}</td>
        <td>${type.critical_before_ppm ? '<span class="approval-pill is-critical">Critical before PPM</span>' : '—'}</td>
        <td><span class="approval-status ${type.is_active === false ? 'is-inactive' : 'is-active'}">${type.is_active === false ? 'Inactive' : 'Active'}</span></td>
        <td><div class="approval-row-actions">
          <button type="button" class="approval-management-secondary" data-action="edit-type" data-id="${escapeHtml(type.id)}">Edit</button>
          <button type="button" class="approval-management-secondary" data-action="toggle-type" data-id="${escapeHtml(type.id)}">${type.is_active === false ? 'Activate' : 'Deactivate'}</button>
        </div></td>
      </tr>`;
    }).join('');
  }

  function renderOrderSelect() {
    const select = container().querySelector('[data-role="order-select"]');
    const currentValue = state.selectedOrderId;
    select.innerHTML = `<option value="">Select a confirmed style</option>${state.orders.map(order => {
      const label = `#${order.style_number || order.style_name || 'Unnamed style'} · ${order.customer || customerName(order.customer_id)}`;
      return `<option value="${escapeHtml(order.id)}">${escapeHtml(label)}</option>`;
    }).join('')}`;
    select.value = state.orders.some(order => order.id === currentValue) ? currentValue : '';
    state.selectedOrderId = select.value;
  }

  function optionalTypes() {
    const order = selectedOrder();
    if (!order) return [];
    const existingIds = new Set((state.orderData?.rows || []).map(row => row.approval_type_id));
    return state.types.filter(type =>
      type.is_active !== false
      && !type.auto_add_on_confirm
      && (!type.customer_id || type.customer_id === order.customer_id)
      && !existingIds.has(type.id)
    );
  }

  function renderOptionalTypes() {
    const select = container().querySelector('[data-role="optional-type"]');
    const selectedValue = select.value;
    const types = optionalTypes();
    select.innerHTML = `<option value="">Add optional approval...</option>${types.map(type =>
      `<option value="${escapeHtml(type.id)}">${escapeHtml(type.name)}</option>`
    ).join('')}`;
    select.value = types.some(type => type.id === selectedValue) ? selectedValue : '';
    container().querySelector('[data-action="add-optional"]').disabled = !select.value;
  }

  function filteredOrderRows() {
    const rows = state.orderData?.rows || [];
    const typesById = new Map((state.orderData?.types || []).map(type => [type.id, type]));
    const order = state.orderData?.order || selectedOrder();
    return rows.filter(row => {
      const type = typesById.get(row.approval_type_id);
      if (!type) return false;
      const status = effectiveOrderStatus(row, type, order);
      if (state.orderFilter === 'pending' && status === 'approved') return false;
      if (state.orderFilter === 'approved' && status !== 'approved') return false;
      if (state.orderFilter === 'critical' && !type.critical_before_ppm) return false;
      return true;
    }).sort((left, right) => {
      const leftType = typesById.get(left.approval_type_id);
      const rightType = typesById.get(right.approval_type_id);
      return String(leftType?.name || '').localeCompare(String(rightType?.name || ''))
        || String(left.scope_label || '').localeCompare(String(right.scope_label || ''));
    });
  }

  function renderOrderMetrics() {
    const rows = state.orderData?.rows || [];
    const typesById = new Map((state.orderData?.types || []).map(type => [type.id, type]));
    const approved = rows.filter(row => row.status === 'approved').length;
    const criticalPending = rows.filter(row =>
      typesById.get(row.approval_type_id)?.critical_before_ppm && row.status !== 'approved'
    ).length;
    container().querySelector('[data-kpi="order-total"]').textContent = String(rows.length);
    container().querySelector('[data-kpi="order-approved"]').textContent = String(approved);
    container().querySelector('[data-kpi="order-pending"]').textContent = String(rows.length - approved);
    container().querySelector('[data-kpi="order-critical"]').textContent = String(criticalPending);
  }

  function renderOrderRows() {
    const body = container().querySelector('[data-role="order-rows"]');
    const order = state.orderData?.order || selectedOrder();
    const typesById = new Map((state.orderData?.types || []).map(type => [type.id, type]));
    const rows = filteredOrderRows();
    if (!order) {
      body.innerHTML = '<tr><td class="approval-empty" colspan="7">Select a confirmed style order to review approvals.</td></tr>';
      return;
    }
    if (!rows.length) {
      body.innerHTML = `<tr><td class="approval-empty" colspan="7">${
        (state.orderData?.rows || []).length ? 'No approvals match this filter.' : 'No approvals have been generated for this style order.'
      }</td></tr>`;
      return;
    }
    body.innerHTML = rows.map(row => {
      const type = typesById.get(row.approval_type_id);
      const dueDate = row.due_date || dueDateFor(type, order);
      const status = effectiveOrderStatus(row, type, order);
      const approved = status === 'approved';
      return `<tr>
        <td><span class="approval-table-primary">${escapeHtml(type.name)}</span>
          <span class="approval-table-secondary">${escapeHtml(type.category)}</span>
          ${type.critical_before_ppm ? '<span class="approval-pill is-critical">Critical before PPM</span>' : ''}</td>
        <td><span class="approval-pill">${escapeHtml(row.scope_label)}</span></td>
        <td>${escapeHtml(type.approved_by)}</td>
        <td>${escapeHtml(formatDate(dueDate))}<span class="approval-table-secondary">${escapeHtml(type.due_days)} days ${escapeHtml(dueRuleLabel(type.due_rule))}</span></td>
        <td>${Number(type.samples_required) ? `${escapeHtml(type.samples_required)} pcs${type.samples_reusable ? ' · reusable' : ''}` : '—'}</td>
        <td><span class="approval-status is-${escapeHtml(status)}">${escapeHtml(status.charAt(0).toUpperCase() + status.slice(1))}</span>
          ${approved ? `<span class="approval-table-secondary">${escapeHtml(formatDate(row.approved_at))}</span>` : ''}</td>
        <td><button type="button" class="approval-action-button${approved ? ' is-secondary' : ''}"
          data-action="${approved ? 'reopen-approval' : 'approve-approval'}" data-id="${escapeHtml(row.id)}">
          ${approved ? 'Reopen' : 'Approve'}
        </button></td>
      </tr>`;
    }).join('');
  }

  function renderOrderHeader() {
    const order = state.orderData?.order || selectedOrder();
    const title = container().querySelector('[data-role="order-title"]');
    const summary = container().querySelector('[data-role="order-summary"]');
    if (!order) {
      title.textContent = state.orders.length ? 'Select a confirmed style order' : 'No confirmed style orders found';
      summary.textContent = state.orders.length
        ? 'Approvals are generated from active approval types.'
        : 'Only confirmed or completed company style orders can be reviewed here.';
      return;
    }
    title.textContent = `#${order.style_number || order.style_name || 'Unnamed style'}${order.style_name ? ` — ${order.style_name}` : ''}`;
    summary.textContent = [
      order.customer || customerName(order.customer_id),
      order.season || '',
      order.order_confirmation_date ? `Confirmed ${formatDate(order.order_confirmation_date)}` : '',
      order.fob_date ? `FOB ${formatDate(order.fob_date)}` : ''
    ].filter(Boolean).join(' · ');
  }

  function renderOrderFilters() {
    container().querySelectorAll('[data-action="set-order-filter"]').forEach(button => {
      const active = button.dataset.filterStatus === state.orderFilter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function renderTabs() {
    container().querySelectorAll('[data-action="set-tab"]').forEach(button => {
      const active = button.dataset.tab === state.activeTab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    container().querySelector('[data-panel="types"]').hidden = state.activeTab !== 'types';
    container().querySelector('[data-panel="orders"]').hidden = state.activeTab !== 'orders';
    container().querySelector('[data-action="add-type"]').hidden = state.activeTab !== 'types';
    container().querySelector('[data-action="add-standard-types"]').hidden = state.activeTab !== 'types';
  }

  function render() {
    const root = container();
    if (!root || !state.initialized) return;
    renderTabs();
    renderTypeFilters();
    renderTypeMetrics();
    renderTypes();
    renderOrderSelect();
    renderOrderHeader();
    renderOrderMetrics();
    renderOrderFilters();
    renderOptionalTypes();
    renderOrderRows();
  }

  function makeNewType() {
    return {
      id: '',
      name: '',
      category: '',
      customer_id: '',
      approved_by: 'Buyer',
      creates_for: 'whole_style',
      auto_add_on_confirm: true,
      critical_before_ppm: false,
      due_days: 0,
      due_rule: 'after_order_confirmation',
      samples_required: 0,
      samples_reusable: false,
      instructions: '',
      is_active: true
    };
  }

  function openDrawer(type) {
    state.drawerType = type ? { ...type } : makeNewType();
    renderDrawer();
  }

  function renderDrawer() {
    const host = container().querySelector('[data-role="drawer-host"]');
    if (!state.drawerType) {
      host.innerHTML = '';
      return;
    }
    const type = state.drawerType;
    const customers = state.customers.filter(customer =>
      customer.is_active !== false || customer.id === type.customer_id
    );
    host.innerHTML = `
      <div class="approval-drawer-backdrop" data-action="close-drawer">
        <form class="approval-drawer" data-form="approval-type">
          <header class="approval-drawer-header">
            <h2>${type.id ? 'Edit approval type' : 'New approval type'}</h2>
            <button type="button" class="approval-management-secondary" data-action="close-drawer" aria-label="Close">Close</button>
          </header>
          <div class="approval-drawer-fields">
            <label>Name
              <input name="name" maxlength="120" required value="${escapeHtml(type.name)}" placeholder="e.g. Fit sample approval">
            </label>
            <div class="approval-drawer-grid">
              <label>Category
                <input name="category" maxlength="80" required value="${escapeHtml(type.category)}" placeholder="e.g. Samples & fits">
              </label>
              <label>Buyer
                <select name="customer_id">
                  <option value="">All customers</option>
                  ${customers.map(customer => `<option value="${escapeHtml(customer.id)}"${customer.id === type.customer_id ? ' selected' : ''}>${escapeHtml(customer.name)}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="approval-drawer-grid">
              <label>Approved by
                <select name="approved_by">
                  ${['Buyer', 'Internal', 'Agency'].map(value => `<option value="${value}"${type.approved_by === value ? ' selected' : ''}>${value}</option>`).join('')}
                </select>
              </label>
              <label>Creates
                <select name="creates_for">
                  ${[['whole_style', 'Whole style'], ['each_colorway', 'Each colorway'], ['each_fabric', 'Each fabric']].map(([value, label]) => `<option value="${value}"${type.creates_for === value ? ' selected' : ''}>${label}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="approval-drawer-grid">
              <label>Due days
                <input name="due_days" type="number" min="0" max="180" step="1" required value="${escapeHtml(type.due_days)}">
              </label>
              <label>Due rule
                <select name="due_rule">
                  <option value="after_order_confirmation"${type.due_rule === 'after_order_confirmation' ? ' selected' : ''}>After order confirmation</option>
                  <option value="before_fob_date"${type.due_rule === 'before_fob_date' ? ' selected' : ''}>Before FOB date</option>
                </select>
              </label>
            </div>
            <div class="approval-drawer-grid">
              <label>Samples required
                <input name="samples_required" type="number" min="0" max="50" step="1" required value="${escapeHtml(type.samples_required)}">
              </label>
              <label class="approval-drawer-check">
                <input name="samples_reusable" type="checkbox"${type.samples_reusable ? ' checked' : ''}>
                Samples can be reused
              </label>
            </div>
            <label class="approval-drawer-check">
              <input name="auto_add_on_confirm" type="checkbox"${type.auto_add_on_confirm ? ' checked' : ''}>
              Add automatically when a style order is confirmed
            </label>
            <label class="approval-drawer-check">
              <input name="critical_before_ppm" type="checkbox"${type.critical_before_ppm ? ' checked' : ''}>
              Critical before PPM
            </label>
            <label class="approval-drawer-check">
              <input name="is_active" type="checkbox"${type.is_active ? ' checked' : ''}>
              Active approval type
            </label>
            <label>Instructions
              <textarea name="instructions" maxlength="2000" rows="4" placeholder="How should this approval be completed?">${escapeHtml(type.instructions)}</textarea>
            </label>
          </div>
          <footer class="approval-drawer-footer">
            <button type="button" class="approval-management-secondary" data-action="close-drawer">Cancel</button>
            <button type="submit" class="approval-management-primary" data-role="save-type">${type.id ? 'Save changes' : 'Create approval type'}</button>
          </footer>
        </form>
      </div>`;
  }

  async function reloadWorkspace() {
    if (!window.approvalManagementData || typeof window.approvalManagementData.loadWorkspace !== 'function') {
      throw new Error('Approval data service is unavailable. Refresh the application and retry.');
    }
    const workspace = await window.approvalManagementData.loadWorkspace();
    state.types = workspace.types;
    state.customers = workspace.customers;
    state.orders = workspace.orders;
    if (!state.orders.some(order => order.id === state.selectedOrderId)) {
      state.selectedOrderId = state.orders[0]?.id || '';
      state.orderData = null;
    }
    render();
    if (state.selectedOrderId) await loadSelectedOrder();
  }

  async function loadSelectedOrder() {
    const orderId = state.selectedOrderId;
    state.orderData = null;
    render();
    if (!orderId) return;
    showMessage('Loading style order approvals...', false);
    try {
      state.orderData = await window.approvalManagementData.loadForOrder(orderId);
      showMessage('', false);
      render();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Style order approvals could not be loaded.', true);
    }

    async function addStandardTypes(button) {
      button.disabled = true;
      try {
        const count = await window.approvalManagementData.addStandardTypes();
        await reloadWorkspace();
        notify(
          count
            ? `${count} standard approval activit${count === 1 ? 'y' : 'ies'} added.`
            : 'All standard approval activities are already set up.',
          count ? 'success' : 'info'
        );
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Standard approval activities could not be added.', 'error');
      } finally {
        button.disabled = false;
      }
    }
  }

  async function saveType(event) {
    event.preventDefault();
    if (state.saving) return;
    const form = event.target;
    const formData = new FormData(form);
    const input = {
      name: formData.get('name'),
      category: formData.get('category'),
      customer_id: formData.get('customer_id'),
      approved_by: formData.get('approved_by'),
      creates_for: formData.get('creates_for'),
      due_days: Number(formData.get('due_days')),
      due_rule: formData.get('due_rule'),
      samples_required: Number(formData.get('samples_required')),
      instructions: formData.get('instructions'),
      auto_add_on_confirm: formData.has('auto_add_on_confirm'),
      critical_before_ppm: formData.has('critical_before_ppm'),
      samples_reusable: formData.has('samples_reusable'),
      is_active: formData.has('is_active')
    };
    const id = state.drawerType?.id;
    const saveButton = form.querySelector('[data-role="save-type"]');
    state.saving = true;
    saveButton.disabled = true;
    try {
      if (id) {
        await window.approvalManagementData.updateType(id, input);
        notify('Approval type updated.', 'success');
      } else {
        await window.approvalManagementData.createType(input);
        notify('Approval type created.', 'success');
      }
      state.drawerType = null;
      renderDrawer();
      await reloadWorkspace();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Approval type could not be saved.', 'error');
    } finally {
      state.saving = false;
      saveButton.disabled = false;
    }
  }

  async function toggleType(typeId) {
    const type = state.types.find(item => item.id === typeId);
    if (!type) return;
    try {
      await window.approvalManagementData.setTypeActive(type.id, type.is_active === false);
      await reloadWorkspace();
      notify(type.is_active === false ? 'Approval type activated.' : 'Approval type deactivated.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Approval type status could not be changed.', 'error');
    }
  }

  async function addOptionalApproval() {
    const select = container().querySelector('[data-role="optional-type"]');
    if (!select.value || !state.selectedOrderId) return;
    try {
      await window.approvalManagementData.addOptionalToOrder(state.selectedOrderId, select.value);
      await loadSelectedOrder();
      notify('Optional approval added to the style order.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Optional approval could not be added.', 'error');
    }
  }

  async function changeOrderApproval(id, status) {
    try {
      await window.approvalManagementData.setOrderApprovalStatus(id, status);
      await loadSelectedOrder();
      notify(status === 'approved' ? 'Approval marked as approved.' : 'Approval reopened.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Approval status could not be changed.', 'error');
    }
  }

  function goBack() {
    if (typeof window.showSection === 'function') {
      void window.showSection('masters-section');
      return;
    }
    const masters = document.getElementById('masters-section');
    if (!masters) {
      notify('Masters screen is unavailable. Refresh the application and retry.', 'error');
      return;
    }
    document.querySelectorAll('.content-section').forEach(section => { section.style.display = 'none'; });
    masters.style.display = 'block';
  }

  function bindEvents() {
    const root = container();
    root.addEventListener('input', event => {
      if (event.target.matches('[data-filter="search"]')) renderTypes();
    });
    root.addEventListener('change', event => {
      const target = event.target;
      if (target.matches('[data-filter="category"], [data-filter="creates"]')) {
        renderTypes();
      } else if (target.matches('[data-role="order-select"]')) {
        state.selectedOrderId = target.value;
        void loadSelectedOrder();
      } else if (target.matches('[data-role="optional-type"]')) {
        root.querySelector('[data-action="add-optional"]').disabled = !target.value;
      }
    });
    root.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
      if (!target || !root.contains(target)) return;
      const action = target.dataset.action;
      if (action === 'back') {
        goBack();
      } else if (action === 'set-tab') {
        state.activeTab = target.dataset.tab;
        render();
      } else if (action === 'add-type') {
        openDrawer(null);
      } else if (action === 'add-standard-types') {
        void addStandardTypes(target);
      } else if (action === 'edit-type') {
        const type = state.types.find(item => item.id === target.dataset.id);
        if (type) openDrawer(type);
      } else if (action === 'toggle-type') {
        void toggleType(target.dataset.id);
      } else if (action === 'close-drawer') {
        if ((event.target === target && target.classList.contains('approval-drawer-backdrop'))
          || target.tagName === 'BUTTON') {
          state.drawerType = null;
          renderDrawer();
        }
      } else if (action === 'set-order-filter') {
        state.orderFilter = target.dataset.filterStatus;
        renderOrderFilters();
        renderOrderRows();
      } else if (action === 'add-optional') {
        void addOptionalApproval();
      } else if (action === 'approve-approval') {
        void changeOrderApproval(target.dataset.id, 'approved');
      } else if (action === 'reopen-approval') {
        void changeOrderApproval(target.dataset.id, 'pending');
      }
    });
    root.addEventListener('submit', event => {
      if (event.target.matches('[data-form="approval-type"]')) void saveType(event);
    });
  }

  async function open() {
    const root = container();
    if (!root) {
      notify('Approval screen container is unavailable. Refresh the application and retry.', 'error');
      return;
    }
    document.querySelectorAll('.content-section').forEach(section => { section.style.display = 'none'; });
    root.style.display = 'block';
    if (state.loading) return;
    state.loading = true;
    try {
      if (!state.initialized) {
        const response = await fetch('screens/approval-management.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Approval screen could not be loaded (HTTP ${response.status}).`);
        root.innerHTML = await response.text();
        bindEvents();
        state.initialized = true;
      }
      showMessage('', false);
      await reloadWorkspace();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Approval screen could not be loaded.', true);
    } finally {
      state.loading = false;
    }
  }

  window.approvalManagementModule = { open };
})();
