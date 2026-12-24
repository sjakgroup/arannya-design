(function() {
  const sectionId = 'sewing-floor-tv-command';
  const rootId = `${sectionId}-section`;
  const visibleHours = 8;
  const allHours = 12;
  const coinBatchSize = 10;
  const reportCompletedHoursDefault = 11;
  const state = {
    initialized: false,
    loading: false,
    autoFeed: false,
    autoFeedBusy: false,
    autoFeedStartPending: true,
    autoFeedTimer: null,
    refreshTimer: null,
    clockTimer: null,
    slideTimer: null,
    liveRefreshTimer: null,
    liveSubscription: null,
    liveSubscriptionKey: '',
    liveRetryNeeded: false,
    liveChangedTables: new Set(),
    plannerRefreshNeeded: false,
    feedCursor: 0,
    slideIndex: 0,
    autoSlide: true,
    tvMode: false,
    fullscreenFallback: false,
    date: '',
    selectedDate: '',
    units: [],
    unitsCompanyId: '',
    unitsLoaded: false,
    selectedUnitId: '',
    reloadRequested: false,
    dbLines: [],
    lines: [],
    liveFeedRecords: null,
    liveFeedCompanyId: '',
    lastCoinCounts: new Map()
  };

  function getRoot() {
    return document.getElementById(rootId);
  }

  function localDateISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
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

  function number(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function nonNegativeNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }

  function formatNumber(value, digits = 0) {
    return Number.isFinite(Number(value))
      ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(Number(value))
      : '—';
  }

  function round(value, digits = 1) {
    const multiplier = 10 ** digits;
    return Math.round((number(value) + Number.EPSILON) * multiplier) / multiplier;
  }

  function showMessage(message, type = 'error') {
    const alert = getRoot()?.querySelector('[data-tv-alert]');
    if (!alert) return;
    alert.textContent = message || '';
    alert.classList.toggle('is-success', type === 'success');
    alert.hidden = !message;
  }

  function tenantScope() {
    if (typeof window.tenantContext?.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    if (typeof window.tenantContext?.getSelectedUnitId !== 'function') {
      throw new Error('Manufacturing unit selection is unavailable. Refresh the application and retry.');
    }
    return {
      companyId: window.tenantContext.getCompanyId(),
      unitId: window.tenantContext.getSelectedUnitId()
    };
  }

  function canFeedLine(line) {
    if (!line || line.unbooked || line.metrics.activeHour === null || !line.manpower.complete) return false;
    if (line.externalFeed && (!line.allocationId || !line.floorId)) return false;
    return line.actual?.actual_manpower === null ||
      line.actual?.actual_manpower === undefined ||
      number(line.actual.actual_manpower) === line.manpower.total;
  }

  async function ensureUnitSelection(root) {
    if (typeof window.tenantContext?.getCompanyId !== 'function') {
      throw new Error('Company information is unavailable. Please sign in again.');
    }
    const companyId = window.tenantContext.getCompanyId();
    if (!window.lineWipReportApi?.listUnits) {
      throw new Error('Manufacturing unit data service is unavailable. Refresh the application and retry.');
    }
    if (!state.unitsLoaded || state.unitsCompanyId !== companyId) {
      if (state.unitsLoaded && state.unitsCompanyId !== companyId) {
        state.liveFeedRecords = null;
        state.liveFeedCompanyId = '';
        state.dbLines = [];
        state.lines = [];
      }
      state.units = await window.lineWipReportApi.listUnits();
      state.unitsCompanyId = companyId;
      state.unitsLoaded = true;
    }
    const select = root.querySelector('[data-tv-unit]');
    const selectedFromTenant = window.tenantContext.getSelectedUnitIdOrNull?.() || '';
    let selectedUnit = state.units.find(unit => String(unit.id) === String(selectedFromTenant));
    if (!selectedUnit && state.units.length) {
      selectedUnit = state.units[0];
      window.tenantContext.setSelectedUnitId(String(selectedUnit.id));
    } else if (!selectedUnit) {
      window.tenantContext.setSelectedUnitId(null);
    }
    state.selectedUnitId = selectedUnit ? String(selectedUnit.id) : '';
    if (select) {
      const options = state.units.length
        ? state.units.map(unit => new Option(unit.unit_name || unit.name || 'Unnamed unit', String(unit.id)))
        : [new Option('No active manufacturing units', '')];
      select.replaceChildren(...options);
      select.value = state.selectedUnitId;
      select.disabled = !state.units.length;
    }
    if (!selectedUnit) {
      toggleAutoFeedOff();
      renderNoUnits(root);
      return '';
    }
    return state.selectedUnitId;
  }

  function renderNoUnits(root) {
    state.dbLines = [];
    state.lines = [];
    renderError('No active manufacturing units are available for this company.');
    const syncBadge = root.querySelector('[data-tv-sync-badge]');
    if (syncBadge) {
      syncBadge.classList.add('is-error');
      syncBadge.innerHTML = '<i aria-hidden="true"></i> NO ACTIVE UNIT';
    }
    const shift = root.querySelector('[data-tv-shift-status]');
    if (shift) shift.textContent = 'No active manufacturing units';
    const date = root.querySelector('[data-tv-date]');
    if (date) date.textContent = '';
  }

  function planSummary(plan) {
    let summary = plan?.plan_summary;
    if (typeof summary === 'string') {
      try {
        summary = JSON.parse(summary);
      } catch (error) {
        throw new Error(`Saved production plan summary is invalid: ${error.message}`);
      }
    }
    return summary && typeof summary === 'object' && !Array.isArray(summary) ? summary : {};
  }

  function validCount(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  }

  function feedUnit(record) {
    const value = feedValue(record, 'unitId', 'unit_id', 'unit');
    if (value === null || value === undefined || typeof value === 'object') return null;
    const unitValue = String(value).trim().toLowerCase();
    return state.units.find(unit =>
      String(unit.id).toLowerCase() === unitValue ||
      String(unit.unit_name || unit.name || '').trim().toLowerCase() === unitValue
    ) || null;
  }

  function feedLineNumber(record) {
    const value = feedValue(record, 'lineNo', 'line', 'line_number');
    const match = String(value ?? '').match(/\d+/);
    const lineNumber = match ? Number(match[0]) : NaN;
    return Number.isSafeInteger(lineNumber) && lineNumber > 0 ? lineNumber : null;
  }

  function feedHourlyValues(value) {
    if (!Array.isArray(value) || value.length > allHours) return null;
    const values = value.map(validCount);
    if (values.some(item => item === null)) return null;
    return Array.from({ length: allHours }, (_, index) => values[index] || 0);
  }

  function feedLineMatch(record, unitId, lineNumber, baseLines) {
    const allocationId = String(feedValue(
      record, 'allocationId', 'factoryAllocationId', 'factory_allocation_id'
    ) ?? '').trim();
    const style = String(feedValue(record, 'styleCode', 'style') ?? '').trim().toLowerCase();
    const candidates = baseLines.filter(line =>
      String(line.unitId) === String(unitId) && line.lineNumber === lineNumber
    );
    if (allocationId) {
      const floorId = String(feedValue(record, 'floorId', 'floor_id') ?? '').trim();
      return candidates.find(line =>
        String(line.allocationId) === allocationId &&
        (!floorId || String(line.floorId) === floorId)
      ) || null;
    }
    if (!style) {
      return candidates.length === 1 && candidates[0].unbooked ? candidates[0] : null;
    }
    const exact = candidates.find(line =>
      String(line.style || '').trim().toLowerCase() === style
    );
    return exact || (candidates.length === 1 && candidates[0].unbooked ? candidates[0] : null);
  }

  function feedLineToRemove(record, unitId, lineNumber, baseLines, matchedLine) {
    if (matchedLine) return matchedLine;
    if (feedValue(record, 'styleCode', 'style')) return null;
    const candidates = baseLines.filter(line =>
      String(line.unitId) === String(unitId) && line.lineNumber === lineNumber
    );
    return candidates.length === 1 ? candidates[0] : null;
  }

  function roleCountsFor(booking, date) {
    const summary = planSummary(booking?.row?.plan || booking?.plan);
    const base = summary.baseRoleCounts || {};
    const dated = summary.dayRolesByDate?.[date] || {};
    const readRole = (keys, bookingKeys) => {
      for (const source of [dated, base]) {
        for (const key of keys) {
          const value = validCount(source?.[key]);
          if (value !== null) return value;
        }
      }
      for (const key of bookingKeys) {
        const value = validCount(booking?.[key]);
        if (value !== null) return value;
      }
      return null;
    };
    const roles = {
      tailor: readRole(['tailors', 'tailor'], ['tailors']),
      helper: readRole(['helpers', 'helper'], ['helpers']),
      checker: readRole(['checkers', 'checker'], ['checkers']),
      press: readRole(['press', 'pressmen', 'pressman'], ['pressmen', 'press'])
    };
    return {
      roles,
      complete: Object.values(roles).every(value => value !== null),
      total: Object.values(roles).reduce((sum, value) => sum + (value || 0), 0)
    };
  }

  function startDateOf(booking) {
    const value = booking?.start instanceof Date
      ? booking.start.toISOString().slice(0, 10)
      : String(booking?.row?.startDate || '').slice(0, 10);
    return value;
  }

  function bookingIsActiveToday(booking, date, approvedIds) {
    const row = booking?.row;
    if (!row || !approvedIds.has(String(row.id))) return false;
    const planner = window.ProductionPlanVsAllocation;
    if (typeof planner?.isBookingActiveOn === 'function' &&
        booking.start instanceof Date && booking.end instanceof Date) {
      try {
        return planner.isBookingActiveOn(booking, date) === true;
      } catch (error) {
        // Fall back to the coarse start/end range check below.
      }
    }
    const start = startDateOf(booking);
    if (start && start > date) return false;
    const end = booking.end instanceof Date
      ? booking.end.toISOString().slice(0, 10)
      : '';
    return !end || end >= date;
  }

  function activeHour(hourlyOutput) {
    const firstUnfilled = hourlyOutput.slice(0, visibleHours).findIndex(value => value === 0);
    return firstUnfilled < 0 ? visibleHours : firstUnfilled;
  }

  function calculateLine(line) {
    const hourlySum = line.hourlyOutput.reduce((sum, value) => sum + value, 0);
    const output = line.reportedTodayOutput ?? hourlySum;
    const productionHours = line.hourlyOutput.reduce((lastHour, value, index) =>
      value > 0 ? index + 1 : lastHour, 0);
    const completedHours = Math.min(productionHours, reportCompletedHoursDefault);
    const hourlyTargets = Array.isArray(line.hourlyTargets) && line.hourlyTargets.length === allHours
      ? line.hourlyTargets
      : null;
    const targetNow = hourlyTargets
      ? hourlyTargets.slice(0, completedHours).reduce((sum, value) => sum + number(value), 0)
      : Math.round(line.hourlyTarget * completedHours);
    const actMp = line.manpower.total;
    const availableMinutes = Math.round(actMp * completedHours * 60);
    const produceMinutes = Math.round(output * line.smv);
    const variance = output - targetNow;
    const achievement = targetNow > 0 ? Math.round(output / targetNow * 1000) / 10 : 0;
    const profitLoss = produceMinutes - availableMinutes;
    const currentHour = productionHours < visibleHours ? productionHours + 1 : null;
    const hourlyMetrics = line.hourlyOutput.slice(0, visibleHours).map((actual, index) => {
      const elapsed = index < completedHours;
      const active = index + 1 === currentHour;
      const target = hourlyTargets ? number(hourlyTargets[index]) : line.hourlyTarget;
      const hourlyVariance = actual - target;
      // Hourly P/L compares output against the scheduled hourly plan target:
      // (actual pcs - hourly target pcs) * SMV minutes. It is NOT compared
      // against raw factory manpower minutes.
      const hourlyProfitLoss = elapsed || active
        ? Math.round(hourlyVariance * line.smv)
        : null;
      return {
        target,
        actual,
        variance: hourlyVariance,
        produceMinutes: actual * line.smv,
        availableMinutes: elapsed || active ? actMp * 60 : 0,
        profitLoss: hourlyProfitLoss,
        elapsed,
        active
      };
    });
    const hasHourlyLoss = hourlyMetrics.some(hour => (hour.elapsed || hour.active) && hour.profitLoss < 0);
    const hasHourlyBehindTarget = hourlyMetrics.some(hour => (hour.elapsed || hour.active) && hour.variance < 0);
    const zone = line.unbooked
      ? 'inactive'
      : profitLoss < 0 || variance < 0 || achievement < 85 || hasHourlyLoss || hasHourlyBehindTarget
        ? 'red'
        : achievement < 100
          ? 'yellow'
          : 'green';
    return {
      output,
      completedHours,
      activeHour: currentHour,
      targetNow,
      variance,
      achievement,
      availableMinutes,
      produceMinutes,
      profitLoss,
      smvEfficiency: availableMinutes > 0 ? produceMinutes / availableMinutes * 100 : 0,
      hourlyMetrics,
      coins: line.coinOverride ?? Math.floor(output / coinBatchSize),
      zone
    };
  }

  function normalizeLine(line, booking, actual, cumulativeRows, date) {
    const row = booking.row;
    const hourly = Array.from({ length: allHours }, (_, index) =>
      Math.max(0, Math.floor(number(actual?.hourly_output?.[index])))
    );
    const manpower = roleCountsFor(booking, date);
    const resolvedManpower = window.dailyProductionActualsApi?.resolveActualManpower?.(
      actual?.actual_manpower,
      manpower.total
    );
    if (resolvedManpower) {
      manpower.total = resolvedManpower.value;
      manpower.actualManpowerWasOutlier = resolvedManpower.wasOutlier;
      manpower.totalKnown = actual?.actual_manpower !== null &&
        actual?.actual_manpower !== undefined || manpower.complete;
    } else {
      manpower.totalKnown = manpower.complete;
    }
    const allocation = row.allocation || {};
    const plan = row.plan || {};
    const smv = Math.max(0, number(row.smv ?? row.sam));
    const summary = planSummary(plan);
    const datedSchedule = Array.isArray(summary.dailySchedule)
      ? summary.dailySchedule.find(day => String(day?.d || '').slice(0, 10) === date)
      : null;
    const shiftHours = number(
      datedSchedule?.h ?? datedSchedule?.workingHoursPerDay ??
      allocation.working_hours_per_day ?? plan.working_hours_per_day ??
      summary.workingHoursPerDay ?? booking.workingHours,
      8
    );
    const fallbackHourlyTarget = number(booking.targetHourlyOutput) > 0
      ? number(booking.targetHourlyOutput)
      : number(booking.tailors) > 0 && smv > 0 && number(booking.targetEfficiency) > 0
        ? number(booking.tailors) * 60 * number(booking.targetEfficiency) / 100 / smv
        : 0;
    // Match the MIS report: the day's target comes from the line-plan daily
    // schedule (dailySchedule[].s) and is distributed evenly across the planned
    // hours, with the remainder added to the first hours.
    const scheduleWorking = !datedSchedule || Number(datedSchedule.w ?? 1) !== 0;
    const scheduledOutput = datedSchedule && datedSchedule.s !== null && datedSchedule.s !== undefined
      ? number(datedSchedule.s)
      : null;
    const plannedHours = Math.max(1, Math.min(allHours, Math.floor(number(shiftHours, 8) || 8)));
    const bookingDayOutput = number(booking.dailyOutput);
    const dayTarget = !scheduleWorking ? 0
      : scheduledOutput !== null ? Math.max(0, Math.round(scheduledOutput))
      : bookingDayOutput > 0 ? Math.round(bookingDayOutput)
      : fallbackHourlyTarget * plannedHours;
    const dayBaseTarget = Math.floor(dayTarget / plannedHours);
    const dayRemainder = dayTarget - dayBaseTarget * plannedHours;
    const hourlyTargets = Array.from({ length: allHours }, (_, index) =>
      index < plannedHours ? dayBaseTarget + (index < dayRemainder ? 1 : 0) : 0
    );
    const hourlyTarget = scheduledOutput !== null && plannedHours > 0
      ? round(dayTarget / plannedHours, 1)
      : round(fallbackHourlyTarget, 1);
    const allocationRows = cumulativeRows.filter(item =>
      String(item.unit_id) === String(row.unitId) &&
      String(item.factory_allocation_id) === String(row.id)
    );
    const builtToDate = allocationRows.reduce((total, item) =>
      total + Math.max(0, number(item.actual_output)), 0
    );
    const allocationQty = Math.max(0, number(row.orderQty));
    const orderProgress = allocationQty > 0
      ? Math.min(100, builtToDate / allocationQty * 100)
      : 0;
    return {
      key: [row.unitId, line.floorId, line.lineNumber, row.id].join('|'),
      unitId: String(row.unitId),
      floorId: String(line.floorId),
      lineNumber: Number(line.lineNumber),
      allocationId: String(row.id),
      style: String(row.style || ''),
      styleDescription: String(allocation.product_category || allocation.description || plan.style_name || ''),
      buyer: String(row.buyer || ''),
      color: String(row.color || ''),
      supervisor: String(allocation.supervisor_name || allocation.supervisor || plan.supervisor_name || ''),
      orderQty: allocationQty,
      builtToDate,
      orderProgress,
      smv,
      shiftHours,
      hourlyTarget,
      dayTarget,
      hourlyTargets,
      actual,
      hourlyOutput: hourly,
      wipPcs: null,
      coinOverride: null,
      reportedTodayOutput: validCount(actual?.actual_output),
      externalFeed: false,
      feedDataIncomplete: [],
      manpower,
      rank: 'middle'
    };
  }

  function normalizeConfiguredLine(line) {
    return {
      key: `configured|${line.factoryId}|${line.floorId}|${line.lineNumber}`,
      unitId: String(line.factoryId),
      floorId: String(line.floorId),
      floorName: String(line.floorName || ''),
      lineNumber: Number(line.lineNumber),
      allocationId: '',
      style: '',
      styleDescription: 'No active booking',
      buyer: '',
      color: '',
      supervisor: '',
      orderQty: 0,
      builtToDate: 0,
      orderProgress: 0,
      smv: 0,
      shiftHours: 0,
      hourlyTarget: 0,
      actual: null,
      hourlyOutput: Array(allHours).fill(0),
      wipPcs: null,
      coinOverride: null,
      reportedTodayOutput: null,
      externalFeed: false,
      feedDataIncomplete: [],
      manpower: {
        roles: { tailor: null, helper: null, checker: null, press: null },
        complete: false,
        totalKnown: false,
        total: 0
      },
      unbooked: true,
      rank: 'fallback'
    };
  }

  function orderIsComplete(line) {
    return line.orderQty > 0 && line.builtToDate >= line.orderQty;
  }

  function feedValue(record, ...keys) {
    for (const key of keys) {
      if (record[key] !== null && record[key] !== undefined && record[key] !== '') return record[key];
    }
    return null;
  }

  function feedFieldPresent(record, ...keys) {
    return keys.some(key =>
      Object.prototype.hasOwnProperty.call(record, key) &&
      record[key] !== null && record[key] !== undefined && record[key] !== ''
    );
  }

  function feedText(value, fallback = '') {
    return typeof value === 'string' || typeof value === 'number'
      ? String(value).trim()
      : fallback;
  }

  function normalizeFeedRecord(record, unit, lineNumber, existing) {
    const manpowerSource = record.manpower && typeof record.manpower === 'object'
      ? record.manpower
      : {};
    const roleAliases = {
      tailor: ['tailor', 'tailors'],
      helper: ['helper', 'helpers'],
      checker: ['checker', 'checkers'],
      press: ['pressman', 'pressmen', 'press']
    };
    const roles = {};
    Object.keys(roleAliases).forEach(role => {
      const value = feedValue(manpowerSource, ...roleAliases[role]);
      roles[role] = value === null
        ? existing?.manpower?.roles?.[role] ?? null
        : validCount(value);
    });
    const manpower = {
      roles,
      complete: Object.values(roles).every(value => value !== null),
      total: Object.values(roles).reduce((sum, value) => sum + (value || 0), 0)
    };

    const smvValue = nonNegativeNumber(feedValue(record, 'smv'));
    const orderValue = validCount(feedValue(record, 'orderQty', 'order_qty'));
    const cumulativeValue = validCount(feedValue(record, 'cumProduced', 'cum_produced'));
    const todayValue = validCount(feedValue(
      record, 'todayOutput', 'today_output', 'actualOutput', 'actual_output'
    ));
    const orderQty = orderValue ?? existing?.orderQty ?? 0;
    const builtToDate = Math.max(
      cumulativeValue ?? todayValue ?? existing?.builtToDate ?? 0,
      existing?.builtToDate || 0
    );
    const rawHourlyTarget = feedValue(record, 'hourlyTarget', 'hrTarget', 'hr_target');
    const parsedHourlyTarget = nonNegativeNumber(rawHourlyTarget);
    const hourlyTarget = parsedHourlyTarget ?? existing?.hourlyTarget ?? 0;
    const shiftHours = nonNegativeNumber(feedValue(record, 'shiftHours', 'shift_hours')) ??
      existing?.shiftHours ?? 0;

    const rawHourly = feedValue(record, 'hourlyActual', 'hourly_actual', 'hourlyOutput', 'hourly_output');
    let hourlyOutput = rawHourly && Array.isArray(rawHourly)
      ? feedHourlyValues(rawHourly)
      : existing ? existing.hourlyOutput.slice() : Array(allHours).fill(0);
    const feedPcsValue = validCount(feedValue(record, 'feedPcs', 'feed_pcs')) ??
      (!Array.isArray(rawHourly) ? validCount(rawHourly) : null);
    const feedDataIncomplete = [];
    const savedManpower = validCount(feedValue(record, 'actualManpower', 'actual_manpower'));
    if (feedFieldPresent(record, 'smv') && smvValue === null) feedDataIncomplete.push('invalid SMV');
    if (feedFieldPresent(record, 'orderQty', 'order_qty') && orderValue === null) {
      feedDataIncomplete.push('invalid order quantity');
    }
    if (feedFieldPresent(record, 'cumProduced', 'cum_produced') && cumulativeValue === null) {
      feedDataIncomplete.push('invalid cumulative output');
    }
    if (feedFieldPresent(record, 'todayOutput', 'today_output') && todayValue === null) {
      feedDataIncomplete.push('invalid todayOutput');
    }
    if (feedFieldPresent(record, 'actualManpower', 'actual_manpower') && savedManpower === null) {
      feedDataIncomplete.push('invalid actual manpower');
    }
    if (feedFieldPresent(record, 'hourlyTarget', 'hrTarget', 'hr_target') && parsedHourlyTarget === null) {
      feedDataIncomplete.push('invalid hourly target');
    }
    if (rawHourly && Array.isArray(rawHourly) && !hourlyOutput) {
      feedDataIncomplete.push('invalid hourlyActual values');
      hourlyOutput = existing ? existing.hourlyOutput.slice() : Array(allHours).fill(0);
    }
    if (feedFieldPresent(record, 'feedPcs', 'feed_pcs') && feedPcsValue === null) {
      feedDataIncomplete.push('invalid feedPcs snapshot');
    }
    if (rawHourly !== null && !Array.isArray(rawHourly) && validCount(rawHourly) === null) {
      feedDataIncomplete.push('invalid hourlyActual snapshot');
    }
    if (feedPcsValue !== null && !Array.isArray(rawHourly)) {
      let activeIndex = validCount(feedValue(record, 'activeHour', 'active_hour'));
      if (activeIndex === null || activeIndex < 1 || activeIndex > visibleHours) {
        activeIndex = existing?.metrics?.activeHour ?? null;
      }
      const index = activeIndex === null
        ? (() => {
          const firstEmpty = hourlyOutput.slice(0, visibleHours).findIndex(value => value === 0);
          return firstEmpty < 0 ? visibleHours - 1 : firstEmpty;
        })()
        : activeIndex - 1;
      hourlyOutput[index] = feedPcsValue;
    }
    if (!existing && !Array.isArray(rawHourly)) {
      feedDataIncomplete.push('hourly breakdown unavailable');
    }
    const style = feedText(feedValue(record, 'styleCode', 'style'), existing?.style || '');
    const productName = feedText(feedValue(record, 'productName', 'product_name'), existing?.styleDescription || '');
    const todayActual = todayValue ?? hourlyOutput.reduce((sum, value) => sum + value, 0);
    const priorTodayOutput = number(
      existing?.actual?.actual_output,
      existing?.hourlyOutput?.reduce((sum, value) => sum + value, 0) || 0
    );
    const updatedBuiltToDate = existing
      ? Math.max(0, existing.builtToDate - priorTodayOutput + todayActual)
      : todayActual;
    const manpowerTotal = savedManpower ??
      (manpower.complete ? manpower.total : existing?.manpower?.total ?? 0);
    const actual = {
      ...(existing?.actual || {}),
      actual_output: todayValue ?? hourlyOutput.reduce((sum, value) => sum + value, 0),
      actual_manpower: savedManpower ?? (manpower.complete ? manpower.total : existing?.actual?.actual_manpower ?? null),
      hourly_output: hourlyOutput
    };
    const reportedCoins = validCount(feedValue(record, 'coins'));
    if (feedFieldPresent(record, 'coins') && reportedCoins === null) {
      feedDataIncomplete.push('invalid coin count');
    }
    const rawWip = feedValue(record, 'wipPcs', 'wip_pcs', 'wip');
    const wip = validCount(rawWip);
    if (feedFieldPresent(record, 'wipPcs', 'wip_pcs', 'wip') && wip === null) {
      feedDataIncomplete.push('invalid WIP count');
    }
    const line = {
      ...(existing || {}),
      key: existing?.key || `feed|${unit.id}|${lineNumber}|${style || productName || 'unknown'}`,
      unitId: String(unit.id),
      floorId: existing?.floorId || String(feedValue(record, 'floorId', 'floor_id') ?? ''),
      floorName: existing?.floorName || '',
      lineNumber,
      allocationId: existing?.allocationId || String(feedValue(
        record, 'allocationId', 'factoryAllocationId', 'factory_allocation_id'
      ) ?? ''),
      style,
      styleDescription: productName,
      buyer: feedText(feedValue(record, 'buyer'), existing?.buyer || ''),
      color: feedText(feedValue(record, 'color'), existing?.color || ''),
      supervisor: feedText(feedValue(record, 'supervisor'), existing?.supervisor || ''),
      orderQty,
      builtToDate: cumulativeValue ?? updatedBuiltToDate,
      orderProgress: orderQty > 0 ? Math.min(100, builtToDate / orderQty * 100) : 0,
      smv: smvValue ?? existing?.smv ?? 0,
      shiftHours,
      hourlyTarget,
      actual,
      hourlyOutput,
      manpower: { ...manpower, total: manpowerTotal },
      wipPcs: wip ?? existing?.wipPcs ?? null,
      coinOverride: reportedCoins ?? existing?.coinOverride ?? null,
      reportedTodayOutput: todayValue ?? existing?.reportedTodayOutput ?? null,
      externalFeed: true,
      feedDataIncomplete,
      unbooked: false,
      rank: 'middle'
    };
    if (line.smv <= 0) feedDataIncomplete.push('SMV unavailable');
    if (line.hourlyTarget <= 0) feedDataIncomplete.push('hourly target unavailable');
    return line;
  }

  function composeLiveLines() {
    const unitId = state.selectedUnitId;
    const companyId = window.tenantContext?.getCompanyId?.();
    if (!companyId || String(companyId) !== String(state.unitsCompanyId)) return [];
    const baseLines = state.dbLines.filter(line => String(line.unitId) === String(unitId));
    if (!state.liveFeedRecords || state.liveFeedCompanyId !== String(state.unitsCompanyId)) {
      return baseLines;
    }
    const replacedKeys = new Set();
    const feedLines = new Map();
    state.liveFeedRecords.forEach(record => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) return;
      const unit = feedUnit(record);
      const lineNumber = feedLineNumber(record);
      if (!unit || String(unit.id) !== String(unitId) || lineNumber === null) return;
      const existing = feedLineMatch(record, unitId, lineNumber, baseLines);
      const removalTarget = feedLineToRemove(record, unitId, lineNumber, baseLines, existing);
      const isUnplanned = record.planned === false;
      if (isUnplanned) {
        if (removalTarget && !removalTarget.unbooked) replacedKeys.add(removalTarget.key);
        return;
      }
      const line = normalizeFeedRecord(record, unit, lineNumber, existing);
      if (orderIsComplete(line)) {
        if (removalTarget && !removalTarget.unbooked) replacedKeys.add(removalTarget.key);
        return;
      }
      if (existing) replacedKeys.add(existing.key);
      feedLines.set(line.key, line);
    });
    const preserveBase = baseLines.filter(line =>
      !replacedKeys.has(line.key) && !(feedLines.size && line.unbooked)
    );
    return [...preserveBase, ...feedLines.values()];
  }

  function updateRenderedLines() {
    state.lines = composeLiveLines();
    state.lines.forEach(line => { line.metrics = calculateLine(line); });
    assignRanks(state.lines);
    const unit = state.units.find(item => String(item.id) === state.selectedUnitId);
    if (state.initialized && state.date && unit) {
      render(unit.unit_name || unit.name || 'Manufacturing unit');
    }
  }

  function acceptLiveFeed(records) {
    if (!Array.isArray(records)) {
      throw new TypeError('Live TV feed must be an array of line records.');
    }
    if (records.length > 1000) {
      throw new RangeError('Live TV feed exceeds the 1,000-line safety limit.');
    }
    const companyId = window.tenantContext?.getCompanyId?.();
    if (!companyId) {
      throw new Error('Company information is unavailable. Please sign in before sending live floor data.');
    }
    state.liveFeedRecords = records.slice();
    state.liveFeedCompanyId = String(companyId);
    updateRenderedLines();
    return state.lines.filter(line => line.externalFeed).length;
  }

  function queueLiveRefresh(change) {
    if (change?.table) state.liveChangedTables.add(change.table);
    if (state.liveRefreshTimer) window.clearTimeout(state.liveRefreshTimer);
    state.liveRefreshTimer = window.setTimeout(() => {
      state.liveRefreshTimer = null;
      const root = getRoot();
      const tables = [...state.liveChangedTables];
      state.liveChangedTables.clear();
      if (!root || root.style.display === 'none') return;
      const planChanged = tables.some(table =>
        table === 'factory_allocations' || table === 'production_plans'
      );
      const planner = window.ProductionPlanVsAllocation;
      const refresh = planChanged && typeof planner?.refreshPlanner === 'function'
        ? Promise.resolve().then(() => planner.refreshPlanner())
        : Promise.resolve(true);
      refresh.then(refreshed => {
        state.plannerRefreshNeeded = planChanged && refreshed === false;
        if (planChanged && refreshed === false) {
          showMessage('The approved plan refresh was incomplete; the TV will retry during its next refresh.');
        }
        return loadLines();
      }).catch(error => {
        showMessage(`Live floor refresh failed. ${error instanceof Error ? error.message : ''}`);
      });
    }, 300);
  }

  function handleLiveUpdateEvent(event) {
    const detail = event.detail;
    const companyId = window.tenantContext?.getCompanyId?.();
    if (detail?.companyId && companyId &&
        String(detail.companyId) !== String(companyId)) return;
    if (detail?.productionDate && state.date &&
        String(detail.productionDate) !== String(state.date)) return;
    const records = Array.isArray(detail)
      ? detail
      : detail && Array.isArray(detail.records)
        ? detail.records
        : detail && Array.isArray(detail.lines)
          ? detail.lines
          : detail && Array.isArray(detail.data)
            ? detail.data
            : null;
    if (records) {
      try {
        acceptLiveFeed(records);
      } catch (error) {
        showMessage(error instanceof Error ? error.message : 'Live floor update could not be accepted.');
      }
    }
    queueLiveRefresh({ table: 'daily_production_actuals' });
  }

  function bindLiveDataListeners() {
    [
      'daily-production-actuals:updated',
      'line-wip-hourly:updated',
      'production:actuals-updated',
      'TV_LIVE_FEED'
    ].forEach(name => window.addEventListener(name, handleLiveUpdateEvent));
    window.addEventListener('storage', event => {
      if (event.key && /(daily.?actual|production.?actual|line.?wip|hourly.?tracking|mis)/i.test(event.key)) {
        queueLiveRefresh({ table: 'daily_production_actuals' });
      }
    });
  }

  async function connectLiveUpdates(unitId) {
    const scope = tenantScope();
    const subscriptionKey = `${scope.companyId}|${unitId}`;
    if (state.liveSubscription && state.liveSubscriptionKey === subscriptionKey && !state.liveRetryNeeded) {
      return;
    }
    if (state.liveSubscription) {
      const unsubscribe = state.liveSubscription;
      state.liveSubscription = null;
      state.liveSubscriptionKey = '';
      try {
        await unsubscribe();
      } catch (error) {
        state.liveRetryNeeded = true;
        throw error;
      }
    }
    if (!window.sewingFloorTvLiveApi?.subscribe) {
      throw new Error('Live database subscription service is unavailable.');
    }
    state.liveSubscriptionKey = subscriptionKey;
    state.liveRetryNeeded = false;
    try {
      state.liveSubscription = await window.sewingFloorTvLiveApi.subscribe(
        queueLiveRefresh,
        (status, error) => {
          if (state.liveSubscriptionKey !== subscriptionKey) return;
          if (status === 'SUBSCRIBED') {
            state.liveRetryNeeded = false;
            return;
          }
          if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
            state.liveRetryNeeded = true;
            const detail = error?.message ? ` ${error.message}` : '';
            showMessage(`Live database updates disconnected (${status}); the 30-second refresh remains active.${detail}`);
          }
        }
      );
    } catch (error) {
      state.liveSubscriptionKey = '';
      state.liveRetryNeeded = true;
      throw error;
    }
  }

  async function loadLines() {
    if (state.loading) {
      state.reloadRequested = true;
      return;
    }
    const root = getRoot();
    if (!root) return;
    state.loading = true;
    state.reloadRequested = false;
    showMessage('');
    try {
      const selectedUnitId = await ensureUnitSelection(root);
      if (!selectedUnitId) return;
      const { unitId } = tenantScope();
      try {
        await connectLiveUpdates(unitId);
      } catch (error) {
        showMessage(`Live database updates are unavailable; the 30-second refresh remains active. ${error.message}`);
      }
      const planner = window.ProductionPlanVsAllocation;
      if (!planner?.ensureReady || !planner?.load || !planner?.getTvPlannerContext) {
        throw new Error('Approved production planning data is unavailable. Refresh the application and retry.');
      }
      if (!window.lineWipReportApi?.listUnits || !window.lineWipReportApi?.listActualsForDate ||
          !window.dailyProductionActualsApi?.listThroughDate) {
        throw new Error('Live sewing floor data services are unavailable. Refresh the application and retry.');
      }
      await planner.ensureReady();
      if (state.plannerRefreshNeeded && typeof planner.refreshPlanner === 'function') {
        const refreshed = await planner.refreshPlanner();
        state.plannerRefreshNeeded = refreshed === false;
        if (!refreshed) {
          showMessage('The approved plan is still refreshing; the last available plan is being shown.');
        }
      }
      await planner.load();
      const context = planner.getTvPlannerContext();
      if (!context?.data || !Array.isArray(context.lineInventory)) {
        throw new Error('Approved line plan data could not be loaded.');
      }
      const date = state.selectedDate || localDateISO();
      state.date = date;
      const unit = state.units.find(item => String(item.id) === String(unitId));
      if (!unit) throw new Error('The selected manufacturing unit is unavailable in company master data.');
      const approvedIds = new Set((context.rows || []).map(row => String(row.id)));
      const approvedBookings = context.lineInventory
        .filter(line => String(line.factoryId) === String(unitId))
        .flatMap(line => (line.bookings || []).map(booking => ({ line, booking })))
        .filter(({ booking }) => approvedIds.has(String(booking.row?.id)))
        .sort((left, right) => left.line.lineNumber - right.line.lineNumber);
      const allocationIds = [...new Set(approvedBookings.map(item => String(item.booking.row.id)))];
      let actuals = [];
      let cumulativeRows = [];
      if (allocationIds.length) {
        const actualResult = await window.lineWipReportApi.listActualsForDate(
          [unitId],
          allocationIds,
          date
        );
        actuals = Array.isArray(actualResult) ? actualResult : actualResult.rows || [];
        cumulativeRows = await window.dailyProductionActualsApi.listThroughDate(allocationIds, date);
      }
      if (String(window.tenantContext.getSelectedUnitIdOrNull?.() || '') !== String(unitId)) {
        state.reloadRequested = true;
        return;
      }
      const actualsByLine = new Map(actuals.map(actual => [
        [actual.unit_id, actual.floor_id, actual.line_number, actual.factory_allocation_id].join('|'),
        actual
      ]));
      const activeBookings = approvedBookings.filter(({ line, booking }) => {
        const row = booking.row;
        const actualKey = [row.unitId, line.floorId, line.lineNumber, row.id].join('|');
        return bookingIsActiveToday(booking, date, approvedIds) || actualsByLine.has(actualKey);
      });
      const bookedLines = activeBookings.map(({ line, booking }) => {
        const row = booking.row;
        const actual = actualsByLine.get([
          row.unitId, line.floorId, line.lineNumber, row.id
        ].join('|')) || null;
        return normalizeLine(line, booking, actual, cumulativeRows, date);
      });
      const activePlannedLines = bookedLines.filter(line => !orderIsComplete(line));
      state.dbLines = activePlannedLines.length
        ? activePlannedLines
        : context.lineInventory
          .filter(line => String(line.factoryId) === String(unitId))
          .map(normalizeConfiguredLine);
      state.dbLines.forEach(line => { line.metrics = calculateLine(line); });
      updateRenderedLines();
      render(unit.unit_name || unit.name || 'Manufacturing unit');
      root.querySelector('[data-tv-sync-time]').textContent = `Synced ${new Date().toLocaleTimeString()}`;
      root.querySelector('[data-tv-sync-badge]').classList.remove('is-error');
      root.querySelector('[data-tv-sync-badge]').innerHTML = '<i aria-hidden="true"></i> OPERATOR FEED SYNCED';
      maybeStartAutoFeed();
    } catch (error) {
      state.dbLines = [];
      state.lines = [];
      renderError(error instanceof Error ? error.message : 'Sewing floor data could not be loaded.');
      showMessage(error instanceof Error ? error.message : 'Sewing floor data could not be loaded.');
      const badge = root.querySelector('[data-tv-sync-badge]');
      badge.classList.add('is-error');
      badge.innerHTML = '<i aria-hidden="true"></i> OPERATOR FEED SYNC ERROR';
    } finally {
      state.loading = false;
      if (state.reloadRequested) {
        state.reloadRequested = false;
        void loadLines();
      }
    }
  }

  function assignRanks(lines) {
    const sorted = lines.filter(line => !line.unbooked).sort((left, right) =>
      right.metrics.achievement - left.metrics.achievement ||
      left.lineNumber - right.lineNumber
    );
    lines.forEach(line => {
      if (line.unbooked) {
        line.rank = 'fallback';
        return;
      }
      const index = sorted.findIndex(item => item.key === line.key);
      line.rank = index === 0 ? 'best' : index === sorted.length - 1 ? 'worst' : 'middle';
    });
  }

  function garmentSvg(line, index) {
    const description = `${line.style} ${line.styleDescription}`.toLowerCase();
    const gradientId = `sewing-garment-${index}`;
    if (/dress|gown|skirt/.test(description)) {
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e11d48"/><stop offset="1" stop-color="#9f1239"/></linearGradient></defs><rect width="120" height="120" rx="14" fill="#ffe4e6"/><path d="M44 22 52 34h16l8-12 8 4-6 22 14 50H28l14-50-6-22z" fill="url(#${gradientId})" stroke="#881337" stroke-width="2"/><path d="M43 49h34" stroke="#ffe4e6" stroke-width="2" stroke-dasharray="3 2"/></svg>`;
    }
    if (/kids|set|knit|t-shirt/.test(description)) {
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0284c7"/><stop offset="1" stop-color="#0369a1"/></linearGradient></defs><rect width="120" height="120" rx="14" fill="#e0f2fe"/><path d="m36 24 12-4 12 8 12-8 12 4 10 18-12 6-4-10v26H42V38l-4 10-12-6z" fill="url(#${gradientId})" stroke="#0c4a6e" stroke-width="2"/><path d="M44 68h32l4 32H63l-3-18-3 18H40z" fill="#0ea5e9" stroke="#0c4a6e" stroke-width="2"/></svg>`;
    }
    return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7c3aed"/><stop offset="1" stop-color="#5b21b6"/></linearGradient></defs><rect width="120" height="120" rx="14" fill="#ede9fe"/><path d="m38 24 12-4q10 12 20 0l12 4 14 22-14 8-6-12v52H44V42l-6 12-14-8z" fill="url(#${gradientId})" stroke="#4c1d95" stroke-width="2"/><circle cx="60" cy="40" r="2" fill="#ede9fe"/><circle cx="60" cy="52" r="2" fill="#ede9fe"/><circle cx="60" cy="64" r="2" fill="#ede9fe"/></svg>`;
  }

  function renderPodium(root) {
    const sorted = state.lines.filter(line => !line.unbooked).sort((a, b) =>
      b.metrics.achievement - a.metrics.achievement || a.lineNumber - b.lineNumber
    );
    const picks = {
      best: sorted[0],
      middle: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null,
      worst: sorted[sorted.length - 1]
    };
    const labels = {
      best: '🏆 BEST PERFORMING LINE',
      middle: '⚖️ MIDDLE PACE LINE',
      worst: '🚨 WORST / LAGGING LINE'
    };
    Object.entries(picks).forEach(([rank, line]) => {
      const panel = root.querySelector(`[data-tv-podium="${rank}"]`);
      if (!line) {
        const emptyMessage = state.lines.some(item => item.unbooked)
          ? 'No active booking data'
          : 'No approved line data';
        panel.innerHTML = `<span class="sewing-tv-podium-label">${labels[rank]}</span><div class="sewing-tv-podium-line"><strong>${emptyMessage}</strong></div>`;
        return;
      }
      const badge = rank === 'best'
        ? 'sewing-tv-podium-badge podium-badge-best'
        : rank === 'worst'
          ? 'sewing-tv-podium-badge podium-badge-worst'
          : 'sewing-tv-podium-badge podium-badge-middle';
      panel.innerHTML = `
        <div class="sewing-tv-podium-copy">
          <span class="${badge}">${labels[rank]}</span>
          <div class="sewing-tv-podium-line"><strong>LINE ${escapeHtml(line.lineNumber)} · <span>${escapeHtml(line.style)}${line.styleDescription ? ` · ${escapeHtml(line.styleDescription)}` : ''}</span></strong></div>
        </div>
        <div class="sewing-tv-podium-score"><b>${formatNumber(line.metrics.achievement)}%</b><span>SMV ${formatNumber(line.metrics.smvEfficiency, 1)}% · 🪙 ${formatNumber(line.metrics.coins)}</span></div>`;
    });
  }

  function renderConditionStrip(root) {
    const strip = root.querySelector('[data-tv-condition-strip]');
    const message = root.querySelector('[data-tv-condition-message]');
    const redLines = state.lines.filter(line => !line.unbooked && line.metrics.zone === 'red');
    const details = redLines.map(line =>
      `LINE ${line.lineNumber} · ${line.style || 'Style unavailable'}`
    ).join(' | ');
    strip.hidden = redLines.length === 0;
    if (message.textContent !== details) message.textContent = details;
    strip.title = details;
  }

  function hourStrip(line) {
    const active = line.metrics.activeHour;
    return line.hourlyOutput.slice(0, visibleHours).map((output, index) => {
      if (line.unbooked) {
        return `<div class="sewing-tv-hour is-upcoming"><span>H${index + 1}</span><strong>—</strong><small>T:—</small><em class="sewing-tv-hour-pl">—</em></div>`;
      }
      const metric = line.metrics.hourlyMetrics[index];
      const isActiveHour = index === active - 1;
      let stateClass = 'is-upcoming';
      if (metric.elapsed) {
        stateClass = isActiveHour
          ? 'is-active'
          : metric.variance < 0 || (metric.profitLoss !== null && metric.profitLoss < 0)
            ? 'is-behind'
            : 'is-met';
      } else if (isActiveHour) {
        stateClass = 'is-active';
      }
      const actualText = metric.elapsed || stateClass === 'is-active'
        ? formatNumber(output)
        : '—';
      const targetText = metric.target > 0 ? `T:${formatNumber(metric.target, metric.target % 1 ? 1 : 0)}` : 'T:—';
      const plText = metric.profitLoss === null || metric.profitLoss === undefined
        ? '—'
        : metric.profitLoss === 0
          ? '0m'
          : `${metric.profitLoss > 0 ? '+' : ''}${formatNumber(Math.round(metric.profitLoss))}m`;
      const plClass = metric.profitLoss === null || metric.profitLoss === undefined
        ? ''
        : metric.profitLoss >= 0 ? 'is-pos' : 'is-neg';
      const tooltip = `H${index + 1}: Target ${formatNumber(metric.target, 1)} pcs, actual ${actualText} pcs, ${plText} profit/loss`;
      return `<div class="sewing-tv-hour ${stateClass}" title="${escapeHtml(tooltip)}"><span>H${index + 1}</span><strong>${actualText}</strong><small>${targetText}</small><em class="sewing-tv-hour-pl ${plClass}">${plText}</em></div>`;
    }).join('');
  }

  function lineCard(line, index) {
    const metrics = line.metrics;
    const previousCoins = state.lastCoinCounts.get(line.key);
    const pop = previousCoins !== undefined && metrics.coins > previousCoins;
    const rankLabel = line.unbooked
      ? 'CONFIGURED · NO ACTIVE BOOKING'
      : line.rank === 'best' ? '🏆 BEST LINE #1' : line.rank === 'worst' ? '🚨 WORST / LAGGING' : '⚖️ MIDDLE PACE';
    const targetNowText = metrics.targetNow > 0 ? formatNumber(metrics.targetNow, 1) : '0';
    const dayTargetValue = line.dayTarget ??
      (line.hourlyTarget > 0 && line.shiftHours > 0 ? line.hourlyTarget * line.shiftHours : 0);
    const varianceClass = metrics.variance >= 0 ? 'sewing-tv-positive' : 'sewing-tv-negative';
    const rankColorClass = line.unbooked
      ? 'sewing-tv-rank-fallback'
      : line.rank === 'best' ? 'sewing-tv-rank-best' : line.rank === 'worst' ? 'sewing-tv-rank-worst' : 'sewing-tv-rank-middle';
    const zoneClass = `sewing-tv-zone-${metrics.zone}`;
    const zoneLabel = metrics.zone === 'red' ? 'RED ZONE' : metrics.zone === 'yellow' ? 'YELLOW ZONE' : 'GREEN ZONE';
    const disabled = !canFeedLine(line) ||
      window.hasPermission?.('production_planning_edit') !== true;
    const focused = state.autoSlide && state.lines[state.slideIndex % state.lines.length]?.key === line.key;
    return `
      <article class="sewing-tv-line-card ${rankColorClass}${focused ? ' tv-slide-active' : ''}" data-tv-line="${escapeHtml(line.key)}">
        <div class="sewing-tv-card-head ${rankColorClass}">
          <div class="sewing-tv-card-rank">
            <span class="sewing-tv-line-number">LINE ${escapeHtml(line.lineNumber)}</span>
            <span class="sewing-tv-rank-pill">${rankLabel}</span>
            ${line.unbooked ? '' : `<span class="sewing-tv-zone-indicator ${zoneClass}" aria-label="${zoneLabel}"><i aria-hidden="true"></i>${zoneLabel}</span>`}
          </div>
          <div class="sewing-tv-card-coins ${pop ? 'coin-pop' : ''}"><span>🪙</span><div><small>SMV COINS</small><strong>${line.unbooked ? '— Coins' : `${formatNumber(metrics.coins)} Coins`}</strong></div></div>
        </div>
        <div class="sewing-tv-style-block">
          <div class="sewing-tv-garment">${garmentSvg(line, index)}</div>
          <div class="sewing-tv-style-info">
            <span class="sewing-tv-buyer-color">${line.unbooked ? 'No active booking' : `${escapeHtml(line.buyer || 'Buyer unavailable')} · ${escapeHtml(line.color || 'Color unavailable')}`}</span>
            <strong>${line.unbooked ? 'Configured floor line' : `${escapeHtml(line.style || 'Style unavailable')}${line.styleDescription ? ` · ${escapeHtml(line.styleDescription)}` : ''}`}</strong>
            <div class="sewing-tv-style-meta"><span>SMV <b>${line.unbooked ? '—' : `${formatNumber(line.smv, 1)}m`}</b></span><span>Sup: <b>${escapeHtml(line.supervisor || 'Unavailable')}</b></span></div>
            ${line.unbooked
              ? '<div class="sewing-tv-order-missing">Order, style, SMV and supervisor data unavailable without an active booking.</div>'
              : `<div class="sewing-tv-order-progress">
                <div class="sewing-tv-progress-label"><span>Total Built <strong>${formatNumber(line.builtToDate)}</strong> / ${formatNumber(line.orderQty)} pcs</span><b>${formatNumber(line.orderProgress)}%</b></div>
                <div class="sewing-tv-progress-track"><div class="sewing-tv-progress-fill" style="width:${Math.min(100, Math.max(0, line.orderProgress))}%"></div></div>
              </div>`}
          </div>
        </div>
        <div class="sewing-tv-kpi-grid">
          <div class="sewing-tv-kpi-tile"><span>Today / Tgt</span><strong>${line.unbooked ? '—' : `${formatNumber(metrics.output)} <small>/ ${targetNowText}</small>`}</strong><b class="${line.unbooked ? '' : varianceClass}">${line.unbooked ? 'No production booking' : `${metrics.variance >= 0 ? '+' : ''}${formatNumber(metrics.variance, 1)} (${formatNumber(metrics.achievement)}%)`}</b></div>
          <div class="sewing-tv-kpi-tile"><span>Hr Target</span><strong>${line.unbooked || line.hourlyTarget <= 0 ? '—' : `${formatNumber(line.hourlyTarget)} <small>pcs/h</small>`}</strong><b>Day: ${line.unbooked || dayTargetValue <= 0 ? '—' : formatNumber(dayTargetValue)}</b></div>
          <div class="sewing-tv-kpi-tile"><span>Line WIP</span><strong class="${line.wipPcs === null || line.wipPcs === undefined ? 'sewing-tv-wip-unavailable' : ''}">${line.wipPcs === null || line.wipPcs === undefined ? 'Unavailable' : formatNumber(line.wipPcs)}</strong><b>${line.wipPcs === null || line.wipPcs === undefined ? 'No in-line WIP source' : 'pcs in line'}</b></div>
          <div class="sewing-tv-kpi-tile"><span>SMV Eff%</span><strong class="sewing-tv-efficiency">${line.unbooked ? '—' : `${formatNumber(metrics.smvEfficiency, 1)}%`}</strong><b>${line.unbooked ? 'No booking data' : 'Live SMV'}</b></div>
        </div>
        <div class="sewing-tv-hourly-panel">
          <div class="sewing-tv-hourly-heading"><strong>HOURLY OUTPUT</strong><span>Target: ${line.unbooked || line.hourlyTarget <= 0 ? '—' : formatNumber(line.hourlyTarget)} pcs/hr</span><b>${line.unbooked ? 'No active booking' : metrics.activeHour ? `H${metrics.activeHour} Live Feeding` : 'Shift Complete'}</b></div>
          <div class="sewing-tv-hourly" aria-label="Hourly production H1 through H8">${hourStrip(line)}</div>
        </div>
        <div class="sewing-tv-card-footer">
          <div class="sewing-tv-manpower">
            <span class="sewing-tv-total-mp">MP: ${line.manpower.complete ? formatNumber(line.manpower.total) : '—'}</span>
            <span>Tailor: <strong>${line.manpower.roles.tailor === null ? '—' : formatNumber(line.manpower.roles.tailor)}</strong></span>
            <span>Helper: <strong>${line.manpower.roles.helper === null ? '—' : formatNumber(line.manpower.roles.helper)}</strong></span>
            <span>Checker: <strong>${line.manpower.roles.checker === null ? '—' : formatNumber(line.manpower.roles.checker)}</strong></span>
            <span>Press: <strong>${line.manpower.roles.press === null ? '—' : formatNumber(line.manpower.roles.press)}</strong></span>
          </div>
          <button type="button" class="sewing-tv-feed-one" data-tv-feed-line="${index}" ${disabled ? 'disabled' : ''}>+1 Pc Operator Feed 🪙</button>
        </div>
      </article>`;
  }

  function auditCheck(line) {
    const checks = [];
    const output = line.metrics.output;
    if (line.unbooked) checks.push('no active booking data');
    if (!line.manpower.complete) checks.push('role manpower unavailable');
    if (line.actual?.actual_manpower !== null && line.actual?.actual_manpower !== undefined &&
        number(line.actual.actual_manpower) !== line.manpower.total) {
      checks.push('saved Act MP differs from role total');
    }
    if (line.actual?.actual_output !== null && line.actual?.actual_output !== undefined &&
        number(line.actual.actual_output) !== line.hourlyOutput.reduce((sum, value) => sum + value, 0)) {
      checks.push('saved daily total differs from hourly sum');
    }
    if (line.hourlyOutput.reduce((sum, value) => sum + value, 0) !== output) {
      checks.push('H1–H12 sum mismatch');
    }
    if (line.externalFeed) checks.push(...line.feedDataIncomplete);
    return checks;
  }

  function auditRow(line) {
    const metrics = line.metrics;
    const checks = auditCheck(line);
    const label = checks.length ? `⚠ ${checks.join('; ')}` : '✓ Accurate · 100% Synced';
    const lineLabel = `<strong>LINE ${escapeHtml(line.lineNumber)}</strong> · ${escapeHtml(line.unbooked ? 'No active booking' : line.style || '—')}`;
    if (line.unbooked) {
      const unavailableValues = [
        lineLabel, '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—', label
      ];
      return `<tr>${unavailableValues.map((value, index) =>
        `<td class="${index === unavailableValues.length - 1 ? 'sewing-tv-data-warn' : ''}">${value}</td>`
      ).join('')}</tr>`;
    }
    const values = [
      lineLabel,
      line.manpower.complete ? formatNumber(line.manpower.total) : '—',
      formatNumber(line.smv, 1),
      line.hourlyTarget > 0 ? formatNumber(line.hourlyTarget, 1) : '—',
      formatNumber(metrics.targetNow, 1),
      formatNumber(metrics.output),
      formatNumber(metrics.variance, 1),
      `${formatNumber(metrics.achievement, 1)}%`,
      formatNumber(metrics.availableMinutes),
      formatNumber(metrics.produceMinutes),
      formatNumber(metrics.profitLoss),
      `${formatNumber(metrics.smvEfficiency, 1)}%`,
      label
    ];
    return `<tr>${values.map((value, index) =>
      `<td class="${index === values.length - 1 ? checks.length ? 'sewing-tv-data-warn' : 'sewing-tv-data-ok' : ''}">${value}</td>`
    ).join('')}</tr>`;
  }

  function auditTotals(lines) {
    const hasBookingData = lines.some(line => !line.unbooked);
    const totals = lines.reduce((result, line) => {
      result.manpower += line.manpower.total;
      result.target += line.metrics.targetNow;
      result.output += line.metrics.output;
      result.variance += line.metrics.variance;
      result.available += line.metrics.availableMinutes;
      result.produced += line.metrics.produceMinutes;
      line.hourlyOutput.slice(0, visibleHours).forEach((value, index) => { result.hours[index] += value; });
      return result;
    }, { manpower: 0, target: 0, output: 0, variance: 0, available: 0, produced: 0, hours: Array(visibleHours).fill(0) });
    const ach = totals.target > 0 ? totals.output / totals.target * 100 : 0;
    const efficiency = totals.available > 0 ? totals.produced / totals.available * 100 : 0;
    const values = [
      'G.TOTAL (ALL LINES)', hasBookingData ? formatNumber(totals.manpower) : '—', '—', '—',
      hasBookingData ? formatNumber(totals.target, 1) : '—',
      hasBookingData ? formatNumber(totals.output) : '—',
      hasBookingData ? formatNumber(totals.variance, 1) : '—',
      hasBookingData ? `${formatNumber(ach, 1)}%` : '—',
      hasBookingData ? formatNumber(totals.available) : '—',
      hasBookingData ? formatNumber(totals.produced) : '—',
      hasBookingData ? formatNumber(totals.produced - totals.available) : '—',
      hasBookingData ? `${formatNumber(efficiency, 1)}%` : '—',
      hasBookingData ? '' : '⚠ No active booking'
    ];
    return `<tr>${values.map(value => `<td>${value}</td>`).join('')}</tr>`;
  }

  function render(unitName) {
    const root = getRoot();
    if (!root) return;
    root.querySelector('[data-tv-unit-title]').textContent = `SEWING FLOOR TV COMMAND — UNIT ${unitName}`;
    root.querySelector('[data-tv-date]').textContent = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric'
    }).format(new Date(`${state.date}T00:00:00`));
    const bookedLines = state.lines.filter(line => !line.unbooked);
    root.querySelector('[data-tv-shift-status]').textContent = bookedLines.length
      ? `Shift: ${formatNumber(Math.max(...bookedLines.map(line => line.shiftHours)))}h · ${activeFloorHour()} Running`
      : state.lines.length
        ? 'Configured floor lines shown · no active booking'
        : 'No configured floor lines available for this unit';
    const completedShift = root.querySelector('[data-tv-completed-shift]');
    if (completedShift) {
      const completed = bookedLines.length
        ? Math.max(...bookedLines.map(line => line.metrics.completedHours))
        : 0;
      completedShift.textContent = bookedLines.length
        ? `Completed Hrs Capped: ${formatNumber(completed, 2)} hrs (${activeFloorHour()} Live)`
        : 'Completed Hrs Capped: — (No active booking)';
    }
    root.querySelector('[data-tv-clock]').textContent = new Date().toLocaleTimeString();
    const floorOutput = state.lines.reduce((sum, line) => sum + line.metrics.output, 0);
    const floorTarget = state.lines.reduce((sum, line) =>
      sum + (line.dayTarget ?? (line.hourlyTarget > 0 && line.shiftHours > 0 ? line.hourlyTarget * line.shiftHours : 0)), 0
    );
    const floorMp = state.lines.reduce((sum, line) => sum + line.manpower.total, 0);
    const floorCoins = state.lines.reduce((sum, line) => sum + line.metrics.coins, 0);
    const wipLines = bookedLines.filter(line => line.wipPcs !== null && line.wipPcs !== undefined);
    const floorWip = bookedLines.length && wipLines.length === bookedLines.length
      ? formatNumber(wipLines.reduce((sum, line) => sum + line.wipPcs, 0))
      : '—';
    root.querySelector('[data-tv-floor-output]').textContent = bookedLines.length
      ? `${formatNumber(floorOutput)} / ${formatNumber(floorTarget)} pcs`
      : '—';
    root.querySelector('[data-tv-floor-wip]').textContent = floorWip;
    root.querySelector('[data-tv-floor-mp]').textContent = bookedLines.length ? formatNumber(floorMp) : '—';
    root.querySelector('[data-tv-floor-coins]').textContent = bookedLines.length ? formatNumber(floorCoins) : '—';
    root.querySelector('[data-tv-sync-time]').textContent = `Synced ${new Date().toLocaleTimeString()}`;
    renderPodium(root);
    renderConditionStrip(root);
    const pageSize = 3;
    const totalPages = Math.max(1, Math.ceil(state.lines.length / pageSize));
    const safeSlideIndex = state.lines.length ? state.slideIndex % state.lines.length : 0;
    const pageIndex = Math.floor(safeSlideIndex / pageSize);
    const focusedLine = state.lines[safeSlideIndex];
    const pageLines = state.lines.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    const slideLabel = `Slide ${pageIndex + 1}/${totalPages}${focusedLine ? ` · LINE ${focusedLine.lineNumber}` : ''}`;
    root.querySelector('[data-tv-slide-info]').textContent =
      `Showing Page ${pageIndex + 1} of ${totalPages} · Focus: ${focusedLine ? `LINE ${focusedLine.lineNumber}` : '—'}`;
    root.querySelector('[data-tv-floating-slide]').textContent = slideLabel;
    root.querySelectorAll('[data-tv-slide-toggle], [data-tv-floating-slide-toggle]').forEach(button => {
      button.textContent = `Auto Slide: ${state.autoSlide ? 'ON' : 'OFF'}`;
      button.setAttribute('aria-pressed', String(state.autoSlide));
    });
    root.querySelectorAll('[data-tv-mode-toggle]').forEach(button => {
      button.textContent = `TV Mode: ${state.tvMode ? 'ON' : 'OFF'}`;
      button.setAttribute('aria-pressed', String(state.tvMode));
    });
    root.querySelectorAll('[data-tv-mode-off]').forEach(button => {
      button.textContent = 'TV Mode: OFF';
    });
    root.querySelector('[data-tv-lines]').innerHTML = state.lines.length
      ? pageLines.map(line => lineCard(line, state.lines.indexOf(line))).join('')
      : '<div class="sewing-tv-empty">No approved production booking is active for this unit today.</div>';
    root.querySelectorAll('[data-tv-slide-prev], [data-tv-slide-next]').forEach(button => {
      button.disabled = state.lines.length <= 1;
    });
    root.querySelector('[data-tv-audit-rows]').innerHTML = state.lines.length
      ? state.lines.map(auditRow).join('')
      : '<tr><td colspan="13" class="sewing-tv-empty">No live line data to audit.</td></tr>';
    root.querySelector('[data-tv-audit-total]').innerHTML = state.lines.length ? auditTotals(state.lines) : '';
    const allVerified = state.lines.length > 0 && state.lines.every(line => auditCheck(line).length === 0);
    const badge = root.querySelector('[data-tv-audit-badge]');
    badge.textContent = allVerified ? '✓ ALL EQUATIONS VERIFIED' : '⚠ CHECK SOURCE DATA';
    badge.classList.toggle('audit-error', !allVerified);
    state.lines.forEach(line => state.lastCoinCounts.set(line.key, line.metrics.coins));
  }

  function activeFloorHour() {
    const hours = state.lines.filter(line => !line.unbooked).map(line => line.metrics.activeHour).filter(Boolean);
    return hours.length ? `H${Math.min(...hours)}` : 'No active booking';
  }

  function updateFeedAfterSave(line, hourlyOutput) {
    if (!line.externalFeed || !Array.isArray(state.liveFeedRecords)) return;
    const dailyOutput = hourlyOutput.slice(0, visibleHours).reduce((sum, value) => sum + value, 0);
    const crossedCoinBoundary = Math.floor(dailyOutput / coinBatchSize) >
      Math.floor(line.metrics.output / coinBatchSize);
    const coins = line.metrics.coins + (crossedCoinBoundary ? 1 : 0);
    state.liveFeedRecords = state.liveFeedRecords.map(record => {
      if (!record || typeof record !== 'object' ||
          String(feedUnit(record)?.id || '') !== String(line.unitId) ||
          feedLineNumber(record) !== line.lineNumber ||
          feedLineMatch(record, line.unitId, line.lineNumber, [line]) !== line) {
        return record;
      }
      const updated = {
        ...record,
        hourlyActual: hourlyOutput.slice(),
        todayOutput: dailyOutput,
        cumProduced: line.builtToDate + 1,
        coins
      };
      if (line.wipPcs !== null && line.wipPcs !== undefined) {
        const wipKey = ['wipPcs', 'wip_pcs', 'wip'].find(key =>
          Object.prototype.hasOwnProperty.call(record, key)
        ) || 'wipPcs';
        updated[wipKey] = Math.max(0, line.wipPcs - 1);
      }
      return updated;
    });
  }

  function renderError(message) {
    const root = getRoot();
    if (!root) return;
    const conditionStrip = root.querySelector('[data-tv-condition-strip]');
    if (conditionStrip) conditionStrip.hidden = true;
    const lines = root.querySelector('[data-tv-lines]');
    if (!lines) {
      root.textContent = message;
      return;
    }
    lines.innerHTML = `<div class="sewing-tv-empty">${escapeHtml(message)}</div>`;
    const auditRows = root.querySelector('[data-tv-audit-rows]');
    if (auditRows) auditRows.innerHTML = `<tr><td colspan="13" class="sewing-tv-empty">${escapeHtml(message)}</td></tr>`;
    const total = root.querySelector('[data-tv-audit-total]');
    if (total) total.innerHTML = '';
    const badge = root.querySelector('[data-tv-audit-badge]');
    if (badge) {
      badge.textContent = 'DATA UNAVAILABLE';
      badge.classList.add('audit-error');
    }
    const title = root.querySelector('[data-tv-unit-title]');
    if (title) title.textContent = 'SEWING FLOOR TV COMMAND';
    const shift = root.querySelector('[data-tv-shift-status]');
    if (shift) shift.textContent = 'Waiting for valid company and unit selection';
    ['[data-tv-floor-output]', '[data-tv-floor-wip]', '[data-tv-floor-mp]', '[data-tv-floor-coins]']
      .forEach(selector => {
        const element = root.querySelector(selector);
        if (element) element.textContent = '—';
      });
  }

  function updateDateModeUI(root) {
    const live = !state.selectedDate;
    root.querySelectorAll('[data-tv-date-live]').forEach(button => {
      button.textContent = `Live: ${live ? 'ON' : 'OFF'}`;
      button.setAttribute('aria-pressed', String(live));
    });
  }

  function applyReportDate(value, root) {
    const dateInput = root?.querySelector('[data-tv-date-input]');
    state.selectedDate = value || '';
    if (dateInput) dateInput.value = state.selectedDate || localDateISO();
    state.slideIndex = 0;
    if (state.autoFeed && state.selectedDate) toggleAutoFeedOff();
    updateDateModeUI(root || getRoot());
    void loadLines();
  }

  function bindEvents(root) {
    root.addEventListener('click', event => {
      if (event.target.closest('[data-tv-date-live]')) {
        applyReportDate('', root);
        return;
      }
      const feedButton = event.target.closest('[data-tv-feed-line]');
      if (feedButton) {
        const index = Number(feedButton.dataset.tvFeedLine);
        feedOnePiece(index).catch(error => showMessage(error instanceof Error ? error.message : 'Operator feed could not be saved.'));
        return;
      }
      if (event.target.closest('[data-tv-auto-feed]')) {
        toggleAutoFeed();
        return;
      }
      if (event.target.closest('[data-tv-slide-toggle], [data-tv-floating-slide-toggle]')) {
        state.autoSlide = !state.autoSlide;
        render(state.units.find(unit => String(unit.id) === state.selectedUnitId)?.unit_name || 'Manufacturing unit');
        return;
      }
      if (event.target.closest('[data-tv-slide-prev]')) {
        state.slideIndex = Math.max(0, state.slideIndex - 1);
        render(state.units.find(unit => String(unit.id) === state.selectedUnitId)?.unit_name || 'Manufacturing unit');
        return;
      }
      if (event.target.closest('[data-tv-slide-next]')) {
        state.slideIndex = state.lines.length ? (state.slideIndex + 1) % state.lines.length : 0;
        render(state.units.find(unit => String(unit.id) === state.selectedUnitId)?.unit_name || 'Manufacturing unit');
        return;
      }
      if (event.target.closest('[data-tv-mode-toggle]')) {
        void setTvMode(!state.tvMode);
        return;
      }
      if (event.target.closest('[data-tv-mode-off]')) {
        void setTvMode(false);
      }
    });
    root.addEventListener('change', event => {
      const dateInput = event.target.closest('[data-tv-date-input]');
      if (dateInput) {
        const value = String(dateInput.value || '');
        if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          dateInput.value = state.date || localDateISO();
          return;
        }
        applyReportDate(value, root);
        return;
      }
      const select = event.target.closest('[data-tv-unit]');
      if (!select) return;
      try {
        window.tenantContext.setSelectedUnitId(select.value);
        state.selectedUnitId = select.value;
        state.slideIndex = 0;
        void loadLines();
      } catch (error) {
        showMessage(error instanceof Error ? error.message : 'The selected manufacturing unit is invalid.');
      }
    });
  }

  async function setTvMode(enable) {
    const root = getRoot();
    if (!root) return;
    state.tvMode = Boolean(enable);
    state.fullscreenFallback = false;
    root.classList.toggle('tv-fullscreen-active', state.tvMode);
    const syncButton = () => {
      root.querySelectorAll('[data-tv-mode-toggle]').forEach(button => {
        button.textContent = `TV Mode: ${state.tvMode ? 'ON' : 'OFF'}`;
        button.setAttribute('aria-pressed', String(state.tvMode));
      });
      root.querySelectorAll('[data-tv-mode-off]').forEach(button => {
        button.textContent = 'TV Mode: OFF';
      });
    };
    syncButton();
    if (!state.tvMode) {
      if (document.fullscreenElement === root && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch (error) {
          const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
          showMessage(`Browser could not exit fullscreen${detail}.`);
        }
      }
      return;
    }
    if (typeof root.requestFullscreen !== 'function') {
      state.fullscreenFallback = true;
      showMessage('Browser fullscreen is unavailable; the expanded TV layout is active.');
      return;
    }
    try {
      await root.requestFullscreen();
    } catch (error) {
      state.fullscreenFallback = true;
      const detail = error instanceof Error && error.message ? `: ${error.message}` : '';
      showMessage(`Browser fullscreen was blocked${detail}; the expanded TV layout is active.`);
    }
  }

  async function feedOnePiece(index) {
    if (window.hasPermission?.('production_planning_edit') !== true) {
      throw new Error('You do not have permission to save daily production actuals.');
    }
    if (typeof window.dailyProductionActualsApi?.saveForDate !== 'function') {
      throw new Error('Daily production saving is unavailable. Refresh the application and retry.');
    }
    const line = state.lines[index];
    if (!line) throw new Error('The selected line is no longer available. Refresh the dashboard.');
    if (!line.manpower.complete) {
      throw new Error(`Line ${line.lineNumber} cannot be fed until its tailor/helper/checker/press allocation is available.`);
    }
    if (line.actual?.actual_manpower !== null && line.actual?.actual_manpower !== undefined &&
        number(line.actual.actual_manpower) !== line.manpower.total) {
      throw new Error(`Line ${line.lineNumber} saved Actual MP does not match its role breakdown. Resolve the mismatch before feeding.`);
    }
    const activeIndex = line.metrics.activeHour;
    if (activeIndex === null) throw new Error('All eight TV hours are complete for this line.');
    const hourlyOutput = Array.from({ length: allHours }, (_, hour) => line.hourlyOutput[hour] || 0);
    hourlyOutput[activeIndex] += 1;
    const actualHours = validCount(line.actual?.actual_hours) ||
      (Number.isInteger(line.shiftHours) && line.shiftHours > 0 ? line.shiftHours : visibleHours);
    const actualManpower = line.manpower.total;
    const reworkPcs = validCount(line.actual?.rework_pcs) || 0;
    await window.dailyProductionActualsApi.saveForDate([{
      factoryAllocationId: line.allocationId,
      floorId: line.floorId,
      lineNumber: line.lineNumber,
      actualHours,
      actualManpower,
      actualOutput: hourlyOutput.reduce((sum, value) => sum + value, 0),
      reworkPcs,
      hourlyOutput
    }], state.date);
    updateFeedAfterSave(line, hourlyOutput);
    await loadLines();
    showMessage(`Saved +1 piece for Line ${line.lineNumber} in H${activeIndex + 1}.`, 'success');
  }

  function maybeStartAutoFeed() {
    if (!state.autoFeedStartPending || !state.lines.length) return;
    state.autoFeedStartPending = false;
    if (window.hasPermission?.('production_planning_edit') !== true) {
      showMessage('Auto Feed remains OFF because production-planning edit permission is required.');
      return;
    }
    toggleAutoFeed();
  }

  function toggleAutoFeed() {
    const root = getRoot();
    if (!root) return;
    if (state.autoFeed) {
      state.autoFeedStartPending = false;
      toggleAutoFeedOff();
      root.querySelector('[data-tv-auto-feed]').setAttribute('aria-pressed', 'false');
      root.querySelector('[data-tv-auto-label]').textContent = 'OFF';
      return;
    }
    if (!state.autoFeed) {
      if (window.hasPermission?.('production_planning_edit') !== true) {
        state.autoFeedStartPending = false;
        showMessage('Auto Feed requires permission to save daily production actuals.');
        return;
      }
      if (typeof window.dailyProductionActualsApi?.saveForDate !== 'function') {
        state.autoFeedStartPending = false;
        showMessage('Auto Feed cannot start because daily production saving is unavailable.');
        return;
      }
      if (!state.lines.length) {
        showMessage('Load approved production lines before enabling Auto Feed.');
        return;
      }
      if (!state.lines.some(canFeedLine)) {
        showMessage('Auto Feed needs at least one line with an active hour and verified manpower.');
        return;
      }
      state.autoFeedStartPending = false;
      state.autoFeed = true;
      state.autoFeedTimer = window.setInterval(async () => {
        if (!state.autoFeed || state.autoFeedBusy || state.loading) return;
        const activeRoot = getRoot();
        if (!activeRoot || activeRoot.style.display === 'none') {
          toggleAutoFeedOff();
          return;
        }
        const eligible = state.lines.map((line, index) => ({ line, index }))
            .filter(item => canFeedLine(item.line));
        if (!eligible.length) {
          toggleAutoFeedOff();
            showMessage('Auto Feed stopped: no line has an active hour and a verified manpower breakdown.');
          return;
        }
        state.autoFeedBusy = true;
        try {
          const next = eligible[state.feedCursor % eligible.length];
          state.feedCursor += 1;
          await feedOnePiece(next.index);
        } catch (error) {
          toggleAutoFeedOff();
          showMessage(error instanceof Error ? error.message : 'Auto Feed could not save production data.');
        } finally {
          state.autoFeedBusy = false;
        }
      }, 5000);
    } else {
      toggleAutoFeedOff();
    }
    root.querySelector('[data-tv-auto-feed]').setAttribute('aria-pressed', String(state.autoFeed));
    root.querySelector('[data-tv-auto-label]').textContent = state.autoFeed ? 'ON' : 'OFF';
  }

  function toggleAutoFeedOff() {
    state.autoFeed = false;
    if (state.autoFeedTimer) window.clearInterval(state.autoFeedTimer);
    state.autoFeedTimer = null;
    const root = getRoot();
    root?.querySelector('[data-tv-auto-feed]')?.setAttribute('aria-pressed', 'false');
    const label = root?.querySelector('[data-tv-auto-label]');
    if (label) label.textContent = 'OFF';
  }

  function startClock() {
    if (state.clockTimer) window.clearInterval(state.clockTimer);
    state.clockTimer = window.setInterval(() => {
      const root = getRoot();
      const clock = root?.querySelector('[data-tv-clock]');
      if (clock) clock.textContent = new Date().toLocaleTimeString();
    }, 1000);
  }

  async function load() {
    const root = getRoot();
    if (!root) return;
    try {
      if (!state.initialized) {
        const response = await fetch('screens/sewing-floor-tv-command.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Could not load sewing floor TV command screen (${response.status}).`);
        root.innerHTML = await response.text();
        bindEvents(root);
        bindLiveDataListeners();
        const dateInput = root.querySelector('[data-tv-date-input]');
        if (dateInput) dateInput.value = localDateISO();
        updateDateModeUI(root);
        state.initialized = true;
        startClock();
        document.addEventListener('fullscreenchange', () => {
          if (!document.fullscreenElement && state.tvMode && !state.fullscreenFallback) {
            state.tvMode = false;
            root.classList.remove('tv-fullscreen-active');
            root.querySelectorAll('[data-tv-mode-toggle]').forEach(button => {
              button.textContent = 'TV Mode: OFF';
              button.setAttribute('aria-pressed', 'false');
            });
          }
        });
        document.addEventListener('keydown', event => {
          if (event.key === 'Escape' && state.tvMode) void setTvMode(false);
        });
        window.addEventListener('beforeunload', () => {
          toggleAutoFeedOff();
          if (state.refreshTimer) window.clearInterval(state.refreshTimer);
          if (state.clockTimer) window.clearInterval(state.clockTimer);
          if (state.slideTimer) window.clearInterval(state.slideTimer);
          if (state.liveRefreshTimer) window.clearTimeout(state.liveRefreshTimer);
          if (state.liveSubscription) {
            state.liveSubscription().catch(error => {
              showMessage(error instanceof Error ? error.message : 'Live floor data subscription could not be closed.');
            });
          }
        }, { once: true });
      }
      await loadLines();
      if (!state.refreshTimer) {
        state.refreshTimer = window.setInterval(() => {
          if (root.style.display !== 'none') void loadLines();
        }, 30000);
      }
      if (!state.slideTimer) {
        state.slideTimer = window.setInterval(() => {
          if (!state.autoSlide || !state.lines.length || root.style.display === 'none') return;
          state.slideIndex = (state.slideIndex + 1) % state.lines.length;
          render(state.units.find(unit => String(unit.id) === state.selectedUnitId)?.unit_name || 'Manufacturing unit');
        }, 4500);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sewing floor dashboard could not be loaded.';
      showMessage(message);
      renderError(message);
    }
  }

  window.feedLiveTvData = acceptLiveFeed;
  window.addEventListener('message', event => {
    if (event.origin !== window.location.origin) return;
    const message = event.data;
    const records = Array.isArray(message)
      ? message
      : message && ['TV_LIVE_FEED', 'DAILY_ACTUALS_UPDATED', 'LINE_WIP_HOURLY_UPDATED'].includes(message.type) &&
          Array.isArray(message.data || message.records)
        ? message.data || message.records
        : message && Array.isArray(message.lines)
          ? message.lines
          : null;
    if (!records) return;
    try {
      acceptLiveFeed(records);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Live floor feed could not be accepted.');
    }
  });

  window.SewingFloorTvCommand = { load };
})();
