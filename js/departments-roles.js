// Departments and System Roles Management
class DepartmentManager {
  constructor() {
    this.departments = [];
    this.currentDepartment = null;
    this.initializeEventListeners();
    this.loadDepartments();
  }

  initializeEventListeners() {
    // Add New Department Button
    document.getElementById('addDepartmentBtn')?.addEventListener('click', () => this.showAddModal());
    
    // Department Form Submission
    document.getElementById('departmentForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveDepartment();
    });

    // Modal Close Buttons
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.addEventListener('click', () => this.closeModal('departmentModal'));
    });
  }

  async loadDepartments() {
    try {
      // In a real app, you would fetch this from your API
      // const response = await fetch('/api/departments');
      // this.departments = await response.json();
      
      // For demo purposes, using mock data
      this.departments = [
        { id: 1, name: 'Administration', description: 'System administrators with full access', status: true },
        { id: 2, name: 'Human Resources', description: 'HR department', status: true },
        { id: 3, name: 'Information Technology', description: 'IT support and development', status: true },
      ];
      
      this.renderDepartments();
    } catch (error) {
      console.error('Error loading departments:', error);
      this.showNotification('Failed to load departments', 'error');
    }
  }

  renderDepartments() {
    const tbody = document.getElementById('departmentsTableBody');
    if (!tbody) return;

    if (this.departments.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">No departments found</td></tr>';
      return;
    }

    tbody.innerHTML = this.departments.map(dept => `
      <tr data-id="${dept.id}">
        <td>${dept.id}</td>
        <td>${this.escapeHtml(dept.name)}</td>
        <td>${this.escapeHtml(dept.description || 'N/A')}</td>
        <td><span class="status-badge ${dept.status ? 'active' : 'inactive'}">
          ${dept.status ? 'Active' : 'Inactive'}
        </span></td>
        <td class="actions">
          <button class="btn-icon edit-btn" data-id="${dept.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-btn" data-id="${dept.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');

    // Add event listeners to action buttons
    tbody.querySelectorAll('.edit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.getAttribute('data-id'));
        this.editDepartment(id);
      });
    });

    tbody.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.getAttribute('data-id'));
        this.confirmDelete(id);
      });
    });
  }

  showAddModal() {
    this.currentDepartment = null;
    document.getElementById('modalDepartmentTitle').textContent = 'Add Department';
    document.getElementById('departmentForm').reset();
    document.getElementById('departmentId').value = '';
    document.getElementById('departmentStatus').checked = true;
    this.showModal('departmentModal');
  }

  editDepartment(id) {
    const dept = this.departments.find(d => d.id === id);
    if (!dept) return;

    this.currentDepartment = dept;
    document.getElementById('modalDepartmentTitle').textContent = 'Edit Department';
    document.getElementById('departmentId').value = dept.id;
    document.getElementById('departmentName').value = dept.name;
    document.getElementById('departmentDescription').value = dept.description || '';
    document.getElementById('departmentStatus').checked = dept.status !== false;
    
    this.showModal('departmentModal');
  }

  async saveDepartment() {
    const id = document.getElementById('departmentId').value;
    const name = document.getElementById('departmentName').value.trim();
    const description = document.getElementById('departmentDescription').value.trim();
    const status = document.getElementById('departmentStatus').checked;

    // Validate
    if (!name) {
      this.showNotification('Department name is required', 'error');
      return;
    }

    try {
      if (id) {
        // Update existing
        const index = this.departments.findIndex(d => d.id === parseInt(id));
        if (index !== -1) {
          this.departments[index] = { 
            ...this.departments[index], 
            name, 
            description, 
            status 
          };
        }
        this.showNotification('Department updated successfully');
      } else {
        // Create new
        const newId = Math.max(0, ...this.departments.map(d => d.id)) + 1;
        const newDept = { 
          id: newId, 
          name, 
          description, 
          status 
        };
        this.departments.push(newDept);
        this.showNotification('Department added successfully');
      }

      this.closeModal('departmentModal');
      this.renderDepartments();
    } catch (error) {
      console.error('Error saving department:', error);
      this.showNotification('Failed to save department', 'error');
    }
  }

  async confirmDelete(id) {
    if (!confirm('Are you sure you want to delete this department? This action cannot be undone.')) {
      return;
    }

    try {
      this.departments = this.departments.filter(d => d.id !== id);
      this.renderDepartments();
      this.showNotification('Department deleted successfully');
    } catch (error) {
      console.error('Error deleting department:', error);
      this.showNotification('Failed to delete department', 'error');
    }
  }

  showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'block';
      document.body.style.overflow = 'hidden';
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'none';
      document.body.style.overflow = 'auto';
    }
  }

  escapeHtml(unsafe) {
    return unsafe
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  showNotification(message, type = 'success') {
    // You can implement a proper notification system here
    alert(`${type.toUpperCase()}: ${message}`);
  }
}

class SystemRoleManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.initializeEventListeners();
    this.loadRoles();
  }

  initializeEventListeners() {
    // Add New Role Button
    document.getElementById('addRoleBtn')?.addEventListener('click', () => this.showAddModal());
    
    // Role Form Submission
    document.getElementById('roleForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveRole();
    });

    // Modal Close Buttons
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.addEventListener('click', () => this.closeModal('roleModal'));
    });
  }

  async loadRoles() {
    try {
      // In a real app, you would fetch this from your API
      // const response = await fetch('/api/roles');
      // this.roles = await response.json();
      
      // For demo purposes, using mock data
      this.roles = [
        { 
          id: 1, 
          name: 'Administrator', 
          key: 'admin', 
          description: 'Full system access', 
          status: true,
          permissions: {
            userView: true,
            userEdit: true,
            settingsView: true,
            settingsEdit: true
          }
        },
        { 
          id: 2, 
          name: 'Manager', 
          key: 'manager', 
          description: 'Department manager', 
          status: true,
          permissions: {
            userView: true,
            userEdit: false,
            settingsView: true,
            settingsEdit: false
          }
        },
        { 
          id: 3, 
          name: 'User', 
          key: 'user', 
          description: 'Standard user', 
          status: true,
          permissions: {
            userView: false,
            userEdit: false,
            settingsView: false,
            settingsEdit: false
          }
        },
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
        <td><span class="status-badge ${role.status ? 'active' : 'inactive'}">
          ${role.status ? 'Active' : 'Inactive'}
        </span></td>
        <td class="actions">
          <button class="btn-icon edit-btn" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn-icon delete-btn" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');

    // Add event listeners to action buttons
    tbody.querySelectorAll('.edit-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.getAttribute('data-id'));
        this.editRole(id);
      });
    });

    tbody.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.currentTarget.getAttribute('data-id'));
        this.confirmDelete(id);
      });
    });
  }

  showAddModal() {
    this.currentRole = null;
    document.getElementById('modalRoleTitle').textContent = 'Add System Role';
    document.getElementById('roleForm').reset();
    document.getElementById('roleId').value = '';
    document.getElementById('roleStatus').checked = true;
    
    // Reset permission checkboxes
    document.querySelectorAll('#roleForm input[type="checkbox"]').forEach(checkbox => {
      checkbox.checked = false;
    });
    
    this.showModal('roleModal');
  }

  editRole(id) {
    const role = this.roles.find(r => r.id === id);
    if (!role) return;

    this.currentRole = role;
    document.getElementById('modalRoleTitle').textContent = 'Edit System Role';
    document.getElementById('roleId').value = role.id;
    document.getElementById('roleName').value = role.name;
    document.getElementById('roleKey').value = role.key;
    document.getElementById('roleDescription').value = role.description || '';
    document.getElementById('roleStatus').checked = role.status !== false;
    
    // Set permission checkboxes
    if (role.permissions) {
      Object.entries(role.permissions).forEach(([key, value]) => {
        const checkbox = document.getElementById(`perm${key.charAt(0).toUpperCase() + key.slice(1)}`);
        if (checkbox) {
          checkbox.checked = value;
        }
      });
    }
    
    this.showModal('roleModal');
  }

  async saveRole() {
    const id = document.getElementById('roleId').value;
    const name = document.getElementById('roleName').value.trim();
    const key = document.getElementById('roleKey').value.trim().toLowerCase();
    const description = document.getElementById('roleDescription').value.trim();
    const status = document.getElementById('roleStatus').checked;
    
    // Get permissions
    const permissions = {
      userView: document.getElementById('permUserView').checked,
      userEdit: document.getElementById('permUserEdit').checked,
      settingsView: document.getElementById('permSettingsView').checked,
      settingsEdit: document.getElementById('permSettingsEdit').checked
    };

    // Validate
    if (!name || !key) {
      this.showNotification('Role name and key are required', 'error');
      return;
    }

    // Validate key format (alphanumeric and underscores only)
    if (!/^[a-z0-9_]+$/.test(key)) {
      this.showNotification('Role key can only contain lowercase letters, numbers, and underscores', 'error');
      return;
    }

    // Check for duplicate key (case-insensitive)
    const existingRole = this.roles.find(r => 
      r.key.toLowerCase() === key.toLowerCase() && 
      (!id || r.id !== parseInt(id))
    );
    
    if (existingRole) {
      this.showNotification('A role with this key already exists', 'error');
      return;
    }

    try {
      if (id) {
        // Update existing
        const index = this.roles.findIndex(r => r.id === parseInt(id));
        if (index !== -1) {
          this.roles[index] = { 
            ...this.roles[index],
            name,
            key,
            description,
            status,
            permissions
          };
        }
        this.showNotification('Role updated successfully');
      } else {
        // Create new
        const newId = Math.max(0, ...this.roles.map(r => r.id)) + 1;
        const newRole = { 
          id: newId,
          name,
          key,
          description,
          status,
          permissions
        };
        this.roles.push(newRole);
        this.showNotification('Role added successfully');
      }

      this.closeModal('roleModal');
      this.renderRoles();
    } catch (error) {
      console.error('Error saving role:', error);
      this.showNotification('Failed to save role', 'error');
    }
  }

  async confirmDelete(id) {
    if (id === 1) {
      this.showNotification('Cannot delete the default administrator role', 'error');
      return;
    }

    if (!confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
      return;
    }

    try {
      this.roles = this.roles.filter(r => r.id !== id);
      this.renderRoles();
      this.showNotification('Role deleted successfully');
    } catch (error) {
      console.error('Error deleting role:', error);
      this.showNotification('Failed to delete role', 'error');
    }
  }

  showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'block';
      document.body.style.overflow = 'hidden';
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.style.display = 'none';
      document.body.style.overflow = 'auto';
    }
  }

  escapeHtml(unsafe) {
    return unsafe
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  showNotification(message, type = 'success') {
    // You can implement a proper notification system here
    alert(`${type.toUpperCase()}: ${message}`);
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Initialize Department Manager if on departments page
  if (document.getElementById('departments')) {
    window.departmentManager = new DepartmentManager();
  }
  
  // Initialize System Role Manager if on system-roles page
  if (document.getElementById('system-roles')) {
    window.roleManager = new SystemRoleManager();
  }
});
