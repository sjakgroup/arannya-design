(function() {
  const state = {
    activeTab: 'milestone',
    data: null,
    editing: null
  };

  function root() {
    return document.getElementById('task-allocation-page');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function showMessage(message, isError) {
    const element = root()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function notify(message, type) {
    showMessage(message, type === 'error');
    if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
  }

  function assignmentKey(taskType, taskId, customerId, departmentId) {
    return [taskType, taskId, customerId, departmentId].join('::');
  }

  function isActiveRecord(record) {
    if (!record) return false;
    if (record.is_active !== undefined) return record.is_active !== false;
    if (record.status !== undefined) return String(record.status).toLowerCase() !== 'inactive';
    return true;
  }

  function visibleGroups() {
    const page = root();
    const search = (page.querySelector('[data-filter="search"]')?.value || '').trim().toLowerCase();
    const buyerFilter = page.querySelector('[data-filter="buyer"]')?.value || '';
    const includeInactive = page.querySelector('[data-filter="inactive"]')?.checked;
    const groups = [];
    (state.data?.customers || []).forEach(customer => {
      if (!includeInactive && !isActiveRecord(customer)) return;
      if (buyerFilter && customer.id !== buyerFilter) return;
      if (search && !String(customer.name || '').toLowerCase().includes(search)) {
        const hasDepartmentMatch = (state.data.buyerDepartments || []).some(department =>
          department.customer_id === customer.id &&
          String(department.name || '').toLowerCase().includes(search)
        );
        if (!hasDepartmentMatch) return;
      }
      const departments = (state.data.buyerDepartments || []).filter(department =>
        department.customer_id === customer.id &&
        (includeInactive || isActiveRecord(department))
      ).sort((left, right) => String(left.name || '').localeCompare(String(right.name || '')));
      groups.push({ buyer: customer, departments });
    });
    return groups;
  }

  function taskRows() {
    if (state.activeTab === 'approval') {
      const sections = new Map();
      (state.data?.approvalTasks || []).filter(task => isActiveRecord(task)).forEach(task => {
        if (!sections.has(task.section)) sections.set(task.section, []);
        sections.get(task.section).push({ id: task.id, name: task.name, section: task.section, display_order: task.display_order });
      });
      return [...sections.entries()].map(([section, items]) => ({
        section,
        items: items.sort((left, right) => left.display_order - right.display_order)
      }));
    }
    const sections = new Map();
    (state.data?.milestones || []).filter(task => isActiveRecord(task)).forEach(task => {
      const section = task.category || 'MILESTONE';
      if (!sections.has(section)) sections.set(section, []);
      sections.get(section).push({ id: task.id, name: task.name, section, display_order: task.display_order });
    });
    return [...sections.entries()].map(([section, items]) => ({
      section,
      items: items.sort((left, right) => left.display_order - right.display_order)
    }));
  }

  function assignmentMap() {
    const map = new Map();
    (state.data?.assignments || []).forEach(assignment => {
      map.set(assignmentKey(assignment.task_type, assignment.task_id, assignment.customer_id, assignment.department_id), assignment);
    });
    return map;
  }

  function renderOptions() {
    const page = root();
    const buyerFilter = page.querySelector('[data-filter="buyer"]');
    const departmentFilter = page.querySelector('[data-filter="department"]');
    const buyers = visibleGroups().map(group => group.buyer);
    const selectedBuyer = buyerFilter?.value || '';
    if (buyerFilter) {
      buyerFilter.innerHTML = '<option value="">All Buyers</option>' + buyers.map(buyer =>
        `<option value="${escapeHtml(buyer.id)}">${escapeHtml(buyer.name)}</option>`
      ).join('');
      if (buyers.some(buyer => buyer.id === selectedBuyer)) buyerFilter.value = selectedBuyer;
    }
    if (departmentFilter) {
      const previous = departmentFilter.value;
      departmentFilter.innerHTML = '<option value="">All Responsible Departments</option>' +
        (state.data?.departments || []).filter(department => isActiveRecord(department)).map(department =>
          `<option value="${escapeHtml(department.id)}">${escapeHtml(department.name)}</option>`
        ).join('');
      if ((state.data?.departments || []).some(department => department.id === previous)) departmentFilter.value = previous;
    }
  }

  function renderMatrix() {
    const page = root();
    const groups = visibleGroups();
    const sections = taskRows();
    const allColumns = groups.flatMap(group => group.departments.map(department => ({
      customerId: group.buyer.id,
      customerName: group.buyer.name,
      departmentId: department.id,
      departmentName: department.name
    })));
    const allRows = sections.flatMap(section => section.items);
    const assignments = assignmentMap();
    const departmentFilter = page.querySelector('[data-filter="department"]')?.value || '';
    const unassignedOnly = page.querySelector('[data-filter="unassigned"]')?.checked;
    let assignedCount = 0;
    allRows.forEach(task => allColumns.forEach(column => {
      if (assignments.has(assignmentKey(state.activeTab, task.id, column.customerId, column.departmentId))) assignedCount++;
    }));
    page.querySelector('[data-role="assigned-count"]').textContent = assignedCount.toLocaleString();
    page.querySelector('[data-role="total-count"]').textContent = (allRows.length * allColumns.length).toLocaleString();
    if (!allColumns.length || !allRows.length) {
      page.querySelector('[data-role="matrix"]').innerHTML =
        '<div class="task-allocation-empty">No buyer departments or allocation tasks are available for this company.</div>';
      return;
    }

    const buyerHeaders = groups.map(group =>
      `<th colspan="${group.departments.length}">${escapeHtml(group.buyer.name)}</th>`
    ).join('');
    const departmentHeaders = allColumns.map(column =>
      `<th>${escapeHtml(column.departmentName)}</th>`
    ).join('');
    let body = '';
    sections.forEach(section => {
      const visibleItems = section.items.filter(task => {
        if (!unassignedOnly) return true;
        return allColumns.some(column =>
          !assignments.has(assignmentKey(state.activeTab, task.id, column.customerId, column.departmentId))
        );
      });
      if (!visibleItems.length) return;
      body += `<tr class="task-allocation-section-row"><td colspan="${allColumns.length + 1}">${escapeHtml(section.section)}</td></tr>`;
      visibleItems.forEach(task => {
        body += `<tr><th class="task-allocation-task-name">${escapeHtml(task.name)}</th>`;
        allColumns.forEach(column => {
          const key = assignmentKey(state.activeTab, task.id, column.customerId, column.departmentId);
          const assignment = assignments.get(key);
          const matchesDepartment = !departmentFilter ||
            (assignment && assignment.responsible_department_id === departmentFilter);
          if (assignment && matchesDepartment) {
            const department = (state.data.departments || []).find(item => item.id === assignment.responsible_department_id);
            const profile = (state.data.profiles || []).find(item => item.id === assignment.assignee_user_id);
            const ownerName = assignment.assignee_name || profile?.full_name || profile?.email || 'Assigned';
            body += `<td><button type="button" class="task-allocation-cell" data-action="edit-assignment" data-task-id="${escapeHtml(task.id)}" data-task-name="${escapeHtml(task.name)}" data-customer-id="${escapeHtml(column.customerId)}" data-customer-name="${escapeHtml(column.customerName)}" data-department-id="${escapeHtml(column.departmentId)}" data-department-name="${escapeHtml(column.departmentName)}"><strong>${escapeHtml(department?.name || 'Department')}</strong><span>${escapeHtml(ownerName)}</span></button></td>`;
          } else {
            body += `<td><button type="button" class="task-allocation-cell is-unassigned" data-action="edit-assignment" data-task-id="${escapeHtml(task.id)}" data-task-name="${escapeHtml(task.name)}" data-customer-id="${escapeHtml(column.customerId)}" data-customer-name="${escapeHtml(column.customerName)}" data-department-id="${escapeHtml(column.departmentId)}" data-department-name="${escapeHtml(column.departmentName)}">Click to assign</button></td>`;
          }
        });
        body += '</tr>';
      });
    });
    page.querySelector('[data-role="matrix"]').innerHTML = `
      <table class="task-allocation-table">
        <thead><tr><th rowspan="2">Task</th>${buyerHeaders}</tr><tr>${departmentHeaders}</tr></thead>
        <tbody>${body}</tbody>
      </table>`;
  }

  function populateModalOptions() {
    const page = root();
    const departments = (state.data.departments || []).filter(department => isActiveRecord(department));
    const departmentOptions = departments.map(department =>
      `<option value="${escapeHtml(department.id)}">${escapeHtml(department.name)}</option>`
    ).join('');
    page.querySelectorAll('[name="responsible_department_id"]').forEach(select => {
      select.innerHTML = `<option value="">${departments.length ? 'Select department' : 'No active departments'}</option>${departmentOptions}`;
      select.disabled = departments.length === 0;
    });
    page.querySelectorAll('[name="assignee_user_id"]').forEach(select => {
      setAssigneeOptions(select, '', '');
    });
  }

  function setAssigneeOptions(select, departmentId, selectedUserId) {
    const department = (state.data.departments || []).find(item => item.id === departmentId);
    const departmentName = String(department?.name || '').trim().toLowerCase();
    const profiles = departmentName
      ? (state.data.profiles || []).filter(profile =>
        profile.is_active !== false
        && (
          String(profile.department_id || '').trim().toLowerCase() === String(departmentId).trim().toLowerCase()
          || String(profile.department || '').trim().toLowerCase() === departmentName
          || String(profile.department || '').trim() === String(departmentId).trim()
        )
      )
      : [];
    const placeholder = !departmentId
      ? 'Select department first'
      : profiles.length
        ? 'No individual'
        : 'No active users in this department';
    select.innerHTML = `<option value="">${placeholder}</option>${profiles.map(profile =>
      `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.full_name || profile.email || 'User')}</option>`
    ).join('')}`;
    select.disabled = !departmentId || profiles.length === 0;
    select.value = profiles.some(profile => profile.id === selectedUserId) ? selectedUserId : '';
  }

  function openAssignment(button) {
    const modal = root().querySelector('[data-modal="assignment"]');
    state.editing = {
      taskType: state.activeTab,
      taskId: button.dataset.taskId,
      taskName: button.dataset.taskName,
      customerId: button.dataset.customerId,
      customerName: button.dataset.customerName,
      departmentId: button.dataset.departmentId,
      departmentName: button.dataset.departmentName
    };
    const key = assignmentKey(state.editing.taskType, state.editing.taskId, state.editing.customerId, state.editing.departmentId);
    const existing = assignmentMap().get(key);
    modal.querySelector('[data-role="assignment-context"]').textContent =
      `${state.editing.customerName} • ${state.editing.departmentName}`;
    modal.querySelector('[data-role="assignment-title"]').textContent = state.editing.taskName;
    const departmentSelect = modal.querySelector('[name="responsible_department_id"]');
    const assigneeSelect = modal.querySelector('[name="assignee_user_id"]');
    departmentSelect.value = existing?.responsible_department_id || '';
    setAssigneeOptions(assigneeSelect, departmentSelect.value, existing?.assignee_user_id || '');
    modal.hidden = false;
  }

  function openBulk() {
    const page = root();
    const modal = page.querySelector('[data-modal="bulk"]');
    const buyerSelect = modal.querySelector('[name="customer_id"]');
    buyerSelect.innerHTML = '<option value="">Select buyer</option>' + visibleGroups().map(group =>
      `<option value="${escapeHtml(group.buyer.id)}">${escapeHtml(group.buyer.name)} (${group.departments.length} departments)</option>`
    ).join('');
    const sectionSelect = modal.querySelector('[name="section"]');
    sectionSelect.innerHTML = '<option value="">All Sections</option>' +
      taskRows().map(section => `<option value="${escapeHtml(section.section)}">${escapeHtml(section.section)}</option>`).join('');
    const departmentSelect = modal.querySelector('[name="responsible_department_id"]');
    departmentSelect.value = '';
    setAssigneeOptions(modal.querySelector('[name="assignee_user_id"]'), '', '');
    modal.hidden = false;
  }

  function toggleCustomSection(form) {
    const custom = form.elements.section.value === '__custom';
    const wrap = form.querySelector('[data-role="custom-section-wrap"]');
    if (wrap) wrap.hidden = !custom;
    if (form.elements.custom_section) form.elements.custom_section.required = custom;
  }

  function populateTaskBuyerDepartments(form, customerId) {
    const select = form.elements.buyer_department_id;
    const departments = (state.data.buyerDepartments || []).filter(department =>
      department.customer_id === customerId && isActiveRecord(department)
    ).sort((left, right) => String(left.name || '').localeCompare(String(right.name || '')));
    select.innerHTML = `<option value="">${customerId ? 'Select buyer department' : 'Select buyer first'}</option>` +
      departments.map(department =>
        `<option value="${escapeHtml(department.id)}">${escapeHtml(department.name)}</option>`
      ).join('');
    select.disabled = !customerId || departments.length === 0;
  }

  function openTaskModal() {
    const modal = root().querySelector('[data-modal="task"]');
    const form = modal.querySelector('form');
    form.reset();
    form.elements.customer_id.innerHTML = '<option value="">No initial assignment</option>' +
      visibleGroups().map(group =>
        `<option value="${escapeHtml(group.buyer.id)}">${escapeHtml(group.buyer.name)}</option>`
      ).join('');
    populateTaskBuyerDepartments(form, '');
    const departmentSelect = form.elements.responsible_department_id;
    departmentSelect.innerHTML = '<option value="">No responsible department</option>' +
      (state.data.departments || []).filter(department => isActiveRecord(department)).map(department =>
        `<option value="${escapeHtml(department.id)}">${escapeHtml(department.name)}</option>`
      ).join('');
    setAssigneeOptions(form.elements.assignee_user_id, '', '');
    form.elements.section.value = 'PPM Readiness';
    toggleCustomSection(form);
    modal.hidden = false;
  }

  async function saveTask(event) {
    event.preventDefault();
    if (state.activeTab !== 'milestone') {
      notify('Add Task is only available under Milestone Allocation.', 'error');
      return;
    }
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const section = form.elements.section.value === '__custom'
      ? form.elements.custom_section.value.trim()
      : form.elements.section.value;
    const leadDays = form.elements.lead_days.value;
    const customerId = form.elements.customer_id.value;
    const buyerDepartmentId = form.elements.buyer_department_id.value;
    const departmentId = form.elements.responsible_department_id.value;
    const userId = form.elements.assignee_user_id.value;
    if (!name) {
      notify('Enter a task name.', 'error');
      return;
    }
    if (!section) {
      notify('Enter a stage / group for the task.', 'error');
      return;
    }
    if (customerId && !buyerDepartmentId) {
      notify('Select a buyer department for the initial assignment, or clear the buyer.', 'error');
      return;
    }
    const displayOrder = Math.max(
      0,
      ...(state.data.milestones || []).map(task => Number(task.display_order) || 0)
    ) + 1;
    try {
      const created = await window.taskAllocationData.createMilestoneTask({
        name,
        category: section,
        default_offset_days: leadDays,
        display_order: displayOrder
      });
      if (customerId && buyerDepartmentId) {
        const profile = (state.data.profiles || []).find(item => item.id === userId);
        await window.taskAllocationData.saveAssignment({
          task_type: 'milestone',
          task_id: created.id,
          customer_id: customerId,
          department_id: buyerDepartmentId,
          responsible_department_id: departmentId || null,
          assignee_user_id: userId || null,
          assignee_name: profile?.full_name || profile?.email || ''
        });
      }
      await load();
      closeModals();
      notify(`Task "${name}" added to the Milestone Allocation matrix.`, 'success');
    } catch (error) {
      notify(error.message || 'Could not add task.', 'error');
    }
  }

  function closeModals() {
    root().querySelectorAll('[data-modal]').forEach(modal => { modal.hidden = true; });
  }

  async function saveAssignment(event) {
    event.preventDefault();
    if (!state.editing) return;
    const form = event.currentTarget;
    const departmentId = form.elements.responsible_department_id.value;
    const userId = form.elements.assignee_user_id.value;
    if (!departmentId) {
      notify('Select a department first.', 'error');
      return;
    }
    const profile = (state.data.profiles || []).find(item => item.id === userId);
    try {
      await window.taskAllocationData.saveAssignment({
        task_type: state.editing.taskType,
        task_id: state.editing.taskId,
        customer_id: state.editing.customerId,
        department_id: state.editing.departmentId,
        responsible_department_id: departmentId || null,
        assignee_user_id: userId || null,
        assignee_name: profile?.full_name || profile?.email || ''
      });
      await load();
      closeModals();
      notify('Task assignment saved.', 'success');
    } catch (error) {
      notify(error.message || 'Could not save task assignment.', 'error');
    }
  }

  async function clearAssignment() {
    if (!state.editing) return;
    try {
      await window.taskAllocationData.clearAssignment({
        task_type: state.editing.taskType,
        task_id: state.editing.taskId,
        customer_id: state.editing.customerId,
        department_id: state.editing.departmentId
      });
      await load();
      closeModals();
      notify('Task assignment cleared.', 'success');
    } catch (error) {
      notify(error.message || 'Could not clear task assignment.', 'error');
    }
  }

  async function saveBulk(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const customerId = form.elements.customer_id.value;
    const section = form.elements.section.value;
    const departmentId = form.elements.responsible_department_id.value;
    const userId = form.elements.assignee_user_id.value;
    if (!customerId || !departmentId) {
      notify(!customerId ? 'Select a target buyer for bulk assignment.' : 'Select a department first.', 'error');
      return;
    }
    const customer = (state.data.customers || []).find(item => item.id === customerId);
    const buyerDepartments = (state.data.buyerDepartments || []).filter(item =>
      item.customer_id === customerId && isActiveRecord(item)
    );
    const profile = (state.data.profiles || []).find(item => item.id === userId);
    const sections = taskRows().filter(taskSection => !section || taskSection.section === section);
    const tasks = sections.flatMap(taskSection => taskSection.items);
    try {
      for (const task of tasks) {
        for (const buyerDepartment of buyerDepartments) {
          await window.taskAllocationData.saveAssignment({
            task_type: state.activeTab,
            task_id: task.id,
            customer_id: customerId,
            department_id: buyerDepartment.id,
            responsible_department_id: departmentId || null,
            assignee_user_id: userId || null,
            assignee_name: profile?.full_name || profile?.email || ''
          });
        }
      }
      await load();
      closeModals();
      notify(`Bulk assignment applied to ${customer?.name || 'selected buyer'} across ${buyerDepartments.length} departments.`, 'success');
    } catch (error) {
      notify(error.message || 'Could not apply bulk assignment.', 'error');
    }
  }

  function exportCsv() {
    const groups = visibleGroups();
    const columns = groups.flatMap(group => group.departments.map(department => ({
      customerId: group.buyer.id,
      customerName: group.buyer.name,
      departmentId: department.id,
      departmentName: department.name
    })));
    const assignments = assignmentMap();
    const rows = [['Task', ...columns.map(column => `${column.customerName} - ${column.departmentName}`)]];
    taskRows().forEach(section => section.items.forEach(task => {
      rows.push([task.name, ...columns.map(column => {
        const assignment = assignments.get(assignmentKey(state.activeTab, task.id, column.customerId, column.departmentId));
        if (!assignment) return 'Unassigned';
        const department = (state.data.departments || []).find(item => item.id === assignment.responsible_department_id);
        const profile = (state.data.profiles || []).find(item => item.id === assignment.assignee_user_id);
        return `${department?.name || ''}: ${assignment.assignee_name || profile?.full_name || profile?.email || ''}`;
      })]);
    }));
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `Task_Allocation_Matrix_${state.activeTab}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) {
      notify('PDF export is unavailable because jsPDF did not load.', 'error');
      return;
    }
    const report = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    if (typeof report.autoTable !== 'function') {
      notify('PDF export is unavailable because the table plugin did not load.', 'error');
      return;
    }
    const groups = visibleGroups();
    const columns = groups.flatMap(group => group.departments.map(department => ({
      customerId: group.buyer.id,
      customerName: group.buyer.name,
      departmentId: department.id,
      departmentName: department.name
    }))).slice(0, 8);
    const assignments = assignmentMap();
    report.setFont('helvetica', 'bold');
    report.setFontSize(14);
    report.text(`Task Allocation Matrix - ${state.activeTab === 'milestone' ? 'Milestones' : 'Approvals'}`, 14, 15);
    report.autoTable({
      startY: 22,
      head: [['Task', ...columns.map(column => `${column.customerName}\n${column.departmentName}`)]],
      body: taskRows().flatMap(section => section.items.map(task => [
        task.name,
        ...columns.map(column => {
          const assignment = assignments.get(assignmentKey(state.activeTab, task.id, column.customerId, column.departmentId));
          if (!assignment) return 'Unassigned';
          const department = (state.data.departments || []).find(item => item.id === assignment.responsible_department_id);
          const profile = (state.data.profiles || []).find(item => item.id === assignment.assignee_user_id);
          return `${department?.name || ''}\n${assignment.assignee_name || profile?.full_name || profile?.email || ''}`;
        })
      ])),
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], fontSize: 7 },
      bodyStyles: { fontSize: 7 }
    });
    report.save(`Task_Allocation_Matrix_${state.activeTab}.pdf`);
  }

  async function load() {
    if (!window.taskAllocationData) throw new Error('Task Allocation data service is unavailable.');
    state.data = await window.taskAllocationData.load();
    renderOptions();
    populateModalOptions();
    renderMatrix();
  }

  function bindEvents() {
    const page = root();
    page.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
      state.activeTab = button.dataset.tab;
      page.querySelectorAll('[data-tab]').forEach(tab => tab.classList.toggle('is-active', tab === button));
      page.querySelector('[data-role="matrix-title"]').textContent =
        state.activeTab === 'milestone' ? 'Milestone Allocation' : 'Approval Allocation';
      page.querySelector('[data-role="matrix-description"]').textContent =
        state.activeTab === 'milestone'
          ? 'Assign departments and individuals to milestones for each buyer department.'
          : 'Assign functional approvers and sign-off authorities for each buyer department.';
      renderMatrix();
    }));
    page.querySelectorAll('[data-filter]').forEach(control => control.addEventListener(control.tagName === 'INPUT' && control.type === 'search' ? 'input' : 'change', () => {
      renderOptions();
      renderMatrix();
    }));
    page.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      if (button.dataset.action === 'edit-assignment') openAssignment(button);
      if (button.dataset.action === 'close-modal') closeModals();
      if (button.dataset.action === 'unassign') clearAssignment();
      if (button.dataset.action === 'bulk') openBulk();
      if (button.dataset.action === 'add-task') openTaskModal();
      if (button.dataset.action === 'excel') exportCsv();
      if (button.dataset.action === 'pdf') exportPdf();
    });
    page.querySelectorAll('[name="responsible_department_id"]').forEach(select => {
      select.addEventListener('change', () => {
        const form = select.closest('form');
        setAssigneeOptions(form.querySelector('[name="assignee_user_id"]'), select.value, '');
      });
    });
    page.querySelector('[data-form="assignment"]').addEventListener('submit', saveAssignment);
    page.querySelector('[data-form="bulk"]').addEventListener('submit', saveBulk);
    const taskForm = page.querySelector('[data-form="task"]');
    taskForm.addEventListener('submit', saveTask);
    taskForm.elements.section.addEventListener('change', () => toggleCustomSection(taskForm));
    taskForm.elements.customer_id.addEventListener('change', () => {
      populateTaskBuyerDepartments(taskForm, taskForm.elements.customer_id.value);
      setAssigneeOptions(taskForm.elements.assignee_user_id, '', '');
    });
  }

  async function init() {
    const page = root();
    if (!page) return;
    if (page.dataset.taskAllocationInitialized !== 'true') {
      page.dataset.taskAllocationInitialized = 'true';
      bindEvents();
    }
    try {
      await load();
    } catch (error) {
      notify(error.message || 'Could not load Task Allocation data.', 'error');
    }
  }

  window.taskAllocationModule = { init };
})();
