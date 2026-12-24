(function() {
  const state = {
    initialized: false,
    departments: [],
    editingId: null
  };

  function page() {
    return document.getElementById('department-master-container');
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

  function showMessage(message, isError) {
    const element = page()?.querySelector('[data-role="message"]');
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle('is-error', Boolean(isError));
  }

  function notify(message, type) {
    showMessage(message, type === 'error');
    if (typeof window.showToast === 'function') window.showToast(message, type || 'info');
  }

  function visibleDepartments() {
    const root = page();
    const search = (root.querySelector('[data-filter="search"]')?.value || '').trim().toLowerCase();
    const status = root.querySelector('[data-filter="status"]')?.value || '';
    return state.departments.filter(department => {
      const isActive = department.is_active !== false;
      if (status === 'active' && !isActive) return false;
      if (status === 'inactive' && isActive) return false;
      return !search || `${department.name || ''} ${department.code || ''} ${department.description || ''}`
        .toLowerCase().includes(search);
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

  function render() {
    const body = page().querySelector('[data-role="rows"]');
    const departments = visibleDepartments();
    if (!departments.length) {
      body.innerHTML = '<tr><td class="department-master-empty" colspan="6">No departments match. Add a company department to get started.</td></tr>';
      return;
    }
    body.innerHTML = departments.map(department => {
      const active = department.is_active !== false;
      return `<tr>
        <td><strong>${escapeHtml(department.name)}</strong></td>
        <td><span class="department-master-code">${escapeHtml(department.code)}</span></td>
        <td>${escapeHtml(department.description || '—')}</td>
        <td><span class="department-master-status${active ? '' : ' is-inactive'}">${active ? 'Active' : 'Inactive'}</span></td>
        <td>${escapeHtml(formatDate(department.created_at))}</td>
        <td><div class="department-master-actions">
          <button type="button" data-action="edit" data-id="${escapeHtml(department.id)}">Edit</button>
          <button type="button" data-action="toggle" data-id="${escapeHtml(department.id)}">${active ? 'Deactivate' : 'Activate'}</button>
        </div></td>
      </tr>`;
    }).join('');
  }

  async function load() {
    showMessage('Loading company departments…', false);
    state.departments = await window.departmentMasterData.list();
    render();
    showMessage('', false);
  }

  function closeForm() {
    page().querySelector('[data-role="modal"]').hidden = true;
    page().querySelector('[data-form="department"]').reset();
    state.editingId = null;
  }

  function openForm(department) {
    const root = page();
    const form = root.querySelector('[data-form="department"]');
    state.editingId = department?.id || null;
    root.querySelector('[data-role="form-title"]').textContent = department ? 'Edit Department' : 'Add Department';
    form.elements.name.value = department?.name || '';
    form.elements.code.value = department?.code || '';
    form.elements.description.value = department?.description || '';
    form.elements.is_active.value = String(department?.is_active !== false);
    root.querySelector('[data-role="modal"]').hidden = false;
    form.elements.name.focus();
  }

  function validateUnique(values) {
    const duplicate = state.departments.find(department =>
      department.id !== state.editingId
      && (String(department.name || '').trim().toLowerCase() === values.name.toLowerCase()
        || String(department.code || '').trim().toLowerCase() === values.code.toLowerCase())
    );
    if (duplicate) throw new Error('A department with this name or code already exists in your company.');
  }

  async function save(event) {
    event.preventDefault();
    const root = page();
    const form = event.currentTarget;
    const button = root.querySelector('[data-role="save"]');
    const values = {
      name: form.elements.name.value,
      code: form.elements.code.value,
      description: form.elements.description.value,
      is_active: form.elements.is_active.value === 'true'
    };
    button.disabled = true;
    try {
      validateUnique({
        name: String(values.name || '').trim().toLowerCase(),
        code: String(values.code || '').trim().toLowerCase()
      });
      if (state.editingId) {
        await window.departmentMasterData.update(state.editingId, values);
      } else {
        await window.departmentMasterData.create(values);
      }
      closeForm();
      await load();
      notify('Department saved for your company.', 'success');
      window.dispatchEvent(new CustomEvent('department-master-changed', {
        detail: { action: state.editingId ? 'update' : 'create' }
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Department could not be saved.', 'error');
    } finally {
      button.disabled = false;
    }
  }

  async function toggleActive(department) {
    try {
      await window.departmentMasterData.update(department.id, {
        name: department.name,
        code: department.code,
        description: department.description,
        is_active: department.is_active === false
      });
      await load();
      notify(department.is_active === false ? 'Department activated.' : 'Department deactivated.', 'success');
      window.dispatchEvent(new CustomEvent('department-master-changed', {
        detail: { action: 'toggle-status', departmentId: department.id }
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Department status could not be changed.', 'error');
    }
  }

  function goBack() {
    if (typeof window.showSection === 'function') {
      void window.showSection('masters-section');
      return;
    }
    const masters = document.getElementById('masters-section');
    if (!masters) {
      notify('Masters screen is unavailable. Refresh the application and retry.', 'error');
      return;
    }
    document.querySelectorAll('.content-section').forEach(section => { section.style.display = 'none'; });
    masters.style.display = 'block';
  }

  function bindEvents() {
    const root = page();
    root.addEventListener('input', event => {
      if (event.target.matches('[data-filter="search"]')) render();
      if (event.target.matches('[name="code"]')) event.target.value = event.target.value.toUpperCase();
    });
    root.addEventListener('change', event => {
      if (event.target.matches('[data-filter="status"]')) render();
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('[data-action]');
      if (!button || !root.contains(button)) return;
      if (button.dataset.action === 'back') goBack();
      if (button.dataset.action === 'add') openForm(null);
      if (button.dataset.action === 'close') closeForm();
      if (button.dataset.action === 'edit') {
        const department = state.departments.find(item => item.id === button.dataset.id);
        if (department) openForm(department);
      }
      if (button.dataset.action === 'toggle') {
        const department = state.departments.find(item => item.id === button.dataset.id);
        if (department) void toggleActive(department);
      }
    });
    root.querySelector('[data-form="department"]').addEventListener('submit', save);
  }

  async function open() {
    const root = page();
    if (!root) {
      window.showAppNotification?.('Department screen container is unavailable. Refresh the application.', 'error');
      return;
    }
    document.querySelectorAll('.content-section').forEach(section => { section.style.display = 'none'; });
    root.style.display = 'block';
    try {
      if (!state.initialized) {
        const response = await fetch('screens/department-master.html', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`Department screen could not be loaded (HTTP ${response.status}).`);
        root.innerHTML = await response.text();
        bindEvents();
        state.initialized = true;
      }
      await load();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : 'Department screen could not be loaded.', true);
      if (!root.querySelector('[data-role="message"]')) {
        root.textContent = error instanceof Error ? error.message : 'Department screen could not be loaded.';
      }
    }
  }

  window.departmentMasterModule = { open };
})();
