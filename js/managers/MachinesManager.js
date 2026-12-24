import { BaseFactoryAwareManager } from './BaseFactoryAwareManager.js';
import { supabase } from '../config.js';

export class MachinesManager extends BaseFactoryAwareManager {
  constructor() {
    super('machines');
    this.initializeEventListeners();
  }

  initializeEventListeners() {
    // Add machine form submission
    const addMachineForm = document.getElementById('addMachineForm');
    if (addMachineForm) {
      addMachineForm.addEventListener('submit', (e) => this.handleAddMachine(e));
    }

    // Edit/delete machine click handlers
    document.addEventListener('click', (e) => {
      if (e.target.closest('.edit-machine')) {
        this.handleEditMachine(e);
      } else if (e.target.closest('.delete-machine')) {
        this.handleDeleteMachine(e);
      } else if (e.target.closest('.view-machine-details')) {
        this.handleViewDetails(e);
      }
    });
  }

  async handleAddMachine(e) {
    e.preventDefault();
    
    if (!this.factoryId) {
      this.showToast('Please select a factory first', 'error');
      return;
    }

    const formData = new FormData(e.target);
    const machineData = {
      name: formData.get('name'),
      code: formData.get('code'),
      model: formData.get('model'),
      serial_number: formData.get('serial_number'),
      manufacturer: formData.get('manufacturer'),
      installation_date: formData.get('installation_date'),
      last_maintenance_date: formData.get('last_maintenance_date'),
      status: formData.get('status') || 'operational',
      department_id: formData.get('department_id'),
      factory_id: this.factoryId,
      is_active: formData.get('is_active') === 'on',
      notes: formData.get('notes'),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { data, error } = await supabase
        .from('machines')
        .insert([machineData])
        .select();

      if (error) throw error;

      this.showToast('Machine added successfully');
      this.loadItems();
      e.target.reset();
      
      // Close modal if using one
      const modal = bootstrap.Modal.getInstance(document.getElementById('addMachineModal'));
      if (modal) modal.hide();
    } catch (error) {
      console.error('Error adding machine:', error);
      this.showToast(`Error adding machine: ${error.message}`, 'error');
    }
  }

  async handleEditMachine(e) {
    const machineId = e.target.closest('.edit-machine')?.dataset?.id;
    if (!machineId) return;

    try {
      const { data: machine, error } = await supabase
        .from('machines')
        .select('*')
        .eq('id', machineId)
        .single();

      if (error) throw error;
      
      // Populate form with machine data
      const form = document.getElementById('editMachineForm');
      if (form) {
        // Set all form fields
        Object.keys(machine).forEach(key => {
          if (form.elements[key]) {
            if (form.elements[key].type === 'checkbox') {
              form.elements[key].checked = machine[key];
            } else {
              form.elements[key].value = machine[key] || '';
            }
          }
        });
        
        // Show the edit modal
        const modal = new bootstrap.Modal(document.getElementById('editMachineModal'));
        modal.show();
      }
    } catch (error) {
      console.error('Error editing machine:', error);
      this.showToast('Error loading machine details', 'error');
    }
  }

  async handleDeleteMachine(e) {
    const machineId = e.target.closest('.delete-machine')?.dataset?.id;
    if (!machineId || !confirm('Are you sure you want to delete this machine?')) return;

    try {
      const { error } = await supabase
        .from('machines')
        .delete()
        .eq('id', machineId);

      if (error) throw error;

      this.showToast('Machine deleted successfully');
      this.loadItems();
    } catch (error) {
      console.error('Error deleting machine:', error);
      this.showToast(`Error deleting machine: ${error.message}`, 'error');
    }
  }

  async handleViewDetails(e) {
    const machineId = e.target.closest('.view-machine-details')?.dataset?.id;
    if (!machineId) return;

    try {
      // You can implement a detailed view or redirect to a details page
      // For now, we'll just show an alert with basic info
      const { data: machine, error } = await supabase
        .from('machines')
        .select('*')
        .eq('id', machineId)
        .single();

      if (error) throw error;

      // Show details in a modal or alert
      alert(`Machine Details:\nName: ${machine.name}\nModel: ${machine.model}\nStatus: ${machine.status}`);
    } catch (error) {
      console.error('Error viewing machine details:', error);
      this.showToast('Error loading machine details', 'error');
    }
  }

  getStatusBadgeClass(status) {
    switch (status?.toLowerCase()) {
      case 'operational':
        return 'bg-success';
      case 'maintenance':
        return 'bg-warning text-dark';
      case 'out_of_service':
        return 'bg-danger';
      default:
        return 'bg-secondary';
    }
  }

  getStatusDisplayText(status) {
    return status
      ? status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
      : 'Unknown';
  }

  renderItems() {
    const container = document.getElementById('machinesTableBody');
    if (!container) return;

    if (this.items.length === 0) {
      container.innerHTML = `
        <tr>
          <td colspan="6" class="text-center">
            No machines found for the selected factory.
          </td>
        </tr>`;
      return;
    }

    container.innerHTML = this.items.map(machine => {
      const statusClass = this.getStatusBadgeClass(machine.status);
      const statusText = this.getStatusDisplayText(machine.status);
      
      return `
        <tr>
          <td>${machine.name || 'Unnamed Machine'}</td>
          <td>${machine.code || 'N/A'}</td>
          <td>${machine.model || 'N/A'}</td>
          <td>${machine.department_name || 'No Department'}</td>
          <td>
            <span class="badge ${statusClass}">${statusText}</span>
          </td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary view-machine-details" data-id="${machine.id}" title="View Details">
              <i class="fas fa-eye"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary edit-machine" data-id="${machine.id}" title="Edit">
              <i class="fas fa-edit"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger delete-machine" data-id="${machine.id}" title="Delete">
              <i class="fas fa-trash"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  if (document.getElementById('machinesTableBody')) {
    new MachinesManager();
  }
});
