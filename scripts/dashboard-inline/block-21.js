
      // Direct Cost Categories Data - Updated to match user's image
      const directCostCategories = [
        // Labor Categories (DL- prefix)
        {
          id: 1,
          code: "DL-001",
          name: "Cutting Labor",
          categoryType: "Labor",
          mappingField: "cutting_labor_cost",
          description: "Labor cost for cutting fabric",
          displayOrder: 1,
          status: "Active",
          createdDate: "2024-01-15"
        },
        {
          id: 2,
          code: "DL-002", 
          name: "Stitching Labor",
          categoryType: "Labor",
          mappingField: "stitching_labor_cost",
          description: "Labor cost for stitching garments",
          displayOrder: 2,
          status: "Active",
          createdDate: "2024-01-20"
        },
        {
          id: 3,
          code: "DL-003",
          name: "Finishing Labor",
          categoryType: "Labor",
          mappingField: "finishing_labor_cost", 
          description: "Labor cost for finishing processes",
          displayOrder: 3,
          status: "Active",
          createdDate: "2024-02-01"
        },
        {
          id: 4,
          code: "DL-004",
          name: "Washing Labor",
          categoryType: "Labor",
          mappingField: "washing_labor_cost",
          description: "Labor cost for garment washing",
          displayOrder: 4,
          status: "Inactive",
          createdDate: "2024-02-10"
        },
        {
          id: 5,
          code: "DL-005",
          name: "Packing Labor",
          categoryType: "Labor",
          mappingField: "packing_labor_cost",
          description: "Labor cost for packaging goods",
          displayOrder: 5,
          status: "Active",
          createdDate: "2024-03-05"
        },
        // Expense Categories (EXP- prefix)
        {
          id: 6,
          code: "EXP-001",
          name: "Electricity",
          categoryType: "Expense",
          mappingField: "electricity_expense",
          description: "Factory electricity consumption",
          displayOrder: 1,
          status: "Active",
          createdDate: "2024-01-25"
        },
        {
          id: 7,
          code: "EXP-002",
          name: "Water Bill",
          categoryType: "Expense",
          mappingField: "water_expense",
          description: "Factory water consumption",
          displayOrder: 2,
          status: "Active",
          createdDate: "2024-02-05"
        },
        {
          id: 8,
          code: "EXP-003",
          name: "Rent",
          categoryType: "Expense",
          mappingField: "rent_expense",
          description: "Factory building rent",
          displayOrder: 3,
          status: "Active",
          createdDate: "2024-02-15"
        },
        {
          id: 9,
          code: "EXP-004",
          name: "Maintenance",
          categoryType: "Expense",
          mappingField: "maintenance_expense",
          description: "Machine maintenance costs",
          displayOrder: 4,
          status: "Inactive",
          createdDate: "2024-02-25"
        },
        {
          id: 10,
          code: "EXP-005",
          name: "Transportation",
          categoryType: "Expense",
          mappingField: "transport_expense",
          description: "Logistics and transportation costs",
          displayOrder: 5,
          status: "Active",
          createdDate: "2024-03-10"
        },
        // Material Categories (DM- prefix) - Exact match from user's image
        {
          id: 11,
          code: "DM-001",
          name: "Fabric",
          categoryType: "Material",
          mappingField: "fabric_cost_per_piece",
          description: "All types of fabric materials",
          displayOrder: 1,
          status: "Active",
          createdDate: "2024-01-18"
        },
        {
          id: 12,
          code: "DM-002",
          name: "Trims",
          categoryType: "Material",
          mappingField: "trims_cost_per_piece",
          description: "Buttons, zippers, labels, and other trims",
          displayOrder: 2,
          status: "Active",
          createdDate: "2024-01-28"
        },
        {
          id: 13,
          code: "DM-003",
          name: "Packaging Material",
          categoryType: "Material",
          mappingField: "trims_cost_per_piece",
          description: "Polybags, hangers, cartons, tags",
          displayOrder: 3,
          status: "Active",
          createdDate: "2024-02-08"
        },
        {
          id: 14,
          code: "DM-004",
          name: "Threads",
          categoryType: "Material",
          mappingField: "trims_cost_per_piece",
          description: "Sewing and embroidery threads",
          displayOrder: 4,
          status: "Active",
          createdDate: "2024-02-18"
        }
      ];

      // Load Direct Cost Categories
      function loadDirectCostCategories() {
        console.log('🪙 Loading Direct Cost Categories...');
        
        renderDirectCostCategoriesTable();
        
        // Setup search and filter
        setupDirectCostCategoriesFilters();
      }

      // Render Direct Cost Categories Table
      function renderDirectCostCategoriesTable() {
        // Show all categories (no tab filtering)
        let filteredCategories = directCostCategories;
        
        // Update item count
        const itemCount = document.querySelector('.item-count');
        if (itemCount) {
          itemCount.textContent = `${filteredCategories.length} items`;
        }
        
        renderDirectCostCategoriesTableData(filteredCategories);
      }

      // Toggle category status
      function toggleDirectCostCategoryStatus(categoryId) {
        const category = directCostCategories.find(cat => cat.id === categoryId);
        if (category) {
          category.status = category.status === 'Active' ? 'Inactive' : 'Active';
          showNotification(`Category status updated to ${category.status}`, 'success');
        }
      }

      // Toggle filter dropdown
      function toggleDirectCostFilter() {
        const dropdown = document.getElementById('directCostFilterDropdown');
        dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
      }

      // Apply filter
      function applyDirectCostFilter() {
        const statusFilter = document.getElementById('directCostCategoryStatusFilter').value;
        const searchInput1 = document.getElementById('directCostSearchInput');
        const searchInput2 = document.getElementById('directCostSearchInput2');
        const searchTerm = (searchInput1 ? searchInput1.value.toLowerCase() : '') || 
                         (searchInput2 ? searchInput2.value.toLowerCase() : '');
        
        let filteredCategories = directCostCategories;
        
        // Apply status filter
        if (statusFilter) {
          filteredCategories = filteredCategories.filter(cat => cat.status === statusFilter);
        }
        
        // Apply search filter
        if (searchTerm) {
          filteredCategories = filteredCategories.filter(cat => 
            cat.name.toLowerCase().includes(searchTerm) || 
            cat.description.toLowerCase().includes(searchTerm)
          );
        }
        
        renderDirectCostCategoriesTableData(filteredCategories);
        toggleDirectCostFilter(); // Close dropdown
      }

      // Update statistics
      function updateDirectCostCategoriesStats() {
        const totalCategories = directCostCategories.length;
        const activeCategories = directCostCategories.filter(cat => cat.status === 'Active').length;
        const currentMonth = new Date().getMonth();
        const currentYear = new Date().getFullYear();
        const recentCategories = directCostCategories.filter(cat => {
          const createdDate = new Date(cat.createdDate);
          return createdDate.getMonth() === currentMonth && createdDate.getFullYear() === currentYear;
        }).length;

        document.getElementById('totalCategories').textContent = totalCategories;
        document.getElementById('activeCategories').textContent = activeCategories;
        document.getElementById('recentCategories').textContent = recentCategories;
      }

      // Render categories table
      function renderDirectCostCategoriesTableData(categories = directCostCategories) {
        const tableBody = document.getElementById('directCostCategoriesTableBody');
        const emptyState = document.getElementById('directCostCategoriesEmptyState');
        
        if (categories.length === 0) {
          tableBody.innerHTML = '';
          emptyState.style.display = 'block';
          return;
        }
        
        emptyState.style.display = 'none';
        
        tableBody.innerHTML = categories.map(category => `
          <tr>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <div style="font-weight: 500; color: #1e293b;">${category.code}</div>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <div style="font-weight: 500; color: #1e293b;">${category.name}</div>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <span class="category-type-badge ${category.categoryType?.toLowerCase()}" style="padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500; background: ${getCategoryTypeColor(category.categoryType)}; color: white;">${category.categoryType || '-'}</span>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <div style="color: #6b7280; font-size: 0.875rem;">${category.mappingField}</div>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <div style="color: #6b7280; font-size: 0.875rem;">${category.description}</div>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6; text-align: center;">
              <div style="color: #6b7280; font-size: 0.875rem;">${category.displayOrder}</div>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6;">
              <label class="switch" style="position: relative; display: inline-block; width: 50px; height: 24px;">
                <input type="checkbox" ${category.status === 'Active' ? 'checked' : ''} onchange="toggleDirectCostCategoryStatus(${category.id})" style="opacity: 0; width: 0; height: 0;">
                <span class="slider" style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #ccc; transition: .4s; border-radius: 24px;"></span>
              </label>
            </td>
            <td style="padding: 1rem; border-bottom: 1px solid #f3f4f6; text-align: center;">
              <button class="btn btn-sm btn-primary" onclick="editDirectCostCategory(${category.id})" style="background: #3b82f6; color: white; border: none; padding: 0.375rem 0.75rem; border-radius: 6px; font-size: 0.75rem; cursor: pointer;">
                <i class="fas fa-edit"></i>
              </button>
            </td>
          </tr>
        `).join('');
      }

      // Setup filters - simplified since we use inline handlers now
      function setupDirectCostCategoriesFilters() {
        // Close filter dropdown when clicking outside
        document.addEventListener('click', (event) => {
          const filterDropdown = document.getElementById('directCostFilterDropdown');
          const filterButton = event.target.closest('.filter-btn');
          
          if (!filterButton && !event.target.closest('#directCostFilterDropdown')) {
            if (filterDropdown) {
              filterDropdown.style.display = 'none';
            }
          }
        });
      }

      // Test function to verify Direct Cost Categories functionality
      function testDirectCostCategories() {
        console.log('🔍 Testing Direct Cost Categories functionality...');
        
        // Test data loading
        console.log('Total categories:', directCostCategories.length);
        console.log('Labor categories (DL-):', directCostCategories.filter(cat => cat.code.startsWith('DL-')).length);
        console.log('Expense categories (EXP-):', directCostCategories.filter(cat => cat.code.startsWith('EXP-')).length);
        console.log('Material categories (DM-):', directCostCategories.filter(cat => cat.code.startsWith('DM-')).length);
        
        // Test Material categories specifically (from user's image)
        const materialCategories = directCostCategories.filter(cat => cat.code.startsWith('DM-'));
        console.log('Material categories:', materialCategories.map(cat => `${cat.code}: ${cat.name}`));
        
        // Test tab switching
        setTimeout(() => {
          console.log('Testing tab switching...');
          if (typeof switchDirectCostTab === 'function') {
            switchDirectCostTab('material');
          } else {
            console.log('switchDirectCostTab function not found, skipping test');
          }
        }, 1000);
        
        return true;
      }

      // Auto-test on page load
      document.addEventListener('DOMContentLoaded', function() {
        setTimeout(() => {
          testDirectCostCategories();
        }, 2000);
      });

      // Open form modal
      function openDirectCostCategoryForm(categoryId = null) {
        const category = categoryId ? directCostCategories.find(cat => cat.id === categoryId) : null;
        
        // Create modal if it doesn't exist
        let modal = document.getElementById('directCostCategoryModal');
        if (!modal) {
          modal = createDirectCostCategoryModal();
          document.body.appendChild(modal);
        }
        
        // Reset form
        const directCostCategoryForm = document.getElementById('directCostCategoryForm');
        if (directCostCategoryForm) directCostCategoryForm.reset();
        
        if (category) {
          document.getElementById('directCostCategoryId').value = category.id;
          document.getElementById('directCostCategoryName').value = category.name;
          document.getElementById('directCostCategoryType').value = category.categoryType || '';
          document.getElementById('directCostCategoryDescription').value = category.description;
          document.getElementById('directCostCategoryStatus').value = category.status;
          document.querySelector('#directCostCategoryModal .modal-title').textContent = 'Edit Direct Cost Category';
        } else {
          document.getElementById('directCostCategoryId').value = '';
          document.querySelector('#directCostCategoryModal .modal-title').textContent = 'Add Direct Cost Category';
        }
        
        modal.style.display = 'flex';
      }

      // Create modal
      function createDirectCostCategoryModal() {
        const modal = document.createElement('div');
        modal.id = 'directCostCategoryModal';
        modal.className = 'modal';
        modal.style.cssText = `
          display: none;
          position: fixed;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.5);
          z-index: 9999;
          align-items: center;
          justify-content: center;
        `;
        
        modal.innerHTML = `
          <div style="background: white; border-radius: 12px; width: 90%; max-width: 500px; max-height: 90vh; overflow-y: auto;">
            <div style="padding: 1.5rem; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center;">
              <h3 class="modal-title" style="margin: 0; font-size: 1.25rem; color: #1e293b;">Add Direct Cost Category</h3>
              <button onclick="closeDirectCostCategoryModal()" style="background: none; border: none; font-size: 1.5rem; color: #6b7280; cursor: pointer;">&times;</button>
            </div>
            
            <form id="directCostCategoryForm" style="padding: 1.5rem;">
              <input type="hidden" id="directCostCategoryId">
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Category Name *</label>
                <input type="text" id="directCostCategoryName" required style="width: 100%; padding: 0.75rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.875rem;">
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Category Type *</label>
                <select id="directCostCategoryType" required style="width: 100%; padding: 0.75rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.875rem;">
                  <option value="">Select Type</option>
                  <option value="Labor">Labor</option>
                  <option value="Expense">Expense</option>
                  <option value="Material">Material</option>
                </select>
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Description</label>
                <textarea id="directCostCategoryDescription" rows="3" style="width: 100%; padding: 0.75rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.875rem; resize: vertical;"></textarea>
              </div>
              
              <div style="margin-bottom: 1.5rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Status</label>
                <select id="directCostCategoryStatus" style="width: 100%; padding: 0.75rem; border: 1px solid #d1d5db; border-radius: 8px; font-size: 0.875rem;">
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </form>
            
            <div style="padding: 1.5rem; border-top: 1px solid #e5e7eb; display: flex; justify-content: flex-end; gap: 0.75rem;">
              <button onclick="closeDirectCostCategoryModal()" style="padding: 0.75rem 1.5rem; border: 1px solid #d1d5db; background: white; color: #374151; border-radius: 8px; font-weight: 500; cursor: pointer;">Cancel</button>
              <button onclick="saveDirectCostCategory()" style="padding: 0.75rem 1.5rem; border: none; background: #87ceeb; color: white; border-radius: 8px; font-weight: 500; cursor: pointer;">Save Category</button>
            </div>
          </div>
        `;
        
        return modal;
      }

      // Close modal
      function closeDirectCostCategoryModal() {
        const modal = document.getElementById('directCostCategoryModal');
        if (modal) {
          modal.style.display = 'none';
        }
      }

      // Save category
      function saveDirectCostCategory() {
        const categoryId = document.getElementById('directCostCategoryId').value;
        const name = document.getElementById('directCostCategoryName').value.trim();
        const categoryType = document.getElementById('directCostCategoryType').value;
        const description = document.getElementById('directCostCategoryDescription').value.trim();
        const status = document.getElementById('directCostCategoryStatus').value;
        
        if (!name) {
          alert('Please enter a category name');
          return;
        }
        
        if (!categoryType) {
          alert('Please select a category type');
          return;
        }
        
        if (categoryId) {
          // Edit existing category
          const categoryIndex = directCostCategories.findIndex(cat => cat.id == categoryId);
          if (categoryIndex !== -1) {
            directCostCategories[categoryIndex] = {
              ...directCostCategories[categoryIndex],
              name,
              categoryType,
              description,
              status
            };
          }
        } else {
          // Add new category
          const newCategory = {
            id: Math.max(...directCostCategories.map(cat => cat.id)) + 1,
            name,
            categoryType,
            description,
            status,
            createdDate: new Date().toISOString().split('T')[0]
          };
          directCostCategories.push(newCategory);
        }
        
        closeDirectCostCategoryModal();
        loadDirectCostCategories(); // This will update tab counts and refresh table
        
        // Show success message
        showNotification('Direct Cost Category saved successfully!', 'success');
      }

      // Edit category
      function editDirectCostCategory(categoryId) {
        openDirectCostCategoryForm(categoryId);
      }

      // Delete category
      function deleteDirectCostCategory(categoryId) {
        if (confirm('Are you sure you want to delete this Direct Cost Category?')) {
          directCostCategories = directCostCategories.filter(cat => cat.id !== categoryId);
          loadDirectCostCategories(); // This will update tab counts and refresh table
          showNotification('Direct Cost Category deleted successfully!', 'success');
        }
      }

      // Format date
      function formatDate(dateString) {
        const options = { year: 'numeric', month: 'short', day: 'numeric' };
        return new Date(dateString).toLocaleDateString('en-US', options);
      }

      // Show notification
      function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          padding: 1rem 1.5rem;
          background: ${type === 'success' ? '#10b981' : '#3b82f6'};
          color: white;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          z-index: 10000;
          font-weight: 500;
          font-size: 14px;
          animation: slideIn 0.3s ease-out;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
          if (notification.parentNode) {
            notification.parentNode.removeChild(notification);
          }
        }, 3000);
      }

      // Fabric Summary Functions
      async function exportFabricSummary() {
        console.log('📤 Exporting fabric summary...');
        showNotification('Export feature coming soon!', 'info');
      }

      async function refreshFabricSummary() {
        console.log('🔄 Refreshing fabric summary...');
        await loadFabricSummaryOverviewData();
        showNotification('Fabric summary refreshed successfully!', 'success');
      }

      // Suppliers Data and Functions
      let suppliersData = [
        {
          code: 'SUP001',
          name: 'Premium Textiles Ltd',
          contactPerson: 'Rajesh Kumar',
          email: 'rajesh@premiumtextiles.com',
          phone: '+91-9876543210',
          city: 'Mumbai',
          gstNumber: '27AAAPL1234C1ZV',
          status: 'Active',
          address: '123, Industrial Area, Mumbai - 400001'
        },
        {
          code: 'SUP002',
          name: 'Quality Services Inc',
          contactPerson: 'Amit Sharma',
          email: 'amit@qualityservices.com',
          phone: '+91-9876543211',
          city: 'Bangalore',
          gstNumber: '29AAAQS1234C1ZV',
          status: 'Active',
          address: '456, Tech Park, Bangalore - 560001'
        },
        {
          code: 'SUP003',
          name: 'Global Fashion Exports',
          contactPerson: 'Priya Patel',
          email: 'priya@globalfashion.com',
          phone: '+91-9876543212',
          city: 'Delhi',
          gstNumber: '27AAACG1234C1ZV',
          status: 'Active',
          address: '789, Export Zone, Delhi - 110001'
        }
      ];

      function loadSuppliers() {
        const tableBody = document.getElementById('suppliersTableBody');
        if (!tableBody) return;
        
        tableBody.innerHTML = '';
        
        suppliersData.forEach(supplier => {
          const row = document.createElement('tr');
          row.innerHTML = `
            <td><strong>${supplier.code}</strong></td>
            <td>${supplier.name}</td>
            <td>${supplier.contactPerson}</td>
            <td><a href="mailto:${supplier.email}">${supplier.email}</a></td>
            <td>${supplier.phone}</td>
            <td>${supplier.city}</td>
            <td><small>${supplier.gstNumber}</small></td>
            <td><span class="badge bg-${supplier.status === 'Active' ? 'success' : supplier.status === 'Inactive' ? 'danger' : 'warning'}">${supplier.status}</span></td>
            <td>
              <button class="btn btn-sm btn-outline-primary" onclick="viewSupplier('${supplier.code}')">
                <i class="fas fa-eye"></i>
              </button>
              <button class="btn btn-sm btn-outline-secondary" onclick="editSupplier('${supplier.code}')">
                <i class="fas fa-edit"></i>
              </button>
              <button class="btn btn-sm btn-outline-danger" onclick="deleteSupplier('${supplier.code}')">
                <i class="fas fa-trash"></i>
              </button>
            </td>
          `;
          tableBody.appendChild(row);
        });
      }

      function showAddSupplierForm() {
        // Hide all background elements
        document.getElementById('suppliers-matrix-cards').style.display = 'none';
        document.getElementById('suppliers-search-filter').style.display = 'none';
        document.getElementById('suppliers-table').style.display = 'none';
        
        document.getElementById('addSupplierForm').style.display = 'block';
        document.getElementById('supplierForm').reset();
        // Auto-generate supplier code
        const codes = ['SUP004', 'SUP005', 'SUP006', 'SUP007', 'SUP008'];
        document.getElementById('supplierCode').value = codes[Math.floor(Math.random() * codes.length)];
      }

      function hideAddSupplierForm() {
        document.getElementById('addSupplierForm').style.display = 'none';
        
        // Show all background elements back
        document.getElementById('suppliers-matrix-cards').style.display = '';
        document.getElementById('suppliers-search-filter').style.display = '';
        document.getElementById('suppliers-table').style.display = '';
      }

      async function saveSupplier(event) {
        event.preventDefault();

        const supabase = window.supabaseClient || window.supabase;
        const companyId = window.currentUserCompanyId;
        if (!supabase || typeof supabase.from !== 'function') {
          showNotification('Database connection not available', 'error');
          return;
        }
        if (!companyId) {
          showNotification('Company context is unavailable. Please sign in again before saving.', 'error');
          return;
        }
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError || !user) {
          showNotification('Could not verify the signed-in user. Please sign in again.', 'error');
          return;
        }
        
        // Parse JSON arrays for materials and services
        let materialsSupplied = null;
        let servicesProvided = null;
        
        try {
          const materialsValue = document.getElementById('materialsSupplied').value;
          if (materialsValue && materialsValue.trim()) {
            materialsSupplied = JSON.parse(materialsValue);
          }
        } catch (e) {
          console.warn('Invalid JSON format for materials supplied');
        }
        
        try {
          const servicesValue = document.getElementById('servicesProvided').value;
          if (servicesValue && servicesValue.trim()) {
            servicesProvided = JSON.parse(servicesValue);
          }
        } catch (e) {
          console.warn('Invalid JSON format for services provided');
        }
        
        const supplierData = {
          code: document.getElementById('supplierCode').value,
          name: document.getElementById('supplierName').value,
          type: document.getElementById('supplierType').value,
          contact_person: document.getElementById('contactPerson').value,
          contact_email: document.getElementById('contactEmail').value,
          contact_phone: document.getElementById('contactPhone').value,
          alternative_contact: document.getElementById('alternativeContact').value || null,
          alternative_phone: document.getElementById('alternativePhone').value || null,
          address_line_1: document.getElementById('addressLine1').value,
          address_line_2: document.getElementById('addressLine2').value || null,
          city: document.getElementById('city').value,
          state: document.getElementById('state').value,
          postal_code: document.getElementById('postalCode').value,
          country: document.getElementById('country').value,
          gst_number: document.getElementById('gstNumber').value || null,
          pan_number: document.getElementById('panNumber').value || null,
          tan_number: document.getElementById('tanNumber').value || null,
          payment_terms: document.getElementById('paymentTerms').value,
          credit_limit: document.getElementById('creditLimit').value ? parseFloat(document.getElementById('creditLimit').value) : 0.00,
          currency: document.getElementById('currency').value,
          bank_name: document.getElementById('bankName').value || null,
          bank_account_number: document.getElementById('bankAccountNumber').value || null,
          bank_ifsc_code: document.getElementById('bankIfscCode').value || null,
          bank_branch: document.getElementById('bankBranch').value || null,
          materials_supplied: materialsSupplied,
          services_provided: servicesProvided,
          lead_time_days: document.getElementById('leadTimeDays').value ? parseInt(document.getElementById('leadTimeDays').value) : 0,
          quality_rating: document.getElementById('qualityRating').value || null,
          is_certified: document.getElementById('isCertified').value === 'true',
          certification_details: document.getElementById('certificationDetails').value || null,
          status: document.getElementById('supplierStatus').value,
          is_verified: document.getElementById('isVerified').value === 'true',
          verification_date: null,
          notes: document.getElementById('supplierNotes').value || null,
          company_id: companyId,
          created_by: user.id
        };

        // Save to Supabase
        console.log('✅ Using Supabase client for supplier save');
        
        supabase
          .from('suppliers')
          .insert([supplierData])
          .select()
          .then(({ data, error }) => {
            if (error) {
              console.error('Error saving supplier:', error);
              showNotification('Error saving supplier: ' + error.message, 'error');
              return;
            }
            
            console.log('Supplier saved successfully:', data);
            showNotification('Supplier saved successfully to database!', 'success');
            hideAddSupplierForm();
            
            // Reload suppliers list to show the new supplier
            loadSuppliersFromDatabase();
          })
          .catch(error => {
            console.error('Unexpected error:', error);
            showNotification('Unexpected error occurred while saving supplier', 'error');
          });
      }

      function viewSupplier(code) {
        const supplier = suppliersData.find(s => s.code === code);
        if (supplier) {
          alert(`Supplier Details:\n\nCode: ${supplier.code}\nName: ${supplier.name}\nContact: ${supplier.contactPerson}\nEmail: ${supplier.email}\nPhone: ${supplier.phone}\nCity: ${supplier.city}\nGST: ${supplier.gstNumber}\nStatus: ${supplier.status}`);
        }
      }

      function editSupplier(code) {
        const supplier = suppliersData.find(s => s.code === code);
        if (supplier) {
          // Populate form with supplier data (with null checks)
          const elements = {
            'supplierCode': supplier.code,
            'supplierName': supplier.name,
            'contactPerson': supplier.contactPerson,
            'supplierEmail': supplier.email,
            'supplierPhone': supplier.phone,
            'supplierCity': supplier.city,
            'supplierGST': supplier.gstNumber,
            'supplierStatus': supplier.status,
            'supplierAddress': supplier.address
          };
          
          Object.keys(elements).forEach(elementId => {
            const element = document.getElementById(elementId);
            if (element) {
              element.value = elements[elementId] || '';
            }
          });
          
          showAddSupplierForm();
        }
      }

      function deleteSupplier(code) {
        if (confirm(`Are you sure you want to delete supplier: ${code}?`)) {
          const index = suppliersData.findIndex(s => s.code === code);
          if (index > -1) {
            suppliersData.splice(index, 1);
            loadSuppliers();
            showNotification('Supplier deleted successfully!', 'success');
          }
        }
      }

      function filterSuppliers() {
        const searchTerm = document.getElementById('supplierSearch').value.toLowerCase();
        const statusFilter = document.getElementById('statusFilter').value;
        
        const tableBody = document.getElementById('suppliersTableBody');
        const rows = tableBody.getElementsByTagName('tr');
        
        Array.from(rows).forEach(row => {
          const code = row.cells[0].textContent.toLowerCase();
          const name = row.cells[1].textContent.toLowerCase();
          const email = row.cells[3].textContent.toLowerCase();
          const status = row.cells[7].textContent.trim();
          
          const matchesSearch = !searchTerm || 
            code.includes(searchTerm) || 
            name.includes(searchTerm) || 
            email.includes(searchTerm);
          
          const matchesStatus = !statusFilter || status === statusFilter;
          
          if (matchesSearch && matchesStatus) {
            row.style.display = '';
          } else {
            row.style.display = 'none';
          }
        });
      }

      function applyFilters() {
        filterSuppliers();
      }

// Fabric Item Modal Functionality
async function saveMaterial() {
  try {
    console.log('🔧 Saving material to BOM...');
    
    // Get form values
    const fabricBaseGroup = document.getElementById('fabricBaseGroup')?.value || '';
    const fabricVariant = document.getElementById('fabricVariant')?.value || '';
    const costingConsumption = document.getElementById('costingConsumption')?.value || '0';
    const finalConsumption = document.getElementById('finalConsumption')?.value || '0';
    const costingRate = document.getElementById('costingRate')?.value || '0';
    const finalCuttableWidth = document.getElementById('finalCuttableWidth')?.value || '0';
    const processLoss = document.getElementById('processLoss')?.value || '5';
    const supplier = document.getElementById('supplierSelect')?.value || '';
    
    // Validate required fields
    if (!fabricBaseGroup || !fabricVariant || !costingConsumption || !costingRate) {
      alert('Please fill in all required fields marked with *');
      return false;
    }
    
    // Prepare form data
    const formData = {
      item_name: `${fabricBaseGroup} - ${fabricVariant}`,
      material_type: 'Fabric',
      quantity_required: costingConsumption,
      unit: 'meters',
      cost_per_unit: costingRate,
      total_cost: (parseFloat(costingConsumption) * parseFloat(costingRate)).toString(),
      quality_grade: 'A Grade',
      gst_rate: '18',
      buffer_percentage: processLoss,
      supplier_name: supplier,
      notes: `Fabric: ${fabricBaseGroup} - ${fabricVariant}, Supplier: ${supplier}`,
      fabric_base_group: fabricBaseGroup,
      fabric_variant: fabricVariant,
      costing_consumption_per_pc: costingConsumption,
      final_consumption_per_pc: finalConsumption,
      final_cuttable_width: finalCuttableWidth,
      process_loss_percentage: processLoss,
      status: 'active'
    };
    
    // Save BOM item
    await saveBOMItem('material', formData);
    
    // Show success message
    showNotification('Material added to BOM successfully!', 'success');
    
    // Close modal
    const modal = document.getElementById('fabricItemModal');
    if (modal) {
      const bootstrapModal = bootstrap.Modal.getInstance(modal);
      if (bootstrapModal) {
        bootstrapModal.hide();
      }
    }
    
    // Reload BOM data
    loadBOMData();
    
    return false;
  } catch (error) {
    console.error('Error saving material:', error);
    showNotification(`Error adding material to BOM: ${error.message}`, 'error');
    return false;
  }
}

// Fabric Entry Modal Functions
let currentTargetSelect = '';

function openFabricEntryForm(targetSelectId) {
  currentTargetSelect = targetSelectId;
  const modal = new bootstrap.Modal(document.getElementById('fabricEntryModal'));
  modal.show();
}

function saveFabricEntry() {
  try {
    // Get form values
    const fabricGroup = document.getElementById('new_fabric_group').value;
    const composition = document.getElementById('new_fabric_composition').value;
    const count = document.getElementById('new_fabric_count').value;
    const construction = document.getElementById('new_fabric_construction').value;
    const width = document.getElementById('new_fabric_width').value;
    const gsm = document.getElementById('new_fabric_gsm').value;
    const color = document.getElementById('new_fabric_color').value;
    const description = document.getElementById('new_fabric_description').value;
    
    // Validate required fields
    if (!fabricGroup || !composition) {
      alert('Please fill in required fields marked with *');
      return;
    }
    
    // Generate fabric code and display name
    const fabricCode = generateFabricCode(fabricGroup, composition, color);
    const fabricDisplayName = generateFabricDisplayName(fabricGroup, composition, count, construction, width, gsm, color, description);
    
    // Add to target dropdown
    addToFabricDropdown(currentTargetSelect, fabricCode, fabricDisplayName);
    
    // Select the newly added fabric
    document.getElementById(currentTargetSelect).value = fabricCode;
    
    // Close modal and reset form
    const modal = bootstrap.Modal.getInstance(document.getElementById('fabricEntryModal'));
    modal.hide();
    document.getElementById('fabricEntryForm').reset();
    
    showNotification('Fabric added successfully!', 'success');
  } catch (error) {
    console.error('Error saving fabric entry:', error);
    showNotification('Error adding fabric', 'error');
  }
}

function generateFabricCode(group, composition, color) {
  // Generate a unique fabric code based on group, composition, and color
  const groupCode = group.substring(0, 3).toUpperCase();
  const compositionCode = composition.includes('Cotton') ? 'CT' : 
                         composition.includes('Polyester') ? 'PL' : 
                         composition.includes('Silk') ? 'SK' : 'OT';
  const colorCode = color ? color.substring(0, 3).toUpperCase() : 'GEN';
  const timestamp = Date.now().toString().slice(-4);
  
  return `${groupCode}-${compositionCode}-${colorCode}-${timestamp}`;
}

function generateFabricDisplayName(group, composition, count, construction, width, gsm, color, description) {
  let displayName = `${group} - ${composition}`;
  
  if (count) displayName += ` - ${count}`;
  if (construction) displayName += ` - ${construction}`;
  if (width) displayName += ` - ${width}"`;
  if (gsm) displayName += ` - ${gsm} GSM`;
  if (color) displayName += ` - ${color}`;
  if (description) displayName += ` - ${description}`;
  
  return displayName;
}

function addToFabricDropdown(selectId, fabricCode, fabricDisplayName) {
  const select = document.getElementById(selectId);
  if (select) {
    const option = document.createElement('option');
    option.value = fabricCode;
    option.textContent = `${fabricCode} - ${fabricDisplayName}`;
    select.appendChild(option);
  }
}

function toggleAllFabricColors() {
  const selectAllCheckbox = document.getElementById('selectAllFabricColors');
  const fabricColorCheckboxes = document.querySelectorAll('.fabric-color-checkbox');
  
  fabricColorCheckboxes.forEach(checkbox => {
    checkbox.checked = selectAllCheckbox.checked;
  });
}

// Process Selection Auto-Populate Function
async function autoPopulateProcessFields(processType) {
  try {
    // Fetch process details from API
    const response = await fetch(`/api/process-details?type=${processType}`);
    const result = await response.json();
    
    if (result.success && result.data) {
      const process = result.data;
      
      // Auto-populate fields based on process data
      const fields = process.fields;
      
      // Populate processing rate
      const processingRateField = document.getElementById('processingRate');
      if (processingRateField && fields.processingRate) {
        processingRateField.value = fields.processingRate;
      }
      
      // Populate currency
      const currencyField = document.getElementById('currency');
      if (currencyField && fields.currency) {
        currencyField.value = fields.currency;
      }
      
      // Populate processor vendor
      const processorVendorField = document.getElementById('processorVendor');
      if (processorVendorField && fields.processorVendor) {
        processorVendorField.value = fields.processorVendor;
      }
      
      // Populate cuttable width
      const cuttableWidthField = document.getElementById('cuttableWidth');
      if (cuttableWidthField && fields.cuttableWidth) {
        cuttableWidthField.value = fields.cuttableWidth;
      }
      
      // Populate finished GSM
      const finishedGsmField = document.getElementById('finishedGsm');
      if (finishedGsmField && fields.finishedGsm) {
        finishedGsmField.value = fields.finishedGsm;
      }
      
      // Show notification
      showNotification(`Fields auto-populated for ${process.name}`, 'success');
    } else {
      console.error('Process details not found:', processType);
    }
  } catch (error) {
    console.error('Error fetching process details:', error);
    showNotification('Error auto-populating fields', 'error');
  }
}

// Function to handle process change event
function onProcessChange(selectElement) {
  const selectedProcess = selectElement.value;
  
  if (selectedProcess) {
    // Auto-populate fields
    autoPopulateProcessFields(selectedProcess);
    
    // Create process card with process name
    createProcessCard(selectedProcess);
  } else {
    // Clear fields if no process selected
    clearProcessFields();
    // Clear process cards
    clearProcessCards();
  }
}

// Function to create process card with process name
function createProcessCard(processName) {
  const processStepsContainer = document.getElementById('processStepsContainer');
  
  if (!processStepsContainer) {
    console.error('Process steps container not found');
    return;
  }
  
  // Check if card for this process already exists
  const existingCard = processStepsContainer.querySelector(`[data-process="${processName}"]`);
  if (existingCard) {
    return; // Card already exists, don't create duplicate
  }
  
  // Create process card
  const processCard = document.createElement('div');
  processCard.className = 'process-step';
  processCard.setAttribute('data-process', processName);
  processCard.style.cssText = 'background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);';
  
  // Get process details for display
  const processDisplayName = processName.charAt(0).toUpperCase() + processName.slice(1);
  
  processCard.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
      <div style="display: flex; align-items: center; gap: 12px;">
        <div style="width: 40px; height: 40px; background: linear-gradient(135deg, #3b82f6, #1e40af); color: white; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 16px;">
          <i class="fas fa-cogs"></i>
        </div>
        <div>
          <h5 style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">${processDisplayName}</h5>
          <p style="margin: 0; font-size: 12px; color: #6b7280;">Process Step ${processStepsContainer.children.length + 1}</p>
        </div>
      </div>
      <button type="button" onclick="removeProcessCard(this)" style="padding: 8px 12px; background: #dc2626; color: white; border: none; border-radius: 6px; font-size: 12px; cursor: pointer; transition: background 0.2s;">
        <i class="fas fa-trash"></i> Remove
      </button>
    </div>
    
    <div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 16px;">
      <div>
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #374151; font-size: 13px;">Process Name</label>
        <input type="text" value="${processDisplayName}" readonly style="width: 100%; padding: 8px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px; background: #f9fafb; color: #374151;">
      </div>
      <div>
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #374151; font-size: 13px;">Time per Unit</label>
        <input type="number" placeholder="Enter time..." style="width: 100%; padding: 8px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;">
      </div>
      <div>
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #374151; font-size: 13px;">Temperature (°C)</label>
        <input type="number" placeholder="Enter temperature..." style="width: 100%; padding: 8px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;">
      </div>
    </div>
    
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px;">
      <div>
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #374151; font-size: 13px;">Chemicals (kg)</label>
        <input type="number" placeholder="Enter chemicals..." style="width: 100%; padding: 8px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;">
      </div>
      <div>
        <label style="display: block; margin-bottom: 6px; font-weight: 500; color: #374151; font-size: 13px;">Output (m)</label>
        <input type="number" placeholder="Enter output..." style="width: 100%; padding: 8px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 13px;">
      </div>
    </div>
  `;
  
  processStepsContainer.appendChild(processCard);
  
  // Show success notification
  showNotification(`${processDisplayName} process card created successfully!`, 'success');
}

// Function to remove process card
function removeProcessCard(button) {
  const card = button.closest('.process-step');
  if (card) {
    const processName = card.getAttribute('data-process');
    card.remove();
    showNotification(`${processName} process card removed`, 'info');
  }
}

// Function to clear all process cards
function clearProcessCards() {
  const processStepsContainer = document.getElementById('processStepsContainer');
  if (processStepsContainer) {
    processStepsContainer.innerHTML = '';
  }
}

// Function to clear process-related fields
function clearProcessFields() {
  const fieldsToClear = ['processingRate', 'currency', 'processorVendor', 'cuttableWidth', 'finishedGsm'];
  
  fieldsToClear.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) {
      field.value = '';
    }
  });
}

// Function to clear the calculation table (temporary data only)
function clearCalculationTable() {
  try {
    console.log('Clearing calculation table...');
    
    const tableBody = document.getElementById('fabricSummaryTableBody');
    if (tableBody) {
      // Clear all temporary data
      tableBody.innerHTML = `
        <tr>
          <td colspan="10" style="padding: 20px; text-align: center; color: #6b7280; border: 1px solid #d1d5db;">
            <i class="fas fa-info-circle" style="margin-right: 8px;"></i>
            Fabric summary data will appear here after calculation
          </td>
        </tr>
      `;
      console.log('Calculation table cleared successfully');
    }
    
    // Reset summary cards with null checks
    const totalConsumptionEl = document.getElementById('totalConsumption');
    if (totalConsumptionEl) totalConsumptionEl.textContent = '0.0000';
    
    const totalQuantityEl = document.getElementById('totalQuantity');
    if (totalQuantityEl) totalQuantityEl.textContent = '0';
    
    const totalValueEl = document.getElementById('totalValue');
    if (totalValueEl) totalValueEl.textContent = '0';
    
    const greigeValueEl = document.getElementById('greigeValue');
    if (greigeValueEl) greigeValueEl.textContent = '0';
    
    // Show notification
    showNotification('Calculation table cleared successfully', 'success');
    
  } catch (error) {
    console.error('Error clearing calculation table:', error);
    showNotification('Failed to clear calculation table', 'error');
  }
}

// Function to save calculation preview data
async function saveCalculationPreview() {
  try {
    console.log('Saving calculation preview data...');
    
    // Show loading state
    const saveButton = document.querySelector('button[onclick="saveCalculationPreview()"]');
    const originalContent = saveButton.innerHTML;
    saveButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
    saveButton.disabled = true;
    
    // Get current calculation data from the table
    const tableBody = document.getElementById('fabricSummaryTableBody');
    const rows = tableBody.querySelectorAll('tr:not(:first-child)');
    
    if (rows.length === 0 || (rows.length === 1 && rows[0].querySelector('td[colspan]'))) {
      showNotification('No calculation data to save. Please perform a calculation first.', 'warning');
      return;
    }
    
    // Extract calculation data from table rows
    const calculationData = extractCalculationDataFromTable();
    
    // Get current style order ID (if available)
    const styleOrderId = getCurrentStyleOrderId();
    
    // Save to process_calculation_preview table
    const savedRecords = await window.processCalculationPreviewService.saveCalculationPreview(calculationData, styleOrderId);
    
    // Also save to bom_items table for materials section display
    await saveCalculationDataToBOM(calculationData);
    
    // Show success message
    showNotification(`Successfully saved ${savedRecords.length} calculation records!`, 'success');
    
    // Log the saved data
    console.log('Saved calculation records:', savedRecords);
    
  } catch (error) {
    console.error('Error saving calculation preview:', error);
    showNotification('Failed to save calculation preview. Please try again.', 'error');
  } finally {
    // Restore button state
    const saveButton = document.querySelector('button[onclick="saveCalculationPreview()"]');
    saveButton.innerHTML = '<i class="fas fa-save"></i> Save Calculation Preview';
    saveButton.disabled = false;
  }
}

// Function to save calculation data to BOM items table
async function saveCalculationDataToBOM(calculationData) {
  try {
    console.log('Saving calculation data to BOM items table...');
    
    const supabase = await window.ensureSupabaseClient();
    const companyId = window.currentUserCompanyId;
    if (!companyId) {
      throw new Error('Company context is unavailable. BOM changes were not saved.');
    }
    const currentStyleOrderNumber = getCurrentStyleOrderNumber();
    
    if (!currentStyleOrderNumber) {
      console.warn('No current style order found, skipping BOM save');
      return;
    }
    
    // Delete existing BOM items for this style order to avoid duplicates
    await supabase
      .from('bom_items')
      .delete()
      .eq('company_id', companyId)
      .eq('style_number', currentStyleOrderNumber)
      .eq('item_type', 'material')
      .eq('material_type', 'Fabric');
    
    // Process each calculation step and save as BOM item
    for (const step of calculationData.processSteps) {
      const bomItem = {
        style_number: currentStyleOrderNumber,
        item_type: 'material',
        item_name: step.item_name,
        material_type: 'Fabric',
        fabric_name: step.item_name,
        fabric_full_name: step.item_name,
        color: step.color,
        colorway: step.colorway,
        description: step.processed_name,
        item_group: step.processed_name,
        
        // Fabric specifications (extract from item_name if available)
        width: extractWidthFromFabricName(step.item_name),
        gsm: extractGSMFromFabricName(step.item_name),
        composition: extractCompositionFromFabricName(step.item_name),
        construction: extractConstructionFromFabricName(step.item_name),
        
        // Consumption & allowances
        cons_pc: step.consumption_per_pc,
        uom: 'Meters',
        buffer_percentage: 5, // Default buffer
        shrinkage_percentage: 0,
        
        // Estimated rate and cost
        estimated_rate: step.rate,
        currency: 'INR',
        
        // Calculated fields
        base_qty: 1000, // Default quantity
        total_required: step.required_qty,
        est_cost: step.total_value,
        
        // Process information
        process_type: step.processed_name,
        input_output_type: step.input_output_type,
        
        // Status and metadata
        status: 'active',
        company_id: companyId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        
        // Legacy field mappings for compatibility
        costing_consumption_per_pc: step.consumption_per_pc,
        final_consumption_per_pc: step.consumption_per_pc,
        costing_rate: step.rate,
        total_cost: step.total_value,
        quantity_required: step.required_qty,
        cost_per_unit: step.rate,
        notes: step.processed_name,
        supplier: 'N/A'
      };
      
      // Insert BOM item
      const { data, error } = await supabase
        .from('bom_items')
        .insert([bomItem]);
      
      if (error) {
        console.error('Error saving BOM item:', error);
        throw error;
      }
      
      console.log('Saved BOM item:', data);
    }
    
    console.log('Successfully saved calculation data to BOM items table');
    
    // Reload the materials section to show new data
    setTimeout(() => {
      loadBOMData(currentStyleOrderNumber);
    }, 1000);
    
  } catch (error) {
    console.error('Error saving calculation data to BOM:', error);
    throw error;
  }
}

// Helper functions to extract fabric details from item name
function extractWidthFromFabricName(itemName) {
  const match = itemName.match(/(\d+(?:\.\d+)?)"/);
  return match ? match[1] : '';
}

function extractGSMFromFabricName(itemName) {
  const match = itemName.match(/(\d+(?:\.\d+)?)\s*GSM/i);
  return match ? parseFloat(match[1]) : 0;
}

function extractCompositionFromFabricName(itemName) {
  const match = itemName.match(/\d+\s*%\s*([^0-9]+)/i);
  return match ? match[1].trim() : '';
}

function extractConstructionFromFabricName(itemName) {
  const match = itemName.match(/(\d+\s*X\s*\d+)/i);
  return match ? match[1] : '';
}

// Function to extract calculation data from the table
function extractCalculationDataFromTable() {
  const tableBody = document.getElementById('fabricSummaryTableBody');
  const rows = tableBody.querySelectorAll('tr:not(:first-child)');
  
  const calculationData = {
    processSteps: [],
    summary: {
      totalConsumption: document.getElementById('totalConsumption')?.textContent || '0',
      bufferApplied: document.getElementById('bufferApplied')?.textContent || '0%',
      totalValue: document.getElementById('totalValue')?.textContent || '0',
      totalPieces: document.getElementById('totalPieces')?.textContent || '0'
    }
  };
  
  rows.forEach((row, index) => {
    const cells = row.querySelectorAll('td');
    if (cells.length >= 9) {
      calculationData.processSteps.push({
        item_name: cells[0].textContent?.trim(),
        input_output_type: cells[1].textContent?.trim(),
        processed_name: cells[2].textContent?.trim(),
        colorway: cells[3].textContent?.trim(),
        color: cells[4].textContent?.trim(),
        consumption_per_pc: parseFloat(cells[5].textContent?.trim()) || 0,
        required_qty: parseFloat(cells[6].textContent?.trim()) || 0,
        rate: parseFloat(cells[7].textContent?.trim()) || 0,
        total_value: parseFloat(cells[8].textContent?.trim()) || 0
      });
    }
  });
  
  return calculationData;
}

// Function to load saved calculation preview data from Supabase
async function loadSavedCalculationPreview() {
  try {
    console.log('Loading saved calculation preview data...');
    
    const processService = new ProcessCalculationPreviewService();
    const savedData = await processService.getAllCalculations();
    
    console.log('Database query result:', savedData);
    console.log('Number of records found:', savedData ? savedData.length : 0);
    
    if (savedData && savedData.length > 0) {
      displayCalculationPreviewInTable(savedData);
      console.log(`Loaded ${savedData.length} saved calculation records`);
      
      // Log first record details for debugging
      console.log('First record details:', savedData[0]);
    } else {
      console.log('No saved calculation data found in database');
      
      // Check if table has any temporary data from calculation
      const tableBody = document.getElementById('fabricSummaryTableBody');
      if (tableBody) {
        const existingRows = tableBody.querySelectorAll('tr:not(:first-child)');
        console.log(`Table currently has ${existingRows.length} temporary rows`);
        
        if (existingRows.length > 0) {
          console.log('Temporary data found in table (not saved to database)');
          console.log('First temporary row:', existingRows[0].innerHTML);
        }
      }
    }
  } catch (error) {
    console.error('Error loading saved calculation preview:', error);
  }
}

// Function to display calculation preview data in the fabric summary table
function displayCalculationPreviewInTable(data) {
  const tableBody = document.getElementById('fabricSummaryTableBody');
  if (!tableBody) {
    console.error('fabricSummaryTableBody not found');
    return;
  }
  
  // Clear existing content (both temporary and saved data)
  tableBody.innerHTML = '';
  console.log('Cleared existing table content before loading saved data');
  
  if (!data || data.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="10" style="padding: 20px; text-align: center; color: #6b7280; border: 1px solid #d1d5db;">
          <i class="fas fa-info-circle" style="margin-right: 8px;"></i>
          No calculation data found
        </td>
      </tr>
    `;
    return;
  }
  
  // Sort data by process step and input/output type
  const sortedData = data.sort((a, b) => {
    if (a.process_step_number !== b.process_step_number) {
      return a.process_step_number - b.process_step_number;
    }
    // Show INPUT before OUTPUT for same step
    if (a.input_output_type === 'INPUT' && b.input_output_type === 'OUTPUT') return -1;
    if (a.input_output_type === 'OUTPUT' && b.input_output_type === 'INPUT') return 1;
    return 0;
  });
  
  sortedData.forEach(item => {
    const row = document.createElement('tr');
    
    // Add styling based on input/output type
    if (item.input_output_type === 'INPUT') {
      row.style.background = '#f0f9ff';
      row.className = 'input-row';
    } else if (item.input_output_type === 'OUTPUT') {
      row.style.background = '#fef3c7';
      row.className = 'output-row';
    }
    
    row.innerHTML = `
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px;">${item.item_name || 'N/A'}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px;">
        <span class="badge ${item.input_output_type === 'INPUT' ? 'bg-primary' : 'bg-success'}" style="font-size: 10px;">
          ${item.input_output_type || 'N/A'}
        </span>
      </td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px;">${item.processed_name || 'N/A'}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px;">${item.colorway || 'N/A'}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px;">${item.color || 'N/A'}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px; text-align: right;">${parseFloat(item.consumption_per_pc || 0).toFixed(6)}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px; text-align: right;">${parseFloat(item.required_qty || 0).toFixed(3)}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px; text-align: right;">₹${parseFloat(item.rate || 0).toFixed(2)}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px; text-align: right;">₹${parseFloat(item.total_value || 0).toFixed(2)}</td>
      <td style="padding: 8px; border: 1px solid #d1d5db; font-size: 12px; text-align: center;">
        <button class="btn btn-sm btn-outline-primary" onclick="editCalculationItem('${item.id}')" title="Edit">
          <i class="fas fa-edit"></i>
        </button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteCalculationItem('${item.id}')" title="Delete">
          <i class="fas fa-trash"></i>
        </button>
      </td>
    `;
    
    tableBody.appendChild(row);
  });
}

// Function to get current style order ID (placeholder - implement based on your app structure)
function getCurrentStyleOrderId() {
  // This is a placeholder - implement based on your application's structure
  // You might get this from URL parameter, form field, or global variable
  
  // Try to get from URL parameter
  const urlParams = new URLSearchParams(window.location.search);
  const styleOrderId = urlParams.get('style_order_id');
  
  if (styleOrderId) {
    return styleOrderId;
  }
  
  // Try to get from a hidden field or form
  const styleOrderField = document.getElementById('currentStyleOrderId');
  if (styleOrderField) {
    return styleOrderField.value;
  }
  
  // Try to get from global variable
  if (window.currentStyleOrderId) {
    return window.currentStyleOrderId;
  }
  
  // Return null if no style order ID is available
  return null;
}

    