// Departments System Roles Management
class DeptSystemRolesManager {
  constructor() {
    this.roles = [];
    this.currentRole = null;
    this.departments = [];
    this.systemRoles = [];
    this.initializeEventListeners();
    this.loadInitialData();
  }

  async loadInitialData() {
    try {
      // Load departments
      const { data: deptData, error: deptError } = await supabase
        .from('departments')
        .select('id, name, code')
        .order('name', { ascending: true });
      
      if (deptError) throw deptError;
      this.departments = deptData;

      // Load system roles
      const { data: rolesData, error: rolesError } = await supabase
        .from('roles')
        .select('id, name, key')
        .order('name', { ascending: true });
      
      if (rolesError) throw rolesError;
      this.systemRoles = rolesData;

      // Load department roles
      await this.loadDepartmentRoles();
      
    } catch (error) {
      console.error('Error loading initial data:', error);
      this.showNotification('Error loading data: ' + error.message, 'error');
    }
  }

  async loadDepartmentRoles() {
    try {
      const { data, error } = await supabase
        .from('department_roles_view')
        .select('*')
        .order('department_name, role_name', { ascending: true });
      
      if (error) throw error;
      
      this.roles = data || [];
      this.renderDepartmentRoles();
      
    } catch (error) {
      console.error('Error loading department roles:', error);
      this.showNotification('Error loading department roles: ' + error.message, 'error');
    }
  }

  initializeEventListeners() {
    // Add Department Role Button
    document.getElementById('addDeptSystemRoleBtn')?.addEventListener('click', () => this.showAddForm());
    
    // Form Submission
    const form = document.getElementById('deptRoleForm');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveDepartmentRole();
      });
    }

    // Cancel Button
    document.getElementById('cancelDeptRoleForm')?.addEventListener('click', () => this.hideForm());
  }

  showAddForm(role = null) {
    this.currentRole = role;
    const modal = document.getElementById('deptRoleModal');
    const form = document.getElementById('deptRoleForm');
    
    if (!modal || !form) return;
    
    // Reset form
    form.reset();
    
    // Populate department dropdown
    const deptSelect = form.querySelector('#deptId');
    if (deptSelect) {
      deptSelect.innerHTML = '<option value="">Select Department</option>';
      this.departments.forEach(dept => {
        const option = document.createElement('option');
        option.value = dept.id;
        option.textContent = `${dept.code} - ${dept.name}`;
        if (role && role.department_id === dept.id) option.selected = true;
        deptSelect.appendChild(option);
      });
    }
    
    // Populate roles dropdown
    const roleSelect = form.querySelector('#roleId');
    if (roleSelect) {
      roleSelect.innerHTML = '<option value="">Select Role</option>';
      this.systemRoles.forEach(roleItem => {
        const option = document.createElement('option');
        option.value = roleItem.id;
        option.textContent = `${roleItem.key} - ${roleItem.name}`;
        if (role && role.role_id === roleItem.id) option.selected = true;
        roleSelect.appendChild(option);
      });
    }
    
    // Set form values if editing
    if (role) {
      form.querySelector('#description').value = role.description || '';
      form.querySelector('#isActive').checked = role.is_active !== false;
      document.getElementById('modalDeptRoleTitle').textContent = 'Edit Department Role';
    } else {
      document.getElementById('modalDeptRoleTitle').textContent = 'Add Department Role';
    }
    
    // Show modal
    modal.style.display = 'block';
  }

  hideForm() {
    const modal = document.getElementById('deptRoleModal');
    if (modal) modal.style.display = 'none';
  }

  async saveDepartmentRole() {
    const form = document.getElementById('deptRoleForm');
    if (!form) return;
    
    const formData = {
      department_id: form.deptId.value,
      role_id: form.roleId.value,
      description: form.description.value,
      is_active: form.isActive.checked,
    };
    
    // Basic validation
    if (!formData.department_id || !formData.role_id) {
      this.showNotification('Please select both department and role', 'error');
      return;
    }
    
    try {
      if (this.currentRole) {
        // Update existing role
        const { error } = await supabase
          .from('department_roles')
          .update({
            ...formData,
            updated_at: new Date().toISOString()
          })
          .eq('id', this.currentRole.id);
          
        if (error) throw error;
        this.showNotification('Department role updated successfully', 'success');
      } else {
        // Create new role
        const { error } = await supabase
          .from('department_roles')
          .insert([{
            ...formData,
            created_by: (await supabase.auth.getUser()).data.user?.id
          }]);
          
        if (error) throw error;
        this.showNotification('Department role created successfully', 'success');
      }
      
      // Refresh the list and close the form
      await this.loadDepartmentRoles();
      this.hideForm();
      
    } catch (error) {
      console.error('Error saving department role:', error);
      this.showNotification('Error saving department role: ' + error.message, 'error');
    }
  }

  async deleteDepartmentRole(id) {
    if (!confirm('Are you sure you want to delete this department role?')) return;
    
    try {
      const { error } = await supabase
        .from('department_roles')
        .delete()
        .eq('id', id);
        
      if (error) throw error;
      
      this.showNotification('Department role deleted successfully', 'success');
      await this.loadDepartmentRoles();
      
    } catch (error) {
      console.error('Error deleting department role:', error);
      this.showNotification('Error deleting department role: ' + error.message, 'error');
    }
  }

  renderDepartmentRoles() {
    const tbody = document.getElementById('deptSystemRolesTableBody');
    if (!tbody) return;
    
    if (this.roles.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">No department roles found</td></tr>';
      return;
    }
    
    tbody.innerHTML = this.roles.map(role => `
      <tr>
        <td>
          <div class="d-flex align-items-center">
            <div>
              <div class="fw-semibold">${role.department_name}</div>
              <div class="text-muted small">${role.department_code || ''}</div>
            </div>
          </div>
        </td>
        <td>
          <div class="fw-semibold">${role.role_name}</div>
          <div class="text-muted small">${role.role_key || ''}</div>
        </td>
        <td>${role.description || '-'}</td>
        <td class="text-center">
          <span class="badge ${role.is_active ? 'bg-success' : 'bg-secondary'}">
            ${role.is_active ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="text-center">
          <button class="btn btn-sm btn-icon edit-dept-role" data-id="${role.id}" title="Edit">
            <i class="fas fa-edit"></i>
          </button>
          <button class="btn btn-sm btn-icon text-danger delete-dept-role" data-id="${role.id}" title="Delete">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
    
    // Add event listeners to the new buttons
    document.querySelectorAll('.edit-dept-role').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        const role = this.roles.find(r => r.id === id);
        if (role) this.showAddForm(role);
      });
    });
    
    document.querySelectorAll('.delete-dept-role').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        this.deleteDepartmentRole(id);
      });
    });
  }

  showNotification(message, type = 'info') {
    // You can use any notification library or a simple alert for now
    alert(`[${type.toUpperCase()}] ${message}`);
    // In a real app, you might use something like:
    // Toastify({
    //   text: message,
    //   className: type,
    //   gravity: 'top',
    //   position: 'right',
    //   duration: 3000
    // }).showToast();
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // DISABLED: Department System Roles tab has been removed
  // Initialize Dept System Roles Manager if we're on Masters page with dept system roles
  // if (document.getElementById('dept-system-roles')) {
  //   window.deptSystemRolesManager = new DeptSystemRolesManager();
  // }
});
