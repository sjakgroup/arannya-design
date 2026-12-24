// System Roles Management in Masters Section
class SystemRolesManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.initializeEventListeners();
    this.loadRoles();
  }

  initializeEventListeners() {
    // Add Role Button
    document.getElementById('addRoleBtn')?.addEventListener('click', () => this.showAddForm());
    
    // Form Submission
    document.getElementById('roleFormInline')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveRole();
    });

    // Cancel Button
    document.getElementById('cancelRoleForm')?.addEventListener('click', () => this.hideForm());

    // Handle edit and delete buttons in the table
    document.addEventListener('click', (e) => {
      // Edit button
      if (e.target.closest('.edit-role-btn')) {
        const id = parseInt(e.target.closest('.edit-role-btn').getAttribute('data-id'));
        this.editRole(id);
      }
      
      // Delete button
      if (e.target.closest('.delete-role-btn')) {
        const id = parseInt(e.target.closest('.delete-role-btn').getAttribute('data-id'));
        this.confirmDelete(id);
      }
    });
  }

  async loadRoles() {
    try {
      // In a real app, you would fetch this from your API
      // const response = await fetch('/api/roles');
      // this.roles = await response.json();
      
      // For demo purposes, using mock data
      this.roles = [
        { id: 1, name: 'Administrator', key: 'ROLE_ADMIN', description: 'Full system access', status: true },
        { id: 2, name: 'Manager', key: 'ROLE_MANAGER', description: 'Manager with limited access', status: true },
        { id: 3, name: 'Supervisor', key: 'ROLE_SUPERVISOR', description: 'Team supervisor', status: true },
      ];
      
      this.renderRoles();
    } catch (error) {
      console.error('Error loading roles:', error);
      this.showNotification('Failed to load roles', 'error');
    }
  }

  renderRoles() {
    const tbody = document.getElementById('rolesTableBody');
    if (!tbody) return;

    if (this.roles.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center">No roles found</td></tr>';
      return;
    }

    tbody.innerHTML = this.roles.map(role => `
      <tr data-id="${role.id}">
        <td>${role.id}</td>
        <td>${this.escapeHtml(role.name)}</td>
        <td><code>${this.escapeHtml(role.key)}</code></td>
        <td>${this.escapeHtml(role.description || 'N/A')}</td>
        <td><span class="badge ${role.status ? 'bg-success' : 'bg-secondary'}">
          ${role.status ? 'Active' : 'Inactive'}
        </span></td>
        <td class="actions">
          <button class="btn-icon edit-role-btn" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-role-btn text-danger" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  showAddForm() {
    this.currentRole = null;
    const formContainer = document.getElementById('roleFormContainer');
    const formTitle = document.getElementById('roleFormTitle');
    
    formTitle.textContent = 'Add New Role';
    document.getElementById('roleFormInline').reset();
    document.getElementById('roleId').value = '';
    document.getElementById('roleStatus').checked = true;
    
    formContainer.style.display = 'block';
    // Scroll to form
    formContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  editRole(id) {
    const role = this.roles.find(r => r.id === id);
    if (!role) return;

    this.currentRole = role;
    const formContainer = document.getElementById('roleFormContainer');
    const formTitle = document.getElementById('roleFormTitle');
    
    formTitle.textContent = 'Edit Role';
    document.getElementById('roleId').value = role.id;
    document.getElementById('roleName').value = role.name;
    document.getElementById('roleKey').value = role.key;
    document.getElementById('roleDescription').value = role.description || '';
    document.getElementById('roleStatus').checked = role.status !== false;
    
    formContainer.style.display = 'block';
    // Scroll to form
    formContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  hideForm() {
    document.getElementById('roleFormContainer').style.display = 'none';
  }

  async saveRole() {
    const id = document.getElementById('roleId').value;
    const name = document.getElementById('roleName').value.trim();
    const key = document.getElementById('roleKey').value.trim();
    const description = document.getElementById('roleDescription').value.trim();
    const status = document.getElementById('roleStatus').checked;

    // Validate
    if (!name || !key) {
      this.showNotification('Please fill in all required fields', 'error');
      return;
    }

    // Validate key format (only uppercase letters, numbers and underscores)
    if (!/^[A-Z0-9_]+$/.test(key)) {
      this.showNotification('Role key must contain only uppercase letters, numbers and underscores', 'error');
      return;
    }

    try {
      if (id) {
        // Update existing role
        // In a real app, you would make an API call here
        // await fetch(`/api/roles/${id}`, { 
        //   method: 'PUT', 
        //   headers: { 'Content-Type': 'application/json' },
        //   body: JSON.stringify({ name, key, description, status }) 
        // });
        
        const index = this.roles.findIndex(r => r.id === parseInt(id));
        if (index !== -1) {
          this.roles[index] = { 
            ...this.roles[index], 
            name, 
            key, 
            description, 
            status 
          };
        }
        this.showNotification('Role updated successfully');
      } else {
        // Create new role
        // In a real app, you would make an API call here
        // const response = await fetch('/api/roles', { 
        //   method: 'POST', 
        //   headers: { 'Content-Type': 'application/json' },
        //   body: JSON.stringify({ name, key, description, status }) 
        // });
        // const newRole = await response.json();
        
        const newId = this.roles.length > 0 ? Math.max(...this.roles.map(r => r.id)) + 1 : 1;
        const newRole = { 
          id: newId, 
          name, 
          key: key.startsWith('ROLE_') ? key : `ROLE_${key}`,
          description, 
          status 
        };
        
        this.roles.push(newRole);
        this.showNotification('Role added successfully');
      }

      this.hideForm();
      this.renderRoles();
    } catch (error) {
      console.error('Error saving role:', error);
      this.showNotification('Failed to save role', 'error');
    }
  }

  async confirmDelete(id) {
    if (!confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
      return;
    }

    try {
      // In a real app, you would make an API call here
      // await fetch(`/api/roles/${id}`, { method: 'DELETE' });
      
      this.roles = this.roles.filter(r => r.id !== id);
      this.renderRoles();
      this.showNotification('Role deleted successfully');
    } catch (error) {
      console.error('Error deleting role:', error);
      this.showNotification('Failed to delete role', 'error');
    }
  }

  escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  showNotification(message, type = 'success') {
    // Simple notification - you can replace with a more sophisticated notification system
    const notification = document.createElement('div');
    notification.className = `alert alert-${type === 'error' ? 'danger' : 'success'} alert-dismissible fade show`;
    notification.role = 'alert';
    notification.innerHTML = `
      ${message}
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
    `;
    
    // Add to the top of the page
    const container = document.querySelector('.main-content');
    container.insertBefore(notification, container.firstChild);
    
    // Auto-remove after 5 seconds
    setTimeout(() => {
      notification.remove();
    }, 5000);
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Initialize System Roles Manager if we're on the Masters page with system roles
  if (document.getElementById('system-roles')) {
    window.systemRolesManager = new SystemRolesManager();
  }
});
