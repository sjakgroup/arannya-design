(function() {
  const idFields = [
    'merchandiser_id',
    'assigned_merchandiser_id',
    'assigned_to_user_id',
    'assigned_user_id',
    'account_manager_id',
    'salesperson_id',
    'owner_id',
    'created_by'
  ];
  const nameFields = [
    'merchandiser_name',
    'assigned_merchandiser_name',
    'assigned_to_name',
    'account_manager_name',
    'merchandiser',
    'assigned_merchandiser',
    'assigned_to',
    'salesperson',
    'owner'
  ];
  const shippedQuantityFields = ['shipped_quantity', 'shipped_qty', 'quantity_shipped', 'shipped_pcs'];
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const state = {
    groups: [],
    orders: [],
    purchaseOrders: [],
    profiles: [],
    customers: [],
    marketingPlan: null,
    teamLookups: null,
    marketingPlanError: '',
    taData: null,
    taError: '',
    taOverdueTasks: [],
    conversionRows: [],
    kpiMetrics: [],
    loading: false,
    error: ''
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stage(order) {
    return String(order.order_stage || order.status || '').trim().toLowerCase();
  }

  function isActiveEnquiry(order) {
    const normalizeStage = value => String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_]+/g, '-');
    const orderStage = normalizeStage(order.order_stage || order.enquiry_status || order.order_status);
    if (['enquiry', 'active', 'pending', 'active-enquiry'].includes(orderStage)) return true;
    if (['confirmed', 'in-production', 'completed', 'cancelled', 'closed', 'rejected'].includes(orderStage)) return false;
    const status = normalizeStage(order.status);
    if (['enquiry', 'pending', 'active-enquiry'].includes(status)) return true;
    return !orderStage && status === 'active';
  }

  function orderQuantity(order) {
    const quantity = ['order_quantity', 'total_order_quantity', 'quantity', 'number_of_pcs']
      .map(field => Number(order[field]))
      .find(value => Number.isFinite(value) && value > 0);
    return quantity || 0;
  }

  function orderFOBValue(order, customer, quantityOverride) {
    const unitPrice = Number(order.fob_price);
    const quantity = quantityOverride === undefined ? orderQuantity(order) : Number(quantityOverride);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0 || !quantity) return null;
    const currencyCode = String(order.fob_currency || order.currency || customer?.currency || '')
      .trim()
      .toUpperCase();
    return {
      currency: /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : 'Currency not set',
      amount: unitPrice * quantity
    };
  }

  function compactNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0';
    const absolute = Math.abs(number);
    const units = [
      { threshold: 10000000, divisor: 10000000, suffix: 'Cr' },
      { threshold: 100000, divisor: 100000, suffix: 'L' },
      { threshold: 1000, divisor: 1000, suffix: 'K' }
    ];
    const unit = units.find(item => absolute >= item.threshold);
    if (!unit) return number.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    const shortened = (number / unit.divisor).toFixed(1).replace(/\.0$/, '');
    return `${shortened}${unit.suffix}`;
  }

  function formatCurrencyTotals(groups) {
    const totals = new Map();
    (groups || []).forEach(group => {
      Object.entries(group.styleValueByCurrency || {}).forEach(([currency, amount]) => {
        totals.set(currency, (totals.get(currency) || 0) + amount);
      });
    });
    return [...totals.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([currency, amount]) => `${currency} ${compactNumber(amount)}`)
      .join(' · ') || '—';
  }

  function shippedQuantity(order) {
    const field = shippedQuantityFields.find(key => order[key] !== null && order[key] !== undefined && order[key] !== '');
    if (field) {
      const quantity = Number(order[field]);
      return Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
    }
    return order.shipped_date ? orderQuantity(order) : 0;
  }

  function parseDate(value) {
    if (!value) return null;
    const text = String(value).trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
      ? new Date(`${text}T00:00:00`)
      : new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function startOfDay(date) {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
  }

  function isInRange(value, start, end) {
    const date = parseDate(value);
    return Boolean(date && date >= start && date < end);
  }

  function todayRanges(now = new Date()) {
    const today = startOfDay(now);
    const next14Days = new Date(today);
    next14Days.setDate(next14Days.getDate() + 14);
    const startOfWeek = new Date(today);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    return { today, next14Days, startOfWeek, endOfWeek };
  }

  function renderTopKpis() {
    const container = document.getElementById('homeKpiMetricsGrid');
    if (!container) return;
    if (state.error) {
      container.innerHTML = `<div class="home-performance__message">${escapeHtml(state.error)}</div>`;
      return;
    }

    const confirmedOrders = state.orders.filter(order => stage(order) === 'confirmed');
    const { today, next14Days, startOfWeek, endOfWeek } = todayRanges();
    const pendingOrders = confirmedOrders.filter(order => !order.shipped_date);
    const ordersById = new Map(state.orders.map(order => [String(order.id), order]));
    const delayedOrders = pendingOrders.filter(order => {
      const pcd = parseDate(order.est_pcd_date);
      return pcd && pcd < today;
    });
    const upcomingPOs = state.purchaseOrders.filter(purchaseOrder => {
      const order = ordersById.get(String(purchaseOrder.style_order_id));
      return order && stage(order) === 'confirmed' && !order.shipped_date
        && isInRange(purchaseOrder.ex_factory_date, today, next14Days);
    });
    const overduePOs = state.purchaseOrders.filter(purchaseOrder => {
      const order = ordersById.get(String(purchaseOrder.style_order_id));
      const fobDate = parseDate(purchaseOrder.fob_date || order?.fob_date);
      return order && stage(order) === 'confirmed' && !order.shipped_date && fobDate && fobDate < today;
    });
    const pcdsThisWeek = confirmedOrders.filter(order =>
      isInRange(order.est_pcd_date, startOfWeek, endOfWeek)
    );
    const missingPCD = confirmedOrders.filter(order => !order.est_pcd_date);
    const pendingPcs = pendingOrders.reduce((total, order) => total + orderQuantity(order), 0);
    const confirmedPcs = confirmedOrders.reduce((total, order) => total + orderQuantity(order), 0);
    const upcomingPcs = upcomingPOs.reduce((total, purchaseOrder) =>
      total + (Number(purchaseOrder.total_quantity) || 0), 0);
    const uniqueStyles = new Set(confirmedOrders.map(order =>
      order.style_number || order.style_name || order.id
    ));
    const delayedPcs = delayedOrders.reduce((total, order) => total + orderQuantity(order), 0);
    const overduePcs = overduePOs.reduce((total, purchaseOrder) =>
      total + (Number(purchaseOrder.total_quantity) || 0), 0);
    const pcdPcsThisWeek = pcdsThisWeek.reduce((total, order) => total + orderQuantity(order), 0);
    const missingPCDPcs = missingPCD.reduce((total, order) => total + orderQuantity(order), 0);
    const orderRows = orders => orders.map(order => ({ order }));
    const purchaseOrderRows = purchaseOrders => purchaseOrders.map(purchaseOrder => ({
      order: ordersById.get(String(purchaseOrder.style_order_id)),
      purchaseOrder
    }));
    const metrics = [
      {
        id: 'pending-to-ship',
        label: 'Pending to Ship',
        value: pendingPcs,
        unit: 'pcs',
        detail: `${pendingOrders.length.toLocaleString()} confirmed orders without a ship date`,
        rows: orderRows(pendingOrders)
      },
      {
        id: 'active-orders',
        label: 'Active Orders',
        value: uniqueStyles.size,
        unit: 'styles',
        detail: `${confirmedOrders.length.toLocaleString()} confirmed orders across ${uniqueStyles.size.toLocaleString()} styles`,
        rows: orderRows(confirmedOrders)
      },
      {
        id: 'delayed-quantity',
        label: 'Delayed Quantity',
        value: delayedPcs,
        unit: 'pcs',
        detail: `${delayedOrders.length.toLocaleString()} unshipped confirmed orders past their PCD`,
        tone: 'is-risk',
        rows: orderRows(delayedOrders)
      },
      {
        id: 'total-confirmed',
        label: 'Total Confirmed',
        value: confirmedPcs,
        unit: 'pcs',
        detail: `Confirmed order quantity across ${confirmedOrders.length.toLocaleString()} orders`,
        rows: orderRows(confirmedOrders)
      },
      {
        id: 'shipments-next-14-days',
        label: 'Shipments (Next 14 Days)',
        value: upcomingPOs.length,
        unit: 'POs',
        detail: `${compactNumber(upcomingPcs)} pcs by ex-factory date within 14 days`,
        rows: purchaseOrderRows(upcomingPOs)
      },
      {
        id: 'overdue-pos',
        label: 'Overdue POs',
        value: overduePOs.length,
        unit: 'POs',
        detail: `Unshipped POs past FOB date · ${compactNumber(overduePcs)} pcs`,
        tone: 'is-risk',
        rows: purchaseOrderRows(overduePOs)
      },
      {
        id: 'pcds-this-week',
        label: 'PCDs This Week',
        value: pcdsThisWeek.length,
        unit: 'orders',
        detail: `${compactNumber(pcdPcsThisWeek)} pcs with a planned cut date due this week`,
        rows: orderRows(pcdsThisWeek)
      },
      {
        id: 'missing-pcd',
        label: 'Missing PCD',
        value: missingPCD.length,
        unit: 'orders',
        detail: `Confirmed orders without a planned cut date · ${compactNumber(missingPCDPcs)} pcs`,
        tone: 'is-warn',
        rows: orderRows(missingPCD)
      }
    ];
    state.kpiMetrics = metrics;
    container.innerHTML = metrics.map(metric => `
      <button type="button" class="home-executive__kpi" data-home-kpi="${escapeHtml(metric.id)}" aria-haspopup="dialog"
        aria-label="${escapeHtml(`${metric.label}: ${compactNumber(metric.value)} ${metric.unit}. View details`)}">
        <div class="home-executive__kpi-copy">
          <span class="home-executive__kpi-label">${escapeHtml(metric.label)}</span>
          <strong class="${metric.tone || ''}">${compactNumber(metric.value)} <small>${escapeHtml(metric.unit)}</small></strong>
          <p>${escapeHtml(metric.detail)}</p>
        </div>
      </button>
    `).join('');
  }

  let kpiPopupPreviousOverflow = '';
  let kpiPopupTrigger = null;

  function closeKpiDetails() {
    const popup = document.getElementById('homeKpiDetailsPopup');
    if (!popup) return;
    popup.remove();
    document.body.style.overflow = kpiPopupPreviousOverflow;
    document.removeEventListener('keydown', handleKpiPopupKeydown);
    if (kpiPopupTrigger?.isConnected) kpiPopupTrigger.focus();
    kpiPopupTrigger = null;
  }

  function handleKpiPopupKeydown(event) {
    if (event.key === 'Escape') closeKpiDetails();
  }

  function formatPopupDate(value) {
    const date = parseDate(value);
    return date
      ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
      : '—';
  }

  function getKpiPopupRows(metric) {
    const customersById = new Map(state.customers.map(customer => [String(customer.id), customer]));
    return metric.rows.map(({ order: sourceOrder, purchaseOrder }) => {
      const order = sourceOrder || {};
      const quantity = purchaseOrder
        ? Number(purchaseOrder.total_quantity) || 0
        : orderQuantity(order);
      const fobValue = orderFOBValue(
        order,
        customersById.get(String(order.customer_id || '')),
        purchaseOrder ? purchaseOrder.total_quantity : undefined
      );
      return {
        buyer: order.buyer_name || order.customer_name || order.customer || '—',
        style: order.style_number || order.style_name || '—',
        poNumber: purchaseOrder?.po_number || '—',
        quantity,
        fobAmount: fobValue?.amount ?? null,
        currency: fobValue?.currency || '—',
        fobValue: fobValue ? `${fobValue.currency} ${compactNumber(fobValue.amount)}` : '—',
        pcd: formatPopupDate(order.est_pcd_date),
        fobDate: formatPopupDate(purchaseOrder?.fob_date || order.fob_date),
        exFactoryDate: formatPopupDate(purchaseOrder?.ex_factory_date),
        status: purchaseOrder?.status || stage(order) || '—'
      };
    });
  }

  function kpiPopupExportFilePart(label) {
    return String(label || 'KPI')
      .replace(/[^a-z0-9_-]+/gi, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'KPI';
  }

  function exportKpiDetailsExcel(metric) {
    if (!window.XLSX?.utils
      || typeof window.XLSX.utils.book_new !== 'function'
      || typeof window.XLSX.utils.aoa_to_sheet !== 'function'
      || typeof window.XLSX.utils.book_append_sheet !== 'function'
      || typeof window.XLSX.writeFile !== 'function') {
      window.showAppNotification?.('Excel export is unavailable because the workbook library did not load.', 'error');
      return;
    }

    try {
      const rows = getKpiPopupRows(metric);
      const generatedAt = new Date();
      const headers = [
        'Buyer', 'Style', 'PO Number', 'Quantity (pcs)', 'FOB Value', 'Currency',
        'PCD', 'FOB Date', 'Ex-Factory', 'Status'
      ];
      const data = rows.length
        ? rows.map(row => [
          row.buyer,
          row.style,
          row.poNumber,
          row.quantity,
          row.fobAmount ?? '',
          row.currency === '—' ? '' : row.currency,
          row.pcd === '—' ? '' : row.pcd,
          row.fobDate === '—' ? '' : row.fobDate,
          row.exFactoryDate === '—' ? '' : row.exFactoryDate,
          row.status
        ])
        : [['No records match this KPI right now.']];
      const sheetRows = [
        [`${metric.label} · KPI Details`],
        ['Generated', generatedAt.toLocaleString()],
        ['Summary', metric.detail],
        [],
        headers,
        ...data
      ];
      const worksheet = window.XLSX.utils.aoa_to_sheet(sheetRows);
      worksheet['!cols'] = [
        { wch: 26 }, { wch: 22 }, { wch: 22 }, { wch: 16 }, { wch: 18 },
        { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }
      ];
      worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
      worksheet['!freeze'] = { xSplit: 0, ySplit: 5 };
      if (rows.length) {
        worksheet['!autofilter'] = { ref: `A5:J${sheetRows.length}` };
      }
      const workbook = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(workbook, worksheet, 'KPI Details');
      workbook.Props = {
        Title: `${metric.label} KPI Details`,
        Subject: metric.detail,
        Author: 'Garment ERP',
        CreatedDate: generatedAt
      };
      window.XLSX.writeFile(
        workbook,
        `${kpiPopupExportFilePart(metric.label)}_Details_${generatedAt.toISOString().slice(0, 10)}.xlsx`
      );
      window.showAppNotification?.(`Downloaded ${metric.label} Excel details.`, 'success');
    } catch (error) {
      window.showAppNotification?.(
        `Excel details could not be exported: ${error instanceof Error ? error.message : 'Please try again.'}`,
        'error'
      );
    }
  }

  function exportKpiDetailsPdf(metric) {
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) {
      window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
      return;
    }

    try {
      const report = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      if (typeof report.autoTable !== 'function') {
        window.showAppNotification?.('PDF export is unavailable because the table plugin did not load.', 'error');
        return;
      }
      const rows = getKpiPopupRows(metric);
      const generatedAt = new Date();
      const headers = [
        'Buyer', 'Style', 'PO Number', 'Quantity (pcs)', 'FOB Value', 'Currency',
        'PCD', 'FOB Date', 'Ex-Factory', 'Status'
      ];
      report.setFont('helvetica', 'bold');
      report.setFontSize(14);
      report.text(`${metric.label} · Details`, 14, 15);
      report.setFont('helvetica', 'normal');
      report.setFontSize(8.5);
      report.text(`Generated ${generatedAt.toLocaleDateString()} · ${rows.length.toLocaleString()} matching records`, 14, 21);
      if (rows.length) {
        report.autoTable({
          startY: 27,
          head: [headers],
          body: rows.map(row => [
            row.buyer,
            row.style,
            row.poNumber,
            `${row.quantity.toLocaleString()} pcs`,
            row.fobAmount === null ? '—' : row.fobAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
            row.currency,
            row.pcd,
            row.fobDate,
            row.exFactoryDate,
            row.status
          ]),
          theme: 'grid',
          styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
          headStyles: { fillColor: [15, 23, 42], fontSize: 7 },
          bodyStyles: { fontSize: 7 }
        });
      } else {
        report.text('No records match this KPI right now.', 14, 33);
      }
      report.save(
        `${kpiPopupExportFilePart(metric.label)}_Details_${generatedAt.toISOString().slice(0, 10)}.pdf`
      );
      window.showAppNotification?.(`Downloaded ${metric.label} PDF details.`, 'success');
    } catch (error) {
      window.showAppNotification?.(
        `PDF details could not be exported: ${error instanceof Error ? error.message : 'Please try again.'}`,
        'error'
      );
    }
  }

  function openKpiDetails(metricId, trigger) {
    const metric = state.kpiMetrics.find(item => item.id === metricId);
    if (!metric) return;
    closeKpiDetails();
    kpiPopupTrigger = trigger;
    kpiPopupPreviousOverflow = document.body.style.overflow;

    const popup = document.createElement('div');
    popup.id = 'homeKpiDetailsPopup';
    popup.className = 'home-kpi-popup';
    popup.setAttribute('role', 'presentation');
    const dialog = document.createElement('section');
    dialog.className = 'home-kpi-popup__dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'homeKpiDetailsTitle');

    const header = document.createElement('header');
    header.className = 'home-kpi-popup__header';
    const heading = document.createElement('div');
    const title = document.createElement('h2');
    title.id = 'homeKpiDetailsTitle';
    title.textContent = metric.label;
    const description = document.createElement('p');
    description.textContent = `${metric.rows.length.toLocaleString()} matching records · ${metric.detail}`;
    heading.append(title, description);
    const headerActions = document.createElement('div');
    headerActions.className = 'home-kpi-popup__header-actions';
    const pdfButton = document.createElement('button');
    pdfButton.type = 'button';
    pdfButton.className = 'home-kpi-popup__export-button home-kpi-popup__export-button--pdf';
    pdfButton.innerHTML = '<i class="fas fa-file-pdf" aria-hidden="true"></i><span>PDF</span>';
    pdfButton.setAttribute('aria-label', `Export ${metric.label} details as PDF`);
    pdfButton.addEventListener('click', () => exportKpiDetailsPdf(metric));
    const excelButton = document.createElement('button');
    excelButton.type = 'button';
    excelButton.className = 'home-kpi-popup__export-button home-kpi-popup__export-button--excel';
    excelButton.innerHTML = '<i class="fas fa-file-excel" aria-hidden="true"></i><span>Excel</span>';
    excelButton.setAttribute('aria-label', `Export ${metric.label} details as Excel`);
    excelButton.addEventListener('click', () => exportKpiDetailsExcel(metric));
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'home-kpi-popup__close';
    closeButton.setAttribute('aria-label', 'Close KPI details');
    closeButton.textContent = '×';
    closeButton.addEventListener('click', closeKpiDetails);
    headerActions.append(pdfButton, excelButton, closeButton);
    header.append(heading, headerActions);

    const tableWrap = document.createElement('div');
    tableWrap.className = 'home-kpi-popup__table-wrap';
    const table = document.createElement('table');
    const tableHead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    [
      'Buyer', 'Style', 'PO Number', 'Quantity (pcs)', 'FOB Value', 'Currency',
      'PCD', 'FOB Date', 'Ex-Factory', 'Status'
    ].forEach(label => {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      headerRow.appendChild(cell);
    });
    tableHead.appendChild(headerRow);
    const tableBody = document.createElement('tbody');
    const records = getKpiPopupRows(metric);
    records.forEach(item => {
      const row = document.createElement('tr');
      [
        item.buyer,
        item.style,
        item.poNumber,
        item.quantity.toLocaleString('en-IN'),
        item.fobAmount === null ? '—' : item.fobAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 }),
        item.currency,
        item.pcd,
        item.fobDate,
        item.exFactoryDate,
        item.status
      ].forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.appendChild(cell);
      });
      tableBody.appendChild(row);
    });
    if (!records.length) {
      const emptyRow = document.createElement('tr');
      const emptyCell = document.createElement('td');
      emptyCell.colSpan = 10;
      emptyCell.className = 'home-kpi-popup__empty';
      emptyCell.textContent = 'No records match this KPI right now.';
      emptyRow.appendChild(emptyCell);
      tableBody.appendChild(emptyRow);
    }
    table.append(tableHead, tableBody);
    tableWrap.appendChild(table);
    dialog.append(header, tableWrap);
    popup.appendChild(dialog);
    popup.addEventListener('click', event => {
      if (event.target === popup) closeKpiDetails();
    });
    document.body.appendChild(popup);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKpiPopupKeydown);
    closeButton.focus();
  }

  function resolveAssignment(order, profilesById) {
    const profileId = [...idFields, ...nameFields].map(field => order[field]).find(value =>
      typeof value === 'string' && uuidPattern.test(value.trim())
    );
    if (profileId) {
      const normalizedProfileId = profileId.trim();
      const profile = profilesById.get(normalizedProfileId);
      const name = profile?.full_name
        || [profile?.first_name, profile?.last_name].filter(Boolean).join(' ')
        || profile?.name
        || profile?.email
        || nameFields.map(field => order[field]).find(value =>
          typeof value === 'string' && value.trim() && !uuidPattern.test(value.trim())
        );
      return {
        key: `profile:${normalizedProfileId}`,
        name: name || `Assigned user · ${profileId.slice(0, 8)}`
      };
    }

    const directName = [...nameFields, ...idFields].map(field => order[field]).find(value =>
      typeof value === 'string' && value.trim() && !uuidPattern.test(value.trim())
    );
    if (directName) {
      const name = directName.trim();
      return { key: `name:${name.toLowerCase()}`, name };
    }
    return { key: 'unassigned', name: 'Unassigned' };
  }

  function addToSet(set, value) {
    const name = String(value || '').trim();
    if (name) set.add(name);
  }

  function normalizeKey(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function customerName(customer) {
    return String(customer?.name || customer?.customer_name || customer?.company_name || '').trim();
  }

  function customerTeam(customer) {
    return String(customer?.team_name || customer?.team || customer?.sales_team || customer?.merchandising_team || '').trim();
  }

  function customerLookups(customers) {
    const byId = new Map();
    const byName = new Map();
    (customers || []).forEach(customer => {
      if (customer.id) byId.set(String(customer.id), customer);
      const name = normalizeKey(customerName(customer));
      if (name && !byName.has(name)) byName.set(name, customer);
    });
    return { byId, byName };
  }

  function buildTeamLookups(marketingPlan) {
    const activeTeams = new Map((marketingPlan?.teams || [])
      .filter(team => team.is_active !== false)
      .map(team => [String(team.id), String(team.name || '').trim()])
      .filter(([, name]) => name));
    const teams = [...activeTeams].map(([id, name]) => ({
      id,
      key: `team:${normalizeKey(name)}`,
      name
    }));
    const teamByCustomerDepartment = new Map();
    const teamByDepartment = new Map();
    (marketingPlan?.teamDepartments || []).forEach(assignment => {
      const teamName = activeTeams.get(String(assignment.team_group_id || ''));
      if (!teamName) return;
      const key = `${String(assignment.customer_id || '')}::${String(assignment.department_id || '')}`;
      const team = {
        key: `team:${normalizeKey(teamName)}`,
        name: teamName
      };
      teamByCustomerDepartment.set(key, team);
      teamByDepartment.set(String(assignment.department_id || ''), team);
    });

    const departmentIdsByCustomerName = new Map();
    (marketingPlan?.departments || []).filter(department => department.is_active !== false).forEach(department => {
      const key = `${String(department.customer_id || '')}::${normalizeKey(department.name)}`;
      if (!key.endsWith('::')) {
        departmentIdsByCustomerName.set(
          key,
          departmentIdsByCustomerName.has(key) ? '' : String(department.id || '')
        );
      }
    });
    return { teams, teamByCustomerDepartment, teamByDepartment, departmentIdsByCustomerName };
  }

  function resolveCustomerTeam(customer, customerId, departmentId, departmentName, teamLookups) {
    let resolvedDepartmentId = String(departmentId || '');
    if (!resolvedDepartmentId && departmentName) {
      resolvedDepartmentId = teamLookups?.departmentIdsByCustomerName
        .get(`${customerId}::${normalizeKey(departmentName)}`) || '';
    }
    const assignedTeam = resolvedDepartmentId
      ? teamLookups?.teamByCustomerDepartment.get(`${customerId}::${resolvedDepartmentId}`)
        || teamLookups?.teamByDepartment.get(resolvedDepartmentId)
      : null;
    if (assignedTeam) return assignedTeam;
    const name = customerTeam(customer) || 'Unassigned';
    return { key: `team:${normalizeKey(name)}`, name };
  }

  function resolveTeam(order, customersById, customersByName, teamLookups) {
    const customerId = String(order.customer_id || order.customerId || '');
    const buyerName = order.buyer_name || order.customer_name || order.customer || '';
    const customer = customersById.get(customerId) || customersByName.get(normalizeKey(buyerName));
    return resolveCustomerTeam(
      customer,
      String(customer?.id || customerId),
      order.department_id,
      order.department || order.department_name,
      teamLookups
    );
  }

  function taDateValue(value) {
    const date = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
  }

  function taAddDays(value, days) {
    const date = taDateValue(value);
    if (!date) return '';
    const result = new Date(`${date}T00:00:00Z`);
    result.setUTCDate(result.getUTCDate() + Number(days));
    return result.toISOString().slice(0, 10);
  }

  function taToday(now = new Date()) {
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
  }

  function getOverdueTAMilestoneTasks(data, now = new Date()) {
    if (!data) return [];
    const currentDay = taToday(now);
    const statuses = new Map((data.statuses || []).map(saved => [
      `${saved.style_order_id}:${saved.milestone_definition_id}`,
      saved
    ]));
    const typeByValue = new Map();
    (data.styleTypes || []).forEach(styleType => {
      [styleType.code, styleType.name].forEach(value => {
        const key = normalizeKey(value);
        if (key) typeByValue.set(key, styleType);
      });
    });
    const profilesById = new Map((data.profiles || []).map(profile => [profile.id, profile]));
    const buyersById = new Map((data.buyers || []).map(buyer => [buyer.id, buyer]));
    const departmentsById = new Map((data.buyerDepartments || []).map(department => [department.id, department]));
    const companyDepartmentsById = new Map((data.departments || []).map(department => [department.id, department]));
    const eventsByKey = new Map();
    (data.events || []).forEach(event => {
      const key = `${event.style_order_id}:${event.milestone_definition_id}`;
      if (!eventsByKey.has(key)) eventsByKey.set(key, []);
      eventsByKey.get(key).push(event);
    });
    const tasks = [];

    (data.orders || []).forEach(order => {
      if (!['confirmed', 'complete', 'completed'].includes(String(order.order_stage || '').trim().toLowerCase())) return;
      const styleType = typeByValue.get(normalizeKey(order.style_type));
      if (!styleType || !order.customer_id) return;
      const matchingCards = (data.cards || []).filter(card =>
        card.customer_id === order.customer_id
        && card.style_type_id === styleType.id
        && card.status === 'active'
      );
      const card = matchingCards.find(item => item.department_id && item.department_id === order.department_id)
        || matchingCards.find(item => !item.department_id);
      if (!card) return;

      (card.milestones || []).forEach(rule => {
        const saved = statuses.get(`${order.id}:${rule.milestone_definition_id}`) || null;
        const savedStatus = saved?.status || 'pending';
        if (['completed', 'not_applicable', 'blocked', 'in_progress'].includes(savedStatus)) return;
        const referenceDate = rule.reference_date === 'FOB Date' ? order.fob_date : order.est_pcd_date;
        const computedTargetDate = taAddDays(
          referenceDate,
          (rule.direction === 'before' ? -1 : 1) * Number(rule.offset_days)
        );
        const targetDate = taDateValue(saved?.target_date_override) || computedTargetDate;
        if (!targetDate || targetDate >= currentDay) return;

        let departmentId = order.department_id || '';
        if (!departmentId) {
          const departmentName = normalizeKey(order.department);
          const matches = (data.buyerDepartments || []).filter(department =>
            department.customer_id === order.customer_id
            && normalizeKey(department.name) === departmentName
          );
          if (matches.length === 1) departmentId = matches[0].id;
        }
        const assignment = (data.assignments || []).find(item =>
          item.task_type === 'milestone'
          && item.task_id === rule.milestone_definition_id
          && item.customer_id === order.customer_id
          && item.department_id === departmentId
        ) || null;
        const assigneeId = assignment?.assignee_user_id || saved?.assignee_user_id || '';
        const profile = profilesById.get(assigneeId);
        const owner = profile?.full_name || assignment?.assignee_name || (assigneeId ? 'Assigned user' : 'Unassigned');
        const activityKey = `${order.id}:${rule.milestone_definition_id}`;
        const history = (eventsByKey.get(activityKey) || [])
          .slice()
          .sort((left, right) => String(left.created_at || '').localeCompare(String(right.created_at || '')))
          .map(event => ({
            date: event.created_at || '',
            status: String(event.status || '').replace(/_/g, ' '),
            targetDate: event.target_date || '',
            completedOn: event.completed_on || '',
            assignee: profilesById.get(event.assignee_user_id)?.full_name || '',
            updatedBy: profilesById.get(event.created_by)?.full_name || (event.created_by ? 'Company user' : ''),
            comment: event.comment || ''
          }));
        const responsibleDepartmentId = assignment?.responsible_department_id
          || rule.responsible_department_id
          || '';
        tasks.push({
          styleOrderId: order.id,
          milestoneId: rule.milestone_definition_id,
          assigneeId,
          owner,
          milestone: rule.name || 'Unnamed task',
          category: rule.category || '',
          description: rule.description || '',
          style: order.style_number || order.style_name || 'Unnamed style',
          styleName: order.style_name || '',
          styleType: styleType.name || styleType.code || '',
          buyer: buyersById.get(order.customer_id)?.name || order.customer || 'Buyer unavailable',
          buyerId: order.customer_id,
          department: departmentsById.get(departmentId)?.name || order.department || '',
          responsibleDepartment: companyDepartmentsById.get(responsibleDepartmentId)?.name
            || rule.departmentName
            || '',
          color: order.color || '',
          season: order.season || '',
          orderStage: order.order_stage || '',
          pcdDate: order.est_pcd_date || '',
          fobDate: order.fob_date || '',
          confirmationDate: order.order_confirmation_date || '',
          referenceDate: referenceDate || '',
          computedTargetDate,
          targetDate,
          daysOverdue: Math.round((Date.parse(`${currentDay}T00:00:00Z`) - Date.parse(`${targetDate}T00:00:00Z`)) / 86400000),
          direction: rule.direction || '',
          offsetDays: Number(rule.offset_days) || 0,
          history
        });
      });
    });

    return tasks.sort((left, right) =>
      right.daysOverdue - left.daysOverdue
      || left.owner.localeCompare(right.owner)
      || left.style.localeCompare(right.style)
      || left.milestone.localeCompare(right.milestone)
    );
  }

  function getApplicableTAMilestoneActivities(data) {
    if (!data) return [];
    const typeByValue = new Map();
    (data.styleTypes || []).forEach(styleType => {
      [styleType.code, styleType.name].forEach(value => {
        const key = normalizeKey(value);
        if (key) typeByValue.set(key, styleType);
      });
    });
    const activities = new Map();
    (data.orders || []).forEach(order => {
      if (!['confirmed', 'complete', 'completed'].includes(String(order.order_stage || '').trim().toLowerCase())) return;
      const styleType = typeByValue.get(normalizeKey(order.style_type));
      if (!styleType || !order.customer_id) return;
      const matchingCards = (data.cards || []).filter(card =>
        card.customer_id === order.customer_id
        && card.style_type_id === styleType.id
        && card.status === 'active'
      );
      const card = matchingCards.find(item => item.department_id && item.department_id === order.department_id)
        || matchingCards.find(item => !item.department_id);
      if (!card) return;
      (card.milestones || []).forEach(rule => {
        const id = String(rule.milestone_definition_id || normalizeKey(rule.name));
        if (!activities.has(id)) activities.set(id, { id, name: rule.name || 'Unnamed task' });
      });
    });
    return [...activities.values()].sort((first, second) => first.name.localeCompare(second.name));
  }

  function monthKey(value) {
    const match = /^(\d{4})-(\d{2})/.exec(String(value || ''));
    return match ? `${match[1]}-${match[2]}` : '';
  }

  function shiftMonth(month, offset) {
    const [year, monthNumber] = month.split('-').map(Number);
    const date = new Date(year, monthNumber - 1 + offset, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function rollingMarketingMonths(now = new Date()) {
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return Array.from({ length: 12 }, (_, index) => shiftMonth(currentMonth, index - 6));
  }

  function marketingOrderMonth(order, fields) {
    const value = fields.map(field => order[field]).find(item => item !== null && item !== undefined && item !== '');
    return monthKey(value);
  }

  function teamPerformanceOrderMonth(order) {
    if (stage(order) === 'confirmed') {
      return marketingOrderMonth(order, ['fob_date', 'ex_factory_date', 'est_pcd_date']);
    }
    if (isActiveEnquiry(order)) {
      return marketingOrderMonth(order, [
        'expected_confirmation_date',
        'expected_confirm_date',
        'estimated_confirmation_date',
        'confirmation_date',
        'confirm_date',
        'fob_date',
        'est_pcd_date',
        'order_confirmation_date',
        'created_at'
      ]);
    }
    return '';
  }

  function teamPerformanceMonths(financialYear, period) {
    const year = Number(financialYear);
    if (!Number.isInteger(year)) return [];
    if (period === 'FY') {
      return Array.from({ length: 12 }, (_, index) => {
        const date = new Date(Date.UTC(year, 3 + index, 1));
        return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      });
    }
    const quarterStartMonth = { Q1: 3, Q2: 6, Q3: 9, Q4: 0 }[period];
    if (quarterStartMonth === undefined) return [];
    const startYear = period === 'Q4' ? year + 1 : year;
    return Array.from({ length: 3 }, (_, index) => {
      const date = new Date(Date.UTC(startYear, quarterStartMonth + index, 1));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    });
  }

  function financialYearStartFromMonth(month) {
    const [yearText, monthText] = String(month || '').split('-');
    const year = Number(yearText);
    const monthNumber = Number(monthText);
    if (!Number.isInteger(year) || !Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) return null;
    return monthNumber >= 4 ? year : year - 1;
  }

  function createTeamGroup(team) {
    return {
      key: team.key,
      name: team.name,
      buyers: new Set(),
      bookedOrders: 0,
      bookedPcs: 0,
      enquiries: 0,
      enquiryPcs: 0,
      shippedPcs: 0,
      shippedOrders: 0,
      pendingPOs: 0,
      pendingPOPcs: 0,
      airShipments: 0,
      onTimeDeliveries: 0,
      deliveriesWithDates: 0,
      confirmedPcs: 0,
      styleValueByCurrency: {},
      marketing: {
        offered: 0,
        booked: 0,
        bookedStyles: new Set(),
        enquiries: 0,
        enquiryStyles: new Set(),
        styleValueByCurrency: {},
        hasData: false
      }
    };
  }

  function aggregateMarketingPlan(orders, customers, marketingPlan, months = rollingMarketingMonths()) {
    const customersById = new Map((customers || []).map(customer => [String(customer.id || ''), customer]));
    const planGroups = new Map();
    const targetsByPeriod = new Map();
    const monthSet = new Set(months);
    const teamLookups = buildTeamLookups(marketingPlan);
    const ensureGroup = team => {
      if (!planGroups.has(team.key)) planGroups.set(team.key, createTeamGroup(team));
      return planGroups.get(team.key);
    };

    (marketingPlan?.targets || []).forEach(target => {
      const key = [
        String(target.customer_id || ''),
        String(target.department_id || ''),
        monthKey(target.target_month)
      ].join('::');
      if (!targetsByPeriod.has(key)) targetsByPeriod.set(key, []);
      targetsByPeriod.get(key).push(target);
    });

    (customers || []).filter(customer => customer.id).forEach(customer => {
      const customerDepartments = (marketingPlan?.departments || []).filter(department =>
        String(department.customer_id || '') === String(customer.id) && department.is_active !== false
      );
      const departments = customerDepartments.length ? customerDepartments : [null];
      departments.forEach(department => {
        const customerId = String(customer.id);
        const departmentId = String(department?.id || '');
        const team = resolveCustomerTeam(
          customer,
          customerId,
          departmentId,
          department?.name,
          teamLookups
        );
        months.forEach(month => {
          const targets = targetsByPeriod.get(`${customerId}::${departmentId}::${month}`);
          let offered = null;
          if (targets) {
            offered = targets.reduce((sum, target) => sum + (Number(target.offered_quantity) || 0), 0);
          } else {
            const monthlyCapacity = Number(department?.monthly_capacity);
            if (Number.isFinite(monthlyCapacity) && monthlyCapacity > 0) offered = monthlyCapacity;
          }
          if (offered === null) return;
          const group = ensureGroup(team);
          group.marketing.offered += offered;
          addToSet(group.buyers, customerName(customer));
          if (offered > 0) group.marketing.hasData = true;
        });
      });
    });

    const { byName: customersByName } = customerLookups(customers);
    (orders || []).forEach(order => {
      const enquiry = isActiveEnquiry(order);
      const confirmed = stage(order) === 'confirmed';
      if (!enquiry && !confirmed) return;
      const month = confirmed
        ? marketingOrderMonth(order, ['fob_date', 'ex_factory_date', 'est_pcd_date'])
        : marketingOrderMonth(order, [
          'expected_confirmation_date',
          'expected_confirm_date',
          'estimated_confirmation_date',
          'confirmation_date',
          'confirm_date',
          'fob_date',
          'est_pcd_date',
          'order_confirmation_date',
          'created_at'
        ]);
      if (!monthSet.has(month)) return;

      const team = resolveTeam(order, customersById, customersByName, teamLookups);
      const group = ensureGroup(team);
      addToSet(group.buyers, order.buyer_name || order.customer_name || order.customer);
      const orderKey = String(order.id || order.style_number || order.style_name || '');
      if (confirmed) {
        group.marketing.booked += orderQuantity(order);
        if (orderKey) group.marketing.bookedStyles.add(orderKey);
        const styleValue = orderFOBValue(order, customersById.get(String(order.customer_id || '')));
        if (styleValue) {
          group.marketing.styleValueByCurrency[styleValue.currency] =
            (group.marketing.styleValueByCurrency[styleValue.currency] || 0) + styleValue.amount;
        }
      } else {
        group.marketing.enquiries += orderQuantity(order);
        if (orderKey) group.marketing.enquiryStyles.add(orderKey);
      }
      group.marketing.hasData = true;
    });

    return [...planGroups.values()].filter(group => group.marketing.hasData).map(group => {
      group.marketing.bookedStyles = group.marketing.bookedStyles.size;
      group.marketing.enquiryStyles = group.marketing.enquiryStyles.size;
      group.marketing.openCapacity =
        group.marketing.offered - group.marketing.booked - group.marketing.enquiries;
      group.marketing.performance = group.marketing.offered > 0
        ? (group.marketing.booked + group.marketing.enquiries) / group.marketing.offered * 100
        : null;
      return group;
    });
  }

  function aggregate(orders, purchaseOrders, customers, marketingPlan, months = rollingMarketingMonths()) {
    const { byId: customersById, byName: customersByName } = customerLookups(customers);
    const teamLookups = buildTeamLookups(marketingPlan);
    const groups = new Map();
    const teamByOrderId = new Map();
    const orderById = new Map();

    (orders || []).forEach(order => {
      const enquiry = isActiveEnquiry(order);
      const confirmed = stage(order) === 'confirmed';
      if (!enquiry && !confirmed) return;
      const team = resolveTeam(order, customersById, customersByName, teamLookups);
      teamByOrderId.set(order.id, team);
      orderById.set(String(order.id), order);
      if (!groups.has(team.key)) {
        groups.set(team.key, createTeamGroup(team));
      }

      const group = groups.get(team.key);
      addToSet(group.buyers, order.buyer_name || order.customer_name || order.customer);
      if (enquiry) {
        group.enquiries += 1;
        group.enquiryPcs += orderQuantity(order);
      }
      if (!confirmed) return;

      group.bookedOrders += 1;
      group.confirmedPcs += orderQuantity(order);
      group.bookedPcs += orderQuantity(order);
      const styleValue = orderFOBValue(order, customersById.get(String(order.customer_id || '')));
      if (styleValue) {
        group.styleValueByCurrency[styleValue.currency] =
          (group.styleValueByCurrency[styleValue.currency] || 0) + styleValue.amount;
      }

      const shippedPcs = shippedQuantity(order);
      group.shippedPcs += shippedPcs;
      if (shippedPcs > 0) group.shippedOrders += 1;
      const shippedDate = parseDate(order.shipped_date);
      const promisedDate = parseDate(order.fob_date);
      if (shippedDate && promisedDate) {
        group.deliveriesWithDates += 1;
        if (shippedDate <= promisedDate) group.onTimeDeliveries += 1;
      }
    });

    (purchaseOrders || []).forEach(purchaseOrder => {
      const order = orderById.get(String(purchaseOrder.style_order_id || ''));
      if (!order || stage(order) !== 'confirmed') return;
      const team = teamByOrderId.get(order.id);
      const group = groups.get(team.key);
      const quantity = Number(purchaseOrder.total_quantity);
      const poQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
      if (!order.shipped_date) {
        group.pendingPOs += 1;
        group.pendingPOPcs += poQuantity;
      }
      if (String(purchaseOrder.transport_mode || '').toLowerCase() === 'air') {
        group.airShipments += 1;
      }
    });

    aggregateMarketingPlan(orders, customers, marketingPlan, months).forEach(marketingGroup => {
      const group = groups.get(marketingGroup.key) || createTeamGroup(marketingGroup);
      group.marketing = marketingGroup.marketing;
      marketingGroup.buyers.forEach(buyer => addToSet(group.buyers, buyer));
      groups.set(group.key, group);
    });

    return [...groups.values()].map(group => {
      group.buyers = [...group.buyers].sort((first, second) => first.localeCompare(second));
      group.onTimeRate = group.deliveriesWithDates
        ? Math.round((group.onTimeDeliveries / group.deliveriesWithDates) * 100)
        : null;
      group.orderToShipRate = group.confirmedPcs
        ? Math.round((group.shippedPcs / group.confirmedPcs) * 100)
        : null;
      return group;
    }).sort((first, second) =>
      second.bookedPcs - first.bookedPcs || first.name.localeCompare(second.name)
    );
  }

  function selectedPpmTeamKey() {
    return document.getElementById('homePpmTeamFilter')?.value || '';
  }

  function aggregateCategoryBuyerOrders(orders, customers) {
    const { byId: customersById, byName: customersByName } = customerLookups(customers);
    const categories = new Map();
    (orders || []).filter(order => stage(order) === 'confirmed').forEach(order => {
      const customer = customersById.get(String(order.customer_id || ''))
        || customersByName.get(normalizeKey(order.buyer_name || order.customer_name || order.customer));
      const categoryName = String(order.product_category || '').trim() || 'Uncategorized';
      const categoryKey = normalizeKey(categoryName);
      const buyerName = String(
        order.buyer_name || order.customer_name || order.customer || customerName(customer) || 'Buyer unavailable'
      ).trim();
      const buyerKey = normalizeKey(buyerName);
      if (!categories.has(categoryKey)) {
        categories.set(categoryKey, {
          key: categoryKey,
          name: categoryName,
          pcs: 0,
          orders: 0,
          styleValueByCurrency: {},
          buyers: new Map()
        });
      }
      const category = categories.get(categoryKey);
      if (!category.buyers.has(buyerKey)) {
        category.buyers.set(buyerKey, {
          key: buyerKey,
          name: buyerName,
          pcs: 0,
          orders: 0,
          styleValueByCurrency: {}
        });
      }
      const buyer = category.buyers.get(buyerKey);
      const quantity = orderQuantity(order);
      category.pcs += quantity;
      category.orders += 1;
      buyer.pcs += quantity;
      buyer.orders += 1;
      const value = orderFOBValue(order, customer);
      if (value) {
        category.styleValueByCurrency[value.currency] =
          (category.styleValueByCurrency[value.currency] || 0) + value.amount;
        buyer.styleValueByCurrency[value.currency] =
          (buyer.styleValueByCurrency[value.currency] || 0) + value.amount;
      }
    });

    return [...categories.values()].map(category => ({
      ...category,
      buyers: [...category.buyers.values()].sort((first, second) =>
        second.pcs - first.pcs || first.name.localeCompare(second.name)
      )
    })).sort((first, second) =>
      second.pcs - first.pcs || first.name.localeCompare(second.name)
    );
  }

  function toggleCategoryBuyerOrders(event) {
    const target = event.target instanceof Element
      ? event.target.closest('[data-category-toggle]')
      : null;
    if (!target) return;
    const buyerDetails = document.getElementById(target.getAttribute('aria-controls'));
    if (!buyerDetails) {
      window.showAppNotification?.('Buyer details are unavailable. Refresh the dashboard and retry.', 'error');
      return;
    }
    const expanded = target.getAttribute('aria-expanded') === 'true';
    target.setAttribute('aria-expanded', String(!expanded));
    buyerDetails.hidden = expanded;
  }

  function filterPpmTasksByDays(taskRows, filter) {
    if (filter === '30_PLUS') return taskRows.filter(row => row.task.daysOverdue >= 30);
    if (filter === '60_PLUS') return taskRows.filter(row => row.task.daysOverdue >= 60);
    return taskRows;
  }

  function getPpmTaskRows(applyTeamFilter = true) {
    const ordersById = new Map(state.orders.map(order => [String(order.id), order]));
    const { byId: customersById, byName: customersByName } = customerLookups(state.customers);
    const teamKey = selectedPpmTeamKey();

    return state.taOverdueTasks.map(task => {
      const order = ordersById.get(String(task.styleOrderId));
      const team = order
        ? resolveTeam(order, customersById, customersByName, state.teamLookups)
        : { key: 'team:unassigned', name: 'Unassigned' };
      return { task, order, team };
    }).filter(row => {
      if (applyTeamFilter && teamKey && row.team.key !== teamKey) return false;
      return true;
    });
  }

  function aggregatePpmActivities(taskRows, definitions = []) {
    const activities = new Map(definitions.map(definition => [
      String(definition.id),
      {
        id: String(definition.id),
        name: definition.name,
        taskRows: [],
        styles: new Set(),
        teams: new Map(),
        maxDaysOverdue: 0
      }
    ]));
    taskRows.forEach(row => {
      const activityId = String(row.task.milestoneId || normalizeKey(row.task.milestone));
      if (!activities.has(activityId)) {
        activities.set(activityId, {
          id: activityId,
          name: row.task.milestone,
          taskRows: [],
          styles: new Set(),
          teams: new Map(),
          maxDaysOverdue: 0
        });
      }
      const activity = activities.get(activityId);
      activity.taskRows.push(row);
      activity.maxDaysOverdue = Math.max(activity.maxDaysOverdue, Number(row.task.daysOverdue) || 0);
      activity.styles.add(String(row.task.styleOrderId));
      if (!activity.teams.has(row.team.key)) {
        activity.teams.set(row.team.key, {
          key: row.team.key,
          name: row.team.name,
          styles: new Set()
        });
      }
      activity.teams.get(row.team.key).styles.add(String(row.task.styleOrderId));
    });
    return [...activities.values()].sort((first, second) =>
      second.styles.size - first.styles.size || first.name.localeCompare(second.name)
    );
  }

  function populateTeamFilter() {
    const select = document.getElementById('homePpmTeamFilter');
    const selected = select.value;
    const teams = new Map((state.teamLookups?.teams || []).map(team => [team.key, team]));
    state.groups.forEach(group => teams.set(group.key, { key: group.key, name: group.name }));
    getPpmTaskRows(false).forEach(({ team }) => teams.set(team.key, team));
    const options = [...teams.values()]
      .sort((first, second) => first.name.localeCompare(second.name))
      .map(team => `<option value="${escapeHtml(team.key)}">${escapeHtml(team.name)}</option>`);
    select.innerHTML = '<option value="">All Teams</option>' + options.join('');
    if (teams.has(selected)) select.value = selected;
  }

  function metricCell(value, detail) {
    return `<span class="home-performance-matrix__metric"><strong>${escapeHtml(value)}</strong><small>${escapeHtml(detail)}</small></span>`;
  }

  function teamCell(group) {
    return `<span class="home-performance-matrix__team"><strong>${escapeHtml(group.name)}</strong><small>${group.buyers.length.toLocaleString()} buyers</small></span>`;
  }

  function populateTeamPerformanceFilters() {
    const yearSelect = document.getElementById('homePerformanceFY');
    const selectedYear = yearSelect.value;
    const currentYear = financialYearStartFromMonth(dateOnly(new Date()).slice(0, 7));
    const years = new Set([currentYear]);
    state.orders.forEach(order => {
      const startYear = financialYearStartFromMonth(teamPerformanceOrderMonth(order));
      if (startYear !== null) years.add(startYear);
    });
    (state.marketingPlan?.targets || []).forEach(target => {
      const startYear = financialYearStartFromMonth(monthKey(target.target_month));
      if (startYear !== null) years.add(startYear);
    });

    yearSelect.innerHTML = [...years].sort((first, second) => second - first).map(year =>
      `<option value="${year}">FY ${year}-${String(year + 1).slice(-2)}</option>`
    ).join('');
    yearSelect.value = years.has(Number(selectedYear)) ? selectedYear : String(currentYear);
  }

  function teamPerformanceSelection() {
    const financialYear = document.getElementById('homePerformanceFY').value;
    const period = document.getElementById('homePerformanceQuarter').value || 'FY';
    const months = teamPerformanceMonths(financialYear, period);
    const selectedMonths = new Set(months);
    const orders = state.orders.filter(order =>
      selectedMonths.has(teamPerformanceOrderMonth(order))
    );
    const yearLabel = `FY ${financialYear}-${String(Number(financialYear) + 1).slice(-2)}`;
    const periodLabel = period === 'FY'
      ? `${yearLabel} · Full FY`
      : `${period} · ${yearLabel}`;
    return {
      groups: aggregate(orders, state.purchaseOrders, state.customers, state.marketingPlan, months),
      periodLabel
    };
  }

  function renderTeamPerformance() {
    const container = document.getElementById('homePerformanceCards');
    if (state.error) {
      container.innerHTML = `<div class="home-performance__message">${escapeHtml(state.error)}</div>`;
      return;
    }
    const { groups, periodLabel } = teamPerformanceSelection();
    if (!groups.length && !state.marketingPlanError) {
      container.innerHTML = `<div class="home-performance__message">No Marketing Plan data or confirmed orders are available for ${escapeHtml(periodLabel)}.</div>`;
      return;
    }

    const marketingGroups = groups.filter(group => group.marketing.hasData);
    const orderGroups = groups.filter(group => group.bookedOrders > 0);
    const total = key => orderGroups.reduce((sum, group) => sum + group[key], 0);
    const marketingTotal = key => marketingGroups.reduce((sum, group) => sum + group.marketing[key], 0);
    const onTimeCount = total('onTimeDeliveries');
    const deliveryCount = total('deliveriesWithDates');
    const shippedPcs = total('shippedPcs');
    const confirmedPcs = total('confirmedPcs');
    const orderToShipRate = confirmedPcs ? Math.round((shippedPcs / confirmedPcs) * 100) : null;
    const marketingTotalLabel = 'All Teams Total';
    const marketingPerformance = marketingTotal('offered') > 0
      ? (marketingTotal('booked') + marketingTotal('enquiries')) / marketingTotal('offered') * 100
      : null;
    const marketingRows = marketingGroups.map(group => `
      <tr>
        <th scope="row">${teamCell(group)}</th>
        <td>${metricCell(`${group.marketing.offered.toLocaleString()} pcs`, 'Offered capacity')}</td>
        <td>${metricCell(`${group.marketing.booked.toLocaleString()} pcs`, `${group.marketing.bookedStyles.toLocaleString()} styles`)}</td>
        <td>${metricCell(`${group.marketing.enquiries.toLocaleString()} pcs`, `${group.marketing.enquiryStyles.toLocaleString()} styles`)}</td>
        <td>${metricCell(formatCurrencyTotals([{ styleValueByCurrency: group.marketing.styleValueByCurrency }]), 'Confirmed FOB value')}</td>
        <td>${metricCell(group.marketing.performance === null ? '—' : `${group.marketing.performance.toFixed(1)}%`,
          'Booked + enquiry / offer')}</td>
      </tr>
    `).join('');
    const marketingTotals = `
      <tr class="home-performance-matrix__total">
        <th scope="row">${escapeHtml(marketingTotalLabel)}</th>
        <td>${metricCell(`${marketingTotal('offered').toLocaleString()} pcs`, 'Offered capacity')}</td>
        <td>${metricCell(`${marketingTotal('booked').toLocaleString()} pcs`, `${marketingTotal('bookedStyles').toLocaleString()} styles`)}</td>
        <td>${metricCell(`${marketingTotal('enquiries').toLocaleString()} pcs`, `${marketingTotal('enquiryStyles').toLocaleString()} styles`)}</td>
        <td>${metricCell(formatCurrencyTotals(marketingGroups.map(group => ({
          styleValueByCurrency: group.marketing.styleValueByCurrency
        }))), 'Confirmed FOB value')}</td>
        <td>${metricCell(marketingPerformance === null ? '—' : `${marketingPerformance.toFixed(1)}%`,
          'Booked + enquiry / offer')}</td>
      </tr>
    `;
    const orderRows = orderGroups.map(group => `
      <tr>
        <th scope="row">${teamCell(group)}</th>
        <td>${metricCell(`${group.shippedPcs.toLocaleString()} pcs`, `${group.shippedOrders.toLocaleString()} styles`)}</td>
        <td>${metricCell(`${group.pendingPOs.toLocaleString()} POs`, `${group.pendingPOPcs.toLocaleString()} pcs`)}</td>
        <td>${metricCell(group.onTimeRate === null ? '—' : `${group.onTimeRate}%`,
          group.deliveriesWithDates ? `${group.onTimeDeliveries}/${group.deliveriesWithDates} orders` : 'No date data')}</td>
        <td>${metricCell(formatCurrencyTotals([group]), 'Confirmed FOB value')}</td>
        <td>${metricCell(group.orderToShipRate === null ? '—' : `${group.orderToShipRate}%`,
          `${group.shippedPcs.toLocaleString()} / ${group.confirmedPcs.toLocaleString()} pcs`)}</td>
      </tr>
    `).join('');
    const orderTotals = `
      <tr class="home-performance-matrix__total">
        <th scope="row">${escapeHtml(marketingTotalLabel)}</th>
        <td>${metricCell(`${shippedPcs.toLocaleString()} pcs`, `${total('shippedOrders').toLocaleString()} styles`)}</td>
        <td>${metricCell(`${total('pendingPOs').toLocaleString()} POs`, `${total('pendingPOPcs').toLocaleString()} pcs`)}</td>
        <td>${metricCell(deliveryCount ? `${Math.round((onTimeCount / deliveryCount) * 100)}%` : '—',
          deliveryCount ? `${onTimeCount}/${deliveryCount} orders` : 'No date data')}</td>
        <td>${metricCell(formatCurrencyTotals(orderGroups), 'Confirmed FOB value')}</td>
        <td>${metricCell(orderToShipRate === null ? '—' : `${orderToShipRate}%`,
          `${shippedPcs.toLocaleString()} / ${confirmedPcs.toLocaleString()} pcs`)}</td>
      </tr>
    `;
    const marketingContent = state.marketingPlanError
      ? `<div class="home-performance__message">${escapeHtml(state.marketingPlanError)}</div>`
      : marketingGroups.length
        ? `<div class="home-performance-matrix__scroll">
            <table>
              <thead><tr><th scope="col">Team</th><th scope="col">Offered</th><th scope="col">Booked</th><th scope="col">Enquiries</th><th scope="col">Style Value</th><th scope="col">Performance</th></tr></thead>
              <tbody>${marketingRows}${marketingTotals}</tbody>
            </table>
          </div>`
        : `<div class="home-performance__message">No Marketing Plan offers, bookings, or enquiries are available for ${escapeHtml(periodLabel)}.</div>`;
    const orderContent = orderGroups.length
      ? `<div class="home-performance-matrix__scroll">
          <table>
            <thead><tr><th scope="col">Team</th><th scope="col">Shipped</th><th scope="col">Pending POs</th><th scope="col">On-Time</th><th scope="col">Style Value</th><th scope="col">Order-to-Ship</th></tr></thead>
            <tbody>${orderRows}${orderTotals}</tbody>
          </table>
        </div>`
      : `<div class="home-performance__message">No confirmed orders are available for ${escapeHtml(periodLabel)}.</div>`;
    container.innerHTML = `
      <article class="home-performance-matrix">
        <div class="home-performance-matrix__header">
          <div><h3>Marketing Plan</h3><p>${escapeHtml(periodLabel)} · Offered capacity, bookings, enquiries, and confirmed FOB value</p></div>
          <span>${marketingGroups.length.toLocaleString()} teams</span>
        </div>
        ${marketingContent}
      </article>
      <article class="home-performance-matrix">
        <div class="home-performance-matrix__header">
          <div><h3>After Order</h3><p>${escapeHtml(periodLabel)} · Shipment, pending PO, FOB value, and delivery performance</p></div>
          <span>${orderGroups.length.toLocaleString()} teams</span>
        </div>
        ${orderContent}
      </article>
    `;
  }

  function renderPpmOverdue() {
    const activityList = document.getElementById('homePpmActivityList');
    const teamGrid = document.getElementById('homePpmTeamBreakdown');
    const summary = document.getElementById('homePpmSummary');
    const scope = document.getElementById('homePpmFilterScope');
    if (!activityList || !teamGrid || !summary || !scope) return;

    if (state.error || state.taError || state.taData?.assignmentError) {
      const error = state.taError || state.taData?.assignmentError || state.error;
      activityList.innerHTML = `<div class="home-performance__message">${escapeHtml(error)}</div>`;
      teamGrid.innerHTML = '';
      summary.textContent = 'Overdue milestone data is unavailable';
      scope.textContent = 'Refresh the dashboard to retry';
      return;
    }

    const allTaskRows = getPpmTaskRows(false);
    const visibleTaskRows = getPpmTaskRows(true);
    const overdueFilter = document.getElementById('homePpmOverdueFilter')?.value || 'ALL_OVERDUE';
    const filteredTaskRows = filterPpmTasksByDays(visibleTaskRows, overdueFilter);
    const activities = aggregatePpmActivities(
      filteredTaskRows,
      overdueFilter === 'ALL_TASKS' ? getApplicableTAMilestoneActivities(state.taData) : []
    );
    const filteredActivities = overdueFilter === 'ALL_TASKS'
      ? activities
      : activities.filter(activity => activity.maxDaysOverdue > 0);
    const selectedTeam = selectedPpmTeamKey();
    const selectedTeamName = selectedTeam
      ? state.groups.find(group => group.key === selectedTeam)?.name
        || state.teamLookups?.teams.find(team => team.key === selectedTeam)?.name
        || [...(state.teamLookups?.teamByCustomerDepartment.values() || [])]
          .find(team => team.key === selectedTeam)?.name
        || allTaskRows.find(row => row.team.key === selectedTeam)?.team.name
        || 'Selected Team'
      : 'All Teams';
    const filterLabels = {
      ALL_OVERDUE: 'All overdue',
      '30_PLUS': '30+ days overdue',
      '60_PLUS': '60+ days overdue',
      ALL_TASKS: 'All tasks (include clear)'
    };
    const totalMatchedStyles = filteredActivities.reduce((total, activity) => total + activity.styles.size, 0);

    summary.textContent = `${totalMatchedStyles.toLocaleString()} overdue style milestones · ${filteredTaskRows.length.toLocaleString()} task records`;
    scope.textContent = `${selectedTeamName} · ${filterLabels[overdueFilter]}`;

    const teamStyles = new Map();
    const teams = new Map((state.teamLookups?.teams || []).map(team => [team.key, team]));
    state.groups.forEach(group => teams.set(group.key, { key: group.key, name: group.name }));
    state.teamLookups?.teamByCustomerDepartment.forEach(team => teams.set(team.key, team));
    allTaskRows.forEach(row => {
      teams.set(row.team.key, row.team);
      if (!teamStyles.has(row.team.key)) teamStyles.set(row.team.key, new Set());
      teamStyles.get(row.team.key).add(String(row.task.styleOrderId));
    });
    const teamRows = [...teams.values()].map(team => ({
      ...team,
      styles: teamStyles.get(team.key)?.size || 0
    })).sort((first, second) =>
      second.styles - first.styles || first.name.localeCompare(second.name)
    );
    const totalTeamStyles = teamRows.reduce((total, team) => total + team.styles, 0);
    teamGrid.innerHTML = teamRows.length
      ? teamRows.map(team => {
        const share = totalTeamStyles ? (team.styles / totalTeamStyles) * 100 : 0;
        const selected = team.key === selectedTeam;
        return `
          <button type="button" class="home-ppm-team${selected ? ' is-selected' : ''}" data-action="filter-team" data-team-key="${escapeHtml(team.key)}">
            <span class="home-ppm-team__top">
              <strong>${escapeHtml(team.name)}</strong>
              <span class="${team.styles ? 'is-overdue' : 'is-clear'}">${team.styles.toLocaleString()} overdue styles</span>
            </span>
            <span class="home-ppm-team__track"><span style="width:${Math.min(100, share)}%"></span></span>
            <span class="home-ppm-team__share">T&amp;A overdue share <strong>${share.toFixed(1)}%</strong></span>
          </button>
        `;
      }).join('')
      : '<div class="home-performance__message">No team assignments are available for overdue activities.</div>';

    if (!filteredActivities.length) {
      activityList.innerHTML = `<div class="home-performance__message">${activities.length
        ? `No activities match the ${filterLabels[overdueFilter]} filter.`
        : 'No T&amp;A milestones match the current team filter.'}</div>`;
      return;
    }

    activityList.innerHTML = filteredActivities.map(activity => {
      const teamLabels = (selectedTeam
        ? teamRows.filter(team => team.key === selectedTeam)
        : teamRows.filter(team => activity.teams.has(team.key)))
        .map(team => `${escapeHtml(team.name)}: ${(activity.teams.get(team.key)?.styles.size || 0).toLocaleString()}`)
        .join(' · ');
      const overdueLabel = activity.maxDaysOverdue
        ? `${activity.maxDaysOverdue} days max overdue`
        : 'No overdue days';
      const exportButton = activity.taskRows.length
        ? `<span class="home-ppm-activity__export" aria-label="Download Excel details"><i class="fas fa-file-excel" aria-hidden="true"></i><small>XLSX</small></span>`
        : '<span class="home-ppm-activity__export is-disabled" aria-label="No overdue task details"><i class="fas fa-file-excel" aria-hidden="true"></i><small>—</small></span>';
      return `
        <button type="button" class="home-ppm-activity" data-action="export-ppm-activity" data-activity-id="${escapeHtml(activity.id)}"${activity.taskRows.length ? '' : ' disabled'}>
          <span class="home-ppm-activity__main">
            <strong>${escapeHtml(activity.name)}</strong>
            <small>${teamLabels || 'No overdue styles in this activity'}</small>
          </span>
          <span class="home-ppm-activity__count">${activity.styles.size.toLocaleString()} styles · ${escapeHtml(overdueLabel)}</span>
          ${exportButton}
        </button>
      `;
    }).join('');
  }

  function renderCategoryBuyerOrders() {
    const container = document.getElementById('homeCategoryBuyerOrderSummary');
    if (!container) return;
    if (state.error) {
      container.innerHTML = `<div class="home-performance__message">${escapeHtml(state.error)}</div>`;
      return;
    }

    const categories = aggregateCategoryBuyerOrders(state.orders, state.customers);
    if (!categories.length) {
      container.innerHTML = '<div class="home-performance__message">No confirmed orders are available by product category.</div>';
      return;
    }

    const totalPcs = categories.reduce((total, category) => total + category.pcs, 0);
    const totalOrders = categories.reduce((total, category) => total + category.orders, 0);
    const categoryContent = categories.map((category, index) => `
      <section class="home-category-order-summary__category">
        <button type="button" class="home-category-order-summary__toggle"
          data-category-toggle="${index}" aria-expanded="false"
          aria-controls="homeCategoryBuyerDetails-${index}">
          <div>
            <strong>${escapeHtml(category.name)}</strong>
            <small>${category.buyers.length.toLocaleString()} buyers · ${category.orders.toLocaleString()} confirmed orders</small>
          </div>
          <div class="home-category-order-summary__category-total">
            <strong>${compactNumber(category.pcs)} pcs</strong>
            <small>${escapeHtml(formatCurrencyTotals([category]))}</small>
          </div>
          <i class="fas fa-chevron-down home-category-order-summary__chevron" aria-hidden="true"></i>
        </button>
        <div class="home-category-order-summary__buyers" id="homeCategoryBuyerDetails-${index}" hidden>
          <table>
            <thead>
              <tr><th scope="col">Buyer</th><th scope="col">Orders</th><th scope="col">PCS</th><th scope="col">FOB Value</th></tr>
            </thead>
            <tbody>
              ${category.buyers.map(buyer => `
                <tr>
                  <th scope="row">${escapeHtml(buyer.name)}</th>
                  <td>${buyer.orders.toLocaleString()}</td>
                  <td>${compactNumber(buyer.pcs)}</td>
                  <td>${escapeHtml(formatCurrencyTotals([buyer]))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `).join('');

    container.innerHTML = `
      <div class="home-category-order-summary__totals">
        <div><span>Confirmed Orders</span><strong>${totalOrders.toLocaleString()}</strong></div>
        <div><span>Order Quantity</span><strong>${compactNumber(totalPcs)} pcs</strong></div>
        <div><span>FOB Value</span><strong>${escapeHtml(formatCurrencyTotals(categories))}</strong></div>
      </div>
      <div class="home-category-order-summary__list">${categoryContent}</div>
    `;
  }

  function conversionDate(order) {
    const value = String(order.created_at || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    return ['confirmed', 'complete', 'completed'].includes(stage(order))
      ? String(order.order_confirmation_date || '').slice(0, 10)
      : '';
  }

  function buildEnquiryConversionRows(orders, customers, profiles, teamLookups) {
    const profilesById = new Map((profiles || []).map(profile => [profile.id, profile]));
    const { byId: customersById, byName: customersByName } = customerLookups(customers);
    return (orders || []).flatMap(order => {
      const confirmed = ['confirmed', 'complete', 'completed'].includes(stage(order));
      if (!confirmed && !isActiveEnquiry(order)) return [];
      const date = conversionDate(order);
      if (!date) return [];
      const customer = customersById.get(String(order.customer_id || order.customerId || ''));
      return [{
        date,
        order,
        confirmed,
        assignment: resolveAssignment(order, profilesById),
        team: resolveTeam(order, customersById, customersByName, teamLookups),
        value: confirmed ? orderFOBValue(order, customer) : null
      }];
    });
  }

  function aggregateEnquiryConversion(rows) {
    const groups = new Map();
    (rows || []).forEach(row => {
      const key = `${row.assignment.key}::${row.team.key}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          name: row.assignment.name,
          team: row.team.name,
          enquiries: 0,
          confirmed: 0,
          styleValueByCurrency: {}
        });
      }
      const group = groups.get(key);
      group.enquiries += 1;
      if (row.confirmed) {
        group.confirmed += 1;
        if (row.value) {
          group.styleValueByCurrency[row.value.currency] =
            (group.styleValueByCurrency[row.value.currency] || 0) + row.value.amount;
        }
      }
    });
    return [...groups.values()].sort((first, second) =>
      second.confirmed - first.confirmed || first.name.localeCompare(second.name)
    );
  }

  function dateOnly(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function addUtcDays(dateString, days) {
    const date = new Date(`${dateString}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function weekStart(dateString) {
    const date = new Date(`${dateString}T00:00:00Z`);
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - daysSinceMonday);
    return date.toISOString().slice(0, 10);
  }

  function periodKey(type, dateString) {
    const [yearText, monthText] = dateString.split('-');
    const year = Number(yearText);
    const month = Number(monthText);
    if (type === 'WEEK') return weekStart(dateString);
    if (type === 'QUARTER') return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
    if (type === 'YEAR') return String(year);
    if (type === 'FY') return String(month >= 4 ? year : year - 1);
    return `${yearText}-${monthText}`;
  }

  function periodRange(type, value) {
    if (type === 'CUSTOM') {
      const start = document.getElementById('homeConversionStartDate').value;
      const end = document.getElementById('homeConversionEndDate').value;
      return start && end && start <= end ? { start, end: addUtcDays(end, 1) } : null;
    }
    if (!value) return null;
    if (type === 'MONTH') {
      const [year, month] = value.split('-').map(Number);
      const start = `${year}-${String(month).padStart(2, '0')}-01`;
      const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
      return { start, end: next };
    }
    if (type === 'WEEK') return { start: value, end: addUtcDays(value, 7) };
    if (type === 'QUARTER') {
      const match = /^(\d{4})-Q([1-4])$/.exec(value);
      if (!match) return null;
      const year = Number(match[1]);
      const month = (Number(match[2]) - 1) * 3;
      return {
        start: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
        end: new Date(Date.UTC(year, month + 3, 1)).toISOString().slice(0, 10)
      };
    }
    const year = Number(value);
    if (!Number.isFinite(year)) return null;
    if (type === 'FY') {
      return {
        start: `${year}-04-01`,
        end: `${year + 1}-04-01`
      };
    }
    return { start: `${year}-01-01`, end: `${year + 1}-01-01` };
  }

  function periodLabel(type, value) {
    if (type === 'MONTH') {
      const [year, month] = value.split('-').map(Number);
      return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' })
        .format(new Date(year, month - 1, 1));
    }
    if (type === 'WEEK') {
      const date = new Date(`${value}T00:00:00Z`);
      return `Week of ${new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(date)}`;
    }
    if (type === 'QUARTER') return value.replace('-', ' ');
    if (type === 'FY') return `FY ${value}-${String(Number(value) + 1).slice(-2)}`;
    return value;
  }

  function populateConversionPeriodOptions(shouldRender = true) {
    const type = document.getElementById('homeConversionPeriodType').value || 'MONTH';
    const wrapper = document.getElementById('homeConversionPeriodValueWrapper');
    const customWrapper = document.getElementById('homeConversionCustomWrapper');
    const valueSelect = document.getElementById('homeConversionPeriodValue');
    const isCustom = type === 'CUSTOM';
    wrapper.hidden = isCustom;
    customWrapper.hidden = !isCustom;
    if (!isCustom) {
      const selected = valueSelect.value;
      const currentDate = dateOnly(new Date());
      const keys = new Set(state.conversionRows.map(row => periodKey(type, row.date)));
      keys.add(periodKey(type, currentDate));
      const options = [...keys].map(value => ({
        value,
        label: periodLabel(type, value),
        range: periodRange(type, value)
      })).sort((first, second) => second.range.start.localeCompare(first.range.start));
      valueSelect.innerHTML = options.map(option =>
        `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`
      ).join('');
      valueSelect.value = options.some(option => option.value === selected)
        ? selected
        : options[0]?.value || '';
    }
    if (shouldRender) renderEnquiryConversionSection();
  }

  function populateConversionMerchandisers() {
    const select = document.getElementById('homeConversionMerchandiser');
    const selected = select.value;
    const options = new Map();
    state.conversionRows.forEach(row => {
      const existing = options.get(row.assignment.key) || {
        key: row.assignment.key,
        name: row.assignment.name,
        teams: new Set()
      };
      existing.teams.add(row.team.name);
      options.set(row.assignment.key, existing);
    });
    select.innerHTML = '<option value="">All Merchandisers</option>' + [...options.values()]
      .sort((first, second) => first.name.localeCompare(second.name))
      .map(option => `<option value="${escapeHtml(option.key)}">${escapeHtml(option.name)}${option.teams.size > 1 ? ' · Multiple teams' : ''}</option>`)
      .join('');
    if (options.has(selected)) select.value = selected;
  }

  function renderEnquiryConversionSection() {
    const summary = document.getElementById('homeConversionSummary');
    const body = document.getElementById('homeConversionBody');
    if (!summary || !body) return;
    if (state.error) {
      summary.innerHTML = `<div class="home-performance__message">${escapeHtml(state.error)}</div>`;
      body.innerHTML = '';
      return;
    }

    const type = document.getElementById('homeConversionPeriodType').value || 'MONTH';
    const value = document.getElementById('homeConversionPeriodValue').value;
    const range = periodRange(type, value);
    if (!range) {
      summary.innerHTML = '<div class="home-performance__message">Select a valid conversion date range.</div>';
      body.innerHTML = '';
      return;
    }
    const merchandiser = document.getElementById('homeConversionMerchandiser').value;
    const filteredRows = state.conversionRows.filter(row =>
      row.date >= range.start && row.date < range.end
      && (!merchandiser || row.assignment.key === merchandiser)
    );
    const groups = aggregateEnquiryConversion(filteredRows);
    const totals = groups.reduce((result, group) => {
      result.enquiries += group.enquiries;
      result.confirmed += group.confirmed;
      return result;
    }, { enquiries: 0, confirmed: 0 });
    const pending = Math.max(0, totals.enquiries - totals.confirmed);
    const conversion = totals.enquiries
      ? ((totals.confirmed / totals.enquiries) * 100).toFixed(1)
      : '0.0';
    const confirmedValue = formatCurrencyTotals(groups);
    const selectedLabel = type === 'CUSTOM'
      ? `${range.start} to ${addUtcDays(range.end, -1)}`
      : periodLabel(type, value);
    const cards = [
      { label: `Enquiries · ${selectedLabel}`, value: totals.enquiries.toLocaleString() },
      { label: 'Confirmed Orders', value: totals.confirmed.toLocaleString() },
      { label: 'Pending / Open', value: pending.toLocaleString() },
      { label: 'Conversion · Confirmed Value', value: `${conversion}% · ${confirmedValue}` }
    ];
    summary.innerHTML = cards.map(card => `
      <article class="home-conversion-kpi">
        <span>${escapeHtml(card.label)}</span>
        <strong>${escapeHtml(card.value)}</strong>
      </article>
    `).join('');

    if (!groups.length) {
      body.innerHTML = '<tr><td colspan="7"><div class="home-performance__message">No enquiry or confirmed orders were created in this period.</div></td></tr>';
      return;
    }
    const rows = groups.map(group => {
      const open = Math.max(0, group.enquiries - group.confirmed);
      const rate = group.enquiries ? ((group.confirmed / group.enquiries) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td>${escapeHtml(group.name)}</td>
          <td>${escapeHtml(group.team)}</td>
          <td>${group.enquiries.toLocaleString()}</td>
          <td>${group.confirmed.toLocaleString()}</td>
          <td>${open.toLocaleString()}</td>
          <td>${escapeHtml(formatCurrencyTotals([group]))}</td>
          <td>${rate}%</td>
        </tr>
      `;
    }).join('');
    body.innerHTML = `${rows}
      <tr class="home-executive__conversion-total">
        <th scope="row">All Merchandisers Total</th>
        <td>${groups.length.toLocaleString()} merchandiser/team rows</td>
        <td>${totals.enquiries.toLocaleString()}</td>
        <td>${totals.confirmed.toLocaleString()}</td>
        <td>${pending.toLocaleString()}</td>
        <td>${escapeHtml(confirmedValue)}</td>
        <td>${conversion}%</td>
      </tr>
    `;
  }

  function formatTAOverdueDate(value) {
    const date = taDateValue(value);
    if (!date) return '—';
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${date}T00:00:00Z`));
  }

  function exportPpmActivity(activityId) {
    if (!window.XLSX?.utils || typeof window.XLSX.writeFile !== 'function') {
      window.showAppNotification?.('Excel export is unavailable because the workbook library did not load.', 'error');
      return;
    }

    const overdueFilter = document.getElementById('homePpmOverdueFilter').value;
    const activity = aggregatePpmActivities(
      filterPpmTasksByDays(getPpmTaskRows(true), overdueFilter),
      overdueFilter === 'ALL_TASKS' ? getApplicableTAMilestoneActivities(state.taData) : []
    )
      .find(item => item.id === String(activityId));
    if (!activity) {
      window.showAppNotification?.('This overdue activity is no longer available. Refresh and retry.', 'error');
      return;
    }

    try {
      const workbook = window.XLSX.utils.book_new();
      const generatedAt = new Date();
      const detailsRows = [
        [`T&A OVERDUE ACTIVITY REPORT · ${activity.name}`, ''],
        ['Generated', generatedAt.toLocaleString()],
        [],
        [
          'Activity', 'Category', 'Status', 'Customer Team', 'Merchandiser', 'Assignee ID',
          'Buyer', 'Buyer ID', 'Customer Department', 'Responsible Department', 'Style Number',
          'Style Name', 'Style Type', 'Color', 'Season', 'Order Stage', 'PCD Date', 'FOB Date',
          'Confirmation Date', 'Reference Date', 'Computed Target Date', 'Effective Target Date',
          'Days Overdue', 'Direction', 'Offset Days', 'Description', 'Style Order ID', 'Milestone ID'
        ],
        ...activity.taskRows.map(({ task, team }) => [
          task.milestone,
          task.category,
          'Overdue',
          team.name,
          task.owner,
          task.assigneeId,
          task.buyer,
          task.buyerId,
          task.department,
          task.responsibleDepartment,
          task.style,
          task.styleName,
          task.styleType,
          task.color,
          task.season,
          task.orderStage,
          formatTAOverdueDate(task.pcdDate),
          formatTAOverdueDate(task.fobDate),
          formatTAOverdueDate(task.confirmationDate),
          formatTAOverdueDate(task.referenceDate),
          formatTAOverdueDate(task.computedTargetDate),
          formatTAOverdueDate(task.targetDate),
          task.daysOverdue,
          task.direction,
          task.offsetDays,
          task.description,
          task.styleOrderId,
          task.milestoneId
        ])
      ];
      const detailsSheet = window.XLSX.utils.aoa_to_sheet(detailsRows);
      detailsSheet['!cols'] = Array.from({ length: 28 }, (_, index) => ({ wch: index === 25 ? 60 : index < 6 ? 22 : 18 }));
      detailsSheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 27 } }];
      detailsSheet['!rows'] = [{ hpt: 26 }, { hpt: 20 }];
      detailsSheet['!freeze'] = { xSplit: 0, ySplit: 4 };
      detailsSheet['!autofilter'] = { ref: `A4:AB${detailsRows.length}` };
      window.XLSX.utils.book_append_sheet(workbook, detailsSheet, 'Activity Details');

      const historyRows = [
        [`T&A ACTIVITY HISTORY · ${activity.name}`, '', '', '', '', '', '', '', ''],
        [],
        ['Style Number', 'Buyer', 'Date', 'Status', 'Target Date', 'Completed On', 'Assigned To', 'Updated By', 'Comment'],
        ...activity.taskRows.flatMap(({ task }) => task.history.length
          ? task.history.map(item => [
            task.style,
            task.buyer,
            item.date,
            item.status,
            item.targetDate,
            item.completedOn,
            item.assignee,
            item.updatedBy,
            item.comment
          ])
          : [[task.style, task.buyer, '', 'No history recorded', '', '', '', '', '']])
      ];
      const historySheet = window.XLSX.utils.aoa_to_sheet(historyRows);
      historySheet['!cols'] = [
        { wch: 22 }, { wch: 28 }, { wch: 22 }, { wch: 20 }, { wch: 16 },
        { wch: 16 }, { wch: 28 }, { wch: 28 }, { wch: 60 }
      ];
      historySheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }];
      historySheet['!rows'] = [{ hpt: 26 }];
      historySheet['!freeze'] = { xSplit: 0, ySplit: 3 };
      historySheet['!autofilter'] = { ref: `A3:I${historyRows.length}` };
      window.XLSX.utils.book_append_sheet(workbook, historySheet, 'Activity History');

      workbook.Props = {
        Title: `T&A Overdue Activity - ${activity.name}`,
        Subject: `Full T&A details for ${activity.styles.size} styles`,
        Author: 'Garment ERP',
        CreatedDate: generatedAt
      };
      const filePart = value => String(value || 'activity').replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60);
      window.XLSX.writeFile(
        workbook,
        `TA_Overdue_${filePart(activity.name)}_${generatedAt.toISOString().slice(0, 10)}.xlsx`
      );
      window.showAppNotification?.('Full overdue activity details exported to Excel.', 'success');
    } catch (error) {
      window.showAppNotification?.(
        `T&A activity could not be exported: ${error instanceof Error ? error.message : 'Please try again.'}`,
        'error'
      );
    }
  }

  function render() {
    renderTopKpis();
    renderPpmOverdue();
    renderCategoryBuyerOrders();
    renderTeamPerformance();
    renderEnquiryConversionSection();
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    state.error = '';
    const refresh = document.getElementById('homePerformanceRefresh');
    refresh.disabled = true;
    try {
      if (!window.homePerformanceData || typeof window.homePerformanceData.listForHome !== 'function') {
        throw new Error('Home performance data service is unavailable.');
      }
      const { orders, purchaseOrders, profiles, customers, marketingPlan, taTracking } = await window.homePerformanceData.listForHome();
      state.orders = orders || [];
      state.purchaseOrders = purchaseOrders || [];
      state.profiles = profiles || [];
      state.customers = customers || [];
      state.marketingPlan = marketingPlan || null;
      state.teamLookups = buildTeamLookups(marketingPlan);
      state.marketingPlanError = marketingPlan?.error ||
        (!marketingPlan ? 'Marketing Plan capacity data is unavailable.' : '');
      state.taData = taTracking?.data || null;
      state.taError = taTracking?.error || '';
      state.taOverdueTasks = getOverdueTAMilestoneTasks(state.taData);
      state.conversionRows = buildEnquiryConversionRows(
        state.orders,
        state.customers,
        state.profiles,
        state.teamLookups
      );
      window.ordersData = state.orders;
      window.purchaseOrdersData = state.purchaseOrders;
      state.groups = aggregate(state.orders, state.purchaseOrders, state.customers, marketingPlan);
      populateTeamPerformanceFilters();
      populateTeamFilter();
      populateConversionMerchandisers();
      populateConversionPeriodOptions(false);
      render();
    } catch (error) {
      console.error('Could not load Home dashboard data:', error);
      state.orders = [];
      state.purchaseOrders = [];
      state.profiles = [];
      state.customers = [];
      state.marketingPlan = null;
      state.teamLookups = buildTeamLookups(null);
      state.marketingPlanError = '';
      state.taData = null;
      state.taError = '';
      state.taOverdueTasks = [];
      state.conversionRows = [];
      state.kpiMetrics = [];
      state.groups = [];
      state.error = 'Dashboard data could not be loaded.';
      window.ordersData = [];
      window.purchaseOrdersData = [];
      populateTeamFilter();
      populateConversionMerchandisers();
      populateConversionPeriodOptions(false);
      render();
      window.showAppNotification?.(
        `Home dashboard data could not be loaded: ${error.message || 'Please try again.'}`,
        'error'
      );
    } finally {
      state.loading = false;
      refresh.disabled = false;
    }
  }

  function exportPdf() {
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) {
      window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
      return;
    }
    const { groups, periodLabel } = teamPerformanceSelection();
    if (!groups.length) {
      window.showAppNotification?.(`There is no team performance data to export for ${periodLabel}.`, 'info');
      return;
    }
    if (state.marketingPlanError) {
      window.showAppNotification?.(`Marketing Plan data could not be exported: ${state.marketingPlanError}`, 'error');
      return;
    }
    const report = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    if (typeof report.autoTable !== 'function') {
      window.showAppNotification?.('PDF export is unavailable because the table plugin did not load.', 'error');
      return;
    }
    const marketingGroups = groups.filter(group => group.marketing.hasData);
    const orderGroups = groups.filter(group => group.bookedOrders > 0);
    const total = key => orderGroups.reduce((sum, group) => sum + group[key], 0);
    const marketingTotal = key => marketingGroups.reduce((sum, group) => sum + group.marketing[key], 0);
    const onTimeDeliveries = total('onTimeDeliveries');
    const deliveriesWithDates = total('deliveriesWithDates');
    const shippedPcs = total('shippedPcs');
    const confirmedPcs = total('confirmedPcs');
    const orderToShipRate = confirmedPcs ? `${Math.round((shippedPcs / confirmedPcs) * 100)}%` : '—';
    const marketingPerformance = marketingTotal('offered') > 0
      ? `${((marketingTotal('booked') + marketingTotal('enquiries')) / marketingTotal('offered') * 100).toFixed(1)}%`
      : '—';

    report.setFont('helvetica', 'bold');
    report.setFontSize(14);
    report.text('Team Performance Report', 14, 15);
    report.setFont('helvetica', 'normal');
    report.setFontSize(8.5);
    report.text(`Generated ${new Date().toLocaleDateString()} · ${periodLabel}`, 14, 21);
    report.autoTable({
      startY: 27,
      head: [['Marketing Plan · Team', 'Offered', 'Booked', 'Enquiries', 'Style Value', 'Performance']],
      body: marketingGroups.map(group => [
        group.name,
        `${group.marketing.offered.toLocaleString()} pcs`,
        `${group.marketing.booked.toLocaleString()} pcs`,
        `${group.marketing.enquiries.toLocaleString()} pcs`,
        formatCurrencyTotals([{ styleValueByCurrency: group.marketing.styleValueByCurrency }]),
        group.marketing.performance === null ? '—' : `${group.marketing.performance.toFixed(1)}%`
      ]),
      foot: [[
        'All Teams Total',
        `${marketingTotal('offered').toLocaleString()} pcs`,
        `${marketingTotal('booked').toLocaleString()} pcs · ${marketingTotal('bookedStyles').toLocaleString()} styles`,
        `${marketingTotal('enquiries').toLocaleString()} pcs · ${marketingTotal('enquiryStyles').toLocaleString()} styles`,
        formatCurrencyTotals(marketingGroups.map(group => ({
          styleValueByCurrency: group.marketing.styleValueByCurrency
        }))),
        marketingPerformance
      ]],
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 }
    });
    report.autoTable({
      startY: report.lastAutoTable.finalY + 10,
      head: [['After Order · Team', 'Shipped', 'Pending POs', 'On-Time', 'Style Value', 'Order to Ship']],
      body: orderGroups.map(group => [
        group.name,
        `${group.shippedPcs.toLocaleString()} pcs · ${group.shippedOrders.toLocaleString()} styles`,
        `${group.pendingPOs.toLocaleString()} POs · ${group.pendingPOPcs.toLocaleString()} pcs`,
        group.onTimeRate === null ? '—' : `${group.onTimeRate}%`,
        formatCurrencyTotals([group]),
        group.orderToShipRate === null ? '—' : `${group.orderToShipRate}%`
      ]),
      foot: [[
        'All Teams Total',
        `${shippedPcs.toLocaleString()} pcs · ${total('shippedOrders').toLocaleString()} styles`,
        `${total('pendingPOs').toLocaleString()} POs · ${total('pendingPOPcs').toLocaleString()} pcs`,
        deliveriesWithDates ? `${Math.round((onTimeDeliveries / deliveriesWithDates) * 100)}%` : '—',
        formatCurrencyTotals(orderGroups),
        orderToShipRate
      ]],
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 }
    });
    const filePeriod = periodLabel.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '');
    report.save(`Team_Performance_${filePeriod}.pdf`);
    window.showAppNotification?.(`Downloaded Team Performance report for ${periodLabel}.`, 'success');
  }

  function initialize() {
    const today = dateOnly(new Date());
    document.getElementById('homeConversionStartDate').value = `${today.slice(0, 7)}-01`;
    document.getElementById('homeConversionEndDate').value = today;
    document.getElementById('homeKpiMetricsGrid').addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target.parentElement;
      const card = target?.closest('[data-home-kpi]');
      if (card) openKpiDetails(card.dataset.homeKpi, card);
    });
    document.getElementById('homeCategoryBuyerOrderSummary')
      ?.addEventListener('click', toggleCategoryBuyerOrders);
    document.getElementById('homePpmTeamFilter').addEventListener('change', renderPpmOverdue);
    document.getElementById('homePpmOverdueFilter').addEventListener('change', renderPpmOverdue);
    document.getElementById('homePpmReset').addEventListener('click', () => {
      document.getElementById('homePpmTeamFilter').value = '';
      document.getElementById('homePpmOverdueFilter').value = 'ALL_OVERDUE';
      renderPpmOverdue();
    });
    document.getElementById('homePerformanceRefresh').addEventListener('click', load);
    document.getElementById('homePerformanceExport').addEventListener('click', exportPdf);
    document.getElementById('homePerformanceFY').addEventListener('change', renderTeamPerformance);
    document.getElementById('homePerformanceQuarter').addEventListener('change', renderTeamPerformance);
    document.getElementById('homeConversionMerchandiser').addEventListener('change', renderEnquiryConversionSection);
    document.getElementById('homeConversionPeriodType').addEventListener('change', () =>
      populateConversionPeriodOptions(true)
    );
    document.getElementById('homeConversionPeriodValue').addEventListener('change', renderEnquiryConversionSection);
    document.getElementById('homeConversionApply').addEventListener('click', () => {
      const start = document.getElementById('homeConversionStartDate').value;
      const end = document.getElementById('homeConversionEndDate').value;
      if (!start || !end || start > end) {
        window.showAppNotification?.('Choose a valid conversion date range.', 'error');
        return;
      }
      renderEnquiryConversionSection();
    });
    document.getElementById('homeConversionResetDates').addEventListener('click', () => {
      const currentDate = dateOnly(new Date());
      document.getElementById('homeConversionStartDate').value = `${currentDate.slice(0, 7)}-01`;
      document.getElementById('homeConversionEndDate').value = currentDate;
      renderEnquiryConversionSection();
    });
    document.getElementById('homePpmActivityList').addEventListener('click', event => {
      const button = event.target instanceof Element
        ? event.target.closest('[data-action="export-ppm-activity"]')
        : null;
      if (!button) return;
      exportPpmActivity(button.dataset.activityId);
    });
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : event.target?.parentElement;
      const button = target?.closest('#homePpmTeamBreakdown [data-action="filter-team"]');
      if (!button) return;
      const select = document.getElementById('homePpmTeamFilter');
      select.value = select.value === button.dataset.teamKey ? '' : button.dataset.teamKey;
      renderPpmOverdue();
    });
  }

  window.homePerformanceReport = {
    aggregate,
    aggregateMarketingPlan,
    aggregateEnquiryConversion,
    aggregatePpmActivities,
    aggregateCategoryBuyerOrders,
    buildTeamLookups,
    buildEnquiryConversionRows,
    compactNumber,
    formatCurrencyTotals,
    filterPpmTasksByDays,
    getOverdueTAMilestoneTasks,
    getApplicableTAMilestoneActivities,
    periodKey,
    periodRange,
    rollingMarketingMonths,
    teamPerformanceMonths,
    financialYearStartFromMonth
  };
  window.loadHomePerformance = load;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }
})();
