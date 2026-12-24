(function () {
  const eligibleStages = new Set(['confirmed', 'complete', 'completed']);
  const standardLeadTimeTemplate = [
    { name: 'Order Confirmation', category: 'PPM Readiness', reference: 'PCD Date', offset: 60, direction: 'before' },
    { name: 'Lab Dip Approval', category: 'PPM Readiness', reference: 'PCD Date', offset: 45, direction: 'before' },
    { name: 'Fabric In-House', category: 'PPM Readiness', reference: 'PCD Date', offset: 30, direction: 'before' },
    { name: 'Trim In-House', category: 'PPM Readiness', reference: 'PCD Date', offset: 15, direction: 'before' },
    { name: 'PP Sample Approval', category: 'PPM Readiness', reference: 'PCD Date', offset: 10, direction: 'before' },
    { name: 'PPM Complete', category: 'PPM Readiness', reference: 'PCD Date', offset: 5, direction: 'before' },
    { name: 'Cutting Start', category: 'Shipment Readiness', reference: 'FOB Date', offset: 45, direction: 'before' },
    { name: 'Sewing Start', category: 'Shipment Readiness', reference: 'FOB Date', offset: 40, direction: 'before' },
    { name: 'Inline QC', category: 'Shipment Readiness', reference: 'FOB Date', offset: 15, direction: 'before' },
    { name: 'Final Inspection', category: 'Shipment Readiness', reference: 'FOB Date', offset: 3, direction: 'before' },
    { name: 'Ex-Factory', category: 'Shipment Readiness', reference: 'FOB Date', offset: 0, direction: 'before' },
    { name: 'Shipment', category: 'Shipment Readiness', reference: 'FOB Date', offset: 0, direction: 'after' }
  ];
  const state = {
    initialized: false,
    loading: false,
    data: null,
    styles: [],
    tasks: [],
    view: 'styles',
    status: 'ALL',
    page: 1,
    pageSize: 12,
    activeTask: null,
    activeTaskAccess: null,
    returnView: 'styles',
    detailOpen: false,
    voiceRecognition: null,
    voiceSetupId: 0,
    voiceRejectedLanguages: new Set(),
    voiceLanguageToInstall: null,
    leadTime: null,
    bltBuyerId: ''
  };

  function pageRoot() {
    return document.getElementById('ta-tracking-section');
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

  function dateValue(value) {
    const normalized = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : '';
  }

  function today() {
    const date = new Date();
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0, 10);
  }

  function addDays(value, days) {
    const normalized = dateValue(value);
    if (!normalized) return '';
    const date = new Date(`${normalized}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(days));
    return date.toISOString().slice(0, 10);
  }

  function dayDifference(from, to) {
    const first = dateValue(from);
    const second = dateValue(to);
    if (!first || !second) return null;
    return Math.round((Date.parse(`${second}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000);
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

  function formatShortDate(value) {
    const normalized = dateValue(value);
    if (!normalized) return '—';
    const date = new Date(`${normalized}T00:00:00Z`);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC'
    }).format(date);
  }

  function formatDateDmy(value) {
    const normalized = dateValue(value);
    return normalized ? normalized.split('-').reverse().join('-') : '—';
  }

  function orderLabel(order) {
    return order.style_number || order.style_name || 'Unnamed style';
  }

  function buyerLabel(order) {
    return state.data.buyers.find(buyer => buyer.id === order.customer_id)?.name
      || order.customer
      || 'Buyer unavailable';
  }

  function styleTypeFor(order) {
    const value = String(order.style_type || '').trim().toLowerCase();
    return state.data.styleTypes.find(item =>
      String(item.code || '').trim().toLowerCase() === value
      || String(item.name || '').trim().toLowerCase() === value
    ) || null;
  }

  function pickLeadTimeCard(cards, departmentId) {
    const configured = cards.filter(card => (card.milestones || []).length);
    const pool = configured.length ? configured : cards;
    return pool.find(card => card.department_id && departmentId && card.department_id === departmentId)
      || pool.find(card => !card.department_id)
      || pool[0]
      || null;
  }

  function cardFor(order) {
    if (!order.customer_id) return null;
    const customerCards = (state.data.cards || []).filter(card =>
      card.customer_id === order.customer_id && card.status === 'active'
    );
    if (!customerCards.length) return null;
    const departmentId = buyerDepartmentId(order) || order.department_id || '';
    const styleType = styleTypeFor(order);
    if (styleType) {
      const typedCards = customerCards.filter(card => card.style_type_id === styleType.id);
      const typedMatch = pickLeadTimeCard(typedCards, departmentId);
      if (typedMatch) return typedMatch;
    }
    return pickLeadTimeCard(customerCards, departmentId);
  }

  function buyerDepartmentId(order) {
    if (order.department_id) return order.department_id;
    const departmentName = String(order.department || '').trim().toLowerCase();
    if (!departmentName) return '';
    const matches = (state.data.buyerDepartments || []).filter(department =>
      department.customer_id === order.customer_id
      && String(department.name || '').trim().toLowerCase() === departmentName
    );
    return matches.length === 1 ? matches[0].id : '';
  }

  function normalizeTaskKey(value) {
    return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  }

  function taskNameTokens(value) {
    return String(value || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map(token => token.length > 3 && token.endsWith('s') ? token.slice(0, -1) : token);
  }

  function taskAliasMatch(left, right) {
    const leftTokens = new Set(taskNameTokens(left));
    const rightTokens = new Set(taskNameTokens(right));
    if (!leftTokens.size || !rightTokens.size) return false;
    const shared = [...leftTokens].filter(token => rightTokens.has(token)).length;
    return shared > 0 && shared === Math.min(leftTokens.size, rightTokens.size);
  }

  function taskAssignment(order, rule) {
    const departmentId = buyerDepartmentId(order);
    if (!departmentId) return null;
    const pool = (state.data.assignments || []).filter(assignment =>
      assignment.task_type === 'milestone'
      && assignment.customer_id === order.customer_id
      && assignment.department_id === departmentId
    );
    const exact = pool.find(assignment => assignment.task_id === rule.milestone_definition_id);
    if (exact) return exact;
    const ruleKey = normalizeTaskKey(rule.name);
    if (!ruleKey) return null;
    const definitions = state.data.milestoneDefinitions || [];
    return pool.find(assignment => {
      const definition = definitions.find(item => item.id === assignment.task_id);
      return [definition?.name, assignment.task_id].some(candidate =>
        normalizeTaskKey(candidate) === ruleKey || taskAliasMatch(candidate, rule.name)
      );
    }) || null;
  }

  function statusInfo(saved, targetDate) {
    const status = saved?.status || 'pending';
    if (status === 'completed') return { key: 'completed', label: 'Done' };
    if (status === 'not_applicable') return { key: 'not_applicable', label: 'Not Applicable' };
    if (status === 'blocked') return { key: 'blocked', label: 'Blocked' };
    if (status === 'in_progress') return { key: 'in_progress', label: 'In Progress' };
    if (targetDate && targetDate < today()) return { key: 'overdue', label: 'Overdue' };
    const daysUntilTarget = dayDifference(today(), targetDate);
    if (daysUntilTarget !== null && daysUntilTarget <= 7) return { key: 'due_soon', label: 'Due Soon' };
    return { key: 'pending', label: 'Pending' };
  }

  function canOverrideMilestoneCompletion() {
    const role = String(window.currentUserRole || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (['admin', 'administrator', 'superadmin', 'superadministrator', 'companyadmin',
      'merchandisingmanager', 'merchandising', 'exportmanager', 'productionmanager',
      'ppchead', 'ppc', 'headofppc'].includes(role)) {
      return true;
    }
    return window.hasPermission?.('milestone_completion_override') === true;
  }

  let currentProfilePromise = null;
  function currentUserProfile() {
    if (!currentProfilePromise) {
      currentProfilePromise = (async () => {
        try {
          const client = typeof window.ensureSupabaseClient === 'function'
            ? await window.ensureSupabaseClient()
            : null;
          const { data } = client ? await client.auth.getUser() : { data: { user: null } };
          const id = data?.user?.id || '';
          const profile = (state.data?.profiles || []).find(item => item.id === id);
          return {
            id,
            name: profile?.full_name || data?.user?.email || '',
            email: profile?.email || data?.user?.email || ''
          };
        } catch (error) {
          return { id: '', name: '' };
        }
      })();
    }
    return currentProfilePromise;
  }

  function normalizePersonKey(value) {
    return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function milestoneAssignee(task) {
    const userId = task?.assignedUserId || task?.assigneeId || '';
    const profile = userId ? state.data.profiles.find(item => item.id === userId) : null;
    const assignmentProfile = task?.assignment?.assignee_user_id
      ? state.data.profiles.find(item => item.id === task.assignment.assignee_user_id)
      : null;
    return {
      userId,
      name: task?.assignedName || task?.assignment?.assignee_name
        || profile?.full_name || assignmentProfile?.full_name || '',
      email: normalizePersonKey(task?.assignedEmail || profile?.email || assignmentProfile?.email || '')
    };
  }

  async function milestoneCompletionAccess(task) {
    const override = canOverrideMilestoneCompletion();
    const assignee = milestoneAssignee(task);
    if (!assignee.userId && !assignee.name && !assignee.email) {
      return { allowed: false, reason: 'unassigned', override };
    }
    const me = await currentUserProfile();
    const myEmail = normalizePersonKey(me.email);
    const myName = normalizePersonKey(me.name);
    const isAssignee = (me.id && assignee.userId && me.id === assignee.userId)
      || (myEmail && assignee.email && myEmail === assignee.email)
      || (myName && assignee.name && myName === assignee.name);
    if (isAssignee) return { allowed: true, override: false, self: true };
    if (override) return { allowed: true, override: true, self: false, assigneeName: assignee.name || ownerName(task) };
    return { allowed: false, reason: 'other', override: false, assigneeName: assignee.name || ownerName(task) };
  }

  function completionDeniedMessage(access) {
    if (access?.reason === 'unassigned') {
      return 'Assign a responsible person before marking Completed.';
    }
    return `Only ${access?.assigneeName || 'the assigned person'} can mark this Completed.`;
  }

  function delayDifference(task) {
    if (task.statusInfo.label !== 'Done' || !task.completedDate || !task.targetDate) return null;
    return dayDifference(task.targetDate, task.completedDate);
  }

  function isDelayDone(task) {
    const difference = delayDifference(task);
    return difference !== null && difference > 0;
  }

  function ownerName(task) {
    if (!task.assigneeId) return task.assignment?.assignee_name || 'Unassigned';
    const profile = state.data.profiles.find(item => item.id === task.assigneeId);
    return profile?.full_name || task.assignment?.assignee_name || 'Assigned user';
  }

  function completedByName(task) {
    if (task.statusInfo.label !== 'Done') return '—';
    const profile = state.data.profiles.find(item => item.id === task.completedById);
    return profile?.full_name || (task.completedById ? 'Company user' : 'Not recorded');
  }

  function longVariance(task) {
    const difference = delayDifference(task);
    if (difference === null) return task.statusInfo.label === 'Done' ? 'No planned-date comparison' : 'Not completed';
    if (difference < 0) return `${Math.abs(difference)} ${Math.abs(difference) === 1 ? 'day' : 'days'} early`;
    if (difference > 0) return `${difference} ${difference === 1 ? 'day' : 'days'} late`;
    return 'Completed on planned date';
  }

  function historyTimestampLabel(iso) {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime())) return String(iso || '—');
    const pad = value => String(value).padStart(2, '0');
    return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  const historyStatusLabels = {
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    blocked: 'Blocked',
    not_applicable: 'Not Applicable'
  };

  function historyRawValue(field, event) {
    if (field === 'assignee') return event.assignee_user_id || '';
    return event[field] || '';
  }

  function historyDisplayValue(field, raw, profilesById) {
    if (field === 'status') return historyStatusLabels[raw] || raw || '—';
    if (field === 'target_date' || field === 'completed_on') return formatDateDmy(raw);
    if (field === 'assignee') {
      if (!raw) return 'Unassigned';
      return profilesById.get(raw) || 'Assigned user';
    }
    return raw || '—';
  }

  function buildHistoryEntries(events, profilesById) {
    return events.map((event, index) => {
      const previous = events[index + 1] || null;
      const changes = [];
      ['status', 'target_date', 'completed_on', 'assignee'].forEach(field => {
        const current = historyRawValue(field, event);
        const prior = previous ? historyRawValue(field, previous) : '';
        if (current === prior) return;
        if (!previous && !current) return;
        const label = {
          status: 'Status',
          target_date: 'Target Date',
          completed_on: 'Completed On',
          assignee: 'Assigned To'
        }[field];
        changes.push(`${label}: ${historyDisplayValue(field, prior, profilesById)} → ${historyDisplayValue(field, current, profilesById)}`);
      });
      const comment = String(event.comment || '').trim();
      if (comment) changes.push('Comment');
      const updatedBy = event.created_by ? profilesById.get(event.created_by) : '';
      return {
        timestamp: event.created_at || '',
        timestampLabel: historyTimestampLabel(event.created_at),
        updatedBy: updatedBy || 'System / User',
        changes,
        comment,
        override: event.status === 'completed'
          && Boolean(event.created_by)
          && event.created_by !== (event.assignee_user_id || '')
      };
    });
  }

  function historyExportText(task) {
    const entries = task?.history || [];
    if (!entries.length) return '';
    return entries.map(entry =>
      `${entry.timestampLabel} · ${entry.updatedBy}${entry.override ? ' · override' : ''} · ${entry.changes.join('; ')}${entry.comment ? ` · ${entry.comment}` : ''}`
    ).join('\n');
  }

  function buildData(data) {
    state.data = data;
    const statusesByKey = new Map((data.statuses || []).map(saved => [
      `${saved.style_order_id}:${saved.milestone_definition_id}`,
      saved
    ]));
    const eventsByKey = new Map();
    (data.events || []).forEach(event => {
      const key = `${event.style_order_id}:${event.milestone_definition_id}`;
      if (!eventsByKey.has(key)) eventsByKey.set(key, []);
      eventsByKey.get(key).push(event);
    });
    const profilesById = new Map((data.profiles || []).map(profile => [profile.id, profile.full_name]));

    state.styles = [];
    state.tasks = [];
    data.orders.filter(order => eligibleStages.has(String(order.order_stage || '').trim().toLowerCase()))
      .forEach(order => {
        const card = cardFor(order);
        const tasks = (card?.milestones || []).map(rule => {
          const key = `${order.id}:${rule.milestone_definition_id}`;
          const referenceDate = rule.reference_date === 'FOB Date' ? order.fob_date : order.est_pcd_date;
          const computedTargetDate = addDays(
            referenceDate,
            (rule.direction === 'before' ? -1 : 1) * Number(rule.offset_days)
          );
          const saved = statusesByKey.get(key) || null;
          const assignment = taskAssignment(order, rule);
          const responsibleDepartmentId = assignment?.responsible_department_id
            || rule.responsible_department_id
            || '';
          const responsibleDepartment = (state.data.departments || []).find(item => item.id === responsibleDepartmentId);
          const targetDate = dateValue(saved?.target_date_override) || computedTargetDate;
          const history = (eventsByKey.get(key) || []).sort((left, right) =>
            String(right.created_at || '').localeCompare(String(left.created_at || ''))
          );
          const completedEvent = history.find(event => event.status === 'completed');
          const assigneeUserId = saved?.assignee_user_id || assignment?.assignee_user_id || '';
          const assigneeProfile = assigneeUserId
            ? (state.data.profiles || []).find(profile => profile.id === assigneeUserId)
            : null;
          const task = {
            id: key,
            styleId: order.id,
            order,
            teamGroupId: window.teamManagementData?.resolveStyleOrderTeamId(order, data) || '',
            styleNo: orderLabel(order),
            buyer: buyerLabel(order),
            color: order.color || '',
            season: order.season || '',
            pcd: dateValue(order.est_pcd_date),
            fob: dateValue(order.fob_date),
            milestoneId: rule.milestone_definition_id,
            milestone: rule.name,
            category: rule.category,
            displayOrder: Number(rule.display_order) || 0,
            targetDate,
            computedTargetDate,
            completedDate: saved?.status === 'completed' ? dateValue(saved.completed_on) : '',
            statusInfo: statusInfo(saved, targetDate),
            assigneeId: assigneeUserId,
            assignedUserId: assigneeUserId,
            assignedEmail: String(assigneeProfile?.email || '').trim().toLowerCase(),
            assignedName: assigneeProfile?.full_name || assignment?.assignee_name || '',
            completedById: saved?.status === 'completed'
              ? saved.updated_by || completedEvent?.created_by || ''
              : '',
            assignment,
            responsibleDepartmentId,
            responsibleDepartment: responsibleDepartment?.name || rule.departmentName || rule.department_name || '',
            saved,
            remarks: history[0]?.comment || '',
            history: buildHistoryEntries(history, profilesById)
          };
          task.owner = ownerName(task);
          return task;
        });
        tasks.sort((left, right) => left.displayOrder - right.displayOrder);
        const completed = tasks.filter(task => task.statusInfo.label === 'Done').length;
        const style = {
          id: order.id,
          order,
          teamGroupId: window.teamManagementData?.resolveStyleOrderTeamId(order, data) || '',
          styleNo: orderLabel(order),
          buyer: buyerLabel(order),
          color: order.color || '',
          season: order.season || '',
          pcd: dateValue(order.est_pcd_date),
          fob: dateValue(order.fob_date),
          items: tasks,
          done: completed,
          overdue: tasks.filter(task => task.statusInfo.label === 'Overdue').length,
          dueSoon: tasks.filter(task => task.statusInfo.label === 'Due Soon').length,
          delayDone: tasks.filter(isDelayDone).length,
          responsibleDepartments: [...new Set(tasks.map(task => task.responsibleDepartment).filter(Boolean))],
          pct: tasks.length ? Math.round((completed / tasks.length) * 100) : 0
        };
        state.styles.push(style);
        state.tasks.push(...tasks);
      });
    state.tasks.sort((left, right) =>
      String(left.targetDate || '').localeCompare(String(right.targetDate || ''))
      || left.styleNo.localeCompare(right.styleNo)
      || left.displayOrder - right.displayOrder
    );
  }

  function selectedFilter(name) {
    return pageRoot()?.querySelector(`[data-filter="${name}"]`)?.value || '';
  }

  function matchesDateFilters(item) {
    const pcdFrom = selectedFilter('pcd-from');
    const pcdTo = selectedFilter('pcd-to');
    const fobFrom = selectedFilter('fob-from');
    const fobTo = selectedFilter('fob-to');
    if (pcdFrom && (!item.pcd || item.pcd < pcdFrom)) return false;
    if (pcdTo && (!item.pcd || item.pcd > pcdTo)) return false;
    if (fobFrom && (!item.fob || item.fob < fobFrom)) return false;
    if (fobTo && (!item.fob || item.fob > fobTo)) return false;
    return true;
  }

  function filteredStyles() {
    const query = selectedFilter('search').trim().toLowerCase();
    const buyerId = selectedFilter('buyer');
    const teamGroupId = selectedFilter('team');
    const departmentId = selectedFilter('department');
    const styleId = selectedFilter('style');
    const ownerId = selectedFilter('owner');
    return state.styles.filter(style => {
      if (styleId && style.id !== styleId) return false;
      if (buyerId && style.order.customer_id !== buyerId) return false;
      if (teamGroupId && style.teamGroupId !== teamGroupId) return false;
      if (departmentId && !style.items.some(task => task.responsibleDepartmentId === departmentId)) return false;
      if (ownerId && !style.items.some(task => task.assigneeId === ownerId)) return false;
      if (!matchesDateFilters(style)) return false;
      if (query && !`${style.styleNo} ${style.buyer} ${style.color} ${style.season} ${style.responsibleDepartments.join(' ')} ${style.items.map(task => `${task.milestone} ${task.owner} ${task.remarks}`).join(' ')}`.toLowerCase().includes(query)) return false;
      if (state.status === 'Delay Done' && !style.items.some(isDelayDone)) return false;
      if (state.status === 'Done' && style.pct < 100) return false;
      if (state.status !== 'ALL' && state.status !== 'Delay Done' && state.status !== 'Done'
        && !style.items.some(task => task.statusInfo.label === state.status)) return false;
      return true;
    });
  }

  function filteredTasks() {
    const query = selectedFilter('search').trim().toLowerCase();
    const buyerId = selectedFilter('buyer');
    const teamGroupId = selectedFilter('team');
    const departmentId = selectedFilter('department');
    const styleId = selectedFilter('style');
    const ownerId = selectedFilter('owner');
    return state.tasks.filter(task => {
      if (styleId && task.styleId !== styleId) return false;
      if (buyerId && task.order.customer_id !== buyerId) return false;
      if (teamGroupId && task.teamGroupId !== teamGroupId) return false;
      if (departmentId && task.responsibleDepartmentId !== departmentId) return false;
      if (ownerId && task.assigneeId !== ownerId) return false;
      if (!matchesDateFilters(task)) return false;
      if (query && !`${task.styleNo} ${task.buyer} ${task.milestone} ${task.owner} ${task.responsibleDepartment} ${task.remarks}`.toLowerCase().includes(query)) return false;
      if (state.status === 'Delay Done') return isDelayDone(task);
      if (state.status !== 'ALL' && task.statusInfo.label !== state.status) return false;
      return true;
    });
  }

  function showMessage(message, isError) {
    const element = pageRoot()?.querySelector('[data-role="page-message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function showDrawerMessage(message, isError) {
    const element = pageRoot()?.querySelector('[data-role="drawer-message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function showWorkbenchNotice() {
    if (!state.data) return;
    const notices = [];
    if (state.data.assignmentError) {
      notices.push(`Task Allocation assignments could not be fully loaded: ${state.data.assignmentError}.`);
    }
    if (state.data.teamFilterError) {
      notices.push(`Team filter is unavailable: ${state.data.teamFilterError}`);
    } else if (!(state.data.teams || []).length) {
      notices.push('No active teams are visible. Check for an active Team Group and the team_management_view permission.');
    }
    showMessage(notices.join(' '), Boolean(state.data.teamFilterError || !(state.data.teams || []).length));
  }

  function renderFilterOptions() {
    const root = pageRoot();
    if (!root || !state.data) return;
    const buyer = root.querySelector('[data-filter="buyer"]');
    const previousBuyer = buyer.value;
    const activeBuyers = state.data.buyers.filter(item => item.is_active !== false);
    buyer.innerHTML = `<option value="">All Buyers</option>${activeBuyers.map(item =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    ).join('')}`;
    buyer.value = previousBuyer;

    const team = root.querySelector('[data-filter="team"]');
    const previousTeam = team.value;
    const activeTeams = (state.data.teams || []).filter(item => item.is_active !== false);
    team.innerHTML = `<option value="">All Teams</option>${activeTeams.map(item =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    ).join('')}`;
    team.value = activeTeams.some(item => item.id === previousTeam) ? previousTeam : '';

    const department = root.querySelector('[data-filter="department"]');
    const previousDepartment = department.value;
    const usedDepartmentIds = new Set(state.tasks.map(task => task.responsibleDepartmentId).filter(Boolean));
    const departments = (state.data.departments || []).filter(item => usedDepartmentIds.has(item.id));
    department.innerHTML = `<option value="">All Departments</option>${departments.map(item =>
      `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    ).join('')}`;
    department.value = previousDepartment;

    const style = root.querySelector('[data-filter="style"]');
    const previousStyle = style.value;
    style.innerHTML = `<option value="">All Styles (${state.styles.length})</option>${state.styles.map(item =>
      `<option value="${escapeHtml(item.id)}">Style #${escapeHtml(item.styleNo)} — ${escapeHtml(item.buyer)}</option>`
    ).join('')}`;
    style.value = previousStyle;

    const owner = root.querySelector('[data-filter="owner"]');
    const previousOwner = owner.value;
    const owners = state.data.profiles.filter(profile =>
      state.tasks.some(task => task.assigneeId === profile.id)
    ).sort((left, right) => String(left.full_name || '').localeCompare(String(right.full_name || '')));
    owner.innerHTML = `<option value="">All Owners</option>${owners.map(profile =>
      `<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.full_name || 'Assigned user')}</option>`
    ).join('')}`;
    owner.value = previousOwner;
  }

  function renderKpis() {
    const root = pageRoot();
    const tasks = state.tasks;
    root.querySelector('[data-kpi="styles"]').textContent = String(state.styles.length);
    root.querySelector('[data-kpi="overdue"]').textContent = String(tasks.filter(task => task.statusInfo.label === 'Overdue').length);
    root.querySelector('[data-kpi="due"]').textContent = String(tasks.filter(task => task.statusInfo.label === 'Due Soon').length);
    root.querySelector('[data-kpi="done"]').textContent = String(tasks.filter(task => task.statusInfo.label === 'Done').length);
    root.querySelector('[data-kpi="delay"]').textContent = String(tasks.filter(isDelayDone).length);
    root.querySelectorAll('[data-action="set-status"]').forEach(button => {
      const active = button.dataset.status === state.status;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    root.querySelector('[data-role="page-subtitle"]').textContent =
      `Track pre-production and shipment milestones across ${state.styles.length} confirmed styles.`;
  }

  function statusTone(task) {
    if (task.statusInfo.label === 'Done') return 'is-done';
    if (task.statusInfo.label === 'Overdue') return 'is-overdue';
    if (task.statusInfo.label === 'Due Soon') return 'is-due';
    if (task.statusInfo.label === 'In Progress') return 'is-progress';
    if (task.statusInfo.label === 'Blocked') return 'is-blocked';
    if (task.statusInfo.label === 'Not Applicable') return 'is-na';
    return 'is-pending';
  }

  function varianceMeta(task) {
    const difference = delayDifference(task);
    if (difference === null) return { text: 'Open', className: 'is-muted' };
    if (difference < 0) return { text: `${Math.abs(difference)}d Early`, className: 'is-early' };
    if (difference > 0) return { text: `${difference}d Delay`, className: 'is-delay' };
    return { text: 'Same Day', className: 'is-on-time' };
  }

  function milestoneTooltip(task) {
    const assignedTo = task.owner === 'Unassigned' ? 'Not assigned' : task.owner;
    return [
      `Status: ${task.statusInfo.label}`,
      `Planned: ${formatDateDmy(task.targetDate)} · Done: ${formatDateDmy(task.completedDate)}`,
      longVariance(task),
      `Assigned to: ${assignedTo}`,
      `Completed by: ${completedByName(task)}`,
      `Remarks: ${task.remarks || '—'}`
    ].join('\n');
  }

  function milestoneColumns() {
    const columns = new Map();
    state.tasks.forEach(task => {
      if (!columns.has(task.milestoneId)) {
        columns.set(task.milestoneId, {
          id: task.milestoneId,
          name: task.milestone,
          category: task.category,
          displayOrder: task.displayOrder
        });
      }
    });
    return [...columns.values()].sort((left, right) =>
      left.displayOrder - right.displayOrder || left.name.localeCompare(right.name)
    );
  }

  function milestoneBox(task, index, column) {
    if (!task) {
      return `<div class="ta-ms-box is-unset" title="No ${escapeHtml(column.name)} milestone configured for this style">
        <span class="ta-ms-top"><i>${index + 1}</i><em class="ta-ms-dot"></em></span>
        <strong>${escapeHtml(column.name)}</strong>
        <span class="ta-ms-status">Not Set</span>
        <span class="ta-ms-date">—</span>
      </div>`;
    }
    const displayDate = task.statusInfo.label === 'Done' ? task.completedDate : task.targetDate;
    const tooltip = milestoneTooltip(task);
    const danger = task.statusInfo.label === 'Overdue' || task.statusInfo.label === 'Blocked' ? '⚠ ' : '';
    return `<button type="button" class="ta-ms-box ${statusTone(task)}" data-action="edit-task" data-task-id="${escapeHtml(task.id)}" title="${escapeHtml(tooltip)}" aria-label="${escapeHtml(tooltip)}">
      <span class="ta-ms-top"><i>${index + 1}</i><em class="ta-ms-dot"></em></span>
      <strong>${escapeHtml(column.name)}</strong>
      <span class="ta-ms-status">${danger}${escapeHtml(task.statusInfo.label)}</span>
      <span class="ta-ms-date">${escapeHtml(formatDateDmy(displayDate))}</span>
    </button>`;
  }

  function renderStyles() {
    const root = pageRoot();
    const holder = root.querySelector('[data-role="style-cards"]');
    const empty = root.querySelector('[data-role="styles-empty"]');
    const items = filteredStyles();
    const visible = items.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);
    const editable = window.hasPermission?.('ta_templates_edit') === true;
    const columns = milestoneColumns();
    const cards = visible.map(style => {
      const needsLeadTime = editable;
      const boxes = columns.length
        ? columns.map((column, index) => milestoneBox(style.items.find(task => task.milestoneId === column.id), index, column)).join('')
        : `<div class="ta-card-setup-note">${editable ? 'No buyer lead-time card is configured for this style — use Configure Lead Time to seed standard milestones.' : 'No active buyer-specific milestones.'}</div>`;
      return `<article class="ta-style-card">
        <div class="ta-style-card-head">
          <div class="ta-style-id-block">
            <div class="ta-style-title-row">
              <strong class="ta-style-name">#${escapeHtml(style.styleNo)}</strong>
              ${style.color ? `<span class="ta-chip">${escapeHtml(style.color)}</span>` : ''}
              ${style.season ? `<span class="ta-chip">${escapeHtml(style.season)}</span>` : ''}
            </div>
            <span class="ta-style-buyer">${escapeHtml(style.buyer)}</span>
          </div>
          <div class="ta-style-dates">
            <span>Order Confirm <b class="mono">${escapeHtml(formatDateDmy(style.order.order_confirmation_date))}</b></span>
            <span>PCD <b class="mono">${escapeHtml(formatDateDmy(style.pcd))}</b> · FOB <b class="mono">${escapeHtml(formatDateDmy(style.fob))}</b></span>
          </div>
          <div class="ta-style-progress" aria-label="${style.done} of ${style.items.length} milestones complete">
            <div class="ta-style-progress-top"><span>Progress</span><strong>${style.pct}% <em>(${style.done}/${style.items.length})</em></strong></div>
            <div class="ta-style-progress-bar"><i style="width:${style.pct}%"></i></div>
          </div>
          <div class="ta-style-actions">
            <button type="button" class="ta-grid-view-button" data-action="open-style" data-style-id="${escapeHtml(style.id)}">View</button>
            ${needsLeadTime ? `<button type="button" class="ta-grid-view-button ta-lt-config-button" data-action="configure-lead-time" data-style-id="${escapeHtml(style.id)}">Configure Lead Time</button>` : ''}
          </div>
        </div>
        <div class="ta-ms-grid">${boxes}</div>
      </article>`;
    }).join('');
    holder.innerHTML = `<div class="ta-style-list">${cards}</div>`;
    empty.hidden = items.length > 0;
    root.querySelector('[data-view-panel="styles"]').hidden = state.detailOpen || state.view !== 'styles';
  }

  function renderTasks() {
    const root = pageRoot();
    const body = root.querySelector('[data-role="action-rows"]');
    const empty = root.querySelector('[data-role="tasks-empty"]');
    const items = filteredTasks();
    const visible = items.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);
    const editable = window.hasPermission?.('ta_templates_edit') === true;
    const countBadge = root.querySelector('[data-role="queue-count"]');
    if (countBadge) countBadge.textContent = `${items.length} open`;
    body.innerHTML = visible.map(task => {
      const danger = task.statusInfo.label === 'Overdue' || task.statusInfo.label === 'Blocked';
      return `<div class="ta-queue-row ${statusTone(task)}">
        ${danger ? '<span class="ta-queue-flag" title="Needs attention">⚠</span>' : ''}
        <span class="ta-status-pill ${statusTone(task)}">${escapeHtml(task.statusInfo.label)}</span>
        <button type="button" class="ta-task-milestone ta-queue-milestone" data-action="edit-task" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.milestone)}</button>
        <span class="ta-queue-style"><strong>#${escapeHtml(task.styleNo)}</strong><small>${escapeHtml(task.buyer)}</small></span>
        <span class="ta-queue-note-cell" title="${escapeHtml(task.remarks || '')}">${escapeHtml(task.remarks || '—')}</span>
        <span class="ta-queue-date mono">${escapeHtml(formatDate(task.targetDate))}</span>
        <span class="ta-queue-dept">${escapeHtml(task.responsibleDepartment || '—')}</span>
        <span class="ta-queue-owner">${escapeHtml(task.owner)}</span>
        <span class="ta-action-buttons">
          ${editable && task.statusInfo.label !== 'Done' && task.statusInfo.label !== 'Not Applicable' ? `<button type="button" class="ta-mark-done" data-action="mark-done" data-task-id="${escapeHtml(task.id)}">Mark Done</button>` : ''}
          ${editable ? `<button type="button" class="ta-edit-button" data-action="edit-task" data-task-id="${escapeHtml(task.id)}">Inspect</button>` : ''}
        </span>
      </div>`;
    }).join('');
    empty.hidden = items.length > 0;
    root.querySelector('[data-view-panel="tasks"]').hidden = state.detailOpen || state.view !== 'tasks';
  }

  function taVarianceLabel(task) {
    const diff = delayDifference(task);
    if (diff === null) return task.statusInfo.label === 'Done' ? 'No comparison' : '—';
    if (diff < 0) return `${Math.abs(diff)}d Early`;
    if (diff > 0) return `${diff}d Delay`;
    return 'On Time';
  }

  function taDaysOverdue(task) {
    if (task.statusInfo.label !== 'Overdue' && task.statusInfo.label !== 'Blocked' && task.statusInfo.label !== 'Due Soon') return '';
    if (!task.targetDate) return '';
    const days = dayDifference(task.targetDate, today());
    return days === null ? '' : days;
  }

  function taStatusDetail(task) {
    const label = task.statusInfo.label;
    if (label === 'Done') {
      const diff = delayDifference(task);
      if (diff === null) return 'Done';
      if (diff < 0) return `Done · ${Math.abs(diff)}d early`;
      if (diff > 0) return `Done · ${diff}d late`;
      return 'Done · on time';
    }
    if (label === 'Overdue' || label === 'Blocked') {
      const over = task.targetDate ? dayDifference(task.targetDate, today()) : null;
      return over === null ? label : `${label} · ${over}d overdue`;
    }
    if (label === 'Due Soon' || label === 'Pending' || label === 'In Progress') {
      const left = task.targetDate ? dayDifference(today(), task.targetDate) : null;
      if (left === null) return label;
      if (left < 0) return `${label} · ${Math.abs(left)}d overdue`;
      return `${label} · in ${left}d`;
    }
    return label;
  }

  function exportTATrackerExcel() {
    if (!window.XLSX) {
      showMessage('Excel export library is not loaded. Refresh the page and try again.', true);
      return;
    }
    const columns = milestoneColumns();
    const attention = state.tasks.filter(task =>
      task.statusInfo.label === 'Overdue' || task.statusInfo.label === 'Blocked' || task.statusInfo.label === 'Due Soon');
    const aoa = [];
    [...state.styles]
      .sort((left, right) => left.styleNo.localeCompare(right.styleNo))
      .forEach(style => {
        aoa.push([
          `STYLE #${style.styleNo}`,
          `Buyer: ${style.buyer}`,
          `Color: ${style.color || '—'}`,
          `Season: ${style.season || '—'}`,
          `Order Confirm: ${formatDateDmy(style.order.order_confirmation_date)}`,
          `PCD: ${formatDateDmy(style.pcd)}`,
          `FOB: ${formatDateDmy(style.fob)}`,
          `Progress: ${style.pct}% (${style.done}/${style.items.length})`
        ]);
        aoa.push(['#', 'Milestone', 'Status', 'Planned Date', 'Done Date', 'Early / Delay',
          'Days Overdue', 'Department', 'Owner', 'Remarks', 'History']);
        if (!columns.length) {
          aoa.push(['', 'No milestones configured', '', '', '', '', '', '', '', '', '']);
        } else {
          columns.forEach((column, index) => {
            const task = style.items.find(item => item.milestoneId === column.id);
            if (!task) {
              aoa.push([index + 1, column.name, 'Not Set', '—', '—', '—', '—', '', '', '', '']);
              return;
            }
            aoa.push([index + 1, column.name, taStatusDetail(task),
              task.targetDate || '—', task.completedDate || '—', taVarianceLabel(task),
              taDaysOverdue(task) === '' ? '—' : taDaysOverdue(task),
              task.responsibleDepartment || '—', task.owner || '—', task.remarks || '',
              historyExportText(task)]);
          });
        }
        aoa.push([]);
      });
    const queueAoA = [
      ['Status', 'Milestone', 'Style / Buyer', 'Merchant Remark', 'Target Date', 'Department', 'Owner', 'Days Overdue'],
      ...attention.map(task => [
        taStatusDetail(task), task.milestone, `#${task.styleNo} · ${task.buyer}`,
        task.remarks || '—', task.targetDate || '—', task.responsibleDepartment || '—',
        task.owner || '—', taDaysOverdue(task) === '' ? '—' : taDaysOverdue(task)
      ])
    ];
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(aoa), 'Style Milestones');
    window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(queueAoA), 'Action Queue');
    window.XLSX.writeFile(wb, `TA-Tracker-${today()}.xlsx`);
  }

  function exportTATrackerPdf() {
    if (!window.jspdf?.jsPDF) {
      showMessage('PDF export library is not loaded. Refresh the page and try again.', true);
      return;
    }
    const columns = milestoneColumns();
    const attention = state.tasks.filter(task =>
      task.statusInfo.label === 'Overdue' || task.statusInfo.label === 'Blocked' || task.statusInfo.label === 'Due Soon');
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text('Confirmed Styles T&A — Style-wise Milestone Report', 40, 32);
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(`Generated: ${formatDateDmy(today())}  ·  ${state.styles.length} styles  ·  ${state.tasks.length} milestones`, 40, 46);
    let y = 60;
    [...state.styles]
      .sort((left, right) => left.styleNo.localeCompare(right.styleNo))
      .forEach(style => {
        if (y > 770) { doc.addPage('a4', 'landscape'); y = 50; }
        doc.setFontSize(11);
        doc.setTextColor(17, 24, 39);
        doc.text(`#${style.styleNo}  ·  ${style.buyer}  ·  ${style.color || '—'}  ·  ${style.season || '—'}`, 40, y);
        doc.setFontSize(8);
        doc.setTextColor(107, 114, 128);
        doc.text(`Order Confirm ${formatDateDmy(style.order.order_confirmation_date)}  ·  PCD ${formatDateDmy(style.pcd)}  ·  FOB ${formatDateDmy(style.fob)}  ·  Progress ${style.pct}% (${style.done}/${style.items.length})`, 40, y + 11);
        y += 20;
        const body = columns.length
          ? columns.map((column, index) => {
              const task = style.items.find(item => item.milestoneId === column.id);
              if (!task) return [index + 1, column.name, 'Not Set', '—', '—', '—', '—', '', '—', '—'];
              const overdue = taDaysOverdue(task);
              return [index + 1, column.name, taStatusDetail(task),
                task.targetDate || '—', task.completedDate || '—', taVarianceLabel(task),
                overdue === '' ? '—' : `${overdue}d`, task.responsibleDepartment || '—',
                `${task.owner || '—'}${task.remarks ? ' — ' + task.remarks : ''}`,
                historyExportText(task) || '—'];
            })
          : [['', 'No milestones configured', '', '', '', '', '', '', '', '']];
        doc.autoTable({
          startY: y,
          head: [['#', 'Milestone', 'Status', 'Planned', 'Done', 'Early/Delay', 'Overdue', 'Dept', 'Owner / Remarks', 'History']],
          body,
          styles: { fontSize: 7.5, cellPadding: 3 },
          headStyles: { fillColor: [17, 24, 39], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [250, 250, 250] },
          margin: { left: 40, right: 40 }
        });
        y = doc.lastAutoTable.finalY + 18;
      });
    doc.addPage('a4', 'landscape');
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text('Action Queue — Overdue & Due Soon', 40, 32);
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(`Generated: ${formatDateDmy(today())}  ·  ${attention.length} milestones needing attention`, 40, 46);
    doc.autoTable({
      startY: 56,
      head: [['Status', 'Milestone', 'Style / Buyer', 'Merchant Remark', 'Target Date', 'Department', 'Owner', 'Days Overdue']],
      body: attention.map(task => [
        taStatusDetail(task), task.milestone, `#${task.styleNo} · ${task.buyer}`,
        task.remarks || '—', task.targetDate || '—', task.responsibleDepartment || '—',
        task.owner || '—', taDaysOverdue(task) === '' ? '—' : taDaysOverdue(task)
      ]),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [225, 29, 72], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [255, 241, 242] },
      margin: { left: 40, right: 40 }
    });
    doc.save(`TA-Tracker-${today()}.pdf`);
  }

  function renderPagination(total, noun) {
    const root = pageRoot();
    const pages = Math.max(1, Math.ceil(total / state.pageSize));
    const start = total ? (state.page - 1) * state.pageSize + 1 : 0;
    const end = Math.min(state.page * state.pageSize, total);
    root.querySelector('[data-role="pagination-summary"]').textContent =
      `Showing ${start}–${end} of ${total} ${noun} · Page ${state.page} of ${pages}`;
    root.querySelector('[data-action="previous-page"]').disabled = state.page <= 1;
    root.querySelector('[data-action="next-page"]').disabled = state.page >= pages;
  }

  function render() {
    if (!state.data) return;
    const countPill = pageRoot().querySelector('[data-role="style-count-pill"]');
    if (countPill) countPill.textContent = `${state.styles.length} Confirmed Styles`;
    renderFilterOptions();
    renderKpis();
    const paginationItems = state.view === 'styles' ? filteredStyles() : filteredTasks();
    state.page = Math.min(state.page, Math.max(1, Math.ceil(paginationItems.length / state.pageSize)));
    renderStyles();
    renderTasks();
    renderPagination(paginationItems.length, state.view === 'styles' ? 'styles' : 'tasks');
    pageRoot().querySelectorAll('[data-action="set-view"]').forEach(button => {
      const active = button.dataset.view === state.view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function findTask(taskId) {
    return state.tasks.find(task => task.id === taskId) || null;
  }

  async function openDrawer(taskId) {
    const task = findTask(taskId);
    if (!task) {
      showMessage('The selected milestone is not available. Reload the page and try again.', true);
      return;
    }
    state.activeTask = task;
    state.activeTaskAccess = await milestoneCompletionAccess(task);
    const root = pageRoot();
    const form = root.querySelector('[data-form="milestone"]');
    const canEdit = window.hasPermission?.('ta_templates_edit') === true;
    showDrawerMessage(canEdit ? '' : 'You have view-only access. Contact your administrator for T&A edit permission.', !canEdit);
    root.querySelector('[data-role="modal-title"]').textContent = task.milestone;
    root.querySelector('[data-role="modal-context"]').textContent =
      `Style #${task.styleNo} · ${task.buyer}`;
    root.querySelector('[data-role="summary-status"]').textContent = task.statusInfo.label;
    root.querySelector('[data-role="summary-planned"]').textContent = formatDateDmy(task.targetDate);
    root.querySelector('[data-role="summary-done"]').textContent = formatDateDmy(task.completedDate);
    const varianceSummary = root.querySelector('[data-role="summary-variance"]');
    const varianceDays = delayDifference(task);
    varianceSummary.textContent = longVariance(task);
    varianceSummary.classList.toggle('is-late', varianceDays !== null && varianceDays > 0);
    varianceSummary.classList.toggle('is-early', varianceDays !== null && varianceDays < 0);
    varianceSummary.classList.toggle('is-on-time', varianceDays === 0);
    root.querySelector('[data-role="summary-assigned"]').textContent =
      task.owner === 'Unassigned' ? 'Not assigned' : task.owner;
    root.querySelector('[data-role="summary-completed-by"]').textContent = completedByName(task);
    form.elements.status.value = task.saved?.status || 'pending';
    form.elements.target_date.value = task.targetDate || '';
    form.elements.completed_on.value = task.completedDate || '';
    form.elements.comment.value = '';
    const matrixAssignee = milestoneAssignee(task);
    const assigneeValue = matrixAssignee.userId || task.assigneeId || '';
    const assignedProfile = state.data.profiles.find(profile => profile.id === assigneeValue);
    const assignedName = assignedProfile?.full_name
      || matrixAssignee.name
      || task.assignment?.assignee_name
      || (assigneeValue ? 'Assigned user' : 'Not assigned');
    form.elements.assignee_user_id.innerHTML =
      `<option value="${escapeHtml(assigneeValue)}">${escapeHtml(assignedName)}</option>`;
    form.elements.assignee_user_id.value = assigneeValue;
    const automaticFields = new Set([
      form.elements.target_date,
      form.elements.completed_on,
      form.elements.assignee_user_id
    ]);
    form.querySelectorAll('input, select, textarea').forEach(control => {
      control.disabled = !canEdit || automaticFields.has(control);
    });
    root.querySelectorAll('[data-action="choose-status"]').forEach(button => {
      button.disabled = !canEdit || (button.dataset.status === 'completed' && state.activeTaskAccess?.allowed !== true);
      const active = button.dataset.status === form.elements.status.value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    form.querySelector('[data-role="save-milestone"]').hidden = !canEdit;
    root.querySelector('[data-role="drawer-edit-fields"]').hidden = !canEdit;
    renderTaskHistory(task);
    const completedButton = root.querySelector('[data-action="choose-status"][data-status="completed"]');
    const completionNote = root.querySelector('[data-role="completion-note"]');
    if (completedButton) {
      completedButton.disabled = !canEdit || !state.activeTaskAccess?.allowed;
    }
    if (completionNote) {
      completionNote.hidden = state.activeTaskAccess?.allowed !== false;
      completionNote.textContent = state.activeTaskAccess?.allowed
        ? ''
        : completionDeniedMessage(state.activeTaskAccess);
    }
    state.returnView = state.view;
    root.querySelector('[data-modal="milestone"]').hidden = false;
    updateVariancePreview();
  }

  function renderTaskHistory(task) {
    const holder = pageRoot()?.querySelector('[data-role="history-list"]');
    if (!holder) return;
    const entries = task?.history || [];
    holder.innerHTML = entries.length ? entries.map(entry => `<div class="ta-history-entry">
      <div class="ta-history-meta"><strong>${escapeHtml(entry.updatedBy)}</strong><time>${escapeHtml(entry.timestampLabel)}</time></div>
      ${entry.changes.length || entry.override ? `<div class="ta-history-changes">${entry.override ? '<span class="ta-history-badge is-override">Override</span>' : ''}${entry.changes.map(change =>
        `<span class="ta-history-badge">${escapeHtml(change)}</span>`).join('')}</div>` : ''}
      ${entry.comment ? `<p class="ta-history-comment">${escapeHtml(entry.comment)}</p>` : ''}
    </div>`).join('') : '<p class="ta-history-empty">No changes recorded yet.</p>';
  }

  function setDrawerStatus(status) {
    const allowedStatuses = ['pending', 'completed', 'not_applicable'];
    if (!allowedStatuses.includes(status)) return;
    if (status === 'completed' && state.activeTaskAccess?.allowed !== true) {
      showDrawerMessage(completionDeniedMessage(state.activeTaskAccess), true);
      return;
    }
    const root = pageRoot();
    const form = root.querySelector('[data-form="milestone"]');
    form.elements.status.value = status;
    if (status === 'completed') {
      form.elements.completed_on.value = form.elements.completed_on.value || today();
    } else {
      form.elements.completed_on.value = '';
    }
    const labels = {
      pending: 'Pending',
      completed: 'Completed',
      not_applicable: 'Not Applicable'
    };
    root.querySelector('[data-role="summary-status"]').textContent = labels[status];
    root.querySelectorAll('[data-action="choose-status"]').forEach(button => {
      const active = button.dataset.status === status;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    showDrawerMessage('', false);
    updateVariancePreview();
  }

  function voiceLanguageCandidates(preferredLanguage) {
    const candidates = [];
    const add = language => {
      if (language && language !== 'auto' && !candidates.includes(language)
        && !state.voiceRejectedLanguages.has(language)) {
        candidates.push(language);
      }
    };
    add(preferredLanguage);
    (window.navigator?.languages || []).forEach(add);
    add(window.navigator?.language);
    [
      'hi-IN', 'en-IN', 'en-US', 'en-GB', 'bn-IN', 'ta-IN', 'te-IN',
      'mr-IN', 'gu-IN', 'kn-IN', 'ml-IN', 'pa-IN', 'ur-IN', 'es-ES',
      'es-MX', 'fr-FR', 'de-DE', 'it-IT', 'pt-BR', 'ja-JP', 'ko-KR',
      'zh-CN', 'ru-RU', 'ar-SA', 'id-ID', 'tr-TR'
    ].forEach(add);
    return candidates;
  }

  function voiceLanguageName(languageCode, select) {
    const option = Array.from(select.options).find(item => item.value === languageCode);
    if (option) return option.textContent;
    if (typeof Intl.DisplayNames === 'function') {
      return new Intl.DisplayNames([window.navigator?.language || 'en'], { type: 'language' }).of(languageCode)
        || languageCode;
    }
    return languageCode;
  }

  async function findOnDeviceLanguage(Recognition, preferredLanguage) {
    const candidates = voiceLanguageCandidates(preferredLanguage);
    let downloadableChoice = null;
    if (typeof Recognition.available !== 'function') {
      return candidates.length
        ? {
          language: candidates[0],
          quality: 'dictation',
          needsInstall: typeof Recognition.install === 'function'
        }
        : null;
    }
    for (const quality of ['dictation', 'command']) {
      for (const language of candidates) {
        const availability = await Recognition.available({
          langs: [language],
          processLocally: true,
          quality
        });
        if (availability === 'available') return { language, quality, needsInstall: false };
        if (!downloadableChoice && ['downloadable', 'downloading'].includes(availability)) {
          downloadableChoice = { language, quality, needsInstall: true };
        }
      }
    }
    return downloadableChoice;
  }

  async function startVoiceRemarks(button) {
    if (state.voiceRecognition) {
      try {
        state.voiceRecognition.stop();
      } catch (error) {
        showDrawerMessage(error instanceof Error ? error.message : 'Could not stop voice input.', true);
      }
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      showDrawerMessage('On-device voice input is unavailable in this browser.', true);
      return;
    }
    const languageSelect = pageRoot().querySelector('[name="voice_language"]');
    let languageChoice;
    const setupId = ++state.voiceSetupId;
    if (state.voiceLanguageToInstall) {
      languageChoice = state.voiceLanguageToInstall;
      state.voiceLanguageToInstall = null;
    } else {
      showDrawerMessage('Checking for a language supported on this device…', false);
      try {
        languageChoice = await findOnDeviceLanguage(Recognition, languageSelect.value);
      } catch (error) {
        if (setupId !== state.voiceSetupId || pageRoot().querySelector('[data-modal="milestone"]').hidden) return;
        showDrawerMessage(error instanceof Error
          ? `Could not check on-device speech languages: ${error.message}`
          : 'Could not check on-device speech languages.', true);
        return;
      }
    }
    if (setupId !== state.voiceSetupId || pageRoot().querySelector('[data-modal="milestone"]').hidden) return;
    if (!languageChoice) {
      showDrawerMessage('This browser has no available on-device speech language. Type your remark or enable a supported local language pack. Audio was not sent to a remote service.', true);
      return;
    }
    const languageCode = languageChoice.language;
    const languageName = voiceLanguageName(languageCode, languageSelect);
    if (languageChoice.needsInstall && typeof Recognition.install !== 'function') {
      showDrawerMessage(`The ${languageName} language pack is not installed and this browser cannot install it. Choose another language or type your remark. Audio was not sent to a remote service.`, true);
      return;
    }
    if (languageChoice.needsInstall) {
      button.disabled = true;
      button.textContent = 'Preparing…';
      showDrawerMessage(`Preparing the ${languageName} speech pack on this device.`, false);
      try {
        const installed = await Recognition.install({
          langs: [languageCode],
          quality: languageChoice.quality
        });
        if (setupId !== state.voiceSetupId || pageRoot().querySelector('[data-modal="milestone"]').hidden) return;
        if (!installed) {
          state.voiceRejectedLanguages.add(languageCode);
          showDrawerMessage(`The ${languageName} speech pack could not be prepared. Click Speak again to try another local language, or type your remark. Audio was not sent to a remote service.`, true);
          button.disabled = false;
          button.textContent = 'Speak';
          return;
        }
      } catch (error) {
        if (setupId !== state.voiceSetupId || pageRoot().querySelector('[data-modal="milestone"]').hidden) return;
        if (error?.name === 'NotAllowedError') {
          state.voiceLanguageToInstall = languageChoice;
          showDrawerMessage(`Click Speak again to allow the ${languageName} language pack to install on this device. Audio was not sent to a remote service.`, true);
        } else {
          const detail = error instanceof Error ? ` ${error.message}` : '';
          state.voiceRejectedLanguages.add(languageCode);
          showDrawerMessage(`Could not prepare the ${languageName} speech pack on this device.${detail} Click Speak again to try another local language. Audio was not sent to a remote service.`, true);
        }
        button.disabled = false;
        button.textContent = 'Speak';
        return;
      }
      button.disabled = false;
      button.textContent = 'Speak';
    }
    let recognition;
    try {
      recognition = new Recognition();
    } catch (error) {
      showDrawerMessage(error instanceof Error ? error.message : 'Could not initialize on-device voice input.', true);
      return;
    }
    if (!('processLocally' in recognition)) {
      showDrawerMessage('This browser does not support on-device speech recognition. Voice was not sent to a remote service.', true);
      return;
    }
    recognition.processLocally = true;
    recognition.lang = languageCode;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => {
      button.textContent = 'Stop';
      button.setAttribute('aria-pressed', 'true');
      showDrawerMessage(`Listening in ${languageName} on this device. Speak your remark now.`, false);
    };
    recognition.onresult = event => {
      const transcript = Array.from(event.results)
        .map(result => result[0]?.transcript || '')
        .join(' ')
        .trim();
      if (!transcript) return;
      const comment = pageRoot().querySelector('[name="comment"]');
      comment.value = `${comment.value.trim()}${comment.value.trim() ? ' ' : ''}${transcript}`;
      comment.dispatchEvent(new Event('input', { bubbles: true }));
    };
    recognition.onerror = event => {
      if (event.error === 'language-not-supported') {
        state.voiceRejectedLanguages.add(languageCode);
        showDrawerMessage(`The browser could not use ${languageName} locally. Click Speak again to try another supported language, or type your remark. Audio was not sent to a remote service.`, true);
        return;
      }
      showDrawerMessage(`Voice input failed (${event.error || 'unknown error'}). Audio was not sent to a remote service.`, true);
    };
    recognition.onend = () => {
      state.voiceRecognition = null;
      button.textContent = 'Speak';
      button.setAttribute('aria-pressed', 'false');
    };
    state.voiceRecognition = recognition;
    showDrawerMessage('', false);
    try {
      recognition.start();
    } catch (error) {
      state.voiceRecognition = null;
      button.textContent = 'Speak';
      button.setAttribute('aria-pressed', 'false');
      showDrawerMessage(error instanceof Error ? error.message : 'Could not start on-device voice input.', true);
    }
  }

  function stopVoiceRemarks() {
    if (!state.voiceRecognition) return '';
    const recognition = state.voiceRecognition;
    state.voiceRecognition = null;
    try {
      recognition.abort();
      return '';
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not stop voice input.';
    }
  }

  function closeDrawer() {
    state.voiceSetupId += 1;
    state.voiceLanguageToInstall = null;
    const voiceError = stopVoiceRemarks();
    pageRoot().querySelector('[data-modal="milestone"]').hidden = true;
    const voiceButton = pageRoot().querySelector('[data-action="speak-remarks"]');
    voiceButton.disabled = false;
    voiceButton.textContent = 'Speak';
    state.activeTask = null;
    state.activeTaskAccess = null;
    if (voiceError) showMessage(voiceError, true);
  }

  function updateVariancePreview() {
    const root = pageRoot();
    const form = root.querySelector('[data-form="milestone"]');
    const preview = root.querySelector('[data-role="variance-preview"]');
    const target = form.elements.target_date.value;
    const completed = form.elements.completed_on.value;
    if (form.elements.status.value !== 'completed' || !target || !completed) {
      preview.hidden = true;
      preview.textContent = '';
      return;
    }
    const difference = dayDifference(target, completed);
    preview.hidden = false;
    preview.textContent = difference < 0
      ? `Variance: ${Math.abs(difference)} day(s) early`
      : difference > 0
        ? `Variance: ${difference} day(s) delay`
        : 'Variance: Completed on time';
  }

  async function saveTask(task, status, targetDate, completedDate, assigneeId, comment) {
    await window.taTrackingData.save({
      style_order_id: task.styleId,
      milestone_definition_id: task.milestoneId,
      status,
      target_date: targetDate || null,
      target_date_override: targetDate && targetDate !== task.computedTargetDate ? targetDate : null,
      completed_on: status === 'completed' ? completedDate || today() : null,
      assignee_user_id: assigneeId || null,
      comment: comment || ''
    });
  }

  async function reloadData() {
    state.data = await window.taTrackingData.loadWorkbench();
    buildData(state.data);
    render();
    showWorkbenchNotice();
  }

  async function markDone(taskId, button) {
    const task = findTask(taskId);
    if (!task) return;
    button.disabled = true;
    const access = await milestoneCompletionAccess(task);
    if (access?.allowed !== true) {
      showMessage(completionDeniedMessage(access), true);
      button.disabled = false;
      return;
    }
    try {
      await saveTask(task, 'completed', task.targetDate, today(), task.assigneeId, '');
      await reloadData();
      showMessage(`Style ${task.styleNo} · ${task.milestone} marked done.`, false);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Could not complete the milestone.', true);
      button.disabled = false;
    }
  }

  async function saveDrawer(event) {
    event.preventDefault();
    const task = state.activeTask;
    if (!task) return;
    const form = event.target;
    const button = form.querySelector('[data-role="save-milestone"]');
    const status = form.elements.status.value;
    if (window.hasPermission?.('ta_templates_edit') !== true) {
      showDrawerMessage('You do not have permission to change milestone status.', true);
      return;
    }
    const completedDate = form.elements.completed_on.value;
    if (status === 'completed' && !completedDate) {
      form.elements.completed_on.value = today();
    }
    if (status === 'completed') {
      const access = state.activeTaskAccess || await milestoneCompletionAccess(task);
      if (access?.allowed !== true) {
        showDrawerMessage(completionDeniedMessage(access), true);
        return;
      }
    }
    button.disabled = true;
    showDrawerMessage('', false);
    try {
      await saveTask(
        task,
        status,
        task.targetDate,
        form.elements.completed_on.value,
        task.assigneeId,
        form.elements.comment.value
      );
      closeDrawer();
      await reloadData();
      showMessage(`${task.milestone} update saved.`, false);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save milestone update.';
      if (pageRoot().querySelector('[data-modal="milestone"]').hidden) {
        showMessage(message, true);
      } else {
        showDrawerMessage(message, true);
      }
    } finally {
      button.disabled = false;
    }
  }

  function clearFilters() {
    const root = pageRoot();
    root.querySelector('[data-filter="search"]').value = '';
    root.querySelector('[data-filter="buyer"]').value = '';
    root.querySelector('[data-filter="team"]').value = '';
    root.querySelector('[data-filter="department"]').value = '';
    root.querySelector('[data-filter="owner"]').value = '';
    root.querySelector('[data-filter="style"]').value = '';
    root.querySelector('[data-filter="pcd-from"]').value = '';
    root.querySelector('[data-filter="pcd-to"]').value = '';
    root.querySelector('[data-filter="fob-from"]').value = '';
    root.querySelector('[data-filter="fob-to"]').value = '';
    root.querySelector('[data-filter="status"]').value = 'ALL';
    state.status = 'ALL';
    state.page = 1;
    render();
  }

  function setView(view) {
    if (state.detailOpen) {
      state.detailOpen = false;
      pageRoot().querySelector('[data-role="detail-view"]').hidden = true;
    }
    state.view = view;
    state.page = 1;
    render();
  }

  function leadTimeMessage(message, isError) {
    const element = pageRoot()?.querySelector('[data-role="lt-message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  async function ensureTemplateDefinitions() {
    if (!window.milestonesApi?.create) {
      throw new Error('Milestone setup service is unavailable. Refresh the application and retry.');
    }
    const definitions = state.data.milestoneDefinitions;
    const byName = new Map(definitions.map(definition => [String(definition.name).toLowerCase(), definition]));
    for (const [index, item] of standardLeadTimeTemplate.entries()) {
      const key = item.name.toLowerCase();
      if (byName.has(key)) continue;
      const saved = await window.milestonesApi.create({
        name: item.name,
        category: item.category,
        linked_style_date: 'None',
        responsible_department_id: null,
        department_name: '',
        description: `Standard ${item.category === 'PPM Readiness' ? 'pre-production' : 'shipment'} milestone seeded from the T&A lead-time template.`,
        required_by_default: true,
        assigned_person_only: false,
        date_calculation_reference: item.reference,
        default_offset_days: item.offset,
        default_direction: item.direction,
        default_for_new_card: false,
        display_order: index + 1
      });
      definitions.push(saved);
      byName.set(key, saved);
    }
    return byName;
  }

  function buildTemplateRules(byName) {
    return standardLeadTimeTemplate.map((item, index) => {
      const definition = byName.get(item.name.toLowerCase());
      if (!definition) return null;
      return {
        milestone_definition_id: definition.id,
        name: definition.name,
        offset_days: item.offset,
        direction: item.direction,
        reference_date: item.reference,
        is_required: true,
        display_order: index
      };
    }).filter(Boolean);
  }

  function renderLeadTimeRules() {
    const tbody = pageRoot()?.querySelector('[data-role="lt-rules"]');
    const draft = state.leadTime;
    if (!tbody || !draft) return;
    tbody.innerHTML = draft.rules.length ? draft.rules.map((rule, index) => `<tr data-lt-index="${index}">
      <td><strong>${escapeHtml(rule.name)}</strong></td>
      <td><input type="number" min="0" max="120" data-lt-field="offset_days" value="${escapeHtml(rule.offset_days)}" aria-label="Days offset for ${escapeHtml(rule.name)}"></td>
      <td><select data-lt-field="direction" aria-label="Timing for ${escapeHtml(rule.name)}">
        <option value="before"${rule.direction === 'before' ? ' selected' : ''}>Before</option>
        <option value="after"${rule.direction === 'after' ? ' selected' : ''}>After</option>
      </select></td>
      <td><select data-lt-field="reference_date" aria-label="Reference date for ${escapeHtml(rule.name)}">
        <option value="PCD Date"${rule.reference_date === 'PCD Date' ? ' selected' : ''}>PCD</option>
        <option value="FOB Date"${rule.reference_date === 'FOB Date' ? ' selected' : ''}>FOB</option>
      </select></td>
      <td><input type="checkbox" data-lt-field="is_required"${rule.is_required ? ' checked' : ''} aria-label="Required for ${escapeHtml(rule.name)}"></td>
    </tr>`).join('') : '<tr><td colspan="5" class="ta-lt-empty">No milestones yet — apply the standard template.</td></tr>';
  }

  async function openLeadTimeModal(styleId) {
    const style = state.styles.find(item => item.id === styleId);
    if (!style) return;
    const order = style.order;
    const styleType = styleTypeFor(order);
    if (!order.customer_id || !styleType) {
      showMessage('This style is missing a buyer or garment type, so a lead-time card cannot be created.', true);
      return;
    }
    if (!window.milestonesApi?.saveCard) {
      showMessage('Milestone setup service is unavailable. Refresh the application and retry.', true);
      return;
    }
    const root = pageRoot();
    root.querySelector('[data-modal="lead-time"]').hidden = false;
    leadTimeMessage('Preparing the standard lead-time template…', false);
    try {
      const byName = await ensureTemplateDefinitions();
      const card = cardFor(order);
      state.leadTime = {
        styleId: style.id,
        cardId: card?.id || null,
        rules: buildTemplateRules(byName)
      };
      root.querySelector('[data-role="lt-context"]').textContent =
        `Style #${style.styleNo} · ${style.buyer}${style.season ? ` · ${style.season}` : ''} · ${styleType.name || styleType.code || 'Garment type'}`;
      root.querySelector('[data-role="lt-template-label"]').textContent =
        `Standard template: ${style.buyer} / ${style.season || 'All seasons'}`;
      const form = root.querySelector('[data-form="lead-time"]');
      form.elements.pre_prod_days.value = 30;
      form.elements.production_days.value = 45;
      form.elements.finishing_dispatch_days.value = 15;
      renderLeadTimeRules();
      leadTimeMessage('', false);
    } catch (error) {
      leadTimeMessage(error instanceof Error ? error.message : 'Could not prepare the lead-time template.', true);
    }
  }

  async function applyLeadTimeTemplate() {
    if (!state.leadTime) return;
    leadTimeMessage('Applying the standard template…', false);
    try {
      const byName = await ensureTemplateDefinitions();
      state.leadTime.rules = buildTemplateRules(byName);
      renderLeadTimeRules();
      leadTimeMessage('', false);
    } catch (error) {
      leadTimeMessage(error instanceof Error ? error.message : 'Could not apply the standard template.', true);
    }
  }

  function closeLeadTimeModal() {
    state.leadTime = null;
    const modal = pageRoot()?.querySelector('[data-modal="lead-time"]');
    if (modal) modal.hidden = true;
  }

  async function saveLeadTimeForm(event) {
    event.preventDefault();
    const draft = state.leadTime;
    if (!draft) return;
    const style = state.styles.find(item => item.id === draft.styleId);
    const form = event.target;
    const button = form.querySelector('[data-role="save-lead-time"]');
    if (!style || !window.milestonesApi?.saveCard) {
      leadTimeMessage('Milestone setup service is unavailable. Refresh the application and retry.', true);
      return;
    }
    const order = style.order;
    const styleType = styleTypeFor(order);
    const rules = [...form.querySelectorAll('tr[data-lt-index]')].map(row => {
      const base = draft.rules[Number(row.dataset.ltIndex)] || {};
      return {
        milestone_definition_id: base.milestone_definition_id,
        offset_days: Number(row.querySelector('[data-lt-field="offset_days"]')?.value),
        direction: row.querySelector('[data-lt-field="direction"]')?.value || 'before',
        reference_date: row.querySelector('[data-lt-field="reference_date"]')?.value || 'PCD Date',
        is_required: Boolean(row.querySelector('[data-lt-field="is_required"]')?.checked),
        display_order: Number(row.dataset.ltIndex)
      };
    }).filter(rule => rule.milestone_definition_id);
    if (rules.some(rule => !Number.isInteger(rule.offset_days) || rule.offset_days < 0 || rule.offset_days > 120)) {
      leadTimeMessage('Days offset must be a whole number between 0 and 120 for every milestone.', true);
      return;
    }
    button.disabled = true;
    try {
      await window.milestonesApi.saveCard({
        id: draft.cardId,
        customer_id: order.customer_id,
        department_id: buyerDepartmentId(order) || order.department_id || null,
        style_type_id: styleType.id,
        pre_prod_days: Number(form.elements.pre_prod_days.value),
        production_days: Number(form.elements.production_days.value),
        finishing_dispatch_days: Number(form.elements.finishing_dispatch_days.value),
        status: 'active',
        milestones: rules
      });
      closeLeadTimeModal();
      await reloadData();
      showMessage(`Buyer lead-time card saved for ${style.buyer} — ${rules.length} milestones applied.`, false);
    } catch (error) {
      leadTimeMessage(error instanceof Error ? error.message : 'Could not save the buyer lead-time card.', true);
    } finally {
      button.disabled = false;
    }
  }

  function bltMessage(message, isError) {
    const element = pageRoot()?.querySelector('[data-role="blt-message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function bltRuleRowHtml(rule, index) {
    return `<tr data-blt-rule-index="${index}" data-blt-definition="${escapeHtml(rule.milestone_definition_id)}">
      <td><strong>${escapeHtml(rule.name)}</strong></td>
      <td><input type="number" min="0" max="120" data-blt-field="offset_days" value="${escapeHtml(rule.offset_days)}" aria-label="Days offset for ${escapeHtml(rule.name)}"></td>
      <td><select data-blt-field="direction" aria-label="Timing for ${escapeHtml(rule.name)}">
        <option value="before"${rule.direction === 'before' ? ' selected' : ''}>Before</option>
        <option value="after"${rule.direction === 'after' ? ' selected' : ''}>After</option>
      </select></td>
      <td><select data-blt-field="reference_date" aria-label="Reference date for ${escapeHtml(rule.name)}">
        <option value="PCD Date"${rule.reference_date === 'PCD Date' ? ' selected' : ''}>PCD</option>
        <option value="FOB Date"${rule.reference_date === 'FOB Date' ? ' selected' : ''}>FOB</option>
      </select></td>
      <td><input type="checkbox" data-blt-field="is_required"${rule.is_required ? ' checked' : ''} aria-label="Required for ${escapeHtml(rule.name)}"></td>
    </tr>`;
  }

  function bltCardHtml(card) {
    const rules = [...(card.milestones || [])].sort((left, right) => left.display_order - right.display_order);
    return `<div class="ta-blt-card" data-blt-card="${escapeHtml(card.id)}">
      <div class="ta-blt-card-head">
        <div><strong>${escapeHtml(card.styleTypeName || 'Garment type')}</strong><span>${escapeHtml(card.departmentName || 'All Departments')} · ${escapeHtml(card.buyerName || '')}</span></div>
        <span class="ta-blt-badge${card.status === 'active' ? '' : ' is-inactive'}">${escapeHtml(card.status || 'active')}</span>
      </div>
      <div class="ta-drawer-date-grid">
        <label>Pre-Production Days<input type="number" min="1" max="365" data-blt-field="pre_prod_days" value="${escapeHtml(card.pre_prod_days)}"></label>
        <label>Production Days<input type="number" min="1" max="365" data-blt-field="production_days" value="${escapeHtml(card.production_days)}"></label>
        <label>Dispatch Days<input type="number" min="1" max="365" data-blt-field="finishing_dispatch_days" value="${escapeHtml(card.finishing_dispatch_days)}"></label>
      </div>
      <div class="ta-lt-rules-wrap">
        <table class="ta-lt-rules">
          <thead><tr><th>Milestone</th><th>Days</th><th>Timing</th><th>Reference</th><th>Required</th></tr></thead>
          <tbody>${rules.length ? rules.map((rule, index) => bltRuleRowHtml(rule, index)).join('') : '<tr><td colspan="5" class="ta-lt-empty">No milestone rules on this card.</td></tr>'}</tbody>
        </table>
      </div>
      <div class="ta-blt-card-actions">
        <button type="button" class="ta-clear-button" data-action="apply-blt-template" data-card-id="${escapeHtml(card.id)}">Apply standard template</button>
        <button type="button" class="ta-save-button" data-action="save-blt-card" data-card-id="${escapeHtml(card.id)}">Save Card</button>
      </div>
    </div>`;
  }

  function renderBuyerLeadTimeCards() {
    const root = pageRoot();
    const holder = root?.querySelector('[data-role="blt-cards"]');
    if (!holder || !state.data) return;
    const buyerId = state.bltBuyerId || '';
    const cards = (state.data.cards || []).filter(card =>
      card.status === 'active' && (!buyerId || card.customer_id === buyerId)
    );
    if (!cards.length) {
      holder.innerHTML = '<div class="ta-lt-empty">No active buyer lead-time cards for this selection.</div>';
    } else {
      const groups = new Map();
      cards.forEach(card => {
        const key = card.customer_id || card.buyerName || 'unknown';
        if (!groups.has(key)) groups.set(key, { name: card.buyerName || 'Buyer', cards: [] });
        groups.get(key).cards.push(card);
      });
      holder.innerHTML = [...groups.values()].map(group =>
        `<div class="ta-blt-group"><h3>${escapeHtml(group.name)}</h3>${group.cards.map(bltCardHtml).join('')}</div>`
      ).join('');
    }
    const newCard = root.querySelector('[data-role="blt-new-card"]');
    if (newCard) {
      newCard.hidden = !buyerId;
      if (buyerId) populateNewCardSelects(buyerId);
    }
  }

  function populateNewCardSelects(buyerId) {
    const root = pageRoot();
    const styleSelect = root?.querySelector('[data-role="blt-new-style-type"]');
    const deptSelect = root?.querySelector('[data-role="blt-new-department"]');
    if (!styleSelect || !deptSelect) return;
    styleSelect.innerHTML = '<option value="">Select garment type</option>' + (state.data.styleTypes || [])
      .filter(item => String(item.status || '').toLowerCase() === 'active')
      .map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    deptSelect.innerHTML = '<option value="">All Departments</option>' + (state.data.buyerDepartments || [])
      .filter(item => item.customer_id === buyerId && item.is_active !== false)
      .map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
  }

  function openBuyerLeadTimeModal() {
    const root = pageRoot();
    if (!root || !state.data) return;
    const buyerSelect = root.querySelector('[data-role="blt-buyer"]');
    const filterBuyer = root.querySelector('[data-filter="buyer"]')?.value || '';
    buyerSelect.innerHTML = '<option value="">All Buyers</option>' + (state.data.buyers || [])
      .filter(item => item.is_active !== false)
      .map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    buyerSelect.value = filterBuyer && (state.data.buyers || []).some(item => item.id === filterBuyer) ? filterBuyer : '';
    state.bltBuyerId = buyerSelect.value;
    root.querySelector('[data-modal="buyer-lead-time"]').hidden = false;
    bltMessage('', false);
    renderBuyerLeadTimeCards();
  }

  function closeBuyerLeadTimeModal() {
    state.bltBuyerId = '';
    const modal = pageRoot()?.querySelector('[data-modal="buyer-lead-time"]');
    if (modal) modal.hidden = true;
  }

  function readBlzCardPayload(card, block) {
    const field = name => Number(block.querySelector(`[data-blt-field="${name}"]`)?.value);
    const milestones = [...block.querySelectorAll('tr[data-blt-rule-index]')].map(row => ({
      milestone_definition_id: row.dataset.bltDefinition,
      offset_days: Number(row.querySelector('[data-blt-field="offset_days"]')?.value),
      direction: row.querySelector('[data-blt-field="direction"]')?.value || 'before',
      reference_date: row.querySelector('[data-blt-field="reference_date"]')?.value || 'PCD Date',
      is_required: Boolean(row.querySelector('[data-blt-field="is_required"]')?.checked),
      display_order: Number(row.dataset.bltRuleIndex)
    })).filter(rule => rule.milestone_definition_id);
    return {
      id: card.id,
      customer_id: card.customer_id,
      department_id: card.department_id || null,
      style_type_id: card.style_type_id,
      pre_prod_days: field('pre_prod_days'),
      production_days: field('production_days'),
      finishing_dispatch_days: field('finishing_dispatch_days'),
      status: card.status || 'active',
      milestones
    };
  }

  async function saveBuyerLeadTimeCard(cardId, button) {
    const card = (state.data?.cards || []).find(item => item.id === cardId);
    const block = pageRoot()?.querySelector(`[data-blt-card="${cardId}"]`);
    if (!card || !block) return;
    const payload = readBlzCardPayload(card, block);
    if (payload.milestones.some(rule => !Number.isInteger(rule.offset_days) || rule.offset_days < 0 || rule.offset_days > 120)) {
      bltMessage('Days offset must be a whole number between 0 and 120 for every milestone.', true);
      return;
    }
    button.disabled = true;
    try {
      await window.milestonesApi.saveCard(payload);
      await reloadData();
      renderBuyerLeadTimeCards();
      bltMessage(`Buyer lead-time card saved for ${card.buyerName} — matching confirmed styles updated.`);
    } catch (error) {
      bltMessage(error instanceof Error ? error.message : 'Could not save the buyer lead-time card.', true);
    } finally {
      button.disabled = false;
    }
  }

  async function applyBuyerLeadTimeTemplate(cardId, button) {
    const block = pageRoot()?.querySelector(`[data-blt-card="${cardId}"] tbody`);
    if (!block) return;
    button.disabled = true;
    try {
      const byName = await ensureTemplateDefinitions();
      const rules = buildTemplateRules(byName);
      block.innerHTML = rules.length
        ? rules.map((rule, index) => bltRuleRowHtml({ ...rule, name: rule.name }, index)).join('')
        : '<tr><td colspan="5" class="ta-lt-empty">Template produced no milestones.</td></tr>';
      bltMessage('Standard template applied — review offsets, then Save Card.', false);
    } catch (error) {
      bltMessage(error instanceof Error ? error.message : 'Could not apply the standard template.', true);
    } finally {
      button.disabled = false;
    }
  }

  async function createBuyerLeadTimeFromTemplate(button) {
    const buyerId = state.bltBuyerId;
    const root = pageRoot();
    const styleTypeId = root?.querySelector('[data-role="blt-new-style-type"]')?.value || '';
    const departmentId = root?.querySelector('[data-role="blt-new-department"]')?.value || null;
    if (!buyerId || !styleTypeId) {
      bltMessage('Select a buyer and a garment type before creating a card.', true);
      return;
    }
    const exists = (state.data?.cards || []).some(card =>
      card.status === 'active'
      && card.customer_id === buyerId
      && card.style_type_id === styleTypeId
      && (card.department_id || null) === departmentId
    );
    if (exists) {
      bltMessage('An active card already exists for this buyer, garment type and department.', true);
      return;
    }
    button.disabled = true;
    try {
      const byName = await ensureTemplateDefinitions();
      const rules = buildTemplateRules(byName);
      await window.milestonesApi.saveCard({
        id: null,
        customer_id: buyerId,
        department_id: departmentId,
        style_type_id: styleTypeId,
        pre_prod_days: 30,
        production_days: 45,
        finishing_dispatch_days: 15,
        status: 'active',
        milestones: rules
      });
      await reloadData();
      renderBuyerLeadTimeCards();
      bltMessage('Buyer lead-time card created from the standard template — matching styles updated.');
    } catch (error) {
      bltMessage(error instanceof Error ? error.message : 'Could not create the buyer lead-time card.', true);
    } finally {
      button.disabled = false;
    }
  }

  function bindEvents() {
    const root = pageRoot();
    if (!root || state.initialized) return;
    state.initialized = true;
    root.addEventListener('input', event => {
      if (event.target.matches('[data-filter], [data-form="milestone"] textarea')) {
        state.page = 1;
        render();
      }
      if (event.target.matches('[data-form="milestone"] input, [data-form="milestone"] select')) {
        updateVariancePreview();
      }
    });
    root.addEventListener('change', event => {
      const target = event.target;
      if (target.matches('[data-filter="page-size"]')) {
        state.pageSize = Number(target.value);
        state.page = 1;
        render();
      } else if (target.matches('[data-filter="status"]')) {
        state.status = target.value;
        state.page = 1;
        render();
      } else if (target.matches('[data-role="blt-buyer"]')) {
        state.bltBuyerId = target.value;
        renderBuyerLeadTimeCards();
      } else if (target.matches('[data-filter]')) {
        state.page = 1;
        render();
      }
      if (target.matches('[name="voice_language"]')) {
        state.voiceLanguageToInstall = null;
      }
      if (target.matches('[data-form="milestone"] input, [data-form="milestone"] select')) {
        updateVariancePreview();
      }
    });
    root.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest('[data-action]') : null;
      if (!target || !root.contains(target)) return;
      const action = target.dataset.action;
      if (action === 'set-view') {
        setView(target.dataset.view);
      } else if (action === 'set-status') {
        state.status = target.dataset.status;
        root.querySelector('[data-filter="status"]').value = state.status;
        state.page = 1;
        render();
      } else if (action === 'edit-task') {
        void openDrawer(target.dataset.taskId);
      } else if (action === 'choose-status') {
        setDrawerStatus(target.dataset.status);
      } else if (action === 'speak-remarks') {
        startVoiceRemarks(target);
      } else if (action === 'mark-done') {
        void markDone(target.dataset.taskId, target);
      } else if (action === 'previous-page') {
        state.page = Math.max(1, state.page - 1);
        render();
      } else if (action === 'next-page') {
        state.page += 1;
        render();
      } else if (action === 'export-excel') {
        exportTATrackerExcel();
      } else if (action === 'export-pdf') {
        exportTATrackerPdf();
      } else if (action === 'clear-filters') {
        clearFilters();
      } else if (action === 'open-style') {
        const style = state.styles.find(item => item.id === target.dataset.styleId);
        if (!style) return;
        state.returnView = state.view;
        state.detailOpen = true;
        render();
        root.querySelector('[data-role="detail-view"]').hidden = false;
        root.querySelector('[data-role="selected-style"]').textContent = style.styleNo;
        void window.TATracking.loadForStyleOrder(style.id, root.querySelector('[data-role="style-detail-mount"]'));
      } else if (action === 'configure-lead-time') {
        void openLeadTimeModal(target.dataset.styleId);
      } else if (action === 'apply-lt-template') {
        void applyLeadTimeTemplate();
      } else if (action === 'close-lt-modal') {
        closeLeadTimeModal();
      } else if (action === 'open-buyer-lead-time') {
        openBuyerLeadTimeModal();
      } else if (action === 'close-blt-modal') {
        closeBuyerLeadTimeModal();
      } else if (action === 'save-blt-card') {
        void saveBuyerLeadTimeCard(target.dataset.cardId, target);
      } else if (action === 'apply-blt-template') {
        void applyBuyerLeadTimeTemplate(target.dataset.cardId, target);
      } else if (action === 'create-blt-template') {
        void createBuyerLeadTimeFromTemplate(target);
      } else if (action === 'back-to-list') {
        state.detailOpen = false;
        root.querySelector('[data-role="detail-view"]').hidden = true;
        setView(state.returnView);
      } else if (action === 'close-modal') {
        closeDrawer();
      }
    });
    root.querySelector('[data-form="milestone"]').addEventListener('submit', event => {
      void saveDrawer(event);
    });
    root.querySelector('[data-form="lead-time"]')?.addEventListener('submit', event => {
      void saveLeadTimeForm(event);
    });
    root.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (!root.querySelector('[data-modal="milestone"]').hidden) closeDrawer();
      if (!root.querySelector('[data-modal="lead-time"]').hidden) closeLeadTimeModal();
      if (!root.querySelector('[data-modal="buyer-lead-time"]').hidden) closeBuyerLeadTimeModal();
    });
  }

  async function load() {
    const root = pageRoot();
    if (!root || state.loading) return;
    bindEvents();
    state.loading = true;
    showMessage('Loading confirmed styles and buyer-specific milestones…', false);
    try {
      if (!window.taTrackingData || typeof window.taTrackingData.loadWorkbench !== 'function') {
        throw new Error('T&A data service is unavailable. Refresh the application and try again.');
      }
      if (!window.TATracking || typeof window.TATracking.loadForStyleOrder !== 'function') {
        throw new Error('Style milestone tracker is unavailable. Refresh the application and try again.');
      }
      const data = await window.taTrackingData.loadWorkbench();
      buildData(data);
      render();
      showWorkbenchNotice();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Could not load the T&A workbench.', true);
    } finally {
      state.loading = false;
    }
  }

  window.TATrackingPage = { load };
})();
