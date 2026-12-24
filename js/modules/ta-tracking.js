(function () {
  const categories = {
    ppm: 'PPM Readiness',
    shipment: 'Shipment Readiness'
  };
  const completedStatusKeys = ['completed', 'done_early', 'done_late'];
  const resolvedStatusKeys = [...completedStatusKeys, 'not_applicable'];
  const styleStatusFilters = [
    { key: 'all', label: 'All' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'due_soon', label: 'Due Soon' },
    { key: 'pending', label: 'Pending' },
    { key: 'completed', label: 'Completed' }
  ];
  const state = {
    initialized: false,
    mount: null,
    markupPromise: null,
    requestId: 0,
    styleStatusFilter: 'all',
    selectedMilestoneIds: [],
    selectedStyleId: '',
    modal: null,
    data: null
  };

  function root() {
    return state.mount;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);
  }

  function notify(message, type) {
    if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
    else window.showAppNotification?.(message, type || 'info');
  }

  function showMessage(message, isError) {
    const element = root()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function dateValue(value) {
    const normalized = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : '';
  }

  function formatDate(value) {
    const normalized = dateValue(value);
    if (!normalized) return '—';
    const date = new Date(`${normalized}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(date);
  }

  function dateDifference(from, to) {
    const first = dateValue(from);
    const second = dateValue(to);
    if (!first || !second) return null;
    return Math.round((Date.parse(`${second}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000);
  }

  function addDays(value, days) {
    const normalized = dateValue(value);
    if (!normalized) return '';
    const date = new Date(`${normalized}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(days));
    return date.toISOString().slice(0, 10);
  }

  function today() {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
  }

  function profileName(profile) {
    return profile?.full_name || 'Company user';
  }

  function styleTypeFor(order) {
    const code = String(order.style_type || '').trim().toLowerCase();
    return state.data.styleTypes.find(item =>
      String(item.code || '').trim().toLowerCase() === code
      || String(item.name || '').trim().toLowerCase() === code
    ) || null;
  }

  function cardFor(order) {
    if (!order.customer_id) return null;
    const styleType = styleTypeFor(order);
    if (!styleType) return null;
    const cards = state.data.cards.filter(card =>
      card.customer_id === order.customer_id
      && card.style_type_id === styleType.id
      && card.status === 'active'
    );
    return cards.find(card => card.department_id && card.department_id === order.department_id)
      || cards.find(card => !card.department_id)
      || null;
  }

  function taskAssignment(order, rule) {
    if (!order.department_id) return null;
    return state.data.assignments.find(assignment =>
      assignment.task_type === 'milestone'
      && assignment.task_id === rule.milestone_definition_id
      && assignment.customer_id === order.customer_id
      && assignment.department_id === order.department_id
    ) || null;
  }

  function milestoneStatus(milestone) {
    const savedStatus = milestone.saved?.status || 'pending';
    if (savedStatus === 'not_applicable') return { key: 'not_applicable', label: 'Not Applicable' };
    if (savedStatus === 'completed') {
      const variance = dateDifference(milestone.targetDate, milestone.saved?.completed_on);
      if (variance !== null && variance < 0) return { key: 'done_early', label: 'Done Early' };
      if (variance !== null && variance > 0) return { key: 'done_late', label: 'Done Late' };
      return { key: 'completed', label: 'Completed' };
    }
    if (savedStatus === 'blocked') return { key: 'blocked', label: 'Blocked' };
    if (savedStatus === 'in_progress') return { key: 'in_progress', label: 'In Progress' };
    if (milestone.targetDate && milestone.targetDate < today()) return { key: 'overdue', label: 'Overdue' };
    const daysUntilTarget = dateDifference(today(), milestone.targetDate);
    if (daysUntilTarget !== null && daysUntilTarget <= 7) return { key: 'due_soon', label: 'Due Soon' };
    return { key: 'pending', label: 'Pending' };
  }

  function isResolvedStatus(status) {
    return resolvedStatusKeys.includes(status);
  }

  function isMilestoneEligibleOrder(order) {
    return ['confirmed', 'complete', 'completed'].includes(
      String(order.order_stage || '').trim().toLowerCase()
    );
  }

  function milestonesFor(order) {
    const card = cardFor(order);
    if (!card) return [];
    return card.milestones.map(rule => {
      const referenceDate = rule.reference_date === 'FOB Date' ? order.fob_date : order.est_pcd_date;
      const computedTargetDate = addDays(
        referenceDate,
        (rule.direction === 'before' ? -1 : 1) * Number(rule.offset_days)
      );
      const saved = state.data.statuses.find(status =>
        status.style_order_id === order.id
        && status.milestone_definition_id === rule.milestone_definition_id
      ) || null;
      const assignment = taskAssignment(order, rule);
      const milestone = {
        ...rule,
        computedTargetDate,
        targetDate: dateValue(saved?.target_date_override) || computedTargetDate,
        saved,
        assignment,
        assigneeId: saved?.assignee_user_id || assignment?.assignee_user_id || '',
        history: state.data.events.filter(event =>
          event.style_order_id === order.id
          && event.milestone_definition_id === rule.milestone_definition_id
        ).sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)))
      };
      milestone.statusInfo = milestoneStatus(milestone);
      return milestone;
    }).sort((left, right) => Number(left.display_order) - Number(right.display_order))
      .map((milestone, index) => ({ ...milestone, stepNumber: index + 1 }));
  }

  function orderName(order) {
    return order.style_number || order.style_name || 'Unnamed style';
  }

  function buyerName(order) {
    return state.data.buyers.find(buyer => buyer.id === order.customer_id)?.name
      || order.customer
      || 'Buyer unavailable';
  }

  function departmentName(order) {
    return state.data.buyerDepartments.find(department => department.id === order.department_id)?.name
      || order.department
      || '—';
  }

  function milestoneOwner(order, milestone) {
    const profile = state.data.profiles.find(item => item.id === milestone.assigneeId);
    const responsibleDepartment = state.data.departments.find(item =>
      item.id === milestone.assignment?.responsible_department_id
    );
    return {
      name: profile ? profileName(profile) : milestone.assignment?.assignee_name || 'Unassigned',
      department: responsibleDepartment?.name || milestone.departmentName || '—'
    };
  }

  function varianceFor(milestone) {
    if (milestone.saved?.status === 'completed' && milestone.saved.completed_on && milestone.targetDate) {
      const days = dateDifference(milestone.targetDate, milestone.saved.completed_on);
      if (days < 0) return `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} early`;
      if (days > 0) return `${days} day${days === 1 ? '' : 's'} late`;
      return 'On time';
    }
    if (milestone.statusInfo.key === 'overdue') {
      const days = dateDifference(milestone.targetDate, today());
      return `${days} day${days === 1 ? '' : 's'} overdue`;
    }
    return '';
  }

  function renderMilestoneRow(order, milestone) {
    const isBaseline = Boolean(milestone.isBaseline);
    const owner = milestoneOwner(order, milestone);
    const lastEvent = milestone.history[0];
    const canEdit = !isBaseline && window.hasPermission?.('ta_templates_edit') === true;
    const isComplete = isResolvedStatus(milestone.statusInfo.key);
    const daysUntilTarget = dateDifference(today(), milestone.targetDate);
    const linkedTag = /fob/i.test(String(milestone.reference_date || ''))
      ? 'Linked to FOB'
      : /pcd/i.test(String(milestone.reference_date || ''))
        ? 'Linked to PCD'
        : '';
    return `<tr>
      <td class="ta-selection-cell">${isBaseline ? '' : `<input class="ta-row-checkbox" type="checkbox" data-action="select-milestone" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${state.selectedMilestoneIds.includes(milestone.milestone_definition_id) ? 'checked' : ''} aria-label="Select ${escapeHtml(milestone.name)}">`}</td>
      <td class="ta-checkpoint-cell">
        ${isBaseline ? `<span class="ta-baseline-name">${escapeHtml(milestone.name)}</span>` : `<button type="button" class="ta-milestone-link" data-action="edit-milestone" data-style-id="${escapeHtml(order.id)}" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${canEdit ? '' : 'disabled'}>${escapeHtml(milestone.name)}</button>`}
        ${isBaseline ? '' : `<small>Step #${escapeHtml(milestone.stepNumber)}</small>`}
        ${linkedTag ? `<span class="ta-linked-tag">${escapeHtml(linkedTag)}</span>` : ''}
      </td>
      <td>${isBaseline ? '<span class="ta-baseline-value">—</span>' : `<button type="button" class="ta-owner-link" data-action="edit-milestone" data-style-id="${escapeHtml(order.id)}" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${canEdit ? '' : 'disabled'}><strong>${escapeHtml(owner.name)}</strong><small>${escapeHtml(owner.department)}</small></button>`}</td>
      <td>${isBaseline ? escapeHtml(formatDate(milestone.targetDate)) : `<button type="button" class="ta-date-link" data-action="edit-milestone" data-style-id="${escapeHtml(order.id)}" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${canEdit ? '' : 'disabled'}>${escapeHtml(formatDate(milestone.targetDate))}${milestone.statusInfo.key === 'due_soon' && daysUntilTarget !== null ? `<small>${daysUntilTarget}d left</small>` : ''}</button>`}</td>
      <td><span class="ta-status-badge is-${escapeHtml(milestone.statusInfo.key)}"><i class="ta-status-dot"></i>${escapeHtml(milestone.statusInfo.label)}</span></td>
      <td>${escapeHtml(formatDate(milestone.saved?.completed_on))}</td>
      <td class="ta-last-comment">${escapeHtml(lastEvent?.comment || '—')}</td>
      <td class="ta-row-actions"${isBaseline ? ' aria-label="No actions"' : ''}>
        ${isBaseline ? '' : `
        <button type="button" class="ta-update-button" data-action="edit-milestone" data-style-id="${escapeHtml(order.id)}" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${canEdit ? '' : 'disabled'} title="Edit checkpoint"><i class="fas fa-sliders"></i></button>
        <button type="button" class="ta-complete-button${isComplete ? ' is-complete' : ''}" data-action="toggle-complete" data-style-id="${escapeHtml(order.id)}" data-milestone-id="${escapeHtml(milestone.milestone_definition_id)}" ${canEdit ? '' : 'disabled'} title="${isComplete ? 'Reopen checkpoint' : 'Mark completed'}"><i class="fas ${isComplete ? 'fa-rotate-left' : 'fa-check'}"></i></button>`}
      </td>
    </tr>`;
  }

  function matchesStyleStatus(milestone) {
    if (milestone.isBaseline) return true;
    if (state.styleStatusFilter === 'all') return true;
    if (state.styleStatusFilter === 'completed') return completedStatusKeys.includes(milestone.statusInfo.key);
    return milestone.statusInfo.key === state.styleStatusFilter;
  }

  function renderStyleStatusFilters(milestones) {
    const counts = Object.fromEntries(styleStatusFilters.map(filter => [
      filter.key,
      filter.key === 'all'
        ? milestones.length
        : milestones.filter(milestone => filter.key === 'completed'
          ? completedStatusKeys.includes(milestone.statusInfo.key)
          : milestone.statusInfo.key === filter.key).length
    ]));
    root().querySelector('[data-role="detail-status-filters"]').innerHTML = styleStatusFilters.map(filter =>
      `<button type="button" data-style-status-filter="${filter.key}" class="${state.styleStatusFilter === filter.key ? 'is-active' : ''}" aria-pressed="${state.styleStatusFilter === filter.key}">${escapeHtml(filter.label)}<span>${counts[filter.key]}</span></button>`
    ).join('');
    const selectableCount = milestones.length;
    const selectedCount = state.selectedMilestoneIds.length;
    const selectAll = root().querySelector('[data-action="select-all-milestones"]');
    selectAll.checked = selectableCount > 0 && selectedCount === selectableCount;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < selectableCount;
    root().querySelector('[data-role="selected-count"]').textContent = String(selectedCount);
  }

  function renderStyleDetail() {
    const page = root();
    const order = state.data.orders.find(item => item.id === state.selectedStyleId);
    if (!order) {
      page.querySelector('[data-role="detail-style"]').textContent = 'Style order unavailable';
      page.querySelector('[data-role="detail-buyer"]').textContent = '';
      const stage = page.querySelector('[data-role="detail-stage"]');
      stage.textContent = 'Unavailable';
      stage.classList.remove('is-complete');
      page.querySelector('[data-role="detail-facts"]').innerHTML = '';
      showMessage('', false);
      renderStyleStatusFilters([]);
      page.querySelector('[data-role="milestone-sections"]').innerHTML = '<div class="ta-detail-empty">The selected style order could not be loaded for this company. Close and reopen the style order, then retry.</div>';
      return;
    }
    const stage = page.querySelector('[data-role="detail-stage"]');
    const stageKey = String(order.order_stage || '').trim().toLowerCase();
    stage.textContent = String(order.order_stage || 'Unavailable').replace(/[_-]/g, ' ');
    stage.classList.toggle('is-complete', ['complete', 'completed'].includes(stageKey));
    page.querySelector('[data-role="detail-buyer"]').textContent =
      `${buyerName(order)} · ${order.season || 'Season unavailable'}`;
    page.querySelector('[data-role="detail-style"]').textContent = orderName(order);
    page.querySelector('[data-role="detail-facts"]').innerHTML = [
      ['Department', departmentName(order)],
      ['Color', order.color || '—'],
      ['Order confirmation', formatDate(order.order_confirmation_date)],
      ['PCD', formatDate(order.est_pcd_date)],
      ['Ex-Factory / FOB', formatDate(order.fob_date)]
    ].map(([label, value]) => `<span><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></span>`).join('');
    const isEligible = isMilestoneEligibleOrder(order);
    if (!isEligible) {
      state.selectedMilestoneIds = [];
      showMessage('', false);
      renderStyleStatusFilters([]);
      page.querySelector('[data-role="milestone-sections"]').innerHTML =
        `<div class="ta-detail-empty">Confirm this style order to start milestone tracking. Current status: ${escapeHtml(order.order_stage || 'unavailable')}.</div>`;
      return;
    }
    const card = cardFor(order);
    const milestones = card && card.milestones.length ? milestonesFor(order) : [];
    const confirmationDate = dateValue(order.order_confirmation_date);
    const baseline = isEligible && confirmationDate ? {
      isBaseline: true,
      category: categories.ppm,
      name: 'Order Confirmation',
      targetDate: confirmationDate,
      saved: { completed_on: confirmationDate },
      statusInfo: { key: 'completed', label: 'Completed' },
      history: []
    } : null;
    let setupMessage = '';
    if (!card) {
      const styleType = styleTypeFor(order)?.name || order.style_type || 'garment type unavailable';
      setupMessage = `No active buyer lead-time card matches ${buyerName(order)} · ${departmentName(order)} · ${styleType}. Configure a matching card in Masters > Milestones.`;
    } else if (!card.milestones.length) {
      setupMessage = `The active buyer lead-time card for ${card.buyerName} has no milestone rules. Add rules in Masters > Milestones.`;
    }
    showMessage(setupMessage, false);
    renderStyleStatusFilters(milestones);
    page.querySelector('[data-role="milestone-sections"]').innerHTML = Object.values(categories).map(category => {
      const allRows = milestones.filter(item => item.category === category);
      const rows = [
        ...(category === categories.ppm && baseline ? [baseline] : []),
        ...allRows.filter(matchesStyleStatus)
      ];
      const done = allRows.filter(item => isResolvedStatus(item.statusInfo.key)).length;
      const isPpm = category === categories.ppm;
      const rowsHtml = rows.length
        ? rows.map(item => renderMilestoneRow(order, item)).join('')
        : `<tr><td class="ta-empty" colspan="8">${allRows.length ? 'No checkpoints match the selected status filter.' : 'No milestones configured for this readiness stage.'}</td></tr>`;
      return `<section class="ta-detail-section">
        <header class="${isPpm ? 'is-ppm' : 'is-shipment'}">
          <div class="ta-detail-heading">
            <span class="ta-phase-icon"><i class="fas ${isPpm ? 'fa-flask-vial' : 'fa-truck-fast'}"></i></span>
            <div><h3>${escapeHtml(category)}</h3><small>${done}/${allRows.length} Complete</small></div>
          </div>
          <span class="ta-checkpoint-count">${rows.length} checkpoint${rows.length === 1 ? '' : 's'} shown</span>
        </header>
        <div class="ta-table-scroll"><table class="ta-style-table ta-detail-table">
          <thead><tr><th></th><th>Checkpoint</th><th>Department / Owner</th><th>Target Date</th><th>Status</th><th>Completion Date</th><th>Notes</th><th>Actions</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table></div>
      </section>`;
    }).join('');
  }

  async function toggleMilestoneComplete(styleId, milestoneId, button) {
    const order = state.data.orders.find(item => item.id === styleId);
    const milestone = order && milestonesFor(order).find(item => item.milestone_definition_id === milestoneId);
    if (!order || !milestone) {
      notify('The selected milestone is not available for this style.', 'error');
      return;
    }
    button.disabled = true;
    const reopening = isResolvedStatus(milestone.statusInfo.key);
    try {
      await window.taTrackingData.save({
        style_order_id: styleId,
        milestone_definition_id: milestoneId,
        status: reopening ? 'pending' : 'completed',
        target_date: milestone.targetDate,
        target_date_override: milestone.targetDate && milestone.targetDate !== milestone.computedTargetDate
          ? milestone.targetDate
          : null,
        completed_on: reopening ? null : today(),
        assignee_user_id: milestone.assigneeId,
        comment: ''
      });
      notify(reopening ? 'Milestone reopened.' : 'Milestone marked complete.', 'success');
      await loadForStyleOrder(styleId, state.mount);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update milestone status.', 'error');
      button.disabled = false;
    }
  }

  function renderHistory(milestone) {
    if (!milestone.history.length) return '<p class="ta-no-history">No updates recorded yet.</p>';
    return `<ol class="ta-history">${milestone.history.map(event => {
      const actor = state.data.profiles.find(profile => profile.id === event.created_by);
      const message = event.comment ? `<p>${escapeHtml(event.comment)}</p>` : '';
      const dateChange = event.target_date
        ? `<small>Target ${escapeHtml(formatDate(event.target_date))}</small>`
        : '';
      return `<li><span class="ta-history-dot"></span><div><strong>${escapeHtml(profileName(actor))}</strong><small>${escapeHtml(formatDate(event.created_at))} · ${escapeHtml(String(event.status || '').replace(/_/g, ' '))}</small>${dateChange}${message}</div></li>`;
    }).join('')}</ol>`;
  }

  function openActivity(styleId, milestoneId) {
    const order = state.data.orders.find(item => item.id === styleId);
    const milestone = order && milestonesFor(order).find(item => item.milestone_definition_id === milestoneId);
    if (!order || !milestone) {
      notify('The selected milestone is not available for this style.', 'error');
      return;
    }
    const modal = root().querySelector('[data-modal="activity"]');
    const form = modal.querySelector('[data-form="activity"]');
    const canEdit = window.hasPermission?.('ta_templates_edit') === true;
    state.modal = { styleId, milestoneId };
    modal.querySelector('[data-role="modal-title"]').textContent = milestone.name;
    modal.querySelector('[data-role="modal-context"]').textContent =
      `${orderName(order)} · ${buyerName(order)} · ${departmentName(order)}`;
    form.elements.status.value = milestone.saved?.status || 'pending';
    form.elements.target_date.value = milestone.targetDate || '';
    form.elements.completed_on.value = milestone.saved?.completed_on || '';
    form.elements.assignee_user_id.innerHTML = '<option value="">Unassigned</option>' +
      state.data.profiles.map(profile =>
        `<option value="${escapeHtml(profile.id)}">${escapeHtml(profileName(profile))}</option>`
      ).join('');
    form.elements.assignee_user_id.value = milestone.assigneeId || '';
    form.elements.comment.value = '';
    form.querySelectorAll('input, select, textarea, button[type="submit"]').forEach(control => {
      if (control.matches('[data-action="close-modal"]')) return;
      control.disabled = !canEdit;
    });
    form.querySelector('[data-role="modal-history"]').innerHTML = renderHistory(milestone);
    modal.hidden = false;
  }

  function exportRows(styles) {
    return styles.flatMap(style => style.milestones.map(milestone => {
      const owner = milestoneOwner(style.order, milestone);
      return [
        orderName(style.order),
        buyerName(style.order),
        style.order.color || '',
        style.order.season || '',
        formatDate(style.order.order_confirmation_date),
        formatDate(style.order.est_pcd_date),
        milestone.name,
        owner.name,
        formatDate(milestone.targetDate),
        formatDate(milestone.saved?.completed_on),
        varianceFor(milestone),
        milestone.statusInfo.label
      ];
    }));
  }

  function exportPdf() {
    const JsPDF = window.jspdf?.jsPDF;
    if (typeof JsPDF !== 'function') {
      notify('PDF export is unavailable because the PDF library did not load.', 'error');
      return;
    }
    const order = state.data.orders.find(item => item.id === state.selectedStyleId);
    if (!order) {
      notify('Select a style before exporting its status report.', 'info');
      return;
    }
    const rows = exportRows([{ order, milestones: milestonesFor(order) }]);
    if (!rows.length) {
      notify('There are no milestones in this view to export.', 'info');
      return;
    }
    try {
      const report = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      report.setFont('helvetica', 'bold');
      report.setFontSize(14);
      report.text(`Style Milestones — ${orderName(order)}`, 14, 15);
      if (typeof report.autoTable !== 'function') {
        notify('PDF export is unavailable because the table plugin did not load.', 'error');
        return;
      }
      report.autoTable({
        startY: 22,
        head: [['Style', 'Buyer', 'Color', 'Season', 'Order Conf.', 'PCD', 'Milestone', 'Owner', 'Target', 'Completed', 'Variance', 'Status']],
        body: rows,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42], fontSize: 7 },
        bodyStyles: { fontSize: 6.5 }
      });
      report.save(`Style_${orderName(order)}_Milestones.pdf`);
      notify('Style milestone report exported.', 'success');
    } catch (error) {
      notify(error instanceof Error ? `PDF export failed: ${error.message}` : 'PDF export failed.', 'error');
    }
  }

  async function loadMarkup() {
    const container = root();
    if (!container) throw new Error('Milestones tab container is missing.');
    if (container.dataset.markupLoaded === 'true') return;
    if (!state.markupPromise) {
      state.markupPromise = (async () => {
        const response = await fetch('screens/ta-tracking.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Could not load milestone screen (${response.status}).`);
        container.innerHTML = await response.text();
        container.dataset.markupLoaded = 'true';
      })();
    }
    try {
      await state.markupPromise;
    } finally {
      state.markupPromise = null;
    }
  }

  function bindEvents() {
    const page = root();
    if (state.initialized) return;
    state.initialized = true;
    page.addEventListener('click', async event => {
      const target = event.target instanceof Element
        ? event.target.closest('[data-action], [data-style-status-filter]')
        : null;
      if (!target) return;
      if (target.dataset.styleStatusFilter) {
        state.styleStatusFilter = target.dataset.styleStatusFilter;
        renderStyleDetail();
        return;
      }
      if (target.dataset.action === 'export-style-pdf') {
        exportPdf();
        return;
      }
      if (target.dataset.action === 'close-modal') {
        root().querySelector('[data-modal="activity"]').hidden = true;
        state.modal = null;
        return;
      }
      if (target.dataset.action === 'toggle-complete') {
        await toggleMilestoneComplete(target.dataset.styleId, target.dataset.milestoneId, target);
        return;
      }
      if (target.dataset.action === 'edit-milestone') {
        openActivity(target.dataset.styleId, target.dataset.milestoneId);
      }
    });
    page.addEventListener('change', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const order = state.data?.orders.find(item => item.id === state.selectedStyleId);
      if (!order) return;
      if (target.matches('[data-action="select-all-milestones"]')) {
        state.selectedMilestoneIds = target.checked
          ? milestonesFor(order).map(item => item.milestone_definition_id)
          : [];
        renderStyleDetail();
      } else if (target.matches('[data-action="select-milestone"]')) {
        const milestoneId = target.dataset.milestoneId;
        state.selectedMilestoneIds = target.checked
          ? [...new Set([...state.selectedMilestoneIds, milestoneId])]
          : state.selectedMilestoneIds.filter(id => id !== milestoneId);
        renderStyleDetail();
      }
    });
    page.querySelector('[data-form="activity"]').addEventListener('submit', async event => {
      event.preventDefault();
      if (!state.modal) return;
      const form = event.currentTarget;
      const order = state.data.orders.find(item => item.id === state.modal.styleId);
      const milestone = order && milestonesFor(order).find(item =>
        item.milestone_definition_id === state.modal.milestoneId
      );
      if (!milestone) {
        notify('The selected milestone is no longer available.', 'error');
        return;
      }
      const styleId = state.modal.styleId;
      const targetDate = form.elements.target_date.value;
      const nextStatus = form.elements.status.value;
      const saveButton = form.querySelector('[data-role="save-activity"]');
      saveButton.disabled = true;
      try {
        await window.taTrackingData.save({
          style_order_id: state.modal.styleId,
          milestone_definition_id: state.modal.milestoneId,
          status: nextStatus,
          target_date: targetDate,
          target_date_override: targetDate && targetDate !== milestone.computedTargetDate ? targetDate : null,
          completed_on: nextStatus === 'completed' ? form.elements.completed_on.value : null,
          assignee_user_id: form.elements.assignee_user_id.value,
          comment: form.elements.comment.value
        });
        root().querySelector('[data-modal="activity"]').hidden = true;
        state.modal = null;
        notify('Milestone activity saved.', 'success');
        await loadForStyleOrder(styleId, state.mount);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Could not save milestone activity.', 'error');
        saveButton.disabled = false;
      }
    });
  }

  async function loadForStyleOrder(styleOrderId, mount) {
    if (!mount) {
      notify('Milestones tab container is unavailable.', 'error');
      return;
    }
    if (!styleOrderId) {
      mount.textContent = 'Open a style order to view its milestones.';
      return;
    }
    if (state.mount && state.mount !== mount) state.initialized = false;
    state.mount = mount;
    state.selectedStyleId = String(styleOrderId);
    state.styleStatusFilter = 'all';
    state.selectedMilestoneIds = [];
    const requestId = ++state.requestId;
    try {
      await loadMarkup();
      if (requestId !== state.requestId) return;
      bindEvents();
      state.data = { orders: [] };
      state.modal = null;
      root().querySelector('[data-modal="activity"]').hidden = true;
      renderStyleDetail();
      showMessage('Loading live style and milestone data…', false);
      state.data = await window.taTrackingData.load(state.selectedStyleId);
      if (requestId !== state.requestId) return;
      showMessage('', false);
      renderStyleDetail();
    } catch (error) {
      if (requestId !== state.requestId) return;
      showMessage(error instanceof Error ? error.message : 'Style Milestones could not be loaded.', true);
      notify(error instanceof Error ? error.message : 'Style Milestones could not be loaded.', 'error');
    }
  }

  window.TATracking = { loadForStyleOrder };
})();
