(function() {
  const state = {
    styleOrder: null,
    allocations: [],
    allocation: null,
    manpower: null,
    schedule: [],
    outputChart: null,
    cppChart: null,
    loadSequence: 0,
    manpowerSequence: 0
  };

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

  const formatNumber = value => Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2
  });

  const formatCurrency = value => Number.isFinite(value)
    ? `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—';

  const formatDate = date => date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  function formatDateValue(value) {
    if (!value) return '—';
    const parsed = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? '—' : formatDate(parsed);
  }

  function getPcdVarianceDays(allocation) {
    const orderPcd = String(allocation.estdPcd || state.styleOrder?.est_pcd_date || '').slice(0, 10);
    const plannedPcd = String(allocation.plannedPcd || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(orderPcd) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(plannedPcd)) return null;
    const [orderYear, orderMonth, orderDay] = orderPcd.split('-').map(Number);
    const [plannedYear, plannedMonth, plannedDay] = plannedPcd.split('-').map(Number);
    return Math.round((
      Date.UTC(plannedYear, plannedMonth - 1, plannedDay) -
      Date.UTC(orderYear, orderMonth - 1, orderDay)
    ) / 86400000);
  }

  function renderAllocationSchedule() {
    const body = getSetting('styleProductionAllocationSchedule');
    if (!body) return;
    body.innerHTML = state.allocations.map(allocation => {
      const variance = getPcdVarianceDays(allocation);
      const varianceLabel = variance === null
        ? '—'
        : variance > 0
          ? `+${variance} days (Late)`
          : variance < 0
            ? `${variance} days (Early)`
            : '0 days (On time)';
      return `<tr>
        <td>${escapeHtml(allocation.color || '—')}</td>
        <td>${formatNumber(Number(allocation.allocQty) || 0)}</td>
        <td>${formatNumber(Number(allocation.linesRequired) || 0)}</td>
        <td>${formatNumber(Number(allocation.dailyOutput) || 0)}</td>
        <td>${escapeHtml(formatDateValue(allocation.startDate))}</td>
        <td>${escapeHtml(formatDateValue(allocation.endDate))}</td>
        <td>${escapeHtml(formatDateValue(allocation.estdPcd || state.styleOrder?.est_pcd_date))}</td>
        <td>${escapeHtml(formatDateValue(allocation.plannedPcd))}</td>
        <td>${escapeHtml(varianceLabel)}</td>
      </tr>`;
    }).join('');
  }

  const notification = (message, type = 'error') => {
    if (typeof window.showAppNotification === 'function') {
      window.showAppNotification(message, type);
    }
  };

  function addWorkingDays(date, days, includeSundays) {
    const result = new Date(date);
    let remaining = Math.abs(days);
    const direction = days < 0 ? -1 : 1;
    while (remaining > 0) {
      result.setDate(result.getDate() + direction);
      if (includeSundays || result.getDay() !== 0) remaining--;
    }
    return result;
  }

  function getSetting(id) {
    return document.getElementById(id);
  }

  function disposeCharts() {
    if (state.outputChart) state.outputChart.destroy();
    if (state.cppChart) state.cppChart.destroy();
    state.outputChart = null;
    state.cppChart = null;
  }

  function renderShell() {
    const allocationOptions = state.allocations.map(allocation => {
      const label = [
        allocation.styleNumber,
        allocation.color,
        allocation.factory,
        allocation.floor,
        `${formatNumber(allocation.allocQty)} pcs`
      ].filter(Boolean).join(' · ');
      return `<option value="${escapeHtml(allocation.id)}">${escapeHtml(label)}</option>`;
    }).join('');

    getSetting('styleProductionDashboard').innerHTML = `
      <div class="style-production-dashboard__header">
        <div>
          <p class="style-production-dashboard__eyebrow">PRODUCTION PLANNING & COSTING</p>
          <h2 id="styleProductionTitle">Style production overview</h2>
          <p class="style-production-dashboard__subheading">Live allocation-based plan, learning curve, labor cost and department WIP.</p>
        </div>
        <div class="style-production-dashboard__actions">
          <button type="button" class="style-production-dashboard__button style-production-dashboard__button--quiet" onclick="exportStyleProductionExcel()">
            <i class="fas fa-file-excel"></i> Export to Excel
          </button>
          <button type="button" class="style-production-dashboard__button style-production-dashboard__button--quiet" onclick="exportStyleProductionPdf()">
            <i class="fas fa-file-pdf"></i> Export to PDF
          </button>
          <button type="button" class="style-production-dashboard__button style-production-dashboard__button--primary" onclick="saveStyleProductionPlan()">
            <i class="fas fa-save"></i> Open full plan to save
          </button>
        </div>
      </div>
      <div class="style-production-dashboard__controls">
        <label>
          <span>Color / factory allocation</span>
          <select id="styleProductionAllocation" onchange="selectStyleProductionAllocation(this.value)">${allocationOptions}</select>
        </label>
        <label>
          <span>Peak efficiency (%)</span>
          <input id="styleProductionPeakEff" type="number" min="1" max="100" value="60" onchange="recalculateStyleProductionPlan()">
        </label>
        <label>
          <span>Days to peak</span>
          <input id="styleProductionDaysToPeak" type="number" min="1" value="4" onchange="recalculateStyleProductionPlan()">
        </label>
        <label>
          <span>Cutting lead (working days)</span>
          <input id="styleProductionCutWip" type="number" min="0" value="3" onchange="recalculateStyleProductionPlan()">
        </label>
        <label>
          <span>Finishing delay (working days)</span>
          <input id="styleProductionFinWip" type="number" min="0" value="3" onchange="recalculateStyleProductionPlan()">
        </label>
        <label class="style-production-dashboard__sunday">
          <input id="styleProductionSundays" type="checkbox" checked onchange="recalculateStyleProductionPlan()">
          <span>Include Sundays</span>
        </label>
      </div>
      <article class="style-production-dashboard__panel style-production-dashboard__allocation-panel">
        <div class="style-production-dashboard__panel-heading">
          <div><h3>Factory allocation &amp; PCD variance</h3><p>Variance is Factory Planned PCD minus the order Estd PCD: positive is late, negative is early.</p></div>
        </div>
        <div class="style-production-dashboard__table-wrap">
          <table class="style-production-dashboard__table style-production-dashboard__allocation-table">
            <thead><tr>
              <th>Color</th><th>Alloc Qty</th><th>Lines Required</th><th>Daily Output</th>
              <th>Start Date</th><th>End Date</th><th>Order Estd PCD</th><th>Factory Planned PCD</th><th>Variance (days)</th>
            </tr></thead>
            <tbody id="styleProductionAllocationSchedule"></tbody>
          </table>
        </div>
      </article>
      <div id="styleProductionStatus" class="style-production-dashboard__status" role="status">Loading manpower and allocation details…</div>
      <div class="style-production-dashboard__metadata" id="styleProductionMetadata"></div>
      <div class="style-production-dashboard__kpis" id="styleProductionKpis"></div>
      <div class="style-production-dashboard__charts">
        <article class="style-production-dashboard__panel">
          <div class="style-production-dashboard__panel-heading">
            <div><h3>Learning curve & daily output</h3><p>Daily sewing quantity and target efficiency</p></div>
          </div>
          <div class="style-production-dashboard__chart"><canvas id="styleProductionOutputChart" aria-label="Daily sewing output and efficiency chart"></canvas></div>
        </article>
        <article class="style-production-dashboard__panel">
          <div class="style-production-dashboard__panel-heading">
            <div><h3>Cost per piece trend</h3><p>Daily labor cost divided by sewing output</p></div>
          </div>
          <div class="style-production-dashboard__chart"><canvas id="styleProductionCppChart" aria-label="Daily cost per piece chart"></canvas></div>
        </article>
      </div>
      <div class="style-production-dashboard__wip" id="styleProductionWip"></div>
      <article class="style-production-dashboard__panel style-production-dashboard__schedule-panel">
        <div class="style-production-dashboard__panel-heading">
          <div><h3>Day-by-day production schedule</h3><p>Schedule is simulated from the selected allocation and saved manpower rates.</p></div>
          <span id="styleProductionScheduleCount" class="style-production-dashboard__pill"></span>
        </div>
        <div class="style-production-dashboard__table-wrap">
          <table class="style-production-dashboard__table">
            <thead><tr>
              <th>Day</th><th>Date</th><th>Hours</th><th>Cut today</th><th>Cutting WIP</th>
              <th>Sewing</th><th>Efficiency</th><th>Color</th><th>Finishing</th><th>Cumulative sewing</th><th>CPP</th>
            </tr></thead>
            <tbody id="styleProductionSchedule"></tbody>
          </table>
        </div>
      </article>
    `;

    getSetting('styleProductionTitle').textContent =
      `${state.styleOrder.style_number || 'Style'} Production Overview`;
    renderAllocationSchedule();
  }

  function getDailyLaborCost(manpower) {
    if (!manpower || !Number.isFinite(Number(manpower.hours)) || Number(manpower.hours) <= 0) {
      return null;
    }
    const roles = [
      ['tailors', 'tailorRate'],
      ['helpers', 'helperRate'],
      ['checkers', 'checkerRate'],
      ['pressmen', 'pressmanRate']
    ];
    let hourlyCost = 0;
    for (const [countKey, rateKey] of roles) {
      const count = Number(manpower[countKey]);
      const rate = manpower[rateKey] === null ? null : Number(manpower[rateKey]);
      if (!Number.isFinite(count) || count < 0 || rate === null || !Number.isFinite(rate) || rate < 0) {
        return null;
      }
      hourlyCost += count * rate;
    }
    return hourlyCost * Number(manpower.hours);
  }

  function calculateSchedule() {
    const allocation = state.allocation;
    const manpower = state.manpower;
    const orderQty = Number(allocation?.allocQty);
    const dailyOutput = Number(allocation?.dailyOutput);
    const peakEfficiency = Number(getSetting('styleProductionPeakEff').value);
    const daysToPeak = Number(getSetting('styleProductionDaysToPeak').value);
    const cuttingWipDays = Number(getSetting('styleProductionCutWip').value);
    const finishingWipDays = Number(getSetting('styleProductionFinWip').value);
    const includeSundays = getSetting('styleProductionSundays').checked;
    const startValue = allocation?.startDate;
    const laborCost = getDailyLaborCost(manpower);

    if (!Number.isInteger(orderQty) || orderQty <= 0 ||
        !Number.isFinite(dailyOutput) || dailyOutput <= 0 ||
        !Number.isFinite(peakEfficiency) || peakEfficiency <= 0 || peakEfficiency > 100 ||
        !Number.isInteger(daysToPeak) || daysToPeak <= 0 ||
        !Number.isInteger(cuttingWipDays) || cuttingWipDays < 0 ||
        !Number.isInteger(finishingWipDays) || finishingWipDays < 0 ||
        !startValue || !laborCost || !Number.isFinite(laborCost)) {
      throw new Error('The selected allocation needs a valid quantity, daily output, start date, and saved Manpower Plan with hourly rates before its costing schedule can be calculated.');
    }

    const [year, month, day] = startValue.split('-').map(Number);
    const sewStart = new Date(year, month - 1, day);
    if (Number.isNaN(sewStart.getTime())) throw new Error('The allocation start date is invalid.');
    const cutStart = addWorkingDays(sewStart, -cuttingWipDays, includeSundays);
    const outputs = [];
    const schedule = [];
    let cumulativeCut = 0;
    let cumulativeSew = 0;
    let cumulativeFin = 0;
    let sewingDays = 0;
    let sewingWorkday = 0;
    let sewingEnd = null;
    let finishingEnd = null;

    for (let offset = 0; offset < 10000; offset++) {
      const date = new Date(cutStart);
      date.setDate(cutStart.getDate() + offset);
      const working = includeSundays || date.getDay() !== 0;
      let cutToday = 0;
      let sewToday = 0;
      let finishingToday = 0;
      let efficiency = null;

      if (working) {
        if (cumulativeCut < orderQty) {
          cutToday = Math.min(dailyOutput, orderQty - cumulativeCut);
          cumulativeCut += cutToday;
        }
        if (date >= sewStart) {
          sewingWorkday++;
          if (cumulativeSew < orderQty) {
            sewingDays++;
            const ramp = Math.min(sewingDays / daysToPeak, 1);
            sewToday = Math.min(Math.max(1, Math.round(dailyOutput * ramp)), orderQty - cumulativeSew);
            cumulativeSew += sewToday;
            outputs[sewingWorkday - 1] = sewToday;
            efficiency = peakEfficiency * ramp;
            if (cumulativeSew === orderQty) sewingEnd = new Date(date);
          } else {
            outputs[sewingWorkday - 1] = 0;
          }

          const finishingIndex = sewingWorkday - finishingWipDays - 1;
          if (finishingIndex >= 0) {
            finishingToday = outputs[finishingIndex] || 0;
            cumulativeFin += finishingToday;
            if (cumulativeFin >= orderQty && !finishingEnd) finishingEnd = new Date(date);
          }
        }
      }

      schedule.push({
        date,
        working,
        hours: working ? Number(manpower.hours) : null,
        cutting: cutToday,
        cuttingWip: Math.max(0, cumulativeCut - cumulativeSew),
        sewing: sewToday,
        efficiency,
        finishing: finishingToday,
        cumulativeSewing: cumulativeSew,
        cumulativeFinishing: cumulativeFin,
        cpp: sewToday ? laborCost / sewToday : null
      });
      if (cumulativeFin >= orderQty) break;
    }

    if (cumulativeSew !== orderQty || cumulativeFin !== orderQty || !sewingEnd || !finishingEnd) {
      throw new Error('Could not complete the production schedule. Check the allocation quantity, daily output, and WIP settings.');
    }
    return {
      allocation,
      manpower,
      schedule,
      orderQty,
      dailyOutput,
      laborCost,
      productionDays: sewingDays,
      calendarDays: schedule.length,
      sewingEnd,
      finishingEnd,
      cutStart,
      sewingStart: sewStart,
      totalLaborCost: laborCost * sewingDays,
      peakCuttingWip: Math.max(...schedule.map(row => row.cuttingWip)),
      peakSewingWip: Math.max(...schedule.map(row => row.cumulativeSewing - row.cumulativeFinishing)),
      includeSundays
    };
  }

  function renderMetrics(plan) {
    const styleOrder = state.styleOrder;
    const allocation = plan.allocation;
    const avgCpp = plan.totalLaborCost / plan.orderQty;
    const steadyCpp = plan.laborCost / plan.dailyOutput;
    getSetting('styleProductionMetadata').innerHTML = `
      <div><span>Style & buyer</span><strong>${escapeHtml(styleOrder.style_number || '—')} · ${escapeHtml(styleOrder.customer || styleOrder.buyer_name || '—')}</strong></div>
      <div><span>Component</span><strong>${escapeHtml(styleOrder.product_category || styleOrder.product || '—')}</strong></div>
      <div><span>Total style order</span><strong>${formatNumber(Number(styleOrder.order_quantity) || 0)} pcs</strong></div>
      <div><span>Selected color / allocation</span><strong>${escapeHtml(allocation.color || 'Unspecified')} · ${formatNumber(plan.orderQty)} pcs</strong></div>
      <div><span>Allocated factory</span><strong>${escapeHtml([allocation.factory, allocation.floor].filter(Boolean).join(' · ') || '—')}</strong></div>
      <div><span>Lines required</span><strong>${formatNumber(Number(allocation.linesRequired) || 0)}</strong></div>
      <div><span>Plan name & version</span><strong>${escapeHtml(`${styleOrder.style_number || 'Style'} - ${allocation.color || 'Allocation'} Production Plan`)} · Version 1.0</strong></div>
      <div><span>Planning mode</span><strong>Style Linked</strong></div>
    `;
    getSetting('styleProductionKpis').innerHTML = `
      <article><span>Total labor cost</span><strong>${formatCurrency(plan.totalLaborCost)}</strong><small>Manpower cost × ${plan.productionDays} sewing days</small></article>
      <article><span>Average cost per piece</span><strong>${formatCurrency(avgCpp)}</strong><small>Total labor cost ÷ allocated quantity</small></article>
      <article><span>Steady-state CPP</span><strong>${formatCurrency(steadyCpp)}</strong><small>Daily labor cost ÷ peak daily output</small></article>
      <article><span>Daily labor cost</span><strong>${formatCurrency(plan.laborCost)}</strong><small>${formatNumber(plan.manpower.hours)} shift hours per working day</small></article>
      <article><span>Production / calendar days</span><strong>${plan.productionDays} / ${plan.calendarDays}</strong><small>${plan.includeSundays ? 'Sundays included' : 'Sundays excluded'}</small></article>
      <article><span>Production timeline</span><strong>${formatDate(plan.cutStart)} – ${formatDate(plan.finishingEnd)}</strong><small>Cut starts · sewing ends ${formatDate(plan.sewingEnd)}</small></article>
    `;
    getSetting('styleProductionWip').innerHTML = `
      <article class="style-production-dashboard__panel style-production-dashboard__wip-card">
        <span class="style-production-dashboard__wip-icon"><i class="fas fa-cut"></i></span>
        <h3>Cutting Department</h3><p class="style-production-dashboard__wip-period">${formatDate(plan.cutStart)} – ${formatDate(plan.schedule.findLast ? plan.schedule.findLast(row => row.cutting > 0)?.date : [...plan.schedule].reverse().find(row => row.cutting > 0)?.date || plan.cutStart)}</p>
        <dl><div><dt>Cutting working days</dt><dd>${plan.schedule.filter(row => row.cutting > 0).length}</dd></div>
        <div><dt>Peak cutting WIP</dt><dd>${formatNumber(plan.peakCuttingWip)} pcs</dd></div>
        <div><dt>Handover to sewing</dt><dd>${formatDate(plan.sewingStart)}</dd></div></dl>
      </article>
      <article class="style-production-dashboard__panel style-production-dashboard__wip-card">
        <span class="style-production-dashboard__wip-icon"><i class="fas fa-tshirt"></i></span>
        <h3>Sewing Department</h3><p class="style-production-dashboard__wip-period">${formatDate(plan.sewingStart)} – ${formatDate(plan.sewingEnd)}</p>
        <dl><div><dt>Production days</dt><dd>${plan.productionDays}</dd></div>
        <div><dt>Allocated quantity</dt><dd>${formatNumber(plan.orderQty)} pcs</dd></div>
        <div><dt>Peak sewing WIP</dt><dd>${formatNumber(plan.peakSewingWip)} pcs</dd></div></dl>
      </article>
      <article class="style-production-dashboard__panel style-production-dashboard__wip-card">
        <span class="style-production-dashboard__wip-icon"><i class="fas fa-box-open"></i></span>
        <h3>Finishing Department</h3><p class="style-production-dashboard__wip-period">${formatDate(plan.schedule.find(row => row.finishing > 0)?.date || plan.finishingEnd)} – ${formatDate(plan.finishingEnd)}</p>
        <dl><div><dt>Finishing delay</dt><dd>${getSetting('styleProductionFinWip').value} working days</dd></div>
        <div><dt>Daily throughput peak</dt><dd>${formatNumber(plan.dailyOutput)} pcs/day</dd></div>
        <div><dt>Final delivery</dt><dd>${formatDate(plan.finishingEnd)}</dd></div></dl>
      </article>
    `;
  }

  function renderCharts(plan) {
    if (typeof window.Chart !== 'function') {
      throw new Error('Production charts are unavailable. Reload the dashboard to load Chart.js, then try again.');
    }
    const sewingRows = plan.schedule.filter(row => row.sewing > 0).slice(0, 25);
    const labels = sewingRows.map((_, index) => `Day ${index + 1}`);
    const outputCanvas = getSetting('styleProductionOutputChart');
    const cppCanvas = getSetting('styleProductionCppChart');
    disposeCharts();
    state.outputChart = new window.Chart(outputCanvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Sewing output (pcs)',
            data: sewingRows.map(row => row.sewing),
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, .12)',
            yAxisID: 'output',
            tension: .28,
            fill: true
          },
          {
            label: 'Efficiency (%)',
            data: sewingRows.map(row => row.efficiency),
            borderColor: '#16a34a',
            backgroundColor: 'transparent',
            yAxisID: 'efficiency',
            tension: .28
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          output: { type: 'linear', position: 'left', beginAtZero: true, title: { display: true, text: 'Pieces / day' } },
          efficiency: { type: 'linear', position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, title: { display: true, text: 'Efficiency %' } }
        },
        plugins: { legend: { position: 'bottom' } }
      }
    });
    state.cppChart = new window.Chart(cppCanvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'CPP (₹ / pc)',
          data: sewingRows.map(row => row.cpp),
          borderColor: '#d97706',
          backgroundColor: 'rgba(217, 119, 6, .12)',
          tension: .28,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, title: { display: true, text: '₹ / piece' } } },
        plugins: { legend: { display: false } }
      }
    });
  }

  function renderSchedule(plan) {
    getSetting('styleProductionScheduleCount').textContent = `${plan.schedule.length} calendar days`;
    getSetting('styleProductionSchedule').innerHTML = plan.schedule.map((row, index) => `
      <tr class="${row.working ? '' : 'is-off-day'}">
        <td>${index + 1}</td>
        <td>${formatDate(row.date)}</td>
        <td>${row.hours === null ? 'Off' : `${formatNumber(row.hours)} hrs`}</td>
        <td>${row.cutting ? formatNumber(row.cutting) : '—'}</td>
        <td>${row.cuttingWip ? formatNumber(row.cuttingWip) : '—'}</td>
        <td>${row.sewing ? formatNumber(row.sewing) : '—'}</td>
        <td>${row.efficiency === null ? '—' : `${row.efficiency.toFixed(0)}%`}</td>
        <td>${escapeHtml(plan.allocation.color || '—')}</td>
        <td>${row.finishing ? formatNumber(row.finishing) : '—'}</td>
        <td>${row.cumulativeSewing ? formatNumber(row.cumulativeSewing) : '—'}</td>
        <td>${row.cpp === null ? '—' : formatCurrency(row.cpp)}</td>
      </tr>
    `).join('');
  }

  function renderPlan() {
    const status = getSetting('styleProductionStatus');
    try {
      const plan = calculateSchedule();
      state.schedule = plan.schedule;
      renderMetrics(plan);
      renderSchedule(plan);
      renderCharts(plan);
      status.textContent = 'Calculated from the selected factory allocation and saved manpower plan.';
      status.className = 'style-production-dashboard__status style-production-dashboard__status--success';
    } catch (error) {
      status.textContent = error.message;
      status.className = 'style-production-dashboard__status style-production-dashboard__status--error';
      getSetting('styleProductionKpis').replaceChildren();
      getSetting('styleProductionWip').replaceChildren();
      getSetting('styleProductionSchedule').replaceChildren();
      if (state.outputChart) { state.outputChart.destroy(); state.outputChart = null; }
      if (state.cppChart) { state.cppChart.destroy(); state.cppChart = null; }
      console.error('Style overview production plan could not be calculated:', error);
    }
  }

  window.recalculateStyleProductionPlan = function() {
    if (state.allocation && state.manpower) renderPlan();
  };

  window.selectStyleProductionAllocation = async function(allocationId) {
    const allocation = state.allocations.find(item => item.id === allocationId);
    if (!allocation) {
      notification('The selected factory allocation is unavailable. Reload Style Overview and try again.');
      return;
    }
    state.allocation = allocation;
    state.manpower = null;
    const requestSequence = ++state.manpowerSequence;
    const status = getSetting('styleProductionStatus');
    status.textContent = 'Loading the selected allocation’s saved Manpower Plan…';
    status.className = 'style-production-dashboard__status';
    try {
      if (typeof window.getFactoryManpowerDataForProductionPlan !== 'function') {
        throw new Error('Manpower Plan service is unavailable. Refresh the dashboard and try again.');
      }
      state.manpower = await window.getFactoryManpowerDataForProductionPlan(allocation.id);
      if (requestSequence !== state.manpowerSequence) return;
      if (!state.manpower) {
        throw new Error('No saved Manpower Plan exists for this factory allocation. Add its manpower plan before viewing costing.');
      }
      renderPlan();
    } catch (error) {
      if (requestSequence !== state.manpowerSequence) return;
      status.textContent = error.message;
      status.className = 'style-production-dashboard__status style-production-dashboard__status--error';
      console.error('Style overview allocation manpower could not be loaded:', error);
    }
  };

  window.renderStyleOverviewProductionDashboard = async function(styleOrder, options = {}) {
    const container = getSetting('styleProductionDashboard');
    if (!container) return;
    if (!styleOrder?.id || !styleOrder?.style_number) {
      container.innerHTML = '<div class="style-production-dashboard__status style-production-dashboard__status--error">Style order identity is missing; production overview cannot be loaded.</div>';
      return;
    }
    const loadSequence = ++state.loadSequence;
    state.styleOrder = styleOrder;
    try {
      if (!window.tenantContext?.getCompanyId?.()) {
        throw new Error('Company context is unavailable. Select your company and try again.');
      }
      if (typeof window.loadFactoryAllocations !== 'function' ||
          typeof window.getFactoryAllocationsForProductionPlan !== 'function') {
        throw new Error('Factory Allocation data is unavailable. Refresh the dashboard and try again.');
      }
      if (!options.allocationsLoaded) await window.loadFactoryAllocations();
      if (loadSequence !== state.loadSequence) return;
      const allocations = window.getFactoryAllocationsForProductionPlan();
      state.allocations = allocations.filter(allocation =>
        allocation.styleOrderId === styleOrder.id ||
        (!allocation.styleOrderId && allocation.styleNumber === styleOrder.style_number)
      );
      if (!state.allocations.length) {
        disposeCharts();
        state.manpowerSequence++;
        state.allocation = null;
        state.manpower = null;
        container.innerHTML = `
          <div class="style-production-dashboard__header">
            <div><p class="style-production-dashboard__eyebrow">PRODUCTION PLANNING & COSTING</p><h2>Production overview</h2></div>
          </div>
          <div class="style-production-dashboard__status">No saved factory allocations are linked to this style order yet. Allocate the style in Factory Plan to build its color-wise production schedule.</div>
        `;
        return;
      }
      renderShell();
      await window.selectStyleProductionAllocation(state.allocations[0].id);
    } catch (error) {
      if (loadSequence !== state.loadSequence) return;
      disposeCharts();
      container.innerHTML = `<div class="style-production-dashboard__status style-production-dashboard__status--error">${escapeHtml(error.message)}</div>`;
      console.error('Style production overview could not be loaded:', error);
    }
  };

  window.saveStyleProductionPlan = function() {
    if (!state.allocation || typeof window.createProductionPlanFromAllocation !== 'function') {
      notification('Select a valid factory allocation before opening its production plan.');
      return;
    }
    window.createProductionPlanFromAllocation(state.allocation.id);
  };

  window.exportStyleProductionExcel = function() {
    if (!state.schedule.length || !state.allocation) {
      notification('Calculate a valid allocation schedule before exporting.');
      return;
    }
    if (!window.XLSX) {
      notification('Excel export is unavailable. Reload the dashboard and try again.');
      return;
    }
    const rows = state.schedule.map((row, index) => ({
      Day: index + 1,
      Date: formatDate(row.date),
      'Working hours': row.hours ?? 0,
      'Cutting output': row.cutting,
      'Cutting WIP': row.cuttingWip,
      'Sewing output': row.sewing,
      'Efficiency %': row.efficiency ?? '',
      Color: state.allocation.color || '',
      Finishing: row.finishing,
      'Cumulative sewing': row.cumulativeSewing,
      'CPP (INR)': row.cpp ?? ''
    }));
    const workbook = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet(rows), 'Production Schedule');
    window.XLSX.writeFile(workbook, `${state.styleOrder.style_number}_${state.allocation.color || 'Allocation'}_Production_Plan.xlsx`);
  };

  window.exportStyleProductionPdf = function() {
    const container = getSetting('styleProductionDashboard');
    if (!state.schedule.length || !container) {
      notification('Calculate a valid allocation schedule before exporting.');
      return;
    }
    if (typeof window.html2pdf !== 'function') {
      notification('PDF export is unavailable. Reload the dashboard and try again.');
      return;
    }
    window.html2pdf().set({
      margin: 8,
      filename: `${state.styleOrder.style_number}_${state.allocation.color || 'Allocation'}_Production_Plan.pdf`,
      image: { type: 'jpeg', quality: .96 },
      html2canvas: { scale: 1.5, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a3', orientation: 'landscape' }
    }).from(container).save();
  };
})();
