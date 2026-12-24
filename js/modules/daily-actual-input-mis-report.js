(function() {
  const sectionId = 'daily-actual-input-mis-report';
  const rootId = `${sectionId}-section`;
  const hourlySlots = 12;
  const state = {
    initialized: false,
    loading: false,
    saving: false,
    units: [],
    floors: [],
    rows: [],
    actuals: [],
    fromDate: '',
    toDate: '',
    date: '',
    unitId: '',
    floorId: 'all',
    hourlyLineKey: '',
    mode: 'daily',
    view: 'entry',
    guidelineOpen: false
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

  function number(value, fallback = 0) {
    const result = Number(value);
    return Number.isFinite(result) ? result : fallback;
  }

  function formatQuantity(value) {
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(number(value));
  }

  function formatMoney(value) {
    return Number.isFinite(value)
      ? `Rs. ${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : '—';
  }

  function formatDate(value) {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)
      : value || '—';
  }

  function reportPeriodLabel() {
    if (state.fromDate && state.toDate && state.fromDate !== state.toDate) {
      return `${formatDate(state.fromDate)} – ${formatDate(state.toDate)}`;
    }
    return formatDate(state.toDate || state.date);
  }

  function getRoot() {
    return document.getElementById(rootId);
  }

  function warn(message) {
    const warning = getRoot()?.querySelector('[data-dam-warning]');
    if (!warning) return;
    warning.textContent = message || '';
    warning.hidden = !message;
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function readSummary(plan) {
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

  function getDailyPlan(booking, selectedDate) {
    const plan = booking.row?.plan || {};
    const summary = readSummary(plan);
    const schedule = Array.isArray(summary.dailySchedule) ? summary.dailySchedule : [];
    const curveRows = Array.isArray(summary.learningCurveRows) ? summary.learningCurveRows : [];
    let productionDay = 0;
    let selectedProductionDay = 0;
    const datedCurve = curveRows.find(row => String(row?.date || '').slice(0, 10) === selectedDate);
    let daily = null;
    schedule.forEach(entry => {
      const date = String(entry?.d || '').slice(0, 10);
      if (Number(entry?.w ?? 1) !== 0) productionDay += 1;
      if (date === selectedDate) {
        daily = entry;
        selectedProductionDay = productionDay;
      }
    });
    const curve = datedCurve || (selectedProductionDay > 0 ? curveRows[selectedProductionDay - 1] : null);
    const date = new Date(`${selectedDate}T00:00:00Z`);
    const isSunday = date.getUTCDay() === 0;
    const includeSundays = booking.row?.allocation?.include_sundays === true ||
      plan.include_sundays === true || summary.includeSundays === true;
    const bookingStart = booking.start instanceof Date
      ? booking.start.toISOString().slice(0, 10)
      : String(booking.start || '').slice(0, 10);
    const bookingEnd = booking.end instanceof Date
      ? booking.end.toISOString().slice(0, 10)
      : String(booking.end || '').slice(0, 10);
    const dayInWindow = bookingStart && bookingEnd &&
      bookingStart <= selectedDate && bookingEnd >= selectedDate;
    const working = daily
      ? Number(daily.w ?? 1) !== 0 && (!isSunday || includeSundays)
      : schedule.length
        ? false
        : Boolean(dayInWindow && (!isSunday || includeSundays));
    const defaultHours = number(booking.row?.allocation?.working_hours_per_day ??
      plan.working_hours_per_day ?? summary.workingHoursPerDay, 8);
    const hours = Math.min(14, Math.max(1, Math.round(number(daily?.h ?? daily?.workingHoursPerDay, defaultHours))));
    const savedBaseRoles = summary.baseRoleCounts &&
      typeof summary.baseRoleCounts === 'object' && !Array.isArray(summary.baseRoleCounts)
      ? summary.baseRoleCounts
      : {};
    const baseRoleCounts = {
      tailors: Math.max(0, Math.round(number(savedBaseRoles.tailors, number(booking.tailors)))),
      checkers: Math.max(0, Math.round(number(savedBaseRoles.checkers, number(booking.checkers)))),
      helpers: Math.max(0, Math.round(number(savedBaseRoles.helpers, number(booking.helpers)))),
      press: Math.max(0, Math.round(number(savedBaseRoles.press ?? savedBaseRoles.pressmen, number(booking.pressmen))))
    };
    const baseRoleManpower = Object.values(baseRoleCounts).reduce((sum, count) => sum + count, 0) ||
      Math.max(0, Math.round(number(summary.baseRoleManpower)));
    const manpowerByDate = summary.manpowerByDate &&
      typeof summary.manpowerByDate === 'object' && !Array.isArray(summary.manpowerByDate)
      ? summary.manpowerByDate
      : {};
    const dayRolesByDate = summary.dayRolesByDate &&
      typeof summary.dayRolesByDate === 'object' && !Array.isArray(summary.dayRolesByDate)
      ? summary.dayRolesByDate
      : {};
    const savedPlannedManpower = Number(summary.plannedManpower ?? booking.totalManpower);
    const plannedManpowerValue = baseRoleManpower || savedPlannedManpower;
    const plannedManpower = Number.isSafeInteger(plannedManpowerValue) && plannedManpowerValue > 0
      ? plannedManpowerValue
      : Math.max(0, Math.round(number(booking.totalManpower)));
    const roleOverride = dayRolesByDate[selectedDate] &&
      typeof dayRolesByDate[selectedDate] === 'object'
      ? dayRolesByDate[selectedDate]
      : null;
    const dateRoleCounts = {
      tailors: Math.max(0, Math.round(number(daily?.roles?.tailors ?? roleOverride?.tailors, baseRoleCounts.tailors))),
      checkers: Math.max(0, Math.round(number(daily?.roles?.checkers ?? roleOverride?.checkers, baseRoleCounts.checkers))),
      helpers: Math.max(0, Math.round(number(daily?.roles?.helpers ?? roleOverride?.helpers, baseRoleCounts.helpers))),
      press: Math.max(0, Math.round(number(daily?.roles?.press ?? daily?.roles?.pressmen ??
        roleOverride?.press ?? roleOverride?.pressmen, baseRoleCounts.press)))
    };
    const roleActiveManpower = Object.values(dateRoleCounts).reduce((sum, count) => sum + count, 0);
    const savedDateManpower = Object.prototype.hasOwnProperty.call(manpowerByDate, selectedDate)
      ? Number(manpowerByDate[selectedDate])
      : null;
    const scheduledManpower = daily?.m !== undefined && daily?.m !== null
      ? Number(daily.m)
      : roleOverride
        ? roleActiveManpower
        : savedDateManpower;
    const dateManpower = Number.isSafeInteger(scheduledManpower) && scheduledManpower >= 0
      ? scheduledManpower
      : plannedManpower;
    const scheduledRatio = Number(daily?.mpRatio);
    const manpowerRatio = Number.isFinite(scheduledRatio) && scheduledRatio >= 0
      ? scheduledRatio
      : roleOverride && plannedManpower > 0
        ? roleActiveManpower / plannedManpower
        : savedDateManpower !== null && savedPlannedManpower > 0
          ? savedDateManpower / savedPlannedManpower
          : 1;
    const curveOutput = number(curve?.output);
    const hasScheduledOutput = daily?.s !== undefined && daily?.s !== null;
    const targetOutput = working
      ? Math.max(0, Math.round(hasScheduledOutput ? number(daily.s) : curveOutput > 0 ? curveOutput : booking.dailyOutput))
      : 0;
    const planEfficiency = Number(curve?.efficiencyPercent ?? curve?.efficiency_percent);
    const targetEfficiency = Number.isFinite(planEfficiency)
      ? (Math.abs(planEfficiency) <= 1 ? planEfficiency * 100 : planEfficiency)
      : null;
    return {
      summary,
      schedule,
      productionDay,
      working,
      hours,
      plannedManpower,
      dateManpower,
      dateRoleCounts,
      manpowerRatio,
      manpowerOverridden: Boolean(roleOverride) || savedDateManpower !== null || dateManpower !== plannedManpower,
      targetOutput,
      targetEfficiency,
      curveRows
    };
  }

  function lineIdentity(allocationId, floorId, lineNumber) {
    return `${allocationId}:${floorId}:${lineNumber}`;
  }

  function lineKey(allocationId, floorId, lineNumber, date) {
    return `${lineIdentity(allocationId, floorId, lineNumber)}:${date}`;
  }

  function actualForLine(actuals, line) {
    return actuals.find(item =>
      String(item.factory_allocation_id) === String(line.booking.row.id) &&
      String(item.floor_id) === String(line.line.floorId) &&
      Number(item.line_number) === Number(line.line.lineNumber) &&
      String(item.production_date) === line.date
    ) || null;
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

  function normalizeHourly(values, actualOutput) {
    const slots = Array.isArray(values)
      ? Array.from({ length: hourlySlots }, (_, index) => Math.max(0, Math.round(number(values[index]))))
      : Array(hourlySlots).fill(0);
    if (slots.reduce((sum, value) => sum + value, 0) !== actualOutput) {
      slots.fill(0);
      const hours = Math.max(1, Math.min(hourlySlots, Math.round(number(actualOutput) ? 8 : 1)));
      const base = Math.floor(actualOutput / hours);
      const remainder = actualOutput - base * hours;
      for (let index = 0; index < hours; index += 1) slots[index] = base + (index < remainder ? 1 : 0);
    }
    return slots;
  }

  function makeLineRows(context) {
    const activeUnitId = state.unitId;
    const rows = [];
    (context.lineInventory || []).forEach(line => {
      if (String(line.factoryId) !== activeUnitId) return;
      (line.bookings || []).forEach(booking => {
        if (String(booking.approvalStatus || '').toLowerCase() !== 'approved') return;
        const start = booking.start instanceof Date ? booking.start : new Date(booking.start || '');
        const end = booking.end instanceof Date ? booking.end : new Date(booking.end || '');
        if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return;
        const bookingStart = start.toISOString().slice(0, 10);
        const bookingEnd = end.toISOString().slice(0, 10);
        const firstDate = bookingStart > state.fromDate ? bookingStart : state.fromDate;
        const lastDate = bookingEnd < state.toDate ? bookingEnd : state.toDate;
        if (firstDate > lastDate) return;
        datesInRange(firstDate, lastDate).forEach(date => {
          const selected = new Date(`${date}T00:00:00Z`);
          if (start > selected || end < selected) return;
          const day = getDailyPlan(booking, date);
          if (!day.working) return;
          const key = lineKey(booking.row.id, line.floorId, line.lineNumber, date);
          const saved = actualForLine(state.actuals, { booking, line, date });
          const savedOutput = Math.max(0, Math.round(number(saved?.actual_output)));
          const hourlyOutput = normalizeHourly(saved?.hourly_output, savedOutput);
          const plannedQuantity = booking.manpowerPlanQuantity !== null &&
            booking.manpowerPlanQuantity !== undefined &&
            Number.isFinite(Number(booking.manpowerPlanQuantity)) &&
            Number(booking.manpowerPlanQuantity) > 0
            ? Number(booking.manpowerPlanQuantity)
            : number(booking.quantity);
          const plannedManpower = day.plannedManpower;
          const plannedDayManpower = day.dateManpower;
          const savedHours = number(saved?.actual_hours, day.hours);
          const manpower = window.dailyProductionActualsApi.resolveActualManpower(
            saved?.actual_manpower,
            plannedDayManpower
          );
          const dailyCost = booking.perHourCost !== null && booking.perHourCost !== undefined &&
            Number.isFinite(Number(booking.perHourCost))
            ? Number(booking.perHourCost)
            : booking.perDayCost !== null && booking.perDayCost !== undefined &&
              Number.isFinite(Number(booking.perDayCost))
              ? Number(booking.perDayCost) / Math.max(1, day.hours)
              : null;
          rows.push({
            key,
            date,
            line,
            booking,
            day,
            style: String(booking.row.style || 'Style not specified'),
            color: String(booking.row.color || ''),
            buyer: String(booking.row.buyer || 'Buyer not specified'),
            sam: number(booking.sam),
            quantity: number(booking.quantity),
            plannedQuantity,
            plannedHours: day.hours,
            plannedManpower,
            plannedDayManpower,
            hourlyCost: dailyCost,
            actualHours: Math.max(1, Math.min(14, Math.round(savedHours))),
            actualManpower: manpower.value,
            actualManpowerWasOutlier: manpower.wasOutlier,
            actualOutput: savedOutput,
            reworkPcs: Math.max(0, Math.round(number(saved?.rework_pcs))),
            hourlyOutput,
            dirty: false
          });
        });
      });
    });
    return rows.sort((left, right) =>
      left.date.localeCompare(right.date) ||
      left.line.floorName.localeCompare(right.line.floorName) ||
      left.line.lineNumber - right.line.lineNumber
    );
  }

  function cumulativeFor(row) {
    const identity = lineIdentity(row.booking.row.id, row.line.floorId, row.line.lineNumber);
    const priorRows = state.rows.filter(item =>
      lineIdentity(item.booking.row.id, item.line.floorId, item.line.lineNumber) === identity &&
      item.date < row.date
    );
    const representedDates = new Set(priorRows.map(item => item.date));
    const prior = state.actuals.filter(item =>
      String(item.factory_allocation_id) === String(row.booking.row.id) &&
      String(item.floor_id) === String(row.line.floorId) &&
      Number(item.line_number) === Number(row.line.lineNumber) &&
      String(item.production_date) < row.date &&
      (!representedDates.has(String(item.production_date)) ||
        String(item.production_date) < state.fromDate)
    );
    const priorActualPcs = prior.reduce((sum, item) => sum + number(item.actual_output), 0) +
      priorRows.reduce((sum, item) => sum + item.actualOutput, 0);
    const actualPcs = priorActualPcs + row.actualOutput;
    const earnedMinutes = actualPcs * row.sam;
    const availableMinutes = prior.reduce((sum, item) =>
      sum + number(item.actual_hours) * number(item.actual_manpower) * 60, 0
    ) + priorRows.reduce((sum, item) => sum + item.actualHours * item.actualManpower * 60, 0) +
      row.actualHours * row.actualManpower * 60;
    let productionDay = 0;
    const plan = row.day.schedule.reduce((sum, item) => {
      const date = String(item?.d || '').slice(0, 10);
      if (!date || date > row.date || Number(item?.w ?? 1) === 0) return sum;
      const dateValue = new Date(`${date}T00:00:00Z`);
      const includeSundays = row.booking.row?.allocation?.include_sundays === true ||
        row.booking.row?.plan?.include_sundays === true ||
        row.day.summary.includeSundays === true;
      if (dateValue.getUTCDay() === 0 && !includeSundays) return sum;
      if (Number(item?.w ?? 1) !== 0) productionDay += 1;
      const curve = row.day.curveRows.find(curveRow =>
        String(curveRow?.date || '').slice(0, 10) === date
      ) || (productionDay > 0 ? row.day.curveRows[productionDay - 1] : null);
      const output = item?.s !== undefined && item?.s !== null ? item.s : curve?.output;
      return sum + Math.max(0, Math.round(number(output)));
    }, 0);
    return {
      actualPcs,
      earnedMinutes,
      availableMinutes,
      efficiency: availableMinutes > 0 ? earnedMinutes / availableMinutes * 100 : 0,
      planPcs: plan || row.day.targetOutput,
      balance: Math.max(0, row.plannedQuantity - actualPcs),
      averageSmv: actualPcs > 0 ? earnedMinutes / actualPcs : row.sam
    };
  }

  function metricsFor(row) {
    const cumulative = cumulativeFor(row);
    const targetEfficiency = row.plannedDayManpower > 0 && row.plannedHours > 0 && row.sam > 0
      ? row.day.targetOutput * row.sam / (row.plannedDayManpower * row.plannedHours * 60) * 100
      : Number.isFinite(row.day.targetEfficiency) ? row.day.targetEfficiency : 0;
    const plannedManpowerRatio = Number.isFinite(row.day.manpowerRatio)
      ? row.day.manpowerRatio
      : row.plannedManpower > 0 ? row.plannedDayManpower / row.plannedManpower : 1;
    const planDayCot = Number.isFinite(row.hourlyCost)
      ? Math.round(row.hourlyCost * row.plannedHours * plannedManpowerRatio)
      : null;
    const hourlyWage = row.plannedManpower > 0 && Number.isFinite(row.hourlyCost)
      ? row.hourlyCost / row.plannedManpower
      : null;
    const actualDayCot = Number.isFinite(hourlyWage)
      ? Math.round(hourlyWage * row.actualManpower * row.actualHours)
      : null;
    return {
      cumulative,
      actualPcs: row.actualOutput,
      targetPcs: row.day.targetOutput,
      earnedMinutes: row.actualOutput * row.sam,
      availableMinutes: row.actualHours * row.actualManpower * 60,
      actualEfficiency: row.actualHours * row.actualManpower > 0
        ? row.actualOutput * row.sam / (row.actualHours * row.actualManpower * 60) * 100
        : 0,
      targetEfficiency,
      planDayCot,
      actualDayCot,
      planCostPerPc: planDayCot !== null && row.day.targetOutput > 0
        ? Number((planDayCot / row.day.targetOutput).toFixed(2))
        : null,
      actualCostPerPc: actualDayCot !== null && row.actualOutput > 0
        ? Number((actualDayCot / row.actualOutput).toFixed(2))
        : null,
      outputDifference: row.actualOutput - row.day.targetOutput,
      efficiencyDifference: (row.actualHours * row.actualManpower > 0
        ? row.actualOutput * row.sam / (row.actualHours * row.actualManpower * 60) * 100
        : 0) - targetEfficiency
    };
  }

  function visibleRows() {
    return state.rows.filter(row => state.floorId === 'all' || String(row.line.floorId) === state.floorId);
  }

  function renderOptions() {
    const root = getRoot();
    if (!root) return;
    const unitSelect = root.querySelector('[data-dam-unit]');
    const floorSelect = root.querySelector('[data-dam-floor]');
    const currentUnit = state.unitId;
    unitSelect.innerHTML = '<option value="">Select a unit</option>' + state.units.map(unit =>
      `<option value="${escapeHtml(unit.id)}"${String(unit.id) === currentUnit ? ' selected' : ''}>${escapeHtml(unit.unit_name || 'Manufacturing unit')}</option>`
    ).join('');
    const currentFloor = state.floorId;
    floorSelect.innerHTML = '<option value="all">All floors</option>' + state.floors.map(floor =>
      `<option value="${escapeHtml(floor.id)}"${String(floor.id) === currentFloor ? ' selected' : ''}>${escapeHtml(floor.name || 'Floor')}</option>`
    ).join('');
    const fromInput = root.querySelector('[data-dam-from]');
    const toInput = root.querySelector('[data-dam-to]');
    if (fromInput) fromInput.value = state.fromDate;
    if (toInput) toInput.value = state.toDate;
    root.querySelector('[data-dam-save]').disabled =
      state.saving || !window.hasPermission?.('production_planning_edit') || !state.rows.length;
  }

  function renderInputRows(rows) {
    const root = getRoot();
    const tbody = root?.querySelector('[data-dam-daily-rows]');
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="10" class="dam-empty">${state.unitId
        ? `No approved line booking is scheduled for this unit between ${formatDate(state.fromDate)} and ${formatDate(state.toDate)}.`
        : 'Select one manufacturing unit to load daily actual entry.'}</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map(row => {
      const metrics = metricsFor(row);
      const label = `Line ${String(row.line.lineNumber).padStart(2, '0')}`;
      const styleLabel = [row.style, row.color].filter(Boolean).join(' · ');
      const efficiencyClass = metrics.actualEfficiency >= metrics.targetEfficiency ? 'dam-positive' : 'dam-negative';
      return `<tr>
        <td><strong>${escapeHtml(label)}</strong><small>${escapeHtml(`${formatDate(row.date)} · ${row.line.floorName} · ${row.line.factoryName}`)}</small></td>
        <td><strong>${escapeHtml(styleLabel)}</strong><small>${escapeHtml(row.buyer)} · Plan ${escapeHtml(formatQuantity(row.plannedQuantity))} pcs</small></td>
        <td>${escapeHtml(row.sam.toFixed(2))}m</td>
        <td>${row.plannedHours}h · T/C/H/P ${formatQuantity(row.day.dateRoleCounts.tailors)}/${formatQuantity(row.day.dateRoleCounts.checkers)}/${formatQuantity(row.day.dateRoleCounts.helpers)}/${formatQuantity(row.day.dateRoleCounts.press)} · ${formatQuantity(row.plannedDayManpower)} MP${row.day.manpowerOverridden ? ' · override' : ''}</td>
        <td><strong>${formatQuantity(row.day.targetOutput)} pcs</strong></td>
        <td><select data-dam-field="actual-hours" data-dam-key="${escapeHtml(row.key)}" aria-label="Actual shift hours">${Array.from({ length: 14 }, (_, index) => index + 1).map(hours =>
          `<option value="${hours}"${hours === row.actualHours ? ' selected' : ''}>${hours}h</option>`
        ).join('')}</select></td>
        <td><input type="number" min="0" step="1" value="${row.actualManpower}" data-dam-field="actual-manpower" data-dam-key="${escapeHtml(row.key)}" aria-label="Actual manpower for ${escapeHtml(label)}"></td>
        <td><input type="number" min="0" max="1000000" value="${row.actualOutput}" data-dam-field="actual-output" data-dam-key="${escapeHtml(row.key)}" aria-label="Actual pcs for ${escapeHtml(label)}"></td>
        <td><input type="number" min="0" max="1000000" value="${row.reworkPcs}" data-dam-field="rework" data-dam-key="${escapeHtml(row.key)}" aria-label="Rework pcs for ${escapeHtml(label)}"></td>
        <td><strong class="${efficiencyClass}">${metrics.actualEfficiency.toFixed(1)}%</strong></td>
      </tr>`;
    }).join('');
  }

  function renderHourlyRows(rows) {
    const root = getRoot();
    const selector = root?.querySelector('[data-dam-hourly-line]');
    const tbody = root?.querySelector('[data-dam-hourly-rows]');
    if (!selector || !tbody) return;
    selector.innerHTML = rows.map(row => {
      const label = `${formatDate(row.date)} · Line ${String(row.line.lineNumber).padStart(2, '0')} · ${row.style} ${row.color}`;
      return `<option value="${escapeHtml(row.key)}"${row.key === state.hourlyLineKey ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="14" class="dam-empty">No approved line booking is scheduled for this unit between ${escapeHtml(formatDate(state.fromDate))} and ${escapeHtml(formatDate(state.toDate))}.</td></tr>`;
      return;
    }
    if (!rows.some(row => row.key === state.hourlyLineKey)) state.hourlyLineKey = rows[0].key;
    selector.value = state.hourlyLineKey;
    const row = rows.find(item => item.key === state.hourlyLineKey) || rows[0];
    const targetHours = Math.max(1, Math.min(hourlySlots, row.plannedHours));
    const baseTarget = Math.floor(row.day.targetOutput / targetHours);
    const remainder = row.day.targetOutput - baseTarget * targetHours;
    const cumulative = [];
    row.hourlyOutput.reduce((sum, value, index) => {
      cumulative[index] = sum + number(value);
      return cumulative[index];
    }, 0);
    tbody.innerHTML = `
      <tr class="dam-muted-row"><td><strong>Target / Hr</strong></td>${Array.from({ length: hourlySlots }, (_, index) =>
        `<td>${index < targetHours ? baseTarget + (index < remainder ? 1 : 0) : '—'}</td>`
      ).join('')}<td><strong>${formatQuantity(row.day.targetOutput)} pcs</strong></td></tr>
      <tr><td><strong>Actual Output</strong><small>${row.actualManpower} MP · ${row.actualHours}h active</small></td>${row.hourlyOutput.map((value, index) =>
        `<td><input type="number" min="0" max="1000000" value="${value}" data-dam-field="hourly-output" data-dam-key="${escapeHtml(row.key)}" data-dam-hour="${index}" aria-label="Hour ${index + 1} output"></td>`
      ).join('')}<td><strong>${formatQuantity(row.actualOutput)} pcs</strong></td></tr>
      <tr class="dam-muted-row"><td>Cumulative Pcs</td>${cumulative.map(value => `<td>${formatQuantity(value)}</td>`).join('')}<td><strong>${metricsFor(row).actualEfficiency.toFixed(1)}% Eff</strong></td></tr>`;
  }

  function renderKpis(rows) {
    const root = getRoot();
    if (!root) return;
    const totals = rows.reduce((sum, row) => {
      const metrics = metricsFor(row);
      sum.targetPcs += metrics.targetPcs;
      sum.actualPcs += metrics.actualPcs;
      sum.targetEarned += metrics.targetPcs * row.sam;
      sum.targetAvailable += row.plannedHours * row.plannedDayManpower * 60;
      sum.actualEarned += metrics.earnedMinutes;
      sum.actualAvailable += metrics.availableMinutes;
      if (metrics.planDayCot === null) sum.planCostAvailable = false;
      else sum.planCost += metrics.planDayCot;
      if (metrics.actualDayCot === null) sum.actualCostAvailable = false;
      else sum.actualCost += metrics.actualDayCot;
      return sum;
    }, { targetPcs: 0, actualPcs: 0, targetEarned: 0, targetAvailable: 0, actualEarned: 0, actualAvailable: 0, planCost: 0, actualCost: 0, planCostAvailable: true, actualCostAvailable: true });
    const targetEff = totals.targetAvailable > 0 ? totals.targetEarned / totals.targetAvailable * 100 : 0;
    const actualEff = totals.actualAvailable > 0 ? totals.actualEarned / totals.actualAvailable * 100 : 0;
    const targetCostPc = totals.planCostAvailable && totals.targetPcs > 0 ? totals.planCost / totals.targetPcs : null;
    const actualCostPc = totals.actualCostAvailable && totals.actualPcs > 0 ? totals.actualCost / totals.actualPcs : null;
    const outputDiff = totals.actualPcs - totals.targetPcs;
    const effDiff = actualEff - targetEff;
    const cotDiff = totals.actualCost - totals.planCost;
    const costPcDiff = Number.isFinite(actualCostPc) && Number.isFinite(targetCostPc)
      ? actualCostPc - targetCostPc
      : null;
    root.querySelector('[data-dam-kpi-output]').textContent = `${formatQuantity(totals.actualPcs)} / ${formatQuantity(totals.targetPcs)} pcs`;
    root.querySelector('[data-dam-kpi-output-diff]').textContent = `${outputDiff >= 0 ? '+' : ''}${formatQuantity(outputDiff)} pcs`;
    root.querySelector('[data-dam-kpi-efficiency]').textContent = `${actualEff.toFixed(1)}% / ${targetEff.toFixed(1)}%`;
    root.querySelector('[data-dam-kpi-efficiency-diff]').textContent = `${effDiff >= 0 ? '+' : ''}${effDiff.toFixed(1)}%`;
    root.querySelector('[data-dam-kpi-cot]').textContent = `${formatMoney(totals.actualCostAvailable ? totals.actualCost : null)} / ${formatMoney(totals.planCostAvailable ? totals.planCost : null)}`;
    root.querySelector('[data-dam-kpi-cot-diff]').textContent = totals.actualCostAvailable && totals.planCostAvailable
      ? `${cotDiff <= 0 ? 'Saved ' : 'Over '} ${formatMoney(Math.abs(cotDiff))}`
      : 'Cost data unavailable';
    root.querySelector('[data-dam-kpi-cost-pc]').textContent = `${formatMoney(actualCostPc)} / ${formatMoney(targetCostPc)}`;
    root.querySelector('[data-dam-kpi-cost-pc-diff]').textContent = Number.isFinite(costPcDiff)
      ? `${costPcDiff >= 0 ? '+' : ''}${formatMoney(costPcDiff)}/pc`
      : 'Cost data unavailable';
    root.querySelectorAll('[data-dam-kpi-output-diff], [data-dam-kpi-efficiency-diff], [data-dam-kpi-cot-diff], [data-dam-kpi-cost-pc-diff]').forEach((element, index) => {
      const difference = [outputDiff, effDiff, cotDiff, costPcDiff][index];
      element.classList.toggle('is-positive', Number.isFinite(difference) && (difference <= 0 || index < 2 && difference >= 0));
      element.classList.toggle('is-negative', Number.isFinite(difference) && (difference > 0 && index >= 2 || difference < 0 && index < 2));
    });
  }

  function renderReport(rows) {
    const root = getRoot();
    const tbody = root?.querySelector('[data-dam-report-rows]');
    const tfoot = root?.querySelector('[data-dam-report-total]');
    if (!tbody || !tfoot) return;
    root.querySelector('[data-dam-report-date]').textContent = reportPeriodLabel();
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="19" class="dam-empty">No approved line booking is scheduled for ${escapeHtml(reportPeriodLabel())}.</td></tr>`;
      tfoot.innerHTML = '';
      return;
    }
    const totals = {
      targetPcs: 0, actualPcs: 0, cumulativeActual: 0, cumulativePlan: 0,
      dayEarned: 0, cumEarned: 0, dayAvailable: 0, cumAvailable: 0,
      planCost: 0, actualCost: 0, planCostAvailable: true, actualCostAvailable: true, balance: 0
    };
    tbody.innerHTML = rows.map(row => {
      const metrics = metricsFor(row);
      const cumulative = metrics.cumulative;
      const costPerPcDifference = Number.isFinite(metrics.actualCostPerPc) && Number.isFinite(metrics.planCostPerPc)
        ? metrics.actualCostPerPc - metrics.planCostPerPc
        : null;
      totals.targetPcs += metrics.targetPcs;
      totals.actualPcs += metrics.actualPcs;
      totals.cumulativeActual += cumulative.actualPcs;
      totals.cumulativePlan += cumulative.planPcs;
      totals.dayEarned += metrics.earnedMinutes;
      totals.cumEarned += cumulative.earnedMinutes;
      totals.dayAvailable += metrics.availableMinutes;
      totals.cumAvailable += cumulative.availableMinutes;
      if (metrics.planDayCot === null) totals.planCostAvailable = false;
      else totals.planCost += metrics.planDayCot;
      if (metrics.actualDayCot === null) totals.actualCostAvailable = false;
      else totals.actualCost += metrics.actualDayCot;
      totals.balance += cumulative.balance;
      const diffTone = value => value >= 0 ? 'dam-positive' : 'dam-negative';
      const dateLine = `${formatDate(row.date)} · Line ${String(row.line.lineNumber).padStart(2, '0')}`;
      return `<tr>
        <td><strong>${escapeHtml(dateLine)}</strong><small>${escapeHtml(`${row.line.floorName} · ${row.line.factoryName}`)}</small></td>
        <td><strong>${escapeHtml(`${row.style} · ${row.color} · ${formatQuantity(row.plannedQuantity)} pcs`)}</strong><small>${escapeHtml(`${row.buyer} · ${row.actualManpower} MP · ${row.actualHours}h`)}</small></td>
        <td>${row.sam.toFixed(2)}</td>
        <td><strong>${formatQuantity(metrics.actualPcs)}</strong><small>Target ${formatQuantity(metrics.targetPcs)}</small></td>
        <td>${formatQuantity(cumulative.actualPcs)}<small>Target ${formatQuantity(cumulative.planPcs)}</small></td>
        <td class="${diffTone(metrics.outputDifference)}"><strong>${formatQuantity(metrics.actualPcs)}</strong><small>${metrics.outputDifference >= 0 ? '+' : ''}${formatQuantity(metrics.outputDifference)}</small></td>
        <td>${formatQuantity(cumulative.actualPcs)}</td>
        <td>${formatQuantity(metrics.earnedMinutes)}</td><td>${formatQuantity(cumulative.earnedMinutes)}</td>
        <td>${formatQuantity(metrics.availableMinutes)}</td><td>${formatQuantity(cumulative.availableMinutes)}</td>
        <td><strong>${metrics.actualEfficiency.toFixed(1)}%</strong><small>Plan ${metrics.targetEfficiency.toFixed(1)}%</small></td>
        <td>${cumulative.efficiency.toFixed(1)}%</td><td>${cumulative.averageSmv.toFixed(2)}</td>
        <td>${formatMoney(metrics.planDayCot)}</td><td><strong>${formatMoney(metrics.actualDayCot)}</strong></td>
        <td>${formatMoney(metrics.planCostPerPc)}</td>
        <td><strong>${formatMoney(metrics.actualCostPerPc)}</strong><small class="${costPerPcDifference === null ? '' : diffTone(costPerPcDifference)}">${formatMoney(costPerPcDifference)}</small></td>
        <td>${formatQuantity(cumulative.balance)}</td>
      </tr>`;
    }).join('');
    const dayEff = totals.dayAvailable > 0 ? totals.dayEarned / totals.dayAvailable * 100 : 0;
    const cumulativeEff = totals.cumAvailable > 0 ? totals.cumEarned / totals.cumAvailable * 100 : 0;
    const avgSmv = totals.cumulativeActual > 0 ? totals.cumEarned / totals.cumulativeActual : 0;
    const planCostPc = totals.planCostAvailable && totals.targetPcs > 0 ? totals.planCost / totals.targetPcs : null;
    const actualCostPc = totals.actualCostAvailable && totals.actualPcs > 0 ? totals.actualCost / totals.actualPcs : null;
    tfoot.innerHTML = `<tr>
      <td colspan="3">Total · ${rows.length} line${rows.length === 1 ? '' : 's'}</td>
      <td>${formatQuantity(totals.actualPcs)}<small>Target ${formatQuantity(totals.targetPcs)}</small></td>
      <td>${formatQuantity(totals.cumulativeActual)}</td>
      <td>${formatQuantity(totals.actualPcs - totals.targetPcs)}</td><td>${formatQuantity(totals.cumulativeActual)}</td>
      <td>${formatQuantity(totals.dayEarned)}</td><td>${formatQuantity(totals.cumEarned)}</td>
      <td>${formatQuantity(totals.dayAvailable)}</td><td>${formatQuantity(totals.cumAvailable)}</td>
      <td>${dayEff.toFixed(1)}%</td><td>${cumulativeEff.toFixed(1)}%</td><td>${avgSmv.toFixed(2)}</td>
      <td>${formatMoney(totals.planCostAvailable ? totals.planCost : null)}</td><td>${formatMoney(totals.actualCostAvailable ? totals.actualCost : null)}</td>
      <td>${formatMoney(planCostPc)}</td><td>${formatMoney(actualCostPc)}</td><td>${formatQuantity(totals.balance)}</td>
    </tr>`;
  }

  function setGuidelineOpen(open) {
    state.guidelineOpen = open === true;
    const root = getRoot();
    const body = root?.querySelector('[data-dam-sop-body]');
    const toggle = root?.querySelector('[data-dam-sop-toggle]');
    if (body) body.hidden = !state.guidelineOpen;
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(state.guidelineOpen));
      toggle.textContent = state.guidelineOpen ? 'Hide guideline' : 'Show guideline';
    }
  }

  function render() {
    const rows = visibleRows();
    renderOptions();
    renderInputRows(rows);
    renderHourlyRows(rows);
    renderKpis(rows);
    renderReport(rows);
    const root = getRoot();
    if (root) {
      root.querySelector('[data-dam-entry]').hidden = state.view === 'report';
      root.querySelector('[data-dam-save]').hidden = state.view === 'report';
      root.querySelector('[data-dam-daily-wrap]').hidden = state.mode === 'hourly';
      root.querySelector('[data-dam-hourly-wrap]').hidden = state.mode !== 'hourly';
      root.querySelector('[data-dam-mode-help]').textContent = state.mode === 'daily'
        ? 'Enter daily output, actual hours, and actual manpower per line.'
        : 'Enter actual pcs for each hour; hourly and daily totals remain synchronized.';
      root.querySelectorAll('[data-dam-mode]').forEach(button => {
        button.classList.toggle('is-active', button.dataset.damMode === state.mode);
      });
      root.querySelectorAll('[data-dam-view]').forEach(button => {
        button.classList.toggle('dam-button--primary', button.dataset.damView === state.view);
        button.classList.toggle('dam-button--secondary', button.dataset.damView !== state.view);
      });
      setGuidelineOpen(state.guidelineOpen);
    }
  }

  async function loadData() {
    if (state.loading) return;
    const root = getRoot();
    if (!root) return;
    state.loading = true;
    warn('');
    try {
      if (!window.dailyProductionActualsApi ||
          typeof window.dailyProductionActualsApi.resolveActualManpower !== 'function') {
        throw new Error('Daily actuals data service is unavailable. Refresh the application and retry.');
      }
      state.units = await window.dailyProductionActualsApi.listUnits();
      const unitSelect = root.querySelector('[data-dam-unit]');
      const currentUnitId = window.tenantContext?.getSelectedUnitIdOrNull?.() || '';
      state.unitId = String(currentUnitId);
      if (!state.fromDate || !state.toDate) {
        state.fromDate = state.toDate = todayISO();
      }
      if (state.fromDate > state.toDate) {
        throw new Error('Start date cannot be after end date.');
      }
      state.date = state.toDate;
      renderOptions();
      if (!state.unitId) {
        state.rows = [];
        state.actuals = [];
        render();
        warn('Select one manufacturing unit using the Unit selector before loading or saving daily actuals.');
        return;
      }
      if (!state.units.some(unit => String(unit.id) === state.unitId)) {
        throw new Error('The selected manufacturing unit is not available in your company master data. Select a configured unit and retry.');
      }
      if (!window.LinePlan?.load || !window.ProductionPlanVsAllocation?.getPlannerContext) {
        throw new Error('Line Plan data is unavailable. Refresh the application and try again.');
      }
      await window.LinePlan.load({ resetUnitFilter: true });
      const context = window.ProductionPlanVsAllocation.getPlannerContext();
      if (!context?.data) throw new Error('Approved Line Plan data could not be loaded for the selected unit.');
      state.floors = (context.data.units || [])
        .filter(floor => floor.is_active !== false &&
          String(floor.factory_capacity_master_id || floor.factory_id || '') === state.unitId)
        .map(floor => ({ id: String(floor.id || floor.unit_id || ''), name: String(floor.name || '') }))
        .filter(floor => floor.id);
      if (state.floorId !== 'all' && !state.floors.some(floor => floor.id === state.floorId)) {
        state.floorId = 'all';
      }
      state.actuals = [];
      state.rows = makeLineRows(context);
      const allocationIds = [...new Set(state.rows.map(row => String(row.booking.row.id)))];
      state.actuals = await window.dailyProductionActualsApi.listThroughDate(allocationIds, state.toDate);
      state.rows = makeLineRows(context);
      render();
      const outlierCount = state.rows.filter(row => row.actualManpowerWasOutlier).length;
      if (!state.floors.length) {
        warn('No configured factory floors are available for this manufacturing unit. Check Factory Capacity Master.');
      } else if (!state.rows.length) {
        warn(`No approved line booking is scheduled for this unit between ${formatDate(state.fromDate)} and ${formatDate(state.toDate)}.`);
      } else if (outlierCount) {
        warn(`${outlierCount} saved Actual MP value(s) exceeded 10× planned manpower. The form now uses planned MP; review and save to replace the stale value.`);
      }
      unitSelect.value = state.unitId;
    } catch (error) {
      state.rows = [];
      state.actuals = [];
      render();
      warn(error instanceof Error ? error.message : 'Daily actuals could not be loaded.');
    } finally {
      state.loading = false;
    }
  }

  function distributeOutput(row, output) {
    const hours = Math.max(1, Math.min(hourlySlots, row.actualHours));
    const base = Math.floor(output / hours);
    const remainder = output - base * hours;
    row.hourlyOutput = Array.from({ length: hourlySlots }, (_, index) =>
      index < hours ? base + (index < remainder ? 1 : 0) : 0
    );
    row.actualOutput = output;
  }

  function updateField(target) {
    const row = state.rows.find(item => item.key === target.dataset.damKey);
    if (!row) return;
    const value = Math.max(0, Math.round(number(target.value)));
    if (target.dataset.damField === 'actual-hours') {
      row.actualHours = Math.max(1, Math.min(14, value));
    } else if (target.dataset.damField === 'actual-manpower') {
      row.actualManpower = value;
    } else if (target.dataset.damField === 'actual-output') {
      distributeOutput(row, value);
    } else if (target.dataset.damField === 'rework') {
      row.reworkPcs = value;
    } else if (target.dataset.damField === 'hourly-output') {
      const hour = Number(target.dataset.damHour);
      if (!Number.isInteger(hour) || hour < 0 || hour >= hourlySlots) return;
      row.hourlyOutput[hour] = value;
      row.actualOutput = row.hourlyOutput.reduce((sum, pcs) => sum + pcs, 0);
    }
    render();
  }

  async function saveActuals() {
    if (!window.hasPermission?.('production_planning_edit')) {
      warn('You do not have permission to save daily production actuals.');
      return;
    }
    const rows = visibleRows();
    if (!rows.length) {
      warn('There are no line actuals to save for this date and floor.');
      return;
    }
    const root = getRoot();
    const saveButton = root?.querySelector('[data-dam-save]');
    let savedCount = 0;
    state.saving = true;
    renderOptions();
    try {
      const rowsByDate = new Map();
      rows.forEach(row => {
        if (!rowsByDate.has(row.date)) rowsByDate.set(row.date, []);
        rowsByDate.get(row.date).push(row);
      });
      for (const [date, dateRows] of rowsByDate) {
        savedCount += await window.dailyProductionActualsApi.saveForDate(dateRows.map(row => ({
          factoryAllocationId: row.booking.row.id,
          floorId: row.line.floorId,
          lineNumber: row.line.lineNumber,
          actualHours: row.actualHours,
          actualManpower: row.actualManpower,
          actualOutput: row.actualOutput,
          reworkPcs: row.reworkPcs,
          hourlyOutput: row.hourlyOutput
        })), date);
      }
      state.actuals = await window.dailyProductionActualsApi.listThroughDate(
        [...new Set(rows.map(row => String(row.booking.row.id)))],
        state.toDate
      );
      render();
      window.showAppNotification?.(`Saved actuals for ${savedCount} line record(s).`, 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Daily actuals could not be saved.';
      warn(savedCount
        ? `Partially saved ${savedCount} line record(s) before the error: ${message} Review the selected date range.`
        : message);
    } finally {
      state.saving = false;
      if (saveButton?.isConnected) saveButton.disabled = !window.hasPermission?.('production_planning_edit');
      render();
    }
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[\t\r\n ]*[=+\-@]/.test(text)) {
      text = `'${text}`;
    }
    return `"${text.replace(/"/g, '""')}"`;
  }

  const reportExportHeaders = [
    'Date · Line · Floor · Unit', 'Style · Color · Qty · Buyer · Manpower · Hours', 'SAM',
    'Actual Day Pcs', 'Target Day Pcs', 'Cumulative Actual Pcs', 'Cumulative Target Pcs',
    'Output Variance Pcs', 'Earned Minutes · Day', 'Earned Minutes · Cumulative',
    'Available Minutes · Day', 'Available Minutes · Cumulative', 'Actual Efficiency %',
    'Target Efficiency %', 'Cumulative Efficiency %', 'Average SMV', 'Plan Day COT Rs',
    'Actual Day COT Rs', 'Plan Cost / Pc Rs', 'Actual Cost / Pc Rs', 'Cost / Pc Variance Rs',
    'Pending Plan Balance Pcs'
  ];

  function reportExportRows(rows) {
    const totals = {
      targetPcs: 0, actualPcs: 0, cumulativeActual: 0, cumulativePlan: 0,
      dayEarned: 0, cumulativeEarned: 0, dayAvailable: 0, cumulativeAvailable: 0,
      planCost: 0, actualCost: 0, planCostAvailable: true, actualCostAvailable: true,
      pending: 0
    };
    const body = rows.map(row => {
      const metrics = metricsFor(row);
      const cumulative = metrics.cumulative;
      totals.targetPcs += metrics.targetPcs;
      totals.actualPcs += metrics.actualPcs;
      totals.cumulativeActual += cumulative.actualPcs;
      totals.cumulativePlan += cumulative.planPcs;
      totals.dayEarned += metrics.earnedMinutes;
      totals.cumulativeEarned += cumulative.earnedMinutes;
      totals.dayAvailable += metrics.availableMinutes;
      totals.cumulativeAvailable += cumulative.availableMinutes;
      totals.pending += cumulative.balance;
      if (metrics.planDayCot === null) totals.planCostAvailable = false;
      else totals.planCost += metrics.planDayCot;
      if (metrics.actualDayCot === null) totals.actualCostAvailable = false;
      else totals.actualCost += metrics.actualDayCot;
      return [
        `${formatDate(row.date)} · Line ${String(row.line.lineNumber).padStart(2, '0')} · ${row.line.floorName} · ${row.line.factoryName}`,
        `${row.style} · ${row.color} · ${formatQuantity(row.plannedQuantity)} pcs · ${row.buyer} · ${row.actualManpower} MP · ${row.actualHours}h`,
        row.sam, metrics.actualPcs, metrics.targetPcs, cumulative.actualPcs, cumulative.planPcs,
        metrics.outputDifference, metrics.earnedMinutes, cumulative.earnedMinutes,
        metrics.availableMinutes, cumulative.availableMinutes, metrics.actualEfficiency,
        metrics.targetEfficiency, cumulative.efficiency, cumulative.averageSmv,
        metrics.planDayCot, metrics.actualDayCot, metrics.planCostPerPc, metrics.actualCostPerPc,
        Number.isFinite(metrics.actualCostPerPc) && Number.isFinite(metrics.planCostPerPc)
          ? metrics.actualCostPerPc - metrics.planCostPerPc
          : null,
        cumulative.balance
      ];
    });
    const actualEfficiency = totals.dayAvailable > 0 ? totals.dayEarned / totals.dayAvailable * 100 : 0;
    const targetAvailable = rows.reduce((sum, row) => sum + row.plannedHours * row.plannedManpower * 60, 0);
    const targetEarned = rows.reduce((sum, row) => sum + row.day.targetOutput * row.sam, 0);
    const targetEfficiency = targetAvailable > 0 ? targetEarned / targetAvailable * 100 : 0;
    const cumulativeEfficiency = totals.cumulativeAvailable > 0
      ? totals.cumulativeEarned / totals.cumulativeAvailable * 100
      : 0;
    const avgSmv = totals.cumulativeActual > 0 ? totals.cumulativeEarned / totals.cumulativeActual : 0;
    const planCostPerPc = totals.planCostAvailable && totals.targetPcs > 0
      ? totals.planCost / totals.targetPcs
      : null;
    const actualCostPerPc = totals.actualCostAvailable && totals.actualPcs > 0
      ? totals.actualCost / totals.actualPcs
      : null;
    const total = [
      `TOTAL · ${rows.length} line${rows.length === 1 ? '' : 's'}`,
      `${formatQuantity(totals.actualPcs)} actual / ${formatQuantity(totals.targetPcs)} target pcs`,
      null, totals.actualPcs, totals.targetPcs, totals.cumulativeActual, totals.cumulativePlan,
      totals.actualPcs - totals.targetPcs, totals.dayEarned, totals.cumulativeEarned,
      totals.dayAvailable, totals.cumulativeAvailable, actualEfficiency, targetEfficiency,
      cumulativeEfficiency, avgSmv,
      totals.planCostAvailable ? totals.planCost : null,
      totals.actualCostAvailable ? totals.actualCost : null,
      planCostPerPc, actualCostPerPc,
      Number.isFinite(actualCostPerPc) && Number.isFinite(planCostPerPc)
        ? actualCostPerPc - planCostPerPc
        : null,
      totals.pending
    ];
    return {
      body,
      total,
      totals: {
        ...totals, actualEfficiency, targetEfficiency, cumulativeEfficiency,
        avgSmv, planCostPerPc, actualCostPerPc
      }
    };
  }

  function exportScope() {
    const root = getRoot();
    return {
      unit: root?.querySelector('[data-dam-unit]')?.selectedOptions?.[0]?.textContent?.trim() || 'Selected unit',
      floor: root?.querySelector('[data-dam-floor]')?.selectedOptions?.[0]?.textContent?.trim() || 'All floors',
      generated: new Date()
    };
  }

  function exportFilename(extension, scope) {
    const safePart = value => String(value || '')
      .replace(/[^a-z0-9_-]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'Unit';
    return `Daily_Production_MIS_${safePart(scope.unit)}_${state.fromDate}_${state.toDate}.${extension}`;
  }

  function exportCsv() {
    const rows = visibleRows();
    if (!rows.length) {
      warn('There are no MIS rows to export for this date and floor.');
      return;
    }
    const scope = exportScope();
    const report = reportExportRows(rows);
    const lines = [
      [csvCell('Daily Production Entry & Target vs Actual MIS')].join(','),
      [csvCell('Report period'), csvCell(reportPeriodLabel()), csvCell('Unit'), csvCell(scope.unit), csvCell('Floor'), csvCell(scope.floor)].join(','),
      [csvCell('Generated'), csvCell(scope.generated.toLocaleString())].join(','),
      '',
      reportExportHeaders.map(csvCell).join(','),
      ...report.body.map(row => row.map(csvCell).join(',')),
      report.total.map(csvCell).join(',')
    ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFilename('csv', scope);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    window.showAppNotification?.('MIS report CSV downloaded.', 'success');
  }

  async function exportExcel() {
    const rows = visibleRows();
    if (!rows.length) {
      warn('There are no MIS rows to export for this date and floor.');
      return;
    }
    const ExcelJS = window.ExcelJS;
    if (!ExcelJS?.Workbook) {
      warn('Excel export is unavailable because the workbook library did not load. Refresh the application and retry.');
      return;
    }
    try {
      const scope = exportScope();
      const report = reportExportRows(rows);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Garment ERP';
      workbook.created = scope.generated;
      workbook.modified = scope.generated;
      workbook.subject = `Daily production report for ${reportPeriodLabel()} · ${scope.unit}`;
      workbook.title = 'Daily Production Entry and Target vs Actual MIS';
      const navy = 'FF111827';
      const borderColor = 'FFE5E7EB';
      const headerStyle = {
        font: { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFFFFFFF' } },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } },
        alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
        border: { bottom: { style: 'thin', color: { argb: borderColor } } }
      };
      const applyGrid = row => row.eachCell({ includeEmpty: true }, cell => {
        cell.border = {
          top: { style: 'thin', color: { argb: borderColor } },
          left: { style: 'thin', color: { argb: borderColor } },
          bottom: { style: 'thin', color: { argb: borderColor } },
          right: { style: 'thin', color: { argb: borderColor } }
        };
      });

      const summarySheet = workbook.addWorksheet('MIS Summary', {
        properties: { defaultRowHeight: 20 },
        views: [{ state: 'frozen', ySplit: 5 }]
      });
      summarySheet.columns = [{ width: 32 }, { width: 22 }, { width: 24 }, { width: 20 }];
      summarySheet.mergeCells('A1:D1');
      summarySheet.getCell('A1').value = 'DAILY PRODUCTION · TARGET VS ACTUAL MIS';
      summarySheet.getCell('A1').font = { name: 'Aptos Display', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
      summarySheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
      summarySheet.getRow(1).height = 32;
      summarySheet.addRow(['Report period', reportPeriodLabel(), 'Manufacturing unit', scope.unit]);
      summarySheet.addRow(['Floor filter', scope.floor, 'Generated', scope.generated.toLocaleString()]);
      summarySheet.addRow([]);
      summarySheet.addRow(['Performance metric', 'Actual', 'Target / Plan', 'Variance']);
      [
        ['Output (pcs)', report.totals.actualPcs, report.totals.targetPcs, report.totals.actualPcs - report.totals.targetPcs],
        ['Efficiency (%)', report.totals.actualEfficiency, report.totals.targetEfficiency, report.totals.actualEfficiency - report.totals.targetEfficiency],
        ['Day COT (Rs)', report.totals.actualCostAvailable ? report.totals.actualCost : null,
          report.totals.planCostAvailable ? report.totals.planCost : null,
          report.totals.actualCostAvailable && report.totals.planCostAvailable
            ? report.totals.actualCost - report.totals.planCost
            : null],
        ['Cost per piece (Rs)', report.totals.actualCostPerPc, report.totals.planCostPerPc,
          Number.isFinite(report.totals.actualCostPerPc) && Number.isFinite(report.totals.planCostPerPc)
            ? report.totals.actualCostPerPc - report.totals.planCostPerPc
            : null],
        ['Pending plan balance (pcs)', report.totals.pending],
        ['Lines included', rows.length]
      ].forEach(values => summarySheet.addRow(values));
      summarySheet.getRow(5).eachCell({ includeEmpty: true }, cell => { cell.style = headerStyle; });
      summarySheet.getRow(5).height = 28;
      for (let rowIndex = 2; rowIndex <= summarySheet.rowCount; rowIndex += 1) {
        const row = summarySheet.getRow(rowIndex);
        applyGrid(row);
        if (rowIndex > 5) row.getCell(1).font = { bold: true, color: { argb: navy } };
      }
      [6, 11].forEach(rowIndex => [2, 3, 4].forEach(column => {
        summarySheet.getRow(rowIndex).getCell(column).numFmt = '#,##0;[Red](#,##0);-';
      }));
      [7].forEach(rowIndex => [2, 3, 4].forEach(column => {
        summarySheet.getRow(rowIndex).getCell(column).numFmt = '0.0"%"';
      }));
      [8, 9].forEach(rowIndex => [2, 3, 4].forEach(column => {
        summarySheet.getRow(rowIndex).getCell(column).numFmt = '#,##0.00;[Red](#,##0.00);-';
      }));

      const detailsSheet = workbook.addWorksheet('Daily Line MIS', {
        properties: { defaultRowHeight: 22 },
        views: [{ state: 'frozen', ySplit: 5 }]
      });
      const widths = [38, 48, 10, 15, 15, 17, 17, 17, 17, 22, 17, 23, 16, 16, 19, 13, 18, 18, 18, 19, 20, 22];
      widths.forEach((width, index) => { detailsSheet.getColumn(index + 1).width = width; });
      detailsSheet.mergeCells(1, 1, 1, reportExportHeaders.length);
      detailsSheet.getCell(1, 1).value = 'DAILY PRODUCTION MIS · LINE DETAILS';
      detailsSheet.getCell(1, 1).font = { name: 'Aptos Display', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
      detailsSheet.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
      detailsSheet.getRow(1).height = 30;
      detailsSheet.addRow(['Report period', reportPeriodLabel(), 'Unit', scope.unit, 'Floor', scope.floor]);
      detailsSheet.addRow(['Generated', scope.generated.toLocaleString(), 'Lines included', rows.length]);
      detailsSheet.addRow([]);
      const headerRow = detailsSheet.addRow(reportExportHeaders);
      headerRow.eachCell({ includeEmpty: true }, cell => { cell.style = headerStyle; });
      headerRow.height = 36;
      report.body.forEach((values, index) => {
        const row = detailsSheet.addRow(values);
        row.height = 32;
        if (index % 2 === 1) row.eachCell({ includeEmpty: true }, cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
        });
        row.eachCell({ includeEmpty: true }, cell => {
          cell.alignment = { vertical: 'middle', wrapText: true, horizontal: typeof cell.value === 'number' ? 'right' : 'left' };
        });
        applyGrid(row);
      });
      const totalRow = detailsSheet.addRow(report.total);
      totalRow.eachCell({ includeEmpty: true }, cell => {
        cell.font = { bold: true, color: { argb: navy } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } };
      });
      totalRow.height = 28;
      applyGrid(totalRow);
      for (let rowIndex = 6; rowIndex <= detailsSheet.rowCount; rowIndex += 1) {
        const row = detailsSheet.getRow(rowIndex);
        [3, 16, 17, 18, 19, 20, 21].forEach(column => {
          row.getCell(column).numFmt = '#,##0.00;[Red](#,##0.00);-';
        });
        [13, 14, 15].forEach(column => { row.getCell(column).numFmt = '0.0"%"'; });
      }
      detailsSheet.autoFilter = {
        from: { row: 5, column: 1 },
        to: { row: Math.max(5, 5 + report.body.length), column: reportExportHeaders.length }
      };
      detailsSheet.pageSetup = {
        orientation: 'landscape',
        paperSize: 8,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        printTitlesRow: '1:5'
      };
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFilename('xlsx', scope);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      warn('');
      window.showAppNotification?.('Professional MIS Excel workbook downloaded.', 'success');
    } catch (error) {
      warn(`Excel report could not be exported: ${error instanceof Error ? error.message : 'Please try again.'}`);
    }
  }

  function exportPdf() {
    const rows = visibleRows();
    if (!rows.length) {
      warn('There are no MIS rows to export for this date and floor.');
      return;
    }
    const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
    if (!JsPDF) {
      warn('PDF export is unavailable because the PDF library did not load. Refresh the application and retry.');
      return;
    }
    try {
      const report = reportExportRows(rows);
      const scope = exportScope();
      const doc = new JsPDF({ orientation: 'landscape', unit: 'pt', format: 'a3', compress: true });
      if (typeof doc.autoTable !== 'function') {
        warn('PDF export is unavailable because the table plugin did not load. Refresh the application and retry.');
        return;
      }
      const formatRows = values => values.map((value, index) => {
        if (value === null || value === undefined) return '—';
        if (typeof value !== 'number') return String(value);
        const decimalColumns = [2, 12, 13, 14, 15, 16, 17, 18, 19, 20];
        return value.toLocaleString('en-IN', decimalColumns.includes(index)
          ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
          : { maximumFractionDigits: 0 });
      });
      const summaryLine = `Output ${formatQuantity(report.totals.actualPcs)} / ${formatQuantity(report.totals.targetPcs)} pcs  ·  Efficiency ${report.totals.actualEfficiency.toFixed(1)}% / ${report.totals.targetEfficiency.toFixed(1)}%  ·  COT ${formatMoney(report.totals.actualCostAvailable ? report.totals.actualCost : null)} / ${formatMoney(report.totals.planCostAvailable ? report.totals.planCost : null)}  ·  COT/pc ${formatMoney(report.totals.actualCostPerPc)} / ${formatMoney(report.totals.planCostPerPc)}`;
      doc.autoTable({
        head: [reportExportHeaders],
        body: report.body.map(formatRows),
        foot: [formatRows(report.total)],
        showFoot: 'lastPage',
        theme: 'grid',
        margin: { top: 80, bottom: 30, left: 24, right: 24 },
        styles: { font: 'helvetica', fontSize: 5.4, cellPadding: 2.2, overflow: 'linebreak', textColor: [31, 41, 55] },
        headStyles: { fillColor: [17, 24, 39], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 5.2 },
        footStyles: { fillColor: [243, 244, 246], textColor: [17, 24, 39], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [249, 250, 251] },
        columnStyles: { 0: { cellWidth: 105 }, 1: { cellWidth: 125 } },
        didDrawPage: data => {
          const pageWidth = doc.internal.pageSize.getWidth();
          const pageHeight = doc.internal.pageSize.getHeight();
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(12);
          doc.setTextColor(17, 24, 39);
          doc.text('DAILY PRODUCTION · TARGET VS ACTUAL MIS', 24, 27);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(75, 85, 99);
          doc.text(`Period: ${reportPeriodLabel()}   Unit: ${scope.unit}   Floor: ${scope.floor}   Lines: ${rows.length}`, 24, 42);
          doc.text(`Generated: ${scope.generated.toLocaleString()}`, 24, 53);
          doc.setFont('helvetica', 'bold');
          doc.text(summaryLine, 24, 65);
          doc.setFontSize(7);
          doc.text(`Page ${data.pageNumber}`, pageWidth - 24, pageHeight - 12, { align: 'right' });
        }
      });
      if (state.guidelineOpen) {
        const sopFormulas = [
          ['Output Variance', 'Actual Output - Target Pcs'],
          ['Pending Balance', 'Order Qty - Cumulative Actual'],
          ['Earned Mins', 'Actual Day Pcs × SAM'],
          ['Available Mins', 'Actual MP × Actual Hours × 60'],
          ['Efficiency %', '(Earned Mins ÷ Available Mins) × 100'],
          ['Eff Variance', 'Actual Eff% - Plan Eff%'],
          ['Day COT', 'MP × Hours × Role Wage Rates'],
          ['Savings', 'Plan COT - Actual COT'],
          ['Cost / Pc — Plan', 'Plan COT ÷ Target Pcs'],
          ['Cost / Pc — Actual', 'Actual COT ÷ Actual Day Pcs'],
          ['Cost / Pc — Diff', 'Actual / Pc - Plan / Pc']
        ];
        const sopCautions = [
          'When Actual Output < Target Pcs, Actual / Pc can rise even if Actual COT == Plan COT — check output shortfall first.',
          'Saved Rs. 0.00 means Plan and Actual share the same MP/hours wage basis; unlogged OT is excluded.',
          'Balance tracks the remaining order quantity (Order Qty - Cumulative Actual), not the daily target variance.',
          'Switch from Consolidated Per-Day to Hourly H1-H12 to isolate which specific hour caused a drop.'
        ];
        const sopTableStyles = {
          font: 'helvetica',
          fontSize: 7,
          cellPadding: 4,
          overflow: 'linebreak',
          textColor: [31, 41, 55]
        };
        const sopHeadStyles = { fillColor: [17, 24, 39], textColor: [255, 255, 255], fontStyle: 'bold' };
        const sopMargin = { left: 24, right: 24 };
        const sopPageHeight = doc.internal.pageSize.getHeight();
        let sopStartY = (doc.lastAutoTable?.finalY || 60) + 24;
        if (sopStartY > sopPageHeight - 160) {
          doc.addPage();
          sopStartY = 60;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(17, 24, 39);
        doc.text('SOP CALCULATION GUIDELINE & CAUTION', 24, sopStartY);
        sopStartY += 8;
        doc.autoTable({
          head: [['Metric', 'Formula']],
          body: sopFormulas,
          startY: sopStartY,
          theme: 'grid',
          margin: sopMargin,
          styles: sopTableStyles,
          headStyles: sopHeadStyles,
          alternateRowStyles: { fillColor: [249, 250, 251] }
        });
        sopStartY = (doc.lastAutoTable?.finalY || sopStartY) + 14;
        if (sopStartY > sopPageHeight - 140) {
          doc.addPage();
          sopStartY = 60;
        }
        doc.autoTable({
          head: [['Caution Callouts (SOP Rules)']],
          body: sopCautions.map(text => [text]),
          startY: sopStartY,
          theme: 'grid',
          margin: sopMargin,
          styles: { ...sopTableStyles, fontSize: 6.8 },
          headStyles: sopHeadStyles,
          alternateRowStyles: { fillColor: [249, 250, 251] }
        });
      }
      doc.save(exportFilename('pdf', scope));
      warn('');
      window.showAppNotification?.('Professional MIS PDF downloaded.', 'success');
    } catch (error) {
      warn(`PDF report could not be exported: ${error instanceof Error ? error.message : 'Please try again.'}`);
    }
  }

  function bindEvents(root) {
    if (root.dataset.damBound === 'true') return;
    root.dataset.damBound = 'true';
    root.addEventListener('change', event => {
      const target = event.target;
      if (target.matches('[data-dam-unit]')) {
        const unitId = target.value;
        try {
          if (!unitId) {
            window.tenantContext.setSelectedUnitId(null);
            state.unitId = '';
            state.rows = [];
            state.actuals = [];
            render();
            warn('Select one manufacturing unit using the Unit selector before loading or saving daily actuals.');
            return;
          }
          window.tenantContext.setSelectedUnitId(unitId);
          state.unitId = unitId;
          state.floorId = 'all';
          loadData();
        } catch (error) {
          warn(error instanceof Error ? error.message : 'Could not select the manufacturing unit.');
        }
        return;
      }
      if (target.matches('[data-dam-floor]')) {
        state.floorId = target.value;
        render();
        return;
      }
      if (target.matches('[data-dam-hourly-line]')) {
        state.hourlyLineKey = target.value;
        renderHourlyRows(visibleRows());
        return;
      }
      if (target.matches('[data-dam-field]')) updateField(target);
    });
    root.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target.parentElement;
      const modeButton = target?.closest('[data-dam-mode]');
      if (modeButton) {
        state.mode = modeButton.dataset.damMode;
        render();
        return;
      }
      const viewButton = target?.closest('[data-dam-view]');
      if (viewButton) {
        state.view = viewButton.dataset.damView;
        render();
        return;
      }
      const sopToggle = target?.closest('[data-dam-sop-toggle]');
      if (sopToggle) {
        setGuidelineOpen(!state.guidelineOpen);
        return;
      }
      if (target?.closest('[data-dam-apply-range]')) {
        const fromDate = root.querySelector('[data-dam-from]')?.value || '';
        const toDate = root.querySelector('[data-dam-to]')?.value || '';
        if (!fromDate || !toDate) {
          warn('Choose both a start date and an end date.');
          return;
        }
        if (fromDate > toDate) {
          warn('Start date cannot be after end date.');
          return;
        }
        state.fromDate = fromDate;
        state.toDate = toDate;
        state.date = toDate;
        loadData();
        return;
      }
      if (target?.closest('[data-dam-save]')) {
        saveActuals();
        return;
      }
      if (target?.closest('[data-dam-export]')) {
        exportCsv();
        return;
      }
      if (target?.closest('[data-dam-export-excel]')) {
        exportExcel();
        return;
      }
      if (target?.closest('[data-dam-export-pdf]')) {
        exportPdf();
        return;
      }
      if (target?.closest('[data-dam-fill-target]')) {
        const row = visibleRows().find(item => item.key === state.hourlyLineKey);
        if (row) {
          row.actualHours = Math.max(1, Math.min(14, row.plannedHours));
          distributeOutput(row, row.day.targetOutput);
          render();
        }
        return;
      }
      if (target?.closest('[data-dam-clear-hours]')) {
        const row = visibleRows().find(item => item.key === state.hourlyLineKey);
        if (row) {
          row.hourlyOutput = Array(hourlySlots).fill(0);
          row.actualOutput = 0;
          render();
        }
      }
    });
  }

  async function initialize() {
    const root = getRoot();
    if (!root || state.initialized) return;
    state.fromDate = todayISO();
    state.toDate = todayISO();
    state.date = state.toDate;
    try {
      const response = await fetch('screens/daily-actual-input-mis-report.html', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Could not load Daily Actual Input & MIS screen (${response.status}).`);
      root.innerHTML = await response.text();
      bindEvents(root);
      state.initialized = true;
      await loadData();
    } catch (error) {
      warn(error instanceof Error ? error.message : 'Daily Actual Input & MIS screen could not be initialized.');
    }
  }

  async function load() {
    if (!state.initialized) return initialize();
    return loadData();
  }

  function addNavigationItem() {
    const catalog = window.permissionScreenCatalog || [];
    if (!catalog.some(screen => screen.id === sectionId)) {
      catalog.push({
        id: sectionId,
        name: 'Daily Actual Input & MIS',
        group: 'Main screens',
        permission: 'production_planning',
        actions: ['view', 'edit']
      });
      window.permissionScreenCatalog = catalog;
    }
    const navList = document.querySelector('.nav-items');
    if (!navList || navList.querySelector(`[data-section="${sectionId}"]`)) return;
    const item = document.createElement('li');
    item.className = 'nav-item';
    item.dataset.section = sectionId;
    item.innerHTML = '<i class="fas fa-chart-line" aria-hidden="true"></i><span>Daily Actual Input &amp; MIS</span>';
    const reference = navList.querySelector('[data-section="line-plan"]') ||
      navList.querySelector('[data-section="production-plan-vs-allocation"]') ||
      navList.querySelector('[data-section="ta-tracking"]');
    if (reference?.nextSibling) navList.insertBefore(item, reference.nextSibling);
    else if (reference) reference.after(item);
    else navList.append(item);
  }

  window.DailyActualInputMIS = { load };
  addNavigationItem();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addNavigationItem, { once: true });
  }
})();
