/* User Management — status tabs + exports (monochrome workspace) */
(function () {
  let currentStatusTab = 'active';

  function userRows() {
    return Array.from(document.querySelectorAll('#userListView tbody tr'));
  }

  const COLUMN_LABELS = ['Name', 'Email', 'Role', 'Department & Title', 'Phone', 'Location Access', 'Status'];

  function labelCells() {
    userRows().forEach(row => {
      Array.from(row.cells).forEach((td, i) => {
        if (!td.hasAttribute('colspan') && COLUMN_LABELS[i]) td.dataset.label = COLUMN_LABELS[i];
      });
    });
  }

  function rowIsActive(row) {
    const pill = row.querySelector('.user-status-pill');
    if (!pill) return null; // non-data rows (errors/empty) always visible
    return pill.classList.contains('is-active');
  }

  function applyStatusFilter() {
    userRows().forEach(row => {
      const isActive = rowIsActive(row);
      if (isActive === null) { row.style.display = ''; return; }
      const show = currentStatusTab === 'all' || (currentStatusTab === 'active') === isActive;
      row.style.display = show ? '' : 'none';
    });
  }

  function syncTabStyles() {
    const activeBtn = document.getElementById('tab-active-users');
    const inactiveBtn = document.getElementById('tab-inactive-users');
    if (activeBtn) {
      const on = currentStatusTab === 'active';
      activeBtn.classList.toggle('is-active', on);
      activeBtn.setAttribute('aria-selected', String(on));
    }
    if (inactiveBtn) {
      const on = currentStatusTab === 'inactive';
      inactiveBtn.classList.toggle('is-active', on);
      inactiveBtn.setAttribute('aria-selected', String(on));
    }
  }

  window.switchUserStatusTab = function (status) {
    currentStatusTab = status === 'inactive' ? 'inactive' : 'active';
    syncTabStyles();
    applyStatusFilter();
  };

  // Re-apply tab filter whenever the table re-renders or filters change
  function watchTable() {
    const host = document.getElementById('userListView');
    if (!host) return;
    const tbody = host.querySelector('tbody');
    if (tbody) {
      new MutationObserver(() => setTimeout(() => { labelCells(); applyStatusFilter(); }, 0))
        .observe(tbody, { childList: true });
    }
    ['userSearchInput', 'roleFilter', 'departmentFilter', 'statusFilter']
      .forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', () => setTimeout(applyStatusFilter, 60));
      });
    const search = document.getElementById('userSearchInput');
    if (search) search.addEventListener('input', () => setTimeout(applyStatusFilter, 60));
  }

  function collectRows() {
    return userRows()
      .filter(row => rowIsActive(row) !== null)
      .map(row => Array.from(row.cells).map(cell => cell.textContent.trim().replace(/\s+/g, ' ')));
  }

  window.exportUsersExcel = function () {
    const rows = collectRows();
    if (!rows.length || !window.XLSX) return;
    const header = ['Name', 'Email', 'Role', 'Department & Title', 'Phone', 'Location Access', 'Status'];
    const data = [header, ...rows.map(cells => [cells[0], cells[1], cells[2], cells[3], cells[4], cells[5], cells[6]])];
    const ws = window.XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = [{ wch: 24 }, { wch: 32 }, { wch: 12 }, { wch: 28 }, { wch: 16 }, { wch: 24 }, { wch: 20 }];
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Users');
    window.XLSX.writeFile(wb, `users-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  window.exportUsersPdf = function () {
    if (!window.jspdf || !window.jspdf.jsPDF) return;
    const rows = collectRows();
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('ARANNYA V3.0 — User Management Register', 14, 15);
    doc.setFontSize(9);
    doc.setTextColor(107);
    doc.text(`Exported ${new Date().toLocaleString()} • ${rows.length} users`, 14, 21);
    if (window.jspdf.jsPDF.API && doc.autoTable) {
      doc.autoTable({
        startY: 26,
        head: [['Name', 'Email', 'Role', 'Department & Title', 'Phone', 'Location Access', 'Status']],
        body: rows,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [17, 24, 39], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [250, 250, 250] }
      });
    } else {
      let y = 30;
      rows.forEach(r => { doc.text(r.join(' | ').substring(0, 160), 14, y); y += 5; if (y > 190) { doc.addPage(); y = 20; } });
    }
    doc.save(`users-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // Search button triggers the same filter path as typing
  function wireSearchButton() {
    const btn = document.getElementById('userSearchBtn');
    const input = document.getElementById('userSearchInput');
    if (btn && input) {
      btn.addEventListener('click', () => input.dispatchEvent(new Event('input', { bubbles: true })));
    }
  }

  function init() {
    syncTabStyles();
    watchTable();
    wireSearchButton();
    labelCells();
    // Default: Active tab filter once rows exist
    setTimeout(() => { labelCells(); applyStatusFilter(); }, 800);
    setTimeout(() => { labelCells(); applyStatusFilter(); }, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
