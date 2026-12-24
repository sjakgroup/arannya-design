
    // Financial Year Booking Matrix Functionality
    document.addEventListener('DOMContentLoaded', function() {
      initializeFinancialMatrix();
    });

    function initializeFinancialMatrix() {
      // Year selector dropdown functionality
      const yearSelector = document.getElementById('yearSelector');
      if (yearSelector) {
        yearSelector.addEventListener('click', function(e) {
          e.stopPropagation();
          toggleYearDropdown();
        });
      }

      // Close dropdown when clicking outside
      document.addEventListener('click', function(event) {
        if (!event.target.closest('.year-selector')) {
          hideYearDropdown();
        }
      });

      // Tab functionality
      const tabButtons = document.querySelectorAll('.booking-type-tabs .tab-btn');
      tabButtons.forEach(button => {
        button.addEventListener('click', function() {
          switchTab(this);
        });
      });
    }

    function toggleYearDropdown() {
      const existingDropdown = document.querySelector('.year-dropdown');
      if (existingDropdown) {
        existingDropdown.remove();
      } else {
        const yearSelector = document.getElementById('yearSelector');
        const currentYear = document.getElementById('selectedYear').textContent;
        
        const dropdown = document.createElement('div');
        dropdown.className = 'year-dropdown';
        
        // Use available years from the database
        const yearsToShow = window.availableYears && window.availableYears.length > 0 
          ? window.availableYears 
          : ['2024-2025', '2025-2026', '2026-2027', '2027-2028'];
        
        dropdown.innerHTML = yearsToShow.map(year => 
          `<div class="year-dropdown-item" data-year="${year}">${year}</div>`
        ).join('');
        
        yearSelector.appendChild(dropdown);
        
        // Add click handlers to dropdown items
        dropdown.querySelectorAll('.year-dropdown-item').forEach(item => {
          item.addEventListener('click', function(e) {
            e.stopPropagation();
            const selectedYear = this.getAttribute('data-year');
            document.getElementById('selectedYear').textContent = selectedYear;
            hideYearDropdown();
            // Trigger the update function from the management dashboard
            if (window.updateFinancialMatrix) {
              const currentTab = document.querySelector('.booking-type-tabs .tab-btn.active')?.textContent || 'Style Bookings';
              window.updateFinancialMatrix(currentTab, selectedYear);
            }
          });
        });
        
        // Show dropdown
        setTimeout(() => {
          dropdown.classList.add('show');
        }, 10);
      }
    }

    function hideYearDropdown() {
      const existingDropdown = document.querySelector('.year-dropdown');
      if (existingDropdown) {
        existingDropdown.remove();
      }
    }

    function updateMatrixValues(year) {
      // This function is now handled by the real data updateFinancialMatrix function
      // Keeping this as a placeholder for backward compatibility
      console.log('updateMatrixValues called for year:', year, '- now using real data from updateFinancialMatrix');
    }

    function switchTab(clickedTab) {
      // Remove active class from all tabs
      const allTabs = document.querySelectorAll('.booking-type-tabs .tab-btn');
      allTabs.forEach(tab => tab.classList.remove('active'));
      
      // Add active class to clicked tab
      clickedTab.classList.add('active');
      
      // Load data for the selected tab using the real data function
      const tabType = clickedTab.textContent.trim();
      if (window.updateFinancialMatrix) {
        const selectedYear = document.getElementById('selectedYear').textContent;
        window.updateFinancialMatrix(tabType, selectedYear);
      }
    }

    function loadMatrixDataForTab(tabType) {
      // This function is now handled by the real data updateFinancialMatrix function
      console.log('loadMatrixDataForTab called for:', tabType, '- now using real data from updateFinancialMatrix');
    }

    // Costing Tab Switching Functionality
    function initializeCostingTabs() {
      const costingTabButtons = document.querySelectorAll('.costing-tab-btn');
      
      costingTabButtons.forEach(button => {
        button.addEventListener('click', function() {
          const tabName = this.getAttribute('data-tab');
          switchCostingTab(tabName);
        });
      });
    }

    function switchCostingTab(tabName) {
      console.log(`Switching to costing tab: ${tabName}`);
      
      // Remove active class from all tab buttons
      const allTabButtons = document.querySelectorAll('.costing-tab-btn');
      allTabButtons.forEach(btn => btn.classList.remove('active'));
      
      // Add active class to clicked button
      const activeButton = document.querySelector(`.costing-tab-btn[data-tab="${tabName}"]`);
      if (activeButton) {
        activeButton.classList.add('active');
      }
      
      // Hide all tab panes
      const allTabPanes = document.querySelectorAll('.costing-tab-pane');
      allTabPanes.forEach(pane => pane.classList.remove('active'));
      
      // Show selected tab pane
      const activePane = document.getElementById(`${tabName}-tab`);
      if (activePane) {
        activePane.classList.add('active');
      }
      
      // Load tab-specific data
      loadCostingTabData(tabName);
    }

    function loadCostingTabData(tabName) {
      console.log(`Loading costing data for: ${tabName}`);
      
      // Here you can add specific data loading for each tab
      switch(tabName) {
        case 'materials':
          // Load materials data
          console.log('Loading materials data...');
          break;
        case 'labor':
          // Load labor data
          console.log('Loading labor data...');
          break;
        case 'expenses':
          // Load expenses data
          console.log('Loading expenses data...');
          break;
        case 'direct-cost-categories':
          // Load Direct Cost Categories data
          console.log('Loading Direct Cost Categories data...');
          loadDirectCostCategories();
          break;
        case 'purchase-orders':
          // Load purchase orders data
          console.log('Loading purchase orders data...');
          break;
        case 'cost-sheet':
          // Load cost sheet data
          console.log('Loading cost sheet data...');
          break;
      }
    }

    // Initialize costing tabs when DOM is ready
    document.addEventListener('DOMContentLoaded', function() {
      initializeCostingTabs();
      initializeBudgetCalculations();
    });

    // Initialize all fabric-related functionality when page loads
    document.addEventListener('DOMContentLoaded', function() {
      console.log('🚀 Initializing fabric management system...');
      
      // Setup fabric name auto-generation and calculation listeners
      setupFabricNameAutoGeneration();
      
      // Run initial calculation test after a short delay
      setTimeout(() => {
        autoTestProcessCalculation();
      }, 1500);
      
      console.log('✅ Fabric management system initialized successfully!');
    });

    // Budget Setup Functions
    function initializeBudgetCalculations() {
      // Add event listeners to all budget inputs
      const budgetInputs = document.querySelectorAll('.budget-input:not([readonly])');
      budgetInputs.forEach(input => {
        input.addEventListener('input', function() {
          // Remove currency formatting for calculation
          this.value = this.value.replace(/[₹,]/g, '');
          calculateBudgetTotals();
        });
        input.addEventListener('change', function() {
          // Format with currency symbol on change
          const value = parseFloat(this.value) || 0;
          this.value = formatCurrency(value);
          calculateBudgetTotals();
        });
        input.addEventListener('focus', function() {
          // Remove currency formatting when editing
          this.value = this.value.replace(/[₹,]/g, '');
        });
      });

      // Add event listener to quantity input
      const quantityInput = document.querySelector('.budget-quantity-input');
      if (quantityInput) {
        quantityInput.addEventListener('input', calculateBudgetTotals);
      }

      // Add event listeners to save and cancel buttons
      const saveBtn = document.querySelector('.budget-save-btn');
      const cancelBtn = document.querySelector('.budget-cancel-btn');
      if (saveBtn) {
        saveBtn.addEventListener('click', saveBudgetData);
      }
      if (cancelBtn) {
        cancelBtn.addEventListener('click', cancelBudgetEdit);
      }
    }

    function calculateBudgetTotals() {
      // Calculate Direct Materials Total
      const fabricCost = parseFloat(document.querySelector('input[placeholder*="Fabric Cost"]').value) || 0;
      const trimsCost = parseFloat(document.querySelector('input[placeholder*="Trims Cost"]').value) || 0;
      const jobWorkCost = parseFloat(document.querySelector('input[placeholder*="Job Work Cost"]').value) || 0;
      const dmTotal = fabricCost + trimsCost + jobWorkCost;
      
      const dmTotalInput = document.querySelector('.budget-item.total .total-input');
      if (dmTotalInput) {
        dmTotalInput.value = dmTotal.toFixed(2);
      }

      // Calculate Direct Labor Total
      const cuttingCost = parseFloat(document.querySelector('input[placeholder*="Cutting Cost"]').value) || 0;
      const stitchingOutCost = parseFloat(document.querySelector('input[placeholder*="Stitching (Outsourced) Cost"]').value) || 0;
      const stitchingInCost = parseFloat(document.querySelector('input[placeholder*="Stitching (Internal) Cost"]').value) || 0;
      const washingCost = parseFloat(document.querySelector('input[placeholder*="Washing Cost"]').value) || 0;
      const finishingCost = parseFloat(document.querySelector('input[placeholder*="Finishing Cost"]').value) || 0;
      const pressingCost = parseFloat(document.querySelector('input[placeholder*="Pressing Cost"]').value) || 0;
      const packingCost = parseFloat(document.querySelector('input[placeholder*="Packing Cost"]').value) || 0;
      const otherLaborCost = parseFloat(document.querySelector('input[placeholder*="Other Labor Cost"]').value) || 0;
      const dlTotal = cuttingCost + stitchingOutCost + stitchingInCost + washingCost + finishingCost + pressingCost + packingCost + otherLaborCost;
      
      const dlTotalInputs = document.querySelectorAll('.budget-item.total .total-input');
      if (dlTotalInputs[1]) {
        dlTotalInputs[1].value = dlTotal.toFixed(2);
      }

      // Calculate Total Budget Cost
      const expensesCost = parseFloat(document.querySelector('input[placeholder*="Expenses Cost"]').value) || 0;
      const totalBudgetCost = dmTotal + dlTotal + expensesCost;
      
      const totalBudgetInput = document.querySelector('.budget-item.total .total-input');
      if (totalBudgetInput && totalBudgetInput.parentElement.parentElement.querySelector('.budget-item-label').textContent.includes('Total Budget Cost')) {
        totalBudgetInput.value = totalBudgetCost.toFixed(2);
      }

      // Calculate Total Order Value
      const quantity = parseFloat(document.querySelector('.budget-quantity-input').value) || 11000;
      const totalOrderValue = totalBudgetCost * quantity;
      
      const grandTotalInput = document.querySelector('.grand-total-input');
      if (grandTotalInput) {
        grandTotalInput.value = totalOrderValue.toFixed(2);
      }
    }

    // Currency formatting functions
    function formatCurrency(amount) {
      return '₹' + parseFloat(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    function formatCurrencyForInput(amount) {
      return parseFloat(amount).toFixed(2);
    }

    function parseCurrency(value) {
      // Remove currency symbol and commas, then parse as float
      return parseFloat(value.replace(/[₹,]/g, ''));
    }

    function saveBudgetData() {
      console.log('Saving budget data...');
      
      // Collect all budget data
      const budgetData = {
        directMaterials: {
          fabricCost: parseFloat(document.querySelector('input[placeholder*="Fabric Cost"]').value) || 0,
          trimsCost: parseFloat(document.querySelector('input[placeholder*="Trims Cost"]').value) || 0,
          jobWorkCost: parseFloat(document.querySelector('input[placeholder*="Job Work Cost"]').value) || 0
        },
        directLabor: {
          cuttingCost: parseFloat(document.querySelector('input[placeholder*="Cutting Cost"]').value) || 0,
          stitchingOutCost: parseFloat(document.querySelector('input[placeholder*="Stitching (Outsourced) Cost"]').value) || 0,
          stitchingInCost: parseFloat(document.querySelector('input[placeholder*="Stitching (Internal) Cost"]').value) || 0,
          washingCost: parseFloat(document.querySelector('input[placeholder*="Washing Cost"]').value) || 0,
          finishingCost: parseFloat(document.querySelector('input[placeholder*="Finishing Cost"]').value) || 0,
          pressingCost: parseFloat(document.querySelector('input[placeholder*="Pressing Cost"]').value) || 0,
          packingCost: parseFloat(document.querySelector('input[placeholder*="Packing Cost"]').value) || 0,
          otherLaborCost: parseFloat(document.querySelector('input[placeholder*="Other Labor Cost"]').value) || 0
        },
        directExpenses: {
          expensesCost: parseFloat(document.querySelector('input[placeholder*="Expenses Cost"]').value) || 0
        },
        quantity: parseFloat(document.querySelector('.budget-quantity-input').value) || 11000
      };
      
      console.log('Budget Data:', budgetData);
      
      // Show success message
      showNotification('Budget data saved successfully!', 'success');
    }

    function cancelBudgetEdit() {
      console.log('Cancelling budget edit...');
      
      // Clear all input fields
      const budgetInputs = document.querySelectorAll('.budget-input:not([readonly])');
      budgetInputs.forEach(input => {
        input.value = '';
      });
      
      // Reset quantity to default
      const quantityInput = document.querySelector('.budget-quantity-input');
      if (quantityInput) {
        quantityInput.value = '11000';
      }
      
      // Recalculate totals
      calculateBudgetTotals();
      
      // Show notification
      showNotification('Budget edit cancelled', 'info');
    }

    function showNotification(message, type) {
      // Create notification element
      const notification = document.createElement('div');
      notification.className = `notification notification-${type}`;
      notification.textContent = message;
      
      // Add styles
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 1rem 1.5rem;
        border-radius: 6px;
        color: white;
        font-weight: 500;
        z-index: 9999;
        animation: slideIn 0.3s ease-out;
      `;
      
      // Set background color based on type
      switch(type) {
        case 'success':
          notification.style.background = '#28a745';
          break;
        case 'error':
          notification.style.background = '#dc3545';
          break;
        case 'info':
          notification.style.background = '#17a2b8';
          break;
        default:
          notification.style.background = '#6c757d';
      }
      
      // Add to document
      document.body.appendChild(notification);
      
      // Remove after 3 seconds
      setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => {
          document.body.removeChild(notification);
        }, 300);
      }, 3000);
    }
  