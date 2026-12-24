(function () {
  'use strict';

  const PAGE_SIZE = 500;
  const COMPANY_POOL_VALUE = '__company_pool__';
  const BOOKED_STAGES = new Set(['confirmed', 'confirm-order', 'confirmed-order', 'complete', 'completed', 'completed-order']);
  const INQUIRY_STAGES = new Set(['active-enquiry', 'buyer-enquiry', 'enquiry', 'inquiry']);
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const state = {
    ready: false,
    customers: [],
    departments: [],
    units: [],
    orderUnitMap: new Map(),
    seasons: [],
    merchants: [],
    teamDeptKeys: {}, // userId -> Set of 'customerId::departmentId'
    targets: [],
    orders: [],
    capacityLoadErrors: [],
    baselines: [],
    allocations: [],
    clubs: [],
    unitId: '',
    unitIds: [],
    merchantId: '',
    merchantIds: [],
    buyerIds: [],
    myBookingsOnly: false,
    activeTab: 'planner',
    viewMode: 'buyer', // 'buyer' | 'dept'
    scheduleGroup: 'buyer',
    liningView: 'unit',
    liningSelectedKey: '',
    search: '',
    monthFilter: `fy:${currentFyStart()}`,
    fyFilter: String(currentFyStart()),
    annualFrom: '',
    annualTo: '',
    repBuyer: '',
    repDept: '',
    repYoy: false,
    exportMode: 'all', // 'all' | 'buyer' | 'dept' | 'team'
    cardDeptFilter: {},
    clubView: 'team', // 'team' | 'month' | 'quarter'
    matrixGranularity: 'month', // 'month' | 'quarter' | 'year'
    matrixMetric: 'all', // 'all' | 'target' | 'booked' | 'inquiry' | 'open'
    matrixFy: '', // '' = follow top FY filter
    matrixYoy: false,
    matrixCollapsed: new Set(),
    editingClubId: '',
    focusedMonth: currentMonthKey(),
    trendMonths: 3,
    expanded: new Set()
  };

  const dom = {};

  function currentMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString('en-IN');
  }

  function unitDisplayLabel(unit) {
    const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    const label = [unit && unit.unit_name, unit && unit.unit_code]
      .map((value) => String(value || '').trim())
      .find((value) => value && !uuidPattern.test(value));
    return label || `Unit ${Math.max(1, state.units.indexOf(unit) + 1)}`;
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
  }

  function monthLabel(key) {
    if (!key || key === 'undated') return 'Undated';
    const [y, m] = key.split('-').map(Number);
    return `${MONTH_NAMES[m - 1] || ''} ${y}`;
  }

  // FY runs April → March. fyFilter stores the FY start year ('2026' = FY 2026-27).
  // monthFilter may also be 'fy:2026' meaning "all 12 months of that FY".
  function activeFy() {
    const mf = state.monthFilter || '';
    if (mf.startsWith('fy:')) return mf.slice(3);
    return state.fyFilter;
  }

  function annualFyStart() {
    const filter = state.monthFilter || '';
    if (filter.startsWith('fy:')) return Number(filter.slice(3));
    if (/^\d{4}-\d{2}$/.test(filter)) {
      const [year, month] = filter.split('-').map(Number);
      return month >= 4 ? year : year - 1;
    }
    return Number(state.fyFilter) || currentFyStart();
  }

  function fyMonths(startYear) {
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(startYear, 3 + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
  }

  function currentFyStart() {
    const d = new Date();
    return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  }

  function plannerFyYears() {
    const start = currentFyStart();
    return [start, start + 1, start + 2];
  }

  function fyLabel(year) {
    return `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }

  function fyOk(monthKey) {
    const fy = activeFy();
    if (!fy || !monthKey || monthKey === 'undated') return !fy;
    const [y, m] = monthKey.split('-').map(Number);
    const fyNum = Number(fy);
    if (m >= 4) return y === fyNum;
    return y === fyNum + 1;
  }

  function historyMonthFilter() {
    const mf = state.monthFilter || '';
    return mf.startsWith('fy:') || (mf !== '' && isPastMonth(mf));
  }

  function isPastMonth(monthKey) {
    return !!monthKey && monthKey !== 'undated' && monthKey < currentMonthKey();
  }

  function targetVisible(t) {
    return !t.archived;
  }

  function toast(msg, ok) {
    const el = dom.toast;
    if (!el) return;
    el.textContent = msg;
    el.className = `fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg text-xs font-semibold shadow-lg ${ok === false ? 'bg-red-600 text-white' : 'bg-slate-900 text-white'}`;
    clearTimeout(dom._toastTimer);
    dom._toastTimer = setTimeout(() => { el.classList.add('hidden'); }, 3500);
    el.classList.remove('hidden');
  }

  function getCompanyId() {
    return window.tenantContext.getCompanyId();
  }

  async function getClient() {
    if (!window.supabaseClient) {
      await new Promise((resolve) => {
        const t = setTimeout(resolve, 8000);
        window.addEventListener('supabaseReady', () => { clearTimeout(t); resolve(); }, { once: true });
      });
    }
    if (!window.supabaseClient) throw new Error('Database connection is unavailable.');
    return window.supabaseClient;
  }

  async function bootstrapTenant() {
    const client = await getClient();
    const { data: userData, error: userError } = await client.auth.getUser();
    const user = userData && userData.user;
    if (userError || !user) {
      throw new Error('You are not signed in. Please sign in on the dashboard first.');
    }
    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('id, company_id')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw new Error(`Could not load your profile: ${profileError.message}`);
    if (!profile || !profile.company_id) {
      throw new Error('Your account is not linked to an approved company.');
    }
    if (window.tenantContext && typeof window.tenantContext.setProfile === 'function') {
      try { window.tenantContext.setProfile({ company_id: profile.company_id }); } catch (e) { /* tenant optional */ }
    }
    return profile.company_id;
  }

  async function fetchAll(table, select, filters) {
    const client = await getClient();
    const rows = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      let q = client.from(table).select(select);
      if (filters) filters(q);
      const { data, error } = await q.range(offset, offset + PAGE_SIZE - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...(data || []));
      if (!data || data.length < PAGE_SIZE) return rows;
    }
  }

  // ---------- DATA LOAD ----------

  async function loadMasters() {
    const companyId = getCompanyId();
    const client = await getClient();

    const safe = (p, label) => p.catch((err) => { toast(`${label} could not be loaded: ${err.message}`, false); return []; });
    const [units, customers, departments, profiles, unitMappings, seasons] = await Promise.all([
      safe(fetchAll('factory_capacity_master', 'id, unit_code, unit_name, is_active, lines, machines, hours_per_day, days_per_month, avg_efficiency', (q) => q.eq('company_id', companyId)), 'Units'),
      safe(fetchAll('customers', 'id, name', (q) => q.eq('company_id', companyId).order('name')), 'Customers'),
      safe(fetchAll('customer_departments', 'id, customer_id, code, name, is_active', (q) => q.eq('company_id', companyId)), 'Departments'),
      safe(fetchAll('profiles', 'id, full_name, email, role, is_active', (q) => q.eq('company_id', companyId)), 'Merchants'),
      safe(fetchAll('units', 'id, factory_capacity_master_id, is_active', (q) => q.eq('company_id', companyId)), 'Unit mappings'),
      safe(fetchAll('seasons', 'id, name, customer_id, year, start_date, end_date, is_active', (q) => q.eq('company_id', companyId).order('name')), 'Seasons')
    ]);

    // Human-readable merchant/team name: full_name first, then email prefix
    const merchantLabel = (p) => {
      const fn = String(p.full_name || '').trim();
      if (fn) return fn;
      const em = String(p.email || '').trim();
      return em ? em.split('@')[0] : '';
    };
    state.merchantLabel = merchantLabel;

    state.units = (units || []).filter((u) => u.is_active !== false);
    state.orderUnitMap = new Map((unitMappings || [])
      .filter((u) => u.is_active !== false && u.id && u.factory_capacity_master_id)
      .map((u) => [u.id, u.factory_capacity_master_id]));
    state.customers = customers || [];
    state.seasons = (seasons || []).filter((s) => s.is_active !== false);
    state.departments = (departments || []).filter((d) => d.is_active !== false);
    state.merchants = (profiles || [])
      .filter((p) => merchantLabel(p))
      .sort((a, b) => {
        const am = /merch|marketing/i.test(a.role || '') ? 0 : 1;
        const bm = /merch|marketing/i.test(b.role || '') ? 0 : 1;
        return am - bm || merchantLabel(a).localeCompare(merchantLabel(b));
      });

    // Merchant -> buyer/department mapping via team groups (best effort; RLS may restrict)
    state.teamDeptKeys = {};
    state.buyerMerchant = {};
    try {
      const [members, teamDepts] = await Promise.all([
        fetchAll('team_group_members', 'user_id, team_group_id', (q) => q.eq('company_id', companyId)),
        fetchAll('team_group_departments', 'team_group_id, customer_id, department_id', (q) => q.eq('company_id', companyId))
      ]);
      const deptByTeam = {};
      (teamDepts || []).forEach((d) => {
        (deptByTeam[d.team_group_id] = deptByTeam[d.team_group_id] || []).push(`${d.customer_id}::${d.department_id}`);
      });
      (members || []).forEach((m) => {
        const keys = deptByTeam[m.team_group_id] || [];
        if (keys.length) {
          state.teamDeptKeys[m.user_id] = state.teamDeptKeys[m.user_id] || new Set();
          keys.forEach((k) => state.teamDeptKeys[m.user_id].add(k));
        }
      });
      // Reverse map: deptKey -> merchant profile (for club team names/tags)
      state.buyerMerchant = {};
      const profileById = {};
      (profiles || []).forEach((p) => { profileById[p.id] = p; });
      (members || []).forEach((m) => {
        const keys = deptByTeam[m.team_group_id] || [];
        keys.forEach((k) => {
          if (profileById[m.user_id] && !state.buyerMerchant[k]) {
            state.buyerMerchant[k] = { id: m.user_id, name: merchantLabel(profileById[m.user_id]) || 'Merchant' };
          }
        });
      });
    } catch (err) {
      // Team mapping unavailable for this role — name matching fallback still applies.
    }

    populateSelects();
  }

  async function loadCapacityData() {
    const companyId = getCompanyId();
    state.capacityLoadErrors = [];

    let targetRows = [], orderRows = [];
    try {
      targetRows = await fetchAll('marketing_capacity_targets', '*', (q) => q.eq('company_id', companyId));
    } catch (err) {
      state.capacityLoadErrors.push(`Targets: ${err.message}`);
      toast(`Targets could not be loaded: ${err.message}`, false);
    }
    try {
      orderRows = await fetchAll('style_orders', '*', (q) => q.eq('company_id', companyId));
    } catch (err) {
      state.capacityLoadErrors.push(`Style orders: ${err.message}`);
      toast(`Style orders could not be loaded: ${err.message}`, false);
    }
    try {
      state.baselines = await fetchAll('marketing_capacity_target_baselines', '*', (q) => q.eq('company_id', companyId));
    } catch (err) {
      state.baselines = null; // migration 026 may be missing
    }
    try {
      state.allocations = await fetchAll('factory_allocations', '*', (q) => q.eq('company_id', companyId));
    } catch (err) {
      state.allocations = [];
    }

    state.targets = (targetRows || []).map((r) => ({
      id: r.id,
      unitId: r.unit_id || '',
      customerId: r.customer_id || '',
      departmentId: r.department_id || '',
      month: String(r.target_month || '').slice(0, 7),
      qty: Number(r.offered_quantity || 0),
      archived: r.is_archived === true
    })).filter((t) => t.month);

    state.orders = (orderRows || [])
      .filter((r) => r.is_archived !== true && r.status !== 'inactive')
      .map((r) => {
        const stage = String(r.order_stage || '').toLowerCase().replace(/[\s_]+/g, '-');
        const kind = BOOKED_STAGES.has(stage) ? 'booked'
          : INQUIRY_STAGES.has(stage) ? 'inquiry' : null;
        const dateKey = (r.fob_date || r.ex_factory_date || r.est_pcd_date || '').slice(0, 7) || 'undated';
        const qty = Math.max(
          Number(r.order_quantity || 0),
          Number(r.quantity || 0),
          Number(r.number_of_pcs || 0)
        ) || 0;
        const customerId = r.customer_id || customerIdByName(r.buyer_name || r.customer);
        return {
          id: r.id,
          label: r.style_number || r.indent_no || r.id,
          buyerName: r.buyer_name || r.customer || customerName(customerId, ''),
          customerId,
          seasonId: r.season_id || '',
          deptId: r.department_id || '',
          deptText: r.department || '',
          stage,
          kind,
          qty,
          sam: Number(r.booking_sam || r.garment_sam || r.sam || 0) || 0,
          expectedDate: String(r.expected_confirmation_date || r.expected_confirm_date || r.estimated_confirmation_date || r.confirmation_date || r.confirm_date || '').slice(0, 10),
          month: dateKey,
          unitId: r.unit_id || '',
          departmentId: r.department_id || '',
          department: r.department || '',
          styleType: r.style_type || '',
          orderQuantity: qty,
          fobPriceEur: Number(r.fob_price || 0),
          exchangeRate: Number(r.exchange_rate || 0),
          orderConfirmationDate: r.order_confirmation_date || '',
          orderConfirmedAt: r.order_confirmed_at || '',
          fobDate: r.fob_date || '',
          exFactoryDate: r.ex_factory_date || '',
          estPcdDate: r.est_pcd_date || '',
          estimatedGrossMarginPerPcInr: r.merchandising_meta?.estimatedGrossMarginPerPcInr ?? null,
          estPcdDateOverride: r.merchandising_meta?.estPcdDateOverride === true
        };
      })
      .filter((o) => o.kind && o.qty > 0);
  }

  function populateSelects() {
    // Units
    const unitOptions = '<option value="">All Units</option>' +
      state.units.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(unitDisplayLabel(u))}</option>`).join('');
    dom.unitSelect.innerHTML = `<option value="${COMPANY_POOL_VALUE}">All Units Combined (Company Pool)</option>` +
      state.units.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(unitDisplayLabel(u))}</option>`).join('');
    dom.headerUnitSelect.innerHTML = unitOptions;
    try {
      const preferred = window.tenantContext.getSelectedUnitId();
      if (preferred && state.units.some((u) => u.id === preferred)) state.unitId = preferred;
      else if (preferred && state.orderUnitMap.has(preferred)) {
        const mappedUnit = state.orderUnitMap.get(preferred);
        if (state.units.some((u) => u.id === mappedUnit)) state.unitId = mappedUnit;
      }
    } catch (e) { /* no unit selected in tenant context */ }
    dom.unitSelect.value = COMPANY_POOL_VALUE;
    dom.headerUnitSelect.value = state.unitId;

    // Merchants
    dom.merchantSelect.innerHTML = '<option value="">All Merchants</option>' +
      state.merchants.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(state.merchantLabel ? state.merchantLabel(p) : p.full_name)}</option>`).join('');

    renderMultiFilterOptions();
    populateCapacityForm();
  }

  function renderMultiFilterOptions() {
    const renderOptions = (items, selectedIds, kind, labelFor) => items.map((item) => {
      const id = String(item.id || '');
      if (!id) return '';
      return `<label class="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50">
        <input type="checkbox" value="${escapeHtml(id)}" data-multi-filter="${kind}" ${selectedIds.includes(id) ? 'checked' : ''} class="rounded border-slate-300 text-slate-900 focus:ring-slate-500" />
        <span class="min-w-0 truncate">${escapeHtml(labelFor(item))}</span>
      </label>`;
    }).join('');
    dom.teamMultiOptions.innerHTML = renderOptions(state.merchants, state.merchantIds, 'teams',
      (merchant) => state.merchantLabel ? state.merchantLabel(merchant) : merchant.full_name || merchant.email);
    dom.buyerMultiOptions.innerHTML = renderOptions(state.customers, state.buyerIds, 'buyers',
      (buyer) => buyer.name || 'Unnamed Buyer');
    dom.unitMultiOptions.innerHTML = renderOptions(state.units, state.unitIds, 'units', unitDisplayLabel);
    dom.teamMultiSummary.textContent = state.merchantIds.length ? `${state.merchantIds.length} selected` : 'All Teams';
    dom.buyerMultiSummary.textContent = state.buyerIds.length ? `${state.buyerIds.length} selected` : 'All Buyers';
    dom.unitMultiSummary.textContent = state.unitIds.length ? `${state.unitIds.length} selected` : 'All Units';
    dom.multiFilterSelectionSummary.textContent = [
      state.merchantIds.length ? `Teams: ${state.merchantIds.length}` : 'All Teams',
      state.buyerIds.length ? `Buyers: ${state.buyerIds.length}` : 'All Buyers',
      state.unitIds.length ? `Units: ${state.unitIds.length}` : 'All Units'
    ].join(' · ');
  }

  function setPlannerUnit(unitId) {
    try {
      if (unitId && !state.units.some((u) => u.id === unitId)) {
        throw new Error('Select a manufacturing unit from the available list.');
      }
      if (unitId && (!window.tenantContext || typeof window.tenantContext.setSelectedUnitId !== 'function')) {
        throw new Error('Manufacturing-unit selection is unavailable. Refresh the application and retry.');
      }
      if (unitId) window.tenantContext.setSelectedUnitId(unitId);
      state.unitId = unitId || '';
      dom.headerUnitSelect.value = state.unitId;
      renderAll();
      updateOfferCapacityPreview();
    } catch (err) {
      dom.headerUnitSelect.value = state.unitId;
      toast(`Unit selection failed: ${err.message}`, false);
    }
  }

  function populateCapacityForm() {
    // Buyer options
    dom.bulkBuyerSelect.innerHTML = '<option value="">Select buyer…</option>' +
      state.customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    dom.capacityBriefingBuyer.innerHTML = '<option value="">All buyers</option>' +
      state.customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    dom.capacityBriefingSeason.innerHTML = '<option value="">All seasons</option>' +
      state.seasons.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');

    const now = new Date();
    const fyYear = Number(dom.bulkYearSelect.value) || currentFyStart();
    populateBulkMonths(fyYear);
    dom.capacityBriefingMonth.innerHTML = allMonthsList()
      .map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(monthLabel(m))}</option>`).join('');
    dom.capacityBriefingMonth.value = state.focusedMonth || currentMonthKey();

    // FY options (Apr–Mar): current FY and the next two FYs.
    const curFyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const fyOptions = plannerFyYears()
      .map((y) => `<option value="${y}">${fyLabel(y)}</option>`).join('');
    dom.bulkYearSelect.innerHTML = fyOptions;
    dom.bulkYearSelect.value = state.fyFilter || curFyStart;
    dom.bulkFySelect.innerHTML = fyOptions;
    dom.bulkFySelect.value = dom.bulkYearSelect.value;
    dom.bulkQfySelect.innerHTML = fyOptions;
    dom.bulkQfySelect.value = dom.bulkYearSelect.value;
    populateBulkMonths(Number(dom.bulkYearSelect.value));

    dom.bulkPeriodType.value = 'month';
    dom.bulkModeSelect.value = 'dept';
    dom.bulkBuyerQty.value = '';
    bulkPeriodChanged();
    renderBulkDeptGrid();
  }

  function populateBulkMonths(year) {
    const months = fyMonths(year);
    dom.bulkMonthSelect.innerHTML = months
      .map((month) => `<option value="${month}">${escapeHtml(monthLabel(month))}</option>`).join('');
    const preferred = state.focusedMonth;
    dom.bulkMonthSelect.value = months.includes(preferred) ? preferred : months.find((month) => !isPastMonth(month)) || months[0];
    if (dom.bulkMonthSelect.value) state.focusedMonth = dom.bulkMonthSelect.value;
  }

  function setOfferFinancialYear(year, refresh) {
    const selected = plannerFyYears().includes(Number(year)) ? Number(year) : currentFyStart();
    dom.bulkYearSelect.value = String(selected);
    dom.bulkFySelect.value = String(selected);
    dom.bulkQfySelect.value = String(selected);
    populateBulkMonths(selected);
    renderBulkDeptGrid();
    syncBuyerQtyInputs();
    if (refresh !== false) updateOfferCapacityPreview();
  }

  function populateBriefingMonths() {
    const selected = dom.capacityBriefingMonth.value || state.focusedMonth || currentMonthKey();
    const months = new Set(allMonthsList());
    months.add(selected);
    dom.capacityBriefingMonth.innerHTML = [...months].sort()
      .map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(monthLabel(m))}</option>`).join('');
    dom.capacityBriefingMonth.value = selected;
  }

  function deptKeyFor(customerId, departmentId) {
    return `${customerId || ''}::${departmentId || ''}`;
  }

  function orderDeptId(order) {
    if (order.deptId) return order.deptId;
    return matchDept(order, order.customerId);
  }

  function matchDept(order, customerId) {
    // Prefer the stored department_id; fall back to matching department text
    if (order.deptId) return order.deptId;
    const text = String(order.deptText || '').trim().toLowerCase();
    if (!text) return '';
    const hit = state.departments.find((d) =>
      d.customer_id === customerId &&
      (String(d.name).toLowerCase() === text || String(d.code).toLowerCase() === text));
    return hit ? hit.id : '';
  }

  function deptDisplayName(customerId, departmentId, fallbackText) {
    if (departmentId) {
      const d = state.departments.find((x) => x.id === departmentId);
      if (d) return d.name;
    }
    return fallbackText || '—';
  }

  function customerName(customerId, fallback) {
    const c = state.customers.find((x) => x.id === customerId);
    return c ? c.name : (fallback || '—');
  }

  function customerIdByName(name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return '';
    const hit = state.customers.find((c) => String(c.name || '').trim().toLowerCase() === n);
    return hit ? hit.id : '';
  }

  // ---------- FILTER HELPERS ----------

  function unitMatches(rowUnitId) {
    if (!state.unitIds.length) return true;
    return state.unitIds.some((unitId) => unitMatchesSelectedUnit(rowUnitId, unitId));
  }

  function unitMatchesSelectedUnit(rowUnitId, selectedUnitId) {
    const selectedUnit = state.orderUnitMap.get(selectedUnitId) || selectedUnitId;
    const rowUnit = state.orderUnitMap.get(String(rowUnitId || '')) || String(rowUnitId || '');
    return !!selectedUnit && !!rowUnit && rowUnit === selectedUnit;
  }

  function orderUnitMatches(order) {
    if (!order.unitId) return true;
    return unitMatches(order.unitId);
  }

  function orderMatchesUnit(order, unitId) {
    if (!order.unitId) return false;
    return unitMatchesSelectedUnit(order.unitId, unitId);
  }

  function merchantFilterActive() {
    return state.merchantIds.length > 0 || !!state.merchantId;
  }

  function merchantAllowedDeptKeys() {
    if (!merchantFilterActive()) return null;
    const ids = state.merchantIds.length ? state.merchantIds : [state.merchantId];
    return ids.reduce((allKeys, id) => {
      const keys = state.teamDeptKeys[id];
      if (keys) keys.forEach((key) => allKeys.add(key));
      return allKeys;
    }, new Set());
  }

  function merchantNames() {
    const ids = state.merchantIds.length ? state.merchantIds : [state.merchantId];
    return ids.map((id) => {
      const profile = state.merchants.find((merchant) => merchant.id === id);
      return profile ? (state.merchantLabel ? state.merchantLabel(profile) : String(profile.full_name || '')) : '';
    }).filter(Boolean);
  }

  function nameMatchesMerchant(buyerName) {
    const bn = String(buyerName || '').trim().toLowerCase();
    if (!bn) return false;
    return merchantNames().some((name) => {
      const mn = name.trim().toLowerCase();
      return mn && (mn === bn || mn.includes(bn) || bn.includes(mn));
    });
  }

  function cardAllowed(card) {
    if (!merchantFilterActive()) return true;
    const keys = merchantAllowedDeptKeys();
    if (keys && keys.size && card.deptKeys.some((k) => keys.has(k))) return true;
    return nameMatchesMerchant(card.buyerName);
  }

  // ---------- AGGREGATION ----------

  function orderDeptKey(o) {
    const cid = o.customerId || `name:${o.buyerName}`;
    const did = o.customerId ? (orderDeptId(o) || `text:${o.deptText}`) : `text:${o.deptText}`;
    return `${cid}::${did}`;
  }

  function orderCustomerKey(o) {
    return o.customerId || `name:${o.buyerName}`;
  }

  function targetDeptKey(t) {
    return deptKeyFor(t.customerId, t.departmentId);
  }

  function buildCards() {
    const cards = new Map(); // key -> card
    const ensure = (key, kind, name, buyerName, deptName) => {
      if (!cards.has(key)) {
        cards.set(key, {
          key, kind, name, buyerName, deptName,
          deptKeys: new Set(), months: {}, monthsAll: {}, targetRows: [], orderRows: [],
          target: 0, booked: 0, inquiry: 0, open: 0
        });
      }
      return cards.get(key);
    };

    const selectedMonths = annualScheduleMonths();
    const rangeStart = selectedMonths[0] || '';
    const rangeEnd = selectedMonths[selectedMonths.length - 1] || '';
    const monthOk = (m) => !rangeStart || (m >= rangeStart && m <= rangeEnd);

    state.targets.forEach((t) => {
      if (!unitMatches(t.unitId) || !targetVisible(t) || !targetRowAllowed(t)) return;
      const tKey = targetDeptKey(t);
      const cKeyAll = state.viewMode === 'buyer' ? t.customerId || `name:` : tKey;
      // FY-wide bucket (ignores monthFilter) for club breakdowns
      const cardAll = ensure(
        cKeyAll, state.viewMode,
        state.viewMode === 'buyer' ? customerName(t.customerId, '') : deptDisplayName(t.customerId, t.departmentId, ''),
        customerName(t.customerId, ''),
        deptDisplayName(t.customerId, t.departmentId, '')
      );
      if (fyOk(t.month)) {
        const bucketAll = (cardAll.monthsAll[t.month] = cardAll.monthsAll[t.month] || { target: 0, booked: 0, inquiry: 0 });
        bucketAll.target += t.qty;
      }
      if (!monthOk(t.month)) return;
      const cKey = cKeyAll;
      const card = ensure(
        cKey,
        state.viewMode,
        state.viewMode === 'buyer' ? customerName(t.customerId, '') : deptDisplayName(t.customerId, t.departmentId, ''),
        customerName(t.customerId, ''),
        deptDisplayName(t.customerId, t.departmentId, '')
      );
      card.deptKeys.add(tKey);
      const bucket = (card.months[t.month] = card.months[t.month] || { target: 0, booked: 0, inquiry: 0 });
      bucket.target += t.qty;
      card.target += t.qty;
      card.targetRows.push(t);
    });

    state.orders.forEach((o) => {
      // Orders are company-level bookings — unit_id references the `units`
      // table, not factory_capacity_master, so no unit filtering here.
      if (!orderRowAllowed(o)) return;
      const oKey = orderDeptKey(o);
      const cKeyAll = state.viewMode === 'buyer' ? orderCustomerKey(o) : oKey;
      const cardAll = ensure(
        cKeyAll,
        state.viewMode,
        state.viewMode === 'buyer'
          ? customerName(o.customerId, o.buyerName)
          : deptDisplayName(o.customerId, matchDept(o, o.customerId) || '', o.deptText),
        customerName(o.customerId, o.buyerName),
        deptDisplayName(o.customerId, matchDept(o, o.customerId) || '', o.deptText)
      );
      if (o.month !== 'undated' && fyOk(o.month)) {
        const bucketAll = (cardAll.monthsAll[o.month] = cardAll.monthsAll[o.month] || { target: 0, booked: 0, inquiry: 0 });
        bucketAll[o.kind] += o.qty;
      }
      const inScope = o.month === 'undated'
        ? !state.fyFilter
        : monthOk(o.month);
      if (!inScope) return;
      const cKey = cKeyAll;
      const card = ensure(
        cKey,
        state.viewMode,
        state.viewMode === 'buyer'
          ? customerName(o.customerId, o.buyerName)
          : deptDisplayName(o.customerId, matchDept(o, o.customerId) || '', o.deptText),
        customerName(o.customerId, o.buyerName),
        deptDisplayName(o.customerId, matchDept(o, o.customerId) || '', o.deptText)
      );
      card.deptKeys.add(oKey);
      if (o.month !== 'undated') {
        const bucket = (card.months[o.month] = card.months[o.month] || { target: 0, booked: 0, inquiry: 0 });
        bucket[o.kind] += o.qty;
      }
      if (o.kind === 'booked') card.booked += o.qty; else card.inquiry += o.qty;
      card.orderRows.push(o);
    });

    // Buyer-wise mode: show every buyer from the Buyer Master, even with 0 activity
    if (state.viewMode === 'buyer') {
      state.customers.forEach((c) => {
        if (c && c.id && !cards.has(c.id)) ensure(c.id, 'buyer', c.name, c.name, '');
      });
    }

    // finalize
    const q = state.search.trim().toLowerCase();
    const list = [];
    cards.forEach((card) => {
      card.open = Math.max(0, card.target - card.booked - card.inquiry);
      // top department share = top dept TARGET qty / buyer TOTAL target qty
      if (state.viewMode === 'buyer' && card.target > 0) {
        const perDept = {};
        card.targetRows.forEach((t) => {
          const dk = targetDeptKey(t);
          perDept[dk] = (perDept[dk] || 0) + t.qty;
        });
        let topDeptKey = '', topQty = 0;
        Object.entries(perDept).forEach(([dk, qty]) => {
          if (qty > topQty) { topQty = qty; topDeptKey = dk; }
        });
        if (topDeptKey) {
          const [cidPart, didPart] = topDeptKey.split('::');
          const cid = cidPart.replace(/^name:/, '');
          const did = didPart || '';
          card.topDeptName = did.startsWith('text:')
            ? did.slice(5)
            : deptDisplayName(cid.startsWith('name:') ? '' : cid, did, '');
          card.topDeptShare = Math.round((topQty / card.target) * 100);
        }
      }
      if (!card.name || card.name === '—') {
        card.name = (card.buyerName && card.buyerName !== '—') ? card.buyerName : 'Unassigned Buyer';
      }
      const hay = `${card.name} ${card.buyerName} ${card.deptName}`.toLowerCase();
      if (q && !hay.includes(q)) return;
      if (!cardAllowed(card)) return;
      // Buyer-wise keeps zero-activity buyers visible; dept-wise stays data-driven
      if (state.viewMode === 'dept' && !card.target && !card.booked && !card.inquiry) return;
      list.push(card);
    });
    list.sort((a, b) => (b.booked + b.target + b.inquiry) - (a.booked + a.target + a.inquiry));
    // Keep every card (even filtered-out ones) so clubs can still resolve members
    state.allCards = [...cards.values()];
    return list;
  }

  function monthTotals(monthKey, opts) {
    const totals = { target: 0, booked: 0, inquiry: 0, open: 0, producedMinutes: 0 };
    const skipFy = opts && opts.skipFy;
    const includePast = opts && opts.includePast;
    const includeArchived = opts && opts.includeArchived;
    const buyerId = opts && opts.buyerId;
    const deptId = opts && opts.deptId;
    if (!skipFy && !fyOk(monthKey)) return totals;
    if (!includePast && !historyMonthFilter() && isPastMonth(monthKey)) return totals;
    state.targets.forEach((t) => {
      if (!unitMatches(t.unitId) || t.month !== monthKey) return;
      if (!includeArchived && !targetVisible(t)) return;
      if (buyerId && t.customerId !== buyerId) return;
      if (deptId && t.departmentId !== deptId) return;
      if (!targetRowAllowed(t)) return;
      totals.target += t.qty;
    });
    state.orders.forEach((o) => {
      if (o.month !== monthKey) return;
      if (buyerId && o.customerId !== buyerId) return;
      if (deptId) {
        const d = state.departments.find((x) => x.id === deptId);
        const oid = o.customerId ? (matchDept(o, o.customerId) || '') : '';
        const dName = d ? String(d.name || '').toLowerCase() : '';
        const dCode = d ? String(d.code || '').toLowerCase() : '';
        const oText = String(o.deptText || '').toLowerCase();
        const match = oid === deptId
          || (dName && oText === dName)
          || (dCode && oText === dCode);
        if (!match) return;
      }
      if (!orderRowAllowed(o)) return;
      totals[o.kind] += o.qty;
      if (o.sam > 0) totals.producedMinutes += o.qty * o.sam;
    });
    totals.open = Math.max(0, totals.target - totals.booked - totals.inquiry);
    return totals;
  }

  function targetRowAllowed(t) {
    if (state.buyerIds.length && !state.buyerIds.includes(t.customerId)) return false;
    if (!merchantFilterActive()) return true;
    const keys = merchantAllowedDeptKeys();
    const dk = deptKeyFor(t.customerId, t.departmentId);
    if (keys && keys.size && keys.has(dk)) return true;
    return nameMatchesMerchant(customerName(t.customerId, ''));
  }

  function orderRowAllowed(o) {
    if (o.unitId && !orderUnitMatches(o)) return false;
    if (state.buyerIds.length && !state.buyerIds.includes(o.customerId)) return false;
    if (!merchantFilterActive()) return true;
    const keys = merchantAllowedDeptKeys();
    const cid = o.customerId || `name:${o.buyerName}`;
    const did = o.customerId ? (orderDeptId(o) || `text:${o.deptText}`) : `text:${o.deptText}`;
    if (keys && keys.size && keys.has(`${cid}::${did}`)) return true;
    return nameMatchesMerchant(o.buyerName || customerName(o.customerId, ''));
  }

  function allMonthsList() {
    const set = new Set();
    state.targets.forEach((t) => { if (t.month && unitMatches(t.unitId)) set.add(t.month); });
    state.orders.forEach((o) => { if (o.month !== 'undated' && orderUnitMatches(o)) set.add(o.month); });
    // ensure the 12 entry months exist so empty future months still render
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return [...set].sort();
  }

  // ---------- RENDER ----------

  // ---------- CAPACITY COVERAGE & EXCEPTIONS ----------

  function fv(rec, fields, fallback) {
    for (const f of fields) {
      if (rec && rec[f] !== undefined && rec[f] !== null && rec[f] !== '') return rec[f];
    }
    return fallback === undefined ? '' : fallback;
  }
  function nv(rec, fields) {
    const v = Number(fv(rec, fields, NaN));
    return Number.isFinite(v) ? v : null;
  }

  function factoryMonthMinutes(unitId) {
    const unit = state.units.find((u) => u.id === (unitId || state.unitId));
    const h = Number(unit && unit.hours_per_day || 0);
    const d = Number(unit && unit.days_per_month || 0);
    const lines = Number(unit && (unit.lines || unit.machines) || 0);
    return h > 0 && d > 0 && lines > 0 ? h * 60 * lines * d : 0;
  }

  function efficiencyRatio(unitId) {
    const unit = state.units.find((u) => u.id === (unitId || state.unitId));
    const percent = Number(unit && unit.avg_efficiency || 0);
    return percent > 0 && percent <= 100 ? percent / 100 : 0;
  }

  function orderGroupMatches(order, customerId, departmentId) {
    if (order.customerId !== customerId) return false;
    return !departmentId || orderDeptId(order) === departmentId;
  }

  function weightedSam(orders) {
    const rows = orders.filter((o) => o.sam > 0 && o.qty > 0);
    const qty = rows.reduce((sum, o) => sum + o.qty, 0);
    return qty ? rows.reduce((sum, o) => sum + o.sam * o.qty, 0) / qty : 0;
  }

  function buyerSam(customerId, departmentId, month, seasonId) {
    const buyerOrders = state.orders.filter((o) =>
      orderUnitMatches(o) && o.customerId === customerId &&
      (!seasonId || o.seasonId === seasonId) &&
      (!departmentId || orderDeptId(o) === departmentId));
    const monthSam = weightedSam(buyerOrders.filter((o) => o.month === month));
    return monthSam || weightedSam(buyerOrders);
  }

  function buyerSamForUnit(customerId, departmentId, month, unitId) {
    const orders = state.orders.filter((order) =>
      order.customerId === customerId &&
      (!departmentId || orderDeptId(order) === departmentId) &&
      (unitId ? (!order.unitId || orderMatchesUnit(order, unitId)) : true));
    return weightedSam(orders.filter((order) => order.month === month)) || weightedSam(orders);
  }

  function targetGroupOpenQty(targets, customerId, departmentId, month, orders, unitId) {
    const targetQty = targets
      .filter((t) => t.unitId === unitId && t.customerId === customerId &&
        t.month === month && t.departmentId === (departmentId || '') && targetVisible(t))
      .reduce((sum, t) => sum + t.qty, 0);
    const committedQty = orders
      .filter((o) => orderGroupMatches(o, customerId, departmentId))
      .reduce((sum, o) => sum + o.qty, 0);
    return { targetQty, committedQty, openQty: Math.max(0, targetQty - committedQty) };
  }

  function capacityForTarget({ unitId = state.unitId, customerId, departmentId, month, qty, sam, targets }) {
    const capacityMinutes = factoryMonthMinutes(unitId);
    const efficiency = efficiencyRatio(unitId);
    if (!unitId) throw new Error('Select one manufacturing unit before continuing.');
    if (!capacityMinutes) throw new Error('Selected unit capacity is incomplete. Check lines, hours per day, and days per month.');
    if (!efficiency) throw new Error('Selected unit efficiency must be greater than 0% and no more than 100%.');

    const monthOrders = state.orders.filter((o) => o.month === month && (orderMatchesUnit(o, unitId) || !o.unitId));
    const missingSamOrders = monthOrders.filter((o) => o.qty > 0 && !(o.sam > 0));
    if (missingSamOrders.length) {
      throw new Error(`Capacity cannot be verified: ${missingSamOrders.length} Style Order(s) for ${monthLabel(month)} have no SAM.`);
    }
    const committedMinutes = monthOrders.reduce((sum, o) => sum + (o.qty * o.sam / efficiency), 0);
    const groupOrders = monthOrders.filter((o) => orderGroupMatches(o, customerId, departmentId));
    const resolvedSam = Number(sam) > 0 ? Number(sam) : buyerSamForUnit(customerId, departmentId, month, unitId);
    if (!(resolvedSam > 0)) throw new Error('Enter a Planning SAM or add a Style Order with SAM before saving this offer.');

    const currentGroup = targetGroupOpenQty(targets, customerId, departmentId, month, monthOrders, unitId);
    let otherOpenMinutes = 0;
    const groups = new Map();
    targets.filter((t) => t.unitId === unitId && t.month === month && targetVisible(t))
      .forEach((t) => {
        const key = `${t.customerId}::${t.departmentId || ''}`;
        if (key === `${customerId}::${departmentId || ''}`) return;
        const group = groups.get(key) || { customerId: t.customerId, departmentId: t.departmentId || '', targetQty: 0 };
        group.targetQty += t.qty;
        groups.set(key, group);
      });
    groups.forEach((group) => {
      const open = targetGroupOpenQty(
        [{ unitId, customerId: group.customerId, departmentId: group.departmentId, month, qty: group.targetQty }],
        group.customerId, group.departmentId, month, monthOrders, unitId
      ).openQty;
      if (!open) return;
      const groupSam = buyerSamForUnit(group.customerId, group.departmentId, month, unitId);
      if (!(groupSam > 0)) {
        throw new Error(`Capacity cannot be verified: an existing open offer for ${customerName(group.customerId, '')} has no Style Order SAM.`);
      }
      otherOpenMinutes += open * groupSam / efficiency;
    });

    const availableMinutes = capacityMinutes - committedMinutes - otherOpenMinutes;
    const proposedOpenQty = Math.max(0, Number(qty || 0) - currentGroup.committedQty);
    const proposedMinutes = proposedOpenQty * resolvedSam / efficiency;
    const existingMinutes = currentGroup.openQty * resolvedSam / efficiency;
    return {
      capacityMinutes,
      committedMinutes,
      otherOpenMinutes,
      availableMinutes,
      proposedMinutes,
      existingMinutes,
      exceeds: proposedMinutes > availableMinutes && proposedMinutes > existingMinutes,
      overBy: Math.max(0, proposedMinutes - availableMinutes),
      sam: resolvedSam,
      efficiency
    };
  }

  function briefingContext() {
    const month = dom.capacityBriefingMonth.value || state.focusedMonth || currentMonthKey();
    const seasonId = dom.capacityBriefingSeason.value || '';
    const buyerId = dom.capacityBriefingBuyer.value || '';
    const unit = state.units.find((u) => u.id === state.unitId);
    const efficiency = efficiencyRatio();
    const capacityMinutes = factoryMonthMinutes();
    const orders = state.orders.filter((o) => orderUnitMatches(o) && o.month === month &&
      (!seasonId || o.seasonId === seasonId) && (!buyerId || o.customerId === buyerId));
    const targets = state.targets.filter((t) => unitMatches(t.unitId) && t.month === month &&
      (!buyerId || t.customerId === buyerId) && targetVisible(t));
    const targetQty = targets.reduce((sum, t) => sum + t.qty, 0);
    const booked = orders.filter((o) => o.kind === 'booked').reduce((sum, o) => sum + o.qty, 0);
    const inquiry = orders.filter((o) => o.kind === 'inquiry').reduce((sum, o) => sum + o.qty, 0);
    const openQty = Math.max(0, targetQty - booked - inquiry);
    const sam = buyerId ? buyerSam(buyerId, '', month, seasonId) : weightedSam(orders);
    const missingSam = orders.some((o) => o.qty > 0 && !(o.sam > 0));
    const committedMinutes = orders.reduce((sum, o) => sum + (o.sam > 0 && efficiency ? o.qty * o.sam / efficiency : 0), 0);
    const freeMinutes = Math.max(0, capacityMinutes - committedMinutes);
    let buyerOpenMinutes = 0;
    let quotaSamMissing = false;
    const buyerIds = buyerId ? [buyerId] : [...new Set(targets.map((t) => t.customerId))];
    buyerIds.forEach((cid) => {
      const buyerTarget = targets.filter((t) => t.customerId === cid).reduce((sum, t) => sum + t.qty, 0);
      const buyerCommit = orders.filter((o) => o.customerId === cid).reduce((sum, o) => sum + o.qty, 0);
      const buyerOpen = Math.max(0, buyerTarget - buyerCommit);
      if (!buyerOpen) return;
      const quotaSam = buyerSam(cid, '', month, seasonId);
      if (!(quotaSam > 0) || !efficiency) quotaSamMissing = true;
      else buyerOpenMinutes += buyerOpen * quotaSam / efficiency;
    });
    if (quotaSamMissing || !efficiency) buyerOpenMinutes = null;
    const recommendationMinutes = buyerOpenMinutes === null ? freeMinutes : Math.min(freeMinutes, buyerOpenMinutes);
    const recommendedPcs = sam > 0 && efficiency && !missingSam
      ? Math.floor(recommendationMinutes * efficiency / sam)
      : null;
    return {
      month, seasonId, buyerId, unit, efficiency, capacityMinutes, committedMinutes,
      freeMinutes, targetQty, booked, inquiry, openQty, sam, buyerOpenMinutes,
      recommendedPcs, missingSam, quotaSamMissing
    };
  }

  function renderCapacityBriefing(open) {
    if (open) {
      dom.capacityInfoModal.classList.remove('hidden');
      dom.capacityInfoModal.classList.add('flex');
    }
    const data = briefingContext();
    const season = state.seasons.find((s) => s.id === data.seasonId);
    const buyer = state.customers.find((c) => c.id === data.buyerId);
    if (!data.unit) {
      dom.capacityBriefingContent.innerHTML = '<p class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Select one manufacturing unit before continuing.</p>';
      return;
    }
    const minText = (value) => value === null ? '—' : `${fmtNum(Math.round(value))} min`;
    const cards = [
      ['Factory capacity', minText(data.capacityMinutes)],
      ['Committed · Booked', `${fmtNum(data.booked)} pcs`],
      ['Committed · Inquiry', `${fmtNum(data.inquiry)} pcs`],
      ['Factory free capacity', minText(data.freeMinutes)],
      ['Buyer open quota', data.buyerOpenMinutes === null ? 'SAM required' : minText(data.buyerOpenMinutes)],
      ['Recommended max order', data.recommendedPcs === null ? 'SAM required' : `${fmtNum(data.recommendedPcs)} pcs`]
    ];
    const notice = data.missingSam
      ? '<p class="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">One or more selected Style Orders have no SAM; the recommendation is withheld.</p>'
      : '';
    dom.capacityBriefingContent.innerHTML = `
      <div class="mb-3 text-xs text-slate-500">${escapeHtml(data.unit.unit_code || data.unit.unit_name || 'Selected unit')} · ${escapeHtml(monthLabel(data.month))}${season ? ` · ${escapeHtml(season.name)}` : ''}${buyer ? ` · ${escapeHtml(buyer.name)}` : ''}</div>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">${cards.map(([label, value]) => `
        <div class="rounded-lg border border-line bg-white p-3">
          <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">${escapeHtml(label)}</div>
          <div class="mt-1 text-sm font-bold tabular-nums text-slate-900">${escapeHtml(value)}</div>
        </div>`).join('')}</div>
      <p class="mt-3 text-[11px] text-slate-500">Recommended pcs = min(factory free minutes, buyer open quota minutes) × efficiency ÷ SAM. Efficiency: ${data.efficiency ? `${fmtNum(data.efficiency * 100)}%` : 'unavailable'}${data.sam ? ` · Planning SAM: ${data.sam.toFixed(2)}` : ''}.</p>
      ${notice}`;
  }

  function updatePlanningSam() {
    const buyerId = dom.bulkBuyerSelect.value;
    const month = bulkPeriodMonths()[0] || dom.bulkMonthSelect.value || state.focusedMonth;
    const sam = buyerId ? formBuyerSam(buyerId, '', month, formSelectedUnitId()) : 0;
    dom.capacityPlanningSam.value = sam ? sam.toFixed(2) : '';
    updateOfferCapacityPreview();
  }

  function formSelectedUnitId() {
    const value = dom.unitSelect.value;
    return value && value !== COMPANY_POOL_VALUE ? value : '';
  }

  function formBuyerSam(customerId, departmentId, month, unitId) {
    const orders = state.orders.filter((order) =>
      order.customerId === customerId &&
      (!departmentId || orderDeptId(order) === departmentId) &&
      (unitId ? (!order.unitId || orderMatchesUnit(order, unitId)) : true));
    return weightedSam(orders.filter((order) => order.month === month)) || weightedSam(orders);
  }

  function collectBulkJobs() {
    const months = bulkPeriodMonths();
    const multiSlot = dom.bulkPeriodType.value !== 'month';
    const jobs = [];
    const readQty = (raw) => raw.trim() === '' ? null : Math.max(0, parseInt(raw, 10) || 0);
    if (dom.bulkModeSelect.value === 'buyer') {
      if (multiSlot) {
        dom.bulkBuyerMonthGrid.querySelectorAll('.bulk-buyer-month-qty').forEach((input) => {
          const qty = readQty(input.value);
          if (qty !== null) jobs.push({ departmentId: '', month: input.dataset.month, qty });
        });
      } else {
        const qty = Math.max(0, parseInt(dom.bulkBuyerQty.value, 10) || 0);
        if (qty > 0) months.forEach((month) => jobs.push({ departmentId: '', month, qty }));
      }
    } else if (multiSlot) {
      dom.bulkDeptGrid.querySelectorAll('.bulk-dept-month-qty').forEach((input) => {
        const qty = readQty(input.value);
        if (qty !== null) jobs.push({ departmentId: input.dataset.deptId, month: input.dataset.month, qty });
      });
    } else {
      dom.bulkDeptGrid.querySelectorAll('.bulk-dept-qty').forEach((input) => {
        const qty = readQty(input.value);
        if (qty !== null) months.forEach((month) => jobs.push({ departmentId: input.dataset.deptId, month, qty }));
      });
    }
    return jobs;
  }

  function capacitySnapshot(month, sam, buyerId, replaceDepartments, selectedUnitId) {
    const units = selectedUnitId
      ? state.units.filter((unit) => unit.id === selectedUnitId)
      : state.units;
    const allPool = !selectedUnitId;
    const unitRows = units.map((unit) => {
      const capacityMinutes = factoryMonthMinutes(unit.id);
      const efficiency = efficiencyRatio(unit.id);
      const orders = state.orders.filter((order) => order.month === month &&
        (order.unitId ? orderMatchesUnit(order, unit.id) : !allPool));
      const missingOrderSam = orders.some((order) => order.qty > 0 && !(order.sam > 0));
      const committedMinutes = orders.reduce((sum, order) =>
        sum + (order.sam > 0 && efficiency > 0 ? order.qty * order.sam / efficiency : 0), 0);
      const bookedQty = orders.filter((order) => order.kind === 'booked').reduce((sum, order) => sum + order.qty, 0);
      const inquiryQty = orders.filter((order) => order.kind === 'inquiry').reduce((sum, order) => sum + order.qty, 0);
      const buyerOrders = buyerId ? orders.filter((order) =>
        order.customerId === buyerId &&
        (!replaceDepartments.length || replaceDepartments.includes('') ||
          replaceDepartments.includes(orderDeptId(order) || ''))) : [];
      const buyerCommittedQty = buyerOrders.reduce((sum, order) => sum + order.qty, 0);
      const currentTargets = buyerId ? state.targets.filter((target) =>
        target.unitId === unit.id && target.customerId === buyerId && target.month === month &&
        targetVisible(target) && replaceDepartments.includes(target.departmentId || '')) : [];
      const currentTargetQty = currentTargets.reduce((sum, target) => sum + target.qty, 0);
      const otherGroups = new Map();
      state.targets.filter((target) =>
        target.unitId === unit.id && target.month === month && targetVisible(target) &&
        !(target.customerId === buyerId && replaceDepartments.includes(target.departmentId || '')))
        .forEach((target) => {
          const key = `${target.customerId}::${target.departmentId || ''}`;
          const group = otherGroups.get(key) || {
            customerId: target.customerId, departmentId: target.departmentId || '', targetQty: 0
          };
          group.targetQty += target.qty;
          otherGroups.set(key, group);
        });
      let reservedOpenMinutes = 0;
      let missingReservationSam = false;
      otherGroups.forEach((group) => {
        const groupOrders = orders.filter((order) =>
          order.customerId === group.customerId && (orderDeptId(order) || '') === group.departmentId);
        const committedQty = groupOrders.reduce((sum, order) => sum + order.qty, 0);
        const openQty = Math.max(0, group.targetQty - committedQty);
        if (!openQty) return;
        const groupSam = formBuyerSam(group.customerId, group.departmentId, month, unit.id);
        if (!(groupSam > 0) || !efficiency) {
          missingReservationSam = true;
          return;
        }
        reservedOpenMinutes += openQty * groupSam / efficiency;
      });
      return {
        unitId: unit.id,
        unitName: unitDisplayLabel(unit),
        capacityMinutes,
        efficiency,
        committedMinutes,
        reservedOpenMinutes,
        bookedQty,
        inquiryQty,
        buyerCommittedQty,
        currentTargetQty,
        missingOrderSam,
        missingReservationSam,
        freeMinutes: capacityMinutes - committedMinutes - reservedOpenMinutes
      };
    });

    const totalCapacityMinutes = unitRows.reduce((sum, row) => sum + row.capacityMinutes, 0);
    const weightedEfficiency = totalCapacityMinutes
      ? unitRows.reduce((sum, row) => sum + row.capacityMinutes * row.efficiency, 0) / totalCapacityMinutes
      : 0;
    const unassignedOrders = allPool
      ? state.orders.filter((order) => order.month === month && !order.unitId)
      : [];
    const unassignedMissingSam = unassignedOrders.some((order) => order.qty > 0 && !(order.sam > 0));
    const unassignedMinutes = unassignedOrders.reduce((sum, order) =>
      sum + (order.sam > 0 && weightedEfficiency > 0 ? order.qty * order.sam / weightedEfficiency : 0), 0);
    const unassignedBookedQty = unassignedOrders.filter((order) => order.kind === 'booked')
      .reduce((sum, order) => sum + order.qty, 0);
    const unassignedInquiryQty = unassignedOrders.filter((order) => order.kind === 'inquiry')
      .reduce((sum, order) => sum + order.qty, 0);
    const unitlessBuyerQty = buyerId ? unassignedOrders.filter((order) =>
      order.customerId === buyerId && (!replaceDepartments.length || replaceDepartments.includes('') ||
        replaceDepartments.includes(orderDeptId(order) || '')))
      .reduce((sum, order) => sum + order.qty, 0) : 0;
    const unitlessShareTotal = unitRows.reduce((sum, row) => sum + row.capacityMinutes, 0);
    unitRows.forEach((row) => {
      const share = unitlessShareTotal ? row.capacityMinutes / unitlessShareTotal : 0;
      row.sharedMinutes = allPool ? unassignedMinutes * share : 0;
      row.usedMinutes = row.committedMinutes + row.reservedOpenMinutes + row.sharedMinutes;
      row.freeMinutes -= row.sharedMinutes;
      row.freePcs = sam > 0 && row.efficiency > 0
        ? Math.max(0, Math.floor(row.freeMinutes * row.efficiency / sam)) : 0;
      row.capabilityPcs = sam > 0 && row.efficiency > 0
        ? Math.floor(row.capacityMinutes * row.efficiency / sam) : 0;
      row.buyerCommittedQty += allPool ? Math.floor(unitlessBuyerQty * share) : 0;
    });
    if (allPool && unitRows.length && unitlessBuyerQty > 0) {
      const wholeShares = unitRows.map((row) => {
        const share = unitlessShareTotal ? unitlessBuyerQty * row.capacityMinutes / unitlessShareTotal : 0;
        const whole = Math.floor(share);
        row.buyerCommittedQty += whole;
        return { row, fraction: share - whole, whole };
      });
      let remainder = unitlessBuyerQty - wholeShares.reduce((sum, item) => sum + item.whole, 0);
      wholeShares.sort((a, b) => b.fraction - a.fraction);
      for (const item of wholeShares) {
        if (remainder <= 0) break;
        item.row.buyerCommittedQty++;
        remainder--;
      }
    }
    const committedMinutes = unitRows.reduce((sum, row) => sum + row.committedMinutes, 0) + (allPool ? unassignedMinutes : 0);
    const reservedOpenMinutes = unitRows.reduce((sum, row) => sum + row.reservedOpenMinutes, 0);
    const freeMinutes = unitRows.reduce((sum, row) => sum + row.freeMinutes, 0);
    const bookedQty = unitRows.reduce((sum, row) => sum + row.bookedQty, 0) + unassignedBookedQty;
    const inquiryQty = unitRows.reduce((sum, row) => sum + row.inquiryQty, 0) + unassignedInquiryQty;
    const capabilityPcs = unitRows.reduce((sum, row) => sum + row.capabilityPcs, 0);
    const freePcs = unitRows.reduce((sum, row) => sum + row.freePcs, 0);
    const buyerCommittedQty = unitRows.reduce((sum, row) => sum + row.buyerCommittedQty, 0);
    return {
      units: unitRows, allPool, totalCapacityMinutes, weightedEfficiency, committedMinutes,
      reservedOpenMinutes, freeMinutes, bookedQty, inquiryQty, capabilityPcs, freePcs,
      buyerCommittedQty, missingOrderSam: unitRows.some((row) => row.missingOrderSam) || unassignedMissingSam,
      missingReservationSam: unitRows.some((row) => row.missingReservationSam),
      sam
    };
  }

  function distributeOfferQuantity(quantity, unitRows, useOverride) {
    const allocations = new Map(unitRows.map((row) => [row.unitId, 0]));
    let remaining = Math.max(0, Math.floor(quantity));
    const candidates = unitRows.map((row) => ({
      row,
      weight: useOverride ? Math.max(1, row.capabilityPcs) : row.freePcs,
      capacity: useOverride ? Infinity : row.freePcs
    })).filter((item) => item.weight > 0);
    while (remaining > 0 && candidates.length) {
      const totalWeight = candidates.reduce((sum, item) => sum + item.weight, 0);
      const before = remaining;
      const shares = candidates.map((item) => {
        const exact = before * item.weight / totalWeight;
        return { ...item, exact, whole: Math.min(item.capacity - allocations.get(item.row.unitId), Math.floor(exact)) };
      });
      shares.forEach((item) => {
        if (item.whole > 0) {
          allocations.set(item.row.unitId, allocations.get(item.row.unitId) + item.whole);
          remaining -= item.whole;
        }
      });
      const remainders = shares.sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)));
      for (const item of remainders) {
        if (!remaining) break;
        const current = allocations.get(item.row.unitId);
        if (current < item.capacity) {
          allocations.set(item.row.unitId, current + 1);
          remaining--;
        }
      }
      const eligible = candidates.filter((item) => allocations.get(item.row.unitId) < item.capacity);
      candidates.length = 0;
      candidates.push(...eligible);
      if (before === remaining && !candidates.length) break;
    }
    return { allocations, unallocated: remaining };
  }

  function planPoolAllocation({ month, qty, sam, customerId, departmentId, allowOverride, overrideReason }) {
    if (!(Number(sam) > 0)) throw new Error(`Enter Planning SAM before saving the company-pool offer for ${monthLabel(month)}.`);
    const replaceDepartments = [departmentId || ''];
    const snapshot = capacitySnapshot(month, sam, customerId, replaceDepartments, '');
    if (!snapshot.units.length) throw new Error('No active manufacturing units are available for the company pool.');
    if (!snapshot.units.every((row) => row.capacityMinutes > 0 && row.efficiency > 0)) {
      throw new Error(`Capacity data is incomplete for one or more units in ${monthLabel(month)}.`);
    }
    if (snapshot.missingOrderSam) throw new Error(`Capacity cannot be verified: one or more Style Orders for ${monthLabel(month)} have no SAM.`);
    if (snapshot.missingReservationSam) throw new Error(`Capacity cannot be verified: an existing open offer for ${monthLabel(month)} has no Style Order SAM.`);
    const newOpenQty = Math.max(0, qty - snapshot.buyerCommittedQty);
    const availablePcs = snapshot.units.reduce((sum, row) => sum + row.freePcs, 0);
    const exceeds = newOpenQty > availablePcs;
    if (exceeds && !allowOverride) {
      throw new Error(`Company-pool offer for ${monthLabel(month)} exceeds available capacity by ${fmtNum(newOpenQty - availablePcs)} pcs. Enable Allow Capacity Override and select a reason to continue.`);
    }
    if (exceeds && !overrideReason) throw new Error('Select an override reason before saving.');
    const distributed = distributeOfferQuantity(newOpenQty, snapshot.units, exceeds);
    const rows = snapshot.units.map((row) => ({
      unitId: row.unitId,
      qty: row.buyerCommittedQty + (distributed.allocations.get(row.unitId) || 0)
    }));
    return { rows, snapshot, exceeds, unallocated: distributed.unallocated };
  }

  function updateOfferCapacityPreview() {
    const buyerId = dom.bulkBuyerSelect.value;
    const selectedUnitId = formSelectedUnitId();
    const sam = Number(dom.capacityPlanningSam.value) || 0;
    const jobs = collectBulkJobs();
    const months = bulkPeriodMonths();
    const quantities = new Map(months.map((month) => [month, 0]));
    jobs.forEach((job) => quantities.set(job.month, (quantities.get(job.month) || 0) + job.qty));
    const replaceByMonth = new Map();
    jobs.forEach((job) => {
      if (!replaceByMonth.has(job.month)) replaceByMonth.set(job.month, new Set());
      replaceByMonth.get(job.month).add(job.departmentId || '');
    });
    if (!state.units.length) {
      dom.offerCapacityPreview.textContent = 'No active manufacturing units are available for capacity planning.';
      return;
    }
    if (!months.length) {
      dom.offerCapacityPreview.textContent = 'Select a financial year and period to view capability.';
      return;
    }
    if (!sam) {
      dom.offerCapacityPreview.innerHTML = '<p class="text-amber-700">Enter Planning SAM to calculate equivalent piece capacity. Available minutes are still shown below.</p>';
    }
    const monthRows = months.map((month) => {
      const replaceDepartments = [...(replaceByMonth.get(month) || [])];
      const snapshot = capacitySnapshot(month, sam, buyerId, replaceDepartments, selectedUnitId);
      const requestedQty = quantities.get(month) || 0;
      const requiredQty = Math.max(0, requestedQty - snapshot.buyerCommittedQty);
      const exceeds = sam > 0 && requiredQty > snapshot.freePcs;
      const planned = sam
        ? distributeOfferQuantity(requiredQty, snapshot.units, exceeds)
        : { allocations: new Map(), unallocated: requiredQty };
      const entryMinutes = sam ? snapshot.units.reduce((sum, row) =>
        sum + (planned.allocations.get(row.unitId) || 0) * sam / row.efficiency, 0) : 0;
      const postBalance = snapshot.freeMinutes - entryMinutes;
      return { month, snapshot, requestedQty, requiredQty, entryMinutes, postBalance, exceeds, allocations: planned.allocations };
    });
    const sum = (field) => monthRows.reduce((total, row) => total + row.snapshot[field], 0);
    const sumEntry = monthRows.reduce((total, row) => total + row.entryMinutes, 0);
    const sumRequested = monthRows.reduce((total, row) => total + row.requestedQty, 0);
    const totalFreePcs = monthRows.reduce((total, row) => total + row.snapshot.freePcs, 0);
    const totalCapabilityPcs = monthRows.reduce((total, row) => total + row.snapshot.capabilityPcs, 0);
    const overallPostPcs = sam ? monthRows.reduce((total, monthRow) =>
      total + monthRow.snapshot.units.reduce((unitTotal, unit) => {
        const entryQty = monthRow.allocations.get(unit.unitId) || 0;
        const balance = unit.freeMinutes - (unit.efficiency > 0 ? entryQty * sam / unit.efficiency : 0);
        return unitTotal + (unit.efficiency > 0 ? Math.floor(Math.max(0, balance) * unit.efficiency / sam) : 0);
      }, 0), 0) : null;
    const metric = (minutes, pcs) => `${fmtNum(Math.round(minutes))} min · ${sam ? `${fmtNum(pcs)} pcs` : 'Enter SAM for pcs'}`;
    const monthlyRows = monthRows.map((row) => {
      const snap = row.snapshot;
      const usedPcs = sam
        ? Math.max(0, snap.bookedQty + snap.inquiryQty + Math.ceil(snap.reservedOpenMinutes * snap.weightedEfficiency / sam))
        : snap.bookedQty + snap.inquiryQty;
      const usedMinutes = snap.totalCapacityMinutes - snap.freeMinutes;
      const postPcs = sam ? Math.floor(Math.max(0, row.postBalance) * snap.weightedEfficiency / sam) : null;
      const alert = row.exceeds || snap.missingOrderSam || snap.missingReservationSam;
      row.usedMinutes = usedMinutes;
      row.usedPcs = usedPcs;
      return `<tr class="${alert ? 'bg-rose-50' : ''}">
        <td class="whitespace-nowrap px-3 py-2.5 font-medium">${escapeHtml(monthLabel(row.month))}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${metric(snap.totalCapacityMinutes, snap.capabilityPcs)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${metric(usedMinutes, usedPcs)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${metric(snap.freeMinutes, snap.freePcs)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${row.postBalance < 0 ? 'font-semibold text-red-700' : ''}">${metric(row.postBalance, postPcs)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${metric(row.entryMinutes, row.requestedQty)}</td>
      </tr>`;
    }).join('');
    const overallPostBalance = monthRows.reduce((total, row) => total + row.postBalance, 0);
    const overall = `<tr class="border-t border-line bg-slate-50 font-semibold">
      <td class="whitespace-nowrap px-2 py-2">Period Total</td>
      <td class="px-2 py-2">${metric(sum('totalCapacityMinutes'), totalCapabilityPcs)}</td>
      <td class="px-2 py-2">${metric(sum('totalCapacityMinutes') - sum('freeMinutes'), monthRows.reduce((total, row) => total + row.usedPcs, 0))}</td>
      <td class="px-2 py-2">${metric(sum('freeMinutes'), totalFreePcs)}</td>
      <td class="px-2 py-2 ${overallPostBalance < 0 ? 'text-red-700' : ''}">${metric(overallPostBalance, overallPostPcs)}</td>
      <td class="px-2 py-2">${metric(sumEntry, sumRequested)}</td>
    </tr>`;
    const warnings = monthRows.some((row) => row.exceeds)
      ? '<p class="mt-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-medium text-rose-700">Entered quantity is above available capacity. Saving is blocked unless Allow Capacity Override is enabled with a reason.</p>'
      : monthRows.some((row) => row.snapshot.missingOrderSam || row.snapshot.missingReservationSam)
        ? '<p class="mt-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">Capacity cannot be verified until all existing orders and open offers have a Planning SAM.</p>'
        : '';
    dom.offerCapacityPreview.innerHTML = `
      ${sam ? '' : '<p class="mb-2 text-[11px] text-amber-700">Enter Planning SAM to calculate equivalent piece capacity.</p>'}
      <div class="max-h-56 overflow-auto rounded-lg border border-line">
        <table class="w-full min-w-[900px] text-left text-[11px]">
          <thead class="sticky top-0 z-10 bg-white text-[10px] uppercase tracking-wide text-slate-500"><tr>
            <th class="whitespace-nowrap px-3 py-2.5">Month</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Total Capability</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Booked / Utilized</th>
            <th class="whitespace-nowrap px-3 py-2.5 text-right">Available / Free</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Post-Entry Balance</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Entry</th>
          </tr></thead>
          <tbody>${monthlyRows}${overall}</tbody>
        </table>
      </div>${warnings}`;
    renderOfferUnitBreakup(monthRows, sam);
  }

  function renderOfferUnitBreakup(monthRows, sam) {
    if (!dom.showUnitBreakup.checked) return;
    const rows = monthRows.flatMap((monthRow) => monthRow.snapshot.units.map((unit) => {
      const entryQty = monthRow.allocations.get(unit.unitId) || 0;
      const entryMinutes = sam && unit.efficiency ? entryQty * sam / unit.efficiency : 0;
      const postBalance = unit.freeMinutes - entryMinutes;
      const pcs = (minutes) => sam && unit.efficiency
        ? `${fmtNum(Math.floor(Math.max(0, minutes) * unit.efficiency / sam))} pcs` : 'SAM required';
      return `<tr class="${postBalance < 0 ? 'bg-rose-50' : ''}">
        <td class="whitespace-nowrap px-3 py-2.5 font-medium">${escapeHtml(monthLabel(monthRow.month))}</td>
        <td class="whitespace-nowrap px-3 py-2.5">${escapeHtml(unit.unitName)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${fmtNum(Math.round(unit.capacityMinutes))} min · ${pcs(unit.capacityMinutes)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${fmtNum(Math.round(unit.usedMinutes))} min · ${pcs(unit.usedMinutes)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">${fmtNum(Math.round(unit.freeMinutes))} min · ${pcs(unit.freeMinutes)}</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${postBalance < 0 ? 'text-red-700' : ''}">${fmtNum(Math.round(postBalance))} min</td>
        <td class="whitespace-nowrap px-3 py-2.5 text-right"><button type="button" data-use-unit="${escapeHtml(unit.unitId)}" class="rounded border border-line bg-white px-2.5 py-1.5 text-[10px] font-medium hover:bg-slate-50">Use this unit</button></td>
      </tr>`;
    })).join('');
    dom.offerUnitBreakupContent.innerHTML = `
      <div class="mb-2 text-[11px] font-semibold text-slate-700">Unit-wise capability and remaining capacity by month</div>
      <div class="max-h-56 overflow-auto rounded-lg border border-line"><table class="w-full min-w-[900px] text-left text-[11px]">
        <thead class="sticky top-0 z-10 bg-white text-[10px] uppercase tracking-wide text-slate-500"><tr>
          <th class="whitespace-nowrap px-3 py-2.5">Month</th><th class="whitespace-nowrap px-3 py-2.5">Unit</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Capability</th>
          <th class="whitespace-nowrap px-3 py-2.5 text-right">Booked / Utilized</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Available / Free</th><th class="whitespace-nowrap px-3 py-2.5 text-right">Post-Entry</th><th class="px-3 py-2.5"></th>
        </tr></thead><tbody>${rows || '<tr><td colspan="7" class="px-3 py-3 text-center text-slate-500">No unit capacity rows available.</td></tr>'}</tbody>
      </table></div>`;
  }

  function allocatedMinutesByMonth() {
    // returns Map month -> { qty, minutes, missingSam }
    const out = new Map();
    const orderById = new Map(state.orders.map((o) => [String(o.id), o]));
    const bookedSoFar = new Map();
    const efficiency = efficiencyRatio();
    (state.allocations || []).forEach((a) => {
      if (String(fv(a, ['status'], 'allocated')).toLowerCase() !== 'allocated') return;
      const oid = String(fv(a, ['style_order_id', 'styleOrderId', 'order_id', 'orderId'], ''));
      const order = orderById.get(oid);
      if (!order || order.kind !== 'booked' || !orderRowAllowed(order)) return;
      const qty = nv(a, ['allocated_quantity', 'allocation_quantity', 'order_quantity', 'quantity']) || 0;
      if (qty <= 0) return;
      const soFar = bookedSoFar.get(oid) || 0;
      const capped = Math.min(qty, Math.max(0, order.qty - soFar));
      bookedSoFar.set(oid, soFar + capped);
      if (capped <= 0) return;
      if (!out.has(order.month)) out.set(order.month, { qty: 0, minutes: 0, missingSam: false });
      const row = out.get(order.month);
      row.qty += capped;
      if (order.sam > 0 && efficiency > 0) row.minutes += capped * order.sam / efficiency;
      else row.missingSam = true;
    });
    return out;
  }

  function coverageMonthStats() {
    const months = allMonthsList().filter(fyOk);
    const factoryMin = factoryMonthMinutes();
    const efficiency = efficiencyRatio();
    const allocMap = allocatedMinutesByMonth();
    const stats = new Map();

    months.forEach((m) => {
      const t = monthTotals(m, { includePast: true });
      const row = {
        month: m, offered: t.target, booked: t.booked, inquiry: t.inquiry,
        open: Math.max(0, t.target - t.booked - t.inquiry),
        over: Math.max(0, t.booked + t.inquiry - t.target),
        bookedMin: 0, enquiryMin: 0, bookedPcs: 0, enquiryPcs: 0,
        samMissing: false, factoryMin
      };
      stats.set(m, row);
    });

    // per-order minutes + pcs (allowed rows only)
    state.orders.forEach((o) => {
      if (!orderRowAllowed(o) || o.month === 'undated' || !stats.has(o.month)) return;
      const row = stats.get(o.month);
      const minutes = o.sam > 0 && efficiency > 0 ? o.qty * o.sam / efficiency : 0;
      if (o.kind === 'booked') {
        row.bookedPcs += o.qty; row.bookedMin += minutes;
      } else {
        row.enquiryPcs += o.qty; row.enquiryMin += minutes;
      }
      if ((o.sam <= 0 || efficiency <= 0) && o.qty > 0) row.samMissing = true;
    });

    allocMap.forEach((a, m) => {
      const row = stats.get(m);
      if (row) { row.allocatedQty = a.qty; row.allocatedMin = a.minutes; row.allocSamMissing = a.missingSam; }
    });

    stats.forEach((row) => {
      row.allocatedQty = row.allocatedQty || 0;
      row.allocatedMin = row.allocatedMin || 0;
      row.unallocatedQty = Math.max(0, row.bookedPcs - row.allocatedQty);
      row.balance = (!row.samMissing && factoryMin > 0) ? factoryMin - row.bookedMin - row.enquiryMin : null;
    });
    return stats;
  }

  function coverageFollowUps(month) {
    // buyers with open offered qty (offer − committed) for this month
    const byBuyer = new Map();
    state.targets.forEach((t) => {
      if (t.month !== month || !unitMatches(t.unitId) || !targetVisible(t) || !targetRowAllowed(t)) return;
      const key = t.customerId || 'name:';
      const cur = byBuyer.get(key) || { name: customerName(t.customerId, ''), offered: 0, committed: 0 };
      cur.offered += t.qty;
      byBuyer.set(key, cur);
    });
    state.orders.forEach((o) => {
      if (o.month !== month || !orderRowAllowed(o)) return;
      const key = o.customerId || `name:${o.buyerName}`;
      const cur = byBuyer.get(key);
      if (cur) cur.committed += o.qty;
    });
    return [...byBuyer.values()]
      .map((b) => ({ name: b.name || 'Buyer', remaining: Math.max(0, b.offered - b.committed) }))
      .filter((b) => b.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name))
      .slice(0, 2)
      .map((b) => `${b.name} · ${fmtNum(b.remaining)} pcs`);
  }

  function renderCoverage() {
    const el = dom.coverageReport;
    if (!el) return;
    if (!state.unitId) {
      el.innerHTML = '<p class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">Select a manufacturing unit in the Unit filter to load capacity coverage.</p>';
      return;
    }
    const stats = coverageMonthStats();
    const factoryMin = factoryMonthMinutes();
    const currentMonth = currentMonthKey();
    const today = new Date().toISOString().slice(0, 10);

    const monthCards = [...stats.values()].map((s) => {
      const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${s.month}-01T00:00:00`));
      const total = Math.max(1, s.offered, s.booked + s.inquiry);
      const pct = (v) => Math.min(100, Math.round((v / total) * 100));
      const follow = coverageFollowUps(s.month);
      const mins = (v, missing) => missing ? '— min · SAM missing' : `${fmtNum(v)} min`;
      return `
      <article class="border border-line rounded-xl p-4">
        <div class="flex items-baseline justify-between gap-2 mb-2">
          <strong class="text-sm text-slate-900">${escapeHtml(label)}</strong>
          <span class="text-[11px] text-slate-400">${fmtNum(s.offered)} offered · Factory ${factoryMin ? fmtNum(factoryMin) : '—'} min</span>
        </div>
        <div class="flex h-2.5 rounded-full overflow-hidden bg-slate-100 mb-2">
          <div class="bg-emerald-500" style="width:${pct(s.booked)}%"></div>
          <div class="bg-amber-400" style="width:${pct(s.inquiry)}%"></div>
          <div class="bg-slate-300" style="width:${Math.max(0, 100 - pct(s.booked) - pct(s.inquiry))}%"></div>
        </div>
        <div class="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] font-semibold text-slate-500 mb-3">
          <span>Booked <b class="text-emerald-600 tabular-nums">${fmtNum(s.booked)}</b></span>
          <span>Enquiry <b class="text-amber-600 tabular-nums">${fmtNum(s.inquiry)}</b></span>
          <span>Open <b class="text-indigo-600 tabular-nums">${fmtNum(s.open)}</b></span>
          ${s.over ? `<strong class="text-red-600">${fmtNum(s.over)} over offered plan</strong>` : ''}
        </div>
        <div class="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-500 border-t border-line pt-2.5">
          <div><span class="text-slate-400">Booked</span><br><b class="text-slate-700 tabular-nums">${fmtNum(s.bookedPcs)} pcs · ${mins(s.bookedMin, s.samMissing)}</b></div>
          <div><span class="text-slate-400">Enquiry</span><br><b class="text-slate-700 tabular-nums">${fmtNum(s.enquiryPcs)} pcs · ${mins(s.enquiryMin, s.samMissing)}</b></div>
          <div class="col-span-2"><span class="text-slate-400">Allocation status</span><br><b class="text-slate-700 tabular-nums">Allocated: ${fmtNum(s.allocatedQty)} pcs · ${s.allocSamMissing ? 'min · SAM missing' : fmtNum(s.allocatedMin) + ' min'} · Unallocated: ${fmtNum(s.unallocatedQty)} pcs</b></div>
          <div class="col-span-2"><span class="text-slate-400">Balance</span><br><b class="${s.balance !== null && s.balance < 0 ? 'text-red-600' : 'text-emerald-600'} tabular-nums">${s.balance === null ? 'Unavailable · SAM missing' : `${fmtNum(s.balance)} min ${s.balance < 0 ? 'over' : 'available'}`}</b></div>
          <div class="col-span-2"><span class="text-slate-400">${s.offered ? 'Follow up' : 'Offer'}</span><br><b class="text-slate-700">${s.offered ? (follow.length ? `Follow up: ${follow.map(escapeHtml).join('; ')}` : 'No open buyer offer; add a Capacity Offer target') : 'No offered capacity set'}</b></div>
        </div>
      </article>`;
    }).join('');

    // ---- exceptions metrics ----
    const overdue = state.orders.filter((o) => o.kind === 'inquiry' && orderRowAllowed(o) &&
      (o.expectedDate ? o.expectedDate < today : (o.month !== 'undated' && o.month < currentMonth)));
    const overduePcs = overdue.reduce((s, o) => s + o.qty, 0);

    const coveredMonths = [...stats.values()].filter((s) => s.offered > 0);
    const shortMonths = coveredMonths.filter((s) => Math.max(0, s.offered - s.booked - s.inquiry) > 0).length;
    const pendingLabel = !coveredMonths.length ? '—'
      : shortMonths === 0 ? 'Covered'
      : `${shortMonths} month(s) short`;

    const closedShortfall = [...stats.values()]
      .filter((s) => s.month < currentMonth)
      .reduce((sum, s) => sum + Math.max(0, s.offered - s.booked - s.inquiry), 0);

    let totalOffered = 0, totalBookedEnq = 0;
    stats.forEach((s) => { totalOffered += s.offered; totalBookedEnq += s.booked + s.inquiry; });
    const demandAbove = totalBookedEnq - totalOffered;

    // baseline comparison
    let baselineDelta = 0, changedCount = 0, baselineMissing = 0;
    if (Array.isArray(state.baselines)) {
      const baseMap = new Map(state.baselines.map((b) => [
        `${b.unit_id}::${b.customer_id}::${b.department_id || ''}::${String(b.target_month || '').slice(0, 7)}`, b
      ]));
      state.targets.forEach((t) => {
        if (!unitMatches(t.unitId) || !targetVisible(t) || !targetRowAllowed(t)) return;
        const b = baseMap.get(`${t.unitId}::${t.customerId}::${t.departmentId || ''}::${t.month}`);
        if (!b) { baselineMissing++; return; }
        const diff = t.qty - Number(b.baseline_quantity || 0);
        if (diff !== 0) { changedCount++; baselineDelta += diff; }
      });
    }

    const bookedStyles = new Set(state.orders.filter((o) => o.kind === 'booked' && orderRowAllowed(o)).map((o) => o.id));
    const enqStyles = new Set(state.orders.filter((o) => o.kind === 'inquiry' && orderRowAllowed(o)).map((o) => o.id));
    const allStyles = new Set([...bookedStyles, ...enqStyles]);
    const totalBookedPcs = [...stats.values()].reduce((s, r) => s + r.booked, 0);
    const totalEnqPcs = [...stats.values()].reduce((s, r) => s + r.inquiry, 0);

    const totalDemandMin = [...stats.values()].reduce((s, r) => s + r.bookedMin + r.enquiryMin, 0);
    const capacityVerdict = factoryMin > 0 && totalDemandMin > 0
      ? (totalDemandMin <= factoryMin * Math.max(1, stats.size) ? 'Within company capacity' : `${fmtNum(totalDemandMin - factoryMin * stats.size)} min over company capacity`)
      : 'Capacity data incomplete';

    const metric = (label, value, sub, tone) => `
      <article class="bg-slate-50 border border-line rounded-xl px-4 py-3">
        <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${label}</div>
        <div class="text-lg font-bold mt-0.5 ${tone || 'text-slate-900'}">${value}</div>
        <div class="text-[10px] text-slate-400 mt-0.5">${sub}</div>
      </article>`;

    el.innerHTML = `
      <div class="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 class="text-sm font-bold text-slate-900">Capacity coverage &amp; exceptions</h2>
          <p class="text-[11px] text-slate-400 mt-0.5">Monthly buyer offers, confirmed bookings, enquiries, SAM minutes, factory-minute balance, and buyers to follow up for unbooked offers. Confirmed orders are bucketed by FOB date, then ex-factory or estimated PCD date; confirmation date is not used.</p>
        </div>
        <div class="flex items-center gap-4 text-[11px] font-semibold text-slate-500">
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block"></span>Booked</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block"></span>In enquiry</span>
          <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-slate-300 inline-block"></span>Open</span>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mb-4">${monthCards || '<p class="text-xs text-slate-400 col-span-full text-center py-6">No capacity data for the selected period.</p>'}</div>
      <div class="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
        ${metric('Overdue enquiries', String(overdue.length), `${fmtNum(overduePcs)} pcs · ${overdue.length} style(s) past expected confirmation`, overdue.length ? 'text-red-600' : 'text-emerald-600')}
        ${metric('Pending pieces covered', pendingLabel, coveredMonths.length ? 'Enquiries cover remaining offered pieces in covered months.' : 'No offered capacity remains pending after confirmed bookings.')}
        ${metric('Closed-month shortfall', fmtNum(closedShortfall), 'Past months: offered less booked; enquiries no longer count.')}
        ${metric('Demand above offer', `${demandAbove > 0 ? '+' : ''}${fmtNum(demandAbove)}${demandAbove > 0 ? ' over' : ''}`, 'Confirmed bookings plus active enquiries vs offered capacity.', demandAbove > 0 ? 'text-amber-600' : 'text-slate-900')}
        ${metric('Changed after baseline', state.baselines === null ? '—' : `${baselineDelta > 0 ? '+' : ''}${fmtNum(baselineDelta)}`, state.baselines === null ? 'Run migration 026 for baselines.' : baselineMissing ? `${baselineMissing} target(s) have no baseline.` : `${changedCount} target(s) differ from saved baseline.`)}
        ${metric('Booked + enquiries', `${fmtNum(totalBookedPcs + totalEnqPcs)} · ${allStyles.size} styles`, 'Quantities are pieces; style count is distinct across booked orders and active enquiries.')}
        ${metric('Company capacity', capacityVerdict, 'Compares offered capacity and booked-plus-enquiry demand.', totalDemandMin > factoryMin * stats.size && factoryMin > 0 ? 'text-red-600' : 'text-emerald-600')}
      </div>`;
  }

  function liningRowsForPeriod() {
    const months = new Set(annualScheduleMonths());
    const rows = new Map();
    const ensure = (key, name, subtitle) => {
      if (!rows.has(key)) rows.set(key, { key, name, subtitle, offer: 0, booked: 0, inquiry: 0, open: 0 });
      return rows.get(key);
    };
    const ensureUnit = (unitId) => {
      const id = scheduleUnitId(unitId);
      const unit = state.units.find((item) => item.id === id);
      return ensure(
        id ? `unit:${id}` : 'unit:company-pool',
        unit ? unitDisplayLabel(unit) : id ? 'Unmapped Unit' : 'Company Pool',
        id ? 'Manufacturing unit' : 'Unassigned unit'
      );
    };
    const ensureDepartment = (customerId, departmentId, buyerName, departmentName) => {
      const buyerKey = customerId || `name:${String(buyerName || '').trim().toLowerCase()}`;
      const deptLabel = departmentName || 'Unassigned Department';
      const departmentKey = departmentId || `text:${deptLabel.trim().toLowerCase()}`;
      return ensure(
        `dept:${buyerKey}::${departmentKey}`,
        deptLabel,
        customerName(customerId, buyerName || 'Unassigned Buyer')
      );
    };

    if (state.liningView === 'unit') {
      const units = state.unitIds.length
        ? state.units.filter((unit) => state.unitIds.includes(unit.id))
        : state.units;
      units.forEach((unit) => ensureUnit(unit.id));
    } else {
      state.departments.forEach((department) => {
        if (!targetRowAllowed({ customerId: department.customer_id, departmentId: department.id })) return;
        ensureDepartment(
          department.customer_id, department.id,
          customerName(department.customer_id, ''), department.name
        );
      });
    }

    state.targets.forEach((target) => {
      if (!months.has(target.month) || !unitMatches(target.unitId) ||
        !targetVisible(target) || !targetRowAllowed(target)) return;
      const row = state.liningView === 'unit'
        ? ensureUnit(target.unitId)
        : ensureDepartment(
          target.customerId, target.departmentId,
          customerName(target.customerId, ''), deptDisplayName(target.customerId, target.departmentId, '')
        );
      row.offer += target.qty;
    });

    state.orders.forEach((order) => {
      if (!months.has(order.month) || !orderRowAllowed(order)) return;
      const departmentId = orderDeptId(order);
      const row = state.liningView === 'unit'
        ? ensureUnit(order.unitId)
        : ensureDepartment(
          order.customerId, departmentId,
          customerName(order.customerId, order.buyerName),
          deptDisplayName(order.customerId, departmentId, order.deptText)
        );
      row[order.kind] += order.qty;
    });

    rows.forEach((row) => {
      row.open = Math.max(0, row.offer - row.booked - row.inquiry);
    });
    const search = state.search.trim().toLowerCase();
    const status = dom.annualStatusFilter.value;
    const visibleRows = [...rows.values()].filter((row) => {
      if (search && !`${row.name} ${row.subtitle}`.toLowerCase().includes(search)) return false;
      return status === 'all' || row[status] > 0;
    }).sort((a, b) => a.name.localeCompare(b.name) || a.subtitle.localeCompare(b.subtitle));
    const totals = visibleRows.reduce((total, row) => {
      total.offer += row.offer;
      total.booked += row.booked;
      total.inquiry += row.inquiry;
      total.open += row.open;
      return total;
    }, { offer: 0, booked: 0, inquiry: 0, open: 0 });
    return { rows: visibleRows, totals };
  }

  function smoothCurvePath(points) {
    if (!points.length) return '';
    let path = `M ${points[0].x} ${points[0].y}`;
    for (let index = 0; index < points.length - 1; index++) {
      const previous = points[Math.max(0, index - 1)];
      const current = points[index];
      const next = points[index + 1];
      const following = points[Math.min(points.length - 1, index + 2)];
      const control1X = current.x + (next.x - previous.x) / 6;
      const control1Y = current.y + (next.y - previous.y) / 6;
      const control2X = next.x - (following.x - current.x) / 6;
      const control2Y = next.y - (following.y - current.y) / 6;
      path += ` C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${next.x} ${next.y}`;
    }
    return path;
  }

  function renderLiningCurve(rows, totals) {
    const summaryItems = [
      { key: 'offer', label: 'Offer', color: 'text-slate-900' },
      { key: 'booked', label: 'Booked', color: 'text-emerald-700' },
      { key: 'inquiry', label: 'Inquiry', color: 'text-amber-700' },
      { key: 'open', label: 'Open', color: 'text-indigo-700' }
    ];
    dom.liningSummary.innerHTML = summaryItems.map((item) => {
      const share = totals.offer ? `${((totals[item.key] / totals.offer) * 100).toFixed(1)}% of offer` : '— of offer';
      return `<article class="rounded-lg border border-line bg-white px-3 py-2.5">
        <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">${item.label}</div>
        <div class="mt-0.5 text-base font-bold tabular-nums ${item.color}">${fmtNum(totals[item.key])} <span class="text-[10px] font-medium">pcs</span></div>
        <div class="text-[10px] text-slate-400 tabular-nums">${share}</div>
      </article>`;
    }).join('');

    dom.liningUnitView.setAttribute('aria-pressed', String(state.liningView === 'unit'));
    dom.liningUnitView.className = `rounded-md px-3 py-1.5 text-[11px] font-semibold ${state.liningView === 'unit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
    dom.liningDepartmentView.setAttribute('aria-pressed', String(state.liningView === 'dept'));
    dom.liningDepartmentView.className = `rounded-md px-3 py-1.5 text-[11px] font-semibold ${state.liningView === 'dept' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;

    if (!rows.length) {
      state.liningSelectedKey = '';
      dom.liningCurveChart.innerHTML = '<p class="py-12 text-center text-xs text-slate-500">No matching unit or department data in this period.</p>';
      dom.liningRows.innerHTML = '<p class="px-4 py-6 text-center text-xs text-slate-500">No rows match the current filters.</p>';
      return;
    }
    if (!rows.some((row) => row.key === state.liningSelectedKey)) state.liningSelectedKey = rows[0].key;

    const series = [
      { key: 'offer', label: 'Offer', color: '#0f172a' },
      { key: 'booked', label: 'Booked', color: '#059669' },
      { key: 'inquiry', label: 'Inquiry', color: '#d97706' },
      { key: 'open', label: 'Open', color: '#4f46e5' }
    ];
    const availableWidth = Math.max(320, dom.liningCurveChart.clientWidth - 18);
    const chartWidth = Math.max(availableWidth, rows.length * 132 + 92);
    const chartHeight = 340;
    const left = 64, right = 28, top = 28, bottom = 78;
    const plotBottom = chartHeight - bottom;
    const plotWidth = chartWidth - left - right;
    const plotHeight = plotBottom - top;
    const rawMax = Math.max(0, ...rows.flatMap((row) => series.map((item) => row[item.key])));
    const yMax = Math.max(4, Math.ceil(rawMax / 4) * 4);
    const selectedIndex = rows.findIndex((row) => row.key === state.liningSelectedKey);
    const pointX = (index) => rows.length === 1 ? left + plotWidth / 2 : left + index * plotWidth / (rows.length - 1);
    const pointY = (value) => plotBottom - (value / yMax) * plotHeight;
    const lineData = series.map((item) => ({
      ...item,
      points: rows.map((row, index) => ({ x: pointX(index), y: pointY(row[item.key]), value: row[item.key] }))
    }));
    const grid = Array.from({ length: 5 }, (_, index) => {
      const value = yMax * (4 - index) / 4;
      const y = pointY(value);
      return `<g><line x1="${left}" y1="${y}" x2="${chartWidth - right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
        <text x="${left - 10}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="10" class="tabular-nums">${fmtNum(value)}</text></g>`;
    }).join('');
    const verticalGrid = rows.map((row, index) =>
      `<line x1="${pointX(index)}" y1="${top}" x2="${pointX(index)}" y2="${plotBottom}" stroke="#e2e8f0" stroke-width="1" />`
    ).join('');
    const curves = lineData.map((item) => {
      const path = smoothCurvePath(item.points);
      const first = item.points[0];
      const last = item.points[item.points.length - 1];
      const curveSegments = item.points.length > 1 ? path.slice(path.indexOf('C')) : '';
      const area = `M ${first.x} ${plotBottom} L ${first.x} ${first.y} ${curveSegments} L ${last.x} ${plotBottom} Z`;
      return `<path d="${area}" fill="${item.color}" fill-opacity="0.07" />
        <path d="${path}" fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${item.points.map((point, index) => `<circle cx="${point.x}" cy="${point.y}" r="${index === selectedIndex ? 4.5 : 3}" fill="white" stroke="${item.color}" stroke-width="${index === selectedIndex ? 2 : 1.5}">
          <title>${escapeHtml(`${rows[index].name} · ${item.label}: ${fmtNum(point.value)} pcs`)}</title></circle>`).join('')}`;
    }).join('');
    const selectedX = pointX(selectedIndex);
    const valueLabels = rows.map((row, rowIndex) => {
      const points = lineData.map((item) => ({
        label: item.label,
        color: item.color,
        value: item.points[rowIndex].value,
        y: item.points[rowIndex].y
      })).sort((a, b) => a.y - b.y);
      let nextY = top + 10;
      points.forEach((point) => {
        point.labelY = Math.max(point.y - 5, nextY);
        nextY = point.labelY + 12;
      });
      if (nextY - 12 > plotBottom - 2) {
        const shift = nextY - 12 - (plotBottom - 2);
        points.forEach((point) => { point.labelY -= shift; });
      }
      const textX = pointX(rowIndex) > chartWidth - right - 50 ? pointX(rowIndex) - 7 : pointX(rowIndex) + 7;
      const anchor = pointX(rowIndex) > chartWidth - right - 50 ? 'end' : 'start';
      return points.map((point) => `<text x="${textX}" y="${point.labelY}" text-anchor="${anchor}" fill="${point.color}" stroke="white" stroke-width="3" paint-order="stroke" font-size="${rowIndex === selectedIndex ? 9 : 8}" font-weight="${rowIndex === selectedIndex ? 700 : 500}">
        <title>${escapeHtml(`${row.name} · ${point.label}: ${fmtNum(point.value)} pcs`)}</title>${fmtNum(point.value)}</text>`).join('');
    }).join('');
    const xLabels = rows.map((row, index) => {
      const label = row.name.length > 16 ? `${row.name.slice(0, 15)}…` : row.name;
      const x = pointX(index), y = plotBottom + 32;
      return `<text x="${x}" y="${y}" text-anchor="end" transform="rotate(-25 ${x} ${y})" fill="#475569" font-size="10">
        <title>${escapeHtml(row.name)}${row.subtitle ? ` · ${escapeHtml(row.subtitle)}` : ''}</title>${escapeHtml(label)}</text>`;
    }).join('');
    const legend = series.map((item) => `<span class="inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
      <span class="h-2 w-2 rounded-full" style="background:${item.color}"></span>${item.label}</span>`).join('');
    const selected = rows[selectedIndex];
    dom.liningCurveChart.innerHTML = `
      <div class="mb-1 flex flex-wrap items-center justify-between gap-2 px-2 pt-1">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">${legend}</div>
        <span class="text-[10px] text-slate-500">Selected: <strong class="text-slate-700">${escapeHtml(selected.name)}</strong> · Values in pcs</span>
      </div>
      <svg class="block" width="${chartWidth}" height="${chartHeight}" viewBox="0 0 ${chartWidth} ${chartHeight}" role="img" aria-label="Lining Curve comparing Offer, Booked, Inquiry, and Open pieces by ${state.liningView === 'unit' ? 'unit' : 'department'}">
        <text x="${left}" y="15" fill="#64748b" font-size="10">pcs</text>
        ${grid}${verticalGrid}
        <line x1="${left}" y1="${plotBottom}" x2="${chartWidth - right}" y2="${plotBottom}" stroke="#cbd5e1" stroke-width="1" />
        <line x1="${selectedX}" y1="${top}" x2="${selectedX}" y2="${plotBottom}" stroke="#94a3b8" stroke-dasharray="3 4" stroke-width="1" />
        ${curves}${valueLabels}${xLabels}
      </svg>`;

    const denominatorFor = (row) => Math.max(row.offer, row.booked + row.inquiry, 1);
    const columnStyle = 'grid min-w-[980px] grid-cols-[minmax(180px,1.3fr)_minmax(170px,2fr)_repeat(4,minmax(78px,.45fr))] items-center gap-3';
    const header = `<div class="${columnStyle} border-b border-line bg-slate-50 px-3 py-2 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
      <span>${state.liningView === 'unit' ? 'Unit' : 'Department'}</span><span>Proportional patti</span>
      <span class="text-right">Offer</span><span class="text-right">Booked</span><span class="text-right">Inquiry</span><span class="text-right">Open</span>
    </div>`;
    const rowMarkup = rows.map((row) => {
      const denominator = denominatorFor(row);
      const bookedWidth = row.booked / denominator * 100;
      const inquiryWidth = row.inquiry / denominator * 100;
      const openWidth = row.open / denominator * 100;
      const selectedRow = row.key === state.liningSelectedKey;
      return `<button type="button" data-lining-row="${escapeHtml(row.key)}" aria-pressed="${selectedRow}" title="Highlight ${escapeHtml(row.name)} on the curve" class="${columnStyle} w-full border-b border-slate-100 px-3 py-2.5 text-left text-[11px] last:border-0 hover:bg-slate-50 ${selectedRow ? 'bg-slate-50 ring-inset ring-1 ring-slate-300' : 'bg-white'}">
        <span class="min-w-0"><span class="block truncate font-semibold text-slate-800">${escapeHtml(row.name)}</span><span class="block truncate text-[10px] text-slate-400">${escapeHtml(row.subtitle)}</span></span>
        <span class="block" aria-label="${escapeHtml(`Booked ${fmtNum(row.booked)}, Inquiry ${fmtNum(row.inquiry)}, Open ${fmtNum(row.open)}`)}">
          <span class="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
            <span class="bg-emerald-500" style="width:${bookedWidth}%"></span><span class="bg-amber-400" style="width:${inquiryWidth}%"></span><span class="bg-indigo-400" style="width:${openWidth}%"></span>
          </span>
        </span>
        <span class="text-right font-semibold tabular-nums text-slate-800">${fmtNum(row.offer)}</span>
        <span class="text-right font-semibold tabular-nums text-emerald-700">${fmtNum(row.booked)}</span>
        <span class="text-right font-semibold tabular-nums text-amber-700">${fmtNum(row.inquiry)}</span>
        <span class="text-right font-semibold tabular-nums text-indigo-700">${fmtNum(row.open)}</span>
      </button>`;
    }).join('');
    dom.liningRows.innerHTML = `${header}${rowMarkup}`;
  }

  function renderCards() {
    const { rows, totals } = liningRowsForPeriod();
    renderLiningCurve(rows, totals);
  }

  function renderCard(card, isClubbed) {
    const expanded = state.expanded.has(card.key);
    const badge = state.viewMode === 'buyer' && card.topDeptName
      ? `<span class="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold" title="Top department by target offer qty">Top: ${escapeHtml(card.topDeptName)} ${card.topDeptShare}%</span>`
      : '';
    const pct = card.target > 0 ? Math.round((card.booked / card.target) * 100) : null;
    let clubBadge = '';
    if (isClubbed) {
      const club = clubOf(card.key);
      const mn = merchantForCard(card);
      const label = (club && club.name) || (mn ? `${mn}'s Team` : 'Club');
      clubBadge = `<span class="ml-2 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-500 text-[9px] font-bold border border-indigo-100 align-middle">In Club: ${escapeHtml(label)}</span>`;
    }
    return `
    <div class="capacity-card bg-white border border-line rounded-xl p-3 ${isClubbed ? 'opacity-50' : ''}" draggable="true" data-card-key="${escapeHtml(card.key)}">
      <div class="flex items-start gap-2">
        <div class="flex-1 min-w-0">
          <div class="text-sm font-bold text-slate-900 truncate">${escapeHtml(card.name)}${badge}${clubBadge}</div>
          ${state.viewMode === 'dept' ? `<div class="text-[11px] text-slate-400 truncate">${escapeHtml(card.buyerName)}</div>` : ''}
          <div class="text-[11px] text-slate-500 mt-1 tabular-nums">
            <span class="text-emerald-600 font-semibold">Booked ${fmtNum(card.booked)}</span>
            <span class="text-slate-300 mx-1">•</span>
            <span class="text-amber-600 font-semibold">Inquiry ${fmtNum(card.inquiry)}</span>
            <span class="text-slate-300 mx-1">•</span>
            <span class="text-indigo-600 font-semibold">Open ${fmtNum(card.open)}</span>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Target</div>
          <div class="text-base font-bold text-slate-900 tabular-nums">${fmtNum(card.target)}</div>
          ${pct !== null ? `<div class="text-[10px] text-slate-400 tabular-nums">${pct}% booked</div>` : ''}
        </div>
        <button type="button" class="expand-toggle mt-0.5 w-6 h-6 rounded-md border border-line text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition cursor-pointer text-xs font-bold ${expanded ? 'rotate-90' : ''}" data-card-key="${escapeHtml(card.key)}">&rsaquo;</button>
      </div>
      ${expanded ? `<div class="mt-3 pt-3 border-t border-line">${renderCardDetail(card)}</div>` : ''}
    </div>`;
  }

  function renderCardDetail(card) {
    // Department filter pills for Target Offer Rows
    const deptGroups = new Map();
    card.targetRows.forEach((t) => {
      const k = targetDeptKey(t);
      const g = deptGroups.get(k) || { name: deptDisplayName(t.customerId, t.departmentId, '') || 'General', count: 0 };
      g.count += 1;
      deptGroups.set(k, g);
    });
    const selDept = state.cardDeptFilter[card.key] || '';
    const pillCls = (active) => `px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-500 border-line hover:border-indigo-300'}`;
    const deptPills = deptGroups.size > 1 ? `
      <div class="flex flex-wrap gap-1 mb-1.5">
        <button type="button" class="dept-filter-pill ${pillCls(!selDept)}" data-card-key="${escapeHtml(card.key)}" data-dept-key="">All (${card.targetRows.length})</button>
        ${[...deptGroups.entries()].map(([k, g]) => `
          <button type="button" class="dept-filter-pill ${pillCls(selDept === k)}" data-card-key="${escapeHtml(card.key)}" data-dept-key="${escapeHtml(k)}">${escapeHtml(g.name)} (${g.count})</button>`).join('')}
      </div>` : '';

    const visibleTargets = selDept ? card.targetRows.filter((t) => targetDeptKey(t) === selDept) : card.targetRows;
    const targetRows = visibleTargets
      .slice()
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((t) => {
        const custName = customerName(t.customerId, '');
        const deptName = deptDisplayName(t.customerId, t.departmentId, '');
        const past = isPastMonth(t.month);
        const qtyInput = past
          ? `<span class="ml-auto w-24 px-2 py-1 text-xs text-right text-slate-500 bg-slate-50 border border-line rounded-md tabular-nums">${fmtNum(t.qty)}</span>`
          : `<input type="number" min="0" step="1" value="${t.qty}" data-target-id="${escapeHtml(t.id)}" class="target-qty-input ml-auto w-24 px-2 py-1 text-xs border border-line rounded-md text-right focus:outline-none focus:ring-2 focus:ring-indigo-500" />`;
        const removeBtn = past
          ? `<span class="text-[9px] font-bold uppercase tracking-wide text-slate-300 border border-line rounded px-1 py-0.5" title="Past month — historical target, cannot be edited">Historical</span>`
          : '';
        return `
        <div class="flex items-center gap-2 py-1.5 border-b border-slate-100 last:border-0 text-xs">
          <span class="w-20 text-slate-500 font-semibold">${monthLabel(t.month)}</span>
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold truncate max-w-[90px]" title="${escapeHtml(deptName)}">${escapeHtml(deptName || '—')}</span>
          ${state.viewMode === 'dept' ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 text-[10px] font-bold truncate max-w-[140px] border border-indigo-100" title="${escapeHtml(custName)}">${escapeHtml(custName || '—')}</span>` : ''}
          ${qtyInput}
          <span class="text-slate-400">pcs</span>
          ${removeBtn}
        </div>`;
      }).join('');

    const orderRows = card.orderRows
      .slice()
      .sort((a, b) => String(a.label).localeCompare(String(b.label)))
      .map((o) => `
        <div class="flex items-center gap-2 py-1.5 border-b border-slate-100 last:border-0 text-xs">
          <span class="font-semibold text-slate-700 truncate max-w-[110px]" title="${escapeHtml(o.label)}">${escapeHtml(o.label)}</span>
          ${state.viewMode === 'buyer' ? `<span class="text-slate-400 truncate max-w-[120px]">${escapeHtml(o.deptText || '—')}</span>` : `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold truncate max-w-[120px] border border-line" title="${escapeHtml(o.buyerName)}">${escapeHtml(o.buyerName || '—')}</span>`}
          <span class="px-1.5 py-0.5 rounded text-[10px] font-bold ${o.kind === 'booked' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${o.kind === 'booked' ? 'Booked' : 'Inquiry'}</span>
          <span class="ml-auto tabular-nums font-semibold ${o.kind === 'booked' ? 'text-emerald-600' : 'text-amber-600'}">${fmtNum(o.qty)} pcs</span>
          ${o.orderConfirmedAt ? `<span class="text-[9px] text-slate-400" title="Actual Confirm Order move timestamp">${escapeHtml(formatDateTime(o.orderConfirmedAt))}</span>` : ''}
          ${o.kind === 'inquiry' ? `<button type="button" data-order-confirm="${escapeHtml(o.id)}" class="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100">Confirm</button>` : ''}
        </div>`).join('');

    // Dept-wise mode: inline "+ Add Target" row (buyer + month + qty)
    let addTargetRow = '';
    if (state.viewMode === 'dept') {
      const [cRaw, dRaw] = String(card.key).split('::');
      const customerId = (cRaw || '').replace(/^name:/, '');
      let departmentId = (dRaw || '').replace(/^text:/, '');
      if (departmentId && !state.departments.some((d) => d.id === departmentId)) {
        const hit = state.departments.find((d) =>
          d.customer_id === customerId && String(d.name || '').toLowerCase() === departmentId.toLowerCase());
        departmentId = hit ? hit.id : '';
      }
      const monthOpts = allMonthsList().filter((m) => !isPastMonth(m))
        .map((m) => `<option value="${m}">${monthLabel(m)}</option>`).join('');
      addTargetRow = `
        <div class="flex items-center gap-2 py-1.5 mt-1 border-t border-dashed border-line">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Add</span>
          <select class="dept-add-month px-2 py-1 text-xs border border-line rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500">${monthOpts}</select>
          <input type="number" min="0" step="1" placeholder="pcs" class="dept-add-qty w-20 px-2 py-1 text-xs border border-line rounded-md text-right focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button type="button" class="dept-add-target px-2 py-1 text-[10px] font-bold rounded-md bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer"
            data-card-key="${escapeHtml(card.key)}" data-customer-id="${escapeHtml(customerId)}" data-department-id="${escapeHtml(departmentId)}">Add Target</button>
        </div>`;
    }

    return `
      <div class="space-y-2">
        <div>
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Target Offer Rows</div>
          ${deptPills}
          ${targetRows || '<div class="text-[11px] text-slate-400 py-1">No target rows — use the entry bar above.</div>'}
          ${addTargetRow}
        </div>
        <div>
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Style Orders / Inquiries <span class="normal-case font-medium text-slate-300">(from Style Orders — read only)</span></div>
          ${orderRows || '<div class="text-[11px] text-slate-400 py-1">No orders for this card.</div>'}
        </div>
      </div>`;
  }

  function bindCardEvents() {
    dom.plannerCardsZone.querySelectorAll('.expand-toggle').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.cardKey;
        if (state.expanded.has(key)) state.expanded.delete(key); else state.expanded.add(key);
        renderCards();
      });
    });

    dom.plannerCardsZone.querySelectorAll('.target-qty-input').forEach((inp) => {
      inp.addEventListener('change', () => saveTargetQty(inp.dataset.targetId, inp));
    });
    dom.plannerCardsZone.querySelectorAll('[data-order-confirm]').forEach((button) => {
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const order = state.orders.find((item) => item.id === button.dataset.orderConfirm);
        if (!order) {
          toast('The selected style order is no longer available. Refresh the planner.', false);
          return;
        }
        if (!window.orderConfirmationModal || typeof window.orderConfirmationModal.open !== 'function') {
          toast('Order confirmation is unavailable. Refresh the planner and try again.', false);
          return;
        }

        button.disabled = true;
        try {
          const confirmation = await window.orderConfirmationModal.open(order);
          if (!confirmation) return;
          order.stage = 'confirmed';
          order.kind = 'booked';
          order.orderConfirmedAt = confirmation.orderConfirmedAt;
          order.qty = confirmation.orderQuantity;
          order.orderQuantity = confirmation.orderQuantity;
          order.fobPriceEur = confirmation.fobPriceEur;
          order.orderConfirmationDate = confirmation.orderConfirmationDate;
          order.fobDate = confirmation.fobDate;
          order.exFactoryDate = confirmation.exFactoryDate;
          order.estPcdDate = confirmation.estPcdDate;
          order.estimatedGrossMarginPerPcInr = confirmation.estimatedGrossMarginPerPcInr;
          order.estPcdDateOverride = confirmation.estPcdDateOverride;
          order.month = (confirmation.fobDate || confirmation.exFactoryDate || confirmation.estPcdDate || '').slice(0, 7) || 'undated';
          order.expectedDate = confirmation.orderConfirmationDate;
          renderAll();
          toast(`Confirmed "${order.label}" as a booked order.`, true);
        } catch (error) {
          toast(`Order confirmation failed: ${error.message}`, false);
        } finally {
          button.disabled = false;
        }
      });
    });
    dom.plannerCardsZone.querySelectorAll('.dept-filter-pill').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = btn.dataset.cardKey;
        state.cardDeptFilter[key] = btn.dataset.deptKey || '';
        renderCards();
      });
    });
    dom.plannerCardsZone.querySelectorAll('.dept-add-target').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const row = btn.closest('div');
        const month = row.querySelector('.dept-add-month').value;
        const qty = Math.max(0, parseInt(row.querySelector('.dept-add-qty').value, 10) || 0);
        if (!month || qty <= 0) { toast('Select a month and enter a quantity', false); return; }
        try {
          await upsertTargetEntry({
            unitId: state.unitId,
            customerId: btn.dataset.customerId,
            departmentId: btn.dataset.departmentId || null,
            month,
            qty,
            sam: buyerSam(btn.dataset.customerId, btn.dataset.departmentId || '', month, ''),
            reason: 'Added inline (department view)'
          });
          toast('Target added', true);
          renderAll();
        } catch (err) {
          toast(`Save failed: ${err.message}`, false);
        }
      });
    });
  }

  // ---------- CLUBS ----------

  function clubMonthAgg(members) {
    const agg = {};
    members.forEach((c) => {
      Object.entries(c.monthsAll || {}).forEach(([m, b]) => {
        const r = agg[m] = agg[m] || { target: 0, booked: 0, inquiry: 0 };
        r.target += b.target; r.booked += b.booked; r.inquiry += b.inquiry;
      });
    });
    return agg;
  }

  function quarterOfMonth(m) {
    const mo = Number(m.slice(5, 7));
    if (mo >= 4 && mo <= 6) return 1;
    if (mo >= 7 && mo <= 9) return 2;
    if (mo >= 10 && mo <= 12) return 3;
    return 4;
  }

  function renderClubBreakdown(members) {
    const agg = clubMonthAgg(members);
    const fy = activeFy();
    const months = fy ? fyMonths(Number(fy)) : Object.keys(agg).sort();
    const cell = 'py-1 px-2 text-right tabular-nums';
    const head = 'py-1 px-2 text-right text-[9px] font-bold uppercase tracking-wider text-slate-400';

    if (state.clubView === 'quarter') {
      const qs = [1, 2, 3, 4].map((q) => {
        const t = { target: 0, booked: 0, inquiry: 0 };
        months.forEach((m) => {
          if (quarterOfMonth(m) !== q) return;
          const r = agg[m];
          if (r) { t.target += r.target; t.booked += r.booked; t.inquiry += r.inquiry; }
        });
        return { q, ...t, open: Math.max(0, t.target - t.booked - t.inquiry) };
      });
      const qLabel = (q) => `Q${q} ${q === 4 ? 'Jan–Mar' : q === 1 ? 'Apr–Jun' : q === 2 ? 'Jul–Sep' : 'Oct–Dec'}`;
      return `<table class="w-full mt-2 text-[11px] border-t border-line">
        <thead><tr class="text-left"><th class="py-1 px-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Quarter</th><th class="${head}">Target</th><th class="${head}">Booked</th><th class="${head}">Inquiry</th><th class="${head}">Open</th><th class="${head}">Booked %</th></tr></thead>
        <tbody>${qs.map((r) => `<tr class="border-t border-slate-100">
          <td class="py-1 px-2 font-semibold text-slate-600">${qLabel(r.q)}</td>
          <td class="${cell} text-slate-600">${fmtNum(r.target)}</td>
          <td class="${cell} text-emerald-600 font-semibold">${fmtNum(r.booked)}</td>
          <td class="${cell} text-amber-600 font-semibold">${fmtNum(r.inquiry)}</td>
          <td class="${cell} text-indigo-600 font-bold">${fmtNum(r.open)}</td>
          <td class="${cell} text-slate-500">${r.target > 0 ? Math.round((r.booked / r.target) * 100) + '%' : '—'}</td>
        </tr>`).join('')}</tbody></table>`;
    }

    // month-wise
    return `<table class="w-full mt-2 text-[11px] border-t border-line max-h-44 overflow-y-auto block">
      <thead class="sticky top-0 bg-white"><tr class="text-left"><th class="py-1 px-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Month</th><th class="${head}">Target</th><th class="${head}">Booked</th><th class="${head}">Inquiry</th><th class="${head}">Open</th></tr></thead>
      <tbody>${months.map((m) => {
        const r = agg[m] || { target: 0, booked: 0, inquiry: 0 };
        const open = Math.max(0, r.target - r.booked - r.inquiry);
        return `<tr class="border-t border-slate-100">
          <td class="py-1 px-2 font-semibold text-slate-600">${monthLabel(m)}</td>
          <td class="${cell} text-slate-600">${fmtNum(r.target)}</td>
          <td class="${cell} text-emerald-600 font-semibold">${fmtNum(r.booked)}</td>
          <td class="${cell} text-amber-600 font-semibold">${fmtNum(r.inquiry)}</td>
          <td class="${cell} text-indigo-600 font-bold">${fmtNum(open)}</td>
        </tr>`;
      }).join('')}</tbody></table>`;
  }

  function setClubView(mode) {
    state.clubView = mode;
    ['Team', 'Month', 'Quarter'].forEach((v) => {
      const btn = dom[`clubView${v}`];
      if (!btn) return;
      const active = mode === v.toLowerCase();
      btn.className = `px-2.5 py-1 rounded-md transition cursor-pointer ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
    });
    renderClubs();
  }

  function renderClubs() {
    if (!state.clubs.length) {
      dom.clubsZone.innerHTML = '<p id="clubsEmpty" class="text-xs text-slate-400 text-center py-6">No clubs yet. Drag buyer cards here or onto each other to combine them.</p>';
      return;
    }
    dom.clubsZone.innerHTML = state.clubs.map((club) => {
      const members = club.members.map((k) => findCardByKey(k)).filter(Boolean);
      const totals = members.reduce((acc, c) => ({
        target: acc.target + c.target, booked: acc.booked + c.booked,
        inquiry: acc.inquiry + c.inquiry, open: acc.open + c.open
      }), { target: 0, booked: 0, inquiry: 0, open: 0 });
      const names = members.map((m) => m.name).join(' + ');
      const teamNames = [...new Set(members.map((m) => merchantForCard(m)).filter(Boolean))];
      const displayName = clubDisplayName(club, members);
      const editing = state.editingClubId === club.id;
      return `
      <div class="club-card bg-white border border-line rounded-xl p-3" data-club-id="${escapeHtml(club.id)}">
        <div class="flex items-center gap-2">
          ${editing
            ? `<input type="text" class="club-rename-input flex-1 px-2 py-1 text-sm font-bold border border-indigo-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500" value="${escapeHtml(club.name)}" placeholder="${escapeHtml(displayName)}" data-club-id="${escapeHtml(club.id)}" />`
            : `<div class="club-rename text-sm font-bold text-slate-900 truncate flex-1 cursor-text hover:text-indigo-600" title="Click to rename" data-club-id="${escapeHtml(club.id)}">${escapeHtml(displayName)}</div>`}
          <button type="button" class="club-delete text-slate-300 hover:text-red-500 transition cursor-pointer text-sm" data-club-id="${escapeHtml(club.id)}" title="Delete club">&times;</button>
        </div>
        <div class="text-[11px] text-slate-500 truncate mt-0.5" title="${escapeHtml(names)}">
          ${escapeHtml(names) || '—'}
          ${teamNames.length ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 text-[9px] font-bold border border-line">Team: ${escapeHtml(teamNames.join(' + '))}</span>` : ''}
        </div>
        <div class="text-[11px] text-slate-500 mt-1 tabular-nums">
          <span class="text-emerald-600 font-semibold">Booked ${fmtNum(totals.booked)}</span>
          <span class="text-slate-300 mx-1">•</span>
          <span class="text-amber-600 font-semibold">Inq ${fmtNum(totals.inquiry)}</span>
          <span class="text-slate-300 mx-1">•</span>
          <span class="text-indigo-600 font-semibold">Open ${fmtNum(totals.open)}</span>
          <span class="text-slate-300 mx-1">•</span>
          <span class="font-bold text-slate-800">Tgt ${fmtNum(totals.target)}</span>
        </div>
        ${state.clubView !== 'team' ? renderClubBreakdown(members) : ''}
        <div class="mt-2 space-y-1">
          ${members.map((m) => `
            <div class="flex items-center gap-2 text-[11px] text-slate-600 bg-slate-50 border border-line rounded-lg px-2 py-1.5" draggable="true" data-card-key="${escapeHtml(m.key)}">
              <span class="cursor-grab text-slate-300 select-none">&#x283F;</span>
              <span class="truncate flex-1">${escapeHtml(m.name)}</span>
              ${merchantForCard(m) ? `<span class="px-1 py-0.5 rounded bg-white text-slate-400 text-[9px] font-bold border border-line whitespace-nowrap">${escapeHtml(merchantForCard(m))}</span>` : ''}
              <span class="tabular-nums text-slate-400">T${fmtNum(m.target)} B${fmtNum(m.booked)}</span>
              <button type="button" class="member-remove text-slate-300 hover:text-red-500 transition cursor-pointer" data-card-key="${escapeHtml(m.key)}" data-club-id="${escapeHtml(club.id)}" title="Remove from club">&times;</button>
            </div>`).join('') || '<div class="text-[11px] text-slate-400">Empty club — drag cards in.</div>'}
        </div>
      </div>`;
    }).join('');
    bindClubEvents();
  }

  function findCardByKey(key) {
    buildCards(); // ensures state.allCards is fresh
    return (state.allCards || []).find((c) => c.key === key)
      || buildCards().find((c) => c.key === key)
      || null;
  }

  function bindClubZoneDrop() {
    dom.clubsZone.addEventListener('dragover', (e) => {
      if (![...e.dataTransfer.types].includes('text/plain')) return;
      e.preventDefault();
      dom.clubsZone.classList.add('drag-over');
    });
    dom.clubsZone.addEventListener('dragleave', (e) => {
      if (e.target === dom.clubsZone) dom.clubsZone.classList.remove('drag-over');
    });
    dom.clubsZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.clubsZone.classList.remove('drag-over');
      const key = e.dataTransfer.getData('text/plain');
      if (!key) return;
      // Dropped on a specific club card?
      const clubEl = e.target.closest('.club-card');
      if (clubEl) {
        addToClub(clubEl.dataset.clubId, key);
      } else {
        // Zone background: add to most recent club or create one
        const target = state.clubs[state.clubs.length - 1];
        if (target) addToClub(target.id, key);
        else createClubWithMembers([key]);
      }
    });
  }

  function bindClubEvents() {
    dom.clubsZone.querySelectorAll('.club-card').forEach((el) => {
      el.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('drag-over');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove('drag-over');
        const key = e.dataTransfer.getData('text/plain');
        if (key) addToClub(el.dataset.clubId, key);
      });
    });
    // inline club rename
    dom.clubsZone.querySelectorAll('.club-rename').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        state.editingClubId = el.dataset.clubId;
        renderClubs();
        const inp = dom.clubsZone.querySelector('.club-rename-input');
        if (inp) { inp.focus(); inp.select(); }
      });
    });
    dom.clubsZone.querySelectorAll('.club-rename-input').forEach((inp) => {
      const commit = () => {
        const club = state.clubs.find((c) => c.id === inp.dataset.clubId);
        if (club) club.name = inp.value.trim();
        state.editingClubId = '';
        renderAll();
      };
      inp.addEventListener('click', (e) => e.stopPropagation());
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') { state.editingClubId = ''; renderClubs(); }
      });
      inp.addEventListener('blur', commit);
    });
    dom.clubsZone.querySelectorAll('.club-delete').forEach((btn) => {
      btn.addEventListener('click', () => {
        const club = state.clubs.find((c) => c.id === btn.dataset.clubId);
        if (club) club.members = []; // unclub all
        state.clubs = state.clubs.filter((c) => c.id !== btn.dataset.clubId);
        renderAll();
      });
    });
    dom.clubsZone.querySelectorAll('.member-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        const club = state.clubs.find((c) => c.id === btn.dataset.clubId);
        if (club) club.members = club.members.filter((k) => k !== btn.dataset.cardKey);
        if (club && !club.members.length) state.clubs = state.clubs.filter((c) => c.id !== club.id);
        renderAll();
      });
    });
    // member rows are draggable back to the left zone
    dom.clubsZone.querySelectorAll('[data-card-key]').forEach((el) => {
      el.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', el.dataset.cardKey);
        e.dataTransfer.effectAllowed = 'move';
      });
    });
  }

  function clubOf(key) {
    return state.clubs.find((c) => c.members.includes(key)) || null;
  }

  function merchantForCard(card) {
    const map = state.buyerMerchant || {};
    for (const k of card.deptKeys || []) {
      if (map[k]) return map[k].name;
    }
    return '';
  }

  function clubDisplayName(club, members) {
    if (club.name) return club.name;
    const merchants = [...new Set(members.map((m) => merchantForCard(m)).filter(Boolean))];
    if (merchants.length === 1) return `${merchants[0]}'s Team`;
    if (merchants.length > 1) return merchants.join(' + ');
    return 'Management Club';
  }

  function createClubWithMembers(memberKeys) {
    state.clubs.push({
      id: `club-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: '', // display falls back to team/merchant name
      members: [...new Set(memberKeys)]
    });
  }

  function addToClub(clubId, key) {
    const existing = clubOf(key);
    if (existing && existing.id === clubId) return;
    let club = state.clubs.find((c) => c.id === clubId);
    if (!club) return;
    // If key already in another club, remove from there first
    if (existing) existing.members = existing.members.filter((k) => k !== key);
    if (!club.members.includes(key)) club.members.push(key);
    // Merge clubs if the added member's old club still exists — keep it simple: leave empty clubs removable
    state.clubs = state.clubs.filter((c) => c.members.length || c.id === club.id);
    renderAll();
  }

  function bindPlannerDrop() {
    dom.plannerCardsZone.addEventListener('dragover', (e) => {
      if (![...e.dataTransfer.types].includes('text/plain')) return;
      e.preventDefault();
      dom.plannerCardsZone.classList.add('drag-over');
    });
    dom.plannerCardsZone.addEventListener('dragleave', (e) => {
      if (e.target === dom.plannerCardsZone) dom.plannerCardsZone.classList.remove('drag-over');
    });
    dom.plannerCardsZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.plannerCardsZone.classList.remove('drag-over');
      // Drop on another card => club them
      const cardEl = e.target.closest('.capacity-card');
      const key = e.dataTransfer.getData('text/plain');
      if (!key) return;
      if (cardEl && cardEl.dataset.cardKey && cardEl.dataset.cardKey !== key) {
        clubTwoCards(cardEl.dataset.cardKey, key);
      } else {
        // Drop on empty zone => unclub
        const club = clubOf(key);
        if (club) {
          club.members = club.members.filter((k) => k !== key);
          if (!club.members.length) state.clubs = state.clubs.filter((c) => c.id !== club.id);
          renderAll();
        }
      }
    });
  }

  function clubTwoCards(keyA, keyB) {
    const clubA = clubOf(keyA);
    const clubB = clubOf(keyB);
    if (clubA && clubA === clubB) return;
    if (clubA && !clubB) {
      addToClub(clubA.id, keyB);
      return;
    }
    if (clubB && !clubA) {
      addToClub(clubB.id, keyA);
      return;
    }
    createClubWithMembers([keyA, keyB]);
    renderAll();
  }

  // ---------- CRUD ----------

  async function saveTargetQty(targetId, input) {
    const t = state.targets.find((x) => x.id === targetId);
    if (!t) return;
    const qty = Math.max(0, parseInt(input.value, 10) || 0);
    // qty = 0 → safe archive instead of leaving an ambiguous zero row
    if (qty === 0) { archiveTarget(targetId, input); return; }
    try {
      if (qty > t.qty) {
        const capacity = capacityForTarget({
          customerId: t.customerId, departmentId: t.departmentId, month: t.month,
          qty, sam: buyerSam(t.customerId, t.departmentId, t.month, ''), targets: state.targets
        });
        if (capacity.exceeds) throw new Error('Offer exceeds available capacity. Use + Capacity Offer to request an override with a reason.');
      }
      const client = await getClient();
      const { error } = await client.from('marketing_capacity_targets')
        .update({
          offered_quantity: qty,
          is_archived: false,
          last_change_reason: 'Updated via Capacity Planner',
          updated_at: new Date().toISOString()
        })
        .eq('id', targetId);
      if (error) throw new Error(error.message);
      t.qty = qty;
      t.archived = false;
      toast('Target updated', true);
      renderAll();
    } catch (err) {
      toast(`Save failed: ${err.message}`, false);
      renderAll();
    }
  }

  async function archiveTarget(targetId, inputEl) {
    const t = state.targets.find((x) => x.id === targetId);
    try {
      const client = await getClient();
      const { error } = await client.from('marketing_capacity_targets')
        .update({ offered_quantity: 0, is_archived: true, last_change_reason: 'Archived via Capacity Planner (qty set to 0)', updated_at: new Date().toISOString() })
        .eq('id', targetId);
      if (error) throw new Error(error.message);
      if (t) { t.qty = 0; t.archived = true; }
      if (inputEl) inputEl.value = '0';
      toast('Target archived', true);
      renderAll();
    } catch (err) {
      toast(`Archive failed: ${err.message}`, false);
      renderAll();
    }
  }

  async function upsertTargetEntry({ unitId, customerId, departmentId, month, qty, reason, sam, allowOverride, overrideReason, capacityValidated }) {
    if (isPastMonth(month)) throw new Error(`${monthLabel(month)} is a past month — historical targets cannot be edited.`);
    if (!state.units.some((unit) => unit.id === unitId)) throw new Error('Select a valid manufacturing unit before saving this offer.');
    const currentQty = state.targets
      .filter((t) => t.unitId === unitId && t.customerId === customerId &&
        t.departmentId === (departmentId || '') && t.month === month && targetVisible(t))
      .reduce((sum, t) => sum + t.qty, 0);
    if (qty > currentQty && !capacityValidated) {
      const capacity = capacityForTarget({
        unitId, customerId, departmentId: departmentId || '', month, qty,
        sam: Number(sam) || buyerSamForUnit(customerId, departmentId || '', month, unitId),
        targets: state.targets
      });
      if (capacity.exceeds) {
        if (!allowOverride) {
          throw new Error(`Offer exceeds available capacity by ${fmtNum(Math.ceil(capacity.overBy))} min. Check Allow Capacity Override and select a reason to continue.`);
        }
        if (!overrideReason) throw new Error('Select an override reason before saving.');
        reason = `${reason || 'Capacity Offer'} · Capacity override: ${overrideReason}`;
      }
    }
    const client = await getClient();
    const companyId = getCompanyId();
    const monthDate = `${month}-01`;

    let q = client.from('marketing_capacity_targets')
      .select('id, offered_quantity')
      .eq('company_id', companyId)
      .eq('unit_id', unitId)
      .eq('customer_id', customerId)
      .eq('target_month', monthDate);
    q = departmentId ? q.eq('department_id', departmentId) : q.is('department_id', null);
    const { data: existing, error: findErr } = await q.range(0, 0);
    if (findErr) throw new Error(findErr.message);

    if (existing && existing.length) {
      const { error } = await client.from('marketing_capacity_targets')
        .update({
          offered_quantity: qty,
          is_archived: false,
          last_change_reason: reason || 'Updated via Capacity Planner',
          updated_at: new Date().toISOString()
        })
        .eq('id', existing[0].id);
      if (error) throw new Error(error.message);
      const t = state.targets.find((x) => x.id === existing[0].id);
      if (t) { t.qty = qty; t.archived = false; }
      else state.targets.push({ id: existing[0].id, unitId, customerId, departmentId: departmentId || '', month, qty });
      return 'updated';
    }

    const { data: ins, error } = await client.from('marketing_capacity_targets')
      .insert({
        unit_id: unitId,
        customer_id: customerId,
        department_id: departmentId || null,
        target_month: monthDate,
        offered_quantity: qty,
        last_change_reason: reason || 'Added via Capacity Planner'
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    state.targets.push({ id: ins.id, unitId, customerId, departmentId: departmentId || '', month, qty });
    return 'added';
  }

  // ---------- CAPACITY OFFER FORM ----------

  function openOfferDrawer(buyerId) {
    const selectedBuyerId = typeof buyerId === 'string' ? buyerId : '';
    if (selectedBuyerId) {
      const sel = dom.bulkBuyerSelect;
      if (sel && [...sel.options].some((o) => o.value === selectedBuyerId)) {
        sel.value = selectedBuyerId;
        dom.capacityBriefingBuyer.value = selectedBuyerId;
        renderBulkDeptGrid();
        syncBuyerQtyInputs();
      }
    }
    dom.offerDrawer.classList.remove('hidden');
    requestAnimationFrame(() => dom.offerPanel.classList.remove('translate-x-full'));
    if (selectedBuyerId) renderCapacityBriefing(true);
    updatePlanningSam();
  }

  function cardBuyerId(cardKey) {
    const [cRaw] = String(cardKey || '').split('::');
    const v = (cRaw || '').replace(/^name:/, '');
    if (state.customers.some((c) => c.id === v)) return v;
    return customerIdByName(v) || '';
  }

  function closeOfferDrawer() {
    dom.offerPanel.classList.add('translate-x-full');
    setTimeout(() => dom.offerDrawer.classList.add('hidden'), 200);
  }

  function closeCapacityBriefing() {
    dom.capacityInfoModal.classList.add('hidden');
    dom.capacityInfoModal.classList.remove('flex');
  }

  function bulkPeriodChanged() {
    const type = dom.bulkPeriodType.value;
    dom.bulkMonthWrap.classList.toggle('hidden', type !== 'month');
    dom.bulkQuarterWrap.classList.toggle('hidden', type !== 'quarter');
    dom.bulkQuarterWrap.classList.toggle('flex', type === 'quarter');
    dom.bulkFyWrap.classList.add('hidden');
    renderBulkDeptGrid();
    syncBuyerQtyInputs();
    updateOfferCapacityPreview();
  }

  function bulkPeriodMonths() {
    const type = dom.bulkPeriodType.value;
    if (type === 'month') {
      return dom.bulkMonthSelect.value ? [dom.bulkMonthSelect.value] : [];
    }
    if (type === 'quarter') {
      // FY quarters: Q1 Apr–Jun, Q2 Jul–Sep, Q3 Oct–Dec, Q4 Jan–Mar
      const y = Number(dom.bulkQfySelect.value);
      const q = Number(dom.bulkQuarterSelect.value);
      return [0, 1, 2].map((i) => {
        const d = new Date(y, 3 + q * 3 + i, 1);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      });
    }
    // FY: April (month index 3) of startYear .. March of startYear+1
    const y = Number(dom.bulkFySelect.value);
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(y, 3 + i, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
  }

  function bulkPeriodLabel() {
    const type = dom.bulkPeriodType.value;
    if (type === 'month') return monthLabel(dom.bulkMonthSelect.value);
    if (type === 'quarter') {
      const y = dom.bulkQfySelect.value;
      const q = Number(dom.bulkQuarterSelect.value) + 1;
      return `Q${q} FY ${y}-${String((Number(y) + 1) % 100).padStart(2, '0')}`;
    }
    return dom.bulkFySelect.selectedOptions[0]?.textContent || 'FY';
  }

  function renderBulkDeptGrid() {
    const cid = dom.bulkBuyerSelect.value;
    const depts = cid ? state.departments.filter((d) => d.customer_id === cid) : [];
    if (!cid) {
      dom.bulkDeptGrid.innerHTML = '<p class="text-sm text-slate-400">Select a buyer to load departments.</p>';
      return;
    }
    if (!depts.length) {
      dom.bulkDeptGrid.innerHTML = '<p class="text-sm text-amber-600">This buyer has no departments. Use Buyer-wise mode or add departments in Masters.</p>';
      return;
    }
    const periodMonths = new Set(bulkPeriodMonths());
    const multiSlot = dom.bulkPeriodType.value !== 'month'; // quarter=3, fy=12 month fields
    const slotMonths = multiSlot ? bulkPeriodMonths() : [null];
    // Preserve typed qty values across re-renders (period/buyer switches)
    const prevVals = {};
    dom.bulkDeptGrid.querySelectorAll('input[data-dept-id]').forEach((inp) => {
      if (inp.value.trim() !== '') prevVals[`${inp.dataset.deptId}|${inp.dataset.month || ''}`] = inp.value;
    });
    const cols = slotMonths.length > 6 ? 'grid-cols-6' : 'grid-cols-3';
    dom.bulkDeptGrid.innerHTML = depts.map((d) => {
      const curQty = state.targets
        .filter((t) => t.customerId === cid && t.departmentId === d.id && periodMonths.has(t.month))
        .reduce((s, t) => s + t.qty, 0);
      const qtyInputs = multiSlot
        ? `<div class="flex-1 grid ${cols} gap-1">${slotMonths.map((m) => {
            const key = `${d.id}|${m}`;
            const past = isPastMonth(m);
            return `<div class="flex flex-col items-center gap-1">
              <span class="text-[10px] font-bold ${past ? 'text-slate-300' : 'text-slate-500'} uppercase whitespace-nowrap">${monthLabel(m).split(' ')[0]}${past ? ' 🔒' : ''}</span>
              <input type="number" min="0" step="1" placeholder="0" value="${escapeHtml(prevVals[key] || '')}" data-dept-id="${escapeHtml(d.id)}" data-month="${m}" ${past ? 'disabled title="Past month — locked"' : ''} class="bulk-dept-month-qty w-full px-1.5 py-1.5 text-sm border border-slate-300 rounded-md text-right font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${past ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : ''}" />
            </div>`;
          }).join('')}</div>`
        : slotMonths.map(() => {
            const key = `${d.id}|`;
            return `<input type="number" min="0" step="1" placeholder="0" value="${escapeHtml(prevVals[key] || '')}" data-dept-id="${escapeHtml(d.id)}" class="bulk-dept-qty w-28 px-3 py-2 text-sm border border-slate-300 rounded-md text-right font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500" />`;
          }).join('');
      return `
      <div class="border border-line rounded-lg px-3.5 py-3 bg-white hover:border-indigo-300 transition">
        <div class="flex items-center gap-2 mb-2">
          <span class="flex-1 text-sm font-bold text-slate-800 truncate" title="${escapeHtml(d.name)}">${escapeHtml(d.name)}${d.code ? ` <span class="text-slate-400 font-normal text-xs">(${escapeHtml(d.code)})</span>` : ''}</span>
          ${curQty ? `<span class="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">cur: ${fmtNum(curQty)}</span>` : ''}
        </div>
        ${multiSlot ? qtyInputs : `<div class="flex justify-end">${qtyInputs}</div>`}
      </div>`;
    }).join('');
  }

  function syncBuyerQtyInputs() {
    const multiSlot = dom.bulkPeriodType.value !== 'month' && dom.bulkModeSelect.value === 'buyer';
    dom.bulkBuyerQty.classList.toggle('hidden', multiSlot);
    dom.bulkBuyerMonthGrid.classList.toggle('hidden', !multiSlot);
    dom.bulkBuyerMonthGrid.classList.toggle('grid', multiSlot);
    if (multiSlot) {
      const months = bulkPeriodMonths();
      const cols = months.length > 6 ? 'grid-cols-6' : 'grid-cols-3';
      const prevVals = {};
      dom.bulkBuyerMonthGrid.querySelectorAll('input[data-month]').forEach((inp) => {
        if (inp.value.trim() !== '') prevVals[inp.dataset.month] = inp.value;
      });
      dom.bulkBuyerMonthGrid.innerHTML = `
        <div class="col-span-full grid ${cols} gap-1.5">${months.map((m) => {
          const past = isPastMonth(m);
          return `<div class="flex flex-col items-center gap-1">
          <span class="text-[10px] font-bold ${past ? 'text-slate-300' : 'text-slate-500'} uppercase whitespace-nowrap">${monthLabel(m).split(' ')[0]}${past ? ' 🔒' : ''}</span>
          <input type="number" min="0" step="1" placeholder="0" value="${escapeHtml(prevVals[m] || '')}" data-month="${m}" ${past ? 'disabled title="Past month — locked"' : ''} class="bulk-buyer-month-qty w-full px-1.5 py-1.5 text-sm border border-slate-300 rounded-md text-right font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 ${past ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : ''}" />
        </div>`;}).join('')}</div>`;
    }
  }

  function bulkModeChanged() {
    const buyerMode = dom.bulkModeSelect.value === 'buyer';
    dom.bulkBuyerQtyWrap.classList.toggle('hidden', !buyerMode);
    dom.bulkDeptGridWrap.classList.toggle('hidden', buyerMode);
    syncBuyerQtyInputs();
    updateOfferCapacityPreview();
  }

  async function saveBulkFill() {
    const unitScope = dom.unitSelect.value;
    const poolMode = unitScope === COMPANY_POOL_VALUE;
    const selectedUnitId = poolMode ? '' : unitScope;
    const customerId = dom.bulkBuyerSelect.value;
    const months = bulkPeriodMonths();
    if (!poolMode && !state.units.some((unit) => unit.id === selectedUnitId)) return toast('Select a valid unit or use the company pool.', false);
    if (!customerId) return toast('Please select a Buyer.', false);
    if (!months.length) return toast('Please select a period.', false);
    let jobs = collectBulkJobs();
    if (!jobs.length) return toast('Enter qty in at least one field (blank fields are skipped).', false);
    // Checkpoint: past months are locked — skip them entirely
    const editable = jobs.filter((j) => !isPastMonth(j.month));
    const skipped = jobs.length - editable.length;
    if (!editable.length) return toast('Selected period has only past months — historical targets cannot be edited.', false);
    if (skipped) toast(`${skipped} past-month ${skipped === 1 ? 'entry was' : 'entries were'} skipped (locked).`, false);
    jobs.length = 0;
    jobs.push(...editable);

    const periodText = bulkPeriodLabel();
    const allowOverride = dom.allowCapacityOverride.checked;
    const overrideReason = dom.capacityOverrideReason.value;
    const originalTargets = state.targets;
    const poolAllocations = new Map();
    try {
      state.targets = [...originalTargets];
      for (const job of jobs) {
        const sam = Number(dom.capacityPlanningSam.value) ||
          formBuyerSam(customerId, job.departmentId || '', job.month, selectedUnitId);
        if (poolMode) {
          const allocation = planPoolAllocation({
            month: job.month, qty: job.qty, sam, customerId, departmentId: job.departmentId,
            allowOverride, overrideReason
          });
          poolAllocations.set(job, allocation);
          const replacedIds = new Set(allocation.rows.map((row) => row.unitId));
          state.targets = state.targets.filter((target) =>
            !(replacedIds.has(target.unitId) && target.customerId === customerId &&
              target.departmentId === (job.departmentId || '') && target.month === job.month));
          allocation.rows.forEach((row) => {
            if (row.qty > 0) state.targets.push({
              id: `preview-${job.month}-${row.unitId}-${job.departmentId || 'buyer'}`,
              unitId: row.unitId, customerId, departmentId: job.departmentId || '',
              month: job.month, qty: row.qty
            });
          });
        } else {
          const currentQty = state.targets
            .filter((target) => target.unitId === selectedUnitId && target.customerId === customerId &&
              target.departmentId === (job.departmentId || '') && target.month === job.month && targetVisible(target))
            .reduce((sum, target) => sum + target.qty, 0);
          if (job.qty > currentQty) {
            const capacity = capacityForTarget({
              unitId: selectedUnitId, customerId, departmentId: job.departmentId || '',
              month: job.month, qty: job.qty, sam, targets: state.targets
            });
            if (capacity.exceeds && !allowOverride) {
              throw new Error(`Offer for ${monthLabel(job.month)} exceeds available capacity by ${fmtNum(Math.ceil(capacity.overBy))} min. Enable Allow Capacity Override and select a reason to continue.`);
            }
            if (capacity.exceeds && !overrideReason) throw new Error('Select an override reason before saving.');
          }
          state.targets = state.targets.filter((target) =>
            !(target.unitId === selectedUnitId && target.customerId === customerId &&
              target.departmentId === (job.departmentId || '') && target.month === job.month));
          state.targets.push({
            id: `preview-${job.month}-${selectedUnitId}-${job.departmentId || 'buyer'}`,
            unitId: selectedUnitId, customerId, departmentId: job.departmentId || '',
            month: job.month, qty: job.qty
          });
        }
      }
    } catch (error) {
      state.targets = originalTargets;
      return toast(error.message, false);
    }
    state.targets = originalTargets;

    dom.bulkSaveBtn.disabled = true;
    dom.bulkStatus.textContent = `Saving ${jobs.length} month entr${jobs.length === 1 ? 'y' : 'ies'}…`;
    let ok = 0, fail = 0, lastErr = '';
    for (const job of jobs) {
      try {
        const sam = Number(dom.capacityPlanningSam.value) ||
          formBuyerSam(customerId, job.departmentId || '', job.month, selectedUnitId);
        if (poolMode) {
          const allocation = poolAllocations.get(job);
          for (const row of allocation.rows) {
            const existing = state.targets.some((target) =>
              target.unitId === row.unitId && target.customerId === customerId &&
              target.departmentId === (job.departmentId || '') && target.month === job.month);
            if (!row.qty && !existing) continue;
            await upsertTargetEntry({
              unitId: row.unitId, customerId, departmentId: job.departmentId, month: job.month, qty: row.qty,
              sam, allowOverride, overrideReason, capacityValidated: true,
              reason: `Bulk fill via Capacity Planner (${periodText})`
            });
          }
        } else {
          await upsertTargetEntry({
            unitId: selectedUnitId, customerId, departmentId: job.departmentId, month: job.month, qty: job.qty,
            sam, allowOverride, overrideReason,
            reason: `Bulk fill via Capacity Planner (${periodText})`
          });
        }
        ok++;
      } catch (err) {
        fail++;
        lastErr = err.message;
      }
      dom.bulkStatus.textContent = `Saving… ${ok + fail}/${jobs.length}`;
    }
    dom.bulkSaveBtn.disabled = false;
    if (ok) state.focusedMonth = months[0];
    renderAll();
    if (fail) {
      dom.bulkStatus.textContent = `${ok} saved, ${fail} failed — ${lastErr}`;
      toast(`${ok} saved, ${fail} failed`, false);
    } else {
      dom.bulkStatus.textContent = `${ok} targets saved for ${periodText}.`;
      toast(`${ok} targets saved`, true);
    }
  }

  // ---------- RENDER ALL ----------

  function populateMonthFilter() {
    const years = plannerFyYears();
    if (state.fyFilter && !years.includes(Number(state.fyFilter))) {
      state.fyFilter = String(currentFyStart());
    }
    dom.fyFilter.innerHTML = '<option value="">All Years</option>' +
      years.map((y) => `<option value="${y}">${fyLabel(y)}</option>`).join('');
    dom.fyFilter.value = state.fyFilter;

    const cur = state.monthFilter;
    const fy = state.fyFilter;
    let opts = '';
    const valid = [];

    if (fy) {
      // FY selected → month list driven by that FY (Apr→Mar)
      const y = Number(fy);
      const isCurrent = y === currentFyStart();
      const fyLabel = `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;
      if (isCurrent) {
        opts += '<option value="">All Upcoming Months</option>';
        valid.push('');
      }
      opts += `<option value="fy:${y}">All Months (${fyLabel})</option>`;
      valid.push(`fy:${y}`);
      fyMonths(y).forEach((m) => {
        const past = isPastMonth(m) ? ' (Past)' : '';
        opts += `<option value="${m}">${monthLabel(m)}${past}</option>`;
        valid.push(m);
      });
    } else {
      const upcoming = allMonthsList().filter((m) => !isPastMonth(m));
      opts += '<option value="">All Upcoming Months</option>';
      valid.push('');
      upcoming.forEach((m) => {
        opts += `<option value="${m}">${monthLabel(m)}</option>`;
        valid.push(m);
      });
    }

    dom.headerMonthFilter.innerHTML = opts;
    let value = valid.includes(cur) ? cur : '';
    // Past FY defaults to "All Months (FY …)"; current FY defaults to upcoming
    if (!valid.includes(cur)) {
      value = (fy && Number(fy) !== currentFyStart()) ? `fy:${fy}` : '';
    }
    dom.headerMonthFilter.value = value;
    state.monthFilter = value;
  }

  function populateReportFilters() {
    if (dom.repBuyerFilter && !dom.repBuyerFilter.dataset.ready) {
      dom.repBuyerFilter.innerHTML = '<option value="">All Buyers</option>' +
        state.customers.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
      dom.repBuyerFilter.dataset.ready = '1';
    }
    if (dom.repDeptFilter && !dom.repDeptFilter.dataset.ready) {
      dom.repDeptFilter.innerHTML = '<option value="">All Departments</option>' +
        state.departments.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('');
      dom.repDeptFilter.dataset.ready = '1';
    }
  }

  function renderAll() {
    populateBriefingMonths();
    populateMonthFilter();
    populateAnnualMonthRange();
    renderUnitContextNotice();
    renderBuyerTrends();
    renderCoverage();
    renderCards();
    renderClubs();
    renderAnnualSchedule();
    renderReport();
    renderTeamMatrix();
    if (!dom.capacityInfoModal.classList.contains('hidden')) renderCapacityBriefing(false);
  }

  function annualScheduleMonths() {
    if (/^\d{4}-\d{2}$/.test(state.annualFrom)
      && /^\d{4}-\d{2}$/.test(state.annualTo)
      && state.annualFrom <= state.annualTo) {
      const months = [];
      const [startYear, startMonth] = state.annualFrom.split('-').map(Number);
      const [endYear, endMonth] = state.annualTo.split('-').map(Number);
      const cursor = new Date(startYear, startMonth - 1, 1);
      const end = new Date(endYear, endMonth - 1, 1);
      while (cursor <= end) {
        months.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
        cursor.setMonth(cursor.getMonth() + 1);
      }
      return months;
    }
    const baseMonths = fyMonths(annualFyStart());
    return baseMonths;
  }

  function defaultAnnualRange() {
    return fyMonths(Number(state.fyFilter) || currentFyStart());
  }

  function populateAnnualMonthRange() {
    if (!dom.annualFromMonth || !dom.annualToMonth) return;
    const months = defaultAnnualRange();
    const options = months.map((month) =>
      `<option value="${escapeHtml(month)}">${escapeHtml(monthLabel(month))}</option>`).join('');
    dom.annualFromMonth.innerHTML = options;
    dom.annualToMonth.innerHTML = options;
    if (!months.includes(state.annualFrom) || !months.includes(state.annualTo)) {
      const defaults = defaultAnnualRange();
      state.annualFrom = defaults[0] || '';
      state.annualTo = defaults[defaults.length - 1] || '';
    }
    dom.annualFromMonth.value = state.annualFrom;
    dom.annualToMonth.value = state.annualTo;
  }

  function annualScheduleRowInfo(customerId, departmentId, buyerName, departmentName, unitId) {
    const customer = customerId || `name:${String(buyerName || '').trim().toLowerCase()}`;
    const department = departmentId || `text:${String(departmentName || '').trim().toLowerCase()}`;
    const buyerGroupKey = state.viewMode === 'buyer' ? customer : `${customer}::${department}`;
    if (state.scheduleGroup === 'dept') {
      return {
        key: `${customer}::${department}`,
        name: deptDisplayName(customerId, departmentId, departmentName || 'Unassigned Department'),
        subtitle: customerName(customerId, buyerName || 'Unassigned Buyer')
      };
    }
    if (state.scheduleGroup === 'team') {
      const team = merchantForCustomerDept(customerId, departmentId) || 'Unassigned';
      return { key: `team:${team.toLowerCase()}`, name: team, subtitle: 'Team capacity' };
    }
    if (state.scheduleGroup === 'unit') {
      const canonicalUnitId = scheduleUnitId(unitId);
      const unit = state.units.find((item) => item.id === canonicalUnitId);
      const name = unit ? unitDisplayLabel(unit) : canonicalUnitId ? 'Unmapped Unit' : 'Company Pool';
      return {
        key: canonicalUnitId ? `unit:${canonicalUnitId}` : 'unit:company-pool',
        name,
        subtitle: canonicalUnitId ? 'Manufacturing unit' : 'Unassigned unit'
      };
    }
    if (state.scheduleGroup === 'club') {
      const club = clubOf(buyerGroupKey);
      if (club) {
        const members = (state.allCards || []).filter((card) => club.members.includes(card.key));
        return {
          key: club.id,
          name: club.name || clubDisplayName(club, members),
          subtitle: 'Management Club'
        };
      }
      return {
        key: `unclubbed::${buyerGroupKey}`,
        name: state.viewMode === 'buyer'
          ? customerName(customerId, buyerName || 'Unassigned Buyer')
          : deptDisplayName(customerId, departmentId, departmentName || 'Unassigned Department'),
        subtitle: 'Not assigned to a club'
      };
    }
    return {
      key: customer,
      name: customerName(customerId, buyerName || 'Unassigned Buyer'),
      subtitle: 'All departments'
    };
  }

  function scheduleUnitId(unitId) {
    const rawId = String(unitId || '');
    return state.orderUnitMap.get(rawId) || rawId;
  }

  function annualScheduleRow(rows, customerId, departmentId, buyerName, departmentName, unitId) {
    const info = annualScheduleRowInfo(customerId, departmentId, buyerName, departmentName, unitId);
    const key = info.key;
    if (!rows.has(key)) {
      rows.set(key, {
        key,
        name: info.name,
        subtitle: info.subtitle,
        months: {}
      });
    }
    return rows.get(key);
  }

  function annualMonthBucket(row, month) {
    if (!row.months[month]) row.months[month] = { target: 0, booked: 0, inquiry: 0, producedMinutes: 0 };
    return row.months[month];
  }

  function renderAnnualSchedule() {
    if (!dom.annualScheduleHead || !dom.annualScheduleBody) return;
    const months = annualScheduleMonths();
    const rows = new Map();
    const monthTotalsByKey = new Map();
    const periodTarget = { target: 0, booked: 0, inquiry: 0, open: 0 };
    if (state.scheduleGroup === 'buyer') {
      state.customers.forEach((customer) => {
        if (!customer.id) return;
        const buyerAllowed = (!state.buyerIds.length || state.buyerIds.includes(customer.id)) &&
          (!merchantFilterActive() ||
          targetRowAllowed({ customerId: customer.id, departmentId: '' }) ||
          state.departments.some((department) => department.customer_id === customer.id &&
            targetRowAllowed({ customerId: customer.id, departmentId: department.id })));
        if (buyerAllowed) annualScheduleRow(rows, customer.id, '', customer.name, '');
      });
    } else if (state.scheduleGroup === 'dept') {
      [...state.departments]
        .sort((a, b) => customerName(a.customer_id, '').localeCompare(customerName(b.customer_id, '')) ||
          String(a.name || '').localeCompare(String(b.name || '')))
        .forEach((department) => {
          if (!department.id || !targetRowAllowed({
            customerId: department.customer_id, departmentId: department.id
          })) return;
          annualScheduleRow(
            rows, department.customer_id, department.id,
            customerName(department.customer_id, ''), department.name
          );
        });
    } else if (state.scheduleGroup === 'team') {
      const merchants = state.merchantIds.length
        ? state.merchants.filter((merchant) => state.merchantIds.includes(merchant.id))
        : state.merchants;
      merchants.forEach((merchant) => {
        const name = state.merchantLabel ? state.merchantLabel(merchant) : merchant.full_name || merchant.email;
        const key = `team:${String(name || '').toLowerCase()}`;
        if (name && !rows.has(key)) rows.set(key, { key, name, subtitle: 'Team capacity', months: {} });
      });
      if (!rows.has('team:unassigned')) {
        rows.set('team:unassigned', { key: 'team:unassigned', name: 'Unassigned', subtitle: 'Team capacity', months: {} });
      }
    } else if (state.scheduleGroup === 'unit') {
      const units = state.unitIds.length
        ? state.units.filter((unit) => state.unitIds.includes(unit.id))
        : state.units;
      units.forEach((unit) => annualScheduleRow(rows, '', '', '', '', unit.id));
      if (state.orders.some((order) => !order.unitId) && !rows.has('unit:company-pool')) {
        annualScheduleRow(rows, '', '', '', '', '');
      }
    }
    months.forEach((month) => {
      const totals = monthTotals(month, { includePast: true, skipFy: true });
      monthTotalsByKey.set(month, totals);
      periodTarget.target += totals.target;
      periodTarget.booked += totals.booked;
      periodTarget.inquiry += totals.inquiry;
      periodTarget.open += totals.open;
    });

    state.targets.forEach((target) => {
      if (!unitMatches(target.unitId) || !targetVisible(target) || !targetRowAllowed(target) || !monthTotalsByKey.has(target.month)) return;
      const buyer = customerName(target.customerId, '');
      const department = deptDisplayName(target.customerId, target.departmentId, '');
      const row = annualScheduleRow(rows, target.customerId, target.departmentId, buyer, department, target.unitId);
      annualMonthBucket(row, target.month).target += target.qty;
    });

    state.orders.forEach((order) => {
      if (!orderRowAllowed(order) || !monthTotalsByKey.has(order.month)) return;
      const departmentId = orderDeptId(order);
      const buyer = customerName(order.customerId, order.buyerName);
      const department = deptDisplayName(order.customerId, departmentId, order.deptText);
      const row = annualScheduleRow(rows, order.customerId, departmentId, buyer, department, order.unitId);
      const bucket = annualMonthBucket(row, order.month);
      bucket[order.kind] += order.qty;
      if (order.sam > 0) bucket.producedMinutes += order.qty * order.sam;
    });

    const search = state.search.trim().toLowerCase();
    const status = dom.annualStatusFilter.value;
    const visibleRows = [...rows.values()].map((row) => {
      row.totals = { target: 0, booked: 0, inquiry: 0, open: 0 };
      months.forEach((month) => {
        const bucket = row.months[month] || { target: 0, booked: 0, inquiry: 0 };
        bucket.open = Math.max(0, bucket.target - bucket.booked - bucket.inquiry);
        row.totals.target += bucket.target;
        row.totals.booked += bucket.booked;
        row.totals.inquiry += bucket.inquiry;
        row.totals.open += bucket.open;
      });
      return row;
    }).filter((row) => {
      const searchText = `${row.name} ${row.subtitle}`.toLowerCase();
      if (search && !searchText.includes(search)) return false;
      if (status !== 'all' && row.totals[status] <= 0) return false;
      return true;
    }).sort((a, b) => {
      if (['buyer', 'team', 'unit'].includes(state.scheduleGroup)) return a.name.localeCompare(b.name);
      if (state.scheduleGroup === 'dept') {
        return a.subtitle.localeCompare(b.subtitle) || a.name.localeCompare(b.name);
      }
      return (b.totals.target + b.totals.booked + b.totals.inquiry)
        - (a.totals.target + a.totals.booked + a.totals.inquiry);
    });

    const selectedUnits = state.units.filter((item) => state.unitIds.includes(item.id));
    const unitLabel = state.unitIds.length === 0 ? 'All Units'
      : selectedUnits.length === 1 ? unitDisplayLabel(selectedUnits[0])
        : `${selectedUnits.length} Units`;
    const monthFyStart = (month) => {
      const [year, monthNumber] = month.split('-').map(Number);
      return monthNumber >= 4 ? year : year - 1;
    };
    const firstFy = monthFyStart(months[0]);
    const lastFy = monthFyStart(months[months.length - 1]);
    const formatFy = (year) => `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`;
    const fyLabel = firstFy === lastFy ? formatFy(firstFy) : `${formatFy(firstFy)} – ${formatFy(lastFy)}`;
    dom.unitBadge.textContent = unitLabel;
    dom.annualScheduleRange.textContent = `${monthLabel(months[0])} – ${monthLabel(months[months.length - 1])} · ${fyLabel}`;
    dom.annualRowCount.textContent = `${fmtNum(visibleRows.length)} ${visibleRows.length === 1 ? 'row' : 'rows'}`;

    const monthHeadings = months.map((month) => {
      const [year, monthNumber] = month.split('-').map(Number);
      return `<th class="cp-annual-cell bg-slate-50 px-2 py-2 text-center font-semibold text-slate-600">${MONTH_NAMES[monthNumber - 1]} '${String(year).slice(-2)}</th>`;
    }).join('');
    const quarters = [];
    months.forEach((month) => {
      const monthNumber = Number(month.slice(5, 7));
      const quarter = `Q${Math.floor(((monthNumber + 8) % 12) / 3) + 1}`;
      const last = quarters[quarters.length - 1];
      if (last && last.name === quarter) last.span += 1;
      else quarters.push({ name: quarter, span: 1 });
    });
    const rowHeading = state.scheduleGroup === 'dept' ? 'Department'
      : state.scheduleGroup === 'team' ? 'Team'
        : state.scheduleGroup === 'unit' ? 'Manufacturing Unit'
          : state.scheduleGroup === 'club' ? 'Management Club' : 'Buyer';
    dom.annualScheduleHead.innerHTML = `<tr class="cp-annual-head">
      <th rowspan="2" class="cp-annual-sticky min-w-[210px] bg-slate-50 px-3 py-2 text-left font-semibold text-slate-600">${rowHeading}</th>
      ${quarters.map((quarter) => `<th colspan="${quarter.span}" class="bg-slate-100 px-2 py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">${quarter.name}</th>`).join('')}
      <th rowspan="2" class="bg-slate-50 px-3 py-2 text-right font-semibold text-slate-600">Total</th>
    </tr><tr class="cp-annual-head">${monthHeadings}</tr>`;

    const renderCell = (bucket, month, row) => {
      const target = bucket.target || 0;
      const booked = bucket.booked || 0;
      const inquiry = bucket.inquiry || 0;
      const open = Math.max(0, target - booked - inquiry);
      const scale = Math.max(target, booked + inquiry, 1);
      const bookedWidth = Math.min(100, (booked / scale) * 100);
      const inquiryWidth = Math.min(Math.max(0, 100 - bookedWidth), (inquiry / scale) * 100);
      const openWidth = target > booked + inquiry ? Math.max(0, 100 - bookedWidth - inquiryWidth) : 0;
      const title = `${monthLabel(month)} · Tgt ${fmtNum(target)} pcs · Bk ${fmtNum(booked)} pcs · Inq ${fmtNum(inquiry)} pcs · Opn ${fmtNum(open)} pcs`;
      const hasActivity = target > 0 || booked > 0 || inquiry > 0;
      const breakdown = months.map((monthKey) => {
        const data = row.months[monthKey] || {};
        const targetQty = data.target || 0;
        const bookedQty = data.booked || 0;
        const inquiryQty = data.inquiry || 0;
        return {
          month: shortMonthLabel(monthKey),
          target: targetQty,
          booked: bookedQty,
          inquiry: inquiryQty,
          open: Math.max(0, targetQty - bookedQty - inquiryQty),
          producedMinutes: data.producedMinutes || 0
        };
      });
      const tooltipData = {
        buyer: row.name,
        status: 'Schedule',
        period: shortMonthLabel(month),
        merchant: state.scheduleGroup === 'team' ? row.name : row.subtitle,
        note: row.subtitle,
        target,
        booked,
        inquiry,
        open,
        producedMinutes: bucket.producedMinutes || 0,
        monthlyAverage: Math.round(row.totals.target / Math.max(months.length, 1)),
        bookedPct: row.totals.target ? Math.round((row.totals.booked / row.totals.target) * 100) : 0,
        breakdown
      };
      const encodedTooltip = escapeHtml(encodeURIComponent(JSON.stringify(tooltipData)));
      const monthlyQty = target || booked + inquiry;
      const pace = dom.showMonthlyPaceToggle.checked && monthlyQty
        ? `<div class="mt-1 whitespace-nowrap text-center text-[9px] tabular-nums text-slate-400">${fmtNum(monthlyQty)}</div>`
        : '';
      const bar = hasActivity ? `<div class="cp-annual-bar">
          <span data-bar-status="Booked" class="is-booked ${bookedWidth ? 'is-active' : ''}" style="width:${bookedWidth}%"></span>
          <span data-bar-status="Inquiry" class="is-inquiry ${inquiryWidth ? 'is-active' : ''}" style="width:${inquiryWidth}%"></span>
          <span data-bar-status="Open" class="is-open ${openWidth ? 'is-active' : ''}" style="width:${openWidth}%"></span>
        </div>` : '';
      return `<td class="cp-annual-cell px-2 py-2 align-middle ${hasActivity ? 'schedule-bar' : ''}"${hasActivity ? ` data-schedule-tooltip="${encodedTooltip}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}" tabindex="0"` : ` aria-label="${escapeHtml(monthLabel(month))} · No activity"`}>
        ${bar}${pace}
      </td>`;
    };

    const body = visibleRows.map((row) => `<tr>
      <th scope="row" class="cp-annual-sticky min-w-[210px] px-3 py-2 text-left">
        <span class="block max-w-[190px] truncate font-semibold text-slate-800">${escapeHtml(row.name)}</span>
        <span class="mt-0.5 block max-w-[190px] truncate text-[10px] font-normal text-slate-500">${escapeHtml(row.subtitle)}</span>
      </th>
      ${months.map((month) => renderCell(row.months[month] || {}, month, row)).join('')}
      <td class="px-3 py-2 text-right whitespace-nowrap font-semibold tabular-nums text-slate-800">
        ${fmtNum(row.totals.target || row.totals.booked + row.totals.inquiry)}
        <span class="block text-[10px] font-normal text-slate-500">pcs</span>
      </td>
    </tr>`).join('');
    const totalRow = { name: 'Period Total', subtitle: 'All selected rows', totals: periodTarget, months: {} };
    months.forEach((monthKey) => { totalRow.months[monthKey] = monthTotalsByKey.get(monthKey); });
    const footer = `<tr class="bg-slate-50">
      <th scope="row" class="cp-annual-sticky bg-slate-50 px-3 py-2 text-left font-bold text-slate-800">Period Total</th>
      ${months.map((month) => {
        const totals = monthTotalsByKey.get(month);
        return renderCell(totals, month, totalRow);
      }).join('')}
      <td class="px-3 py-2 text-right whitespace-nowrap font-bold tabular-nums text-slate-900">
        ${fmtNum(periodTarget.target || periodTarget.booked + periodTarget.inquiry)}
        <span class="block text-[10px] font-normal text-slate-500">pcs</span>
      </td>
    </tr>`;
    dom.annualScheduleBody.innerHTML = `${body}${footer}`;
  }

  function showAnnualTooltip(event) {
    const cell = event.target.closest('[data-schedule-tooltip]');
    if (!cell) return;
    const data = JSON.parse(decodeURIComponent(cell.dataset.scheduleTooltip));
    const segment = event.target.closest('[data-bar-status]');
    const status = segment ? segment.dataset.barStatus : 'Schedule';
    const statusClass = status === 'Booked'
      ? 'bg-slate-900 text-white'
      : status === 'Inquiry'
        ? 'bg-slate-500 text-white'
        : status === 'Open'
          ? 'border border-dashed border-slate-500 text-slate-700'
          : 'bg-slate-100 text-slate-700';
    dom.ttBuyer.textContent = data.buyer;
    dom.ttStatusPill.textContent = status;
    dom.ttStatusPill.className = `rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusClass}`;
    dom.ttDates.textContent = data.period;
    dom.ttMerchant.textContent = data.merchant || 'Unassigned';
    dom.ttNote.textContent = data.note || '—';
    dom.ttTarget.textContent = fmtNum(data.target);
    dom.ttBooked.textContent = fmtNum(data.booked);
    dom.ttInquiry.textContent = fmtNum(data.inquiry);
    dom.ttOpen.textContent = fmtNum(data.open);
    dom.ttProducedMinutes.textContent = `${fmtNum(Math.round(data.producedMinutes || 0))} min`;
    dom.ttMonthlyAvg.textContent = `${fmtNum(data.monthlyAverage)} pcs/mo`;
    dom.ttUtil.textContent = `${data.bookedPct}%`;
    dom.ttMonthBreakdown.innerHTML = data.breakdown.map((month) =>
      `<div class="grid grid-cols-[44px_repeat(5,minmax(0,1fr))] gap-1 border-b border-slate-100 py-0.5 last:border-0">
        <span class="font-medium text-slate-600">${escapeHtml(month.month)}</span>
        <span class="text-right tabular-nums text-slate-700">${fmtNum(month.target)}</span>
        <span class="text-right tabular-nums text-slate-700">${fmtNum(month.booked)}</span>
        <span class="text-right tabular-nums text-slate-700">${fmtNum(month.inquiry)}</span>
        <span class="text-right tabular-nums text-slate-700">${fmtNum(month.open)}</span>
        <span class="text-right tabular-nums text-slate-700">${fmtNum(Math.round(month.producedMinutes))}</span>
      </div>`).join('');
    dom.barTooltip.classList.remove('hidden');
    dom.barTooltip.setAttribute('aria-hidden', 'false');
    moveAnnualTooltip(event);
  }

  function moveAnnualTooltip(event) {
    if (dom.barTooltip.classList.contains('hidden')) return;
    let pointerX = event.clientX;
    let pointerY = event.clientY;
    if (!Number.isFinite(pointerX) || !Number.isFinite(pointerY)) {
      const cell = event.target.closest('[data-schedule-tooltip]');
      if (!cell) return;
      const rect = cell.getBoundingClientRect();
      pointerX = rect.left + rect.width / 2;
      pointerY = rect.top + rect.height / 2;
    }
    const padding = 12;
    const width = dom.barTooltip.offsetWidth || 340;
    const height = dom.barTooltip.offsetHeight || 250;
    const left = Math.min(pointerX + padding, window.innerWidth - width - padding);
    const top = Math.min(pointerY + padding, window.innerHeight - height - padding);
    dom.barTooltip.style.left = `${Math.max(padding, left)}px`;
    dom.barTooltip.style.top = `${Math.max(padding, top)}px`;
  }

  function hideAnnualTooltip(event) {
    const cell = event.target.closest('[data-schedule-tooltip]');
    if (event.type === 'pointerout' && cell && cell.contains(event.relatedTarget)) return;
    dom.barTooltip.classList.add('hidden');
    dom.barTooltip.setAttribute('aria-hidden', 'true');
  }

  function renderUnitContextNotice() {
    const selectedUnits = state.units.filter((unit) => state.unitIds.includes(unit.id));
    const scope = selectedUnits.length === 1
      ? unitDisplayLabel(selectedUnits[0])
      : selectedUnits.length ? `${selectedUnits.length} selected units` : 'all units';
    if (state.capacityLoadErrors.length) {
      dom.unitContextNotice.className = 'rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800';
      dom.unitContextNotice.textContent = `Capacity data is incomplete for ${scope}: ${state.capacityLoadErrors.join('; ')}. Displayed totals may be partial.`;
      return;
    }
    dom.unitContextNotice.className = 'rounded-lg border border-line bg-slate-50 px-4 py-2.5 text-xs text-slate-600';
    dom.unitContextNotice.textContent = selectedUnits.length
      ? `Viewing ${scope} · capacity and commitments are scoped to the selected manufacturing units.`
      : 'Viewing company-wide capacity and commitments across all manufacturing units.';
  }

  function shiftMonthKey(monthKey, offsetMonths) {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + offsetMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function buyerTrendSnapshot(monthCount) {
    const focusMonth = state.focusedMonth || currentMonthKey();
    const months = Array.from({ length: monthCount }, (_, i) => shiftMonthKey(focusMonth, i - monthCount));
    const splitAt = Math.floor(monthCount / 2);
    const previousMonths = months.slice(0, splitAt);
    const recentMonths = months.slice(splitAt);
    const buyers = new Map(state.customers.map((c) => [c.id, {
      customerId: c.id, name: c.name, previousQty: 0, recentQty: 0, recentDeptQty: new Map()
    }]));

    state.orders.forEach((o) => {
      if (!o.customerId || !orderUnitMatches(o) || !orderRowAllowed(o)) return;
      const trend = buyers.get(o.customerId);
      if (!trend) return;
      if (previousMonths.includes(o.month)) trend.previousQty += o.qty;
      if (recentMonths.includes(o.month)) {
        trend.recentQty += o.qty;
        const deptId = orderDeptId(o) || '';
        trend.recentDeptQty.set(deptId, (trend.recentDeptQty.get(deptId) || 0) + o.qty);
      }
    });

    const focusTargets = state.targets.filter((t) =>
      t.unitId === state.unitId && t.month === focusMonth && targetVisible(t) && targetRowAllowed(t));
    const focusOrders = state.orders.filter((o) =>
      o.month === focusMonth && orderUnitMatches(o) && orderRowAllowed(o));
    const efficiency = efficiencyRatio();

    const trends = [...buyers.values()].map((buyer) => {
      const previousAvg = previousMonths.length ? buyer.previousQty / previousMonths.length : 0;
      const recentAvg = recentMonths.length ? buyer.recentQty / recentMonths.length : 0;
      if (!buyer.previousQty && !buyer.recentQty) return null;
      const status = previousAvg > 0 && recentAvg < previousAvg ? 'declining'
        : recentAvg > previousAvg ? 'rising' : 'active';
      const targetRows = focusTargets.filter((t) => t.customerId === buyer.customerId);
      const targetQty = targetRows.reduce((sum, t) => sum + t.qty, 0);
      const committedQty = focusOrders
        .filter((o) => o.customerId === buyer.customerId)
        .reduce((sum, o) => sum + o.qty, 0);
      const sam = buyerSam(buyer.customerId, '', focusMonth, '');
      const openQty = Math.max(0, targetQty - committedQty);
      return {
        ...buyer,
        previousAvg,
        recentAvg,
        status,
        changePercent: previousAvg > 0 ? Math.round(((recentAvg - previousAvg) / previousAvg) * 100) : 100,
        targetRows,
        targetQty,
        committedQty,
        openQty,
        sam,
        gapMinutes: openQty && sam > 0 && efficiency > 0 ? openQty * sam / efficiency : 0
      };
    }).filter(Boolean);

    return { focusMonth, months, previousMonths, recentMonths, trends };
  }

  function renderBuyerTrends() {
    const snapshot = buyerTrendSnapshot(state.trendMonths);
    const declines = snapshot.trends.filter((t) => t.status === 'declining');
    const receivers = snapshot.trends.filter((t) => t.status !== 'declining' && t.recentQty > 0 && t.sam > 0);
    const gapMinutes = declines.reduce((sum, t) => sum + t.gapMinutes, 0);
    const monthRange = (items) => items.length
      ? `${monthLabel(items[0])}–${monthLabel(items[items.length - 1])}` : '—';

    dom.buyerTrendRange.textContent = `${state.trendMonths} months · ${monthRange(snapshot.months)} · open gap for ${monthLabel(snapshot.focusMonth)}`;
    dom.buyerTrendSummary.textContent = state.unitId
      ? `${declines.length} declining · ${fmtNum(Math.round(gapMinutes))} open gap minutes · ${receivers.length} active/rising buyers`
      : 'Select a manufacturing unit to calculate buyer trends.';
    dom.buyerTrendDetails.innerHTML = declines.length
      ? declines.slice(0, 4).map((t) =>
        `<span class="mr-3 inline-block"><b class="text-slate-800">${escapeHtml(t.name)}</b> <span class="text-rose-600">${Math.abs(t.changePercent)}% down</span> · ${fmtNum(t.openQty)} open pcs</span>`
      ).join('') + (declines.length > 4 ? `<span>+${declines.length - 4} more</span>` : '')
      : snapshot.trends.length
        ? 'No declining buyers in this window.'
        : 'No Style Order trend data for this unit and period.';
    const gapNeedsSam = declines.some((t) => t.openQty > 0 && !(t.sam > 0));
    dom.buyerTrendStatus.textContent = gapNeedsSam
      ? 'A declining buyer has open pcs but no SAM; those minutes cannot be calculated.'
      : gapMinutes > 0 && !receivers.length
        ? 'No active buyer with SAM data is available to receive the gap.'
        : '';
    const editableMonth = !isPastMonth(snapshot.focusMonth);
    if (!editableMonth) {
      dom.buyerTrendStatus.textContent = 'Re-split is available for the current or a future target month only.';
    }
    dom.resplitGapButton.disabled = !(state.unitId && editableMonth && gapMinutes > 0 && receivers.length);
    document.querySelectorAll('[data-trend-months]').forEach((button) => {
      const active = Number(button.dataset.trendMonths) === state.trendMonths;
      button.className = `px-3 py-1 text-[11px] font-semibold rounded-md ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function buildTrendResplitPlan(snapshot) {
    const efficiency = efficiencyRatio();
    if (!efficiency) throw new Error('Selected unit efficiency is unavailable.');
    const declining = snapshot.trends.filter((t) => t.status === 'declining' && t.openQty > 0 && t.sam > 0);
    const recipients = snapshot.trends.filter((t) => t.status !== 'declining' && t.recentQty > 0 && t.sam > 0);
    if (!declining.length || !recipients.length) throw new Error('No eligible open gap or active buyer with SAM data was found.');

    const donorUpdates = [];
    let gapMinutes = 0;
    declining.forEach((buyer) => {
      const rows = buyer.targetRows;
      const hasBuyerWide = rows.some((t) => !t.departmentId);
      const hasDepartments = rows.some((t) => !!t.departmentId);
      if (!rows.length || (hasBuyerWide && hasDepartments)) return;
      const buyerOrders = state.orders.filter((o) =>
        orderUnitMatches(o) && o.month === snapshot.focusMonth && o.customerId === buyer.customerId);
      const buyerCommit = buyerOrders.reduce((sum, o) => sum + o.qty, 0);
      const totalTarget = rows.reduce((sum, t) => sum + t.qty, 0);
      let removable = Math.min(buyer.openQty, Math.max(0, totalTarget - buyerCommit));
      const orderedRows = rows.slice().sort((a, b) => b.qty - a.qty);
      orderedRows.forEach((row) => {
        if (removable <= 0) return;
        const rowCommit = row.departmentId
          ? buyerOrders.filter((o) => orderDeptId(o) === row.departmentId).reduce((sum, o) => sum + o.qty, 0)
          : buyerCommit;
        const slack = Math.max(0, row.qty - rowCommit);
        const reduction = Math.min(removable, slack);
        if (!reduction) return;
        donorUpdates.push({
          customerId: buyer.customerId,
          departmentId: row.departmentId || '',
          oldQty: row.qty,
          qty: row.qty - reduction,
          sam: buyerSam(buyer.customerId, row.departmentId || '', snapshot.focusMonth, '')
        });
        gapMinutes += reduction * buyer.sam / efficiency;
        removable -= reduction;
      });
    });
    if (!donorUpdates.length || !gapMinutes) throw new Error('Declining buyers have no safely reducible open target rows.');

    const eligibleReceivers = recipients.filter((buyer) => {
      const rows = state.targets.filter((t) =>
        t.unitId === state.unitId && t.customerId === buyer.customerId &&
        t.month === snapshot.focusMonth && targetVisible(t));
      return !(rows.some((t) => !t.departmentId) && rows.some((t) => !!t.departmentId));
    });
    const weightOf = (buyer) => Math.max(0, buyer.recentAvg - buyer.previousAvg) || buyer.recentAvg;
    const weightTotal = eligibleReceivers.reduce((sum, buyer) => sum + weightOf(buyer), 0);
    if (!weightTotal) throw new Error('No active buyer trend is available for re-splitting.');

    const receiverUpdates = [];
    eligibleReceivers.forEach((buyer) => {
      const shareMinutes = gapMinutes * weightOf(buyer) / weightTotal;
      const increase = Math.floor(shareMinutes * efficiency / buyer.sam);
      if (!increase) return;
      const rows = state.targets.filter((t) =>
        t.unitId === state.unitId && t.customerId === buyer.customerId &&
        t.month === snapshot.focusMonth && targetVisible(t));
      const deptTargetMode = rows.some((t) => !!t.departmentId);
      let departmentId = '';
      if (deptTargetMode) {
        const bestDept = [...buyer.recentDeptQty.entries()]
          .filter(([id]) => !!id)
          .sort((a, b) => b[1] - a[1])[0];
        departmentId = (bestDept && bestDept[0]) || rows[0].departmentId || '';
      }
      const row = rows.find((t) => (t.departmentId || '') === departmentId);
      receiverUpdates.push({
        customerId: buyer.customerId,
        departmentId,
        oldQty: row ? row.qty : 0,
        qty: (row ? row.qty : 0) + increase,
        sam: buyerSam(buyer.customerId, departmentId, snapshot.focusMonth, '') || buyer.sam
      });
    });
    if (!receiverUpdates.length) throw new Error('The open gap is too small to allocate at recipient SAM values.');

    const projected = state.targets.map((t) => ({ ...t }));
    donorUpdates.forEach((change) => {
      const row = projected.find((t) => t.unitId === state.unitId && t.customerId === change.customerId &&
        t.month === snapshot.focusMonth && (t.departmentId || '') === change.departmentId);
      if (row) row.qty = change.qty;
    });
    receiverUpdates.forEach((change) => {
      const capacity = capacityForTarget({
        customerId: change.customerId,
        departmentId: change.departmentId,
        month: snapshot.focusMonth,
        qty: change.qty,
        sam: change.sam,
        targets: projected
      });
      if (capacity.exceeds) {
        throw new Error(`Re-split stopped: ${customerName(change.customerId, '')} would exceed free capacity.`);
      }
      const row = projected.find((t) => t.unitId === state.unitId && t.customerId === change.customerId &&
        t.month === snapshot.focusMonth && (t.departmentId || '') === change.departmentId);
      if (row) row.qty = change.qty;
      else projected.push({
        unitId: state.unitId, customerId: change.customerId,
        departmentId: change.departmentId, month: snapshot.focusMonth, qty: change.qty
      });
    });
    return { donorUpdates, receiverUpdates, gapMinutes };
  }

  async function resplitTrendGap() {
    dom.resplitGapButton.disabled = true;
    dom.buyerTrendStatus.textContent = 'Preparing a capacity-safe re-split…';
    const saved = [];
    try {
      const snapshot = buyerTrendSnapshot(state.trendMonths);
      const plan = buildTrendResplitPlan(snapshot);
      const changes = [...plan.donorUpdates, ...plan.receiverUpdates];
      for (const change of changes) {
        await upsertTargetEntry({
          unitId: state.unitId,
          customerId: change.customerId,
          departmentId: change.departmentId,
          month: snapshot.focusMonth,
          qty: change.qty,
          sam: change.sam,
          reason: `One-click ${state.trendMonths}M buyer trend gap re-split`
        });
        saved.push({ ...change, month: snapshot.focusMonth });
      }
      toast(`Re-split ${fmtNum(Math.round(plan.gapMinutes))} open capacity minutes.`, true);
      dom.buyerTrendStatus.textContent = 'Open target gap re-split to active/rising buyers.';
      renderAll();
    } catch (err) {
      const rollbackErrors = [];
      for (const change of saved.reverse()) {
        try {
          await upsertTargetEntry({
            unitId: state.unitId,
            customerId: change.customerId,
            departmentId: change.departmentId,
            month: change.month,
            qty: change.oldQty,
            sam: change.sam,
            reason: 'Rollback after incomplete trend gap re-split'
          });
        } catch (rollbackErr) {
          rollbackErrors.push(rollbackErr.message);
        }
      }
      const suffix = rollbackErrors.length ? ` Rollback incomplete: ${rollbackErrors.join('; ')}` : '';
      const message = `${err.message}${suffix}`;
      dom.buyerTrendStatus.textContent = message;
      toast(`Re-split failed: ${message}`, false);
      renderAll();
    } finally {
      dom.resplitGapButton.disabled = false;
      renderBuyerTrends();
    }
  }

  // ---------- TEAM × MONTH MATRIX ----------

  function merchantForCustomerDept(customerId, departmentId) {
    const map = state.buyerMerchant || {};
    const exact = map[deptKeyFor(customerId, departmentId)];
    if (exact) return exact.name;
    const prefix = `${customerId || ''}::`;
    for (const k of Object.keys(map)) {
      if (k.indexOf(prefix) === 0) return map[k].name;
    }
    return '';
  }

  function shortMonthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return `${MONTH_NAMES[m - 1] || ''}-${String(y).slice(2)}`;
  }

  function matrixFyStart() {
    return state.matrixFy || activeFy() || String(currentFyStart());
  }

  function matrixColumns() {
    const fy = matrixFyStart();
    const months = fyMonths(Number(fy));
    const mf = state.monthFilter || '';
    // A specific month selected (while following the top FY) → single-month column
    if (!state.matrixFy && mf && !mf.startsWith('fy:')) {
      return [{ key: mf, label: shortMonthLabel(mf), months: [mf] }];
    }
    const g = state.matrixGranularity || 'month';
    if (g === 'year') return [{ key: 'fy', label: 'FY Total', months }];
    if (g === 'quarter') {
      return [
        { key: 'q1', label: 'Q1 · Apr–Jun', months: months.slice(0, 3) },
        { key: 'q2', label: 'Q2 · Jul–Sep', months: months.slice(3, 6) },
        { key: 'q3', label: 'Q3 · Oct–Dec', months: months.slice(6, 9) },
        { key: 'q4', label: 'Q4 · Jan–Mar', months: months.slice(9, 12) },
      ];
    }
    return months.map((m) => ({ key: m, label: shortMonthLabel(m), months: [m] }));
  }

  // merchant name -> buyerKey -> { label, cells: { 'YYYY-MM': {t,b,i} } }
  function matrixAggregate() {
    const data = new Map();
    const ensure = (merchant, buyerKey, label, month) => {
      if (!data.has(merchant)) data.set(merchant, new Map());
      const buyers = data.get(merchant);
      if (!buyers.has(buyerKey)) buyers.set(buyerKey, { label, cells: {} });
      const buyer = buyers.get(buyerKey);
      if (!buyer.cells[month]) buyer.cells[month] = { t: 0, b: 0, i: 0 };
      return buyer.cells[month];
    };
    const buyerLabel = (cid, did, fb) => {
      const b = customerName(cid, fb || '');
      const d = did ? deptDisplayName(cid, did, '') : '';
      return d && d !== '—' ? `${b} · ${d}` : b;
    };
    state.targets.forEach((t) => {
      if (!unitMatches(t.unitId) || !targetVisible(t) || !targetRowAllowed(t)) return;
      if (!t.month || t.month === 'undated') return;
      const merchant = merchantForCustomerDept(t.customerId, t.departmentId) || 'Unassigned';
      ensure(merchant, deptKeyFor(t.customerId, t.departmentId),
        buyerLabel(t.customerId, t.departmentId), t.month).t += t.qty;
    });
    state.orders.forEach((o) => {
      if (!orderRowAllowed(o)) return;
      if (!o.month || o.month === 'undated') return;
      const did = orderDeptId(o);
      const merchant = merchantForCustomerDept(o.customerId, did) || 'Unassigned';
      const cell = ensure(merchant, deptKeyFor(o.customerId, did || ''),
        buyerLabel(o.customerId, did || '', o.buyerName || ''), o.month);
      cell[o.kind === 'booked' ? 'b' : 'i'] += o.qty;
    });
    return data;
  }

  function matrixPeriodSum(buyers, months) {
    let t = 0, b = 0, i = 0;
    months.forEach((m) => buyers.forEach((buy) => {
      const c = buy.cells[m];
      if (c) { t += c.t; b += c.b; i += c.i; }
    }));
    return { t, b, i };
  }

  function matrixMetricVal(sum, metric) {
    if (metric === 'target') return sum.t;
    if (metric === 'booked') return sum.b;
    if (metric === 'inquiry') return sum.i;
    return Math.max(0, sum.t - sum.b - sum.i); // open
  }

  function matrixCellHtml(cur, ly, metric, yoy, sticky = false) {
    const open = Math.max(0, cur.t - cur.b - cur.i);
    const stickyCls = sticky ? 'sticky right-0 z-10 border-l border-slate-200 bg-white group-hover:bg-slate-50' : '';
    const lyHtml = (ly) => {
      if (!yoy || !ly) return '';
      if (!ly.t && !ly.b && !ly.i) return ''; // no last-year data → hide LY row
      const lv = metric === 'all'
        ? `<span class="text-indigo-400">${fmtNum(ly.t)}</span>·<span class="text-emerald-400">${fmtNum(ly.b)}</span>·<span class="text-amber-400">${fmtNum(ly.i)}</span>·<span class="text-slate-400">${fmtNum(Math.max(0, ly.t - ly.b - ly.i))}</span>`
        : fmtNum(matrixMetricVal(ly, metric));
      return `<div class="tabular-nums text-[10px] leading-4 text-slate-400 whitespace-nowrap">LY ${lv}</div>`;
    };
    if (metric !== 'all') {
      const v = metric === 'target' ? cur.t : metric === 'booked' ? cur.b : metric === 'inquiry' ? cur.i : open;
      return `<td class="px-3 py-2 text-right align-top border border-slate-200 ${stickyCls}">
        <div class="font-bold text-[13px] tabular-nums text-slate-800">${fmtNum(v)}</div>${lyHtml(ly)}</td>`;
    }
    const row = (label, labelCls, val, valCls) =>
      `<div class="flex items-baseline justify-between gap-3 text-[11px] leading-tight"><span class="${labelCls}">${label}</span><span class="font-semibold ${valCls} tabular-nums">${fmtNum(val)}</span></div>`;
    const html = `<div class="min-w-[96px] text-left space-y-0.5">
      ${row('Tgt', 'text-slate-400', cur.t, 'text-slate-700')}
      ${row('Bk', 'text-emerald-500', cur.b, 'text-emerald-700')}
      ${row('Inq', 'text-amber-500', cur.i, 'text-amber-700')}
      ${row('Opn', 'text-indigo-400', open, 'text-indigo-700')}
    </div>${lyHtml(ly)}`;
    return `<td class="px-3 py-2 text-center align-top border border-slate-200 ${stickyCls}">${html}</td>`;
  }

  function renderTeamMatrixInto(root) {
    const fy = matrixFyStart();
    const fyLabel = `FY ${fy}-${String((Number(fy) + 1) % 100).padStart(2, '0')}`;
    const cols = matrixColumns();
    const data = matrixAggregate();
    const metric = state.matrixMetric || 'all';
    const yoy = !!state.matrixYoy;
    const gran = state.matrixGranularity || 'month';
    const lyMonths = (months) => months.map((m) => shiftMonthKey(m, -12));
    const allFyMonths = fyMonths(Number(fy));
    const showFyTotal = gran !== 'year';

    const pill = (active) => `px-3 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer transition ${active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`;
    const grp = (label, opts, current, attr) => `
      <div class="flex items-center gap-1">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">${label}</span>
        ${opts.map(([v, txt]) => `<button type="button" data-${attr}="${v}" class="${pill(current === v)}">${txt}</button>`).join('')}
      </div>`;

    // FY selector — defaults to following the top-bar FY filter
    const allM = allMonthsList();
    const yrs = allM.map((m) => Number(m.slice(0, 4)));
    const minY = yrs.length ? Math.min(...yrs) - 1 : new Date().getFullYear() - 1;
    const maxY = yrs.length ? Math.max(...yrs) : new Date().getFullYear() + 1;
    const fyOptions =
      `<option value="" ${!state.matrixFy ? 'selected' : ''}>${fyLabel} (top)</option>` +
      Array.from({ length: maxY - minY + 1 }, (_, i) => minY + i)
        .map((y) => `<option value="${y}" ${String(y) === state.matrixFy ? 'selected' : ''}>FY ${y}-${String((y + 1) % 100).padStart(2, '0')}</option>`).join('');

    const merchants = [...data.keys()].sort((a, b) => a.localeCompare(b));

    const quarterSub = (col) => {
      if (gran !== 'month' || col.months.length !== 1) return '';
      const idx = allFyMonths.indexOf(col.months[0]);
      return idx >= 0 ? `Q${Math.floor(idx / 3) + 1}` : '';
    };
    const headCells = cols.map((c) => {
      const q = quarterSub(c);
      return `<th class="py-2.5 px-3 font-semibold text-[11px] text-center min-w-[104px] border border-slate-200">${escapeHtml(c.label)}${q ? `<div class="text-[10px] text-slate-400 font-normal normal-case">${q}</div>` : ''}</th>`;
    }).join('')
      + (showFyTotal ? '<th class="py-2.5 px-3 font-semibold text-[11px] text-center min-w-[104px] border border-slate-200 sticky right-0 z-10 bg-slate-50">FY Total</th>' : '');

    const renderRow = (labelHtml, buyers, isTeam, name) => {
      const cells = cols.map((c) => {
        const cur = matrixPeriodSum(buyers, c.months);
        const ly = yoy ? matrixPeriodSum(buyers, lyMonths(c.months)) : null;
        return matrixCellHtml(cur, ly, metric, yoy);
      }).join('');
      const fyCur = showFyTotal ? matrixPeriodSum(buyers, allFyMonths) : null;
      const fyLy = showFyTotal && yoy ? matrixPeriodSum(buyers, lyMonths(allFyMonths)) : null;
      const fyCell = showFyTotal ? matrixCellHtml(fyCur, fyLy, metric, yoy, true) : '';
      const arrow = isTeam
        ? `<button type="button" data-tm-toggle="${escapeHtml(name)}" class="inline-flex items-center justify-center w-5 h-5 mr-1.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">${state.matrixCollapsed.has(name) ? '▸' : '▾'}</button>`
        : '<span class="inline-block w-5 mr-1.5"></span>';
      return `
        <tr class="${isTeam ? 'border-b border-slate-200 group' : 'border-b border-slate-100 group'} hover:bg-slate-50">
          <td class="py-2 px-4 border border-slate-200 sticky left-0 bg-white z-10 whitespace-nowrap ${isTeam ? 'font-bold text-slate-800 text-[13px]' : 'text-slate-500 pl-10 text-[12px]'}">
            ${arrow}${labelHtml}
            ${isTeam ? `<span class="block text-[10px] font-normal text-slate-400">${buyers.length} buyer/dept</span>` : ''}
          </td>
          ${cells}${fyCell}
        </tr>`;
    };

    let bodyRows = '';
    merchants.forEach((mName) => {
      const buyersMap = data.get(mName);
      const buyers = [...buyersMap.values()].sort((a, b) => a.label.localeCompare(b.label));
      bodyRows += renderRow(escapeHtml(mName), buyers, true, mName);
      if (!state.matrixCollapsed.has(mName)) {
        buyers.forEach((buy) => {
          bodyRows += renderRow(escapeHtml(buy.label), [buy], false);
        });
      }
    });
    if (!bodyRows) bodyRows = `<tr><td colspan="${cols.length + 2}" class="py-8 text-center text-xs text-slate-400">No team data for ${fyLabel}.</td></tr>`;

    // All Teams Total footer — aggregate every buyer under every merchant
    const allBuyers = [];
    merchants.forEach((m) => data.get(m).forEach((b) => allBuyers.push(b)));
    const footCells = cols.map((c) => {
      const cur = matrixPeriodSum(allBuyers, c.months);
      const ly = yoy ? matrixPeriodSum(allBuyers, lyMonths(c.months)) : null;
      return matrixCellHtml(cur, ly, metric, yoy);
    }).join('');
    const footFy = showFyTotal ? matrixCellHtml(matrixPeriodSum(allBuyers, allFyMonths), yoy ? matrixPeriodSum(allBuyers, lyMonths(allFyMonths)) : null, metric, yoy, true).replace('bg-white group-hover:bg-slate-50', 'bg-slate-50') : '';

    root.innerHTML = `
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mb-3">
        <div class="mr-auto">
          <h2 class="text-base font-bold text-slate-900">Consolidated Team × Month Performance Matrix (${fyLabel})</h2>
          <p class="text-xs text-slate-400 mt-0.5">Left: Team Name • Top: Financial Year Months • Each Cell: Target, Booked, Inquiry &amp; Open Capacity</p>
        </div>
        <label class="flex items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">FY</span>
          <select data-tm-fy class="px-2.5 py-1.5 text-xs border border-line rounded-lg bg-white text-slate-700 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500">${fyOptions}</select>
        </label>
        ${grp('View', [['month', 'Month-wise'], ['quarter', 'Quarter-wise (3M)'], ['year', 'Yearly View']], gran, 'tm-g')}
        ${grp('Metric', [['all', 'All 4 Metrics'], ['target', 'Target'], ['booked', 'Booked'], ['inquiry', 'Inquiry'], ['open', 'Open']], metric, 'tm-m')}
        <button type="button" data-tm-yoy class="px-3 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer transition ${yoy ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">Compare Last Year (YoY)</button>
        <button type="button" data-tm-xlsx class="px-3 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer transition bg-emerald-600 text-white hover:bg-emerald-700">Export Excel</button>
        <button type="button" data-tm-pdf class="px-3 py-1.5 text-[11px] font-bold rounded-lg cursor-pointer transition bg-red-600 text-white hover:bg-red-700">Export PDF</button>
      </div>
      ${metric === 'all' ? `<div class="flex flex-wrap items-center gap-4 mb-2 text-[10px] font-semibold text-slate-500">
        <span><i class="inline-block w-2 h-2 rounded-full bg-slate-400 mr-1"></i>Target Offer</span>
        <span><i class="inline-block w-2 h-2 rounded-full bg-emerald-500 mr-1"></i>Booked (Confirmed)</span>
        <span><i class="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1"></i>Buyer Inquiry</span>
        <span><i class="inline-block w-2 h-2 rounded-full bg-indigo-400 mr-1"></i>Open Capacity (Target − Booked − Inquiry)</span>
      </div>` : ''}
      <div class="overflow-x-auto">
        <table class="w-full text-[13px] border-collapse">
          <thead>
            <tr class="text-[11px] uppercase tracking-wider text-slate-400 bg-slate-50">
              <th class="py-2.5 px-4 font-semibold text-left sticky left-0 bg-slate-50 z-10 min-w-[200px] border border-slate-200">Team name</th>
              ${headCells}
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
          <tfoot>
            <tr class="border-t-2 border-line bg-slate-50 font-bold text-slate-800">
              <td class="py-2.5 px-4 border border-slate-200 sticky left-0 bg-slate-50 z-10">All Teams Total</td>
              ${footCells}${footFy}
            </tr>
          </tfoot>
        </table>
      </div>`;

    root.querySelectorAll('[data-tm-g]').forEach((b) => b.addEventListener('click', () => {
      state.matrixGranularity = b.dataset.tmG; renderAll();
    }));
    root.querySelectorAll('[data-tm-m]').forEach((b) => b.addEventListener('click', () => {
      state.matrixMetric = b.dataset.tmM; renderAll();
    }));
    const fySel = root.querySelector('[data-tm-fy]');
    if (fySel) fySel.addEventListener('change', () => { state.matrixFy = fySel.value; renderTeamMatrix(); });
    const yoyBtn = root.querySelector('[data-tm-yoy]');
    if (yoyBtn) yoyBtn.addEventListener('click', () => { state.matrixYoy = !state.matrixYoy; renderAll(); });
    const xlsxBtn = root.querySelector('[data-tm-xlsx]');
    if (xlsxBtn) xlsxBtn.addEventListener('click', exportReportExcel);
    const pdfBtn = root.querySelector('[data-tm-pdf]');
    if (pdfBtn) pdfBtn.addEventListener('click', exportReportPdf);
    root.querySelectorAll('[data-tm-toggle]').forEach((b) => b.addEventListener('click', () => {
      const n = b.dataset.tmToggle;
      if (state.matrixCollapsed.has(n)) state.matrixCollapsed.delete(n); else state.matrixCollapsed.add(n);
      renderTeamMatrix();
    }));
  }

  function renderTeamMatrix() {
    document.querySelectorAll('.tm-root').forEach(renderTeamMatrixInto);
  }

  function renderReport() {
    populateReportFilters();
    const yoy = state.repYoy;
    const opts = { buyerId: state.repBuyer || undefined, deptId: state.repDept || undefined, includePast: true, includeArchived: true };
    const months = allMonthsList().filter(fyOk);

    const th = (label, extra) => `<th class="py-2.5 px-4 font-semibold text-right ${extra || ''}">${label}</th>`;
    dom.reportTableHead.innerHTML = `
      <tr class="text-left text-[11px] uppercase tracking-wider text-slate-400 border-b border-line bg-slate-50">
        <th class="py-2.5 px-4 font-semibold">Month</th>
        <th class="py-2.5 px-4 font-semibold text-right">Target Offer</th>
        ${yoy ? '<th class="py-2.5 px-4 font-semibold text-right text-slate-400">LY Target</th>' : ''}
        <th class="py-2.5 px-4 font-semibold text-right">Booked</th>
        ${yoy ? '<th class="py-2.5 px-4 font-semibold text-right text-slate-400">LY Booked</th><th class="py-2.5 px-4 font-semibold text-right text-slate-400">YoY Growth %</th>' : ''}
        <th class="py-2.5 px-4 font-semibold text-right">Inquiry</th>
        <th class="py-2.5 px-4 font-semibold text-right">Open (Target − Booked − Inquiry)</th>
        <th class="py-2.5 px-4 font-semibold text-right">Booked %</th>
      </tr>`;

    const totals = { target: 0, lyTarget: 0, booked: 0, lyBooked: 0, inquiry: 0, open: 0 };
    dom.reportTableBody.innerHTML = months.map((m) => {
      const t = monthTotals(m, opts);
      const ly = yoy ? monthTotals(shiftMonthKey(m, -12), { ...opts, skipFy: true }) : null;
      const yoyPct = ly && ly.booked > 0 ? `${t.booked >= ly.booked ? '+' : ''}${Math.round(((t.booked - ly.booked) / ly.booked) * 100)}%` : '—';
      totals.target += t.target; totals.booked += t.booked; totals.inquiry += t.inquiry; totals.open += t.open;
      if (ly) { totals.lyTarget += ly.target; totals.lyBooked += ly.booked; }
      const pct = t.target > 0 ? `${Math.round((t.booked / t.target) * 100)}%` : (t.booked > 0 ? '—' : '0%');
      const neg = t.open === 0 && t.booked > t.target;
      return `
      <tr class="hover:bg-slate-50">
        <td class="py-2.5 px-4 font-semibold text-slate-800">${monthLabel(m)}</td>
        <td class="py-2.5 px-4 text-right tabular-nums text-slate-700">${fmtNum(t.target)}</td>
        ${yoy ? `<td class="py-2.5 px-4 text-right tabular-nums text-slate-400">${fmtNum(ly.target)}</td>` : ''}
        <td class="py-2.5 px-4 text-right tabular-nums text-emerald-600 font-semibold">${fmtNum(t.booked)}</td>
        ${yoy ? `<td class="py-2.5 px-4 text-right tabular-nums text-slate-400">${fmtNum(ly.booked)}</td><td class="py-2.5 px-4 text-right tabular-nums ${t.booked >= ly.booked ? 'text-emerald-600' : 'text-red-600'} font-semibold">${yoyPct}</td>` : ''}
        <td class="py-2.5 px-4 text-right tabular-nums text-amber-600 font-semibold">${fmtNum(t.inquiry)}</td>
        <td class="py-2.5 px-4 text-right tabular-nums font-bold ${neg ? 'text-red-600' : 'text-indigo-600'}">${fmtNum(t.open)}${neg ? ' ⚠' : ''}</td>
        <td class="py-2.5 px-4 text-right tabular-nums text-slate-600">${pct}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="py-6 text-center text-xs text-slate-400">No months in the selected FY.</td></tr>';

    const tPct = totals.target > 0 ? `${Math.round((totals.booked / totals.target) * 100)}%` : '—';
    dom.reportTableFoot.innerHTML = `
      <tr class="border-t-2 border-line bg-slate-50 font-bold text-slate-800">
        <td class="py-2.5 px-4">Total</td>
        <td class="py-2.5 px-4 text-right tabular-nums">${fmtNum(totals.target)}</td>
        ${yoy ? `<td class="py-2.5 px-4 text-right tabular-nums text-slate-400">${fmtNum(totals.lyTarget)}</td>` : ''}
        <td class="py-2.5 px-4 text-right tabular-nums text-emerald-600">${fmtNum(totals.booked)}</td>
        ${yoy ? `<td class="py-2.5 px-4 text-right tabular-nums text-slate-400">${fmtNum(totals.lyBooked)}</td><td class="py-2.5 px-4 text-right tabular-nums text-slate-400">—</td>` : ''}
        <td class="py-2.5 px-4 text-right tabular-nums text-amber-600">${fmtNum(totals.inquiry)}</td>
        <td class="py-2.5 px-4 text-right tabular-nums text-indigo-600">${fmtNum(totals.open)}</td>
        <td class="py-2.5 px-4 text-right tabular-nums text-slate-600">${tPct}</td>
      </tr>`;
  }

  // ---------- REPORT EXPORT (EXCEL / PDF) ----------

  function exportReportDataset() {
    const fy = matrixFyStart();
    const fyLabel = `FY ${fy}-${String((Number(fy) + 1) % 100).padStart(2, '0')}`;
    const months = fyMonths(Number(fy));
    const monthIdx = new Map(months.map((m, i) => [m, i]));
    const repB = state.repBuyer || '';
    const repD = state.repDept || '';
    const data = matrixAggregate();

    const blankMonths = () => months.map(() => ({ t: 0, b: 0, i: 0 }));
    const addCell = (arr, idx, c) => { arr[idx].t += c.t; arr[idx].b += c.b; arr[idx].i += c.i; };
    const openOf = (s) => Math.max(0, s.t - s.b - s.i);

    const monthAgg = blankMonths();
    const teamAgg = new Map();
    const buyerAgg = new Map();
    const detailRows = [];

    data.forEach((buyersMap, team) => {
      if (!teamAgg.has(team)) teamAgg.set(team, blankMonths());
      const tArr = teamAgg.get(team);
      buyersMap.forEach((buy, bKey) => {
        const [cid, did] = String(bKey).split('::');
        if (repB && cid !== repB) return;
        if (repD && did !== repD) return;
        const aKey = `${team}|${cid}|${did}`;
        if (!buyerAgg.has(aKey)) {
          buyerAgg.set(aKey, {
            team,
            buyer: customerName(cid, ''),
            dept: did ? deptDisplayName(cid, did, '') : '—',
            cells: blankMonths()
          });
        }
        const bArr = buyerAgg.get(aKey).cells;
        months.forEach((m) => {
          const c = buy.cells[m];
          if (!c) return;
          const idx = monthIdx.get(m);
          if (idx === undefined) return;
          addCell(monthAgg, idx, c);
          addCell(tArr, idx, c);
          addCell(bArr, idx, c);
          detailRows.push({
            team, buyer: customerName(cid, ''),
            dept: did ? deptDisplayName(cid, did, '') : '—',
            month: monthLabel(m), t: c.t, b: c.b, i: c.i, o: openOf(c)
          });
        });
      });
    });

    const sumArr = (arr) => arr.reduce((s, c) => ({ t: s.t + c.t, b: s.b + c.b, i: s.i + c.i }), { t: 0, b: 0, i: 0 });

    // Department-wise aggregation: group buyer·dept cells by Department + Buyer
    const deptAgg = new Map(); // 'dept::buyer' -> { dept, buyer, cells }
    buyerAgg.forEach((b) => {
      const k = `${b.dept}::${b.buyer}`;
      if (!deptAgg.has(k)) deptAgg.set(k, { dept: b.dept, buyer: b.buyer, cells: blankMonths() });
      const cells = deptAgg.get(k).cells;
      b.cells.forEach((c, i) => addCell(cells, i, c));
    });

    return { fy, fyLabel, months, monthAgg, teamAgg, buyerAgg, deptAgg, detailRows, sumArr, openOf };
  }

  function exportReportExcel() {
    const ds = exportReportDataset();
    if (!ds.detailRows.length) {
      toast('No data to export for the selected filters.', false);
      return;
    }
    const file = `capacity-report-${ds.fy}.xlsx`;
    const metricRow = (label, s) => [label, '', '', 'FY Total', s.t, s.b, s.i, ds.openOf(s)];

    const buyerAoa = [
      ['Team', 'Buyer', 'Department', 'Month', 'Offer', 'Booked', 'Enquiry', 'Open'],
      ...ds.detailRows.map((r) => [r.team, r.buyer, r.dept, r.month, r.t, r.b, r.i, r.o]),
      metricRow('TOTAL', ds.sumArr(ds.monthAgg))
    ];
    const teamAoa = [
      ['Team', 'Month', 'Offer', 'Booked', 'Enquiry', 'Open'],
      ...[...ds.teamAgg.entries()].flatMap(([team, arr]) =>
        ds.months.map((m, i) => [team, monthLabel(m), arr[i].t, arr[i].b, arr[i].i, ds.openOf(arr[i])])
      ),
      ['TOTAL', 'FY Total', ...(() => { const s = ds.sumArr(ds.monthAgg); return [s.t, s.b, s.i, ds.openOf(s)]; })()]
    ];
    const summaryAoa = [
      ['Month', 'Offer', 'Booked', 'Enquiry', 'Open'],
      ...ds.months.map((m, i) => {
        const s = ds.monthAgg[i];
        return [monthLabel(m), s.t, s.b, s.i, ds.openOf(s)];
      }),
      ['TOTAL', ...(() => { const s = ds.sumArr(ds.monthAgg); return [s.t, s.b, s.i, ds.openOf(s)]; })()]
    ];

    if (window.XLSX) {
      const wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(buyerAoa), 'Buyer Wise');
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(teamAoa), 'Team Wise');
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(summaryAoa), 'Summary');
      window.XLSX.writeFile(wb, file);
      toast(`Excel exported: ${file}`, true);
      return;
    }
    // Fallback: CSV of the summary sheet
    const csv = summaryAoa.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = file.replace(/\.xlsx$/, '.csv');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    toast('XLSX library unavailable — downloaded CSV summary instead.', true);
  }

  function exportReportPdf() {
    const JsPDF = window.jspdf?.jsPDF;
    if (!JsPDF) {
      toast('PDF export unavailable — jsPDF did not load. Refresh and retry.', false);
      return;
    }
    const ds = exportReportDataset();
    if (!ds.detailRows.length) {
      toast('No data to export for the selected filters.', false);
      return;
    }
    const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(`Capacity Report — ${ds.fyLabel}`, 14, 12);
    doc.setFontSize(9);
    doc.setTextColor(110);
    const filterNote = [
      state.repBuyer ? `Buyer: ${customerName(state.repBuyer, '')}` : '',
      state.repDept ? `Dept: ${deptDisplayName(state.repDept, '', '') || state.repDept}` : ''
    ].filter(Boolean).join(' • ');
    doc.text(`Generated ${new Date().toLocaleString('en-IN')} • ${filterNote || 'All buyers & departments'}`, 14, 18);

    const metricCols = (s) => [s.t, s.b, s.i, ds.openOf(s)];

    doc.autoTable({
      startY: 24,
      head: [['Month', 'Offer', 'Booked', 'Enquiry', 'Open']],
      body: [
        ...ds.months.map((m, i) => [monthLabel(m), ...ds.monthAgg[i] && metricCols(ds.monthAgg[i])]),
        ['TOTAL', ...metricCols(ds.sumArr(ds.monthAgg))]
      ],
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
      bodyStyles: { fontSize: 9 },
      didDrawPage: () => {}
    });

    const buyerTotals = [...ds.buyerAgg.values()].map((b) => {
      const s = ds.sumArr(b.cells);
      return [b.buyer, b.dept, s.t, s.b, s.i, ds.openOf(s)];
    }).sort((a, b2) => a[0].localeCompare(b2[0]));
    const buyerSum = ds.sumArr(ds.monthAgg);
    buyerTotals.push(['TOTAL', '', buyerSum.t, buyerSum.b, buyerSum.i, ds.openOf(buyerSum)]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8,
      head: [['Buyer', 'Department', 'Offer', 'Booked', 'Enquiry', 'Open']],
      body: buyerTotals,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
      bodyStyles: { fontSize: 8 }
    });

    const teamTotals = [...ds.teamAgg.entries()].map(([team, arr]) => {
      const s = ds.sumArr(arr);
      return [team, s.t, s.b, s.i, ds.openOf(s)];
    }).sort((a, b2) => a[0].localeCompare(b2[0]));
    teamTotals.push(['TOTAL', buyerSum.t, buyerSum.b, buyerSum.i, ds.openOf(buyerSum)]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 8,
      head: [['Team', 'Offer', 'Booked', 'Enquiry', 'Open']],
      body: teamTotals,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
      bodyStyles: { fontSize: 9 }
    });

    doc.save(`capacity-report-${ds.fy}.pdf`);
    toast(`PDF exported: capacity-report-${ds.fy}.pdf`, true);
  }

  // ---------- EVENTS ----------

  function bindStaticEvents() {
    let liningResizeFrame = 0;
    window.addEventListener('resize', () => {
      if (liningResizeFrame) cancelAnimationFrame(liningResizeFrame);
      liningResizeFrame = requestAnimationFrame(() => {
        liningResizeFrame = 0;
        renderCards();
      });
    });
    dom.liningUnitView.addEventListener('click', () => {
      state.liningView = 'unit';
      state.liningSelectedKey = '';
      renderCards();
    });
    dom.liningDepartmentView.addEventListener('click', () => {
      state.liningView = 'dept';
      state.liningSelectedKey = '';
      renderCards();
    });
    dom.plannerCardsZone.addEventListener('click', (event) => {
      const row = event.target.closest('[data-lining-row]');
      if (!row || row.dataset.liningRow === state.liningSelectedKey) return;
      state.liningSelectedKey = row.dataset.liningRow;
      renderCards();
    });
    [
      [dom.teamMultiOptions, 'merchantIds'],
      [dom.buyerMultiOptions, 'buyerIds'],
      [dom.unitMultiOptions, 'unitIds']
    ].forEach(([container, stateKey]) => {
      container.addEventListener('change', (event) => {
        const checkbox = event.target.closest('input[data-multi-filter]');
        if (!checkbox) return;
        const selected = state[stateKey];
        if (checkbox.checked && !selected.includes(checkbox.value)) selected.push(checkbox.value);
        if (!checkbox.checked) state[stateKey] = selected.filter((id) => id !== checkbox.value);
        if (stateKey === 'merchantIds') state.merchantId = '';
        renderMultiFilterOptions();
        renderAll();
      });
    });
    dom.clearMultiFilters.addEventListener('click', () => {
      state.merchantIds = [];
      state.merchantId = '';
      state.buyerIds = [];
      state.unitIds = [];
      renderMultiFilterOptions();
      renderAll();
    });
    dom.unitSelect.addEventListener('change', updateOfferCapacityPreview);
    dom.bulkYearSelect.addEventListener('change', () => setOfferFinancialYear(dom.bulkYearSelect.value));
    dom.showUnitBreakup.addEventListener('change', () => {
      dom.offerUnitBreakup.classList.toggle('hidden', !dom.showUnitBreakup.checked);
      updateOfferCapacityPreview();
    });
    dom.offerUnitBreakupContent.addEventListener('click', (event) => {
      const button = event.target.closest('[data-use-unit]');
      if (!button) return;
      dom.unitSelect.value = button.dataset.useUnit;
      updateOfferCapacityPreview();
    });
    dom.headerUnitSelect.addEventListener('change', () => {
      setPlannerUnit(dom.headerUnitSelect.value);
    });
    dom.merchantSelect.addEventListener('change', () => {
      state.merchantId = dom.merchantSelect.value;
      renderAll();
    });
    dom.myBookingsOnly.addEventListener('change', () => {
      state.myBookingsOnly = dom.myBookingsOnly.checked;
      renderAll();
    });
    dom.cardSearch.addEventListener('input', () => {
      state.search = dom.cardSearch.value;
      dom.annualSearch.value = state.search;
      renderCards();
      renderAnnualSchedule();
    });
    dom.annualStatusFilter.addEventListener('change', () => {
      renderAnnualSchedule();
      renderCards();
    });
    dom.showMonthlyPaceToggle.addEventListener('change', renderAnnualSchedule);
    dom.applyAnnualRange.addEventListener('click', () => {
      const from = dom.annualFromMonth.value;
      const to = dom.annualToMonth.value;
      const baseMonths = fyMonths(Number(dom.fyFilter.value) || currentFyStart());
      if (!baseMonths.includes(from) || !baseMonths.includes(to) || from > to) {
        toast('Choose a start month that is on or before the end month.', false);
        return;
      }
      state.annualFrom = from;
      state.annualTo = to;
      renderAll();
    });
    dom.resetAnnualRange.addEventListener('click', () => {
      const months = defaultAnnualRange();
      state.annualFrom = months[0] || '';
      state.annualTo = months[months.length - 1] || '';
      state.search = '';
      dom.annualFromMonth.value = state.annualFrom;
      dom.annualToMonth.value = state.annualTo;
      dom.annualSearch.value = '';
      dom.cardSearch.value = '';
      dom.annualStatusFilter.value = 'all';
      renderAll();
    });
    dom.annualSearch.addEventListener('input', () => {
      state.search = dom.annualSearch.value;
      dom.cardSearch.value = state.search;
      renderCards();
      renderAnnualSchedule();
    });
    dom.groupBySelect.addEventListener('change', () => {
      state.scheduleGroup = dom.groupBySelect.value;
      renderAll();
    });
    dom.headerMonthFilter.addEventListener('change', () => {
      state.monthFilter = dom.headerMonthFilter.value;
      state.focusedMonth = /^\d{4}-\d{2}$/.test(state.monthFilter) ? state.monthFilter : currentMonthKey();
      if ([...dom.capacityBriefingMonth.options].some((o) => o.value === state.focusedMonth)) {
        dom.capacityBriefingMonth.value = state.focusedMonth;
      }
      renderAll();
      renderCapacityBriefing(true);
    });
    dom.fyFilter.addEventListener('change', () => {
      state.fyFilter = dom.fyFilter.value;
      state.monthFilter = state.fyFilter ? `fy:${state.fyFilter}` : '';
      const months = defaultAnnualRange();
      state.annualFrom = months[0] || '';
      state.annualTo = months[months.length - 1] || '';
      setOfferFinancialYear(state.fyFilter || currentFyStart(), false);
      renderAll();
    });
    dom.repBuyerFilter.addEventListener('change', () => {
      state.repBuyer = dom.repBuyerFilter.value;
      renderReport();
    });
    dom.repDeptFilter.addEventListener('change', () => {
      state.repDept = dom.repDeptFilter.value;
      renderReport();
    });
    dom.repYoy.addEventListener('change', () => {
      state.repYoy = dom.repYoy.checked;
      renderReport();
    });
    dom.exportExcelBtn.addEventListener('click', exportReportExcel);
    dom.exportPdfBtn.addEventListener('click', exportReportPdf);
    dom.headerExportExcelBtn.addEventListener('click', exportReportExcel);
    dom.headerExportPdfBtn.addEventListener('click', exportReportPdf);
    dom.createClubBtn.addEventListener('click', () => {
      const name = dom.clubNameInput.value.trim();
      state.clubs.push({
        id: `club-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name || `Club ${state.clubs.length + 1}`,
        members: []
      });
      dom.clubNameInput.value = '';
      renderAll();
    });
    dom.clubViewTeam.addEventListener('click', () => setClubView('team'));
    dom.clubViewMonth.addEventListener('click', () => setClubView('month'));
    dom.clubViewQuarter.addEventListener('click', () => setClubView('quarter'));

    // Capacity Offer Form drawer
    dom.openOfferForm.addEventListener('click', openOfferDrawer);
    dom.closeOfferForm.addEventListener('click', closeOfferDrawer);
    dom.offerBackdrop.addEventListener('click', closeOfferDrawer);
    dom.openCapacityInfo.addEventListener('click', () => {
      const month = /^\d{4}-\d{2}$/.test(state.monthFilter) ? state.monthFilter : state.focusedMonth;
      if ([...dom.capacityBriefingMonth.options].some((o) => o.value === month)) dom.capacityBriefingMonth.value = month;
      dom.capacityBriefingBuyer.value = dom.bulkBuyerSelect.value || '';
      renderCapacityBriefing(true);
    });
    dom.closeCapacityInfo.addEventListener('click', closeCapacityBriefing);
    dom.capacityInfoModal.addEventListener('click', (e) => {
      if (e.target === dom.capacityInfoModal) closeCapacityBriefing();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dom.offerDrawer.classList.contains('hidden')) closeOfferDrawer();
      if (e.key === 'Escape' && !dom.capacityInfoModal.classList.contains('hidden')) closeCapacityBriefing();
    });
    dom.bulkBuyerSelect.addEventListener('change', () => {
      renderBulkDeptGrid();
      dom.capacityBriefingBuyer.value = dom.bulkBuyerSelect.value || '';
      dom.capacityBriefingMonth.value = dom.bulkMonthSelect.value || state.focusedMonth;
      updatePlanningSam();
      renderCapacityBriefing(true);
    });
    dom.bulkMonthSelect.addEventListener('change', () => {
      state.focusedMonth = dom.bulkMonthSelect.value;
      dom.capacityBriefingMonth.value = dom.bulkMonthSelect.value;
      renderBulkDeptGrid();
      updatePlanningSam();
      renderCapacityBriefing(true);
      renderBuyerTrends();
      updateOfferCapacityPreview();
    });
    [dom.capacityBriefingMonth, dom.capacityBriefingSeason, dom.capacityBriefingBuyer].forEach((select) => {
      select.addEventListener('change', () => renderCapacityBriefing(false));
    });
    dom.capacityPlanningSam.addEventListener('input', updateOfferCapacityPreview);
    dom.allowCapacityOverride.addEventListener('change', () => {
      dom.capacityOverrideReasonWrap.classList.toggle('hidden', !dom.allowCapacityOverride.checked);
      updateOfferCapacityPreview();
    });
    dom.bulkBuyerQty.addEventListener('input', updateOfferCapacityPreview);
    dom.bulkDeptGrid.addEventListener('input', updateOfferCapacityPreview);
    dom.bulkBuyerMonthGrid.addEventListener('input', updateOfferCapacityPreview);
    dom.bulkPeriodType.addEventListener('change', bulkPeriodChanged);
    dom.bulkQuarterSelect.addEventListener('change', () => { renderBulkDeptGrid(); syncBuyerQtyInputs(); updateOfferCapacityPreview(); });
    dom.bulkQfySelect.addEventListener('change', () => setOfferFinancialYear(dom.bulkQfySelect.value));
    dom.bulkFySelect.addEventListener('change', () => setOfferFinancialYear(dom.bulkFySelect.value));
    dom.bulkModeSelect.addEventListener('change', bulkModeChanged);
    dom.bulkSaveBtn.addEventListener('click', saveBulkFill);
    dom.resplitGapButton.addEventListener('click', resplitTrendGap);
    document.querySelectorAll('[data-trend-months]').forEach((button) => {
      button.addEventListener('click', () => {
        state.trendMonths = Number(button.dataset.trendMonths);
        renderBuyerTrends();
      });
    });

    // Click a card body → open Capacity Offer form with that buyer pre-selected
    dom.plannerCardsZone.querySelectorAll('.capacity-card').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button, input, select, textarea, a, .dept-filter-pill')) return;
        openOfferDrawer(cardBuyerId(el.dataset.cardKey));
      });
    });

    // card drag start (left zone cards)
    dom.plannerCardsZone.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.capacity-card');
      if (!card) return;
      e.dataTransfer.setData('text/plain', card.dataset.cardKey);
      e.dataTransfer.effectAllowed = 'move';
    });

    // view toggles
    dom.tabPlanner.addEventListener('click', () => setTab('planner'));
    dom.tabReport.addEventListener('click', () => setTab('report'));
    dom.viewBuyerWise.addEventListener('click', () => setViewMode('buyer'));
    dom.viewDeptWise.addEventListener('click', () => setViewMode('dept'));

    bindPlannerDrop();
    bindClubZoneDrop();
    dom.annualScheduleBody.addEventListener('pointerover', showAnnualTooltip);
    dom.annualScheduleBody.addEventListener('pointermove', moveAnnualTooltip);
    dom.annualScheduleBody.addEventListener('pointerout', hideAnnualTooltip);
    dom.annualScheduleBody.addEventListener('focusin', showAnnualTooltip);
    dom.annualScheduleBody.addEventListener('focusout', hideAnnualTooltip);
  }

  function setTab(tab) {
    state.activeTab = tab;
    const showSchedule = tab === 'planner';
    dom.plannerView.classList.remove('hidden');
    dom.reportView.classList.add('hidden');
    dom.scheduleViewSection.classList.toggle('hidden', !showSchedule);
    dom.matrixViewSection.classList.toggle('hidden', showSchedule);
    dom.tabPlanner.className = `rounded px-3 py-1.5 text-xs font-medium transition ${showSchedule ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`;
    dom.tabReport.className = `rounded px-3 py-1.5 text-xs font-medium transition ${!showSchedule ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`;
    dom.tabPlanner.setAttribute('aria-selected', String(showSchedule));
    dom.tabReport.setAttribute('aria-selected', String(!showSchedule));
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    dom.viewBuyerWise.className = `px-3 py-1 rounded-md transition cursor-pointer ${mode === 'buyer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
    dom.viewDeptWise.className = `px-3 py-1 rounded-md transition cursor-pointer ${mode === 'dept' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;
    renderCards();
    renderClubs();
  }

  function cacheDom() {
    [
      'merchantSelect', 'myBookingsOnly', 'tabPlanner', 'tabReport',
      'unitSelect',
      'headerUnitSelect', 'unitContextNotice',
      'coverageReport', 'plannerCardsZone', 'clubsZone',
      'liningSummary', 'liningCurveChart', 'liningRows', 'liningUnitView', 'liningDepartmentView',
      'viewBuyerWise', 'viewDeptWise', 'cardSearch', 'headerMonthFilter',
      'fyFilter', 'repBuyerFilter', 'repDeptFilter', 'repYoy',
      'exportExcelBtn', 'exportPdfBtn',
      'reportTableHead', 'reportTableFoot',
      'clubNameInput', 'createClubBtn', 'clubViewTeam', 'clubViewMonth', 'clubViewQuarter', 'reportTableBody',
      'plannerView', 'reportView', 'toast',
      'openOfferForm', 'offerDrawer', 'offerBackdrop', 'offerPanel', 'closeOfferForm',
      'openCapacityInfo', 'capacityInfoModal', 'closeCapacityInfo', 'capacityBriefingMonth',
      'capacityBriefingSeason', 'capacityBriefingBuyer', 'capacityBriefingContent',
      'scheduleViewSection', 'matrixViewSection', 'groupBySelect', 'unitBadge',
      'showMonthlyPaceToggle', 'headerExportExcelBtn', 'headerExportPdfBtn',
      'barTooltip', 'ttBuyer', 'ttStatusPill', 'ttDates', 'ttMerchant', 'ttNote',
      'ttTarget', 'ttBooked', 'ttInquiry', 'ttOpen', 'ttProducedMinutes', 'ttMonthlyAvg', 'ttMonthBreakdown', 'ttUtil',
      'annualScheduleRange',
      'annualRowCount', 'annualScheduleHead', 'annualScheduleBody', 'annualStatusFilter',
      'teamMultiSummary', 'teamMultiOptions', 'buyerMultiSummary', 'buyerMultiOptions',
      'unitMultiSummary', 'unitMultiOptions', 'multiFilterSelectionSummary', 'clearMultiFilters',
      'annualFromMonth', 'annualToMonth', 'applyAnnualRange', 'resetAnnualRange', 'annualSearch',
      'capacityPlanningSam', 'allowCapacityOverride', 'capacityOverrideReason',
      'capacityOverrideReasonWrap', 'offerCapacityPreview',
      'buyerTrendRange', 'buyerTrendSummary', 'buyerTrendDetails', 'buyerTrendStatus', 'resplitGapButton',
      'bulkYearSelect', 'bulkBuyerSelect', 'bulkMonthSelect', 'bulkModeSelect',
      'bulkBuyerQty', 'bulkBuyerQtyWrap', 'bulkDeptGridWrap', 'bulkDeptGrid', 'bulkSaveBtn', 'bulkStatus',
      'bulkPeriodType', 'bulkMonthWrap', 'bulkQuarterWrap', 'bulkQuarterSelect', 'bulkQfySelect',
      'bulkFyWrap', 'bulkFySelect', 'bulkBuyerMonthGrid',
      'showUnitBreakup', 'offerUnitBreakup', 'offerUnitBreakupContent'
    ].forEach((id) => { dom[id] = document.getElementById(id); });
  }

  async function init() {
    cacheDom();
    bindStaticEvents();
    try {
      await bootstrapTenant();
      await loadMasters();
      await loadCapacityData();
      state.ready = true;
      renderAll();
      setViewMode('buyer');
      setTab('planner');
    } catch (err) {
      toast(`Failed to load: ${err.message}`, false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
