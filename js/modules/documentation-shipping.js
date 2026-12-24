(function() {
  const section = document.getElementById('documentation-shipping-section');
  if (!section) return;

  const search = section.querySelector('#shipmentSearch');
  const tableBody = section.querySelector('#shipmentsTableBody');
  const countBadge = section.querySelector('#shipmentCountBadge');
  const periodButtons = Array.from(section.querySelectorAll('.fy-btn[data-period]'));
  let selectedPeriod = 'all';

  function fiscalYearStart() {
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  }

  function parseInvoiceDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.getFullYear() === Number(match[1])
      && date.getMonth() === Number(match[2]) - 1
      && date.getDate() === Number(match[3])
      ? date
      : null;
  }

  function matchesPeriod(row) {
    const date = parseInvoiceDate(row.cells[1]?.textContent);
    if (!date) return selectedPeriod === 'all';

    const startYear = fiscalYearStart();
    if (selectedPeriod === 'all') {
      return date >= new Date(startYear, 3, 1) && date < new Date(startYear + 1, 3, 1);
    }

    const quarterIndex = Number(selectedPeriod.slice(1)) - 1;
    const month = 3 + quarterIndex * 3;
    const year = startYear + Math.floor(month / 12);
    const start = new Date(year, month % 12, 1);
    const end = new Date(year, (month % 12) + 3, 1);
    return date >= start && date < end;
  }

  function updateEmptyState(rows, visibleCount) {
    let emptyRow = tableBody.querySelector('[data-shipping-empty]');
    let noResultsRow = tableBody.querySelector('[data-shipping-no-results]');

    if (!rows.length) {
      if (noResultsRow) noResultsRow.remove();
      if (!emptyRow) {
        emptyRow = document.createElement('tr');
        emptyRow.dataset.shippingEmpty = 'true';
        const cell = document.createElement('td');
        cell.colSpan = 11;
        cell.className = 'shipping-empty-cell';
        cell.textContent = 'No invoice records are available for this company yet.';
        emptyRow.appendChild(cell);
        tableBody.appendChild(emptyRow);
      }
      return;
    }

    if (emptyRow) emptyRow.remove();
    if (visibleCount === 0 && !noResultsRow) {
      noResultsRow = document.createElement('tr');
      noResultsRow.dataset.shippingNoResults = 'true';
      const cell = document.createElement('td');
      cell.colSpan = 11;
      cell.className = 'shipping-empty-cell';
      cell.textContent = 'No invoices match the current search and period.';
      noResultsRow.appendChild(cell);
      tableBody.appendChild(noResultsRow);
    } else if (visibleCount > 0 && noResultsRow) {
      noResultsRow.remove();
    }
  }

  function applyFilters() {
    const query = (search?.value || '').trim().toLowerCase();
    const rows = Array.from(tableBody.querySelectorAll('tr[data-invoice-data]'));
    let visibleCount = 0;
    rows.forEach(row => {
      const matchesSearch = !query || row.textContent.toLowerCase().includes(query);
      const visible = matchesSearch && matchesPeriod(row);
      row.hidden = !visible;
      if (visible) visibleCount += 1;
    });

    updateEmptyState(rows, visibleCount);
    const invoiceCount = section.querySelector('#shippingTabInvoiceCount');
    if (invoiceCount) invoiceCount.textContent = String(rows.length);
    if (countBadge) {
      const totalCount = rows.length;
      countBadge.textContent = totalCount === visibleCount
        ? `${totalCount} record${totalCount === 1 ? '' : 's'}`
        : `${visibleCount} of ${totalCount} records`;
    }
  }

  function setFinancialYearLabel() {
    const label = section.querySelector('[data-shipping-financial-year]');
    if (!label) return;
    const startYear = fiscalYearStart();
    label.textContent = `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
  }

  const tabButtons = Array.from(section.querySelectorAll('.shipping-tab[data-shipping-tab]'));
  const tabPanels = {
    invoice: section.querySelector('#shipping-panel-invoice'),
    packing: section.querySelector('#shipping-panel-packing'),
    cdn: section.querySelector('#shipping-panel-cdn'),
    payment: section.querySelector('#shipping-panel-payment')
  };

  function setShippingTab(name) {
    tabButtons.forEach(button => {
      const active = button.dataset.shippingTab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    Object.entries(tabPanels).forEach(([key, panel]) => {
      if (panel) panel.hidden = key !== name;
    });
  }

  tabButtons.forEach(button => {
    button.addEventListener('click', () => setShippingTab(button.dataset.shippingTab || 'invoice'));
  });

  function exportRegisterCsv() {
    const headers = Array.from(section.querySelectorAll('.shipping-table th'))
      .slice(0, 10).map(th => th.textContent.trim());
    const rows = Array.from(tableBody.querySelectorAll('tr[data-invoice-data]'))
      .filter(row => !row.hidden)
      .map(row => Array.from(row.cells).slice(0, 10).map(cell => cell.textContent.trim()));
    const escape = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map(r => r.map(escape).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `invoice-register-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  section.querySelectorAll('.shipping-mode-btn').forEach(button => {
    button.addEventListener('click', () => {
      section.querySelectorAll('.shipping-mode-btn').forEach(candidate => {
        candidate.classList.toggle('is-active', candidate === button);
      });
    });
  });

  section.querySelector('#exportRegisterBtn')?.addEventListener('click', exportRegisterCsv);

  search?.addEventListener('input', applyFilters);
  periodButtons.forEach(button => {
    button.addEventListener('click', () => {
      selectedPeriod = button.dataset.period || 'all';
      periodButtons.forEach(candidate => {
        const active = candidate === button;
        candidate.classList.toggle('active', active);
        candidate.setAttribute('aria-pressed', String(active));
      });
      applyFilters();
    });
  });

  if (tableBody) {
    new MutationObserver(applyFilters).observe(tableBody, { childList: true });
    applyFilters();
  }
  setFinancialYearLabel();
})();
