import { BaseFactoryAwareManager } from './BaseFactoryAwareManager.js';
import { supabase } from '../config.js';

export class RolesManager extends BaseFactoryAwareManager {
  constructor() {
    super('roles');
    this.initializeEventListeners();
  }

  initializeEventListeners() {
    // Add role form submission
    const addRoleForm = document.getElementById('addRoleForm');
    if (addRoleForm) {
      addRoleForm.addEventListener('submit', (e) => this.handleAddRole(e));
    }

    // Edit/delete role click handlers
    document.addEventListener('click', (e) => {
      if (e.target.closest('.edit-role')) {
        this.handleEditRole(e);
      } else if (e.target.closest('.delete-role')) {
        this.handleDeleteRole(e);
      }
    });
  }

  async handleAddRole(e) {
    e.preventDefault();
    
    if (!this.factoryId) {
      this.showToast('Please select a factory first', 'error');
      return;
    }

    const formData = new FormData(e.target);
    const roleData = {
      name: formData.get('name'),
      description: formData.get('description'),
      permissions: JSON.parse(formData.get('permissions') || '[]'),
      factory_id: this.factoryId,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { data, error } = await supabase
        .from('roles')
        .insert([roleData])
        .select();

      if (error) throw error;

      this.showToast('Role added successfully');
      this.loadItems();
      e.target.reset();
      
      // Close modal if using one
      const modal = bootstrap.Modal.getInstance(document.getElementById('addRoleModal'));
      if (modal) modal.hide();
    } catch (error) {
      console.error('Error adding role:', error);
      this.showToast(`Error adding role: ${error.message}`, 'error');
    }
  }

  async handleEditRole(e) {
    const roleId = e.target.closest('.edit-role')?.dataset?.id;
    if (!roleId) return;

    try {
      const { data: role, error } = await supabase
        .from('roles')
        .select('*')
        .eq('id', roleId)
        .single();

      if (error) throw error;
      
      // Populate form with role data
      const form = document.getElementById('editRoleForm');
      if (form) {
        form.elements['id'].value = role.id;
        form.elements['name'].value = role.name || '';
        form.elements['description'].value = role.description || '';
        
        // Show the edit modal
        const modal = new bootstrap.Modal(document.getElementById('editRoleModal'));
        modal.show();
      }
    } catch (error) {
      console.error('Error editing role:', error);
      this.showToast('Error loading role details', 'error');
    }
  }

  async handleDeleteRole(e) {
    const roleId = e.target.closest('.delete-role')?.dataset?.id;
    if (!roleId || !confirm('Are you sure you want to delete this role?')) return;

    try {
      const { error } = await supabase
        .from('roles')
        .delete()
        .eq('id', roleId);

      if (error) throw error;

      this.showToast('Role deleted successfully');
      this.loadItems();
    } catch (error) {
      console.error('Error deleting role:', error);
      this.showToast(`Error deleting role: ${error.message}`, 'error');
    }
  }

  renderItems() {
    const container = document.getElementById('rolesTableBody');
    if (!container) return;

    if (this.items.length === 0) {
      container.innerHTML = `
        <tr>
          <td colspan="4" class="text-center">
            No roles found for the selected factory.
          </td>
        </tr>`;
      return;
    }

    container.innerHTML = this.items.map(role => `
      <tr>
        <td>${role.name || 'Unnamed Role'}</td>
        <td>${role.description || 'No description'}</td>
        <td>${role.permissions?.length || 0} permissions</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary edit-role" data-id="${role.id}">
            <i class="fas fa-edit"></i> Edit
          </button>
          <button class="btn btn-sm btn-outline-danger delete-role" data-id="${role.id}">
            <i class="fas fa-trash"></i> Delete
          </button>
        </td>
      </tr>
    `).join('');
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('rolesTableBody')) {
    new RolesManager();
  }
});
