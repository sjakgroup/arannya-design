
    // Main Fabric Tab Functions
    function showMainFabricTab(tabName) {
      // Hide both content areas
      const fabricItemsContent = document.getElementById('fabric-items-content');
      
      if (fabricItemsContent) fabricItemsContent.style.display = 'none';
      
      // Remove active class from all tabs
      const allTabs = document.querySelectorAll('.fabric-main-tab');
      allTabs.forEach(tab => {
        tab.style.borderBottom = '3px solid transparent';
        tab.style.color = '#6b7280';
        tab.style.fontWeight = '500';
      });
      
      // Show fabric items content and activate tab
      if (tabName === 'fabric-items') {
        if (fabricItemsContent) fabricItemsContent.style.display = 'block';
        // Activate Fabric Items tab
        const itemsTab = document.querySelector('.fabric-main-tab[onclick*="fabric-items"]');
        if (itemsTab) {
          itemsTab.style.borderBottom = '3px solid #3b82f6';
          itemsTab.style.color = '#3b82f6';
          itemsTab.style.fontWeight = '600';
        }
      }
      
      // Save the active tab to localStorage
      localStorage.setItem('activeFabricTab', tabName);
    }

    // Initialize tab state on page load
    function initializeFabricTabs() {
      const savedTab = localStorage.getItem('activeFabricTab') || 'fabric-items';
      showMainFabricTab(savedTab);
    }

    // Master Card Navigation
    function navigateToMaster(masterType, event) {
      console.log(`Navigating to ${masterType} management`);
      
      // Debug: Check if Direct Cost Categories card exists
      if (masterType === 'direct-cost-categories') {
        console.log('✅ Direct Cost Categories navigation triggered');
        const dccCard = document.querySelector('.master-card:nth-child(10)');
        console.log('Direct Cost Categories card found:', !!dccCard);
      }
      
      // Add loading state to clicked element
      const clickedElement = event ? event.currentTarget : null;
      if (clickedElement) {
        clickedElement.classList.add('loading');
      }
      
      // Handle style-types immediately without delay
      if (masterType === 'style-types') {
        if (typeof window.showStyleTypesPage === 'function') {
          window.showStyleTypesPage();
        } else {
          console.error('❌ showStyleTypesPage not available globally');
        }
        if (clickedElement) {
          clickedElement.classList.remove('loading');
        }
        return;
      }

      // Handle manpower-master immediately without delay
      if (masterType === 'manpower-master') {
        if (typeof window.showManpowerMasterPage === 'function') {
          window.showManpowerMasterPage();
        } else {
          console.error('❌ showManpowerMasterPage not available globally');
        }
        if (clickedElement) {
          clickedElement.classList.remove('loading');
        }
        return;
      }

      // Handle factory-capacity-master immediately without delay
      if (masterType === 'factory-capacity-master') {
        if (typeof window.showFactoryCapacityMasterPage === 'function') {
          window.showFactoryCapacityMasterPage();
        } else {
          console.error('❌ showFactoryCapacityMasterPage not available globally');
        }
        if (clickedElement) {
          clickedElement.classList.remove('loading');
        }
        return;
      }


      
      // Simulate navigation delay
      setTimeout(() => {
        if (clickedElement) {
          clickedElement.classList.remove('loading');
        }
        
        // Here you would typically navigate to the specific master page
        // For demo purposes, we'll show an alert
        const masterNames = {
          'products': 'Products Management',
          'suppliers': 'Supplier Management',
          'fabric-items': 'Fabric Items Management',
          'items': 'Items Management',
          'vendors': 'Vendor Management',
          'seasons': 'Season Management',
          'processes': 'Process Management',
          'approvals': 'Approval Management',
          'milestones': 'Milestone Management',
          'size-groups': 'Size Groups Management',
          'company-info': 'Company Information',
          'terms-conditions': 'Terms & Conditions',
          'direct-cost-categories': 'Direct Cost Categories',
          'unit-capacity-mapping': 'Unit Capacity Mapping',
          'department': 'Department Management',
          'ucts': 'UCTS Management',
          'style-types': 'Style Types Management',
          'manpower-master': 'Manpower & Designation Rate Master',
          'task-allocation': 'Task Allocation Matrix',
          'factory-capacity-master': 'Factory Capacity Master'
        };
        
        const masterName = masterNames[masterType] || 'Unknown Master';
        console.log(`Opening ${masterName}...`);
        
        // Handle specific master types
        if (masterType === 'products') {
          showProductsPage();
        } else if (masterType === 'suppliers') {
          showSuppliersPage();
        } else if (masterType === 'size-groups') {
          showSizeGroupsPage();
        } else if (masterType === 'fabric-items') {
          showFabricItemsPage();
        } else if (masterType === 'items') {
          showItemsPage();
        } else if (masterType === 'vendors') {
          showVendorsPage();
        } else if (masterType === 'seasons') {
          showSeasonsPage();
        } else if (masterType === 'processes') {
          showProcessesPage();
        } else if (masterType === 'approvals') {
          showApprovalsPage();
        } else if (masterType === 'milestones') {
          showMilestonesPage();
        } else if (masterType === 'task-allocation') {
          showTaskAllocationPage();
        } else if (masterType === 'direct-cost-categories') {
          showDirectCostCategoriesPage();
        } else if (masterType === 'unit-capacity-mapping') {
          showUnitCapacityMappingPage();
        } else if (masterType === 'terms-conditions') {
          showTermsConditionsPage();
        } else if (masterType === 'department') {
          if (window.departmentMasterModule && typeof window.departmentMasterModule.open === 'function') {
            void window.departmentMasterModule.open();
          } else {
            window.showAppNotification?.('Department screen is unavailable. Refresh the application and retry.', 'error');
          }
        } else if (masterType === 'style-types') {
          showStyleTypesPage();
        } else if (masterType === 'manpower-master') {
          showManpowerMasterPage();
        } else if (masterType === 'factory-capacity-master') {
          showFactoryCapacityMasterPage();
        } else {
          // For other masters, show alert
          console.log(`Opening ${masterName}...`);
          // window.location.href = `/masters/${masterType}`;
        }
      }, 300);
    }

    // Global function for quick action buttons - Show specific section and hide others
    async function showSection(sectionId) {
      const guidedPlanForm = document.getElementById('productionPlanForm');
      if (sectionId !== 'tools-section' &&
          guidedPlanForm?.dataset.guidedApprovalRequired === 'true' &&
          guidedPlanForm.dataset.approvalSubmitted !== 'true' &&
          guidedPlanForm.style.display !== 'none') {
        window.showAppNotification?.(
          'Submit this Production Plan for Approval before leaving this page.',
          'warning'
        );
        return;
      }
      const screenId = sectionId.replace(/-section$/, '');
      if (!window.permissionsLoaded && typeof window.loadUserPermissionsFromDB === 'function') {
        try {
          await window.loadUserPermissionsFromDB();
          if (typeof window.applyPermissionsToUI === 'function') {
            window.applyPermissionsToUI();
          }
        } catch (error) {
          return;
        }
      }
      if (!window.hasScreenPermission || !window.hasScreenPermission(screenId)) {
        window.showAppNotification?.('You do not have permission to access this screen.', 'error');
        return;
      }
      console.log('Showing section:', sectionId);

      updatePageTitle(screenId);

      // Hide all content sections
      const allSections = document.querySelectorAll('.content-section');
      allSections.forEach(section => {
        section.style.display = 'none';
      });
      
      // Show the requested section
      const targetSection = document.getElementById(sectionId);
      if (targetSection) {
        targetSection.style.display = 'block';
        console.log('Section found and displayed:', sectionId);
        
        // Load data for specific sections
        if (sectionId === 'home-section') {
          if (typeof loadHomeDashboardData === 'function') {
            loadHomeDashboardData();
          }
        }
        
        if (sectionId === 'management-desk-section') {
          const factoryId = window.currentFactoryId || localStorage.getItem('selectedFactory');
          if (factoryId && typeof window.loadManagementDeskData === 'function') {
            window.loadManagementDeskData(factoryId);
          }
        }
        
        if (sectionId === 'prod-plan-section') {
          console.log('Production Planning section displayed');
        }
        
        // Apply specific tab permissions for Settings section
        if (sectionId === 'settings-section') {
          if (typeof window.applySettingsTabPermissions === 'function') {
            window.applySettingsTabPermissions();
          }
        }
      } else {
          console.error('Section not found:', sectionId);
        }
    }
  