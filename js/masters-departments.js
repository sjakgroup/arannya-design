// Import DepartmentsManager from the managers directory
import { DepartmentsManager } from './managers/DepartmentsManager.js';

// Initialize Departments Manager instance
let departmentsManager;

/**
 * Initialize the departments module when the DOM is fully loaded
 */
function initializeDepartments() {
  try {
    // Check if we're on the departments page
    const departmentsTab = document.getElementById('departments');
    if (!departmentsTab) {
      console.log('Departments tab not found, skipping initialization');
      return;
    }
    
    // Initialize the departments manager
    departmentsManager = new DepartmentsManager();
    console.log('DepartmentsManager initialized successfully');
    
    // Set up event listeners
    initializeEventListeners();
    
    // Load initial data if on the departments tab or if departments tab exists
    if (window.location.hash === '#departments' || 
        document.querySelector('.nav-link.active[data-bs-target="#departments"]') ||
        document.getElementById('departments')) {
      departmentsManager.loadItems();
    }
    
  } catch (error) {
    console.error('Failed to initialize DepartmentsManager:', error);
    
    // Show error to user
    const errorContainer = document.getElementById('departmentsError');
    if (errorContainer) {
      errorContainer.textContent = 'Failed to initialize departments. Please refresh the page.';
      errorContainer.style.display = 'block';
    }
  }
}

/**
 * Initialize event listeners for the departments module
 */
function initializeEventListeners() {
  console.log('Initializing department event listeners');
  
  // Handle tab change to departments
  const departmentsTab = document.querySelector('[data-bs-target="#departments"]');
  if (departmentsTab) {
    departmentsTab.addEventListener('shown.bs.tab', function () {
      console.log('Departments tab shown, refreshing data');
      if (departmentsManager) {
        departmentsManager.loadItems();
      }
    });
  }
  
  // Handle window hash change
  window.addEventListener('hashchange', function() {
    if (window.location.hash === '#departments' && departmentsManager) {
      departmentsManager.loadItems();
    }
  });
  
  // Handle refresh button click
  const refreshBtn = document.getElementById('refreshDepartments');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', function() {
      if (departmentsManager) {
        departmentsManager.loadItems();
      }
    });
  }
  
  // Handle add department button
  const setupAddButtonListener = () => {
    const addDepartmentBtn = document.getElementById('mastersAddDepartmentBtn');
    if (addDepartmentBtn) {
      // Remove existing listener if any
      const newBtn = addDepartmentBtn.cloneNode(true);
      addDepartmentBtn.parentNode.replaceChild(newBtn, addDepartmentBtn);
      
      // Add new listener
      newBtn.addEventListener('click', (e) => {
        e.preventDefault();
        console.log('Add Department button clicked');
        
        // Show the form container
        const formContainer = document.getElementById('mastersDepartmentFormContainer');
        if (formContainer) {
          console.log('Form container found, showing form');
          formContainer.style.display = 'block';
          formContainer.style.visibility = 'visible';
          
          // Reset form
          const form = document.getElementById('mastersDepartmentForm');
          if (form) {
            form.reset();
            document.getElementById('mastersDepartmentFormTitle').textContent = 'Add New Department';
            document.getElementById('mastersDepartmentId').value = '';
          }
          
          // Scroll to form
          formContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          console.error('Form container not found!');
        }
      });
      
      console.log('Add Department button listener attached');
    } else {
      console.error('Add Department button not found!');
    }
  };
  
  // Initial setup
  setupAddButtonListener();
  
  // Re-attach listener when tab becomes visible (handle tab switching)
  const departmentsTabElement = document.getElementById('departments');
  if (departmentsTabElement) {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'attributes' && 
            (mutation.attributeName === 'style' || mutation.attributeName === 'class')) {
          // Tab became visible, re-attach listeners
          if (departmentsTabElement.style.display !== 'none' || 
              departmentsTabElement.classList.contains('active')) {
            setTimeout(setupAddButtonListener, 100);
          }
        }
      });
    });
    
    observer.observe(departmentsTabElement, {
      attributes: true,
      attributeFilter: ['style', 'class']
    });
  }
  
  // Handle close form button
  const closeFormBtn = document.getElementById('closeMastersDepartmentForm');
  if (closeFormBtn) {
    closeFormBtn.addEventListener('click', () => {
      const formContainer = document.getElementById('mastersDepartmentFormContainer');
      if (formContainer) {
        formContainer.style.display = 'none';
      }
    });
  }
  
  // Handle cancel form button
  const cancelFormBtn = document.getElementById('mastersCancelDepartmentForm');
  if (cancelFormBtn) {
    cancelFormBtn.addEventListener('click', () => {
      const formContainer = document.getElementById('mastersDepartmentFormContainer');
      if (formContainer) {
        formContainer.style.display = 'none';
      }
    });
  }
  
  // Handle form submission
  const editForm = document.getElementById('editDepartmentForm');
  if (editForm) {
    editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (departmentsManager) {
        await departmentsManager.handleUpdateDepartment(e);
      }
    });
  }
  
  // Handle masters department form submission
  const mastersForm = document.getElementById('mastersDepartmentForm');
  if (mastersForm) {
    mastersForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      console.log('Masters department form submitted');
      
      if (!departmentsManager) {
        console.error('DepartmentsManager not initialized');
        return;
      }
      
      try {
        const formData = new FormData(mastersForm);
        const departmentId = document.getElementById('mastersDepartmentId').value;
        const departmentData = {
          name: document.getElementById('mastersDepartmentName').value,
          code: document.getElementById('mastersDepartmentCode').value,
          description: document.getElementById('mastersDepartmentDescription').value,
          is_active: document.getElementById('mastersDepartmentStatus').checked
        };
        
        console.log('Department data:', departmentData);
        
        if (departmentId) {
          // Update existing department
          await departmentsManager.updateItem(departmentId, departmentData);
        } else {
          // Create new department
          await departmentsManager.createItem(departmentData);
        }
        
        // Hide form and reload data
        document.getElementById('mastersDepartmentFormContainer').style.display = 'none';
        await departmentsManager.loadItems();
        
      } catch (error) {
        console.error('Error saving department:', error);
        alert('Error saving department: ' + error.message);
      }
    });
  }
  
  // Handle delete confirmation
  const confirmDeleteBtn = document.getElementById('confirmDeleteDepartment');
  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener('click', function() {
      const departmentId = this.getAttribute('data-department-id');
      if (departmentId && departmentsManager) {
        departmentsManager.deleteDepartment(departmentId);
      }
      
      // Hide the modal
      const modal = bootstrap.Modal.getInstance(document.getElementById('confirmDeleteModal'));
      if (modal) {
        modal.hide();
      }
    });
  }
}

/**
 * Initialize when DOM is fully loaded
 */
function initializeDepartmentsManager() {
  // Check if we're on a page that uses departments
  if (document.getElementById('departments') || document.querySelector('[data-module="departments"]')) {
    initializeDepartments();
  }
}

// Start initialization when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeDepartmentsManager);

// Export for testing/development
window.departmentsManager = departmentsManager;

// Global functions for department actions
window.editDepartment = function(departmentId) {
  console.log('Editing department:', departmentId);
  if (!departmentsManager) {
    console.error('DepartmentsManager not initialized');
    return;
  }
  
  const department = departmentsManager.items.find(d => d.id === departmentId);
  if (!department) {
    console.error('Department not found:', departmentId);
    return;
  }
  
  // Show form with department data
  const formContainer = document.getElementById('mastersDepartmentFormContainer');
  if (formContainer) {
    formContainer.style.display = 'block';
    
    // Fill form with department data
    document.getElementById('mastersDepartmentFormTitle').textContent = 'Edit Department';
    document.getElementById('mastersDepartmentId').value = department.id;
    document.getElementById('mastersDepartmentName').value = department.name || '';
    document.getElementById('mastersDepartmentCode').value = department.code || '';
    document.getElementById('mastersDepartmentDescription').value = department.description || '';
    document.getElementById('mastersDepartmentStatus').checked = department.is_active !== false;
  }
};

window.deleteDepartment = function(departmentId) {
  console.log('Deleting department:', departmentId);
  if (!departmentsManager) {
    console.error('DepartmentsManager not initialized');
    return;
  }
  
  if (confirm('Are you sure you want to delete this department? This action cannot be undone.')) {
    departmentsManager.deleteItem(departmentId)
      .then(() => {
        console.log('Department deleted successfully');
        departmentsManager.loadItems();
      })
      .catch(error => {
        console.error('Error deleting department:', error);
        alert('Error deleting department: ' + error.message);
      });
  }
};
