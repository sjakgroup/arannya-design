// Import Supabase client
import { supabase } from './config.js';

export async function showAddUserForm() {
  console.log("showAddUserForm called");

  // Hide the user list view and show the form view
  const listView = document.getElementById("userListView");
  const formView = document.getElementById("addUserFormView");
  
  if (!formView) {
    console.error("❌ addUserFormView not found in DOM");
    return;
  }

  // Show the form and hide the list
  if (listView) listView.style.display = 'none';
  formView.style.display = 'block';

  // Set up the cancel button
  const cancelBtn = formView.querySelector("#cancelAddUser");
  if (cancelBtn) {
    cancelBtn.addEventListener("click", () => {
      if (listView) listView.style.display = 'block';
      formView.style.display = 'none';
    });
  }

  // Set up the form submission
  const form = formView.querySelector("#addUserForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      
      const firstName = document.getElementById("userFirstName")?.value.trim();
      const lastName = document.getElementById("userLastName")?.value.trim();
      const email = document.getElementById("userEmail")?.value.trim();
      const phone = document.getElementById("userPhone")?.value.trim();
      const role = document.getElementById("userRole")?.value || 'user';

      console.log("Creating user:", { firstName, lastName, email, phone, role });
      
      try {
        // TODO: Replace with your actual Supabase user creation logic
        // const { data, error } = await supabase.auth.admin.createUser({
        //   email: email,
        //   password: 'temporary-password',
        //   email_confirm: true,
        //   user_metadata: { 
        //     firstName, 
        //     lastName, 
        //     phone, 
        //     role,
        //     fullName: `${firstName} ${lastName}`.trim()
        //   }
        // });
        
        // if (error) throw error;
        
        alert(`✅ User "${firstName} ${lastName}" added successfully!`);
        
        // Reset form and show the list view
        form.reset();
        if (listView) listView.style.display = 'block';
        formView.style.display = 'none';
        
        // TODO: Refresh the user list if needed
        // await loadUsers();
        
      } catch (error) {
        console.error("Error creating user:", error);
        alert(`❌ Error creating user: ${error.message}`);
      }
    });
  }
}

// Initialize the form when the page loads
document.addEventListener('DOMContentLoaded', () => {
  const addUserBtn = document.getElementById('addUserBtn');
  if (addUserBtn) {
    addUserBtn.addEventListener('click', showAddUserForm);
  }
});
            <h4>Add New User</h4>
            <form id="addUserForm">
              <div class="mb-3">
                <label class="form-label">Full Name</label>
                <input type="text" class="form-control" placeholder="Enter full name" required>
              </div>
              <div class="mb-3">
                <label class="form-label">Email</label>
                <input type="email" class="form-control" placeholder="Enter email" required>
              </div>
              <div class="mb-3">
                <label class="form-label">Role</label>
                <select class="form-select">
                  <option>Select Role</option>
                  <option>Admin</option>
                  <option>Manager</option>
                  <option>User</option>
                </select>
              </div>
              <div class="d-flex justify-content-end">
                <button type="button" class="btn btn-secondary me-2" id="cancelForm">Cancel</button>
                <button type="submit" class="btn btn-primary">Save User</button>
              </div>
            </form>
          </div>
        </div>
      `;
      
      // Set the HTML and make it visible
      container.innerHTML = formHTML;
      container.style.display = 'block';
      
      // Add event listener for cancel button
      const cancelBtn = container.querySelector('#cancelForm');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
          container.style.display = 'none';
        });
      }
      
      // Add form submission handler
      const form = container.querySelector('#addUserForm');
      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          alert('User would be saved here!');
          container.style.display = 'none';
        });
      }
      
      console.log('✅ Form should now be visible');
    } catch (error) {
      console.error('❌ Error in showForm:', error);
      alert('Error showing form: ' + error.message);
    }
  }

  async initialize() {
    try {
      await Promise.all([
        this.loadDepartments(),
        this.loadSystemRoles()
      ]);
    } catch (error) {
      console.error('Error initializing user form:', error);
    }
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
    }
  }

  populateDepartmentDropdown() {
    const select = document.getElementById('userDepartment');
    if (!select) {
      console.warn('Department select element not found');
      return;
    }

    // Clear existing options except the first one
    select.innerHTML = '<option value="">Select Department</option>';

    // Add departments to the dropdown
    this.departments.forEach(dept => {
      const option = document.createElement('option');
      option.value = dept.id;
      option.textContent = dept.name;
      if (dept.code) {
        option.textContent = `${dept.code} - ${dept.name}`;
      }
      select.appendChild(option);
    });
  }

  populateSystemRolesDropdown() {
    const select = document.getElementById('userSystemRole');
    if (!select) {
      console.warn('System Role select element not found');
      return;
    }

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
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  window.userFormManager = new UserFormManager();
});
