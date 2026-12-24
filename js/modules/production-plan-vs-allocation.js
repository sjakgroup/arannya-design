(function() {
  const sectionId = 'production-plan-vs-allocation';
  const rootId = `${sectionId}-section`;
  const state = {
    activeScreen: 'production-plan-vs-allocation',
    data: null,
    rows: [],
    lineInventory: [],
    lastSyncedTenantUnitId: null,
    selectedFloorId: 'all',
    selectedUnitFilter: '',
    overviewView: 'matrix',
    matrixDetailView: 'schedule',
    dialogStatus: 'occupied',
    ppcDecisionAllocationId: '',
    resumeHoldId: '',
    matrixMonth: '',
    matrixFrom: '',
    matrixTo: '',
    matrixRangeActive: false,
    matrixSelectedLineId: '',
    matrixSelectedRowId: '',
    matrixStatus: 'all',
    matrixPage: 0,
    matrixPageSize: 25,
    matrixPrintSnapshot: null,
    misWorkbook: null,
    misSelectedSheet: '',
    misMonth: '2026-11',
    misFrom: '2026-11-01',
    misTo: '2026-11-30',
    misPrintActive: false,
    misImportId: 0,
    loading: false,
    loadPromise: null,
    ready: Promise.resolve(),
    linePlanReady: Promise.resolve(),
    markupError: null
  };
  let ppaHeaderTitleObserver = null;

  function getRoot() {
    if (state.activeScreen === 'line-plan') {
      return document.getElementById('ppa-line-plan-host') ||
        document.getElementById('line-plan-section');
    }
    return document.getElementById(rootId);
  }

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
      const value = record?.[field];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return fallback;
  }

  function numberValue(record, fields) {
    for (const field of fields) {
      const value = record?.[field];
      if (value === undefined || value === null || value === '') continue;
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
    return null;
  }

  function formatQuantity(value) {
    return Number.isFinite(value)
      ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)
      : '—';
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  }

  function allocationQuantity(allocation) {
    return numberValue(allocation, [
      'allocated_quantity',
      'allocation_quantity',
      'alloc_qty',
      'allocated_qty',
      'quantity',
      'order_quantity'
    ]) || 0;
  }

  function planQuantity(plan) {
    return numberValue(plan, ['order_quantity', 'planned_quantity', 'quantity']);
  }

  function parseLineNumber(value) {
    const match = String(value ?? '').match(/\d+/);
    const number = match ? Number(match[0]) : NaN;
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  function normalizeFloorName(value) {
    return String(value ?? '').replace(/\s+\(\d+\s+lines?\)\s*$/i, '').trim();
  }

  function allocationLineNumbers(allocation, plan) {
    const values = [];
    ['line_numbers', 'lineNumbers'].forEach(field => {
      if (Array.isArray(allocation?.[field])) values.push(...allocation[field]);
    });
    const rawFactoryName = String(firstValue(allocation, ['factory_name', 'factoryName'], ''));
    const rangePattern = /\bLines?\s+0*(\d+)\s*(?:-|–|to)\s*0*(\d+)\b/gi;
    let rangeMatch;
    while ((rangeMatch = rangePattern.exec(rawFactoryName))) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (end >= start && end - start <= 100) {
        for (let line = start; line <= end; line += 1) values.push(line);
      }
    }
    values.push(...(rawFactoryName.match(/\bLine\s+0*\d+\b/gi) || []));
    values.push(firstValue(plan, ['line_number', 'lineNumber'], ''));
    values.push(firstValue(allocation, ['line_number', 'lineNumber', 'line'], ''));
    return [...new Set(values.map(parseLineNumber).filter(Boolean))];
  }

  function styleOrderId(allocation) {
    return String(firstValue(allocation, ['style_order_id', 'styleOrderId', 'order_id'], ''));
  }

  function allocationId(plan) {
    return String(firstValue(plan, ['factory_allocation_id', 'allocationId'], ''));
  }

  function latestPlanByAllocation(plans) {
    const latest = new Map();
    plans.forEach(plan => {
      const id = allocationId(plan);
      if (!id) return;
      const previous = latest.get(id);
      const isApproved = String(plan.approval_status || '').trim().toLowerCase() === 'approved';
      const previousIsApproved = String(previous?.approval_status || '').trim().toLowerCase() === 'approved';
      if (isApproved !== previousIsApproved) {
        if (isApproved) latest.set(id, plan);
        return;
      }
      const planDate = new Date(firstValue(plan, ['updated_at', 'created_at'], 0)).getTime() || 0;
      const previousDate = previous
        ? new Date(firstValue(previous, ['updated_at', 'created_at'], 0)).getTime() || 0
        : -1;
      if (!previous || planDate >= previousDate) latest.set(id, plan);
    });
    return latest;
  }

  function planForAllocation(allocation, plansByAllocation, allocationsById) {
    const allocationId = String(allocation?.id || '');
    const directPlan = plansByAllocation.get(allocationId);
    if (directPlan) return directPlan;

    let parentId = String(firstValue(allocation, ['parent_allocation_id', 'parentAllocationId'], '') || '');
    const visited = new Set([allocationId]);
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      const parentPlan = plansByAllocation.get(parentId);
      if (parentPlan) {
        const inherited = { approval_status: parentPlan.approval_status || null };
        if (String(parentPlan.approval_status || '').trim().toLowerCase() !== 'approved') return inherited;
        const quantity = allocationQuantity(allocation);
        const startISO = String(firstValue(allocation, ['start_date', 'planned_start_date'], '')).slice(0, 10);
        const dailyOutput = numberValue(allocation, ['daily_output', 'dailyOutput'])
          ?? planSewingDailyOutput(parentPlan)
          ?? numberValue(parentPlan, ['daily_output', 'dailyOutput']);
        if (quantity > 0 && startISO && dailyOutput > 0 && window.LinePlanner?.buildLineLegSchedule) {
          const schedule = window.LinePlanner.buildLineLegSchedule({
            quantity,
            startISO,
            dailyOutput,
            workingHoursPerDay: allocation.working_hours_per_day ??
              parentPlan.working_hours_per_day ??
              planSummaryObject(parentPlan).workingHoursPerDay ?? 8,
            plan: parentPlan
          });
          return {
            ...inherited,
            factory_allocation_id: allocationId,
            order_quantity: quantity,
            start_date: startISO,
            completion_date: schedule.endISO,
            daily_output: dailyOutput,
            working_hours_per_day: schedule.workingHoursPerDay,
            plan_summary: schedule.planSummary
          };
        }
        return inherited;
      }
      const parent = allocationsById.get(parentId);
      parentId = String(firstValue(parent, ['parent_allocation_id', 'parentAllocationId'], '') || '');
    }
    return null;
  }

  function approvedPlanAllocationIds(data) {
    const approvedIds = new Set();
    const plansByAllocation = latestPlanByAllocation(data?.production_plans || []);
    plansByAllocation.forEach((plan, id) => {
      if (String(plan.approval_status || '').trim().toLowerCase() === 'approved') {
        approvedIds.add(id);
      }
    });
    const allocations = data?.factory_allocations || [];
    const allocationsById = new Map(allocations.map(allocation => [String(allocation.id || ''), allocation]));
    allocations.forEach(allocation => {
      const plan = planForAllocation(allocation, plansByAllocation, allocationsById);
      if (String(plan?.approval_status || '').trim().toLowerCase() === 'approved') {
        approvedIds.add(String(allocation.id || ''));
      }
    });
    return approvedIds;
  }

  function isLinePlanApprovedRow(row) {
    return String(row.plan?.approval_status || '').trim().toLowerCase() === 'approved';
  }

  function normalizeRows(data, includeInactive = false) {
    const ordersById = new Map((data.style_orders || []).map(order => [String(order.id || ''), order]));
    const factories = data.factory_capacity_master || [];
    const floors = data.units || [];
    const plansByAllocation = latestPlanByAllocation(data.production_plans || []);
    const allocationsById = new Map((data.factory_allocations || [])
      .map(allocation => [String(allocation.id || ''), allocation]));
    return (data.factory_allocations || [])
      .filter(allocation => includeInactive ||
        String(firstValue(allocation, ['status'], 'allocated')).toLowerCase() === 'allocated')
      .map(allocation => {
        const order = ordersById.get(styleOrderId(allocation)) || {};
        const rawFactoryName = String(firstValue(allocation, ['factory_name', 'factoryName', 'factory'], ''));
        const explicitFactoryId = String(firstValue(allocation, [
          'factory_id', 'factoryId', 'factory_capacity_master_id'
        ], ''));
        const rawUnitId = String(firstValue(allocation, ['unit_id'], ''));
        const allocationFloorId = String(firstValue(allocation, ['floor_id', 'floorId'], ''));
        const floorById = floors.find(floor =>
          String(floor.id || floor.unit_id || '') === allocationFloorId ||
          String(floor.id || floor.unit_id || '') === rawUnitId
        );
        const encodedFloor = rawFactoryName.match(/\(([^:]+):/);
        const allocationFloorName = normalizeFloorName(firstValue(allocation, [
          'floor_name', 'floorName', 'floor'
        ], encodedFloor?.[1] || floorById?.name || ''));
        const nameBeforeFloor = rawFactoryName.split(/\s+\(/, 1)[0].trim();
        const factory = (rawUnitId
          ? factories.find(item => String(item.id || '') === rawUnitId)
          : null) || (explicitFactoryId
          ? factories.find(item => String(item.id || '') === explicitFactoryId)
          : null) || (nameBeforeFloor
          ? factories.find(item =>
            String(firstValue(item, ['unit_name', 'name'], '')).toLowerCase() === nameBeforeFloor.toLowerCase()
          )
          : null) || (floorById
          ? factories.find(item => String(item.id || '') === String(floorById.factory_capacity_master_id || ''))
          : null);
        const unitId = String(rawUnitId || factory?.id || explicitFactoryId);
        const unitName = String(firstValue(factory, ['unit_name', 'name'], nameBeforeFloor || 'Unit not specified'));
        const plan = planForAllocation(allocation, plansByAllocation, allocationsById);
        const isChildAllocation = Boolean(firstValue(allocation, ['parent_allocation_id', 'parentAllocationId'], null));
        const buyer = String(firstValue(allocation, ['buyer_name', 'buyer', 'customer'], firstValue(order, [
          'buyer_name', 'buyer', 'customer', 'customer_name'
        ], 'Buyer not specified')));
        const style = String(firstValue(allocation, ['style_number', 'style', 'style_name'], firstValue(order, [
          'style_number', 'style', 'style_name', 'style_code'
        ], 'Style not specified')));
        const color = String(firstValue(allocation, ['allocation_color', 'color', 'style_color'], firstValue(order, [
          'color', 'style_color'
        ], '')));
        const estdPcd = firstValue(allocation, ['est_pcd_date', 'estdPcd'], '')
          || firstValue(order, ['est_pcd_date', 'estd_pcd_date'], '');
        const plannedPcd = firstValue(allocation, ['planned_pcd', 'plannedPcd'], '');
        return {
          allocation,
          plan,
          id: String(allocation.id || ''),
          unitId,
          unitName,
          factoryId: unitId,
          floorId: String(floorById?.id || allocationFloorId),
          buyer,
          style,
          color,
          floor: allocationFloorName,
          lineNumbers: allocationLineNumbers(allocation, plan),
          line: String(firstValue(allocation, ['line_number', 'lineNumber', 'line'], '')).replace(/^Line\s*/i, ''),
          quantity: allocationQuantity(allocation),
          startDate: firstValue(allocation, ['start_date', 'planned_start_date'], ''),
          dailyOutput: isChildAllocation
            ? numberValue(allocation, ['daily_output', 'dailyOutput'])
              ?? planSewingDailyOutput(plan)
              ?? numberValue(plan, ['daily_output', 'dailyOutput'])
            : planSewingDailyOutput(plan)
              ?? numberValue(plan, ['daily_output', 'dailyOutput'])
              ?? numberValue(allocation, ['daily_output', 'dailyOutput']),
          sam: numberValue(allocation, ['booking_sam', 'sam', 'garment_sam', 'garmentSam'])
            ?? numberValue(order, ['booking_sam', 'garment_sam', 'sam']),
          linesRequired: numberValue(allocation, ['lines_required', 'linesRequired']) || 0,
          purchaseOrderId: firstValue(allocation, ['purchase_order_id'], null),
          estdPcd,
          plannedPcd,
          pcdVarianceDays: dateDifferenceInDays(estdPcd, plannedPcd)
        };
      })
      .filter(row => row.id);
  }

  function showError(message) {
    window.showAppNotification?.(message, 'error');
  }

  function setWarning(warnings) {
    const warning = getRoot()?.querySelector('[data-ppa-warning]');
    if (!warning) return;
    warning.hidden = warnings.length === 0;
    warning.textContent = warnings.join(' ');
  }

  function setActiveTab(tabName, focusButton = false) {
    const root = document.getElementById(rootId);
    if (!root) return;
    root.querySelectorAll('[data-ppa-tab]').forEach(button => {
      const active = button.dataset.ppaTab === tabName;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      if (active && focusButton) button.focus();
    });
    root.querySelectorAll('[data-ppa-panel]').forEach(panel => {
      const active = panel.dataset.ppaPanel === tabName;
      panel.hidden = !active;
    });
  }

  function canCreatePlan() {
    return window.hasPermission?.('production_planning_add') === true;
  }

  function canEditPlan() {
    return window.hasPermission?.('production_planning_edit') === true;
  }

  function parsePlanDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    if (!match) return null;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1])
      && date.getUTCMonth() === Number(match[2]) - 1
      && date.getUTCDate() === Number(match[3])
      ? date
      : null;
  }

  function dateDifferenceInDays(fromValue, toValue) {
    const from = parsePlanDate(fromValue);
    const to = parsePlanDate(toValue);
    return from && to ? Math.round((to.getTime() - from.getTime()) / 86400000) : null;
  }

  function formatMatrixDate(value) {
    const date = parsePlanDate(value);
    return date ? formatDate(isoDate(date)) : '—';
  }

  function formatMoney(value) {
    return Number.isFinite(value)
      ? `Rs. ${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
      : '—';
  }

  function formatCotMoney(value) {
    return Number.isFinite(value)
      ? `Rs. ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : '—';
  }

  function planSummaryObject(plan) {
    let summary = plan?.plan_summary;
    if (typeof summary === 'string') {
      try { summary = JSON.parse(summary); } catch (error) { summary = null; }
    }
    return summary && typeof summary === 'object' && !Array.isArray(summary) ? summary : {};
  }

  function planSewingDailyOutput(plan) {
    const summary = planSummaryObject(plan);
    return numberValue(summary, ['sewingDailyOutput', 'sewing_daily_output'])
      ?? numberValue(summary.sewing || {}, ['dailyOutput', 'daily_output']);
  }

  function bookingIncludeSundays(booking) {
    if (!booking) return false;
    const allocation = booking.row?.allocation || booking.allocation || {};
    const plan = booking.row?.plan || booking.plan || {};
    const summary = planSummaryObject(plan);
    if (typeof allocation.include_sundays === 'boolean') return allocation.include_sundays;
    if (typeof plan.include_sundays === 'boolean') return plan.include_sundays;
    return summary.includeSundays === true;
  }

  function bookingWorkingHours(booking) {
    const allocation = booking?.row?.allocation || booking?.allocation || {};
    const plan = booking?.row?.plan || booking?.plan || {};
    const summary = planSummaryObject(plan);
    const hours = Number(allocation.working_hours_per_day ??
      plan.working_hours_per_day ?? summary.workingHoursPerDay ?? 8);
    return Number.isInteger(hours) && hours >= 1 && hours <= 24 ? hours : 8;
  }

  function bookingWorkingHoursByDate(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const values = summary.workingHoursByDate;
    return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
  }

  function bookingManpowerByDate(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const values = summary.manpowerByDate;
    return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
  }

  function bookingDayRolesByDate(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const values = summary.dayRolesByDate;
    return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
  }

  function bookingBaseRoleCounts(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const saved = summary.baseRoleCounts && typeof summary.baseRoleCounts === 'object'
      ? summary.baseRoleCounts
      : {};
    const counts = {
      tailors: Number(saved.tailors ?? booking?.tailors) || 0,
      checkers: Number(saved.checkers ?? booking?.checkers) || 0,
      helpers: Number(saved.helpers ?? booking?.helpers) || 0,
      press: Number(saved.press ?? saved.pressmen ?? booking?.pressmen) || 0
    };
    return Object.fromEntries(Object.entries(counts).map(([role, count]) => [
      role,
      Number.isSafeInteger(count) && count >= 0 ? count : 0
    ]));
  }

  function bookingBaseRoleManpower(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const saved = Number(summary.baseRoleManpower);
    const total = Object.values(bookingBaseRoleCounts(booking))
      .reduce((sum, count) => sum + count, 0);
    return Number.isSafeInteger(saved) && saved > 0 ? saved : total;
  }

  function bookingDateRoles(booking, date) {
    const overrides = bookingDayRolesByDate(booking);
    if (!Object.prototype.hasOwnProperty.call(overrides, date) ||
        !overrides[date] || typeof overrides[date] !== 'object') return null;
    const base = bookingBaseRoleCounts(booking);
    const roles = overrides[date];
    return {
      tailors: Number(roles.tailors ?? base.tailors) || 0,
      checkers: Number(roles.checkers ?? base.checkers) || 0,
      helpers: Number(roles.helpers ?? base.helpers) || 0,
      press: Number(roles.press ?? roles.pressmen ?? base.press) || 0
    };
  }

  function bookingRoleCountsForDate(booking, date) {
    return bookingDateRoles(booking, date) || bookingBaseRoleCounts(booking);
  }

  function bookingPlannedManpower(booking) {
    const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
    const savedBaseline = Number(summary.baseRoleManpower ?? summary.plannedManpower);
    const planned = savedBaseline > 0
      ? savedBaseline
      : bookingBaseRoleManpower(booking) || Number(booking?.totalManpower) || 0;
    return Number.isSafeInteger(planned) && planned > 0 ? planned : 0;
  }

  function bookingManpowerOverride(booking, date) {
    const values = bookingManpowerByDate(booking);
    if (!Object.prototype.hasOwnProperty.call(values, date)) return null;
    const count = Number(values[date]);
    return Number.isSafeInteger(count) && count >= 0 ? count : null;
  }

  function bookingManpowerForDate(booking, date, entry) {
    const scheduled = Number(entry?.manpower);
    if (entry?.manpower !== undefined && entry?.manpower !== null &&
        Number.isSafeInteger(scheduled) && scheduled >= 0) return scheduled;
    const roleOverride = bookingDateRoles(booking, date);
    if (roleOverride) return Object.values(roleOverride).reduce((sum, count) => sum + count, 0);
    const override = bookingManpowerOverride(booking, date);
    if (override !== null) return override;
    const roleManpower = Object.values(bookingRoleCountsForDate(booking, date))
      .reduce((sum, count) => sum + count, 0);
    return roleManpower || bookingPlannedManpower(booking);
  }

  function bookingManpowerRatioForDate(booking, date, entry) {
    const scheduledRatio = Number(entry?.manpowerRatio);
    if (entry?.manpowerRatio !== undefined && entry?.manpowerRatio !== null &&
        Number.isFinite(scheduledRatio) && scheduledRatio >= 0) return scheduledRatio;
    const roles = bookingDateRoles(booking, date);
    if (roles) {
      const base = bookingBaseRoleManpower(booking);
      return base > 0
        ? Object.values(roles).reduce((sum, count) => sum + count, 0) / base
        : 1;
    }
    const legacy = bookingManpowerOverride(booking, date);
    if (legacy !== null) {
      const summary = planSummaryObject(booking?.row?.plan || booking?.plan);
      const baseline = Number(summary.plannedManpower ?? booking?.totalManpower);
      return baseline > 0 ? legacy / baseline : 1;
    }
    return 1;
  }

  function bookingHasDateManpowerOverride(booking, date) {
    return Object.prototype.hasOwnProperty.call(bookingDayRolesByDate(booking), date) ||
      Object.prototype.hasOwnProperty.call(bookingManpowerByDate(booking), date);
  }

  function dateWorkingHoursControl(booking, entry, compact = false) {
    const hoursByDate = bookingWorkingHoursByDate(booking);
    const hours = Number(entry.workingHoursPerDay) || bookingWorkingHours(booking);
    if (!canEditPlan() || !booking?.row?.id || !(booking.row.plan || booking.plan)) {
      return `<span class="line-plan-day-hours">${hours}h</span>`;
    }
    const defaultHours = bookingWorkingHours(booking);
    const dateOverride = Number(hoursByDate[entry.date]);
    const hasOverride = Object.prototype.hasOwnProperty.call(hoursByDate, entry.date) &&
      Number.isInteger(dateOverride) && dateOverride >= 1 && dateOverride <= 24 &&
      dateOverride !== defaultHours;
    const selected = hasOverride ? String(dateOverride) : 'default';
    let options = [
      `<option value="default"${selected === 'default' ? ' selected' : ''}>${compact ? `${defaultHours}h` : `Default (${defaultHours}h)`}</option>`,
      ...Array.from({ length: 14 }, (_, index) => {
        const value = index + 1;
        return value === defaultHours ? '' : `<option value="${value}"${selected === String(value) ? ' selected' : ''}>${value}h</option>`;
      }).filter(Boolean)
    ].join('');
    if (hasOverride && dateOverride > 14) {
      options += `<option value="${dateOverride}" selected>${dateOverride}h (saved)</option>`;
    }
    const compactClass = compact ? ' line-plan-day-hours-control--matrix' : '';
    const hoursLabel = compact ? '' : `<span class="line-plan-day-hours">${hours}h</span>`;
    return `<label class="line-plan-day-hours-control${compactClass}" data-ppa-sunday-stop>${hoursLabel}<select class="${compact ? 'cell-hrs-select' : ''}" data-ppa-date-working-hours="${escapeHtml(booking.row.id)}" data-date="${escapeHtml(entry.date)}" data-previous="${escapeHtml(selected)}" aria-label="Working hours for ${escapeHtml(entry.date)}">${options}</select></label>`;
  }

  function dateRoleOverrideControl(booking, date, unitId) {
    const current = bookingRoleCountsForDate(booking, date);
    const activeManpower = Object.values(current).reduce((sum, count) => sum + count, 0);
    const hasRoleOverride = Boolean(bookingDateRoles(booking, date));
    const hasLegacyOverride = Object.prototype.hasOwnProperty.call(
      bookingManpowerByDate(booking),
      date
    );
    const selectedUnitId = String(window.tenantContext?.getSelectedUnitIdOrNull?.() || '');
    const canEditRoles = canEditPlan() && selectedUnitId === String(unitId || '') &&
      Boolean(booking?.row?.id && (booking.row.plan || booking.plan));
    if (bookingBaseRoleManpower(booking) <= 0) {
      return '<span class="line-plan-day-detail-muted">Base role counts are unavailable</span>';
    }
    const roles = [
      ['tailors', 'Tailors'],
      ['checkers', 'Checkers'],
      ['helpers', 'Helpers'],
      ['press', 'Press / Finishing']
    ];
    if (!canEditRoles) {
      return `<span>${roles.map(([key, label]) => `${label}: ${formatQuantity(current[key])}`).join(' · ')} · ${formatQuantity(activeManpower)} MP</span>`;
    }
    const status = hasRoleOverride
      ? `Override · ${formatQuantity(activeManpower)} active MP · base ${formatQuantity(bookingBaseRoleManpower(booking))} MP`
      : hasLegacyOverride
        ? `Saved total MP override (${formatQuantity(bookingManpowerOverride(booking, date))}); save roles to replace for this date`
        : `Base roles · ${formatQuantity(bookingBaseRoleManpower(booking))} MP`;
    return `<div class="line-plan-date-role-control"><div class="line-plan-date-role-grid">${roles.map(([key, label]) =>
      `<label><span>${label}</span><input type="number" min="0" step="1" value="${escapeHtml(String(current[key]))}" data-ppa-date-role="${key}" aria-label="${label} for ${escapeHtml(date)}"></label>`
    ).join('')}</div><div class="line-plan-date-role-actions"><button type="button" class="line-plan-day-detail-action" data-ppa-date-role-save="${escapeHtml(booking.row.id)}" data-date="${escapeHtml(date)}">Save Roles</button>${hasRoleOverride || hasLegacyOverride
      ? `<button type="button" class="line-plan-day-detail-action line-plan-day-detail-action--secondary" data-ppa-date-role-reset="${escapeHtml(booking.row.id)}" data-date="${escapeHtml(date)}">Reset Roles</button>`
      : ''}</div><small>${escapeHtml(status)}</small></div>`;
  }

  function bookingShiftTone(hours) {
    if (hours > 10) return 'overtime';
    if (hours > 8) return 'extended';
    return 'standard';
  }

  function bookingShiftColorClass(hours) {
    return `ppa-gantt-bar--${bookingShiftTone(hours)}`;
  }

  function bookingEffectiveDailyOutput(booking) {
    const savedPeak = planCurveStats(booking?.row?.plan)?.peakOutput;
    if (Number.isFinite(savedPeak)) return savedPeak;
    return Math.round((Number(booking?.dailyOutput) || 0) * bookingWorkingHours(booking) / 8);
  }

  function workingHoursOptionMarkup(hours) {
    return Array.from({ length: 24 }, (_, index) => {
      const value = index + 1;
      return `<option value="${value}"${value === hours ? ' selected' : ''}>${value}h</option>`;
    }).join('');
  }

  function bookingWorkingHoursControl(booking, className) {
    if (!booking?.row?.id || !canEditPlan()) return '';
    const hours = bookingWorkingHours(booking);
    const allocationId = escapeHtml(booking.row.id);
    const selectClass = className === 'ppa-gantt-hours-control' ? 'ppa-gantt-hours' : '';
    return `<span class="${className} ppa-working-hours-control" data-ppa-sunday-stop data-ppa-working-hours-control><label><span>Hours/day</span><select class="${selectClass}" data-ppa-working-hours="${allocationId}" data-previous="${hours}" aria-label="Working hours per day" disabled>${workingHoursOptionMarkup(hours)}</select></label><button type="button" data-ppa-working-hours-edit="${allocationId}" aria-label="Edit working hours">Edit</button></span>`;
  }

  function planSewingEndDate(plan) {
    const summary = planSummaryObject(plan);
    const explicit = parsePlanDate(firstValue(summary, ['sewingEndDate', 'sewing_end_date'], ''));
    if (explicit) return explicit;
    const curveRows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    for (let index = curveRows.length - 1; index >= 0; index -= 1) {
      const rowDate = parsePlanDate(firstValue(curveRows[index], ['date'], ''));
      if (rowDate) return rowDate;
    }
    return null;
  }

  function getPlanSchedule(row) {
    const plan = row.plan || {};
    const summary = planSummaryObject(plan);
    const start = parsePlanDate(firstValue(plan, ['start_date', 'startDate'],
      firstValue(summary, ['sewingStartDate', 'sewing_start_date'], row.startDate)));
    const summaryDays = numberValue(summary, ['calendarDays', 'calendar_days']);
    const duration = numberValue(plan, ['calendar_days', 'calendarDays']) || summaryDays;
    const calendarDays = Number.isInteger(duration) && duration > 0 ? duration : null;
    const productionDays = numberValue(plan, ['total_days', 'production_days', 'productionDays'])
      ?? numberValue(summary, ['productionDays', 'production_days']);
    const sewingEnd = planSewingEndDate(plan);
    const explicitEnd = parsePlanDate(firstValue(plan, [
      'completion_date', 'end_date', 'ex_factory_date', 'fob_date'
    ], firstValue(row.allocation, ['completion_date', 'end_date', 'ex_factory_date', 'fob_date'], '')));
    const end = sewingEnd || explicitEnd || (start && calendarDays
      ? new Date(start.getTime() + (calendarDays - 1) * 86400000)
      : null);
    return { start, end, calendarDays, productionDays };
  }

  function manpowerNumbers(row, manpowerPlan, designationsById) {
    const plan = manpowerPlan || {};
    const tailorFields = [
      'tailor_grade_a_double_plus', 'tailor_grade_a_plus', 'tailor_grade_a',
      'tailor_grade_b', 'tailor_grade_c'
    ];
    const configuredTailors = tailorFields.reduce((sum, field) => sum + (Number(plan[field]) || 0), 0);
    const configuredHelpers = Number(firstValue(plan, ['helper_count', 'helpers'], 0)) || 0;
    const configuredCheckers = Number(firstValue(plan, ['checker_count', 'checkers'], 0)) || 0;
    const configuredPressmen = Number(firstValue(plan, ['pressman_count', 'pressmen'], 0)) || 0;
    const explicitRoleFields = [
      ...tailorFields, 'helper_count', 'helpers', 'checker_count', 'checkers',
      'pressman_count', 'pressmen'
    ];
    const hasConfiguredRoleCounts = explicitRoleFields.some(field =>
      plan[field] !== undefined && plan[field] !== null && plan[field] !== ''
    );
    const configuredManpowerTotal = configuredTailors + configuredHelpers +
      configuredCheckers + configuredPressmen;
    const configuredManpower = hasConfiguredRoleCounts && configuredManpowerTotal > 0
      ? configuredManpowerTotal
      : null;
    let tailors = configuredTailors;
    let helpers = configuredHelpers;
    let checkers = configuredCheckers;
    let pressmen = configuredPressmen;
    let designationTailors = 0;
    let designationHelpers = 0;
    let designationCheckers = 0;
    let designationPressmen = 0;
    let designationTotal = 0;
    const designationBreakdown = [];
    const designationCounts = plan.designation_counts && typeof plan.designation_counts === 'object'
      ? plan.designation_counts
      : {};
    Object.entries(designationCounts).forEach(([id, rawCount]) => {
      const rawValue = Number(rawCount);
      const count = Number.isFinite(rawValue) && rawValue > 0 ? rawValue : 0;
      designationTotal += count;
      const designation = designationsById.get(id);
      if (!designation) return;
      const name = String(firstValue(designation, ['grade_label', 'designation_name', 'name'], ''));
      if (count > 0) {
        const roleName = String(firstValue(designation, ['designation_name', 'grade_label', 'name'], ''));
        designationBreakdown.push(`${roleName || name}: ${formatQuantity(count)}`);
      }
      const isTailor = designation.is_tailor_grade === true || Boolean(designation.grade_label) || /tailor/i.test(name);
      if (isTailor) designationTailors += count;
      if (/helper/i.test(name)) designationHelpers += count;
      if (/checker/i.test(name)) designationCheckers += count;
      if (/press|iron/i.test(name)) designationPressmen += count;
    });
    if (!tailors) tailors = designationTailors || Number(firstValue(row.plan, ['tailor_count', 'tailors'], 0)) || 0;
    if (!helpers) helpers = designationHelpers || Number(firstValue(row.plan, ['helper_count', 'helpers'], 0)) || 0;
    if (!checkers) checkers = designationCheckers || Number(firstValue(row.plan, ['checker_count', 'checkers'], 0)) || 0;
    if (!pressmen) pressmen = designationPressmen || Number(firstValue(row.plan, ['pressman_count', 'pressmen', 'pressman'], 0)) || 0;
    const totalManpower = designationTotal ||
      tailors + helpers + checkers + pressmen;
    const legacyRoleBreakdown = [
      ['Tailors', tailors],
      ['Checkers', checkers],
      ['Helpers', helpers],
      ['Pressmen', pressmen]
    ].filter(([, count]) => Number(count) > 0)
      .map(([role, count]) => `${role}: ${formatQuantity(count)}`)
      .join(' · ');
    return {
      tailors,
      configuredManpower,
      helpers,
      checkers,
      pressmen,
      totalManpower,
      manpowerBreakdown: designationBreakdown.join(' · ') || legacyRoleBreakdown
    };
  }

  function bookingDetails(row, manpowerPlan, designationsById) {
    const schedule = getPlanSchedule(row);
    const manpower = manpowerNumbers(row, manpowerPlan, designationsById);
    const summary = row.plan?.plan_summary && typeof row.plan.plan_summary === 'object'
      ? row.plan.plan_summary
      : {};
    const perDayCost = numberValue(manpowerPlan, ['daily_manufacturing_cost', 'daily_cost'])
      ?? numberValue(row.plan, ['daily_manufacturing_cost', 'base_daily_cost'])
      ?? numberValue(row.allocation, ['daily_manufacturing_cost']);
    const totalCost = numberValue(row.plan, [
      'total_labor_cost', 'total_manufacturing_cost', 'total_cost'
    ]) ?? numberValue(summary, ['totalLaborCost', 'total_labor_cost'])
      ?? numberValue(manpowerPlan, ['total_manufacturing_cost', 'total_cost'])
      ?? numberValue(row.allocation, ['total_manufacturing_cost', 'total_cost']);
    const savedManpowerQuantity = numberValue(manpowerPlan, ['planned_quantity', 'manpower_planned_qty']);
    const curveStats = planCurveStats(row.plan);
    const workingHours = bookingWorkingHours({ row });
    const targetEfficiency = curveStats?.peakEfficiency
      ?? numberValue(row.plan, ['peak_efficiency_percent', 'peakEfficiencyPercent']);
    const designationCounts = manpowerPlan?.designation_counts &&
      typeof manpowerPlan.designation_counts === 'object'
      ? manpowerPlan.designation_counts
      : {};
    let hourlyCost = 0;
    let hourlyCostComplete = Object.entries(designationCounts).some(([, count]) => Number(count) > 0);
    Object.entries(designationCounts).forEach(([designationId, rawCount]) => {
      const count = Number(rawCount);
      if (!Number.isFinite(count) || count <= 0) return;
      const designation = designationsById.get(designationId);
      const workingDays = Number(designation?.working_days_per_month || 0);
      const shiftHours = Number(designation?.shift_hours_per_day || 0);
      if (!designation || workingDays <= 0 || shiftHours <= 0) {
        hourlyCostComplete = false;
        return;
      }
      hourlyCost += Number(designation.monthly_base_salary || 0) / workingDays / shiftHours * count;
    });
    if (!hourlyCostComplete) {
      hourlyCost = Number.isFinite(perDayCost) && workingHours > 0
        ? perDayCost / workingHours
        : null;
    }
    const plannedDailyOutput = curveStats?.peakOutput
      ?? (Number.isFinite(row.dailyOutput) && row.dailyOutput > 0
        ? Math.round(row.dailyOutput * workingHours / 8)
        : null);
    const targetHourlyOutput = Number.isFinite(plannedDailyOutput) && plannedDailyOutput > 0
      ? plannedDailyOutput / workingHours
      : Number.isFinite(targetEfficiency) && targetEfficiency > 0 && row.sam > 0 && manpower.tailors > 0
        ? manpower.tailors * 60 * targetEfficiency / 100 / row.sam
        : null;
    return {
      row,
      ...schedule,
      ...manpower,
      dailyOutput: row.dailyOutput,
      avgDailyOutput: curveStats?.averageOutput ?? null,
      firstDayOutput: curveStats?.firstOutput ?? null,
      peakDailyOutput: curveStats?.peakOutput ?? null,
      sam: row.sam,
      perDayCost,
      perHourCost: hourlyCost,
      targetHourlyOutput,
      targetCostPerPiece: Number.isFinite(hourlyCost) && Number.isFinite(targetHourlyOutput) && targetHourlyOutput > 0
        ? hourlyCost / targetHourlyOutput
        : null,
      targetEfficiency,
      totalCost,
      quantity: row.quantity,
      manpowerPlanQuantity: manpowerPlan && Number.isFinite(savedManpowerQuantity) && savedManpowerQuantity > 0
        ? Math.min(savedManpowerQuantity, row.quantity)
        : null,
      plannedQuantity: planQuantity(row.plan),
      approvalStatus: String(row.plan?.approval_status || 'draft')
    };
  }

  function matrixDayCostMetrics(booking, entry, date, outputBeforeDate) {
    const isSunday = parsePlanDate(date)?.getUTCDay() === 0;
    const isWorking = Boolean(entry?.working && (!isSunday || bookingIncludeSundays(booking)));
    const dayShiftHours = Number(entry?.workingHoursPerDay) || bookingWorkingHours(booking);
    const plannedManpower = bookingPlannedManpower(booking);
    const dateManpower = bookingManpowerForDate(booking, date, entry);
    const manpowerRatio = bookingManpowerRatioForDate(booking, date, entry);
    const rawOutput = isWorking
      ? scheduledSewingOutput(entry)
      : 0;
    let completedBeforeDate = Number.isFinite(outputBeforeDate) ? Math.max(0, outputBeforeDate) : null;
    if (completedBeforeDate === null) {
      const schedule = planDayScheduleMap(booking);
      if (schedule) {
        completedBeforeDate = [...schedule.entries()]
          .filter(([scheduleDate]) => scheduleDate < date)
          .reduce((sum, [scheduleDate, scheduleEntry]) => {
            const scheduleSunday = parsePlanDate(scheduleDate)?.getUTCDay() === 0;
            if (!scheduleEntry.working || (scheduleSunday && !bookingIncludeSundays(booking))) return sum;
            return sum + scheduledSewingOutput(scheduleEntry);
          }, 0);
      } else {
        const cumulative = Number(entry?.cumulative);
        completedBeforeDate = Number.isFinite(cumulative) ? Math.max(0, cumulative - rawOutput) : 0;
      }
    }
    const runQuantity = booking.manpowerPlanQuantity ?? booking.quantity;
    const remainingQuantity = Math.max(0, Number(runQuantity) - completedBeforeDate);
    const dayOutputPcs = Math.min(rawOutput, remainingQuantity);
    const isWithinPlannedRun = isWorking && remainingQuantity > 0;
    const cumulativePcs = Math.min(Number(runQuantity), completedBeforeDate + dayOutputPcs);
    const cotPerHour = Number.isFinite(booking.perHourCost)
      ? booking.perHourCost * manpowerRatio
      : null;
    const cotPerDay = !isWithinPlannedRun
      ? 0
      : Number.isFinite(cotPerHour) ? Math.round(cotPerHour * dayShiftHours) : null;
    const cotPerPc = dayOutputPcs > 0
      ? Number.isFinite(cotPerDay) ? Math.round(cotPerDay / dayOutputPcs * 100) / 100 : null
      : null;
    return {
      isWorking,
      isWithinPlannedRun,
      dayShiftHours,
      plannedManpower,
      dateManpower,
      manpowerRatio,
      availableMinutes: isWorking ? Math.round(dateManpower * dayShiftHours * 60) : 0,
      dayOutputPcs,
      cumulativePcs,
      cotPerHour,
      cotPerDay,
      cotPerPc
    };
  }

  function matrixPlannedRunCostSummary(booking) {
    if (!Number.isFinite(booking.manpowerPlanQuantity) || booking.manpowerPlanQuantity <= 0) return null;
    const schedule = planDayScheduleMap(booking);
    if (!schedule) return null;
    let producedQuantity = 0;
    let totalCot = 0;
    let totalHours = 0;
    let workingDays = 0;
    let hasHourlyCost = Number.isFinite(booking.perHourCost);
    for (const [date, entry] of schedule.entries()) {
      const metrics = matrixDayCostMetrics(booking, entry, date, producedQuantity);
      if (!metrics.isWorking || !metrics.isWithinPlannedRun) continue;
      if (!Number.isFinite(metrics.cotPerDay)) hasHourlyCost = false;
      else totalCot += metrics.cotPerDay;
      totalHours += metrics.dayShiftHours;
      workingDays += 1;
      producedQuantity += metrics.dayOutputPcs;
      if (producedQuantity >= booking.manpowerPlanQuantity) break;
    }
    return {
      plannedQuantity: booking.manpowerPlanQuantity,
      allocatedQuantity: booking.quantity,
      pendingBalance: Math.max(0, booking.quantity - booking.manpowerPlanQuantity),
      producedQuantity,
      totalCot: hasHourlyCost ? totalCot : null,
      averagePerHour: hasHourlyCost && totalHours > 0 ? totalCot / totalHours : null,
      averagePerDay: hasHourlyCost && workingDays > 0 ? totalCot / workingDays : null,
      overallPerPiece: hasHourlyCost && booking.manpowerPlanQuantity > 0
        ? totalCot / booking.manpowerPlanQuantity
        : null
    };
  }

  function lineMatchesFactory(row, factory) {
    const rowFactoryId = row.factoryId;
    const factoryId = String(factory.id || '');
    if (rowFactoryId) return Boolean(factoryId && rowFactoryId === factoryId);
    return row.unitName.toLowerCase() === String(firstValue(factory, ['unit_name', 'name'], '')).toLowerCase();
  }

  function lineMatchesFloor(row, floor) {
    if (row.floorId && String(row.floorId) === String(floor.id || floor.unit_id || '')) return true;
    if (row.floor) return row.floor.toLowerCase() === String(floor.name || '').toLowerCase();
    return !row.floorId;
  }

  function manpowerPlanIdentity(record, allocationRow = false) {
    const allocation = allocationRow ? record.allocation : null;
    const styleOrderId = String(firstValue(
      allocation || record,
      ['style_order_id', 'styleOrderId'],
      ''
    ) || '');
    const style = String(allocationRow ? record.style : record.style_number || '').trim().toLocaleLowerCase();
    const color = String(allocationRow ? record.color : record.color || '').trim().toLocaleLowerCase();
    const unitId = String(allocationRow ? record.unitId : record.unit_id || '');
    const quantity = Number(allocationRow ? record.quantity : record.planned_quantity);
    if (!styleOrderId || !style || !color || !unitId || !Number.isFinite(quantity) || quantity <= 0) return '';
    return JSON.stringify([styleOrderId, style, color, unitId, quantity]);
  }

  function createManpowerPlanMatcher(rows, manpowerPlans) {
    const manpowerByAllocation = new Map(manpowerPlans.map(plan => [
      String(plan.factory_allocation_id || ''),
      plan
    ]));
    const rowsByIdentity = new Map();
    rows.forEach(row => {
      const identity = manpowerPlanIdentity(row, true);
      if (!identity) return;
      if (!rowsByIdentity.has(identity)) rowsByIdentity.set(identity, []);
      rowsByIdentity.get(identity).push(row);
    });
    const plansByIdentity = new Map();
    manpowerPlans.forEach(plan => {
      const identity = manpowerPlanIdentity(plan);
      if (!identity) return;
      if (!plansByIdentity.has(identity)) plansByIdentity.set(identity, []);
      plansByIdentity.get(identity).push(plan);
    });
    return row => {
      const directPlan = manpowerByAllocation.get(row.id);
      if (directPlan && String(directPlan.unit_id || '') === String(row.unitId || '')) return directPlan;
      const identity = manpowerPlanIdentity(row, true);
      const matchingRows = rowsByIdentity.get(identity) || [];
      const matchingPlans = plansByIdentity.get(identity) || [];
      return matchingRows.length === 1 && matchingRows[0].id === row.id && matchingPlans.length === 1
        && String(matchingPlans[0].unit_id || '') === String(row.unitId || '')
        ? matchingPlans[0]
        : null;
    };
  }

  function buildLineInventory(data, rows) {
    const factories = (data.factory_capacity_master || []).filter(factory => factory.is_active !== false);
    const floors = (data.units || []).filter(floor => floor.is_active !== false);
    const manpowerPlans = data.factory_manpower_plans || [];
    const manpowerPlanForRow = createManpowerPlanMatcher(rows, manpowerPlans);
    const designationsById = new Map((data.manpower_designations || []).map(item => [String(item.id || ''), item]));
    const inventory = [];
    floors.forEach(floor => {
      const factoryId = String(firstValue(floor, ['factory_capacity_master_id', 'factory_id'], ''));
      const factory = factories.find(item => String(item.id || '') === factoryId);
      if (!factory) return;
      const firstLine = Number(firstValue(floor, ['line_start', 'lineStart'], 1)) || 1;
      const lineCount = Number(firstValue(floor, ['lines', 'line_count'], 0)) || 0;
      for (let offset = 0; offset < lineCount; offset += 1) {
        const lineNumber = firstLine + offset;
        const matchingRows = rows.filter(row =>
          lineMatchesFactory(row, factory) &&
          lineMatchesFloor(row, floor) &&
          row.lineNumbers.includes(lineNumber)
        );
        const unmappedRows = rows.filter(row =>
          lineMatchesFactory(row, factory) &&
          lineMatchesFloor(row, floor) &&
          row.lineNumbers.length === 0
        );
        const bookings = matchingRows.map(row => bookingDetails(
          row,
          manpowerPlanForRow(row),
          designationsById
        )).sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
        inventory.push({
          id: `${factory.id}:${floor.id}:${lineNumber}`,
          factoryId: String(factory.id),
          factoryName: String(firstValue(factory, ['unit_name', 'name'], '')),
          floorId: String(floor.id || floor.unit_id || ''),
          floorName: String(floor.name || ''),
          lineNumber,
          status: bookings.length ? 'occupied' : unmappedRows.length ? 'unmapped' : 'free',
          bookings,
          unmappedRows
        });
      }
    });
    const unrepresentedRows = rows.filter(row => !inventory.some(line =>
      line.bookings.some(booking => booking.row.id === row.id) ||
      line.unmappedRows.some(unmapped => unmapped.id === row.id)
    ));
    unrepresentedRows.forEach(row => {
      let candidates = inventory.filter(line =>
        (row.factoryId && row.factoryId === line.factoryId) ||
        (!row.factoryId && row.unitName.toLowerCase() === line.factoryName.toLowerCase())
      );
      if (!candidates.length) candidates = inventory;
      const floorCandidates = candidates.filter(line =>
        (row.floorId && row.floorId === line.floorId) ||
        (row.floor && row.floor.toLowerCase() === line.floorName.toLowerCase())
      );
      if (floorCandidates.length) candidates = floorCandidates;
      candidates.forEach(line => {
        if (line.status === 'free') line.status = 'unmapped';
        line.unmappedRows.push(row);
      });
    });
    return inventory;
  }

  function getTvPlannerContext() {
    const rows = state.data
      ? normalizeRows(state.data, true).filter(row => {
        const status = String(row.allocation?.status || 'allocated').trim().toLowerCase();
        return ['allocated', 'planned_po_pending'].includes(status) && isLinePlanApprovedRow(row);
      })
      : [];
    return {
      data: state.data,
      rows,
      lineInventory: state.data ? buildLineInventory(state.data, rows) : []
    };
  }

  function visibleLines() {
    return state.lineInventory.filter(line =>
      (state.selectedUnitFilter === 'all' || line.factoryId === state.selectedUnitFilter) &&
      (state.selectedFloorId === 'all' || line.floorId === state.selectedFloorId)
    );
  }

  function activeManufacturingUnits() {
    const units = state.data?.factory_capacity_master || [];
    return [...new Map(units
      .filter(unit => unit.is_active !== false && unit.id)
      .map(unit => [String(unit.id), {
        id: String(unit.id),
        name: String(firstValue(unit, ['unit_name', 'name', 'factory_name'], 'Manufacturing unit'))
      }])).values()];
  }

  function syncUnitFilter() {
    const root = document.getElementById(rootId);
    const selects = [...(root?.querySelectorAll('[data-ppa-unit-filter]') || [])];
    const units = activeManufacturingUnits();
    let globalUnitId = '';
    try {
      globalUnitId = window.tenantContext?.getSelectedUnitId?.() || '';
    } catch (error) {
      globalUnitId = '';
    }

    const activeGlobalUnitId = units.some(unit => unit.id === globalUnitId) ? globalUnitId : '';
    if (state.lastSyncedTenantUnitId === null && !state.selectedUnitFilter) {
      state.selectedUnitFilter = activeGlobalUnitId || 'all';
    } else if (state.lastSyncedTenantUnitId !== null &&
        activeGlobalUnitId !== state.lastSyncedTenantUnitId) {
      state.selectedUnitFilter = activeGlobalUnitId || 'all';
      state.selectedFloorId = 'all';
    } else if (state.selectedUnitFilter !== 'all' &&
        !units.some(unit => unit.id === state.selectedUnitFilter)) {
      state.selectedUnitFilter = 'all';
    }

    selects.forEach(select => {
      select.replaceChildren(
        new Option('All Units', 'all'),
        ...units.map(unit => new Option(unit.name, unit.id))
      );
      select.value = state.selectedUnitFilter;
    });
    if (window.tenantContext?.setSelectedUnitId) {
      try {
        const tenantUnitId = state.selectedUnitFilter === 'all'
          ? activeGlobalUnitId
          : state.selectedUnitFilter;
        if (tenantUnitId !== globalUnitId) window.tenantContext.setSelectedUnitId(tenantUnitId || null);
        state.lastSyncedTenantUnitId = tenantUnitId || '';
      } catch (error) {
        showError(error instanceof Error ? error.message : 'The selected manufacturing unit is invalid.');
      }
    }
  }

  function selectPlannerUnit(unitId, { allowSwitch = false } = {}) {
    const requestedUnitId = String(unitId || '');
    if (!requestedUnitId) {
      throw new Error('This queue entry has no manufacturing unit. Select its unit before re-planning.');
    }
    const unit = activeManufacturingUnits().find(item => item.id === requestedUnitId);
    if (!unit) {
      throw new Error('The queue entry belongs to a unit that is not available in the active company.');
    }
    if (!allowSwitch && state.selectedUnitFilter !== 'all' && state.selectedUnitFilter !== requestedUnitId) {
      throw new Error(`Select ${unit.name} in the Unit filter before re-planning this queue entry.`);
    }
    state.selectedUnitFilter = requestedUnitId;
    state.selectedFloorId = 'all';
    syncUnitFilter();
    render();
    return true;
  }

  function renderFloorFilters() {
    const root = getRoot();
    const floors = [...new Map(state.lineInventory
      .filter(line => state.selectedUnitFilter === 'all' || line.factoryId === state.selectedUnitFilter)
      .map(line => [
      line.floorId,
      { id: line.floorId, name: line.floorName, factoryName: line.factoryName }
    ])).values()].sort((a, b) => a.name.localeCompare(b.name) || a.factoryName.localeCompare(b.factoryName));
    if (!floors.some(floor => floor.id === state.selectedFloorId)) state.selectedFloorId = 'all';
    const select = root?.querySelector('[data-ppa-floor-filter-select]');
    if (select) {
      select.replaceChildren(
        new Option('All Floors', 'all'),
        ...floors.map(floor => new Option(`${floor.name} · ${floor.factoryName}`, floor.id))
      );
      select.value = state.selectedFloorId;
    }
    const container = root?.querySelector('[data-ppa-floor-filters]');
    if (!container) return;
    container.innerHTML = [
      `<button type="button" data-ppa-floor-filter="all" class="${state.selectedFloorId === 'all' ? 'is-selected' : ''}" aria-pressed="${state.selectedFloorId === 'all'}">All</button>`,
      ...floors.map(floor => `<button type="button" data-ppa-floor-filter="${escapeHtml(floor.id)}" class="${state.selectedFloorId === floor.id ? 'is-selected' : ''}" aria-pressed="${state.selectedFloorId === floor.id}">${escapeHtml(floor.name)} <small>${escapeHtml(floor.factoryName)}</small></button>`)
    ].join('');
  }

  function isoDate(date) {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  }

  function matrixRange() {
    if (!/^\d{4}-\d{2}$/.test(state.matrixMonth)) {
      const now = new Date();
      state.matrixMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
    const [year, month] = state.matrixMonth.split('-').map(Number);
    if (month < 1 || month > 12) return null;
    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0));
    const from = state.matrixRangeActive ? parsePlanDate(state.matrixFrom) : monthStart;
    const to = state.matrixRangeActive ? parsePlanDate(state.matrixTo) : monthEnd;
    return from && to && from <= to ? { from, to } : null;
  }

  function matrixDaysForRange(range) {
    const days = [];
    const weekdayFormatter = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
    for (const cursor = new Date(range.from); cursor <= range.to; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      const date = new Date(cursor);
      days.push({
        date,
        iso: isoDate(date),
        num: String(date.getUTCDate()).padStart(2, '0'),
        weekday: weekdayFormatter.format(date),
        isSunday: date.getUTCDay() === 0
      });
    }
    return days;
  }

  function filteredMatrixLines(root = getRoot()) {
    const search = String(root?.querySelector('[data-ppa-matrix-search]')?.value || '').trim().toLowerCase();
    return visibleLines().filter(line => {
      if (state.matrixStatus !== 'all' && line.status !== state.matrixStatus) return false;
      const text = `${line.factoryName} ${line.floorName} ${line.lineNumber} ${approvedMatrixBookings(line).map(booking =>
        `${booking.row.style} ${booking.row.color} ${booking.row.buyer}`
      ).join(' ')}`.toLowerCase();
      return !search || text.includes(search);
    });
  }

  function matrixBookingForDate(line, date, bookings = matrixLineBookings(line)) {
    return bookings.find(booking => {
      const slot = matrixBookingWindow(booking);
      return slot.start && slot.end && slot.start <= date && slot.end >= date;
    }) || null;
  }

  function dateWiseBookingData(booking, day) {
    if (!booking) return null;
    const daily = planDayOutput(booking, day.date);
    const output = Math.max(0, Number(daily?.sewing) || 0);
    const isWorking = Boolean(daily?.working && output > 0);
    const stats = planCurveStats(booking.row.plan);
    const peakDay = Number(stats?.daysToPeak);
    const isPeak = Boolean(daily?.working && output > 0) && Number.isFinite(daily?.productionDay) &&
      (Number.isFinite(peakDay)
        ? daily.productionDay >= peakDay
        : Number.isFinite(stats?.peakOutput) && output >= stats.peakOutput);
    return {
      booking,
      output: Math.round(output),
      isWorking,
      efficiency: isWorking && Number.isFinite(daily?.efficiency) ? Math.round(daily.efficiency) : null,
      cumulative: Number.isFinite(daily?.cumulative) ? Math.round(daily.cumulative) : null,
      isPeak,
      isSundayWorking: day.isSunday && bookingIncludeSundays(booking),
      workingHours: Number(daily?.workingHoursPerDay) || bookingWorkingHours(booking)
    };
  }

  function dateWiseFactoryTotals(lines, days) {
    const totals = new Map(days.map(day => [day.iso, { output: 0, activeLines: 0 }]));
    lines.forEach(line => {
      const bookings = matrixLineBookings(line);
      days.forEach(day => {
        const data = dateWiseBookingData(matrixBookingForDate(line, day.date, bookings), day);
        if (!data?.isWorking) return;
        const total = totals.get(day.iso);
        total.output += data.output;
        total.activeLines += 1;
      });
    });
    return totals;
  }

  function renderDateWiseMatrix(lines, allFilteredLines, days) {
    const root = getRoot();
    const head = root?.querySelector('[data-ppa-datewise-head]');
    const body = root?.querySelector('[data-ppa-datewise-rows]');
    const footer = root?.querySelector('[data-ppa-datewise-total]');
    const printRange = root?.querySelector('[data-ppa-print-range]');
    if (!head || !body || !footer) return;

    head.innerHTML = `<tr><th class="line-plan-track-line-col">Railway Track / Line</th>${days.map(day =>
      `<th class="${day.isSunday ? 'is-sunday' : ''}">${day.num}</th>`
    ).join('')}</tr>`;

    body.innerHTML = lines.length ? lines.map(line => {
      const bookings = matrixLineBookings(line);
      const cells = days.map(day => {
        const booking = matrixBookingForDate(line, day.date, bookings);
        const data = dateWiseBookingData(booking, day);
        if (!booking) {
          return `<td class="line-plan-track-date-cell${day.isSunday ? ' is-sunday' : ''}"><div class="line-plan-rail-cell line-plan-rail-cell--free"><div class="line-plan-track-rails" aria-hidden="true"><span class="line-plan-track-node"></span></div><span class="line-plan-track-free">· Free</span></div></td>`;
        }
        const tone = bookingShiftTone(data.workingHours);
        const tags = [
          data.isPeak ? '<span class="line-plan-track-tag line-plan-track-tag--peak">Peak</span>' : '',
          data.isSundayWorking ? '<span class="line-plan-track-tag line-plan-track-tag--sun">Sun</span>' : '',
          !data.isWorking ? '<span class="line-plan-track-tag line-plan-track-tag--pause">Pause</span>' : ''
        ].filter(Boolean).join('');
        const label = [booking.row.style, booking.row.color].filter(Boolean).join(' · ');
        return `<td class="line-plan-track-date-cell${day.isSunday ? ' is-sunday' : ''}"><div class="line-plan-rail-cell line-plan-rail-cell--${tone}${data.isWorking ? '' : ' is-paused'}"><div class="line-plan-track-rails" aria-hidden="true"><span class="line-plan-track-node"></span></div><div class="line-plan-track-output"><strong>${escapeHtml(formatQuantity(data.output))} pcs</strong>${data.isWorking ? `<span class="line-plan-track-hours">${data.workingHours}h</span>` : ''}<small>${escapeHtml(label || `Line ${line.lineNumber}`)}</small><span>Eff ${escapeHtml(Number.isFinite(data.efficiency) ? `${formatQuantity(data.efficiency)}%` : '—')}</span><span>Cum ${escapeHtml(Number.isFinite(data.cumulative) ? formatQuantity(data.cumulative) : '—')}</span><span class="line-plan-track-tags">${tags}</span></div></div></td>`;
      }).join('');
      return `<tr><th scope="row" class="line-plan-track-line-col"><strong>Line ${escapeHtml(String(line.lineNumber).padStart(2, '0'))}</strong><small>${escapeHtml(`${line.floorName} · ${line.factoryName}`)}</small></th>${cells}</tr>`;
    }).join('') : `<tr><td class="ppa-matrix-empty" colspan="${days.length + 1}">No factory lines match the selected floor and search.</td></tr>`;

    const totals = dateWiseFactoryTotals(allFilteredLines, days);
    footer.innerHTML = `<tr><th scope="row" class="line-plan-track-line-col"><strong>Daily Factory Total</strong><small>All matching lines</small></th>${days.map(day => {
      const total = totals.get(day.iso) || { output: 0, activeLines: 0 };
      return `<td class="line-plan-total-cell${day.isSunday ? ' is-sunday' : ''}"><strong>${escapeHtml(formatQuantity(total.output))} pcs</strong><small>${escapeHtml(formatQuantity(total.activeLines))} active lines</small></td>`;
    }).join('')}</tr>`;
    if (printRange) {
      printRange.textContent = days.length
        ? `${formatDate(days[0].iso)} - ${formatDate(days[days.length - 1].iso)}`
        : '';
    }
  }

  function misMetricDefinitions() {
    return [
      { match: /earned minutes\s*\/day/i, label: 'Earned Minutes / Day', kind: 'quantity' },
      { match: /planned production qty/i, label: 'Planned Production Qty', kind: 'quantity' },
      { match: /production per day/i, label: 'Production per Day', kind: 'quantity' },
      { match: /average tailors/i, label: 'Average Tailors', kind: 'quantity' },
      { match: /^working days$/i, label: 'Working Days', kind: 'quantity' },
      { match: /^efficiency\s*\(%\)/i, label: 'Efficiency', kind: 'percent' },
      { match: /^changeovers$/i, label: 'Changeovers', kind: 'quantity' },
      { match: /^avg sam$/i, label: 'Avg SAM', kind: 'decimal' }
    ];
  }

  function misFormatNumber(value, maximumFractionDigits = 0) {
    return Number.isFinite(value)
      ? new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(value)
      : '—';
  }

  function misMetricValue(definition, value) {
    if (!Number.isFinite(value)) return '—';
    if (definition.kind === 'percent') {
      return `${misFormatNumber(Math.abs(value) <= 1 ? value * 100 : value, 1)}%`;
    }
    return misFormatNumber(value, definition.kind === 'decimal' ? 2 : 0);
  }

  function renderMISSummary(root, workbook) {
    const container = root.querySelector('[data-ppa-mis-summary-cards]');
    if (!container) return;
    const definitions = misMetricDefinitions();
    const metrics = definitions.map(definition => {
      const metric = workbook.summaryMetrics.find(item => definition.match.test(item.label));
      if (!metric) return null;
      const totalKey = Object.keys(metric.values).find(key => /^total\b/i.test(key));
      const value = totalKey ? metric.values[totalKey] : metric.values.Factory;
      if (!Number.isFinite(value)) return null;
      const breakdown = ['Factory', 'Shirts', 'Bags', 'Outsourcing']
        .filter(key => Number.isFinite(metric.values[key]))
        .map(key => `${key} ${misMetricValue(definition, metric.values[key])}`)
        .join(' · ');
      return `<article class="line-plan-mis-metric"><span>${escapeHtml(definition.label)}</span><strong>${escapeHtml(misMetricValue(definition, value))}</strong><small>${escapeHtml(breakdown || 'Workbook total')}</small></article>`;
    }).filter(Boolean);
    container.innerHTML = metrics.join('');
    container.hidden = metrics.length === 0;
  }

  function misSheetRowsByLine(sheet) {
    const rowsByLine = new Map();
    (sheet?.rows || []).forEach(row => {
      const line = String(row.line || 'Unlabelled line').trim();
      if (!rowsByLine.has(line)) rowsByLine.set(line, []);
      rowsByLine.get(line).push(row);
    });
    return rowsByLine;
  }

  function misAggregateRecords(records) {
    if (records.length === 1) return records[0];
    const latest = records[records.length - 1];
    const outputs = records.map(record => record.outputPerDay).filter(Number.isFinite);
    const cumulative = records.map(record => record.cumulativeOutput).filter(Number.isFinite);
    const efficiencies = records.filter(record =>
      Number.isFinite(record.efficiency) && Number.isFinite(record.outputPerDay) && record.outputPerDay > 0
    );
    const output = outputs.length ? outputs.reduce((sum, value) => sum + value, 0) : null;
    const outputWeight = efficiencies.reduce((sum, record) => sum + record.outputPerDay, 0);
    const efficiency = outputWeight
      ? efficiencies.reduce((sum, record) => sum + record.efficiency * record.outputPerDay, 0) / outputWeight
      : latest.efficiency;
    const uniqueValue = key => [...new Set(records.map(record => String(record[key] || '').trim()).filter(Boolean))].join(' / ');
    return {
      ...latest,
      style: uniqueValue('style'),
      buyer: uniqueValue('buyer'),
      file: uniqueValue('file'),
      outputPerDay: output,
      cumulativeOutput: cumulative.length ? Math.max(...cumulative) : null,
      efficiency,
      working: output !== null && output > 0
    };
  }

  function misEfficiencyClass(record) {
    if (!Number.isFinite(record.efficiency)) return 'mis-ramp';
    if (record.efficiency >= 60) return 'mis-peak';
    if (record.efficiency >= 40) return 'mis-developing';
    return 'mis-ramp';
  }

  function misRecordLabel(record, fallback) {
    const label = [record.style, record.buyer, record.file].filter(Boolean).join(' · ');
    return label || fallback;
  }

  function renderMISMatrix(root, sheet) {
    const head = root.querySelector('[data-ppa-mis-head]');
    const body = root.querySelector('[data-ppa-mis-rows]');
    const footer = root.querySelector('[data-ppa-mis-total]');
    const wrapper = root.querySelector('[data-ppa-mis-matrix-wrap]');
    const empty = root.querySelector('[data-ppa-mis-empty]');
    const title = root.querySelector('[data-ppa-mis-sheet-title]');
    const rangeLabel = root.querySelector('[data-ppa-mis-range-label]');
    if (!head || !body || !footer || !wrapper || !empty) return;

    if (title) title.textContent = sheet.name;
    const from = parsePlanDate(state.misFrom);
    const to = parsePlanDate(state.misTo);
    if (!from || !to || from > to) {
      wrapper.hidden = true;
      empty.hidden = false;
      empty.textContent = 'Choose a valid start and end date before viewing this sheet.';
      return;
    }
    const days = matrixDaysForRange({ from, to });
    if (rangeLabel) {
      rangeLabel.textContent = days.length
        ? `${formatDate(days[0].iso)} - ${formatDate(days[days.length - 1].iso)} · actual worksheet dates`
        : '';
    }
    if (sheet.isSummary || !sheet.rows.length) {
      wrapper.hidden = true;
      empty.hidden = false;
      empty.textContent = sheet.isSummary
        ? 'This summary sheet has no date-wise line rows. Select GS Line plan, Sampling line plan, or Bag Division Line plan for the railway matrix.'
        : 'No date-wise line rows were found on this sheet.';
      return;
    }

    const query = String(root.querySelector('[data-ppa-matrix-search]')?.value || '').trim().toLowerCase();
    const rowsByLine = misSheetRowsByLine(sheet);
    const lineNames = [...new Set([...(sheet.lineNames || []), ...rowsByLine.keys()])];
    const lines = lineNames.filter(line => {
      if (!query) return true;
      const rowText = (rowsByLine.get(line) || []).map(record =>
        [record.style, record.buyer, record.file].filter(Boolean).join(' ')
      ).join(' ');
      return `${line} ${rowText}`.toLowerCase().includes(query);
    });
    const rangeRows = sheet.rows.filter(row => row.date >= state.misFrom && row.date <= state.misTo);
    const recordsByLineDate = new Map();
    rangeRows.forEach(row => {
      const key = `${String(row.line || 'Unlabelled line').trim()}\u0000${row.date}`;
      if (!recordsByLineDate.has(key)) recordsByLineDate.set(key, []);
      recordsByLineDate.get(key).push(row);
    });
    const records = new Map([...recordsByLineDate].map(([key, values]) => [key, misAggregateRecords(values)]));
    const totals = new Map(days.map(day => [day.iso, { output: 0, activeLines: 0 }]));
    lines.forEach(line => {
      days.forEach(day => {
        const record = records.get(`${line}\u0000${day.iso}`);
        if (!record?.working) return;
        const total = totals.get(day.iso);
        total.output += record.outputPerDay;
        total.activeLines += 1;
      });
    });

    head.innerHTML = `<tr><th class="line-plan-track-line-col">Railway Track / Line</th>${days.map(day =>
      `<th class="${day.isSunday ? 'is-sunday' : ''}">${day.num}</th>`
    ).join('')}</tr>`;
    body.innerHTML = lines.length ? lines.map(line => {
      const lineRows = rangeRows.filter(row => String(row.line || 'Unlabelled line').trim() === line);
      const workingDays = new Set(lineRows.filter(row => row.working).map(row => row.date)).size;
      const lineTitle = /^\d+(?:\s*[&,/-]\s*\d+)*$/.test(line) ? `Line ${line}` : line;
      const cells = days.map(day => {
        const record = records.get(`${line}\u0000${day.iso}`);
        if (!record) {
          return `<td class="line-plan-track-date-cell${day.isSunday ? ' is-sunday' : ''}"><div class="line-plan-rail-cell line-plan-rail-cell--free"><div class="line-plan-track-rails" aria-hidden="true"><span class="line-plan-track-node"></span></div><span class="line-plan-track-free">· Free</span></div></td>`;
        }
        const outputText = Number.isFinite(record.outputPerDay)
          ? `${escapeHtml(formatQuantity(record.outputPerDay))} pcs`
          : '— pcs';
        const efficiencyText = Number.isFinite(record.efficiency)
          ? `${misFormatNumber(record.efficiency, 1)}%`
          : '—';
        const cumulativeText = Number.isFinite(record.cumulativeOutput)
          ? formatQuantity(record.cumulativeOutput)
          : '—';
        const tone = misEfficiencyClass(record);
        const tags = [
          Number.isFinite(record.efficiency)
            ? `<span class="line-plan-track-tag line-plan-mis-tag--${tone.replace('mis-', '')}">${tone === 'mis-peak' ? 'Peak' : tone === 'mis-developing' ? 'Developing' : 'Ramp-up'}</span>`
            : '<span class="line-plan-track-tag line-plan-track-tag--pause">Eff —</span>',
          day.isSunday && record.working
            ? '<span class="line-plan-track-tag line-plan-track-tag--sun">Sun</span>'
            : '',
          record.outputPerDay === null
            ? '<span class="line-plan-track-tag line-plan-track-tag--pause">Missing</span>'
            : record.outputPerDay <= 0
              ? '<span class="line-plan-track-tag line-plan-track-tag--pause">No output</span>'
              : ''
        ].filter(Boolean).join('');
        const details = [
          Number.isFinite(record.sam) ? `SAM ${misFormatNumber(record.sam, 2)}` : '',
          Number.isFinite(record.earnedMinutes) ? `Earned min ${formatQuantity(record.earnedMinutes)}` : '',
          Number.isFinite(record.tailors) ? `Tailors ${formatQuantity(record.tailors)}` : '',
          Number.isFinite(record.manpower) ? `MP ${formatQuantity(record.manpower)}` : '',
          Number.isFinite(record.helpers) ? `Helpers ${formatQuantity(record.helpers)}` : '',
          Number.isFinite(record.kb) ? `KB ${formatQuantity(record.kb)}` : ''
        ].filter(Boolean).join(' · ');
        return `<td class="line-plan-track-date-cell"><div class="line-plan-rail-cell line-plan-rail-cell--${tone}${record.working ? '' : ' is-paused'}"><div class="line-plan-track-rails" aria-hidden="true"><span class="line-plan-track-node"></span></div><div class="line-plan-track-output"><strong>${outputText}</strong><small>${escapeHtml(misRecordLabel(record, `Line ${line}`))}</small><span>Eff ${escapeHtml(efficiencyText)}</span><span>Cum ${escapeHtml(cumulativeText)}</span>${details ? `<small>${escapeHtml(details)}</small>` : ''}<span class="line-plan-track-tags">${tags}</span></div></div></td>`;
      }).join('');
      return `<tr><th scope="row" class="line-plan-track-line-col"><strong>${escapeHtml(lineTitle)}</strong><small>${formatQuantity(workingDays)} working days</small></th>${cells}</tr>`;
    }).join('') : `<tr><td class="ppa-matrix-empty" colspan="${days.length + 1}">No line groups match the current search.</td></tr>`;

    footer.innerHTML = `<tr><th scope="row" class="line-plan-track-line-col"><strong>Daily Factory Total</strong><small>${formatQuantity(lines.length)} matching lines</small></th>${days.map(day => {
      const total = totals.get(day.iso) || { output: 0, activeLines: 0 };
      return `<td class="line-plan-total-cell${day.isSunday ? ' is-sunday' : ''}"><strong>${escapeHtml(formatQuantity(total.output))} pcs</strong><small>${escapeHtml(formatQuantity(total.activeLines))} active lines</small></td>`;
    }).join('')}</tr>`;
    wrapper.hidden = false;
    empty.hidden = true;
  }

  function renderMISReport() {
    const root = getRoot();
    const panel = root?.querySelector('[data-ppa-mis-panel]');
    if (!panel) return;
    const workbook = state.misWorkbook;
    const sheetSelect = panel.querySelector('[data-ppa-mis-sheet]');
    const fileName = panel.querySelector('[data-ppa-mis-file-name]');
    const status = panel.querySelector('[data-ppa-mis-status]');
    const warning = panel.querySelector('[data-ppa-mis-warning]');
    const content = panel.querySelector('[data-ppa-mis-data]');
    const clearButton = panel.querySelector('[data-ppa-mis-clear]');
    const exportButton = panel.querySelector('[data-ppa-mis-export]');
    const printButton = panel.querySelector('[data-ppa-mis-print]');
    if (!workbook) return;

    if (sheetSelect && sheetSelect.options.length !== workbook.sheets.length) {
      sheetSelect.replaceChildren(...workbook.sheets.map(sheet => new Option(sheet.name, sheet.name)));
    }
    const sheet = workbook.sheets.find(item => item.name === state.misSelectedSheet) || workbook.sheets[0];
    if (!sheet) return;
    state.misSelectedSheet = sheet.name;
    if (sheetSelect) {
      sheetSelect.disabled = false;
      sheetSelect.value = sheet.name;
    }
    if (fileName) fileName.textContent = workbook.filename;
    if (status) status.textContent = `Loaded in memory only · ${formatQuantity(sheet.rows.length)} normalized daily rows · no live plans changed.`;
    if (clearButton) clearButton.disabled = false;
    if (exportButton) exportButton.disabled = sheet.isSummary || sheet.rows.length === 0;
    if (printButton) printButton.disabled = sheet.isSummary || sheet.rows.length === 0;
    if (content) content.hidden = false;

    const warnings = [];
    if (sheet.dateMismatch && sheet.minDate && sheet.maxDate) {
      const titleMonth = sheet.titleMonth || workbook.filenameMonth;
      const titleLabel = titleMonth ? formatDate(`${titleMonth}-01`).replace(/^\d{2} /, '') : 'the workbook title';
      warnings.push(`${sheet.name} title month is ${titleLabel}, but its actual rows span ${formatDate(sheet.minDate)}–${formatDate(sheet.maxDate)}; actual dates are used.`);
    }
    if (sheet.formulaErrorCount) {
      warnings.push(`${formatQuantity(sheet.formulaErrorCount)} formula-error cells skipped on this sheet; values display as —.`);
    }
    const otherSheetErrors = workbook.totalFormulaErrors - sheet.formulaErrorCount;
    if (otherSheetErrors > 0) {
      warnings.push(`${formatQuantity(otherSheetErrors)} formula-error cells skipped on other workbook sheets.`);
    }
    if (warning) {
      warning.textContent = warnings.join(' ');
      warning.hidden = warnings.length === 0;
    }
    renderMISSummary(root, workbook);
    renderMISMatrix(root, sheet);
  }

  function clearMISWorkbook() {
    state.misImportId += 1;
    state.misWorkbook = null;
    state.misSelectedSheet = '';
    state.misPrintActive = false;
    const root = getRoot();
    const panel = root?.querySelector('[data-ppa-mis-panel]');
    if (!panel) return;
    const fileInput = panel.querySelector('[data-ppa-mis-file]');
    const sheetSelect = panel.querySelector('[data-ppa-mis-sheet]');
    const fileName = panel.querySelector('[data-ppa-mis-file-name]');
    const status = panel.querySelector('[data-ppa-mis-status]');
    const warning = panel.querySelector('[data-ppa-mis-warning]');
    const summary = panel.querySelector('[data-ppa-mis-summary-cards]');
    const content = panel.querySelector('[data-ppa-mis-data]');
    if (fileInput) fileInput.value = '';
    if (sheetSelect) {
      sheetSelect.replaceChildren(new Option('Upload a workbook', ''));
      sheetSelect.disabled = true;
    }
    if (fileName) fileName.textContent = 'No workbook loaded';
    if (status) status.textContent = 'The workbook is parsed in this browser session only.';
    if (warning) {
      warning.textContent = '';
      warning.hidden = true;
    }
    if (summary) {
      summary.replaceChildren();
      summary.hidden = true;
    }
    if (content) content.hidden = true;
    root?.removeAttribute('data-ppa-mis-print');
    panel.open = false;
  }

  async function importMISWorkbook(file) {
    const root = getRoot();
    const panel = root?.querySelector('[data-ppa-mis-panel]');
    const status = panel?.querySelector('[data-ppa-mis-status]');
    if (!file) return;
    const importId = ++state.misImportId;
    state.misWorkbook = null;
    state.misSelectedSheet = '';
    state.misPrintActive = false;
    root?.removeAttribute('data-ppa-mis-print');
    const warning = panel?.querySelector('[data-ppa-mis-warning]');
    const summary = panel?.querySelector('[data-ppa-mis-summary-cards]');
    const content = panel?.querySelector('[data-ppa-mis-data]');
    const sheetSelect = panel?.querySelector('[data-ppa-mis-sheet]');
    const fileName = panel?.querySelector('[data-ppa-mis-file-name]');
    const clearButton = panel?.querySelector('[data-ppa-mis-clear]');
    const exportButton = panel?.querySelector('[data-ppa-mis-export]');
    const printButton = panel?.querySelector('[data-ppa-mis-print]');
    if (warning) warning.hidden = true;
    if (summary) {
      summary.replaceChildren();
      summary.hidden = true;
    }
    if (content) content.hidden = true;
    if (sheetSelect) sheetSelect.disabled = true;
    if (fileName) fileName.textContent = file.name;
    if (clearButton) clearButton.disabled = false;
    if (exportButton) exportButton.disabled = true;
    if (printButton) printButton.disabled = true;
    if (status) status.textContent = 'Reading workbook locally…';
    try {
      const parser = window.LinePlanMISReport?.parseWorkbook;
      if (typeof parser !== 'function') {
        throw new Error('The MIS workbook parser is unavailable. Refresh the application and try again.');
      }
      const workbook = await parser(file);
      if (importId !== state.misImportId) return;
      if (!workbook.sheets.some(sheet => sheet.rows.length) && !workbook.summaryMetrics.length) {
        throw new Error('No supported summary metrics or date-wise line rows were found in this workbook.');
      }
      state.misWorkbook = workbook;
      state.misSelectedSheet = workbook.sheets.some(sheet => sheet.name === 'GS Line plan')
        ? 'GS Line plan'
        : workbook.sheets.find(sheet => !sheet.isSummary)?.name || workbook.sheets[0]?.name || '';
      state.misMonth = workbook.filenameMonth || '2026-11';
      const [year, month] = state.misMonth.split('-').map(Number);
      state.misFrom = `${state.misMonth}-01`;
      state.misTo = `${state.misMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
      if (panel) {
        panel.open = true;
        panel.querySelector('[data-ppa-mis-month]').value = state.misMonth;
        panel.querySelector('[data-ppa-mis-from]').value = state.misFrom;
        panel.querySelector('[data-ppa-mis-to]').value = state.misTo;
      }
      renderMISReport();
    } catch (error) {
      if (importId !== state.misImportId) return;
      if (status) status.textContent = error instanceof Error
        ? `Workbook import failed: ${error.message}`
        : 'Workbook import failed. Choose a valid .xlsx file and try again.';
      window.showAppNotification?.(
        error instanceof Error ? error.message : 'Workbook import failed.',
        'error'
      );
    }
  }

  function applyMISDateRange() {
    const root = getRoot();
    const from = root?.querySelector('[data-ppa-mis-from]')?.value || '';
    const to = root?.querySelector('[data-ppa-mis-to]')?.value || '';
    const start = parsePlanDate(from);
    const end = parsePlanDate(to);
    if (!start || !end || start > end) {
      window.showAppNotification?.('Choose a valid date range for the MIS report.', 'error');
      return;
    }
    const days = Math.floor((end - start) / 86400000) + 1;
    if (days > 93) {
      window.showAppNotification?.('The MIS report date range cannot exceed 93 days.', 'error');
      return;
    }
    state.misFrom = from;
    state.misTo = to;
    state.misMonth = root.querySelector('[data-ppa-mis-month]')?.value || state.misMonth;
    renderMISReport();
  }

  function resetMISDateRange() {
    const root = getRoot();
    const month = root?.querySelector('[data-ppa-mis-month]')?.value || state.misMonth || '2026-11';
    if (!/^\d{4}-\d{2}$/.test(month)) {
      window.showAppNotification?.('Choose a valid month for the MIS report.', 'error');
      return;
    }
    const [year, monthNumber] = month.split('-').map(Number);
    if (monthNumber < 1 || monthNumber > 12) {
      window.showAppNotification?.('Choose a valid month for the MIS report.', 'error');
      return;
    }
    state.misMonth = month;
    state.misFrom = `${month}-01`;
    state.misTo = `${month}-${String(new Date(year, monthNumber, 0).getDate()).padStart(2, '0')}`;
    if (root) {
      root.querySelector('[data-ppa-mis-from]').value = state.misFrom;
      root.querySelector('[data-ppa-mis-to]').value = state.misTo;
    }
    renderMISReport();
  }

  function exportMISDateWiseMatrix() {
    const root = getRoot();
    const workbook = state.misWorkbook;
    const sheet = workbook?.sheets.find(item => item.name === state.misSelectedSheet);
    const from = state.misFrom;
    const to = state.misTo;
    if (!root || !sheet || sheet.isSummary) {
      window.showAppNotification?.('Select a line-plan sheet before exporting MIS dates.', 'error');
      return;
    }
    const lines = [...new Set([...(sheet.lineNames || []), ...misSheetRowsByLine(sheet).keys()])];
    const query = String(root.querySelector('[data-ppa-matrix-search]')?.value || '').trim().toLowerCase();
    const rowsByLine = misSheetRowsByLine(sheet);
    const visibleLines = lines.filter(line => !query ||
      `${line} ${(rowsByLine.get(line) || []).map(record => [record.style, record.buyer, record.file].join(' ')).join(' ')}`.toLowerCase().includes(query)
    );
    const range = { from: parsePlanDate(from), to: parsePlanDate(to) };
    if (!range.from || !range.to || range.from > range.to) {
      window.showAppNotification?.('Choose a valid date range before exporting MIS dates.', 'error');
      return;
    }
    const days = matrixDaysForRange(range);
    const byLineDate = new Map();
    sheet.rows.filter(row => row.date >= from && row.date <= to).forEach(row => {
      const key = `${String(row.line || 'Unlabelled line').trim()}\u0000${row.date}`;
      if (!byLineDate.has(key)) byLineDate.set(key, []);
      byLineDate.get(key).push(row);
    });
    const records = new Map([...byLineDate].map(([key, values]) => [key, misAggregateRecords(values)]));
    const totals = new Map(days.map(day => [day.iso, { output: 0, activeLines: 0 }]));
    const header = [
      'Date', 'Day', 'Sheet', 'Line', 'Style / File', 'Buyer', 'SAM / SMV',
      'Efficiency %', 'Output / Day pcs', 'Cumulative Output pcs',
      'Earned Minutes', 'Tailors', 'Manpower', 'Helpers', 'KB',
      'Actual Output pcs', 'Variance pcs', 'Working', 'Sunday Working'
    ];
    const csvValue = value => {
      const text = String(value ?? '');
      const safeText = /^[\t\r ]*[=+@-]/.test(text) ? `'${text}` : text;
      return `"${safeText.replace(/"/g, '""')}"`;
    };
    const dataRows = [];
    visibleLines.forEach(line => days.forEach(day => {
      const record = records.get(`${line}\u0000${day.iso}`);
      if (record?.working) {
        const total = totals.get(day.iso);
        total.output += record.outputPerDay;
        total.activeLines += 1;
      }
      dataRows.push([
        day.iso,
        new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(day.date),
        sheet.name,
        line,
        misRecordLabel(record || {}, ''),
        record?.buyer || '',
        record?.sam ?? '',
        record?.efficiency ?? '',
        record?.outputPerDay ?? '',
        record?.cumulativeOutput ?? '',
        record?.earnedMinutes ?? '',
        record?.tailors ?? '',
        record?.manpower ?? '',
        record?.helpers ?? '',
        record?.kb ?? '',
        record?.actualOutput ?? '',
        record?.variance ?? '',
        record?.working ? 'Working' : record ? 'No output / missing data' : 'Free',
        day.isSunday && record?.working ? 'Yes' : 'No'
      ]);
    }));
    days.forEach(day => {
      const total = totals.get(day.iso) || { output: 0, activeLines: 0 };
      dataRows.push([
        day.iso,
        new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(day.date),
        sheet.name,
        'Daily Factory Total',
        '',
        '',
        '',
        '',
        total.output,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        `${total.activeLines} active lines`,
        ''
      ]);
    });
    if (!dataRows.length) {
      window.showAppNotification?.('There are no line groups to export for this MIS sheet.', 'info');
      return;
    }
    const csv = `\uFEFF${[header, ...dataRows].map(row => row.map(csvValue).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `mis-date-wise-${sheet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${from}-to-${to}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printMISStatusReport() {
    const root = getRoot();
    const panel = root?.querySelector('[data-ppa-mis-panel]');
    const sheet = state.misWorkbook?.sheets.find(item => item.name === state.misSelectedSheet);
    if (!root || !panel || !sheet || sheet.isSummary || !sheet.rows.length) {
      window.showAppNotification?.('Select an imported line-plan sheet before printing the MIS report.', 'error');
      return;
    }
    if (state.misPrintActive) return;
    const wasOpen = panel.open;
    state.misPrintActive = true;
    panel.open = true;
    root.dataset.ppaMisPrint = 'true';
    const restore = () => {
      if (!state.misPrintActive) return;
      state.misPrintActive = false;
      root.removeAttribute('data-ppa-mis-print');
      panel.open = wasOpen;
    };
    window.addEventListener('afterprint', restore, { once: true });
    try {
      window.print();
    } catch (error) {
      window.removeEventListener('afterprint', restore);
      restore();
      window.showAppNotification?.(
        error instanceof Error ? `Could not open the MIS print dialog: ${error.message}` : 'Could not open the MIS print dialog.',
        'error'
      );
    }
  }

  function bookingsWithinRange(line, from, to) {
    return approvedMatrixBookings(line).filter(booking =>
      booking.start && booking.end && booking.start <= to && booking.end >= from
    );
  }

  function lineLockBooking(line) {
    return line.bookings.find(booking =>
      String(booking.row.allocation.status || 'allocated').toLowerCase() === 'allocated' &&
      String(booking.row.allocation.ppc_notification_status || '').toLowerCase() !== 'midrun_hold'
    ) || null;
  }

  function approvedMatrixBookings(line) {
    return line.bookings.filter(booking =>
      String(booking.approvalStatus || '').trim().toLowerCase() === 'approved'
    );
  }

  function matrixEfficiency(booking) {
    return numberValue(booking.row.allocation, ['actual_efficiency_percent', 'actual_efficiency'])
      ?? numberValue(booking.row.plan, ['actual_efficiency_percent', 'actual_efficiency'])
      ?? numberValue(booking.row.plan, ['peak_efficiency_percent', 'peakEfficiencyPercent']);
  }

  function planCurveStats(plan) {
    const summary = planSummaryObject(plan);
    const rows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    if (!rows.length) return null;
    const outputs = rows.map(row => Number(row?.output) || 0);
    const efficiencies = rows.map(row => Number(row?.efficiencyPercent ?? row?.efficiency_percent) || 0);
    const totalOutput = outputs.reduce((sum, value) => sum + value, 0);
    const basePeakOutput = numberValue(summary, ['sewingDailyOutput', 'sewing_daily_output'])
      ?? Math.max(...outputs);
    const workingHours = Number(plan?.working_hours_per_day ?? summary.workingHoursPerDay ?? 8);
    const defaultPeakOutput = Math.round(basePeakOutput * (
      Number.isInteger(workingHours) && workingHours >= 1 && workingHours <= 24
        ? workingHours
        : 8
    ) / 8);
    const dateHours = summary.workingHoursByDate &&
      typeof summary.workingHoursByDate === 'object' && !Array.isArray(summary.workingHoursByDate)
      ? Object.values(summary.workingHoursByDate).map(Number)
      : [];
    const peakOutput = Math.max(
      defaultPeakOutput,
      ...dateHours.filter(hours => Number.isInteger(hours) && hours >= 1 && hours <= 24)
        .map(hours => Math.round(basePeakOutput * hours / 8))
    );
    const peakIndex = outputs.indexOf(Math.max(...outputs));
    const peakRow = rows[peakIndex] || {};
    const peakEfficiency = numberValue(summary, ['peakEfficiencyPercent', 'peak_efficiency_percent'])
      ?? numberValue(plan, ['peak_efficiency_percent', 'peakEfficiencyPercent'])
      ?? Number(peakRow.efficiencyPercent ?? peakRow.efficiency_percent)
      ?? null;
    const daysToPeak = numberValue(summary, ['daysToPeak', 'days_to_peak'])
      ?? numberValue(plan, ['days_to_peak', 'daysToPeak'])
      ?? (peakIndex >= 0 ? Number(peakRow.day) || peakIndex + 1 : null);
    const weightedEfficiency = totalOutput
      ? outputs.reduce((sum, output, index) => sum + output * efficiencies[index], 0) / totalOutput
      : null;
    return {
      days: rows.length,
      firstOutput: outputs[0] ?? null,
      firstEfficiency: efficiencies[0] ?? null,
      peakOutput: Number.isFinite(peakOutput) ? peakOutput : null,
      peakEfficiency: Number.isFinite(peakEfficiency) ? peakEfficiency : null,
      daysToPeak,
      averageOutput: totalOutput ? totalOutput / rows.length : null,
      weightedEfficiency
    };
  }

  function curveStatsLabel(stats) {
    if (!stats) return '';
    const parts = [];
    if (Number.isFinite(stats.firstOutput)) {
      parts.push(`Day 1: ${formatQuantity(stats.firstOutput)} pcs${Number.isFinite(stats.firstEfficiency) ? ` @ ${formatQuantity(stats.firstEfficiency)}%` : ''}`);
    }
    if (Number.isFinite(stats.peakOutput)) {
      parts.push(`Peak: ${formatQuantity(stats.peakOutput)} pcs/d${Number.isFinite(stats.peakEfficiency) ? ` @ ${formatQuantity(stats.peakEfficiency)}%` : ''}${stats.daysToPeak ? ` · Day ${stats.daysToPeak}` : ''}`);
    }
    if (stats.days) parts.push(`${stats.days} production days`);
    return parts.join(' → ');
  }

  function bookingOutputLabel(booking) {
    if (booking.dailyOutput === null || booking.dailyOutput === undefined) return 'Target not tracked';
    const effectiveOutput = bookingEffectiveDailyOutput(booking);
    const peak = formatQuantity(effectiveOutput);
    const avg = Number.isFinite(booking.avgDailyOutput) ? booking.avgDailyOutput : null;
    return avg !== null && avg > 0 && avg < effectiveOutput
      ? `~${formatQuantity(Math.round(avg))} avg · ${peak} peak pcs/d`
      : `${peak} pcs/d`;
  }

  function planDayScheduleMap(booking) {
    if (booking._daySchedule !== undefined) return booking._daySchedule;
    const summary = planSummaryObject(booking.row?.plan);
    const list = Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [];
    const curveRows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    const entries = list
      .map(entry => ({
        d: String(entry?.d || ''),
        w: Number(entry?.w) || 0,
        c: Number(entry?.c) || 0,
        s: Number(entry?.s) || 0,
        f: Number(entry?.f) || 0,
        h: Number(entry?.h ?? entry?.workingHoursPerDay) || 0,
        m: entry?.m !== undefined && entry?.m !== null &&
          Number.isSafeInteger(Number(entry.m)) && Number(entry.m) >= 0
          ? Number(entry.m)
          : null,
        mpRatio: entry?.mpRatio !== undefined && entry?.mpRatio !== null &&
          Number.isFinite(Number(entry.mpRatio)) && Number(entry.mpRatio) >= 0
          ? Number(entry.mpRatio)
          : null,
        roles: entry?.roles && typeof entry.roles === 'object' && !Array.isArray(entry.roles)
          ? entry.roles
          : null
      }))
      .filter(entry => entry.d)
      .sort((a, b) => a.d.localeCompare(b.d));
    const map = new Map();
    let productionDay = 0;
    entries.forEach(entry => {
      if (entry.w !== 0) productionDay += 1;
      const curveRow = productionDay > 0 ? curveRows[productionDay - 1] : null;
      map.set(entry.d, {
        working: entry.w !== 0,
        cutting: entry.c,
        sewing: entry.s,
        finishing: entry.f,
        manpower: entry.m,
        manpowerRatio: entry.mpRatio,
        roles: entry.roles,
        curveSewing: curveRow ? (Number(curveRow.output) || 0) : null,
        efficiency: curveRow ? numberValue(curveRow, ['efficiencyPercent', 'efficiency_percent']) : null,
        cumulative: curveRow ? numberValue(curveRow, ['cumulativeOutput', 'cumulative_output']) : null,
        workingHoursPerDay: entry.h ||
          Number(curveRow?.workingHoursPerDay) ||
          Number(bookingWorkingHoursByDate(booking)[entry.d]) ||
          bookingWorkingHours(booking),
        productionDay: productionDay || null
      });
    });
    if (!map.size) {
      const start = booking.start ? new Date(booking.start) : parsePlanDate(booking.row?.startDate);
      const end = booking.end ? new Date(booking.end) : parsePlanDate(booking.row?.allocation?.end_date);
      let remaining = Number(booking.quantity) || 0;
      const dailyOutput = bookingEffectiveDailyOutput(booking);
      if (start && end && dailyOutput > 0 && remaining > 0 && start <= end) {
        const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
        const endKey = isoDate(end);
        let cumulative = 0;
        let day = 0;
        while (isoDate(cursor) <= endKey && remaining > 0) {
          if (cursor.getUTCDay() !== 0 || bookingIncludeSundays(booking)) {
            day += 1;
            const hours = Number(bookingWorkingHoursByDate(booking)[isoDate(cursor)]) ||
              bookingWorkingHours(booking);
            const output = Math.min(Math.round(dailyOutput * hours / bookingWorkingHours(booking)), remaining);
            remaining -= output;
            cumulative += output;
            map.set(isoDate(cursor), {
              working: true,
              cutting: 0,
              sewing: output,
              finishing: 0,
              curveSewing: null,
              efficiency: null,
              cumulative,
              workingHoursPerDay: hours,
              productionDay: day
            });
          }
          cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
      }
    }
    booking._daySchedule = map.size ? map : null;
    return booking._daySchedule;
  }

  function scheduledSewingOutput(entry) {
    const scheduledOutput = Number(entry?.sewing);
    const output = Number.isFinite(scheduledOutput) && scheduledOutput > 0
      ? scheduledOutput
      : Number(entry?.curveSewing ?? entry?.sewing);
    return Math.max(0, Math.round(Number.isFinite(output) ? output : 0));
  }

  function planDayOutput(booking, date) {
    const map = planDayScheduleMap(booking);
    if (!map) return null;
    const entry = map.get(isoDate(date));
    if (!entry) return null;
    return {
      working: entry.working,
      cutting: entry.cutting,
      sewing: scheduledSewingOutput(entry),
      actualSewing: entry.sewing,
      efficiency: entry.efficiency,
      cumulative: entry.cumulative,
      productionDay: entry.productionDay
    };
  }

  function isMidrunHeldAllocation(allocation) {
    return String(allocation?.ppc_notification_status || '').toLowerCase() === 'midrun_hold';
  }

  function midrunHoldForRow(row) {
    return (state.data?.factory_allocation_midrun_holds || []).find(hold =>
      String(hold.factory_allocation_id || '') === String(row?.id || '')
    ) || null;
  }

  function midrunHoldFacts(booking) {
    const hold = midrunHoldForRow(booking.row);
    const produced = hold
      ? Number(hold.produced_quantity)
      : numberValue(booking.row.allocation, ['produced_quantity']);
    const holdDate = hold?.hold_effective_date
      ? formatDate(String(hold.hold_effective_date).slice(0, 10))
      : '';
    const startDate = booking.start ? formatDate(isoDate(booking.start)) : '';
    const frozenLabel = Number.isFinite(produced)
      ? `${formatQuantity(produced)} pcs Frozen`
      : 'Frozen qty —';
    const rangeLabel = startDate && holdDate ? `${startDate} → ${holdDate}` : '';
    return { hold, frozenLabel, rangeLabel, holdDate };
  }

  function matrixBookingWindow(booking) {
    if (isMidrunHeldAllocation(booking.row.allocation)) {
      const holdDate = parsePlanDate(midrunHoldForRow(booking.row)?.hold_effective_date || '');
      if (holdDate) return { start: booking.start, end: holdDate };
    }
    return { start: booking.start, end: booking.end };
  }

  function planFabricLots(row) {
    let summary = row?.plan?.plan_summary;
    if (typeof summary === 'string') {
      try { summary = JSON.parse(summary); } catch (error) { summary = null; }
    }
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return [];
    if (summary.fabric_mode !== 'lot_wise' || !Array.isArray(summary.fabric_lots)) return [];
    return summary.fabric_lots;
  }

  function fabricLotArrivalOn(row, date) {
    const key = isoDate(date);
    return planFabricLots(row).find(lot => String(lot?.arrival_date || '') === key) || null;
  }

  function fabricPlanShortLabel(row) {
    const lots = planFabricLots(row);
    if (!lots.length) return '';
    const total = lots.reduce((sum, lot) => sum + (Number(lot?.qty) || 0), 0);
    return `Fabric: Lot-wise · ${lots.length} lot${lots.length === 1 ? '' : 's'} · ${formatQuantity(total)} pcs`;
  }

  function fabricPlanLabel(row) {
    const lots = planFabricLots(row);
    if (!lots.length) return '';
    const total = lots.reduce((sum, lot) => sum + (Number(lot?.qty) || 0), 0);
    const breakdown = lots.map(lot =>
      `L${lot?.lot_no ?? '?'}: ${formatQuantity(Number(lot?.qty) || 0)} pcs @ ${formatDate(String(lot?.arrival_date || '').slice(0, 10))}`
    ).join(' · ');
    return `Lot-wise · ${lots.length} lot${lots.length === 1 ? '' : 's'} · ${formatQuantity(total)} pcs — ${breakdown}`;
  }

  function renderMatrixInspector(allocationId, line) {
    const root = getRoot();
    const inspector = root.querySelector('[data-ppa-matrix-inspector]');
    if (!inspector) return;
    const booking = line.bookings.find(item => item.row.id === allocationId);
    if (!booking) return;
    const efficiency = matrixEfficiency(booking);
    const holdFacts = isMidrunHeldAllocation(booking.row.allocation) ? midrunHoldFacts(booking) : null;
    const details = [
      ['Line & Floor', `Line ${line.lineNumber} · ${line.floorName} · ${line.factoryName}`],
      ['Stitching Dates', `${booking.start ? formatDate(isoDate(booking.start)) : '—'} → ${booking.end ? formatDate(isoDate(booking.end)) : '—'}`],
      ...(holdFacts ? [[
        'Mid-Run Hold',
        `${holdFacts.frozenLabel}${holdFacts.rangeLabel ? ` · Line engaged ${holdFacts.rangeLabel}` : ''}${holdFacts.holdDate ? ` · Free from ${holdFacts.holdDate}` : ''}`
      ]] : []),
      ['Order Estd PCD', formatMatrixDate(booking.row.estdPcd)],
      ['Planned PCD', formatMatrixDate(booking.row.plannedPcd)],
      ['Variance (days)', booking.row.pcdVarianceDays === null ? '—' : `${booking.row.pcdVarianceDays} days`],
      ['SAM', booking.sam === null ? 'Not tracked' : `${formatQuantity(booking.sam)} mins`],
      ['Order Qty', `${formatQuantity(booking.quantity)} pcs`],
      ...(booking.plannedQuantity !== null
        ? [['Planned Qty', `${formatQuantity(booking.plannedQuantity)} pcs`]]
        : []),
      ['Daily Target', booking.dailyOutput === null && booking.avgDailyOutput === null
        ? 'Not tracked'
        : `${booking.avgDailyOutput !== null && Number.isFinite(booking.avgDailyOutput) ? `~${formatQuantity(Math.round(booking.avgDailyOutput))} pcs/d avg · ` : ''}${booking.dailyOutput === null ? '' : `${formatQuantity(bookingEffectiveDailyOutput(booking))} pcs/d peak · ${bookingWorkingHours(booking)}h/day`}`],
      ['Efficiency', efficiency === null ? 'Not tracked' : `${formatQuantity(efficiency)}%`],
      ...(curveStatsLabel(planCurveStats(booking.row.plan))
        ? [['Learning Curve', curveStatsLabel(planCurveStats(booking.row.plan))]]
        : []),
      ['Manpower (T/C/H/P)', `${formatQuantity(booking.tailors)} / ${formatQuantity(booking.checkers)} / ${formatQuantity(booking.helpers)} / ${formatQuantity(booking.pressmen)}`],
      ['Plan Status', booking.approvalStatus.replace(/_/g, ' ')],
      ...(fabricPlanLabel(booking.row) ? [['Fabric Plan', fabricPlanLabel(booking.row)]] : [])
    ];
    root.querySelector('[data-ppa-matrix-inspector-title]').textContent =
      [booking.row.style, booking.row.color, booking.row.buyer].filter(Boolean).join(' · ');
    root.querySelector('[data-ppa-matrix-inspector-status]').textContent =
      `${booking.approvalStatus.replace(/_/g, ' ')}${holdFacts ? ' · ON HOLD' : ''}`;
    root.querySelector('[data-ppa-matrix-inspector-details]').innerHTML = details.map(([label, text]) =>
      `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(text)}</strong></div>`
    ).join('');
    inspector.hidden = false;
    renderMatrixDayStrip(booking);
    renderMatrixLearningCurve(inspector, booking);
  }

  function renderMatrixLearningCurve(inspector, booking) {
    const canvas = inspector.querySelector('[data-ppa-learning-curve-chart]');
    const message = inspector.querySelector('[data-ppa-learning-curve-message]');
    const badge = inspector.querySelector('[data-ppa-learning-curve-peak]');
    if (!canvas || !message || !badge) return;
    window.ProductionLearningCurve?.destroy(canvas);
    badge.hidden = true;
    badge.textContent = '';
    const plan = booking.row.plan || {};
    const daysToPeak = numberValue(plan, ['days_to_peak', 'daysToPeak'])
      ?? planCurveStats(plan)?.daysToPeak
      ?? null;
    try {
      if (!window.ProductionLearningCurve) {
        throw new Error('The learning curve chart is unavailable. Reload the dashboard and try again.');
      }
      let summary = plan.plan_summary || {};
      if (typeof summary === 'string') {
        try {
          summary = JSON.parse(summary);
        } catch (error) {
          throw new Error(`Saved production plan summary is invalid: ${error.message}`);
        }
      }
      if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
        throw new Error('Saved production plan summary has an invalid format.');
      }
      const rows = window.ProductionLearningCurve.build({
        startDate: firstValue(plan, ['start_date', 'startDate'], booking.row.startDate),
        peakDailyOutput: bookingEffectiveDailyOutput(booking),
        orderQuantity: booking.quantity,
        workingHoursPerDay: bookingWorkingHours(booking),
        workingHoursByDate: bookingWorkingHoursByDate(booking),
        peakEfficiencyPercent: numberValue(plan, ['peak_efficiency_percent', 'peakEfficiencyPercent']),
        daysToPeak,
        includeSundays: firstValue(plan, ['include_sundays', 'includeSundays'], false) === true,
        efficiencyOverrides: summary.efficiencyOverrides
      });
      const result = window.ProductionLearningCurve.render(canvas, rows);
      const finalDay = rows[rows.length - 1];
      message.textContent = result.peakReached
        ? `${rows.length} stitching working days · Peak efficiency reached on Day ${result.peakDay}; order completes on Day ${finalDay.day}.`
        : `Order completes on Day ${finalDay.day} before peak efficiency is reached.`;
      if (result.peakReached) {
        badge.textContent = `Day ${result.peakDay} · Peak Reached`;
        badge.hidden = false;
      }
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'The learning curve could not be calculated.';
    }
  }

  function renderMatrixLineSummary(lines, range) {
    const root = getRoot();
    const tbody = root?.querySelector('[data-ppa-line-summary-rows]');
    const countEl = root?.querySelector('[data-ppa-line-summary-count]');
    if (!tbody) return;
    if (countEl) countEl.textContent = `${formatQuantity(lines.length)} Lines`;
    if (!lines.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="ppa-matrix-empty">No factory lines match the selected floor and search.</td></tr>';
      return;
    }
    const bookingFor = line => {
      const scheduled = approvedMatrixBookings(line).filter(booking => {
        const slot = matrixBookingWindow(booking);
        return slot.start && slot.end && slot.start <= range.to && slot.end >= range.from;
      });
      return scheduled[0] || lineLockBooking(line) || null;
    };
    tbody.innerHTML = lines.map(line => {
      const booking = bookingFor(line);
      const slot = booking ? matrixBookingWindow(booking) : null;
      const label = booking
        ? [booking.row.style, booking.row.color].filter(Boolean).join(' · ') || 'Allocated style'
        : '';
      const stats = booking ? planCurveStats(booking.row.plan) : null;
      const dayOne = stats?.firstOutput;
      const peak = stats?.peakOutput ?? booking?.dailyOutput ?? null;
      const busyRange = slot?.start && slot?.end
        ? `${formatDate(isoDate(slot.start))} → ${formatDate(isoDate(slot.end))}`
        : '—';
      const outputLabel = booking
        ? `Day 1: ${Number.isFinite(dayOne) ? `${formatQuantity(Math.round(dayOne))} pcs` : '—'} → Peak: ${Number.isFinite(peak) ? `${formatQuantity(Math.round(peak))} pcs/day` : '—'} · ${bookingWorkingHours(booking)}h/day`
        : '—';
      const inspectAttrs = booking
        ? `data-ppa-matrix-inspect="${escapeHtml(booking.row.id)}" data-ppa-matrix-line="${escapeHtml(line.id)}" role="button" tabindex="0"`
        : '';
      const sundayToggle = booking
        ? `<label class="ppa-sunday-toggle" data-ppa-sunday-stop><input type="checkbox" data-ppa-sunday-toggle="${escapeHtml(booking.row.id)}" ${bookingIncludeSundays(booking) ? 'checked' : ''}> <span>Include Sundays</span></label>`
        : '';
      const hoursControl = booking ? bookingWorkingHoursControl(booking, 'ppa-working-hours') : '';
      return `<tr ${inspectAttrs} class="${booking ? 'ppa-line-summary-clickable' : ''}">
        <td><strong>Line ${escapeHtml(String(line.lineNumber).padStart(2, '0'))}</strong><small>${escapeHtml(`${line.floorName} · ${line.factoryName}`)}</small></td>
        <td>${booking ? escapeHtml(`${label} · ${formatQuantity(booking.quantity)} pcs`) : '<span class="ppa-matrix-free">Free</span>'}${sundayToggle}${hoursControl}</td>
        <td>${escapeHtml(busyRange)}</td>
        <td>${escapeHtml(outputLabel)}</td>
        <td>${booking ? `<strong>${escapeHtml(formatQuantity(booking.quantity))} pcs</strong>` : '—'}</td>
      </tr>`;
    }).join('');
  }

  function renderMatrixDayStrip(booking) {
    const root = getRoot();
    const strip = root?.querySelector('[data-ppa-day-strip]');
    if (!strip) return;
    const map = planDayScheduleMap(booking);
    const startKey = booking.start ? isoDate(booking.start) : '';
    const endKey = booking.end ? isoDate(booking.end) : '';
    const entries = map
      ? [...map.entries()]
          .filter(([date]) => date >= startKey && date <= endKey)
          .map(([date, entry]) => ({ date, ...entry }))
          .filter(entry => entry.working &&
            (parsePlanDate(entry.date)?.getUTCDay() !== 0 || bookingIncludeSundays(booking)))
      : [];
    if (!entries.length) {
      strip.hidden = true;
      strip.innerHTML = '';
      return;
    }
    const cards = entries.map(entry => {
      const isProduction = Boolean(entry.productionDay);
      const dateManpower = bookingManpowerForDate(booking, entry.date, entry);
      const hasManpowerOverride = bookingHasDateManpowerOverride(booking, entry.date);
      const dayRoles = bookingRoleCountsForDate(booking, entry.date);
      const availableMinutes = dateManpower * Number(entry.workingHoursPerDay || bookingWorkingHours(booking)) * 60;
      const output = isProduction
        ? `${formatQuantity(Math.round(entry.curveSewing ?? entry.sewing))} pcs`
        : 'Pause';
      const meta = isProduction
        ? `Eff: ${entry.efficiency !== null && Number.isFinite(entry.efficiency) ? `${formatQuantity(Math.round(entry.efficiency))}%` : '—'} · Cum: ${entry.cumulative !== null && Number.isFinite(entry.cumulative) ? formatQuantity(Math.round(entry.cumulative)) : '—'}`
        : 'Fabric wait';
      return `<div class="ppa-day-card${isProduction ? '' : ' is-pause'}">
        <div class="ppa-day-card-top"><span>Day ${entry.productionDay ?? '—'}</span><span>${escapeHtml(formatDate(entry.date))}</span></div>
        ${dateWorkingHoursControl(booking, entry)}
        <strong>${escapeHtml(output)}</strong>
        <small>${escapeHtml(meta)}</small>
        <small>T/C/H/P ${formatQuantity(dayRoles.tailors)}/${formatQuantity(dayRoles.checkers)}/${formatQuantity(dayRoles.helpers)}/${formatQuantity(dayRoles.press)} · ${formatQuantity(dateManpower)} MP${hasManpowerOverride ? ' · override' : ''} · ${formatQuantity(availableMinutes)} min</small>
      </div>`;
    }).join('');
    strip.hidden = false;
    strip.innerHTML = `<div class="ppa-day-strip-head"><strong>Day-by-Day Sewing Output</strong><span>${escapeHtml(formatDate(startKey))} → ${escapeHtml(formatDate(endKey))}</span></div><div class="ppa-day-strip-grid">${cards}</div>`;
  }

  function matrixLineBookings(line) {
    return approvedMatrixBookings(line)
      .filter(booking => booking.start && booking.end)
      .sort((a, b) => a.start - b.start);
  }

  function defaultMatrixMonth() {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [year, month] = currentMonth.split('-').map(Number);
    const currentStart = parsePlanDate(`${currentMonth}-01`);
    const currentEnd = new Date(Date.UTC(year, month, 0));
    const today = parsePlanDate(
      `${currentMonth}-${String(now.getDate()).padStart(2, '0')}`
    );
    const bookings = visibleLines().flatMap(line => matrixLineBookings(line));
    if (bookings.some(booking => {
      const slot = matrixBookingWindow(booking);
      return slot.start && slot.end && slot.start <= currentEnd && slot.end >= currentStart;
    })) {
      return currentMonth;
    }

    const upcoming = bookings
      .filter(booking => matrixBookingWindow(booking).end >= today)
      .sort((left, right) => left.start - right.start)[0];
    if (upcoming?.start) return isoDate(upcoming.start).slice(0, 7);

    const latestPast = bookings.sort((left, right) => right.end - left.end)[0];
    return latestPast?.start ? isoDate(latestPast.start).slice(0, 7) : currentMonth;
  }

  function primaryMatrixBooking(line, range) {
    const bookings = matrixLineBookings(line);
    return bookings.find(booking => {
      const slot = matrixBookingWindow(booking);
      return slot.start && slot.end && slot.start <= range.to && slot.end >= range.from;
    }) || bookings[0] ||
      approvedMatrixBookings(line).find(booking => !booking.start || !booking.end) || null;
  }

  function bookingActiveOn(booking, date) {
    const slot = matrixBookingWindow(booking);
    if (!slot.start || !slot.end || slot.start > date || slot.end < date) return false;
    const map = planDayScheduleMap(booking);
    if (map) {
      const entry = map.get(isoDate(date));
      return Boolean(entry && entry.working && (entry.curveSewing ?? entry.sewing) > 0);
    }
    return date.getUTCDay() !== 0;
  }

  function renderLinePlanKpis(lines, range) {
    const root = getRoot();
    const busy = lines.filter(line => line.status === 'occupied').length;
    const free = lines.filter(line => line.status === 'free').length;
    const bookings = new Map();
    lines.forEach(line => {
      matrixLineBookings(line).forEach(booking => {
        const slot = matrixBookingWindow(booking);
        if (slot.start && slot.end && slot.start <= range.to && slot.end >= range.from) {
          bookings.set(String(booking.row.id), booking);
        }
      });
    });
    const quantity = [...bookings.values()].reduce((sum, booking) =>
      sum + (Number(booking.quantity) || 0), 0);
    const lineKpi = root?.querySelector('[data-ppa-kpi-lines]');
    const quantityKpi = root?.querySelector('[data-ppa-kpi-quantity]');
    const bookingsKpi = root?.querySelector('[data-ppa-kpi-bookings]');
    const queueKpi = root?.querySelector('[data-ppa-kpi-queue]');
    if (lineKpi) lineKpi.textContent = `${busy} busy · ${free} free`;
    if (quantityKpi) quantityKpi.textContent = `${formatQuantity(quantity)} pcs`;
    if (bookingsKpi) bookingsKpi.textContent = formatQuantity(bookings.size);

    const plannerContext = window.ProductionPlanVsAllocation?.getPlannerContext?.();
    if (!plannerContext?.data || typeof window.LinePlanner?.buildUnallocatedQueueItems !== 'function') {
      if (queueKpi) queueKpi.textContent = 'Unavailable';
      return;
    }
    const queueItems = window.LinePlanner.buildUnallocatedQueueItems({
      ...plannerContext,
      selectedUnitFilter: state.selectedUnitFilter
    });
    const queueQuantity = queueItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
    if (queueKpi) {
      queueKpi.textContent = `${formatQuantity(queueItems.length)} items · ${formatQuantity(queueQuantity)} pcs`;
    }
  }

  function matrixBookingBarStats(booking) {
    const stats = planCurveStats(booking.row.plan);
    const dayOne = stats?.firstOutput;
    const peak = stats?.peakOutput ?? booking.dailyOutput ?? null;
    const parts = [];
    if (Number.isFinite(dayOne)) parts.push(`D1: ${formatQuantity(Math.round(dayOne))}`);
    if (Number.isFinite(peak)) parts.push(`Peak: ${formatQuantity(Math.round(peak))}/d`);
    return parts.join(' → ');
  }

  function matrixDayTooltipAttributes(booking, entry, date) {
    if (!booking || !entry?.working) return '';
    const metrics = matrixDayCostMetrics(booking, entry, date);
    if (!metrics.isWorking) return '';
    return ` data-ppa-day-tooltip data-day-tooltip-pcs="${escapeHtml(formatQuantity(metrics.dayOutputPcs))}" data-day-tooltip-efficiency="${escapeHtml(Number.isFinite(entry.efficiency) ? `${formatQuantity(Math.round(entry.efficiency))}%` : '—')}" data-day-tooltip-cost="${escapeHtml(formatCotMoney(metrics.cotPerPc))}" data-day-tooltip-hours="${escapeHtml(`${metrics.dayShiftHours}h`)}" data-day-tooltip-manpower="${escapeHtml(formatQuantity(metrics.dateManpower))}" data-day-tooltip-minutes="${escapeHtml(formatQuantity(metrics.availableMinutes))}"`;
  }

  function matrixDayDetailField(label, value) {
    const content = value && typeof value === 'object' && typeof value.html === 'string'
      ? value.html
      : escapeHtml(String(value ?? '—'));
    return `<div class="line-plan-day-detail-field"><dt>${escapeHtml(label)}</dt><dd>${content}</dd></div>`;
  }

  function renderMatrixDayDetailsDialog(root, line, booking, date) {
    if (!line || !booking) return;
    let dialog = root.querySelector('[data-ppa-day-details-dialog]');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'line-plan-day-details-dialog';
      dialog.setAttribute('data-ppa-day-details-dialog', '');
      dialog.setAttribute('aria-label', 'Line schedule and cost details');
      root.appendChild(dialog);
    }
    const row = booking.row;
    const schedule = planDayScheduleMap(booking);
    const dates = schedule ? [...schedule.keys()].sort() : [];
    if (date && !dates.includes(date)) dates.push(date);
    dates.sort();
    const selectedDate = dates.includes(date) ? date : dates[0] || '';
    const entry = schedule?.get(selectedDate) || null;
    const metrics = matrixDayCostMetrics(booking, entry, selectedDate);
    const dateObject = parsePlanDate(selectedDate);
    const isSunday = dateObject?.getUTCDay() === 0;
    const slot = matrixBookingWindow(booking);
    const runSummary = matrixPlannedRunCostSummary(booking);
    const dateRoles = bookingRoleCountsForDate(booking, selectedDate);
    const pendingBalance = Math.max(0, booking.quantity - (booking.manpowerPlanQuantity || 0));
    const cumulative = metrics.cumulativePcs;
    const selectedUnitId = String(window.tenantContext?.getSelectedUnitIdOrNull?.() || '');
    const canEditQuantity = canEditPlan() &&
      selectedUnitId === String(line.factoryId || '') &&
      booking.manpowerPlanQuantity !== null;
    const dateOptions = dates.map(value =>
      `<option value="${escapeHtml(value)}"${value === selectedDate ? ' selected' : ''}>${escapeHtml(formatDate(value))}</option>`
    ).join('');
    const quantityEditor = booking.manpowerPlanQuantity === null
      ? `<span class="line-plan-day-detail-muted">No saved manpower plan</span>${canEditPlan() && selectedUnitId === String(line.factoryId || '')
        ? `<button type="button" class="line-plan-day-detail-action" data-ppa-open-manpower-editor="${escapeHtml(booking.row.id)}">Add plan</button>`
        : ''}`
      : `<div class="line-plan-day-quantity-edit"><input type="number" min="1" max="${escapeHtml(String(booking.quantity))}" step="1" value="${escapeHtml(String(booking.manpowerPlanQuantity))}" data-ppa-manpower-plan-quantity aria-label="Manpower plan quantity in pieces"${canEditQuantity ? '' : ' disabled'}><button type="button" class="line-plan-day-detail-action" data-ppa-manpower-quantity-save="${escapeHtml(booking.row.id)}" data-ppa-manpower-unit="${escapeHtml(line.factoryId)}"${canEditQuantity ? '' : ' disabled'}>Save</button></div>`;
    const detailGroups = [
      {
        title: 'Schedule & Style',
        fields: [
          ['Date', { html: `<select data-ppa-day-dialog-date aria-label="Inspector date">${dateOptions}</select>` }],
          ['Line / floor / unit', `Line ${String(line.lineNumber).padStart(2, '0')} · ${line.floorName} · ${line.factoryName}`],
          ['Style / color', [row.style, row.color].filter(Boolean).join(' · ') || 'Allocated style'],
          ['Buyer', row.buyer || '—'],
          ['Status', metrics.isWorking ? 'Working day' : isSunday && !bookingIncludeSundays(booking) ? 'Sunday excluded' : entry ? 'Non-working day' : 'Daily schedule unavailable'],
          ['Production day', entry?.productionDay ?? '—'],
          ['Working hours', `${metrics.dayShiftHours}h`],
          ['Date role overrides', { html: dateRoleOverrideControl(booking, selectedDate, line.factoryId) }],
          ['Available minutes', formatQuantity(metrics.availableMinutes)],
          ['Sunday', isSunday ? bookingIncludeSundays(booking) ? 'Included' : 'Excluded' : 'Not Sunday']
        ]
      },
      {
        title: 'Output & Quantities',
        fields: [
          ['Daily output', `${formatQuantity(metrics.dayOutputPcs)} pcs`],
          ['Efficiency %', metrics.isWorking && Number.isFinite(entry?.efficiency) ? `${formatQuantity(Math.round(entry.efficiency))}%` : '—'],
          ['Cumulative pcs', `${formatQuantity(cumulative)} pcs`],
          ['Order quantity', `${formatQuantity(booking.quantity)} pcs`],
          ['Manpower plan qty', { html: quantityEditor }],
          ['Pending / unplanned balance', `${formatQuantity(pendingBalance)} pcs`],
          ['Booking window', slot.start && slot.end ? `${formatDate(isoDate(slot.start))} → ${formatDate(isoDate(slot.end))}` : 'Dates not set'],
          ['Est. / planned PCD', `${formatMatrixDate(row.estdPcd)} / ${formatMatrixDate(row.plannedPcd)}`]
        ]
      },
      {
        title: 'Manpower & SAM',
        fields: [
          ['SAM', booking.sam === null ? 'Not tracked' : `${formatQuantity(booking.sam)} mins`],
          ['Planned manpower', `${formatQuantity(metrics.plannedManpower)} people`],
          ['Daily manpower', `${formatQuantity(metrics.dateManpower)} people${bookingHasDateManpowerOverride(booking, selectedDate) ? ' · override' : ''}`],
          ['Manpower roles', booking.manpowerBreakdown || 'Role details unavailable'],
          ['Daily T / C / H / P', `${formatQuantity(dateRoles.tailors)} / ${formatQuantity(dateRoles.checkers)} / ${formatQuantity(dateRoles.helpers)} / ${formatQuantity(dateRoles.press)}`],
          ['Target efficiency', Number.isFinite(booking.targetEfficiency) ? `${formatQuantity(booking.targetEfficiency)}%` : '—']
        ]
      },
      {
        title: 'COT Breakdown',
        fields: [
          ['Manpower cost / hour', formatCotMoney(metrics.cotPerHour)],
          ['Selected day cost / day', formatCotMoney(metrics.cotPerDay)],
          ['Selected day cost / pc (day cost ÷ daily pcs)', formatCotMoney(metrics.cotPerPc)],
          ['Est. cost / pc @ target efficiency', formatCotMoney(booking.targetCostPerPiece)],
          ['Est. plan manpower cost (planned qty)', formatCotMoney(runSummary?.totalCot ?? null)]
        ]
      }
    ];
    dialog.dataset.ppaDayDialogLine = line.id;
    dialog.dataset.ppaDayDialogBooking = booking.row.id;
    dialog.dataset.ppaDayDialogDate = selectedDate;
    dialog.innerHTML = `<header class="line-plan-day-details-head"><div><h3>${escapeHtml([row.style, row.color].filter(Boolean).join(' · ') || 'Line details')}</h3><p>${escapeHtml(`Line ${String(line.lineNumber).padStart(2, '0')} · ${line.floorName} · ${line.factoryName}`)}</p></div><button type="button" data-ppa-day-dialog-close aria-label="Close details">×</button></header><div class="line-plan-day-details-grid">${detailGroups.map(group =>
      `<section class="line-plan-day-details-column"><h4>${escapeHtml(group.title)}</h4><dl>${group.fields.map(([label, value]) =>
        matrixDayDetailField(label, value)
      ).join('')}</dl></section>`
    ).join('')}</div>`;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }

  function openMatrixDayDetails(root, lineId, bookingId, date) {
    const line = state.lineInventory.find(item => String(item.id) === String(lineId));
    const booking = line?.bookings.find(item => String(item.row?.id) === String(bookingId));
    if (!line || !booking) {
      showError('The selected line booking is unavailable. Refresh the Line Plan and try again.');
      return;
    }
    renderMatrixDayDetailsDialog(root, line, booking, date);
  }

  async function saveMatrixManpowerQuantity(root, button) {
    const dialog = root.querySelector('[data-ppa-day-details-dialog]');
    const lineId = dialog?.dataset.ppaDayDialogLine || '';
    const bookingId = button.dataset.ppaManpowerQuantitySave || '';
    const line = state.lineInventory.find(item => String(item.id) === String(lineId));
    const booking = line?.bookings.find(item => String(item.row?.id) === String(bookingId));
    const quantityInput = dialog?.querySelector('[data-ppa-manpower-plan-quantity]');
    const quantity = Number(quantityInput?.value);
    if (!line || !booking || !quantityInput) {
      showError('The selected manpower plan is unavailable. Reopen the Line Plan details and retry.');
      return;
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > booking.quantity) {
      showError(`Manpower plan quantity must be a whole number between 1 and ${formatQuantity(booking.quantity)} pcs.`);
      quantityInput.focus();
      return;
    }
    if (typeof window.ppcDashboardApi?.updateManpowerPlanQuantity !== 'function') {
      showError('Manpower quantity save service is unavailable. Refresh the application and retry.');
      return;
    }
    button.disabled = true;
    try {
      await window.ppcDashboardApi.updateManpowerPlanQuantity(
        booking.row.id,
        quantity,
        button.dataset.ppaManpowerUnit
      );
      await loadData(true);
      const updatedLine = state.lineInventory.find(item => String(item.id) === String(lineId));
      const updatedBooking = updatedLine?.bookings.find(item => String(item.row?.id) === String(bookingId));
      if (!updatedLine || !updatedBooking) {
        throw new Error('Manpower quantity was saved, but the updated line booking could not be loaded. Refresh the Line Plan.');
      }
      renderMatrixDayDetailsDialog(
        root,
        updatedLine,
        updatedBooking,
        dialog.dataset.ppaDayDialogDate || ''
      );
      window.showAppNotification?.('Manpower plan quantity updated.', 'success');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Manpower plan quantity could not be updated.');
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  async function persistMatrixDateRoles(root, button, roleCounts) {
    const dialog = root.querySelector('[data-ppa-day-details-dialog]');
    const lineId = dialog?.dataset.ppaDayDialogLine || '';
    const bookingId = button.dataset.ppaDateRoleSave || button.dataset.ppaDateRoleReset || '';
    const dateISO = button.dataset.date || dialog?.dataset.ppaDayDialogDate || '';
    const line = state.lineInventory.find(item => String(item.id) === String(lineId));
    const booking = line?.bookings.find(item => String(item.row?.id) === String(bookingId));
    const roleInputs = [...(dialog?.querySelectorAll('[data-ppa-date-role]') || [])];
    if (!line || !booking || !dialog || roleInputs.length !== 4) {
      showError('The selected date role override is unavailable. Reopen the Line Plan details and retry.');
      return;
    }
    if (typeof window.LinePlanner?.setBookingDateRoles !== 'function') {
      showError('Date role overrides cannot be saved because the line planner is unavailable.');
      return;
    }
    button.disabled = true;
    roleInputs.forEach(input => { input.disabled = true; });
    try {
      await window.LinePlanner.setBookingDateRoles(bookingId, dateISO, roleCounts);
      await loadData(true);
      const updatedLine = state.lineInventory.find(item => String(item.id) === String(lineId));
      const updatedBooking = updatedLine?.bookings.find(item => String(item.row?.id) === String(bookingId));
      if (!updatedLine || !updatedBooking) {
        throw new Error('Date roles were saved, but the updated line booking could not be loaded. Refresh the Line Plan.');
      }
      renderMatrixDayDetailsDialog(root, updatedLine, updatedBooking, dateISO);
      window.showAppNotification?.(roleCounts
        ? 'Date roles saved; daily capacity, cost, and schedule were recalculated.'
        : 'Date roles reset to the booking baseline.', 'success');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Date role override could not be saved.');
    } finally {
      if (button.isConnected) button.disabled = false;
      roleInputs.forEach(input => { if (input.isConnected) input.disabled = false; });
    }
  }

  async function saveMatrixDateRoles(root, button) {
    const dialog = root.querySelector('[data-ppa-day-details-dialog]');
    const roleInputs = [...(dialog?.querySelectorAll('[data-ppa-date-role]') || [])];
    if (roleInputs.length !== 4) {
      showError('The date role fields are unavailable. Reopen the Line Plan details and retry.');
      return;
    }
    const roleCounts = {};
    for (const input of roleInputs) {
      const count = Number(input.value);
      if (!input.value.trim() || !Number.isSafeInteger(count) || count < 0) {
        showError(`${input.closest('label')?.querySelector('span')?.textContent || 'Role'} must be a non-negative whole number.`);
        input.focus();
        return;
      }
      roleCounts[input.dataset.ppaDateRole] = count;
    }
    await persistMatrixDateRoles(root, button, roleCounts);
  }

  async function resetMatrixDateRoles(root, button) {
    await persistMatrixDateRoles(root, button, null);
  }

  function showMatrixDayCursorTooltip(root, cell, event) {
    const tooltip = root.querySelector('[data-ppa-day-output-tooltip]');
    if (!tooltip) return;
    tooltip.innerHTML = `<div><span>Pcs</span><strong>${escapeHtml(cell.dataset.dayTooltipPcs || '—')}</strong></div><div><span>Hours / MP</span><strong>${escapeHtml(cell.dataset.dayTooltipHours || '—')} / ${escapeHtml(cell.dataset.dayTooltipManpower || '—')}</strong></div><div><span>Available Min</span><strong>${escapeHtml(cell.dataset.dayTooltipMinutes || '—')}</strong></div><div><span>Efficiency %</span><strong>${escapeHtml(cell.dataset.dayTooltipEfficiency || '—')}</strong></div><div><span>Per Pc Cost</span><strong>${escapeHtml(cell.dataset.dayTooltipCost || '—')}</strong></div>`;
    tooltip.hidden = false;
    const margin = 10;
    const left = Math.max(margin, Math.min(event.clientX + 14, window.innerWidth - tooltip.offsetWidth - margin));
    const top = Math.max(margin, Math.min(event.clientY + 14, window.innerHeight - tooltip.offsetHeight - margin));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function renderPerformanceMatrix() {
    const root = getRoot();
    if (!root) return;
    const dayOutputTooltip = root.querySelector('[data-ppa-day-output-tooltip]');
    if (dayOutputTooltip) dayOutputTooltip.hidden = true;
    setMatrixDetailView(state.matrixDetailView);
    if (!state.matrixMonth || !/^\d{4}-\d{2}$/.test(state.matrixMonth)) {
      state.matrixMonth = defaultMatrixMonth();
    }
    const monthSelect = root.querySelector('[data-ppa-matrix-month-select]');
    if (monthSelect && monthSelect.options.length !== 25) {
      const now = new Date();
      const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const options = [];
      for (let offset = -12; offset <= 12; offset += 1) {
        const date = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + offset, 1));
        options.push(new Option(monthFormat.format(date), `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`));
      }
      monthSelect.replaceChildren(...options);
    }
    if (monthSelect) monthSelect.value = state.matrixMonth;

    const fromInput = root.querySelector('[data-ppa-matrix-from]');
    const toInput = root.querySelector('[data-ppa-matrix-to]');
    if (!state.matrixRangeActive) {
      const [year, month] = state.matrixMonth.split('-').map(Number);
      state.matrixFrom = `${state.matrixMonth}-01`;
      state.matrixTo = `${state.matrixMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
    }
    if (fromInput) fromInput.value = state.matrixFrom;
    if (toInput) toInput.value = state.matrixTo;

    const range = matrixRange();
    const head = root.querySelector('[data-ppa-matrix-head]');
    const body = root.querySelector('[data-ppa-matrix-rows]');
    const summaryBody = root.querySelector('[data-ppa-line-summary-rows]');
    const summaryCount = root.querySelector('[data-ppa-line-summary-count]');
    const rangeLabel = root.querySelector('[data-ppa-matrix-range]');
    const statusFilter = root.querySelector('[data-ppa-matrix-status]');
    const pageSizeFilter = root.querySelector('[data-ppa-matrix-page-size]');
    if (!range || !head || !body) return;
    if (statusFilter) statusFilter.value = state.matrixStatus;
    if (pageSizeFilter) pageSizeFilter.value = state.matrixPageSize === null
      ? 'all'
      : String(state.matrixPageSize);

    const days = matrixDaysForRange(range);
    state.matrixDaysISO = days.map(day => day.iso);
    const filteredLines = filteredMatrixLines(root);
    renderLinePlanKpis(filteredLines, range);

    if (!filteredLines.some(line => line.id === state.matrixSelectedLineId)) {
      state.matrixSelectedLineId = (filteredLines.find(line => matrixLineBookings(line).length) || filteredLines[0])?.id || '';
      state.matrixSelectedRowId = '';
    }
    const pageCount = state.matrixPageSize === null
      ? 1
      : Math.max(1, Math.ceil(filteredLines.length / state.matrixPageSize));
    state.matrixPage = Math.min(Math.max(0, state.matrixPage), pageCount - 1);
    const pageStart = state.matrixPageSize === null ? 0 : state.matrixPage * state.matrixPageSize;
    const lines = state.matrixPageSize === null
      ? filteredLines
      : filteredLines.slice(pageStart, pageStart + state.matrixPageSize);
    const pageStatus = root.querySelector('[data-ppa-matrix-page-status]');
    const previousPage = root.querySelector('[data-ppa-matrix-page-step="-1"]');
    const nextPage = root.querySelector('[data-ppa-matrix-page-step="1"]');
    if (pageStatus) {
      pageStatus.textContent = filteredLines.length
        ? `Lines ${pageStart + 1}–${pageStart + lines.length} of ${filteredLines.length}`
        : '0 lines';
    }
    if (previousPage) previousPage.disabled = state.matrixPage <= 0;
    if (nextPage) nextPage.disabled = state.matrixPage >= pageCount - 1;

    if (rangeLabel) {
      rangeLabel.textContent = days.length
        ? `${formatDate(isoDate(days[0].date))} – ${formatDate(isoDate(days[days.length - 1].date))}`
        : '';
    }
    if (summaryCount) summaryCount.textContent = `${formatQuantity(filteredLines.length)} Lines`;

    const firstDay = days[0]?.date;
    const lastDay = days[days.length - 1]?.date;
    const monthFormatter = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const monthHeading = firstDay
      ? `LINE · ${monthFormatter.format(firstDay).toUpperCase()}${lastDay &&
        (firstDay.getUTCMonth() !== lastDay.getUTCMonth() || firstDay.getUTCFullYear() !== lastDay.getUTCFullYear())
        ? ` – ${monthFormatter.format(lastDay).toUpperCase()}`
        : ''}`
      : 'LINE';
    head.innerHTML = `<tr><th class="ppa-gantt-line-col">${escapeHtml(monthHeading)}</th>${days.map(day =>
      `<th class="${day.isSunday ? 'is-sunday' : ''}"><span class="line-plan-gantt-date-number">${day.num}</span><small class="line-plan-gantt-weekday">${day.weekday}</small></th>`
    ).join('')}</tr>`;

    if (summaryBody) {
      summaryBody.innerHTML = lines.length ? lines.map(line => {
        const booking = primaryMatrixBooking(line, range);
        const approvalPending = !booking && Boolean(lineLockBooking(line));
        const slot = booking ? matrixBookingWindow(booking) : null;
        const label = booking
          ? [booking.row.style, booking.row.color].filter(Boolean).join(' · ') || 'Allocated style'
          : approvalPending ? 'Plan approval pending' : '';
        const stats = booking ? planCurveStats(booking.row.plan) : null;
        const dayOne = stats?.firstOutput;
        const peak = stats?.peakOutput ?? booking?.dailyOutput ?? null;
        const busyRange = slot?.start && slot?.end
          ? `${formatDate(isoDate(slot.start))} → ${formatDate(isoDate(slot.end))}`
          : booking ? 'Dates not set' : approvalPending ? 'Line reserved' : '—';
        const outputLabel = booking
          ? `Day 1: ${Number.isFinite(dayOne) ? `${formatQuantity(Math.round(dayOne))} pcs` : '—'} → Peak: ${Number.isFinite(peak) ? `${formatQuantity(Math.round(peak))} pcs/day` : '—'}`
          : approvalPending ? 'Awaiting production-plan approval' : '—';
        const inspectAttrs = booking
          ? `data-ppa-matrix-inspect="${escapeHtml(booking.row.id)}" data-ppa-matrix-line="${escapeHtml(line.id)}" role="button" tabindex="0"`
          : `data-ppa-select-line="${escapeHtml(line.id)}"`;
        const selected = line.id === state.matrixSelectedLineId ? ' is-selected' : '';
        return `<tr class="ppa-clean-clickable${selected}" ${inspectAttrs}>
          <td><strong>Line ${escapeHtml(String(line.lineNumber).padStart(2, '0'))}</strong><small>${escapeHtml(`${line.floorName} · ${line.factoryName}`)}</small>${approvalPending ? '<small>Plan approval pending</small>' : ''}</td>
          <td>${booking ? escapeHtml(label) : approvalPending ? escapeHtml(label) : '<span class="ppa-matrix-free">Free</span>'}${booking && !(booking.start && booking.end) ? '<small>Dates not set</small>' : ''}</td>
          <td>${escapeHtml(busyRange)}</td>
          <td>${escapeHtml(outputLabel)}</td>
          <td class="ppa-clean-num">${booking ? `<strong>${escapeHtml(formatQuantity(booking.quantity))} pcs</strong>` : '—'}</td>
        </tr>`;
      }).join('') : `<tr><td colspan="5" class="ppa-matrix-empty">No factory lines match the selected floor and search.</td></tr>`;
    }

    const lineInfoBindings = new Map();
    let lineInfoBindingIndex = 0;
    body.innerHTML = lines.length ? lines.map(line => {
      const bars = matrixLineBookings(line);
      const selected = line.id === state.matrixSelectedLineId ? ' is-selected' : '';
      let cells = '';
      let index = 0;
      let hasVisibleBooking = false;
      while (index < days.length) {
        const day = days[index];
        const active = bars.find(bar => bookingActiveOn(bar, day.date)) || null;
        if (active) {
          hasVisibleBooking = true;
          let span = 1;
          while (index + span < days.length && bars.find(bar => bookingActiveOn(bar, days[index + span].date)) === active) {
            span += 1;
          }
          const slot = matrixBookingWindow(active);
          const label = [active.row.style, active.row.color].filter(Boolean).join(' · ') || 'Allocated style';
          const locked = lineLockBooking(line) === active && !approvedMatrixBookings(line).includes(active) ? ' · Locked' : '';
          const manpowerLabel = Number(active.totalManpower) > 0
            ? ` · ${formatQuantity(active.totalManpower)} MP`
            : '';
          const detail = `${label}${locked} · ${slot.start ? formatDate(isoDate(slot.start)) : '—'} → ${slot.end ? formatDate(isoDate(slot.end)) : '—'} · ${formatQuantity(active.quantity)} pcs${manpowerLabel}`;
          const compactDate = date => date
            ? new Intl.DateTimeFormat('en', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(date)
            : '—';
          const barLabel = `${label} · ${formatQuantity(active.quantity)} pcs (${compactDate(slot.start)}→${compactDate(slot.end)})${manpowerLabel}`;
          const sundayToggle = canEditPlan()
            ? `<label class="ppa-gantt-sunday-toggle" data-ppa-sunday-stop title="Include Sunday as a working day"><input type="checkbox" data-ppa-sunday-toggle="${escapeHtml(active.row.id)}" aria-label="Include Sundays for ${escapeHtml(label)}" ${bookingIncludeSundays(active) ? 'checked' : ''}><span>Sun</span></label>`
            : '';
          const bookingControls = canEditPlan()
            ? `<div class="ppa-gantt-booking-controls">${sundayToggle}</div>`
            : '';
          const dateControls = days.slice(index, index + span).map(controlDay => {
            const entry = planDayScheduleMap(active)?.get(controlDay.iso);
            if (!entry?.working) {
              const emptyLabel = `<span class="${controlDay.isSunday ? 'line-plan-gantt-sunday' : 'line-plan-gantt-empty'}">${controlDay.isSunday ? 'Sun' : '·'}</span>`;
              return `<span class="line-plan-gantt-day-control${controlDay.isSunday ? ' is-sunday' : ''}">${emptyLabel}</span>`;
            }
            const tooltipAttributes = matrixDayTooltipAttributes(active, entry, controlDay.iso);
            const sundayMarker = controlDay.isSunday && bookingIncludeSundays(active)
              ? '<small class="line-plan-gantt-sunday-marker">·S</small>'
              : '';
            return `<span class="line-plan-gantt-day-control${controlDay.isSunday ? ' is-sunday' : ''}"${tooltipAttributes}>${dateWorkingHoursControl(active, { ...entry, date: controlDay.iso }, true)}${sundayMarker}</span>`;
          }).join('');
          cells += `<td colspan="${span}" class="ppa-gantt-cell ppa-gantt-cell--holdable"><div class="ppa-gantt-booking"><button type="button" class="ppa-gantt-bar" draggable="true" data-lp-booking="${escapeHtml(active.row.id)}" data-lp-line="${escapeHtml(line.id)}" data-ppa-matrix-inspect="${escapeHtml(active.row.id)}" data-ppa-matrix-line="${escapeHtml(line.id)}" title="${escapeHtml(`Drag this bar to another line to move it. ${detail}`)}"><span class="ppa-gantt-bar-label">${escapeHtml(barLabel)}</span></button>${bookingControls}</div><div class="line-plan-gantt-controls-grid" style="--gantt-day-count:${span}">${dateControls}</div></td>`;
          index += span;
        } else {
          cells += `<td class="ppa-gantt-cell ppa-gantt-cell--free${day.isSunday ? ' is-sunday' : ''}"></td>`;
          index += 1;
        }
      }
      const lineBooking = primaryMatrixBooking(line, range);
      const lineManpower = Number(lineBooking?.totalManpower) ||
        Number(matrixLineBookings(line).find(booking => Number(booking.totalManpower) > 0)?.totalManpower) ||
        0;
      const lineCapacity = lineBooking
        ? lineManpower > 0 ? `<span class="line-plan-gantt-manpower">${formatQuantity(lineManpower)} MP</span>` : ''
        : '<span class="line-plan-gantt-free">Free</span>';
      const unallocateButton = lineBooking && canEditPlan()
        ? `<button type="button" class="line-plan-gantt-unallocate" data-lp-unallocate-line="${escapeHtml(line.id)}" aria-label="Unallocate bookings from Line ${escapeHtml(String(line.lineNumber))}" title="Choose bookings to unallocate from this line">Unallocate</button>`
        : '';
      const lineSlot = lineBooking ? matrixBookingWindow(lineBooking) : null;
      const infoDate = lineBooking
        ? days.find(day => bookingActiveOn(lineBooking, day.date))?.iso ||
          (lineSlot?.start ? isoDate(lineSlot.start) : '')
        : '';
      const infoBindingId = lineBooking ? String(lineInfoBindingIndex++) : '';
      const infoButton = lineBooking
        ? `<button type="button" class="line-plan-gantt-info line-plan-gantt-info--manpower" data-ppa-line-info="${escapeHtml(lineBooking.row.id)}" data-ppa-line-info-line="${escapeHtml(line.id)}" data-ppa-line-info-date="${escapeHtml(infoDate)}" data-ppa-line-info-binding="${infoBindingId}" title="Open date-wise manpower and schedule details" aria-label="Open date-wise manpower and schedule details for Line ${escapeHtml(String(line.lineNumber))}">MP</button>`
        : '';
      if (lineBooking) {
        lineInfoBindings.set(infoBindingId, {
          line,
          booking: lineBooking
        });
      }
      return `<tr class="ppa-gantt-line-row--${hasVisibleBooking ? 'active' : 'free'}${selected}" data-ppa-select-line="${escapeHtml(line.id)}" data-lp-line-row="${escapeHtml(line.id)}">
        <td class="ppa-gantt-line-col"><div class="line-plan-gantt-line-heading"><div class="line-plan-gantt-line-identity"><strong>Line ${escapeHtml(String(line.lineNumber).padStart(2, '0'))}</strong>${lineCapacity}<small>${escapeHtml(`${line.floorName} · ${line.factoryName}`)}</small></div><span class="line-plan-gantt-line-actions">${unallocateButton}${infoButton}</span></div></td>
        ${cells}
      </tr>`;
    }).join('') : `<tr><td class="ppa-matrix-empty" colspan="${days.length + 1}">${state.lineInventory.length
      ? 'No factory lines match the selected floor and search.'
      : 'No active factory floor lines are configured. Configure factory capacity and floor masters first.'}</td></tr>`;

    body.querySelectorAll('[data-ppa-line-info]').forEach(button => {
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        try {
          const binding = lineInfoBindings.get(button.getAttribute('data-ppa-line-info-binding') || '');
          if (binding) {
            renderMatrixDayDetailsDialog(root, binding.line, binding.booking, button.getAttribute('data-ppa-line-info-date'));
          } else {
            openMatrixDayDetails(
              root,
              button.getAttribute('data-ppa-line-info-line'),
              button.getAttribute('data-ppa-line-info'),
              button.getAttribute('data-ppa-line-info-date')
            );
          }
        } catch (error) {
          showError(error instanceof Error ? error.message : 'Line details could not be opened.');
        }
      });
    });

    renderDateWiseMatrix(lines, filteredLines, days);
    renderMISReport();

    if (state.matrixDetailView === 'detail') {
      renderMatrixSelectedDetail(filteredLines, range);
    } else {
      clearMatrixSelectedDetail();
    }
  }

  function clearMatrixSelectedDetail() {
    const root = getRoot();
    const detail = root?.querySelector('.line-plan-detail-card');
    const canvas = detail?.querySelector('[data-ppa-learning-curve-chart]');
    if (canvas) window.ProductionLearningCurve?.destroy(canvas);
    const titleEl = detail?.querySelector('[data-ppa-detail-title]');
    const subEl = detail?.querySelector('[data-ppa-detail-sub]');
    const totalEl = detail?.querySelector('[data-ppa-detail-total]');
    const controlsEl = detail?.querySelector('[data-ppa-detail-controls]');
    const gridEl = detail?.querySelector('[data-ppa-day-grid]');
    const costSummaryEl = detail?.querySelector('[data-ppa-cot-summary]');
    const curveSection = detail?.querySelector('[data-ppa-detail-curve]');
    if (titleEl) titleEl.textContent = 'Select a booking';
    if (subEl) subEl.textContent = 'Choose a line or booking from Monthly Schedule to inspect its daily output.';
    if (totalEl) totalEl.textContent = '';
    if (controlsEl) {
      controlsEl.replaceChildren();
      controlsEl.hidden = true;
    }
    if (gridEl) gridEl.replaceChildren();
    if (costSummaryEl) {
      costSummaryEl.hidden = true;
      costSummaryEl.replaceChildren();
    }
    if (curveSection) curveSection.hidden = true;
  }

  function renderMatrixPlannedRunSummary(root, booking) {
    const summaryEl = root?.querySelector('[data-ppa-cot-summary]');
    if (!summaryEl) return;
    if (!booking) {
      summaryEl.hidden = true;
      summaryEl.replaceChildren();
      return;
    }
    const summary = matrixPlannedRunCostSummary(booking);
    if (!summary) {
      summaryEl.innerHTML = '<p class="line-plan-cot-summary-empty">Save a manpower plan quantity and daily schedule to see planned-run COT.</p>';
      summaryEl.hidden = false;
      return;
    }
    summaryEl.innerHTML = `
      <header><strong>Planned Run · Cost of Time</strong><small>${escapeHtml(formatQuantity(summary.plannedQuantity))} manpower-plan pcs · ${escapeHtml(formatQuantity(booking.totalManpower))} planned people</small></header>
      <div class="line-plan-cot-summary-grid">
        <div><span>Total run COT</span><strong>${escapeHtml(formatCotMoney(summary.totalCot))}</strong></div>
        <div><span>Average COT / hr</span><strong>${escapeHtml(formatCotMoney(summary.averagePerHour))}</strong></div>
        <div><span>Average COT / day</span><strong>${escapeHtml(formatCotMoney(summary.averagePerDay))}</strong></div>
        <div><span>Overall COT / pc</span><strong>${escapeHtml(formatCotMoney(summary.overallPerPiece))}</strong></div>
        <div><span>Allocated quantity</span><strong>${escapeHtml(formatQuantity(summary.allocatedQuantity))} pcs</strong></div>
        <div><span>Pending allocation balance</span><strong>${escapeHtml(formatQuantity(summary.pendingBalance))} pcs</strong></div>
      </div>`;
    summaryEl.hidden = false;
  }

  function renderMatrixSelectedDetail(lines, range) {
    const root = getRoot();
    const titleEl = root?.querySelector('[data-ppa-detail-title]');
    const subEl = root?.querySelector('[data-ppa-detail-sub]');
    const totalEl = root?.querySelector('[data-ppa-detail-total]');
    const controlsEl = root?.querySelector('[data-ppa-detail-controls]');
    const gridEl = root?.querySelector('[data-ppa-day-grid]');
    const curveSection = root?.querySelector('[data-ppa-detail-curve]');
    if (!titleEl || !subEl || !totalEl || !controlsEl || !gridEl) return;
    controlsEl.replaceChildren();
    controlsEl.hidden = true;
    if (curveSection) curveSection.hidden = true;
    const line = lines.find(item => item.id === state.matrixSelectedLineId) || lines[0];
    if (!line) {
      titleEl.textContent = 'Select a line';
      subEl.textContent = '';
      totalEl.textContent = '';
      gridEl.innerHTML = '';
      renderMatrixPlannedRunSummary(root, null);
      return;
    }
    const lineName = `Line ${String(line.lineNumber).padStart(2, '0')} · ${line.floorName} · ${line.factoryName}`;
    const bookings = matrixLineBookings(line);
    const booking = bookings.find(item => item.row.id === state.matrixSelectedRowId) || primaryMatrixBooking(line, range);
    if (!booking) {
      titleEl.textContent = lineName;
      const approvalPending = Boolean(lineLockBooking(line));
      subEl.textContent = approvalPending
        ? 'A style plan is awaiting approval. Its details are hidden and the line remains reserved.'
        : 'No active sewing schedule on this line yet.';
      totalEl.textContent = approvalPending ? 'Approval pending' : '0 pcs';
      gridEl.innerHTML = approvalPending
        ? '<div class="ppa-clean-empty-note">Production-plan approval is required before this booking is shown.</div>'
        : '<div class="ppa-clean-empty-note">Free line — no daily output scheduled.</div>';
      renderMatrixPlannedRunSummary(root, null);
      return;
    }
    const label = [booking.row.style, booking.row.color].filter(Boolean).join(' · ') || 'Allocated style';
    const stats = planCurveStats(booking.row.plan);
    const slot = matrixBookingWindow(booking);
    titleEl.textContent = `${lineName} — ${label}`;
    const subParts = [];
    if (booking.start && booking.end && slot.start && slot.end) {
      subParts.push(`Busy: ${formatDate(isoDate(slot.start))} → ${formatDate(isoDate(slot.end))}`);
    } else {
      subParts.push('Schedule dates are not set');
    }
    const dayOne = stats?.firstOutput;
    const peak = stats?.peakOutput ?? booking.dailyOutput ?? null;
    if (Number.isFinite(dayOne) || Number.isFinite(peak)) {
      subParts.push(`Day 1: ${Number.isFinite(dayOne) ? `${formatQuantity(Math.round(dayOne))} pcs` : '—'} → Peak: ${Number.isFinite(peak) ? `${formatQuantity(Math.round(peak))} pcs/day` : '—'}`);
    }
    subEl.textContent = subParts.join(' · ');
    totalEl.textContent = `${formatQuantity(booking.quantity)} pcs`;
    renderMatrixPlannedRunSummary(root, booking);
    if (canEditPlan()) {
      const sundayToggle = document.createElement('label');
      sundayToggle.className = 'ppa-sunday-toggle ppa-sunday-toggle--detail';
      sundayToggle.dataset.ppaSundayStop = '';
      const sundayInput = document.createElement('input');
      sundayInput.type = 'checkbox';
      sundayInput.dataset.ppaSundayToggle = booking.row.id;
      sundayInput.checked = bookingIncludeSundays(booking);
      const sundayText = document.createElement('span');
      sundayText.textContent = 'Include Sundays';
      sundayToggle.append(sundayInput, sundayText);
      controlsEl.append(sundayToggle);
      const hoursTemplate = document.createElement('template');
      hoursTemplate.innerHTML = bookingWorkingHoursControl(booking, 'ppa-working-hours ppa-working-hours--detail');
      if (hoursTemplate.content.firstElementChild) {
        controlsEl.append(hoursTemplate.content.firstElementChild);
      }
      const unallocateButton = document.createElement('button');
      unallocateButton.type = 'button';
      unallocateButton.className = 'ppa-line-unallocate-button';
      unallocateButton.dataset.lpUnallocateLine = line.id;
      unallocateButton.textContent = 'Unallocate from Line';
      controlsEl.append(unallocateButton);
      controlsEl.hidden = false;
    }

    const map = planDayScheduleMap(booking);
    const startKey = slot.start ? isoDate(slot.start) : '';
    const endKey = slot.end ? isoDate(slot.end) : '';
    const entries = map && startKey && endKey
      ? [...map.entries()]
          .filter(([date]) => date >= startKey && date <= endKey)
          .map(([date, entry]) => ({ date, ...entry }))
          .filter(entry => entry.working &&
            (parsePlanDate(entry.date)?.getUTCDay() !== 0 || bookingIncludeSundays(booking)))
      : [];
    if (!entries.length) {
      gridEl.innerHTML = '<div class="ppa-clean-empty-note">No daily schedule data available for this booking.</div>';
      return;
    }
    gridEl.innerHTML = entries.map(entry => {
      const costMetrics = matrixDayCostMetrics(booking, entry, entry.date);
      const isProduction = Boolean(entry.productionDay);
      const hasManpowerOverride = bookingHasDateManpowerOverride(booking, entry.date);
      const dayRoles = bookingRoleCountsForDate(booking, entry.date);
      const output = isProduction
        ? `${formatQuantity(costMetrics.dayOutputPcs)} pcs`
        : 'Pause';
      const meta = isProduction
        ? `Eff: ${entry.efficiency !== null && Number.isFinite(entry.efficiency) ? `${formatQuantity(Math.round(entry.efficiency))}%` : '—'} · Cum: ${entry.cumulative !== null && Number.isFinite(entry.cumulative) ? formatQuantity(Math.min(Math.round(entry.cumulative), booking.manpowerPlanQuantity ?? booking.quantity)) : '—'}`
        : 'Fabric wait';
      const sundayMeta = entry.date && parsePlanDate(entry.date)?.getUTCDay() === 0
        ? ` · ${bookingIncludeSundays(booking) ? 'Sunday Working' : 'Sunday Off'}`
        : '';
      return `<div class="ppa-day-card${isProduction ? '' : ' is-pause'}">
        <div class="ppa-day-card-top"><span>Day ${entry.productionDay ?? '—'}</span><span>${escapeHtml(formatDate(entry.date))}</span></div>
        ${dateWorkingHoursControl(booking, entry)}
        <strong>${escapeHtml(output)}</strong>
        <small>${escapeHtml(meta)}${escapeHtml(sundayMeta)}</small>
        <small class="line-plan-day-cost-meta">COT: ${escapeHtml(formatCotMoney(costMetrics.cotPerHour))}/hr · ${escapeHtml(formatCotMoney(costMetrics.cotPerDay))}/day · ${escapeHtml(formatCotMoney(costMetrics.cotPerPc))}/pc</small>
        <small>T/C/H/P ${formatQuantity(dayRoles.tailors)}/${formatQuantity(dayRoles.checkers)}/${formatQuantity(dayRoles.helpers)}/${formatQuantity(dayRoles.press)} · ${formatQuantity(costMetrics.dateManpower)} MP${hasManpowerOverride ? ' · override' : ''} · ${formatQuantity(costMetrics.availableMinutes)} available min</small>
      </div>`;
    }).join('');
    if (curveSection && planCurveStats(booking.row.plan)) {
      curveSection.hidden = false;
      renderMatrixLearningCurve(curveSection, booking);
    }
  }

  function renderLineTimeline() {
    const root = getRoot();
    const timelineSection = root.querySelector('.ppa-line-timeline-section');
    const timelineContent = root.querySelector('[data-ppa-line-timeline]');
    if (!timelineSection || !timelineContent) return;

    const selectedLineId = timelineSection.dataset.selectedLineId;
    if (!selectedLineId) {
      timelineSection.hidden = true;
      return;
    }

    const line = state.lineInventory.find(l => l.id === selectedLineId);
    if (!line) {
      timelineContent.innerHTML = '<p class="ppa-timeline-empty">Line not found</p>';
      timelineSection.hidden = false;
      return;
    }

    const bookings = approvedMatrixBookings(line).filter(b => b.start && b.end);
    if (!bookings.length) {
      timelineContent.innerHTML = '<p class="ppa-timeline-empty">No allocations for this line</p>';
      timelineSection.hidden = false;
      return;
    }

    // Sort bookings by start date
    bookings.sort((a, b) => new Date(a.start) - new Date(b.start));

    // Calculate total timeline range
    const minDate = new Date(Math.min(...bookings.map(b => new Date(b.start))));
    const maxDate = new Date(Math.max(...bookings.map(b => new Date(b.end))));
    const totalDays = Math.ceil((maxDate - minDate) / (1000 * 60 * 60 * 24)) + 1;

    // Render timeline segments
    let timelineHtml = '';
    bookings.forEach(booking => {
      const start = new Date(booking.start);
      const end = new Date(booking.end);
      const duration = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
      const percentage = (duration / totalDays) * 100;

      // Determine color based on produced quantity
      const totalQty = Number(booking.row.quantity || 0);
      const producedQty = Number(booking.row.produced_quantity || 0);
      const isOnHold = String(booking.row.allocation.ppc_notification_status || '').toLowerCase() === 'midrun_hold';

      let colorClass = 'is-not-started';
      if (isOnHold) {
        colorClass = 'is-on-hold';
      } else if (producedQty >= totalQty && totalQty > 0) {
        colorClass = 'is-complete';
      } else if (producedQty > 0) {
        colorClass = 'is-partial';
      }

      const label = `${booking.row.style} (${booking.row.color})`;
      const tooltip = `${label} · ${formatDate(isoDate(booking.start))} to ${formatDate(isoDate(booking.end))} · ${formatQuantity(producedQty)}/${formatQuantity(totalQty)} pcs`;

      timelineHtml += `
        <div class="ppa-timeline-segment ${colorClass}"
             style="width: ${percentage}%;"
             title="${escapeHtml(tooltip)}"
             data-ppa-booking-id="${escapeHtml(booking.row.id)}">
          ${duration >= 3 ? escapeHtml(booking.row.style.substring(0, 8)) : ''}
        </div>
      `;
    });

    // Render details table
    let detailsHtml = '';
    bookings.forEach(booking => {
      const totalQty = Number(booking.row.quantity || 0);
      const producedQty = Number(booking.row.produced_quantity || 0);
      const progress = totalQty > 0 ? Math.round((producedQty / totalQty) * 100) : 0;
      const isOnHold = String(booking.row.allocation.ppc_notification_status || '').toLowerCase() === 'midrun_hold';

      detailsHtml += `
        <div class="ppa-timeline-detail-row">
          <span><strong>${escapeHtml(booking.row.style)}</strong> · ${escapeHtml(booking.row.color)}</span>
          <span>${formatDate(isoDate(booking.start))} - ${formatDate(isoDate(booking.end))}</span>
        </div>
        <div class="ppa-timeline-detail-row">
          <span>Progress: ${progress}% (${formatQuantity(producedQty)}/${formatQuantity(totalQty)} pcs)</span>
          <span>${isOnHold ? '<span style="color:#ef4444">ON HOLD</span>' : '<span style="color:#16a34a">RUNNING</span>'}</span>
        </div>
      `;
    });

    timelineContent.innerHTML = `
      <div class="ppa-timeline-bar">
        ${timelineHtml}
      </div>
      <div class="ppa-timeline-legend">
        <div class="ppa-timeline-legend-item">
          <div class="ppa-timeline-legend-color" style="background:#16a34a"></div>
          <span>Complete</span>
        </div>
        <div class="ppa-timeline-legend-item">
          <div class="ppa-timeline-legend-color" style="background:#f59e0b"></div>
          <span>Partial</span>
        </div>
        <div class="ppa-timeline-legend-item">
          <div class="ppa-timeline-legend-color" style="background:#3b82f6"></div>
          <span>Not Started</span>
        </div>
        <div class="ppa-timeline-legend-item">
          <div class="ppa-timeline-legend-color" style="background:#ef4444"></div>
          <span>On Hold</span>
        </div>
      </div>
      <div class="ppa-timeline-details">
        ${detailsHtml}
      </div>
    `;

    timelineSection.hidden = false;
  }

  function exportDateWiseMatrix() {
    const root = getRoot();
    const range = matrixRange();
    if (!range) {
      window.showAppNotification?.('Select a valid date range before exporting the date-wise matrix.', 'error');
      return;
    }
    const lines = filteredMatrixLines(root);
    if (!lines.length) {
      window.showAppNotification?.('There are no visible lines to export.', 'info');
      return;
    }
    const days = matrixDaysForRange(range);
    const totals = dateWiseFactoryTotals(lines, days);
    const weekdayFormatter = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
    const header = [
      'Date', 'Day', 'Factory', 'Floor', 'Line', 'Style', 'Color',
      'Status', 'Output pcs', 'Efficiency %', 'Cumulative pcs', 'Peak', 'Sunday Working'
    ];
    const csvValue = value => {
      const text = String(value ?? '');
      const safeText = /^[\t\r ]*[=+@-]/.test(text) ? `'${text}` : text;
      return `"${safeText.replace(/"/g, '""')}"`;
    };
    const rows = [];
    lines.forEach(line => {
      const bookings = matrixLineBookings(line);
      days.forEach(day => {
        const booking = matrixBookingForDate(line, day.date, bookings);
        const data = dateWiseBookingData(booking, day);
        rows.push([
          day.iso,
          weekdayFormatter.format(day.date),
          line.factoryName,
          line.floorName,
          `Line ${line.lineNumber}`,
          booking?.row.style || '',
          booking?.row.color || '',
          data?.isWorking ? 'Working' : data ? 'Booked - no output' : 'Free',
          data?.output ?? 0,
          data?.efficiency ?? '',
          data?.cumulative ?? '',
          data?.isPeak ? 'Yes' : 'No',
          data?.isSundayWorking ? 'Yes' : 'No'
        ]);
      });
    });
    days.forEach(day => {
      const total = totals.get(day.iso) || { output: 0, activeLines: 0 };
      rows.push([
        day.iso,
        weekdayFormatter.format(day.date),
        'Daily Factory Total',
        '',
        '',
        '',
        '',
        `${total.activeLines} active lines`,
        total.output,
        '',
        '',
        '',
        ''
      ]);
    });
    if (!rows.length) {
      window.showAppNotification?.('There are no dates to export for this range.', 'info');
      return;
    }
    const csv = `\uFEFF${[header, ...rows].map(row => row.map(csvValue).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `line-date-wise-matrix-${state.matrixMonth}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printA3StatusReport() {
    if (state.matrixPrintSnapshot) return;
    const snapshot = {
      matrixPageSize: state.matrixPageSize,
      matrixPage: state.matrixPage,
      matrixRangeActive: state.matrixRangeActive,
      matrixFrom: state.matrixFrom,
      matrixTo: state.matrixTo
    };
    state.matrixPrintSnapshot = snapshot;
    state.matrixPageSize = null;
    state.matrixPage = 0;
    state.matrixRangeActive = false;
    renderPerformanceMatrix();

    const restore = () => {
      if (!state.matrixPrintSnapshot) return;
      state.matrixPageSize = snapshot.matrixPageSize;
      state.matrixPage = snapshot.matrixPage;
      state.matrixRangeActive = snapshot.matrixRangeActive;
      state.matrixFrom = snapshot.matrixFrom;
      state.matrixTo = snapshot.matrixTo;
      state.matrixPrintSnapshot = null;
      renderPerformanceMatrix();
    };
    window.addEventListener('afterprint', restore, { once: true });
    try {
      window.print();
    } catch (error) {
      window.removeEventListener('afterprint', restore);
      restore();
      window.showAppNotification?.(
        error instanceof Error ? `Could not open the print dialog: ${error.message}` : 'Could not open the print dialog.',
        'error'
      );
    }
  }

  function applyMatrixRange() {
    const root = getRoot();
    const from = root.querySelector('[data-ppa-matrix-from]').value;
    const to = root.querySelector('[data-ppa-matrix-to]').value;
    const start = parsePlanDate(from);
    const end = parsePlanDate(to);
    if (!start || !end || start > end) {
      window.showAppNotification?.('Choose a valid start and end date for the matrix.', 'error');
      return;
    }
    const rangeDays = Math.floor((end - start) / 86400000) + 1;
    if (rangeDays > 93) {
      window.showAppNotification?.('The matrix date range cannot exceed 93 days.', 'error');
      return;
    }
    state.matrixFrom = from;
    state.matrixTo = to;
    state.matrixRangeActive = true;
    renderPerformanceMatrix();
  }

  function changeMatrixMonth(month) {
    if (!parsePlanDate(`${month}-01`)) {
      window.showAppNotification?.('Choose a valid month for the production schedule.', 'error');
      return;
    }
    state.matrixMonth = month;
    state.matrixRangeActive = false;
    renderPerformanceMatrix();
  }

  function getSupplyUnitContext() {
    if (!state.data) return { error: 'Live allocation data is unavailable. Refresh the screen and try again.' };
    const rows = normalizeRows(state.data, true).filter(row =>
      state.selectedUnitFilter === 'all' ||
      String(row.unitId || '') === state.selectedUnitFilter
    );
    return { unitId: state.selectedUnitFilter, rows };
  }

  function focusPlanDate(plan) {
    const start = parsePlanDate(firstValue(plan, ['start_date', 'startDate'], ''));
    if (!start) return;
    state.matrixMonth = isoDate(start).slice(0, 7);
    state.matrixRangeActive = false;
  }

  function allocationUnitId(row) {
    const knownUnitIds = new Set(activeManufacturingUnits().map(unit => unit.id));
    const storedUnitId = String(row?.allocation?.unit_id || '');
    if (storedUnitId && knownUnitIds.has(storedUnitId)) return storedUnitId;
    return String(row?.unitId || '');
  }

  async function withAllocationUnit(allocation, action) {
    const unitId = allocationUnitId(allocation);
    if (!unitId) {
      throw new Error('This allocation has no manufacturing unit assigned. Assign a unit before updating its readiness.');
    }
    if (typeof window.tenantContext?.setSelectedUnitId !== 'function') {
      throw new Error('Manufacturing-unit context is unavailable. Refresh the application and retry.');
    }
    let previousUnitId = '';
    try {
      previousUnitId = window.tenantContext.getSelectedUnitId();
    } catch (error) {
      previousUnitId = '';
    }
    window.tenantContext.setSelectedUnitId(unitId);
    try {
      return await action();
    } finally {
      const units = activeManufacturingUnits();
      const restoreUnitId = state.selectedUnitFilter === 'all'
        ? (units.some(unit => unit.id === previousUnitId) || !units.length
          ? previousUnitId
          : units[0]?.id)
        : state.selectedUnitFilter;
      window.tenantContext.setSelectedUnitId(restoreUnitId || null);
    }
  }

  function readinessValue(allocation, column) {
    const value = String(allocation[column] || '').toUpperCase();
    return ['COMPLETE', 'PARTIAL', 'SHORT'].includes(value) ? value : 'COMPLETE';
  }

  function renderReadinessControl(row, department, column) {
    const current = readinessValue(row.allocation, column);
    const isMidrunHeld = String(row.allocation.ppc_notification_status || '').toLowerCase() === 'midrun_hold';
    // Allow updating readiness even without unit assigned - removed strict canUpdate condition
    const canUpdate = true;
    const label = department === 'fabric_cutting' ? 'Fabric / Cutting'
      : department === 'trims' ? 'Trims' : 'Packing';
    const options = [
      `<option value="COMPLETE" ${current === 'COMPLETE' ? 'selected' : ''}>Complete (Ready)</option>`,
      `<option value="PARTIAL" ${current === 'PARTIAL' ? 'selected' : ''}>Partial (In Transit)</option>`,
      `<option value="SHORT" ${current === 'SHORT' ? 'selected' : ''}>Not Available (Short)</option>`
    ].join('');
    const disabledTitle = isMidrunHeld
      ? 'This allocation is locked by the PPC mid-run hold.'
      : '';
    return `<select class="ppa-readiness-select is-${current.toLowerCase()}" data-ppa-readiness="${department}" data-ppa-allocation-id="${escapeHtml(row.id)}" aria-label="${escapeHtml(`${label} readiness for ${row.style}`)}"${canUpdate ? '' : ` disabled title="${disabledTitle}"`}>${options}</select>`;
  }

  function getReadinessSummary(allocation) {
    const statuses = [
      readinessValue(allocation, 'fabric_cutting_status'),
      readinessValue(allocation, 'trims_status'),
      readinessValue(allocation, 'packing_status')
    ];
    if (statuses.includes('SHORT')) {
      const isPpcManaged = String(allocation.ppc_notification_status || '').toLowerCase() === 'kept_running';
      return { label: isPpcManaged ? 'RED · PPC Managed' : 'RED · Material Short', tone: 'is-short' };
    }
    if (statuses.includes('PARTIAL')) return { label: 'YELLOW · Partial Material', tone: 'is-partial' };
    return { label: 'GREEN · Material Complete', tone: 'is-ready' };
  }

  function getReadinessReason(allocation) {
    const fields = [
      ['fabric_cutting_status', 'Fabric / Cutting'],
      ['trims_status', 'Trims'],
      ['packing_status', 'Packing']
    ];
    const short = fields.filter(([field]) => readinessValue(allocation, field) === 'SHORT')
      .map(([, label]) => `${label} marked Not Available (Short)`);
    if (short.length) return short.join('; ');
    const partial = fields.filter(([field]) => readinessValue(allocation, field) === 'PARTIAL')
      .map(([, label]) => `${label} marked Partial (In Transit)`);
    return partial.length ? partial.join('; ') : 'Department readiness requires PPC review.';
  }

  function getAllocationLineLabel(row) {
    const matchingLines = state.lineInventory.filter(line =>
      line.bookings.some(booking => booking.row.id === row.id)
    );
    if (matchingLines.length) {
      return matchingLines.map(line => `Line ${line.lineNumber} · ${line.floorName}`).join(', ');
    }
    const lines = row.lineNumbers.map(line => `Line ${line}`).join(', ');
    return [lines, row.floor, row.unitName].filter(Boolean).join(' · ') || 'Line not assigned';
  }

  function formatDecisionDate(value) {
    if (!value) return 'Date not recorded';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Date not recorded'
      : new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  }

  function renderPpcNotifications(context) {
    const root = getRoot();
    const list = root.querySelector('[data-ppa-notification-list]');
    const count = root.querySelector('[data-ppa-supply-count]');
    if (!list || !count) return;
    if (context.error) {
      count.textContent = '0';
      list.innerHTML = `<p class="ppa-supply-empty">${escapeHtml(context.error)}</p>`;
      return;
    }
    const actionable = context.rows.filter(row => {
      const status = String(row.allocation.ppc_notification_status || '').toLowerCase();
      const type = String(row.allocation.ppc_notification_type || '').toLowerCase();
      return (status === 'pending' && ['partial', 'shortage'].includes(type) ||
        status === 'acknowledged' && type === 'partial') &&
        String(row.allocation.status || 'allocated').toLowerCase() === 'allocated';
    });
    count.textContent = formatQuantity(actionable.length);
    if (!actionable.length) {
      list.innerHTML = '<p>No PPC notifications requiring action for the selected manufacturing unit.</p>';
      return;
    }
    const notificationCards = actionable.map(row => {
      const type = String(row.allocation.ppc_notification_type).toLowerCase();
      const acknowledgedPartial = type === 'partial' &&
        String(row.allocation.ppc_notification_status || '').toLowerCase() === 'acknowledged';
      const isShortage = type === 'shortage';
      const label = acknowledgedPartial
        ? 'ACKNOWLEDGED · PPC DECISION REQUIRED'
        : isShortage ? 'SENT TO PPC · RED' : 'SENT TO PPC · YELLOW';
      const action = isShortage || acknowledgedPartial ? 'Take PPC Decision' : 'Review & Acknowledge';
      const quickActions = isShortage || acknowledgedPartial
        ? `<button type="button" data-ppa-quick-decision="${escapeHtml(row.id)}" data-ppa-decision="keep-running">Keep Running (PPC Will Manage)</button>
           <button type="button" data-ppa-quick-decision="${escapeHtml(row.id)}" data-ppa-decision="deallocate">Approve &amp; Deallocate Line</button>`
        : '';
      return `<article class="ppa-notification-card ${isShortage ? 'is-shortage' : 'is-partial'}">
        <div>
          <span class="ppa-notification-tag">${label}</span>
          <strong>${escapeHtml([row.style, row.color].filter(Boolean).join(' · '))}</strong>
          <small>${escapeHtml(`${row.buyer} · ${getAllocationLineLabel(row)}`)}</small>
          <p>${escapeHtml(getReadinessReason(row.allocation))}</p>
        </div>
        <div class="ppa-notification-actions">
          <button type="button" onclick="openPpcDecisionModal(this.dataset.notificationId)" data-ppa-open-ppc="${escapeHtml(row.id)}" data-notification-id="${escapeHtml(row.id)}">${action}</button>
          ${quickActions}
        </div>
      </article>`;
    });
    list.innerHTML = notificationCards.join('');
  }

  function renderPpcActionReport(context) {
    const report = getRoot().querySelector('[data-ppa-action-report]');
    if (!report) return;
    if (context.error) {
      report.innerHTML = `<p class="ppa-supply-empty">${escapeHtml(context.error)}</p>`;
      return;
    }
    const auditRows = (state.data?.factory_allocation_ppc_decisions || []).filter(decision =>
      state.selectedUnitFilter === 'all' ||
      String(decision.unit_id || '') === state.selectedUnitFilter
    );
    const decisions = auditRows.length
      ? auditRows.map(decision => ({
        style: decision.style_number,
        color: decision.allocation_color,
        buyer: decision.buyer_name,
        lineLabel: decision.line_label,
        status: decision.decision,
        reason: decision.reason,
        decidedAt: decision.decided_at
      }))
      : context.rows.filter(row =>
      row.allocation.ppc_decided_at &&
      ['acknowledged', 'approved_deallocate', 'kept_running'].includes(
        String(row.allocation.ppc_notification_status || '').toLowerCase()
      )
    ).map(row => ({
      style: row.style,
      color: row.color,
      buyer: row.buyer,
      lineLabel: getAllocationLineLabel(row),
      status: String(row.allocation.ppc_notification_status || '').toLowerCase(),
      reason: row.allocation.ppc_decision_reason || getReadinessReason(row.allocation),
      decidedAt: row.allocation.ppc_decided_at
    }));
    const midrunHolds = (state.data?.factory_allocation_midrun_holds || [])
      .filter(hold => state.selectedUnitFilter === 'all' ||
        String(hold.unit_id || '') === state.selectedUnitFilter)
      .map(hold => ({
        style: hold.style_number,
        color: hold.allocation_color,
        buyer: hold.buyer_name,
        lineLabel: hold.source_line_label,
        status: 'midrun_hold',
        reason: hold.status === 'returned_to_unallocated'
          ? `Mid-Run Hold: ${formatQuantity(Number(hold.produced_quantity))} pcs frozen, ${formatQuantity(Number(hold.held_quantity))} pcs returned to Unallocated Styles as BALANCE FROM HOLD`
          : `Mid-Run Hold: ${formatQuantity(Number(hold.produced_quantity))} pcs locked, ${formatQuantity(Number(hold.held_quantity))} pcs moved to Hold Pool`,
        decidedAt: hold.decided_at
      }));
    const resumeActions = (state.data?.factory_allocation_midrun_holds || [])
      .filter(hold => hold.status === 'resumed' &&
        (state.selectedUnitFilter === 'all' ||
          String(hold.resumed_factory_id || '') === state.selectedUnitFilter))
      .map(hold => ({
        style: hold.style_number,
        color: hold.allocation_color,
        buyer: hold.buyer_name,
        lineLabel: hold.resumed_line_label,
        status: 'resumed',
        reason: `Resumed on ${hold.resumed_line_label} (Shifted from ${hold.source_line_label})`,
        decidedAt: hold.resumed_at
      }));
    decisions.push(...midrunHolds, ...resumeActions);
    decisions.sort((left, right) =>
      new Date(right.decidedAt).getTime() - new Date(left.decidedAt).getTime()
    );
    if (!decisions.length) {
      report.innerHTML = '<p class="ppa-supply-empty">No saved PPC decisions for this manufacturing unit.</p>';
      return;
    }
    const labels = {
      acknowledged: 'Partial material acknowledged · decision pending',
      approved_deallocate: 'PPC approved deallocation',
      kept_running: 'PPC kept line running',
      midrun_hold: 'Mid-Run Hold',
      resumed: 'Held style resumed'
    };
    report.innerHTML = decisions.slice(0, 20).map(row => {
      return `<article class="ppa-action-report-row">
        <div><strong>${escapeHtml([row.style, row.color].filter(Boolean).join(' · '))}</strong><small>${escapeHtml(`${row.buyer} · ${row.lineLabel}`)}</small><small>${escapeHtml(row.reason)}</small></div>
        <span>${escapeHtml(labels[row.status] || row.status)}</span>
        <time>${escapeHtml(formatDecisionDate(row.decidedAt))}</time>
      </article>`;
    }).join('');
  }

  function renderPpcDeallocationReport(context) {
    const report = getRoot().querySelector('[data-ppa-deallocation-report]');
    if (!report) return;
    if (context.error) {
      report.innerHTML = `<p class="ppa-supply-empty">${escapeHtml(context.error)}</p>`;
      return;
    }
    const auditRows = (state.data?.factory_allocation_ppc_decisions || []).filter(decision =>
      decision.decision === 'approved_deallocate' &&
      (state.selectedUnitFilter === 'all' ||
        String(decision.unit_id || '') === state.selectedUnitFilter)
    );
    const deallocations = auditRows.length
      ? auditRows.map(decision => ({
        style: decision.style_number,
        color: decision.allocation_color,
        buyer: decision.buyer_name,
        lineLabel: decision.line_label,
        reason: decision.reason,
        decidedAt: decision.decided_at
      }))
      : context.rows.filter(row =>
      String(row.allocation.ppc_notification_status || '').toLowerCase() === 'approved_deallocate' &&
      row.allocation.ppc_decided_at
    ).map(row => ({
      style: row.style,
      color: row.color,
      buyer: row.buyer,
      lineLabel: getAllocationLineLabel(row),
      reason: row.allocation.ppc_decision_reason || getReadinessReason(row.allocation),
      decidedAt: row.allocation.ppc_decided_at
    }));
    deallocations.sort((left, right) =>
      new Date(right.decidedAt).getTime() - new Date(left.decidedAt).getTime()
    );
    if (!deallocations.length) {
      report.innerHTML = '<p class="ppa-supply-empty">No PPC deallocations recorded for this manufacturing unit.</p>';
      return;
    }
    report.innerHTML = deallocations.slice(0, 20).map(row => `
      <article class="ppa-action-report-row">
        <div><strong>${escapeHtml([row.style, row.color].filter(Boolean).join(' · '))}</strong><small>${escapeHtml(`${row.buyer} · ${row.lineLabel}`)}</small><small>${escapeHtml(row.reason)}</small></div>
        <span>PPC Approved Deallocation</span>
        <time>${escapeHtml(formatDecisionDate(row.decidedAt))}</time>
      </article>
    `).join('');
  }

  function renderSupplyChainBoard() {
    const root = getRoot();
    const body = root.querySelector('[data-ppa-readiness-rows]');
    const message = root.querySelector('[data-ppa-supply-message]');
    const context = getSupplyUnitContext();
    if (!body || !message) {
      renderPpcNotifications(context);
      return;
    }
    const showMessage = text => {
      message.textContent = text;
      message.hidden = !text;
    };
    if (context.error) {
      showMessage(context.error);
      body.innerHTML = `<tr><td colspan="8" class="ppa-supply-empty">${escapeHtml(context.error)}</td></tr>`;
      renderPpcNotifications(context);
      renderPpcActionReport(context);
      renderPpcDeallocationReport(context);
      return;
    }
    showMessage('');
    const rows = context.rows.filter(row =>
      String(row.allocation.status || 'allocated').toLowerCase() === 'allocated'
    );
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="8" class="ppa-supply-empty">No active allocations are saved for the selected manufacturing unit.</td></tr>';
    } else {
      body.innerHTML = rows.map(row => {
        const summary = getReadinessSummary(row.allocation);
        const notificationStatus = String(row.allocation.ppc_notification_status || 'none').toLowerCase();
        const notificationType = String(row.allocation.ppc_notification_type || 'none').toLowerCase();
        const ppcLabel = notificationStatus === 'pending' && notificationType !== 'none'
          ? 'Sent to PPC Queue'
          : notificationStatus === 'acknowledged'
            ? 'Acknowledged'
            : notificationStatus === 'midrun_hold'
              ? 'Mid-Run Hold · Balance Pushed'
            : notificationStatus === 'kept_running'
              ? 'PPC Kept Line Running'
              : notificationStatus === 'approved_deallocate'
                ? 'Deallocated'
                : 'No Action Needed';
        const schedule = getPlanSchedule(row);
        const lineLabel = getAllocationLineLabel(row);
        return `<tr>
          <td><strong>${escapeHtml([row.style, row.color].filter(Boolean).join(' · '))}</strong><small>${escapeHtml(row.buyer)}</small></td>
          <td><strong>${escapeHtml(lineLabel)}</strong><small>Start: ${escapeHtml(schedule.start ? formatDate(isoDate(schedule.start)) : 'Not set')}</small>${fabricPlanShortLabel(row) ? `<small>${escapeHtml(fabricPlanShortLabel(row))}</small>` : ''}</td>
          <td><strong>${escapeHtml(row.sam === null ? 'Not tracked' : `${formatQuantity(row.sam)} mins`)}</strong><small>${escapeHtml(`${formatQuantity(row.quantity)} pcs`)}</small></td>
          <td>${renderReadinessControl(row, 'fabric_cutting', 'fabric_cutting_status')}</td>
          <td>${renderReadinessControl(row, 'trims', 'trims_status')}</td>
          <td>${renderReadinessControl(row, 'packing', 'packing_status')}</td>
          <td><span class="ppa-readiness-badge ${summary.tone}">${escapeHtml(summary.label)}</span></td>
          <td><span class="ppa-ppc-status ${notificationStatus === 'pending' ? 'is-pending' : ''}">${escapeHtml(ppcLabel)}</span></td>
        </tr>`;
      }).join('');
    }
    renderPpcNotifications(context);
    renderPpcActionReport(context);
    renderPpcDeallocationReport(context);
  }

  function unallocatedSourceLineLabel(source) {
    if (source.previousFactoryName) return source.previousFactoryName;
    const lineNumber = Number(source.previousLineNumber);
    if (Number.isInteger(lineNumber) && lineNumber > 0) {
      return `Line ${String(lineNumber).padStart(2, '0')}`;
    }
    return 'Line not recorded';
  }

  function renderUnallocatedLines() {
    const root = getRoot();
    const list = root.querySelector('[data-ppa-unallocated-list]');
    const counts = root.querySelectorAll('[data-ppa-unallocated-count]');
    if (!list || !counts.length) return;
    const plannerContext = window.ProductionPlanVsAllocation?.getPlannerContext?.();
    if (!plannerContext?.data || typeof window.LinePlanner?.buildUnallocatedQueueItems !== 'function') {
      counts.forEach(count => { count.textContent = '0'; });
      list.innerHTML = '<p class="ppa-unallocated-empty">Unallocated queue data is unavailable. Refresh the planner and try again.</p>';
      return;
    }
    const queueItems = window.LinePlanner.buildUnallocatedQueueItems({
      ...plannerContext,
      selectedUnitFilter: state.selectedUnitFilter
    });
    counts.forEach(count => { count.textContent = formatQuantity(queueItems.length); });
    if (!queueItems.length) {
      list.innerHTML = '<p class="ppa-unallocated-empty">No unallocated lines right now.</p>';
      return;
    }
    list.innerHTML = queueItems.map(item => {
      const sources = item.breakdownSources || [];
      const sourceDetails = sources.length
        ? sources.map(source => {
          const start = source.previousStartDate
            ? formatDate(String(source.previousStartDate).slice(0, 10))
            : 'Not recorded';
          const end = source.previousEndDate
            ? formatDate(String(source.previousEndDate).slice(0, 10))
            : 'Not recorded';
          return `<div class="ppa-unallocated-source">
            <strong>${escapeHtml(unallocatedSourceLineLabel(source))}</strong>
            <span class="ppa-unallocated-qty">${escapeHtml(`${formatQuantity(source.quantity)} pcs`)}</span>
            <small>Previous dates: ${escapeHtml(`${start} – ${end}`)}</small>
            <small>Reason: ${escapeHtml(source.reason || 'Unallocated from the line plan')}</small>
            <small>Unallocated: ${escapeHtml(formatDecisionDate(source.timestamp))}</small>
          </div>`;
        }).join('')
        : '<div class="ppa-unallocated-source"><strong>Previous line not recorded</strong><small>Reason and timestamp are unavailable.</small></div>';
      return `<article class="ppa-unallocated-card">
        <div class="ppa-unallocated-card-head">
          <div>
            <h3>${escapeHtml([item.style, item.color].filter(Boolean).join(' · '))}</h3>
            <span class="ppa-unallocated-total">${escapeHtml(`${formatQuantity(item.quantity)} pcs`)}</span>
          </div>
          <button type="button" class="ppa-unallocated-push" data-ppa-unallocated-push="${escapeHtml(item.allocationId)}">Push to Line</button>
        </div>
        <div class="ppa-unallocated-sources">${sourceDetails}</div>
      </article>`;
    }).join('');
  }

  function setOverviewView(viewName) {
    if (!['matrix', 'unallocated'].includes(viewName)) viewName = 'matrix';
    state.overviewView = viewName;
    const root = getRoot();
    root.querySelectorAll('[data-ppa-overview-view]').forEach(button => {
      const active = button.dataset.ppaOverviewView === viewName;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    root.querySelectorAll('[data-ppa-overview-panel]').forEach(panel => {
      panel.hidden = panel.dataset.ppaOverviewPanel !== viewName;
    });
  }

  function setMatrixDetailView(viewName) {
    if (!['schedule', 'detail'].includes(viewName)) viewName = 'schedule';
    state.matrixDetailView = viewName;
    const root = getRoot();
    root.querySelectorAll('[data-ppa-matrix-view]').forEach(button => {
      const active = button.dataset.ppaMatrixView === viewName;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    root.querySelectorAll('[data-ppa-matrix-panel]').forEach(panel => {
      panel.hidden = panel.dataset.ppaMatrixPanel !== viewName;
    });
  }

  function openPpcDecision(allocationId) {
    const context = getSupplyUnitContext();
    if (context.error) {
      showError(context.error);
      return;
    }
    const row = context.rows.find(item => item.id === allocationId);
    if (!row) {
      showError('The selected allocation is not available in the active manufacturing unit.');
      return;
    }
    const type = String(row.allocation.ppc_notification_type || '').toLowerCase();
    const notificationStatus = String(row.allocation.ppc_notification_status || '').toLowerCase();
    const acknowledgedPartial = type === 'partial' && notificationStatus === 'acknowledged';
    const pendingPartial = type === 'partial' && notificationStatus === 'pending';
    if (!['partial', 'shortage'].includes(type) ||
        notificationStatus !== 'pending' && !acknowledgedPartial) {
      showError('This PPC notification is no longer awaiting action. Refresh the screen and try again.');
      return;
    }
    state.ppcDecisionAllocationId = row.id;
    const root = getRoot();
    const shortage = type === 'shortage';
    const keepButton = root.querySelector('[data-ppa-ppc-action="keep-running"]');
    keepButton.textContent = 'Keep Running (PPC Will Manage)';
    root.querySelector('[data-ppa-ppc-dialog-badge]').textContent = shortage
      ? 'RED SHORTAGE · PPC APPROVAL REQUIRED'
      : acknowledgedPartial
        ? 'YELLOW PARTIAL · ACKNOWLEDGED'
        : 'YELLOW PARTIAL · PPC ACKNOWLEDGEMENT';
    root.querySelector('[data-ppa-ppc-dialog-title]').textContent = 'PPC Decision & Mid-Run Hold';
    root.querySelector('[data-ppa-ppc-style]').textContent =
      [row.style, row.color, row.buyer].filter(Boolean).join(' · ');
    const schedule = getPlanSchedule(row);
    root.querySelector('[data-ppa-ppc-line]').textContent =
      `${getAllocationLineLabel(row)} (${schedule.start ? formatDate(isoDate(schedule.start)) : 'Start not set'} → ${schedule.end ? formatDate(isoDate(schedule.end)) : 'End not set'})`;
    root.querySelector('[data-ppa-ppc-reason]').textContent = getReadinessReason(row.allocation);
    root.querySelector('[data-ppa-ppc-guidance]').textContent = shortage
      ? 'Keep As Is leaves the line and plan unchanged. Approve & Deallocate releases this allocation and returns it to Unplanned. You can also hold the remaining balance and free the line.'
      : acknowledgedPartial
        ? 'The alert is acknowledged. Keep Running leaves the plan unchanged; Deallocate returns the allocation to Unplanned. You can also hold the remaining balance and free the line.'
        : 'Keep Running records PPC ownership of this partial-material alert. Or enter sewn/frozen quantity and the date the line becomes free to return the balance to Unallocated Styles for fresh planning.';
    const holdForm = root.querySelector('[data-ppa-midrun-form]');
    const producedInput = root.querySelector('[data-ppa-produced-quantity]');
    const dateInput = root.querySelector('[data-ppa-hold-date]');
    const holdButton = root.querySelector('[data-ppa-ppc-action="hold-midrun"]');
    const holdBalance = root.querySelector('[data-ppa-hold-balance]');
    const shortagePending = shortage && notificationStatus === 'pending';
    const holdAllowed = pendingPartial || acknowledgedPartial || shortagePending;
    holdForm.hidden = !holdAllowed;
    holdButton.hidden = !holdAllowed;
    producedInput.value = '';
    producedInput.min = '0';
    producedInput.max = String(Math.max(0, row.quantity - 1));
    dateInput.value = '';
    const earliestHold = schedule.start
      ? isoDate(new Date(schedule.start.getTime() + 86400000))
      : '';
    dateInput.min = earliestHold;
    holdBalance.textContent = '—';
    updateMidrunHoldFormState();
    root.querySelector('[data-ppa-ppc-action="keep-running"]').hidden = !shortage && !pendingPartial && !acknowledgedPartial;
    root.querySelector('[data-ppa-ppc-action="deallocate"]').hidden = !shortage && !acknowledgedPartial;
    root.querySelector('[data-ppa-ppc-dialog]').showModal();
  }

  function updateMidrunHoldFormState() {
    const root = getRoot();
    const holdButton = root?.querySelector('[data-ppa-ppc-action="hold-midrun"]');
    if (!holdButton) return;
    const producedInput = root.querySelector('[data-ppa-produced-quantity]');
    const dateInput = root.querySelector('[data-ppa-hold-date]');
    const row = state.rows.find(item => item.id === state.ppcDecisionAllocationId);
    const produced = Number(producedInput?.value);
    const producedValid = Boolean(producedInput?.value.trim()) &&
      Number.isSafeInteger(produced) && produced >= 0 &&
      (!row || produced < row.quantity);
    const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(dateInput?.value || '');
    holdButton.disabled = !(producedValid && dateValid);
  }

  function updateMidrunHoldBalance() {
    const root = getRoot();
    const produced = root?.querySelector('[data-ppa-produced-quantity]')?.value;
    const output = root?.querySelector('[data-ppa-hold-balance]');
    const row = state.rows.find(item => item.id === state.ppcDecisionAllocationId);
    const quantity = Number(produced);
    if (!output || !row || produced === '' || !Number.isSafeInteger(quantity) ||
        quantity < 0 || quantity >= row.quantity) {
      if (output) output.textContent = '—';
      return;
    }
    output.textContent = formatQuantity(row.quantity - quantity);
  }

  function openResumeStyleModal(holdId) {
    const hold = (state.data?.factory_allocation_midrun_holds || []).find(item =>
      String(item.id) === String(holdId) && item.status === 'fabric_ready'
    );
    if (!hold) {
      showError('This held style is no longer ready to resume. Refresh the screen and try again.');
      return;
    }
    const root = getRoot();
    const dialog = root?.querySelector('[data-ppa-resume-dialog]');
    const target = root?.querySelector('[data-ppa-resume-target]');
    if (!dialog || !target) {
      showError('Resume Style dialog is unavailable. Refresh the Line Plan screen and try again.');
      return;
    }

    state.resumeHoldId = String(hold.id);
    const freeLines = state.lineInventory.filter(line =>
      !lineLockBooking(line) && !line.unmappedRows.length
    );
    const lockedLines = state.lineInventory.filter(line => lineLockBooking(line));
    const unmappedLines = state.lineInventory.filter(line =>
      !lineLockBooking(line) && line.unmappedRows.length
    );
    const options = lines => lines.map(line => {
      const isFree = !lineLockBooking(line) && !line.unmappedRows.length;
      const status = isFree
        ? '[✅ FREE LINE]'
        : lineLockBooking(line)
          ? `[🔒 LOCKED · Running${lineLockBooking(line).row.style ? ` · ${lineLockBooking(line).row.style}` : ''}]`
          : '[MAPPING REQUIRED]';
      const value = isFree ? line.id : '';
      return `<option value="${escapeHtml(value)}" ${isFree ? '' : 'disabled'}>${escapeHtml(`${status} ${line.factoryName} · ${line.floorName} · Line ${line.lineNumber}`)}</option>`;
    }).join('');
    target.innerHTML = state.lineInventory.length
      ? `<option value="">Select a free configured line</option>${options(freeLines)}${options(lockedLines)}${options(unmappedLines)}`
      : '<option value="">No configured lines are available for this company.</option>';
    root.querySelector('[data-ppa-resume-origin]').textContent = hold.source_line_label;
    root.querySelector('[data-ppa-resume-start]').value = '';
    root.querySelector('[data-ppa-resume-end]').value = '';
    root.querySelector('[data-ppa-resume-end]').min = '';
    const error = root.querySelector('[data-ppa-resume-error]');
    error.textContent = '';
    error.hidden = true;
    root.querySelector('[data-ppa-resume-confirm]').disabled = freeLines.length === 0;
    if (!state.lineInventory.length) {
      error.textContent = 'Factory and floor line data is unavailable. Check the Line Plan data warning and refresh.';
      error.hidden = false;
    } else if (!freeLines.length) {
      error.textContent = 'There are no free, mapped lines available to resume this style.';
      error.hidden = false;
    }
    dialog.showModal();
  }

  async function completeResumeStyle() {
    const root = getRoot();
    const dialog = root?.querySelector('[data-ppa-resume-dialog]');
    const target = root?.querySelector('[data-ppa-resume-target]');
    const startInput = root?.querySelector('[data-ppa-resume-start]');
    const endInput = root?.querySelector('[data-ppa-resume-end]');
    const error = root?.querySelector('[data-ppa-resume-error]');
    const confirmButton = root?.querySelector('[data-ppa-resume-confirm]');
    if (!dialog || !target || !startInput || !endInput || !error || !confirmButton) return;
    error.textContent = '';
    error.hidden = true;
    const [factoryId, floorId, rawLineNumber] = String(target.value || '').split(':');
    const lineNumber = Number(rawLineNumber);
    const line = state.lineInventory.find(item => item.id === target.value);
    if (!state.resumeHoldId || !line || line.factoryId !== factoryId || line.floorId !== floorId ||
        !Number.isInteger(lineNumber) || line.lineNumber !== lineNumber) {
      error.textContent = 'Choose a configured free line and floor.';
      error.hidden = false;
      return;
    }
    if (lineLockBooking(line) || line.unmappedRows.length) {
      error.textContent = 'This line is no longer free. Refresh the line list and choose another.';
      error.hidden = false;
      return;
    }
    if (!startInput.value || !endInput.value || endInput.value < startInput.value) {
      error.textContent = 'Choose a valid stitching start date and an end date on or after it.';
      error.hidden = false;
      return;
    }

    confirmButton.disabled = true;
    try {
      if (!window.ppcDashboardApi?.resumeMidRunHold) {
        throw new Error('Resume service is unavailable. Apply migration 066 in Supabase and refresh.');
      }
      const result = await withAllocationUnit({ unitId: factoryId }, () =>
        window.ppcDashboardApi.resumeMidRunHold(
          state.resumeHoldId,
          floorId,
          lineNumber,
          startInput.value,
          endInput.value
        )
      );
      if (dialog.open) dialog.close();
      state.resumeHoldId = '';
      await loadData();
      window.showAppNotification?.(
        `Resumed on ${result.hold.resumed_line_label} (Shifted from ${result.hold.source_line_label}).`,
        'success'
      );
    } catch (resumeError) {
      error.textContent = resumeError instanceof Error
        ? resumeError.message
        : 'The held style could not be resumed.';
      error.hidden = false;
      showError(error.textContent);
    } finally {
      if (confirmButton.isConnected) confirmButton.disabled = false;
    }
  }

  function replaceSavedAllocation(updatedAllocation) {
    if (!state.data || !updatedAllocation?.id) {
      throw new Error('The saved allocation response is incomplete. Refresh the screen before continuing.');
    }
    const allocationIndex = state.data.factory_allocations.findIndex(allocation =>
      String(allocation.id) === String(updatedAllocation.id)
    );
    if (allocationIndex < 0) {
      throw new Error('The updated allocation could not be found in the loaded company data. Refresh the screen.');
    }
    state.data.factory_allocations[allocationIndex] = updatedAllocation;
    state.rows = normalizeRows(state.data);
    state.lineInventory = buildLineInventory(state.data, state.rows);
    render();
  }

  async function saveReadinessStatus(select) {
    const allocationId = select.dataset.ppaAllocationId;
    const department = select.dataset.ppaReadiness;
    const status = select.value;
    const setSelectTone = value => {
      select.classList.remove('is-complete', 'is-partial', 'is-short');
      select.classList.add(`is-${String(value).toLowerCase()}`);
    };
    const previousValue = readinessValue(
      state.data?.factory_allocations?.find(allocation => String(allocation.id) === allocationId) || {},
      `${department}_status`
    );
    setSelectTone(status);
    select.disabled = true;
    try {
      if (!window.ppcDashboardApi?.updateDepartmentStatus) {
        throw new Error('Supply Chain readiness service is unavailable. Refresh the application and retry.');
      }
      const row = state.rows.find(item => item.id === allocationId);
      if (!row) throw new Error('This allocation is no longer available. Refresh the screen and try again.');
      // Remove unit validation - allow updating readiness for any unit's allocation
      const updated = await withAllocationUnit(row, () =>
        window.ppcDashboardApi.updateDepartmentStatus(allocationId, department, status)
      );
      replaceSavedAllocation(updated);
      window.showAppNotification?.('Department readiness saved.', 'success');
    } catch (error) {
      select.value = previousValue;
      setSelectTone(previousValue);
      showError(error instanceof Error ? error.message : 'Department readiness could not be saved.');
    } finally {
      if (select.isConnected) select.disabled = false;
    }
  }

  async function completePpcAction(action, selectedAllocationId = state.ppcDecisionAllocationId) {
    const allocationId = selectedAllocationId;
    if (!allocationId) return;
    const root = getRoot();
    const buttons = [...root.querySelectorAll('[data-ppa-ppc-action]')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      if (!window.ppcDashboardApi) {
        throw new Error('PPC decision service is unavailable. Refresh the application and retry.');
      }
      const context = getSupplyUnitContext();
      if (context.error) throw new Error(context.error);
      const row = context.rows.find(item => item.id === allocationId);
      if (!row) throw new Error('The selected allocation is no longer available in the active manufacturing unit.');
      if (action === 'hold-midrun') {
        const producedInput = root.querySelector('[data-ppa-produced-quantity]');
        const dateInput = root.querySelector('[data-ppa-hold-date]');
        if (!producedInput.value.trim()) throw new Error('Enter the Sewn / Frozen Qty.');
        const producedQuantity = Number(producedInput.value);
        if (!Number.isSafeInteger(producedQuantity) || producedQuantity < 0 ||
            producedQuantity >= row.quantity) {
          throw new Error(`Produced quantity must be a whole number from 0 to ${Math.max(0, row.quantity - 1)} pcs.`);
        }
        const holdEffectiveDate = dateInput.value;
        if (!holdEffectiveDate) throw new Error('Choose the Hold Date (Line Free From).');
        const schedule = getPlanSchedule(row);
        if (schedule.start && holdEffectiveDate <= isoDate(schedule.start)) {
          throw new Error('Hold Date must be after the approved production start date.');
        }
        if (!window.ppcDashboardApi.holdMidRunBalance) {
          throw new Error('Mid-run hold service is unavailable. Apply the latest database migration and refresh.');
        }
        await withAllocationUnit(row, () => window.ppcDashboardApi.holdMidRunBalance(
          allocationId,
          producedQuantity,
          holdEffectiveDate,
          {
            styleNumber: row.style,
            color: row.color,
            buyer: row.buyer,
            lineLabel: getAllocationLineLabel(row)
          }
        ));
        const dialog = root.querySelector('[data-ppa-ppc-dialog]');
        if (dialog.open) dialog.close();
        state.ppcDecisionAllocationId = '';
        await loadData();
        window.showAppNotification?.(
          `Mid-run hold saved: ${formatQuantity(producedQuantity)} pcs frozen and ${formatQuantity(row.quantity - producedQuantity)} pcs returned to Unallocated Styles as BALANCE FROM HOLD.`,
          'success'
        );
        return;
      }
      let updated;
      updated = await withAllocationUnit(row, async () => {
        const type = String(row.allocation.ppc_notification_type || '').toLowerCase();
        const notificationStatus = String(row.allocation.ppc_notification_status || '').toLowerCase();
        if (action === 'acknowledge' && type === 'partial' && notificationStatus === 'pending') {
          return window.ppcDashboardApi.acknowledgeNotification(allocationId);
        }
        if (action === 'keep-running' || action === 'deallocate') {
          const decision = action === 'keep-running' ? 'kept_running' : 'approved_deallocate';
          if (type === 'partial' && notificationStatus === 'pending') {
            await window.ppcDashboardApi.acknowledgeNotification(allocationId);
          }
          return window.ppcDashboardApi.decidePpcAction(
            allocationId,
            decision,
            {
              reason: getReadinessReason(row.allocation),
              unitId: row.unitId,
              styleNumber: row.style,
              color: row.color,
              buyer: row.buyer,
              lineLabel: getAllocationLineLabel(row)
            }
          );
        }
        throw new Error('This action is not available for the selected PPC notification.');
      });
      if (action === 'deallocate') {
        state.data.production_plans = state.data.production_plans.map(plan =>
          String(plan.factory_allocation_id || '') === allocationId
            ? { ...plan, factory_allocation_id: null }
            : plan
        );
      }
      if (action === 'deallocate' || action === 'keep-running') {
        state.data.factory_allocation_ppc_decisions = state.data.factory_allocation_ppc_decisions || [];
        state.data.factory_allocation_ppc_decisions.push({
          unit_id: row.unitId,
          factory_allocation_id: allocationId,
          style_number: row.style,
          allocation_color: row.color,
          buyer_name: row.buyer,
          line_label: getAllocationLineLabel(row),
          decision: action === 'deallocate' ? 'approved_deallocate' : 'kept_running',
          reason: getReadinessReason(row.allocation),
          decided_at: updated.ppc_decided_at || new Date().toISOString()
        });
      }
      replaceSavedAllocation(updated);
      const dialog = root.querySelector('[data-ppa-ppc-dialog]');
      if (dialog.open) dialog.close();
      if (state.ppcDecisionAllocationId === allocationId) state.ppcDecisionAllocationId = '';
      window.showAppNotification?.(
        action === 'acknowledge'
          ? 'Partial-material alert acknowledged. Choose Keep Running or Deallocate from the PPC queue.'
          : action === 'deallocate'
            ? 'Line deallocated. Its quantity is back in Unplanned Styles and the released lines are Free.'
            : 'Line kept running. The production plan remains unchanged.',
        'success'
      );
    } catch (error) {
      showError(error instanceof Error ? error.message : 'PPC decision could not be saved.');
    } finally {
      buttons.forEach(button => { button.disabled = false; });
      updateMidrunHoldFormState();
    }
  }

  function closePpcDecision() {
    const dialog = getRoot()?.querySelector('[data-ppa-ppc-dialog]');
    if (dialog?.open) dialog.close();
    state.ppcDecisionAllocationId = '';
  }

  function renderLineDialog() {
    const root = getRoot();
    const dialog = root?.querySelector('[data-ppa-lines-dialog]');
    if (!dialog) return;
    const lines = visibleLines();
    const occupied = lines.filter(line => line.status === 'occupied');
    const free = lines.filter(line => line.status === 'free');
    const activeCount = root.querySelector('[data-ppa-dialog-active-count]');
    const freeCount = root.querySelector('[data-ppa-dialog-free-count]');
    if (activeCount) activeCount.textContent = formatQuantity(occupied.length);
    if (freeCount) freeCount.textContent = formatQuantity(free.length);
    root.querySelectorAll('[data-ppa-dialog-tab]').forEach(button => {
      const active = button.dataset.ppaDialogTab === state.dialogStatus;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const rows = state.dialogStatus === 'free' ? free : occupied;
    const body = root.querySelector('[data-ppa-dialog-rows]');
    const title = root.querySelector('[data-ppa-dialog-title]');
    const description = root.querySelector('[data-ppa-dialog-description]');
    const icon = root.querySelector('[data-ppa-dialog-icon]');
    if (title) title.textContent = state.dialogStatus === 'free'
      ? 'Free & Available Lines Overview'
      : 'Active Lines Overview';
    if (description) description.textContent = `Showing ${formatQuantity(rows.length)} ${state.dialogStatus === 'free' ? 'available' : 'occupied'} production lines.`;
    if (icon) icon.classList.toggle('is-free', state.dialogStatus === 'free');
    body.innerHTML = rows.length ? rows.map(line => {
      const booking = line.bookings[0];
      return `<tr>
        <td>${escapeHtml(`${line.factoryName} · ${line.floorName}`)}</td>
        <td><strong>Line ${escapeHtml(line.lineNumber)}</strong></td>
        <td>${booking ? `<strong>${escapeHtml(booking.row.style)}</strong><small>${escapeHtml(formatQuantity(booking.quantity))} pcs · ${escapeHtml(booking.row.buyer)}</small>` : '<span class="ppa-line-dialog-free">Unallocated (Ready)</span>'}</td>
        <td>${booking ? escapeHtml(`${formatQuantity(booking.tailors)}T / ${formatQuantity(booking.checkers)}C / ${formatQuantity(booking.helpers)}H / ${formatQuantity(booking.pressmen)}P`) : '0T / 0C / 0H / 0P'}</td>
        <td>${escapeHtml(booking?.start ? formatDate(booking.start.toISOString()) : '—')}</td>
        <td>${escapeHtml(booking ? (booking.end ? formatDate(booking.end.toISOString()) : '—') : 'Available Now')}</td>
        <td class="ppa-number">${booking ? `<strong>${escapeHtml(formatMoney(booking.perDayCost))}</strong><small>/day · Total ${escapeHtml(formatMoney(booking.totalCost))}</small>` : `${escapeHtml(formatMoney(0))} /day`}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="7" class="ppa-line-dialog-empty">No ${state.dialogStatus === 'free' ? 'free' : 'active'} lines are available for this company.</td></tr>`;
  }

  function getLineDialogExportRows() {
    const lines = state.dialogStatus === 'free'
      ? state.lineInventory.filter(line => line.status === 'free')
      : state.lineInventory.filter(line => line.status === 'occupied');
    return lines.map(line => {
      const booking = line.bookings[0];
      return {
        Factory: line.factoryName,
        Floor: line.floorName,
        Line: line.lineNumber,
        Status: booking ? 'Active' : 'Free',
        Buyer: booking?.row.buyer || '',
        Style: booking?.row.style || '',
        Color: booking?.row.color || '',
        'Allocated Quantity': booking?.quantity ?? '',
        Tailors: booking?.tailors ?? 0,
        Checkers: booking?.checkers ?? 0,
        Helpers: booking?.helpers ?? 0,
        Pressmen: booking?.pressmen ?? 0,
        'Start Date': booking?.start ? formatDate(booking.start.toISOString()) : '',
        'End Date': booking?.end ? formatDate(booking.end.toISOString()) : '',
        'Daily Target': booking?.dailyOutput ?? '',
        'SAM (mins)': booking?.sam ?? '',
        'Per Day Cost': booking?.perDayCost ?? '',
        'Total Cost': booking?.totalCost ?? '',
        'Approval Status': booking?.approvalStatus || ''
      };
    });
  }

  function exportLineDialog(format) {
    const rows = getLineDialogExportRows();
    if (!rows.length) {
      window.showAppNotification?.('There are no line details to export.', 'error');
      return;
    }

    const filename = `production-line-${state.dialogStatus}-${new Date().toISOString().slice(0, 10)}`;
    if (format === 'excel') {
      if (!window.XLSX) {
        window.showAppNotification?.('Excel export is unavailable because the workbook library did not load.', 'error');
        return;
      }
      try {
        const worksheet = window.XLSX.utils.json_to_sheet(rows);
        const workbook = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Line Overview');
        window.XLSX.writeFile(workbook, `${filename}.xlsx`);
        window.showAppNotification?.('Line overview exported to Excel.', 'success');
      } catch (error) {
        window.showAppNotification?.(
          error instanceof Error ? `Excel export failed: ${error.message}` : 'Excel export failed.',
          'error'
        );
      }
      return;
    }
    if (format === 'pdf') {
      const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
      if (typeof JsPDF !== 'function') {
        window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
        return;
      }
      try {
        const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        if (typeof doc.autoTable !== 'function') {
          window.showAppNotification?.('PDF export is unavailable because the table plugin did not load.', 'error');
          return;
        }
        doc.setFontSize(15);
        doc.text(`${state.dialogStatus === 'free' ? 'Free' : 'Active'} Production Lines`, 14, 14);
        doc.setFontSize(8);
        doc.text(`Generated ${new Date().toLocaleDateString()}`, 14, 20);
        const headers = Object.keys(rows[0]);
        doc.autoTable({
          startY: 25,
          head: [headers],
          body: rows.map(row => headers.map(header => row[header])),
          styles: { fontSize: 6.5, cellPadding: 1.7, overflow: 'linebreak' },
          headStyles: { fillColor: [31, 41, 55] },
          margin: { left: 10, right: 10 }
        });
        doc.save(`${filename}.pdf`);
        window.showAppNotification?.('Line overview exported to PDF.', 'success');
      } catch (error) {
        window.showAppNotification?.(
          error instanceof Error ? `PDF export failed: ${error.message}` : 'PDF export failed.',
          'error'
        );
      }
      return;
    }
    window.showAppNotification?.('Unsupported line overview export format.', 'error');
  }

  function getUniqueBookings(lines) {
    const bookings = new Map();
    lines.forEach(line => {
      line.bookings.forEach((booking, index) => {
        const key = String(booking.row?.id || `${line.id}:${index}`);
        if (!bookings.has(key)) bookings.set(key, booking);
      });
    });
    return [...bookings.values()];
  }

  function sumBookingField(bookings, field) {
    const values = bookings.map(booking => booking[field]).filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  }

  function sumLineField(lines, field) {
    const values = lines.flatMap(line => line.bookings.map(booking => booking[field]))
      .filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) : null;
  }

  function summarizeLines(lines) {
    const bookings = getUniqueBookings(lines);
    return {
      total: lines.length,
      occupied: lines.filter(line => line.status === 'occupied').length,
      free: lines.filter(line => line.status === 'free').length,
      unmapped: lines.filter(line => line.status === 'unmapped').length,
      plannedQuantity: sumBookingField(bookings, 'quantity'),
      dailyTarget: sumLineField(lines, 'dailyOutput'),
      tailors: sumBookingField(bookings, 'tailors') || 0,
      checkers: sumBookingField(bookings, 'checkers') || 0,
      helpers: sumBookingField(bookings, 'helpers') || 0,
      pressmen: sumBookingField(bookings, 'pressmen') || 0,
      perDayCost: sumBookingField(bookings, 'perDayCost'),
      totalCost: sumBookingField(bookings, 'totalCost')
    };
  }

  function getFloorSummaries() {
    const floors = new Map();
    state.lineInventory.forEach(line => {
      const key = `${line.factoryId}:${line.floorId}`;
      if (!floors.has(key)) floors.set(key, {
        factoryName: line.factoryName,
        floorName: line.floorName,
        lines: []
      });
      floors.get(key).lines.push(line);
    });
    return [...floors.values()]
      .map(floor => ({ ...floor, summary: summarizeLines(floor.lines) }))
      .sort((a, b) =>
        (b.summary.occupied / (b.summary.total || 1)) - (a.summary.occupied / (a.summary.total || 1)) ||
        a.floorName.localeCompare(b.floorName) ||
        a.factoryName.localeCompare(b.factoryName)
      );
  }

  function formatManpower(summary) {
    return `${formatQuantity(summary.tailors)}T / ${formatQuantity(summary.checkers)}C / ${formatQuantity(summary.helpers)}H / ${formatQuantity(summary.pressmen)}P`;
  }

  function reportMonths() {
    const now = new Date();
    return Array.from({ length: 6 }, (_value, index) => new Date(now.getFullYear(), now.getMonth() + index, 1));
  }

  function reportMonthLabel(date) {
    return new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(date);
  }

  function lineMonthlyStatus(line, month) {
    if (line.status === 'unmapped') return 'MAPPING REQUIRED';
    const bookings = line.bookings;
    if (bookings.some(booking => !booking.start || !booking.end)) return 'SCHEDULE N/A';
    const monthStart = month.getTime();
    const monthEnd = new Date(month.getFullYear(), month.getMonth() + 1, 1).getTime();
    return bookings.some(booking =>
      booking.start.getTime() < monthEnd && booking.end.getTime() >= monthStart
    ) ? 'BOOKED' : 'OPEN';
  }

  function lineReportRows() {
    return state.lineInventory.flatMap(line => {
      const bookings = line.bookings.length ? line.bookings : [null];
      return bookings.map(booking => [
        `${line.floorName} · ${line.factoryName}`,
        `Line ${line.lineNumber}`,
        booking ? 'ACTIVE' : line.status === 'unmapped' ? 'MAPPING REQUIRED' : 'FREE',
        booking ? booking.row.style : '—',
        booking ? booking.row.buyer : '—',
        booking ? formatQuantity(booking.quantity) : '—',
        booking?.productionDays ? `${formatQuantity(booking.productionDays)} days` : '—',
        booking?.dailyOutput ? `${formatQuantity(booking.dailyOutput)} pcs/day` : '—',
        booking?.sam ? `${formatQuantity(booking.sam)} mins` : '—',
        booking ? `${formatQuantity(booking.tailors)}T/${formatQuantity(booking.checkers)}C/${formatQuantity(booking.helpers)}H/${formatQuantity(booking.pressmen)}P` : '0',
        booking?.start ? formatDate(booking.start.toISOString()) : '—',
        booking?.end ? formatDate(booking.end.toISOString()) : booking ? 'Schedule unavailable' : 'Available now',
        booking ? formatMoney(booking.perDayCost) : formatMoney(0),
        booking ? formatMoney(booking.totalCost) : formatMoney(0)
      ]);
    });
  }

  function getLineFreeDate(line) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const datedBookings = line.bookings.filter(booking => booking.start && booking.end)
      .sort((a, b) => a.start - b.start);
    const activeBookings = datedBookings.filter(booking => booking.start <= today && booking.end >= today);
    if (activeBookings.length) {
      const activeEnd = activeBookings.reduce((latest, booking) => booking.end > latest ? booking.end : latest, activeBookings[0].end);
      return formatDate(activeEnd.toISOString());
    }
    const nextBooking = datedBookings.find(booking => booking.start > today);
    if (nextBooking) return `Available until ${formatDate(nextBooking.start.toISOString())}`;
    if (line.bookings.some(booking => !booking.start || !booking.end)) return 'Schedule unavailable';
    return 'Available now';
  }

  function exportExecutiveReportPdf() {
    if (!state.data) {
      window.showAppNotification?.('Load live production allocation data before exporting the executive report.', 'error');
      return;
    }
    const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
    if (typeof JsPDF !== 'function') {
      window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
      return;
    }

    try {
      const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      if (typeof doc.autoTable !== 'function') {
        window.showAppNotification?.('PDF export is unavailable because the table plugin did not load.', 'error');
        return;
      }

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const generatedAt = new Date();
      const companyName = document.querySelector('.brand-name')?.textContent.trim() || 'Production Operations';
      const rawDisplayName = document.getElementById?.('userDisplayName')?.textContent.trim() || '';
      const generatedBy = rawDisplayName && rawDisplayName !== 'Loading...'
        ? ` by ${rawDisplayName.slice(0, 32)}`
        : '';
      const safeCompanyName = companyName.replace(/[^\w-]+/g, '_') || 'Production_Operations';
      const summary = summarizeLines(state.lineInventory);
      const uniqueBookings = getUniqueBookings(state.lineInventory);
      const floorSummaries = getFloorSummaries();
      const months = reportMonths();
      const periodLabel = `${reportMonthLabel(months[0])} – ${reportMonthLabel(months[months.length - 1])}`;
      const sectionsByPage = new Map();
      const activeLines = summary.occupied;
      const occupancyPercent = summary.total ? Math.round(activeLines / summary.total * 100) : 0;
      const activeLineCount = summary.occupied.toLocaleString('en-IN');
      const allLineCount = summary.total.toLocaleString('en-IN');
      const dailyTargetText = summary.dailyTarget === null
        ? 'Daily target unavailable'
        : `${formatQuantity(summary.dailyTarget)} pcs/day`;
      const costText = summary.perDayCost === null ? '—' : `${formatMoney(summary.perDayCost)} / day`;
      const totalCostText = summary.totalCost === null ? '—' : formatMoney(summary.totalCost);

      const addSectionTable = (section, options) => {
        sectionsByPage.set(doc.getNumberOfPages(), section);
        doc.autoTable({
          margin: { left: margin, right: margin, top: 30, bottom: 17 },
          theme: 'grid',
          styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
          headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          didDrawPage: page => sectionsByPage.set(page.pageNumber, section),
          ...options
        });
      };

      const firstPageBookings = uniqueBookings.length;
      const kpis = [
        {
          title: 'Active Lines Booked',
          value: `${activeLineCount} / ${allLineCount} lines`,
          detail: `${occupancyPercent}% of configured lines`
        },
        {
          title: 'Open / Free Tracks',
          value: `${summary.free.toLocaleString('en-IN')} lines ready`,
          detail: `${summary.unmapped.toLocaleString('en-IN')} require mapping`
        },
        {
          title: 'Total Planned Load',
          value: summary.plannedQuantity === null ? '—' : `${formatQuantity(summary.plannedQuantity)} pcs`,
          detail: dailyTargetText
        },
        {
          title: 'Allocated Manpower',
          value: formatManpower(summary),
          detail: `${firstPageBookings.toLocaleString('en-IN')} allocated plans`
        },
        {
          title: 'Daily & Total Plan Cost',
          value: costText,
          detail: `Estimated total: ${totalCostText}`
        }
      ];

      const boxGap = 3;
      const boxWidth = (pageWidth - margin * 2 - boxGap * (kpis.length - 1)) / kpis.length;
      kpis.forEach((kpi, index) => {
        const x = margin + index * (boxWidth + boxGap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(x, 29, boxWidth, 27, 2, 2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.7);
        doc.setTextColor(100, 116, 139);
        doc.text(kpi.title.toUpperCase(), x + 3, 35);
        doc.setFontSize(9);
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(kpi.value, boxWidth - 6), x + 3, 42);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        doc.text(doc.splitTextToSize(kpi.detail, boxWidth - 6), x + 3, 51);
      });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text('Floors ranked by active track utilization', margin, 63);
      const floorTableRows = floorSummaries.map((floor, index) => {
        const row = floor.summary;
        const occupancy = row.total ? `${Math.round(row.occupied / row.total * 100)}%` : '0%';
        return [
          String(index + 1),
          `${floor.floorName} · ${floor.factoryName}`,
          String(row.total),
          String(row.occupied),
          String(row.free),
          occupancy,
          row.plannedQuantity === null ? '—' : formatQuantity(row.plannedQuantity),
          row.dailyTarget === null ? '—' : `${formatQuantity(row.dailyTarget)} pcs/day`,
          formatManpower(row),
          row.perDayCost === null ? '—' : formatMoney(row.perDayCost)
        ];
      });
      if (!floorTableRows.length) {
        floorTableRows.push(['—', 'No active factory floors configured', '0', '0', '0', '0%', '—', '—', '0T / 0C / 0H / 0P', '—']);
      }
      const totalRow = [
        '—',
        'All factory floors (total)',
        String(summary.total),
        String(summary.occupied),
        String(summary.free),
        `${occupancyPercent}%`,
        summary.plannedQuantity === null ? '—' : formatQuantity(summary.plannedQuantity),
        summary.dailyTarget === null ? '—' : `${formatQuantity(summary.dailyTarget)} pcs/day`,
        formatManpower(summary),
        summary.perDayCost === null ? '—' : formatMoney(summary.perDayCost)
      ];
      floorTableRows.push(totalRow);
      addSectionTable('Executive Summary & Floor Capacity', {
        startY: 67,
        head: [['#', 'Floor / Factory', 'Total Lines', 'Active', 'Free', 'Occupancy', 'Planned Load (pcs)', 'Daily Target', 'Manpower (T/C/H/P)', 'Per Day Cost']],
        body: floorTableRows,
        didParseCell: data => {
          if (data.section === 'body' && data.row.index === floorTableRows.length - 1) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [226, 232, 240];
          }
        }
      });

      doc.addPage();
      const lineRows = lineReportRows();
      addSectionTable('Line-by-Line Allocation, Manpower & Cost', {
        startY: 30,
        head: [['Floor / Factory', 'Line', 'Status', 'Running Style', 'Buyer', 'Load (pcs)', 'Plan Days', 'Daily Target', 'SAM', 'Manpower (T/C/H/P)', 'Start Date', 'Line Free Date', 'Per Day Cost', 'Total Cost']],
        body: lineRows.length ? lineRows : [['—', '—', '—', 'No configured lines', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—']],
        styles: { font: 'helvetica', fontSize: 6.2, cellPadding: 1.7, overflow: 'linebreak' },
        headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.5 }
      });

      doc.addPage();
      const monthHeaders = months.map(reportMonthLabel);
      const matrixRows = state.lineInventory.map(line => {
        const styles = [...new Set(line.bookings.map(booking => booking.row.style).filter(Boolean))];
        const styleLabel = styles.length ? styles.join(', ') : line.status === 'unmapped' ? 'Unmapped allocation' : 'Unallocated';
        return [
          `${line.floorName} · Line ${line.lineNumber}`,
          styleLabel,
          ...months.map(month => lineMonthlyStatus(line, month)),
          getLineFreeDate(line)
        ];
      });
      addSectionTable(`Monthly Line Occupancy Matrix (${periodLabel})`, {
        startY: 30,
        head: [['Floor / Line', 'Running Style', ...monthHeaders, 'Next Free Date']],
        body: matrixRows.length ? matrixRows : [['No configured lines', '—', ...months.map(() => 'OPEN'), '—']],
        styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
        didParseCell: data => {
          if (data.section !== 'body' || data.column.index < 2 || data.column.index >= 2 + months.length) return;
          const value = String(data.cell.raw || '');
          if (value === 'BOOKED') {
            data.cell.styles.fillColor = [238, 242, 255];
            data.cell.styles.textColor = [67, 56, 202];
            data.cell.styles.fontStyle = 'bold';
          } else if (value === 'OPEN') {
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.textColor = [4, 120, 87];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.fillColor = [255, 251, 235];
            data.cell.styles.textColor = [146, 64, 14];
          }
        }
      });

      doc.addPage();
      addSectionTable('Capacity & Allocation Governance Notes', {
        startY: 32,
        head: [['Metric / Term', 'Calculation / Source', 'Operational Meaning']],
        body: [
          ['Track occupancy window', 'Saved allocation and production-plan start/end dates', 'Monthly cells are based on schedule overlap; missing dates are marked as unavailable rather than shown as open.'],
          ['Next free date', 'Active schedule end or next scheduled booking start', 'The date is derived from saved line schedules; lines without a dated plan are identified as unavailable.'],
          ['Manpower (T/C/H/P)', 'Factory manpower plans and mapped designation counts', 'Tailors, checkers, helpers, and pressmen are included in overview and report totals.'],
          ['Daily target', 'Saved daily output target, when available', 'The report does not require a daily target to show line occupancy or planned dates.'],
          ['Per-day and total cost', 'Saved manpower and production-plan cost fields', 'Unavailable saved costs display as a dash; no cost is inferred from sample or placeholder values.'],
          ['Company data scope', 'Company-scoped live allocations, floor masters, plans, and manpower records', 'Only data loaded for the signed-in company is included in this report.']
        ],
        styles: { font: 'helvetica', fontSize: 8, cellPadding: 3, overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 }
      });

      const totalPages = doc.getNumberOfPages();
      for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        doc.setPage(pageNumber);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text(companyName.slice(0, 64), margin, 12);
        doc.setFontSize(8);
        doc.setTextColor(79, 70, 229);
        doc.text(`Factory Floor & Line Track Plan — ${sectionsByPage.get(pageNumber) || 'Executive Report'}`, margin, 19);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(`Company-wide schedule · ${periodLabel} · Generated ${generatedAt.toLocaleString()}${generatedBy}`, pageWidth - margin, 12, { align: 'right' });
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, 23, pageWidth - margin, 23);
        doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
        doc.text(`${companyName} · Production Plan Vs Allocation`, margin, pageHeight - 7);
        doc.text(`Page ${pageNumber} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
      }

      doc.save(`${safeCompanyName}_Floor_Line_Plan_${generatedAt.toISOString().slice(0, 10)}.pdf`);
      window.showAppNotification?.('Executive production line report exported to PDF.', 'success');
    } catch (error) {
      window.showAppNotification?.(
        error instanceof Error ? `Executive PDF export failed: ${error.message}` : 'Executive PDF export failed.',
        'error'
      );
    }
  }

  function renderOverview() {
    const root = getRoot();
    if (!root) return;
    renderFloorFilters();
    const unmappedAllocations = [...new Set(state.lineInventory
      .flatMap(line => line.unmappedRows.map(row => row.id)))];
    const warning = root.querySelector('[data-ppa-unmapped-warning]');
    if (warning) {
      warning.hidden = unmappedAllocations.length === 0;
      warning.textContent = unmappedAllocations.length
        ? `${formatQuantity(unmappedAllocations.length)} allocation(s) could not be matched to configured factory lines. Affected lines are not counted as free.`
        : '';
    }
    renderPerformanceMatrix();
    setOverviewView(state.overviewView);
    if (state.activeScreen === 'line-plan') {
      try { window.LinePlanner?.renderPanel?.(); } catch (error) { /* planner panel is optional */ }
    }
    renderPpcNotifications(getSupplyUnitContext());
    renderUnallocatedLines();
    renderLineDialog();
  }

  function renderFloorCapacityOverview() {
    const root = getRoot();
    if (!root) return;
    renderFloorFilters();
    const lines = visibleLines();
    const activeCount = lines.filter(line => line.status === 'occupied').length;
    const freeCount = lines.filter(line => line.status === 'free').length;
    const occupiedCount = root.querySelector('[data-ppa-occupied-count]');
    const freeLineCount = root.querySelector('[data-ppa-free-count]');
    const visibleCount = root.querySelector('[data-ppa-visible-count]');
    if (occupiedCount) occupiedCount.textContent = formatQuantity(activeCount);
    if (freeLineCount) freeLineCount.textContent = formatQuantity(freeCount);
    if (visibleCount) visibleCount.textContent = formatQuantity(lines.length);

    const unmappedAllocations = [...new Set(lines.flatMap(line => line.unmappedRows.map(row => row.id)))];
    const warning = root.querySelector('[data-ppa-unmapped-warning]');
    if (warning) {
      warning.hidden = unmappedAllocations.length === 0;
      warning.textContent = unmappedAllocations.length
        ? `${formatQuantity(unmappedAllocations.length)} allocation(s) could not be matched to configured factory lines. Affected lines are not counted as free.`
        : '';
    }

    const cards = root.querySelector('[data-ppa-line-cards]');
    if (cards) {
      cards.innerHTML = lines.length ? lines.map(line => {
        const booking = line.bookings[0];
        const status = line.status;
        const statusLabel = status === 'occupied' ? 'Active' : status === 'unmapped' ? 'Unmapped Allocation' : 'Free';
        const statusIcon = status === 'occupied' ? 'fa-industry' : status === 'unmapped' ? 'fa-triangle-exclamation' : 'fa-circle-check';
        const manpower = booking
          ? `${formatQuantity(booking.tailors)}T / ${formatQuantity(booking.checkers)}C / ${formatQuantity(booking.helpers)}H / ${formatQuantity(booking.pressmen)}P`
          : '0T / 0C / 0H / 0P';
        const start = booking?.start ? formatDate(booking.start.toISOString()) : 'Not scheduled';
        const end = booking?.end ? formatDate(booking.end.toISOString()) : 'Not scheduled';
        const moreBookings = line.bookings.length > 1
          ? `<span class="ppa-factory-line-more">+${formatQuantity(line.bookings.length - 1)} additional allocation(s)</span>`
          : '';
        const schedule = booking
          ? `<div class="ppa-factory-line-schedule">
              <div class="ppa-factory-line-load"><span>Allocation schedule</span><span><strong>${escapeHtml(formatQuantity(booking.quantity))} pcs</strong></span></div>
              <div class="ppa-factory-line-track"><div class="ppa-factory-line-track-booked" style="width:100%"><span>Allocated</span></div></div>
              <div class="ppa-factory-line-dates"><span>Start: <strong>${escapeHtml(start)}</strong></span><span>End: <strong>${escapeHtml(end)}</strong></span></div>
            </div>`
          : `<div class="ppa-factory-line-free-message"><i class="fas fa-circle-check" aria-hidden="true"></i>Available for production allocation</div>`;
        return `<article class="ppa-factory-line-card">
          <header class="ppa-factory-line-header">
            <div class="ppa-factory-line-identity">
              <span class="ppa-factory-line-icon is-${escapeHtml(status)}"><i class="fas ${statusIcon}" aria-hidden="true"></i></span>
              <div><span class="ppa-factory-line-floor">${escapeHtml(line.factoryName)} · ${escapeHtml(line.floorName)}</span><strong>Line ${escapeHtml(line.lineNumber)}</strong></div>
            </div>
            <div class="ppa-factory-line-badges"><span class="ppa-factory-line-status is-${escapeHtml(status)}">${escapeHtml(statusLabel)}</span>${booking?.approvalStatus ? `<span class="ppa-factory-plan-status">${escapeHtml(booking.approvalStatus)}</span>` : ''}</div>
          </header>
          ${booking ? `<div class="ppa-factory-line-metrics">
            <div><span>Style / Buyer</span><strong>${escapeHtml(booking.row.style || '—')}</strong><small>${escapeHtml(booking.row.buyer || '—')}</small></div>
            <div><span>Allocated Qty</span><strong>${escapeHtml(formatQuantity(booking.quantity))} pcs</strong><small>${escapeHtml(booking.row.color || '—')}</small></div>
            <div><span>Manpower</span><strong>${escapeHtml(manpower)}</strong><small>Tailor / Checker / Helper / Press</small></div>
            <div><span>SAM</span><strong>${escapeHtml(booking.sam === null ? 'Not tracked' : `${formatQuantity(booking.sam)} mins`)}</strong><small>Per garment</small></div>
            <div><span>Daily Target</span><strong>${escapeHtml(booking.dailyOutput === null ? 'Not tracked' : `${formatQuantity(booking.dailyOutput)} pcs`)}</strong><small>Production plan</small></div>
            <div><span>Daily Cost</span><strong>${escapeHtml(formatMoney(booking.perDayCost))}</strong><small>Total ${escapeHtml(formatMoney(booking.totalCost))}</small></div>
          </div>${moreBookings}${schedule}` : status === 'unmapped'
            ? `<div class="ppa-factory-line-unmapped-message">An allocation is associated with this floor but its line mapping needs review.</div>`
            : schedule}
        </article>`;
      }).join('') : '<div class="ppa-line-empty">No active production lines are configured for this unit and floor.</div>';
    }
    renderLineDialog();
  }

  function renderAllocations(rows) {
    const tbody = getRoot()?.querySelector('[data-ppa-allocation-rows]');
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="ppa-empty">No allocated styles match these filters.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(row => {
      const planned = planQuantity(row.plan);
      const variance = planned === null ? null : planned - row.quantity;
      const planStatus = row.plan
        ? String(firstValue(row.plan, ['approval_status', 'status'], 'Saved'))
        : 'Plan not created';
      const isMidrunHeld = String(row.allocation.ppc_notification_status || '').toLowerCase() === 'midrun_hold';
      const actionAllowed = !isMidrunHeld && (row.plan ? canEditPlan() : canCreatePlan());
      const action = actionAllowed
        ? `<button type="button" class="ppa-button ppa-button--small" data-ppa-edit="${escapeHtml(row.id)}">${row.plan ? 'Update plan' : 'Create plan'}</button>`
        : `<span class="ppa-muted">${isMidrunHeld ? 'Locked by PPC Hold' : 'View only'}</span>`;
      const location = [row.unitName, row.floor, row.line ? `Line ${row.line}` : ''].filter(Boolean).join(' · ');
      const styleInfo = [row.buyer, row.style, row.color].filter(Boolean).join(' · ');
      const varianceClass = variance > 0 ? 'ppa-variance-positive' : 'ppa-variance-negative';
      return `<tr>
        <td>${escapeHtml(location)}</td>
        <td><strong>${escapeHtml(styleInfo)}</strong></td>
        <td class="ppa-number">${escapeHtml(formatQuantity(row.quantity))}</td>
        <td class="ppa-number">${escapeHtml(planned === null ? '—' : formatQuantity(planned))}</td>
        <td class="ppa-number ${variance === null ? '' : varianceClass}">${escapeHtml(variance === null ? '—' : formatQuantity(variance))}</td>
        <td><span class="ppa-plan-status ${row.plan ? 'is-saved' : ''}">${escapeHtml(planStatus)}</span></td>
        <td>${action}</td>
      </tr>`;
    }).join('');
  }

  function render() {
    const root = getRoot();
    if (!root) return;
    syncUnitFilter();
    if (state.activeScreen === 'line-plan') {
      renderOverview();
      return;
    }
    renderFloorCapacityOverview();
    renderAllocations(state.rows);
  }

  async function showPlansTab() {
    state.activeScreen = 'production-plan-vs-allocation';
    await state.ready;
    setActiveTab('plans');
    const root = getRoot();
    const resetButton = root?.querySelector('[data-ppa-reset-planning]');
    if (resetButton) resetButton.hidden = !canEditPlan();
    if (typeof window.loadPOWisePlanningSetting !== 'function') {
      showError('Company planning setting loader is unavailable. Refresh the application and retry.');
    } else {
      try {
        await window.loadPOWisePlanningSetting();
      } catch (error) {
        showError(error instanceof Error ? error.message : 'Company planning setting could not be loaded.');
      }
    }
    const plans = root?.querySelector('#productionPlansManagement');
    const approvals = root?.querySelector('#stylePlanApprovals');
    if (!plans) {
      showError('Production Plans view could not be loaded. Refresh the application and retry.');
      return;
    }
    plans.style.display = 'block';
    if (approvals) approvals.style.display = 'none';
    if (typeof window.loadSavedProductionPlans !== 'function') {
      showError('Production Plans data loader is unavailable. Refresh the application and retry.');
      return;
    }
    await window.loadSavedProductionPlans();
  }

  async function resetCompanyPlanning(button) {
    if (!canEditPlan()) {
      showError('You do not have permission to reset production planning.');
      return;
    }
    const confirmed = window.confirm(
      'Reset production planning for every unit in the active company? This deletes production plans, clears allocation quantities, cancels split rows, releases line manpower, and closes mid-run holds. Style Orders and historical allocation events will be kept.'
    );
    if (!confirmed) return;

    button.disabled = true;
    try {
      if (typeof window.productionPlanningApi?.resetCompanyPlanning !== 'function') {
        throw new Error('The production planning reset service is unavailable. Refresh the application and retry.');
      }
      const summary = await window.productionPlanningApi.resetCompanyPlanning();
      window.showAppNotification?.(
        `Reset complete: ${Number(summary.production_plans_deleted || 0).toLocaleString()} production plans removed and ${Number(summary.allocations_reset || 0).toLocaleString()} allocation records reset. Style Orders were kept.`,
        'success'
      );
      try {
        await showFactoryAllocationsTab('fresh');
      } catch (error) {
        showError(`Reset completed, but Unallocated Styles could not be refreshed: ${error instanceof Error ? error.message : 'Refresh the Factory Allocation tab.'}`);
      }
      try {
        if (typeof window.loadSavedProductionPlans === 'function') {
          await window.loadSavedProductionPlans();
        }
      } catch (error) {
        showError(`Reset completed, but the Production Plans list could not be refreshed: ${error instanceof Error ? error.message : 'Refresh the Production Plans tab.'}`);
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Production planning could not be reset.');
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  function setFormError(message) {
    const error = getRoot()?.querySelector('[data-ppa-form-error]');
    if (!error) return;
    error.textContent = message;
    error.hidden = !message;
  }

  function openPlanEditor(row, selectedPlan = row.plan) {
    const allowed = row.plan ? canEditPlan() : canCreatePlan();
    if (!allowed) {
      showError('You do not have permission to change production plans.');
      return;
    }
    const root = getRoot();
    const dialog = root.querySelector('[data-ppa-dialog]');
    const form = root.querySelector('[data-ppa-plan-form]');
    const plan = selectedPlan || {};
    const planId = String(plan.id || '');
    const set = (name, value) => { form.elements.namedItem(name).value = value ?? ''; };
    form.reset();
    set('allocation_id', row.id);
    set('plan_id', planId || plan.id || '');
    set('plan_name', firstValue(plan, ['plan_name'], `${row.style}${row.color ? ` - ${row.color}` : ''} Production Plan`));
    set('order_quantity', planQuantity(plan) ?? row.quantity);
    set('daily_output', firstValue(plan, ['daily_output'], firstValue(row.allocation, ['daily_output', 'dailyOutput'], '')));
    set('start_date', firstValue(plan, ['start_date'], row.startDate));
    set('line_number', firstValue(plan, ['line_number'], row.line));
    set('peak_efficiency_percent', firstValue(plan, ['peak_efficiency_percent'], ''));
    set('days_to_peak', firstValue(plan, ['days_to_peak'], ''));
    form.elements.namedItem('order_quantity').max = String(row.quantity);
    dialog.dataset.editPlanId = planId;
    root.querySelector('[data-ppa-allocation-context]').textContent =
      `${row.buyer} · ${row.style}${row.color ? ` · ${row.color}` : ''} · ${row.unitName} · ${formatQuantity(row.quantity)} allocated pieces`;
    root.querySelector('[data-ppa-dialog-title]').textContent = row.plan ? 'Update Production Plan' : 'Create Production Plan';
    setFormError('');
    dialog.showModal();
  }

  function optionalInteger(value) {
    if (value === '') return null;
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  async function savePlan(event) {
    event.preventDefault();
    const root = getRoot();
    const form = root.querySelector('[data-ppa-plan-form]');
    if (!form.reportValidity()) return;
    const allocationKey = form.elements.namedItem('allocation_id').value;
    const row = state.rows.find(item => item.id === allocationKey);
    if (!row) {
      setFormError('This factory allocation is no longer available. Refresh and try again.');
      return;
    }
    const planId = form.elements.namedItem('plan_id').value;
    const plannedQuantity = Number(form.elements.namedItem('order_quantity').value);
    if (!Number.isInteger(plannedQuantity) || plannedQuantity <= 0 || plannedQuantity > row.quantity) {
      setFormError(`Planned quantity must be a whole number between 1 and ${formatQuantity(row.quantity)}.`);
      return;
    }
    const planName = form.elements.namedItem('plan_name').value.trim();
    if (!planName) {
      setFormError('Enter a production plan name.');
      return;
    }
    const existing = (state.data?.production_plans || []).find(plan => String(plan.id || '') === planId)
      || row.plan
      || {};
    const planData = {
      ...existing,
      factory_allocation_id: row.id,
      purchase_order_id: row.purchaseOrderId || existing.purchase_order_id || null,
      allocation_color: row.color || existing.allocation_color || null,
      plan_name: planName,
      version: existing.version || '1.0',
      mode_type: existing.mode_type || 'manual',
      buyer: row.buyer,
      style: row.style,
      order_quantity: plannedQuantity,
      daily_output: optionalInteger(form.elements.namedItem('daily_output').value),
      peak_efficiency_percent: form.elements.namedItem('peak_efficiency_percent').value === ''
        ? null
        : Number(form.elements.namedItem('peak_efficiency_percent').value),
      days_to_peak: optionalInteger(form.elements.namedItem('days_to_peak').value),
      start_date: form.elements.namedItem('start_date').value || null,
      manufacturing_unit: row.unitName,
      line_number: optionalInteger(form.elements.namedItem('line_number').value),
      approval_status: existing.approval_status || 'draft'
    };
    const saveButton = root.querySelector('[data-ppa-save]');
    saveButton.disabled = true;
    setFormError('');
    try {
      if (!window.productionPlanningApi?.savePlan) {
        throw new Error('Production planning save service is unavailable. Refresh the application and retry.');
      }
      const savedPlan = await window.productionPlanningApi.savePlan(planData, planId || undefined);
      focusPlanDate(savedPlan || planData);
      root.querySelector('[data-ppa-dialog]').close();
      window.showAppNotification?.(planId ? 'Production plan updated.' : 'Production plan saved.', 'success');
      await load();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Production plan could not be saved.');
    } finally {
      saveButton.disabled = false;
    }
  }

  function bindEvents(targetRoot = getRoot()) {
    const root = targetRoot;
    root.addEventListener('pointerover', event => {
      const cell = event.target.closest('[data-ppa-day-tooltip]');
      if (cell) showMatrixDayCursorTooltip(root, cell, event);
    });
    root.addEventListener('pointermove', event => {
      const cell = event.target.closest('[data-ppa-day-tooltip]');
      if (cell) showMatrixDayCursorTooltip(root, cell, event);
    });
    root.addEventListener('pointerout', event => {
      const cell = event.target.closest('[data-ppa-day-tooltip]');
      if (cell && !cell.contains(event.relatedTarget)) {
        const tooltip = root.querySelector('[data-ppa-day-output-tooltip]');
        if (tooltip) tooltip.hidden = true;
      }
    });
    root.addEventListener('keydown', event => {
      const matrixCurrent = event.target.closest('[data-ppa-matrix-view]');
      if (matrixCurrent && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const tabs = [...root.querySelectorAll('[data-ppa-matrix-view]')];
        const index = tabs.indexOf(matrixCurrent);
        const next = event.key === 'Home' ? tabs[0]
          : event.key === 'End' ? tabs[tabs.length - 1]
            : tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        setMatrixDetailView(next.dataset.ppaMatrixView);
        renderPerformanceMatrix();
        next.focus();
        return;
      }
      const current = event.target.closest('[data-ppa-overview-view]');
      if (!current || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...root.querySelectorAll('[data-ppa-overview-view]')];
      const index = tabs.indexOf(current);
      const next = event.key === 'Home' ? tabs[0]
        : event.key === 'End' ? tabs[tabs.length - 1]
          : tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      setOverviewView(next.dataset.ppaOverviewView);
      if (state.overviewView === 'unallocated') renderUnallocatedLines();
      next.focus();
    });
    root.addEventListener('input', event => {
      if (event.target.closest('[data-ppa-produced-quantity],[data-ppa-hold-date]')) {
        updateMidrunHoldBalance();
        updateMidrunHoldFormState();
      }
    });
    root.addEventListener('change', event => {
      const dayDialogDate = event.target.closest('select[data-ppa-day-dialog-date]');
      if (dayDialogDate) {
        const dialog = dayDialogDate.closest('[data-ppa-day-details-dialog]');
        openMatrixDayDetails(
          root,
          dialog?.dataset.ppaDayDialogLine || '',
          dialog?.dataset.ppaDayDialogBooking || '',
          dayDialogDate.value
        );
        return;
      }
      const dateHoursInput = event.target.closest('[data-ppa-date-working-hours]');
      if (dateHoursInput) {
        event.stopPropagation();
        const selected = dateHoursInput.value;
        const hours = selected === 'default' ? null : Number(selected);
        if (hours !== null && (!Number.isInteger(hours) || hours < 1 || hours > 14)) {
          dateHoursInput.value = dateHoursInput.dataset.previous || 'default';
          window.showAppNotification?.('Per-date working hours must be 1 to 14, or use the booking default.', 'error');
          return;
        }
        if (typeof window.LinePlanner?.setBookingDateWorkingHours !== 'function') {
          dateHoursInput.value = dateHoursInput.dataset.previous || 'default';
          window.showAppNotification?.('Per-date hours cannot be saved because the line planner is unavailable.', 'error');
          return;
        }
        dateHoursInput.disabled = true;
        window.LinePlanner.setBookingDateWorkingHours(
          dateHoursInput.dataset.ppaDateWorkingHours,
          dateHoursInput.dataset.date,
          hours
        )
          .then(() => { dateHoursInput.dataset.previous = selected; })
          .catch(error => {
            dateHoursInput.value = dateHoursInput.dataset.previous || 'default';
            window.showAppNotification?.(
              error.message || 'Could not update working hours for this date.',
              'error'
            );
          })
          .finally(() => {
            if (dateHoursInput.isConnected) dateHoursInput.disabled = false;
          });
        return;
      }
      const hoursInput = event.target.closest('[data-ppa-working-hours]');
      if (hoursInput) {
        event.stopPropagation();
        const hours = Number(hoursInput.value);
        if (!Number.isInteger(hours) || hours < 1 || hours > 24) {
          hoursInput.value = hoursInput.dataset.previous || '8';
          hoursInput.disabled = true;
          const editButton = hoursInput.closest('[data-ppa-working-hours-control]')
            ?.querySelector('[data-ppa-working-hours-edit]');
          if (editButton) {
            editButton.textContent = 'Edit';
            editButton.setAttribute('aria-label', 'Edit working hours');
          }
          window.showAppNotification?.('Working hours per day must be a whole number from 1 to 24.', 'error');
          return;
        }
        if (typeof window.LinePlanner?.setBookingWorkingHours !== 'function') {
          hoursInput.value = hoursInput.dataset.previous || '8';
          window.showAppNotification?.('Booking hours cannot be saved because the line planner is unavailable.', 'error');
          return;
        }
        hoursInput.disabled = true;
        const editButton = hoursInput.closest('[data-ppa-working-hours-control]')
          ?.querySelector('[data-ppa-working-hours-edit]');
        if (editButton) editButton.disabled = true;
        window.LinePlanner?.setBookingWorkingHours?.(hoursInput.dataset.ppaWorkingHours, hours)
          .then(() => { hoursInput.dataset.previous = String(hours); })
          .catch(error => {
            hoursInput.value = hoursInput.dataset.previous || '8';
            window.showAppNotification?.(error.message || 'Could not update booking working hours.', 'error');
          })
          .finally(() => {
            if (hoursInput.isConnected) hoursInput.disabled = true;
            if (editButton?.isConnected) {
              editButton.disabled = false;
              editButton.textContent = 'Edit';
              editButton.setAttribute('aria-label', 'Edit working hours');
            }
          });
        return;
      }
      const sundayToggle = event.target.closest('[data-ppa-sunday-toggle]');
      if (sundayToggle) {
        event.stopPropagation();
        const allocationId = sundayToggle.dataset.ppaSundayToggle;
        if (typeof window.LinePlanner?.setBookingIncludeSundays !== 'function') {
          sundayToggle.checked = !sundayToggle.checked;
          window.showAppNotification?.('Booking Sunday rules cannot be saved because the line planner is unavailable.', 'error');
          return;
        }
        sundayToggle.disabled = true;
        window.LinePlanner.setBookingIncludeSundays(allocationId, sundayToggle.checked)
          .catch(error => {
            sundayToggle.checked = !sundayToggle.checked;
            window.showAppNotification?.(error.message || 'Could not update this booking Sunday rule.', 'error');
          })
          .finally(() => { sundayToggle.disabled = false; });
        return;
      }
      if (event.target.matches('[data-ppa-resume-start]')) {
        const endInput = root.querySelector('[data-ppa-resume-end]');
        if (endInput) endInput.min = event.target.value || '';
      }
      if (event.target.matches('[data-ppa-hold-date]')) {
        updateMidrunHoldBalance();
        updateMidrunHoldFormState();
      }
      const readinessSelect = event.target.closest('[data-ppa-readiness]');
      if (!readinessSelect) return;
      saveReadinessStatus(readinessSelect);
    });
    root.addEventListener('click', event => {
      const resetPlanningButton = event.target.closest('[data-ppa-reset-planning]');
      if (resetPlanningButton) {
        resetCompanyPlanning(resetPlanningButton);
        return;
      }
      const dayDetailsDialog = root.querySelector('[data-ppa-day-details-dialog]');
      if (event.target.closest('[data-ppa-day-dialog-close]')) {
        if (dayDetailsDialog?.open) dayDetailsDialog.close();
        return;
      }
      if (event.target === dayDetailsDialog) {
        dayDetailsDialog.close();
        return;
      }
      const manpowerQuantitySave = event.target.closest('[data-ppa-manpower-quantity-save]');
      if (manpowerQuantitySave) {
        saveMatrixManpowerQuantity(root, manpowerQuantitySave);
        return;
      }
      const dateRoleSave = event.target.closest('[data-ppa-date-role-save]');
      if (dateRoleSave) {
        event.stopPropagation();
        saveMatrixDateRoles(root, dateRoleSave);
        return;
      }
      const dateRoleReset = event.target.closest('[data-ppa-date-role-reset]');
      if (dateRoleReset) {
        event.stopPropagation();
        resetMatrixDateRoles(root, dateRoleReset);
        return;
      }
      const addManpowerPlan = event.target.closest('[data-ppa-open-manpower-editor]');
      if (addManpowerPlan) {
        showFactoryAllocationsTab('fresh', addManpowerPlan.dataset.ppaOpenManpowerEditor, 'edit-manpower-plan')
          .catch(error => showError(error instanceof Error ? error.message : 'Manpower plan editor could not be opened.'));
        return;
      }
      if (event.target.closest('[data-ppa-mis-clear]')) {
        clearMISWorkbook();
        return;
      }
      if (event.target.closest('[data-ppa-mis-apply]')) {
        applyMISDateRange();
        return;
      }
      if (event.target.closest('[data-ppa-mis-reset]')) {
        resetMISDateRange();
        return;
      }
      if (event.target.closest('[data-ppa-mis-export]')) {
        exportMISDateWiseMatrix();
        return;
      }
      if (event.target.closest('[data-ppa-mis-print]')) {
        printMISStatusReport();
        return;
      }
      const hoursEditButton = event.target.closest('[data-ppa-working-hours-edit]');
      if (hoursEditButton) {
        event.stopPropagation();
        const control = hoursEditButton.closest('[data-ppa-working-hours-control]');
        const hoursInput = control?.querySelector('[data-ppa-working-hours]');
        if (!hoursInput || hoursEditButton.disabled) return;
        if (hoursInput.disabled) {
          hoursInput.disabled = false;
          hoursEditButton.textContent = 'Save';
          hoursEditButton.setAttribute('aria-label', 'Save working hours');
          hoursInput.focus();
          return;
        }
        if (hoursInput.value === hoursInput.dataset.previous) {
          hoursInput.disabled = true;
          hoursEditButton.textContent = 'Edit';
          hoursEditButton.setAttribute('aria-label', 'Edit working hours');
          return;
        }
        hoursInput.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      if (event.target.closest('[data-ppa-sunday-stop]')) {
        event.stopPropagation();
        return;
      }
      // Handle line label click to show timeline
      const lineLabel = event.target.closest('.ppa-matrix-line-label');
      if (lineLabel) {
        const lineId = lineLabel.dataset.ppaLineId;
        const timelineSection = root.querySelector('.ppa-line-timeline-section');
        if (timelineSection && lineId) {
          timelineSection.dataset.selectedLineId = lineId;
          renderLineTimeline();
        }
        return;
      }

      const overviewButton = event.target.closest('[data-ppa-overview-view]');
      if (overviewButton) {
        setOverviewView(overviewButton.dataset.ppaOverviewView);
        if (state.overviewView === 'unallocated') renderUnallocatedLines();
        return;
      }
      const matrixViewButton = event.target.closest('[data-ppa-matrix-view]');
      if (matrixViewButton) {
        setMatrixDetailView(matrixViewButton.dataset.ppaMatrixView);
        renderPerformanceMatrix();
        return;
      }
      if (event.target.closest('[data-ppa-export-datewise]')) {
        exportDateWiseMatrix();
        return;
      }
      if (event.target.closest('[data-ppa-print-status]')) {
        printA3StatusReport();
        return;
      }
      const pushUnallocatedButton = event.target.closest('[data-ppa-unallocated-push]');
      if (pushUnallocatedButton) {
        const plannerContext = window.ProductionPlanVsAllocation?.getPlannerContext?.();
        const queueItems = window.LinePlanner?.buildUnallocatedQueueItems?.({
          ...plannerContext,
          selectedUnitFilter: state.selectedUnitFilter
        }) || [];
        const item = queueItems.find(queueItem =>
          String(queueItem.allocationId || '') === pushUnallocatedButton.dataset.ppaUnallocatedPush
        );
        if (!item) {
          showError('This unallocated entry is no longer available. Refresh the planner and try again.');
          return;
        }
        if (typeof window.LinePlanner?.openPushDialog !== 'function') {
          showError('The Push to Line dialog is unavailable. Reload the Line Plan and try again.');
          return;
        }
        window.LinePlanner.openPushDialog({
          kind: 'allocation',
          rowId: item.allocationId,
          item
        });
        return;
      }
      if (event.target.closest('[data-ppa-supply-back]')) {
        setOverviewView('matrix');
        return;
      }
      const resumeButton = event.target.closest('[data-ppa-open-resume]');
      if (resumeButton) {
        const resumeDialog = root.querySelector('[data-ppa-resume-dialog]');
        if (!resumeDialog?.open) {
          openResumeStyleModal(resumeButton.dataset.ppaOpenResume);
        }
        return;
      }
      const quickDecisionButton = event.target.closest('[data-ppa-quick-decision]');
      if (quickDecisionButton) {
        quickDecisionButton.disabled = true;
        completePpcAction(
          quickDecisionButton.dataset.ppaDecision,
          quickDecisionButton.dataset.ppaQuickDecision
        ).finally(() => {
          if (quickDecisionButton.isConnected) quickDecisionButton.disabled = false;
        });
        return;
      }
      const ppcActionButton = event.target.closest('[data-ppa-ppc-action]');
      if (ppcActionButton) {
        completePpcAction(ppcActionButton.dataset.ppaPpcAction);
        return;
      }
      if (event.target.closest('[data-ppa-resume-confirm]')) {
        completeResumeStyle();
        return;
      }
      if (event.target.closest('[data-ppa-resume-close]')) {
        const resumeDialog = root.querySelector('[data-ppa-resume-dialog]');
        if (resumeDialog?.open) resumeDialog.close();
        return;
      }
      if (event.target.closest('[data-ppa-ppc-close]')) {
        closePpcDecision();
        return;
      }
      const floorButton = event.target.closest('[data-ppa-floor-filter]');
      if (floorButton) {
        state.selectedFloorId = floorButton.dataset.ppaFloorFilter;
        state.matrixPage = 0;
        if (state.activeScreen === 'line-plan') renderOverview();
        else renderFloorCapacityOverview();
        return;
      }
      const pageStep = event.target.closest('[data-ppa-matrix-page-step]');
      if (pageStep) {
        state.matrixPage += Number(pageStep.dataset.ppaMatrixPageStep) || 0;
        renderPerformanceMatrix();
        return;
      }
      const monthStep = event.target.closest('[data-ppa-matrix-month-step]');
      if (monthStep) {
        matrixRange();
        const [year, month] = state.matrixMonth.split('-').map(Number);
        const nextMonth = new Date(year, month - 1 + Number(monthStep.dataset.ppaMatrixMonthStep), 1);
        changeMatrixMonth(`${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}`);
        return;
      }
      if (event.target.closest('[data-ppa-matrix-apply]')) {
        applyMatrixRange();
        return;
      }
      if (event.target.closest('[data-ppa-matrix-reset]')) {
        state.matrixRangeActive = false;
        renderPerformanceMatrix();
        return;
      }
      const matrixBooking = event.target.closest('[data-ppa-matrix-inspect]');
      if (matrixBooking) {
        state.matrixSelectedLineId = matrixBooking.dataset.ppaMatrixLine || '';
        state.matrixSelectedRowId = matrixBooking.dataset.ppaMatrixInspect || '';
        state.matrixDetailView = 'detail';
        renderPerformanceMatrix();
        return;
      }
      const selectLine = event.target.closest('[data-ppa-select-line]');
      if (selectLine) {
        if (event.target.closest('[data-lp-hold],[data-lp-unallocate-line]')) return;
        state.matrixSelectedLineId = selectLine.dataset.ppaSelectLine || '';
        state.matrixSelectedRowId = '';
        state.matrixDetailView = 'detail';
        renderPerformanceMatrix();
        return;
      }
      const inspectorClose = event.target.closest('[data-ppa-matrix-inspector-close]');
      if (inspectorClose) {
        const inspector = root.querySelector('[data-ppa-matrix-inspector]');
        if (inspector) inspector.hidden = true;
        return;
      }
      if (event.target.closest('[data-ppa-executive-pdf]')) {
        exportExecutiveReportPdf();
        return;
      }
      const openButton = event.target.closest('[data-ppa-open-lines]');
      if (openButton) {
        state.dialogStatus = openButton.dataset.ppaOpenLines;
        renderLineDialog();
        root.querySelector('[data-ppa-lines-dialog]').showModal();
        return;
      }
      const dialogTab = event.target.closest('[data-ppa-dialog-tab]');
      if (dialogTab) {
        state.dialogStatus = dialogTab.dataset.ppaDialogTab;
        renderLineDialog();
        return;
      }
      const exportButton = event.target.closest('[data-ppa-export]');
      if (exportButton) {
        exportLineDialog(exportButton.dataset.ppaExport);
        return;
      }
      if (event.target.closest('[data-ppa-close-lines]')) {
        root.querySelector('[data-ppa-lines-dialog]').close();
      }
    });
    const ppcDialog = root.querySelector('[data-ppa-ppc-dialog]');
    ppcDialog?.addEventListener('click', event => {
      if (event.target === ppcDialog) closePpcDecision();
    });
    ppcDialog?.addEventListener('close', () => {
      state.ppcDecisionAllocationId = '';
    });
    const resumeDialog = root.querySelector('[data-ppa-resume-dialog]');
    resumeDialog?.addEventListener('click', event => {
      if (event.target === resumeDialog) resumeDialog.close();
    });
    resumeDialog?.addEventListener('close', () => {
      state.resumeHoldId = '';
    });
    root.querySelector('[data-ppa-lines-dialog]')?.addEventListener('click', event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
    root.querySelector('[data-ppa-matrix-search]')?.addEventListener('input', () => {
      state.matrixPage = 0;
      renderPerformanceMatrix();
    });
    root.querySelector('[data-ppa-mis-file]')?.addEventListener('change', event => {
      const file = event.currentTarget.files?.[0];
      if (file) importMISWorkbook(file);
    });
    root.querySelector('[data-ppa-mis-sheet]')?.addEventListener('change', event => {
      state.misSelectedSheet = event.currentTarget.value;
      renderMISReport();
    });
    root.querySelector('[data-ppa-mis-month]')?.addEventListener('change', resetMISDateRange);
    root.querySelector('[data-ppa-matrix-status]')?.addEventListener('change', event => {
      state.matrixStatus = event.currentTarget.value || 'all';
      state.matrixPage = 0;
      renderPerformanceMatrix();
    });
    root.querySelector('[data-ppa-matrix-page-size]')?.addEventListener('change', event => {
      const pageSize = event.currentTarget.value;
      state.matrixPageSize = pageSize === 'all' ? null : Number(pageSize);
      if (state.matrixPageSize !== null &&
          (!Number.isInteger(state.matrixPageSize) || state.matrixPageSize < 1)) {
        state.matrixPageSize = 25;
      }
      state.matrixPage = 0;
      renderPerformanceMatrix();
    });
    root.querySelector('[data-ppa-matrix-month-select]')?.addEventListener('change', event => {
      changeMatrixMonth(event.currentTarget.value);
    });
    root.querySelector('[data-ppa-floor-filter-select]')?.addEventListener('change', event => {
      state.selectedFloorId = event.currentTarget.value || 'all';
      state.matrixPage = 0;
      if (state.activeScreen === 'line-plan') renderOverview();
      else renderFloorCapacityOverview();
    });
    root.querySelectorAll('[data-ppa-tab]').forEach(button => {
      button.addEventListener('click', () => {
        if (button.dataset.ppaTab === 'lineplan') {
          showLinePlanTab().catch(error => showError(error instanceof Error ? error.message : 'Line Plan could not be loaded.'));
        } else {
          state.activeScreen = 'production-plan-vs-allocation';
          if (button.dataset.ppaTab === 'plans') {
            showPlansTab().catch(error => showError(error instanceof Error ? error.message : 'Production Plans could not be loaded.'));
          } else if (button.dataset.ppaTab === 'allocations') {
            setActiveTab('allocations');
            loadFactoryAllocationTab().catch(error => showError(error instanceof Error
              ? error.message
              : 'Factory Allocations could not be loaded.'));
          } else {
            setActiveTab(button.dataset.ppaTab);
          }
        }
      });
    });
    root.querySelectorAll('[data-ppa-tab]').forEach((button, index, buttons) => {
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const nextIndex = event.key === 'Home' ? 0
          : event.key === 'End' ? buttons.length - 1
            : (index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length;
        const nextTab = buttons[nextIndex].dataset.ppaTab;
        if (nextTab === 'lineplan') {
          showLinePlanTab().catch(error => showError(error instanceof Error ? error.message : 'Line Plan could not be loaded.'));
        } else {
          state.activeScreen = 'production-plan-vs-allocation';
          setActiveTab(nextTab, true);
        }
      });
    });
    root.querySelectorAll('[data-ppa-close]').forEach(button => {
      button.addEventListener('click', () => root.querySelector('[data-ppa-dialog]').close());
    });
    root.querySelector('[data-ppa-plan-form]')?.addEventListener('submit', savePlan);
  }

  async function loadFactoryAllocationTab() {
    const root = getRoot();
    const container = root?.querySelector('#factory-allocation-content');
    if (!container) throw new Error('Factory Allocation screen container is unavailable.');
    if (typeof window.loadFactoryAllocationContent !== 'function') {
      throw new Error('Factory Allocation screen loader is unavailable. Refresh the application and retry.');
    }

    const wasLoaded = container.dataset.factoryAllocationLoaded === 'true';
    const initialLoad = window.loadFactoryAllocationContent();
    if (initialLoad && typeof initialLoad.then === 'function') {
      await initialLoad;
      return;
    }
    if (!wasLoaded) {
      throw new Error('Factory Allocation screen could not be initialized.');
    }
    if (typeof window.loadFactoryAllocations !== 'function' ||
        typeof window.renderAllocationGrid !== 'function' ||
        typeof window.updateFooterMetrics !== 'function') {
      throw new Error('Factory Allocation data services are unavailable. Refresh the application and retry.');
    }
    const loaded = await window.loadFactoryAllocations();
    if (loaded === false) throw new Error('Factory Allocations could not be loaded.');
    window.renderAllocationGrid();
    window.updateFooterMetrics();
  }

  async function showFactoryAllocationsTab(styleTab = 'fresh', allocationId = '', actionType = '') {
    await ensureReady();
    setActiveTab('allocations');
    await loadFactoryAllocationTab();
    const root = getRoot();
    const allocationStyleTab = styleTab === 'unplanned' ? 'fresh' : styleTab;
    const styleTabButton = root?.querySelector(`#factory-allocation-content [data-style-allocation-tab="${allocationStyleTab}"]`);
    if (!styleTabButton) throw new Error('Factory Allocation view is unavailable. Refresh the application and retry.');
    styleTabButton.click();
    if (actionType === 'add-manpower') {
      const action = root.querySelector('#factory-allocation-content [data-add-manpower-plan]');
      if (!action) throw new Error('Add Manpower Plan is unavailable for the current allocations.');
      action.click();
    } else if (actionType === 'allocate' && allocationId) {
      if (typeof window.openFactoryAllocationModal !== 'function') {
        throw new Error('Factory allocation modal is unavailable. Refresh the application and retry.');
      }
      await window.openFactoryAllocationModal(allocationId);
      const startDate = document.getElementById('modalStartDate');
      const plannedPcd = document.getElementById('modalPlannedPcd');
      if (!startDate || !plannedPcd || typeof window.syncModalPlannedPcd !== 'function') {
        throw new Error('Allocation date fields are unavailable. Refresh the application and retry.');
      }
      window.syncModalPlannedPcd();
    } else if (allocationId) {
      const actionAttribute = actionType === 'manpower-detail' ? 'viewManpowerDetail' : 'editManpowerPlan';
      const action = [...root.querySelectorAll(`#factory-allocation-content [data-${actionType === 'manpower-detail' ? 'view-manpower-detail' : 'edit-manpower-plan'}]`)]
        .find(button => button.dataset[actionAttribute] === String(allocationId));
      if (!action) throw new Error('The requested allocation action is unavailable for this style.');
      action.click();
    }
  }

  async function loadData(forceReload = false) {
    if (state.loadPromise) {
      await state.loadPromise;
      if (!forceReload) return;
    }
    const loadPromise = (async () => {
      await state.ready;
      const companyId = window.tenantContext?.getCompanyId?.();
      if (!companyId) {
        showError('Company information is unavailable. Please sign in again.');
        return;
      }
      if (!window.ppcDashboardApi?.load) {
        showError('Allocation data service is unavailable. Refresh the application and retry.');
        return;
      }
      state.loading = true;
      try {
        const data = await window.ppcDashboardApi.load();
        const planWarning = (data.warnings || []).find(warning => warning.includes('production_plans'));
        if (planWarning) throw new Error(planWarning);
        if (!Array.isArray(data.factory_allocations) || !Array.isArray(data.style_orders)
          || !Array.isArray(data.production_plans)) {
          throw new Error('Allocation or production plan data is unavailable.');
        }
        state.data = data;
        state.rows = normalizeRows(data);
        state.lineInventory = buildLineInventory(data, state.rows);
        render();
        const warnings = (data.warnings || []).filter(warning =>
          warning.includes('factory_capacity_master') ||
          warning.includes('units') ||
          warning.includes('factory_manpower_plans') ||
          warning.includes('manpower_designations') ||
          warning.includes('factory_allocation_midrun_holds') ||
          warning.includes('factory_allocation_events')
        );
        setWarning(warnings);
        if (getRoot()?.querySelector('[data-ppa-tab="plans"]')?.classList.contains('active')) {
          await showPlansTab();
        } else if (getRoot()?.querySelector('[data-ppa-tab="allocations"]')?.classList.contains('active')) {
          setActiveTab('allocations');
          await loadFactoryAllocationTab().catch(error => showError(error instanceof Error
            ? error.message
            : 'Factory Allocations could not be loaded.'));
        } else if (getRoot()?.querySelector('[data-ppa-tab="lineplan"]')?.classList.contains('active')) {
          state.activeScreen = 'line-plan';
          await initializeLinePlan();
          await state.linePlanReady;
          if (state.linePlanMarkupError) throw state.linePlanMarkupError;
          render();
        }
      } catch (error) {
        state.data = null;
        state.rows = [];
        state.lineInventory = [];
        setWarning([]);
        showError(error instanceof Error ? error.message : 'Production allocations could not be loaded.');
        render();
      } finally {
        state.loading = false;
      }
    })();
    state.loadPromise = loadPromise;
    try {
      await loadPromise;
    } finally {
      if (state.loadPromise === loadPromise) state.loadPromise = null;
    }
  }

  async function load() {
    state.activeScreen = 'production-plan-vs-allocation';
    await loadData();
  }

  async function showLinePlanTab({ resetUnitFilter = false } = {}) {
    await ensureReady();
    state.activeScreen = 'line-plan';
    if (resetUnitFilter) {
      state.selectedUnitFilter = 'all';
      state.selectedFloorId = 'all';
    }
    setActiveTab('lineplan');
    await initializeLinePlan();
    await state.linePlanReady;
    if (state.linePlanMarkupError) throw state.linePlanMarkupError;
    await loadData();
  }

  async function loadLinePlan(options) {
    return showLinePlanTab(options);
  }

  async function initialize() {
    const root = document.getElementById(rootId);
    if (!root || root.dataset.ppaInitialized === 'true') return;
    root.dataset.ppaInitialized = 'true';
    state.ready = (async () => {
      const response = await fetch('screens/production-plan-vs-allocation.html', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Could not load the Production Plan Vs Allocation screen (${response.status}).`);
      root.innerHTML = await response.text();
      placeProductionPlanHeader(root);
      bindEvents(root);
    })();
    try {
      await state.ready;
    } catch (error) {
      state.markupError = error;
      root.textContent = error instanceof Error ? error.message : 'Production Plan Vs Allocation screen could not be loaded.';
    }
  }

  async function initializeLinePlan() {
    const root = document.getElementById('ppa-line-plan-host') ||
      document.getElementById('line-plan-section');
    if (!root || root.dataset.linePlanInitialized === 'true') return;
    root.dataset.linePlanInitialized = 'true';
    state.linePlanReady = (async () => {
      const response = await fetch('screens/line-plan.html', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Could not load the Line Plan screen (${response.status}).`);
      root.innerHTML = await response.text();
      const previousScreen = state.activeScreen;
      state.activeScreen = 'line-plan';
      bindEvents(root);
      state.activeScreen = previousScreen;
    })();
    try {
      await state.linePlanReady;
    } catch (error) {
      state.linePlanMarkupError = error;
      root.textContent = error instanceof Error ? error.message : 'Line Plan screen could not be loaded.';
    }
  }

  async function ensureReady() {
    state.activeScreen = 'production-plan-vs-allocation';
    await initialize();
    await state.ready;
    if (state.markupError) throw state.markupError;
  }

  function placeProductionPlanHeader(root) {
    const header = root.querySelector('.ppa-header');
    const brand = header?.querySelector('.three-t-brand');
    const title = brand?.querySelector(':scope > div');
    const globalHeader = document.querySelector('.top-bar .header-left');
    const companyBrand = globalHeader?.querySelector('.company-brand');
    if (!title || !globalHeader || !companyBrand) return;

    title.classList.add('three-t-global-title', 'ppa-global-title');
    companyBrand.insertAdjacentElement('afterend', title);
    brand.remove();

    const updateVisibility = () => {
      title.hidden = getComputedStyle(root).display === 'none';
    };
    updateVisibility();
    ppaHeaderTitleObserver?.disconnect();
    ppaHeaderTitleObserver = new MutationObserver(updateVisibility);
    ppaHeaderTitleObserver.observe(root, { attributes: true, attributeFilter: ['style'] });
  }

  function addNavigationItem() {
    const navList = document.querySelector('.nav-items');
    if (!navList) return;
    if (!navList.querySelector(`[data-section="${sectionId}"]`)) {
      const item = document.createElement('li');
      item.className = 'nav-item';
      item.dataset.section = sectionId;
      item.innerHTML = '<i class="fas fa-industry" aria-hidden="true"></i><span>Production Plan Vs Allocation</span>';
      const capacityItem = navList.querySelector('[data-section="three-t-plan-dashboard"]');
      const ppcItem = navList.querySelector('[data-section="ppc-dashboard"]');
      const trackerItem = navList.querySelector('[data-section="ta-tracking"]');
      const reference = capacityItem || trackerItem || ppcItem;
      if (reference?.nextSibling) navList.insertBefore(item, reference.nextSibling);
      else navList.append(item);
    }
  }

  window.ProductionPlanVsAllocation = {
    load,
    loadLinePlan,
    focusPlanDate,
    ensureReady,
    getPlannerContext: () => ({
      data: state.data,
      rows: state.rows.filter(isLinePlanApprovedRow),
      lineInventory: state.lineInventory,
      approvedAllocationIds: approvedPlanAllocationIds(state.data),
      visibleLines: visibleLines(),
      matrixDaysISO: state.matrixDaysISO || [],
      matrixMonth: state.matrixMonth,
      canEdit: canCreatePlan() || canEditPlan()
    }),
    getTvPlannerContext,
    isBookingActiveOn: (booking, dateISO) => {
      const date = parsePlanDate(dateISO);
      return Boolean(date) && bookingActiveOn(booking, date);
    },
    selectPlannerUnit,
    refreshPlanner: async () => {
      try {
        await loadData(true);
        if (!state.data) return false;
        if ((state.data.warnings || []).some(warning => warning.includes('factory_manpower_plans'))) {
          return false;
        }
        renderOverview();
        return true;
      } catch (error) {
        showError(error instanceof Error ? error.message : 'Planner refresh failed.');
        return false;
      }
    },
    showPlansTab,
    showFactoryAllocationsTab,
    showOverviewTab: () => {
      state.activeScreen = 'production-plan-vs-allocation';
      setActiveTab('allocations');
      loadFactoryAllocationTab().catch(error => showError(error instanceof Error
        ? error.message
        : 'Factory Allocations could not be loaded.'));
    }
  };
  window.openPpcDecisionModal = openPpcDecision;
  window.openResumeStyleModal = openResumeStyleModal;
  addNavigationItem();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();
