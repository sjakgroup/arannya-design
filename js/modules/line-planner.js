/* Smart Drag & Drop Line Planner — engine + UI scaffold.
 * Works on top of ProductionPlanVsAllocation's lineInventory/rows.
 * Phase 1: line identity helpers, schedule engine, snapshot/undo,
 * conflict + gap-fill math, Hold/Replan queue panel + KPI strip.
 */
(function() {
  'use strict';

  /* ================= Line identity (single source of truth) ================= */

  function parseLineNumber(value) {
    const match = String(value ?? '').match(/\d+/);
    const number = match ? Number(match[0]) : NaN;
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  function formatLineList(lineNumbers) {
    return (Array.isArray(lineNumbers) ? lineNumbers : [])
      .map(parseLineNumber).filter(Boolean)
      .sort((a, b) => a - b)
      .map(n => `Line ${String(n).padStart(2, '0')}`)
      .join(', ');
  }

  function replaceSourceLineNumber(lineNumbers, sourceLineNumber, targetLineNumber) {
    const source = parseLineNumber(sourceLineNumber);
    const target = parseLineNumber(targetLineNumber);
    const current = [...new Set((Array.isArray(lineNumbers) ? lineNumbers : [])
      .map(parseLineNumber).filter(Boolean))];
    if (!source || !target || !current.includes(source)) {
      throw new Error('The dragged source line is not part of this allocation.');
    }
    if (current.includes(target)) {
      throw new Error('Choose a target line that is not already assigned to this allocation.');
    }
    return current.map(lineNumber => lineNumber === source ? target : lineNumber)
      .sort((a, b) => a - b);
  }

  // Canonical factory_name format consumed by allocationLineNumbers() in
  // production-plan-vs-allocation.js and the DB conflict regexes.
  function formatFactoryName({ unitName, floorName, lineNumbers }) {
    const lines = formatLineList(lineNumbers);
    if (!lines) return String(unitName || '');
    const floor = String(floorName || '').trim();
    return `${unitName} (${floor}: ${lines})`;
  }

  // Mirror of allocationLineNumbers() regexes so planner math matches
  // what the existing gantt/conflict code will see after a save.
  function lineNumbersFromFactoryName(factoryName) {
    const values = [];
    const raw = String(factoryName || '');
    const rangePattern = /\bLines?\s+0*(\d+)\s*(?:-|–|to)\s*0*(\d+)\b/gi;
    let rangeMatch;
    while ((rangeMatch = rangePattern.exec(raw))) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (end >= start && end - start <= 100) {
        for (let line = start; line <= end; line += 1) values.push(line);
      }
    }
    values.push(...(raw.match(/\bLine\s+0*\d+\b/gi) || []));
    return [...new Set(values.map(parseLineNumber).filter(Boolean))];
  }

  /* ================= Dates ================= */

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseISODate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').slice(0, 10));
    if (!match) return null;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  function addDaysISO(iso, days) {
    const date = parseISODate(iso);
    if (!date) return null;
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function diffDaysISO(fromISO, toISO) {
    const from = parseISODate(fromISO);
    const to = parseISODate(toISO);
    if (!from || !to) return null;
    return Math.round((to - from) / 86400000);
  }

  function normalizeWorkingHours(value, fallback = 8) {
    const hours = Number(value ?? fallback);
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) {
      throw new Error('Working hours per day must be a whole number from 1 to 24.');
    }
    return hours;
  }

  function normalizeDateWorkingHours(value) {
    if (value === undefined || value === null) return {};
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Per-date working hours must be a date-to-hours map.');
    }
    return Object.fromEntries(Object.entries(value).map(([date, hours]) => {
      const parsed = parseISODate(date);
      if (!parsed || toISODate(parsed) !== date) {
        throw new Error(`Per-date working hours contain an invalid date: ${date}.`);
      }
      return [date, normalizeWorkingHours(hours)];
    }));
  }

  function normalizeDateManpower(value) {
    if (value === undefined || value === null) return {};
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Per-date manpower must be a date-to-people map.');
    }
    return Object.fromEntries(Object.entries(value).map(([date, rawCount]) => {
      const parsed = parseISODate(date);
      const count = Number(rawCount);
      if (!parsed || toISODate(parsed) !== date) {
        throw new Error(`Per-date manpower contains an invalid date: ${date}.`);
      }
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(`Per-date manpower for ${date} must be a non-negative whole number.`);
      }
      return [date, count];
    }));
  }

  function normalizeRoleCounts(value, fallback = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Role-wise manpower must be an object with Tailors, Checkers, Helpers, and Press counts.');
    }
    const rawCounts = {
      tailors: value.tailors ?? fallback.tailors ?? 0,
      checkers: value.checkers ?? fallback.checkers ?? 0,
      helpers: value.helpers ?? fallback.helpers ?? 0,
      press: value.press ?? value.pressmen ?? fallback.press ?? fallback.pressmen ?? 0
    };
    return Object.fromEntries(Object.entries(rawCounts).map(([role, rawCount]) => {
      const count = Number(rawCount);
      if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error(`${role} count must be a non-negative whole number.`);
      }
      return [role, count];
    }));
  }

  function roleCountTotal(roles) {
    return ['tailors', 'checkers', 'helpers', 'press']
      .reduce((sum, role) => sum + (Number(roles?.[role]) || 0), 0);
  }

  function normalizeDateRoleMap(value, fallbackRoles = {}) {
    if (value === undefined || value === null) return {};
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Per-date role-wise manpower must be a date-to-role-count map.');
    }
    return Object.fromEntries(Object.entries(value).map(([date, roles]) => {
      const parsed = parseISODate(date);
      if (!parsed || toISODate(parsed) !== date) {
        throw new Error(`Per-date role-wise manpower contains an invalid date: ${date}.`);
      }
      return [date, normalizeRoleCounts(roles, fallbackRoles)];
    }));
  }

  function remapDateWorkingHours(plan, summary, overrides, startISO, calendar) {
    const previousStart = String(summary.sewingStartDate || plan?.start_date || '').slice(0, 10);
    if (!Object.keys(overrides).length || !previousStart || previousStart === startISO) {
      return overrides;
    }
    const previousDays = (Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [])
      .filter(day => Number(day?.w ?? 0) !== 0 || Number(day?.s || day?.sewing || 0) > 0)
      .sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
    const dayByDate = new Map(previousDays.map((day, index) => [String(day.d || ''), index + 1]));
    const mapped = {};
    for (const [date, hours] of Object.entries(overrides)) {
      const productionDay = dayByDate.get(date);
      if (!productionDay) {
        mapped[date] = hours;
        continue;
      }
      const cursor = parseISODate(startISO);
      let workingDay = 0;
      for (let calendarDay = 0; calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, calendar)) workingDay += 1;
        if (workingDay === productionDay) {
          mapped[toISODate(cursor)] = hours;
          break;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return mapped;
  }

  function remapDateManpower(plan, summary, overrides, startISO, calendar) {
    const previousStart = String(summary.sewingStartDate || plan?.start_date || '').slice(0, 10);
    if (!Object.keys(overrides).length || !previousStart || previousStart === startISO) {
      return overrides;
    }
    const previousDays = (Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [])
      .filter(day => Number(day?.w ?? 0) !== 0 || Number(day?.s || day?.sewing || 0) > 0)
      .sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
    const dayByDate = new Map(previousDays.map((day, index) => [String(day.d || ''), index + 1]));
    const mapped = {};
    for (const [date, count] of Object.entries(overrides)) {
      const productionDay = dayByDate.get(date);
      if (!productionDay) {
        mapped[date] = count;
        continue;
      }
      const cursor = parseISODate(startISO);
      let workingDay = 0;
      for (let calendarDay = 0; calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, calendar)) workingDay += 1;
        if (workingDay === productionDay) {
          mapped[toISODate(cursor)] = count;
          break;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return mapped;
  }

  function remapDateRoleMap(plan, summary, overrides, startISO, calendar) {
    const previousStart = String(summary.sewingStartDate || plan?.start_date || '').slice(0, 10);
    if (!Object.keys(overrides).length || !previousStart || previousStart === startISO) {
      return overrides;
    }
    const previousDays = (Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [])
      .filter(day => Number(day?.w ?? 0) !== 0 || Number(day?.s || day?.sewing || 0) > 0)
      .sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
    const dayByDate = new Map(previousDays.map((day, index) => [String(day.d || ''), index + 1]));
    const mapped = {};
    for (const [date, roles] of Object.entries(overrides)) {
      const productionDay = dayByDate.get(date);
      if (!productionDay) {
        mapped[date] = roles;
        continue;
      }
      const cursor = parseISODate(startISO);
      let workingDay = 0;
      for (let calendarDay = 0; calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, calendar)) workingDay += 1;
        if (workingDay === productionDay) {
          mapped[toISODate(cursor)] = roles;
          break;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return mapped;
  }

  function populateWorkingHoursSelect(select, value = 8) {
    if (!select) return;
    const selectedHours = normalizeWorkingHours(value, 8);
    select.replaceChildren(...Array.from({ length: 24 }, (_, index) => {
      const hours = index + 1;
      const label = hours === 8 ? '8h · Standard'
        : hours === 10 || hours === 12 ? `${hours}h · Overtime`
          : `${hours}h`;
      return new Option(label, String(hours));
    }));
    select.value = String(selectedHours);
  }

  function resolveWorkingCalendar(plan, overrides = {}) {
    const summary = normalizedPlanSummary(plan);
    const holidays = Array.isArray(overrides.holidayDates)
      ? overrides.holidayDates
      : Array.isArray(summary.holidayDates) ? summary.holidayDates : [];
    return {
      includeSundays: typeof overrides.includeSundays === 'boolean'
        ? overrides.includeSundays
        : typeof plan?.include_sundays === 'boolean'
          ? plan.include_sundays
          : typeof plan?.includeSundays === 'boolean'
            ? plan.includeSundays
            : summary.includeSundays === true,
      includeHolidays: typeof overrides.includeHolidays === 'boolean'
        ? overrides.includeHolidays
        : summary.includeHolidays === true,
      holidayDates: [...new Set(holidays.map(value => String(value || '').slice(0, 10))
        .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort()
    };
  }

  function isWorkingDate(date, calendar) {
    const key = toISODate(date);
    if (date.getDay() === 0 && !calendar.includeSundays) return false;
    if (calendar.holidayDates.includes(key) && !calendar.includeHolidays) return false;
    return true;
  }

  function nextWorkingDateAfter(dateISO, calendar) {
    const cursor = parseISODate(dateISO);
    if (!cursor) throw new Error('A valid date is required to find the next working day.');
    cursor.setDate(cursor.getDate() + 1);
    for (let count = 0; count < 4000; count += 1) {
      if (isWorkingDate(cursor, calendar)) return toISODate(cursor);
      cursor.setDate(cursor.getDate() + 1);
    }
    throw new Error('The next working date could not be calculated.');
  }

  /* ================= Schedule engine =================
   * Reuses ProductionLearningCurve for the sewing ramp, then applies
   * cutting lead (cutting_wip_days working days before sewing start),
   * finishing lag (finishing_wip_days), optional fabric lots gating and
   * per-day labor cost → CPP. Mirrors block-13.js calculateProductionPlan.
   */
  function computeSchedule(options) {
    const orderQuantity = Number(options.orderQuantity);
    if (!Number.isInteger(orderQuantity) || orderQuantity <= 0) {
      throw new Error('A positive whole order quantity is required.');
    }
    const startDate = String(options.startDate || '');
    if (!parseISODate(startDate)) throw new Error('A valid start date is required.');

    const cuttingWipDays = Math.max(0, Number(options.cuttingWipDays ?? 3) || 0);
    const finishingWipDays = Math.max(0, Number(options.finishingWipDays ?? 3) || 0);
    const workingCalendar = resolveWorkingCalendar(options.plan, options);
    const dailyLaborCost = Number(options.dailyLaborCost) || 0; // ₹/day on the line

    // Cutting lead: cutWip working days before sewing start.
    const sewStart = parseISODate(startDate);
    const cutStart = new Date(sewStart);
    let cutDaysCount = 0;
    while (cutDaysCount < cuttingWipDays) {
      cutStart.setDate(cutStart.getDate() - 1);
      if (isWorkingDate(cutStart, workingCalendar)) cutDaysCount += 1;
    }
    const cuttingStartDate = toISODate(cutStart);

    // Sewing ramp via the shared learning-curve engine.
    const peakDailyOutput = options.peakDailyOutput === undefined || options.peakDailyOutput === null
      ? null : Number(options.peakDailyOutput);
    const capacity100 = options.dailyCapacityAt100Percent === undefined || options.dailyCapacityAt100Percent === null
      ? null : Number(options.dailyCapacityAt100Percent);
    const curveOptions = {
      startDate,
      orderQuantity,
      includeSundays: workingCalendar.includeSundays,
      includeHolidays: workingCalendar.includeHolidays,
      holidayDates: workingCalendar.holidayDates,
      peakEfficiencyPercent: Number(options.peakEfficiencyPercent) || 60,
      daysToPeak: Number(options.daysToPeak) || 4,
      efficiencyOverrides: options.efficiencyOverrides || {}
    };
    if (capacity100 !== null) curveOptions.dailyCapacityAt100Percent = capacity100;
    else curveOptions.peakDailyOutput = peakDailyOutput;
    const sewingRows = window.ProductionLearningCurve.build(curveOptions);

    // Fabric lots: cumulative arrived pcs cap daily cutting (lot-wise mode).
    const lots = Array.isArray(options.fabricLots) ? options.fabricLots : [];
    function fabricAvailableOn(dateKey) {
      if (!lots.length) return Infinity;
      return lots.reduce((sum, lot) => {
        const arrival = String(lot.arrival_date || lot.arrivalDate || '').slice(0, 10);
        const qty = Number(lot.qty ?? lot.quantity) || 0;
        return arrival && arrival <= dateKey ? sum + qty : sum;
      }, 0);
    }

    // Build day-by-day schedule: c = cutting pcs, s = sewing pcs, f = finishing pcs.
    const dailySchedule = [];
    const sewByDate = new Map(sewingRows.map(row => [toISODate(row.date), row]));
    // Calendar span: cutting start → finishing end of last sewing day.
    const firstSew = sewingRows[0];
    const lastSew = sewingRows[sewingRows.length - 1];
    const spanStart = parseISODate(cuttingStartDate);
    const spanEnd = new Date(lastSew.date);
    spanEnd.setDate(spanEnd.getDate() + finishingWipDays + 1);

    let cumulativeCut = 0;
    let cumulativeSew = 0;
    let cumulativeFin = 0;
    const cursor = new Date(spanStart);
    while (cursor <= spanEnd && dailySchedule.length < 4000) {
      const key = toISODate(cursor);
      const isWorkday = isWorkingDate(cursor, workingCalendar);
      const sewRow = sewByDate.get(key);
      const sewingToday = sewRow ? sewRow.output : 0;
      // Cutting target: everything sewing needs today plus WIP buffer.
      let cuttingToday = 0;
      if (isWorkday && cumulativeCut < orderQuantity) {
        const remaining = orderQuantity - cumulativeCut;
        // Keep cutting ~ finishingWipDays+1 days ahead of sewing consumption.
        const aheadNeed = Math.min(remaining, Math.ceil(sewingToday * (finishingWipDays + 1)) || remaining);
        const fabricCap = fabricAvailableOn(key);
        cuttingToday = Math.min(aheadNeed, Math.max(0, fabricCap - cumulativeCut));
      }
      // Finishing lags sewing by finishingWipDays workdays.
      const lagIndex = dailySchedule.filter(d => d.s > 0).length - finishingWipDays - 1;
      let finishingToday = 0;
      if (lagIndex >= 0 && isWorkday) {
        const laggedRow = sewingRows[lagIndex];
        finishingToday = laggedRow ? Math.min(laggedRow.output, orderQuantity - cumulativeFin) : 0;
      }
      cumulativeCut += cuttingToday;
      cumulativeSew += sewingToday;
      cumulativeFin += finishingToday;
      dailySchedule.push({
        d: key, w: isWorkday ? 1 : 0,
        c: cuttingToday, s: sewingToday, f: finishingToday,
        fabricLot: lots.length ? fabricLotLabelOn(lots, key) : ''
      });
      if (cumulativeSew >= orderQuantity && cumulativeFin >= orderQuantity && cumulativeCut >= orderQuantity) break;
      cursor.setDate(cursor.getDate() + 1);
    }

    const productionDays = sewingRows.length;
    const calendarDays = dailySchedule.filter(d => d.w).length || dailySchedule.length;
    const sewEndDate = toISODate(lastSew.date);
    const lastFinDay = [...dailySchedule].reverse().find(d => d.f > 0);
    const finEndDate = lastFinDay ? lastFinDay.d : sewEndDate;

    const totalLaborCost = dailyLaborCost * productionDays;
    const averageCpp = orderQuantity > 0 ? totalLaborCost / orderQuantity : 0;

    return {
      orderQuantity,
      startDate,
      cuttingStartDate,
      sewingEndDate: sewEndDate,
      finishingEndDate: finEndDate,
      endDate: finEndDate,
      productionDays,
      calendarDays,
      totalLaborCost,
      averageCpp,
      dailyCapacityAt100Percent: capacity100,
      learningCurveRows: sewingRows.map(row => ({
        day: row.day,
        date: toISODate(row.date),
        output: row.output,
        efficiencyPercent: row.efficiencyPercent,
        cumulativeOutput: row.cumulativeOutput
      })),
      dailySchedule
    };
  }

  function fabricLotLabelOn(lots, dateKey) {
    const arrived = lots
      .filter(lot => String(lot.arrival_date || '').slice(0, 10) <= dateKey)
      .map(lot => lot.lot_no || lot.lotNo || 'Lot');
    return arrived.length ? arrived.join(', ') : '';
  }

  /* ================= Snapshot / Undo ================= */

  const undoStack = [];
  const redoStack = [];
  const UNDO_LIMIT = 50;

  function pushSnapshot(label, payload) {
    undoStack.push({ label: String(label || 'move'), at: Date.now(), payload });
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack.length = 0;
    syncUndoButtons();
  }

  function canUndo() { return undoStack.length > 0; }
  function undoLabel() { return undoStack[undoStack.length - 1]?.label || ''; }
  function syncUndoButtons() {
    document.querySelectorAll('[data-lp-undo], [data-ppa-line-undo]').forEach(button => {
      button.disabled = !canUndo();
      const count = button.querySelector('[data-ppa-undo-count]');
      if (count) count.textContent = `(${undoStack.length})`;
      button.title = undoLabel() ? `Undo: ${undoLabel()}` : 'Undo last schedule change';
    });
  }
  function bindUndoButton(button) {
    if (!button || button.dataset.lpUndoBound === 'true') return;
    button.dataset.lpUndoBound = 'true';
    button.addEventListener('click', handleUndoClick);
  }
  function popUndo() {
    const snapshot = undoStack.pop() || null;
    syncUndoButtons();
    return snapshot;
  }
  function pushUndoBack(snapshot) {
    if (!snapshot) return;
    undoStack.push(snapshot);
    syncUndoButtons();
  }
  function attachCreatedId(entry) {
    const top = undoStack[undoStack.length - 1];
    if (!top || !entry) return;
    const normalized = typeof entry === 'string' ? { table: 'factory_allocations', id: entry } : entry;
    if (!normalized?.id) return;
    if (!Array.isArray(top.payload.createdIds)) top.payload.createdIds = [];
    top.payload.createdIds.push(normalized);
    top.payload.createdId = normalized.id;
  }
  function pushRedo(snapshot) { redoStack.push(snapshot); }
  function popRedo() { return redoStack.pop() || null; }

  /* ================= Conflict & gap-fill math ================= */

  function rangesOverlap(aStart, aEnd, bStart, bEnd) {
    if (!aStart || !aEnd || !bStart || !bEnd) return false;
    return aStart <= bEnd && bStart <= aEnd;
  }

  // All date windows already booked on a line (excluding one row id).
  // PPA bookings expose start/end as Date objects via getPlanSchedule().
  function bookingIso(value) {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return toISODate(value);
    const s = String(value).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }

  function lineBookings(line) {
    return (line?.bookings || []).map(b => ({
      rowId: b.row?.id || b.rowId || b.id,
      startDate: bookingIso(b.start ?? b.startDate),
      endDate: bookingIso(b.end ?? b.endDate ?? b.start ?? b.startDate),
      style: b.row?.style || b.style || '',
      quantity: Number(b.quantity ?? b.row?.quantity) || 0,
      dailyOutput: Number(b.dailyOutput ?? b.row?.dailyOutput) || 0,
      plan: b.row?.plan || null,
      allocation: b.row?.allocation || null,
      booking: b
    })).filter(b => b.startDate);
  }

  function cascadeReadinessDate(booking) {
    const allocation = booking.allocation || {};
    const plan = booking.plan || {};
    const summary = normalizedPlanSummary(plan);
    const values = [
      allocation.planned_pcd,
      allocation.material_ready_date,
      allocation.material_available_date,
      allocation.materials_ready_date,
      allocation.readiness_date,
      allocation.pinned_start_date,
      plan.material_ready_date,
      plan.material_available_date,
      plan.materials_ready_date,
      plan.readiness_date,
      plan.pinned_start_date,
      summary.materialReadyDate,
      summary.materialAvailableDate,
      summary.readinessDate,
      summary.pinnedStartDate
    ].map(isoDateOnly).filter(Boolean);
    const pinned = allocation.start_date && (
      allocation.pinned_start === true || plan.pinned_start === true ||
      summary.pinnedStart === true
    ) ? isoDateOnly(allocation.start_date) : null;
    if (pinned) values.push(pinned);
    return values.sort().pop() || null;
  }

  function appendSnapshotResolution(field, resolution) {
    const top = undoStack[undoStack.length - 1];
    if (!top || !resolution?.rowId || !resolution.prev) return;
    if (!Array.isArray(top.payload[field])) top.payload[field] = [];
    top.payload[field].push(resolution);
  }

  function cascadeRampSettings(booking) {
    const summary = normalizedPlanSummary(booking.plan);
    const curve = learningCurveInfo(booking.plan);
    const rampMode = ['previous', 'peak', 'custom'].includes(summary.outputRampMode)
      ? summary.outputRampMode
      : curve.hasPreviousCurve ? 'previous' : 'peak';
    const savedCustomOutputs = Array.isArray(summary.customDailyOutputs)
      ? summary.customDailyOutputs
      : (summary.learningCurveRows || [])
        .filter(row => Number(row.day) <= 3)
        .map(row => Number(row.output));
    const output = Math.floor(Number(booking.dailyOutput) || 0);
    return {
      rampMode,
      customDailyOutputs: rampMode === 'custom'
        ? [0, 1, 2].map(index => Math.floor(Number(savedCustomOutputs[index]) || output))
        : undefined
    };
  }

  async function cascadeLineForward({ line, anchorStartISO, anchorEndISO, excludedIds, calendar }) {
    const excluded = new Set((excludedIds || []).map(String));
    const candidates = lineBookings(line)
      .filter(booking => booking.startDate > anchorStartISO && !excluded.has(String(booking.rowId)))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    let currentEndISO = anchorEndISO;
    let nextAllocationId = null;
    let changed = 0;
    for (const booking of candidates) {
      if (!booking.rowId || !booking.allocation ||
          String(booking.allocation.status || '').toLowerCase() !== 'allocated') continue;
      if (!nextAllocationId) nextAllocationId = String(booking.rowId);
      const desiredStart = nextWorkingDateAfter(currentEndISO, calendar);
      const readinessDate = cascadeReadinessDate(booking);
      let startISO = readinessDate && readinessDate > desiredStart ? readinessDate : desiredStart;
      while (!isWorkingDate(parseISODate(startISO), calendar)) {
        startISO = nextWorkingDateAfter(startISO, calendar);
      }
      const savedEnd = isoDateOnly(booking.allocation.end_date) || booking.endDate;
      if (startISO >= booking.startDate) {
        currentEndISO = savedEnd || booking.endDate || currentEndISO;
        continue;
      }

      const quantity = Math.floor(Number(booking.quantity) || 0);
      const dailyOutput = Math.floor(Number(booking.dailyOutput) || 0);
      if (quantity <= 0 || dailyOutput <= 0) {
        throw new Error(`Could not cascade ${booking.style || 'a line booking'} because its quantity or daily output is invalid.`);
      }
      const ramp = cascadeRampSettings(booking);
      const bookingCalendar = resolveWorkingCalendar(booking.plan, {
        includeSundays: booking.allocation?.include_sundays === true ||
          booking.plan?.include_sundays === true,
        includeHolidays: calendar.includeHolidays,
        holidayDates: calendar.holidayDates
      });
      const schedule = buildLineLegSchedule({
        quantity,
        startISO,
        dailyOutput,
        workingHoursPerDay: booking.allocation?.working_hours_per_day ??
          booking.plan?.working_hours_per_day ??
          normalizedPlanSummary(booking.plan).workingHoursPerDay ?? 8,
        plan: booking.plan,
        rampMode: ramp.rampMode,
        customDailyOutputs: ramp.customDailyOutputs,
        workingCalendar: bookingCalendar
      });
      const allocationPrev = await captureAllocationFields(booking.rowId);
      if (!allocationPrev) throw new Error(`Could not capture ${booking.style || 'a line booking'} before cascading it.`);
      appendSnapshotResolution('resolutions', { rowId: booking.rowId, prev: allocationPrev });
      const planPrev = await capturePlanFields(booking.rowId, booking.plan?.id);
      if (planPrev) appendSnapshotResolution('planResolutions', { rowId: booking.rowId, prev: planPrev });

      await updateAllocationSchedule(booking.rowId, schedule);
      if (planPrev) {
        await syncProductionPlanSchedule(booking.rowId, quantity, schedule, planPrev.id, booking.plan);
      } else {
        await insertShiftProductionPlan(booking.allocation, null, booking.rowId, {
          line,
          quantity,
          startISO: schedule.startISO,
          endISO: schedule.endISO,
          dailyOutput,
          schedule
        });
      }
      await syncPlannedPcdForAllocation(booking.rowId, schedule.startISO, true, bookingCalendar);
      currentEndISO = schedule.endISO;
      changed += 1;
    }
    return { changed, nextAllocationId };
  }

  function findConflicts(line, startISO, endISO, excludeRowId) {
    return lineBookings(line).filter(b =>
      String(b.rowId) !== String(excludeRowId) &&
      rangesOverlap(startISO, endISO, b.startDate, b.endDate)
    );
  }

  // Gap-fill: how many working days between dropStart and the next booking
  // start on this line (the "stop boundary"). Returns {gapDays, boundaryDate}.
  function gapUntilNextBooking(line, dropStartISO, excludeRowId) {
    const bookings = lineBookings(line)
      .filter(b => String(b.rowId) !== String(excludeRowId) && b.startDate > dropStartISO)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    const next = bookings[0];
    if (!next) return { gapDays: null, boundaryDate: null, isLast: true };
    return {
      gapDays: diffDaysISO(dropStartISO, next.startDate),
      boundaryDate: next.startDate,
      isLast: false,
      nextBooking: next
    };
  }

  // Output producible in `days` working days from a daily output (steady state).
  function steadyOutputForDays(dailyOutput, days, includeSundays) {
    if (!Number.isFinite(dailyOutput) || dailyOutput <= 0 || !Number.isFinite(days)) return 0;
    const workdays = includeSundays ? days : countWorkdaysAhead(days);
    return Math.round(dailyOutput * Math.max(0, workdays));
  }

  function countWorkdaysAhead(spanDays) {
    // Approximation: ~6/7 of calendar span are workdays.
    return Math.max(0, Math.round(spanDays * 6 / 7));
  }

  // Working days in [startISO, boundaryISO) skipping Sundays.
  function workdaysBetween(startISO, boundaryISO) {
    const start = parseISODate(startISO);
    const boundary = parseISODate(boundaryISO);
    if (!start || !boundary || boundary <= start) return 0;
    let count = 0;
    const cursor = new Date(start);
    while (cursor < boundary) {
      if (cursor.getDay() !== 0) count += 1;
      cursor.setDate(cursor.getDate() + 1);
    }
    return count;
  }

  // Pcs producible on a line between startISO and the next booking's start.
  function capacityInWindow(dailyOutput, startISO, boundaryISO) {
    const output = Number(dailyOutput) || 0;
    if (output <= 0) return 0;
    return Math.round(output * workdaysBetween(startISO, boundaryISO));
  }

  /* ---- learning-curve-aware gap capacity ----
   * Sums real per-day sewing output (learning curve when the booking's
   * plan provides curve params, else steady daily_output) over the
   * working days inside [startISO, boundaryISO). Mirrors estimateEndDate.
   */
  function capacityInWindowSmart({ startISO, boundaryISO, dailyOutput, plan }) {
    const workdays = workdaysBetween(startISO, boundaryISO);
    if (workdays <= 0) return 0;
    const output = Number(dailyOutput) || 0;
    if (output <= 0) return 0;
    const summary = plan?.plan_summary && typeof plan.plan_summary === 'object' ? plan.plan_summary : null;
    const curveRows = Array.isArray(summary?.learningCurveRows) ? summary.learningCurveRows : [];
    if (!curveRows.length || !summary?.dailyCapacityAt100Percent) {
      return Math.round(output * workdays);
    }
    try {
      // Ask the curve engine for a generous run (2× headroom — peak
      // curve output can exceed the steady daily_output estimate), then
      // sum only the days that fall inside the gap window.
      const horizonQty = Math.max(1, Math.round(output * 2 * (workdays + 14)));
      const efficiencies = curveRows.map(r => Number(r.efficiencyPercent ?? r.efficiency_percent) || 0);
      const peakEff = Math.max(...efficiencies, 1);
      const overrides = {};
      curveRows.forEach((row, index) => { overrides[String(index + 1)] = efficiencies[index]; });
      const result = computeSchedule({
        orderQuantity: horizonQty,
        startDate: startISO,
        dailyCapacityAt100Percent: Number(summary.dailyCapacityAt100Percent),
        peakEfficiencyPercent: peakEff,
        daysToPeak: 1,
        efficiencyOverrides: overrides,
        includeSundays: false,
        cuttingWipDays: 0,
        finishingWipDays: 0
      });
      return (result.learningCurveRows || [])
        .filter(r => r.date >= startISO && r.date < boundaryISO)
        .reduce((sum, r) => sum + (Number(r.output) || 0), 0) | 0;
    } catch (e) {
      return Math.round(output * workdays);
    }
  }

  // Last working day strictly before `iso` (Sunday skipped).
  function lastWorkdayBefore(iso) {
    const date = parseISODate(iso);
    if (!date) return null;
    date.setDate(date.getDate() - 1);
    while (date.getDay() === 0) date.setDate(date.getDate() - 1);
    return toISODate(date);
  }

  // Cutting start = sewing start minus N working days in the selected calendar.
  function cuttingStartFor(sewStartISO, wipDays, calendarOptions = {}) {
    const date = parseISODate(sewStartISO);
    if (!date) return null;
    const calendar = resolveWorkingCalendar(null, calendarOptions);
    let remaining = Math.max(0, Number(wipDays) || 0);
    while (remaining > 0) {
      date.setDate(date.getDate() - 1);
      if (isWorkingDate(date, calendar)) remaining -= 1;
    }
    return toISODate(date);
  }

  // cutting_wip_days lives on the linked production_plans row.
  function cuttingWipDaysForAllocation(allocationId) {
    const plans = plannerContext()?.data?.production_plans || [];
    const plan = plans.find(p => String(p.factory_allocation_id || '') === String(allocationId));
    const value = Number(plan?.cutting_wip_days ?? plan?.plan_summary?.cuttingWipDays);
    return Number.isFinite(value) && value >= 0 ? value : 3;
  }

  // Push planned_pcd (= planned cutting start) + variance onto the
  // allocation after any planner-driven date change. Best-effort.
  async function syncPlannedPcdForAllocation(allocationId, sewStartISO, required = false, calendarOptions = {}) {
    if (!allocationId || !sewStartISO) return;
    if (!window.productionPlanningApi?.syncFactoryAllocationPlannedPcd) {
      if (required) throw new Error('The planned-PCD sync service is unavailable. Refresh the application before re-allocating.');
      return;
    }
    const cuttingStart = cuttingStartFor(
      sewStartISO,
      cuttingWipDaysForAllocation(allocationId),
      calendarOptions
    );
    if (!cuttingStart) {
      if (required) throw new Error('The planned cutting start could not be calculated for this re-allocation.');
      return;
    }
    try {
      await window.productionPlanningApi.syncFactoryAllocationPlannedPcd(allocationId, cuttingStart);
    } catch (error) {
      if (required) throw error;
    }
  }

  async function syncProductionPlanSchedule(allocationId, quantity, schedule, planId, sourcePlan = null) {
    if (!allocationId || !schedule) return;
    const scope = tenantScope();
    const client = await getClient();
    let query = client.from('production_plans')
      .update({
        order_quantity: quantity,
        start_date: schedule.startISO,
        completion_date: schedule.endISO,
        daily_output: schedule.dailyOutput,
        working_hours_per_day: schedule.workingHoursPerDay,
        include_sundays: schedule.planSummary.includeSundays === true,
        peak_efficiency_percent: schedule.planSummary.peakEfficiencyPercent,
        days_to_peak: schedule.planSummary.daysToPeak,
        cutting_start_date: cuttingStartFor(
          schedule.startISO,
          Number(sourcePlan?.cutting_wip_days ?? schedule.planSummary.cuttingWipDays) || 3,
          schedule.planSummary
        ),
        total_days: schedule.planSummary.productionDays,
        calendar_days: schedule.planSummary.calendarDays,
        ...(schedule.planSummary.dailyLaborCost > 0
          ? { daily_manufacturing_cost: schedule.planSummary.dailyLaborCost }
          : {}),
        plan_summary: schedule.planSummary,
        ...(schedule.totalLaborCost !== null ? { total_labor_cost: schedule.totalLaborCost } : {})
      })
      .eq('company_id', scope.companyId);
    query = planId
      ? query.eq('id', planId)
      : query.eq('factory_allocation_id', allocationId);
    const { error } = await query;
    if (error) throw bookingScheduleColumnMigrationError('production_plans', error) ||
      new Error(`Could not sync the production plan schedule: ${error.message}`);
  }

  async function insertShiftProductionPlan(source, sourcePlan, allocationId, leg) {
    if (!allocationId || !leg?.schedule) return null;
    const scope = tenantScope();
    const client = await getClient();
    const plan = sourcePlan ? { ...sourcePlan } : {};
    ['id', 'created_at', 'updated_at', 'ppc_deallocated_at'].forEach(field => delete plan[field]);
    plan.company_id = scope.companyId;
    plan.factory_allocation_id = allocationId;
    plan.order_quantity = leg.quantity;
    plan.start_date = leg.schedule.startISO;
    plan.completion_date = leg.schedule.endISO;
    plan.daily_output = leg.schedule.dailyOutput;
    plan.working_hours_per_day = leg.schedule.workingHoursPerDay;
    plan.include_sundays = leg.schedule.planSummary.includeSundays === true;
    plan.peak_efficiency_percent = leg.schedule.planSummary.peakEfficiencyPercent;
    plan.days_to_peak = leg.schedule.planSummary.daysToPeak;
    plan.calendar_days = leg.schedule.planSummary.calendarDays;
    if (leg.schedule.planSummary.dailyLaborCost > 0) {
      plan.daily_manufacturing_cost = leg.schedule.planSummary.dailyLaborCost;
    }
    if (leg.schedule.totalLaborCost !== null) plan.total_labor_cost = leg.schedule.totalLaborCost;
    plan.plan_summary = leg.schedule.planSummary;
    plan.cutting_start_date = cuttingStartFor(
      leg.schedule.startISO,
      Number(sourcePlan?.cutting_wip_days ?? leg.schedule.planSummary.cuttingWipDays) || 3,
      leg.schedule.planSummary
    );
    plan.manufacturing_unit = leg.line.factoryName;
    plan.line_number = leg.line.lineNumber;
    plan.purchase_order_id = plan.purchase_order_id || source.purchase_order_id || null;
    plan.style = plan.style || source.style_number || source.style || source.style_name || 'Production plan';
    plan.buyer = plan.buyer || source.buyer_name || source.buyer || null;
    plan.allocation_color = source.color || source.allocation_color || plan.allocation_color || null;
    plan.plan_name = plan.plan_name ||
      `${plan.style}${plan.allocation_color ? ` · ${plan.allocation_color}` : ''} · Shift Schedule`;
    plan.version = plan.version || '1.0';
    plan.mode_type = plan.mode_type || 'manual';
    plan.approval_status = plan.approval_status || 'draft';
    const { data, error } = await client.from('production_plans')
      .insert(plan)
      .select('id')
      .single();
    if (error) throw bookingScheduleColumnMigrationError('production_plans', error) ||
      new Error(`Could not save the ${shiftLineLabel(leg.line)} production schedule: ${error.message}`);
    if (!data?.id) throw new Error('The shift production schedule was saved without returning its ID.');
    attachCreatedId({ table: 'production_plans', id: data.id });
    return data.id;
  }

  /* ---- undo snapshot extras: plans + manpower ---- */

  const PLAN_SNAPSHOT_FIELDS = [
    'id', 'order_quantity', 'start_date', 'completion_date', 'daily_output',
    'include_sundays', 'working_hours_per_day',
    'peak_efficiency_percent', 'days_to_peak',
    'cutting_start_date', 'total_days', 'calendar_days', 'plan_summary', 'factory_allocation_id',
    'total_labor_cost', 'daily_manufacturing_cost'
  ];

  async function capturePlanFields(allocationId, preferredPlanId) {
    const scope = tenantScope();
    const client = await getClient();
    let query = client.from('production_plans')
      .select(PLAN_SNAPSHOT_FIELDS.join(','))
      .eq('factory_allocation_id', allocationId)
      .eq('company_id', scope.companyId);
    query = preferredPlanId
      ? query.eq('id', preferredPlanId)
      : query.order('created_at', { ascending: false }).limit(1);
    const { data, error } = await query.maybeSingle();
    if (error && /(include_sundays|working_hours_per_day)/i.test(error.message || '')) {
      const unsupportedFields = ['include_sundays', 'working_hours_per_day']
        .filter(field => new RegExp(field, 'i').test(error.message || ''));
      const fields = PLAN_SNAPSHOT_FIELDS.filter(field => !unsupportedFields.includes(field));
      let fallbackQuery = client.from('production_plans')
        .select(fields.join(','))
        .eq('factory_allocation_id', allocationId)
        .eq('company_id', scope.companyId);
      fallbackQuery = preferredPlanId
        ? fallbackQuery.eq('id', preferredPlanId)
        : fallbackQuery.order('created_at', { ascending: false }).limit(1);
      const fallback = await fallbackQuery.maybeSingle();
      if (fallback.error) throw bookingScheduleColumnMigrationError('production_plans', fallback.error) ||
        new Error(`Could not capture the production plan for Undo: ${fallback.error.message}`);
      return fallback.data ? {
        ...fallback.data,
        __unsupportedFields: unsupportedFields
      } : null;
    }
    if (error) throw bookingScheduleColumnMigrationError('production_plans', error) ||
      new Error(`Could not capture the production plan for Undo: ${error.message}`);
    return data || null;
  }

  async function restorePlanFields(allocationId, fields) {
    if (!fields || !allocationId) return;
    const scope = tenantScope();
    const client = await getClient();
    const unsupported = new Set(fields.__unsupportedFields || []);
    const restorePayload = {
      order_quantity: fields.order_quantity,
      start_date: fields.start_date,
      completion_date: fields.completion_date,
      daily_output: fields.daily_output,
      ...(!unsupported.has('working_hours_per_day')
        ? { working_hours_per_day: fields.working_hours_per_day }
        : {}),
      peak_efficiency_percent: fields.peak_efficiency_percent,
      days_to_peak: fields.days_to_peak,
      cutting_start_date: fields.cutting_start_date,
      ...(Object.prototype.hasOwnProperty.call(fields, 'total_days')
        ? { total_days: fields.total_days }
        : {}),
      calendar_days: fields.calendar_days,
      plan_summary: fields.plan_summary,
      ...(!unsupported.has('include_sundays') && typeof fields.include_sundays === 'boolean'
        ? { include_sundays: fields.include_sundays }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(fields, 'total_labor_cost')
        ? { total_labor_cost: fields.total_labor_cost }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(fields, 'daily_manufacturing_cost')
        ? { daily_manufacturing_cost: fields.daily_manufacturing_cost }
        : {})
    };
    let query = client.from('production_plans')
      .update(restorePayload)
      .eq('company_id', scope.companyId);
    query = fields.id
      ? query.eq('id', fields.id)
      : query.eq('factory_allocation_id', allocationId);
    const { error } = await query;
    if (error) throw new Error(`Could not restore the production plan: ${error.message}`);
  }

  // Active line_manpower_assignments rows for one allocation (pre-release state).
  async function captureManpowerForAllocation(allocationId) {
    if (!allocationId || !window.lineManpowerApi?.listActive) return [];
    const all = await window.lineManpowerApi.listActive();
    return (all || []).filter(a => String(a.factory_allocation_id || '') === String(allocationId));
  }

  // Attach released manpower rows to the top undo snapshot so applyUndo
  // can flip them back to 'active'.
  function attachSnapshotManpowerReleased(rows) {
    if (!Array.isArray(rows) || !rows.length) return;
    const top = undoStack[undoStack.length - 1];
    if (!top) return;
    if (!Array.isArray(top.payload.manpowerReleased)) top.payload.manpowerReleased = [];
    top.payload.manpowerReleased.push(...rows.map(r => ({ id: r.id })));
  }

  /* ================= Permissions ================= */

  function canEdit() {
    try {
      // Same gate as ProductionPlanVsAllocation.canEditPlan().
      if (typeof window.hasPermission === 'function') {
        return window.hasPermission('production_planning_edit') === true
            || window.hasPermission('production_planning_add') === true;
      }
      if (typeof window.hasScreenPermission === 'function') {
        return window.hasScreenPermission('production-plan-vs-allocation') === true;
      }
    } catch (e) { /* fall through */ }
    return true; // module loads only inside authorized screens; RPCs still enforce RLS
  }

  /* ================= UI: KPI strip + Hold/Replan queue ================= */

  function plannerContext() {
    try {
      return window.ProductionPlanVsAllocation?.getPlannerContext?.() || null;
    } catch (e) { return null; }
  }

  function holdQueueRows(context) {
    const holds = context?.data?.factory_allocation_midrun_holds || [];
    return holds.filter(h => ['on_hold', 'fabric_ready', 'returned_to_unallocated'].includes(String(h.status || '')));
  }

  async function handleUndoClick() {
    const snapshot = popUndo();
    if (!snapshot) return;
    try {
      const applied = await applyUndo(snapshot);
      if (!applied) {
        pushUndoBack(snapshot);
        window.showAppNotification?.('Nothing to restore for that move.', 'info');
        return;
      }
      pushRedo(snapshot);
      auditEvent({
        factory_allocation_id: snapshot.payload?.move?.rowId
          || snapshot.payload?.resolutions?.[0]?.rowId
          || (typeof snapshot.payload?.createdIds?.[0] === 'object' ? snapshot.payload.createdIds[0].id : snapshot.payload?.createdIds?.[0])
          || null,
        style_order_id: snapshot.payload?.move?.item?.styleOrderId || null,
        event_type: 'undo',
        reason: `Rollback of: ${snapshot.label}`,
        meta: { undoneLabel: snapshot.label }
      });
      window.showAppNotification?.(`Undone: ${snapshot.label}.`, 'success');
      window.ProductionPlanVsAllocation?.refreshPlanner?.();
    } catch (error) {
      pushUndoBack(snapshot);
      window.showAppNotification?.(error.message || 'Undo failed.', 'error');
    } finally {
      syncUndoButtons();
    }
  }

  function renderPanel() {
    const host = document.querySelector('[data-line-planner-panel]');
    if (!host) return;
    const externalUndoButton = document.querySelector('[data-ppa-line-undo]');
    const undoActionMarkup = externalUndoButton ? '' : `
      <div class="lp-kpi-actions">
        <button type="button" class="lp-btn" data-lp-undo ${canUndo() ? '' : 'disabled'}>
          <i class="fas fa-rotate-left" aria-hidden="true"></i> Undo Last Move
        </button>
      </div>`;
    const context = plannerContext();
    const lines = context?.lineInventory || [];
    const rows = context?.rows || [];
    const holds = holdQueueRows(context);
    const allocById = new Map((context?.data?.factory_allocations || []).map(a => [String(a.id || ''), a]));
    const holdReason = h => {
      const notes = String(allocById.get(String(h.held_allocation_id || ''))?.notes || '');
      return notes.match(/Mid-run hold \(([^)]+)\)/)?.[1] || '';
    };

    const freeLines = lines.filter(l => l.status === 'free').length;
    const occupiedLines = lines.filter(l => l.status === 'occupied').length;
    const unallocated = rows.filter(r => r.status === 'pending' && !r.factoryName).length;

    const poolItems = buildPoolItems(context);
    const queueItems = mergeQueueItems(poolItems.filter(item => item.kind === 'allocation' && item.queueMeta));
    const freshItems = poolItems.filter(item => !item.queueMeta);

    host.innerHTML = `
      <div class="lp-kpi-strip" role="group" aria-label="Planner summary">
        <div class="lp-kpi"><span class="lp-kpi-value">${freeLines}</span><span class="lp-kpi-label">Free Lines</span></div>
        <div class="lp-kpi"><span class="lp-kpi-value">${occupiedLines}</span><span class="lp-kpi-label">Occupied Lines</span></div>
        <div class="lp-kpi lp-kpi--hold"><span class="lp-kpi-value">${holds.length}</span><span class="lp-kpi-label">Hold / Replan Queue</span></div>
        <div class="lp-kpi"><span class="lp-kpi-value">${unallocated}</span><span class="lp-kpi-label">Unallocated Styles</span></div>
        ${undoActionMarkup}
      </div>
      ${holds.length ? `
      <div class="lp-hold-queue">
        <div class="lp-hold-queue-head">
          <strong>Hold &amp; Replan Queue</strong>
          <span>${holds.length} held allocation${holds.length === 1 ? '' : 's'}</span>
        </div>
        <ul class="lp-hold-list">
          ${holds.map(h => `
            <li class="lp-hold-item" data-lp-hold-id="${escapeAttr(h.id)}">
              <span class="lp-hold-style">${escapeAttr(h.style_number || '—')}</span>
              <span class="lp-hold-qty">${Number(h.held_quantity || 0).toLocaleString('en-IN')} pcs</span>
              <span class="lp-hold-status lp-hold-status--${escapeAttr(h.status)}">${escapeAttr(String(h.status || '').replace(/_/g, ' '))}</span>
              ${holdReason(h) ? `<span class="lp-hold-reason">${escapeAttr(holdReason(h))}</span>` : ''}
              <span class="lp-hold-line">${escapeAttr(h.source_line_label || '')}</span>
              ${h.status === 'fabric_ready' ? `
                <button type="button" class="lp-btn lp-btn--small" data-lp-resume="${escapeAttr(h.id)}">Resume</button>
                <button type="button" class="lp-btn lp-btn--small" data-lp-fabric="${escapeAttr(h.id)}">Fabric Arrived</button>` : ''}
            </li>`).join('')}
        </ul>
      </div>` : ''}
      <nav class="lp-pool-tabs" role="tablist" aria-label="Allocation pools">
        <button type="button" role="tab" data-lp-pool-tab="fresh" aria-controls="lp-fresh-plan-panel" aria-selected="${activePoolTab === 'fresh'}">
          Fresh Plan Pool <span>${freshItems.length}</span>
        </button>
        <button type="button" role="tab" data-lp-pool-tab="queue" aria-controls="lp-replan-queue-panel" aria-selected="${activePoolTab === 'queue'}">
          Unallocated / Re-Plan Queue <span>${queueItems.length}</span>
        </button>
      </nav>
      <div class="lp-pool" id="lp-fresh-plan-panel" role="tabpanel" data-lp-pool-panel="fresh" ${activePoolTab === 'fresh' ? '' : 'hidden'}>
        <div class="lp-pool-head">
          <strong>Fresh Plan Pool</strong>
          <span>drag a card onto a line in the schedule below</span>
        </div>
        ${freshItems.length ? `
        <div class="lp-pool-list">
          ${freshItems.map(item => `
            <div class="lp-pool-card" draggable="true" data-lp-pool='${escapeAttr(JSON.stringify(item))}'>
              <span class="lp-pool-style">${escapeAttr(item.style)}</span>
              <span class="lp-pool-meta">${escapeAttr(item.color || '')}${item.color ? ' · ' : ''}${Number(item.quantity || 0).toLocaleString('en-IN')} pcs</span>
              <span class="lp-pool-kind">${item.kind === 'order' ? 'New allocation' : 'Pending'}</span>
            </div>`).join('')}
        </div>` : '<p class="lp-pool-empty">No unallocated styles with an approved production plan.</p>'}
      </div>
      <div class="lp-pool lp-replan-queue" id="lp-replan-queue-panel" role="tabpanel" data-lp-pool-panel="queue" ${activePoolTab === 'queue' ? '' : 'hidden'}>
        <div class="lp-pool-head">
          <strong>Unallocated / Re-Plan Queue</strong>
          <span>${queueItems.length} style${queueItems.length === 1 ? '' : 's'} awaiting placement</span>
        </div>
        ${queueItems.length ? `
        <div class="lp-replan-list">
          ${queueItems.map(item => {
            const breakdown = item.breakdownSources || [];
            return `<article class="lp-replan-card lp-pool-card" draggable="true" data-lp-pool='${escapeAttr(JSON.stringify(item))}'>
              <span class="lp-pool-style">${escapeAttr(item.style)}${item.color ? ` · ${escapeAttr(item.color)}` : ''}</span>
              <span class="lp-pool-meta lp-replan-total">${Number(item.quantity || 0).toLocaleString('en-IN')} pcs available</span>
              <span class="lp-replan-context"><strong>Sources:</strong> ${escapeAttr(breakdown.map(source => {
                const line = source.previousLineNumber
                  ? `Line ${String(source.previousLineNumber).padStart(2, '0')}`
                  : source.previousFactoryName || 'Line not recorded';
                const dates = [source.previousStartDate, source.previousEndDate].filter(Boolean).join(' → ') || 'Dates not recorded';
                return `${line}: ${Number(source.quantity || 0).toLocaleString('en-IN')} pcs · ${dates} · ${source.reason || 'Unallocated'}`;
              }).join(' | ') || 'Previous line details unavailable')}</span>
              <span class="lp-replan-context"><strong>Queued:</strong> ${escapeAttr(item.queueMeta?.timestamp ? new Date(item.queueMeta.timestamp).toLocaleString() : 'Timestamp unavailable')}</span>
              <button type="button" class="lp-btn lp-btn--dark lp-push-button" data-lp-push="true">Push to Line</button>
            </article>`;
          }).join('')}
        </div>` : '<p class="lp-pool-empty">No unallocated styles are waiting for re-planning.</p>'}
      </div>
      <div class="lp-manpower">
        <div class="lp-manpower-head">
          <strong>Manpower Sync</strong>
          <span data-lp-manpower-summary></span>
        </div>
        <div class="lp-manpower-lines" data-lp-manpower-body>
          <p class="lp-manpower-empty">Loading manpower…</p>
        </div>
      </div>
    `;

    host.querySelectorAll('[data-lp-pool-tab]').forEach(button => {
      button.addEventListener('click', () => {
        activePoolTab = button.dataset.lpPoolTab === 'queue' ? 'queue' : 'fresh';
        renderPanel();
      });
    });

    bindUndoButton(host.querySelector('[data-lp-undo]'));
    bindUndoButton(externalUndoButton);
    syncUndoButtons();
    host.querySelectorAll('[data-lp-resume]').forEach(btn =>
      btn.addEventListener('click', () => window.openResumeStyleModal?.(btn.dataset.lpResume)));
    host.querySelectorAll('[data-lp-fabric]').forEach(btn =>
      btn.addEventListener('click', async () => {
        try {
          await window.ppcDashboardApi.markMidRunHoldFabricArrived(btn.dataset.lpFabric);
          window.showAppNotification?.('Fabric arrival recorded — hold is ready to resume.', 'success');
          window.ProductionPlanVsAllocation?.refreshPlanner?.();
        } catch (error) {
          window.showAppNotification?.(error.message || 'Could not record fabric arrival.', 'error');
        }
      }));

    bindWorkingCalendarUi();
    loadUnitHolidayCalendar().catch(error => {
      holidayLoadMessage = error.message || 'Unit holiday dates could not be loaded.';
      setHolidayControlsDisabled(true);
      setHolidayStatus(holidayLoadMessage, true);
    });
    initPlannerDnd();
    renderManpowerStrip(host);
  }

  function escapeAttr(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  function escapeHtmlLocal(value) { return escapeAttr(value); }

  /* ================= Unallocated pool ================= */

  function orderStage(order) {
    return String(order?.order_stage || order?.status || '').toLowerCase();
  }

  function isConfirmedOrder(order) {
    const stage = orderStage(order);
    return stage === 'confirmed' || stage === 'confirm order';
  }

  function allocatedQtyForOrder(allocations, orderId) {
    return (allocations || [])
      .filter(a => String(a.style_order_id || '') === String(orderId))
      .filter(a => !['dropped', 'cancelled', 'on_hold'].includes(String(a.status || 'allocated').toLowerCase()))
      .reduce((sum, a) => sum + (Number(a.allocation_quantity ?? a.order_quantity) || 0), 0);
  }

  function poolPlanLookup(data) {
    const allocationsById = new Map((data.factory_allocations || [])
      .map(row => [String(row.id || ''), row]));
    const plansByAllocation = new Map();
    (data.production_plans || []).forEach(plan => {
      const id = String(plan.factory_allocation_id || '');
      if (!id) return;
      const previous = plansByAllocation.get(id);
      const currentTime = new Date(plan.updated_at || plan.created_at || 0).getTime() || 0;
      const previousTime = previous
        ? new Date(previous.updated_at || previous.created_at || 0).getTime() || 0
        : -1;
      if (!previous || currentTime >= previousTime) plansByAllocation.set(id, plan);
    });
    return allocation => {
      const visited = new Set();
      let current = allocation;
      while (current?.id && !visited.has(String(current.id))) {
        const id = String(current.id);
        visited.add(id);
        const plan = plansByAllocation.get(id);
        if (plan) return plan;
        current = allocationsById.get(String(current.parent_allocation_id || ''));
      }
      return null;
    };
  }

  const QUEUE_NOTE_PREFIX = '[[LP_REPLAN_QUEUE:';

  function queueMetadataFromNotes(notes) {
    const match = String(notes || '').match(/\[\[LP_REPLAN_QUEUE:([^\]]+)\]\]/);
    if (!match) return null;
    try {
      const metadata = JSON.parse(decodeURIComponent(match[1]));
      return metadata && typeof metadata === 'object' ? metadata : null;
    } catch (error) {
      return null;
    }
  }

  function notesWithoutQueueMetadata(notes) {
    return String(notes || '')
      .replace(/\n?\[\[LP_REPLAN_QUEUE:[^\]]+\]\]/g, '')
      .trim();
  }

  function notesWithQueueMetadata(notes, metadata) {
    const original = notesWithoutQueueMetadata(notes);
    const marker = `${QUEUE_NOTE_PREFIX}${encodeURIComponent(JSON.stringify(metadata))}]]`;
    return [original, marker].filter(Boolean).join('\n');
  }

  function allocationQueueMetadata(allocation, data) {
    const saved = queueMetadataFromNotes(allocation.notes);
    if (saved) return saved;
    const events = data.factory_allocation_events || [];
    const latest = events.find(event =>
      String(event.factory_allocation_id || '') === String(allocation.id || '')
    );
    if (!latest || latest.event_type !== 'unallocated') return null;
    return {
      timestamp: latest.created_at || null,
      reason: latest.reason || 'Unallocated from the line plan',
      previousFactoryName: latest.previous_factory_name || '',
      previousFloorName: latest.previous_floor_name || '',
      previousLineNumber: latest.previous_line_number || lineNumberOfFactoryName(latest.previous_factory_name),
      previousStartDate: latest.previous_start_date || null,
      previousEndDate: latest.previous_end_date || null,
      previousQuantity: latest.previous_quantity || null
    };
  }

  function queueBreakdownForItem(item) {
    const savedSources = Array.isArray(item.queueMeta?.sources) ? item.queueMeta.sources : null;
    if (savedSources?.length) {
      return savedSources.map(source => ({
        allocationId: String(source.allocationId || item.allocationId || ''),
        quantity: Number(source.quantity) || 0,
        previousFactoryName: source.previousFactoryName || '',
        previousFloorName: source.previousFloorName || '',
        previousLineNumber: source.previousLineNumber || lineNumberOfFactoryName(source.previousFactoryName),
        previousStartDate: source.previousStartDate || null,
        previousEndDate: source.previousEndDate || null,
        timestamp: source.timestamp || item.queueMeta.timestamp || null,
        reason: source.reason || item.queueMeta.reason || 'Unallocated from the line plan'
      }));
    }
    return [{
      allocationId: String(item.allocationId || ''),
      quantity: Number(item.quantity) || 0,
      previousFactoryName: item.queueMeta?.previousFactoryName || '',
      previousFloorName: item.queueMeta?.previousFloorName || '',
      previousLineNumber: item.queueMeta?.previousLineNumber ||
        lineNumberOfFactoryName(item.queueMeta?.previousFactoryName),
      previousStartDate: item.queueMeta?.previousStartDate || null,
      previousEndDate: item.queueMeta?.previousEndDate || null,
      timestamp: item.queueMeta?.timestamp || null,
      reason: item.queueMeta?.reason || 'Unallocated from the line plan'
    }];
  }

  function mergeQueueItems(items, includeUnit = false) {
    const groups = new Map();
    (items || []).forEach(item => {
      const styleOrderId = String(item.styleOrderId || '');
      const styleKey = styleOrderId
        ? `order:${styleOrderId}`
        : `style:${String(item.style || '').trim().toLocaleLowerCase()}|${String(item.buyer || '').trim().toLocaleLowerCase()}`;
      const colorKey = String(item.color || '').trim().toLocaleLowerCase();
      const unitKey = includeUnit ? String(item.unitId || '') : '';
      const key = `${unitKey}|${styleKey}|${colorKey}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          ...item,
          quantity: 0,
          queueSources: [],
          breakdownSources: [],
          queueMeta: { ...(item.queueMeta || {}) }
        };
        groups.set(key, group);
      }
      const quantity = Number(item.quantity) || 0;
      group.quantity += quantity;
      group.queueSources.push({
        allocationId: String(item.allocationId || ''),
        quantity,
        notes: item.notes || '',
        queueMeta: item.queueMeta || null
      });
      group.breakdownSources.push(...queueBreakdownForItem(item));
      const timestamp = new Date(item.queueMeta?.timestamp || 0).getTime() || 0;
      const groupTimestamp = new Date(group.queueMeta.timestamp || 0).getTime() || 0;
      if (timestamp > groupTimestamp) {
        group.queueMeta.timestamp = item.queueMeta.timestamp;
        group.queueMeta.reason = item.queueMeta.reason;
      }
    });
    return [...groups.values()].map(group => ({
      ...group,
      quantity: Math.round(group.quantity),
      queueKey: group.queueSources.map(source => source.allocationId).sort().join('|'),
      queueMeta: {
        ...group.queueMeta,
        sources: group.breakdownSources
      }
    }));
  }

  // Pool = real pending/balance allocations + virtual confirmed orders
  // whose quantity is not fully covered by allocations.
  function buildPoolItems(context) {
    if (!context?.data) return [];
    const items = [];
    const approvedAllocationIds = context.approvedAllocationIds || new Set();
    const approvedOrderIds = new Set((context.data.factory_allocations || [])
      .filter(allocation => approvedAllocationIds.has(String(allocation.id || '')))
      .map(allocation => String(allocation.style_order_id || ''))
      .filter(Boolean));
    const getPoolPlan = poolPlanLookup(context.data);

    (context.data.factory_allocations || []).forEach(allocation => {
      const status = String(allocation.status || 'allocated').toLowerCase();
      const isBalance = String(allocation.ppc_notification_status || '') === 'balance_from_hold';
      if (status !== 'pending' && !isBalance) return;
      if (!approvedAllocationIds.has(String(allocation.id || ''))) return;
      const order = (context.data.style_orders || []).find(o => String(o.id) === String(allocation.style_order_id)) || {};
      const plan = getPoolPlan(allocation);
      const planSummary = normalizedPlanSummary(plan);
      items.push({
        kind: 'allocation',
        allocationId: String(allocation.id || ''),
        styleOrderId: String(allocation.style_order_id || ''),
        unitId: String(allocation.unit_id || ''),
        style: String(allocation.style_number || order.style_number || order.style_name || 'Style'),
        color: String(allocation.color || allocation.allocation_color || order.color || ''),
        buyer: String(allocation.buyer_name || order.buyer_name || order.customer_name || ''),
        quantity: Number(allocation.allocation_quantity ?? allocation.order_quantity) || 0,
        dailyOutput: Number(allocation.daily_output) || Number(plan?.daily_output) ||
          Number(planSummary.sewingDailyOutput) || null,
        workingHoursPerDay: normalizeWorkingHours(
          allocation.working_hours_per_day ??
          plan?.working_hours_per_day ??
          planSummary.workingHoursPerDay ?? 8
        ),
        plan,
        queueMeta: status === 'pending' ? allocationQueueMetadata(allocation, context.data) : null,
        notes: allocation.notes || '',
        sam: Number(allocation.booking_sam) || null,
        purchaseOrderId: allocation.purchase_order_id || null,
        estPcdDate: allocation.est_pcd_date || order.est_pcd_date || null,
        fobDate: allocation.fob_date || order.fob_date || null,
        productCategory: allocation.product_category || order.product_category || null
      });
    });

    // Order remainder card: shows qty not covered by ANY allocation row
    // (allocated, pending or balance). allocatedQtyForOrder already nets
    // out pending rows, so this can never double-count.
    (context.data.style_orders || []).forEach(order => {
      if (!isConfirmedOrder(order)) return;
      const orderId = String(order.id || '');
      if (!orderId || !approvedOrderIds.has(orderId)) return;
      const ordered = Number(order.order_quantity ?? order.quantity) || 0;
      const allocated = allocatedQtyForOrder(context.data.factory_allocations, orderId);
      const remaining = ordered - allocated;
      if (remaining <= 0) return;
      items.push({
        kind: 'order',
        styleOrderId: orderId,
        style: String(order.style_number || order.style_name || order.style_code || 'Style'),
        color: String(order.color || ''),
        buyer: String(order.buyer_name || order.customer_name || order.customer || ''),
        quantity: Math.round(remaining),
        sam: Number(order.booking_sam) || null,
        purchaseOrderId: null,
        estPcdDate: order.est_pcd_date || null,
        fobDate: order.fob_date || null,
        productCategory: order.product_category || null
      });
    });

    return items;
  }

  function buildUnallocatedQueueItems(context) {
    const unitFilter = String(context?.selectedUnitFilter || 'all');
    const items = buildPoolItems(context).filter(item =>
      item.kind === 'allocation' &&
      item.queueMeta &&
      (unitFilter === 'all' || String(item.unitId || '') === unitFilter)
    );
    return mergeQueueItems(items, true);
  }

  /* ================= Drag & drop ================= */

  const dnd = {
    payload: null,
    ghost: null,
    bound: false
  };
  let activePoolTab = 'queue';
  let activeShift = null;
  let unitHolidayRows = [];
  let loadedHolidayUnitId = '';
  let holidayLoadMessage = '';
  let workingCalendarUiBound = false;

  function matrixDaysISO() {
    return plannerContext()?.matrixDaysISO || [];
  }

  function findLineById(lineId) {
    const ctx = plannerContext();
    return (ctx?.lineInventory || []).find(l => String(l.id) === String(lineId)) || null;
  }

  function normalizedPlanSummary(plan) {
    let summary = plan?.plan_summary;
    if (typeof summary === 'string') summary = JSON.parse(summary);
    return summary && typeof summary === 'object' && !Array.isArray(summary) ? summary : {};
  }

  function toolbarWorkingOptions() {
    return {
      includeSundays: document.querySelector('[data-lp-toolbar-sundays]')?.checked === true,
      includeHolidays: document.querySelector('[data-lp-toolbar-holidays]')?.checked === true,
      autoCascade: document.querySelector('[data-lp-toolbar-cascade]')?.checked !== false,
      holidayDates: unitHolidayRows.map(row => String(row.holiday_date || '').slice(0, 10))
    };
  }

  function applyToolbarWorkingOptions(options) {
    const values = {
      sundays: options?.includeSundays === true,
      holidays: options?.includeHolidays === true,
      cascade: options?.autoCascade !== false
    };
    Object.keys(values).forEach(key => {
      const input = document.querySelector(`[data-lp-toolbar-${key}]`);
      if (!input) return;
      input.checked = values[key];
      input.dataset.lpAppliedValue = String(values[key]);
    });
  }

  function actionWorkingOptions(dialog, prefix) {
    return {
      includeSundays: dialog.querySelector(`[data-lp-${prefix}-sundays]`)?.checked === true,
      includeHolidays: dialog.querySelector(`[data-lp-${prefix}-holidays]`)?.checked === true,
      autoCascade: dialog.querySelector(`[data-lp-${prefix}-cascade]`)?.checked !== false,
      holidayDates: unitHolidayRows.map(row => String(row.holiday_date || '').slice(0, 10))
    };
  }

  function initializeActionWorkingOptions(dialog, prefix) {
    const defaults = toolbarWorkingOptions();
    const values = {
      sundays: defaults.includeSundays,
      holidays: defaults.includeHolidays,
      cascade: defaults.autoCascade
    };
    Object.keys(values).forEach(key => {
      const input = dialog.querySelector(`[data-lp-${prefix}-${key}]`);
      if (input) input.checked = values[key];
    });
  }

  function setHolidayStatus(message, isError = false) {
    const status = document.querySelector('[data-lp-holiday-status]');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  }

  function setHolidayControlsDisabled(disabled) {
    document.querySelectorAll('[data-lp-toolbar-holidays], [data-lp-push-holidays], [data-lp-shift-holidays]')
      .forEach(input => {
        input.disabled = disabled;
        if (disabled) input.checked = false;
      });
  }

  function selectedUnitName(unitId) {
    const data = plannerContext()?.data;
    return (data?.factory_capacity_master || []).find(unit => String(unit.id || '') === String(unitId))
      ?.unit_name || 'Selected unit';
  }

  async function loadUnitHolidayCalendar(force = false) {
    const scope = tenantScope();
    if (!scope.unitId) {
      throw new Error('Select one manufacturing unit before loading its holiday calendar.');
    }
    const scopeKey = `${scope.companyId}:${scope.unitId}`;
    if (loadedHolidayUnitId && loadedHolidayUnitId !== scopeKey) {
      unitHolidayRows = [];
      loadedHolidayUnitId = '';
      setHolidayControlsDisabled(true);
    }
    if (!force && loadedHolidayUnitId === scopeKey) return unitHolidayRows;
    if (!window.unitHolidayApi?.listForSelectedUnit) {
      throw new Error('Unit holiday service is unavailable. Refresh the dashboard and try again.');
    }
    setHolidayStatus('Loading selected unit holiday dates…');
    const rows = await window.unitHolidayApi.listForSelectedUnit();
    if (!Array.isArray(rows)) throw new Error('The selected unit holiday service returned invalid data.');
    const activeScope = tenantScope();
    if (String(activeScope.companyId || '') !== String(scope.companyId) ||
        String(activeScope.unitId || '') !== String(scope.unitId)) {
      throw new Error('The selected manufacturing unit changed while its holiday calendar was loading. Retry the action.');
    }
    unitHolidayRows = rows;
    loadedHolidayUnitId = scopeKey;
    holidayLoadMessage = '';
    setHolidayControlsDisabled(false);
    setHolidayStatus(`${rows.length} holiday date${rows.length === 1 ? '' : 's'} configured for ${selectedUnitName(scope.unitId)}.`);
    return rows;
  }

  async function prepareActionWorkingOptions(dialog, prefix) {
    try {
      await loadUnitHolidayCalendar(true);
    } catch (error) {
      holidayLoadMessage = error.message || 'Unit holiday dates could not be loaded.';
      unitHolidayRows = [];
      loadedHolidayUnitId = '';
      setHolidayControlsDisabled(true);
      setHolidayStatus(holidayLoadMessage, true);
    }
    initializeActionWorkingOptions(dialog, prefix);
  }

  function renderUnitHolidayList(dialog) {
    const list = dialog.querySelector('[data-lp-holiday-list]');
    if (!list) return;
    list.replaceChildren();
    if (!unitHolidayRows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No holiday dates configured for this unit.';
      list.appendChild(empty);
      return;
    }
    unitHolidayRows.forEach(row => {
      const item = document.createElement('li');
      const details = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = row.holiday_name;
      const date = document.createElement('small');
      date.textContent = row.holiday_date;
      details.append(name, date);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.lpHolidayDelete = row.id;
      remove.textContent = 'Remove';
      item.append(details, remove);
      list.appendChild(item);
    });
  }

  async function openUnitHolidayDialog() {
    const dialog = document.querySelector('[data-lp-holiday-dialog]');
    if (!dialog) {
      window.showAppNotification?.('The unit holiday dialog is unavailable. Reload the Line Plan.', 'error');
      return;
    }
    const error = dialog.querySelector('[data-lp-holiday-error]');
    error.hidden = true;
    try {
      await loadUnitHolidayCalendar(true);
      renderUnitHolidayList(dialog);
      dialog.showModal();
    } catch (failure) {
      holidayLoadMessage = failure instanceof Error ? failure.message : 'Unit holiday dates could not be loaded.';
      setHolidayControlsDisabled(true);
      setHolidayStatus(holidayLoadMessage, true);
      error.textContent = holidayLoadMessage;
      error.hidden = false;
      dialog.showModal();
    }
  }

  function bindWorkingCalendarUi() {
    if (workingCalendarUiBound) return;
    workingCalendarUiBound = true;
    document.querySelectorAll('[data-lp-toolbar-sundays], [data-lp-toolbar-holidays], [data-lp-toolbar-cascade]')
      .forEach(input => { input.dataset.lpAppliedValue = String(input.checked); });
    document.addEventListener('change', event => {
      const input = event.target;
      if (!input.matches?.('[data-lp-toolbar-sundays], [data-lp-toolbar-holidays], [data-lp-toolbar-cascade]')) return;
      const isCalendarToggle = input.matches('[data-lp-toolbar-sundays], [data-lp-toolbar-holidays]');
      const previous = {
        includeSundays: document.querySelector('[data-lp-toolbar-sundays]')?.dataset.lpAppliedValue === 'true',
        includeHolidays: document.querySelector('[data-lp-toolbar-holidays]')?.dataset.lpAppliedValue === 'true',
        autoCascade: document.querySelector('[data-lp-toolbar-cascade]')?.dataset.lpAppliedValue !== 'false',
        holidayDates: unitHolidayRows.map(row => String(row.holiday_date || '').slice(0, 10))
      };
      document.querySelectorAll('[data-lp-push-dialog], [data-lp-shift-dialog]').forEach(dialog => {
        const prefix = dialog.matches('[data-lp-push-dialog]') ? 'push' : 'shift';
        initializeActionWorkingOptions(dialog, prefix);
      });
      if (!isCalendarToggle) {
        input.dataset.lpAppliedValue = String(input.checked);
        return;
      }
      input.disabled = true;
      const applyButton = document.querySelector('[data-lp-toolbar-sunday-all]');
      if (applyButton) applyButton.disabled = true;
      recalculateWorkingCalendarBookings(previous)
        .then(({ recalculated, cascaded }) => {
          input.dataset.lpAppliedValue = String(input.checked);
          window.showAppNotification?.(
            `${recalculated} booking(s) recalculated${cascaded ? `; ${cascaded} subsequent booking(s) cascaded` : ''}.`,
            'success'
          );
        })
        .catch(error => {
          applyToolbarWorkingOptions(previous);
          document.querySelectorAll('[data-lp-push-dialog], [data-lp-shift-dialog]').forEach(dialog => {
            const prefix = dialog.matches('[data-lp-push-dialog]') ? 'push' : 'shift';
            initializeActionWorkingOptions(dialog, prefix);
          });
          window.showAppNotification?.(
            error instanceof Error ? error.message : 'Could not recalculate the working calendar.',
            'error'
          );
        })
        .finally(() => {
          input.disabled = false;
          if (applyButton) applyButton.disabled = false;
        });
    });
    document.addEventListener('click', event => {
      if (event.target.closest?.('[data-lp-toolbar-sunday-all]')) {
        event.preventDefault();
        const button = event.target.closest('[data-lp-toolbar-sunday-all]');
        const previous = {
          includeSundays: document.querySelector('[data-lp-toolbar-sundays]')?.dataset.lpAppliedValue === 'true',
          includeHolidays: document.querySelector('[data-lp-toolbar-holidays]')?.dataset.lpAppliedValue === 'true',
          autoCascade: document.querySelector('[data-lp-toolbar-cascade]')?.dataset.lpAppliedValue !== 'false',
          holidayDates: unitHolidayRows.map(row => String(row.holiday_date || '').slice(0, 10))
        };
        button.disabled = true;
        recalculateWorkingCalendarBookings(previous)
          .then(({ recalculated, cascaded }) => {
            window.showAppNotification?.(
              `${recalculated} visible booking(s) recalculated${cascaded ? `; ${cascaded} subsequent booking(s) cascaded` : ''}.`,
              'success'
            );
          })
          .catch(error => {
            window.showAppNotification?.(
              error instanceof Error ? error.message : 'Could not apply the Sunday default.',
              'error'
            );
          })
          .finally(() => { button.disabled = false; });
        return;
      }
      if (event.target.closest?.('[data-lp-manage-holidays]')) {
        event.preventDefault();
        openUnitHolidayDialog();
        return;
      }
      const remove = event.target.closest?.('[data-lp-holiday-delete]');
      if (!remove) return;
      const dialog = remove.closest('[data-lp-holiday-dialog]');
      const error = dialog?.querySelector('[data-lp-holiday-error]');
      if (!dialog || !window.unitHolidayApi?.deleteForSelectedUnit) return;
      remove.disabled = true;
      window.unitHolidayApi.deleteForSelectedUnit(remove.dataset.lpHolidayDelete)
        .then(() => loadUnitHolidayCalendar(true))
        .then(() => renderUnitHolidayList(dialog))
        .catch(failure => {
          if (error) {
            error.textContent = failure.message || 'The holiday could not be removed.';
            error.hidden = false;
          }
        })
        .finally(() => { remove.disabled = false; });
    });
    document.querySelector('[data-lp-holiday-close]')?.addEventListener('click', () =>
      document.querySelector('[data-lp-holiday-dialog]')?.close()
    );
    document.querySelector('[data-lp-holiday-form]')?.addEventListener('submit', event => {
      event.preventDefault();
      const dialog = event.currentTarget.closest('[data-lp-holiday-dialog]');
      const date = dialog.querySelector('[data-lp-holiday-date]');
      const name = dialog.querySelector('[data-lp-holiday-name]');
      const error = dialog.querySelector('[data-lp-holiday-error]');
      const submit = dialog.querySelector('[data-lp-holiday-add]');
      if (!window.unitHolidayApi?.addForSelectedUnit) {
        error.textContent = 'Unit holiday service is unavailable. Refresh the dashboard and try again.';
        error.hidden = false;
        return;
      }
      submit.disabled = true;
      error.hidden = true;
      window.unitHolidayApi?.addForSelectedUnit(date.value, name.value)
        .then(() => {
          date.value = '';
          name.value = '';
          return loadUnitHolidayCalendar(true);
        })
        .then(() => renderUnitHolidayList(dialog))
        .catch(failure => {
          error.textContent = failure.message || 'The holiday could not be saved.';
          error.hidden = false;
        })
        .finally(() => { submit.disabled = false; });
    });
  }

  function learningCurveInfo(plan) {
    const summary = normalizedPlanSummary(plan);
    const rows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    const efficiencies = rows.map(row =>
      Number(row?.efficiencyPercent ?? row?.efficiency_percent) || 0
    );
    const peakEfficiency = Number(plan?.peak_efficiency_percent ?? plan?.peakEfficiencyPercent)
      || Number(summary.peakEfficiencyPercent)
      || Math.max(...efficiencies, 0);
    const peakIndex = efficiencies.findIndex(value => value >= peakEfficiency);
    const daysToPeak = Number(plan?.days_to_peak ?? plan?.daysToPeak ?? summary.daysToPeak)
      || (peakIndex >= 0 ? peakIndex + 1 : rows.length);
    return {
      summary,
      rows,
      efficiencies,
      peakEfficiency,
      daysToPeak,
      hasPreviousCurve: rows.length > 0 && peakEfficiency > 0 && daysToPeak > 0
    };
  }

  function defaultRampSettings(plan, peakOutput, preferredMode) {
    const { summary, rows, hasPreviousCurve } = learningCurveInfo(plan);
    const peak = Math.max(1, Math.floor(Number(peakOutput) || 1));
    const customDailyOutputs = [0, 1, 2].map(index => {
      const savedCustomOutput = Math.floor(Number(summary.customDailyOutputs?.[index]) || 0);
      if (savedCustomOutput > 0) return Math.min(peak, savedCustomOutput);
      const savedOutput = Math.floor(Number(rows[index]?.output) || 0);
      if (savedOutput > 0) return Math.min(peak, savedOutput);
      const proportion = [0.5, 0.75, 0.9][index];
      return Math.max(1, Math.min(peak, Math.round(peak * proportion)));
    });
    const requestedMode = ['previous', 'peak', 'custom'].includes(preferredMode)
      ? preferredMode
      : hasPreviousCurve ? 'previous' : 'peak';
    return {
      rampMode: requestedMode === 'previous' && !hasPreviousCurve ? 'peak' : requestedMode,
      customDailyOutputs
    };
  }

  function readShiftRampControl(container, fallback = {}) {
    const selected = container?.querySelector('[data-lp-shift-ramp-mode][aria-pressed="true"]');
    const outputInputs = [
      '[data-lp-shift-ramp-day-one]',
      '[data-lp-shift-ramp-day-two]',
      '[data-lp-shift-ramp-day-three]'
    ];
    return {
      rampMode: selected?.dataset.lpShiftRampMode || fallback.rampMode || 'peak',
      customDailyOutputs: outputInputs.map((selector, index) => {
        const input = container?.querySelector(selector);
        return input ? Number(input.value) : Number(fallback.customDailyOutputs?.[index]) || 0;
      })
    };
  }

  function configureShiftRampControl(container, state, plan, peakOutput) {
    if (!container || !state) return;
    const info = learningCurveInfo(plan);
    const defaults = defaultRampSettings(plan, peakOutput, state.rampMode);
    state.rampMode = defaults.rampMode;
    state.customDailyOutputs = Array.isArray(state.customDailyOutputs) &&
      state.customDailyOutputs.length === 3
      ? state.customDailyOutputs
      : defaults.customDailyOutputs;
    container.querySelectorAll('[data-lp-shift-ramp-mode]').forEach(button => {
      const mode = button.dataset.lpShiftRampMode;
      button.disabled = mode === 'previous' && !info.hasPreviousCurve;
      button.setAttribute('aria-pressed', String(mode === state.rampMode));
    });
    const customFields = container.querySelector('[data-lp-shift-custom-ramp]');
    if (customFields) customFields.hidden = state.rampMode !== 'custom';
    container.querySelectorAll('[data-lp-shift-ramp-day-one], [data-lp-shift-ramp-day-two], [data-lp-shift-ramp-day-three]')
      .forEach((input, index) => {
        const value = Number(state.customDailyOutputs[index]) || defaults.customDailyOutputs[index];
        input.value = String(value);
        input.max = String(Math.max(1, Math.floor(Number(peakOutput) || 1)));
      });
    const message = container.querySelector('[data-lp-shift-ramp-message]');
    if (message) message.textContent = pushRampModeMessage(state.rampMode, info.hasPreviousCurve);
  }

  function formatScheduleBreakdown(schedule, rampMode, peakOutput, peakEfficiency) {
    const rows = Array.isArray(schedule?.learningCurveRows) ? schedule.learningCurveRows : [];
    const workingDays = rows.length;
    if (!workingDays) return 'No working production days calculated.';
    const peak = Math.max(1, Math.floor(Number(schedule.effectiveDailyOutput ?? peakOutput) || 1));
    const hours = normalizeWorkingHours(schedule.workingHoursPerDay, 8);
    const efficiency = Number(peakEfficiency) > 0 ? `${Math.round(Number(peakEfficiency))}%` : null;
    const peakIndex = rampMode === 'peak'
      ? 0
      : rampMode === 'custom'
        ? Math.min(3, rows.length)
        : rows.findIndex(row => efficiency &&
          Number(row.efficiencyPercent ?? row.efficiency_percent) >= Number(peakEfficiency));
    const rampRows = peakIndex >= 0 ? rows.slice(0, peakIndex) : rows;
    const peakRows = peakIndex >= 0 ? rows.slice(peakIndex) : [];
    const details = rampRows.slice(0, 4).map(row => {
      const percent = Number(row.efficiencyPercent ?? row.efficiency_percent);
      return `D${row.day}: ${Number(row.output).toLocaleString('en-IN')}` +
        `${Number.isFinite(percent) ? ` (${Math.round(percent)}%)` : ''}`;
    });
    if (rampRows.length > 4) details.push(`+${rampRows.length - 4} ramp day(s)`);
    if (peakRows.length) {
      const firstPeakDay = Number(peakRows[0].day) || peakIndex + 1;
      const last = peakRows[peakRows.length - 1];
      const fullPeakDays = peakRows.filter(row => Number(row.output) >= peak).length;
      details.push(
        `D${firstPeakDay}+: ${peak.toLocaleString('en-IN')}/d` +
        `${efficiency ? ` (${efficiency} Peak)` : ' Peak'}` +
        `${fullPeakDays > 1 ? ` × ${fullPeakDays} days` : ''}` +
        `${Number(last.output) < peak ? ` · final day ${Number(last.output).toLocaleString('en-IN')} pcs` : ''}`
      );
    } else if (rows.length > rampRows.length) {
      details.push(`${rows.length - rampRows.length} peak day(s)`);
    }
    const prefix = rampMode === 'peak'
      ? `${hours}h/day · Peak mode: ${workingDays} working days @ ${peak.toLocaleString('en-IN')} pcs/day`
      : `${hours}h/day · ${workingDays} working days · Peak ${peak.toLocaleString('en-IN')} pcs/day`;
    return `${prefix}${details.length ? ` · ${details.join(' → ')}` : ''}`;
  }

  function buildLineLegSchedule({
    quantity,
    startISO,
    dailyOutput,
    workingHoursPerDay,
    day1Output,
    plan,
    rampMode,
    customDailyOutputs,
    workingCalendar: calendarOverrides,
    workingHoursByDate: requestedDateHours,
    manpowerByDate: requestedDateManpower,
    plannedManpower: requestedPlannedManpower,
    dayRolesByDate: requestedDateRoles,
    baseRoleCounts: requestedBaseRoleCounts
  }) {
    const qty = Number(quantity) || 0;
    const output = Number(dailyOutput) || 0;
    if (!Number.isInteger(qty) || qty <= 0 || !Number.isInteger(output) || output <= 0) {
      throw new Error('Each shift leg needs a positive whole-number quantity and daily output.');
    }
    if (!parseISODate(startISO)) throw new Error('Choose a valid start date for every shift leg.');

    const curve = learningCurveInfo(plan);
    const { summary: sourceSummary, rows: sourceCurveRows, efficiencies, peakEfficiency, daysToPeak, hasPreviousCurve } = curve;
    const shiftHours = normalizeWorkingHours(
      workingHoursPerDay,
      plan?.working_hours_per_day ?? sourceSummary.workingHoursPerDay ?? 8
    );
    const workingCalendar = resolveWorkingCalendar(plan, calendarOverrides || {});
    const sourceDateHours = normalizeDateWorkingHours(sourceSummary.workingHoursByDate);
    const workingHoursByDate = requestedDateHours === undefined
      ? remapDateWorkingHours(plan, sourceSummary, sourceDateHours, startISO, workingCalendar)
      : normalizeDateWorkingHours(requestedDateHours);
    const sourceDateManpower = normalizeDateManpower(sourceSummary.manpowerByDate);
    const manpowerByDate = requestedDateManpower === undefined
      ? remapDateManpower(plan, sourceSummary, sourceDateManpower, startISO, workingCalendar)
      : normalizeDateManpower(requestedDateManpower);
    const baseRoleCounts = normalizeRoleCounts(
      requestedBaseRoleCounts ?? sourceSummary.baseRoleCounts ?? {}
    );
    const baseRoleManpower = roleCountTotal(baseRoleCounts) ||
      Math.floor(Number(sourceSummary.baseRoleManpower) || 0);
    const dayRolesByDate = requestedDateRoles === undefined
      ? remapDateRoleMap(
        plan,
        sourceSummary,
        normalizeDateRoleMap(sourceSummary.dayRolesByDate, baseRoleCounts),
        startISO,
        workingCalendar
      )
      : normalizeDateRoleMap(requestedDateRoles, baseRoleCounts);
    const plannedManpower = Math.floor(Number(
      requestedPlannedManpower ?? sourceSummary.plannedManpower ?? baseRoleManpower
    ) || baseRoleManpower);
    if (Object.keys(manpowerByDate).length && plannedManpower <= 0) {
      throw new Error('A planned manpower baseline is required for per-date manpower overrides.');
    }
    if (Object.keys(dayRolesByDate).length && baseRoleManpower <= 0) {
      throw new Error('Base role counts are required for per-date role-wise manpower overrides.');
    }
    const hoursForDate = date => workingHoursByDate[toISODate(date)] ?? shiftHours;
    const rolesForDate = date => dayRolesByDate[toISODate(date)] || baseRoleCounts;
    const manpowerForDate = date => {
      const dateISO = toISODate(date);
      if (Object.prototype.hasOwnProperty.call(dayRolesByDate, dateISO)) {
        return roleCountTotal(dayRolesByDate[dateISO]);
      }
      return manpowerByDate[dateISO] ?? (baseRoleManpower || plannedManpower);
    };
    const manpowerRatioForDate = date => {
      const dateISO = toISODate(date);
      const activeManpower = manpowerForDate(date);
      if (Object.prototype.hasOwnProperty.call(dayRolesByDate, dateISO)) {
        return baseRoleManpower > 0 ? activeManpower / baseRoleManpower : 0;
      }
      if (Object.prototype.hasOwnProperty.call(manpowerByDate, dateISO)) {
        return plannedManpower > 0 ? activeManpower / plannedManpower : 1;
      }
      return 1;
    };
    const scheduledManpowerByDate = Object.fromEntries([
      ...new Set([...Object.keys(manpowerByDate), ...Object.keys(dayRolesByDate)])
    ].map(date => [date, manpowerForDate(parseISODate(date))]));
    const manpowerRatioByDate = Object.fromEntries([
      ...new Set([...Object.keys(manpowerByDate), ...Object.keys(dayRolesByDate)])
    ].map(date => [date, manpowerRatioForDate(parseISODate(date))]));
    const outputForHours = (baseOutput, hours, date) => {
      const activeManpower = manpowerForDate(date);
      if (activeManpower <= 0) return 0;
      return Math.max(1, Math.round(
        baseOutput * hours / shiftHours * manpowerRatioForDate(date)
      ));
    };
    const effectiveOutput = output * shiftHours / 8;
    if (effectiveOutput <= 0) {
      throw new Error(`Peak output ${output} pcs/day at ${shiftHours}h/day must be greater than zero.`);
    }
    const effectiveCustomOutputs = Array.isArray(customDailyOutputs)
      ? customDailyOutputs.map(value => Number(value) * shiftHours / 8)
      : [];
    if (effectiveCustomOutputs.some(value => value <= 0)) {
      throw new Error(`A custom daily output must be greater than zero at ${shiftHours}h/day.`);
    }
    const explicitDayOneOutput = Number(day1Output) || 0;
    if (explicitDayOneOutput < 0 || explicitDayOneOutput > output) {
      throw new Error('Day 1 output must be between zero and peak daily output.');
    }
    const savedOverrides = sourceSummary.efficiencyOverrides &&
      typeof sourceSummary.efficiencyOverrides === 'object'
      ? sourceSummary.efficiencyOverrides
      : null;
    const efficiencyOverrides = savedOverrides && Object.keys(savedOverrides).length
      ? { ...savedOverrides }
      : Object.fromEntries(efficiencies.map((value, index) => [String(index + 1), value]));
    const mode = ['previous', 'peak', 'custom'].includes(rampMode) ? rampMode : '';
    const useExplicitRamp = !mode && explicitDayOneOutput > 0;
    const rampDays = Math.max(1, Math.floor(Number(daysToPeak) || 5));
    const useLearningCurve = mode === 'previous' ||
      (!mode && !useExplicitRamp && hasPreviousCurve);
    let rows = [];

    if (mode === 'previous') {
      if (!hasPreviousCurve) {
        throw new Error('No saved learning curve is available for this style. Choose Peak Output or Custom / Manual Ramp.');
      }
      if (!window.ProductionLearningCurve?.build) {
        throw new Error('The saved learning-curve service is unavailable. Reload the dashboard and try again.');
      }
      rows = window.ProductionLearningCurve.build({
        startDate: startISO,
        orderQuantity: qty,
        peakDailyOutput: effectiveOutput,
        workingHoursPerDay: shiftHours,
        workingHoursByDate,
        manpowerByDate: scheduledManpowerByDate,
        manpowerRatioByDate,
        plannedManpower,
        peakEfficiencyPercent: peakEfficiency,
        daysToPeak,
        includeSundays: workingCalendar.includeSundays,
        includeHolidays: workingCalendar.includeHolidays,
        holidayDates: workingCalendar.holidayDates,
        efficiencyOverrides
      });
    } else if (mode === 'peak' || mode === 'custom') {
      const manualOutputs = mode === 'peak'
        ? [effectiveOutput, effectiveOutput, effectiveOutput]
        : effectiveCustomOutputs;
      if (mode === 'custom' && (
        manualOutputs.length !== 3 ||
        manualOutputs.some(value => !Number.isFinite(value) || value <= 0 || value > effectiveOutput)
      )) {
        throw new Error('Enter Day 1, Day 2, and Day 3 base outputs as positive whole numbers no greater than Peak Daily Output.');
      }
      const effectivePeakEfficiency = peakEfficiency > 0 ? peakEfficiency : 100;
      const capacityAt100 = effectiveOutput * 100 / effectivePeakEfficiency;
      let remaining = qty;
      let cursor = parseISODate(startISO);
      for (let calendarDay = 0; remaining > 0 && calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, workingCalendar)) {
          const workDay = rows.length + 1;
          const targetOutput = mode === 'peak'
            ? effectiveOutput
            : workDay <= 3 ? manualOutputs[workDay - 1] : effectiveOutput;
          const workingHours = hoursForDate(cursor);
          const dailyQty = Math.min(outputForHours(targetOutput, workingHours, cursor), remaining);
          remaining -= dailyQty;
          rows.push({
            day: workDay,
            date: new Date(cursor),
            workingHoursPerDay: workingHours,
            output: dailyQty,
            efficiencyPercent: Math.min(100, Math.round(targetOutput / capacityAt100 * 100)),
            cumulativeOutput: qty - remaining
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      if (remaining > 0) throw new Error('The output schedule could not complete within the supported date range.');
    } else if (useExplicitRamp) {
      let remaining = qty;
      let cursor = parseISODate(startISO);
      for (let calendarDay = 0; remaining > 0 && calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, workingCalendar)) {
          const workDay = rows.length + 1;
          const progress = rampDays <= 1 ? 1 : Math.min(1, (workDay - 1) / (rampDays - 1));
          const effectiveDayOneOutput = explicitDayOneOutput * shiftHours / 8;
          const target = Math.min(effectiveOutput,
            effectiveDayOneOutput + (effectiveOutput - effectiveDayOneOutput) * progress);
          const workingHours = hoursForDate(cursor);
          const dailyQty = Math.min(outputForHours(target, workingHours, cursor), remaining);
          remaining -= dailyQty;
          rows.push({
            day: workDay,
            date: new Date(cursor),
            workingHoursPerDay: workingHours,
            output: dailyQty,
            efficiencyPercent: Math.round(target / effectiveOutput * 100),
            cumulativeOutput: qty - remaining
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      if (remaining > 0) throw new Error('The ramp-up schedule could not be calculated within the supported date range.');
    } else if (useLearningCurve) {
      if (!window.ProductionLearningCurve?.build) {
        throw new Error('The saved learning-curve service is unavailable. Reload the dashboard and try again.');
      }
      rows = window.ProductionLearningCurve.build({
        startDate: startISO,
        orderQuantity: qty,
        peakDailyOutput: effectiveOutput,
        workingHoursPerDay: shiftHours,
        workingHoursByDate,
        manpowerByDate: scheduledManpowerByDate,
        manpowerRatioByDate,
        plannedManpower,
        peakEfficiencyPercent: peakEfficiency,
        daysToPeak,
        includeSundays: workingCalendar.includeSundays,
        includeHolidays: workingCalendar.includeHolidays,
        holidayDates: workingCalendar.holidayDates,
        efficiencyOverrides
      });
    } else {
      let remaining = qty;
      let cursor = parseISODate(startISO);
      for (let calendarDay = 0; remaining > 0 && calendarDay < 20000; calendarDay += 1) {
        if (isWorkingDate(cursor, workingCalendar)) {
          const workingHours = hoursForDate(cursor);
          const dailyQty = Math.min(outputForHours(effectiveOutput, workingHours, cursor), remaining);
          remaining -= dailyQty;
          rows.push({
            day: rows.length + 1,
            date: new Date(cursor),
            workingHoursPerDay: workingHours,
            output: dailyQty,
            efficiencyPercent: peakEfficiency > 0 ? peakEfficiency : null,
            cumulativeOutput: qty - remaining
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      if (remaining > 0) throw new Error('The shift leg could not be scheduled within the supported date range.');
    }

    if (!rows.length) throw new Error('The shift leg has no working production days.');
    const endISO = toISODate(rows[rows.length - 1].date);
    const learningCurveRows = mode || useLearningCurve || useExplicitRamp
      ? rows.map(row => ({
          day: row.day,
          date: toISODate(row.date),
          output: row.output,
          workingHoursPerDay: row.workingHoursPerDay ?? shiftHours,
          efficiencyPercent: row.efficiencyPercent,
          cumulativeOutput: row.cumulativeOutput
        }))
      : [];
    const hasManpowerBaseline = baseRoleManpower > 0 || plannedManpower > 0;
    const dailySchedule = rows.map(row => {
      const hours = row.workingHoursPerDay ?? shiftHours;
      const activeManpower = manpowerForDate(row.date);
      return {
        d: toISODate(row.date),
        w: 1,
        c: 0,
        s: Math.round(row.output),
        f: 0,
        h: hours,
        ...(hasManpowerBaseline ? {
          m: activeManpower,
          mpRatio: manpowerRatioForDate(row.date),
          roles: rolesForDate(row.date),
          availableMinutes: Math.round(activeManpower * hours * 60)
        } : {})
      };
    });
    const outputOverrides = Object.fromEntries(rows.map(row => [
      String(row.day),
      Number(row.efficiencyPercent) || 0
    ]));
    const customEfficiencyOverrides = mode === 'custom'
      ? Object.fromEntries([
        ...effectiveCustomOutputs.map((value, index) => [
          String(index + 1),
          Math.min(100, Math.round(Number(value) / (effectiveOutput * 100 / (peakEfficiency || 100)) * 100))
        ]),
        ['4', peakEfficiency || 100]
      ])
      : mode === 'peak'
        ? Object.fromEntries(Array.from({ length: 4 }, (_, index) => [
          String(index + 1),
          peakEfficiency || 100
        ]))
        : outputOverrides;
    const priorTotalCost = Number(plan?.total_labor_cost ?? plan?.total_manufacturing_cost
      ?? plan?.total_cost ?? sourceSummary.totalLaborCost ?? sourceSummary.total_labor_cost) || 0;
    const priorProductionDays = Number(sourceSummary.productionDays) || sourceCurveRows.length;
    const previousHours = normalizeWorkingHours(
      plan?.working_hours_per_day ?? sourceSummary.workingHoursPerDay ?? 8
    );
    const savedDailyLaborCost = Number(plan?.daily_manufacturing_cost ?? plan?.base_daily_cost
      ?? sourceSummary.dailyLaborCost ?? sourceSummary.dailyManufacturingCost) || 0;
    const dailyLaborCostAt8Hours = Number(sourceSummary.dailyLaborCostAt8Hours) ||
      (savedDailyLaborCost > 0
        ? savedDailyLaborCost * 8 / previousHours
        : priorTotalCost > 0 && priorProductionDays > 0
          ? priorTotalCost / priorProductionDays * 8 / previousHours
          : 0);
    const dailyLaborCost = dailyLaborCostAt8Hours * shiftHours / 8;
    const totalLaborCost = dailyLaborCost > 0
      ? rows.reduce((sum, row) => sum + Math.round(
        dailyLaborCostAt8Hours *
        (row.workingHoursPerDay ?? shiftHours) / 8 *
        manpowerRatioForDate(row.date)
      ), 0)
      : null;
    const dailyScheduleWithCosts = dailySchedule.map((day, index) => ({
      ...day,
      dailyWageCost: dailyLaborCostAt8Hours > 0
        ? Math.round(dailyLaborCostAt8Hours *
          (rows[index].workingHoursPerDay ?? shiftHours) / 8 *
          manpowerRatioForDate(rows[index].date))
        : null
    }));
    const planSummary = {
      ...sourceSummary,
      sewingStartDate: startISO,
      sewingEndDate: endISO,
      sewingDailyOutput: output,
      workingHoursPerDay: shiftHours,
      workingHoursByDate,
      manpowerByDate,
      baseRoleCounts,
      baseRoleManpower,
      dayRolesByDate,
      ...(plannedManpower > 0 ? { plannedManpower } : {}),
      includeSundays: workingCalendar.includeSundays,
      includeHolidays: workingCalendar.includeHolidays,
      holidayDates: workingCalendar.holidayDates,
      dailySchedule: dailyScheduleWithCosts,
      learningCurveRows,
      productionDays: rows.length,
      calendarDays: diffDaysISO(startISO, endISO) + 1,
      ...(totalLaborCost !== null ? { totalLaborCost } : {}),
      ...(dailyLaborCostAt8Hours > 0 ? { dailyLaborCostAt8Hours, dailyLaborCost } : {}),
      outputRampMode: mode || sourceSummary.outputRampMode || null,
      customDailyOutputs: mode === 'custom'
        ? customDailyOutputs.map(value => Math.floor(Number(value)))
        : mode === 'peak' ? [output, output, output]
          : sourceSummary.customDailyOutputs || null,
      peakEfficiencyPercent: peakEfficiency || sourceSummary.peakEfficiencyPercent || null,
      daysToPeak: mode === 'peak' ? 1
        : mode === 'custom' ? 4
          : useExplicitRamp ? rampDays : useLearningCurve ? daysToPeak : null,
      efficiencyOverrides: mode === 'previous' || useLearningCurve
        ? efficiencyOverrides
        : mode === 'peak' || mode === 'custom' || useExplicitRamp
          ? mode === 'custom' || mode === 'peak' ? customEfficiencyOverrides : outputOverrides
          : {},
      ...(useExplicitRamp ? { sewingDayOneOutput: explicitDayOneOutput } : {}),
      ...(mode === 'custom' ? { customDailyOutputs: customDailyOutputs.map(Number) } : {}),
      dailyCapacityAt100Percent: mode === 'peak' || mode === 'custom'
        ? output * 100 / (peakEfficiency || 100)
        : useExplicitRamp
        ? output * 100
        : useLearningCurve
        ? output * 100 / peakEfficiency
        : sourceSummary.dailyCapacityAt100Percent || null
    };
    return {
      startISO,
      endISO,
      dailyOutput: output,
      effectiveDailyOutput: effectiveOutput,
      workingHoursPerDay: shiftHours,
      totalLaborCost,
      dailySchedule: dailyScheduleWithCosts,
      learningCurveRows,
      planSummary,
      useLearningCurve,
      rampMode: mode || null
    };
  }

  function estimateEndDate({ quantity, startISO, dailyOutput, workingHoursPerDay, plan, workingCalendar }) {
    return buildLineLegSchedule({
      quantity, startISO, dailyOutput, workingHoursPerDay, plan, workingCalendar
    }).endISO;
  }

  function bookingDailyOutput(bookingLike) {
    return Number(bookingLike?.dailyOutput ?? bookingLike?.row?.dailyOutput
      ?? bookingLike?.allocation?.daily_output) || 0;
  }

  function buildMovePayload(dragPayload, line, startISO) {
    const qty = Number(dragPayload.quantity) || 0;
    const dailyOutput = Number(dragPayload.dailyOutput ?? dragPayload.item?.dailyOutput) ||
      bookingDailyOutput(dragPayload.booking) || 250;
    const workingHoursPerDay = normalizeWorkingHours(
      dragPayload.booking?.row?.allocation?.working_hours_per_day ??
      dragPayload.booking?.row?.plan?.working_hours_per_day ??
      dragPayload.item?.allocation?.working_hours_per_day ??
      dragPayload.item?.workingHoursPerDay ?? 8
    );
    const workingOptions = toolbarWorkingOptions();
    const workingCalendar = resolveWorkingCalendar(
      dragPayload.booking?.row?.plan || dragPayload.item?.plan || null,
      workingOptions
    );
    const endISO = estimateEndDate({
      quantity: qty,
      startISO,
      dailyOutput,
      workingHoursPerDay,
      plan: dragPayload.booking?.row?.plan || dragPayload.item?.plan || null,
      workingCalendar
    }) || addDaysISO(startISO, Math.ceil(qty / Math.max(1, dailyOutput)));
    return {
      kind: dragPayload.kind, // 'booking' | 'allocation' | 'order'
      rowId: dragPayload.rowId || null,
      allocationId: dragPayload.allocationId || dragPayload.rowId || null,
      item: dragPayload.item || null,
      line,
      sourceLineId: dragPayload.sourceLineId || null,
      plan: dragPayload.booking?.row?.plan || dragPayload.item?.plan || null,
      workingCalendar,
      autoCascade: workingOptions.autoCascade,
      startISO,
      endISO,
      quantity: qty,
      dailyOutput,
      workingHoursPerDay
    };
  }

  function ensureGhost() {
    if (dnd.ghost) return dnd.ghost;
    const scroll = document.querySelector('#ppa-line-plan-host .ppa-clean-scroll, .ppa-gantt-table')?.closest('.ppa-clean-scroll')
      || document.querySelector('.ppa-gantt-table')?.parentElement;
    if (!scroll) return null;
    if (!getComputedStyle(scroll).position || getComputedStyle(scroll).position === 'static') {
      scroll.style.position = 'relative';
    }
    const ghost = document.createElement('div');
    ghost.className = 'lp-ghost-bar';
    ghost.hidden = true;
    scroll.appendChild(ghost);
    dnd.ghost = ghost;
    return ghost;
  }

  function showGhost(lineRow, startIdx, spanDays, blocked) {
    const ghost = ensureGhost();
    if (!ghost || !lineRow) { if (ghost) ghost.hidden = true; return; }
    ghost.classList.toggle('lp-ghost--blocked', !!blocked);
    const cells = lineRow.querySelectorAll('td.ppa-gantt-cell');
    if (!cells.length) { ghost.hidden = true; return; }
    const table = lineRow.closest('table');
    const firstCell = cells[0];
    const colWidth = firstCell.getBoundingClientRect().width || 28;
    const rowRect = lineRow.getBoundingClientRect();
    const scrollRect = ghost.parentElement.getBoundingClientRect();
    const startX = firstCell.getBoundingClientRect().left - scrollRect.left + (startIdx * colWidth);
    ghost.style.left = `${Math.max(0, startX)}px`;
    ghost.style.top = `${rowRect.top - scrollRect.top + rowRect.height * 0.28}px`;
    ghost.style.width = `${Math.max(colWidth, spanDays * colWidth)}px`;
    ghost.style.height = `${Math.max(14, rowRect.height * 0.44)}px`;
    ghost.hidden = false;
  }

  function hideGhost() { if (dnd.ghost) dnd.ghost.hidden = true; }

  function cellDayIndex(cell) {
    const row = cell.closest('tr[data-lp-line-row]');
    if (!row) return -1;
    const cells = Array.from(row.querySelectorAll('td.ppa-gantt-cell'));
    // colspan cells occupy multiple day columns; find which day column `cell` starts at.
    const days = matrixDaysISO();
    let col = 0;
    for (const c of cells) {
      const span = Number(c.getAttribute('colspan')) || 1;
      if (c === cell) return col < days.length ? col : -1;
      col += span;
    }
    return -1;
  }

  function resolveDropTarget(cell) {
    const row = cell?.closest('tr[data-lp-line-row]');
    if (!row) return null;
    const lineId = row.dataset.lpLineRow;
    const line = findLineById(lineId);
    if (!line) return null;
    const idx = cellDayIndex(cell);
    const days = matrixDaysISO();
    if (idx < 0 || idx >= days.length) return null;
    return { line, startISO: days[idx] };
  }

  /* ---- persistence ---- */

  async function getClient() {
    const client = await window.ensureSupabaseClient();
    if (!client) throw new Error('Database connection is unavailable.');
    return client;
  }

  function tenantScope() {
    const companyId = window.tenantContext?.getCompanyId?.();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    return { companyId, unitId: window.tenantContext?.getSelectedUnitId?.() || '' };
  }

  function selectTenantUnitForLine(line) {
    const tenant = window.tenantContext;
    const companyId = tenant?.getCompanyId?.();
    const unitId = String(line?.factoryId || '');
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    if (!unitId) throw new Error('The target line has no configured manufacturing unit.');
    if (typeof tenant.setSelectedUnitId !== 'function') {
      throw new Error('Manufacturing-unit selection is unavailable. Refresh the application and retry.');
    }
    tenant.setSelectedUnitId(unitId);
  }

  async function selectTenantUnitForAllocation(allocationId) {
    const allocation = await captureAllocationFields(allocationId);
    if (!allocation) {
      throw new Error('Could not load this booking. Refresh the planner and try again.');
    }
    const line = (plannerContext()?.lineInventory || []).find(item =>
      (item.bookings || []).some(booking =>
        String(booking.row?.id || '') === String(allocationId)
      )
    );
    const unitId = String(allocation.unit_id || line?.factoryId || '');
    if (!unitId) {
      throw new Error('This booking has no manufacturing unit assigned. Assign it to a unit before changing its schedule.');
    }
    const units = plannerContext()?.data?.factory_capacity_master || [];
    if (!units.some(unit => String(unit.id || '') === unitId)) {
      throw new Error('This booking belongs to a manufacturing unit that is no longer available in this company.');
    }
    if (!allocation.unit_id) {
      allocation.unit_id = unitId;
      allocation.__unit_id_was_missing = true;
    }
    selectTenantUnitForLine({ factoryId: unitId });
    return allocation;
  }

  /* ---- audit trail (append-only, best-effort) ---- */

  function auditEvent(event) {
    if (!window.allocationEventsApi?.log) return;
    window.allocationEventsApi.log(event).catch(() => {});
  }

  function lineNumberOfFactoryName(factoryName) {
    return lineNumbersFromFactoryName(factoryName)[0] || null;
  }

  function isoDateOnly(value) {
    const s = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }

  // Build previous/new placement fields for an audit event from a
  // captured allocation row (prev) and a planner move/line target.
  function placementEventFields(prev, move, extra = {}) {
    return {
      factory_allocation_id: extra.allocationId || move?.rowId || move?.allocationId || null,
      style_order_id: extra.styleOrderId || move?.item?.styleOrderId || prev?.style_order_id || null,
      parent_allocation_id: extra.parentAllocationId || null,
      event_type: extra.eventType || 'moved',
      previous_unit_id: prev?.unit_id || null,
      previous_factory_name: prev?.factory_name || null,
      previous_floor_name: prev?.floor_name || null,
      previous_line_number: lineNumberOfFactoryName(prev?.factory_name),
      previous_start_date: isoDateOnly(prev?.start_date),
      previous_end_date: isoDateOnly(prev?.end_date),
      previous_quantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null,
      new_unit_id: move?.line?.factoryId || extra.newUnitId || null,
      new_factory_name: move?.line ? factoryNameFor(move.line) : (extra.newFactoryName || null),
      new_floor_name: move?.line?.floorName || extra.newFloorName || null,
      new_line_number: move?.line?.lineNumber || extra.newLineNumber || null,
      new_start_date: move?.startISO || extra.newStartDate || null,
      new_end_date: move?.endISO || extra.newEndDate || null,
      new_quantity: extra.newQuantity ?? (move ? Number(move.placeQuantity ?? move.quantity) || 0 : null),
      transferred_quantity: extra.transferredQuantity ?? null,
      reason: extra.reason || null,
      meta: extra.meta || {}
    };
  }

  // Over-allocation guard: total live allocations for an order must never
  // exceed the order quantity. Runs before every NEW allocation insert.
  async function assertOrderCapacity(client, scope, item, placedQty) {
    if (!item?.styleOrderId) return;
    const { data: order, error: orderError } = await client.from('style_orders')
      .select('order_quantity, quantity')
      .eq('id', item.styleOrderId)
      .eq('company_id', scope.companyId)
      .maybeSingle();
    if (orderError) throw new Error(`Could not verify order quantity: ${orderError.message}`);
    const orderQty = Number(order?.order_quantity ?? order?.quantity) || 0;
    if (!orderQty) return; // unknown order size — don't block
    const { data: allocs, error: allocError } = await client.from('factory_allocations')
      .select('allocation_quantity, order_quantity, status')
      .eq('company_id', scope.companyId)
      .eq('style_order_id', item.styleOrderId);
    if (allocError) throw new Error(`Could not verify existing allocations: ${allocError.message}`);
    const used = (allocs || [])
      .filter(a => !['dropped', 'cancelled'].includes(String(a.status || '').toLowerCase()))
      .reduce((sum, a) => sum + (Number(a.allocation_quantity ?? a.order_quantity) || 0), 0);
    if (used + placedQty > orderQty) {
      throw new Error(
        `Over-allocation blocked: order has ${orderQty.toLocaleString('en-IN')} pcs, ` +
        `${(used + placedQty).toLocaleString('en-IN')} would be allocated ` +
        `(${used.toLocaleString('en-IN')} already placed).`
      );
    }
  }

  function factoryNameFor(line, lineNumbers) {
    return formatFactoryName({
      unitName: line.factoryName,
      floorName: line.floorName,
      lineNumbers: lineNumbers || [line.lineNumber]
    });
  }

  async function updateAllocationSchedule(allocationId, schedule) {
    const scope = tenantScope();
    const client = await getClient();
    const { error } = await client.from('factory_allocations')
      .update({
        company_id: scope.companyId,
        start_date: schedule.startISO,
        end_date: schedule.endISO,
        daily_output: schedule.dailyOutput,
        working_hours_per_day: schedule.workingHoursPerDay,
        include_sundays: schedule.planSummary.includeSundays === true
      })
      .eq('id', allocationId)
      .eq('company_id', scope.companyId);
    if (error) throw bookingScheduleColumnMigrationError('factory_allocations', error) ||
      new Error(`Could not update the allocation schedule: ${error.message}`);
  }

  function bookingScheduleColumnMigrationError(tableName, error) {
    const message = String(error?.message || error || '');
    const column = /working_hours_per_day/i.test(message)
      ? 'working_hours_per_day'
      : /include_sundays/i.test(message) ? 'include_sundays'
        : /daily_manufacturing_cost/i.test(message) ? 'daily_manufacturing_cost' : '';
    if (!column ||
        !/(schema cache|could not find|does not exist|42703|PGRST204)/i.test(message)) {
      return null;
    }
    const migration = column === 'working_hours_per_day'
      ? '076_booking_working_hours.sql'
      : column === 'include_sundays'
        ? '075_booking_include_sundays.sql'
        : '077_production_plan_daily_manufacturing_cost.sql';
    return new Error(
      `The ${tableName}.${column} column is not available in Supabase yet. ` +
      `Run database/migrations/${migration} in the Supabase SQL Editor, ` +
      "then refresh the PostgREST schema cache with: NOTIFY pgrst, 'reload schema'; and reload the app."
    );
  }

  async function setBookingScheduleOverride(allocationId, changes) {
    if (!canEdit()) throw new Error('You do not have permission to change booking schedules.');
    if (!allocationId) throw new Error('The booking is unavailable.');
    const allocationPrev = await selectTenantUnitForAllocation(allocationId);
    const scope = tenantScope();
    if (!allocationPrev) throw new Error('Could not capture the booking before changing its schedule settings.');
    if (String(allocationPrev.unit_id || '') !== scope.unitId) {
      throw new Error('This booking does not match the selected manufacturing unit. Refresh the planner before changing its schedule.');
    }
    const planPrev = await capturePlanFields(allocationId);
    const previousPlanSummary = normalizedPlanSummary(planPrev);
    const previousInclude = typeof allocationPrev.include_sundays === 'boolean'
      ? allocationPrev.include_sundays
      : typeof planPrev?.include_sundays === 'boolean'
        ? planPrev.include_sundays
        : previousPlanSummary.includeSundays === true;
    const previousHours = normalizeWorkingHours(
      allocationPrev.working_hours_per_day ??
      planPrev?.working_hours_per_day ??
      previousPlanSummary.workingHoursPerDay ??
      8
    );
    const ctx = plannerContext();
    const booking = (ctx?.lineInventory || []).flatMap(item => item.bookings || [])
      .find(item => String(item.row?.id || '') === String(allocationId));
    const savedBaseRoleCounts = normalizeRoleCounts(previousPlanSummary.baseRoleCounts || {});
    const bookingBaseRoleCounts = normalizeRoleCounts({
      tailors: booking?.tailors ?? 0,
      checkers: booking?.checkers ?? 0,
      helpers: booking?.helpers ?? 0,
      press: booking?.pressmen ?? 0
    });
    const baseRoleCounts = roleCountTotal(savedBaseRoleCounts) > 0
      ? savedBaseRoleCounts
      : bookingBaseRoleCounts;
    const baseRoleManpower = roleCountTotal(baseRoleCounts);
    const plannedManpower = Math.floor(Number(
      previousPlanSummary.plannedManpower ?? booking?.totalManpower ?? baseRoleManpower
    ) || baseRoleManpower);
    const previousDateHours = normalizeDateWorkingHours(previousPlanSummary.workingHoursByDate);
    const nextDateHours = { ...previousDateHours };
    if (changes.dateISO !== undefined) {
      if (!planPrev) {
        throw new Error('Per-date working hours require a saved production plan for this booking.');
      }
      const dateISO = String(changes.dateISO || '');
      const date = parseISODate(dateISO);
      if (!date || toISODate(date) !== dateISO) {
        throw new Error('Choose a valid date for the working-hours override.');
      }
      if (changes.dateWorkingHoursPerDay === null ||
          Number(changes.dateWorkingHoursPerDay) === previousHours) {
        delete nextDateHours[dateISO];
      } else {
        nextDateHours[dateISO] = normalizeWorkingHours(changes.dateWorkingHoursPerDay);
      }
    }
    const previousDateManpower = normalizeDateManpower(previousPlanSummary.manpowerByDate);
    const nextDateManpower = { ...previousDateManpower };
    const previousDateRoles = normalizeDateRoleMap(
      previousPlanSummary.dayRolesByDate,
      baseRoleCounts
    );
    const nextDateRoles = { ...previousDateRoles };
    if (changes.dateManpower !== undefined) {
      if (!planPrev) {
        throw new Error('Per-date manpower requires a saved production plan for this booking.');
      }
      if (plannedManpower <= 0) {
        throw new Error('A planned manpower baseline is required before setting a date override.');
      }
      const dateISO = String(changes.dateISO || '');
      const date = parseISODate(dateISO);
      if (!date || toISODate(date) !== dateISO) {
        throw new Error('Choose a valid date for the manpower override.');
      }
      if (changes.dateManpower === null ||
          Number(changes.dateManpower) === plannedManpower) {
        delete nextDateManpower[dateISO];
      } else {
        const count = Number(changes.dateManpower);
        if (!Number.isSafeInteger(count) || count < 0) {
          throw new Error('Date manpower must be a non-negative whole number.');
        }
        nextDateManpower[dateISO] = count;
      }
    }
    if (changes.dateRoles !== undefined) {
      if (!planPrev) {
        throw new Error('Per-date role-wise manpower requires a saved production plan for this booking.');
      }
      if (baseRoleManpower <= 0) {
        throw new Error('Base Tailors, Checkers, Helpers, and Press counts are required before setting a date override.');
      }
      const dateISO = String(changes.dateISO || '');
      const date = parseISODate(dateISO);
      if (!date || toISODate(date) !== dateISO) {
        throw new Error('Choose a valid date for the role-wise manpower override.');
      }
      if (changes.dateRoles === null) {
        delete nextDateRoles[dateISO];
        delete nextDateManpower[dateISO];
      } else {
        const roleCounts = normalizeRoleCounts(changes.dateRoles, baseRoleCounts);
        if (roleCountTotal(roleCounts) === baseRoleManpower &&
            ['tailors', 'checkers', 'helpers', 'press']
              .every(role => roleCounts[role] === baseRoleCounts[role])) {
          delete nextDateRoles[dateISO];
        } else {
          nextDateRoles[dateISO] = roleCounts;
        }
        delete nextDateManpower[dateISO];
      }
    }
    const dateHoursChanged = Object.keys({ ...previousDateHours, ...nextDateHours })
      .some(date => previousDateHours[date] !== nextDateHours[date]);
    const dateManpowerDates = new Set([
      ...Object.keys(previousDateManpower),
      ...Object.keys(nextDateManpower)
    ]);
    const dateManpowerChanged = [...dateManpowerDates]
      .some(date => previousDateManpower[date] !== nextDateManpower[date]);
    const dateRoleDates = new Set([
      ...Object.keys(previousDateRoles),
      ...Object.keys(nextDateRoles)
    ]);
    const dateRolesChanged = [...dateRoleDates].some(date =>
      ['tailors', 'checkers', 'helpers', 'press'].some(role =>
        previousDateRoles[date]?.[role] !== nextDateRoles[date]?.[role]
      )
    );
    const nextInclude = typeof changes.includeSundays === 'boolean'
      ? changes.includeSundays
      : previousInclude;
    const nextHours = changes.workingHoursPerDay === undefined
      ? previousHours
      : normalizeWorkingHours(changes.workingHoursPerDay);
    if (previousInclude === nextInclude && previousHours === nextHours &&
        !dateHoursChanged && !dateManpowerChanged && !dateRolesChanged) return false;

    pushSnapshot('booking-schedule-override', {
      resolutions: [{ rowId: allocationId, prev: allocationPrev }],
      planResolutions: planPrev ? [{ rowId: allocationId, prev: planPrev }] : [],
      manpowerReleased: [],
      createdIds: [],
      workingCalendarPrevious: null
    });
    let allocationRuleSaved = false;
    try {
      const client = await getClient();
      let allocationUpdate = client.from('factory_allocations')
        .update({
          include_sundays: nextInclude,
          working_hours_per_day: nextHours,
          company_id: scope.companyId,
          unit_id: scope.unitId
        })
        .eq('id', allocationId)
        .eq('company_id', scope.companyId);
      allocationUpdate = allocationPrev.__unit_id_was_missing
        ? allocationUpdate.is('unit_id', null)
        : allocationUpdate.eq('unit_id', scope.unitId);
      const allocationResult = await allocationUpdate.select('id').maybeSingle();
      if (allocationResult.error) {
        throw bookingScheduleColumnMigrationError('factory_allocations', allocationResult.error) ||
          new Error(`Could not save the booking schedule settings: ${allocationResult.error.message}`);
      }
      if (!allocationResult.data?.id) {
        throw new Error('This booking changed while its schedule was being updated. Refresh the planner and try again.');
      }
      allocationRuleSaved = true;

      const quantity = Math.floor(Number(allocationPrev.allocation_quantity ?? allocationPrev.order_quantity) || 0);
      const dailyOutput = Math.floor(Number(allocationPrev.daily_output) || 0);
      const startISO = isoDateOnly(allocationPrev.start_date);
      if (!quantity || !dailyOutput || !startISO) {
        throw new Error('Quantity, daily output, or start date is missing for this booking.');
      }
      const plan = planPrev || null;
      const calendar = resolveWorkingCalendar(plan, {
        includeSundays: nextInclude,
        includeHolidays: previousPlanSummary.includeHolidays === true,
        holidayDates: previousPlanSummary.holidayDates || []
      });
      const ramp = cascadeRampSettings({
        plan,
        dailyOutput,
        quantity,
        allocation: allocationPrev
      });
      const schedule = buildLineLegSchedule({
        quantity,
        startISO,
        dailyOutput,
        plan,
        rampMode: ramp.rampMode,
        customDailyOutputs: ramp.customDailyOutputs,
        workingHoursPerDay: nextHours,
        workingHoursByDate: nextDateHours,
        manpowerByDate: nextDateManpower,
        plannedManpower,
        dayRolesByDate: nextDateRoles,
        baseRoleCounts,
        workingCalendar: calendar
      });
      await updateAllocationSchedule(allocationId, schedule);
      if (planPrev) {
        const planUpdate = await client.from('production_plans')
          .update({
            include_sundays: nextInclude,
            working_hours_per_day: nextHours,
            start_date: schedule.startISO,
            completion_date: schedule.endISO,
            total_days: schedule.planSummary.productionDays,
            calendar_days: schedule.planSummary.calendarDays,
            ...(schedule.planSummary.dailyLaborCost > 0
              ? { daily_manufacturing_cost: schedule.planSummary.dailyLaborCost }
              : {}),
            ...(schedule.totalLaborCost !== null
              ? { total_labor_cost: schedule.totalLaborCost }
              : {}),
            plan_summary: schedule.planSummary
          })
          .eq('id', planPrev.id)
          .eq('company_id', scope.companyId);
        if (planUpdate.error) {
          throw bookingScheduleColumnMigrationError('production_plans', planUpdate.error) ||
            new Error(`Could not update the production plan schedule settings: ${planUpdate.error.message}`);
        }
      }
      await syncPlannedPcdForAllocation(allocationId, schedule.startISO, true, calendar);

      const refreshedContext = plannerContext();
      const line = (refreshedContext?.lineInventory || []).find(item =>
        String(item.bookings?.[0]?.row?.id || '') === String(allocationId) ||
        (item.bookings || []).some(booking => String(booking.row?.id || '') === String(allocationId))
      );
      if (line && String(line.factoryId || '') === scope.unitId) {
        await cascadeAfterAnchor({
          line,
          anchorId: allocationId,
          anchorStartISO: schedule.startISO,
          anchorEndISO: schedule.endISO,
          previousEndISO: isoDateOnly(allocationPrev.end_date),
          excludedIds: [allocationId],
          workingCalendar: calendar,
          autoCascade: toolbarWorkingOptions().autoCascade
        });
      }
      await window.ProductionPlanVsAllocation?.refreshPlanner?.();
      return true;
    } catch (error) {
      if (!allocationRuleSaved) {
        popUndo();
        throw error;
      }
      const snapshot = popUndo();
      if (snapshot) {
        try {
          await applyUndo(snapshot);
          await window.ProductionPlanVsAllocation?.refreshPlanner?.();
        } catch (rollbackError) {
          pushUndoBack(snapshot);
          throw new Error(`${error.message || 'Could not change the booking schedule settings.'} Rollback was incomplete: ${rollbackError.message || 'unknown error'}`);
        }
      }

      throw error;
    }
  }

  function setBookingIncludeSundays(allocationId, includeSundays) {
    return setBookingScheduleOverride(allocationId, { includeSundays: includeSundays === true });
  }

  function setBookingWorkingHours(allocationId, workingHoursPerDay) {
    return setBookingScheduleOverride(allocationId, { workingHoursPerDay });
  }

  function setBookingDateWorkingHours(allocationId, dateISO, workingHoursPerDay) {
    return setBookingScheduleOverride(allocationId, {
      dateISO,
      dateWorkingHoursPerDay: workingHoursPerDay
    });
  }

  function setBookingDateManpower(allocationId, dateISO, manpower) {
    return setBookingScheduleOverride(allocationId, {
      dateISO,
      dateManpower: manpower
    });
  }

  function setBookingDateRoles(allocationId, dateISO, roleCounts) {
    return setBookingScheduleOverride(allocationId, {
      dateISO,
      dateRoles: roleCounts
    });
  }

  // Update an existing factory_allocations row's line/date assignment.
  async function updateAllocationPlacement(allocationId, { line, startISO, endISO, quantity, placeQuantity, dailyOutput, workingHoursPerDay, notes, item, originalOrderQuantity, workingCalendar, includeSundays }) {
    const scope = tenantScope();
    const client = await getClient();
    const factoryName = factoryNameFor(line);
    const placedQty = Number(placeQuantity ?? quantity) || 0;
    if (item?.queueMeta && !scope.unitId) {
      throw new Error('Select a manufacturing unit in the tenant picker before pushing a style to a line.');
    }
    const payload = {
      company_id: scope.companyId,
      unit_id: item?.queueMeta ? scope.unitId : line.factoryId || scope.unitId || null,
      factory_name: factoryName,
      floor_name: line.floorName || null,
      lines_required: 1,
      start_date: startISO,
      end_date: endISO,
      allocation_quantity: placedQty,
      order_quantity: placedQty,
      daily_output: dailyOutput || null,
      working_hours_per_day: normalizeWorkingHours(workingHoursPerDay, 8),
      include_sundays: typeof includeSundays === 'boolean'
        ? includeSundays
        : workingCalendar?.includeSundays === true,
      status: 'allocated'
    };
    if (Number.isFinite(Number(originalOrderQuantity))) {
      payload.original_order_quantity = Number(originalOrderQuantity);
    }
    const allocationNotes = typeof notes === 'string' ? notes : item?.notes;
    if (typeof allocationNotes === 'string') payload.notes = notesWithoutQueueMetadata(allocationNotes);
    const { error } = await client.from('factory_allocations')
      .update(payload)
      .eq('id', allocationId)
      .eq('company_id', scope.companyId);
    if (error) throw bookingScheduleColumnMigrationError('factory_allocations', error) ||
      new Error(`Could not move the allocation: ${error.message}`);
  }

  // Create a new factory_allocations row for a pool item dropped on a line.
  async function insertAllocationForItem(item, { line, startISO, endISO, quantity, placeQuantity, dailyOutput, workingHoursPerDay, workingCalendar, includeSundays }) {
    const scope = tenantScope();
    const client = await getClient();
    const placedQty = Number(placeQuantity ?? quantity) || 0;
    await assertOrderCapacity(client, scope, item, placedQty);
    const payload = {
      company_id: scope.companyId,
      unit_id: line.factoryId || scope.unitId || null,
      style_order_id: item.styleOrderId || null,
      purchase_order_id: item.purchaseOrderId || null,
      buyer_name: item.buyer || null,
      style_number: item.style || null,
      product_category: item.productCategory || null,
      color: item.color || null,
      order_quantity: placedQty,
      original_order_quantity: quantity,
      allocation_quantity: placedQty,
      booking_sam: item.sam || null,
      est_pcd_date: item.estPcdDate || null,
      fob_date: item.fobDate || null,
      factory_name: factoryNameFor(line),
      floor_name: line.floorName || null,
      lines_required: 1,
      daily_output: dailyOutput || null,
      working_hours_per_day: normalizeWorkingHours(workingHoursPerDay, 8),
      start_date: startISO,
      end_date: endISO,
      include_sundays: typeof includeSundays === 'boolean'
        ? includeSundays
        : workingCalendar?.includeSundays === true,
      status: 'allocated'
    };
    const { data, error } = await client.from('factory_allocations').insert(payload).select('id').single();
    if (error) throw bookingScheduleColumnMigrationError('factory_allocations', error) ||
      new Error(`Could not allocate the style: ${error.message}`);
    return data?.id || null;
  }

  // Balance/split child row: remaining qty lands back in the Unallocated
  // pool as a pending allocation linked to the placed parent row.
  async function insertBalanceRow(item, parentAllocationId, balanceQty) {
    const scope = tenantScope();
    const client = await getClient();
    const payload = {
      company_id: scope.companyId,
      unit_id: scope.unitId || null,
      parent_allocation_id: parentAllocationId || null,
      style_order_id: item.styleOrderId || null,
      purchase_order_id: item.purchaseOrderId || null,
      buyer_name: item.buyer || null,
      style_number: item.style || null,
      product_category: item.productCategory || null,
      color: item.color || null,
      order_quantity: balanceQty,
      original_order_quantity: balanceQty,
      allocation_quantity: balanceQty,
      booking_sam: item.sam || null,
      est_pcd_date: item.estPcdDate || null,
      fob_date: item.fobDate || null,
      factory_name: null,
      floor_name: null,
      lines_required: 0,
      start_date: null,
      end_date: null,
      daily_output: null,
      status: 'pending',
      notes: 'Auto-split balance from gap-fill drop — pending re-allocation.'
    };
    const { data, error } = await client.from('factory_allocations').insert(payload).select('id').single();
    if (error) throw new Error(`Could not save the split balance: ${error.message}`);
    return data?.id || null;
  }

  async function insertQueueRemainderRow(item, parentAllocationId, balanceQty, breakdownSources) {
    const scope = tenantScope();
    const client = await getClient();
    const queueMeta = {
      timestamp: new Date().toISOString(),
      reason: `Partial push to line; ${Number(balanceQty).toLocaleString('en-IN')} pcs remain in the re-plan queue`,
      previousFactoryName: breakdownSources[0]?.previousFactoryName || '',
      previousFloorName: breakdownSources[0]?.previousFloorName || '',
      previousLineNumber: breakdownSources[0]?.previousLineNumber || null,
      previousStartDate: breakdownSources[0]?.previousStartDate || null,
      previousEndDate: breakdownSources[0]?.previousEndDate || null,
      previousQuantity: balanceQty,
      sources: breakdownSources
    };
    const payload = {
      company_id: scope.companyId,
      unit_id: scope.unitId || null,
      parent_allocation_id: parentAllocationId || null,
      style_order_id: item.styleOrderId || null,
      purchase_order_id: item.purchaseOrderId || null,
      buyer_name: item.buyer || null,
      style_number: item.style || null,
      product_category: item.productCategory || null,
      color: item.color || null,
      order_quantity: balanceQty,
      original_order_quantity: balanceQty,
      allocation_quantity: balanceQty,
      booking_sam: item.sam || null,
      est_pcd_date: item.estPcdDate || null,
      fob_date: item.fobDate || null,
      factory_name: null,
      floor_name: null,
      lines_required: 0,
      start_date: null,
      end_date: null,
      daily_output: null,
      planned_pcd: null,
      variance: null,
      status: 'pending',
      notes: notesWithQueueMetadata('', queueMeta)
    };
    const { data, error } = await client.from('factory_allocations').insert(payload).select('id').single();
    if (error) throw new Error(`Could not save the remaining queue quantity: ${error.message}`);
    if (!data?.id) throw new Error('The remaining queue quantity was saved without returning its ID.');
    attachCreatedId(data.id);
    return data.id;
  }

  // Unallocate a conflicting booking back to the pool (status pending,
  // factory fields cleared — matches the unallocated model).
  async function unallocateBooking(rowId, prevFields, reason = 'Unallocated to pool via conflict resolution') {
    const scope = tenantScope();
    const client = await getClient();
    const prev = prevFields || await captureAllocationFields(rowId);
    const queueMeta = {
      timestamp: new Date().toISOString(),
      reason,
      previousFactoryName: prev?.factory_name || '',
      previousFloorName: prev?.floor_name || '',
      previousLineNumber: lineNumberOfFactoryName(prev?.factory_name),
      previousStartDate: isoDateOnly(prev?.start_date),
      previousEndDate: isoDateOnly(prev?.end_date),
      previousQuantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null
    };
    const { error } = await client.from('factory_allocations')
      .update({
        company_id: scope.companyId,
        status: 'pending',
        factory_name: null,
        floor_name: null,
        lines_required: 0,
        start_date: null,
        end_date: null,
        daily_output: null,
        planned_pcd: null,
        variance: null,
        notes: notesWithQueueMetadata(prev?.notes, queueMeta)
      })
      .eq('id', rowId)
      .eq('company_id', scope.companyId);
    if (error) throw new Error(`Could not return the allocation to the Unallocated Pool: ${error.message}`);
    auditEvent({
      factory_allocation_id: rowId,
      style_order_id: prev?.style_order_id || null,
      event_type: 'unallocated',
      previous_factory_name: prev?.factory_name || null,
      previous_floor_name: prev?.floor_name || null,
      previous_line_number: lineNumberOfFactoryName(prev?.factory_name),
      previous_start_date: isoDateOnly(prev?.start_date),
      previous_end_date: isoDateOnly(prev?.end_date),
      previous_quantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null,
      new_quantity: 0,
      transferred_quantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null,
      reason
    });
    return releaseManpowerForAllocation(rowId);
  }

  function styleColorUnallocationGroup(allocationId) {
    const data = plannerContext()?.data;
    if (!data) throw new Error('Allocation data is unavailable. Refresh the Line Plan and try again.');
    const allocations = data.factory_allocations || [];
    const allocationsById = new Map(allocations.map(row => [String(row.id || ''), row]));
    const source = allocationsById.get(String(allocationId || ''));
    if (!source) throw new Error('The selected allocation is no longer available. Refresh the Line Plan and try again.');

    const rootFor = allocation => {
      let current = allocation;
      const visited = new Set();
      while (current?.parent_allocation_id && !visited.has(String(current.id || ''))) {
        visited.add(String(current.id || ''));
        const parent = allocationsById.get(String(current.parent_allocation_id));
        if (!parent) break;
        current = parent;
      }
      return current;
    };
    const root = rootFor(source);
    const orderFor = allocation => (data.style_orders || []).find(order =>
      String(order.id || '') === String(allocation.style_order_id || '')
    ) || {};
    const normalized = value => String(value || '').trim().toLocaleLowerCase();
    const sourceOrderId = String(root.style_order_id || source.style_order_id || '');
    const sourceOrder = orderFor(root);
    const sourceStyle = normalized(root.style_number || source.style_number ||
      sourceOrder.style_number || sourceOrder.style_name || sourceOrder.style_code);
    const sourceBuyer = normalized(root.buyer_name || source.buyer_name ||
      sourceOrder.buyer_name || sourceOrder.customer_name || sourceOrder.customer);
    const sourceColor = normalized(root.color || root.allocation_color || source.color ||
      source.allocation_color || sourceOrder.color || sourceOrder.style_color);
    const members = allocations.filter(allocation => {
      const candidateRoot = rootFor(allocation);
      const candidateOrderId = String(candidateRoot.style_order_id || allocation.style_order_id || '');
      const candidateOrder = orderFor(candidateRoot);
      const candidateStyle = normalized(candidateRoot.style_number || allocation.style_number ||
        candidateOrder.style_number || candidateOrder.style_name || candidateOrder.style_code);
      const candidateBuyer = normalized(candidateRoot.buyer_name || allocation.buyer_name ||
        candidateOrder.buyer_name || candidateOrder.customer_name || candidateOrder.customer);
      const candidateColor = normalized(candidateRoot.color || candidateRoot.allocation_color ||
        allocation.color || allocation.allocation_color || candidateOrder.color || candidateOrder.style_color);
      const sameStyle = sourceOrderId
        ? candidateOrderId === sourceOrderId
        : candidateStyle === sourceStyle && candidateBuyer === sourceBuyer;
      return sameStyle && candidateColor === sourceColor;
    });
    const active = members.filter(row => String(row.status || '').toLowerCase() === 'allocated');
    const blocked = active.find(row =>
      (Number(row.produced_quantity) || 0) > 0 ||
      String(row.ppc_notification_status || '').toLowerCase() === 'midrun_hold'
    );
    const style = root.style_number || source.style_number ||
      sourceOrder.style_number || sourceOrder.style_name || sourceOrder.style_code || 'Style';
    const color = root.color || root.allocation_color || source.color ||
      source.allocation_color || sourceOrder.color || sourceOrder.style_color || '';
    const quantity = active.reduce((sum, row) =>
      sum + (Number(row.allocation_quantity ?? row.order_quantity) || 0), 0);

    return {
      allocationIds: active.map(row => String(row.id)),
      allocationCount: active.length,
      style: String(style),
      color: String(color),
      quantity,
      blockedReason: !canEdit()
        ? 'You do not have permission to unallocate this style.'
        : blocked
          ? 'This style has produced quantity or an active mid-run hold and cannot be returned wholesale to the pool.'
          : !active.length || quantity <= 0
            ? 'There are no allocated line quantities to return to the pool.'
            : ''
    };
  }

  function getStyleUnallocationPreview(allocationId) {
    return styleColorUnallocationGroup(allocationId);
  }

  function getLineUnallocationPreview(lineId) {
    const context = plannerContext();
    if (!context?.data) throw new Error('Allocation data is unavailable. Refresh the Line Plan and try again.');
    const line = (context.lineInventory || []).find(item => String(item.id) === String(lineId));
    if (!line) throw new Error('The selected line is no longer available. Refresh the Line Plan and try again.');
    const seen = new Set();
    const entries = (line.bookings || []).reduce((result, booking) => {
      const row = booking.row || {};
      const allocation = row.allocation || row;
      const id = String(allocation.id || row.id || booking.rowId || '');
      if (!id || seen.has(id) || String(allocation.status || '').toLowerCase() !== 'allocated') return result;
      if (context.approvedAllocationIds && !context.approvedAllocationIds.has(id)) return result;
      seen.add(id);
      const blockedReason = (Number(allocation.produced_quantity) || 0) > 0
        ? 'Produced quantity is already recorded.'
        : String(allocation.ppc_notification_status || '').toLowerCase() === 'midrun_hold'
          ? 'This allocation has an active mid-run hold.'
          : '';
      const start = booking.start || booking.startDate || allocation.start_date;
      const end = booking.end || booking.endDate || allocation.end_date;
      result.push({
        id,
        style: String(row.style || allocation.style_number || 'Style'),
        color: String(row.color || allocation.color || allocation.allocation_color || ''),
        lot: String(row.purchaseOrderId || allocation.purchase_order_id || ''),
        quantity: Number(booking.quantity ?? row.quantity ?? allocation.allocation_quantity ?? allocation.order_quantity) || 0,
        startDate: start instanceof Date ? toISODate(start) : isoDateOnly(start),
        endDate: end instanceof Date ? toISODate(end) : isoDateOnly(end),
        blockedReason
      });
      return result;
    }, []);
    return {
      lineId: String(line.id),
      lineLabel: shiftLineLabel(line),
      entries,
      blockedReason: !canEdit()
        ? 'You do not have permission to unallocate line bookings.'
        : entries.length ? '' : 'There are no allocated styles on this line.'
    };
  }

  async function unallocateAllocationRows(allocationIds, label, reasonForRow, expected = null, expectedLineId = '') {
    if (!canEdit()) throw new Error('You do not have permission to unallocate this style.');
    if (!window.lineManpowerApi?.listActive ||
        !window.lineManpowerApi?.releaseForAllocation ||
        !window.lineManpowerApi?.reactivate) {
      throw new Error('Manpower release and Undo services are unavailable. Refresh the application before unallocating.');
    }
    const uniqueIds = [...new Set((allocationIds || []).map(id => String(id || '')).filter(Boolean))];
    if (!uniqueIds.length) throw new Error('Select at least one allocated style to return to the queue.');
    const captured = await Promise.all(uniqueIds.map(async rowId => ({
      rowId,
      prev: await captureAllocationFields(rowId)
    })));
    if (captured.some(item => String(item.prev.status || '').toLowerCase() !== 'allocated' ||
        (Number(item.prev.produced_quantity) || 0) > 0 ||
        String(item.prev.ppc_notification_status || '').toLowerCase() === 'midrun_hold')) {
      throw new Error('A selected allocation changed, has produced quantity, or entered a mid-run hold. Refresh the Line Plan before continuing.');
    }
    if (expectedLineId) {
      const expectedLine = (plannerContext()?.lineInventory || []).find(line =>
        String(line.id) === String(expectedLineId)
      );
      if (!expectedLine || captured.some(({ prev }) => {
        const sameUnit = !prev.unit_id || String(prev.unit_id) === String(expectedLine.factoryId);
        const sameFloor = !prev.floor_name ||
          String(prev.floor_name).toLocaleLowerCase() === String(expectedLine.floorName).toLocaleLowerCase();
        return !sameUnit || !sameFloor || !lineNumbersFromFactoryName(prev.factory_name).includes(Number(expectedLine.lineNumber));
      })) {
        throw new Error('One or more selected styles are no longer on this line. Refresh the Line Plan and try again.');
      }
    }
    const quantity = captured.reduce((sum, item) =>
      sum + (Number(item.prev.allocation_quantity ?? item.prev.order_quantity) || 0), 0);
    if (expected && (captured.length !== expected.allocationCount || quantity !== expected.quantity)) {
      throw new Error('The style allocation changed while you were confirming. Refresh the Line Plan and try again.');
    }
    pushSnapshot(label || 'selective unallocate', {
      resolutions: captured.map(({ rowId, prev }) => ({ rowId, prev }))
    });
    try {
      for (const { rowId, prev } of captured) {
        const released = await unallocateBooking(
          rowId,
          prev,
          typeof reasonForRow === 'function' ? reasonForRow(prev) : (reasonForRow || 'Unallocated to the re-plan queue')
        );
        attachSnapshotManpowerReleased(released);
      }
      await window.ProductionPlanVsAllocation?.refreshPlanner?.();
      window.showAppNotification?.(`${quantity.toLocaleString('en-IN')} pcs returned to the Unallocated / Re-Plan Queue.`, 'success');
      return { allocationIds: uniqueIds, allocationCount: uniqueIds.length, quantity };
    } catch (error) {
      const snapshot = popUndo();
      if (snapshot) {
        try {
          await applyUndo(snapshot);
          await window.ProductionPlanVsAllocation?.refreshPlanner?.();
        } catch (rollbackError) {
          pushUndoBack(snapshot);
          throw new Error(`${error.message || 'The style could not be cleared.'} Automatic rollback was incomplete; use Undo to restore saved changes. ${rollbackError.message || ''}`);
        }
      }
      throw error;
    }
  }

  async function unallocateSelectedAllocations(allocationIds, expectedLineId = '') {
    return unallocateAllocationRows(
      allocationIds,
      'selective unallocate',
      prev => `Selectively unallocated ${prev.style_number || 'style'}${prev.color ? ` · ${prev.color}` : ''} to the re-plan queue`,
      null,
      expectedLineId
    );
  }

  async function unallocateStyleColor(allocationId) {
    const preview = styleColorUnallocationGroup(allocationId);
    if (preview.blockedReason) throw new Error(preview.blockedReason);
    const result = await unallocateAllocationRows(
      preview.allocationIds,
      'clear style plan',
      `Cleared ${preview.style}${preview.color ? ` · ${preview.color}` : ''} from all lines`,
      { allocationCount: preview.allocationCount, quantity: preview.quantity }
    );
    return { ...preview, ...result };
  }

  // Shift one booking to newStartISO, recomputing end_date from its own
  // quantity/daily output/plan (learning curve when available) instead of
  // blindly preserving the old duration. Returns {rowId, startISO, endISO}.
  async function shiftBookingTo(booking, newStartISO, prevFields) {
    const rowId = booking.rowId;
    const qty = Number(booking.quantity) || 0;
    const dailyOutput = Number(booking.dailyOutput) || 0;
    const endISO = estimateEndDate({
      quantity: qty,
      startISO: newStartISO,
      dailyOutput,
      plan: booking.plan || null
    }) || (dailyOutput > 0 ? addDaysISO(newStartISO, Math.max(1, Math.ceil(qty / dailyOutput))) : null);
    const scope = tenantScope();
    const client = await getClient();
    const { error } = await client.from('factory_allocations')
      .update({
        company_id: scope.companyId,
        start_date: newStartISO,
        end_date: endISO
      })
      .eq('id', rowId)
      .eq('company_id', scope.companyId);
    if (error) throw new Error(`Could not shift the conflicting style: ${error.message}`);
    await syncPlannedPcdForAllocation(rowId, newStartISO);
    const prev = prevFields || null;
    auditEvent({
      factory_allocation_id: rowId,
      style_order_id: prev?.style_order_id || null,
      event_type: 'shifted',
      previous_factory_name: prev?.factory_name || null,
      previous_floor_name: prev?.floor_name || null,
      previous_line_number: lineNumberOfFactoryName(prev?.factory_name),
      previous_start_date: isoDateOnly(prev?.start_date),
      previous_end_date: isoDateOnly(prev?.end_date),
      previous_quantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null,
      new_factory_name: prev?.factory_name || null,
      new_floor_name: prev?.floor_name || null,
      new_line_number: lineNumberOfFactoryName(prev?.factory_name),
      new_start_date: newStartISO,
      new_end_date: endISO,
      new_quantity: prev ? Number(prev.allocation_quantity ?? prev.order_quantity) || 0 : null,
      reason: 'Cascade-shifted forward by conflict resolution'
    });
    return { rowId, startISO: newStartISO, endISO };
  }

  /* ---- cascade forward shift (two-phase: plan → apply) ----
   * Phase 1 is pure: computes every booking that must move and its new
   * dates, so the undo snapshot can be pushed BEFORE any DB write.
   * Phase 2 applies the writes.
   */
  function planCascadeShifts(move) {
    const plan = [];
    let cursor = addDaysISO(move.endISO, 1);
    if (!cursor) return plan;
    const bookings = lineBookings(move.line)
      .filter(b => String(b.rowId) !== String(move.rowId))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (const booking of bookings) {
      if (booking.endDate && booking.endDate < move.startISO) continue;
      if (booking.startDate >= cursor) break;
      const qty = Number(booking.quantity) || 0;
      const dailyOutput = Number(booking.dailyOutput) || 0;
      const newEnd = estimateEndDate({
        quantity: qty,
        startISO: cursor,
        dailyOutput,
        plan: booking.plan || null
      }) || (dailyOutput > 0 ? addDaysISO(cursor, Math.max(1, Math.ceil(qty / dailyOutput))) : null);
      plan.push({ booking, prevStart: booking.startDate, newStartISO: cursor, newEndISO: newEnd });
      cursor = addDaysISO(newEnd || cursor, 1) || cursor;
    }
    return plan;
  }

  async function applyCascadeShifts(shiftPlan) {
    const applied = [];
    for (const step of shiftPlan) {
      const prevFields = await captureAllocationFields(step.booking.rowId).catch(() => null);
      await shiftBookingTo(step.booking, step.newStartISO, prevFields);
      applied.push({ rowId: step.booking.rowId, startISO: step.newStartISO, endISO: step.newEndISO });
    }
    return applied;
  }

  /* ---- conflict dialog ---- */

  function ensureDialog() {
    let dialog = document.querySelector('[data-lp-conflict-dialog]');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'lp-conflict-dialog';
    dialog.dataset.lpConflictDialog = 'true';
    dialog.innerHTML = `
      <div class="lp-dialog-card">
        <h3>Line Conflict</h3>
        <p class="lp-dialog-msg" data-lp-dialog-msg></p>
        <ul class="lp-dialog-conflicts" data-lp-dialog-list></ul>
        <div class="lp-dialog-actions">
          <button type="button" class="lp-btn" data-lp-dialog-cancel>Cancel</button>
          <button type="button" class="lp-btn lp-btn--dark" data-lp-dialog-shift>Shift Conflicting Order Forward</button>
          <button type="button" class="lp-btn" data-lp-dialog-unallocate>Unallocate Conflicting Order to Pool</button>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    dialog.querySelector('[data-lp-dialog-cancel]').addEventListener('click', () => dialog.close());
    return dialog;
  }

  function openConflictDialog(move, conflicts, onResolve) {
    const dialog = ensureDialog();
    const msg = dialog.querySelector('[data-lp-dialog-msg]');
    const list = dialog.querySelector('[data-lp-dialog-list]');
    const styleLabel = move.item?.style || move.rowId || 'This style';
    msg.textContent = `${styleLabel} overlaps an existing booking on ${move.line.factoryName} · ${move.line.floorName} · Line ${String(move.line.lineNumber).padStart(2, '0')}.`;
    list.innerHTML = conflicts.map(c =>
      `<li>${escapeAttr(c.style || 'Booking')} · ${escapeAttr(c.startDate || '')} → ${escapeAttr(c.endDate || '')}</li>`
    ).join('');
    const cleanup = () => {
      dialog.querySelector('[data-lp-dialog-shift]').onclick = null;
      dialog.querySelector('[data-lp-dialog-unallocate]').onclick = null;
    };
    dialog.querySelector('[data-lp-dialog-shift]').onclick = async () => {
      cleanup(); dialog.close();
      try {
        // Phase 1: plan the full cascade (pure) so the snapshot is atomic.
        const shiftPlan = planCascadeShifts(move);
        const resolutions = [];
        for (const step of shiftPlan) {
          resolutions.push({ rowId: step.booking.rowId, prev: await captureAllocationFields(step.booking.rowId) });
        }
        const movePrev = (move.kind === 'booking' || move.kind === 'allocation')
          ? await captureAllocationFields(move.rowId) : null;
        pushSnapshot('shift-conflict', { resolutions, movePrev, moveRowId: move.rowId });
        // Phase 2: apply cascade shifts, then commit the move.
        await applyCascadeShifts(shiftPlan);
        const createdId = await commitMove(move);
        attachCreatedId(createdId);
        auditEvent(placementEventFields(movePrev, move, {
          allocationId: move.rowId || createdId,
          eventType: move.kind === 'order' ? 'allocated' : ((move.transferPartial || move.balanceQuantity > 0) ? 'split' : 'moved'),
          transferredQuantity: (move.transferPartial || move.balanceQuantity > 0) ? move.placeQuantity : null,
          reason: `Conflict resolution: ${shiftPlan.length} booking(s) cascade-shifted forward`,
          meta: { kind: move.kind, cascadeShifted: shiftPlan.length }
        }));
        await syncManpowerForMove(move, createdId).catch(() => {});
        window.showAppNotification?.(
          shiftPlan.length > conflicts.length
            ? `Cascade-shifted ${shiftPlan.length} bookings forward and move applied.`
            : 'Conflicting order shifted forward and move applied.',
          'success');
        window.ProductionPlanVsAllocation?.refreshPlanner?.();
      } catch (error) {
        window.showAppNotification?.(error.message || 'Could not resolve the conflict.', 'error');
      }
    };
    dialog.querySelector('[data-lp-dialog-unallocate]').onclick = async () => {
      cleanup(); dialog.close();
      try {
        const resolutions = [];
        for (const conflict of conflicts) {
          resolutions.push({ rowId: conflict.rowId, prev: await captureAllocationFields(conflict.rowId) });
        }
        const movePrev = (move.kind === 'booking' || move.kind === 'allocation')
          ? await captureAllocationFields(move.rowId) : null;
        pushSnapshot('unallocate-conflict', { resolutions, movePrev, moveRowId: move.rowId });
        const manpowerReleased = [];
        for (const conflict of conflicts) {
          const resolution = resolutions.find(r => String(r.rowId) === String(conflict.rowId));
          const released = await unallocateBooking(conflict.rowId, resolution?.prev || null);
          if (Array.isArray(released)) manpowerReleased.push(...released);
        }
        attachSnapshotManpowerReleased(manpowerReleased);
        const createdId = await commitMove(move);
        attachCreatedId(createdId);
        auditEvent(placementEventFields(movePrev, move, {
          allocationId: move.rowId || createdId,
          eventType: move.kind === 'order' ? 'allocated' : ((move.transferPartial || move.balanceQuantity > 0) ? 'split' : 'moved'),
          transferredQuantity: (move.transferPartial || move.balanceQuantity > 0) ? move.placeQuantity : null,
          reason: `Conflict resolution: ${conflicts.length} booking(s) unallocated to pool`,
          meta: { kind: move.kind, unallocated: conflicts.map(c => c.rowId) }
        }));
        await syncManpowerForMove(move, createdId).catch(() => {});
        window.showAppNotification?.('Conflicting order returned to the pool and move applied.', 'success');
        window.ProductionPlanVsAllocation?.refreshPlanner?.();
      } catch (error) {
        window.showAppNotification?.(error.message || 'Could not resolve the conflict.', 'error');
      }
    };
    dialog.showModal();
  }

  const ALLOCATION_PLACEMENT_FIELDS = [
    'factory_name', 'floor_name', 'lines_required', 'start_date', 'end_date',
    'include_sundays', 'working_hours_per_day',
    'allocation_quantity', 'order_quantity', 'daily_output', 'status', 'unit_id',
    'planned_pcd', 'variance', 'produced_quantity', 'ppc_notification_status', 'notes',
    'style_order_id', 'purchase_order_id', 'style_number', 'buyer_name',
    'color', 'product_category', 'booking_sam', 'est_pcd_date', 'fob_date'
  ];

  async function captureAllocationFields(allocationId) {
    const companyId = window.tenantContext?.getCompanyId?.();
    if (!companyId) throw new Error('Company information is unavailable. Please sign in again.');
    const client = await getClient();
    const result = await client.from('factory_allocations')
      .select('*')
      .eq('id', allocationId)
      .eq('company_id', companyId)
      .single();
    if (result.error) throw new Error(`Could not capture the allocation for Undo: ${result.error.message}`);
    return result.data || null;
  }

  async function restoreAllocationFields(allocationId, fields) {
    if (!fields) return;
    const scope = tenantScope();
    const client = await getClient();
    const unsupported = new Set(fields.__unsupportedFields || []);
    const payload = Object.fromEntries(ALLOCATION_PLACEMENT_FIELDS
      .filter(field => !unsupported.has(field))
      .filter(field => Object.prototype.hasOwnProperty.call(fields, field))
      .map(field => [field, fields[field]]));
    const { error } = await client.from('factory_allocations')
      .update({ ...payload, company_id: scope.companyId })
      .eq('id', allocationId)
      .eq('company_id', scope.companyId);
    if (error) throw new Error(`Could not restore the previous allocation: ${error.message}`);
  }

  async function deleteRow(table, id) {
    const scope = tenantScope();
    const client = await getClient();
    const { error } = await client.from(table)
      .delete()
      .eq('id', id)
      .eq('company_id', scope.companyId);
    if (error) throw new Error(`Could not undo the ${table} row: ${error.message}`);
  }

  async function deleteAllocationRow(allocationId) {
    // production_plans.factory_allocation_id has an FK — unlink plans
    // before deleting the allocation (same pattern as PPC deallocate).
    const scope = tenantScope();
    const client = await getClient();
    // line_manpower_assignments also FKs to factory_allocations — remove
    // planner-created assignments for this row before deleting it.
    if (window.lineManpowerApi?.releaseForAllocation) {
      await window.lineManpowerApi.releaseForAllocation(allocationId).catch(() => 0);
    }
    await client.from('production_plans')
      .update({ factory_allocation_id: null, ppc_deallocated_at: new Date().toISOString() })
      .eq('factory_allocation_id', allocationId)
      .eq('company_id', scope.companyId);
    await client.from('line_manpower_assignments')
      .delete()
      .eq('factory_allocation_id', allocationId)
      .eq('company_id', scope.companyId);
    // Hold-pool rows reference allocations via factory_allocation_id and
    // held_allocation_id — remove them before deleting the allocation.
    await client.from('factory_allocation_midrun_holds')
      .delete()
      .eq('company_id', scope.companyId)
      .or(`factory_allocation_id.eq.${allocationId},held_allocation_id.eq.${allocationId}`);
    return deleteRow('factory_allocations', allocationId);
  }

  // Partial cross-line transfer: source row keeps the remainder (with a
  // recomputed end date), destination gets a NEW independent allocation
  // row linked via parent_allocation_id. Total quantity is unchanged.
  async function commitTransferPlacement(move) {
    const scope = tenantScope();
    const client = await getClient();
    const sourceId = move.rowId;
    const { data: src, error: srcError } = await client.from('factory_allocations')
      .select('*')
      .eq('id', sourceId)
      .eq('company_id', scope.companyId)
      .single();
    if (srcError || !src) throw new Error('Could not load the source allocation for transfer.');

    const srcQty = Number(src.allocation_quantity ?? src.order_quantity) || 0;
    const placedQty = Number(move.placeQuantity) || 0;
    const remainingQty = Math.max(0, srcQty - placedQty);
    if (placedQty <= 0 || remainingQty < 0) throw new Error('Invalid transfer quantity.');

    // Source: shrink to remainder, recompute its end date on the SAME line.
    const srcStart = isoDateOnly(src.start_date) || move.startISO;
    const srcEnd = estimateEndDate({
      quantity: remainingQty,
      startISO: srcStart,
      dailyOutput: Number(src.daily_output) || move.dailyOutput || 0,
      workingHoursPerDay: src.working_hours_per_day ?? 8,
      plan: move.plan || null
    }) || isoDateOnly(src.end_date);
    const { error: srcUpdateError } = await client.from('factory_allocations')
      .update({
        company_id: scope.companyId,
        order_quantity: remainingQty,
        allocation_quantity: remainingQty,
        end_date: srcEnd
      })
      .eq('id', sourceId)
      .eq('company_id', scope.companyId);
    if (srcUpdateError) throw new Error(`Could not shrink the source allocation: ${srcUpdateError.message}`);

    // Destination: independent child record on the target line.
    const destPayload = {
      company_id: scope.companyId,
      unit_id: move.line.factoryId || scope.unitId || null,
      parent_allocation_id: sourceId,
      style_order_id: src.style_order_id || null,
      purchase_order_id: src.purchase_order_id || null,
      buyer_name: src.buyer_name || null,
      style_number: src.style_number || null,
      product_category: src.product_category || null,
      color: src.color || src.allocation_color || null,
      order_quantity: placedQty,
      original_order_quantity: placedQty,
      allocation_quantity: placedQty,
      booking_sam: src.booking_sam || null,
      est_pcd_date: src.est_pcd_date || null,
      fob_date: src.fob_date || null,
      factory_name: factoryNameFor(move.line),
      floor_name: move.line.floorName || null,
      lines_required: 1,
      daily_output: move.dailyOutput || null,
      working_hours_per_day: normalizeWorkingHours(move.workingHoursPerDay, 8),
      include_sundays: move.workingCalendar?.includeSundays === true,
      start_date: move.startISO,
      end_date: move.endISO,
      status: 'allocated',
      notes: `Partial transfer of ${placedQty} pcs from ${src.factory_name || 'source line'} — ${remainingQty} pcs remain on source.`
    };
    const { data: dest, error: destError } = await client.from('factory_allocations')
      .insert(destPayload).select('id').single();
    if (destError) throw bookingScheduleColumnMigrationError('factory_allocations', destError) ||
      new Error(`Could not create the transfer allocation: ${destError.message}`);
    return { sourceId, destinationId: dest?.id || null };
  }

  function remainingQueueBreakdown(item, requestedQuantity) {
    let remainingToConsume = Number(requestedQuantity) || 0;
    const remaining = [];
    (item.queueSources || []).forEach(source => {
      const sourceQuantity = Number(source.quantity) || 0;
      const consumedFromSource = Math.min(sourceQuantity, remainingToConsume);
      remainingToConsume -= consumedFromSource;
      let remainingToConsumeFromBreakdown = consumedFromSource;
      const sourceRemainder = [];
      queueBreakdownForItem(source).forEach(entry => {
        const entryQuantity = Number(entry.quantity) || 0;
        const consumed = Math.min(entryQuantity, remainingToConsumeFromBreakdown);
        remainingToConsumeFromBreakdown -= consumed;
        const available = entryQuantity - consumed;
        if (available > 0) sourceRemainder.push({ ...entry, quantity: available });
      });
      const remainderQuantity = sourceQuantity - consumedFromSource;
      const describedRemainder = sourceRemainder.reduce((sum, entry) => sum + (Number(entry.quantity) || 0), 0);
      if (describedRemainder < remainderQuantity) {
        sourceRemainder.push({
          allocationId: source.allocationId,
          quantity: remainderQuantity - describedRemainder,
          reason: source.queueMeta?.reason || 'Unallocated from the line plan',
          timestamp: source.queueMeta?.timestamp || null
        });
      }
      remaining.push(...sourceRemainder);
    });
    if (remainingToConsume > 0) {
      throw new Error('The requested push quantity exceeds the available queue balance. Refresh and try again.');
    }
    return remaining;
  }

  async function commitQueuedReplan(move) {
    const scope = tenantScope();
    const sources = Array.isArray(move.item?.queueSources) ? move.item.queueSources : [];
    const totalAvailable = sources.reduce((sum, source) => sum + (Number(source.quantity) || 0), 0);
    const placedQuantity = Number(move.placeQuantity) || 0;
    if (!sources.length || placedQuantity <= 0 || placedQuantity > totalAvailable) {
      throw new Error('The selected push quantity is outside the available queue balance.');
    }
    if (!scope.unitId || String(move.line?.factoryId || '') !== String(scope.unitId)) {
      throw new Error('The target line must belong to the currently selected manufacturing unit.');
    }
    const primary = sources.find(source => String(source.allocationId) === String(move.rowId)) || sources[0];
    if (!primary?.allocationId) throw new Error('The source queue allocation is unavailable.');
    const client = await getClient();
    const remainingQuantity = totalAvailable - placedQuantity;
    const remainingBreakdown = remainingQuantity > 0
      ? remainingQueueBreakdown(move.item, placedQuantity)
      : [];

    await updateAllocationPlacement(primary.allocationId, {
      ...move,
      item: { ...move.item, allocationId: primary.allocationId, notes: primary.notes || '' },
      quantity: placedQuantity,
      placeQuantity: placedQuantity,
      originalOrderQuantity: totalAvailable
    });

    for (const source of sources) {
      if (String(source.allocationId) === String(primary.allocationId)) continue;
      const { error } = await client.from('factory_allocations')
        .update({
          company_id: scope.companyId,
          status: 'cancelled',
          order_quantity: 0,
          allocation_quantity: 0,
          factory_name: null,
          floor_name: null,
          lines_required: 0,
          start_date: null,
          end_date: null,
          daily_output: null,
          planned_pcd: null,
          variance: null
        })
        .eq('id', source.allocationId)
        .eq('company_id', scope.companyId);
      if (error) throw new Error(`Could not merge the source queue allocation: ${error.message}`);
      const released = await releaseManpowerForAllocation(source.allocationId);
      attachSnapshotManpowerReleased(released);
    }

    if (remainingQuantity > 0) {
      await insertQueueRemainderRow(move.item, primary.allocationId, remainingQuantity, remainingBreakdown);
    }
    return null;
  }

  // Returns { createdId } of a NEWLY created allocation row, or null when
  // an existing row was updated — callers must not treat an updated row
  // id as "created" or undo would delete it.
  async function commitMove(move) {
    const isBookingMove = move.kind === 'booking' || move.kind === 'allocation';
    const crossLine = isBookingMove && move.sourceLineId && String(move.sourceLineId) !== String(move.line.id);
    let placedId = null;
    let createdPlacementId = null;
    if (isBookingMove && move.transferPartial) {
      const result = await commitTransferPlacement(move);
      placedId = result.destinationId;
      createdPlacementId = result.destinationId;
    } else if (isBookingMove) {
      await updateAllocationPlacement(move.allocationId, move);
      placedId = move.rowId;
    } else {
      placedId = await insertAllocationForItem(move.item, move);
      createdPlacementId = placedId;
    }
    const balanceQty = Number(move.balanceQuantity) || 0;
    if (balanceQty > 0 && placedId) {
      const balanceId = await insertBalanceRow(move.item, placedId, balanceQty);
      attachCreatedId(balanceId);
    }
    return createdPlacementId;
  }

  // Restore a snapshot taken by pushSnapshot. Atomic rollback: deletes
  // every created row (allocations, balance children, hold rows, manpower
  // assignments), restores overwritten allocation fields, reactivates
  // released manpower, and restores production_plans fields.
  async function applyUndo(snapshot) {
    const payload = snapshot?.payload;
    if (!payload) return false;
    const createdIds = Array.isArray(payload.createdIds) ? payload.createdIds : (payload.createdId ? [{ table: 'factory_allocations', id: payload.createdId }] : []);
    let touched = false;
    // 1) Delete rows created by the action. Child tables that reference
    //    factory_allocations (midrun holds) must go FIRST to satisfy FKs.
    const orderedIds = [...createdIds].sort((a, b) => {
      const tableA = typeof a === 'string' ? 'factory_allocations' : a.table;
      const tableB = typeof b === 'string' ? 'factory_allocations' : b.table;
      return (tableA === 'factory_allocations' ? 1 : 0) - (tableB === 'factory_allocations' ? 1 : 0);
    });
    for (const entry of orderedIds) {
      const table = typeof entry === 'string' ? 'factory_allocations' : entry.table;
      const id = typeof entry === 'string' ? entry : entry.id;
      if (!table || !id) continue;
      if (table === 'factory_allocations') await deleteAllocationRow(id);
      else await deleteRow(table, id);
      touched = true;
    }
    // 2) Restore overwritten allocation fields (moves + conflict resolutions).
    if (Array.isArray(payload.resolutions)) {
      for (const resolution of payload.resolutions) {
        if (resolution?.rowId && resolution.prev) {
          await restoreAllocationFields(resolution.rowId, resolution.prev);
          touched = true;
        }
      }
    }
    if (payload.movePrev && payload.moveRowId) {
      await restoreAllocationFields(payload.moveRowId, payload.movePrev);
      touched = true;
    }
    if (Array.isArray(payload.planResolutions)) {
      for (const resolution of payload.planResolutions) {
        if (resolution?.rowId && resolution.prev) {
          await restorePlanFields(resolution.rowId, resolution.prev);
          touched = true;
        }
      }
    }
    if (payload.prev && payload.move?.rowId) {
      await restoreAllocationFields(payload.move.rowId, payload.prev);
      touched = true;
    }
    // 3) Reactivate manpower rows that were released by the action.
    if (Array.isArray(payload.manpowerReleased) && payload.manpowerReleased.length
        && window.lineManpowerApi?.reactivate) {
      await window.lineManpowerApi.reactivate(payload.manpowerReleased.map(r => r.id));
      touched = true;
    }
    // 4) Restore production_plans fields (hold freeze, etc.).
    if (payload.planPrev && payload.planAllocationId) {
      await restorePlanFields(payload.planAllocationId, payload.planPrev);
      touched = true;
    }
    if (payload.workingCalendarPrevious) {
      applyToolbarWorkingOptions(payload.workingCalendarPrevious);
      touched = true;
    }
    return touched;
  }

  /* ---- plan confirmation dialog (qty select + before/after + warnings) ---- */

  function ensurePlanDialog() {
    let dialog = document.querySelector('[data-lp-plan-dialog]');
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'lp-conflict-dialog lp-plan-dialog';
    dialog.dataset.lpPlanDialog = 'true';
    dialog.innerHTML = `
      <div class="lp-dialog-card">
        <h3>Confirm Allocation</h3>
        <p class="lp-dialog-msg" data-lp-plan-info></p>
        <div class="lp-hold-fields">
          <label>Quantity to place (pcs)
            <input type="number" min="1" step="1" data-lp-plan-qty>
          </label>
          <label>Daily output (pcs/day)
            <input type="number" min="1" step="1" data-lp-plan-output>
          </label>
        </div>
        <p class="lp-plan-dates" data-lp-plan-dates></p>
        <ul class="lp-dialog-conflicts" data-lp-plan-warnings></ul>
        <div class="lp-dialog-actions">
          <button type="button" class="lp-btn" data-lp-plan-cancel>Cancel</button>
          <button type="button" class="lp-btn lp-btn--dark" data-lp-plan-apply>Apply</button>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    dialog.querySelector('[data-lp-plan-cancel]').addEventListener('click', () => dialog.close());
    return dialog;
  }

  function ensureShiftDialog() {
    const dialog = document.querySelector('[data-lp-shift-dialog]');
    if (!dialog) throw new Error('The Shift & Split Planner dialog is unavailable. Reload the Line Plan screen.');
    if (dialog.dataset.lpBound === 'true') return dialog;
    dialog.dataset.lpBound = 'true';
    const shiftQuantityInput = dialog.querySelector('[data-lp-shift-quantity]');
    shiftQuantityInput?.addEventListener('focus', event => {
      const input = event.currentTarget;
      if (input.dataset.selectOnFocus === 'true') input.select();
    });
    shiftQuantityInput?.addEventListener('pointerup', event => {
      const input = event.currentTarget;
      if (input.dataset.selectOnFocus !== 'true') return;
      setTimeout(() => {
        if (input.dataset.selectOnFocus === 'true' && input.matches(':focus')) input.select();
      }, 0);
    });
    shiftQuantityInput?.addEventListener('input', event => {
      event.currentTarget.dataset.selectOnFocus = 'false';
    });
    dialog.querySelector('[data-lp-shift-cancel]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lp-shift-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
      if (dialog.dataset.lpSaving === 'true') event.preventDefault();
    });
    dialog.addEventListener('click', event => {
      const rampButton = event.target.closest('[data-lp-shift-ramp-mode]');
      if (rampButton && activeShift) {
        const rampControl = rampButton.closest('[data-lp-shift-ramp-control]');
        const targetRow = rampButton.closest('[data-lp-shift-leg]');
        if (targetRow) {
          activeShift.legs = readShiftLegs(dialog);
          const index = [...dialog.querySelectorAll('[data-lp-shift-leg]')].indexOf(targetRow);
          const state = activeShift.legs[index];
          if (state) {
            state.rampMode = rampButton.dataset.lpShiftRampMode;
            configureShiftRampControl(
              rampControl,
              state,
              activeShift.plan,
              Number(targetRow.querySelector('[data-lp-leg-output]')?.value) || 1
            );
          }
        } else if (rampControl) {
          activeShift.sourceRamp = readShiftRampControl(rampControl, activeShift.sourceRamp);
          activeShift.sourceRamp.rampMode = rampButton.dataset.lpShiftRampMode;
          configureShiftRampControl(
            rampControl,
            activeShift.sourceRamp,
            activeShift.plan,
            Number(dialog.querySelector('[data-lp-source-output]')?.value) || 1
          );
        }
        refreshShiftPreview(dialog);
        return;
      }
      const modeButton = event.target.closest('[data-lp-shift-mode]');
      if (modeButton && activeShift) {
        const nextMode = modeButton.dataset.lpShiftMode;
        if (nextMode !== activeShift.mode) {
          const currentLegs = readShiftLegs(dialog);
          if (currentLegs.length) activeShift.legs = currentLegs;
          activeShift.freeEntireLine = false;
          if (activeShift.mode === 'multi' && nextMode === 'partial') {
            const total = activeShift.legs.reduce((sum, leg) => sum + (Number(leg.quantity) || 0), 0);
            dialog.querySelector('[data-lp-shift-quantity]').value = String(Math.min(activeShift.quantity, total || activeShift.quantity));
          }
          activeShift.mode = nextMode;
          renderShiftLegs(dialog);
          refreshShiftPreview(dialog);
        }
        return;
      }
      if (event.target.closest('[data-lp-free-line]') && activeShift) {
        const currentLegs = readShiftLegs(dialog);
        if (currentLegs.length) activeShift.legs = currentLegs;
        const first = activeShift.legs[0] || {};
        activeShift.mode = 'multi';
        activeShift.freeEntireLine = true;
        activeShift.legs = [{
          ...first,
          lineId: first.lineId || activeShift.initialTargetLineId,
          quantity: activeShift.quantity,
          startISO: first.startISO || activeShift.initialTargetStart,
          dailyOutput: first.dailyOutput || activeShift.dailyOutput,
          workingHoursPerDay: first.workingHoursPerDay || activeShift.sourceWorkingHoursPerDay
        }];
        renderShiftLegs(dialog);
        refreshShiftPreview(dialog);
        return;
      }
      if (event.target.closest('[data-lp-add-leg]') && activeShift) {
        activeShift.legs = readShiftLegs(dialog);
        activeShift.legs.push({
          lineId: '',
          quantity: 0,
          startISO: activeShift.initialTargetStart,
          dailyOutput: activeShift.dailyOutput,
          workingHoursPerDay: activeShift.sourceWorkingHoursPerDay,
          ...defaultRampSettings(activeShift.plan, activeShift.dailyOutput || 1)
        });
        renderShiftLegs(dialog);
        refreshShiftPreview(dialog);
        return;
      }
      const removeButton = event.target.closest('[data-lp-remove-leg]');
      if (removeButton && activeShift?.mode === 'multi') {
        activeShift.legs = readShiftLegs(dialog);
        if (activeShift.legs.length > 1) {
          const index = [...dialog.querySelectorAll('[data-lp-shift-leg]')].indexOf(removeButton.closest('[data-lp-shift-leg]'));
          activeShift.legs.splice(index, 1);
          renderShiftLegs(dialog);
          refreshShiftPreview(dialog);
        }
        return;
      }
      if (event.target.closest('[data-lp-shift-confirm]')) {
        submitShiftSplit(dialog);
      }
    });
    dialog.addEventListener('input', () => refreshShiftPreview(dialog));
    dialog.addEventListener('change', () => refreshShiftPreview(dialog));
    dialog.addEventListener('close', () => { activeShift = null; });
    return dialog;
  }

  function shiftDialogLines() {
    const context = plannerContext();
    const lines = Array.isArray(context?.visibleLines) ? context.visibleLines : context?.lineInventory || [];
    return lines.filter(line => line?.id && line?.factoryId && line?.floorId && line?.lineNumber);
  }

  function shiftLineLabel(line) {
    return `${line.factoryName} · ${line.floorName} · Line ${String(line.lineNumber).padStart(2, '0')}`;
  }

  function readShiftLegs(dialog) {
    const host = activeShift?.mode === 'multi'
      ? dialog.querySelector('[data-lp-shift-multi-legs]')
      : dialog.querySelector('[data-lp-shift-single-leg]');
    const rows = [...(host?.querySelectorAll('[data-lp-shift-leg]') || [])];
    return rows.map((row, index) => ({
      lineId: row.querySelector('[data-lp-leg-line]')?.value || '',
      quantity: activeShift?.mode === 'partial'
        ? Number(dialog.querySelector('[data-lp-shift-quantity]')?.value)
        : Number(row.querySelector('[data-lp-leg-quantity]')?.value),
      startISO: row.querySelector('[data-lp-leg-start]')?.value || '',
      dailyOutput: Number(row.querySelector('[data-lp-leg-output]')?.value),
      workingHoursPerDay: Number(row.querySelector('[data-lp-leg-hours]')?.value),
      includeSundays: row.querySelector('[data-lp-leg-sundays]')?.checked === true,
      ...readShiftRampControl(
        row.querySelector('[data-lp-shift-ramp-control]'),
        activeShift?.legs?.[index]
      )
    }));
  }

  function renderShiftLegs(dialog) {
    if (!activeShift) return;
    const host = activeShift.mode === 'multi'
      ? dialog.querySelector('[data-lp-shift-multi-legs]')
      : dialog.querySelector('[data-lp-shift-single-leg]');
    const otherHost = activeShift.mode === 'multi'
      ? dialog.querySelector('[data-lp-shift-single-leg]')
      : dialog.querySelector('[data-lp-shift-multi-legs]');
    otherHost.replaceChildren();
    host.replaceChildren();
    const template = dialog.querySelector('[data-lp-shift-leg-template]');
    const lines = shiftDialogLines().filter(line =>
      !activeShift.replaceSourceLine ||
      (String(line.factoryId) === String(activeShift.sourceLine.factoryId) &&
        String(line.floorId) === String(activeShift.sourceLine.floorId) &&
        Number(line.lineNumber) !== Number(activeShift.sourceLine.lineNumber))
    );
    const legs = activeShift.mode === 'partial' ? activeShift.legs.slice(0, 1) : activeShift.legs;
    legs.forEach((leg, index) => {
      const row = template.content.firstElementChild.cloneNode(true);
      row.querySelector('[data-lp-leg-number]').textContent = String(index + 1);
      const lineSelect = row.querySelector('[data-lp-leg-line]');
      lineSelect.replaceChildren(
        new Option('Select a configured line', ''),
        ...lines.map(line => new Option(shiftLineLabel(line), line.id))
      );
      lineSelect.value = leg.lineId && lines.some(line => line.id === leg.lineId) ? leg.lineId : '';
      row.querySelector('[data-lp-leg-quantity]').value = String(Math.max(0, Number(leg.quantity) || 0));
      row.querySelector('[data-lp-leg-start]').value = leg.startISO || activeShift.initialTargetStart;
      const dailyOutput = Number(leg.dailyOutput) || Number(activeShift.dailyOutput) || 0;
      row.querySelector('[data-lp-leg-output]').value = dailyOutput > 0 ? String(Math.floor(dailyOutput)) : '';
      const sundayInput = row.querySelector('[data-lp-leg-sundays]');
      if (sundayInput) sundayInput.checked = leg.includeSundays === true;
      const hoursInput = row.querySelector('[data-lp-leg-hours]');
      const hours = Number(leg.workingHoursPerDay);
      if (hoursInput) {
        const selectedHours = Number.isInteger(hours) && hours >= 1 && hours <= 24
          ? hours
          : activeShift.sourceWorkingHoursPerDay || 8;
        populateWorkingHoursSelect(hoursInput, selectedHours);
      }
      if (activeShift.replaceSourceLine) {
        row.querySelectorAll('input, select, button').forEach(control => {
          if (control !== lineSelect) control.disabled = true;
        });
        row.querySelector('[data-lp-shift-ramp-control]')?.setAttribute('hidden', '');
      }
      configureShiftRampControl(
        row.querySelector('[data-lp-shift-ramp-control]'),
        leg,
        activeShift.plan,
        dailyOutput || 1
      );
      row.querySelector('[data-lp-leg-quantity-wrap]').hidden = activeShift.mode !== 'multi';
      row.querySelector('[data-lp-remove-leg]').hidden = activeShift.mode !== 'multi' || legs.length <= 1;
      host.appendChild(row);
    });
    dialog.querySelector('[data-lp-shift-partial]').hidden = activeShift.mode !== 'partial';
    dialog.querySelector('[data-lp-shift-multi]').hidden = activeShift.mode !== 'multi';
    dialog.querySelector('.lp-shift-modes').hidden = activeShift.replaceSourceLine;
    dialog.querySelector('.lp-shift-quantity').hidden = activeShift.replaceSourceLine;
    dialog.querySelector('[data-lp-shift-line-replacement]').hidden = !activeShift.replaceSourceLine;
    dialog.querySelector('.lp-working-overrides').hidden = activeShift.replaceSourceLine;
    dialog.querySelectorAll('[data-lp-shift-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.lpShiftMode === activeShift.mode));
    });
  }

  async function openShiftSplitDialog(payload, move) {
    const dialog = ensureShiftDialog();
    await prepareActionWorkingOptions(dialog, 'shift');
    const row = payload.booking?.row;
    const sourceLine = findLineById(payload.sourceLineId);
    const allocation = row?.allocation || {};
    const sourceStart = isoDateOnly(allocation.start_date) || (payload.booking?.start ? toISODate(payload.booking.start) : move.startISO);
    const sourceEnd = isoDateOnly(allocation.end_date) || (payload.booking?.end ? toISODate(payload.booking.end) : sourceStart);
    const sourceOutput = Math.floor(Number(payload.booking?.dailyOutput ?? row?.dailyOutput ?? payload.dailyOutput) || 0);
    const sourceWorkingHours = normalizeWorkingHours(
      allocation.working_hours_per_day ??
      row.plan?.working_hours_per_day ??
      normalizedPlanSummary(row.plan).workingHoursPerDay ?? 8
    );
    const sourceQuantity = Math.floor(Number(payload.quantity) || Number(payload.booking?.quantity) || 0);
    if (!sourceQuantity || !sourceLine || !row) {
      window.showAppNotification?.('The source booking or its line details could not be loaded.', 'error');
      return;
    }

    activeShift = {
      payload,
      move,
      row,
      sourceLine,
      sourceId: String(payload.rowId || row.id),
      sourceQuantity,
      sourceStart,
      sourceEnd,
      dailyOutput: sourceOutput,
      sourceWorkingHoursPerDay: sourceWorkingHours,
      plan: row.plan || null,
      workingCalendar: resolveWorkingCalendar(row.plan || null, actionWorkingOptions(dialog, 'shift')),
      autoCascade: actionWorkingOptions(dialog, 'shift').autoCascade,
      sourceLineNumbers: Array.isArray(row.lineNumbers) ? row.lineNumbers : [],
      replaceSourceLine: Array.isArray(row.lineNumbers) && row.lineNumbers.length > 1,
      sourceIncludeSundays: allocation.include_sundays === true ||
        row.plan?.include_sundays === true,
      initialTargetLineId: move.line.id,
      initialTargetStart: move.startISO,
      mode: 'partial',
      freeEntireLine: false,
      legs: [{
        lineId: move.line.id,
        quantity: sourceQuantity,
        startISO: move.startISO,
        dailyOutput: sourceOutput,
        workingHoursPerDay: sourceWorkingHours,
        includeSundays: allocation.include_sundays === true ||
          row.plan?.include_sundays === true,
        ...defaultRampSettings(row.plan, sourceOutput || 1)
      }],
      sourceRamp: defaultRampSettings(row.plan, sourceOutput || 1, 'peak'),
      preview: null
    };

    dialog.querySelector('[data-lp-shift-style]').textContent =
      [row.style, row.color].filter(Boolean).join(' · ') || 'Style not specified';
    dialog.querySelector('[data-lp-shift-source-line]').textContent = shiftLineLabel(sourceLine);
    dialog.querySelector('[data-lp-shift-source-qty]').textContent = `${sourceQuantity.toLocaleString('en-IN')} pcs`;
    dialog.querySelector('[data-lp-shift-current-dates]').textContent =
      sourceEnd ? `${sourceStart} → ${sourceEnd}` : `${sourceStart} → not set`;
    const shiftQuantityInput = dialog.querySelector('[data-lp-shift-quantity]');
    shiftQuantityInput.max = String(sourceQuantity);
    shiftQuantityInput.value = String(sourceQuantity);
    shiftQuantityInput.dataset.selectOnFocus = 'true';
    dialog.querySelector('[data-lp-source-start]').value = sourceStart;
    dialog.querySelector('[data-lp-source-output]').value = sourceOutput > 0 ? String(sourceOutput) : '';
    const sourceHoursInput = dialog.querySelector('[data-lp-source-hours]');
    populateWorkingHoursSelect(sourceHoursInput, sourceWorkingHours);
    configureShiftRampControl(
      dialog.querySelector('[data-lp-shift-remaining] [data-lp-shift-ramp-control]'),
      activeShift.sourceRamp,
      activeShift.plan,
      sourceOutput || 1
    );
    const sourceSundayInput = dialog.querySelector('[data-lp-source-sundays]');
    if (sourceSundayInput) {
      sourceSundayInput.checked = allocation.include_sundays === true ||
        row.plan?.include_sundays === true;
    }
    dialog.querySelector('[data-lp-shift-error]').textContent = '';
    renderShiftLegs(dialog);
    refreshShiftPreview(dialog);
    dialog.showModal();
  }

  function refreshShiftPreview(dialog) {
    if (!activeShift) return;
    const shift = activeShift;
    const workingOptions = actionWorkingOptions(dialog, 'shift');
    shift.workingCalendar = resolveWorkingCalendar(shift.plan, workingOptions);
    shift.autoCascade = workingOptions.autoCascade;
    const errors = [];
    const rawLegs = readShiftLegs(dialog);
    shift.legs = rawLegs;
    const sourceRampControl = dialog.querySelector('[data-lp-shift-remaining] [data-lp-shift-ramp-control]');
    shift.sourceRamp = readShiftRampControl(sourceRampControl, shift.sourceRamp);
    const total = shift.sourceQuantity;
    const sourceStart = dialog.querySelector('[data-lp-source-start]').value;
    const sourceOutput = Number(dialog.querySelector('[data-lp-source-output]').value);
    const sourceHours = Number(dialog.querySelector('[data-lp-source-hours]').value);
    shift.sourceWorkingHoursPerDay = sourceHours;
    const sourceLine = shift.sourceLine;
    const shiftQuantity = Number(dialog.querySelector('[data-lp-shift-quantity]').value);
    const legs = [];
    let shiftedQuantity = 0;

    if (shift.replaceSourceLine) {
      const targetLine = findLineById(rawLegs[0]?.lineId);
      if (targetLine) {
        if (String(targetLine.factoryId) !== String(sourceLine.factoryId) ||
            String(targetLine.floorId) !== String(sourceLine.floorId)) {
          errors.push('A multi-line allocation can replace a source line only within the same factory and floor.');
        } else {
          try {
            replaceSourceLineNumber(
              shift.sourceLineNumbers,
              sourceLine.lineNumber,
              targetLine.lineNumber
            );
          } catch (error) {
            errors.push(error.message);
          }
        }
      }
      if (rawLegs[0]?.startISO !== shift.sourceStart) {
        errors.push('Multi-line source lines share one schedule. Keep the existing start date when moving only one line.');
      }
      if (Number(rawLegs[0]?.dailyOutput) !== shift.dailyOutput ||
          Number(rawLegs[0]?.workingHoursPerDay) !== shift.sourceWorkingHoursPerDay ||
          rawLegs[0]?.includeSundays !== shift.sourceIncludeSundays) {
        errors.push('Multi-line source lines share one schedule. Output, hours, and Sunday settings must remain unchanged for a line-only move.');
      }
    }
    if (shift.mode === 'partial' && (!Number.isInteger(shiftQuantity) || shiftQuantity <= 0 || shiftQuantity > total)) {
      errors.push(`Enter a shift quantity from 1 to ${total.toLocaleString('en-IN')} pcs.`);
    }
    rawLegs.forEach((rawLeg, index) => {
      const quantity = shift.mode === 'partial' ? shiftQuantity : rawLeg.quantity;
      const targetRow = [...dialog.querySelectorAll('[data-lp-shift-leg]')][index];
      const endInput = targetRow?.querySelector('[data-lp-leg-end]');
      const breakdown = targetRow?.querySelector('[data-lp-leg-breakdown]');
      if (endInput) endInput.value = '';
      if (breakdown) breakdown.textContent = '';
      if (shift.mode === 'multi' && (!Number.isInteger(quantity) || quantity < 0)) {
        errors.push(`Target leg ${index + 1} needs a non-negative whole-number quantity.`);
        return;
      }
      if (quantity === 0 && shift.mode === 'multi') return;
      if (!Number.isInteger(quantity) || quantity <= 0) {
        errors.push(`Target leg ${index + 1} needs a positive whole-number quantity.`);
        return;
      }
      const line = findLineById(rawLeg.lineId);
      if (!line) {
        if (breakdown) breakdown.textContent = 'Choose a configured target line to calculate this leg.';
        errors.push(`Choose a configured target line for leg ${index + 1}.`);
        return;
      }
      if (!Number.isInteger(rawLeg.workingHoursPerDay) ||
          rawLeg.workingHoursPerDay < 1 || rawLeg.workingHoursPerDay > 24) {
        if (breakdown) breakdown.textContent = 'Enter working hours from 1 to 24.';
        errors.push(`Target leg ${index + 1} needs whole-number working hours from 1 to 24.`);
        return;
      }
      if (!rawLeg.startISO || !Number.isInteger(rawLeg.dailyOutput) || rawLeg.dailyOutput <= 0) {
        if (breakdown) breakdown.textContent = 'Enter a valid start date and positive peak daily output.';
        errors.push(`Target leg ${index + 1} needs a valid start date and positive daily output.`);
        return;
      }
      try {
        const legWorkingCalendar = resolveWorkingCalendar(shift.plan, {
          ...workingOptions,
          includeSundays: rawLeg.includeSundays === true
        });
        const schedule = buildLineLegSchedule({
          quantity,
          startISO: rawLeg.startISO,
          dailyOutput: rawLeg.dailyOutput,
          workingHoursPerDay: rawLeg.workingHoursPerDay,
          plan: shift.plan,
          rampMode: rawLeg.rampMode,
          customDailyOutputs: rawLeg.customDailyOutputs,
          workingCalendar: legWorkingCalendar
        });
        if (endInput) endInput.value = schedule.endISO;
        if (breakdown) {
          breakdown.textContent = formatScheduleBreakdown(
            schedule,
            rawLeg.rampMode,
            rawLeg.dailyOutput,
            schedule.planSummary.peakEfficiencyPercent
          );
        }
        legs.push({
          ...rawLeg,
          line,
          quantity,
          endISO: shift.replaceSourceLine ? shift.sourceEnd || schedule.endISO : schedule.endISO,
          schedule
        });
        shiftedQuantity += quantity;
      } catch (error) {
        if (breakdown) breakdown.textContent = error.message || 'End date could not be calculated.';
        errors.push(error instanceof Error ? error.message : `Target leg ${index + 1} could not be scheduled.`);
      }
    });

    if (!legs.length) errors.push('Add at least one target leg with a positive quantity.');
    if (shiftedQuantity > total) {
      errors.push(`Target quantities total ${shiftedQuantity.toLocaleString('en-IN')} pcs, above the source quantity of ${total.toLocaleString('en-IN')} pcs.`);
    }
    if (shift.freeEntireLine && shiftedQuantity !== total) {
      errors.push(`Free Entire Line requires all ${total.toLocaleString('en-IN')} pcs to be assigned to target lines.`);
    }

    const remainingQuantity = Math.max(0, total - shiftedQuantity);
    const remainingPanel = dialog.querySelector('[data-lp-shift-remaining]');
    remainingPanel.hidden = remainingQuantity === 0;
    dialog.querySelector('[data-lp-shift-remaining-qty]').textContent = `${remainingQuantity.toLocaleString('en-IN')} pcs`;
    const sourceEndInput = dialog.querySelector('[data-lp-source-end]');
    const sourceBreakdown = dialog.querySelector('[data-lp-source-breakdown]');
    sourceEndInput.value = '';
    sourceBreakdown.textContent = '';
    let sourceSchedule = null;
    if (remainingQuantity > 0) {
      if (!sourceStart || !Number.isInteger(sourceOutput) || sourceOutput <= 0 ||
          !Number.isInteger(sourceHours) || sourceHours < 1 || sourceHours > 24) {
        sourceBreakdown.textContent = 'Enter a valid start date, positive daily output, and 1–24 working hours.';
        errors.push('The remaining source leg needs a valid start date, positive daily output, and working hours from 1 to 24.');
      } else {
        try {
          const sourceSundayInput = dialog.querySelector('[data-lp-source-sundays]');
          const sourceWorkingCalendar = resolveWorkingCalendar(shift.plan, {
            ...workingOptions,
            includeSundays: sourceSundayInput?.checked === true
          });
          sourceSchedule = buildLineLegSchedule({
            quantity: remainingQuantity,
            startISO: sourceStart,
            dailyOutput: sourceOutput,
            workingHoursPerDay: sourceHours,
            plan: shift.plan,
            rampMode: shift.sourceRamp.rampMode,
            customDailyOutputs: shift.sourceRamp.customDailyOutputs,
            workingCalendar: sourceWorkingCalendar
          });
          sourceEndInput.value = sourceSchedule.endISO;
          sourceBreakdown.textContent = formatScheduleBreakdown(
            sourceSchedule,
            shift.sourceRamp.rampMode,
            sourceOutput,
            sourceSchedule.planSummary.peakEfficiencyPercent
          );
        } catch (error) {
          sourceBreakdown.textContent = error.message || 'End date could not be calculated.';
          errors.push(error instanceof Error ? error.message : 'The remaining source leg could not be scheduled.');
        }
      }
    }

    legs.forEach((leg, index) => {
      if (shift.freeEntireLine && leg.line.id === sourceLine.id) {
        errors.push('Free Entire Line cannot place a target leg back on the source line.');
      }
      const conflicts = findConflicts(leg.line, leg.startISO, leg.endISO, shift.sourceId);
      if (conflicts.length) {
        errors.push(`${shiftLineLabel(leg.line)} already has a booking overlapping ${leg.startISO} → ${leg.endISO}.`);
      }
      legs.slice(0, index).forEach(previous => {
        if (previous.line.id === leg.line.id &&
            rangesOverlap(previous.startISO, previous.endISO, leg.startISO, leg.endISO)) {
          errors.push(`Target legs overlap on ${shiftLineLabel(leg.line)}.`);
        }
      });
      if (remainingQuantity > 0 && sourceSchedule && leg.line.id === sourceLine.id &&
          rangesOverlap(sourceStart, sourceSchedule.endISO, leg.startISO, leg.endISO)) {
        errors.push('A target leg on the source line overlaps its remaining quantity leg.');
      }
    });

    dialog.querySelector('[data-lp-shift-total]').textContent = shift.replaceSourceLine && legs[0]
      ? `Line reassignment: ${shiftLineLabel(sourceLine)} → ${shiftLineLabel(legs[0].line)} · ` +
        `${total.toLocaleString('en-IN')} pcs unchanged`
      : `Target legs: ${shiftedQuantity.toLocaleString('en-IN')} pcs · Remaining on source: ${remainingQuantity.toLocaleString('en-IN')} pcs`;
    const errorEl = dialog.querySelector('[data-lp-shift-error]');
    errorEl.hidden = errors.length === 0;
    errorEl.textContent = errors[0] || '';
    const warnings = dialog.querySelector('[data-lp-shift-warnings]');
    warnings.replaceChildren(...errors.slice(1).map(message => {
      const item = document.createElement('li');
      item.textContent = message;
      return item;
    }));
    dialog.querySelector('[data-lp-shift-confirm]').disabled = errors.length > 0;
    shift.preview = errors.length ? null : {
      legs,
      shiftedQuantity,
      remainingQuantity,
      sourceStart,
      sourceOutput,
      sourceWorkingHoursPerDay: sourceHours,
      sourceSchedule,
      workingCalendar: shift.workingCalendar,
      autoCascade: shift.autoCascade
    };
  }

  async function insertShiftChildAllocation(source, sourceId, leg) {
    if (!leg.line.factoryId) throw new Error('The selected target line has no configured factory unit.');
    const scope = tenantScope();
    const client = await getClient();
    const payload = {
      company_id: scope.companyId,
      unit_id: leg.line.factoryId,
      parent_allocation_id: sourceId,
      style_order_id: source.style_order_id || null,
      purchase_order_id: source.purchase_order_id || null,
      buyer_name: source.buyer_name || null,
      style_number: source.style_number || null,
      product_category: source.product_category || null,
      color: source.color || source.allocation_color || null,
      order_quantity: leg.quantity,
      original_order_quantity: leg.quantity,
      allocation_quantity: leg.quantity,
      booking_sam: source.booking_sam || null,
      est_pcd_date: source.est_pcd_date || null,
      fob_date: source.fob_date || null,
      factory_name: factoryNameFor(leg.line),
      floor_name: leg.line.floorName,
      lines_required: 1,
      daily_output: leg.dailyOutput,
      working_hours_per_day: normalizeWorkingHours(leg.workingHoursPerDay, 8),
      start_date: leg.startISO,
      end_date: leg.endISO,
      include_sundays: leg.includeSundays === true,
      status: 'allocated',
      notes: `Shift & split leg from allocation ${sourceId}.`
    };
    const { data, error } = await client.from('factory_allocations')
      .insert(payload)
      .select('id')
      .single();
    if (error) throw new Error(`Could not create the ${shiftLineLabel(leg.line)} allocation: ${error.message}`);
    if (!data?.id) throw new Error('The target-line allocation was saved without returning its ID.');
    attachCreatedId(data.id);
    return data.id;
  }

  async function replaceAllocationSourceLine(allocationId, sourceLine, targetLine, sourceLineNumbers) {
    if (String(sourceLine.factoryId) !== String(targetLine.factoryId) ||
        String(sourceLine.floorId) !== String(targetLine.floorId)) {
      throw new Error('A multi-line allocation can replace a source line only within the same factory and floor.');
    }
    const lineNumbers = replaceSourceLineNumber(
      sourceLineNumbers,
      sourceLine.lineNumber,
      targetLine.lineNumber
    );
    const scope = tenantScope();
    const client = await getClient();
    const { data, error } = await client.from('factory_allocations')
      .update({
        company_id: scope.companyId,
        factory_name: factoryNameFor(targetLine, lineNumbers),
        lines_required: lineNumbers.length
      })
      .eq('id', allocationId)
      .eq('company_id', scope.companyId)
      .select('id')
      .single();
    if (error) throw new Error(`Could not move the source line assignment: ${error.message}`);
    if (!data?.id) throw new Error('The source line assignment was not confirmed as saved.');
    return lineNumbers;
  }

  async function moveLineManpowerAssignments(allocationId, sourceLine, targetLine) {
    const api = window.lineManpowerApi;
    if (!api?.listActive) return;
    const assignments = (await api.listActive()).filter(assignment =>
      String(assignment.factory_allocation_id || '') === String(allocationId) &&
      String(assignment.unit_id || '') === String(sourceLine.factoryId) &&
      String(assignment.floor_id || '') === String(sourceLine.floorId) &&
      Number(assignment.line_number) === Number(sourceLine.lineNumber)
    );
    if (!assignments.length) return;
    if (!api.releaseAssignments || !api.assign) {
      throw new Error('Line manpower cannot be moved safely because the assignment service is unavailable.');
    }
    const released = await api.releaseAssignments(assignments.map(assignment => assignment.id));
    const releasedIds = new Set((released || []).map(assignment => String(assignment.id)));
    const releasedAssignments = assignments.filter(assignment => releasedIds.has(String(assignment.id)));
    attachSnapshotManpowerReleased(releasedAssignments);
    if (releasedAssignments.length !== assignments.length) {
      throw new Error('Some source-line manpower assignments changed concurrently. Refresh the planner and retry.');
    }
    const entries = releasedAssignments.map(assignment => ({
      unitId: targetLine.factoryId,
      factoryId: targetLine.factoryId,
      floorId: targetLine.floorId,
      lineNumber: targetLine.lineNumber,
      designationId: assignment.designation_id,
      headcount: Number(assignment.headcount) || 0,
      factoryAllocationId: allocationId,
      notes: `Moved from Line ${sourceLine.lineNumber} to Line ${targetLine.lineNumber} by Line Planner`
    })).filter(entry => entry.headcount > 0);
    if (!entries.length) return;
    const inserted = await api.assign(entries);
    (inserted || []).forEach(row =>
      attachCreatedId({ table: 'line_manpower_assignments', id: row.id }));
    if (!inserted || inserted.length !== entries.length) {
      throw new Error('The target-line manpower assignments were not fully confirmed.');
    }
  }

  async function syncManpowerForShiftSplit(source, sourceId, sourceQuantity, targetLegs) {
    if (!window.lineManpowerApi?.assign || !window.lineManpowerApi?.releaseForAllocation) return;
    if (!window.lineManpowerApi.listActive) {
      throw new Error('The active manpower assignment list is unavailable, so this shift cannot be safely synced.');
    }
    const released = await releaseManpowerForAllocation(sourceId);
    attachSnapshotManpowerReleased(released);
    const manpowerPlans = plannerContext()?.data?.factory_manpower_plans || [];
    const plan = manpowerPlans.find(item => String(item.factory_allocation_id || '') === String(sourceId)) ||
      manpowerPlans.find(item => String(item.factory_allocation_id || '') === String(source.parent_allocation_id || ''));
    const assignedCounts = {};
    released.forEach(assignment => {
      const designationId = String(assignment.designation_id || '');
      const headcount = Number(assignment.headcount) || 0;
      if (designationId && headcount > 0) {
        assignedCounts[designationId] = (assignedCounts[designationId] || 0) + headcount;
      }
    });
    const counts = Object.keys(assignedCounts).length
      ? assignedCounts
      : plan?.designation_counts && typeof plan.designation_counts === 'object'
        ? plan.designation_counts
        : null;
    if (!counts) return;

    const entries = [];
    Object.entries(counts).forEach(([designationId, value]) => {
      const headcount = Math.max(0, Math.round(Number(value) || 0));
      if (!headcount) return;
      const shares = targetLegs.map(leg => {
        const exact = headcount * leg.quantity / sourceQuantity;
        return { leg, assigned: Math.floor(exact), remainder: exact - Math.floor(exact) };
      });
      let unassigned = headcount - shares.reduce((sum, share) => sum + share.assigned, 0);
      shares.sort((a, b) => b.remainder - a.remainder);
      for (let index = 0; index < shares.length && unassigned > 0; index += 1, unassigned -= 1) {
        shares[index].assigned += 1;
      }
      shares.forEach(({ leg, assigned }) => {
        if (!assigned) return;
        entries.push({
        unitId: leg.line.factoryId,
        factoryId: leg.line.factoryId,
        floorId: leg.line.floorId,
        lineNumber: leg.line.lineNumber,
        designationId,
        headcount: assigned,
        factoryAllocationId: leg.allocationId,
        notes: `Auto-allocated by Line Planner (${Math.round(leg.quantity / sourceQuantity * 100)}% split leg)`
        });
      });
    });
    if (entries.length) {
      const inserted = await window.lineManpowerApi.assign(entries);
      (inserted || []).forEach(row => attachCreatedId({ table: 'line_manpower_assignments', id: row.id }));
    }
  }

  async function transferCascadeManpower(sourceAllocationId, successorAllocationId, line) {
    if (!sourceAllocationId || !window.lineManpowerApi?.listActive) return;
    const active = await captureManpowerForAllocation(sourceAllocationId);
    if (!active.length) return;
    if (!window.lineManpowerApi.releaseForAllocation || !window.lineManpowerApi.assign) {
      throw new Error('Manpower transfer services are unavailable; the schedule cascade cannot be saved safely.');
    }
    const released = await releaseManpowerForAllocation(sourceAllocationId);
    attachSnapshotManpowerReleased(released);
    if (!successorAllocationId) return;
    const entries = active.map(assignment => ({
      unitId: line.factoryId,
      factoryId: line.factoryId,
      floorId: line.floorId,
      lineNumber: line.lineNumber,
      designationId: assignment.designation_id,
      headcount: Number(assignment.headcount) || 0,
      factoryAllocationId: successorAllocationId,
      notes: `Line Planner cascade transfer from allocation ${sourceAllocationId}`
    })).filter(entry => entry.headcount > 0);
    if (!entries.length) return;
    const inserted = await window.lineManpowerApi.assign(entries);
    (inserted || []).forEach(row =>
      attachCreatedId({ table: 'line_manpower_assignments', id: row.id }));
  }

  async function restoreCascadeManpowerTransfers(allocationIds, linesByAllocationId) {
    if (!window.lineManpowerApi?.listActive) return;
    const affectedIds = new Set((allocationIds || []).map(String));
    const assignments = await window.lineManpowerApi.listActive();
    const transfers = (assignments || []).filter(assignment => {
      const sourceId = String(assignment.notes || '')
        .match(/Line Planner cascade transfer from allocation ([\w-]+)/)?.[1];
      return sourceId && affectedIds.has(sourceId) &&
        affectedIds.has(String(assignment.factory_allocation_id || '')) &&
        linesByAllocationId.has(sourceId);
    });
    if (!transfers.length) return;
    if (!window.lineManpowerApi.releaseAssignments || !window.lineManpowerApi.assign) {
      throw new Error('Manpower transfer restore is unavailable; the calendar change cannot be saved safely.');
    }
    const released = await window.lineManpowerApi.releaseAssignments(transfers.map(row => row.id));
    const releasedIds = new Set((released || []).map(row => String(row.id)));
    const releasedAssignments = transfers.filter(row => releasedIds.has(String(row.id)));
    attachSnapshotManpowerReleased(releasedAssignments);
    if (releasedAssignments.length !== transfers.length) {
      throw new Error('Some transferred manpower assignments changed concurrently. Refresh the planner and retry.');
    }
    const entries = releasedAssignments.map(assignment => {
      const sourceId = String(assignment.notes)
        .match(/Line Planner cascade transfer from allocation ([\w-]+)/)[1];
      const line = linesByAllocationId.get(sourceId);
      return {
        unitId: line.factoryId,
        factoryId: line.factoryId,
        floorId: line.floorId,
        lineNumber: line.lineNumber,
        designationId: assignment.designation_id,
        headcount: Number(assignment.headcount) || 0,
        factoryAllocationId: sourceId,
        notes: 'Restored by working-calendar change'
      };
    }).filter(entry => entry.headcount > 0);
    const inserted = await window.lineManpowerApi.assign(entries);
    (inserted || []).forEach(row =>
      attachCreatedId({ table: 'line_manpower_assignments', id: row.id }));
  }

  async function cascadeAfterAnchor({
    line,
    anchorId,
    anchorStartISO,
    anchorEndISO,
    previousEndISO,
    excludedIds,
    workingCalendar,
    autoCascade
  }) {
    const calendar = resolveWorkingCalendar(null, workingCalendar || {});
    let result = { changed: 0, nextAllocationId: null };
    if (autoCascade) {
      result = await cascadeLineForward({
        line,
        anchorStartISO,
        anchorEndISO,
        excludedIds,
        calendar
      });
    } else {
      const next = lineBookings(line)
        .filter(booking => booking.startDate > anchorStartISO &&
          !new Set((excludedIds || []).map(String)).has(String(booking.rowId)) &&
          String(booking.allocation?.status || '').toLowerCase() === 'allocated')
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      result.nextAllocationId = next?.rowId ? String(next.rowId) : null;
    }
    if (previousEndISO && anchorEndISO < previousEndISO) {
      await transferCascadeManpower(anchorId, result.nextAllocationId, line);
    }
    return result;
  }

  async function recalculateWorkingCalendarBookings(previousOptions) {
    if (!canEdit()) throw new Error('You do not have permission to change production schedules.');
    const scope = tenantScope();
    if (!scope.unitId) throw new Error('Select a manufacturing unit before recalculating schedules.');
    if (!window.ProductionPlanVsAllocation?.refreshPlanner) {
      throw new Error('The Production Line Performance refresh service is unavailable.');
    }

    let options = toolbarWorkingOptions();
    if (options.includeHolidays) {
      await loadUnitHolidayCalendar();
      options = toolbarWorkingOptions();
    }
    const context = plannerContext();
    const lines = Array.isArray(context?.lineInventory) ? context.lineInventory : [];
    const bookingsByLine = new Map();
    const bookingsById = new Map();
    const linesByAllocationId = new Map();
    lines.forEach(line => {
      if (String(line.factoryId || '') !== String(scope.unitId)) return;
      const bookings = lineBookings(line).filter(booking =>
        booking.rowId && booking.allocation &&
        String(booking.allocation.status || '').toLowerCase() === 'allocated'
      );
      if (!bookings.length) return;
      bookingsByLine.set(String(line.id), { line, bookings });
      bookings.forEach(booking => {
        const id = String(booking.rowId);
        if (!bookingsById.has(id)) bookingsById.set(id, booking);
        if (!linesByAllocationId.has(id)) linesByAllocationId.set(id, line);
      });
    });

    const bookings = [...bookingsById.values()];
    if (!bookings.length) return { recalculated: 0, cascaded: 0 };
    const captured = await Promise.all(bookings.map(async booking => {
      const [allocation, plan] = await Promise.all([
        captureAllocationFields(booking.rowId),
        capturePlanFields(booking.rowId, booking.plan?.id)
      ]);
      if (!allocation) throw new Error(`Could not capture ${booking.style || 'a booking'} before changing the working calendar.`);
      return { booking, allocation, plan };
    }));
    const capturedById = new Map(captured.map(item => [String(item.booking.rowId), item]));

    pushSnapshot('working-calendar-recalculation', {
      resolutions: captured.map(item => ({ rowId: item.booking.rowId, prev: item.allocation })),
      planResolutions: captured.filter(item => item.plan)
        .map(item => ({ rowId: item.booking.rowId, prev: item.plan })),
      createdIds: [],
      manpowerReleased: [],
      workingCalendarPrevious: previousOptions
    });
    let recalculated = 0;
    let cascaded = 0;
    try {
      await restoreCascadeManpowerTransfers([...bookingsById.keys()], linesByAllocationId);
      const resultingSchedules = new Map();
      const manpowerTransfers = [];

      for (const { line, bookings: lineItems } of bookingsByLine.values()) {
        const ordered = lineItems.slice().sort((a, b) => a.startDate.localeCompare(b.startDate));
        let previousEnd = null;
        for (let index = 0; index < ordered.length; index += 1) {
          const booking = ordered[index];
          const id = String(booking.rowId);
          const capturedItem = capturedById.get(id);
          const allocation = capturedItem.allocation;
          const plan = booking.plan || capturedItem.plan;
          const originalStart = isoDateOnly(allocation.start_date) || booking.startDate;
          const originalEnd = isoDateOnly(allocation.end_date) || booking.endDate;
          const quantity = Math.floor(Number(allocation.allocation_quantity ?? allocation.order_quantity) || booking.quantity || 0);
          const dailyOutput = Math.floor(Number(allocation.daily_output) || booking.dailyOutput || 0);
          if (!originalStart || quantity <= 0 || dailyOutput <= 0) {
            throw new Error(`Could not recalculate ${booking.style || 'a booking'} because its dates, quantity, or daily output are invalid.`);
          }

          let startISO = originalStart;
          const isMultiLine = Number(allocation.lines_required) > 1 ||
            (Array.isArray(booking.booking?.row?.lineNumbers) && booking.booking.row.lineNumbers.length > 1);
          if (options.autoCascade && previousEnd && !isMultiLine) {
            startISO = nextWorkingDateAfter(previousEnd, options);
            const readinessDate = cascadeReadinessDate({ ...booking, allocation, plan });
            if (readinessDate && readinessDate > startISO) startISO = readinessDate;
            while (!isWorkingDate(parseISODate(startISO), options)) {
              startISO = nextWorkingDateAfter(startISO, options);
            }
          }

          const ramp = cascadeRampSettings({ ...booking, plan });
          const schedule = buildLineLegSchedule({
            quantity,
            startISO,
            dailyOutput,
            workingHoursPerDay: allocation.working_hours_per_day ??
              plan?.working_hours_per_day ??
              normalizedPlanSummary(plan).workingHoursPerDay ?? 8,
            plan,
            rampMode: ramp.rampMode,
            customDailyOutputs: ramp.customDailyOutputs,
            workingCalendar: options
          });
          if (index > 0 && options.autoCascade && schedule.startISO !== originalStart) cascaded += 1;
          if (!options.autoCascade && previousEnd && schedule.startISO <= previousEnd) {
            throw new Error(`${booking.style || 'A booking'} would overlap the preceding style on ${shiftLineLabel(line)}. Turn on auto-cascade or keep the current working calendar.`);
          }
          if (resultingSchedules.has(id)) {
            const existing = resultingSchedules.get(id);
            if (existing.startISO !== schedule.startISO || existing.endISO !== schedule.endISO) {
              throw new Error(`A multi-line booking (${booking.style || id}) has different cascade dates across lines. Resolve its line assignments before changing the working calendar.`);
            }
            previousEnd = existing.endISO;
            continue;
          }

          await updateAllocationSchedule(id, schedule);
          if (capturedItem.plan) {
            await syncProductionPlanSchedule(id, quantity, schedule, capturedItem.plan.id, plan);
          } else {
            await insertShiftProductionPlan(allocation, null, id, {
              line,
              quantity,
              startISO: schedule.startISO,
              endISO: schedule.endISO,
              dailyOutput,
              schedule
            });
          }
          await syncPlannedPcdForAllocation(id, schedule.startISO, true, options);
          resultingSchedules.set(id, schedule);
          recalculated += 1;
          previousEnd = schedule.endISO;

          if (originalEnd && schedule.endISO < originalEnd) {
            const successor = ordered.slice(index + 1).find(item =>
              String(item.rowId) !== id &&
              String(item.allocation?.status || '').toLowerCase() === 'allocated'
            );
            manpowerTransfers.push({
              sourceId: id,
              successorId: options.autoCascade ? String(successor?.rowId || '') : '',
              line
            });
          }
        }
      }

      for (const transfer of manpowerTransfers) {
        await transferCascadeManpower(
          transfer.sourceId,
          transfer.successorId || null,
          transfer.line
        );
      }
      await window.ProductionPlanVsAllocation.refreshPlanner();
      return { recalculated, cascaded };
    } catch (error) {
      const snapshot = popUndo();
      if (snapshot) {
        try {
          await applyUndo(snapshot);
          await window.ProductionPlanVsAllocation.refreshPlanner();
        } catch (rollbackError) {
          pushUndoBack(snapshot);
          throw new Error(`${error.message || 'Working-calendar recalculation failed.'} Rollback was incomplete: ${rollbackError.message || 'unknown error'}. Use Undo to restore the saved changes.`);
        }
      }
      throw error;
    }
  }

  async function submitShiftSplit(dialog) {
    const shift = activeShift;
    if (!shift?.preview) return;
    const confirmButton = dialog.querySelector('[data-lp-shift-confirm]');
    confirmButton.disabled = true;
    dialog.dataset.lpSaving = 'true';
    dialog.querySelectorAll('button, input, select').forEach(control => { control.disabled = true; });
    let snapshotPushed = false;
    try {
      selectTenantUnitForLine(shift.preview.legs[0]?.line || shift.sourceLine);
      const prev = await captureAllocationFields(shift.sourceId);
      if (!prev) throw new Error('The source allocation could not be captured. Refresh the planner and try again.');
      const planPrev = await capturePlanFields(shift.sourceId, shift.plan?.id);
      const scope = tenantScope();
      const client = await getClient();
      const { data: source, error: sourceError } = await client.from('factory_allocations')
        .select('*')
        .eq('id', shift.sourceId)
        .eq('company_id', scope.companyId)
        .single();
      if (sourceError || !source) throw new Error('The source allocation could not be reloaded. Refresh the planner and try again.');
      const liveQuantity = Number(source.allocation_quantity ?? source.order_quantity) || 0;
      const liveStart = isoDateOnly(source.start_date);
      const liveEnd = isoDateOnly(source.end_date);
      const liveLineNumbers = [
        ...lineNumbersFromFactoryName(source.factory_name),
        ...(Array.isArray(source.line_numbers) ? source.line_numbers.map(parseLineNumber) : [])
      ].filter(Boolean);
      if (liveQuantity !== shift.sourceQuantity ||
          String(source.status || '').toLowerCase() !== 'allocated' ||
          (liveStart && liveStart !== shift.sourceStart) ||
          (liveEnd && liveEnd !== shift.sourceEnd) ||
          (liveLineNumbers.length && !liveLineNumbers.includes(shift.sourceLine.lineNumber))) {
        throw new Error('The source allocation changed while this dialog was open. Refresh the planner and try again.');
      }

      const preview = shift.preview;
      if (shift.replaceSourceLine) {
        const targetLine = preview.legs[0]?.line;
        if (!targetLine) throw new Error('Choose a configured target line.');
        pushSnapshot('shift-replace-source-line', {
          movePrev: prev,
          moveRowId: shift.sourceId,
          createdIds: [],
          manpowerReleased: []
        });
        snapshotPushed = true;
        const replacedLineNumbers = await replaceAllocationSourceLine(
          shift.sourceId,
          shift.sourceLine,
          targetLine,
          shift.sourceLineNumbers
        );
        await moveLineManpowerAssignments(shift.sourceId, shift.sourceLine, targetLine);
        auditEvent(placementEventFields(prev, {
          ...shift.payload,
          rowId: shift.sourceId,
          allocationId: shift.sourceId,
          line: targetLine,
          startISO: shift.sourceStart,
          endISO: shift.sourceEnd || preview.legs[0].endISO,
          placeQuantity: shift.sourceQuantity
        }, {
          allocationId: shift.sourceId,
          eventType: 'moved',
          newQuantity: shift.sourceQuantity,
          reason: `Line-only move: replaced Line ${shift.sourceLine.lineNumber} with Line ${targetLine.lineNumber}; allocation quantity unchanged`,
          meta: { lineNumbers: replacedLineNumbers }
        }));
        window.showAppNotification?.(
          `Line moved: Line ${shift.sourceLine.lineNumber} → Line ${targetLine.lineNumber}. ` +
          `${shift.sourceQuantity.toLocaleString('en-IN')} pcs and other source lines are unchanged.`,
          'success'
        );
        dialog.close();
        await window.ProductionPlanVsAllocation?.refreshPlanner?.();
        return;
      }
      const sourceLeg = preview.remainingQuantity > 0
        ? {
            line: shift.sourceLine,
            quantity: preview.remainingQuantity,
            startISO: preview.sourceStart,
            endISO: preview.sourceSchedule.endISO,
            dailyOutput: preview.sourceOutput,
            workingHoursPerDay: preview.sourceWorkingHoursPerDay,
            includeSundays: dialog.querySelector('[data-lp-source-sundays]')?.checked === true,
            schedule: preview.sourceSchedule
          }
        : null;
      const sourceRowTarget = sourceLeg || preview.legs[0];
      const snapshotMove = {
        kind: 'booking',
        rowId: shift.sourceId,
        allocationId: shift.sourceId,
        quantity: shift.sourceQuantity,
        item: shift.payload.item,
        sourceLineId: shift.sourceLine.id,
        line: sourceRowTarget.line,
        startISO: sourceRowTarget.startISO,
        endISO: sourceRowTarget.endISO,
        dailyOutput: sourceRowTarget.dailyOutput,
        workingHoursPerDay: sourceRowTarget.workingHoursPerDay,
        placeQuantity: sourceRowTarget.quantity
      };
      pushSnapshot('shift-and-split', {
        move: snapshotMove,
        movePrev: prev,
        moveRowId: shift.sourceId,
        planPrev,
        planAllocationId: shift.sourceId
      });
      snapshotPushed = true;

      await updateAllocationPlacement(shift.sourceId, {
        line: sourceRowTarget.line,
        startISO: sourceRowTarget.startISO,
        endISO: sourceRowTarget.endISO,
        quantity: shift.sourceQuantity,
        placeQuantity: sourceRowTarget.quantity,
        dailyOutput: sourceRowTarget.dailyOutput,
        workingHoursPerDay: sourceRowTarget.workingHoursPerDay,
        includeSundays: sourceLeg
          ? dialog.querySelector('[data-lp-source-sundays]')?.checked === true
          : preview.legs[0]?.includeSundays === true
      });
      if (planPrev) {
        await syncProductionPlanSchedule(shift.sourceId, sourceRowTarget.quantity, sourceRowTarget.schedule, planPrev.id);
      } else {
        await insertShiftProductionPlan(source, shift.plan, shift.sourceId, sourceRowTarget);
      }

      const targetLegs = [];
      for (let index = 0; index < preview.legs.length; index += 1) {
        const leg = preview.legs[index];
        const reusesSourceRow = !sourceLeg && index === 0;
        const allocationId = reusesSourceRow
          ? shift.sourceId
          : await insertShiftChildAllocation(source, shift.sourceId, leg);
        if (!reusesSourceRow) {
          await insertShiftProductionPlan(source, shift.plan, allocationId, leg);
        }
        targetLegs.push({ ...leg, allocationId });
      }

      const manpowerLegs = sourceLeg
        ? [{ ...sourceLeg, allocationId: shift.sourceId }, ...targetLegs]
        : targetLegs;
      await syncManpowerForShiftSplit(source, shift.sourceId, shift.sourceQuantity, manpowerLegs);
      await syncPlannedPcdForAllocation(
        shift.sourceId,
        sourceRowTarget.startISO,
        true,
        preview.workingCalendar
      );
      for (const leg of targetLegs) {
        if (leg.allocationId !== shift.sourceId) {
          await syncPlannedPcdForAllocation(leg.allocationId, leg.startISO, true, preview.workingCalendar);
        }
        const auditMove = {
          ...snapshotMove,
          line: leg.line,
          startISO: leg.startISO,
          endISO: leg.endISO,
          dailyOutput: leg.dailyOutput,
          placeQuantity: leg.quantity
        };
        auditEvent(placementEventFields(prev, auditMove, {
          allocationId: leg.allocationId,
          parentAllocationId: leg.allocationId === shift.sourceId
            ? (source.parent_allocation_id || null)
            : shift.sourceId,
          eventType: preview.legs.length > 1 || preview.remainingQuantity > 0 ? 'split' : 'moved',
          newQuantity: leg.quantity,
          transferredQuantity: preview.legs.length > 1 || preview.remainingQuantity > 0 ? leg.quantity : null,
          reason: `Shift & split planner: ${leg.quantity.toLocaleString('en-IN')} pcs to ${shiftLineLabel(leg.line)}`
        }));
      }
      if (sourceLeg) {
        auditEvent(placementEventFields(prev, {
          ...snapshotMove,
          line: shift.sourceLine,
          startISO: sourceLeg.startISO,
          endISO: sourceLeg.endISO,
          dailyOutput: sourceLeg.dailyOutput,
          placeQuantity: sourceLeg.quantity
        }, {
          allocationId: shift.sourceId,
          eventType: 'split',
          newQuantity: sourceLeg.quantity,
          reason: `Shift & split planner: ${sourceLeg.quantity.toLocaleString('en-IN')} pcs remain on source line`
        }));
      }

      const shiftAnchors = [
        ...(sourceLeg ? [{ ...sourceLeg, allocationId: shift.sourceId, isSource: true }] : []),
        ...targetLegs.map(leg => ({ ...leg, isSource: false }))
      ];
      const lineGroups = new Map();
      shiftAnchors.forEach(anchor => {
        const key = String(anchor.line.id);
        if (!lineGroups.has(key)) lineGroups.set(key, []);
        lineGroups.get(key).push(anchor);
      });
      for (const anchors of lineGroups.values()) {
        const lastAnchor = anchors.slice().sort((a, b) => a.endISO.localeCompare(b.endISO)).pop();
        const excludedIds = anchors.map(anchor => anchor.allocationId);
        const singleSourceAnchor = anchors.length === 1 && lastAnchor.isSource;
        const cascade = await cascadeAfterAnchor({
          line: lastAnchor.line,
          anchorId: lastAnchor.allocationId,
          anchorStartISO: lastAnchor.startISO,
          anchorEndISO: lastAnchor.endISO,
          previousEndISO: singleSourceAnchor ? shift.sourceEnd : null,
          excludedIds,
          workingCalendar: preview.workingCalendar,
          autoCascade: preview.autoCascade
        });
        if (cascade.changed) {
          window.showAppNotification?.(
            `${cascade.changed} subsequent booking(s) pulled forward on ${shiftLineLabel(lastAnchor.line)}.`,
            'success'
          );
        }
      }

      const lineCount = new Set(targetLegs.map(leg => leg.line.id)).size;
      window.showAppNotification?.(
        `Shift confirmed: ${preview.shiftedQuantity.toLocaleString('en-IN')} pcs across ${lineCount} target line(s) · ${preview.remainingQuantity.toLocaleString('en-IN')} pcs remain on source.`,
        'success'
      );
      dialog.close();
      window.ProductionPlanVsAllocation?.refreshPlanner?.();
    } catch (error) {
      if (snapshotPushed) {
        const snapshot = popUndo();
        if (snapshot) {
          try {
            await applyUndo(snapshot);
            window.ProductionPlanVsAllocation?.refreshPlanner?.();
          } catch (rollbackError) {
            pushUndoBack(snapshot);
            window.showAppNotification?.(
              `${error.message || 'The shift could not be saved.'} Automatic rollback was incomplete; use Undo to restore the saved changes. ${rollbackError.message || ''}`,
              'error'
            );
            confirmButton.disabled = false;
            return;
          }
        }
      }
      dialog.querySelector('[data-lp-shift-error]').textContent =
        error instanceof Error ? error.message : 'The shift could not be saved.';
      dialog.querySelector('[data-lp-shift-error]').hidden = false;
      window.showAppNotification?.(error.message || 'The shift could not be saved.', 'error');
    } finally {
      if (dialog.open) {
        dialog.dataset.lpSaving = 'false';
        dialog.querySelectorAll('button, input, select').forEach(control => { control.disabled = false; });
        confirmButton.disabled = !activeShift?.preview;
      }
    }
  }

  function recomputeMoveWindow(move) {
    const qty = Number(move.placeQuantity) || 0;
    const schedule = buildLineLegSchedule({
      quantity: qty,
      startISO: move.startISO,
      dailyOutput: move.dailyOutput,
      workingHoursPerDay: move.workingHoursPerDay,
      plan: move.plan || null,
      workingCalendar: move.workingCalendar
    });
    move.schedule = schedule;
    move.endISO = schedule.endISO;
    if (!move.gap?.isLast && move.gap?.boundaryDate && move.endISO && move.endISO >= move.gap.boundaryDate) {
      const clamped = lastWorkdayBefore(move.gap.boundaryDate);
      if (clamped && clamped >= move.startISO) move.endISO = clamped;
    }
    return move.endISO;
  }

  function planDialogWarnings(move) {
    const warnings = [];
    const gap = move.gap;
    if (gap && !gap.isLast && gap.boundaryDate) {
      const placed = Number(move.placeQuantity) || 0;
      const remainder = move.quantity - placed;
      if (remainder > 0) {
        warnings.push(`${remainder.toLocaleString('en-IN')} pcs will ${move.transferPartial ? 'stay on the source line' : 'return to the Unallocated pool'} (next booking starts ${gap.boundaryDate}).`);
      }
      if (Number(move.gapCapacity) > 0 && Number(move.capacityOverflow) > 0) {
        warnings.push(`Only ${Number(move.gapCapacity).toLocaleString('en-IN')} pcs fit before ${gap.boundaryDate}; the excess stays ${move.transferPartial ? 'on the source line' : 'in the pool'}.`);
      }
    }
    const conflicts = findConflicts(move.line, move.startISO, move.endISO, move.rowId);
    if (conflicts.length) {
      warnings.push(`${conflicts.length} existing booking(s) overlap this window — you will be asked to shift or unallocate them.`);
    }
    const commitment = isoDateOnly(move.item?.fobDate) || isoDateOnly(move.item?.estPcdDate);
    if (commitment && move.endISO && move.endISO > commitment) {
      warnings.push(`Delivery risk: planned end ${move.endISO} is after the ${commitment === isoDateOnly(move.item?.fobDate) ? 'FOB' : 'EST PCD'} date ${commitment}.`);
    }
    if (move.transferPartial) {
      warnings.push(`Partial transfer: source keeps ${move.quantity - move.placeQuantity} pcs; destination gets ${move.placeQuantity} pcs as an independent record.`);
    }
    return warnings;
  }

  function openPlanDialog(move) {
    const dialog = ensurePlanDialog();
    const info = dialog.querySelector('[data-lp-plan-info]');
    const qtyInput = dialog.querySelector('[data-lp-plan-qty]');
    const outputInput = dialog.querySelector('[data-lp-plan-output]');
    const datesEl = dialog.querySelector('[data-lp-plan-dates]');
    const warningsEl = dialog.querySelector('[data-lp-plan-warnings]');
    const applyBtn = dialog.querySelector('[data-lp-plan-apply]');

    const lineLabel = `Line ${String(move.line.lineNumber).padStart(2, '0')} · ${move.line.factoryName} · ${move.line.floorName}`;
    const styleLabel = move.item?.style || 'Style';
    const isBookingMove = move.kind === 'booking' || move.kind === 'allocation';
    const crossLine = isBookingMove && move.sourceLineId && String(move.sourceLineId) !== String(move.line.id);

    info.textContent = `${styleLabel}${move.item?.color ? ` · ${move.item.color}` : ''} — ${move.quantity.toLocaleString('en-IN')} pcs → ${lineLabel} from ${move.startISO}.`;
    qtyInput.max = String(move.quantity);
    qtyInput.value = String(move.quantity);
    outputInput.value = String(Math.max(1, Math.floor(Number(move.dailyOutput) || 250)));

    const refreshPreview = () => {
      const requestedQty = Number(qtyInput.value);
      const dailyOutput = Number(outputInput.value);
      const validQty = Number.isInteger(requestedQty) && requestedQty > 0 && requestedQty <= move.quantity;
      const validOutput = Number.isInteger(dailyOutput) && dailyOutput > 0;
      if (!validQty || !validOutput) {
        datesEl.textContent = !validQty
          ? `Enter a quantity from 1 to ${move.quantity.toLocaleString('en-IN')} pcs.`
          : 'Enter a positive whole-number daily output.';
        warningsEl.replaceChildren();
        applyBtn.disabled = true;
        return;
      }

      move.dailyOutput = dailyOutput;
      move.gapCapacity = !move.gap?.isLast && move.gap?.boundaryDate
        ? capacityInWindow(dailyOutput, move.startISO, move.gap.boundaryDate)
        : null;
      move.placeQuantity = requestedQty;
      move.capacityOverflow = 0;
      // Cross-line booking moves are transfers: unplaced remainder stays
      // on the source line. Everything else returns to the pool.
      move.transferPartial = Boolean(crossLine && move.placeQuantity < move.quantity);
      move.balanceQuantity = move.transferPartial ? 0 : move.quantity - move.placeQuantity;
      // Gap capacity caps what physically fits before the boundary.
      if (move.gapCapacity !== null) {
        const cap = Math.floor(Number(move.gapCapacity));
        if (cap > 0 && move.placeQuantity > cap) {
          move.capacityOverflow = move.placeQuantity - cap;
          move.placeQuantity = cap;
          move.transferPartial = Boolean(crossLine && move.placeQuantity < move.quantity);
          move.balanceQuantity = move.transferPartial ? 0 : move.quantity - move.placeQuantity;
        }
      }
      if (move.gapCapacity !== null && move.gapCapacity <= 0) {
        move.placeQuantity = 0;
        move.transferPartial = false;
        move.balanceQuantity = move.quantity;
        datesEl.textContent = `No production fits before ${move.gap.boundaryDate} at ${dailyOutput.toLocaleString('en-IN')} pcs/day. Increase output or choose a later start date.`;
        warningsEl.replaceChildren();
        applyBtn.disabled = true;
        return;
      }
      recomputeMoveWindow(move);
      const remainderNote = move.transferPartial
        ? ` · ${move.quantity - move.placeQuantity} pcs stay on source`
        : (move.balanceQuantity > 0 ? ` · ${move.balanceQuantity.toLocaleString('en-IN')} pcs to pool` : '');
      const workdays = Math.max(1, Math.ceil(move.placeQuantity / dailyOutput));
      const freeFrom = addDaysISO(move.endISO, 1);
      datesEl.textContent = `Placing ${move.placeQuantity.toLocaleString('en-IN')} pcs at ${dailyOutput.toLocaleString('en-IN')} pcs/day · ${workdays} working day(s) · occupied through ${move.endISO} · free from ${freeFrom}${remainderNote}`;
      warningsEl.innerHTML = planDialogWarnings(move).map(w => `<li>${escapeAttr(w)}</li>`).join('');
      applyBtn.disabled = move.placeQuantity <= 0;
    };
    qtyInput.oninput = refreshPreview;
    outputInput.oninput = refreshPreview;
    refreshPreview();

    const cleanup = () => { applyBtn.onclick = null; };
    applyBtn.onclick = async () => {
      cleanup();
      dialog.close();
      await applyPlannedMove(move);
    };
    dialog.oncancel = cleanup;
    dialog.showModal();
  }

  async function applyPlannedMove(move) {
    try {
      selectTenantUnitForLine(move.line);
    } catch (error) {
      window.showAppNotification?.(error.message || 'Select a manufacturing unit before moving this style.', 'error');
      return;
    }
    const conflicts = findConflicts(move.line, move.startISO, move.endISO, move.rowId);
    if (conflicts.length) {
      if (move.item?.queueSources?.length) {
        window.showAppNotification?.('The selected line schedule changed and now overlaps another booking. Reopen Push to Line and choose another date or line.', 'error');
        return;
      }
      openConflictDialog(move, conflicts);
      return;
    }
    const commitmentDate = isoDateOnly(move.item?.fobDate) || isoDateOnly(move.item?.estPcdDate);
    const deliveryRisk = commitmentDate && move.endISO && move.endISO > commitmentDate ? commitmentDate : null;
    let snapshotPushed = false;
    try {
      const prev = (move.kind === 'booking' || move.kind === 'allocation')
        ? await captureAllocationFields(move.rowId) : null;
      const queueSourcePrev = Array.isArray(move.item?.queueSources)
        ? await Promise.all(move.item.queueSources.map(async source => ({
            rowId: source.allocationId,
            prev: await captureAllocationFields(source.allocationId)
          })))
        : [];
      if (queueSourcePrev.some(({ prev: sourcePrev }, index) =>
        String(sourcePrev.status || '').toLowerCase() !== 'pending' ||
        (Number(sourcePrev.allocation_quantity ?? sourcePrev.order_quantity) || 0) !==
          (Number(move.item.queueSources[index].quantity) || 0)
      )) {
        throw new Error('The re-plan queue changed while the modal was open. Refresh the planner and try again.');
      }
      const planPrev = (move.kind === 'booking' || move.kind === 'allocation')
        ? await capturePlanFields(move.rowId) : null;
      pushSnapshot('planner-move', {
        move,
        prev,
        resolutions: queueSourcePrev,
        planPrev,
        planAllocationId: move.rowId
      });
      snapshotPushed = true;
      const createdId = move.item?.queueSources?.length
        ? await commitQueuedReplan(move)
        : await commitMove(move);
      attachCreatedId(createdId);
      const placedAllocationId = createdId || move.rowId;
      if (move.item?.queueMeta && !planPrev && move.schedule && placedAllocationId) {
        await insertShiftProductionPlan({
          style_order_id: move.item.styleOrderId || null,
          purchase_order_id: move.item.purchaseOrderId || null,
          style_number: move.item.style || null,
          buyer_name: move.item.buyer || null,
          color: move.item.color || null,
          product_category: move.item.productCategory || null,
          est_pcd_date: move.item.estPcdDate || null,
          fob_date: move.item.fobDate || null
        }, move.plan || null, placedAllocationId, {
          ...move,
          quantity: move.placeQuantity,
          schedule: move.schedule
        });
      }
      if (move.kind === 'allocation' && !move.sourceLineId && planPrev && move.schedule) {
        if (move.schedule.endISO !== move.endISO) {
          throw new Error('The saved learning-curve schedule exceeds this line window. Increase output or choose a later start date.');
        }
        await syncProductionPlanSchedule(move.rowId, move.placeQuantity, move.schedule, planPrev.id);
      }
      const isSplit = move.transferPartial || move.balanceQuantity > 0;
      auditEvent(placementEventFields(prev, move, {
        allocationId: move.rowId || createdId,
        eventType: move.kind === 'order' ? 'allocated' : (isSplit ? 'split' : 'moved'),
        transferredQuantity: isSplit ? move.placeQuantity : null,
        reason: move.transferPartial
          ? `Partial transfer: ${move.placeQuantity} pcs to Line ${move.line.lineNumber}, ${move.quantity - move.placeQuantity} pcs remain on source`
          : (move.balanceQuantity > 0
            ? `Gap-fill split: ${move.placeQuantity} pcs placed, ${move.balanceQuantity} pcs returned to pool`
            : 'Drag & drop planner move'),
        meta: { kind: move.kind, gapCapacity: move.gapCapacity ?? null, dailyOutput: move.dailyOutput, transferPartial: !!move.transferPartial }
      }));
      await syncPlannedPcdForAllocation(
        placedAllocationId,
        move.startISO,
        !!move.item?.queueMeta,
        move.workingCalendar || {}
      );
      if (move.transferPartial) {
        await syncPlannedPcdForAllocation(
          move.rowId,
          prev?.start_date,
          false,
          move.workingCalendar || {}
        ).catch(() => {});
      }
      if (move.item?.queueMeta) await syncManpowerForMove(move, createdId, true);
      else await syncManpowerForMove(move, createdId).catch(() => {});
      if (placedAllocationId && move.line && move.startISO && move.endISO) {
        await cascadeAfterAnchor({
          line: move.line,
          anchorId: placedAllocationId,
          anchorStartISO: move.startISO,
          anchorEndISO: move.endISO,
          previousEndISO: isoDateOnly(prev?.end_date),
          excludedIds: [placedAllocationId],
          workingCalendar: move.workingCalendar || {},
          autoCascade: move.autoCascade !== false
        });
      }
      const splitNote = move.balanceQuantity > 0
        ? ` · ${move.balanceQuantity.toLocaleString('en-IN')} pcs returned to pool as split balance`
        : '';
      const transferNote = move.transferPartial
        ? ` · ${move.quantity - move.placeQuantity} pcs stay on source`
        : '';
      const riskNote = deliveryRisk ? ` · delivery risk: ends after ${deliveryRisk}` : '';
      window.showAppNotification?.(
        `Allocated ${move.placeQuantity.toLocaleString('en-IN')} pcs on Line ${String(move.line.lineNumber).padStart(2, '0')} · ${move.startISO} → ${move.endISO}${splitNote}${transferNote}${riskNote}.`,
        deliveryRisk ? 'error' : 'success'
      );
      window.ProductionPlanVsAllocation?.refreshPlanner?.();
    } catch (error) {
      if (snapshotPushed) {
        const snapshot = popUndo();
        if (snapshot) {
          try {
            await applyUndo(snapshot);
            await window.ProductionPlanVsAllocation?.refreshPlanner?.();
          } catch (rollbackError) {
            pushUndoBack(snapshot);
            window.showAppNotification?.(
              `${error.message || 'The move could not be saved.'} Automatic rollback was incomplete; use Undo to restore saved changes. ${rollbackError.message || ''}`,
              'error'
            );
            return;
          }
        }
      }
      window.showAppNotification?.(error.message || 'The move could not be saved.', 'error');
    }
  }

  async function attemptDrop(cell) {
    const payload = dnd.payload;
    if (!payload) return;
    const target = resolveDropTarget(cell);
    if (!target) {
      window.showAppNotification?.('Drop on a line row inside the schedule grid.', 'error');
      return;
    }
    const move = buildMovePayload(payload, target.line, target.startISO);

    // The next booking's start is the hard stop; preview capacity uses the
    // selected daily output and saved learning curve when available.
    const gap = gapUntilNextBooking(target.line, move.startISO, move.rowId);
    move.gap = gap;
    move.gapCapacity = null;
    if (!gap.isLast && gap.gapDays !== null && gap.gapDays > 0) {
      move.gapCapacity = capacityInWindow(move.dailyOutput, move.startISO, gap.boundaryDate);
    }
    if (payload.item?.queueMeta) {
      openPushDialog(payload, move).catch(error =>
        window.showAppNotification?.(error.message || 'Could not open the re-allocation dialog.', 'error'));
    } else if ((payload.kind === 'booking' || payload.kind === 'allocation') && payload.sourceLineId) {
      openShiftSplitDialog(payload, move).catch(error =>
        window.showAppNotification?.(error.message || 'Could not open the Shift & Split Planner.', 'error'));
    } else {
      openPlanDialog(move);
    }
  }

  // Inline (non-blocking) hint inside the planner panel for blocked drops.
  function showDropHint(message) {
    const host = document.querySelector('[data-line-planner-panel]');
    if (!host) { window.showAppNotification?.(message, 'error'); return; }
    let hint = host.querySelector('[data-lp-drop-hint]');
    if (!hint) {
      hint = document.createElement('p');
      hint.className = 'lp-drop-hint';
      hint.dataset.lpDropHint = 'true';
      host.prepend(hint);
    }
    hint.textContent = message;
    hint.hidden = false;
    clearTimeout(showDropHint._timer);
    showDropHint._timer = setTimeout(() => { hint.hidden = true; }, 6000);
    window.showAppNotification?.(message, 'error');
  }

  function initPlannerDnd() {
    if (dnd.bound) return;
    dnd.bound = true;
    ensureShiftDialog();
    wireSelectiveUnallocateDialog();
    wirePushDialog();
    wireHoldDialog();

    document.addEventListener('click', event => {
      const unallocateButton = event.target.closest?.('[data-lp-unallocate-line]');
      if (unallocateButton) {
        event.preventDefault();
        event.stopPropagation();
        openSelectiveUnallocateDialog(unallocateButton.dataset.lpUnallocateLine);
        return;
      }
      const pushButton = event.target.closest?.('[data-lp-push]');
      if (!pushButton) return;
      event.preventDefault();
      event.stopPropagation();
      let item = null;
      try {
        item = JSON.parse(pushButton.closest('[data-lp-pool]')?.dataset.lpPool || 'null');
      } catch (error) {
        item = null;
      }
      if (!item?.queueSources?.length) {
        window.showAppNotification?.('This queued allocation is no longer available. Refresh the planner.', 'error');
        return;
      }
      openPushDialog({
        kind: item.kind,
        rowId: item.allocationId,
        allocationId: item.allocationId,
        quantity: item.quantity,
        dailyOutput: item.dailyOutput,
        item
      }).catch(error =>
        window.showAppNotification?.(error.message || 'Could not open the re-allocation dialog.', 'error'));
    }, true);

    // Hold buttons on gantt bars (delegated — survives re-renders).
    document.addEventListener('click', event => {
      const holdBtn = event.target.closest?.('[data-lp-hold]');
      if (!holdBtn) return;
      event.stopPropagation();
      event.preventDefault();
      openHoldDialog(holdBtn.dataset.lpHold);
    });

    document.addEventListener('dragstart', event => {
      const poolCard = event.target.closest?.('[data-lp-pool]');
      const bar = event.target.closest?.('.ppa-gantt-bar[data-lp-booking]');
      if (poolCard) {
        try {
          const item = JSON.parse(poolCard.dataset.lpPool || 'null');
          if (!item) return;
          dnd.payload = {
            kind: item.kind,
            item,
            rowId: item.allocationId,
            allocationId: item.allocationId,
            quantity: item.quantity,
            dailyOutput: item.dailyOutput || null
          };
        } catch (e) { dnd.payload = null; return; }
      } else if (bar) {
        const ctx = plannerContext();
        const row = (ctx?.rows || []).find(r => String(r.id) === String(bar.dataset.lpBooking));
        const booking = (ctx?.lineInventory || []).find(l => String(l.id) === String(bar.dataset.lpLine))
          ?.bookings?.find(b => String(b.row?.id || b.rowId) === String(bar.dataset.lpBooking));
        if (!row) { dnd.payload = null; return; }
        dnd.payload = {
          kind: 'booking',
          rowId: String(row.id),
          allocationId: String(row.id),
          sourceLineId: bar.dataset.lpLine || null,
          item: {
            style: row.style, color: row.color, buyer: row.buyer,
            quantity: booking?.quantity ?? row.quantity,
            styleOrderId: row.allocation?.style_order_id || row.allocation?.styleOrderId || null,
            purchaseOrderId: row.purchaseOrderId || row.allocation?.purchase_order_id || null,
            sam: row.sam ?? row.allocation?.booking_sam ?? null,
            estPcdDate: row.estdPcd || row.allocation?.est_pcd_date || null,
            fobDate: row.allocation?.fob_date || null,
            productCategory: row.allocation?.product_category || null
          },
          quantity: booking?.quantity ?? row.quantity,
          dailyOutput: booking?.dailyOutput ?? row.dailyOutput,
          booking
        };
      } else {
        dnd.payload = null;
      }
      if (dnd.payload) event.dataTransfer.effectAllowed = 'move';
    });

    document.addEventListener('dragend', () => { dnd.payload = null; hideGhost(); });

    document.addEventListener('dragover', event => {
      if (!dnd.payload) return;
      const cell = event.target.closest?.('td.ppa-gantt-cell');
      const row = cell?.closest?.('tr[data-lp-line-row]');
      if (!row) { hideGhost(); return; }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      const target = resolveDropTarget(cell);
      if (!target) { hideGhost(); return; }
      const idx = cellDayIndex(cell);
      const days = matrixDaysISO();
      // Ghost spans the estimated duration, clamped at the next booking's
      // start (hard stop boundary) so the preview never crosses it.
      const qty = Number(dnd.payload.quantity) || 0;
      const out = Number(dnd.payload.dailyOutput) || 250;
      let span = Math.max(1, Math.min(days.length - idx, Math.ceil(qty / Math.max(1, out)) || 1));
      const payloadRowId = dnd.payload.rowId || dnd.payload.allocationId || null;
      const gap = gapUntilNextBooking(target.line, target.startISO, payloadRowId);
      let blocked = false;
      if (!gap.isLast && gap.boundaryDate) {
        const boundaryIdx = days.indexOf(gap.boundaryDate);
        if (boundaryIdx > idx) span = Math.min(span, boundaryIdx - idx);
        const capacity = capacityInWindowSmart({
          startISO: target.startISO,
          boundaryISO: gap.boundaryDate,
          dailyOutput: out,
          plan: dnd.payload.booking?.row?.plan || null
        });
        blocked = capacity <= 0;
      }
      showGhost(row, idx, span, blocked);
    });

    document.addEventListener('dragleave', event => {
      if (!event.relatedTarget || !event.relatedTarget.closest?.('.ppa-gantt-table')) hideGhost();
    });

    document.addEventListener('drop', event => {
      if (!dnd.payload) return;
      const cell = event.target.closest?.('td.ppa-gantt-cell');
      if (!cell) { hideGhost(); return; }
      event.preventDefault();
      hideGhost();
      const payload = dnd.payload;
      dnd.payload = null;
      attemptDropWithPayload(payload, cell);
    });
  }

  function attemptDropWithPayload(payload, cell) {
    dnd.payload = payload;
    attemptDrop(cell);
  }

  function openSelectiveUnallocateDialog(lineId) {
    if (!canEdit()) {
      window.showAppNotification?.('You do not have permission to unallocate line bookings.', 'error');
      return;
    }
    const dialog = document.querySelector('[data-lp-unallocate-dialog]');
    if (!dialog) {
      window.showAppNotification?.('The selective unallocate dialog is unavailable. Reload the Line Plan.', 'error');
      return;
    }
    try {
      const preview = getLineUnallocationPreview(lineId);
      dialog.dataset.lineId = preview.lineId;
      dialog.querySelector('[data-lp-unallocate-line-label]').textContent = preview.lineLabel;
      const list = dialog.querySelector('[data-lp-unallocate-list]');
      list.innerHTML = preview.entries.length ? preview.entries.map(entry => {
        const dates = [entry.startDate, entry.endDate].filter(Boolean).join(' → ') || 'Dates not set';
        const style = [entry.style, entry.color].filter(Boolean).join(' · ');
        const lot = entry.lot ? ` · Lot ${entry.lot}` : '';
        const blocked = entry.blockedReason ? ` · ${entry.blockedReason}` : '';
        return `<label class="lp-selective-item${entry.blockedReason ? ' is-blocked' : ''}">
          <input type="checkbox" data-lp-unallocate-item="${escapeAttr(entry.id)}" ${entry.blockedReason ? 'disabled' : ''}>
          <span class="lp-selective-item-main">
            <strong>${escapeAttr(style)}${escapeAttr(lot)}</strong>
            <small>${Number(entry.quantity).toLocaleString('en-IN')} pcs · ${escapeAttr(dates)}${blocked ? ` · ${escapeAttr(blocked.trim().replace(/^·\\s*/, ''))}` : ''}</small>
          </span>
        </label>`;
      }).join('') : '<p class="lp-pool-empty">No allocated styles were found on this line.</p>';
      const error = dialog.querySelector('[data-lp-unallocate-error]');
      error.textContent = preview.blockedReason || '';
      error.hidden = !preview.blockedReason;
      const confirm = dialog.querySelector('[data-lp-unallocate-confirm]');
      confirm.disabled = true;
      dialog.querySelectorAll('[data-lp-unallocate-item]').forEach(input => {
        input.addEventListener('change', () => {
          confirm.disabled = !list.querySelector('[data-lp-unallocate-item]:checked');
        });
      });
      dialog.showModal();
    } catch (error) {
      window.showAppNotification?.(error.message || 'The line allocations could not be loaded.', 'error');
    }
  }

  function wireSelectiveUnallocateDialog() {
    const dialog = document.querySelector('[data-lp-unallocate-dialog]');
    if (!dialog || dialog.dataset.lpBound === 'true') return;
    dialog.dataset.lpBound = 'true';
    dialog.addEventListener('cancel', event => {
      if (dialog.dataset.saving === 'true') event.preventDefault();
    });
    dialog.querySelector('[data-lp-unallocate-close]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lp-unallocate-cancel]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lp-unallocate-confirm]')?.addEventListener('click', async () => {
      const selected = [...dialog.querySelectorAll('[data-lp-unallocate-item]:checked')]
        .map(input => input.dataset.lpUnallocateItem);
      const confirm = dialog.querySelector('[data-lp-unallocate-confirm]');
      const cancel = dialog.querySelector('[data-lp-unallocate-cancel]');
      const error = dialog.querySelector('[data-lp-unallocate-error]');
      if (!selected.length) return;
      confirm.disabled = true;
      cancel.disabled = true;
      dialog.querySelector('[data-lp-unallocate-close]').disabled = true;
      dialog.dataset.saving = 'true';
      error.hidden = true;
      try {
        activePoolTab = 'queue';
        await unallocateSelectedAllocations(selected, dialog.dataset.lineId);
        dialog.close();
      } catch (failure) {
        error.textContent = failure.message || 'The selected allocations could not be unallocated.';
        error.hidden = false;
      } finally {
        dialog.dataset.saving = 'false';
        if (dialog.open) {
          confirm.disabled = !dialog.querySelector('[data-lp-unallocate-item]:checked');
          cancel.disabled = false;
          dialog.querySelector('[data-lp-unallocate-close]').disabled = false;
        }
      }
    });
  }

  let activePush = null;

  function pushDialogPlanDefaults(item, move) {
    const summary = normalizedPlanSummary(item.plan);
    const curveRows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    const firstScheduleOutput = Array.isArray(summary.dailySchedule)
      ? Number(summary.dailySchedule.find(day => Number(day.s || day.sewing || 0) > 0)?.s
        ?? summary.dailySchedule.find(day => Number(day.sewing || 0) > 0)?.sewing)
      : 0;
    const peak = Math.floor(Number(move?.dailyOutput || item.dailyOutput ||
      summary.sewingDailyOutput || 250));
    const savedOutput = index => Math.floor(Number(curveRows[index]?.output) || 0);
    const dayOne = Math.min(peak, savedOutput(0) || firstScheduleOutput || peak);
    const dayTwo = Math.min(peak, savedOutput(1) || dayOne);
    const dayThree = Math.min(peak, savedOutput(2) || dayTwo);
    const peakEfficiency = Number(item.plan?.peak_efficiency_percent ??
      item.plan?.peakEfficiencyPercent ??
      summary.peakEfficiencyPercent ??
      Math.max(...curveRows.map(row =>
        Number(row?.efficiencyPercent ?? row?.efficiency_percent) || 0
      ), 0)) || 0;
    return {
      dayOne: Math.max(1, dayOne),
      dayTwo: Math.max(1, dayTwo),
      dayThree: Math.max(1, dayThree),
      peak: Math.max(1, peak),
      hasPreviousCurve: curveRows.length > 0 && peakEfficiency > 0
    };
  }

  function formatPushDate(iso) {
    const date = parseISODate(iso);
    if (!date) return '—';
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  }

  function previousPushLines(item, lines) {
    const sources = Array.isArray(item.breakdownSources) && item.breakdownSources.length
      ? item.breakdownSources
      : queueBreakdownForItem(item);
    const previousLines = new Map();
    sources.forEach(source => {
      const lineNumber = Number(source.previousLineNumber) ||
        lineNumberOfFactoryName(source.previousFactoryName);
      const factoryName = String(source.previousFactoryName || '').trim().toLocaleLowerCase();
      if (!Number.isInteger(lineNumber) || lineNumber <= 0) {
        const exactMatches = factoryName
          ? lines.filter(line => factoryNameFor(line).trim().toLocaleLowerCase() === factoryName)
          : [];
        if (exactMatches.length === 1) previousLines.set(String(exactMatches[0].id), exactMatches[0]);
        return;
      }
      const floorMatch = String(source.previousFactoryName || '')
        .match(/\((.*?)\s*:\s*Lines?\s+\d+/i);
      const floorName = String(source.previousFloorName || floorMatch?.[1] || '')
        .trim().toLocaleLowerCase();
      const numberMatches = lines.filter(line => Number(line.lineNumber) === lineNumber);
      let matches = numberMatches;
      if (floorName) {
        const floorMatches = numberMatches.filter(line =>
          String(line.floorName || '').trim().toLocaleLowerCase() === floorName
        );
        if (floorMatches.length) matches = floorMatches;
      }
      if (matches.length > 1 && factoryName) {
        matches = matches.filter(line =>
          factoryNameFor(line).trim().toLocaleLowerCase() === factoryName
        );
      }
      if (matches.length === 1) previousLines.set(String(matches[0].id), matches[0]);
    });
    return [...previousLines.values()];
  }

  function renderPushLineStatus(dialog, line) {
    const status = dialog.querySelector('[data-lp-push-line-status]');
    if (!status) return;
    if (!line) {
      const sameLineIds = new Set((activePush?.sameLines || []).map(candidate => String(candidate.id)));
      const hasFreeAlternative = (activePush?.lines || []).some(candidate =>
        ['free', 'unallocated'].includes(String(candidate.status || '').toLocaleLowerCase()) &&
        !sameLineIds.has(String(candidate.id))
      );
      status.textContent = activePush?.mode === 'same'
        ? 'No matching configured previous line is available.'
        : hasFreeAlternative
          ? 'Choose a free target line to see its current schedule.'
          : 'No free different-line target is available. Select Same Line or free another line.';
      return;
    }
    const bookings = lineBookings(line);
    const currentStatus = ['free', 'unallocated'].includes(String(line.status || '').toLocaleLowerCase())
      ? 'Currently free'
      : line.status === 'unmapped'
        ? 'Unavailable · unmapped allocation'
        : 'Currently occupied';
    const bookingSummary = bookings.length
      ? `Current schedule: ${bookings.map(booking =>
        `${booking.style || 'Style'} ${formatPushDate(booking.startDate)}–${formatPushDate(booking.endDate || booking.startDate)}`
      ).join('; ')}`
      : ['free', 'unallocated'].includes(String(line.status || '').toLocaleLowerCase())
        ? 'No current bookings.'
        : 'No dated bookings recorded.';
    status.textContent = `${factoryNameFor(line)} · ${currentStatus}. ${bookingSummary}`;
  }

  function pushLineAvailability(line) {
    if (['free', 'unallocated'].includes(String(line.status || '').toLocaleLowerCase())) return 'Free';
    if (line.status === 'unmapped') return 'Unavailable · unmapped';
    const bookingCount = lineBookings(line).length;
    return `Occupied · ${bookingCount} active booking${bookingCount === 1 ? '' : 's'}`;
  }

  function pushRampModeMessage(mode, hasPreviousCurve) {
    if (mode === 'previous') {
      return hasPreviousCurve
        ? 'Uses the saved style learning curve and its original efficiency ramp.'
        : 'No saved learning curve is available for this style. Choose Peak Output or Custom / Manual Ramp.';
    }
    if (mode === 'peak') return 'Uses Peak Daily Output from the first production day.';
    return 'Enter daily piece targets for Days 1–3. Day 4 onward uses Peak Daily Output.';
  }

  function configurePushRampMode(dialog, mode) {
    if (!activePush) return;
    activePush.rampMode = ['previous', 'peak', 'custom'].includes(mode) ? mode : 'previous';
    dialog.querySelectorAll('[data-lp-push-ramp-mode]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.lpPushRampMode === activePush.rampMode));
    });
    const customRamp = dialog.querySelector('[data-lp-push-custom-ramp]');
    if (customRamp) customRamp.hidden = activePush.rampMode !== 'custom';
    const message = dialog.querySelector('[data-lp-push-ramp-message]');
    if (message) {
      message.textContent = pushRampModeMessage(activePush.rampMode, activePush.hasPreviousCurve);
    }
    refreshPushPreview(dialog);
  }

  function renderPushOutputStrip(dialog, schedule, mode, peakOutput, peakEfficiency) {
    const strip = dialog.querySelector('[data-lp-push-output-strip]');
    if (!strip) return;
    peakOutput = schedule.effectiveDailyOutput ?? peakOutput;
    const rows = schedule.learningCurveRows || [];
    if (!rows.length) {
      strip.replaceChildren();
      return;
    }
    const chips = rows.slice(0, 3).map(row => {
      const label = `D${row.day}`;
      const efficiency = Number.isFinite(Number(row.efficiencyPercent))
        ? `${Math.round(Number(row.efficiencyPercent))}%`
        : '—';
      return `<span class="lp-push-output-chip">${label}: ${Number(row.output).toLocaleString('en-IN')} pcs <small>(${efficiency})</small></span>`;
    });
    if (rows.length >= 4) {
      const peakEfficiencyLabel = Number.isFinite(Number(peakEfficiency)) && Number(peakEfficiency) > 0
        ? `${Math.round(Number(peakEfficiency))}%`
        : '—';
      chips.push(`<span class="lp-push-output-chip">D4+: ${Number(peakOutput).toLocaleString('en-IN')} pcs <small>(${peakEfficiencyLabel})</small></span>`);
    } else if (mode === 'custom' && rows.length < 4) {
      const peakEfficiencyLabel = Number.isFinite(Number(peakEfficiency)) && Number(peakEfficiency) > 0
        ? `${Math.round(Number(peakEfficiency))}%`
        : '—';
      chips.push(`<span class="lp-push-output-chip">D4+: ${Number(peakOutput).toLocaleString('en-IN')} pcs <small>(${peakEfficiencyLabel})</small></span>`);
    }
    strip.innerHTML = chips.join('');
  }

  function configurePushLineMode(dialog, requestedMode, preferredLineId = '') {
    if (!activePush) return;
    const sameLines = activePush.sameLines || [];
    const mode = requestedMode === 'same' && sameLines.length ? 'same' : 'different';
    activePush.mode = mode;
    dialog.querySelectorAll('[data-lp-push-mode]').forEach(button => {
      const selected = button.dataset.lpPushMode === mode;
      button.setAttribute('aria-pressed', String(selected));
      button.disabled = button.dataset.lpPushMode === 'same' && !sameLines.length;
    });
    const select = dialog.querySelector('[data-lp-push-line]');
    const sameLineIds = new Set(sameLines.map(line => String(line.id)));
    const options = mode === 'same'
      ? sameLines
      : activePush.lines.filter(line =>
        ['free', 'unallocated'].includes(String(line.status || '').toLocaleLowerCase()) &&
        !sameLineIds.has(String(line.id))
      );
    const previousSelection = preferredLineId || select.value;
    select.replaceChildren(
      new Option(mode === 'same' ? 'Select previous line' : 'Select another line', ''),
      ...options.map(line => new Option(
        `${factoryNameFor(line)} · ${pushLineAvailability(line)}`,
        line.id
      ))
    );
    const selectedLine = options.find(line => String(line.id) === String(previousSelection)) ||
      (mode === 'same' ? options[0] : null);
    select.value = selectedLine?.id || '';
    select.disabled = options.length === 0;
    renderPushLineStatus(dialog, selectedLine || null);
    refreshPushPreview(dialog);
  }

  function refreshPushPreview(dialog) {
    const active = activePush;
    if (!active) return;
    const workingOptions = actionWorkingOptions(dialog, 'push');
    active.workingCalendar = resolveWorkingCalendar(active.item.plan || null, workingOptions);
    active.autoCascade = workingOptions.autoCascade;
    const lineId = dialog.querySelector('[data-lp-push-line]').value;
    const line = findLineById(lineId);
    renderPushLineStatus(dialog, line);
    const startISO = dialog.querySelector('[data-lp-push-start]').value;
    const dayOne = Number(dialog.querySelector('[data-lp-push-day-one]').value);
    const dayTwo = Number(dialog.querySelector('[data-lp-push-day-two]').value);
    const dayThree = Number(dialog.querySelector('[data-lp-push-day-three]').value);
    const peak = Number(dialog.querySelector('[data-lp-push-peak]').value);
    const workingHoursPerDay = Number(dialog.querySelector('[data-lp-push-hours]').value);
    const quantity = Number(dialog.querySelector('[data-lp-push-quantity]').value);
    const rampMode = active.rampMode || 'previous';
    const totalAvailable = Number(active.item.quantity) || 0;
    const endInput = dialog.querySelector('[data-lp-push-end]');
    const breakdown = dialog.querySelector('[data-lp-push-breakdown]');
    const preview = dialog.querySelector('[data-lp-push-preview]');
    const error = dialog.querySelector('[data-lp-push-error]');
    const confirm = dialog.querySelector('[data-lp-push-confirm]');
    const quantityExceedsAvailable = Number.isInteger(quantity) &&
      quantity > totalAvailable;
    const customOutputs = [dayOne, dayTwo, dayThree];
    const invalidMessage = !line
      ? 'Choose a configured target line.'
      : !parseISODate(startISO)
        ? 'Choose a valid start date.'
        : rampMode === 'previous' && !active.hasPreviousCurve
          ? 'No saved learning curve is available. Choose Peak Output or Custom / Manual Ramp.'
          : !Number.isInteger(peak) || peak <= 0
            ? 'Peak daily output must be a positive whole number.'
            : !Number.isInteger(workingHoursPerDay) || workingHoursPerDay < 1 || workingHoursPerDay > 24
              ? 'Working hours per day must be a whole number from 1 to 24.'
            : rampMode === 'custom' && customOutputs.some(value =>
              !Number.isInteger(value) || value <= 0 || value > peak)
              ? 'Day 1, Day 2, and Day 3 outputs must be positive whole numbers no greater than Peak Daily Output.'
              : !Number.isInteger(quantity) || quantity <= 0 || quantityExceedsAvailable
                ? quantityExceedsAvailable
                  ? `Push quantity exceeds the available ${totalAvailable.toLocaleString('en-IN')} pcs.`
                  : `Enter a whole-number push quantity from 1 to ${totalAvailable.toLocaleString('en-IN')} pcs.`
              : '';
    if (invalidMessage) {
      endInput.value = '';
      breakdown.textContent = '';
      preview.textContent = invalidMessage;
      dialog.querySelector('[data-lp-push-output-strip]')?.replaceChildren();
      error.textContent = quantityExceedsAvailable
        ? `Available queue quantity is ${totalAvailable.toLocaleString('en-IN')} pcs. Reduce the push quantity to continue.`
        : '';
      error.hidden = !quantityExceedsAvailable;
      confirm.disabled = true;
      return;
    }
    try {
      const schedule = buildLineLegSchedule({
        quantity,
        startISO,
        dailyOutput: peak,
        workingHoursPerDay,
        day1Output: rampMode === 'custom' ? dayOne : undefined,
        plan: active.item.plan || null,
        rampMode,
        customDailyOutputs: rampMode === 'custom' ? customOutputs : undefined,
        workingCalendar: active.workingCalendar
      });
      endInput.value = schedule.endISO;
      const peakEfficiency = Number(active.item.plan?.peak_efficiency_percent ??
        active.item.plan?.peakEfficiencyPercent ??
        schedule.planSummary.peakEfficiencyPercent ??
        normalizedPlanSummary(active.item.plan).peakEfficiencyPercent) || 100;
      breakdown.textContent = formatScheduleBreakdown(schedule, rampMode, peak, peakEfficiency);
      const conflicts = findConflicts(line, startISO, schedule.endISO, active.move.rowId);
      if (conflicts.length) {
        preview.textContent = `${shiftLineLabel(line)} · ${startISO} → ${schedule.endISO} overlaps ${conflicts.length} existing booking(s). Choose another line or start date.`;
        error.textContent = '';
        error.hidden = true;
        confirm.disabled = true;
        return;
      }
      const workingDays = schedule.dailySchedule.filter(day => Number(day.s) > 0).length;
      preview.textContent = `${shiftLineLabel(line)} · Start ${formatPushDate(startISO)} → End ${formatPushDate(schedule.endISO)} · Estimated ${workingDays} working day(s) · ${workingHoursPerDay}h/day · ${rampMode === 'previous' ? 'Previous plan curve' : rampMode === 'peak' ? 'Peak from Day 1' : 'Custom Day 1–3 ramp'} · Peak ${schedule.effectiveDailyOutput.toLocaleString('en-IN')} pcs/day.`;
      renderPushOutputStrip(dialog, schedule, rampMode, schedule.effectiveDailyOutput, peakEfficiency);
      error.textContent = '';
      error.hidden = true;
      Object.assign(active.move, {
        line,
        startISO,
        endISO: schedule.endISO,
        quantity: totalAvailable,
        placeQuantity: quantity,
        dailyOutput: peak,
        workingHoursPerDay,
        includeSundays: active.workingCalendar.includeSundays === true,
        day1Output: rampMode === 'custom' ? dayOne : undefined,
        schedule,
        workingCalendar: active.workingCalendar,
        autoCascade: active.autoCascade,
        rampMode,
        customDailyOutputs: rampMode === 'custom' ? customOutputs : null,
        balanceQuantity: totalAvailable - quantity,
        transferPartial: false
      });
      if (active.move.balanceQuantity > 0) {
        preview.textContent += ` · ${active.move.balanceQuantity.toLocaleString('en-IN')} pcs stay in the queue.`;
      }
      confirm.disabled = false;
    } catch (error) {
      endInput.value = '';
      breakdown.textContent = error.message || 'End date could not be calculated.';
      preview.textContent = error.message || 'The schedule could not be calculated.';
      dialog.querySelector('[data-lp-push-output-strip]')?.replaceChildren();
      const inlineError = dialog.querySelector('[data-lp-push-error]');
      inlineError.textContent = '';
      inlineError.hidden = true;
      confirm.disabled = true;
    }
  }

  function wirePushDialog() {
    const dialog = document.querySelector('[data-lp-push-dialog]');
    if (!dialog || dialog.dataset.lpBound === 'true') return;
    dialog.dataset.lpBound = 'true';
    dialog.querySelector('[data-lp-push-close]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lp-push-cancel]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      const modeButton = event.target.closest('[data-lp-push-mode]');
      if (modeButton) {
        configurePushLineMode(dialog, modeButton.dataset.lpPushMode);
        return;
      }
      const rampButton = event.target.closest('[data-lp-push-ramp-mode]');
      if (rampButton) configurePushRampMode(dialog, rampButton.dataset.lpPushRampMode);
    });
    dialog.addEventListener('input', () => refreshPushPreview(dialog));
    dialog.addEventListener('change', () => refreshPushPreview(dialog));
    dialog.querySelector('[data-lp-push-confirm]')?.addEventListener('click', async () => {
      if (!activePush) return;
      const confirm = dialog.querySelector('[data-lp-push-confirm]');
      const cancel = dialog.querySelector('[data-lp-push-cancel]');
      const error = dialog.querySelector('[data-lp-push-error]');
      refreshPushPreview(dialog);
      if (confirm.disabled) return;
      confirm.disabled = true;
      cancel.disabled = true;
      error.hidden = true;
      try {
        const move = activePush.move;
        dialog.close();
        await applyPlannedMove(move);
      } catch (failure) {
        error.textContent = failure.message || 'The re-allocation could not be saved.';
        error.hidden = false;
      } finally {
        cancel.disabled = false;
      }
    });
    dialog.addEventListener('close', () => { activePush = null; });
  }

  async function openPushDialog(payload, move = null) {
    const dialog = document.querySelector('[data-lp-push-dialog]');
    if (!dialog) {
      window.showAppNotification?.('The Push to Line dialog is unavailable. Reload the Line Plan.', 'error');
      return;
    }
    wirePushDialog();
    const item = payload.item;
    if (!item?.allocationId || !item.queueMeta) {
      window.showAppNotification?.('This allocation is not in the Unallocated / Re-Plan Queue. Refresh the planner.', 'error');
      return;
    }
    if (item.unitId) {
      try {
        if (typeof window.ProductionPlanVsAllocation?.selectPlannerUnit !== 'function') {
          throw new Error('Manufacturing unit selection is unavailable. Refresh the Line Plan and retry.');
        }
        window.ProductionPlanVsAllocation.selectPlannerUnit(item.unitId);
      } catch (error) {
        window.showAppNotification?.(error.message || 'Select the queue entry manufacturing unit before re-planning.', 'error');
        return;
      }
    }
    let scope;
    try {
      scope = tenantScope();
    } catch (error) {
      window.showAppNotification?.(error.message || 'Company information is unavailable.', 'error');
      return;
    }
    if (!scope.unitId) {
      window.showAppNotification?.('Select a manufacturing unit in the tenant picker before pushing a style to a line.', 'error');
      return;
    }
    if (item.unitId && String(scope.unitId) !== String(item.unitId)) {
      window.showAppNotification?.('The selected manufacturing unit does not match this queue entry. Select its unit and retry.', 'error');
      return;
    }
    await prepareActionWorkingOptions(dialog, 'push');
    const targetMove = move || {
      kind: payload.kind,
      rowId: payload.rowId || item.allocationId,
      allocationId: item.allocationId,
      item,
      line: null,
      sourceLineId: null,
      plan: item.plan || null,
      startISO: toISODate(new Date()),
      endISO: null,
      quantity: Number(item.quantity) || 0,
      dailyOutput: Number(item.dailyOutput) || 250
    };
    targetMove.workingHoursPerDay = normalizeWorkingHours(
      targetMove.workingHoursPerDay ??
      item.workingHoursPerDay ??
      item.allocation?.working_hours_per_day ??
      item.plan?.working_hours_per_day ??
      normalizedPlanSummary(item.plan).workingHoursPerDay ?? 8
    );
    const context = plannerContext();
    const configuredLines = Array.isArray(context?.lineInventory)
      ? context.lineInventory
      : shiftDialogLines();
    const lines = configuredLines.filter(line =>
      line?.id && line?.factoryId && line?.floorId && line?.lineNumber &&
      String(line.factoryId) === String(scope.unitId)
    );
    if (!lines.length) {
      window.showAppNotification?.('No configured lines are available for the selected manufacturing unit.', 'error');
      return;
    }
    const defaults = pushDialogPlanDefaults(item, targetMove);
    dialog.querySelector('[data-lp-push-style]').textContent =
      `${item.style}${item.color ? ` · ${item.color}` : ''} — ${Number(item.quantity || 0).toLocaleString('en-IN')} pcs`;
    const quantityInput = dialog.querySelector('[data-lp-push-quantity]');
    quantityInput.max = String(Number(item.quantity) || 0);
    quantityInput.value = String(Number(item.quantity) || 0);
    dialog.querySelector('[data-lp-push-start]').value = targetMove.startISO || toISODate(new Date());
    dialog.querySelector('[data-lp-push-day-one]').value = String(Math.min(defaults.dayOne, defaults.peak));
    dialog.querySelector('[data-lp-push-day-two]').value = String(Math.min(defaults.dayTwo, defaults.peak));
    dialog.querySelector('[data-lp-push-day-three]').value = String(Math.min(defaults.dayThree, defaults.peak));
    dialog.querySelector('[data-lp-push-peak]').value = String(defaults.peak);
    const pushHoursInput = dialog.querySelector('[data-lp-push-hours]');
    populateWorkingHoursSelect(pushHoursInput, targetMove.workingHoursPerDay);
    const error = dialog.querySelector('[data-lp-push-error]');
    error.textContent = '';
    error.hidden = true;
    const sameLines = previousPushLines(item, lines);
    const targetLineId = targetMove.line?.id && lines.some(line => String(line.id) === String(targetMove.line.id))
      ? String(targetMove.line.id)
      : '';
    const initialMode = targetLineId
      ? sameLines.some(line => String(line.id) === targetLineId) ? 'same' : 'different'
      : sameLines.length ? 'same' : 'different';
    activePush = {
      item,
      payload,
      move: targetMove,
      lines,
      sameLines,
      mode: initialMode,
      hasPreviousCurve: defaults.hasPreviousCurve
    };
    configurePushLineMode(dialog, initialMode, targetLineId);
    const rampMode = defaults.hasPreviousCurve ? 'previous' : 'peak';
    configurePushRampMode(dialog, rampMode);
    dialog.showModal();
  }

  /* ================= Hold flow ================= */

  const HOLD_REASONS = {
    fabric: 'Fabric delay', trims: 'Trims shortage', machine: 'Machine breakdown',
    quality: 'Quality issue', manpower: 'Manpower shortage', other: 'Other'
  };

  function holdDialog() {
    return document.querySelector('[data-lp-hold-dialog]');
  }

  function openHoldDialog(rowId) {
    if (!canEdit()) {
      window.showAppNotification?.('You do not have permission to hold bookings.', 'error');
      return;
    }
    const ctx = plannerContext();
    const row = (ctx?.rows || []).find(r => String(r.id) === String(rowId));
    if (!row) {
      window.showAppNotification?.('Booking not found — refresh and try again.', 'error');
      return;
    }
    const dialog = holdDialog();
    if (!dialog) return;
    const totalQty = Number(row.quantity) || 0;
    dialog.dataset.holdRowId = String(rowId);
    dialog.querySelector('[data-lp-hold-summary]').textContent =
      `${row.style || 'Style'}${row.color ? ` · ${row.color}` : ''} — ${totalQty.toLocaleString('en-IN')} pcs on the line. Work up to the hold date stays; the balance moves to the Hold & Replan Queue.`;
    const producedInput = dialog.querySelector('[data-lp-hold-produced]');
    const balanceEl = dialog.querySelector('[data-lp-hold-balance]');
    producedInput.value = '';
    producedInput.max = String(totalQty);
    const updateBalance = () => {
      const produced = Math.max(0, Math.min(totalQty, Number(producedInput.value) || 0));
      balanceEl.textContent = `Balance to hold queue: ${(totalQty - produced).toLocaleString('en-IN')} pcs`;
    };
    producedInput.oninput = updateBalance;
    updateBalance();
    dialog.showModal();
  }

  async function submitHold({ rowId, producedQty, holdDate, reason }) {
    const scope = tenantScope();
    const client = await getClient();
    const { data: alloc, error: fetchError } = await client.from('factory_allocations')
      .select('*')
      .eq('id', rowId)
      .eq('company_id', scope.companyId)
      .single();
    if (fetchError || !alloc) throw new Error('Could not load the allocation to hold.');
    const status = String(alloc.status || '').toLowerCase();
    if (status !== 'allocated') throw new Error('Only allocated bookings can be held.');

    const totalQty = Number(alloc.allocation_quantity ?? alloc.order_quantity) || 0;
    const produced = Math.max(0, Math.min(totalQty, Math.floor(Number(producedQty) || 0)));
    const heldQty = totalQty - produced;
    if (heldQty <= 0) throw new Error('Held quantity must be greater than zero.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(holdDate || '')) throw new Error('Choose a valid hold date.');
    const holdDayBefore = addDaysISO(holdDate, -1);
    const reasonLabel = HOLD_REASONS[reason] || reason || 'Other';

    const { data: { user } } = await client.auth.getUser();

    // 1) Parent keeps produced qty and ends the day before the hold date.
    const prevParent = await captureAllocationFields(rowId);
    const { error: parentError } = await client.from('factory_allocations').update({
      order_quantity: produced,
      allocation_quantity: produced,
      end_date: holdDayBefore,
      ppc_notification_status: 'midrun_hold',
      ppc_decision_reason: `Mid-run hold (${reasonLabel}) effective ${holdDate}`
    }).eq('id', rowId).eq('company_id', scope.companyId);
    if (parentError) throw new Error(`Could not freeze the parent allocation: ${parentError.message}`);

    // 2) Child on_hold allocation carrying the balance qty.
    const childPayload = {
      company_id: scope.companyId,
      unit_id: alloc.unit_id || scope.unitId || null,
      parent_allocation_id: rowId,
      style_order_id: alloc.style_order_id || null,
      purchase_order_id: alloc.purchase_order_id || null,
      buyer_name: alloc.buyer_name || null,
      style_number: alloc.style_number || null,
      product_category: alloc.product_category || null,
      color: alloc.color || alloc.allocation_color || null,
      order_quantity: heldQty,
      original_order_quantity: heldQty,
      allocation_quantity: heldQty,
      booking_sam: alloc.booking_sam || null,
      est_pcd_date: alloc.est_pcd_date || null,
      fob_date: alloc.fob_date || null,
      factory_name: alloc.factory_name || null,
      floor_name: alloc.floor_name || null,
      lines_required: alloc.lines_required || 0,
      start_date: null,
      end_date: null,
      daily_output: null,
      status: 'on_hold',
      ppc_notification_status: 'on_hold',
      notes: `Mid-run hold (${reasonLabel}) effective ${holdDate}. Balance ${heldQty} pcs awaiting replan.`
    };
    const { data: child, error: childError } = await client.from('factory_allocations')
      .insert(childPayload).select('id').single();
    if (childError) throw new Error(`Could not create the held balance allocation: ${childError.message}`);

    // 3) Hold-pool row (drives Hold/Replan Queue + resume flow).
    const holdPayload = {
      company_id: scope.companyId,
      unit_id: alloc.unit_id || scope.unitId || null,
      factory_allocation_id: rowId,
      held_allocation_id: child.id,
      style_number: alloc.style_number || null,
      allocation_color: alloc.color || alloc.allocation_color || null,
      buyer_name: alloc.buyer_name || null,
      source_line_label: alloc.factory_name || null,
      order_quantity: totalQty,
      produced_quantity: produced,
      held_quantity: heldQty,
      hold_effective_date: holdDate,
      locked_through_date: holdDate,
      status: 'on_hold',
      decided_by: user?.id || null,
      decided_at: new Date().toISOString()
    };
    const { data: holdRow, error: holdError } = await client.from('factory_allocation_midrun_holds')
      .insert(holdPayload).select('id').single();
    if (holdError) throw new Error(`Could not save the hold record: ${holdError.message}`);

    // 5) Manpower de-allocation: held line's workers return to the pool.
    //    Released rows are stored in the undo snapshot for reactivation.
    const manpowerReleased = await releaseManpowerForAllocation(rowId).catch(() => []);

    // 4) Best-effort production plan sync (produced qty + lock date).
    const planPrev = await capturePlanFields(rowId).catch(() => null);
    try {
      await client.from('production_plans')
        .update({ order_quantity: produced, completion_date: holdDayBefore })
        .eq('factory_allocation_id', rowId)
        .eq('company_id', scope.companyId);
    } catch (e) { /* plan sync is best-effort */ }

    pushSnapshot('line-hold', {
      resolutions: [{ rowId, prev: prevParent }],
      createdIds: [
        { table: 'factory_allocations', id: child.id },
        { table: 'factory_allocation_midrun_holds', id: holdRow.id }
      ],
      manpowerReleased: (manpowerReleased || []).map(r => ({ id: r.id })),
      planPrev,
      planAllocationId: rowId
    });
    auditEvent(placementEventFields(prevParent, null, {
      allocationId: rowId,
      styleOrderId: alloc.style_order_id || null,
      eventType: 'held',
      newUnitId: alloc.unit_id || null,
      newFactoryName: alloc.factory_name || null,
      newFloorName: alloc.floor_name || null,
      newLineNumber: lineNumberOfFactoryName(alloc.factory_name),
      newStartDate: isoDateOnly(alloc.start_date),
      newEndDate: holdDayBefore,
      newQuantity: produced,
      transferredQuantity: heldQty,
      reason: `Mid-run hold (${reasonLabel}) effective ${holdDate} — ${heldQty} pcs to replan queue`,
      meta: { holdId: holdRow.id, childAllocationId: child.id, producedQuantity: produced, heldQuantity: heldQty, holdEffectiveDate: holdDate }
    }));
    return { heldQty, produced, childId: child.id, holdId: holdRow.id };
  }

  function wireHoldDialog() {
    const dialog = holdDialog();
    if (!dialog || dialog.dataset.lpHoldWired === 'true') return;
    dialog.dataset.lpHoldWired = 'true';
    dialog.querySelector('[data-lp-hold-cancel]')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-lp-hold-confirm]')?.addEventListener('click', async () => {
      const rowId = dialog.dataset.holdRowId;
      const producedQty = dialog.querySelector('[data-lp-hold-produced]').value;
      const holdDate = dialog.querySelector('[data-lp-hold-date]').value;
      const reason = dialog.querySelector('[data-lp-hold-reason]').value;
      const confirmBtn = dialog.querySelector('[data-lp-hold-confirm]');
      confirmBtn.disabled = true;
      try {
        const result = await submitHold({ rowId, producedQty, holdDate, reason });
        dialog.close();
        window.showAppNotification?.(
          `Held ${result.heldQty.toLocaleString('en-IN')} pcs — balance queued for replan from ${holdDate}.`,
          'success'
        );
        window.ProductionPlanVsAllocation?.refreshPlanner?.();
      } catch (error) {
        window.showAppNotification?.(error.message || 'Could not hold the booking.', 'error');
      } finally {
        confirmBtn.disabled = false;
      }
    });
  }

  /* ================= Manpower auto allocate / de-allocate ================= */

  // After a successful move: release the allocation's previous line
  // assignments, then auto-assign from its factory_manpower_plans
  // designation_counts onto the target line.
  async function syncManpowerForMove(move, createdId, required = false) {
    if (!window.lineManpowerApi?.assign || !window.lineManpowerApi?.releaseForAllocation) {
      if (required) throw new Error('The manpower sync service is unavailable. Refresh the application before re-allocating.');
      return;
    }
    const isTransfer = !!move.transferPartial;
    const sourceAllocationId = move.rowId || move.allocationId || null;
    // For partial transfers the source keeps running its remainder — its
    // manpower stays. Only full moves/unallocates release the crew.
    const allocationId = isTransfer ? (createdId || sourceAllocationId) : (sourceAllocationId || createdId);
    if (!isTransfer && sourceAllocationId) {
      const released = await releaseManpowerForAllocation(sourceAllocationId);
      attachSnapshotManpowerReleased(released);
    }
    const ctx = plannerContext();
    const plan = (ctx?.data?.factory_manpower_plans || [])
      .find(p => String(p.factory_allocation_id || '') === String(sourceAllocationId || allocationId));
    const counts = plan?.designation_counts && typeof plan.designation_counts === 'object'
      ? plan.designation_counts : null;
    if (!counts) return; // no manpower plan for this allocation — nothing to auto-assign
    // Partial transfer scales headcount by the moved fraction.
    const scale = isTransfer && move.quantity > 0
      ? Math.min(1, (Number(move.placeQuantity) || 0) / move.quantity)
      : 1;
    const entries = Object.entries(counts).map(([designationId, headcount]) => ({
      unitId: move.line.factoryId,
      factoryId: move.line.factoryId,
      floorId: move.line.floorId,
      lineNumber: move.line.lineNumber,
      designationId,
      headcount: Math.max(1, Math.round((Number(headcount) || 0) * scale)),
      factoryAllocationId: allocationId,
      notes: isTransfer ? `Auto-allocated by Line Planner (partial transfer ×${scale.toFixed(2)})` : 'Auto-allocated by Line Planner'
    })).filter(e => e.headcount > 0);
    if (entries.length) {
      const inserted = await window.lineManpowerApi.assign(entries);
      (inserted || []).forEach(row => attachCreatedId({ table: 'line_manpower_assignments', id: row.id }));
    }
  }

  // Release returns the rows that were flipped to 'released' so callers
  // can store them in the undo snapshot (reactivate on rollback).
  async function releaseManpowerForAllocation(allocationId) {
    if (!allocationId || !window.lineManpowerApi?.releaseForAllocation) return [];
    const released = await captureManpowerForAllocation(allocationId);
    await window.lineManpowerApi.releaseForAllocation(allocationId);
    return released;
  }

  // Manpower strip: per-line assigned headcount + available pool.
  async function renderManpowerStrip(host) {
    const body = host.querySelector('[data-lp-manpower-body]');
    const summaryEl = host.querySelector('[data-lp-manpower-summary]');
    if (!body) return;
    if (!window.lineManpowerApi?.listActive) {
      body.innerHTML = '<p class="lp-manpower-empty">Manpower service unavailable.</p>';
      return;
    }
    try {
      const [assignments, pool] = await Promise.all([
        window.lineManpowerApi.listActive(),
        window.lineManpowerApi.poolSummary().catch(() => [])
      ]);
      const ctx = plannerContext();
      const visibleLines = typeof ctx?.visibleLines === 'function'
        ? ctx.visibleLines()
        : (Array.isArray(ctx?.visibleLines) ? ctx.visibleLines : []);
      const lines = visibleLines.slice(0, 14);
      const byLine = new Map();
      assignments.forEach(a => {
        const key = `${a.floor_id}:${a.line_number}`;
        byLine.set(key, (byLine.get(key) || 0) + (Number(a.headcount) || 0));
      });
      const available = (pool || []).reduce((s, d) => s + (d.available || 0), 0);
      if (summaryEl) summaryEl.textContent = `${available.toLocaleString('en-IN')} workers available · ${assignments.length} line assignments`;
      body.innerHTML = lines.length ? lines.map(line => {
        const count = byLine.get(`${line.floorId}:${line.lineNumber}`) || 0;
        return `<span class="lp-manpower-chip ${count ? 'is-assigned' : ''}">
          L${String(line.lineNumber).padStart(2, '0')} · ${count ? `${count} assigned` : 'free'}
        </span>`;
      }).join('') : '<p class="lp-manpower-empty">No lines in view.</p>';
    } catch (error) {
      body.innerHTML = `<p class="lp-manpower-empty">${escapeAttr(error.message || 'Manpower data unavailable.')}</p>`;
    }
  }

  /* ================= Public API ================= */

  window.LinePlanner = {
    // identity
    parseLineNumber,
    formatLineList,
    formatFactoryName,
    lineNumbersFromFactoryName,
    // dates
    toISODate,
    parseISODate,
    addDaysISO,
    diffDaysISO,
    // engine
    computeSchedule,
    buildLineLegSchedule,
    fabricLotLabelOn,
    // state
    pushSnapshot,
    canUndo,
    undoLabel,
    popUndo,
    pushRedo,
    popRedo,
    // math
    rangesOverlap,
    lineBookings,
    findConflicts,
    gapUntilNextBooking,
    steadyOutputForDays,
    workdaysBetween,
    capacityInWindow,
    capacityInWindowSmart,
    insertBalanceRow,
    applyUndo,
    openHoldDialog,
    submitHold,
    // drag & drop + persistence
    buildPoolItems,
    buildUnallocatedQueueItems,
    estimateEndDate,
    setBookingIncludeSundays,
    setBookingWorkingHours,
    setBookingDateWorkingHours,
    setBookingDateManpower,
    setBookingDateRoles,
    updateAllocationPlacement,
    insertAllocationForItem,
    unallocateBooking,
    getLineUnallocationPreview,
    unallocateSelectedAllocations,
    getStyleUnallocationPreview,
    unallocateStyleColor,
    openPushDialog,
    planCascadeShifts,
    applyCascadeShifts,
    syncPlannedPcdForAllocation,
    initPlannerDnd,
    // ui
    renderPanel,
    refresh() {
      renderPanel();
    },
    canEdit
  };
})();
