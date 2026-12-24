(function () {
  const state = {
    root: null,
    styleOrderId: '',
    orderData: null,
    assignments: { departments: [], profiles: [] },
    statusFilter: 'all',
    categoryFilter: '',
    dialog: null,
    loading: false
  };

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
    if (typeof window.showAppNotification === 'function') {
      window.showAppNotification(message, type || 'info');
    } else if (typeof window.showToast === 'function') {
      window.showToast(message, type || 'info');
    } else if (state.root) {
      const notice = state.root.querySelector('[data-role="approval-notice"]');
      if (notice) {
        notice.textContent = message;
        notice.hidden = false;
        notice.classList.toggle('is-error', type === 'error');
      }
    }
  }

  function formatDate(value) {
    const dateValue = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return '—';
    const date = new Date(`${dateValue}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(date);
  }

  function effectiveStatus(row, type, order) {
    const dueDate = row.due_date || dueDateFor(type, order);
    if (row.status === 'pending' && dueDate
      && String(dueDate).slice(0, 10) < new Date().toISOString().slice(0, 10)) {
      return 'overdue';
    }
    return row.status || 'pending';
  }

  function statusLabel(status) {
    return ({
      pending: 'Pending',
      submitted: 'Submitted',
      approved: 'Approved',
      rejected: 'Rejected',
      overdue: 'Overdue'
    })[status] || status;
  }

  function dueDateFor(type, order) {
    if (!type || !order) return '';
    const base = type.due_rule === 'before_fob_date'
      ? order.fob_date
      : order.order_confirmation_date;
    if (!base) return '';
    const date = new Date(`${String(base).slice(0, 10)}T00:00:00Z`);
    const days = Number(type.due_days) || 0;
    date.setUTCDate(date.getUTCDate() + (type.due_rule === 'before_fob_date' ? -days : days));
    return date.toISOString().slice(0, 10);
  }

  function visibleRows() {
    const data = state.orderData;
    if (!data) return [];
    const types = new Map(data.types.map(type => [type.id, type]));
    return data.rows.filter(row => {
      const type = types.get(row.approval_type_id);
      if (!type) return false;
      if (state.categoryFilter && type.category !== state.categoryFilter) return false;
      return state.statusFilter === 'all'
        || effectiveStatus(row, type, data.order) === state.statusFilter;
    }).sort((left, right) => {
      const leftType = types.get(left.approval_type_id);
      const rightType = types.get(right.approval_type_id);
      return String(leftType?.name || '').localeCompare(String(rightType?.name || ''))
        || String(left.scope_label || '').localeCompare(String(right.scope_label || ''));
    });
  }

  function renderFileButtons(files) {
    if (!Array.isArray(files) || !files.length) return '';
    return `<div class="style-order-approval-files">${files.map(file =>
      `<button type="button" class="style-order-approval-file" data-action="open-file"
        data-path="${escapeHtml(file.path)}" title="${escapeHtml(file.name)}">
        <i class="fas fa-paperclip" aria-hidden="true"></i>${escapeHtml(file.name)}
      </button>`
    ).join('')}</div>`;
  }

  function renderRows() {
    const data = state.orderData;
    const rows = visibleRows();
    const types = new Map(data.types.map(type => [type.id, type]));
    const profiles = new Map(state.assignments.profiles.map(profile => [profile.id, profile.full_name]));
    const departments = new Map(state.assignments.departments.map(department => [department.id, department.name]));
    if (!rows.length) {
      return `<tr><td class="style-order-approvals-empty" colspan="6">${
        data.rows.length
          ? 'No approvals match the selected filters.'
          : isConfirmedOrder(data.order)
            ? 'No approvals are available for this style order yet.'
            : 'No approval tasks yet. Manual approvals can be added now; automatic tasks are created after confirmation.'
      }</td></tr>`;
    }
    return rows.map(row => {
      const type = types.get(row.approval_type_id);
      const status = effectiveStatus(row, type, data.order);
      const dueDate = row.due_date || dueDateFor(type, data.order);
      const submittedFiles = Array.isArray(row.submitted_files) ? row.submitted_files : [];
      const approvedFiles = Array.isArray(row.approved_files) ? row.approved_files : [];
      const assigned = profiles.get(row.assigned_to);
      const department = departments.get(row.department_id);
      let action = '';
      if (status === 'pending' || status === 'overdue') {
        action = `<button type="button" class="style-order-approval-action" data-action="submit" data-id="${escapeHtml(row.id)}">Submit</button>`;
      } else if (status === 'rejected') {
        action = `<button type="button" class="style-order-approval-action" data-action="resubmit" data-id="${escapeHtml(row.id)}">Resubmit</button>`;
      } else if (status === 'submitted') {
        action = `<button type="button" class="style-order-approval-action is-success" data-action="decision" data-decision="approved" data-id="${escapeHtml(row.id)}">Approve</button>
          <button type="button" class="style-order-approval-action is-danger" data-action="decision" data-decision="rejected" data-id="${escapeHtml(row.id)}">Reject</button>`;
      } else if (status === 'approved') {
        action = `<button type="button" class="style-order-approval-action is-muted" data-action="reopen" data-id="${escapeHtml(row.id)}">Reopen</button>`;
      }
      const deleteAction = row.added_manually
        ? `<button type="button" class="style-order-approval-action is-danger is-icon" data-action="delete" data-id="${escapeHtml(row.id)}" title="Delete this manually added approval" aria-label="Delete this manually added approval">
            <i class="fas fa-trash" aria-hidden="true"></i>
          </button>`
        : '';
      return `<tr>
        <td>
          <strong class="style-order-approval-name">${escapeHtml(type.name)}</strong>
          <span class="style-order-approval-subtext">${escapeHtml(type.category)} · ${row.added_manually ? 'added manually' : 'generated from approval type'}</span>
          ${type.critical_before_ppm ? '<span class="approval-pill is-critical">Before PPM</span>' : ''}
          ${row.scope_label && row.scope_type !== 'whole_style' ? `<span class="approval-pill">${escapeHtml(row.scope_label)}</span>` : ''}
        </td>
        <td>${assigned ? `<strong>${escapeHtml(assigned)}</strong>${department ? `<span class="style-order-approval-subtext">${escapeHtml(department)}</span>` : ''}` : '—'}</td>
        <td class="${status === 'overdue' ? 'is-overdue' : ''}">${escapeHtml(formatDate(dueDate))}</td>
        <td>
          <span class="style-order-approval-file-count">Submitted ${submittedFiles.length} · Decision ${approvedFiles.length}</span>
          ${renderFileButtons(submittedFiles)}
          ${renderFileButtons(approvedFiles)}
        </td>
        <td><span class="style-order-approval-status is-${escapeHtml(status)}">${escapeHtml(statusLabel(status))}</span></td>
        <td><div class="style-order-approval-actions">
          ${action}
          ${deleteAction}
          <button type="button" class="style-order-approval-action is-muted" data-action="history" data-id="${escapeHtml(row.id)}">History</button>
        </div></td>
      </tr>`;
    }).join('');
  }

  function isConfirmedOrder(order) {
    return ['confirmed', 'complete', 'completed'].includes(String(order?.order_stage || '').toLowerCase());
  }

  function render() {
    if (!state.root || !state.orderData) return;
    const data = state.orderData;
    const statuses = ['pending', 'submitted', 'approved', 'rejected', 'overdue'];
    const counts = Object.fromEntries(statuses.map(status => [
      status,
      data.rows.filter(row => effectiveStatus(
        row,
        data.types.find(type => type.id === row.approval_type_id),
        data.order
      ) === status).length
    ]));
    const total = data.rows.length;
    const completion = total ? Math.round((counts.approved / total) * 100) : 0;
    const categories = [...new Set(data.types.map(type => String(type.category || '').trim()).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
    const isConfirmed = isConfirmedOrder(data.order);
    state.root.innerHTML = `
      <section class="style-order-approvals-card">
        <header class="style-order-approvals-header">
          <div class="style-order-approvals-heading">
            <h2>Approvals</h2>
            <p>${total} total · ${counts.pending} pending · ${counts.submitted} submitted · ${counts.approved} approved · ${counts.rejected} rejected · ${counts.overdue} overdue</p>
            <div class="style-order-approvals-progress">
              <span>Completion ${completion}%</span>
              <div><i style="width:${completion}%"></i></div>
            </div>
          </div>
          ${isConfirmed ? '' : `<p class="style-order-approvals-banner">
            This style order is ${escapeHtml(data.order.order_stage || 'not confirmed')}. Automatic approval tasks are created after confirmation; manual approvals can be added now.
          </p>`}
          <div class="style-order-approvals-tools">
            <label>
              <span class="visually-hidden">Filter approval status</span>
              <select data-filter="status">
                <option value="all"${state.statusFilter === 'all' ? ' selected' : ''}>All statuses</option>
                ${statuses.map(status => `<option value="${status}"${state.statusFilter === status ? ' selected' : ''}>${statusLabel(status)}</option>`).join('')}
              </select>
            </label>
            <label>
              <span class="visually-hidden">Filter approval category</span>
              <select data-filter="category">
                <option value="">All categories</option>
                ${categories.map(category => `<option value="${escapeHtml(category)}"${state.categoryFilter === category ? ' selected' : ''}>${escapeHtml(category)}</option>`).join('')}
              </select>
            </label>
            <button type="button" class="style-order-approval-action is-muted" data-action="print">
              <i class="far fa-file-lines" aria-hidden="true"></i> Print / Save PDF
            </button>
            <button type="button" class="style-order-approval-action is-primary" data-action="add" title="Add a manual approval to this style order">
              <i class="fas fa-plus" aria-hidden="true"></i> Add approval
            </button>
          </div>
        </header>
        <div class="style-order-approvals-stats">
          <article class="is-total"><div><span>Total approvals</span><strong>${total}</strong></div><i class="fas fa-clipboard-check" aria-hidden="true"></i></article>
          <article class="is-submitted"><div><span>Submitted</span><strong>${counts.submitted}</strong></div><i class="fas fa-paper-plane" aria-hidden="true"></i></article>
          <article class="is-approved"><div><span>Approved</span><strong>${counts.approved}</strong></div><i class="fas fa-circle-check" aria-hidden="true"></i></article>
          <article class="is-critical"><div><span>Critical before PPM</span><strong>${data.rows.filter(row =>
            row.status !== 'approved' && data.types.some(type => type.id === row.approval_type_id && type.critical_before_ppm)
          ).length}</strong></div><i class="fas fa-triangle-exclamation" aria-hidden="true"></i></article>
        </div>
        <div class="style-order-approvals-table-wrap">
          <table class="style-order-approvals-table">
            <thead><tr>
              <th>Approval</th><th>Assigned to</th><th>Due</th><th>Files</th><th>Status</th><th>Actions</th>
            </tr></thead>
            <tbody>${renderRows()}</tbody>
          </table>
        </div>
        <div class="style-order-approvals-notice" data-role="approval-notice" role="status" hidden></div>
        <div data-role="approval-dialog"></div>
      </section>`;
    renderDialog();
  }

  function selectedType() {
    const dialog = state.dialog;
    return state.orderData?.types.find(type => type.id === dialog?.approvalTypeId) || null;
  }

  function renderDialog() {
    const host = state.root?.querySelector('[data-role="approval-dialog"]');
    if (!host) return;
    const dialog = state.dialog;
    if (!dialog) {
      host.innerHTML = '';
      return;
    }
    const data = state.orderData;
    const types = data.types.filter(type =>
      type.is_active !== false
      && (!type.customer_id || type.customer_id === data.order.customer_id)
    );
    if (dialog.kind === 'add') {
      const type = selectedType();
      host.innerHTML = `<div class="style-order-approval-backdrop" data-action="dismiss">
        <form class="style-order-approval-dialog" data-form="add">
          <header><div><h3>Add approval</h3><p>Choose an approval type and configure it for this style order.</p></div>
            <button type="button" class="style-order-approval-close" data-action="close" aria-label="Close">×</button></header>
          <div class="style-order-approval-dialog-body">
            <label>Approval type
              <select name="approval_type_id" data-role="approval-type" required>
                <option value="">Select approval type</option>
                ${types.map(item => `<option value="${escapeHtml(item.id)}"${item.id === dialog.approvalTypeId ? ' selected' : ''}>${escapeHtml(item.name)} · ${escapeHtml(item.category)}</option>`).join('')}
              </select>
            </label>
            <label>Create for
              <select name="creates_for" data-role="approval-scope" required>
                <option value="whole_style"${dialog.createsFor === 'whole_style' ? ' selected' : ''}>Whole style</option>
                <option value="each_colorway"${dialog.createsFor === 'each_colorway' ? ' selected' : ''}>Each colorway</option>
                <option value="each_fabric"${dialog.createsFor === 'each_fabric' ? ' selected' : ''}>Each fabric</option>
              </select>
            </label>
            <p class="style-order-approval-help">${type
              ? `${escapeHtml(type.name)} is configured for ${escapeHtml(type.creates_for.replace(/_/g, ' '))}; you can change the scope for this order.`
              : 'The selected scope determines how many approval tasks are created.'}</p>
            <div class="style-order-approval-dialog-grid">
              <label>Due date<input name="due_date" type="date" required value="${escapeHtml(dialog.dueDate)}"></label>
              <label>Department
                <select name="department_id" data-role="department">
                  <option value="">Select department</option>
                  ${state.assignments.departments.map(item => `<option value="${escapeHtml(item.id)}"${item.id === dialog.departmentId ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}
                </select>
              </label>
            </div>
            <label>Assigned person
              <select name="assigned_to" data-role="assignee"${dialog.departmentId && !state.assignments.profilesError ? '' : ' disabled'}>
                <option value="">${state.assignments.profilesError
                  ? 'User list unavailable'
                  : dialog.departmentId ? 'Select person' : 'Select department first'}</option>
                ${state.assignments.profiles.map(item => `<option value="${escapeHtml(item.id)}"${item.id === dialog.assignedTo ? ' selected' : ''}>${escapeHtml(item.full_name)}</option>`).join('')}
              </select>
            </label>
            ${state.assignments.profilesError
              ? `<p class="style-order-approval-help">Assigned-user options could not be loaded: ${escapeHtml(state.assignments.profilesError)}</p>`
              : ''}
            <label>Description<textarea name="description" rows="3" maxlength="2000" placeholder="Add context for this approval">${escapeHtml(dialog.description || '')}</textarea></label>
          </div>
          <footer><span>${type ? `Adds approval tasks to ${escapeHtml(data.order.style_number || data.order.style_name || 'this style order')}.` : 'Select an approval type to continue.'}</span>
            <div><button type="button" class="style-order-approval-action is-muted" data-action="close">Cancel</button>
            <button type="submit" class="style-order-approval-action is-primary"${types.length ? '' : ' disabled'}>Add approval</button></div>
          </footer>
        </form>
      </div>`;
      return;
    }
    if (dialog.kind === 'history') {
      const row = data.rows.find(item => item.id === dialog.rowId);
      const type = data.types.find(item => item.id === row?.approval_type_id);
      const profiles = new Map(state.assignments.profiles.map(profile => [profile.id, profile.full_name]));
      const history = Array.isArray(row?.activity_history) ? [...row.activity_history].reverse() : [];
      host.innerHTML = `<div class="style-order-approval-backdrop" data-action="dismiss">
        <section class="style-order-approval-dialog is-history">
          <header><div><h3>${escapeHtml(type?.name || 'Approval')} · Activity history</h3>
            <p>Style #${escapeHtml(data.order.style_number || data.order.style_name || '')} · Due ${escapeHtml(formatDate(row?.due_date || dueDateFor(type, data.order)))}</p></div>
            <button type="button" class="style-order-approval-close" data-action="close" aria-label="Close">×</button></header>
          <div class="style-order-approval-history">${history.length ? history.map(item => `
            <article><strong>${escapeHtml(item.action || 'Updated')}</strong>
              ${item.notes ? `<p>${escapeHtml(item.notes)}</p>` : ''}
              <span>${escapeHtml(formatDate(item.occurred_at))} · ${escapeHtml(profiles.get(item.actor_user_id) || 'Company user')}</span>
              ${(item.file_names || []).map(name => `<span class="style-order-approval-subtext">${escapeHtml(name)}</span>`).join('')}
            </article>`).join('') : '<p class="style-order-approvals-empty">No activity has been recorded yet.</p>'}</div>
          <footer><span></span><div><button type="button" class="style-order-approval-action is-muted" data-action="close">Close</button></div></footer>
        </section>
      </div>`;
      return;
    }

    const row = data.rows.find(item => item.id === dialog.rowId);
    const type = data.types.find(item => item.id === row?.approval_type_id);
    if (!row || !type) {
      state.dialog = null;
      host.innerHTML = '';
      return;
    }
    const decision = dialog.kind === 'decision';
    const resubmit = dialog.kind === 'resubmit';
    const drawerTitle = resubmit ? `Resubmit ${type.name}` : type.name;
    host.innerHTML = `<div class="style-order-approval-backdrop" data-action="dismiss">
      <form class="style-order-approval-dialog is-drawer" data-form="action">
        <header><div><h3>${escapeHtml(drawerTitle)}</h3>
          <p>${escapeHtml(type.category)} · Approved by ${escapeHtml(type.approved_by)} · Due ${escapeHtml(formatDate(row.due_date || dueDateFor(type, data.order)))}</p></div>
          <button type="button" class="style-order-approval-close" data-action="close" aria-label="Close">×</button></header>
        <div class="style-order-approval-dialog-body">
          ${decision ? `<label>Decision
            <select name="decision" data-role="decision">
              <option value="approved"${dialog.decision === 'approved' ? ' selected' : ''}>Approved</option>
              <option value="rejected"${dialog.decision === 'rejected' ? ' selected' : ''}>Rejected</option>
            </select>
          </label>` : `<label>Samples submitted (qty)
            <input name="samples_submitted" type="number" min="0" max="100" step="1" value="${escapeHtml(row.samples_submitted || type.samples_required || 0)}">
          </label>`}
          <label>${decision ? 'Decision files (optional)' : 'Files to submit (optional)'}
            <input name="files" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx">
            <span class="style-order-approval-help" data-role="selected-files">${decision
              ? 'Optionally attach documents related to this decision.'
              : 'Optionally attach supporting files. Previously submitted files remain attached.'}</span>
          </label>
          <label>Notes<textarea name="notes" rows="5" maxlength="2000" placeholder="${decision ? 'Decision comments...' : 'Submission remarks, courier details, or sample information...'}"></textarea></label>
        </div>
        <footer><span>${decision ? 'Record the buyer or internal review decision.' : resubmit ? 'Optionally attach a revised package when resubmitting.' : 'You can attach an approval package, but it is optional.'}</span>
          <div><button type="button" class="style-order-approval-action is-muted" data-action="close">Cancel</button>
          <button type="submit" data-role="decision-submit" class="style-order-approval-action ${decision ? 'is-success' : 'is-primary'}">${decision ? dialog.decision === 'rejected' ? 'Record rejection' : 'Record approval' : resubmit ? 'Resubmit for approval' : 'Submit for approval'}</button></div>
        </footer>
      </form>
    </div>`;
  }

  async function reload() {
    const [orderData, assignments] = await Promise.all([
      window.approvalManagementData.loadForOrder(state.styleOrderId),
      window.approvalManagementData.loadAssignmentOptions()
    ]);
    state.orderData = orderData;
    state.assignments = assignments;
    render();
  }

  function defaultDueDate(type) {
    return dueDateFor(type, state.orderData?.order) || new Date().toISOString().slice(0, 10);
  }

  function openAddDialog() {
    const type = state.orderData.types.find(item =>
      item.is_active !== false
      && (!item.customer_id || item.customer_id === state.orderData.order.customer_id)
    );
    state.dialog = {
      kind: 'add',
      approvalTypeId: type?.id || '',
      createsFor: type?.creates_for || 'whole_style',
      dueDate: type ? defaultDueDate(type) : new Date().toISOString().slice(0, 10),
      departmentId: '',
      assignedTo: '',
      description: ''
    };
    renderDialog();
  }

  async function submitAddForm(form) {
    const formData = new FormData(form);
    const typeId = String(formData.get('approval_type_id') || '');
    const count = await window.approvalManagementData.addApprovalToOrder(
      state.styleOrderId,
      typeId,
      {
        creates_for: formData.get('creates_for'),
        due_date: formData.get('due_date'),
        department_id: formData.get('department_id'),
        assigned_to: formData.get('assigned_to'),
        description: formData.get('description')
      }
    );
    state.dialog = null;
    await reload();
    notify(count
      ? `${count} approval task${count === 1 ? '' : 's'} added to the style order.`
      : 'Those approval tasks already exist for this style order.',
    count ? 'success' : 'info');
  }

  async function submitActionForm(form) {
    const rowId = state.dialog?.rowId;
    if (!rowId) return;
    const formData = new FormData(form);
    const decision = state.dialog.kind === 'decision';
    const resubmit = state.dialog.kind === 'resubmit';
    const status = decision ? String(formData.get('decision')) : 'submitted';
    const filesInput = form.querySelector('input[type="file"]');
    await window.approvalManagementData.recordOrderApprovalAction(rowId, {
      status,
      decision: decision ? status : '',
      action_label: resubmit ? 'resubmitted' : 'submitted',
      file_kind: decision ? 'approved' : 'submitted',
      files: Array.from(filesInput?.files || []),
      samples_submitted: decision ? undefined : Number(formData.get('samples_submitted')),
      notes: formData.get('notes')
    });
    state.dialog = null;
    await reload();
    notify(status === 'submitted'
      ? resubmit ? 'Approval resubmitted for review.' : 'Approval submitted for review.'
      : `Approval marked ${status}.`,
    'success');
  }

  async function handleClick(event) {
    const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
    if (!target || !state.root.contains(target)) return;
    const action = target.dataset.action;
    if (action === 'dismiss') {
      if (event.target === target) {
        state.dialog = null;
        renderDialog();
      }
    } else if (action === 'close') {
      state.dialog = null;
      renderDialog();
    } else if (action === 'add') {
      openAddDialog();
    } else if (action === 'submit' || action === 'resubmit' || action === 'decision' || action === 'history') {
      state.dialog = {
        kind: action,
        rowId: target.dataset.id,
        decision: target.dataset.decision || 'approved'
      };
      renderDialog();
    } else if (action === 'reopen') {
      try {
        await window.approvalManagementData.recordOrderApprovalAction(target.dataset.id, {
          status: 'pending',
          notes: ''
        });
        await reload();
        notify('Approval reopened.', 'success');
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Approval could not be reopened.', 'error');
      }
    } else if (action === 'delete') {
      if (!window.confirm('Delete this manually added approval? Its submitted and decision files will also be deleted. This cannot be undone.')) return;
      let result;
      try {
        result = await window.approvalManagementData.deleteManualApproval(target.dataset.id);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Approval could not be deleted.', 'error');
        return;
      }
      try {
        await reload();
      } catch (error) {
        notify(`Approval was deleted, but the list could not be refreshed: ${error instanceof Error ? error.message : 'Refresh the page to update the list.'}`, 'error');
        return;
      }
      notify(result.fileCleanupError || 'Manually added approval deleted.', result.fileCleanupError ? 'error' : 'success');
    } else if (action === 'open-file') {
      try {
        const url = await window.approvalManagementData.createApprovalFileUrl(target.dataset.path);
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Approval file could not be opened.', 'error');
      }
    } else if (action === 'print') {
      window.print();
    }
  }

  function bindEvents() {
    if (state.root.dataset.approvalEventsBound === 'true') return;
    state.root.dataset.approvalEventsBound = 'true';
    state.root.addEventListener('click', event => { void handleClick(event); });
    state.root.addEventListener('change', event => {
      const target = event.target;
      if (target.matches('[data-filter="status"]')) {
        state.statusFilter = target.value;
        render();
      } else if (target.matches('[data-filter="category"]')) {
        state.categoryFilter = target.value;
        render();
      } else if (target.matches('[data-role="approval-type"]')) {
        const type = state.orderData.types.find(item => item.id === target.value);
        state.dialog.approvalTypeId = target.value;
        state.dialog.createsFor = type?.creates_for || 'whole_style';
        state.dialog.dueDate = type ? defaultDueDate(type) : new Date().toISOString().slice(0, 10);
        renderDialog();
      } else if (target.matches('[data-role="department"]')) {
        state.dialog.departmentId = target.value;
        state.dialog.assignedTo = '';
        renderDialog();
      } else if (target.matches('[data-role="approval-scope"]')) {
        state.dialog.createsFor = target.value;
      } else if (target.matches('[data-role="decision"]')) {
        const submitButton = state.root.querySelector('[data-role="decision-submit"]');
        if (submitButton) submitButton.textContent = target.value === 'rejected' ? 'Record rejection' : 'Record approval';
      } else if (target.matches('input[type="file"]')) {
        const label = state.root.querySelector('[data-role="selected-files"]');
        if (label) label.textContent = Array.from(target.files || []).map(file => file.name).join(' · ')
          || 'Optional · PDF, images, Excel and Word files · 25 MB per file';
      }
    });
    state.root.addEventListener('submit', event => {
      const form = event.target;
      if (form.matches('[data-form="add"]')) {
        event.preventDefault();
        void submitAddForm(form).catch(error =>
          notify(error instanceof Error ? error.message : 'Approval could not be added.', 'error')
        );
      } else if (form.matches('[data-form="action"]')) {
        event.preventDefault();
        void submitActionForm(form).catch(error =>
          notify(error instanceof Error ? error.message : 'Approval action could not be saved.', 'error')
        );
      }
    });
  }

  async function open(styleOrderId, mount) {
    const target = mount || document.querySelector('#tab-approvals [data-role="style-order-approvals"]');
    if (!target) return;
    state.root = target;
    bindEvents();
    state.styleOrderId = String(styleOrderId || '');
    state.orderData = null;
    state.dialog = null;
    if (!state.styleOrderId) {
      target.innerHTML = '<p class="style-order-approvals-empty">Open a style order to review its approvals.</p>';
      return;
    }
    target.innerHTML = '<p class="style-order-approvals-empty">Loading style order approvals…</p>';
    try {
      if (!window.approvalManagementData
        || typeof window.approvalManagementData.loadForOrder !== 'function') {
        throw new Error('Approval data services are unavailable. Refresh the application and retry.');
      }
      await reload();
    } catch (error) {
      target.innerHTML = `<p class="style-order-approvals-error">${escapeHtml(error instanceof Error
        ? error.message
        : 'Style order approvals could not be loaded.')}</p>`;
    }
  }

  window.styleOrderApprovalsModule = { open };
})();
