import { ensureSupabaseInitialized } from './config.js';

const supervisorEmail = 'missionsjak2022@gmail.com';
const statusElement = document.getElementById('status');
const companiesElement = document.getElementById('companies');
const logoutButton = document.getElementById('logout');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function loadPendingCompanies(client) {
  statusElement.textContent = 'Loading pending registrations…';
  const companies = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .rpc('list_pending_companies')
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    companies.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  if (!companies?.length) {
    companiesElement.replaceChildren();
    statusElement.textContent = 'No pending company registrations.';
    return;
  }

  statusElement.textContent = `${companies.length} pending registration(s).`;
  companiesElement.innerHTML = companies.map(company => `
    <article class="company-card">
      <div>
        <div class="company-name">${escapeHtml(company.name || 'Unnamed company')}</div>
        <div class="company-meta">${escapeHtml(company.email || 'No email')}</div>
        <div class="company-meta">Submitted: ${escapeHtml(new Date(company.created_at).toLocaleString())}</div>
      </div>
      <button class="approve" type="button" data-company-id="${escapeHtml(company.id)}">Approve</button>
    </article>
  `).join('');

  companiesElement.querySelectorAll('[data-company-id]').forEach(button => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = 'Approving…';
      try {
        const { data, error: approvalError } = await client.rpc('approve_company', {
          p_company_id: button.dataset.companyId,
        });
        if (approvalError) throw approvalError;
        if (!data) throw new Error('Company was not pending or could not be approved.');
        await loadPendingCompanies(client);
      } catch (error) {
        button.disabled = false;
        button.textContent = 'Approve';
        statusElement.textContent = `Approval failed: ${error.message}`;
      }
    });
  });
}

async function initialize() {
  try {
    const client = await ensureSupabaseInitialized();
    const { data: { user }, error } = await client.auth.getUser();
    if (error) throw error;
    if (!user || user.email?.trim().toLowerCase() !== supervisorEmail) {
      statusElement.textContent = 'Access denied. Sign in with the configured Supervisor account.';
      return;
    }
    await loadPendingCompanies(client);
  } catch (error) {
    statusElement.textContent = `Could not load approvals: ${error.message}`;
  }
}

logoutButton.addEventListener('click', async () => {
  const client = await ensureSupabaseInitialized();
  const { error } = await client.auth.signOut();
  if (error) {
    statusElement.textContent = `Sign out failed: ${error.message}`;
    return;
  }
  window.location.replace('/index.html');
});

initialize();
