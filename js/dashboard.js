// Dashboard Application
import { supabase, TABLES } from './config.js';

// Global state
const appState = {
  currentFactory: {
    id: null,
    name: null,
    canManage: false
  },
  isLoading: false,
  lastSubmissionTime: 0
};

// Initialize the application
function initDashboard() {
  console.log('Initializing dashboard...');
  
  // Initialize modules
  initNavigation();
  initUserManagement();
  initEventListeners();
  
  // Load initial data
  loadInitialData();
}

// Initialize navigation
function initNavigation() {
  console.log('Initializing navigation...');
  
  // Handle section navigation - updated to match HTML structure
  document.querySelectorAll('.nav-item[data-section]').forEach(link => {
    link.addEventListener('click', function(e) {
      e.preventDefault();
      const sectionId = this.getAttribute('data-section');
      showSection(sectionId);
    });
  });
  
  // Handle tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function() {
      const tabId = this.getAttribute('data-tab');
      switchTab(tabId);
    });
  });
}

// Initialize user management
function initUserManagement() {
  console.log('Initializing user management...');
  
  const addUserBtn = document.getElementById('addUserBtn');
  const cancelAddUser = document.getElementById('cancelAddUser');
  const cancelFormBtn = document.getElementById('cancelForm');
  const addUserForm = document.getElementById('addUserForm');
  
  if (addUserBtn) {
    addUserBtn.addEventListener('click', showAddUserForm);
  }
  
  if (cancelAddUser) {
    cancelAddUser.addEventListener('click', showUserList);
  }
  
  if (cancelFormBtn) {
    cancelFormBtn.addEventListener('click', showUserList);
  }
  
  if (addUserForm) {
    addUserForm.addEventListener('submit', handleAddUser);
  }
}

// Initialize event listeners
function initEventListeners() {
  console.log('Initializing event listeners...');
  
  // Add any global event listeners here
  document.addEventListener('click', function(e) {
    // Handle global click events
    if (e.target.matches('.logout-btn')) {
      handleLogout(e);
    }
  });
}

// Load initial data
async function loadInitialData() {
  console.log('Loading initial data...');
  
  try {
    // Load factories
    await loadFactories();
    
    // Load users if on user management page
    if (document.getElementById('userListView')) {
      await loadUsers();
    }
  } catch (error) {
    console.error('Error loading initial data:', error);
    showToast('Failed to load initial data', 'error');
  }
}

// Show a specific section
function showSection(sectionId) {
  // Hide all sections
  document.querySelectorAll('.content-section').forEach(section => {
    section.style.display = 'none';
  });
  
  // Show the selected section
  const section = document.getElementById(sectionId + '-section');
  if (section) {
    section.style.display = 'block';
  }
  
  // Update active nav item - updated to match HTML structure
  document.querySelectorAll('.nav-item').forEach(link => {
    link.classList.remove('active');
    if (link.getAttribute('data-section') === sectionId) {
      link.classList.add('active');
    }
  });
}

// Switch tabs within a section
function switchTab(tabId) {
  // Hide all tab panes
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.remove('active');
  });
  
  // Show the selected tab pane
  const tabPane = document.getElementById(tabId);
  if (tabPane) {
    tabPane.classList.add('active');
  }
  
  // Update active tab button
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('data-tab') === tabId) {
      btn.classList.add('active');
    }
  });
}

// Show add user form
function showAddUserForm() {
  const userListView = document.getElementById('userListView');
  const addUserFormView = document.getElementById('addUserFormView');
  
  if (userListView && addUserFormView) {
    userListView.style.display = 'none';
    addUserFormView.style.display = 'block';
  }
}

// Show user list
function showUserList() {
  const userListView = document.getElementById('userListView');
  const addUserFormView = document.getElementById('addUserFormView');
  
  if (userListView && addUserFormView) {
    userListView.style.display = 'block';
    addUserFormView.style.display = 'none';
  }
}

// Handle add user form submission
async function handleAddUser(event) {
  event.preventDefault();
  
  const form = event.target;
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn.innerHTML;
  
  // Disable submit button to prevent double submission
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Creating...';
  
  try {
    // Get form data
    const formData = new FormData(form);
    const email = formData.get('email')?.trim();
    const password = formData.get('password');
    const firstName = formData.get('firstName')?.trim();
    const lastName = formData.get('lastName')?.trim();
    const phone = formData.get('phone')?.trim();
    const systemRole = formData.get('systemRole');
    
    // Validate form data
    if (!email || !password || !firstName || !lastName || !systemRole) {
      throw new Error('Please fill in all required fields');
    }
    
    // Create user using Supabase Admin API
    const { data: newUser, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
        full_name: `${firstName} ${lastName}`,
        phone: phone || null,
        role: systemRole
      }
    });
    
    if (error) throw error;
    
    // Show success message
    showToast('User created successfully!', 'success');
    
    // Reset form and show user list
    form.reset();
    showUserList();
    
    // Refresh user list
    if (typeof loadUsers === 'function') {
      await loadUsers();
    }
    
  } catch (error) {
    console.error('Error creating user:', error);
    showToast(error.message || 'Failed to create user', 'error');
  } finally {
    // Re-enable submit button
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalBtnText;
  }
}

// Show toast notification
function showToast(message, type = 'info') {
  const toastContainer = document.getElementById('toastContainer') || createToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast show align-items-center text-white bg-${type} border-0`;
  toast.setAttribute('role','alert');
  toast.setAttribute('aria-live','assertive');
  toast.setAttribute('aria-atomic','true');
  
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

// Create toast container if it doesn't exist
function createToastContainer() {
  const container = document.createElement('div');
  container.id = 'toastContainer';
  container.className = 'position-fixed bottom-0 end-0 p-3';
  container.style.zIndex = '1100';
  document.body.appendChild(container);
  return container;
}

// Handle logout
async function handleLogout(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    
    // Redirect to login page
    window.location.href = 'index.html';
  } catch (error) {
    console.error('Error signing out:', error);
    showToast('Failed to sign out. Please try again.', 'error');
  }
}

// Initialize the application when the DOM is fully loaded
document.addEventListener('DOMContentLoaded', initDashboard);

// Export functions that need to be called from HTML
export { showAddUserForm, showUserList, handleAddUser, handleLogout };

// Load users function (to be implemented)
async function loadUsers() {
  // Implementation for loading users
  console.log('Loading users...');
}

// Load factories function (to be implemented)
async function loadFactories() {
  // Implementation for loading factories
  console.log('Loading factories...');
}
