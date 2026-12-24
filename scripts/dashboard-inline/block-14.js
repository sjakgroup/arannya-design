
    // Import Supabase client
    import { supabase } from '../../js/config.js';
    
    document.addEventListener('DOMContentLoaded', function() {
      const factoryDropdown = document.getElementById('factoryDropdown');
      const refreshButton = document.querySelector('.refresh-factories');
      let currentFactoryId = localStorage.getItem('selectedFactory') || '';

      // Initialize factory selection
      if (factoryDropdown) {
        // Set the saved factory if available
        if (currentFactoryId && factoryDropdown.querySelector(`option[value="${currentFactoryId}"]`)) {
          factoryDropdown.value = currentFactoryId;
        } else if (factoryDropdown.options.length > 1) {
          // Select the first factory by default if none is selected
          factoryDropdown.selectedIndex = 1;
          currentFactoryId = factoryDropdown.value;
          localStorage.setItem('selectedFactory', currentFactoryId);
        }

        // Set window.currentFactoryId for global access
        if (currentFactoryId) {
          window.currentFactoryId = currentFactoryId;
        }

        // Load initial data for the selected factory
        if (currentFactoryId && typeof window.loadFactoryData === 'function') {
          window.loadFactoryData(currentFactoryId);
        }

        // Handle factory change
        factoryDropdown.addEventListener('change', function() {
          currentFactoryId = this.value;
          if (currentFactoryId) {
            localStorage.setItem('selectedFactory', currentFactoryId);
            window.currentFactoryId = currentFactoryId;
            if (typeof window.loadFactoryData === 'function') {
              window.loadFactoryData(currentFactoryId);
            }
          }
        });
      }

      // Handle refresh button click
      if (refreshButton) {
        refreshButton.addEventListener('click', function() {
          if (currentFactoryId && typeof window.loadFactoryData === 'function') {
            window.loadFactoryData(currentFactoryId);
          } else if (factoryDropdown && factoryDropdown.value && typeof window.loadFactoryData === 'function') {
            currentFactoryId = factoryDropdown.value;
            localStorage.setItem('selectedFactory', currentFactoryId);
            window.loadFactoryData(currentFactoryId);
          }
        });
      }

      // Function to load data for a specific factory
      window.loadFactoryData = async function loadFactoryData(factoryId) {
        if (!factoryId) return;

        try {
          showLoading(true);
          
          // Update all data loading functions with the factory filter
          const [dashboardData, auditLogs, users] = await Promise.all([
            loadDashboardData(factoryId),
            loadAuditLogs(factoryId),
            loadUsers(factoryId)
          ]);

          updateUI(dashboardData, auditLogs, users);
        } catch (error) {
          console.error('Error loading factory data:', error);
          showNotification('Error loading factory data', 'error');
        } finally {
          showLoading(false);
        }
      }

      // Update the loadDashboardData function to accept factoryId
      async function loadDashboardData(factoryId) {
        try {
          // Add your dashboard data loading logic here with factory filter
          // Example:
          // const { data, error } = await supabase
          //   .from('your_table')
          //   .select('*')
          //   .eq('factory_id', factoryId);
          // 
          // return data;
          return {};
        } catch (error) {
          console.error('Error loading dashboard data:', error);
          throw error;
        }
      }

      // Load Management Desk data
      window.loadManagementDeskData = async function loadManagementDeskData(factoryId) {
        try {
          if (!supabase) {
            console.error('Supabase client not initialized');
            return;
          }

          // Fetch orders data
          const { data: ordersData, error: ordersError } = await supabase
            .from('style_orders')
            .select('*')
            .eq('factory_id', factoryId);

          if (ordersError) {
            console.error('Error fetching orders:', ordersError);
            return;
          }

          // Calculate metrics
          const totalOrders = ordersData?.length || 0;
          const totalOrdersValue = ordersData?.reduce((sum, o) => sum + ((o.order_quantity || o.quantity || 0) * (o.fob_price || 0) * (o.exchange_rate || 88)), 0) || 0;
          const enquiriesCount = ordersData?.filter(o => o.status === 'enquiry').length || 0;
          const enquiriesValue = ordersData?.filter(o => o.status === 'enquiry').reduce((sum, o) => sum + ((o.order_quantity || o.quantity || 0) * (o.fob_price || 0) * (o.exchange_rate || 88)), 0) || 0;
          
          // Calculate shipment metrics from orders
          const currentMonth = new Date().getMonth();
          const currentYear = new Date().getFullYear();
          const thisMonthOrders = ordersData?.filter(o => {
            const orderDate = new Date(o.created_at);
            return orderDate.getMonth() === currentMonth && orderDate.getFullYear() === currentYear && o.order_stage === 'complete';
          }) || [];
          
          const monthShipments = thisMonthOrders.reduce((sum, o) => sum + (o.order_quantity || 0), 0);
          const monthShipmentValue = thisMonthOrders.reduce((sum, o) => sum + ((o.order_quantity || 0) * (o.fob_price || 0) * (o.exchange_rate || 88)), 0);
          
          // Calculate on-time delivery (orders with est_pcd_date that are complete)
          const completedOrders = ordersData?.filter(o => o.order_stage === 'complete') || [];
          const onTimeOrders = completedOrders.filter(o => {
            if (!o.est_pcd_date) return false;
            const pcdDate = new Date(o.est_pcd_date);
            const completedDate = o.updated_at ? new Date(o.updated_at) : new Date();
            return completedDate <= pcdDate;
          });
          const onTimeDeliveryRate = completedOrders.length > 0 ? Math.round((onTimeOrders.length / completedOrders.length) * 100) : 0;

          // Update Management Desk cards
          document.getElementById('mgmtTotalOrders').textContent = 0;
          document.getElementById('mgmtOrdersValue').textContent = '₹0';
          document.getElementById('mgmtEnquiriesCount').textContent = 0;
          document.getElementById('mgmtEnquiriesValue').textContent = '₹0';
          document.getElementById('mgmtMonthShipments').textContent = 0;
          document.getElementById('mgmtMonthShipmentValue').textContent = '₹0';
          document.getElementById('mgmtOnTimeDelivery').textContent = '0%';

        } catch (error) {
          console.error('Error loading management desk data:', error);
        }
      }

      // Update the loadAuditLogs function to accept factoryId
      async function loadAuditLogs(factoryId) {
        try {
          if (!supabase) {
            console.error('Supabase client not initialized');
            throw new Error('Database connection error');
          }
          
          const { data, error } = await supabase
            .from('audit_logs')
            .select('*')
            .eq('factory_id', factoryId)
            .order('created_at', { ascending: false });
          
          if (error) {
            console.error('Supabase error:', error);
            throw error;
          }
          return data || [];
        } catch (error) {
          console.error('Error loading audit logs:', error);
          throw error;
        }
      }

      // Update the loadUsers function to accept factoryId
      async function loadUsers(factoryId) {
        try {
          if (!supabase) {
            console.error('Supabase client not initialized');
            throw new Error('Database connection error');
          }
          
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('factory_id', factoryId);
          
          if (error) {
            console.error('Supabase error:', error);
            throw error;
          }
          return data || [];
        } catch (error) {
          console.error('Error loading users:', error);
          throw error;
        }
      }

      // Function to update the UI with the loaded data
      function updateUI(dashboardData, auditLogs, users) {
        // Update dashboard widgets
        if (typeof updateDashboardWidgets === 'function') {
          updateDashboardWidgets(dashboardData);
        }
        
        // Update audit logs table
        if (window.renderAuditLogs && auditLogs) {
          const tbody = document.querySelector('#auditLogsTable tbody') || 
                       document.createElement('tbody');
          window.renderAuditLogs(auditLogs, tbody);
        }
        
        // Update users list
        if (users && typeof updateUsersList === 'function') {
          updateUsersList(users);
        }
      }

      // Helper function to show loading state
      function showLoading(show) {
        const loadingOverlay = document.getElementById('loadingOverlay');
        if (!loadingOverlay && show) {
          const overlay = document.createElement('div');
          overlay.id = 'loadingOverlay';
          overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(255, 255, 255, 0.8);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 9999;
            backdrop-filter: blur(2px);
          `;
          overlay.innerHTML = `
            <div class="text-center">
              <div class="spinner-border text-primary" role="status" style="width: 3rem; height: 3rem;">
                <span class="visually-hidden">Loading...</span>
              </div>
              <p class="mt-2">Loading factory data...</p>
            </div>
          `;
          document.body.appendChild(overlay);
        } else if (loadingOverlay) {
          loadingOverlay.style.display = show ? 'flex' : 'none';
          if (!show) {
            setTimeout(() => {
              if (loadingOverlay.parentNode) {
                loadingOverlay.parentNode.removeChild(loadingOverlay);
              }
            }, 300);
          }
        }
      }

      // Helper function to show notifications
      function showNotification(message, type = 'info') {
        const toastContainer = document.getElementById('toastContainer') || 
                             document.querySelector('.toast-container') || 
                             document.body;
        
        const toast = document.createElement('div');
        toast.className = `toast show align-items-center text-white bg-${type} border-0`;
        toast.role = 'alert';
        toast.setAttribute('aria-live', 'assertive');
        toast.setAttribute('aria-atomic', 'true');
        
        toast.innerHTML = `
          <div class="d-flex">
            <div class="toast-body">
              <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'} me-2"></i>
              ${message}
            </div>
            <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
          </div>
        `;
        
        toastContainer.appendChild(toast);
        
        // Auto-remove the toast after 5 seconds
        setTimeout(() => {
          toast.classList.remove('show');
          setTimeout(() => {
            if (toast.parentNode) {
              toast.parentNode.removeChild(toast);
            }
          }, 300);
        }, 5000);
      }
    });
  