
let customerRecords = [];
let selectedCustomerTab = 'active';
let customerLoadRequest = 0;

function escapeCustomerHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function customerStatus(customer) {
  const statusValue = String(customer.status || customer.account_status || '').trim().toLowerCase();
  const typeValue = String(customer.customer_type || '').trim().toLowerCase();
  if (statusValue === 'blacklisted' || typeValue === 'blacklisted') return 'blacklisted';
  if (statusValue === 'potential' || typeValue === 'potential') return 'potential';
  if (customer.is_active === false || statusValue === 'deactivated') return 'deactivated';
  return 'active';
}

function customerCategories(customer) {
  const values = Array.isArray(customer.categories)
    ? customer.categories
    : String(customer.industry || '').split(',');
  return values.map(value => String(value || '').trim()).filter(Boolean);
}

function customerRegionValue(customer) {
  return String(customer.region || customer.region_name || '').trim();
}

function updateCustomerTable(customers) {
  customerRecords = Array.isArray(customers) ? customers : [];
  renderCustomerDirectory();
}

function renderCustomerDirectory() {
  const section = document.getElementById('customers-section');
  if (!section) return;

  const counts = { active: 0, potential: 0, deactivated: 0, blacklisted: 0 };
  customerRecords.forEach(customer => { counts[customerStatus(customer)] += 1; });
  Object.entries(counts).forEach(([status, count]) => {
    const countElement = section.querySelector(`[data-customer-count="${status}"]`);
    if (countElement) countElement.textContent = String(count);
  });

  const distinctCountries = new Set(customerRecords.map(customer => String(customer.country || '').trim()).filter(Boolean));
  const kpis = {
    active: counts.active,
    total: customerRecords.length,
    potential: counts.potential,
    countries: distinctCountries.size
  };
  Object.entries(kpis).forEach(([key, value]) => {
    const element = section.querySelector(`[data-customer-kpi="${key}"]`);
    if (element) element.textContent = new Intl.NumberFormat('en-IN').format(value);
  });

  const search = section.querySelector('[data-customer-search]')?.value.trim().toLowerCase() || '';
  const region = section.querySelector('[data-customer-region]')?.value || '';
  const country = section.querySelector('[data-customer-country]')?.value || '';
  const visibleCustomers = customerRecords.filter(customer => {
    if (customerStatus(customer) !== selectedCustomerTab) return false;
    if (region && customerRegionValue(customer) !== region) return false;
    if (country && String(customer.country || '') !== country) return false;
    if (!search) return true;
    return [
      customer.name,
      customer.code,
      customer.city,
      customer.country,
      customer.customer_type,
      customer.industry,
      customer.payment_terms
    ].some(value => String(value || '').toLowerCase().includes(search));
  });

  section.querySelectorAll('.customer-tab-btn').forEach(button => {
    const isSelected = button.dataset.tab === selectedCustomerTab;
    button.classList.toggle('active', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
  });
  const summary = section.querySelector('[data-customer-summary]');
  if (summary) {
    summary.innerHTML = `Showing <strong>${visibleCustomers.length}</strong> ${escapeCustomerHtml(selectedCustomerTab)} customer(s)`;
  }

  const tbody = section.querySelector('[data-customer-rows]');
  const mobileWrap = section.querySelector('[data-customer-mobile-cards]');
  const mobileEmpty = customerRecords.length
    ? 'No customers match these filters.'
    : 'No customer records are available for this company.';
  if (!visibleCustomers.length) {
    const emptyRow = `<tr><td class="customers-empty" colspan="8">${mobileEmpty}</td></tr>`;
    if (tbody) tbody.innerHTML = emptyRow;
    if (mobileWrap) mobileWrap.innerHTML = `<div class="customers-mobile-empty">${mobileEmpty}</div>`;
    return;
  }

  tbody.innerHTML = visibleCustomers.map(customer => {
    const categories = customerCategories(customer);
    const categoryTags = categories.length
      ? `${categories.slice(0, 2).map(category => `<span class="customers-category">${escapeCustomerHtml(category)}</span>`).join('')}${categories.length > 2 ? `<span class="customers-category">+${categories.length - 2}</span>` : ''}`
      : '<span>—</span>';
    const initials = String(customer.name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
    const terms = [customer.payment_terms, customer.lead_time].filter(Boolean).map(escapeCustomerHtml);
    return `<tr data-customer-row data-customer-id="${escapeCustomerHtml(customer.id)}">
      <td><span class="customers-code">${escapeCustomerHtml(customer.code || '—')}</span></td>
      <td>
        <div class="customers-name-cell">
          <span class="customers-avatar" aria-hidden="true">${escapeCustomerHtml(initials)}</span>
          <span class="customers-name-copy">
            <strong>${escapeCustomerHtml(customer.name || 'Unnamed customer')}</strong>
            <small>${escapeCustomerHtml(customer.business_type || customer.market_segment || customer.email || '')}</small>
          </span>
        </div>
      </td>
      <td>${escapeCustomerHtml(customer.city || '—')}</td>
      <td><span class="customers-type-badge">${escapeCustomerHtml(customer.customer_type || '—')}</span></td>
      <td>${escapeCustomerHtml(customer.country || '—')}</td>
      <td>${categoryTags}</td>
      <td>${terms.length ? terms.join(' · ') : '—'}</td>
      <td class="customers-action-cell">
        <button type="button" class="customers-action-button" onclick="openEditCustomerModal(this)" aria-label="Edit ${escapeCustomerHtml(customer.name || 'customer')}">
          <i class="fas fa-pen" aria-hidden="true"></i>
        </button>
        <button type="button" class="customers-action-button" onclick="openCustomerProfileFromRow(this)" aria-label="View ${escapeCustomerHtml(customer.name || 'customer')} profile">
          <i class="fas fa-eye" aria-hidden="true"></i>
        </button>
      </td>
    </tr>`;
  }).join('');

  if (mobileWrap) {
    mobileWrap.innerHTML = visibleCustomers.map(customer => {
      const categories = customerCategories(customer);
      const categoryTags = categories.length
        ? `${categories.slice(0, 2).map(category => `<span class="customers-category">${escapeCustomerHtml(category)}</span>`).join('')}${categories.length > 2 ? `<span class="customers-category">+${categories.length - 2}</span>` : ''}`
        : '';
      const initials = String(customer.name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
      const terms = [customer.payment_terms, customer.lead_time].filter(Boolean).map(escapeCustomerHtml);
      const location = [customer.city, customer.country].filter(Boolean).map(escapeCustomerHtml).join(', ') || '—';
      return `<div class="customers-mobile-card" data-customer-row data-customer-id="${escapeCustomerHtml(customer.id)}">
        <div class="customers-mobile-card-top">
          <div class="customers-mobile-card-id">
            <span class="customers-avatar" aria-hidden="true">${escapeCustomerHtml(initials)}</span>
            <div style="min-width:0">
              <div class="customers-mobile-card-name">${escapeCustomerHtml(customer.name || 'Unnamed customer')}</div>
              <div class="customers-mobile-card-email">${escapeCustomerHtml(customer.code || '—')} · ${escapeCustomerHtml(customer.email || customer.business_type || customer.market_segment || '')}</div>
            </div>
          </div>
          <div class="customers-mobile-card-actions">
            <button type="button" class="customers-action-button" onclick="openEditCustomerModal(this)" aria-label="Edit ${escapeCustomerHtml(customer.name || 'customer')}">
              <i class="fas fa-pen" aria-hidden="true"></i>
            </button>
            <button type="button" class="customers-action-button" onclick="openCustomerProfileFromRow(this)" aria-label="View ${escapeCustomerHtml(customer.name || 'customer')} profile">
              <i class="fas fa-eye" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <div class="customers-mobile-card-meta">
          <span>${location}</span>
          <span class="customers-type-badge">${escapeCustomerHtml(customer.customer_type || '—')}</span>
        </div>
        ${categoryTags ? `<div style="margin-top:8px">${categoryTags}</div>` : ''}
        ${terms.length ? `<div class="customers-mobile-card-terms" style="margin-top:8px"><span style="color:#94a3b8">Terms:</span> ${terms.join(' · ')}</div>` : ''}
      </div>`;
    }).join('');
  }
}

function populateCustomerDirectoryFilters() {
  const section = document.getElementById('customers-section');
  if (!section) return;
  const populate = (selector, values, placeholder) => {
    const select = section.querySelector(selector);
    if (!select) return;
    const selectedValue = select.value;
    select.innerHTML = `<option value="">${placeholder}</option>${values.map(value =>
      `<option value="${escapeCustomerHtml(value)}">${escapeCustomerHtml(value)}</option>`
    ).join('')}`;
    if (values.includes(selectedValue)) select.value = selectedValue;
  };
  populate('[data-customer-region]', [...new Set(customerRecords.map(customerRegionValue).filter(Boolean))].sort(), 'All Regions');
  populate('[data-customer-country]', [...new Set(customerRecords.map(customer => String(customer.country || '').trim()).filter(Boolean))].sort(), 'All Countries');
}

function switchCustomerTab(tabName) {
  if (!['active', 'potential', 'deactivated', 'blacklisted'].includes(tabName)) return;
  selectedCustomerTab = tabName;
  renderCustomerDirectory();
  if (!customerRecords.length) loadCustomersFromSupabase(tabName);
}

async function loadCustomersFromSupabase(tabName = selectedCustomerTab) {
  const section = document.getElementById('customers-section');
  const tbody = section?.querySelector('[data-customer-rows]');
  const stateElement = section?.querySelector('[data-customer-state]');
  const requestId = ++customerLoadRequest;
  customerRecords = [];
  renderCustomerDirectory();
  if (tbody) tbody.innerHTML = '<tr><td class="customers-empty" colspan="8">Loading customer records…</td></tr>';
  const summary = section?.querySelector('[data-customer-summary]');
  if (summary) summary.textContent = 'Loading customer records…';
  if (stateElement) {
    stateElement.hidden = true;
    stateElement.textContent = '';
  }
  if (!window.customersData?.list) {
    const message = 'Customer data service is unavailable. Refresh the application and retry.';
    if (stateElement) {
      stateElement.textContent = message;
      stateElement.hidden = false;
    }
    window.showAppNotification?.(message, 'error');
    return;
  }
  try {
    const customers = await window.customersData.list();
    if (requestId !== customerLoadRequest) return;
    selectedCustomerTab = tabName;
    populateCustomerDirectoryFilters();
    updateCustomerTable(customers);
  } catch (error) {
    if (requestId !== customerLoadRequest) return;
    const message = error instanceof Error ? error.message : 'Customers could not be loaded.';
    if (stateElement) {
      stateElement.textContent = message;
      stateElement.hidden = false;
    }
    if (tbody) tbody.innerHTML = `<tr><td class="customers-empty" colspan="8">Customer records could not be loaded.</td></tr>`;
    window.showAppNotification?.(message, 'error');
  }
}

function exportCustomersCsv() {
  if (typeof Blob === 'undefined' || !window.URL?.createObjectURL) {
    window.showAppNotification?.('CSV export is unavailable in this browser.', 'error');
    return;
  }
  const visibleRows = customerRecords.filter(customer => {
    const section = document.getElementById('customers-section');
    const region = section?.querySelector('[data-customer-region]')?.value || '';
    const country = section?.querySelector('[data-customer-country]')?.value || '';
    const search = section?.querySelector('[data-customer-search]')?.value.trim().toLowerCase() || '';
    if (customerStatus(customer) !== selectedCustomerTab) return false;
    if (region && customerRegionValue(customer) !== region) return false;
    if (country && String(customer.country || '') !== country) return false;
    return !search || [customer.name, customer.code, customer.city, customer.country, customer.customer_type, customer.industry, customer.payment_terms]
      .some(value => String(value || '').toLowerCase().includes(search));
  });
  const fields = ['code', 'name', 'city', 'customer_type', 'country', 'industry', 'currency', 'payment_terms', 'lead_time'];
  const quoteCsv = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [
    fields.map(quoteCsv).join(','),
    ...visibleRows.map(customer => fields.map(field => quoteCsv(customer[field])).join(','))
  ].join('\r\n');
  let url;
  try {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customers-${selectedCustomerTab}.csv`;
    link.click();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    window.showAppNotification?.(`Exported ${visibleRows.length} ${selectedCustomerTab} customer(s) to CSV.`, 'success');
  } catch (error) {
    if (url) window.URL.revokeObjectURL(url);
    window.showAppNotification?.(
      error instanceof Error ? `Customer CSV could not be exported: ${error.message}` : 'Customer CSV could not be exported.',
      'error'
    );
  }
}

document.addEventListener('DOMContentLoaded', function () {
  const customerSection = document.getElementById('customers-section');
  if (!customerSection) return;

  const observer = new MutationObserver(mutations => {
    if (mutations.some(mutation => mutation.target.style.display !== 'none')) {
      loadCustomersFromSupabase();
    }
  });
  observer.observe(customerSection, { attributes: true, attributeFilter: ['style'] });
  customerSection.addEventListener('input', event => {
    if (event.target.matches('[data-customer-search]')) renderCustomerDirectory();
  });
  customerSection.addEventListener('change', event => {
    if (event.target.matches('[data-customer-region], [data-customer-country]')) renderCustomerDirectory();
  });
  customerSection.addEventListener('click', event => {
    if (event.target.closest('[data-customer-export]')) exportCustomersCsv();
    const row = event.target.closest('tr[data-customer-row]');
    if (row && !event.target.closest('button')) {
      const customer = customerRecords.find(item => String(item.id) === row.dataset.customerId);
      if (customer) openCustomerProfile(customer.id, customer.name, customer.country);
    }
  });
  if (customerSection.style.display !== 'none') loadCustomersFromSupabase();
});

// Add Customer Modal Functions
function openAddCustomerModal() {
  document.getElementById('addCustomerModal').classList.add('active');
}

function closeAddCustomerModal() {
  document.getElementById('addCustomerModal').classList.remove('active');
  document.getElementById('addCustomerForm').reset();
}

function readCustomerFobBufferDays(inputId) {
  const input = document.getElementById(inputId);
  const days = input?.valueAsNumber;
  if (!Number.isInteger(days) || days < 0) {
    throw new Error('FOB Buffer must be a whole number greater than or equal to zero.');
  }
  return days;
}

async function createCustomer() {
  const form = document.getElementById('addCustomerForm');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  let fobBufferDays;
  try {
    fobBufferDays = readCustomerFobBufferDays('customerFobBufferDays');
  } catch (error) {
    window.showAppNotification?.(error.message, 'error');
    return;
  }
  const generatedCode = window.crypto?.randomUUID
    ? `CUST-${window.crypto.randomUUID()}`
    : `CUST-${Date.now()}`;
  const customerData = {
    code: document.getElementById('customerCode').value.trim() || generatedCode,
    name: document.getElementById('customerName').value.trim(),
    address: document.getElementById('customerAddress').value.trim(),
    city: document.getElementById('customerCity').value.trim(),
    state: document.getElementById('customerState').value.trim(),
    country: document.getElementById('customerCountry').value,
    gstin: document.getElementById('customerGSTIN').value.trim(),
    currency: document.getElementById('customerCurrency').value,
    fob_buffer_days: fobBufferDays,
    customer_type: document.getElementById('customerType').value,
    is_active: true
  };
  try {
    if (!window.customersData?.create) throw new Error('Customer data service is unavailable. Refresh and retry.');
    await window.customersData.create(customerData);
    closeAddCustomerModal();
    window.showAppNotification?.('Customer created successfully.', 'success');
    selectedCustomerTab = 'active';
    await loadCustomersFromSupabase('active');
  } catch (error) {
    window.showAppNotification?.(error instanceof Error ? error.message : 'Customer could not be created.', 'error');
  }
}

// Edit Customer Modal Functions
let editingCustomerCurrencyId = null;
async function openEditCustomerModal(button) {
  const row = button.closest('[data-customer-row]');
  editingCustomerCurrencyId = row?.dataset.customerId || null;
  if (!editingCustomerCurrencyId) {
    window.showAppNotification?.('Customer ID is missing from this row. Reload the customer list and try again.', 'error');
    return;
  }
  try {
    if (!window.customersData?.getById) throw new Error('Customer data service is unavailable. Refresh and retry.');
    const customer = await window.customersData.getById(editingCustomerCurrencyId);
    if (!customer) throw new Error('Customer no longer exists in this company.');
    document.getElementById('editCustomerName').value = customer.name || '';
    document.getElementById('editSupplierCode').value = customer.city || '';
    const countrySelect = document.getElementById('editCustomerModalCountry');
    const countryOption = Array.from(countrySelect.options).find(option =>
      option.value === customer.country || option.text === customer.country);
    if (countryOption) countrySelect.value = countryOption.value;
    const typeSelect = document.getElementById('editCustomerModalBusinessType');
    const typeOption = Array.from(typeSelect.options).find(option =>
      option.value === customer.customer_type || option.text === customer.customer_type);
    if (typeOption) typeSelect.value = typeOption.value;
    document.getElementById('editCustomerModalCurrency').value = customer.currency || 'USD';
    document.getElementById('editFOBBuffer').value = customer.fob_buffer_days ?? 7;
  } catch (error) {
    window.showAppNotification?.(error instanceof Error ? error.message : 'Customer details could not be loaded.', 'error');
    return;
  }
  
  // Show the modal
  document.getElementById('editCustomerModal').classList.add('active');
}

function closeEditCustomerModal() {
  document.getElementById('editCustomerModal').classList.remove('active');
  document.getElementById('editCustomerForm').reset();
  editingCustomerCurrencyId = null;
}

async function updateCustomer() {
  const form = document.getElementById('editCustomerForm');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  if (!editingCustomerCurrencyId) {
    window.showAppNotification?.('Select a customer before saving its currency.', 'error');
    return;
  }

  const currency = document.getElementById('editCustomerModalCurrency').value.trim().toUpperCase();
  let fobBufferDays;
  try {
    fobBufferDays = readCustomerFobBufferDays('editFOBBuffer');
  } catch (error) {
    window.showAppNotification?.(error.message, 'error');
    return;
  }
  try {
    if (!window.customersData?.update) throw new Error('Customer data service is unavailable. Refresh and retry.');
    await window.customersData.update(editingCustomerCurrencyId, {
      currency,
      fob_buffer_days: fobBufferDays
    });
    closeEditCustomerModal();
    window.showAppNotification?.('Customer profile updated successfully.', 'success');
    await loadCustomersFromSupabase(selectedCustomerTab);
    try {
      await window.refreshStyleOrderCustomerMaster?.();
    } catch (refreshError) {
      window.showAppNotification?.(`Currency was saved, but Style Orders could not refresh customer data: ${refreshError.message}`, 'error');
    }
  } catch (error) {
    window.showAppNotification?.(error instanceof Error ? error.message : 'Customer currency could not be saved.', 'error');
  }
}

// Customer Profile Functions
function openCustomerProfileFromRow(button) {
  const customerId = button.closest('[data-customer-row]')?.dataset.customerId;
  const customer = customerRecords.find(item => String(item.id) === String(customerId));
  if (!customer) {
    window.showAppNotification?.('Customer details are no longer available. Reload the list and try again.', 'error');
    return;
  }
  openCustomerProfile(customer.id, customer.name, customer.country);
}

async function openCustomerProfile(customerId, name, country) {
  // Set current customer ID for address operations
  setCurrentCustomerId(customerId);
  
  // Hide customers section and show profile section
  document.getElementById('customers-section').style.display = 'none';
  document.getElementById('customer-profile-section').style.display = 'block';
  
  // Update profile header
  document.getElementById('profileCustomerName').textContent = name;
  document.getElementById('profileCustomerInfo').textContent = `${customerId} • ${country}`;
  
  // Update view mode data
  document.getElementById('viewCustomerCode').textContent = customerId;
  document.getElementById('viewCountry').textContent = country;
  document.getElementById('viewCurrency').textContent = 'Loading...';
  
  // Reset to view mode
  document.getElementById('profile-view-mode').style.display = 'block';
  document.getElementById('profile-edit-mode').style.display = 'none';
  document.getElementById('editProfileBtn').innerHTML = '<i class="fas fa-edit"></i> Edit Customer';
  try {
    if (!window.customersData?.getById) throw new Error('Customer data service is unavailable. Refresh and retry.');
    const data = await window.customersData.getById(customerId);
    if (!data) throw new Error('Customer no longer exists in this company.');
    if (currentCustomerId !== customerId) return;
    document.getElementById('viewCustomerCode').textContent = data.code || customerId;
    document.getElementById('viewCurrency').textContent = data.currency || '—';
    const viewFobBuffer = document.getElementById('viewFOBBuffer');
    if (viewFobBuffer) {
      viewFobBuffer.textContent = `${data.fob_buffer_days ?? 7} days`;
      viewFobBuffer.dataset.days = String(data.fob_buffer_days ?? 7);
    }
    document.getElementById('profileCustomerInfo').textContent = `${data.code || customerId} • ${country}`;
  } catch (error) {
    document.getElementById('viewCurrency').textContent = 'Unavailable';
    window.showAppNotification?.(error instanceof Error ? error.message : 'Customer details could not be loaded.', 'error');
  }

  if (document.getElementById('departments-tab-content')?.style.display === 'block') {
    loadCustomerDepartments();
  }
}

function closeCustomerProfile() {
  // Hide profile section and show customers section
  document.getElementById('customer-profile-section').style.display = 'none';
  document.getElementById('customers-section').style.display = 'block';
}

function switchProfileTab(tabName) {
  // Remove active class and reset inline styles from all tab buttons
  document.querySelectorAll('.profile-tab-btn').forEach(btn => {
    btn.classList.remove('active');
    btn.style.borderBottomColor = 'transparent';
    btn.style.background = 'transparent';
    btn.style.fontWeight = '500';
  });
  
  // Add active class and set inline styles to clicked tab
  const clickedBtn = document.querySelector(`.profile-tab-btn[data-tab="${tabName}"]`);
  if (clickedBtn) {
    clickedBtn.classList.add('active');
    clickedBtn.style.borderBottomColor = '#2563EB';
    clickedBtn.style.background = 'rgba(37, 99, 235, 0.08)';
    clickedBtn.style.fontWeight = '600';
  }
  
  // Hide all tab contents
  document.querySelectorAll('.profile-tab-content').forEach(content => {
    content.classList.remove('active');
    content.style.display = 'none';
  });
  
  // Show selected tab content
  const selectedContent = document.getElementById(`${tabName}-tab-content`);
  if (selectedContent) {
    selectedContent.classList.add('active');
    selectedContent.style.display = 'block';
  }

  if (tabName === 'departments') {
    loadCustomerDepartments();
  }
}

function toggleEditMode() {
  const viewMode = document.getElementById('profile-view-mode');
  const editMode = document.getElementById('profile-edit-mode');
  const editBtn = document.getElementById('editProfileBtn');
  
  if (viewMode.style.display === 'none') {
    // Switch to view mode
    viewMode.style.display = 'block';
    editMode.style.display = 'none';
    editBtn.innerHTML = '<i class="fas fa-edit"></i> Edit Customer';
  } else {
    // Switch to edit mode
    viewMode.style.display = 'none';
    editMode.style.display = 'block';
    editBtn.innerHTML = '<i class="fas fa-times"></i> Cancel';
    
    // Populate edit form with current view data
    document.getElementById('editCustomerCode').value = document.getElementById('viewCustomerCode').textContent;
    document.getElementById('editCountry').value = document.getElementById('viewCountry').textContent.toLowerCase();
    document.getElementById('customerProfileCurrency').value = document.getElementById('viewCurrency').textContent.trim().toUpperCase();
    const viewFobBuffer = document.getElementById('viewFOBBuffer');
    document.getElementById('editFOBBuffer').value = viewFobBuffer?.dataset.days || '7';
  }
}

async function saveCustomerProfile() {
  if (!currentCustomerId) {
    window.showAppNotification?.('Select a customer before saving changes.', 'error');
    return;
  }

  const currency = document.getElementById('customerProfileCurrency').value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    window.showAppNotification?.('Select a valid three-letter customer currency.', 'error');
    return;
  }
  let fobBufferDays;
  try {
    fobBufferDays = readCustomerFobBufferDays('editFOBBuffer');
  } catch (error) {
    window.showAppNotification?.(error.message, 'error');
    return;
  }

  try {
    if (!window.customersData?.update) throw new Error('Customer data service is unavailable. Refresh and retry.');
    await window.customersData.update(currentCustomerId, {
      currency,
      fob_buffer_days: fobBufferDays
    });

    document.getElementById('viewCurrency').textContent = currency;
    const viewFobBuffer = document.getElementById('viewFOBBuffer');
    if (viewFobBuffer) {
      viewFobBuffer.textContent = `${fobBufferDays} days`;
      viewFobBuffer.dataset.days = String(fobBufferDays);
    }
    document.getElementById('profile-view-mode').style.display = 'block';
    document.getElementById('profile-edit-mode').style.display = 'none';
    document.getElementById('editProfileBtn').innerHTML = '<i class="fas fa-edit"></i> Edit Customer';
    window.showAppNotification?.('Customer profile updated successfully.', 'success');
    try {
      await window.refreshStyleOrderCustomerMaster?.();
    } catch (refreshError) {
      window.showAppNotification?.(`Currency was saved, but Style Orders could not refresh customer data: ${refreshError.message}`, 'error');
    }
  } catch (error) {
    window.showAppNotification?.(error instanceof Error ? error.message : 'Customer currency could not be saved.', 'error');
  }
}

// Add click event to Add Customer button
document.addEventListener('DOMContentLoaded', function() {
  const addCustomerBtn = document.querySelector('[onclick="openAddCustomerModal()"]');
  if (!addCustomerBtn) {
    // Find the Add Customer button in the Customers section
    const customersSection = document.getElementById('customers-section');
    if (customersSection) {
      const addBtn = customersSection.querySelector('.btn');
      if (addBtn) {
        addBtn.setAttribute('onclick', 'openAddCustomerModal()');
      }
    }
  }
});

function editDepartment(code) {
  // Find the department row in the table
  const tableBody = document.getElementById('departmentsTableBody');
  const rows = tableBody.querySelectorAll('tr');
  let departmentData = null;

  rows.forEach(row => {
    if (row.cells[0].textContent.trim() === code) {
      departmentData = {
        code: row.cells[0].textContent.trim(),
        name: row.cells[1].textContent.trim(),
        contactPerson: row.cells[2].textContent.trim(),
        email: row.cells[3].textContent.trim(),
        phone: row.cells[4].textContent.trim(),
        categories: row.cells[5].textContent.trim(),
        capacity: row.cells[6].textContent.trim()
      };
    }
  });

  if (!departmentData) {
    alert('Department not found');
    return;
  }

  // Populate the edit form
  document.getElementById('editDeptCode').value = departmentData.code;
  document.getElementById('editDeptName').value = departmentData.name;
  document.getElementById('editDeptContactPerson').value = departmentData.contactPerson !== '-' ? departmentData.contactPerson : '';
  document.getElementById('editDeptEmail').value = departmentData.email !== '-' ? departmentData.email : '';
  document.getElementById('editDeptPhone').value = departmentData.phone !== '-' ? departmentData.phone : '';

  // Parse capacity information
  const capacityText = departmentData.capacity;
  const monthlyMatch = capacityText.match(/(\d+,?\d*)\/mo/);
  const annualMatch = capacityText.match(/Target:\s*(\d+,?\d*)\/yr/);

  if (monthlyMatch) {
    document.getElementById('editDeptMonthlyCapacity').value = monthlyMatch[1].replace(',', '');
  }
  if (annualMatch) {
    document.getElementById('editDeptAnnualTarget').value = annualMatch[1].replace(',', '');
  }

  // Reset and populate categories
  const categoryCheckboxes = document.querySelectorAll('input[name="editDeptCategories"]');
  categoryCheckboxes.forEach(checkbox => {
    checkbox.checked = false;
    if (departmentData.categories.includes(checkbox.value)) {
      checkbox.checked = true;
    }
  });

  // Store the original code for reference
  document.getElementById('editDeptCode').dataset.originalCode = code;

  // Open the edit modal
  const modal = document.getElementById('editDepartmentModal');
  if (modal) {
    modal.style.display = 'flex';
    modal.classList.add('active');
  }
}

function closeEditDepartmentModal() {
  const modal = document.getElementById('editDepartmentModal');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('active');
  }
  document.getElementById('editDepartmentForm').reset();
}

function updateDepartment() {
  const form = document.getElementById('editDepartmentForm');
  if (form.checkValidity()) {
    const originalCode = document.getElementById('editDeptCode').dataset.originalCode;
    const newCode = document.getElementById('editDeptCode').value;
    const name = document.getElementById('editDeptName').value;
    const contactPerson = document.getElementById('editDeptContactPerson').value;
    const email = document.getElementById('editDeptEmail').value;
    const phone = document.getElementById('editDeptPhone').value;
    const monthlyCapacity = document.getElementById('editDeptMonthlyCapacity').value;
    const annualTarget = document.getElementById('editDeptAnnualTarget').value;

    // Get selected categories
    const categoryCheckboxes = document.querySelectorAll('input[name="editDeptCategories"]:checked');
    const categories = Array.from(categoryCheckboxes).map(cb => cb.value);
    const categoriesText = categories.length > 0 ? categories.join(', ') : '-';

    // Find and update the row
    const tableBody = document.getElementById('departmentsTableBody');
    const rows = tableBody.querySelectorAll('tr');
    rows.forEach(row => {
      if (row.cells[0].textContent.trim() === originalCode) {
        row.cells[0].textContent = newCode;
        row.cells[1].textContent = name;
        row.cells[2].textContent = contactPerson || '-';
        row.cells[3].textContent = email || '-';
        row.cells[4].textContent = phone || '-';
        row.cells[5].textContent = categoriesText;
        row.cells[6].innerHTML = `${monthlyCapacity ? parseInt(monthlyCapacity).toLocaleString() + '/mo' : '-'}<br><span style="color: #6B7280; font-size: 12px;">${annualTarget ? 'Target: ' + parseInt(annualTarget).toLocaleString() + '/yr' : ''}</span>`;

        // Update the edit button onclick
        const editBtn = row.querySelector('button[onclick^="editDepartment"]');
        if (editBtn) {
          editBtn.setAttribute('onclick', `editDepartment('${newCode}')`);
        }

        // Update the delete button onclick
        const deleteBtn = row.querySelector('button[onclick^="deleteDepartment"]');
        if (deleteBtn) {
          deleteBtn.setAttribute('onclick', `deleteDepartment('${newCode}')`);
        }
      }
    });

    // Close modal and show success message
    closeEditDepartmentModal();
    alert('Department updated successfully!');
  } else {
    form.reportValidity();
  }
}

function deleteDepartment(code) {
  if (confirm('Are you sure you want to delete department ' + code + '?')) {
    // Find and remove the row
    const tableBody = document.getElementById('departmentsTableBody');
    const rows = tableBody.querySelectorAll('tr');
    rows.forEach(row => {
      if (row.cells[0].textContent.trim() === code) {
        row.remove();
      }
    });
    alert('Department deleted successfully!');
  }
}

// Address Modal Functions
let currentCustomerId = null;
let customerDepartments = [];

function setCurrentCustomerId(customerId) {
  currentCustomerId = customerId;
}

async function loadCustomerDepartments() {
  const tableBody = document.getElementById('departmentsTableBody');
  if (!tableBody) return;
  if (!currentCustomerId) {
    tableBody.replaceChildren();
    const row = tableBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 8;
    cell.textContent = 'Select a customer to view departments.';
    return;
  }

  try {
    const companyId = window.tenantContext.getCompanyId();
    const supabase = await window.ensureSupabaseClient();
    const rows = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from('customer_departments')
        .select('id, code, name, description, contact_person, email, phone, categories, monthly_capacity, annual_target')
        .eq('company_id', companyId)
        .eq('customer_id', currentCustomerId)
        .order('name', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error(error.message);
      rows.push(...(data || []));
      if (!data || data.length < pageSize) break;
    }

    customerDepartments = rows;
    renderCustomerDepartments();
  } catch (error) {
    tableBody.replaceChildren();
    const row = tableBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 8;
    cell.textContent = 'Customer departments could not be loaded.';
    console.error('Could not load customer departments:', error);
    window.showAppNotification?.(`Customer departments could not be loaded: ${error.message}`, 'error');
  }
}

function renderCustomerDepartments() {
  const tableBody = document.getElementById('departmentsTableBody');
  if (!tableBody) return;
  tableBody.replaceChildren();

  if (customerDepartments.length === 0) {
    const row = tableBody.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 8;
    cell.textContent = 'No departments found for this customer.';
    cell.style.cssText = 'padding:20px;text-align:center;color:#6b7280;';
    return;
  }

  customerDepartments.forEach(department => {
    const row = tableBody.insertRow();
    const values = [
      department.code || '—',
      department.name || '—',
      department.contact_person || '—',
      department.email || '—',
      department.phone || '—',
      Array.isArray(department.categories) && department.categories.length
        ? department.categories.join(', ')
        : '—'
    ];
    values.forEach(value => {
      const cell = row.insertCell();
      cell.textContent = value;
      cell.style.cssText = 'padding:12px 16px;font-size:13px;color:#374151;';
    });
    const capacityCell = row.insertCell();
    const monthlyCapacity = Number(department.monthly_capacity) || 0;
    const annualTarget = Number(department.annual_target) || 0;
    capacityCell.textContent = `${monthlyCapacity.toLocaleString()}/mo · Target: ${annualTarget.toLocaleString()}/yr`;
    capacityCell.style.cssText = 'padding:12px 16px;font-size:13px;color:#374151;white-space:nowrap;';
    const actions = row.insertCell();
    actions.style.cssText = 'padding:12px 16px;text-align:right;white-space:nowrap;';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.title = 'Edit department';
    editButton.setAttribute('aria-label', `Edit ${department.name}`);
    editButton.innerHTML = '<i class="fas fa-edit" aria-hidden="true"></i>';
    editButton.style.cssText = 'padding:7px 10px;border:0;border-radius:5px;background:#eff6ff;color:#2563eb;cursor:pointer;';
    editButton.addEventListener('click', () => editCustomerDepartment(department.id));

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.title = 'Delete department';
    deleteButton.setAttribute('aria-label', `Delete ${department.name}`);
    deleteButton.innerHTML = '<i class="fas fa-trash" aria-hidden="true"></i>';
    deleteButton.style.cssText = 'padding:7px 10px;margin-left:6px;border:0;border-radius:5px;background:#fef2f2;color:#dc2626;cursor:pointer;';
    deleteButton.addEventListener('click', () => deleteCustomerDepartment(department.id));

    actions.append(editButton, deleteButton);
  });
}

function editCustomerDepartment(departmentId) {
  const department = customerDepartments.find(item => item.id === departmentId);
  if (!department) {
    window.showAppNotification?.('The selected department could not be found. Refresh the list and try again.', 'error');
    return;
  }

  openCustomerDepartmentForm();
  document.getElementById('customerDepartmentId').value = department.id;
  document.getElementById('customerDepartmentCode').value = department.code || '';
  document.getElementById('customerDepartmentName').value = department.name || '';
  document.getElementById('customerDepartmentDescription').value = department.description || '';
  document.getElementById('customerDepartmentContactPerson').value = department.contact_person || '';
  document.getElementById('customerDepartmentEmail').value = department.email || '';
  document.getElementById('customerDepartmentPhone').value = department.phone || '';
  document.getElementById('customerDepartmentMonthlyCapacity').value = Number(department.monthly_capacity) || 0;
  document.getElementById('customerDepartmentAnnualTarget').value = Number(department.annual_target) || 0;
  const categories = new Set(Array.isArray(department.categories) ? department.categories : []);
  document.querySelectorAll('input[name="customerDepartmentCategories"]').forEach(input => {
    input.checked = categories.has(input.value);
  });
  document.getElementById('customerDepartmentModalTitle').textContent = 'Edit Department';
  document.getElementById('customerDepartmentSaveButton').textContent = 'Save Changes';
  document.getElementById('customerDepartmentCode').focus();
}

async function deleteCustomerDepartment(departmentId) {
  const department = customerDepartments.find(item => item.id === departmentId);
  if (!department || !window.confirm(`Delete department "${department.name}"?`)) return;

  try {
    const companyId = window.tenantContext.getCompanyId();
    const supabase = await window.ensureSupabaseClient();
    const { error } = await supabase
      .from('customer_departments')
      .delete()
      .eq('id', departmentId)
      .eq('company_id', companyId)
      .eq('customer_id', currentCustomerId);
    if (error) throw new Error(error.message);
    await loadCustomerDepartments();
    window.showAppNotification?.('Customer department deleted.', 'success');
  } catch (error) {
    console.error('Could not delete customer department:', error);
    window.showAppNotification?.(`Customer department could not be deleted: ${error.message}`, 'error');
  }
}

function openCustomerDepartmentForm() {
  if (!currentCustomerId) {
    window.showAppNotification?.('Select a customer before adding a department.', 'error');
    return;
  }

  const form = document.getElementById('customerDepartmentForm');
  const modal = document.getElementById('customerDepartmentModal');
  if (!form || !modal) {
    window.showAppNotification?.('The customer department form is unavailable. Refresh and try again.', 'error');
    return;
  }

  if (modal.parentElement !== document.body) {
    document.body.appendChild(modal);
  }
  modal.style.position = 'fixed';
  modal.style.inset = '0';
  modal.style.zIndex = '15000';
  form.reset();
  document.getElementById('customerDepartmentId').value = '';
  document.getElementById('customerDepartmentMonthlyCapacity').value = 0;
  document.getElementById('customerDepartmentAnnualTarget').value = 0;
  document.getElementById('customerDepartmentModalTitle').textContent = 'Add New Department';
  document.getElementById('customerDepartmentSaveButton').textContent = 'Create Department';
  modal.style.display = 'flex';
  document.getElementById('customerDepartmentCode').focus();
}

function closeCustomerDepartmentForm() {
  const modal = document.getElementById('customerDepartmentModal');
  const form = document.getElementById('customerDepartmentForm');
  if (modal) modal.style.display = 'none';
  form?.reset();
  const departmentId = document.getElementById('customerDepartmentId');
  if (departmentId) departmentId.value = '';
}

async function saveCustomerDepartment(event) {
  event.preventDefault();
  if (!currentCustomerId) {
    window.showAppNotification?.('Select a customer before adding a department.', 'error');
    return;
  }

  const form = document.getElementById('customerDepartmentForm');
  const saveButton = document.getElementById('customerDepartmentSaveButton');
  if (!form || !saveButton) {
    window.showAppNotification?.('The customer department form is unavailable. Refresh and try again.', 'error');
    return;
  }
  if (!form.reportValidity()) return;

  const code = document.getElementById('customerDepartmentCode').value.trim();
  const name = document.getElementById('customerDepartmentName').value.trim();
  if (!code || !name) {
    window.showAppNotification?.('Department code and name are required.', 'error');
    return;
  }

  saveButton.disabled = true;
  try {
    const companyId = window.tenantContext.getCompanyId();
    const departmentData = {
      code,
      name,
      description: document.getElementById('customerDepartmentDescription').value.trim() || null,
      contact_person: document.getElementById('customerDepartmentContactPerson').value.trim() || null,
      email: document.getElementById('customerDepartmentEmail').value.trim() || null,
      phone: document.getElementById('customerDepartmentPhone').value.trim() || null,
      categories: Array.from(document.querySelectorAll('input[name="customerDepartmentCategories"]:checked'))
        .map(category => category.value),
      monthly_capacity: Number(document.getElementById('customerDepartmentMonthlyCapacity').value) || 0,
      annual_target: Number(document.getElementById('customerDepartmentAnnualTarget').value) || 0
    };
    const supabase = await window.ensureSupabaseClient();
    const departmentId = document.getElementById('customerDepartmentId').value;
    const query = departmentId
      ? supabase.from('customer_departments').update(departmentData)
          .eq('id', departmentId)
          .eq('company_id', companyId)
          .eq('customer_id', currentCustomerId)
      : supabase.from('customer_departments').insert({
          ...departmentData,
          company_id: companyId,
          customer_id: currentCustomerId
        });
    const { data, error } = await query.select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('No matching department was updated. Refresh the list and try again.');
    closeCustomerDepartmentForm();
    await loadCustomerDepartments();
    window.showAppNotification?.(departmentId ? 'Customer department updated.' : 'Customer department added.', 'success');
  } catch (error) {
    console.error('Could not save customer department:', error);
    window.showAppNotification?.(`Customer department could not be saved: ${error.message}`, 'error');
  } finally {
    saveButton.disabled = false;
  }
}

function getCurrentCustomerId() {
  return currentCustomerId;
}

function openAddAddressModal(preselectedType = '') {
  console.log('Address Modal is disabled to prevent conflict with Factory Allocation Modal');
  return; // Disabled - do nothing
}

function closeAddAddressModal() {
  document.getElementById('addAddressModal').classList.remove('active');
  document.getElementById('addAddressForm').reset();
}

function saveAddress() {
  const form = document.getElementById('addAddressForm');
  if (form.checkValidity()) {
    // Check if customer ID is set
    const customerId = getCurrentCustomerId();
    if (!customerId) {
      alert('Please select a customer first before adding an address.');
      return;
    }
    
    // Get form data
    const addressType = document.getElementById('addressType').value;
    const addressName = document.getElementById('addressName').value;
    const streetAddress = document.getElementById('streetAddress').value;
    const city = document.getElementById('addressCity').value;
    const state = document.getElementById('addressState').value;
    
    // Safely get country value
    const countrySelect = document.getElementById('addressCountry');
    const country = countrySelect && countrySelect.selectedIndex >= 0 
      ? countrySelect.options[countrySelect.selectedIndex].text 
      : countrySelect.value;
    
    const postalCode = document.getElementById('postalCode').value;
    const contactPerson = document.getElementById('addressContactPerson').value;
    const phone = document.getElementById('addressPhone').value;
    const email = document.getElementById('addressEmail').value;
    const isPrimary = document.getElementById('setPrimaryAddress').checked;
    
    // Save to Supabase
    if (window.supabaseClient) {
      console.log('🔍 Attempting to save address for customer:', customerId);
      console.log('🔍 Address data:', { addressType, addressName, streetAddress, city, state, country, postalCode });
      
      // First get current customer data to see if addresses field exists
      window.supabaseClient
        .from('customers')
        .select('addresses')
        .eq('id', customerId)
        .single()
        .then(({ data: customerData, error: fetchError }) => {
          console.log('🔍 Customer data fetch result:', { customerData, fetchError });
          
          if (!fetchError && customerData) {
            // Get existing addresses or initialize empty array
            const existingAddresses = customerData.addresses || [];
            console.log('🔍 Existing addresses:', existingAddresses);
            
            // Add new address
            const newAddress = {
              id: Date.now().toString(), // Generate unique ID
              address_type: addressType,
              address_name: addressName,
              street_address: streetAddress,
              city: city,
              state: state,
              country: country,
              postal_code: postalCode,
              contact_person: contactPerson,
              phone: phone,
              email: email,
              is_primary: isPrimary,
              created_at: new Date().toISOString()
            };
            
            existingAddresses.push(newAddress);
            console.log('🔍 Updated addresses array:', existingAddresses);
            
            // Update customer with new addresses array
            window.supabaseClient
              .from('customers')
              .update({ addresses: existingAddresses })
              .eq('id', customerId)
              .then(({ data, error }) => {
                console.log('🔍 Update result:', { data, error });
                
                if (!error) {
                  console.log('✅ Address saved successfully to Supabase:', data);
                  
                  // Update UI
                  try {
                    const container = document.getElementById(addressType + '-addresses');
                    if (container) {
                      const noAddresses = container.querySelector('.no-addresses');
                      if (noAddresses) {
                        noAddresses.remove();
                      }
                      
                      // Update address count
                      const addressCount = container.querySelector('.address-count');
                      if (addressCount) {
                        const currentCount = parseInt(addressCount.textContent) || 0;
                        addressCount.textContent = (currentCount + 1) + ' addresses';
                      } else {
                        const countDiv = document.createElement('div');
                        countDiv.className = 'address-count';
                        countDiv.textContent = '1 address';
                        container.insertBefore(countDiv, container.firstChild);
                      }
                      
                      // Create new address item
                      const addressItem = document.createElement('div');
                      addressItem.className = 'address-item';
                      const safeAddressName = (addressName || 'New Address').replace(/'/g, "\\'");
                      const safeAddressType = addressType.replace(/'/g, "\\'");
                      
                      addressItem.innerHTML = `
                        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
                          <h5 style="font-size: 14px; font-weight: 600; color: #1F2937; margin: 0;">${addressName || 'New Address'}</h5>
                          ${isPrimary ? '<span class="primary-badge">Primary</span>' : ''}
                        </div>
                        <p style="color: #374151; font-size: 13px; margin: 4px 0;">${streetAddress}</p>
                        <p style="color: #374151; font-size: 13px; margin: 4px 0;">${city}, ${state} ${postalCode}</p>
                        <p style="color: #374151; font-size: 13px; margin: 4px 0;">${country}</p>
                        ${contactPerson ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Contact: ${contactPerson}</p>` : ''}
                        ${phone ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Phone: ${phone}</p>` : ''}
                        ${email ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Email: ${email}</p>` : ''}
                        <div style="display: flex; gap: 8px; margin-top: 12px;">
                          <button onclick="editAddress('${safeAddressType}', '${safeAddressName}')" style="background: #F3F4F6; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #6B7280; font-size: 11px; font-weight: 500;">
                            <i class="fas fa-edit"></i> Edit
                          </button>
                          <button onclick="deleteAddress('${safeAddressType}', '${safeAddressName}')" style="background: #FEE2E2; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #DC2626; font-size: 11px; font-weight: 500;">
                            <i class="fas fa-trash"></i> Delete
                          </button>
                        </div>
                      `;
                      
                      container.appendChild(addressItem);
                    }
                    
                    closeAddAddressModal();
                    alert('Address saved successfully to Supabase!');
                  } catch (uiError) {
                    console.error('❌ Error updating UI:', uiError);
                    closeAddAddressModal();
                    alert('Address saved to database but UI update failed');
                  }
                } else {
                  console.error('❌ Error saving address to Supabase:', error);
                  const errorMessage = error ? (error.message || JSON.stringify(error)) : 'Unknown error';
                  alert('Error saving address to Supabase: ' + errorMessage);
                }
              })
              .catch(catchError => {
                console.error('❌ Exception during update:', catchError);
                alert('Exception during address update: ' + (catchError.message || JSON.stringify(catchError)));
              });
          } else {
            console.error('❌ Error fetching customer:', fetchError);
            const fetchErrorMessage = fetchError ? (fetchError.message || JSON.stringify(fetchError)) : 'Unknown error';
            console.error('❌ Fetch error details:', fetchErrorMessage);
            
            // Try to proceed without addresses field - update with new addresses array
            const newAddress = {
              id: Date.now().toString(),
              address_type: addressType,
              address_name: addressName,
              street_address: streetAddress,
              city: city,
              state: state,
              country: country,
              postal_code: postalCode,
              contact_person: contactPerson,
              phone: phone,
              email: email,
              is_primary: isPrimary,
              created_at: new Date().toISOString()
            };
            
            console.log('🔍 Attempting to create addresses field with:', newAddress);
            
            window.supabaseClient
              .from('customers')
              .update({ addresses: [newAddress] })
              .eq('id', customerId)
              .then(({ data, error }) => {
                console.log('🔍 Create field result:', { data, error });
                
                if (!error) {
                  console.log('✅ Address saved successfully (created addresses field):', data);
                  closeAddAddressModal();
                  alert('Address saved successfully to Supabase!');
                  // Reload page to show new addresses
                  location.reload();
                } else {
                  console.error('❌ Error saving address:', error);
                  const errorMessage = error ? (error.message || JSON.stringify(error)) : 'Unknown error';
                  alert('Error saving address: ' + errorMessage);
                }
              })
              .catch(catchError => {
                console.error('❌ Exception during field creation:', catchError);
                alert('Exception during address field creation: ' + (catchError.message || JSON.stringify(catchError)));
              });
          }
        })
        .catch(catchError => {
          console.error('❌ Exception during customer fetch:', catchError);
          alert('Exception during customer fetch: ' + (catchError.message || JSON.stringify(catchError)));
        });
    } else {
      console.error('❌ Supabase client not available');
      alert('Supabase client not available');
    }
  } else {
    form.reportValidity();
  }
}

function createAddress() {
  const form = document.getElementById('addAddressForm');
  if (form.checkValidity()) {
    // Get form data
    const addressType = document.getElementById('addressType').value;
    const addressName = document.getElementById('addressName').value;
    const streetAddress = document.getElementById('streetAddress').value;
    const city = document.getElementById('addressCity').value;
    const state = document.getElementById('addressState').value;
    
    // Safely get country value
    const countrySelect = document.getElementById('addressCountry');
    const country = countrySelect && countrySelect.selectedIndex >= 0 
      ? countrySelect.options[countrySelect.selectedIndex].text 
      : countrySelect.value;
    
    const postalCode = document.getElementById('postalCode').value;
    const contactPerson = document.getElementById('addressContactPerson').value;
    const phone = document.getElementById('addressPhone').value;
    const email = document.getElementById('addressEmail').value;
    const isPrimary = document.getElementById('setPrimaryAddress').checked;
    
    // Remove no-addresses message if it exists
    const container = document.getElementById(addressType + '-addresses');
    const noAddresses = container.querySelector('.no-addresses');
    if (noAddresses) {
      noAddresses.remove();
    }
    
    // Update address count
    const addressCount = container.querySelector('.address-count');
    if (addressCount) {
      const currentCount = parseInt(addressCount.textContent) || 0;
      addressCount.textContent = (currentCount + 1) + ' addresses';
    } else {
      const countDiv = document.createElement('div');
      countDiv.className = 'address-count';
      countDiv.textContent = '1 address';
      container.insertBefore(countDiv, container.firstChild);
    }
    
    // Create new address item
    const addressItem = document.createElement('div');
    addressItem.className = 'address-item';
    const safeAddressName = (addressName || 'New Address').replace(/'/g, "\\'");
    const safeAddressType = addressType.replace(/'/g, "\\'");
    
    addressItem.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
        <h5 style="font-size: 14px; font-weight: 600; color: #1F2937; margin: 0;">${addressName || 'New Address'}</h5>
        ${isPrimary ? '<span class="primary-badge">Primary</span>' : ''}
      </div>
      <p style="color: #374151; font-size: 13px; margin: 4px 0;">${streetAddress}</p>
      <p style="color: #374151; font-size: 13px; margin: 4px 0;">${city}, ${state} ${postalCode}</p>
      <p style="color: #374151; font-size: 13px; margin: 4px 0;">${country}</p>
      ${contactPerson ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Contact: ${contactPerson}</p>` : ''}
      ${phone ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Phone: ${phone}</p>` : ''}
      ${email ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Email: ${email}</p>` : ''}
      <div style="display: flex; gap: 8px; margin-top: 12px;">
        <button onclick="editAddress('${safeAddressType}', '${safeAddressName}')" style="background: #F3F4F6; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #6B7280; font-size: 11px; font-weight: 500;">
          <i class="fas fa-edit"></i> Edit
        </button>
        <button onclick="deleteAddress('${safeAddressType}', '${safeAddressName}')" style="background: #FEE2E2; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #DC2626; font-size: 11px; font-weight: 500;">
          <i class="fas fa-trash"></i> Delete
        </button>
      </div>
    `;
    
    container.appendChild(addressItem);
    
    // Close modal and show success message
    closeAddAddressModal();
    alert('Address added successfully!');
  } else {
    form.reportValidity();
  }
}

function editAddress(type, name) {
  alert('Edit address: ' + name + ' (Edit functionality to be implemented)');
}

function deleteAddress(type, name) {
  if (confirm('Are you sure you want to delete address ' + name + '?')) {
    // Find and remove the address item
    const container = document.getElementById(type + '-addresses');
    const addressItems = container.querySelectorAll('.address-item');
    addressItems.forEach(item => {
      const itemName = item.querySelector('h5').textContent.trim();
      if (itemName === name) {
        item.remove();
        
        // Update address count
        const addressCount = container.querySelector('.address-count');
        if (addressCount) {
          const currentCount = parseInt(addressCount.textContent) || 0;
          if (currentCount > 1) {
            addressCount.textContent = (currentCount - 1) + ' addresses';
          } else {
            addressCount.remove();
            // Show no-addresses message
            const noAddresses = document.createElement('div');
            noAddresses.className = 'no-addresses';
            noAddresses.innerHTML = `
              <i class="fas fa-${getIconForType(type)}" style="font-size: 32px; color: #D1D5DB; margin-bottom: 12px;"></i>
              <p style="color: #6B7280; font-size: 14px;">No ${type} address addresses</p>
              <p style="color: #9CA3AF; font-size: 12px; margin-top: 4px;">Click "Add ${capitalizeFirst(type)} Address" to add the first address</p>
            `;
            container.appendChild(noAddresses);
          }
        }
      }
    });
    alert('Address deleted successfully!');
  }
}

function getIconForType(type) {
  const icons = {
    'billing': 'file-invoice',
    'shipping': 'shipping-alt',
    'warehouse': 'warehouse',
    'office': 'building',
    'document': 'file-alt'
  };
  return icons[type] || 'map-marker-alt';
}

function capitalizeFirst(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Service Provider Modal Functions - DISABLED TO PREVENT CONFLICT
function openAddProviderModal(preselectedType = '') {
  console.log('Service Provider Modal is disabled to prevent conflict with Factory Allocation Modal');
  return; // Disabled - do nothing
}

function closeAddProviderModal() {
  document.getElementById('addProviderModal').classList.remove('active');
  document.getElementById('addProviderForm').reset();
}

function createProvider() {
  const form = document.getElementById('addProviderForm');
  if (form.checkValidity()) {
    // Get form data
    const providerType = document.getElementById('providerType').value;
    const providerName = document.getElementById('providerName').value;
    const contactPerson = document.getElementById('providerContactPerson').value;
    const phone = document.getElementById('providerPhone').value;
    const email = document.getElementById('providerEmail').value;
    const address = document.getElementById('providerAddress').value;
    const specialization = document.getElementById('providerSpecialization').value;
    const isPreferred = document.getElementById('setPreferredProvider').checked;
    
    // Remove no-providers message if it exists
    const container = document.getElementById(providerType + '-providers');
    const noProviders = container.querySelector('.no-addresses');
    if (noProviders) {
      noProviders.remove();
    }
    
    // Create new provider item
    const providerItem = document.createElement('div');
    providerItem.className = 'address-item';
    const safeProviderName = providerName.replace(/'/g, "\\'");
    const safeProviderType = providerType.replace(/'/g, "\\'");
    
    providerItem.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 8px;">
        <h5 style="font-size: 14px; font-weight: 600; color: #1F2937; margin: 0;">${providerName}</h5>
        ${isPreferred ? '<span class="primary-badge">Preferred</span>' : ''}
      </div>
      ${contactPerson ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Contact: ${contactPerson}</p>` : ''}
      ${phone ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Phone: ${phone}</p>` : ''}
      ${email ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Email: ${email}</p>` : ''}
      ${address ? `<p style="color: #374151; font-size: 13px; margin: 4px 0;">Address: ${address}</p>` : ''}
      ${specialization ? `<p style="color: #6B7280; font-size: 12px; margin: 4px 0;">Specialization: ${specialization}</p>` : ''}
      <div style="display: flex; gap: 8px; margin-top: 12px;">
        <button onclick="editProvider('${safeProviderType}', '${safeProviderName}')" style="background: #F3F4F6; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #6B7280; font-size: 11px; font-weight: 500;">
          <i class="fas fa-edit"></i> Edit
        </button>
        <button onclick="deleteProvider('${safeProviderType}', '${safeProviderName}')" style="background: #FEE2E2; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: #DC2626; font-size: 11px; font-weight: 500;">
          <i class="fas fa-trash"></i> Delete
        </button>
      </div>
    `;
    
    container.appendChild(providerItem);
    
    // Close modal and show success message
    closeAddProviderModal();
    alert('Service provider added successfully!');
  } else {
    form.reportValidity();
  }
}

function editProvider(type, name) {
  alert('Edit provider: ' + name + ' (Edit functionality to be implemented)');
}

function deleteProvider(type, name) {
  if (confirm('Are you sure you want to delete provider ' + name + '?')) {
    // Find and remove the provider item
    const container = document.getElementById(type + '-providers');
    const providerItems = container.querySelectorAll('.address-item');
    providerItems.forEach(item => {
      const itemName = item.querySelector('h5').textContent.trim();
      if (itemName === name) {
        item.remove();
        
        // Show no-providers message if empty
        if (container.querySelectorAll('.address-item').length === 0) {
          const noProviders = document.createElement('div');
          noProviders.className = 'no-addresses';
          const icon = getIconForProviderType(type);
          noProviders.innerHTML = `
            <i class="fas fa-${icon}" style="font-size: 32px; color: #D1D5DB; margin-bottom: 12px;"></i>
            <p style="color: #6B7280; font-size: 14px;">No ${type} providers added yet</p>
          `;
          container.appendChild(noProviders);
        }
      }
    });
    alert('Provider deleted successfully!');
  }
}

function getIconForProviderType(type) {
  const icons = {
    'freight-forwarder': 'truck',
    'cha': 'ship',
    'inspection': 'clipboard-check',
    'testing': 'flask',
    'logistics': 'boxes'
  };
  return icons[type] || 'building';
}

function saveShippingPreferences() {
  // Get form data
  const preferredPorts = document.getElementById('preferredPorts').value;
  const shippingTerms = document.getElementById('shippingTerms').value;
  const packingRequirements = document.getElementById('packingRequirements').value;
  const labelingRequirements = document.getElementById('labelingRequirements').value;
  const documentationRequirements = document.getElementById('documentationRequirements').value;
  const specialInstructions = document.getElementById('specialInstructions').value;
  
  // Here you would typically save this data to your backend
  console.log('Saving shipping preferences:', {
    preferredPorts,
    shippingTerms,
    packingRequirements,
    labelingRequirements,
    documentationRequirements,
    specialInstructions
  });
  
  alert('Shipping preferences saved successfully!');
}
