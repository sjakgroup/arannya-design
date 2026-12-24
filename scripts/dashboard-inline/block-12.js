
    // Roles & Permissions Functionality
    document.addEventListener('DOMContentLoaded', () => {
      // DISABLED - This was overriding the proper role management system
      // Initialize Roles & Permissions functionality
      /*
      function initRolesAndPermissions() {
        const rolesSection = document.getElementById('role-management-section');
        if (!rolesSection) return;

        // Get DOM elements
        const rolesTableBody = document.getElementById('rolesTableBody');
        const searchInput = document.getElementById('roleSearchInput');
        const filterBtn = document.getElementById('statusFilter');
        const addRoleBtn = document.querySelector('.btn-add-role');
        const roleModal = document.getElementById('roleModal');
        const roleForm = document.getElementById('addRoleForm');
        const closeModalBtns = document.querySelectorAll('.close-modal');
        const roleStatusToggles = document.querySelectorAll('.role-status-toggle');
        const editButtons = document.querySelectorAll('.edit-role-btn');
        const deleteButtons = document.querySelectorAll('.delete-role-btn');

        // Load sample roles data
        function loadRoles() {
          const sampleRoles = [
            {
              id: '1',
              name: 'Super Admin',
              description: 'Full system access with all permissions',
              permissions: ['user_management', 'role_management', 'factory_management', 'reports'],
              users_count: 2,
              is_active: true,
              created_at: '2024-01-01T00:00:00Z'
            },
            {
              id: '2',
              name: 'Admin',
              description: 'Administrative access to most features',
              permissions: ['user_management', 'factory_management', 'reports'],
              users_count: 1,
              is_active: true,
              created_at: '2024-01-02T00:00:00Z'
            },
            {
              id: '3',
              name: 'Manager',
              description: 'Department management access',
              permissions: ['factory_management', 'reports'],
              users_count: 0,
              is_active: true,
              created_at: '2024-01-03T00:00:00Z'
            }
          ];
          
          renderRolesTable(sampleRoles);
        }

        // Render roles in table
        function renderRolesTable(roles) {
          if (!rolesTableBody) return;
          
          if (roles.length === 0) {
            rolesTableBody.innerHTML = `
              <tr>
                <td colspan="6" style="text-align: center; padding: 40px;">
                  <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
                    <i class="fas fa-user-shield" style="font-size: 48px; color: #ccc;"></i>
                    <p style="color: #666; margin: 0;">No roles found. Click "Add Role" to create your first role.</p>
                  </div>
                </td>
              </tr>
            `;
            return;
          }

          rolesTableBody.innerHTML = roles.map(role => `
            <tr data-role-id="${role.id}">
              <td style="padding: 12px 16px; font-weight: 500; color: #374151;">${escapeHtml(role.name)}</td>
              <td style="padding: 12px 16px; color: #6b7280;">${escapeHtml(role.description || '—')}</td>
              <td style="padding: 12px 16px;">
                <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                  ${(role.permissions || []).map(perm => `
                    <span style="background: #e3f2fd; color: #1976d2; padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 500;">
                      ${formatPermission(perm)}
                    </span>
                  `).join('')}
                </div>
              </td>
              <td style="padding: 12px 16px;">
                <span style="background: #f0f9ff; color: #0369a1; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500;">
                  ${role.users_count || 0} users
                </span>
              </td>
              <td style="padding: 12px 16px;">
                <span class="status-badge ${role.is_active ? 'active' : 'inactive'}" style="padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500; ${role.is_active ? 'background: #d1fae5; color: #065f46;' : 'background: #fef3c7; color: #92400e;'}">
                  ${role.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td style="padding: 12px 16px;">
                <button class="btn-icon edit-role-btn" onclick="editRole('${role.id}')" style="background: none; border: none; cursor: pointer; padding: 4px; margin-right: 4px; color: #1976d2;" title="Edit">
                  <i class="fas fa-edit"></i>
                </button>
                <button class="btn-icon delete-role-btn" onclick="deleteRole('${role.id}')" style="background: none; border: none; cursor: pointer; padding: 4px; color: #d32f2f;" title="Delete">
                  <i class="fas fa-trash"></i>
                </button>
              </td>
            </tr>
          `).join('');
        }

        // Format permission name
        function formatPermission(permission) {
          return permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }

        // Escape HTML function
        function escapeHtml(text) {
          const div = document.createElement('div');
          div.textContent = text;
          return div.innerHTML;
        }

        // Edit role function
        window.editRole = function(roleId) {
          console.log('Edit role:', roleId);
          // TODO: Implement edit functionality
        };

        // Delete role function
        window.deleteRole = function(roleId) {
          if (!confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
            return;
          }
          console.log('Delete role:', roleId);
          // TODO: Implement delete functionality
        };

        // Initialize roles loading
        loadRoles();
        
        // Get other elements for existing functionality

        // Show role modal
        function showRoleModal(isEdit = false, roleData = null) {
          const modalTitle = document.getElementById('modalRoleTitle');
          const form = document.getElementById('addRoleForm');
          
          if (isEdit && roleData) {
            modalTitle.textContent = 'Edit Role';
            document.getElementById('roleManagementName').value = roleData.name || '';
            document.getElementById('roleManagementDescription').value = roleData.description || '';
            document.getElementById('roleManagementStatus').value = roleData.active ? 'active' : 'inactive';
            form.dataset.roleId = roleData.id || '';
          } else {
            modalTitle.textContent = 'Add New Role';
            if (form) form.reset();
            delete form.dataset.roleId;
          }
          
          // Show form view instead of modal
          document.getElementById('addRoleFormView').style.display = 'block';
          document.getElementById('role-management-section').style.display = 'none';
          
          // Load permissions dynamically when modal opens
          if (typeof loadPermissionsFromDatabase === 'function') {
            loadPermissionsFromDatabase();
          }
        }

        // Close modal
        function closeModal() {
          document.getElementById('addRoleFormView').style.display = 'none';
          document.getElementById('role-management-section').style.display = 'block';
        }

        // Handle form submission
        function handleRoleSubmit(e) {
          e.preventDefault();
          
          const formData = {
            name: document.getElementById('roleManagementName').value.trim(),
            description: document.getElementById('roleManagementDescription').value.trim(),
            active: document.getElementById('roleManagementStatus').value === 'active',
            id: roleForm.dataset.roleId || null
          };
          
          // Basic validation
          if (!formData.name) {
            alert('Please enter a role name');
            return;
          }
          
          // Get selected permissions
          if (typeof getSelectedPermissions === 'function') {
            formData.permissions = getSelectedPermissions();
            console.log('Submitting role with permissions:', formData);
          }
          
          // Here you would typically send this data to your backend
          console.log('Submitting role:', formData);
          
          // Simulate API call
          setTimeout(() => {
            closeModal();
            showToast(`Role ${formData.id ? 'updated' : 'created'} successfully!`, 'success');
            // In a real app, you would refresh the roles list here
          }, 500);
        }

        // Size Group Form Handler
        document.addEventListener('DOMContentLoaded', function() {
          const sizeGroupForm = document.getElementById('sizeGroupForm');
          if (sizeGroupForm) {
            sizeGroupForm.addEventListener('submit', function(e) {
              e.preventDefault();
              
              const formData = {
                name: document.getElementById('sizeGroupName').value.trim(),
                sizes: document.getElementById('sizes').value.trim(),
                description: document.getElementById('description').value.trim(),
                active: document.getElementById('sizeGroupStatus').checked
              };
              
              if (!formData.name) {
                alert('Please enter size group name');
                return;
              }
              
              if (!formData.sizes) {
                alert('Please enter sizes');
                return;
              }
              
              console.log('Submitting size group:', formData);
              
              // Simulate API call
              setTimeout(() => {
                document.getElementById('sizeGroupModal').style.display = 'none';
                showToast('Size group created successfully!', 'success');
                if (sizeGroupForm) sizeGroupForm.reset();
              }, 500);
            });
          }
          
          // Close modal buttons for Size Group modal
          const sizeGroupModalCloseButtons = document.querySelectorAll('#sizeGroupModal .close-modal');
          sizeGroupModalCloseButtons.forEach(button => {
            button.addEventListener('click', function() {
              document.getElementById('sizeGroupModal').style.display = 'none';
            });
          });
        });

        // Search functionality
        function handleSearch() {
          const searchTerm = searchInput.value.toLowerCase();
          const rows = roleTable.querySelectorAll('tr');
          
          rows.forEach(row => {
            const roleName = row.cells[0]?.textContent.toLowerCase() || '';
            const description = row.cells[1]?.textContent.toLowerCase() || '';
            
            if (roleName.includes(searchTerm) || description.includes(searchTerm)) {
              row.style.display = '';
            } else {
              row.style.display = 'none';
            }
          });
        }

        // Toggle role status
        function handleStatusToggle(e) {
          const row = e.target.closest('tr');
          const roleId = row.dataset.roleId;
          const isActive = e.target.checked;
          
          // Here you would typically update the status via API
          console.log(`Toggling role ${roleId} status to ${isActive ? 'active' : 'inactive'}`);
          
          // Update the status text
          const statusText = row.querySelector('.status-text');
          if (statusText) {
            statusText.textContent = isActive ? 'Active' : 'Inactive';
          }
          
          showToast(`Role status updated to ${isActive ? 'Active' : 'Inactive'}`, 'success');
        }

        // Delete role
        function handleDeleteRole(e) {
          if (!confirm('Are you sure you want to delete this role? This action cannot be undone.')) {
            return;
          }
          
          const row = e.target.closest('tr');
          const roleId = row.dataset.roleId;
          
          // Here you would typically delete the role via API
          console.log('Deleting role:', roleId);
          
          // Simulate API call
          setTimeout(() => {
            row.remove();
            showToast('Role deleted successfully', 'success');
          }, 500);
        }

        // Event Listeners
        if (addRoleBtn) {
          addRoleBtn.addEventListener('click', () => showRoleModal(false));
        }

        // Add form submission listener
        if (roleForm) {
          roleForm.addEventListener('submit', handleRoleSubmit);
        }

        if (closeModalBtns) {
          closeModalBtns.forEach(btn => {
            btn.addEventListener('click', closeModal);
          });
        }

        // Cancel buttons
        const cancelAddRole = document.getElementById('cancelAddRole');
        const cancelFormBtn = document.getElementById('cancelFormBtn');
        
        if (cancelAddRole) {
          cancelAddRole.addEventListener('click', closeModal);
        }
        
        if (cancelFormBtn) {
          cancelFormBtn.addEventListener('click', closeModal);
        }

        if (searchInput) {
          searchInput.addEventListener('input', handleSearch);
        }

        if (roleStatusToggles) {
          roleStatusToggles.forEach(toggle => {
            toggle.addEventListener('change', handleStatusToggle);
          });
        }

        if (editButtons) {
          editButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
              const row = e.target.closest('tr');
              const roleData = {
                id: row.dataset.roleId,
                name: row.cells[0].textContent,
                description: row.cells[1].textContent,
                active: row.querySelector('input[type="checkbox"]').checked
              };
              showRoleModal(true, roleData);
            });
          });
        }

        if (deleteButtons) {
          deleteButtons.forEach(btn => {
            btn.addEventListener('click', handleDeleteRole);
          });
        }
      }

      // Initialize the roles and permissions functionality
      initRolesAndPermissions();
      */
    });
  