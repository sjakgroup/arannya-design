(function () {
  const state = {
    root: null,
    context: null,
    order: null,
    resolve: null,
    pcdOverride: false,
    saving: false,
    generation: 0,
    elements: {},
    cancelControls: []
  };

  function localDateISO() {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  }

  function subtractDays(value, days) {
    if (!value || !Number.isInteger(days)) return '';
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return '';
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
  }

  function calendarDayDiff(startDate, endDate) {
    if (!startDate || !endDate) return null;
    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
    return Math.round((end.getTime() - start.getTime()) / 86400000);
  }

  function formatTimestamp(value) {
    if (!value) return 'Unavailable';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString();
  }

  function ensureModal() {
    if (state.root) return;
    const root = document.createElement('div');
    root.id = 'orderConfirmationModal';
    root.className = 'hidden fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/60 p-4';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'orderConfirmationTitle');
    root.innerHTML = `
      <div class="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div class="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="orderConfirmationTitle" class="text-base font-bold text-slate-900">Confirm Order</h2>
            <p id="orderConfirmationSubtitle" class="mt-1 text-xs text-slate-500"></p>
          </div>
          <button type="button" data-confirm-close aria-label="Close" class="rounded-md px-2 py-1 text-lg text-slate-500 hover:bg-slate-100">×</button>
        </div>
        <div class="grid gap-5 p-5 md:grid-cols-2">
          <section class="space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wide text-slate-500">Commercials &amp; Confirmation</h3>
            <label class="block text-xs font-semibold text-slate-700">Order Quantity <span class="text-red-600">*</span>
              <input data-confirm-quantity type="number" min="1" step="1" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <label class="block text-xs font-semibold text-slate-700">FOB Price (EUR) <span class="text-red-600">*</span>
              <input data-confirm-fob-price type="number" min="0.01" step="0.01" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <label class="block text-xs font-semibold text-slate-700">Est. Gross Margin / pc (INR) <span class="font-normal text-slate-400">Optional</span>
              <input data-confirm-margin type="number" step="0.01" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <label class="block text-xs font-semibold text-slate-700">Order Confirmation Date <span class="text-red-600">*</span>
              <input data-confirm-date type="date" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <label class="block text-xs font-semibold text-slate-700">Actual Confirm Order Move Date &amp; Time
              <input data-confirmed-at type="text" readonly value="Recorded when Confirm Order is submitted" class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600" />
            </label>
          </section>
          <section class="space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wide text-slate-500">Date Chain &amp; Buffers</h3>
            <label class="block text-xs font-semibold text-slate-700">FOB Date <span class="text-red-600">*</span>
              <input data-confirm-fob-date type="date" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <label class="block text-xs font-semibold text-slate-700">Ex-Factory Date (calculated)
              <input data-confirm-exfactory type="date" readonly class="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700" />
            </label>
            <p data-confirm-buffer-help class="text-[11px] leading-relaxed text-slate-500">Loading customer buffer and buyer milestone…</p>
            <label class="block text-xs font-semibold text-slate-700">Est PCD Date
              <input data-confirm-pcd type="date" class="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </label>
            <p data-confirm-pcd-help class="text-[11px] text-slate-500"></p>
          </section>
        </div>
        <div class="mx-5 mb-4 rounded-lg border border-indigo-100 bg-indigo-50 px-4 py-3">
          <h3 class="text-xs font-bold text-indigo-900">Date Chain Summary</h3>
          <p data-confirm-exfactory-span class="mt-1 text-xs text-indigo-800">Order Confirmation → Ex-Factory: —</p>
          <p data-confirm-pcd-span class="mt-1 text-xs text-indigo-800">Order Confirmation → PCD: —</p>
        </div>
        <p data-confirm-error class="hidden mx-5 mb-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700" role="alert"></p>
        <div class="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
          <button type="button" data-confirm-cancel class="rounded-md border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="button" data-confirm-submit disabled class="rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">Confirm Order</button>
        </div>
      </div>`;
    document.body.appendChild(root);
    state.root = root;
    state.elements = {
      subtitle: root.querySelector('#orderConfirmationSubtitle'),
      quantity: root.querySelector('[data-confirm-quantity]'),
      fobPrice: root.querySelector('[data-confirm-fob-price]'),
      margin: root.querySelector('[data-confirm-margin]'),
      confirmationDate: root.querySelector('[data-confirm-date]'),
      fobDate: root.querySelector('[data-confirm-fob-date]'),
      exFactoryDate: root.querySelector('[data-confirm-exfactory]'),
      pcdDate: root.querySelector('[data-confirm-pcd]'),
      confirmedAt: root.querySelector('[data-confirmed-at]'),
      bufferHelp: root.querySelector('[data-confirm-buffer-help]'),
      pcdHelp: root.querySelector('[data-confirm-pcd-help]'),
      exFactorySpan: root.querySelector('[data-confirm-exfactory-span]'),
      pcdSpan: root.querySelector('[data-confirm-pcd-span]'),
      error: root.querySelector('[data-confirm-error]'),
      submit: root.querySelector('[data-confirm-submit]')
    };
    state.cancelControls = Array.from(root.querySelectorAll('[data-confirm-close], [data-confirm-cancel]'));

    root.querySelectorAll('[data-confirm-close], [data-confirm-cancel]').forEach((button) => {
      button.addEventListener('click', () => finish(null));
    });
    root.addEventListener('click', (event) => {
      if (event.target === root && !state.saving && !state.confirmed) finish(null);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !state.saving && !state.confirmed && state.root && !state.root.classList.contains('hidden')) finish(null);
    });
    [state.elements.quantity, state.elements.fobPrice, state.elements.margin,
      state.elements.confirmationDate, state.elements.fobDate].forEach((input) => {
      input.addEventListener('input', updateCalculations);
      input.addEventListener('change', updateCalculations);
    });
    state.elements.pcdDate.addEventListener('input', () => {
      state.pcdOverride = Boolean(state.elements.pcdDate.value);
      updateCalculations();
    });
    state.elements.pcdDate.addEventListener('change', () => {
      state.pcdOverride = Boolean(state.elements.pcdDate.value);
      updateCalculations();
    });
    state.elements.submit.addEventListener('click', () => {
      if (state.confirmed) finish(state.confirmationResult);
      else submit();
    });
  }

  function setError(message) {
    const error = state.elements.error;
    error.textContent = message || '';
    error.classList.toggle('hidden', !message);
  }

  function updateCalculations() {
    const elements = state.elements;
    const context = state.context;
    const fobDate = elements.fobDate.value;
    const confirmationDate = elements.confirmationDate.value;
    let exFactoryDate = '';

    if (!context) {
      elements.exFactoryDate.value = '';
      elements.bufferHelp.textContent = state.loadError || 'Loading customer buffer and buyer milestone…';
      elements.pcdHelp.textContent = '';
    } else {
      const totalOffset = context.fobBufferDays + context.milestoneOffsetDays;
      exFactoryDate = subtractDays(fobDate, totalOffset);
      elements.exFactoryDate.value = exFactoryDate;
      elements.bufferHelp.textContent = fobDate
        ? `FOB Date − (${context.fobBufferDays} customer buffer day(s) + ${context.milestoneOffsetDays} buyer milestone day(s))${context.milestoneConfigured ? '' : ' — no matching milestone; 0 days used'}.`
        : 'Enter an FOB Date to calculate Ex-Factory Date.';
      const computedPcd = context.leadTimeDays && exFactoryDate
        ? subtractDays(exFactoryDate, context.leadTimeDays)
        : '';
      if (!state.pcdOverride) {
        elements.pcdDate.value = computedPcd
          || (!context.leadTimeDays && state.order ? state.order.estPcdDate || '' : '');
      }
      elements.pcdHelp.textContent = context.leadTimeDays
        ? `Calculated ${context.leadTimeDays} day(s) before Ex-Factory Date. Edit to override.`
        : 'No production lead time is configured for this style type; enter PCD manually if known.';
    }

    const pcdDate = elements.pcdDate.value;
    const exDays = calendarDayDiff(confirmationDate, exFactoryDate);
    const pcdDays = calendarDayDiff(confirmationDate, pcdDate);
    elements.exFactorySpan.textContent = `Order Confirmation → Ex-Factory: ${exDays === null ? '—' : `${exDays} days`}`;
    elements.pcdSpan.textContent = `Order Confirmation → PCD: ${pcdDays === null ? '—' : `${pcdDays} days`}`;

    const quantity = Number(elements.quantity.value);
    const price = Number(elements.fobPrice.value);
    const marginValid = !elements.margin.value || Number.isFinite(Number(elements.margin.value));
    elements.submit.disabled = !context || Boolean(state.loadError)
      || !Number.isInteger(quantity) || quantity <= 0
      || !Number.isFinite(price) || price <= 0
      || !confirmationDate || !fobDate || !exFactoryDate || !marginValid;
  }

  function finish(result) {
    if ((state.saving || state.confirmed) && result === null) return;
    if (state.root) state.root.classList.add('hidden');
    if (state.resolve) {
      const resolve = state.resolve;
      state.resolve = null;
      state.confirmed = false;
      state.confirmationResult = null;
      resolve(result);
    }
  }

  async function submit() {
    const elements = state.elements;
    const order = state.order;
    if (!order || elements.submit.disabled) return;
    setError('');
    state.saving = true;
    elements.submit.disabled = true;
    elements.submit.textContent = 'Saving…';
    state.cancelControls.forEach((control) => { control.disabled = true; });
    state.root.querySelectorAll('input').forEach((input) => { input.disabled = true; });
    try {
      const result = await window.orderConfirmationData.confirmOrder(order.id, {
        orderQuantity: Number(elements.quantity.value),
        fobPriceEur: Number(elements.fobPrice.value),
        estimatedGrossMarginPerPcInr: elements.margin.value,
        orderConfirmationDate: elements.confirmationDate.value,
        fobDate: elements.fobDate.value,
        exFactoryDate: elements.exFactoryDate.value,
        estPcdDate: elements.pcdDate.value,
        estPcdDateOverride: state.pcdOverride,
        exchangeRate: Number(order.exchangeRate || order.currencyRateInr || 0)
      });
      elements.submit.textContent = 'Confirm Order';
      state.saving = false;
      state.confirmed = true;
      state.confirmationResult = result;
      elements.confirmedAt.value = formatTimestamp(result.orderConfirmedAt);
      state.cancelControls.forEach((control) => control.classList.add('hidden'));
      elements.submit.disabled = false;
      elements.submit.textContent = 'Done';
      elements.submit.focus();
    } catch (error) {
      state.saving = false;
      state.cancelControls.forEach((control) => { control.disabled = false; });
      state.root.querySelectorAll('input').forEach((input) => { input.disabled = false; });
      setError(error.message || 'Order confirmation could not be saved.');
      elements.submit.textContent = 'Confirm Order';
      updateCalculations();
    }
  }

  function open(order) {
    ensureModal();
    if (state.saving || state.confirmed) return Promise.resolve(null);
    if (state.resolve) finish(null);
    state.order = order;
    state.context = null;
    state.loadError = '';
    state.saving = false;
    state.confirmed = false;
    state.confirmationResult = null;
    state.pcdOverride = order.estPcdDateOverride === true;
    const elements = state.elements;
    elements.subtitle.textContent = [order.styleNumber || order.label, order.customer || order.buyerName].filter(Boolean).join(' · ');
    elements.quantity.value = Number(order.orderQuantity || order.qty || 0) || '';
    elements.fobPrice.value = Number(order.fobPriceEur || 0) || '';
    elements.margin.value = order.estimatedGrossMarginPerPcInr == null ? '' : String(order.estimatedGrossMarginPerPcInr);
    elements.confirmationDate.value = order.orderConfirmationDate || localDateISO();
    elements.confirmedAt.value = 'Recorded when Confirm Order is submitted';
    elements.fobDate.value = order.fobDate || '';
    elements.exFactoryDate.value = '';
    elements.pcdDate.value = state.pcdOverride ? (order.estPcdDate || '') : '';
    elements.pcdHelp.textContent = '';
    setError('');
    state.root.classList.remove('hidden');
    state.cancelControls.forEach((control) => {
      control.classList.remove('hidden');
      control.disabled = false;
    });
    state.root.querySelectorAll('input').forEach((input) => { input.disabled = false; });
    elements.submit.textContent = 'Confirm Order';
    updateCalculations();
    elements.quantity.focus();

    const generation = ++state.generation;
    const result = new Promise((resolve) => { state.resolve = resolve; });
    Promise.resolve()
      .then(() => window.orderConfirmationData.getDateContext(order))
      .then((context) => {
        if (generation !== state.generation || !state.resolve) return;
        state.context = context;
        updateCalculations();
      })
      .catch((error) => {
        if (generation !== state.generation || !state.resolve) return;
        state.loadError = error.message || 'Customer and milestone date rules could not be loaded.';
        setError(state.loadError);
        updateCalculations();
      });
    return result;
  }

  window.orderConfirmationModal = { open };
})();
