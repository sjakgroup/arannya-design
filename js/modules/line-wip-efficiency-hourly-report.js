(function() {
  const sectionId = 'line-wip-efficiency-hourly-report';
  const rootId = `${sectionId}-section`;
  const state = {
    initialized: false,
    loading: false,
    reloadRequested: false,
    fromDate: '',
    toDate: '',
    units: [],
    rows: [],
    warning: '',
    unitId: 'all',
    buyer: 'all',
    search: '',
    completedHours: 11
  };

  function getRoot() {
    return document.getElementById(rootId);
  }

  function todayISO() {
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

  function formatNumber(value, digits = 0) {
    return Number.isFinite(Number(value))
      ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(Number(value))
      : '—';
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC'
    }).format(date);
  }

  function formatDateRange(fromDate, toDate) {
    const from = formatDate(fromDate);
    const to = formatDate(toDate);
    return fromDate && toDate && fromDate !== toDate ? `${from} – ${to}` : from;
  }

  function datesInRange(fromDate, toDate) {
    const dates = [];
    const cursor = new Date(`${fromDate}T00:00:00Z`);
    const end = new Date(`${toDate}T00:00:00Z`);
    while (cursor <= end) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return dates;
  }

  function isValidISODate(value) {
    const text = String(value || '');
    const date = new Date(`${text}T00:00:00Z`);
    return /^\d{4}-\d{2}-\d{2}$/.test(text) &&
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === text;
  }

  function reportPeriodLabel() {
    return formatDateRange(state.fromDate, state.toDate);
  }

  function showWarning(message) {
    const root = getRoot();
    const warning = root?.querySelector('[data-lwip-warning]');
    if (!warning) return;
    warning.textContent = message || '';
    warning.hidden = !message;
  }

  function notify(message, type = 'info') {
    if (typeof window.showAppNotification === 'function') {
      window.showAppNotification(message, type);
      return;
    }
    const root = getRoot();
    const toast = root?.querySelector('[data-lwip-toast]');
    const text = root?.querySelector('[data-lwip-toast-text]');
    if (!toast || !text) return;
    text.textContent = message;
    toast.hidden = false;
  }

  function updateHeader(root) {
    const companyName = document.querySelector('.brand-name')?.textContent?.trim() || '';
    const unitSelect = root.querySelector('[data-lwip-unit]');
    const selectedUnit = unitSelect?.value && unitSelect.value !== 'all'
      ? unitSelect.selectedOptions?.[0]?.textContent?.trim()
      : '';
    const title = `${companyName ? `${companyName}${selectedUnit ? ` (${selectedUnit})` : ''} — ` : ''}Line WIP, Eff% & Hourly Tracking Report`;
    const fromDate = root.querySelector('[data-lwip-from]')?.value || '';
    const toDate = root.querySelector('[data-lwip-to]')?.value || '';
    root.querySelector('[data-lwip-company-name]').textContent = companyName;
    root.querySelector('[data-lwip-title]').textContent = title;
    root.querySelector('[data-lwip-print-title]').textContent = title;
    root.querySelector('[data-lwip-report-date]').textContent = formatDateRange(fromDate, toDate);
    root.querySelector('[data-lwip-print-stamp]').textContent = formatDateRange(fromDate, toDate);
  }

  function activeRowsForDate(context, date) {
    const approvedIds = new Set((context.rows || []).map(row => String(row.id)));
    const selectedDate = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(selectedDate.getTime())) return [];
    return (context.lineInventory || []).flatMap(line => (line.bookings || [])
      .filter(booking => {
        const row = booking.row;
        if (!row || !approvedIds.has(String(row.id))) return false;
        const start = booking.start instanceof Date
          ? booking.start
          : new Date(`${String(row.startDate || '').slice(0, 10)}T00:00:00Z`);
        const end = booking.end instanceof Date
          ? booking.end
          : null;
        return Number.isFinite(start.getTime()) &&
          start.getTime() <= selectedDate.getTime() &&
          (!end || !Number.isFinite(end.getTime()) || end.getTime() >= selectedDate.getTime());
      })
      .map(booking => {
        const row = booking.row;
        const allocation = row.allocation || {};
        const startDate = startOfDay(booking.start || row.startDate);
        const key = [row.unitId, line.floorId, line.lineNumber, row.id, date].join('|');
        const runDay = Math.max(1, Math.floor((selectedDate.getTime() - startDate.getTime()) / 86400000) + 1);
        const planDay = planDayMetricsForDate(row.plan, date, runDay, booking.targetEfficiency);
        return {
          key,
          unitId: String(row.unitId || line.factoryId || ''),
          unitName: String(row.unitName || line.factoryName || ''),
          floorId: String(line.floorId || row.floorId || ''),
          floorName: String(line.floorName || row.floor || ''),
          lineNumber: Number(line.lineNumber),
          allocationId: String(row.id),
          date,
          style: String(row.style || ''),
          color: String(row.color || ''),
          buyer: String(row.buyer || ''),
          description: String(allocation.product_category || allocation.description || ''),
          orderQty: number(row.quantity),
          smv: number(row.sam),
          plannedManpower: planManpowerForDate(row, booking, date),
          section: 'LINE',
          planEfficiency: planDay.efficiency ?? 0,
          hasPlanEfficiency: planDay.efficiency !== null,
          plannedOutput: planDay.output,
          runDay,
          loadingDate: startDate.getTime() ? startDate.toISOString().slice(0, 10) : '',
          plannedShiftHours: planDay.shiftHours ??
            number(allocation.working_hours_per_day ?? row.plan?.working_hours_per_day, 11),
          actual: null
        };
      }));
  }

  function startOfDay(value) {
    const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value || '').slice(0, 10);
    const date = new Date(`${text}T00:00:00Z`);
    return Number.isFinite(date.getTime()) ? date : new Date(0);
  }

  function planDayMetricsForDate(plan, date, runDay, peakEfficiency) {
    let summary = plan?.plan_summary;
    if (typeof summary === 'string') {
      try {
        summary = JSON.parse(summary);
      } catch (error) {
        throw new Error(`Saved production plan summary is invalid: ${error.message}`);
      }
    }
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) summary = {};
    const readEfficiency = source => {
      if (!source || typeof source !== 'object') return null;
      const raw = source.efficiencyPercent ?? source.efficiency_percent ?? source.efficiency;
      if (raw === null || raw === undefined || raw === '') return null;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 ? value : null;
    };
    const schedule = Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [];
    const planDay = schedule.find(entry => String(entry?.d || '').slice(0, 10) === date);
    const curveRows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    const datedCurveRow = curveRows.find(entry => String(entry?.date || '').slice(0, 10) === date);
    const productionDay = planDay
      ? schedule.filter(entry =>
        String(entry?.d || '').slice(0, 10) <= date && (Number(entry?.w) || 0) !== 0
      ).length
      : runDay;
    const curveRow = productionDay > 0 ? curveRows[productionDay - 1] : null;
    const dayEfficiency = readEfficiency(planDay) ??
      readEfficiency(datedCurveRow) ??
      readEfficiency(curveRow);
    const peak = Number(peakEfficiency);
    const efficiency = dayEfficiency !== null
      ? dayEfficiency
      : Number.isFinite(peak) && peak >= 0
        ? peak
        : null;
    const rawOutput = planDay?.s ?? planDay?.sewing ??
      datedCurveRow?.output ?? curveRow?.output;
    const output = rawOutput === null || rawOutput === undefined || rawOutput === ''
      ? null
      : Number(rawOutput);
    const rawShiftHours = planDay?.h ?? planDay?.workingHoursPerDay ??
      datedCurveRow?.workingHoursPerDay ?? curveRow?.workingHoursPerDay;
    const parsedShiftHours = Number(rawShiftHours);
    return {
      efficiency,
      output: Number.isFinite(output) && output >= 0 ? output : null,
      shiftHours: Number.isInteger(parsedShiftHours) && parsedShiftHours >= 1 && parsedShiftHours <= 24
        ? parsedShiftHours
        : null
    };
  }

  function planManpowerForDate(row, booking, date) {
    const plan = row.plan || {};
    let summary = plan.plan_summary;
    if (typeof summary === 'string') {
      try {
        summary = JSON.parse(summary);
      } catch (error) {
        throw new Error(`Saved production plan summary is invalid: ${error.message}`);
      }
    }
    summary = summary && typeof summary === 'object' && !Array.isArray(summary) ? summary : {};
    const readCount = (source, keys) => {
      if (!source || typeof source !== 'object') return null;
      const key = keys.find(candidate =>
        Object.prototype.hasOwnProperty.call(source, candidate) &&
        source[candidate] !== null && source[candidate] !== undefined && source[candidate] !== ''
      );
      if (!key) return null;
      const count = Number(source[key]);
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(`Saved planned manpower for ${date} is invalid.`);
      }
      return count;
    };
    const roleTotal = (roles, fallback = {}) => {
      if (!roles || typeof roles !== 'object') return null;
      const counts = [
        readCount(roles, ['tailors']) ?? readCount(fallback, ['tailors']),
        readCount(roles, ['checkers']) ?? readCount(fallback, ['checkers']),
        readCount(roles, ['helpers']) ?? readCount(fallback, ['helpers']),
        readCount(roles, ['press', 'pressmen']) ?? readCount(fallback, ['press', 'pressmen'])
      ];
      return counts.some(count => count !== null)
        ? counts.reduce((total, count) => total + (count ?? 0), 0)
        : null;
    };
    const baseRoles = summary.baseRoleCounts || {};
    const savedBaseRoleTotal = roleTotal(baseRoles);
    const baseRoleTotal = savedBaseRoleTotal > 0 ? savedBaseRoleTotal : null;
    const configuredManpower = readCount(booking, ['configuredManpower']);
    const savedBaseManpower = readCount(summary, ['baseRoleManpower']);
    const plannedManpower = (savedBaseManpower > 0 ? savedBaseManpower : null) ??
      configuredManpower ??
      baseRoleTotal ??
      readCount(summary, ['plannedManpower']);
    const dateRoles = summary.dayRolesByDate?.[date];
    const scheduledDay = Array.isArray(summary.dailySchedule)
      ? summary.dailySchedule.find(day => String(day?.d || '').slice(0, 10) === date)
      : null;
    const scheduledManpowerByDate = summary.manpowerByDate &&
      typeof summary.manpowerByDate === 'object'
      ? summary.manpowerByDate[date]
      : null;
    const candidates = [
      roleTotal(dateRoles, baseRoles),
      roleTotal(scheduledDay?.roles, baseRoles),
      readCount(summary.manpowerByDate && { [date]: scheduledManpowerByDate }, [date]),
      readCount(scheduledDay, ['m']),
      plannedManpower
    ];
    for (const candidate of candidates) {
      if (candidate === null) continue;
      return window.dailyProductionActualsApi.resolveActualManpower(candidate, plannedManpower).value;
    }
    return null;
  }

  function rowIdentity(unitId, floorId, lineNumber) {
    return `${unitId}|${floorId}|${lineNumber}`;
  }

  async function loadData() {
    if (state.loading) {
      state.reloadRequested = true;
      return;
    }
    const root = getRoot();
    if (!root) return;
    const requestedFromDate = state.fromDate;
    const requestedToDate = state.toDate;
    if (!isValidISODate(requestedFromDate) || !isValidISODate(requestedToDate) ||
        requestedFromDate > requestedToDate) {
      showWarning('Choose a valid From/To date range. Start date cannot be after end date.');
      renderEmpty('Choose a valid From/To date range, then apply it.');
      return;
    }
    state.loading = true;
    state.warning = '';
    showWarning('');
    renderLoading();
    try {
      const companyId = window.tenantContext?.getCompanyId?.();
      if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
      const planner = window.ProductionPlanVsAllocation;
      if (!planner?.ensureReady || !planner?.load || !planner?.getPlannerContext) {
        throw new Error('Approved production planning data is unavailable. Refresh the application and retry.');
      }
      const reportApi = window.lineWipReportApi;
      if (!reportApi) throw new Error('Line WIP data service is unavailable. Refresh the application and retry.');
      await planner.ensureReady();
      await planner.load();
      const context = planner.getPlannerContext();
      if (!context?.data) {
        throw new Error('Production planning data could not be loaded. Open Production Plan Vs Allocation and verify its data first.');
      }
      const settingsPromise = reportApi.listLineSettings()
        .then(settings => ({ settings, error: '' }))
        .catch(error => ({ settings: [], error: error instanceof Error ? error.message : 'Line settings could not be loaded.' }));
      const unitsPromise = reportApi.listUnits();
      const [settingsResult, units] = await Promise.all([settingsPromise, unitsPromise]);
      state.units = units;
      const rows = datesInRange(requestedFromDate, requestedToDate)
        .flatMap(date => activeRowsForDate(context, date))
        .sort((left, right) => left.date.localeCompare(right.date) ||
          left.unitName.localeCompare(right.unitName) ||
          left.floorName.localeCompare(right.floorName) ||
          left.lineNumber - right.lineNumber);
      const unitIds = [...new Set(rows.map(row => row.unitId).filter(Boolean))];
      let actuals = [];
      if (rows.length) {
        try {
          const actualResult = await reportApi.listActualsForDateRange(
            unitIds,
            [...new Set(rows.map(row => row.allocationId))],
            requestedFromDate,
            requestedToDate
          );
          actuals = actualResult.rows;
          if (actualResult.warning) state.warning = actualResult.warning;
        } catch (error) {
          state.warning = error instanceof Error ? error.message : 'Daily tracking data could not be loaded.';
        }
      }
      if (settingsResult.error) {
        state.warning = state.warning
          ? `${state.warning} ${settingsResult.error}`
          : settingsResult.error;
      }
      if (requestedFromDate !== state.fromDate || requestedToDate !== state.toDate) {
        state.reloadRequested = true;
        return;
      }

      const settingsByLine = new Map(settingsResult.settings.map(setting => [
        rowIdentity(setting.unit_id, setting.floor_id, setting.line_number),
        setting
      ]));
      if (typeof window.dailyProductionActualsApi?.resolveActualManpower !== 'function') {
        throw new Error('Daily manpower resolver is unavailable. Refresh the application and retry.');
      }
      const actualsByBooking = new Map(actuals.map(actual => [
        [actual.unit_id, actual.floor_id, actual.line_number, actual.factory_allocation_id, actual.production_date].join('|'),
        actual
      ]));
      state.rows = rows.map(row => {
        const setting = settingsByLine.get(rowIdentity(row.unitId, row.floorId, row.lineNumber));
        const actual = actualsByBooking.get([
          row.unitId, row.floorId, row.lineNumber, row.allocationId, row.date
        ].join('|')) || null;
        const manpower = window.dailyProductionActualsApi.resolveActualManpower(
          actual?.actual_manpower,
          row.plannedManpower
        );
        return {
          ...row,
          section: setting?.report_section || 'LINE',
          actualManpower: manpower.value,
          actualManpowerWasOutlier: manpower.wasOutlier,
          actual,
          hourlyOutput: Array.from({ length: 12 }, (_, index) =>
            number(actual?.hourly_output?.[index])
          ),
          shiftHours: number(actual?.actual_hours, row.plannedShiftHours || 11)
        };
      });
      publishTodaysActualsToTv();
      const missingManpower = state.rows.filter(row => row.plannedManpower === null);
      if (missingManpower.length) {
        state.warning = [
          state.warning,
          `${missingManpower.length} line(s) have no saved date-wise or base role manpower in the production plan.`
        ].filter(Boolean).join(' ');
      }
      const outlierCount = state.rows.filter(row => row.actualManpowerWasOutlier).length;
      if (outlierCount) {
        state.warning = [
          state.warning,
          `${outlierCount} saved Actual MP value(s) exceeded 10× planned manpower; the report uses planned MP instead.`
        ].filter(Boolean).join(' ');
      }

      populateFilters(root);
      render();
      showWarning(state.warning);
    } catch (error) {
      state.rows = [];
      const message = error instanceof Error ? error.message : 'Line WIP report data could not be loaded.';
      showWarning(message);
      renderEmpty('Line WIP data could not be loaded. Check the message above and retry.');
    } finally {
      state.loading = false;
      if (state.reloadRequested) {
        state.reloadRequested = false;
        void loadData();
      }
    }
  }

  function populateFilters(root) {
    const unitSelect = root.querySelector('[data-lwip-unit]');
    const currentUnit = state.unitId;
    if (unitSelect) {
      unitSelect.replaceChildren(
        new Option('All Units', 'all'),
        ...state.units.map(unit => new Option(unit.unit_name, String(unit.id)))
      );
      unitSelect.value = state.units.some(unit => String(unit.id) === currentUnit)
        ? currentUnit
        : 'all';
      state.unitId = unitSelect.value;
    }
    const buyerSelect = root.querySelector('[data-lwip-buyer]');
    if (buyerSelect) {
      const buyers = [...new Set(state.rows.map(row => row.buyer).filter(Boolean))]
        .sort((left, right) => left.localeCompare(right));
      buyerSelect.replaceChildren(
        new Option('All Buyers', 'all'),
        ...buyers.map(buyer => new Option(buyer, buyer))
      );
      buyerSelect.value = buyers.includes(state.buyer) ? state.buyer : 'all';
      state.buyer = buyerSelect.value;
    }
  }

  function calculate(row) {
    const totalManpower = Math.max(0, number(row.actualManpower));
    const hourlyOutput = row.hourlyOutput.map(value => Math.max(0, number(value)));
    const productionHours = hourlyOutput.reduce((lastHour, value, index) =>
      value > 0 ? index + 1 : lastHour, 0);
    const todayOutput = hourlyOutput.reduce((sum, value) => sum + value, 0);
    const elapsedHours = Math.min(productionHours, number(state.completedHours, 11));
    const targetHours = number(row.plannedShiftHours, productionHours) || productionHours;
    const availableMinutes = Math.round(totalManpower * elapsedHours * 60);
    const eff100 = row.smv > 0
      ? Math.round(totalManpower * productionHours * 60 / row.smv)
      : 0;
    const todayPlanTarget = row.plannedOutput !== null && row.plannedOutput !== undefined
      ? Math.round(row.plannedOutput)
      : Math.round(eff100 * row.planEfficiency / 100);
    const hrTarget = targetHours > 0
      ? Math.round(todayPlanTarget / targetHours * 10) / 10
      : 0;
    const targetTillNow = targetHours > 0
      ? Math.round(hrTarget * elapsedHours)
      : 0;
    const tillTimeAverage = Math.round(todayOutput / Math.max(1, elapsedHours));
    const produceMinutes = Math.round(todayOutput * row.smv);
    return {
      totalManpower,
      productionHours,
      elapsedHours,
      hourlyOutput,
      eff100,
      todayPlanTarget,
      hrTarget,
      targetTillNow,
      todayOutput,
      tillTimeAverage,
      deviation: todayOutput - targetTillNow,
      achieveEfficiency: targetTillNow > 0
        ? Math.round(todayOutput / targetTillNow * 1000) / 10
        : 0,
      availableMinutes,
      produceMinutes,
      profitLoss: produceMinutes - availableMinutes,
      efficiency: availableMinutes > 0
        ? Math.round(produceMinutes / availableMinutes * 1000) / 10
        : 0
    };
  }

  function publishTodaysActualsToTv() {
    const today = todayISO();
    const records = state.rows.filter(row => row.date === today && row.actual).map(row => {
      const metrics = calculate(row);
      const roles = row.day?.dateRoleCounts || {};
      return {
        planned: true,
        unitId: row.unitId || row.line?.factoryId,
        floorId: row.line?.floorId,
        lineNo: row.lineNumber || row.line?.lineNumber,
        allocationId: row.allocationId || row.booking?.row?.id,
        styleCode: row.style,
        buyer: row.buyer,
        color: row.color,
        orderQty: row.orderQty ?? row.quantity,
        smv: row.smv,
        hourlyTarget: metrics.hrTarget,
        hourlyActual: metrics.hourlyOutput,
        todayOutput: metrics.todayOutput,
        actualManpower: row.actualManpower,
        manpower: {
          tailor: roles.tailors ?? row.booking?.tailors,
          helper: roles.helpers ?? row.booking?.helpers,
          checker: roles.checkers ?? row.booking?.checkers,
          pressman: roles.press ?? row.booking?.pressmen
        }
      };
    });
    if (!records.length) return;
    window.dispatchEvent(new CustomEvent('line-wip-hourly:updated', {
      detail: {
        companyId: String(window.tenantContext.getCompanyId()),
        productionDate: today,
        records
      }
    }));
  }

  function filteredRows() {
    const search = state.search.trim().toLocaleLowerCase();
    return state.rows.filter(row =>
      (state.unitId === 'all' || row.unitId === state.unitId) &&
      (state.buyer === 'all' || row.buyer === state.buyer) &&
      (!search || [
        row.lineNumber, row.style, row.color, row.buyer, row.description, row.unitName
      ].some(value => String(value || '').toLocaleLowerCase().includes(search)))
    );
  }

  function renderRow(row) {
    const metrics = calculate(row);
    const styleText = row.color ? `${row.style} · ${row.color}` : row.style;
    const cells = [
      `<td class="line-wip-sticky-col line-wip-sticky-col--one"><strong>${escapeHtml(row.lineNumber)}</strong><small class="line-wip-row-date">${escapeHtml(formatDate(row.date))}</small></td>`,
      `<td class="line-wip-sticky-col line-wip-sticky-col--two">${escapeHtml(styleText)}</td>`,
      `<td>${escapeHtml(row.buyer || '—')}</td>`,
      `<td>${escapeHtml(row.description || '—')}</td>`,
      `<td>${formatNumber(row.orderQty)}</td>`,
      `<td>${formatNumber(row.smv, 2)}</td>`,
      `<td>${formatNumber(row.actualManpower)}</td>`,
      `<td>${formatNumber(metrics.eff100)}</td>`,
      `<td>${row.hasPlanEfficiency ? `${formatNumber(row.planEfficiency)}%` : '—'}</td>`,
      `<td>${formatNumber(row.runDay)}</td>`,
      `<td>${formatDate(row.loadingDate)}</td>`,
      `<td>${formatNumber(metrics.todayPlanTarget)}</td>`,
      `<td>${formatNumber(metrics.productionHours)}</td>`,
      `<td>${formatNumber(metrics.hrTarget, 1)}</td>`,
      `<td>${formatNumber(metrics.tillTimeAverage)}</td>`,
      `<td>${formatNumber(metrics.targetTillNow)}</td>`,
      ...metrics.hourlyOutput.map(value => `<td>${formatNumber(value)}</td>`),
      `<td>${formatNumber(metrics.todayOutput)}</td>`,
      `<td>${formatNumber(metrics.deviation)}</td>`,
      `<td>${formatNumber(metrics.achieveEfficiency, 1)}%</td>`,
      `<td>${formatNumber(metrics.availableMinutes)}</td>`,
      `<td>${formatNumber(metrics.produceMinutes)}</td>`,
      `<td class="${metrics.profitLoss >= 0 ? 'line-wip-positive' : 'line-wip-negative'}">${formatNumber(metrics.profitLoss)}</td>`,
      `<td>${formatNumber(metrics.efficiency, 1)}%</td>`
    ];
    return `<tr data-lwip-row="${escapeHtml(row.key)}">${cells.join('')}</tr>`;
  }

  function totalsRow(rows, section, date) {
    const calculated = rows.map(row => ({ row, metrics: calculate(row) }));
    const sum = key => calculated.reduce((total, item) => total + number(item.metrics[key]), 0);
    const sumRow = Array(35).fill('<td></td>');
    const totalOrderQty = calculated.reduce((total, item) => total + item.row.orderQty, 0);
    const weightedSmv = totalOrderQty
      ? calculated.reduce((total, item) => total + item.row.smv * item.row.orderQty, 0) / totalOrderQty
      : 0;
    const totalOutput = sum('todayOutput');
    const totalTarget = sum('targetTillNow');
    const totalAvailable = sum('availableMinutes');
    const totalProduced = sum('produceMinutes');
    const totalRequired = calculated.reduce((total, item) => total + number(item.row.actualManpower), 0);
    const totalCapacityOutput = sum('eff100');
    const totalPlanEff = totalCapacityOutput
      ? sum('todayPlanTarget') / totalCapacityOutput * 100
      : 0;
    const totalElapsedHours = sum('elapsedHours');
    const values = {
      0: `<strong>G.TOTAL${date ? ` · ${escapeHtml(formatDate(date))}` : ''}${section ? ` · ${escapeHtml(section)}` : ''}</strong>`,
      4: `<strong>${formatNumber(totalOrderQty)}</strong>`,
      5: `<strong>${formatNumber(weightedSmv, 2)}</strong>`,
      6: `<strong>${formatNumber(totalRequired)}</strong>`,
      7: `<strong>${formatNumber(sum('eff100'))}</strong>`,
      8: `<strong>${formatNumber(totalPlanEff, 1)}%</strong>`,
      11: `<strong>${formatNumber(sum('todayPlanTarget'))}</strong>`,
      12: `<strong>${formatNumber(Math.max(0, ...calculated.map(item => item.metrics.productionHours)))}</strong>`,
      13: `<strong>${formatNumber(sum('hrTarget'), 1)}</strong>`,
      14: `<strong>${formatNumber(Math.round(totalOutput / Math.max(1, totalElapsedHours)))}</strong>`,
      15: `<strong>${formatNumber(totalTarget)}</strong>`,
      28: `<strong>${formatNumber(totalOutput)}</strong>`,
      29: `<strong>${formatNumber(totalOutput - totalTarget)}</strong>`,
      30: `<strong>${formatNumber(totalTarget > 0 ? Math.round(totalOutput / totalTarget * 1000) / 10 : 0, 1)}%</strong>`,
      31: `<strong>${formatNumber(totalAvailable)}</strong>`,
      32: `<strong>${formatNumber(totalProduced)}</strong>`,
      33: `<strong>${formatNumber(totalProduced - totalAvailable)}</strong>`,
      34: `<strong>${formatNumber(totalAvailable > 0 ? Math.round(totalProduced / totalAvailable * 1000) / 10 : 0, 1)}%</strong>`
    };
    for (let hour = 0; hour < 12; hour += 1) {
      values[16 + hour] = `<strong>${formatNumber(calculated.reduce((total, item) => total + item.metrics.hourlyOutput[hour], 0))}</strong>`;
    }
    Object.entries(values).forEach(([index, value]) => { sumRow[Number(index)] = `<td>${value}</td>`; });
    return `<tr class="line-wip-total">${sumRow.join('')}</tr>`;
  }

  function exportData() {
    const headers = [
      'Section', 'Unit', 'Date', 'Line No', 'Style / Color', 'Buyer', 'Description',
      'Order Qty', 'SMV @ 100%', 'Actual MP',
      '100% Capacity Output (Pcs)', 'Plan L Curve Eff%', 'Run Day', 'Loading Date', 'Today Plan Target',
      'Production Hrs', 'Hr Target', 'Till Time Avg', 'Target Plan Till Now',
      ...Array.from({ length: 12 }, (_, index) => `H${index + 1}`),
      'Today Output', 'Live Variance (Pcs)', 'Target Achievement %', 'Available Minutes', 'Produce Minutes',
      'Profit/Loss (Minutes)', 'Actual SMV Efficiency %'
    ];
    const rows = filteredRows().map(row => {
      const metrics = calculate(row);
      return [
        row.section, row.unitName, formatDate(row.date), row.lineNumber,
        row.color ? `${row.style} · ${row.color}` : row.style,
        row.buyer, row.description, row.orderQty, row.smv,
        row.actualManpower,
        metrics.eff100, row.planEfficiency, row.runDay, row.loadingDate,
        metrics.todayPlanTarget, metrics.productionHours, metrics.hrTarget,
        metrics.tillTimeAverage, metrics.targetTillNow, ...metrics.hourlyOutput,
        metrics.todayOutput, metrics.deviation, metrics.achieveEfficiency,
        metrics.availableMinutes, metrics.produceMinutes, metrics.profitLoss,
        metrics.efficiency
      ];
    });
    if (!rows.length) {
      notify('There are no visible Line WIP rows to download.', 'info');
      return null;
    }
    return { headers, rows };
  }

  function safeFilename(extension) {
    const company = document.querySelector('.brand-name')?.textContent?.trim() || 'line-wip';
    const safeCompany = company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'line-wip';
    return `${safeCompany}-${state.fromDate}-to-${state.toDate}.${extension}`;
  }

  function downloadCsv() {
    const data = exportData();
    if (!data) return;
    const cell = value => {
      let text = String(value ?? '');
      if (typeof value === 'string' && /^[\t\r ]*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = `\uFEFF${[data.headers, ...data.rows].map(row => row.map(cell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = safeFilename('csv');
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Line WIP CSV downloaded.', 'success');
  }

  function downloadExcel() {
    const data = exportData();
    if (!data) return;
    if (!window.XLSX?.utils || typeof window.XLSX.writeFile !== 'function') {
      notify('Excel download is unavailable because the workbook library did not load.', 'error');
      return;
    }
    const workbook = window.XLSX.utils.book_new();
    const worksheet = window.XLSX.utils.aoa_to_sheet([data.headers, ...data.rows]);
    window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Line WIP');
    window.XLSX.writeFile(workbook, safeFilename('xlsx'));
    notify('Line WIP Excel file downloaded.', 'success');
  }

  function downloadPdf() {
    const data = exportData();
    if (!data) return;
    const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
    if (typeof JsPDF !== 'function') {
      notify('PDF download is unavailable because jsPDF did not load.', 'error');
      return;
    }
    try {
      const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
      if (typeof doc.autoTable !== 'function') {
        notify('PDF download is unavailable because the table plugin did not load.', 'error');
        return;
      }
      const companyName = document.querySelector('.brand-name')?.textContent?.trim() || '';
      const reportTitle = `${companyName ? `${companyName} — ` : ''}Line WIP, Eff% & Hourly Tracking Report`;
      const reportFilters = `Dates: ${reportPeriodLabel()} | Unit: ${state.unitId === 'all' ? 'All Units' : getRoot()?.querySelector('[data-lwip-unit]')?.selectedOptions?.[0]?.textContent || ''} | Buyer: ${state.buyer === 'all' ? 'All Buyers' : state.buyer}`;
      const pdfHeaders = [
        'Section', 'Unit', 'Date', 'Line', 'Style / Color', 'Buyer', 'Description',
        'Order Qty', 'SMV', 'Actual MP', '100% Out', 'Plan Eff%', 'Run Day',
        'Load Date', 'Today Plan', 'Prod Hrs', 'Hr Target', 'Till Avg',
        'Target Now', ...Array.from({ length: 12 }, (_, index) => `H${index + 1}`),
        'Today Out', 'Live Var.', 'Target Ach.%', 'Avl. Min', 'Produce Min',
        'P/L Min', 'SMV Eff.%'
      ];
      const columnWidths = [
        11, 17, 12, 8, 18, 14, 16, 12, 8, 9, 15, 12, 8, 13, 12, 8, 9, 10, 12,
        ...Array(12).fill(6),
        12, 12, 10, 11, 11, 12, 10
      ];
      const columnStyles = {};
      columnWidths.forEach((cellWidth, index) => {
        columnStyles[index] = { cellWidth };
      });
      doc.setFontSize(9);
      doc.text(reportTitle, 6, 9);
      doc.setFontSize(7);
      doc.text(reportFilters, 6, 14);
      doc.autoTable({
        head: [pdfHeaders],
        body: data.rows,
        startY: 18,
        margin: { top: 18, right: 6, bottom: 6, left: 6 },
        tableWidth: 'wrap',
        theme: 'grid',
        styles: {
          fontSize: 4,
          cellPadding: { top: 0.7, right: 0.35, bottom: 0.7, left: 0.35 },
          minCellHeight: 5,
          overflow: 'ellipsize',
          valign: 'middle',
          lineWidth: 0.1,
          lineColor: [209, 213, 219]
        },
        headStyles: {
          fillColor: [31, 41, 55],
          fontSize: 4,
          minCellHeight: 6,
          overflow: 'ellipsize',
          halign: 'center'
        },
        columnStyles
      });
      doc.save(safeFilename('pdf'));
      notify('Line WIP PDF downloaded.', 'success');
    } catch (error) {
      notify(`PDF download failed: ${error instanceof Error ? error.message : 'Please try again.'}`, 'error');
    }
  }

  function guideRoleBreakdown(row) {
    let summary = row.booking?.row?.plan?.plan_summary;
    if (typeof summary === 'string') {
      try {
        summary = JSON.parse(summary);
      } catch (error) {
        throw new Error(`Saved production plan summary is invalid: ${error.message}`);
      }
    }
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return 'not saved';
    const roles = {
      ...(summary.baseRoleCounts || {}),
      ...(summary.dayRolesByDate?.[row.date] || {})
    };
    const counts = [
      roles.tailors,
      roles.checkers,
      roles.helpers,
      roles.press ?? roles.pressmen
    ];
    return counts.some(value => value !== null && value !== undefined && value !== '')
      ? counts.map(value => formatNumber(number(value))).join(' / ')
      : 'not saved';
  }

  function refreshCalculationGuide() {
    const root = getRoot();
    const row = filteredRows()[0];
    if (!root) return;
    const example = {};
    if (row) {
      const metrics = calculate(row);
      const companyName = document.querySelector('.brand-name')?.textContent?.trim() || '—';
      const variance = metrics.deviation > 0
        ? `+${formatNumber(metrics.deviation)}`
        : formatNumber(metrics.deviation);
      example.company = companyName;
      example.lineDate = `Line ${row.lineNumber} · ${formatDate(row.date)} · Run Day ${row.runDay}`;
      example.styleBuyer = [
        row.color ? `${row.style} · ${row.color}` : row.style,
        row.buyer,
        row.description
      ].filter(Boolean).join(' · ');
      example.orderSmv = `${formatNumber(row.orderQty)} pcs · SMV ${formatNumber(row.smv, 2)}`;
      example.manpower = `${formatNumber(row.actualManpower)} MP (${guideRoleBreakdown(row)})`;
      example.hoursEff = `${formatNumber(metrics.productionHours)} hrs · ${formatNumber(row.planEfficiency, 1)}%`;
      example.targets = `${formatNumber(metrics.todayPlanTarget)} · ${formatNumber(metrics.hrTarget, 1)} · ${formatNumber(metrics.targetTillNow)}`;
      example.hourly = `H1–H8: ${metrics.hourlyOutput.slice(0, 8).map(value => formatNumber(value)).join(', ')} · H9–H12: ${metrics.hourlyOutput.slice(8).map(value => formatNumber(value)).join(', ')}`;
      example.output = `${formatNumber(metrics.todayOutput)} · ${variance} · ${formatNumber(metrics.achieveEfficiency, 1)}%`;
      example.minutes = `${formatNumber(metrics.availableMinutes)} · ${formatNumber(metrics.produceMinutes)}`;
      example.efficiency = `${formatNumber(metrics.profitLoss)} · ${formatNumber(metrics.efficiency, 1)}%`;
    } else {
      [
        'company', 'lineDate', 'styleBuyer', 'orderSmv', 'manpower',
        'hoursEff', 'targets', 'hourly', 'output', 'minutes', 'efficiency'
      ].forEach(key => { example[key] = 'No visible report row'; });
    }
    root.querySelectorAll('[data-lwip-guide-example]').forEach(element => {
      element.textContent = example[element.dataset.lwipGuideExample] || '—';
    });
  }

  function openCalculationGuide() {
    const guide = getRoot()?.querySelector('[data-lwip-guide]');
    if (!guide) {
      notify('Calculation Guide is unavailable. Refresh the report and try again.', 'error');
      return;
    }
    if (typeof guide.showModal !== 'function') {
      notify('This browser does not support the Calculation Guide dialog.', 'error');
      return;
    }
    refreshCalculationGuide();
    guide.showModal();
  }

  function printCalculationGuide() {
    const guide = getRoot()?.querySelector('[data-lwip-guide]');
    if (!guide?.open) return;
    const cleanup = () => document.body.classList.remove('line-wip-guide-printing');
    window.addEventListener('afterprint', cleanup, { once: true });
    document.body.classList.add('line-wip-guide-printing');
    try {
      window.print();
    } catch (error) {
      cleanup();
      window.removeEventListener('afterprint', cleanup);
      notify(`Guide printing failed: ${error instanceof Error ? error.message : 'Please try again.'}`, 'error');
    }
  }

  function renderEmpty(message) {
    const body = getRoot()?.querySelector('[data-lwip-rows]');
    if (body) body.innerHTML = `<tr><td colspan="35" class="line-wip-empty">${escapeHtml(message)}</td></tr>`;
  }

  function renderLoading() {
    renderEmpty('Loading approved bookings and daily tracking data…');
  }

  function render() {
    const root = getRoot();
    const body = root?.querySelector('[data-lwip-rows]');
    if (!root || !body) return;
    const visible = filteredRows();
    if (!visible.length) {
      renderEmpty(state.rows.length
        ? 'No rows match the selected filters.'
        : `No approved line booking is scheduled between ${reportPeriodLabel()}.`);
      root.querySelector('[data-lwip-overall-efficiency]').textContent = '—';
      return;
    }
    const dates = [...new Set(visible.map(row => row.date))].sort();
    const sections = ['LINE', 'PART_RATE'];
    const rowsHtml = dates.map(date => sections.map(section => {
      const group = visible.filter(row => row.date === date && row.section === section);
      if (!group.length) return '';
      const divider = section === 'PART_RATE'
        ? `<tr class="line-wip-section-divider"><td colspan="35">${escapeHtml(formatDate(date))} · PART RATE</td></tr>`
        : '';
      return `${divider}${group.map(renderRow).join('')}${totalsRow(group, section, date)}`;
    }).join('')).join('');
    body.innerHTML = rowsHtml;
    const totals = visible.map(calculate);
    const available = totals.reduce((sum, metrics) => sum + metrics.availableMinutes, 0);
    const produced = totals.reduce((sum, metrics) => sum + metrics.produceMinutes, 0);
    root.querySelector('[data-lwip-overall-efficiency]').textContent =
      `${formatNumber(available > 0 ? Math.round(produced / available * 1000) / 10 : 0, 1)}%`;
  }

  function bindEvents(root) {
    root.querySelector('[data-lwip-guide-open]')?.addEventListener('click', openCalculationGuide);
    root.querySelectorAll('[data-lwip-guide-close]').forEach(button => {
      button.addEventListener('click', () => root.querySelector('[data-lwip-guide]')?.close());
    });
    root.querySelector('[data-lwip-guide-print]')?.addEventListener('click', printCalculationGuide);
    root.querySelector('[data-lwip-guide]')?.addEventListener('click', event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    });
    root.querySelectorAll('[data-lwip-export]').forEach(button => {
      button.addEventListener('click', () => {
        const type = button.dataset.lwipExport;
        if (type === 'csv') downloadCsv();
        else if (type === 'excel') downloadExcel();
        else if (type === 'pdf') downloadPdf();
      });
    });
    root.querySelector('[data-lwip-apply-range]')?.addEventListener('click', () => {
      const fromDate = root.querySelector('[data-lwip-from]')?.value || '';
      const toDate = root.querySelector('[data-lwip-to]')?.value || '';
      if (!isValidISODate(fromDate) || !isValidISODate(toDate)) {
        showWarning('Choose valid From and To dates.');
        return;
      }
      if (fromDate > toDate) {
        showWarning('From date cannot be after To date.');
        return;
      }
      state.fromDate = fromDate;
      state.toDate = toDate;
      updateHeader(root);
      showWarning('');
      loadData();
    });
    root.querySelector('[data-lwip-unit]')?.addEventListener('change', event => {
      state.unitId = event.target.value;
      updateHeader(root);
      render();
    });
    root.querySelector('[data-lwip-buyer]')?.addEventListener('change', event => {
      state.buyer = event.target.value;
      render();
    });
    root.querySelector('[data-lwip-completed-hours]')?.addEventListener('change', event => {
      state.completedHours = number(event.target.value, 11);
      render();
    });
    root.querySelector('[data-lwip-search]')?.addEventListener('input', event => {
      state.search = event.target.value;
      render();
    });
    root.querySelector('[data-lwip-fallback-close]')?.addEventListener('click', () => {
      root.querySelector('[data-lwip-fallback]').hidden = true;
    });
    root.querySelector('[data-lwip-toast-close]')?.addEventListener('click', () => {
      root.querySelector('[data-lwip-toast]').hidden = true;
    });
    root.querySelector('[data-lwip-reset]')?.addEventListener('click', () => {
      const today = todayISO();
      root.querySelector('[data-lwip-from]').value = today;
      root.querySelector('[data-lwip-to]').value = today;
      root.querySelector('[data-lwip-completed-hours]').value = '11';
      root.querySelector('[data-lwip-unit]').value = 'all';
      root.querySelector('[data-lwip-buyer]').value = 'all';
      root.querySelector('[data-lwip-search]').value = '';
      state.fromDate = today;
      state.toDate = today;
      state.completedHours = 11;
      state.unitId = 'all';
      state.buyer = 'all';
      state.search = '';
      updateHeader(root);
      loadData();
    });
    root.querySelector('[data-lwip-back]')?.addEventListener('click', () => {
      root.style.display = 'none';
      const reports = document.getElementById('reports-section');
      if (reports) reports.style.display = 'block';
      const reportsCards = document.getElementById('reportsCards');
      if (reportsCards) reportsCards.style.display = 'grid';
      const pageHeader = reports?.querySelector('.page-header');
      if (pageHeader) pageHeader.style.display = 'block';
    });
  }

  async function load() {
    const root = getRoot();
    if (!root) return;
    try {
      if (!state.initialized) {
        const response = await fetch('screens/line-wip-efficiency-hourly-report.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Could not load Line WIP report screen (${response.status}).`);
        root.innerHTML = await response.text();
        bindEvents(root);
        state.initialized = true;
      }
      const today = todayISO();
      const fromInput = root.querySelector('[data-lwip-from]');
      const toInput = root.querySelector('[data-lwip-to]');
      if (!fromInput.value) fromInput.value = today;
      if (!toInput.value) toInput.value = fromInput.value;
      state.fromDate = fromInput.value;
      state.toDate = toInput.value;
      state.completedHours = number(root.querySelector('[data-lwip-completed-hours]')?.value, 11);
      updateHeader(root);
      await loadData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Line WIP report could not be loaded.';
      showWarning(message);
      renderEmpty(message);
    }
  }

  window.LineWipEfficiencyHourlyReport = { load };
})();
