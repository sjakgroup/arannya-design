(function () {
  const sectionId = 'team-management';
  const rootId = `${sectionId}-section`;
  const state = {
    initialized: false,
    loading: false,
    workspace: null,
    quickFilter: 'all',
    selectedTeamId: '',
    toastTimer: null
  };

  function root() {
    return document.getElementById(rootId);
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

  function can(action) {
    return typeof window.hasPermission === 'function'
      && window.hasPermission(`team_management_${action}`) === true;
  }

  function notify(message, type) {
    const element = root()?.querySelector('[data-role="toast"]');
    if (element) {
      element.textContent = message;
      element.classList.toggle('is-error', type === 'error');
      element.hidden = false;
      window.clearTimeout(state.toastTimer);
      state.toastTimer = window.setTimeout(() => { element.hidden = true; }, 4000);
    } else {
      window.showAppNotification?.(message, type || 'info');
    }
  }

  function setMessage(message, isError) {
    const element = root()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.classList.toggle('is-error', Boolean(isError));
    element.hidden = !message;
  }

  function teamById(teamId) {
    return state.workspace?.teams.find(team => team.id === teamId) || null;
  }

  function customerById(customerId) {
    return state.workspace?.customers.find(customer => customer.id === customerId) || null;
  }

  function departmentById(departmentId) {
    return state.workspace?.departments.find(department => department.id === departmentId) || null;
  }

  function teamMembers(teamId) {
    const workspace = state.workspace;
    if (!workspace) return [];
    return workspace.members
      .filter(member => member.team_group_id === teamId)
      .map(member => ({
        ...member,
        profile: workspace.profiles.find(profile => profile.id === member.user_id) || null
      }));
  }

  function teamDepartments(teamId) {
    const workspace = state.workspace;
    if (!workspace) return [];
    return workspace.teamDepartments
      .filter(item => item.team_group_id === teamId)
      .map(item => ({
        ...item,
        customer: customerById(item.customer_id),
        department: departmentById(item.department_id)
      }));
  }

  function displayName(profile) {
    return profile?.full_name || profile?.email || 'Unnamed user';
  }

  function roleName(profile) {
    if (!profile?.role) return '';
    const value = String(profile.role);
    const role = state.workspace?.roles.find(item =>
      item.id === value || item.key === value || item.name === value
    );
    return role?.name || value;
  }

  function buyerName(customerId, fallback) {
    return customerById(customerId)?.name || fallback || 'Buyer unavailable';
  }

  function departmentForStyle(style) {
    if (style.department_id) return departmentById(style.department_id);
    const name = String(style.department || '').trim().toLowerCase();
    if (!name || !style.customer_id) return null;
    const matches = state.workspace.departments.filter(item =>
      item.customer_id === style.customer_id
      && String(item.name || '').trim().toLowerCase() === name
    );
    return matches.length === 1 ? matches[0] : null;
  }

  function teamForDepartment(departmentId) {
    const mapping = state.workspace.teamDepartments.find(item => item.department_id === departmentId);
    return mapping ? teamById(mapping.team_group_id) : null;
  }

  function activeProfiles() {
    return state.workspace.profiles.filter(profile => profile.is_active !== false);
  }

  function renderFilterOptions() {
    const page = root();
    const workspace = state.workspace;
    const filters = {
      team: page.querySelector('[data-filter="team"]'),
      customer: page.querySelector('[data-filter="customer"]'),
      department: page.querySelector('[data-filter="department"]')
    };
    const selected = Object.fromEntries(
      Object.entries(filters).map(([key, element]) => [key, element.value])
    );
    const addOptions = (select, placeholder, rows, getLabel) => {
      select.innerHTML = `<option value="">${placeholder}</option>${rows.map(row =>
        `<option value="${escapeHtml(row.id)}">${escapeHtml(getLabel(row))}</option>`
      ).join('')}`;
      if (rows.some(row => row.id === selected[select.dataset.filter])) {
        select.value = selected[select.dataset.filter];
      }
    };
    addOptions(filters.team, 'All Team Groups', workspace.teams, team => team.name);
    addOptions(
      filters.customer,
      'All Buyers',
      workspace.customers.filter(customer => customer.is_active !== false),
      customer => customer.name
    );
    const availableDepartments = workspace.departments
      .filter(department => !filters.customer.value || department.customer_id === filters.customer.value);
    addOptions(
      filters.department,
      'All Departments',
      availableDepartments,
      department => `${buyerName(department.customer_id)} · ${department.name}`
    );
    if (filters.customer.value && !workspace.customers.some(item => item.id === filters.customer.value)) {
      filters.customer.value = '';
    }
  }

  function renderQuickFilters() {
    const options = [
      ['all', 'All Teams'],
      ['needs-lead', 'Needs Lead'],
      ['no-departments', 'No Departments'],
      ['inactive', 'Inactive']
    ];
    root().querySelector('[data-role="quick-filters"]').innerHTML = `
      <span class="team-management-quick-label">QUICK FILTERS</span>
      ${options.map(([value, label]) => `
        <button type="button" class="team-management-quick-filter${state.quickFilter === value ? ' is-active' : ''}"
          data-action="quick-filter" data-value="${value}" aria-pressed="${state.quickFilter === value}">
          ${label}
        </button>
      `).join('')}
    `;
  }

  function currentFilters() {
    const page = root();
    return {
      search: (page.querySelector('[data-filter="search"]').value || '').trim().toLowerCase(),
      teamId: page.querySelector('[data-filter="team"]').value,
      customerId: page.querySelector('[data-filter="customer"]').value,
      departmentId: page.querySelector('[data-filter="department"]').value,
      status: page.querySelector('[data-filter="status"]').value
    };
  }

  function matchingTeams() {
    const workspace = state.workspace;
    const filters = currentFilters();
    return workspace.teams.filter(team => {
      const members = teamMembers(team.id);
      const departments = teamDepartments(team.id);
      const active = team.is_active !== false;
      if (filters.teamId && team.id !== filters.teamId) return false;
      if (filters.status === 'active' && !active) return false;
      if (filters.status === 'inactive' && active) return false;
      if (filters.customerId && !departments.some(item => item.customer_id === filters.customerId)) return false;
      if (filters.departmentId && !departments.some(item => item.department_id === filters.departmentId)) return false;
      if (state.quickFilter === 'needs-lead' && members.some(member => member.is_lead)) return false;
      if (state.quickFilter === 'no-departments' && departments.length) return false;
      if (state.quickFilter === 'inactive' && active) return false;
      if (filters.search) {
        const searchable = [
          team.name,
          team.description,
          ...members.map(member => displayName(member.profile)),
          ...departments.flatMap(item => [
            item.customer?.name,
            item.department?.name,
            item.department?.code
          ])
        ].join(' ').toLowerCase();
        if (!searchable.includes(filters.search)) return false;
      }
      return true;
    });
  }

  function renderMetrics() {
    const workspace = state.workspace;
    root().querySelector('[data-kpi="teams"]').textContent = String(workspace.teams.length);
    root().querySelector('[data-kpi="active-teams"]').textContent =
      String(workspace.teams.filter(team => team.is_active !== false).length);
    root().querySelector('[data-kpi="members"]').textContent = String(workspace.members.length);
    root().querySelector('[data-kpi="departments"]').textContent = String(workspace.teamDepartments.length);
  }

  function renderTeams() {
    const page = root();
    const teams = matchingTeams();
    page.querySelector('[data-role="team-count"]').textContent =
      `${teams.length} of ${state.workspace.teams.length} team group${state.workspace.teams.length === 1 ? '' : 's'}`;
    page.querySelector('[data-action="open-create"]').hidden = !can('add');
    page.querySelector('[data-action="reset-filters"]').hidden =
      !currentFilters().search && !currentFilters().teamId && !currentFilters().customerId
      && !currentFilters().departmentId && !currentFilters().status && state.quickFilter === 'all';
    const body = page.querySelector('[data-role="team-rows"]');
    if (!teams.length) {
      body.innerHTML = '<tr><td class="team-management-empty" colspan="6">No team groups match these filters.</td></tr>';
      return;
    }
    body.innerHTML = teams.map(team => {
      const members = teamMembers(team.id);
      const lead = members.find(member => member.is_lead);
      const departments = teamDepartments(team.id);
      const active = team.is_active !== false;
      return `<tr>
        <td><strong class="team-management-team-name">${escapeHtml(team.name)}</strong>
          <span class="team-management-lead-hint">${lead ? `Lead: ${escapeHtml(displayName(lead.profile))}` : 'Lead not assigned'}</span></td>
        <td>${escapeHtml(team.description || '—')}</td>
        <td>${can('edit') ? `<button type="button" class="team-management-status${active ? ' is-active' : ''}"
          data-action="toggle-status" data-id="${escapeHtml(team.id)}" aria-label="${active ? 'Deactivate' : 'Activate'} ${escapeHtml(team.name)}">
          <span class="team-management-status-dot"></span>${active ? 'Active' : 'Inactive'}
        </button>` : `<span class="team-management-status${active ? ' is-active' : ''}"><span class="team-management-status-dot"></span>${active ? 'Active' : 'Inactive'}</span>`}</td>
        <td>${lead ? escapeHtml(displayName(lead.profile)) : '<span class="team-management-unassigned">No lead</span>'}
          <span class="team-management-members">${members.length} member${members.length === 1 ? '' : 's'}${members.length ? ` · ${escapeHtml(members.map(item => displayName(item.profile)).join(', '))}` : ''}</span></td>
        <td><div class="team-management-chip-list">${departments.length ? departments.map(item =>
          `<span class="team-management-chip">${escapeHtml(item.customer?.name || 'Buyer')} · ${escapeHtml(item.department?.name || 'Department')}</span>`
        ).join('') : '<span class="team-management-unassigned">None mapped</span>'}</div></td>
        <td><button type="button" class="team-management-manage" data-action="manage-team" data-id="${escapeHtml(team.id)}">Manage</button></td>
      </tr>`;
    }).join('');
  }

  function matchingStyles() {
    const filters = currentFilters();
    return state.workspace.styleOrders.map(style => {
      const department = departmentForStyle(style);
      const team = department ? teamForDepartment(department.id) : null;
      return { style, department, team };
    }).filter(row => {
      if (!row.team) return false;
      if (filters.teamId && row.team.id !== filters.teamId) return false;
      if (filters.customerId && row.style.customer_id !== filters.customerId) return false;
      if (filters.departmentId && row.department?.id !== filters.departmentId) return false;
      if (filters.search) {
        const searchText = [
          row.style.style_number,
          row.style.style_name,
          row.style.customer,
          row.style.department,
          row.team.name,
          buyerName(row.style.customer_id, row.style.customer)
        ].join(' ').toLowerCase();
        if (!searchText.includes(filters.search)) return false;
      }
      return true;
    });
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
  }

  function renderStyles() {
    const rows = matchingStyles();
    const page = root();
    page.querySelector('[data-role="style-count"]').textContent =
      `${rows.length} matching style${rows.length === 1 ? '' : 's'}`;
    const body = page.querySelector('[data-role="style-rows"]');
    if (!rows.length) {
      body.innerHTML = '<tr><td class="team-management-empty" colspan="7">No style orders match the current team and department assignments.</td></tr>';
      return;
    }
    body.innerHTML = rows.map(({ style, department, team }) => `
      <tr>
        <td><strong>${escapeHtml(style.style_number || '—')}</strong></td>
        <td>${escapeHtml(style.style_name || '—')}</td>
        <td>${escapeHtml(buyerName(style.customer_id, style.customer))}</td>
        <td>${escapeHtml(department?.name || style.department || '—')}</td>
        <td><span class="team-management-chip">${escapeHtml(team.name)}</span></td>
        <td>${escapeHtml(style.order_quantity == null ? '—' : Number(style.order_quantity).toLocaleString('en-GB'))}</td>
        <td>${escapeHtml(formatDate(style.fob_date))}</td>
      </tr>
    `).join('');
  }

  function renderDrawer() {
    const host = root().querySelector('[data-role="drawer-host"]');
    const team = teamById(state.selectedTeamId);
    if (!team) {
      host.innerHTML = '';
      return;
    }
    const members = teamMembers(team.id);
    const departments = teamDepartments(team.id);
    const memberIds = new Set(state.workspace.members.map(member => member.user_id));
    const availableUsers = activeProfiles().filter(profile =>
      !memberIds.has(profile.id) && Boolean(displayName(profile))
    );
    const assignedDepartmentIds = new Set(state.workspace.teamDepartments.map(item => item.department_id));
    const buyerOptions = state.workspace.customers
      .filter(customer => customer.is_active !== false)
      .map(customer => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)}</option>`)
      .join('');
    const departmentOptions = state.workspace.departments
      .filter(department => department.is_active !== false
        && !assignedDepartmentIds.has(department.id))
      .map(department => `<option value="${escapeHtml(department.id)}" data-customer-id="${escapeHtml(department.customer_id)}">${escapeHtml(department.name)}</option>`)
      .join('');

    host.innerHTML = `
      <div class="team-management-overlay" data-action="close-drawer">
        <aside class="team-management-drawer" role="dialog" aria-modal="true" aria-labelledby="team-drawer-title">
          <header class="team-management-drawer-header">
            <div><h2 id="team-drawer-title">${escapeHtml(team.name)}</h2>
              <p>Manage team members, lead, and buyer department coverage.</p></div>
            <button type="button" class="team-management-drawer-close" data-action="close-drawer" aria-label="Close team management">
              <i class="fas fa-xmark" aria-hidden="true"></i>
            </button>
          </header>
          <div class="team-management-drawer-body">
            <section class="team-management-drawer-section">
              <h3>Team Members <span class="team-management-chip">${members.length}</span></h3>
              ${members.length ? members.map(member => `
                <div class="team-management-member">
                  <div class="team-management-member-copy">
                    <strong>${escapeHtml(displayName(member.profile))}${member.is_lead ? '<span class="team-management-lead-badge">TEAM LEAD</span>' : ''}</strong>
                    <span>${escapeHtml(member.profile?.email || roleName(member.profile) || 'Company user')}</span>
                  </div>
                  <div class="team-management-drawer-actions">
                    ${!member.is_lead && can('edit') ? `<button type="button" class="team-management-text-button" data-action="set-lead" data-id="${escapeHtml(member.id)}">Make lead</button>` : ''}
                    ${can('delete') ? `<button type="button" class="team-management-icon-button" data-action="remove-member" data-user-id="${escapeHtml(member.user_id)}" aria-label="Remove ${escapeHtml(displayName(member.profile))}"><i class="fas fa-trash" aria-hidden="true"></i></button>` : ''}
                  </div>
                </div>
              `).join('') : '<p class="team-management-drawer-empty">No members have been assigned yet.</p>'}
              ${can('add') ? `<div class="team-management-add-row">
                <select data-role="member-select" aria-label="Choose a company user">
                  <option value="">${availableUsers.length ? 'Select a company user' : 'No eligible company users available'}</option>
                  ${availableUsers.map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(displayName(profile))}${profile.email ? ` · ${escapeHtml(profile.email)}` : ''}</option>`).join('')}
                </select>
                <button type="button" class="team-management-primary" data-action="add-member" ${availableUsers.length ? '' : 'disabled'}>Add member</button>
              </div>` : ''}
              <p class="team-management-drawer-hint">${availableUsers.length
                ? 'A user can belong to one team group at a time.'
                : 'No eligible company users are available. Check User Management for active users or remove an existing team assignment.'}</p>
            </section>
            <section class="team-management-drawer-section">
              <h3>Buyer Departments <span class="team-management-chip">${departments.length}</span></h3>
              ${departments.length ? departments.map(item => `
                <div class="team-management-department">
                  <div><strong>${escapeHtml(item.department?.name || 'Department unavailable')}</strong>
                    <small>${escapeHtml(item.customer?.name || 'Buyer unavailable')}${item.department?.code ? ` · ${escapeHtml(item.department.code)}` : ''}</small></div>
                  ${can('delete') ? `<button type="button" class="team-management-icon-button" data-action="remove-department" data-id="${escapeHtml(item.department_id)}" aria-label="Remove ${escapeHtml(item.department?.name || 'department')}"><i class="fas fa-trash" aria-hidden="true"></i></button>` : ''}
                </div>
              `).join('') : '<p class="team-management-drawer-empty">No buyer departments are mapped to this team.</p>'}
              ${can('add') ? `<div class="team-management-add-row team-management-department-add">
                <select data-role="department-customer" aria-label="Choose a buyer"><option value="">Select buyer</option>${buyerOptions}</select>
                <select data-role="department-select" aria-label="Choose a buyer department" disabled><option value="">Select department</option>${departmentOptions}</select>
                <button type="button" class="team-management-primary" data-action="add-department" disabled>Add</button>
              </div>` : ''}
            </section>
          </div>
          <footer class="team-management-drawer-footer">
            ${can('edit') ? `<button type="button" class="team-management-muted-button" data-action="toggle-status"
              data-id="${escapeHtml(team.id)}">${team.is_active === false ? 'Activate team' : 'Deactivate team'}</button>` : '<span></span>'}
            <button type="button" class="team-management-secondary" data-action="close-drawer">Done</button>
          </footer>
        </aside>
      </div>
    `;
    const departmentSelect = host.querySelector('[data-role="department-select"]');
    if (departmentSelect) updateDepartmentOptions();
  }

  function updateDepartmentOptions() {
    const host = root().querySelector('[data-role="drawer-host"]');
    const customerSelect = host.querySelector('[data-role="department-customer"]');
    const departmentSelect = host.querySelector('[data-role="department-select"]');
    const addButton = host.querySelector('[data-action="add-department"]');
    if (!customerSelect || !departmentSelect || !addButton) return;
    const customerId = customerSelect.value;
    let hasOption = false;
    Array.from(departmentSelect.options).forEach(option => {
      if (!option.value) return;
      const visible = option.dataset.customerId === customerId;
      option.hidden = !visible;
      if (visible) hasOption = true;
    });
    departmentSelect.value = '';
    departmentSelect.disabled = !customerId || !hasOption;
    addButton.disabled = true;
    if (!customerId) {
      departmentSelect.options[0].textContent = 'Select department';
    } else {
      departmentSelect.options[0].textContent = hasOption ? 'Select department' : 'No available departments';
    }
  }

  function renderModal() {
    const host = root().querySelector('[data-role="modal-host"]');
    const leadOptions = activeProfiles()
      .filter(profile => !state.workspace.members.some(member => member.user_id === profile.id))
      .map(profile => `<option value="${escapeHtml(profile.id)}">${escapeHtml(displayName(profile))}${profile.email ? ` · ${escapeHtml(profile.email)}` : ''}</option>`)
      .join('');
    host.innerHTML = `
      <div class="team-management-modal-backdrop" data-action="close-modal">
        <section class="team-management-modal" role="dialog" aria-modal="true" aria-labelledby="team-modal-title">
          <header class="team-management-modal-header">
            <div><h2 id="team-modal-title">Create Team Group</h2>
              <p>Create a company-wide team and optionally assign its lead now.</p></div>
            <button type="button" class="team-management-drawer-close" data-action="close-modal" aria-label="Close">
              <i class="fas fa-xmark" aria-hidden="true"></i>
            </button>
          </header>
          <form class="team-management-modal-form" data-form="create-team">
            <label>Team group name
              <input name="name" type="text" maxlength="120" required autocomplete="off" placeholder="Enter team group name">
            </label>
            <label>Description
              <input name="description" type="text" maxlength="500" placeholder="Add an optional description">
            </label>
            <div class="team-management-field-pair">
              <label>Initial team lead
                <select name="lead"><option value="">Assign later</option>${leadOptions}</select>
              </label>
              <label>Status
                <select name="is_active"><option value="true">Active</option><option value="false">Inactive</option></select>
              </label>
            </div>
            <footer class="team-management-modal-footer">
              <button type="button" class="team-management-muted-button" data-action="close-modal">Cancel</button>
              <button type="submit" class="team-management-primary" data-role="create-submit">Create team</button>
            </footer>
          </form>
        </section>
      </div>
    `;
    host.querySelector('[name="name"]').focus();
  }

  function render() {
    if (!state.workspace || !root()) return;
    renderFilterOptions();
    renderQuickFilters();
    renderMetrics();
    renderTeams();
    renderStyles();
    renderDrawer();
  }

  async function reload() {
    state.workspace = await window.teamManagementData.loadWorkspace();
    render();
    setMessage('', false);
    if (state.selectedTeamId && !teamById(state.selectedTeamId)) state.selectedTeamId = '';
    renderDrawer();
  }

  async function openCreateForm() {
    if (!can('add')) {
      notify('You do not have permission to create team groups.', 'error');
      return;
    }
    root().querySelector('[data-role="modal-host"]').innerHTML = '';
    renderModal();
  }

  function closeModal() {
    root().querySelector('[data-role="modal-host"]').innerHTML = '';
  }

  async function createTeam(event) {
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('[data-role="create-submit"]');
    const name = form.elements.name.value.trim();
    if (state.workspace.teams.some(team => team.name.trim().toLowerCase() === name.toLowerCase())) {
      notify('A team group with this name already exists in your company.', 'error');
      form.elements.name.focus();
      return;
    }
    submit.disabled = true;
    try {
      await window.teamManagementData.createTeam({
        name,
        description: form.elements.description.value,
        leadUserId: form.elements.lead.value || null,
        is_active: form.elements.is_active.value === 'true'
      });
      closeModal();
      await reload();
      notify('Team group created.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Team group could not be created.', 'error');
    } finally {
      submit.disabled = false;
    }
  }

  async function updateStatus(team) {
    if (!can('edit')) return notify('You do not have permission to change team status.', 'error');
    const nextStatus = team.is_active === false;
    try {
      await window.teamManagementData.updateTeamStatus(team.id, nextStatus);
      await reload();
      notify(`Team group ${nextStatus ? 'activated' : 'deactivated'}.`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Team group status could not be updated.', 'error');
    }
  }

  async function addMember() {
    if (!can('add')) return notify('You do not have permission to add team members.', 'error');
    const select = root().querySelector('[data-role="member-select"]');
    if (!select?.value) return notify('Select a company user to add.', 'error');
    try {
      await window.teamManagementData.addMember(state.selectedTeamId, select.value);
      await reload();
      notify('Team member added.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Team member could not be added.', 'error');
    }
  }

  async function setLead(memberId) {
    if (!can('edit')) return notify('You do not have permission to change the team lead.', 'error');
    try {
      await window.teamManagementData.setLead(memberId);
      await reload();
      notify('Team lead updated.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Team lead could not be changed.', 'error');
    }
  }

  async function removeMember(userId) {
    if (!can('delete')) return notify('You do not have permission to remove team members.', 'error');
    try {
      await window.teamManagementData.removeMember(state.selectedTeamId, userId);
      await reload();
      notify('Team member removed.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Team member could not be removed.', 'error');
    }
  }

  async function addDepartment() {
    if (!can('add')) return notify('You do not have permission to map buyer departments.', 'error');
    const host = root().querySelector('[data-role="drawer-host"]');
    const departmentSelect = host.querySelector('[data-role="department-select"]');
    const department = state.workspace.departments.find(item => item.id === departmentSelect?.value);
    if (!department) return notify('Select an available buyer department.', 'error');
    try {
      await window.teamManagementData.assignDepartments(state.selectedTeamId, [department]);
      await reload();
      notify('Buyer department mapped to the team.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Buyer department could not be mapped.', 'error');
    }
  }

  async function removeDepartment(departmentId) {
    if (!can('delete')) return notify('You do not have permission to remove buyer departments.', 'error');
    try {
      await window.teamManagementData.removeDepartment(state.selectedTeamId, departmentId);
      await reload();
      notify('Buyer department removed from the team.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Buyer department could not be removed.', 'error');
    }
  }

  function resetFilters() {
    root().querySelector('[data-filter="search"]').value = '';
    root().querySelector('[data-filter="team"]').value = '';
    root().querySelector('[data-filter="customer"]').value = '';
    root().querySelector('[data-filter="department"]').value = '';
    root().querySelector('[data-filter="status"]').value = '';
    state.quickFilter = 'all';
    render();
  }

  function bindEvents() {
    const page = root();
    page.addEventListener('input', event => {
      if (event.target.matches('[data-filter="search"]')) render();
    });
    page.addEventListener('change', event => {
      if (event.target.matches('[data-filter]')) render();
      if (event.target.matches('[data-role="department-customer"]')) updateDepartmentOptions();
      if (event.target.matches('[data-role="department-select"]')) {
        const addButton = page.querySelector('[data-action="add-department"]');
        if (addButton) addButton.disabled = !event.target.value;
      }
    });
    page.addEventListener('submit', event => {
      if (event.target.matches('[data-form="create-team"]')) void createTeam(event);
    });
    page.addEventListener('click', event => {
      const actionElement = event.target instanceof Element ? event.target.closest('[data-action]') : null;
      if (!actionElement || !page.contains(actionElement)) return;
      const action = actionElement.dataset.action;
      if (action === 'open-create') void openCreateForm();
      if (action === 'close-modal' && (event.target === actionElement || actionElement.matches('button'))) closeModal();
      if (action === 'quick-filter') {
        state.quickFilter = actionElement.dataset.value || 'all';
        render();
      }
      if (action === 'reset-filters') resetFilters();
      if (action === 'manage-team') {
        state.selectedTeamId = actionElement.dataset.id || '';
        renderDrawer();
        page.querySelector('[data-role="drawer-host"] [data-action="close-drawer"]')?.focus();
      }
      if (action === 'close-drawer' && (event.target === actionElement || actionElement.matches('button'))) {
        state.selectedTeamId = '';
        renderDrawer();
      }
      if (action === 'toggle-status') {
        const team = teamById(actionElement.dataset.id);
        if (team && can('edit')) void updateStatus(team);
        else notify('You do not have permission to change team status.', 'error');
      }
      if (action === 'add-member') void addMember();
      if (action === 'set-lead') void setLead(actionElement.dataset.id);
      if (action === 'remove-member') void removeMember(actionElement.dataset.userId);
      if (action === 'add-department') void addDepartment();
      if (action === 'remove-department') void removeDepartment(actionElement.dataset.id);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (!page.querySelector('[data-role="modal-host"]').innerHTML) {
        state.selectedTeamId = '';
        renderDrawer();
      } else {
        closeModal();
      }
    });
  }

  function addNavigationItem() {
    const navList = document.querySelector('.nav-items');
    if (!navList || navList.querySelector(`[data-section="${sectionId}"]`)) return;
    const item = document.createElement('li');
    item.className = 'nav-item';
    item.dataset.section = sectionId;
    item.innerHTML = '<i class="fas fa-people-group" aria-hidden="true"></i><span>Teams</span>';
    const roleManagementItem = navList.querySelector('[data-section="role-management"]');
    if (roleManagementItem) navList.insertBefore(item, roleManagementItem);
    else navList.append(item);
  }

  async function open() {
    const page = root();
    if (!page) {
      window.showAppNotification?.('Teams screen container is unavailable. Refresh the application.', 'error');
      return;
    }
    if (state.loading) return;
    state.loading = true;
    document.querySelectorAll('.content-section').forEach(section => { section.style.display = 'none'; });
    page.style.display = 'block';
    try {
      if (!state.initialized) {
        const response = await fetch('screens/team-management.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Teams screen could not be loaded (HTTP ${response.status}).`);
        page.innerHTML = await response.text();
        bindEvents();
        state.initialized = true;
      }
      setMessage('Loading team groups…', false);
      await reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Teams could not be loaded.';
      setMessage(message, true);
      const teamRows = page.querySelector('[data-role="team-rows"]');
      const styleRows = page.querySelector('[data-role="style-rows"]');
      if (teamRows) teamRows.innerHTML = `<tr><td class="team-management-empty" colspan="6">${escapeHtml(message)}</td></tr>`;
      if (styleRows) styleRows.innerHTML = `<tr><td class="team-management-empty" colspan="7">${escapeHtml(message)}</td></tr>`;
      if (!page.querySelector('[data-role="message"]')) page.textContent = message;
    } finally {
      state.loading = false;
    }
  }

  function registerNavigationClick() {
    const item = document.querySelector(`.nav-item[data-section="${sectionId}"]`);
    if (!item || item.dataset.teamManagementBound === 'true') return;
    item.dataset.teamManagementBound = 'true';
    item.addEventListener('click', async () => {
      if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
        try {
          await window.loadUserPermissionsFromDB();
        } catch (error) {
          window.showAppNotification?.(error instanceof Error ? error.message : 'Permissions could not be loaded.', 'error');
          return;
        }
      }
      if (typeof window.hasScreenPermission === 'function'
        && window.hasScreenPermission(sectionId)) {
        await open();
      }
    });
  }

  window.teamManagementModule = { open };
  addNavigationItem();
  registerNavigationClick();
})();
