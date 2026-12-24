(function() {
  const rootId = 'three-t-plan-dashboard-section';
  const sectionId = 'three-t-plan-dashboard';
  const state = {
    data: null,
    loading: false,
    refreshPending: false,
    initialized: false,
    realtimeChannel: null,
    realtimeCompanyId: null,
    realtimeRefreshTimer: null,
    realtimeWarning: '',
    bookingDrafts: [],
    nextBookingDraftId: 1,
    expandedBuyerIds: new Set(),
    selectedDepartmentId: null,
    marketingTargetEdits: new Map(),
    savingMarketingTargets: false,
    marketingEditUnitId: null,
    marketingMessage: '',
    marketingMessageError: false,
    marketingGroupsInitialized: false,
    marketingEditing: true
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

  function firstValue(record, fields, fallback = '') {
    for (const field of fields) {
      if (record?.[field] !== undefined && record[field] !== null && record[field] !== '') {
        return record[field];
      }
    }
    return fallback;
  }

  function numberValue(record, fields) {
    const value = Number(firstValue(record, fields, NaN));
    return Number.isFinite(value) ? value : null;
  }

  function formatQuantity(value) {
    return value === null ? '—' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
  }

  function formatBusinessValue(value) {
    return value === null
      ? '—'
      : new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  }

  function formatDate(value) {
    if (!value) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).slice(0, 10));
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  }

  function orderIdOf(record) {
    return String(firstValue(record, ['style_order_id', 'styleOrderId', 'order_id', 'orderId'], ''));
  }

  function styleLabel(record) {
    return String(firstValue(record, ['style_number', 'styleNumber', 'style_code', 'styleCode', 'style_name', 'styleName', 'name', 'po_number'], '—'));
  }

  function orderLabel(record) {
    return String(firstValue(record, ['order_number', 'order_no', 'order_code', 'order_name', 'style_order_number', 'order_id'], record?.id || '—'));
  }

  function selectedFilter(name) {
    const root = document.querySelector(`#${rootId} .three-t-dashboard`);
    if (root?.classList.contains('is-marketing-active')) {
      const marketingFilter = name === 'unit'
        ? root.querySelector('[data-three-t-marketing-unit]')
        : name === 'buyer'
          ? root.querySelector('[data-three-t-marketing-buyer]')
          : null;
      if (marketingFilter) return marketingFilter.value || 'all';
    }
    return document.querySelector(`#${rootId} [data-three-t-${name}]`)?.value || 'all';
  }

  function getOrders() {
    return state.data?.style_orders || [];
  }

  function getAllocations() {
    return state.data?.factory_allocations || [];
  }

  function getInvoices() {
    return state.data?.invoices || [];
  }

  function normalizeKey(value) {
    return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function monthKey(value) {
    const match = /^(\d{4})-(\d{2})/.exec(String(value || ''));
    return match ? `${match[1]}-${match[2]}` : '';
  }

  function orderCapacityMonth(order) {
    return monthKey(firstValue(order, ['fob_date', 'ex_factory_date', 'est_pcd_date'], ''));
  }

  function shiftMonth(month, offset) {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(year, monthNumber - 1 + offset, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function closedMonthWindows() {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const recent = [-3, -2, -1].map(offset => shiftMonth(currentMonth, offset));
    const previous = [-6, -5, -4].map(offset => shiftMonth(currentMonth, offset));
    return { recent, previous };
  }

  function capacityMonthWindow() {
    const from = document.querySelector(`#${rootId} [data-three-t-month-from]`)?.value || '';
    const to = document.querySelector(`#${rootId} [data-three-t-month-to]`)?.value || '';
    if (!from && !to) return closedMonthWindows().recent;
    const start = from || to;
    const end = to || from;
    if (start > end) return [];
    const months = [];
    for (let month = start; month <= end; month = shiftMonth(month, 1)) months.push(month);
    return months;
  }

  function marketingMonthWindow() {
    const year = document.querySelector(`#${rootId} [data-three-t-marketing-year]`)?.value;
    const fromMonth = document.querySelector(`#${rootId} [data-three-t-marketing-month]`)?.value;
    const timeframe = Number(document.querySelector(`#${rootId} [data-three-t-marketing-timeframe]`)?.value || 6);
    if (!year || !fromMonth || !Number.isInteger(timeframe) || timeframe < 1) return [];
    const start = `${year}-${fromMonth}`;
    return Array.from({ length: Math.min(timeframe, 24) }, (_, index) => shiftMonth(start, index));
  }

  function getTargetId(customerId, departmentId, month) {
    return `${customerId || 'unlinked'}::${departmentId || 'general'}::${month}`;
  }

  function getTargetRecord(customerId, departmentId, month) {
    const edit = state.marketingTargetEdits.get(getTargetId(customerId, departmentId, month));
    if (edit) return edit;
    const unitId = selectedFilter('unit');
    const targets = state.data?.marketing_capacity_targets || [];
    const matching = targets.filter(target =>
      String(target.customer_id || '') === String(customerId || '')
      && String(target.department_id || '') === String(departmentId || '')
      && monthKey(target.target_month) === month
      && (unitId === 'all' || String(target.unit_id || '') === unitId)
    );
    if (!matching.length) return null;
    const offeredQuantity = matching.reduce((sum, target) => sum + (Number(target.offered_quantity) || 0), 0);
    return { ...matching[0], offered_quantity: offeredQuantity, records: matching };
  }

  function getTargetValue(customerId, departmentId, month) {
    const target = getTargetRecord(customerId, departmentId, month);
    if (target) return Number(target.offered_quantity) || 0;
    const department = (state.data?.customer_departments || []).find(item =>
      String(item.id || '') === String(departmentId || '')
      && String(item.customer_id || '') === String(customerId || '')
      && item.is_active !== false
    );
    const monthlyCapacity = numberValue(department, ['monthly_capacity']);
    return monthlyCapacity !== null && monthlyCapacity > 0 ? monthlyCapacity : null;
  }

  function getMarketingCustomerId(order) {
    const customerId = String(firstValue(order, ['customer_id', 'customerId'], ''));
    if (customerId) return customerId;
    const normalizedName = normalizeKey(buyerName(order));
    const customer = (state.data?.customers || []).find(item => normalizeKey(customerName(item)) === normalizedName);
    return String(customer?.id || '');
  }

  function getMarketingDepartmentId(order, customerId) {
    const departmentId = String(firstValue(order, ['department_id', 'departmentId'], ''));
    if (departmentId) return departmentId;
    const departmentName = normalizeKey(firstValue(order, ['department'], ''));
    const department = (state.data?.customer_departments || []).find(item =>
      String(item.customer_id || '') === String(customerId || '')
      && departmentName
      && normalizeKey(item.name) === departmentName
    );
    return String(department?.id || '');
  }

  function customerForInvoice(invoice, customers = state.data?.customers || []) {
    const customerId = String(firstValue(invoice, ['customer_id', 'customerId'], ''));
    const consignee = firstValue(invoice, ['consignee_name', 'consignee', 'customer_name'], '');
    const customer = customers.find(item => String(item.id || '') === customerId)
      || customers.find(item => normalizeKey(item.name) === normalizeKey(consignee));
    return {
      id: String(customer?.id || customerId || normalizeKey(consignee) || 'unlinked'),
      name: String(firstValue(customer, ['name', 'customer_name', 'company_name'], consignee || 'Customer not linked')),
      country: String(firstValue(customer, ['country', 'country_name', 'billing_country'], 'Country not recorded'))
    };
  }

  function invoiceQuantity(invoice) {
    return (invoice.invoice_items || []).reduce((sum, item) => {
      const quantity = Number(firstValue(item, ['quantity', 'total_quantity', 'qty', 'pcs'], 0));
      return sum + (Number.isFinite(quantity) ? quantity : 0);
    }, 0);
  }

  function invoiceCurrency(invoice) {
    return String(firstValue(invoice, ['currency', 'currency_code', 'invoice_currency'], 'INR'));
  }

  function invoiceValue(invoice) {
    const value = Number(firstValue(invoice, ['grand_total', 'total_amount', 'invoice_total'], NaN));
    return Number.isFinite(value) ? value : null;
  }

  function validInvoices(invoices = getInvoices()) {
    return invoices.filter(invoice => !['cancelled', 'canceled', 'void'].includes(
      String(firstValue(invoice, ['status'], '')).trim().toLowerCase()
    ));
  }

  function ratioPercent(numerator, denominator) {
    return Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0
      ? numerator / denominator * 100
      : null;
  }

  function orderMap() {
    return new Map(getOrders().map(order => [String(order.id || ''), order]));
  }

  function matchesSeason(order) {
    const season = selectedFilter('season');
    if (season === 'all') return true;
    if (String(firstValue(order, ['season_id', 'seasonId'], '')) === season) return true;
    const selected = (state.data?.seasons || []).find(item => String(item.id) === season);
    if (!selected) return false;
    const orderSeason = firstValue(order, ['season', 'season_name', 'seasonName'], '');
    const normalize = value => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!orderSeason) return true;
    const orderSeasonKey = normalize(orderSeason);
    const seasonNameKey = normalize(selected.name || '');
    const seasonYearKey = normalize(selected.year || '');
    return orderSeasonKey === normalize([selected.name, selected.year].filter(Boolean).join(' '))
      || (Boolean(seasonYearKey) && orderSeasonKey.includes(seasonYearKey) && orderSeasonKey.includes(seasonNameKey));
  }

  function matchesPeriod(order) {
    const from = selectedFilter('month-from');
    const to = selectedFilter('month-to');
    const month = orderCapacityMonth(order);
    if (!month) return (!from || from === 'all') && (!to || to === 'all');
    return (!from || from === 'all' || month >= from) && (!to || to === 'all' || month <= to);
  }

  function matchesBuyer(order) {
    const buyer = selectedFilter('buyer');
    return buyer === 'all' || buyerName(order) === buyer;
  }

  function matchesOrderFilters(order) {
    return matchesSeason(order) && matchesPeriod(order) && matchesBuyer(order);
  }

  function isActiveEnquiry(order) {
    const normalizeStage = value => String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-');
    const stage = normalizeStage(firstValue(order, ['order_stage', 'enquiry_status', 'order_status'], ''));
    if (['enquiry', 'active', 'pending', 'active-enquiry'].includes(stage)) return true;
    if (['confirmed', 'in-production', 'completed', 'cancelled', 'closed', 'rejected'].includes(stage)) return false;
    const status = normalizeStage(order?.status);
    if (['enquiry', 'pending', 'active-enquiry'].includes(status)) return true;
    return !stage && status === 'active';
  }

  function styleOrderQuantity(order) {
    const quantities = ['order_quantity', 'total_order_quantity', 'quantity', 'number_of_pcs']
      .map(field => numberValue(order, [field]))
      .filter(quantity => quantity !== null && quantity > 0);
    return quantities[0] || 0;
  }

  function enquiryQuantity(order) {
    return styleOrderQuantity(order);
  }

  function marketingEnquiryMonth(order) {
    return monthKey(firstValue(order, [
      'expected_confirmation_date',
      'expected_confirm_date',
      'estimated_confirmation_date',
      'confirmation_date',
      'confirm_date',
      'fob_date',
      'est_pcd_date',
      'order_confirmation_date',
      'created_at'
    ], ''));
  }

  function matchesMarketingBuyerFilters(order) {
    const selectedBuyer = selectedFilter('buyer');
    if (selectedBuyer !== 'all' && normalizeKey(buyerName(order)) !== normalizeKey(selectedBuyer)) return false;
    const selectedRegion = document.querySelector(`#${rootId} [data-three-t-marketing-region]`)?.value || 'all';
    const selectedTeam = document.querySelector(`#${rootId} [data-three-t-marketing-team]`)?.value || 'all';
    if (selectedRegion === 'all' && selectedTeam === 'all') return true;
    const customerId = getMarketingCustomerId(order);
    const customer = (state.data?.customers || []).find(item => String(item.id || '') === customerId);
    return Boolean(customer)
      && (selectedRegion === 'all' || customerRegion(customer) === selectedRegion)
      && (selectedTeam === 'all' || customerTeam(customer) === selectedTeam);
  }

  function marketingPlanOrders(months) {
    const selectedMonths = new Set(months);
    return getOrders().filter(order => {
      if (!matchesMarketingBuyerFilters(order)) return false;
      if (isActiveEnquiry(order)) return selectedMonths.has(marketingEnquiryMonth(order));
      if (String(firstValue(order, ['order_stage'], '')).trim().toLowerCase() !== 'confirmed') return false;
      return selectedMonths.has(orderCapacityMonth(order));
    });
  }

  function marketingPlanAllocations(months, orders = marketingPlanOrders(months)) {
    const ordersById = new Map(orders.map(order => [String(order.id || ''), order]));
    return getAllocations().filter(allocation => {
      if (String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() !== 'allocated'
        || !matchesUnit(allocation)) return false;
      const order = ordersById.get(orderIdOf(allocation));
      return order && String(firstValue(order, ['order_stage'], '')).trim().toLowerCase() === 'confirmed';
    });
  }

  function marketingPlanTotals(months, entries) {
    const offered = entries.reduce((sum, entry) =>
      sum + months.reduce((monthSum, month) => monthSum + (entry.months[month].offered || 0), 0), 0);
    const orders = marketingPlanOrders(months);
    const allocations = marketingPlanAllocations(months, orders);
    const enquiries = orders.filter(isActiveEnquiry);
    return {
      offered,
      booked: entries.reduce((sum, entry) => sum + months.reduce((monthSum, month) =>
        monthSum + entry.months[month].booked + entry.months[month].pending, 0), 0),
      enquiries: sumEnquiryQuantity(enquiries),
      enquiryCount: new Set(enquiries.map(order => String(order.id || styleLabel(order)))).size,
      orders,
      allocations,
      activeEnquiries: enquiries
    };
  }

  function selectedEnquiries() {
    return getOrders().filter(isActiveEnquiry);
  }

  function getEnquiryPipeline() {
    const startValue = selectedFilter('enquiry-from');
    const endValue = selectedFilter('enquiry-to');
    const hasRange = Boolean(startValue || endValue);
    const validRange = !startValue || !endValue || startValue <= endValue;
    const active = selectedEnquiries();
    const pipeline = { startValue, endValue, hasRange, validRange, active, activeCount: active.length, undated: [], outsideRange: [], total: [] };
    if (!validRange) return pipeline;
    active.forEach(order => {
      const dateValue = firstValue(order, [
        'order_confirmation_date',
        'expected_confirmation_date',
        'expected_confirm_date',
        'estimated_confirmation_date',
        'confirmation_date',
        'confirm_date'
      ], '');
      const date = dateValue ? String(dateValue).slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        pipeline.undated.push(order);
        if (!hasRange) pipeline.total.push(order);
      } else if ((!startValue || date >= startValue) && (!endValue || date <= endValue)) {
        pipeline.total.push(order);
      } else {
        pipeline.outsideRange.push({ order, date });
      }
    });
    return pipeline;
  }

  function matchesUnit(allocation) {
    const unit = selectedFilter('unit');
    if (unit === 'all') return true;
    return String(firstValue(allocation, ['factory_id', 'factoryId', 'factory_capacity_master_id'], '')) === unit;
  }

  function selectedOrders() {
    const orders = getOrders().filter(matchesOrderFilters);
    const unit = selectedFilter('unit');
    if (unit === 'all') return orders;
    const matchingOrderIds = new Set(getAllocations()
      .filter(matchesUnit)
      .map(orderIdOf)
      .filter(Boolean));
    return orders.filter(order => matchingOrderIds.has(String(order.id || '')));
  }

  function selectedAllocations() {
    const ordersById = orderMap();
    return getAllocations().filter(allocation => {
      if (String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() !== 'allocated') return false;
      if (!matchesUnit(allocation)) return false;
      const order = ordersById.get(orderIdOf(allocation));
      return order && String(order.order_stage || '').toLowerCase() === 'confirmed' && matchesOrderFilters(order);
    });
  }

  function setStatus(message, isError = false) {
    const status = document.querySelector(`#${rootId} [data-three-t-status]`);
    const text = status?.querySelector('[data-three-t-status-text]');
    if (status) {
      if (text) text.textContent = message;
      else status.textContent = message;
      status.classList.toggle('is-error', isError);
    }
  }

  function renderMetrics(container, metrics) {
    if (!container) return;
    container.innerHTML = metrics.map(([label, value, note]) => `
      <article class="three-t-metric">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}</strong>
        <small>${escapeHtml(note)}</small>
      </article>
    `).join('');
  }

  function capacityUnits() {
    let units = state.data?.factory_capacity_master || [];
    const selectedUnit = selectedFilter('unit');
    if (selectedUnit !== 'all') units = units.filter(unit => String(unit.id || '') === selectedUnit);
    return units;
  }

  function getUnitMonthlyFactoryMinuteCapacity(unit) {
    const machines = numberValue(unit, ['machines', 'machine_count', 'machineCount']);
    const hours = numberValue(unit, ['hours_per_day', 'daily_operating_hours', 'dailyOperatingHours']);
    const workingDays = numberValue(unit, ['days_per_month', 'working_days_per_month', 'number_of_working_days', 'working_days']);
    const efficiencyValue = numberValue(unit, ['avg_efficiency', 'efficiency', 'target_efficiency']);
    if (machines === null || hours === null || workingDays === null || efficiencyValue === null
      || machines <= 0 || hours <= 0 || workingDays <= 0 || efficiencyValue < 0) return null;
    const efficiency = efficiencyValue > 1 ? efficiencyValue / 100 : efficiencyValue;
    return machines * hours * 60 * workingDays * efficiency;
  }

  function getCapacityTotals() {
    const units = capacityUnits().filter(unit => unit.is_active !== false);
    let offered = 0;
    let complete = units.length > 0;
    let totalLines = 0;
    const months = capacityMonthWindow();
    units.forEach(unit => {
      const dailyCapacity = numberValue(unit, ['daily_stitching_capacity', 'daily_capacity', 'dailyCapacity']);
      if (dailyCapacity === null) complete = false;
      else offered += dailyCapacity * 26 * months.length;
      totalLines += numberValue(unit, ['lines', 'line_count', 'lineCount']) || 0;
    });
    return { units, offered: complete && months.length ? offered : null, totalLines, months };
  }

  function allocationQuantity(allocation) {
    return numberValue(allocation, ['allocated_quantity', 'allocation_quantity', 'order_quantity', 'quantity']) || 0;
  }

  function quantityWithinCurrentOrder(order, quantity, alreadyAllocated) {
    const orderQuantity = numberValue(order, ['order_quantity', 'total_order_quantity', 'quantity']);
    return orderQuantity === null
      ? quantity
      : Math.min(quantity, Math.max(0, orderQuantity - alreadyAllocated));
  }

  function sumEnquiryQuantity(orders) {
    return orders.reduce((sum, order) => sum + enquiryQuantity(order), 0);
  }

  function enquirySummary(orders) {
    return `${formatQuantity(sumEnquiryQuantity(orders))} Pcs · ${formatQuantity(orders.length)} style(s)`;
  }

  function buyerName(order) {
    const storedName = firstValue(order, ['buyer_name', 'buyerName', 'customer_name', 'customer'], 'Buyer not specified');
    const customerId = String(firstValue(order, ['customer_id', 'customerId'], ''));
    const customers = state.data?.customers || [];
    const linkedCustomer = customers.find(customer => String(customer.id || '') === customerId)
      || customers.find(customer => normalizeKey(customerName(customer)) === normalizeKey(storedName));
    return linkedCustomer ? customerName(linkedCustomer) : String(storedName);
  }

  function customerName(customer) {
    return String(firstValue(customer, ['name', 'customer_name', 'company_name'], 'Customer name unavailable'));
  }

  function customerRegion(customer) {
    return String(firstValue(customer, ['region_name', 'region', 'sales_region', 'territory', 'country'], ''));
  }

  function customerTeam(customer) {
    return String(firstValue(customer, ['team_name', 'team', 'sales_team', 'merchandising_team'], ''));
  }

  function marketingBuyerOptions() {
    const names = new Map();
    (state.data?.customers || [])
      .filter(customer => customer.id)
      .forEach(customer => names.set(normalizeKey(customerName(customer)), customerName(customer)));
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }

  function marketingCustomerGroups() {
    const groups = new Map();
    (state.data?.customers || []).filter(customer => customer.id).forEach(customer => {
      groups.set(String(customer.id), {
        id: String(customer.id),
        name: customerName(customer),
        region: customerRegion(customer),
        team: customerTeam(customer),
        departments: (state.data?.customer_departments || [])
          .filter(department => String(department.customer_id || '') === String(customer.id) && department.is_active !== false)
          .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
      });
    });
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  function renderBuyerSidebar() {
    const list = document.querySelector(`#${rootId} [data-three-t-buyer-list]`);
    const count = document.querySelector(`#${rootId} [data-three-t-buyer-count]`);
    const title = document.querySelector(`#${rootId} [data-three-t-selected-buyer-title]`);
    const selectedBuyer = selectedFilter('buyer');
    const groups = marketingCustomerGroups();
    if (count) count.textContent = String(groups.length);
    if (title) {
      const department = (state.data?.customer_departments || []).find(item => String(item.id) === state.selectedDepartmentId);
      title.textContent = department ? `${selectedBuyer} · ${department.name}` : selectedBuyer === 'all' ? 'All Buyers' : selectedBuyer;
    }
    if (!list) return;

    const orders = selectedOrders();
    const bookedByBuyer = new Map();
    const pendingByBuyer = new Map();
    const ordersById = orderMap();
    getAllocations().forEach(allocation => {
      if (String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() !== 'allocated'
        || !matchesUnit(allocation)) return;
      const order = ordersById.get(orderIdOf(allocation));
      if (!order || String(firstValue(order, ['order_stage'], '')).toLowerCase() !== 'confirmed'
        || !matchesSeason(order) || !matchesPeriod(order)) return;
      const name = buyerName(order);
      bookedByBuyer.set(name, (bookedByBuyer.get(name) || 0) + allocationQuantity(allocation));
    });
    orders.filter(isActiveEnquiry).forEach(order => {
      const name = buyerName(order);
      pendingByBuyer.set(name, (pendingByBuyer.get(name) || 0) + enquiryQuantity(order));
    });

    list.innerHTML = `
      <button type="button" class="three-t-buyer-option three-t-buyer-option--all" data-three-t-marketing-buyer="all" aria-pressed="${selectedBuyer === 'all'}">
        <strong>All Buyers</strong><small>${formatQuantity(orders.length)} style orders in scope</small>
      </button>
      ${groups.map(group => {
        const selected = normalizeKey(selectedBuyer) === normalizeKey(group.name);
        const expanded = state.expandedBuyerIds.has(group.id || group.name);
        const booked = bookedByBuyer.get(group.name) || 0;
        const pending = pendingByBuyer.get(group.name) || 0;
        const toggle = group.departments.length
          ? `<button type="button" class="three-t-buyer-expand" data-three-t-toggle-buyer="${escapeHtml(group.id || group.name)}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${escapeHtml(group.name)} departments" aria-expanded="${expanded}"><i class="fas fa-chevron-${expanded ? 'down' : 'right'}" aria-hidden="true"></i></button>`
          : '<span class="three-t-buyer-expand-placeholder"></span>';
        const departments = group.departments.length ? `<div class="three-t-department-list" ${expanded ? '' : 'hidden'}>
          ${group.departments.map(department => `
            <button type="button" class="three-t-department-option" data-three-t-marketing-department="${escapeHtml(department.id)}" data-three-t-marketing-customer="${escapeHtml(group.id)}" aria-pressed="${state.selectedDepartmentId === String(department.id)}">
              <span>${escapeHtml(department.name)}</span><small>${escapeHtml(department.code || '')}</small>
            </button>
          `).join('')}
        </div>` : '';
        return `<div class="three-t-buyer-group">
          <div class="three-t-buyer-option-row">${toggle}
            <button type="button" class="three-t-buyer-option" data-three-t-marketing-buyer="${escapeHtml(group.name)}" aria-pressed="${selected}">
              <strong>${escapeHtml(group.name)}</strong><small>${formatQuantity(booked)} booked · ${formatQuantity(pending)} enquiry pcs</small>
            </button>
          </div>
          ${departments}
        </div>`;
      }).join('')}
    `;
    const search = normalizeKey(document.querySelector(`#${rootId} [data-three-t-buyer-search]`)?.value || '');
    list.querySelectorAll('[data-three-t-marketing-buyer]').forEach(button => {
      const matches = !search || normalizeKey(button.textContent).includes(search);
      const group = button.closest('.three-t-buyer-group');
      if (group) group.hidden = !matches;
      else button.hidden = !matches;
    });
  }

  function getFactoryMinuteCapacity() {
    const units = capacityUnits().filter(unit => unit.is_active !== false);
    const months = capacityMonthWindow();
    if (!units.length || !months.length) return null;
    let total = 0;
    for (const unit of units) {
      const monthlyCapacity = getUnitMonthlyFactoryMinuteCapacity(unit);
      if (monthlyCapacity === null) return null;
      total += monthlyCapacity * months.length;
    }
    return total;
  }

  function getMonthlyFactoryMinuteCapacity(monthCount = 1) {
    const units = (state.data?.factory_capacity_master || []).filter(unit => unit.is_active !== false);
    if (!units.length || monthCount < 1) return null;
    let total = 0;
    for (const unit of units) {
      const monthlyCapacity = getUnitMonthlyFactoryMinuteCapacity(unit);
      if (monthlyCapacity === null) return null;
      total += monthlyCapacity * monthCount;
    }
    return total;
  }

  function getExistingBookedMinutes() {
    const ordersById = orderMap();
    let total = 0;
    for (const allocation of selectedAllocations()) {
      const quantity = allocationQuantity(allocation);
      if (quantity <= 0) continue;
      const order = ordersById.get(orderIdOf(allocation));
      const sam = numberValue(allocation, ['garment_sam', 'sam', 'booking_sam', 'bookingSam'])
        ?? numberValue(order, ['booking_sam', 'bookingSam', 'garment_sam', 'garmentSam', 'sam']);
      if (sam === null || sam <= 0) return null;
      total += quantity * sam;
    }
    return total;
  }

  function proposedMinutes(draft) {
    const quantity = Number(draft.quantity);
    const sam = Number(draft.sam);
    return Number.isFinite(quantity) && quantity > 0 && Number.isFinite(sam) && sam > 0
      ? quantity * sam
      : null;
  }

  function renderBulkBookingTable() {
    const tbody = document.querySelector(`#${rootId} [data-three-t-bulk-booking-rows]`);
    if (!tbody) return;
    if (!state.bookingDrafts.length) {
      renderEmptyRow(tbody, 6, 'Select “Add target row” to preview a bulk booking against the selected factory capacity.');
      return;
    }
    const customers = (state.data?.customers || []).filter(customer => customer.id && customer.is_active !== false);
    const customerOptions = customers.map(customer =>
      `<option value="${escapeHtml(customer.id)}">${escapeHtml(customerName(customer))}</option>`
    ).join('');
    tbody.innerHTML = state.bookingDrafts.map(draft => `
      <tr data-three-t-booking-row="${draft.id}">
        <td><select aria-label="Customer or buyer" data-three-t-booking-id="${draft.id}" data-three-t-booking-field="customerId">
          <option value="">Select customer</option>
          ${customerOptions}
        </select></td>
        <td><input type="text" maxlength="100" aria-label="Style or target reference" placeholder="Style / reference" value="${escapeHtml(draft.reference)}" data-three-t-booking-id="${draft.id}" data-three-t-booking-field="reference"></td>
        <td><input type="number" min="1" step="1" inputmode="numeric" aria-label="Target quantity in pieces" placeholder="Target qty" value="${escapeHtml(draft.quantity)}" data-three-t-booking-id="${draft.id}" data-three-t-booking-field="quantity"></td>
        <td><input type="number" min="0.01" step="0.01" inputmode="decimal" aria-label="SAM minutes per piece" placeholder="SAM" value="${escapeHtml(draft.sam)}" data-three-t-booking-id="${draft.id}" data-three-t-booking-field="sam"></td>
        <td class="is-number" data-three-t-booking-minutes="${draft.id}">—</td>
        <td><button type="button" class="three-t-remove-booking-row" data-three-t-remove-booking="${draft.id}" aria-label="Remove target row">Remove</button></td>
      </tr>
    `).join('');
    state.bookingDrafts.forEach(draft => {
      const select = tbody.querySelector(`[data-three-t-booking-id="${draft.id}"][data-three-t-booking-field="customerId"]`);
      if (select) select.value = draft.customerId;
    });
  }

  function renderBulkBookingSummary() {
    const capacity = getFactoryMinuteCapacity();
    const committed = getExistingBookedMinutes();
    const draftMinutes = state.bookingDrafts.map(proposedMinutes);
    const proposed = draftMinutes.reduce((sum, minutes) => sum + (minutes || 0), 0);
    const before = capacity === null || committed === null ? null : capacity - committed;
    const remaining = before === null ? null : before - proposed;
    const setText = (selector, value) => {
      const element = document.querySelector(`#${rootId} ${selector}`);
      if (element) element.textContent = value;
      return element;
    };
    setText('[data-three-t-minute-capacity]', formatQuantity(capacity));
    setText('[data-three-t-minute-committed]', formatQuantity(committed));
    setText('[data-three-t-minute-proposed]', formatQuantity(proposed));
    setText('[data-three-t-minute-before]', formatQuantity(before));
    const remainingElement = setText('[data-three-t-minute-remaining]', formatQuantity(remaining));
    const status = document.querySelector(`#${rootId} [data-three-t-minute-status]`);
    const note = document.querySelector(`#${rootId} [data-three-t-minute-note]`);
    const incomplete = state.bookingDrafts.some((draft, index) =>
      !draft.customerId || !draft.reference.trim() || draftMinutes[index] === null
    );
    if (remainingElement) remainingElement.classList.toggle('is-overbooked', remaining !== null && remaining < 0);
    if (status) {
      status.textContent = remaining === null
        ? committed === null
          ? 'Existing bookings need SAM data to calculate the balance'
          : 'Factory minute capacity is unavailable for this scope'
        : remaining < 0
          ? `Short by ${formatQuantity(Math.abs(remaining))} min`
          : incomplete
            ? 'Complete each row to validate the full target'
            : state.bookingDrafts.length
              ? 'Within factory capacity'
              : 'No proposed targets entered';
      status.classList.toggle('is-overbooked', remaining !== null && remaining < 0);
    }
    if (note) {
      const messages = [];
      if (capacity === null) messages.push('Factory SAM minutes need active unit master values for machines, hours/day, working days/month, and efficiency.');
      if (committed === null) messages.push('At least one confirmed allocation has no valid SAM; existing booked minutes cannot be fully calculated.');
      if (incomplete) messages.push('Complete customer, style/reference, target quantity, and SAM for every row.');
      if (!Array.isArray(state.data?.customers)) messages.push('Customer master data is unavailable; target customer selection cannot be validated.');
      if (!messages.length) messages.push('Preview only: values are not saved as orders or factory allocations.');
      note.textContent = messages.join(' ');
      note.classList.toggle('is-error', committed === null || (remaining !== null && remaining < 0));
      note.classList.toggle('is-warning', capacity === null || incomplete);
    }
    state.bookingDrafts.forEach(draft => {
      const cell = document.querySelector(`#${rootId} [data-three-t-booking-minutes="${draft.id}"]`);
      if (cell) cell.textContent = formatQuantity(proposedMinutes(draft));
    });
  }

  function renderBulkBooking() {
    renderBulkBookingTable();
    renderBulkBookingSummary();
  }

  function financialPeriodRange(financialYear, period) {
    const year = Number(financialYear);
    const startMonths = { FY: 3, Q1: 3, Q2: 6, Q3: 9, Q4: 0 };
    const startMonth = startMonths[period];
    if (!Number.isInteger(year) || startMonth === undefined) return null;
    const startYear = period === 'Q4' ? year + 1 : year;
    const monthCount = period === 'FY' ? 12 : 3;
    const start = new Date(Date.UTC(startYear, startMonth, 1));
    const end = new Date(Date.UTC(startYear, startMonth + monthCount, 1));
    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10)
    };
  }

  function shiftDateKeyByYear(dateKey, offset) {
    const [year, month, day] = dateKey.split('-').map(Number);
    const shiftedYear = year + offset;
    const lastDay = new Date(Date.UTC(shiftedYear, month, 0)).getUTCDate();
    return `${shiftedYear}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  }

  function businessPeriodComparison(financialYear, period, now = new Date()) {
    const year = Number(financialYear);
    const current = financialPeriodRange(year, period);
    const previous = financialPeriodRange(year - 1, period);
    if (!current || !previous) return null;

    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    if (current.start > today) return { notStarted: true, current, previous };

    const currentFinancialYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const isPartialPeriod = year === currentFinancialYear && current.end > tomorrowKey;
    if (isPartialPeriod) {
      current.end = tomorrowKey;
      previous.end = shiftDateKeyByYear(tomorrowKey, -1);
    }
    return { current, previous, isPartialPeriod };
  }

  function renderBusinessDistribution(countryBody, trendBody, data) {
    if (!countryBody && !trendBody) return;
    const customers = data?.customers || [];
    const invoices = validInvoices(data?.invoices || []);
    const countryGroups = new Map();

    invoices.forEach(invoice => {
      const customer = customerForInvoice(invoice, customers);
      const country = customer.country || 'Country not recorded';
      const value = invoiceValue(invoice);
      const quantity = invoiceQuantity(invoice);
      const currency = invoiceCurrency(invoice);
      const countryKey = `${country}::${currency}`;
      const countryGroup = countryGroups.get(countryKey) || { country, currency, value: 0, quantity: 0, invoices: 0 };
      if (value !== null) countryGroup.value += value;
      countryGroup.quantity += quantity;
      countryGroup.invoices += 1;
      countryGroups.set(countryKey, countryGroup);
    });

    const totalByCurrency = new Map();
    [...countryGroups.values()].forEach(group => {
      totalByCurrency.set(group.currency, (totalByCurrency.get(group.currency) || 0) + group.value);
    });
    const countries = [...countryGroups.values()].sort((a, b) => b.value - a.value);
    if (countryBody) {
      if (!countries.length) {
        renderEmptyRow(countryBody, 6, 'No invoice country/value records are available.');
      } else {
        countryBody.innerHTML = countries.map(group => {
          const share = ratioPercent(group.value, totalByCurrency.get(group.currency));
          return `<tr>
            <td><strong>${escapeHtml(group.country)}</strong></td>
            <td>${escapeHtml(group.currency)}</td>
            <td class="is-number">${escapeHtml(formatBusinessValue(group.value))}</td>
            <td class="is-number">${escapeHtml(formatQuantity(group.quantity))}</td>
            <td class="is-number">${escapeHtml(formatQuantity(group.invoices))}</td>
            <td class="is-number">${share === null ? '—' : `${share.toFixed(1)}%`}</td>
          </tr>`;
        }).join('');
      }
    }

    if (trendBody) {
      const yearFilter = document.querySelector('[data-three-t-trend-year]');
      const periodFilter = document.querySelector('[data-three-t-trend-period]');
      const currentLabel = document.querySelector('[data-three-t-trend-current-label]');
      const previousLabel = document.querySelector('[data-three-t-trend-previous-label]');
      const now = new Date();
      const currentFinancialYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      const financialYears = new Set([currentFinancialYear]);
      invoices.forEach(invoice => {
        const invoiceMonth = monthKey(firstValue(invoice, ['invoice_date', 'created_at'], ''));
        const [invoiceYear, month] = invoiceMonth.split('-').map(Number);
        if (Number.isInteger(invoiceYear) && Number.isInteger(month) && month >= 1 && month <= 12) {
          financialYears.add(month >= 4 ? invoiceYear : invoiceYear - 1);
        }
      });
      const sortedFinancialYears = [...financialYears].sort((a, b) => b - a);
      if (yearFilter) {
        const selectedYear = yearFilter.value;
        yearFilter.replaceChildren(...sortedFinancialYears.map(year => {
          const option = document.createElement('option');
          option.value = String(year);
          option.textContent = `FY ${year}-${String(year + 1).slice(-2)}`;
          return option;
        }));
        yearFilter.value = sortedFinancialYears.includes(Number(selectedYear))
          ? selectedYear
          : String(currentFinancialYear);
      }

      const renderCustomerTrend = () => {
        const selectedYear = Number(yearFilter?.value || currentFinancialYear);
        const selectedPeriod = periodFilter?.value || 'FY';
        const comparison = businessPeriodComparison(selectedYear, selectedPeriod);
        if (!comparison) {
          renderEmptyRow(trendBody, 5, 'Select a valid financial year and period.');
          return;
        }

        const periodLabel = selectedPeriod === 'FY' ? 'Full FY' : selectedPeriod;
        const currentYearLabel = `FY ${selectedYear}-${String(selectedYear + 1).slice(-2)}`;
        const previousYearLabel = `FY ${selectedYear - 1}-${String(selectedYear).slice(-2)}`;
        if (currentLabel) {
          currentLabel.textContent = `${currentYearLabel} · ${periodLabel}${comparison.isPartialPeriod ? ' to date' : ''}`;
        }
        if (previousLabel) previousLabel.textContent = `${previousYearLabel} · ${periodLabel}`;
        if (comparison.notStarted) {
          renderEmptyRow(trendBody, 5, 'The selected period has not started yet.');
          return;
        }

        const customerGroups = new Map();
        invoices.forEach(invoice => {
          const invoiceDate = String(firstValue(invoice, ['invoice_date', 'created_at'], '')).slice(0, 10);
          const inCurrent = invoiceDate >= comparison.current.start && invoiceDate < comparison.current.end;
          const inPrevious = invoiceDate >= comparison.previous.start && invoiceDate < comparison.previous.end;
          if (!inCurrent && !inPrevious) return;

          const customer = customerForInvoice(invoice, customers);
          const currency = invoiceCurrency(invoice);
          const customerKey = `${customer.id}::${currency}`;
          const group = customerGroups.get(customerKey) || {
            name: customer.name,
            country: customer.country,
            currency,
            currentValue: 0,
            previousValue: 0,
            hasCurrentInvoice: false,
            hasPreviousInvoice: false
          };
          const value = invoiceValue(invoice) || 0;
          if (inCurrent) {
            group.currentValue += value;
            group.hasCurrentInvoice = true;
          }
          if (inPrevious) {
            group.previousValue += value;
            group.hasPreviousInvoice = true;
          }
          customerGroups.set(customerKey, group);
        });

        const statusRank = { 'At risk': 0, Stable: 1, Improving: 2, 'New business': 3, 'No business': 4 };
        const trends = [...customerGroups.values()]
          .filter(group => group.hasCurrentInvoice || group.hasPreviousInvoice)
          .map(group => {
            const change = group.previousValue > 0
              ? (group.currentValue - group.previousValue) / group.previousValue * 100
              : null;
            const status = group.previousValue === 0 && group.currentValue > 0
              ? 'New business'
              : change !== null && change <= -20
                ? 'At risk'
                : change !== null && change >= 20
                  ? 'Improving'
                  : group.currentValue > 0 ? 'Stable' : 'No business';
            return { ...group, change, status };
          })
          .sort((a, b) => statusRank[a.status] - statusRank[b.status]
            || (a.change ?? 0) - (b.change ?? 0)
            || a.name.localeCompare(b.name));

        if (!trends.length) {
          renderEmptyRow(trendBody, 5, 'No invoices are available in this period or the matching prior-FY period.');
          return;
        }
        trendBody.innerHTML = trends.map(group => {
          const statusClass = group.status === 'At risk'
            ? 'is-overdue'
            : group.status === 'Improving' || group.status === 'New business'
              ? 'is-booked'
              : 'is-open';
          return `<tr>
            <td><strong>${escapeHtml(group.name)}</strong><small>${escapeHtml(group.country)} · ${escapeHtml(group.currency)}</small></td>
            <td class="is-number">${escapeHtml(formatBusinessValue(group.currentValue))}</td>
            <td class="is-number">${escapeHtml(formatBusinessValue(group.previousValue))}</td>
            <td class="is-number">${group.change === null ? '—' : `${group.change > 0 ? '+' : ''}${group.change.toFixed(1)}%`}</td>
            <td><span class="three-t-status-pill ${statusClass}">${escapeHtml(group.status)}</span></td>
          </tr>`;
        }).join('');
      };

      if (yearFilter) yearFilter.onchange = renderCustomerTrend;
      if (periodFilter) periodFilter.onchange = renderCustomerTrend;
      renderCustomerTrend();
    }
  }

  function renderCapacityAnalytics(orders, allocations, enquiries, offered, months, entries) {
    const orderById = orderMap();
    const offeredByBuyer = new Map();
    entries.forEach(entry => {
      const offeredForBuyer = months.reduce((sum, month) => sum + (entry.months[month].offered || 0), 0);
      offeredByBuyer.set(entry.customerName, (offeredByBuyer.get(entry.customerName) || 0) + offeredForBuyer);
    });
    const enquiriesByBuyer = new Map();
    enquiries.forEach(order => {
      const buyer = buyerName(order);
      enquiriesByBuyer.set(buyer, (enquiriesByBuyer.get(buyer) || 0) + enquiryQuantity(order));
    });
    const bookedByBuyer = new Map();
    orders.forEach(order => {
      if (String(firstValue(order, ['order_stage'], '')).trim().toLowerCase() !== 'confirmed') return;
      const buyer = buyerName(order);
      bookedByBuyer.set(buyer, (bookedByBuyer.get(buyer) || 0) + styleOrderQuantity(order));
    });
    const allocatedByBuyer = new Map();
    allocations.forEach(allocation => {
      const order = orderById.get(orderIdOf(allocation));
      if (!order) return;
      const buyer = buyerName(order);
      allocatedByBuyer.set(buyer, (allocatedByBuyer.get(buyer) || 0) + allocationQuantity(allocation));
    });
    const customerBody = document.querySelector(`#${rootId} [data-three-t-customer-capacity]`);
    const buyers = [...new Set([
      ...orders.map(buyerName),
      ...offeredByBuyer.keys(),
      ...bookedByBuyer.keys(),
      ...allocatedByBuyer.keys(),
      ...enquiriesByBuyer.keys()
    ])].sort((a, b) => a.localeCompare(b));
    const totalPending = sumEnquiryQuantity(enquiries);
    const totalBooked = allocations.reduce((sum, allocation) => sum + allocationQuantity(allocation), 0);
    const projected = totalBooked + totalPending;
    const projectedUtilization = ratioPercent(projected, offered);
    const openCapacity = offered === null ? null : offered - projected;

    if (!buyers.length) renderEmptyRow(customerBody, 5, 'No buyer capacity data is available for this filter scope.');
    else customerBody.innerHTML = buyers.map(buyer => {
      const booked = bookedByBuyer.get(buyer) || 0;
      const allocated = allocatedByBuyer.get(buyer) || 0;
      const pending = enquiriesByBuyer.get(buyer) || 0;
      const buyerProjected = booked + pending;
      const share = ratioPercent(buyerProjected, offeredByBuyer.get(buyer));
      return `<tr>
        <td><strong>${escapeHtml(buyer)}</strong></td>
        <td class="is-number">${escapeHtml(formatQuantity(booked))}</td>
        <td class="is-number">${escapeHtml(formatQuantity(allocated))}</td>
        <td class="is-number">${escapeHtml(formatQuantity(pending))}</td>
        <td class="is-number">${share === null ? '—' : `${share.toFixed(1)}%`}</td>
      </tr>`;
    }).join('');

    const projectedElement = document.querySelector(`#${rootId} [data-three-t-projected-utilization]`);
    const openElement = document.querySelector(`#${rootId} [data-three-t-open-capacity]`);
    const pendingElement = document.querySelector(`#${rootId} [data-three-t-pending-bookings]`);
    if (projectedElement) projectedElement.textContent = projectedUtilization === null ? '—' : `${projectedUtilization.toFixed(1)}%`;
    if (openElement) openElement.textContent = formatQuantity(openCapacity);
    if (pendingElement) pendingElement.textContent = formatQuantity(totalPending);

    const deadlineBody = document.querySelector(`#${rootId} [data-three-t-booking-deadlines]`);
    const allocationsByOrder = new Map();
    allocations.forEach(allocation => {
      const id = orderIdOf(allocation);
      allocationsByOrder.set(id, (allocationsByOrder.get(id) || 0) + allocationQuantity(allocation));
    });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const deadlines = orders
      .filter(order => isActiveEnquiry(order) || String(order.order_stage || '').toLowerCase() === 'confirmed')
      .map(order => {
        const active = isActiveEnquiry(order);
        const deadline = active
          ? firstValue(order, ['order_confirmation_date', 'expected_confirmation_date', 'expected_confirm_date'], '')
          : firstValue(order, ['fob_date', 'est_pcd_date'], '');
        const booked = allocationsByOrder.get(String(order.id || '')) || 0;
        const quantity = active ? enquiryQuantity(order) : booked;
        const deadlineDate = deadline ? new Date(`${String(deadline).slice(0, 10)}T00:00:00`) : null;
        const daysUntil = deadlineDate && !Number.isNaN(deadlineDate.getTime())
          ? Math.ceil((deadlineDate.getTime() - today.getTime()) / 86400000)
          : null;
        const visibility = daysUntil === null ? 'Date not set' : daysUntil < 0 ? 'Overdue' : daysUntil <= 14 ? 'Due within 14 days' : 'On track';
        return { order, active, deadline, quantity, daysUntil, visibility };
      })
      .sort((a, b) => (a.daysUntil ?? Number.MAX_SAFE_INTEGER) - (b.daysUntil ?? Number.MAX_SAFE_INTEGER));
    if (!deadlines.length) renderEmptyRow(deadlineBody, 7, 'No active enquiries or confirmed bookings are available for this scope.');
    else deadlineBody.innerHTML = deadlines.map(({ order, active, deadline, quantity, visibility }) => {
      const statusClass = visibility === 'Overdue' ? 'is-overdue'
        : visibility === 'Date not set' ? 'is-unavailable'
          : visibility === 'Due within 14 days' ? 'is-open' : 'is-booked';
      return `<tr>
        <td>${escapeHtml(buyerName(order))}</td>
        <td><strong>${escapeHtml(styleLabel(order))}</strong></td>
        <td>${escapeHtml(String(order.order_stage || 'active enquiry').replace(/[_-]/g, ' '))}</td>
        <td>${active ? 'Expected confirmation' : order.fob_date ? 'FOB date' : 'Planned completion'}</td>
        <td>${escapeHtml(formatDate(deadline))}</td>
        <td class="is-number">${escapeHtml(formatQuantity(quantity))}</td>
        <td><span class="three-t-status-pill ${statusClass}">${escapeHtml(visibility)}</span></td>
      </tr>`;
    }).join('');
  }

  function asPercent(numerator, denominator) {
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
    return Math.max(0, Math.min(100, numerator / denominator * 100));
  }

  function renderEmptyRow(tbody, columnCount, message) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="${columnCount}" class="three-t-empty">${escapeHtml(message)}</td></tr>`;
  }

  function populateFilters() {
    const seasonSelect = document.querySelector(`#${rootId} [data-three-t-season]`);
    const unitSelect = document.querySelector(`#${rootId} [data-three-t-unit]`);
    const buyerSelect = document.querySelector(`#${rootId} [data-three-t-buyer]`);
    const marketingUnitSelect = document.querySelector(`#${rootId} [data-three-t-marketing-unit]`);
    const marketingBuyerSelect = document.querySelector(`#${rootId} [data-three-t-marketing-buyer]`);
    if (!seasonSelect || !unitSelect || !state.data) return;

    const previousSeason = seasonSelect.value;
    const previousUnit = unitSelect.value;
    const previousBuyer = buyerSelect?.value || 'all';
    seasonSelect.replaceChildren(new Option('All seasons', 'all'));
    (state.data.seasons || []).forEach(season => {
      const label = [season.name, season.year].filter(Boolean).join(' ');
      seasonSelect.add(new Option(label, season.id));
    });
    const activeSeason = (state.data.seasons || []).find(season => season.is_active);
    if ([...seasonSelect.options].some(option => option.value === previousSeason)) {
      seasonSelect.value = previousSeason;
    } else if (activeSeason) {
      seasonSelect.value = activeSeason.id;
    }

    unitSelect.replaceChildren(new Option('All Units (Consolidated)', 'all'));
    (state.data.factory_capacity_master || []).forEach(unit => {
      if (!unit.id || !firstValue(unit, ['name', 'unit_name', 'factory_name'], '')) return;
      const label = firstValue(unit, ['name', 'unit_name', 'factory_name']);
      unitSelect.add(new Option(String(label), String(unit.id)));
    });
    if ([...unitSelect.options].some(option => option.value === previousUnit)) {
      unitSelect.value = previousUnit;
    }
    if (buyerSelect) {
      buyerSelect.replaceChildren(new Option('All buyers', 'all'));
      marketingBuyerOptions().forEach(buyer => buyerSelect.add(new Option(buyer, buyer)));
      if ([...buyerSelect.options].some(option => option.value === previousBuyer)) {
        buyerSelect.value = previousBuyer;
      } else {
        buyerSelect.value = 'all';
      }
    }
    if (marketingBuyerSelect) {
      marketingBuyerSelect.replaceChildren(new Option('All Buyers', 'all'));
      marketingBuyerOptions().forEach(buyer => marketingBuyerSelect.add(new Option(buyer, buyer)));
      marketingBuyerSelect.value = [...marketingBuyerSelect.options].some(option => option.value === previousBuyer)
        ? previousBuyer
        : 'all';
    }
    if (marketingUnitSelect) {
      marketingUnitSelect.replaceChildren(new Option('Select Unit', 'all'));
      (state.data.factory_capacity_master || []).forEach(unit => {
        const label = firstValue(unit, ['name', 'unit_name', 'factory_name'], '');
        if (unit.id && label) marketingUnitSelect.add(new Option(String(label), String(unit.id)));
      });
      marketingUnitSelect.value = [...marketingUnitSelect.options].some(option => option.value === previousUnit)
        ? previousUnit
        : 'all';
    }
    const yearSelect = document.querySelector(`#${rootId} [data-three-t-marketing-year]`);
    const monthSelect = document.querySelector(`#${rootId} [data-three-t-marketing-month]`);
    const timeframeSelect = document.querySelector(`#${rootId} [data-three-t-marketing-timeframe]`);
    if (yearSelect && monthSelect && timeframeSelect) {
      const currentDate = new Date();
      const currentYear = currentDate.getFullYear();
      const years = new Set(Array.from({ length: 5 }, (_, index) => String(currentYear - 2 + index)));
      (state.data.style_orders || []).forEach(order => {
        const year = orderCapacityMonth(order).slice(0, 4);
        if (year) years.add(year);
      });
      (state.data.marketing_capacity_targets || []).forEach(target => {
        const year = monthKey(target.target_month).slice(0, 4);
        if (year) years.add(year);
      });
      const previousYear = yearSelect.value;
      yearSelect.replaceChildren(...[...years].sort().map(year => new Option(year, year)));
      yearSelect.value = [...yearSelect.options].some(option => option.value === previousYear)
        ? previousYear
        : String(currentYear);
      const previousMonth = monthSelect.value;
      monthSelect.replaceChildren(...Array.from({ length: 12 }, (_, index) => {
        const monthNumber = String(index + 1).padStart(2, '0');
        const label = new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2020, index, 1));
        return new Option(label, monthNumber);
      }));
      monthSelect.value = [...monthSelect.options].some(option => option.value === previousMonth)
        ? previousMonth
        : String(currentDate.getMonth() + 1).padStart(2, '0');
      const previousTimeframe = timeframeSelect.value || '6';
      timeframeSelect.value = [...timeframeSelect.options].some(option => option.value === previousTimeframe)
        ? previousTimeframe
        : '6';
    }
    const dimensions = [
      ['region', customerRegion, 'All Regions'],
      ['team', customerTeam, 'All Teams']
    ];
    dimensions.forEach(([name, getValue, defaultLabel]) => {
      const select = document.querySelector(`#${rootId} [data-three-t-marketing-${name}]`);
      if (!select) return;
      const previous = select.value;
      const values = [...new Set((state.data.customers || [])
        .map(customer => getValue(customer).trim())
        .filter(Boolean))].sort((a, b) => a.localeCompare(b));
      select.replaceChildren(new Option(defaultLabel, 'all'), ...values.map(value => new Option(value, value)));
      select.value = [...select.options].some(option => option.value === previous) ? previous : 'all';
      select.disabled = values.length === 0;
      if (!values.length) select.options[0].textContent = `${defaultLabel} · not configured`;
    });
    window.tenantContext?.setSelectedUnitId(unitSelect.value === 'all' ? null : unitSelect.value);
    if (!state.marketingGroupsInitialized) {
      state.expandedBuyerIds = new Set(marketingCustomerGroups()
        .map(group => group.id || group.name));
      state.marketingGroupsInitialized = true;
    }
  }

  function renderOverview() {
    const months = marketingMonthWindow();
    const planEntries = getMarketingEntryRows(months);
    const planTotals = marketingPlanTotals(months, planEntries);
    const totalBookedQty = planTotals.booked;
    const offered = planTotals.offered;
    const enquiries = planTotals.activeEnquiries;
    const totalEnquiryQty = planTotals.enquiries;
    const netOpen = offered === null ? null : offered - totalBookedQty - totalEnquiryQty;
    const windowLabel = months.length
      ? `${new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(new Date(`${months[0]}-01T00:00:00`))} – ${new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(new Date(`${months[months.length - 1]}-01T00:00:00`))}`
      : 'no months selected';
    renderMetrics(document.querySelector(`#${rootId} [data-three-t-metrics]`), [
      ['Offered Capacity', formatQuantity(offered), `Marketing Plan · ${windowLabel}`],
      ['Confirmed Booked', formatQuantity(totalBookedQty), `Confirmed style-order pieces in Marketing Plan period · ${months.length} month(s)`],
      ['Active Enquiry Pipeline', formatQuantity(totalEnquiryQty), `${formatQuantity(planTotals.enquiryCount)} active style(s) · live style orders`],
      ['True Net Open Capacity', formatQuantity(netOpen), 'Marketing Plan offered less booked and active enquiry pieces']
    ]);

    const bookingTotal = document.querySelector(`#${rootId} [data-three-t-booking-total]`);
    if (bookingTotal) bookingTotal.textContent = `Combined Bookings: ${formatQuantity(totalBookedQty)} Pcs`;
    const tbody = document.querySelector(`#${rootId} [data-three-t-overview-orders]`);
    const buyersByName = new Map();
    const getBuyerGroup = name => {
      const key = normalizeKey(name);
      if (!buyersByName.has(key)) buyersByName.set(key, { buyer: name, offered: 0, booked: 0, enquiry: 0, styles: new Set() });
      return buyersByName.get(key);
    };
    planEntries.forEach(entry => {
      const group = getBuyerGroup(entry.customerName);
      months.forEach(month => {
        group.offered += entry.months[month].offered || 0;
        entry.months[month].bookedStyleIds.forEach(style => group.styles.add(style));
      });
    });
    planEntries.forEach(entry => {
      const group = getBuyerGroup(entry.customerName);
      months.forEach(month => {
        group.booked += entry.months[month].booked + entry.months[month].pending;
        entry.months[month].bookedStyleIds.forEach(style => group.styles.add(style));
      });
    });
    enquiries.forEach(order => {
      const buyer = buyerName(order);
      const group = getBuyerGroup(buyer);
      group.enquiry += enquiryQuantity(order);
      group.styles.add(String(order.id || styleLabel(order)));
    });
    const buyers = [...buyersByName.values()]
      .filter(group => group.offered || group.booked || group.enquiry)
      .sort((a, b) => a.buyer.localeCompare(b.buyer));
    if (!buyers.length) renderEmptyRow(tbody, 6, 'No Marketing Plan targets, bookings, or active enquiries are available for this period.');
    else tbody.innerHTML = buyers.map(group => {
      const buyerOpen = group.offered - group.booked - group.enquiry;
      const hasBooking = group.booked > 0;
      const status = hasBooking ? 'Booked' : 'Open';
      return `<tr>
        <td><strong>${escapeHtml(group.buyer)}</strong><small>${escapeHtml(`${group.styles.size} style(s)`)}</small></td>
        <td class="is-number" title="Offered capacity from this buyer's Marketing Plan targets">${escapeHtml(formatQuantity(group.offered))}</td>
        <td class="is-number">${escapeHtml(formatQuantity(group.booked))}</td>
        <td class="is-number">${group.enquiry ? escapeHtml(formatQuantity(group.enquiry)) : '—'}</td>
        <td class="is-number">${escapeHtml(formatQuantity(buyerOpen))}</td>
        <td><span class="three-t-status-pill ${buyerOpen < 0 ? 'is-overbooked' : hasBooking ? 'is-booked' : 'is-open'}">${buyerOpen < 0 ? 'Over capacity' : escapeHtml(status)}</span></td>
      </tr>`;
    }).join('');

    const alerts = [];
    planTotals.orders.forEach(order => {
      const orderQty = numberValue(order, ['order_quantity', 'total_order_quantity', 'quantity']);
      const booked = planTotals.allocations.filter(allocation => orderIdOf(allocation) === String(order.id || '')).reduce((sum, allocation) => sum + allocationQuantity(allocation), 0);
      if (orderQty !== null && booked > orderQty) {
        alerts.push({
          tone: 'danger',
          title: `${styleLabel(order)} overbooked`,
          detail: `Allocated quantity exceeds order quantity by ${formatQuantity(booked - orderQty)} Pcs.`
        });
      }
    });
    const alertCount = document.querySelector(`#${rootId} [data-three-t-alert-count]`);
    if (alertCount) alertCount.textContent = `${alerts.length} live alert${alerts.length === 1 ? '' : 's'}`;
    const alertList = document.querySelector(`#${rootId} [data-three-t-alerts]`);
    if (alertList) {
      alertList.innerHTML = alerts.length ? alerts.map(alert => `
        <div class="three-t-alert three-t-alert--${alert.tone}">
          <strong>${escapeHtml(alert.title)}</strong><p>${escapeHtml(alert.detail)}</p>
        </div>
      `).join('') : `<div class="three-t-no-alerts"><i class="fas fa-circle-check" aria-hidden="true"></i><span>No overbooking alerts in the loaded order and allocation data.</span></div>
      <div class="three-t-data-notice">Material readiness alerts require GRN-linked component receipt data, which is not connected.</div>`;
    }
    const progress = document.querySelector(`#${rootId} [data-three-t-capacity-progress]`);
    const projectedCapacity = totalBookedQty + totalEnquiryQty;
    const projectedPlanPercent = asPercent(projectedCapacity, offered);
    if (progress) progress.style.width = `${projectedPlanPercent ?? 0}%`;
    const capacityCaption = document.querySelector(`#${rootId} [data-three-t-capacity-caption]`);
    if (capacityCaption) capacityCaption.textContent = `${formatQuantity(projectedCapacity)} booked + enquiry / ${formatQuantity(offered)} Marketing Plan`;
    const capacityPercent = document.querySelector(`#${rootId} [data-three-t-capacity-percent]`);
    if (capacityPercent) capacityPercent.textContent = `${projectedPlanPercent?.toFixed(1) ?? '—'}% projected`;

    renderCapacityAnalytics(planTotals.orders, planTotals.allocations, enquiries, offered, months, planEntries);
    const warning = document.querySelector(`#${rootId} [data-three-t-analytics-warning]`);
    const warnings = state.data?.warnings || [];
    if (warning) {
      warning.hidden = warnings.length === 0;
      warning.textContent = warnings.length
        ? `Some analytics sources could not be loaded: ${warnings.join(' ')}`
        : '';
    }
  }

  function getMarketingEntryRows(months) {
    const customers = marketingCustomerGroups();
    const selectedBuyer = selectedFilter('buyer');
    const selectedRegion = document.querySelector(`#${rootId} [data-three-t-marketing-region]`)?.value || 'all';
    const selectedTeam = document.querySelector(`#${rootId} [data-three-t-marketing-team]`)?.value || 'all';
    const visibleCustomers = customers.filter(customer =>
      (selectedBuyer === 'all' || normalizeKey(customer.name) === normalizeKey(selectedBuyer))
      && (selectedRegion === 'all' || customer.region === selectedRegion)
      && (selectedTeam === 'all' || customer.team === selectedTeam)
      && (customer.id || selectedBuyer === 'all')
    );
    const rowEntries = [];
    visibleCustomers.forEach(customer => {
      const departments = customer.departments.length
        ? customer.departments
        : [{ id: null, name: customer.unlinked ? 'Unlinked style orders' : 'General', code: '' }];
      departments.forEach(department => {
        const customerId = customer.id || '';
        const departmentId = department.id ? String(department.id) : '';
        rowEntries.push({
          customerId,
          customerName: customer.name,
          customerRegion: customer.region,
          customerTeam: customer.team,
          departmentId,
          departmentName: department.name,
          months: Object.fromEntries(months.map(month => [month, {
            offered: getTargetValue(customerId, departmentId, month),
            booked: 0,
            bookedMinutes: 0,
            bookedStyleIds: new Set(),
            pending: 0,
            enquiries: 0,
            enquiryCount: 0,
            enquiryStyleIds: new Set(),
            missingSam: false
          }]))
        });
      });
    });

    const entryByKey = new Map(rowEntries.map(entry => [
      `${entry.customerId || `unlinked:${normalizeKey(entry.customerName)}`}::${entry.departmentId || 'general'}`,
      entry
    ]));
    const customerById = new Map(visibleCustomers.filter(customer => customer.id).map(customer => [String(customer.id), customer]));
    const visibleOrders = getOrders().filter(order => {
      const customerId = getMarketingCustomerId(order);
      const customer = customerById.get(customerId);
      if (!customer) return selectedBuyer === 'all' && selectedRegion === 'all' && selectedTeam === 'all';
      return true;
    });
    const orders = visibleOrders;
    const orderById = new Map(orders.map(order => [String(order.id || ''), order]));
    const selectedMonths = new Set(months);
    const bookedByOrder = new Map();
    const ensureConfirmedEntry = (order, departmentId) => {
      const customerId = getMarketingCustomerId(order);
      const customer = customerById.get(customerId);
      const customerKey = customerId || `unlinked:${normalizeKey(buyerName(order))}`;
      const departmentKey = `${customerKey}::${departmentId || 'general'}`;
      let entry = entryByKey.get(departmentKey);
      if (!entry) {
        const generalKey = `${customerKey}::general`;
        entry = entryByKey.get(generalKey);
      }
      if (entry) return entry;

      const department = (state.data?.customer_departments || []).find(item =>
        String(item.id || '') === String(departmentId || '')
        && String(item.customer_id || '') === customerId
      );
      entry = {
        customerId: customer?.id ? String(customer.id) : '',
        customerName: customer ? customerName(customer) : buyerName(order),
        customerRegion: customer ? customerRegion(customer) : '',
        customerTeam: customer ? customerTeam(customer) : '',
        departmentId: department?.id ? String(department.id) : '',
        departmentName: department?.name || firstValue(order, ['department'], 'Unassigned department'),
        editable: false,
        months: Object.fromEntries(months.map(selectedMonth => [selectedMonth, {
          offered: null,
          booked: 0,
          bookedMinutes: 0,
          bookedStyleIds: new Set(),
          pending: 0,
          enquiries: 0,
          enquiryCount: 0,
          enquiryStyleIds: new Set(),
          missingSam: false
        }]))
      };
      const entryKey = `${customerKey}::${entry.departmentId || 'general'}`;
      entryByKey.set(entryKey, entry);
      rowEntries.push(entry);
      return entry;
    };
    getAllocations().forEach(allocation => {
      if (String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() !== 'allocated'
        || !matchesUnit(allocation)) return;
      const order = orderById.get(orderIdOf(allocation));
      if (!order || String(firstValue(order, ['order_stage'], '')).toLowerCase() !== 'confirmed') return;
      const month = orderCapacityMonth(order);
      if (!selectedMonths.has(month)) return;
      const customerId = getMarketingCustomerId(order);
      const departmentId = getMarketingDepartmentId(order, customerId);
      const entry = ensureConfirmedEntry(order, departmentId);
      const orderId = String(order.id || '');
      const allocatedSoFar = bookedByOrder.get(orderId) || 0;
      const quantity = quantityWithinCurrentOrder(order, allocationQuantity(allocation), allocatedSoFar);
      const orderSam = numberValue(allocation, ['garment_sam', 'sam', 'booking_sam', 'bookingSam'])
        ?? numberValue(order, ['booking_sam', 'bookingSam', 'garment_sam', 'garmentSam', 'sam']);
      entry.months[month].booked += quantity;
      if (quantity > 0) entry.months[month].bookedStyleIds.add(String(order.id || styleLabel(order)));
      if (orderSam !== null && orderSam > 0) entry.months[month].bookedMinutes += quantity * orderSam;
      else if (quantity > 0) entry.months[month].missingSam = true;
      bookedByOrder.set(orderId, allocatedSoFar + quantity);
    });

    orders.filter(order => String(firstValue(order, ['order_stage'], '')).toLowerCase() === 'confirmed')
      .forEach(order => {
        const month = orderCapacityMonth(order);
        if (!selectedMonths.has(month)) return;
        const customerId = getMarketingCustomerId(order);
        const departmentId = getMarketingDepartmentId(order, customerId);
        const entry = ensureConfirmedEntry(order, departmentId);
        const orderQuantity = numberValue(order, ['order_quantity', 'total_order_quantity', 'quantity']);
        const allocated = bookedByOrder.get(String(order.id || '')) || 0;
        const unallocatedQuantity = Math.max(0, (orderQuantity || 0) - allocated);
        entry.months[month].pending += unallocatedQuantity;
        const orderSam = getGarmentSam(order);
        if (unallocatedQuantity > 0) {
          if (orderSam === null) entry.months[month].missingSam = true;
          else entry.months[month].bookedMinutes += unallocatedQuantity * orderSam;
        }
        entry.months[month].bookedStyleIds.add(String(order.id || styleLabel(order)));
      });

    orders.filter(isActiveEnquiry).forEach(order => {
      if (selectedBuyer !== 'all' && normalizeKey(buyerName(order)) !== normalizeKey(selectedBuyer)) return;
      const month = marketingEnquiryMonth(order);
      if (!selectedMonths.has(month)) return;
      const customerId = getMarketingCustomerId(order);
      const departmentId = getMarketingDepartmentId(order, customerId);
      const customer = customerById.get(customerId);
      const customerKey = customer?.id || `unlinked:${normalizeKey(buyerName(order))}`;
      let entryKey = `${customerKey}::${departmentId || 'general'}`;
      let entry = entryByKey.get(entryKey);
      if (!entry) {
        entryKey = `${customerKey}::general`;
        entry = entryByKey.get(entryKey);
      }
      if (!entry) {
        entry = {
          customerId: customer?.id ? String(customer.id) : '',
          customerName: customer ? customerName(customer) : buyerName(order),
          customerRegion: customer ? customerRegion(customer) : '',
          customerTeam: customer ? customerTeam(customer) : '',
          departmentId: '',
          departmentName: 'Unassigned department',
          editable: false,
          months: Object.fromEntries(months.map(selectedMonth => [selectedMonth, {
            offered: null,
            booked: 0,
            bookedMinutes: 0,
            bookedStyleIds: new Set(),
            pending: 0,
            enquiries: 0,
            enquiryCount: 0,
            enquiryStyleIds: new Set(),
            missingSam: false
          }]))
        };
        entryByKey.set(entryKey, entry);
        rowEntries.push(entry);
      }
      entry.months[month].enquiries += enquiryQuantity(order);
      entry.months[month].enquiryCount += 1;
      entry.months[month].enquiryStyleIds.add(String(order.id || styleLabel(order)));
    });
    return rowEntries;
  }

  function getGarmentSam(record, fallbackRecord) {
    const sam = numberValue(record, ['garment_sam', 'garmentSam', 'booking_sam', 'bookingSam', 'sam'])
      ?? numberValue(fallbackRecord, ['garment_sam', 'garmentSam', 'booking_sam', 'bookingSam', 'sam']);
    return sam !== null && sam > 0 ? sam : null;
  }

  function getMonthlyMinuteStats(months, entries) {
    const totals = new Map(months.map(month => [month, {
      factory: getMonthlyFactoryMinuteCapacity(1),
      booked: 0,
      enquiry: 0,
      allocatedQuantity: 0,
      allocatedMinutes: 0,
      unallocatedQuantity: 0,
      bookedComplete: true,
      enquiryComplete: true,
      allocatedMinutesComplete: true,
      missingSam: false
    }]));
    const orders = marketingPlanOrders(months);
    const ordersById = new Map(orders.map(order => [String(order.id || ''), order]));
    const allocations = marketingPlanAllocations(months, orders);
    const allocatedByOrder = new Map();
    allocations.forEach(allocation => {
      const orderId = orderIdOf(allocation);
      const order = ordersById.get(orderId);
      const month = orderCapacityMonth(order);
      const monthTotal = totals.get(month);
      if (!monthTotal) return;
      const allocatedSoFar = allocatedByOrder.get(orderId) || 0;
      const quantity = quantityWithinCurrentOrder(order, allocationQuantity(allocation), allocatedSoFar);
      if (quantity <= 0) return;
      allocatedByOrder.set(orderId, allocatedSoFar + quantity);
      monthTotal.allocatedQuantity += quantity;
      const sam = getGarmentSam(allocation, order);
      if (sam === null) {
        monthTotal.bookedComplete = false;
        monthTotal.allocatedMinutesComplete = false;
        monthTotal.missingSam = true;
      } else {
        monthTotal.booked += quantity * sam;
        monthTotal.allocatedMinutes += quantity * sam;
      }
    });

    orders.filter(order => String(firstValue(order, ['order_stage'], '')).trim().toLowerCase() === 'confirmed')
      .forEach(order => {
        const monthTotal = totals.get(orderCapacityMonth(order));
        const orderQuantity = numberValue(order, ['order_quantity', 'total_order_quantity', 'quantity']);
        if (!monthTotal || orderQuantity === null) return;
        const unallocatedQuantity = Math.max(0, orderQuantity - (allocatedByOrder.get(String(order.id || '')) || 0));
        monthTotal.unallocatedQuantity += unallocatedQuantity;
        if (!unallocatedQuantity) return;
        const sam = getGarmentSam(order);
        if (sam === null) {
          monthTotal.bookedComplete = false;
          monthTotal.missingSam = true;
        } else {
          monthTotal.booked += unallocatedQuantity * sam;
        }
      });

    orders.filter(isActiveEnquiry).forEach(order => {
      const monthTotal = totals.get(marketingEnquiryMonth(order));
      const quantity = enquiryQuantity(order);
      if (!monthTotal || quantity <= 0) return;
      const sam = getGarmentSam(order);
      if (sam === null) {
        monthTotal.enquiryComplete = false;
        monthTotal.missingSam = true;
      } else {
        monthTotal.enquiry += quantity * sam;
      }
    });

    totals.forEach((monthTotal, month) => {
      const buyerOffers = new Map();
      entries.forEach(entry => {
        const row = entry.months[month];
        if (!row) return;
        const buyerKey = entry.customerId || normalizeKey(entry.customerName);
        const buyerOffer = buyerOffers.get(buyerKey) || {
          name: entry.customerName,
          offered: 0,
          committed: 0,
          hasOffer: false
        };
        if (row.offered !== null) {
          buyerOffer.offered += row.offered;
          buyerOffer.hasOffer = true;
        }
        buyerOffer.committed += row.booked + row.pending + row.enquiries;
        buyerOffers.set(buyerKey, buyerOffer);
      });
      const recommendations = [...buyerOffers.values()]
        .map(offer => [offer.name, offer.hasOffer ? Math.max(0, offer.offered - offer.committed) : 0])
        .filter(([, remaining]) => remaining > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 2)
        .map(([buyer, pieces]) => `${buyer} · ${formatQuantity(pieces)} pcs`);
      monthTotal.balance = monthTotal.factory !== null
        && monthTotal.bookedComplete
        && monthTotal.enquiryComplete
        ? monthTotal.factory - monthTotal.booked - monthTotal.enquiry
        : null;
      monthTotal.balanceLabel = monthTotal.balance === null
        ? 'Unavailable'
        : monthTotal.balance < 0
          ? `${formatQuantity(Math.abs(monthTotal.balance))} min over`
          : `${formatQuantity(monthTotal.balance)} min available`;
      monthTotal.recommendation = monthTotal.factory === null
        ? 'Factory minute capacity unavailable'
        : monthTotal.balance === null
          ? 'Enter missing style SAM to assess available minutes'
          : monthTotal.balance <= 0
            ? 'No free factory minutes; review or re-plan'
            : recommendations.length
              ? `Follow up: ${recommendations.join('; ')}`
              : 'No open buyer offer; add a Marketing Plan target';
      if (monthTotal.missingSam && monthTotal.balance === null) {
        monthTotal.balanceLabel = 'Unavailable · SAM missing';
      }
      monthTotal.bookedLabel = monthTotal.bookedComplete
        ? `${formatQuantity(monthTotal.booked)} min`
        : 'Unavailable · SAM missing';
      monthTotal.allocationLabel = `Allocated: ${formatQuantity(monthTotal.allocatedQuantity)} pcs · ${
        monthTotal.allocatedMinutesComplete
          ? `${formatQuantity(monthTotal.allocatedMinutes)} min`
          : 'minutes unavailable · SAM missing'
      } · Unallocated: ${formatQuantity(monthTotal.unallocatedQuantity)} pcs`;
      monthTotal.enquiryLabel = monthTotal.enquiryComplete
        ? `${formatQuantity(monthTotal.enquiry)} min`
        : 'Unavailable · SAM missing';
      monthTotal.factoryLabel = monthTotal.factory === null
        ? 'Unavailable'
        : `${formatQuantity(monthTotal.factory)} min`;
    });
    return totals;
  }

  function renderMarketingCoverage(months, entries) {
    const coverage = document.querySelector(`#${rootId} [data-three-t-marketing-coverage]`);
    const history = document.querySelector(`#${rootId} [data-three-t-marketing-history]`);
    if (!coverage || !history) return;

    const monthStats = months.map(month => {
      const rows = entries.map(entry => entry.months[month]);
      return {
        month,
        offered: rows.reduce((sum, row) => sum + (row.offered || 0), 0),
        hasOffered: rows.some(row => row.offered !== null),
        booked: rows.reduce((sum, row) => sum + row.booked + row.pending, 0),
        enquiries: rows.reduce((sum, row) => sum + row.enquiries, 0),
        bookedStyles: new Set(rows.flatMap(row => [...row.bookedStyleIds])),
        enquiryStyles: new Set(rows.flatMap(row => [...row.enquiryStyleIds]))
      };
    });
    const activeUnits = capacityUnits().filter(unit => unit.is_active !== false);
    const unitCapacities = activeUnits.map(unit => ({
      daily: numberValue(unit, ['daily_stitching_capacity', 'daily_capacity', 'dailyCapacity']),
      days: numberValue(unit, ['days_per_month', 'daysPerMonth'])
    }));
    const hasCapacity = unitCapacities.length > 0 && unitCapacities.every(unit => unit.daily !== null && unit.days !== null);
    const capacityForMonth = hasCapacity
      ? unitCapacities.reduce((sum, unit) => sum + unit.daily * unit.days, 0)
      : null;
    const totalBooked = monthStats.reduce((sum, month) => sum + month.booked, 0);
    const totalEnquiries = monthStats.reduce((sum, month) => sum + month.enquiries, 0);
    const allBookedStyles = new Set(monthStats.flatMap(month => [...month.bookedStyles]));
    const allEnquiryStyles = new Set(monthStats.flatMap(month => [...month.enquiryStyles]));
    const allStyleIds = new Set([...allBookedStyles, ...allEnquiryStyles]);
    const coveredMonths = monthStats.filter(month => month.hasOffered && month.offered > month.booked);
    const enquiryCoverageComplete = coveredMonths.length > 0
      && coveredMonths.every(month => month.enquiries >= month.offered - month.booked);
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const closedShortfall = monthStats
      .filter(month => month.month < currentMonth && month.hasOffered)
      .reduce((sum, month) => sum + Math.max(0, month.offered - month.booked), 0);
    const offeredOverage = monthStats
      .filter(month => month.hasOffered)
      .reduce((sum, month) => sum + Math.max(0, month.booked + month.enquiries - month.offered), 0);
    const capacityOverage = hasCapacity
      ? monthStats.reduce((sum, month) => sum + Math.max(0, Math.max(month.offered, month.booked + month.enquiries) - capacityForMonth), 0)
      : null;
    const minuteStats = getMonthlyMinuteStats(months, entries);

    const visibleEntryKeys = new Set(entries.map(entry =>
      `${entry.customerId}::${entry.departmentId || ''}`
    ));
    const baselineMap = new Map((state.data?.marketing_capacity_target_baselines || []).map(baseline => [
      `${baseline.unit_id}::${baseline.customer_id}::${baseline.department_id || ''}::${monthKey(baseline.target_month)}`,
      baseline
    ]));
    const targetRows = (state.data?.marketing_capacity_targets || []).filter(target =>
      months.includes(monthKey(target.target_month))
      && (selectedFilter('unit') === 'all' || String(target.unit_id || '') === selectedFilter('unit'))
      && visibleEntryKeys.has(`${target.customer_id}::${target.department_id || ''}`)
    );
    let baselineDelta = 0;
    let changedTargetCount = 0;
    let missingBaselineCount = 0;
    targetRows.forEach(target => {
      const month = monthKey(target.target_month);
      const baseline = baselineMap.get(`${target.unit_id}::${target.customer_id}::${target.department_id || ''}::${month}`);
      if (!baseline) {
        missingBaselineCount += 1;
        return;
      }
      const difference = Number(target.offered_quantity) - Number(baseline.baseline_quantity);
      baselineDelta += difference;
      if (difference) changedTargetCount += 1;
    });
    const visibleCustomerIds = new Set(entries.map(entry => entry.customerId).filter(Boolean));
    const visibleDepartmentIds = new Set(entries.map(entry => entry.departmentId).filter(Boolean));
    const auditChanges = (state.data?.marketing_capacity_target_changes || []).filter(change =>
      months.includes(monthKey(change.target_month))
      && (selectedFilter('unit') === 'all' || String(change.unit_id || '') === selectedFilter('unit'))
      && visibleCustomerIds.has(String(change.customer_id || ''))
      && (!change.department_id || visibleDepartmentIds.has(String(change.department_id)))
    );
    const customerNames = new Map(entries.map(entry => [entry.customerId, entry.customerName]));
    const departmentNames = new Map(entries.map(entry => [entry.departmentId, entry.departmentName]));
    const baselineLabel = !Array.isArray(state.data?.marketing_capacity_target_baselines)
      || !Array.isArray(state.data?.marketing_capacity_target_changes)
      ? 'Migration 026 is required to record baselines and changes.'
      : missingBaselineCount
        ? `${formatQuantity(missingBaselineCount)} target(s) have no baseline; refresh after running migration 026.`
        : changedTargetCount
          ? `${formatQuantity(changedTargetCount)} target(s) differ from their saved baseline.`
          : 'No offered-capacity changes since baseline.';
    const baselineValue = !Array.isArray(state.data?.marketing_capacity_target_baselines)
      || !Array.isArray(state.data?.marketing_capacity_target_changes)
      ? 'Unavailable'
      : !targetRows.length
        ? 'No data'
        : missingBaselineCount
        ? 'Partial'
        : `${baselineDelta > 0 ? '+' : ''}${formatQuantity(baselineDelta)}`;

    const selectedBuyer = selectedFilter('buyer');
    const today = new Date().toISOString().slice(0, 10);
    const overdueEnquiries = getOrders().filter(order => {
      if (!isActiveEnquiry(order) || (selectedBuyer !== 'all' && normalizeKey(buyerName(order)) !== normalizeKey(selectedBuyer))) return false;
      const expectedDate = String(firstValue(order, [
        'expected_confirmation_date', 'expected_confirm_date', 'estimated_confirmation_date',
        'order_confirmation_date', 'confirmation_date', 'confirm_date'
      ], '')).slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(expectedDate)
        && expectedDate < today
        && visibleCustomerIds.has(getMarketingCustomerId(order));
    });
    const overdueQuantity = sumEnquiryQuantity(overdueEnquiries);
    const overdueDetail = overdueEnquiries.length
      ? `${formatQuantity(overdueQuantity)} pcs · ${formatQuantity(overdueEnquiries.length)} styles past expected confirmation`
      : 'No overdue enquiries with a recorded confirmation date';

    const coverageRows = monthStats.map(month => {
      const minutes = minuteStats.get(month.month);
      const minutesSummary = `<div class="three-t-coverage-minutes">
        <span>Factory · all active units <strong>${escapeHtml(minutes.factoryLabel)}</strong></span>
        <span>Booked <strong>${escapeHtml(formatQuantity(month.booked))} pcs · ${escapeHtml(minutes.bookedLabel)}</strong></span>
        <span>Enquiry <strong>${escapeHtml(formatQuantity(month.enquiries))} pcs · ${escapeHtml(minutes.enquiryLabel)}</strong></span>
        <span>Allocation status <strong>${escapeHtml(minutes.allocationLabel)}</strong></span>
        <span>Balance <strong class="${minutes.balance !== null && minutes.balance < 0 ? 'is-overbooked' : ''}">${escapeHtml(minutes.balanceLabel)}</strong></span>
        <span class="three-t-coverage-followup">${escapeHtml(minutes.recommendation)}</span>
      </div>`;
      if (!month.hasOffered || month.offered <= 0) {
        return `<article class="three-t-coverage-month"><div class="three-t-coverage-month-heading"><strong>${escapeHtml(new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${month.month}-01T00:00:00`)))}</strong><span>No offered capacity set · Factory ${escapeHtml(minutes.factoryLabel)}</span></div>${minutesSummary}</article>`;
      }
      const bookedWidth = Math.min(100, month.booked / month.offered * 100);
      const enquiryWidth = Math.min(Math.max(0, 100 - bookedWidth), month.enquiries / month.offered * 100);
      const openWidth = Math.max(0, 100 - bookedWidth - enquiryWidth);
      const overage = Math.max(0, month.booked + month.enquiries - month.offered);
      const open = Math.max(0, month.offered - month.booked - month.enquiries);
      return `<article class="three-t-coverage-month">
        <div class="three-t-coverage-month-heading"><strong>${escapeHtml(new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${month.month}-01T00:00:00`)))}</strong><span>${escapeHtml(formatQuantity(month.offered))} offered · Factory ${escapeHtml(minutes.factoryLabel)}</span></div>
        <div class="three-t-coverage-bar" role="img" aria-label="${escapeHtml(`${month.month}: ${formatQuantity(month.booked)} booked, ${formatQuantity(month.enquiries)} in enquiry, ${formatQuantity(open)} open${overage ? `, ${formatQuantity(overage)} over offered plan` : ''}`)}">
          <span class="is-booked" style="width:${bookedWidth.toFixed(2)}%"></span><span class="is-enquiry" style="width:${enquiryWidth.toFixed(2)}%"></span><span class="is-open" style="width:${openWidth.toFixed(2)}%"></span>
        </div>
        <div class="three-t-coverage-quantities"><span>Booked ${escapeHtml(formatQuantity(month.booked))}</span><span>Enquiry ${escapeHtml(formatQuantity(month.enquiries))}</span><span>Open ${escapeHtml(formatQuantity(open))}</span>${overage ? `<strong>${escapeHtml(formatQuantity(overage))} over offered plan</strong>` : ''}</div>
        ${minutesSummary}
      </article>`;
    }).join('');

    const enquiryCoverageValue = !coveredMonths.length
      ? 'No pending pieces'
      : enquiryCoverageComplete ? 'Covered' : `${formatQuantity(coveredMonths.filter(month => month.enquiries < month.offered - month.booked).length)} month(s) short`;
    const offeredOverageValue = offeredOverage ? `+${formatQuantity(offeredOverage)} over` : 'Within offered capacity';
    const factoryCapacityValue = !activeUnits.length
      ? 'No capacity set'
      : capacityOverage === null
        ? 'Capacity unavailable'
        : capacityOverage ? `+${formatQuantity(capacityOverage)} over` : 'Within company capacity';
    const factoryCapacityDetail = !activeUnits.length
      ? 'No active manufacturing units are set up in the company factory master.'
      : capacityOverage === null
        ? 'Active unit stitching capacity or working days per month is missing.'
        : 'Compares offered capacity and booked-plus-enquiry pieces against factory stitching capacity each month.';
    const historyRows = auditChanges.slice(0, 100).map(change => {
        const actor = change.changed_by ? `User ${String(change.changed_by)}` : 'Unknown user';
        return `<tr>
          <td>${escapeHtml(customerNames.get(String(change.customer_id)) || 'Buyer')}</td>
          <td>${escapeHtml(departmentNames.get(String(change.department_id)) || 'General')}</td>
          <td>${escapeHtml(new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(new Date(`${monthKey(change.target_month)}-01T00:00:00`)))}</td>
          <td>${escapeHtml(formatQuantity(Number(change.previous_quantity)))} → ${escapeHtml(formatQuantity(Number(change.new_quantity)))}</td>
          <td>${escapeHtml(change.change_reason)}</td>
          <td>${escapeHtml(actor)} · ${escapeHtml(formatDate(change.changed_at))}</td>
        </tr>`;
    }).join('');

    coverage.innerHTML = `
      <section class="three-t-coverage-panel" aria-labelledby="three-t-coverage-title">
        <div class="three-t-coverage-heading"><div><h3 id="three-t-coverage-title">Capacity coverage &amp; exceptions</h3><p>Monthly buyer offers, confirmed bookings, enquiries, SAM minutes, factory-minute balance, and buyers to follow up for unbooked offers. Confirmed orders are bucketed by FOB date, then ex-factory or estimated PCD date; confirmation date is not used.</p></div>
          <div class="three-t-coverage-legend"><span><i class="is-booked"></i>Booked</span><span><i class="is-enquiry"></i>In enquiry</span><span><i class="is-open"></i>Open</span></div>
        </div>
        <div class="three-t-coverage-months">${coverageRows || '<p class="three-t-coverage-empty">Choose a valid period to see monthly coverage.</p>'}</div>
        <div class="three-t-coverage-metrics">
          <article><span>Overdue enquiries</span><strong>${escapeHtml(formatQuantity(overdueEnquiries.length))}</strong><small>${escapeHtml(overdueDetail)}</small></article>
          <article><span>Pending pieces covered</span><strong>${escapeHtml(enquiryCoverageValue)}</strong><small>${coveredMonths.length ? 'Enquiries cover all remaining offered pieces in the covered months.' : 'No offered capacity remains pending after confirmed bookings.'}</small></article>
          <article><span>Closed-month shortfall</span><strong>${escapeHtml(formatQuantity(closedShortfall))}</strong><small>Past months: offered less booked; enquiries no longer count.</small></article>
          <article><span>Demand above offer</span><strong>${escapeHtml(offeredOverageValue)}</strong><small>Confirmed bookings plus active enquiries compared with offered capacity.</small></article>
          <article><span>Changed after baseline</span><strong>${escapeHtml(baselineValue)}</strong><small>${escapeHtml(baselineLabel)}</small></article>
          <article><span>Booked + enquiries</span><strong>${escapeHtml(formatQuantity(totalBooked + totalEnquiries))} · ${escapeHtml(formatQuantity(allStyleIds.size))} styles</strong><small>Quantities are pieces; style count is distinct across booked orders and active enquiries.</small></article>
          <article><span>Company capacity</span><strong>${escapeHtml(factoryCapacityValue)}</strong><small>${escapeHtml(factoryCapacityDetail)}</small></article>
        </div>
      </section>`;
    history.innerHTML = `
      <details class="three-t-coverage-history">
        <summary>View changes: who changed what and why (${escapeHtml(formatQuantity(auditChanges.length))})</summary>
        ${auditChanges.length
          ? `<div class="three-t-table-wrap"><table><thead><tr><th>Buyer</th><th>Department</th><th>Month</th><th>Quantity</th><th>Reason</th><th>Changed by / date</th></tr></thead><tbody>${historyRows}</tbody></table></div>`
          : `<p>${escapeHtml(Array.isArray(state.data?.marketing_capacity_target_changes) ? 'No changes have been recorded for this filter yet.' : 'Run migration 026 in Supabase SQL Editor to enable baseline and change history.')}</p>`}
        ${auditChanges.length > 100 ? `<p>Showing the latest 100 of ${escapeHtml(formatQuantity(auditChanges.length))} changes.</p>` : ''}
      </details>`;
  }

  function getAllBuyerBookedMinutesByMonth(months) {
    const ordersById = orderMap();
    const totals = new Map(months.map(month => [month, { minutes: 0, complete: true }]));
    getAllocations().forEach(allocation => {
      if (String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() !== 'allocated'
        || !matchesUnit(allocation)) return;
      const order = ordersById.get(orderIdOf(allocation));
      if (!order || String(firstValue(order, ['order_stage'], '')).toLowerCase() !== 'confirmed') return;
      const month = orderCapacityMonth(order);
      const total = totals.get(month);
      if (!total) return;
      const quantity = allocationQuantity(allocation);
      if (quantity <= 0) return;
      const sam = numberValue(allocation, ['garment_sam', 'sam', 'booking_sam', 'bookingSam'])
        ?? numberValue(order, ['booking_sam', 'bookingSam', 'garment_sam', 'garmentSam', 'sam']);
      if (sam === null || sam <= 0) {
        total.complete = false;
        return;
      }
      total.minutes += quantity * sam;
    });
    return totals;
  }

  function renderMarketingSummary(months, entries) {
    const totals = marketingPlanTotals(months, entries);
    const summary = document.querySelector(`#${rootId} [data-three-t-marketing-summary]`);
    if (summary) {
      const bookedPercent = totals.offered > 0
        ? `${(totals.booked / totals.offered * 100).toFixed(1)}% of offered capacity`
        : 'No offered capacity in this filter';
      summary.innerHTML = [
        ['Offered capacity', totals.offered, months.length ? `${new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(new Date(`${months[0]}-01T00:00:00`))} – ${new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(new Date(`${months[months.length - 1]}-01T00:00:00`))}` : 'Selected timeframe'],
        ['Booked', totals.booked, bookedPercent],
        ['Pending to book', Math.max(0, totals.offered - totals.booked), 'Offered capacity less booked quantity'],
        ['In enquiry', totals.enquiries, `${formatQuantity(totals.enquiryCount)} active style enquiries`],
        ['Open capacity', totals.offered - totals.booked - totals.enquiries, 'After confirmed orders and enquiries']
      ].map(([label, value, note], index) => `
        <article class="three-t-marketing-kpi three-t-marketing-kpi--${index + 1}"><span>${escapeHtml(label)}</span><strong data-three-t-marketing-total="${index}" data-value="${escapeHtml(value)}">${escapeHtml(formatQuantity(value))}</strong><small>${escapeHtml(note)}</small></article>
      `).join('');
    }
    return totals;
  }

  function updateMarketingEditTotals(input, quantityDelta) {
    const months = marketingMonthWindow();
    const monthIndex = months.indexOf(input.dataset.targetMonth);
    const summary = document.querySelector(`#${rootId} [data-three-t-marketing-summary]`);
    const offeredNode = summary?.querySelector('[data-three-t-marketing-total="0"]');
    const bookedNode = summary?.querySelector('[data-three-t-marketing-total="1"]');
    const enquiryNode = summary?.querySelector('[data-three-t-marketing-total="3"]');
    if (!summary || !offeredNode || !bookedNode || !enquiryNode || monthIndex < 0) return;

    const offered = Number(offeredNode.dataset.value || 0) + quantityDelta;
    const booked = Number(bookedNode.dataset.value || 0);
    const enquiries = Number(enquiryNode.dataset.value || 0);
    const pending = Math.max(0, offered - booked);
    const open = offered - booked - enquiries;
    [
      [0, offered],
      [2, pending],
      [4, open]
    ].forEach(([index, value]) => {
      const node = summary.querySelector(`[data-three-t-marketing-total="${index}"]`);
      if (node) {
        node.dataset.value = String(value);
        node.textContent = formatQuantity(value);
      }
    });

    const bookedNote = document.querySelector(`#${rootId} .three-t-marketing-kpi--2 small`);
    if (bookedNote) {
      bookedNote.textContent = offered > 0
        ? `${(booked / offered * 100).toFixed(1)}% of offered capacity`
        : 'No offered capacity in this filter';
    }

    const row = input.closest('.three-t-month-grid-data');
    const rowTotal = row?.querySelector('td:last-child strong');
    if (row && rowTotal) {
      const rowQuantity = Array.from(row.querySelectorAll('[data-three-t-offered-input]'))
        .reduce((sum, cell) => sum + (Number(cell.value) || 0), 0);
      rowTotal.textContent = rowQuantity ? formatQuantity(rowQuantity) : '—';
    }

    const customerKey = row?.dataset.customerKey;
    if (!customerKey) return;
    const grid = document.querySelector(`#${rootId} [data-three-t-marketing-grid]`);
    if (!grid) return;
    const buyerRow = Array.from(grid.querySelectorAll('.three-t-month-grid-buyer'))
      .find(candidate => candidate.dataset.customerKey === customerKey);
    if (!buyerRow) return;
    const buyerRows = Array.from(grid.querySelectorAll('.three-t-month-grid-data'))
      .filter(candidate => candidate.dataset.customerKey === customerKey);
    const buyerCells = buyerRow.querySelectorAll('td');
    months.forEach((month, index) => {
      const monthTotal = buyerRows.reduce((sum, candidate) => {
        const cell = candidate.querySelectorAll('[data-three-t-offered-input]')[index];
        return sum + (Number(cell?.value) || 0);
      }, 0);
      const totalNode = buyerCells[index]?.querySelector('strong');
      if (totalNode) totalNode.textContent = monthTotal ? formatQuantity(monthTotal) : '—';
    });
    const buyerTotal = buyerRows.reduce((sum, candidate) => {
      return sum + Array.from(candidate.querySelectorAll('[data-three-t-offered-input]'))
        .reduce((rowSum, cell) => rowSum + (Number(cell.value) || 0), 0);
    }, 0);
    const buyerTotalNode = buyerCells[months.length]?.querySelector('strong');
    if (buyerTotalNode) buyerTotalNode.textContent = buyerTotal ? formatQuantity(buyerTotal) : '—';
  }

  function renderMarketing() {
    const months = marketingMonthWindow();
    const entries = getMarketingEntryRows(months);
    const planTotals = renderMarketingSummary(months, entries);
    const selectedUnit = selectedFilter('unit');
    const canEdit = selectedUnit !== 'all' && !state.savingMarketingTargets;
    const canSave = canEdit && Array.isArray(state.data?.marketing_capacity_targets);
    const totals = planTotals;
    const pendingToBook = Math.max(0, totals.offered - totals.booked);
    const openCapacity = totals.offered - totals.booked - totals.enquiries;

    const monthHead = document.querySelector(`#${rootId} [data-three-t-marketing-months]`);
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    if (monthHead) monthHead.innerHTML = `<tr><th>Buyer / Department</th>${months.map(month => `
      <th class="is-number ${month === currentMonth ? 'is-current-month' : ''}">
        ${escapeHtml(new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' }).format(new Date(`${month}-01T00:00:00`)))}
        ${month === currentMonth ? '<small>This month</small>' : ''}
      </th>`).join('')}<th class="is-number">Total</th></tr>`;

    const body = document.querySelector(`#${rootId} [data-three-t-marketing-grid]`);
    if (!months.length) {
      renderEmptyRow(body, 3, 'Select a valid year, start month, and timeframe.');
    } else if (!entries.length) {
      renderEmptyRow(body, months.length + 2, 'No buyers or departments match the selected filters.');
    } else {
      const groupedByCustomer = new Map();
      entries.forEach(entry => {
        if (!groupedByCustomer.has(entry.customerId || entry.customerName)) groupedByCustomer.set(entry.customerId || entry.customerName, []);
        groupedByCustomer.get(entry.customerId || entry.customerName).push(entry);
      });
      const rows = [];
      groupedByCustomer.forEach(customerEntries => {
        const firstEntry = customerEntries[0];
        const customerKey = firstEntry.customerId || firstEntry.customerName;
        const expanded = state.expandedBuyerIds.has(customerKey);
        const childHidden = !expanded;
        const groupTotals = months.map(month => customerEntries.reduce((sum, entry) => sum + (entry.months[month].offered || 0), 0));
        const groupTotal = groupTotals.reduce((sum, quantity) => sum + quantity, 0);
        rows.push(`<tr class="three-t-month-grid-buyer" data-customer-key="${escapeHtml(customerKey)}">
          <th>
          <button type="button" data-three-t-toggle-buyer="${escapeHtml(customerKey)}" aria-expanded="${!childHidden}">
            <i class="fas fa-chevron-${childHidden ? 'right' : 'down'}" aria-hidden="true"></i>
            <span><strong>${escapeHtml(firstEntry.customerName)}</strong><small>${formatQuantity(customerEntries.length)} department(s)</small></span>
          </button>
          </th>
          ${groupTotals.map((value, index) => `<td class="is-number ${months[index] === currentMonth ? 'is-current-month' : ''}"><strong>${value ? escapeHtml(formatQuantity(value)) : '—'}</strong></td>`).join('')}
          <td class="is-number"><strong>${groupTotal ? escapeHtml(formatQuantity(groupTotal)) : '—'}</strong></td>
        </tr>`);
        customerEntries.forEach(entry => {
          if (childHidden) return;
          const monthCells = months.map(month => {
            const record = entry.months[month];
            const targetRecord = getTargetRecord(entry.customerId, entry.departmentId, month);
            const disabled = !state.marketingEditing || !canEdit || !entry.customerId || entry.editable === false;
            const value = record.offered;
            const confirmedBooked = record.booked + record.pending;
            const bookedNote = confirmedBooked
              ? `<small class="three-t-booked-inline" title="${escapeHtml(`${formatQuantity(confirmedBooked)} confirmed pcs · ${record.bookedMinutes ? `${formatQuantity(record.bookedMinutes)} SAM minutes` : record.missingSam ? 'SAM not recorded' : 'minutes unavailable'}`)}">Booked ${escapeHtml(formatQuantity(confirmedBooked))}</small>`
              : '';
            return `<td class="is-number three-t-month-grid-cell ${month === currentMonth ? 'is-current-month' : ''}" title="${escapeHtml(record.pending ? `${formatQuantity(record.pending)} confirmed piece(s) not allocated` : '')}">
              <input class="three-t-offered-input" type="number" min="0" step="1" inputmode="numeric" aria-label="${escapeHtml(`${entry.customerName}, ${entry.departmentName}, offered quantity ${month}`)}" value="${value === null ? '' : escapeHtml(value)}" placeholder="—" data-three-t-offered-input data-customer-id="${escapeHtml(entry.customerId)}" data-department-id="${escapeHtml(entry.departmentId)}" data-target-month="${escapeHtml(month)}" data-target-id="${escapeHtml(targetRecord?.id || '')}" ${disabled ? 'disabled' : ''}>
              ${bookedNote}
            </td>`;
          }).join('');
          const rowTotal = months.reduce((sum, month) => sum + (entry.months[month].offered || 0), 0);
          rows.push(`<tr class="three-t-month-grid-data" data-customer-key="${escapeHtml(customerKey)}">
            <td class="three-t-month-grid-department" title="${escapeHtml(entry.customerRegion || entry.customerTeam || '')}">${escapeHtml(entry.departmentName)}</td>
            ${monthCells}
            <td class="is-number"><strong>${rowTotal ? escapeHtml(formatQuantity(rowTotal)) : '—'}</strong></td>
          </tr>`);
        });
      });
      body.innerHTML = rows.join('');
    }

    renderMarketingCoverage(months, entries);

    const saveButton = document.querySelector(`#${rootId} [data-three-t-save-marketing-targets]`);
    if (saveButton) saveButton.disabled = !canSave || !state.marketingTargetEdits.size;
    const editButton = document.querySelector(`#${rootId} [data-three-t-toggle-marketing-edit]`);
    if (editButton) {
      editButton.innerHTML = state.marketingEditing
        ? '<i class="fas fa-check" aria-hidden="true"></i> Done editing'
        : '<i class="fas fa-pen" aria-hidden="true"></i> Edit offered capacity';
      editButton.disabled = state.savingMarketingTargets || selectedUnit === 'all';
    }
    const note = document.querySelector(`#${rootId} [data-three-t-marketing-note]`);
    if (note) {
      const messages = [];
      if (!Array.isArray(state.data?.customers)) messages.push('Customer Master could not be loaded.');
      else if (!state.data.customers.length) messages.push('No buyers are available in Customer Master.');
      if (!Array.isArray(state.data?.customer_departments)) messages.push('Buyer departments could not be loaded.');
      if (!Array.isArray(state.data?.marketing_capacity_targets)) messages.push('Monthly target data is unavailable. Run migration 025 in Supabase SQL Editor and check table access to enable saving.');
      else if (selectedUnit === 'all') messages.push('Select one manufacturing unit to edit and save offered capacity.');
      if (!state.data?.factory_capacity_master?.length) messages.push('No manufacturing units are available in the factory master.');
      if (!Array.isArray(state.data?.marketing_capacity_target_baselines)
        || !Array.isArray(state.data?.marketing_capacity_target_changes)) {
        messages.push('Run migration 026 in Supabase SQL Editor to enable capacity baselines and change history.');
      }
      if (state.marketingMessage) messages.push(state.marketingMessage);
      note.textContent = messages.join(' ');
      note.hidden = !messages.length;
      note.classList.toggle('is-error', state.marketingMessageError);
    }
  }

  function rollingMarketingReportMonths() {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return Array.from({ length: 12 }, (_, index) => shiftMonth(currentMonth, index - 6));
  }

  function withCompanyWideMarketingFilters(callback) {
    const selectors = [
      `[data-three-t-marketing-buyer]`,
      `[data-three-t-marketing-region]`,
      `[data-three-t-marketing-team]`,
      `[data-three-t-marketing-unit]`,
      `[data-three-t-buyer]`,
      `[data-three-t-unit]`
    ];
    const savedFilters = selectors
      .map(selector => document.querySelector(`#${rootId} ${selector}`))
      .filter(Boolean)
      .map(element => ({ element, value: element.value }));

    savedFilters.forEach(({ element }) => { element.value = 'all'; });
    try {
      return callback();
    } finally {
      savedFilters.forEach(({ element, value }) => { element.value = value; });
    }
  }

  function marketingReportBuyers(entries, months) {
    const buyersByKey = new Map();
    entries.forEach(entry => {
      const key = entry.customerId || normalizeKey(entry.customerName);
      if (!key) return;
      let buyer = buyersByKey.get(key);
      if (!buyer) {
        buyer = {
          key,
          customerId: entry.customerId,
          name: entry.customerName || 'Unlinked buyer',
          team: entry.customerTeam || 'Unassigned',
          departments: new Set(),
          overdue: 0,
          months: Object.fromEntries(months.map(month => [month, {
            offered: 0,
            hasOffer: false,
            booked: 0,
            enquiries: 0
          }]))
        };
        buyersByKey.set(key, buyer);
      }
      if (entry.departmentName) buyer.departments.add(entry.departmentName);
      months.forEach(month => {
        const row = entry.months[month] || {};
        const monthSummary = buyer.months[month];
        if (row.offered !== null && row.offered !== undefined) {
          monthSummary.offered += Number(row.offered) || 0;
          monthSummary.hasOffer = true;
        }
        monthSummary.booked += (Number(row.booked) || 0) + (Number(row.pending) || 0);
        monthSummary.enquiries += Number(row.enquiries) || 0;
      });
    });

    return [...buyersByKey.values()].map(buyer => {
      buyer.offered = months.reduce((sum, month) => sum + buyer.months[month].offered, 0);
      buyer.hasOffer = months.some(month => buyer.months[month].hasOffer);
      buyer.booked = months.reduce((sum, month) => sum + buyer.months[month].booked, 0);
      buyer.enquiries = months.reduce((sum, month) => sum + buyer.months[month].enquiries, 0);
      buyer.bookedWithinOffer = buyer.hasOffer ? Math.min(buyer.booked, buyer.offered) : 0;
      buyer.bookedOverOffer = buyer.hasOffer ? Math.max(0, buyer.booked - buyer.offered) : 0;
      buyer.openCapacity = buyer.hasOffer
        ? Math.max(0, buyer.offered - buyer.booked - buyer.enquiries)
        : null;
      buyer.offerFillPercent = buyer.offered > 0
        ? buyer.bookedWithinOffer / buyer.offered * 100
        : null;
      buyer.bookedPercent = buyer.offered > 0 ? buyer.booked / buyer.offered * 100 : null;
      buyer.bookedAndEnquiryPercent = buyer.offered > 0
        ? (buyer.booked + buyer.enquiries) / buyer.offered * 100
        : null;
      return buyer;
    });
  }

  function summarizeMarketingReportBuyers(buyers, months) {
    const summary = {
      buyers: buyers.length,
      offered: 0,
      hasOffer: false,
      booked: 0,
      enquiries: 0,
      bookedWithinOffer: 0,
      bookedOverOffer: 0,
      openCapacity: 0,
      overdue: 0,
      departments: new Set(),
      months: Object.fromEntries(months.map(month => [month, {
        offered: 0,
        booked: 0,
        enquiries: 0
      }]))
    };
    buyers.forEach(buyer => {
      if (buyer.hasOffer) {
        summary.hasOffer = true;
        summary.offered += buyer.offered;
        summary.bookedWithinOffer += buyer.bookedWithinOffer;
        summary.bookedOverOffer += buyer.bookedOverOffer;
        summary.openCapacity += buyer.openCapacity || 0;
      }
      summary.booked += buyer.booked;
      summary.enquiries += buyer.enquiries;
      summary.overdue += buyer.overdue;
      buyer.departments.forEach(department => summary.departments.add(`${buyer.key}::${department}`));
      months.forEach(month => {
        summary.months[month].offered += buyer.months[month].offered;
        summary.months[month].booked += buyer.months[month].booked;
        summary.months[month].enquiries += buyer.months[month].enquiries;
      });
    });
    summary.offerFillPercent = summary.offered > 0
      ? summary.bookedWithinOffer / summary.offered * 100
      : null;
    summary.bookedPercent = summary.offered > 0 ? summary.booked / summary.offered * 100 : null;
    summary.bookedAndEnquiryPercent = summary.offered > 0
      ? (summary.booked + summary.enquiries) / summary.offered * 100
      : null;
    summary.departments = summary.departments.size;
    return summary;
  }

  function marketingReportExpectedDate(order) {
    const value = firstValue(order, [
      'expected_confirmation_date',
      'expected_confirm_date',
      'estimated_confirmation_date',
      'confirmation_date',
      'confirm_date'
    ], '');
    if (!value) return null;
    const datePart = String(value).slice(0, 10);
    const date = new Date(`${datePart}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function marketingReportCapacity(months) {
    const units = (state.data?.factory_capacity_master || []).filter(unit => unit.is_active !== false);
    if (!units.length) return { units: 0, monthly: null, byMonth: Object.fromEntries(months.map(month => [month, null])) };
    let monthly = 0;
    let complete = true;
    units.forEach(unit => {
      const dailyCapacity = numberValue(unit, ['daily_stitching_capacity', 'daily_capacity', 'dailyCapacity']);
      if (dailyCapacity === null) complete = false;
      else monthly += dailyCapacity * 26;
    });
    const monthlyCapacity = complete ? monthly : null;
    return {
      units: units.length,
      monthly: monthlyCapacity,
      byMonth: Object.fromEntries(months.map(month => [month, monthlyCapacity]))
    };
  }

  function marketingReportMonthLabel(month) {
    return new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' })
      .format(new Date(`${month}-01T00:00:00`));
  }

  function marketingReportPercent(value) {
    return value === null || !Number.isFinite(value) ? '—' : `${value.toFixed(1)}%`;
  }

  function marketingReportCellQuantity(value) {
    return value ? formatQuantity(value) : '—';
  }

  function exportMarketingPlanReport() {
    if (!state.data || state.loading) {
      window.showAppNotification?.('Load the live Marketing Plan data before exporting the report.', 'error');
      return;
    }
    if (state.marketingTargetEdits.size) {
      window.showAppNotification?.('Save or discard offered-capacity edits before exporting the company-wide report.', 'error');
      return;
    }
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) {
      window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
      return;
    }

    try {
      const months = rollingMarketingReportMonths();
      const reportData = withCompanyWideMarketingFilters(() => {
        const entries = getMarketingEntryRows(months);
        return {
          entries,
          totals: marketingPlanTotals(months, entries),
          activeEnquiries: getOrders().filter(isActiveEnquiry)
        };
      });
      const buyers = marketingReportBuyers(reportData.entries, months);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const overdueOrders = reportData.activeEnquiries.filter(order => {
        const expectedDate = marketingReportExpectedDate(order);
        return expectedDate && expectedDate < today;
      });
      const overdueBuyerCounts = new Map();
      const overdueOrderIds = new Set();
      let overdueQuantity = 0;
      let oldestOverdueDays = 0;
      overdueOrders.forEach(order => {
        const orderKey = String(order.id || `${getMarketingCustomerId(order)}::${styleLabel(order)}`);
        if (overdueOrderIds.has(orderKey)) return;
        overdueOrderIds.add(orderKey);
        const expectedDate = marketingReportExpectedDate(order);
        const daysOverdue = Math.floor((today.getTime() - expectedDate.getTime()) / 86400000);
        overdueQuantity += enquiryQuantity(order);
        oldestOverdueDays = Math.max(oldestOverdueDays, daysOverdue);
        const buyerKey = getMarketingCustomerId(order) || normalizeKey(buyerName(order));
        if (!buyers.some(buyer => buyer.key === buyerKey)) {
          const customer = (state.data?.customers || []).find(item => String(item.id || '') === getMarketingCustomerId(order));
          buyers.push({
            key: buyerKey,
            customerId: getMarketingCustomerId(order),
            name: customer ? customerName(customer) : buyerName(order) || 'Unlinked buyer',
            team: customer ? customerTeam(customer) || 'Unassigned' : 'Unassigned',
            departments: new Set(),
            overdue: 0,
            months: Object.fromEntries(months.map(month => [month, {
              offered: 0,
              hasOffer: false,
              booked: 0,
              enquiries: 0
            }])),
            offered: 0,
            hasOffer: false,
            booked: 0,
            enquiries: 0,
            bookedWithinOffer: 0,
            bookedOverOffer: 0,
            openCapacity: null,
            offerFillPercent: null,
            bookedPercent: null,
            bookedAndEnquiryPercent: null
          });
        }
        overdueBuyerCounts.set(buyerKey, (overdueBuyerCounts.get(buyerKey) || 0) + 1);
      });
      buyers.forEach(buyer => {
        buyer.overdue = overdueBuyerCounts.get(buyer.key) || 0;
      });

      const teamMap = new Map();
      buyers.forEach(buyer => {
        const teamName = buyer.team || 'Unassigned';
        if (!teamMap.has(teamName)) teamMap.set(teamName, []);
        teamMap.get(teamName).push(buyer);
      });
      const teams = [...teamMap.entries()].map(([name, teamBuyers]) => ({
        name,
        ...summarizeMarketingReportBuyers(teamBuyers, months),
        buyers: teamBuyers
      })).sort((left, right) => {
        if (left.name === 'Unassigned') return -1;
        if (right.name === 'Unassigned') return 1;
        return (right.offerFillPercent ?? -1) - (left.offerFillPercent ?? -1)
          || left.name.localeCompare(right.name);
      });
      const company = summarizeMarketingReportBuyers(buyers, months);
      const capacity = marketingReportCapacity(months);
      const currentMonth = months[6];
      const monthlyCompanyTotals = Object.fromEntries(months.map(month => [month, {
        booked: buyers.reduce((sum, buyer) => sum + buyer.months[month].booked, 0),
        enquiries: buyers.reduce((sum, buyer) => sum + buyer.months[month].enquiries, 0)
      }]));
      const overCapacityMonths = months.filter(month =>
        capacity.byMonth[month] !== null && monthlyCompanyTotals[month].booked > capacity.byMonth[month]);
      const nextSixMonths = months.slice(6);
      const openToBookNextSix = capacity.monthly === null
        ? null
        : nextSixMonths.reduce((sum, month) => sum + Math.max(0,
          capacity.byMonth[month] - monthlyCompanyTotals[month].booked - monthlyCompanyTotals[month].enquiries), 0);
      const nextSixCapacity = capacity.monthly === null ? null : capacity.monthly * nextSixMonths.length;
      const openToBookPercent = nextSixCapacity > 0 ? openToBookNextSix / nextSixCapacity * 100 : null;
      const totalCapacity = capacity.monthly === null ? null : capacity.monthly * months.length;
      const generatedAt = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }).format(new Date());
      const generatedBy = document.getElementById('userDisplayName')?.textContent?.trim() || '';
      const companyName = document.querySelector('.brand-name')?.textContent?.trim() || '';
      const report = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      if (typeof report.autoTable !== 'function') {
        throw new Error('The PDF table plugin did not load.');
      }

      const pageWidth = report.internal.pageSize.getWidth();
      const pageHeight = report.internal.pageSize.getHeight();
      const margin = 10;
      let sectionTitle = 'Key facts and team ranking';
      const sectionByPage = {};
      const markCurrentSection = () => {
        const page = report.internal.getCurrentPageInfo().pageNumber;
        sectionByPage[page] = sectionTitle;
      };
      const addSectionTitle = (title, subtitle) => {
        sectionTitle = title;
        markCurrentSection();
        report.setTextColor(15, 23, 42);
        report.setFont('helvetica', 'bold');
        report.setFontSize(15);
        report.text(title, margin, 28);
        report.setFont('helvetica', 'normal');
        report.setFontSize(8);
        report.setTextColor(71, 85, 105);
        report.text(subtitle, margin, 33);
      };
      const makeTable = (head, body, options = {}) => report.autoTable({
        head: [head],
        body,
        startY: 40,
        margin: { top: 21, right: margin, bottom: 14, left: margin },
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, overflow: 'linebreak', textColor: [30, 41, 59] },
        headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        didDrawPage: markCurrentSection,
        ...options
      });
      const tablePercent = value => marketingReportPercent(value);
      const companyPeriod = `${marketingReportMonthLabel(months[0])} – ${marketingReportMonthLabel(months[months.length - 1])}`;

      report.setFont('helvetica', 'bold');
      report.setTextColor(15, 23, 42);
      report.setFontSize(18);
      report.text('Marketing Plan & Capacity Report', margin, 13);
      report.setFont('helvetica', 'normal');
      report.setFontSize(8);
      report.setTextColor(71, 85, 105);
      report.text(`${companyPeriod} · Rolling 12 months by FOB month`, margin, 19);
      report.text(`All buyers, regions, teams and units · Generated ${generatedAt}${generatedBy ? ` by ${generatedBy}` : ''}`,
        margin, 23);

      const kpis = [
        ['Open to book · next 6 months', openToBookNextSix === null ? '—' : formatQuantity(openToBookNextSix),
          openToBookPercent === null ? 'Factory capacity less bookings and enquiries' : `${openToBookPercent.toFixed(1)}% of company booking capacity`],
        ['Booked vs offered', company.offered > 0 ? tablePercent(company.booked / company.offered * 100) : '—',
          `${formatQuantity(company.booked)} booked · ${company.hasOffer ? formatQuantity(company.offered) : '—'} offered`],
        ['Months above booking capacity', String(overCapacityMonths.length),
          overCapacityMonths.length ? `${formatQuantity(overCapacityMonths.reduce((sum, month) => sum + monthlyCompanyTotals[month].booked - capacity.byMonth[month], 0))} pcs over` : 'No FOB month is booked above capacity'],
        ['Booked over buyer offer', formatQuantity(company.bookedOverOffer),
          `${buyers.filter(buyer => buyer.bookedOverOffer > 0).length} buyer(s) booked above offer`],
        ['Overdue enquiries', `${overdueOrderIds.size} style(s)`,
          overdueOrderIds.size ? `${formatQuantity(overdueQuantity)} pcs · oldest ${oldestOverdueDays} days` : 'No past-due expected confirmations']
      ];
      const kpiGap = 3;
      const kpiWidth = (pageWidth - margin * 2 - kpiGap * (kpis.length - 1)) / kpis.length;
      kpis.forEach(([label, value, note], index) => {
        const x = margin + index * (kpiWidth + kpiGap);
        report.setDrawColor(203, 213, 225);
        report.setFillColor(248, 250, 252);
        report.roundedRect(x, 27, kpiWidth, 27, 2, 2, 'FD');
        report.setFont('helvetica', 'normal');
        report.setFontSize(6.5);
        report.setTextColor(71, 85, 105);
        report.text(label, x + 3, 32);
        report.setFont('helvetica', 'bold');
        report.setFontSize(11);
        report.setTextColor(15, 23, 42);
        report.text(report.splitTextToSize(value, kpiWidth - 6).slice(0, 2), x + 3, 39);
        report.setFont('helvetica', 'normal');
        report.setFontSize(5.5);
        report.setTextColor(71, 85, 105);
        report.text(report.splitTextToSize(note, kpiWidth - 6).slice(0, 2), x + 3, 49);
      });
      report.setFont('helvetica', 'bold');
      report.setFontSize(10);
      report.setTextColor(15, 23, 42);
      report.text('Teams ranked by offer filled', margin, 61);
      report.setFont('helvetica', 'normal');
      report.setFontSize(6.5);
      report.setTextColor(71, 85, 105);
      report.text('Offer filled caps each buyer’s booked quantity at its offer. Open capacity is offered less confirmed bookings and enquiries.',
        margin, 65);

      let teamRank = 0;
      const teamRows = teams.map(team => [
        team.name === 'Unassigned' ? '—' : String(++teamRank),
        team.name,
        formatQuantity(team.buyers.length),
        team.hasOffer ? formatQuantity(team.offered) : '—',
        formatQuantity(team.booked),
        tablePercent(team.offerFillPercent),
        team.bookedOverOffer ? `+${formatQuantity(team.bookedOverOffer)}` : '—',
        formatQuantity(team.enquiries),
        team.hasOffer ? formatQuantity(team.openCapacity) : '—',
        formatQuantity(team.overdue)
      ]);
      teamRows.push([
        '—', 'All teams', formatQuantity(company.buyers),
        company.hasOffer ? formatQuantity(company.offered) : '—',
        formatQuantity(company.booked), tablePercent(company.offerFillPercent),
        company.bookedOverOffer ? `+${formatQuantity(company.bookedOverOffer)}` : '—',
        formatQuantity(company.enquiries), company.hasOffer ? formatQuantity(company.openCapacity) : '—',
        formatQuantity(company.overdue)
      ]);
      teamRows.push([
        '—',
        `Company booking capacity${capacity.units ? ` · ${capacity.units} active unit(s)` : ''}`,
        '—',
        totalCapacity === null ? '—' : formatQuantity(totalCapacity),
        formatQuantity(company.booked),
        totalCapacity > 0 ? tablePercent(company.booked / totalCapacity * 100) : '—',
        '—',
        formatQuantity(company.enquiries),
        openToBookNextSix === null ? '—' : `${formatQuantity(openToBookNextSix)} next 6 mo`,
        formatQuantity(company.overdue)
      ]);
      sectionTitle = 'Key facts and team ranking';
      makeTable(
        ['Rank', 'Team', 'Buyers', 'Offered', 'Booked', 'Offer filled', 'Booked over offer', 'In enquiry', 'Open capacity', 'Overdue'],
        teamRows,
        {
          startY: 68,
          styles: { font: 'helvetica', fontSize: 6.5, cellPadding: 1.8, overflow: 'linebreak', textColor: [30, 41, 59] },
          columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 42 }, 2: { cellWidth: 14, halign: 'right' } },
          didParseCell: data => {
            if (data.row.index >= teamRows.length - 2) {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = data.row.index === teamRows.length - 1 ? [236, 253, 245] : [241, 245, 249];
            }
          }
        }
      );

      report.addPage('a4', 'landscape');
      addSectionTitle('Buyers by team', `Buyer-level booking, offer, enquiry and overdue summary · ${companyPeriod}`);
      const sortedTeams = [...teams].sort((left, right) => left.name.localeCompare(right.name));
      const buyerRows = [];
      sortedTeams.forEach(team => {
        buyerRows.push([
          team.name, 'Team total', formatQuantity(team.departments),
          team.hasOffer ? formatQuantity(team.offered) : '—',
          formatQuantity(team.booked), tablePercent(team.bookedPercent),
          formatQuantity(team.enquiries), tablePercent(team.bookedAndEnquiryPercent),
          team.hasOffer ? formatQuantity(team.openCapacity) : '—',
          formatQuantity(team.overdue),
          company.booked ? tablePercent(team.booked / company.booked * 100) : '—'
        ]);
        [...team.buyers].sort((left, right) => left.name.localeCompare(right.name)).forEach(buyer => {
          buyerRows.push([
            '', buyer.name, formatQuantity(buyer.departments.size),
            buyer.hasOffer ? formatQuantity(buyer.offered) : '—',
            formatQuantity(buyer.booked), tablePercent(buyer.bookedPercent),
            formatQuantity(buyer.enquiries), tablePercent(buyer.bookedAndEnquiryPercent),
            buyer.hasOffer ? formatQuantity(buyer.openCapacity) : 'No offer',
            formatQuantity(buyer.overdue),
            company.booked ? tablePercent(buyer.booked / company.booked * 100) : '—'
          ]);
        });
      });
      if (!buyerRows.length) buyerRows.push(['—', 'No buyer data available', '—', '—', '—', '—', '—', '—', '—', '—', '—']);
      makeTable(
        ['Team', 'Buyer', 'Departments', 'Offered', 'Booked', 'Booked %', 'In enquiry', 'Booked + enquiry %', 'Open capacity', 'Overdue', 'Share of booked'],
        buyerRows,
        {
          styles: { font: 'helvetica', fontSize: 6.5, cellPadding: 1.6, overflow: 'linebreak', textColor: [30, 41, 59] },
          columnStyles: { 0: { cellWidth: 27 }, 1: { cellWidth: 38 }, 2: { cellWidth: 17, halign: 'right' } },
          didParseCell: data => {
            if (data.row.raw?.[1] === 'Team total') {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = [241, 245, 249];
            }
          }
        }
      );

      report.addPage('a4', 'landscape');
      addSectionTitle('Bookings by FOB month', 'Confirmed orders are bucketed by FOB month. Enquiries use their expected confirmation month.');
      const allBooked = months.map(month => monthlyCompanyTotals[month].booked);
      const allEnquiries = months.map(month => monthlyCompanyTotals[month].enquiries);
      const capacityCells = months.map(month => capacity.byMonth[month]);
      const closedUnbooked = months.map((month, index) =>
        month < currentMonth && capacity.byMonth[month] !== null
          ? Math.max(0, capacity.byMonth[month] - monthlyCompanyTotals[month].booked)
          : null);
      const openCells = months.map(month =>
        month >= currentMonth && capacity.byMonth[month] !== null
          ? Math.max(0, capacity.byMonth[month] - monthlyCompanyTotals[month].booked - monthlyCompanyTotals[month].enquiries)
          : null);
      const matrixRows = buyers
        .sort((left, right) => left.team.localeCompare(right.team) || left.name.localeCompare(right.name))
        .map(buyer => [
          `${buyer.team} · ${buyer.name}`,
          ...months.map(month => marketingReportCellQuantity(buyer.months[month].booked)),
          formatQuantity(buyer.booked)
        ]);
      const totalRow = (label, values, total) => [label, ...values.map(value =>
        value === null ? '—' : marketingReportCellQuantity(value)), total === null ? '—' : formatQuantity(total)];
      matrixRows.push(totalRow('All buyers · booked', allBooked, company.booked));
      matrixRows.push(totalRow('In enquiry', allEnquiries, company.enquiries));
      matrixRows.push(totalRow('Company booking capacity', capacityCells,
        capacity.monthly === null ? null : capacity.monthly * months.length));
      matrixRows.push(totalRow('Not booked · closed months', closedUnbooked,
        closedUnbooked.reduce((sum, value) => sum + (value || 0), 0)));
      matrixRows.push(totalRow('Open to book · current + next 5 months', openCells, openToBookNextSix));
      const matrixHead = [
        'Team · Buyer',
        ...months.map(month => `${marketingReportMonthLabel(month)}${month === currentMonth ? '\ncurrent' : month < currentMonth ? '\nclosed' : ''}`),
        '12 months'
      ];
      makeTable(matrixHead, matrixRows, {
        styles: { font: 'helvetica', fontSize: 5.5, cellPadding: 1.3, overflow: 'linebreak', textColor: [30, 41, 59], halign: 'right' },
        headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        columnStyles: { 0: { cellWidth: 48, halign: 'left' }, 13: { cellWidth: 22, fontStyle: 'bold' } },
        didParseCell: data => {
          const monthIndex = data.column.index - 1;
          if (data.section === 'body' && data.column.index > 0 && data.column.index <= months.length
            && months[monthIndex] < currentMonth) {
            data.cell.styles.fillColor = [241, 245, 249];
          }
          if (data.row.index >= matrixRows.length - 5) {
            data.cell.styles.fontStyle = 'bold';
            if (data.row.index === matrixRows.length - 5) data.cell.styles.fillColor = [236, 253, 245];
          }
        }
      });

      report.addPage('a4', 'landscape');
      addSectionTitle('Department detail', `Confirmed bookings and offered capacity by buyer department · ${companyPeriod}`);
      const detailEntries = reportData.entries.filter(entry => months.some(month => {
        const row = entry.months[month] || {};
        return (row.offered || 0) > 0 || (row.booked || 0) > 0 || (row.pending || 0) > 0 || (row.enquiries || 0) > 0;
      }));
      const detailRows = detailEntries.map(entry => {
        let offered = 0;
        let hasOffer = false;
        let booked = 0;
        const bookedByMonth = months.map(month => {
          const row = entry.months[month] || {};
          if (row.offered !== null && row.offered !== undefined) {
            offered += Number(row.offered) || 0;
            hasOffer = true;
          }
          const quantity = (Number(row.booked) || 0) + (Number(row.pending) || 0);
          booked += quantity;
          return marketingReportCellQuantity(quantity);
        });
        return [
          `${entry.customerTeam || 'Unassigned'} · ${entry.customerName} · ${entry.departmentName}`,
          ...bookedByMonth,
          formatQuantity(booked),
          hasOffer ? formatQuantity(offered) : '—',
          hasOffer && offered > 0 ? tablePercent(booked / offered * 100) : '—'
        ];
      });
      if (!detailRows.length) {
        detailRows.push(['No buyer-department bookings, offers, or enquiries in this period.', ...months.map(() => '—'), '—', '—', '—']);
      }
      makeTable(
        ['Team · Buyer · Department', ...months.map(marketingReportMonthLabel), 'Booked', 'Offered', 'Booked %'],
        detailRows,
        {
          styles: { font: 'helvetica', fontSize: 5.4, cellPadding: 1.2, overflow: 'linebreak', textColor: [30, 41, 59], halign: 'right' },
          headStyles: { fillColor: [15, 118, 110], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
          columnStyles: { 0: { cellWidth: 56, halign: 'left' }, 13: { cellWidth: 20, fontStyle: 'bold' }, 14: { cellWidth: 20 }, 15: { cellWidth: 16 } },
          didParseCell: data => {
            const monthIndex = data.column.index - 1;
            if (data.section === 'body' && data.column.index > 0 && data.column.index <= months.length
              && months[monthIndex] < currentMonth) data.cell.styles.fillColor = [241, 245, 249];
          }
        }
      );

      const missingCapacity = capacity.monthly === null
        ? 'Factory booking capacity is unavailable because one or more active units have no daily stitching capacity.'
        : `Factory booking capacity uses active units’ daily stitching capacity × 26 days per month (${formatQuantity(capacity.monthly)} pcs/month).`;
      const footerNotes = `All units · six closed months + current month + next five · FOB-based bookings · Offers sum saved targets with department-capacity fallback · ${missingCapacity} · Overdue enquiries require a past expected-confirmation date.`;
      const totalPages = report.internal.getNumberOfPages();
      for (let page = 1; page <= totalPages; page += 1) {
        report.setPage(page);
        const pageTitle = sectionByPage[page] || 'Marketing Plan Report';
        report.setFont('helvetica', 'bold');
        report.setFontSize(7);
        report.setTextColor(15, 23, 42);
        report.text(companyName ? `${companyName} · Marketing Plan` : 'Marketing Plan', margin, 8);
        report.setFont('helvetica', 'normal');
        report.setFontSize(6);
        report.setTextColor(71, 85, 105);
        report.text(pageTitle, pageWidth - margin, 8, { align: 'right' });
        report.setDrawColor(203, 213, 225);
        report.line(margin, 10, pageWidth - margin, 10);
        report.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);
        report.setFontSize(4.5);
        report.text(footerNotes, margin, pageHeight - 6, { maxWidth: pageWidth - margin * 2 - 20 });
        report.text(`${page} / ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
      }

      const filePeriod = `${months[0]}-${months[months.length - 1]}`;
      report.save(`marketing-plan-report-${filePeriod}.pdf`);
      window.showAppNotification?.('Marketing Plan Report exported to PDF.', 'success');
    } catch (error) {
      window.showAppNotification?.(
        error instanceof Error ? `Could not export the Marketing Plan Report: ${error.message}` : 'Could not export the Marketing Plan Report.',
        'error'
      );
    }
  }

  async function saveMarketingTargets(changeReason = '') {
    if (state.savingMarketingTargets || !state.marketingTargetEdits.size) return;
    const unitId = selectedFilter('unit');
    if (unitId === 'all' || unitId !== state.marketingEditUnitId) {
      state.marketingMessage = 'Select the same single unit used for these edits before saving.';
      state.marketingMessageError = true;
      renderMarketing();
      return;
    }
    if (!Array.isArray(state.data?.marketing_capacity_target_baselines)
      || !Array.isArray(state.data?.marketing_capacity_target_changes)) {
      state.marketingMessage = 'Capacity history is not enabled. Run migration 026_marketing_capacity_target_audit.sql in the Supabase SQL Editor, then refresh this screen before saving.';
      state.marketingMessageError = true;
      renderMarketing();
      return;
    }
    changeReason = changeReason.trim();
    if (!changeReason) {
      const dialog = document.querySelector(`#${rootId} [data-three-t-marketing-change-dialog]`);
      const textarea = dialog?.querySelector('[data-three-t-marketing-change-reason]');
      const category = dialog?.querySelector('[data-three-t-marketing-reason-category]');
      if (!dialog || typeof dialog.showModal !== 'function') {
        state.marketingMessage = 'The change-reason prompt is unavailable. Refresh the application and retry.';
        state.marketingMessageError = true;
        renderMarketing();
        return;
      }
      if (textarea) textarea.value = '';
      if (category) category.value = '';
      dialog.showModal();
      category?.focus();
      return;
    }

    const records = [];
    for (const [key, edit] of state.marketingTargetEdits) {
      const offeredQuantity = Number(edit.offered_quantity);
      if (!Number.isInteger(offeredQuantity) || offeredQuantity < 0) {
        state.marketingMessage = 'Offered capacity must be a whole number of pieces and cannot be negative.';
        state.marketingMessageError = true;
        const input = document.querySelector(`#${rootId} [data-three-t-offered-input][data-target-month="${edit.month}"][data-customer-id="${edit.customerId}"][data-department-id="${edit.departmentId}"]`);
        const note = document.querySelector(`#${rootId} [data-three-t-marketing-note]`);
        if (note) {
          note.textContent = state.marketingMessage;
          note.hidden = false;
          note.classList.add('is-error');
        }
        input?.setAttribute('aria-invalid', 'true');
        input?.focus();
        return;
      }
      records.push({
        key,
        id: edit.id,
        customerId: edit.customerId,
        departmentId: edit.departmentId,
        targetMonth: edit.targetMonth,
        offeredQuantity,
        changeReason
      });
    }

    try {
      if (!window.tenantContext?.setSelectedUnitId) {
        throw new Error('Manufacturing-unit information is unavailable. Please refresh the application.');
      }
      window.tenantContext.setSelectedUnitId(unitId);
    } catch (error) {
      state.marketingMessage = error instanceof Error ? error.message : 'Select one valid manufacturing unit before saving.';
      state.marketingMessageError = true;
      renderMarketing();
      return;
    }

    state.savingMarketingTargets = true;
    state.marketingMessage = '';
    state.marketingMessageError = false;
    renderMarketing();
    let savedRecords = [];
    let saveError = null;
    let auditLoadError = null;
    try {
      if (!window.threeTPlanDashboardApi?.saveCapacityTargets) {
        throw new Error('Capacity target saving is unavailable. Refresh the application and retry.');
      }
      savedRecords = await window.threeTPlanDashboardApi.saveCapacityTargets(records);
    } catch (error) {
      saveError = error;
      savedRecords = Array.isArray(error?.savedRecords) ? error.savedRecords : [];
    } finally {
      const targets = new Map((state.data?.marketing_capacity_targets || []).map(target => [String(target.id), target]));
      const savedKeys = new Set();
      savedRecords.forEach(target => {
        const targetKey = getTargetId(target.customer_id, target.department_id, monthKey(target.target_month));
        savedKeys.add(targetKey);
        [...targets.entries()].forEach(([id, existing]) => {
          if (String(existing.unit_id || '') === unitId
            && String(existing.customer_id || '') === String(target.customer_id || '')
            && String(existing.department_id || '') === String(target.department_id || '')
            && monthKey(existing.target_month) === monthKey(target.target_month)) {
            targets.delete(id);
          }
        });
        targets.set(String(target.id), target);
      });
      if (state.data) state.data.marketing_capacity_targets = [...targets.values()];
      if (savedRecords.length && state.data) {
        const persistedTargets = new Map((state.data.marketing_capacity_targets || []).map(target => [String(target.id), target]));
        savedRecords.forEach(target => persistedTargets.set(String(target.id), target));
        state.data.marketing_capacity_targets = [...persistedTargets.values()];
        try {
          const refreshed = await window.threeTPlanDashboardApi.loadCapacityTargetAudit();
          state.data.marketing_capacity_target_baselines = refreshed.baselines;
          state.data.marketing_capacity_target_changes = refreshed.changes;
        } catch (error) {
          auditLoadError = error;
        }
      }
      savedKeys.forEach(key => state.marketingTargetEdits.delete(key));
      state.savingMarketingTargets = false;
      if (saveError) {
        state.marketingMessage = saveError instanceof Error ? saveError.message : 'Could not save monthly offered capacity.';
        state.marketingMessageError = true;
      } else {
        state.marketingMessage = auditLoadError
          ? `Saved ${savedRecords.length} target(s), but could not reload audit history: ${auditLoadError instanceof Error ? auditLoadError.message : 'unknown error'}`
          : `Saved ${savedRecords.length} monthly offered-capacity target(s).`;
        state.marketingMessageError = Boolean(auditLoadError);
        const reasonInput = document.querySelector(`#${rootId} [data-three-t-marketing-change-reason]`);
        if (reasonInput) reasonInput.value = '';
      }
      if (!state.marketingTargetEdits.size) state.marketingEditUnitId = null;
      renderMarketing();
    }
  }

  function resetMarketingFilters() {
    if (state.marketingTargetEdits.size) {
      state.marketingMessage = 'Save your offered-capacity edits before resetting filters.';
      state.marketingMessageError = true;
      renderMarketing();
      return;
    }
    const root = document.querySelector(`#${rootId}`);
    const currentDate = new Date();
    const year = root?.querySelector('[data-three-t-marketing-year]');
    const month = root?.querySelector('[data-three-t-marketing-month]');
    const timeframe = root?.querySelector('[data-three-t-marketing-timeframe]');
    const buyer = root?.querySelector('[data-three-t-marketing-buyer]');
    const region = root?.querySelector('[data-three-t-marketing-region]');
    const team = root?.querySelector('[data-three-t-marketing-team]');
    const unit = root?.querySelector('[data-three-t-marketing-unit]');
    if (year) year.value = String(currentDate.getFullYear());
    if (month) month.value = String(currentDate.getMonth() + 1).padStart(2, '0');
    if (timeframe) timeframe.value = '6';
    if (buyer) buyer.value = 'all';
    if (region) region.value = 'all';
    if (team) team.value = 'all';
    if (unit) unit.value = 'all';
    const sharedBuyer = root?.querySelector('[data-three-t-buyer]');
    const sharedUnit = root?.querySelector('[data-three-t-unit]');
    if (sharedBuyer) sharedBuyer.value = 'all';
    if (sharedUnit) sharedUnit.value = 'all';
    window.tenantContext?.setSelectedUnitId(null);
    state.marketingMessage = '';
    state.marketingMessageError = false;
    render();
  }

  function render() {
    if (!state.data) return;
    renderOverview();
    renderMarketing();
    const season = selectedFilter('season');
    const unit = selectedFilter('unit');
    const seasonLabel = season === 'all'
      ? 'all seasons'
      : (() => {
        const selected = (state.data.seasons || []).find(item => item.id === season);
        return selected ? [selected.name, selected.year].filter(Boolean).join(' ') : 'selected season';
      })();
    const unitLabel = unit === 'all'
      ? 'all units'
      : document.querySelector(`#${rootId} [data-three-t-unit]`)?.selectedOptions[0]?.textContent || 'selected unit';
    const realtimeStatus = state.realtimeWarning ? ` · ${state.realtimeWarning}` : '';
    setStatus(`Live company data · ${seasonLabel} · ${unitLabel}${realtimeStatus}`, Boolean(state.realtimeWarning));
  }

  function showError(error) {
    const message = error instanceof Error ? error.message : 'Unable to load the 3T planning dashboard.';
    const errorBox = document.querySelector(`#${rootId} [data-three-t-error]`);
    if (errorBox) {
      errorBox.textContent = message;
      errorBox.hidden = false;
    }
    setStatus(message, true);
  }

  function queueRealtimeRefresh() {
    if (state.realtimeRefreshTimer) clearTimeout(state.realtimeRefreshTimer);
    state.realtimeRefreshTimer = setTimeout(() => {
      state.realtimeRefreshTimer = null;
      load();
    }, 250);
  }

  async function connectRealtimeUpdates() {
    const tenantContext = window.tenantContext;
    if (!tenantContext?.getCompanyId) {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = tenantContext.getCompanyId();
    if (state.realtimeChannel && state.realtimeCompanyId === companyId) return;

    const client = await window.ensureSupabaseClient();
    if (!client?.channel || !client.removeChannel) {
      throw new Error('Realtime updates are unavailable in this database client.');
    }
    if (state.realtimeChannel) {
      await client.removeChannel(state.realtimeChannel);
      state.realtimeChannel = null;
      state.realtimeCompanyId = null;
    }

    const channel = client.channel(`three-t-capacity-${companyId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'style_orders',
        filter: `company_id=eq.${companyId}`
      }, queueRealtimeRefresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'factory_allocations',
        filter: `company_id=eq.${companyId}`
      }, queueRealtimeRefresh);
    state.realtimeChannel = channel;
    state.realtimeCompanyId = companyId;
    channel.subscribe(status => {
      if (status === 'SUBSCRIBED') {
        state.realtimeWarning = '';
        if (state.data) {
          render();
          queueRealtimeRefresh();
        }
      } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
        state.realtimeWarning = 'Realtime sync unavailable; refresh or reopen this tab to update';
        if (state.data) render();
        if (state.realtimeChannel === channel) {
          state.realtimeChannel = null;
          state.realtimeCompanyId = null;
        }
      }
    });
  }

  async function load() {
    if (state.loading) {
      state.refreshPending = true;
      return;
    }
    const errorBox = document.querySelector(`#${rootId} [data-three-t-error]`);
    if (errorBox) errorBox.hidden = true;
    state.loading = true;
    setStatus('Loading company-scoped planning data…');
    try {
      if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
        await window.loadUserPermissionsFromDB();
      }
      if (!window.threeTPlanDashboardApi?.load) {
        throw new Error('3T planning data is unavailable. Refresh the application and retry.');
      }
      state.data = await window.threeTPlanDashboardApi.load();
      try {
        await connectRealtimeUpdates();
      } catch (error) {
        state.realtimeWarning = `Realtime sync unavailable: ${error instanceof Error ? error.message : 'subscription failed'}`;
      }
      populateFilters();
      render();
    } catch (error) {
      state.data = null;
      showError(error);
      ['[data-three-t-metrics]'].forEach(selector => {
        document.querySelector(`#${rootId} ${selector}`)?.replaceChildren();
      });
      ['[data-three-t-overview-orders]', '[data-three-t-marketing-orders]'].forEach(selector => {
        document.querySelector(`#${rootId} ${selector}`)?.replaceChildren();
      });
    } finally {
      state.loading = false;
      if (state.refreshPending) {
        state.refreshPending = false;
        queueRealtimeRefresh();
      }
    }
  }

  function activateTab(tabName, focusButton = false) {
    document.querySelector(`#${rootId} .three-t-dashboard`)
      ?.classList.toggle('is-marketing-active', tabName === 'marketing' || tabName === 'coverage');
    document.querySelectorAll(`#${rootId} [data-three-t-tab]`).forEach(button => {
      const active = button.dataset.threeTTab === tabName;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focusButton) button.focus();
    });
    document.querySelectorAll(`#${rootId} [data-three-t-panel]`).forEach(panel => {
      const active = panel.dataset.threeTPanel === tabName;
      panel.hidden = !active;
      panel.style.setProperty('display', active ? 'grid' : 'none', 'important');
    });
    if ((tabName === 'marketing' || tabName === 'coverage') && state.data) renderMarketing();
  }

  async function loadScreenMarkup(root) {
    if (root.dataset.threeTMarkupLoaded === 'true') return;
    const response = await fetch('screens/three-t-plan-dashboard.html', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not load the 3T dashboard screen (${response.status}).`);
    root.innerHTML = await response.text();
    root.dataset.threeTMarkupLoaded = 'true';
  }

  function placeDashboardHeaderAndFilters(root) {
    const header = root.querySelector('.three-t-header');
    const brand = header?.querySelector('.three-t-brand');
    const title = brand?.querySelector(':scope > div');
    const globalHeader = document.querySelector('.top-bar .header-left');
    const companyBrand = globalHeader?.querySelector('.company-brand');
    if (title && globalHeader && companyBrand) {
      title.classList.add('three-t-global-title');
      const currentNavItem = document.querySelector(`.nav-item[data-section="${sectionId}"]`);
      title.hidden = !currentNavItem?.classList.contains('active')
        && getComputedStyle(root).display === 'none';
      companyBrand.insertAdjacentElement('afterend', title);
    }

    const controls = header?.querySelector('.three-t-controls');
    const overviewFilters = root.querySelector('[data-three-t-overview-filters]');
    if (controls && overviewFilters) overviewFilters.append(controls);
    header?.remove();

    const navList = document.querySelector('.nav-items');
    if (navList && title) {
      navList.addEventListener('click', event => {
        const navItem = event.target instanceof Element ? event.target.closest('.nav-item') : null;
        if (navItem) title.hidden = navItem.dataset.section !== sectionId;
      });
    }
  }

  function addNavigationItem() {
    const navList = document.querySelector('.nav-items');
    if (!navList) return;
    const ppcItem = navList.querySelector('[data-section="ppc-dashboard"]');
    if (navList.querySelector(`[data-section="${sectionId}"]`)) return;
    const item = document.createElement('li');
    item.className = 'nav-item';
    item.dataset.section = sectionId;
    item.innerHTML = '<i class="fas fa-layer-group" aria-hidden="true"></i><span>Capacity Plan vs Booked</span>';
    const trackerItem = navList.querySelector('[data-section="ta-tracking"]');
    const reference = trackerItem || ppcItem;
    if (reference?.nextSibling) navList.insertBefore(item, reference.nextSibling);
    else navList.append(item);
  }

  async function initialize() {
    const root = document.getElementById(rootId);
    if (!root || state.initialized) return;
    state.initialized = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') load();
    });
    try {
      await loadScreenMarkup(root);
      placeDashboardHeaderAndFilters(root);
    } catch (error) {
      showError(error);
      return;
    }

    root.querySelectorAll('[data-three-t-tab]').forEach(button => {
      button.addEventListener('click', () => activateTab(button.dataset.threeTTab));
    });

    root.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target.parentElement;
      if (target?.closest('[data-three-t-marketing-report]')) {
        exportMarketingPlanReport();
        return;
      }
      if (target?.closest('[data-three-t-reset-marketing-filters]')) {
        resetMarketingFilters();
        return;
      }
      if (target?.closest('[data-three-t-toggle-marketing-edit]')) {
        state.marketingEditing = !state.marketingEditing;
        renderMarketing();
        return;
      }
      const saveTargets = target?.closest('[data-three-t-save-marketing-targets]');
      if (saveTargets) {
        saveMarketingTargets();
        return;
      }
      if (target?.closest('[data-three-t-cancel-change]')) {
        root.querySelector('[data-three-t-marketing-change-dialog]')?.close();
        return;
      }
      if (target?.closest('[data-three-t-confirm-change]')) {
        const dialog = root.querySelector('[data-three-t-marketing-change-dialog]');
        const categoryInput = dialog?.querySelector('[data-three-t-marketing-reason-category]');
        const reasonInput = dialog?.querySelector('[data-three-t-marketing-change-reason]');
        if (!categoryInput?.value || !reasonInput?.value.trim()) {
          const reasonError = dialog.querySelector('[data-three-t-change-reason-error]');
          if (reasonError) reasonError.hidden = false;
          if (!categoryInput?.value) categoryInput?.focus();
          else reasonInput?.focus();
          return;
        }
        const reasonError = dialog.querySelector('[data-three-t-change-reason-error]');
        if (reasonError) reasonError.hidden = true;
        dialog?.close();
        saveMarketingTargets(`${categoryInput.value}: ${reasonInput.value.trim()}`);
        return;
      }
      const departmentOption = target?.closest('[data-three-t-marketing-department]');
      if (departmentOption) {
        const buyer = (state.data?.customers || []).find(customer =>
          String(customer.id || '') === departmentOption.dataset.threeTMarketingCustomer);
        const buyerSelect = document.querySelector(`#${rootId} [data-three-t-buyer]`);
        if (buyerSelect && buyer) buyerSelect.value = customerName(buyer);
        state.selectedDepartmentId = departmentOption.dataset.threeTMarketingDepartment;
        render();
        return;
      }
      const buyerToggle = target?.closest('[data-three-t-toggle-buyer]');
      if (buyerToggle) {
        const buyerId = buyerToggle.dataset.threeTToggleBuyer;
        if (state.expandedBuyerIds.has(buyerId)) state.expandedBuyerIds.delete(buyerId);
        else state.expandedBuyerIds.add(buyerId);
        render();
        return;
      }
      const marketingBuyer = target?.closest('button[data-three-t-marketing-buyer]');
      if (marketingBuyer) {
        const buyerSelect = document.querySelector(`#${rootId} [data-three-t-buyer]`);
        if (buyerSelect) {
          buyerSelect.value = marketingBuyer.dataset.threeTMarketingBuyer;
          state.selectedDepartmentId = null;
          const selectedCustomer = marketingCustomerGroups().find(group =>
            normalizeKey(group.name) === normalizeKey(marketingBuyer.dataset.threeTMarketingBuyer));
          if (selectedCustomer?.departments.length) state.expandedBuyerIds.add(selectedCustomer.id);
          render();
        }
        return;
      }
      const removeBooking = target?.closest('[data-three-t-remove-booking]');
      if (removeBooking) {
        const rowId = Number(removeBooking.dataset.threeTRemoveBooking);
        state.bookingDrafts = state.bookingDrafts.filter(draft => draft.id !== rowId);
        renderBulkBooking();
        return;
      }
      if (target?.closest('[data-three-t-add-booking-row]')) {
        const selectedBuyer = selectedFilter('buyer');
        const selectedCustomer = selectedBuyer === 'all' ? null : (state.data?.customers || [])
          .find(customer => normalizeKey(customerName(customer)) === normalizeKey(selectedBuyer));
        state.bookingDrafts.push({
          id: state.nextBookingDraftId++,
          customerId: selectedCustomer?.id || '',
          reference: '',
          quantity: '',
          sam: ''
        });
        renderBulkBooking();
        return;
      }
      if (target?.closest('[data-three-t-refresh]')) {
        load();
        return;
      }
      if (target?.closest('[data-three-t-new-entry]')) {
        document.querySelector('.nav-item[data-section="style-orders"]')?.click();
        return;
      }
      if (target?.closest('[data-three-t-view-orders]')) {
        document.querySelector('.nav-item[data-section="style-orders"]')?.click();
        return;
      }
      if (target?.closest('[data-three-t-open-enquiry]')) {
        document.querySelector(`#${rootId} [data-three-t-enquiry-rows]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    root.addEventListener('change', event => {
      if (event.target.matches('[data-three-t-unit], [data-three-t-marketing-unit]')) {
        const selectedUnit = event.target.value;
        if (state.marketingTargetEdits.size && selectedUnit !== state.marketingEditUnitId) {
          event.target.value = state.marketingEditUnitId;
          const otherUnitSelect = event.target.matches('[data-three-t-unit]')
            ? root.querySelector('[data-three-t-marketing-unit]')
            : root.querySelector('[data-three-t-unit]');
          if (otherUnitSelect) otherUnitSelect.value = state.marketingEditUnitId;
          state.marketingMessage = 'Save your current offered-capacity edits before changing the manufacturing unit.';
          state.marketingMessageError = true;
          render();
          return;
        }
        const sharedUnit = root.querySelector('[data-three-t-unit]');
        const marketingUnit = root.querySelector('[data-three-t-marketing-unit]');
        if (sharedUnit) sharedUnit.value = selectedUnit;
        if (marketingUnit) marketingUnit.value = selectedUnit;
        try {
          window.tenantContext?.setSelectedUnitId(selectedUnit === 'all' ? null : selectedUnit);
        } catch (error) {
          state.marketingMessage = error instanceof Error ? error.message : 'Select a valid manufacturing unit.';
          state.marketingMessageError = true;
          render();
          return;
        }
        state.marketingMessage = '';
        state.marketingMessageError = false;
        render();
        return;
      }
      if (event.target.matches('[data-three-t-marketing-buyer]')) {
        const sharedBuyer = root.querySelector('[data-three-t-buyer]');
        if (sharedBuyer) sharedBuyer.value = event.target.value;
        state.selectedDepartmentId = null;
        const selectedCustomer = marketingCustomerGroups().find(group =>
          normalizeKey(group.name) === normalizeKey(event.target.value)
        );
        if (selectedCustomer) state.expandedBuyerIds.add(selectedCustomer.id || selectedCustomer.name);
        render();
        return;
      }
      if (event.target.matches('[data-three-t-marketing-year], [data-three-t-marketing-month], [data-three-t-marketing-timeframe], [data-three-t-marketing-region], [data-three-t-marketing-team]')) {
        render();
        return;
      }
      if (event.target.matches('[data-three-t-offered-input]')) {
        updateMarketingEditTotals(event.target, 0);
        return;
      }
      if (event.target.matches('[data-three-t-booking-id][data-three-t-booking-field]')) {
        const rowId = Number(event.target.dataset.threeTBookingId);
        const draft = state.bookingDrafts.find(item => item.id === rowId);
        if (draft) {
          draft[event.target.dataset.threeTBookingField] = event.target.value;
          renderBulkBookingSummary();
        }
        return;
      }
      if (event.target.matches('[data-three-t-season], [data-three-t-buyer], [data-three-t-month-from], [data-three-t-month-to], [data-three-t-enquiry-from], [data-three-t-enquiry-to]')) render();
    });
    root.addEventListener('input', event => {
      if (event.target.matches('[data-three-t-marketing-change-reason]')) {
        const dialog = root.querySelector('[data-three-t-marketing-change-dialog]');
        const reasonError = dialog?.querySelector('[data-three-t-change-reason-error]');
        const category = dialog?.querySelector('[data-three-t-marketing-reason-category]');
        if (reasonError && category?.value && event.target.value.trim()) reasonError.hidden = true;
        return;
      }
      if (event.target.matches('[data-three-t-marketing-reason-category]')) {
        const reasonError = root.querySelector('[data-three-t-change-reason-error]');
        const reason = root.querySelector('[data-three-t-marketing-change-reason]');
        if (reasonError && event.target.value && reason?.value.trim()) reasonError.hidden = true;
        return;
      }
      if (event.target.matches('[data-three-t-offered-input]')) {
        const customerId = event.target.dataset.customerId;
        const departmentId = event.target.dataset.departmentId;
        const month = event.target.dataset.targetMonth;
        const key = getTargetId(customerId, departmentId, month);
        const previousEdit = state.marketingTargetEdits.get(key);
        const currentTarget = getTargetRecord(customerId, departmentId, month);
        const previousQuantity = Number(previousEdit?.offered_quantity ?? currentTarget?.offered_quantity ?? 0) || 0;
        const nextQuantity = event.target.value === '' ? 0 : Number(event.target.value) || 0;
        if (!state.marketingEditUnitId) state.marketingEditUnitId = selectedFilter('unit');
        state.marketingTargetEdits.set(key, {
          id: event.target.dataset.targetId || currentTarget?.id || null,
          customerId,
          departmentId,
          month,
          targetMonth: `${month}-01`,
          offered_quantity: nextQuantity
        });
        updateMarketingEditTotals(event.target, nextQuantity - previousQuantity);
        event.target.removeAttribute('aria-invalid');
        state.marketingMessage = '';
        state.marketingMessageError = false;
        const note = root.querySelector('[data-three-t-marketing-note]');
        if (note && note.classList.contains('is-error')) {
          note.textContent = '';
          note.hidden = true;
          note.classList.remove('is-error');
        }
        const saveButton = root.querySelector('[data-three-t-save-marketing-targets]');
        if (saveButton) saveButton.disabled = state.savingMarketingTargets
          || !Array.isArray(state.data?.marketing_capacity_targets)
          || !state.marketingTargetEdits.size;
        return;
      }
      if (event.target.matches('[data-three-t-buyer-search]')) {
        const search = normalizeKey(event.target.value);
        let visibleCount = 0;
        root.querySelectorAll('[data-three-t-marketing-buyer]').forEach(button => {
          const matches = !search || normalizeKey(button.textContent).includes(search);
          const group = button.closest('.three-t-buyer-group');
          if (group) group.hidden = !matches;
          else button.hidden = !matches;
          if (matches) visibleCount += 1;
        });
        const list = root.querySelector('[data-three-t-buyer-list]');
        let empty = list?.querySelector('[data-three-t-buyer-search-empty]');
        if (list && !visibleCount && !empty) {
          empty = document.createElement('p');
          empty.className = 'three-t-buyer-sidebar-note';
          empty.dataset.threeTBuyerSearchEmpty = 'true';
          empty.textContent = 'No buyers match this search.';
          list.append(empty);
        } else if (empty) {
          empty.remove();
        }
        return;
      }
      if (!event.target.matches('[data-three-t-booking-id][data-three-t-booking-field]')) return;
      const rowId = Number(event.target.dataset.threeTBookingId);
      const draft = state.bookingDrafts.find(item => item.id === rowId);
      if (!draft) return;
      draft[event.target.dataset.threeTBookingField] = event.target.value;
      renderBulkBookingSummary();
    });
    root.addEventListener('keydown', event => {
      const tab = event.target.closest('[data-three-t-tab]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...root.querySelectorAll('[data-three-t-tab]')];
      const currentIndex = tabs.indexOf(tab);
      const nextIndex = event.key === 'Home' ? 0
        : event.key === 'End' ? tabs.length - 1
          : (currentIndex + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      activateTab(tabs[nextIndex].dataset.threeTTab, true);
    });

    if (root.dataset.threeTLoadPending === 'true' || root.style.display !== 'none') {
      root.dataset.threeTLoadPending = 'false';
      load();
    }
    activateTab('overview');
  }

  // "Capacity Plan vs Booked" screen removed from navigation.
  // Keep the analytics export — Management Desk reuses renderBusinessDistribution.
  window.threeTPlanDashboardAnalytics = { renderBusinessDistribution };
})();
