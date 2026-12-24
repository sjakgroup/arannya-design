(function() {
  const chartsByCanvas = new WeakMap();

  function parseDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').slice(0, 10));
    if (!match) throw new Error('A valid sewing start date is required for the learning curve.');
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (date.getFullYear() !== Number(match[1]) ||
        date.getMonth() !== Number(match[2]) - 1 ||
        date.getDate() !== Number(match[3])) {
      throw new Error('The sewing start date is invalid.');
    }
    return date;
  }

  function curveParameters(options) {
    const peakDailyOutput = options?.peakDailyOutput === undefined
      ? null
      : Number(options.peakDailyOutput);
    const dailyCapacityAt100Percent = options?.dailyCapacityAt100Percent === undefined
      ? null
      : Number(options.dailyCapacityAt100Percent);
    const peakEfficiencyPercent = Number(options?.peakEfficiencyPercent);
    const daysToPeak = Number(options?.daysToPeak);
    if (!Number.isInteger(daysToPeak) || daysToPeak <= 0) {
      throw new Error('Days to peak must be a positive whole number.');
    }
    if (!Number.isFinite(peakEfficiencyPercent) || peakEfficiencyPercent <= 0 || peakEfficiencyPercent > 100) {
      throw new Error('Peak efficiency must be greater than 0% and no more than 100%.');
    }
    if (dailyCapacityAt100Percent !== null &&
        (!Number.isFinite(dailyCapacityAt100Percent) || dailyCapacityAt100Percent <= 0)) {
      throw new Error('A positive SAM-based daily capacity is required for the learning curve.');
    }
    if (dailyCapacityAt100Percent === null &&
        (!Number.isFinite(peakDailyOutput) || peakDailyOutput <= 0)) {
      throw new Error('A positive peak daily output is required for the learning curve.');
    }
    const overrides = options?.efficiencyOverrides && typeof options.efficiencyOverrides === 'object'
      ? options.efficiencyOverrides
      : {};
    return {
      peakDailyOutput,
      dailyCapacityAt100Percent,
      peakEfficiencyPercent,
      daysToPeak,
      overrides
    };
  }

  function efficiencyForDay(day, parameters) {
    const key = String(day);
    const hasOverride = Object.prototype.hasOwnProperty.call(parameters.overrides, key);
    const efficiencyPercent = hasOverride
      ? Number(parameters.overrides[key])
      : parameters.peakEfficiencyPercent * Math.min(day / parameters.daysToPeak, 1);
    if (!Number.isFinite(efficiencyPercent) || efficiencyPercent < 0 || efficiencyPercent > 100) {
      throw new Error(`Day ${day} efficiency must be between 0% and 100%.`);
    }
    return efficiencyPercent;
  }

  function outputAtEfficiency(efficiencyPercent, parameters) {
    if (parameters.dailyCapacityAt100Percent !== null) {
      return Math.round(parameters.dailyCapacityAt100Percent * efficiencyPercent / 100);
    }
    return Math.round(parameters.peakDailyOutput * efficiencyPercent / parameters.peakEfficiencyPercent);
  }

  function buildPreview(options) {
    const parameters = curveParameters(options);
    let peakReached = false;
    return Array.from({ length: parameters.daysToPeak }, (_, index) => {
      const day = index + 1;
      const efficiencyPercent = efficiencyForDay(day, parameters);
      const reachedPeak = !peakReached && efficiencyPercent >= parameters.peakEfficiencyPercent;
      if (reachedPeak) peakReached = true;
      return {
        day,
        efficiencyPercent,
        output: outputAtEfficiency(efficiencyPercent, parameters),
        peakReached: reachedPeak,
        targetPeakDay: day === parameters.daysToPeak
      };
    });
  }

  function build(options) {
    const startDate = parseDate(options?.startDate);
    const orderQuantity = Number(options?.orderQuantity);
    const includeSundays = options?.includeSundays === true;
    const includeHolidays = options?.includeHolidays === true;
    const workingHoursPerDay = Number(options?.workingHoursPerDay ?? 8);
    if (!Number.isInteger(workingHoursPerDay) || workingHoursPerDay < 1 || workingHoursPerDay > 24) {
      throw new Error('Working hours per day must be a whole number from 1 to 24.');
    }
    const workingHoursByDate = options?.workingHoursByDate &&
      typeof options.workingHoursByDate === 'object' && !Array.isArray(options.workingHoursByDate)
      ? options.workingHoursByDate
      : {};
    const manpowerByDate = options?.manpowerByDate &&
      typeof options.manpowerByDate === 'object' && !Array.isArray(options.manpowerByDate)
      ? options.manpowerByDate
      : {};
    const manpowerRatioByDate = options?.manpowerRatioByDate &&
      typeof options.manpowerRatioByDate === 'object' && !Array.isArray(options.manpowerRatioByDate)
      ? options.manpowerRatioByDate
      : {};
    const plannedManpower = Number(options?.plannedManpower) || 0;
    if ((Object.keys(manpowerByDate).length || Object.keys(manpowerRatioByDate).length) &&
        (!Number.isInteger(plannedManpower) || plannedManpower <= 0)) {
      throw new Error('A planned manpower baseline is required for per-date manpower overrides.');
    }
    const holidayDates = new Set((Array.isArray(options?.holidayDates) ? options.holidayDates : [])
      .map(value => String(value || '').slice(0, 10))
      .filter(value => /^\d{4}-\d{2}-\d{2}$/.test(value)));
    const parameters = curveParameters(options);
    if (!Number.isInteger(orderQuantity) || orderQuantity <= 0) {
      throw new Error('A positive whole order quantity is required for the learning curve.');
    }

    const rows = [];
    const date = new Date(startDate);
    let cumulativeOutput = 0;
    let peakReached = false;
    for (let calendarDay = 0; cumulativeOutput < orderQuantity && calendarDay < 20000; calendarDay += 1) {
      const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const isSunday = date.getDay() === 0;
      const isHoliday = holidayDates.has(dateKey);
      if ((!isSunday || includeSundays) && (!isHoliday || includeHolidays)) {
        const day = rows.length + 1;
        const efficiencyPercent = efficiencyForDay(day, parameters);
        const overrideHours = workingHoursByDate[dateKey] === undefined
          ? workingHoursPerDay
          : Number(workingHoursByDate[dateKey]);
        if (!Number.isInteger(overrideHours) || overrideHours < 1 || overrideHours > 24) {
          throw new Error(`Working hours for ${dateKey} must be a whole number from 1 to 24.`);
        }
        const hasManpowerOverride = manpowerByDate[dateKey] !== undefined;
        const overrideManpower = !hasManpowerOverride
          ? plannedManpower
          : Number(manpowerByDate[dateKey]);
        if (hasManpowerOverride &&
            (!Number.isSafeInteger(overrideManpower) || overrideManpower < 0)) {
          throw new Error(`Manpower for ${dateKey} must be a non-negative whole number.`);
        }
        const hasRatioOverride = manpowerRatioByDate[dateKey] !== undefined;
        const manpowerRatio = hasRatioOverride
          ? Number(manpowerRatioByDate[dateKey])
          : plannedManpower > 0 ? overrideManpower / plannedManpower : 1;
        if (!Number.isFinite(manpowerRatio) || manpowerRatio < 0) {
          throw new Error(`Manpower ratio for ${dateKey} must be a non-negative number.`);
        }
        const hasManpowerInput = plannedManpower > 0 ||
          Object.keys(manpowerByDate).length > 0 ||
          Object.keys(manpowerRatioByDate).length > 0;
        const noActiveManpower = hasManpowerInput &&
          (overrideManpower === 0 || manpowerRatio === 0);
        const outputAtCurrentEfficiency = parameters.dailyCapacityAt100Percent !== null
          ? parameters.dailyCapacityAt100Percent * efficiencyPercent / 100
          : parameters.peakDailyOutput * efficiencyPercent / parameters.peakEfficiencyPercent;
        const calculatedCapacity = Math.round(
          outputAtCurrentEfficiency * overrideHours / workingHoursPerDay * manpowerRatio
        );
        const dayCapacity = noActiveManpower ? 0 : Math.max(1, calculatedCapacity);
        const output = Math.min(dayCapacity, orderQuantity - cumulativeOutput);
        cumulativeOutput += output;
        const reachedPeak = !peakReached && efficiencyPercent >= parameters.peakEfficiencyPercent;
        if (reachedPeak) peakReached = true;
        rows.push({
          day,
          date: new Date(date),
          output,
          workingHoursPerDay: overrideHours,
          efficiencyPercent,
          cumulativeOutput,
          peakReached: reachedPeak,
          targetPeakDay: day === parameters.daysToPeak
        });
      }
      date.setDate(date.getDate() + 1);
    }
    if (cumulativeOutput < orderQuantity) {
      throw new Error('The learning curve could not complete the order within the supported schedule.');
    }
    return rows;
  }

  function destroy(canvas) {
    const chart = canvas && chartsByCanvas.get(canvas);
    if (!chart) return;
    chart.destroy();
    chartsByCanvas.delete(canvas);
  }

  function render(canvas, rows) {
    if (!canvas) throw new Error('The learning curve chart canvas is unavailable.');
    if (typeof window.Chart !== 'function') {
      throw new Error('Chart.js is unavailable. Reload the dashboard and try again.');
    }
    if (!Array.isArray(rows) || !rows.length) {
      throw new Error('Calculate a production plan before viewing its learning curve.');
    }
    destroy(canvas);

    const labels = rows.map(row => {
      const date = row.date instanceof Date ? row.date : parseDate(row.date);
      return `Day ${row.day} · ${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date)}`;
    });
    const chart = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Daily Sewing Output (pcs)',
            data: rows.map(row => row.output),
            yAxisID: 'output',
            backgroundColor: 'rgba(37, 99, 235, .72)',
            borderColor: '#2563eb',
            borderWidth: 1,
            borderRadius: 4
          },
          {
            type: 'line',
            label: 'Daily Efficiency (%)',
            data: rows.map(row => row.efficiencyPercent),
            yAxisID: 'efficiency',
            borderColor: '#16a34a',
            backgroundColor: '#16a34a',
            pointBackgroundColor: rows.map(row => row.peakReached ? '#15803d' : '#16a34a'),
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
            pointRadius: rows.map(row => row.peakReached ? 6 : 3),
            tension: .35,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }
          },
          output: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            title: { display: true, text: 'Daily sewing output (pcs)' }
          },
          efficiency: {
            type: 'linear',
            position: 'right',
            min: 0,
            max: Math.max(100, Number(rows[rows.length - 1].efficiencyPercent) || 0),
            grid: { drawOnChartArea: false },
            title: { display: true, text: 'Daily efficiency (%)' },
            ticks: { callback: value => `${value}%` }
          }
        },
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: context => context.dataset.yAxisID === 'efficiency'
                ? `${context.dataset.label}: ${Number(context.parsed.y).toFixed(1)}%`
                : `${context.dataset.label}: ${Number(context.parsed.y).toLocaleString()}`
            }
          }
        }
      }
    });
    chartsByCanvas.set(canvas, chart);
    const peakDay = rows.find(row => row.peakReached)?.day || null;
    return { chart, peakReached: peakDay !== null, peakDay };
  }

  window.ProductionLearningCurve = { build, buildPreview, destroy, render };
})();
