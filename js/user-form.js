import { supabase } from './config.js';

class UserFormManager {
    constructor() {
        this.departments = [];
        this.systemRoles = [];
        this.initialize();
    }

    async initialize() {
        await this.loadDepartments();
        await this.loadSystemRoles();
        this.initializeEventListeners();
    }

    async loadDepartments() {
        try {
            const { data, error } = await supabase
                .from('departments')
                .select('id, name, code')
                .order('name');

            if (error) throw error;
            
            this.departments = data || [];
            this.populateDepartmentDropdown();
            
        } catch (error) {
            console.error('Error loading departments:', error);
            this.showNotification('Failed to load departments', 'error');
        }
    }

    async loadSystemRoles() {
        try {
            const { data, error } = await supabase
                .from('system_roles')
                .select('id, name, key')
                .order('name');

            if (error) throw error;
            
            this.systemRoles = data || [];
            this.populateSystemRolesDropdown();
            
        } catch (error) {
            console.error('Error loading system roles:', error);
            this.showNotification('Failed to load system roles', 'error');
        }
    }

    populateDepartmentDropdown() {
        const select = document.getElementById('userDepartment');
        if (!select) return;

        // Clear existing options except the first one
        select.innerHTML = '<option value="">Select Department</option>';

        // Add departments to the dropdown
        this.departments.forEach(dept => {
            const option = document.createElement('option');
            option.value = dept.id;
            option.textContent = `${dept.code} - ${dept.name}`;
            select.appendChild(option);
        });
    }

    populateSystemRolesDropdown() {
        const select = document.getElementById('userSystemRole');
        if (!select) return;

        // Clear existing options except the first one
        select.innerHTML = '<option value="">Select Role</option>';

        // Add system roles to the dropdown
        this.systemRoles.forEach(role => {
            const option = document.createElement('option');
            option.value = role.id;
            option.textContent = role.name;
            select.appendChild(option);
        });
    }

    initializeEventListeners() {
        // Add any additional event listeners here
        const addUserForm = document.getElementById('addUserForm');
        if (addUserForm) {
            addUserForm.addEventListener('submit', (e) => this.handleFormSubmit(e));
        }
    }

    async handleFormSubmit(e) {
        e.preventDefault();
        
        const form = e.target;
        const formData = new FormData(form);
        
        try {
            // Get the form data
            const userData = {
                first_name: formData.get('firstName'),
                last_name: formData.get('lastName'),
                email: formData.get('email'),
                phone: formData.get('phone'),
                department_id: formData.get('department'),
                role_id: formData.get('systemRole'),
                password: formData.get('password'),
                // Add other fields as needed
            };

            // TODO: Add validation
            
            // TODO: Submit to Supabase
            console.log('Form submitted:', userData);
            this.showNotification('User created successfully!', 'success');
            form.reset();
            
        } catch (error) {
            console.error('Error submitting form:', error);
            this.showNotification(error.message || 'Failed to create user', 'error');
        }
    }

    showNotification(message, type = 'info') {
        // You can implement a notification system here
        alert(`${type.toUpperCase()}: ${message}`);
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.userFormManager = new UserFormManager();
});
