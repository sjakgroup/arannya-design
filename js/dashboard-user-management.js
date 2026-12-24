import { UserManagementService } from './services/user-management-service.js';
import { supabase } from './config.js';

document.addEventListener('DOMContentLoaded', async function() {
    // Get the current user
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    
    // Find the add user form
    const addUserForm = document.getElementById('addUserForm');
    
    if (addUserForm) {
        addUserForm.addEventListener('submit', handleAddUser);
    }
    
    async function handleAddUser(event) {
        event.preventDefault();
        
        const form = event.target;
        const submitBtn = form.querySelector('button[type="submit"]');
        const originalBtnText = submitBtn.innerHTML;
        
        try {
            // Show loading state
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Creating...';
            
            // Get form data
            const formData = new FormData(form);
            const userData = {
                firstName: formData.get('firstName'),
                lastName: formData.get('lastName'),
                email: formData.get('email'),
                password: formData.get('password'),
                role: formData.get('systemRole') || 'user',
                phone: formData.get('phone') || null,
                companyId: formData.get('companyId') || currentUser.user_metadata?.company_id,
                createdBy: currentUser.id
            };
            
            // Get selected factories
            const factoryCheckboxes = document.querySelectorAll('input[name="factories"]:checked');
            if (factoryCheckboxes.length > 0) {
                userData.factories = Array.from(factoryCheckboxes).map(cb => cb.value);
            }
            
            // Create user using UserManagementService
            const { success, data: newUser, error } = await UserManagementService.createUser(userData);
            
            if (!success) {
                throw new Error(error || 'Failed to create user');
            }
            
            // Show success message
            showToast('User created successfully!', 'success');
            
            // Reset form
            form.reset();
            
            // Reload users list
            if (window.loadUsers) {
                await window.loadUsers();
            }
            
            // Close modal if open
            const modal = bootstrap.Modal.getInstance(document.getElementById('userModal'));
            if (modal) {
                modal.hide();
            }
            
        } catch (error) {
            console.error('Error creating user:', error);
            showToast(error.message || 'Failed to create user. Please try again.', 'error');
        } finally {
            // Reset button state
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnText;
        }
    }
    
    function showToast(message, type = 'success') {
        // Create toast element
        const toastContainer = document.getElementById('toastContainer') || createToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast show align-items-center text-white bg-${type} border-0`;
        toast.setAttribute('role', 'alert');
        toast.setAttribute('aria-live', 'assertive');
        toast.setAttribute('aria-atomic', 'true');
        
        toast.innerHTML = `
            <div class="d-flex">
                <div class="toast-body">
                    ${message}
                </div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
            </div>
        `;
        
        toastContainer.appendChild(toast);
        
        // Auto-remove toast after 5 seconds
        setTimeout(() => {
            toast.remove();
        }, 5000);
    }
    
    function createToastContainer() {
        const container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'position-fixed bottom-0 end-0 p-3';
        container.style.zIndex = '1100';
        document.body.appendChild(container);
        return container;
    }
});
