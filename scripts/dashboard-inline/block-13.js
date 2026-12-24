
    // Audit Logs Functionality
    let auditLogsInitialized = false;
    let currentAuditPage = 1;
    const auditLogsPerPage = 10;
    let currentFilters = {
      search: '',
      action: '',
      dateFrom: '',
      dateTo: ''
    };

    // Debounce function for search
    function debounce(func, wait) {
      let timeout;
      return function executedFunction(...args) {
        const later = () => {
          clearTimeout(timeout);
          func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
      };
    }

    // Initialize audit log filters
    function initializeAuditFilters() {
      // Search input
      const searchInput = document.getElementById('auditLogSearch');
      if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
          currentFilters.search = searchInput.value.trim();
          currentAuditPage = 1;
          loadAuditLogs();
        }, 300));
      }
      
      // Action filter
      const actionFilter = document.getElementById('actionFilterDropdown');
      if (actionFilter) {
        const actionItems = document.querySelectorAll('.audit-action-filter');
        actionItems.forEach(item => {
          item.addEventListener('click', (e) => {
            e.preventDefault();
            const action = item.getAttribute('data-action');
            currentFilters.action = action;
            currentAuditPage = 1;
            updateActiveFilters();
            loadAuditLogs();
          });
        });
      }
    }
    
    // Update active filters display
    function updateActiveFilters() {
      const activeFiltersContainer = document.getElementById('activeFilters');
      if (!activeFiltersContainer) return;
      
      activeFiltersContainer.innerHTML = '';
      
      // Add search filter if present
      if (currentFilters.search) {
        addActiveFilter('search', `Search: ${currentFilters.search}`, 'fa-search');
      }
      
      // Add action filter if present
      if (currentFilters.action) {
        addActiveFilter('action', `Action: ${currentFilters.action}`, 'fa-bolt');
      }
      
      // Show/hide filter container
      activeFiltersContainer.style.display = activeFiltersContainer.children.length > 0 ? 'flex' : 'none';
    }
    
    // Add an active filter chip
    function addActiveFilter(type, label, iconClass) {
      const activeFiltersContainer = document.getElementById('activeFilters');
      if (!activeFiltersContainer) return;
      
      const chip = document.createElement('div');
      chip.className = 'badge bg-light text-dark d-flex align-items-center me-2 mb-2';
      chip.innerHTML = `
        <i class="fas ${iconClass} me-1"></i>
        <span class="me-2">${label}</span>
        <button type="button" class="btn-close btn-close-sm" aria-label="Remove filter" data-filter-type="${type}"></button>
      `;
      
      // Add remove filter handler
      const removeBtn = chip.querySelector('button');
      if (removeBtn) {
        removeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const filterType = removeBtn.getAttribute('data-filter-type');
          if (filterType === 'search') {
            currentFilters.search = '';
            const searchInput = document.getElementById('auditLogSearch');
            if (searchInput) searchInput.value = '';
          } else if (filterType === 'action') {
            currentFilters.action = '';
          }
          currentAuditPage = 1;
          updateActiveFilters();
          loadAuditLogs();
        });
      }
      
      activeFiltersContainer.appendChild(chip);
    }
    
    // Initialize audit logs
    function initializeAuditLogs() {
      if (auditLogsInitialized) return;
      
      const auditSection = document.getElementById('audit-logs-section');
      if (!auditSection) {
        console.warn('Audit logs section not found in the DOM');
        return;
      }
      
      try {
        // Initialize filters and load logs
        initializeAuditFilters();
        loadAuditLogs();
        
        // Mark as initialized
        auditLogsInitialized = true;
      } catch (error) {
        console.error('Error initializing audit logs:', error);
      }
    }
    
    // Set up section change handler
    document.addEventListener('DOMContentLoaded', function() {
      // Initialize audit logs when the section is shown
      const auditLogsLink = document.querySelector('[data-section="audit-logs"]');
      if (auditLogsLink) {
        auditLogsLink.addEventListener('click', function(e) {
          e.preventDefault();
          // Hide all sections
          document.querySelectorAll('.content-section').forEach(section => {
            section.style.display = 'none';
          });
          
          // Show audit logs section and initialize if needed
          const auditSection = document.getElementById('audit-logs-section');
          if (auditSection) {
            auditSection.style.display = 'block';
            
            // Initialize audit logs if not already done
            if (!auditLogsInitialized) {
              initializeAuditLogs();
            }
          }
        });
      }
      
      // Initialize action filter dropdown
      document.querySelectorAll('.action-filter').forEach(item => {
        item.addEventListener('click', function(e) {
          e.preventDefault();
          const action = this.getAttribute('data-action');
          currentFilters.action = action;
          currentAuditPage = 1;
          updateActiveFilters();
          loadAuditLogs();
        });
      });
      
      // Initialize date inputs to today and 30 days ago by default
      const today = new Date();
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(today.getDate() - 30);
      
      document.getElementById('dateFrom').valueAsDate = thirtyDaysAgo;
      document.getElementById('dateTo').valueAsDate = today;
      
      // Set default date range
      currentFilters.dateFrom = thirtyDaysAgo.toISOString().split('T')[0];
      currentFilters.dateTo = today.toISOString().split('T')[0];
      
      // Initialize search with debounce
      const searchInput = document.getElementById('auditLogSearch');
      if (searchInput) {
        searchInput.addEventListener('input', debounce(function() {
          currentFilters.search = this.value.trim();
          currentAuditPage = 1;
          updateActiveFilters();
          loadAuditLogs();
        }, 500));
      }
    });
    
    // Apply date range filter
    function applyDateRange() {
      const dateFrom = document.getElementById('dateFrom').value;
      const dateTo = document.getElementById('dateTo').value;
      
      if (dateFrom && dateTo) {
        currentFilters.dateFrom = dateFrom;
        currentFilters.dateTo = dateTo;
        currentAuditPage = 1;
        updateActiveFilters();
        loadAuditLogs();
      }
    }
    
    // Reset date range filter
    function resetDateRange() {
      document.getElementById('dateFrom').value = '';
      document.getElementById('dateTo').value = '';
      currentFilters.dateFrom = '';
      currentFilters.dateTo = '';
      currentAuditPage = 1;
      updateActiveFilters();
      loadAuditLogs();
    }
    
    // Update active filters display
    function updateActiveFilters() {
      const activeFiltersContainer = document.getElementById('activeFilters');
      if (!activeFiltersContainer) return;
      
      let activeFilters = [];
      
      // Add action filter if set
      if (currentFilters.action) {
        activeFilters.push({
          type: 'action',
          label: `Action: ${currentFilters.action}`,
          value: currentFilters.action,
          icon: currentFilters.action === 'CREATE' ? 'plus-circle' : 
                currentFilters.action === 'UPDATE' ? 'edit' : 'trash-alt',
          color: currentFilters.action === 'CREATE' ? 'success' : 
                currentFilters.action === 'UPDATE' ? 'warning' : 'danger'
        });
      }
      
      // Add date range filter if set
      if (currentFilters.dateFrom && currentFilters.dateTo) {
        const fromDate = new Date(currentFilters.dateFrom).toLocaleDateString();
        const toDate = new Date(currentFilters.dateTo).toLocaleDateString();
        activeFilters.push({
          type: 'date',
          label: `Date: ${fromDate} to ${toDate}`,
          value: `${currentFilters.dateFrom},${currentFilters.dateTo}`,
          icon: 'calendar-alt',
          color: 'info'
        });
      }
      
      // Add search term if set
      if (currentFilters.search) {
        activeFilters.push({
          type: 'search',
          label: `Search: ${currentFilters.search}`,
          value: currentFilters.search,
          icon: 'search',
          color: 'secondary'
        });
      }
      
      // Clear existing filters
      activeFiltersContainer.innerHTML = '';
      
      // Add active filters
      activeFilters.forEach(filter => {
        const filterBadge = document.createElement('span');
        filterBadge.className = `badge bg-${filter.color}-subtle text-${filter.color} d-flex align-items-center`;
        filterBadge.style.cursor = 'pointer';
        filterBadge.innerHTML = `
          <i class="fas fa-${filter.icon} me-1"></i>
          ${filter.label}
          <button type="button" class="btn-close btn-close-white ms-2" aria-label="Remove" style="font-size: 0.5rem;"></button>
        `;
        
        // Add click handler to remove filter
        const closeBtn = filterBadge.querySelector('.btn-close');
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (filter.type === 'action') currentFilters.action = '';
          if (filter.type === 'date') {
            currentFilters.dateFrom = '';
            currentFilters.dateTo = '';
            document.getElementById('dateFrom').value = '';
            document.getElementById('dateTo').value = '';
          }
          if (filter.type === 'search') {
            currentFilters.search = '';
            const searchInput = document.getElementById('auditLogSearch');
            if (searchInput) searchInput.value = '';
          }
          currentAuditPage = 1;
          updateActiveFilters();
          loadAuditLogs();
        });
        
        activeFiltersContainer.appendChild(filterBadge);
      });
      
      // Show/hide filters container based on active filters
      document.getElementById('auditLogsFilters').style.display = activeFilters.length > 0 ? 'block' : 'none';
    }

    // Format date
    function formatAuditDate(dateString) {
      if (!dateString) return 'N/A';
      const options = { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      };
      return new Date(dateString).toLocaleString('en-US', options);
    }

    // Load audit logs
    async function loadAuditLogs() {
      const table = document.getElementById('auditLogsTable');
      
      if (!table) {
        console.error('Audit logs table not found');
        return;
      }
      
      try {
        // Ensure we have a valid Supabase client
        const supabase = await ensureSupabaseClient();
        
        // Get or create tbody
        let tbody = table.querySelector('tbody');
        if (!tbody) {
          tbody = document.createElement('tbody');
          table.appendChild(tbody);
        }
        
        // Show loading state
        tbody.innerHTML = `
          <tr>
            <td colspan="6" class="text-center py-4">
              <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
              </div>
              <p class="mt-2">Loading audit logs...</p>
            </td>
          </tr>
        `;
        
        // Build the query with error handling
        let query = supabase
          .from('role_audit_log_view')
          .select('*', { count: 'exact' })
          .order('created_at', { ascending: false })
          .range((currentAuditPage - 1) * auditLogsPerPage, (currentAuditPage * auditLogsPerPage) - 1);
        
        // Apply search filter if search term exists
        if (currentFilters.search) {
          query = query.or(`role_name.ilike.%${currentFilters.search}%,user_email.ilike.%${currentFilters.search}%`);
        }
        
        // Apply action filter
        if (currentFilters.action) {
          query = query.eq('action', currentFilters.action);
        }
        
        // Apply date range filter
        if (currentFilters.dateFrom) {
          query = query.gte('created_at', `${currentFilters.dateFrom}T00:00:00`);
        }
        
        if (currentFilters.dateTo) {
          query = query.lte('created_at', `${currentFilters.dateTo}T23:59:59`);
        }
        
        const { data, error, count } = await query;
        
        if (error) {
          console.error('Supabase query error:', error);
          // Handle 400 error specifically (permission denied)
          if (error.code === '400' || error.status === 400) {
            tbody.innerHTML = `
              <tr>
                <td colspan="6" class="text-center text-danger py-4">
                  <i class="fas fa-exclamation-triangle fa-2x mb-2"></i>
                  <p class="mb-0">Access Denied</p>
                  <small>You don't have permission to view audit logs.</small>
                </td>
              </tr>
            `;
            return;
          }
          throw error;
        }
        
        // Update pagination info
        const totalPages = Math.ceil(count / auditLogsPerPage);
        
        // Clear the table
        tbody.innerHTML = '';
        
        if (!data || data.length === 0) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6" class="text-center py-4">
                <i class="fas fa-clipboard-list fa-2x text-muted mb-2"></i>
                <p class="mb-0">No audit logs found</p>
                <small class="text-muted">No records match your current filters</small>
              </td>
            </tr>
          `;
          return;
        }
        
        // Add rows to the table
        data.forEach(log => {
          const row = document.createElement('tr');
          
          // Format action badge
          let actionBadge = '';
          if (log.action === 'CREATE') {
            actionBadge = '<span class="badge bg-success">Create</span>';
          } else if (log.action === 'UPDATE') {
            actionBadge = '<span class="badge bg-warning text-dark">Update</span>';
          } else if (log.action === 'DELETE') {
            actionBadge = '<span class="badge bg-danger">Delete</span>';
          } else {
            actionBadge = `<span class="badge bg-secondary">${log.action || 'N/A'}</span>`;
          }
          
          // Format changes preview
          let changesPreview = 'View details';
          if (log.changes) {
            try {
              const changes = typeof log.changes === 'string' ? JSON.parse(log.changes) : log.changes;
              const changeCount = Object.keys(changes).length;
              changesPreview = `${changeCount} change${changeCount !== 1 ? 's' : ''} made`;
            } catch (e) {
              console.error('Error parsing changes:', e);
            }
          }
          
          row.innerHTML = `
            <td>${formatAuditDate(log.created_at)}</td>
            <td>${actionBadge}</td>
            <td>${log.role_name || 'N/A'}</td>
            <td>${log.user_email || 'System'}</td>
            <td>
              <button class="btn btn-sm btn-outline-primary" onclick="showAuditLogDetails(${JSON.stringify(log).replace(/"/g, '&quot;')})">
                ${changesPreview}
              </button>
            </td>
          `;
          
          tbody.appendChild(row);
        });
        
        // Update pagination
        updateAuditPagination(totalPages);
        
      } catch (error) {
        console.error('Error loading audit logs:', error);
        // Get tbody again in case it's out of scope
        const tbody = table.querySelector('tbody');
        if (tbody) {
          tbody.innerHTML = `
            <tr>
              <td colspan="6" class="text-center text-danger py-4">
                <i class="fas fa-exclamation-circle fa-2x mb-2"></i>
                <p class="mb-0">Failed to load audit logs</p>
                <small>${error.message || 'Please try again later'}</small>
              </td>
            </tr>
          `;
        }
      }
    }

    // Export audit logs to CSV/Excel/PDF
    async function exportAuditLogs(format) {
      try {
        // Show loading state
        const exportBtn = document.querySelector(`[onclick*="exportAuditLogs('${format}')"]`);
        const originalHtml = exportBtn?.innerHTML;
        if (exportBtn) {
          exportBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span> Exporting...';
          exportBtn.disabled = true;
        }

        // Build the query with all current filters but no pagination
        let query = supabase
          .from('role_audit_log_view')
          .select('*')
          .order('created_at', { ascending: false });
        
        // Apply all current filters
        if (currentFilters.search) {
          query = query.or(`role_name.ilike.%${currentFilters.search}%,user_email.ilike.%${currentFilters.search}%`);
        }
        
        if (currentFilters.action) {
          query = query.eq('action', currentFilters.action);
        }
        
        if (currentFilters.dateFrom) {
          query = query.gte('created_at', `${currentFilters.dateFrom}T00:00:00`);
        }
        
        if (currentFilters.dateTo) {
          query = query.lte('created_at', `${currentFilters.dateTo}T23:59:59`);
        }
        
        const { data: logs, error } = await query;
        
        if (error) throw error;
        
        if (!logs || logs.length === 0) {
          showToast('No data to export', 'warning');
          return;
        }
        
        // Format data for export
        const exportData = logs.map(log => ({
          'Date': formatAuditDate(log.created_at),
          'Action': log.action,
          'Role': log.role_name || 'N/A',
          'User': log.user_email || 'System',
          'Changes': log.changes ? JSON.stringify(log.changes) : 'No changes',
          'IP Address': log.ip_address || 'N/A',
          'User Agent': log.user_agent || 'N/A'
        }));
        
        // Create CSV content
        if (format === 'csv') {
          const headers = Object.keys(exportData[0]);
          const csvRows = [
            headers.join(','),
            ...exportData.map(row => 
              headers.map(field => 
                `"${String(row[field] || '').replace(/"/g, '""')}"`
              ).join(',')
            )
          ];
          
          const csvContent = csvRows.join('\n');
          const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.setAttribute('href', url);
          link.setAttribute('download', `audit-logs-${new Date().toISOString().split('T')[0]}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } 
        // For Excel/PDF, we'll use a library like SheetJS (xlsx) and jsPDF
        // This is a simplified example - you might need to include these libraries
        else if (format === 'excel') {
          // This requires the SheetJS library to be included
          if (typeof XLSX === 'undefined') {
            throw new Error('SheetJS library is required for Excel export');
          }
          
          const ws = XLSX.utils.json_to_sheet(exportData);
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, 'Audit Logs');
          XLSX.writeFile(wb, `audit-logs-${new Date().toISOString().split('T')[0]}.xlsx`);
        } 
        else if (format === 'pdf') {
          // This requires jsPDF and autoTable to be included
          if (typeof jsPDF === 'undefined' || typeof autoTable === 'undefined') {
            throw new Error('jsPDF and autoTable libraries are required for PDF export');
          }
          
          const doc = new jsPDF();
          doc.text('Audit Logs', 14, 20);
          
          // Add filters info
          let filtersText = 'Filters: ';
          if (currentFilters.action) filtersText += `Action: ${currentFilters.action} `;
          if (currentFilters.dateFrom && currentFilters.dateTo) {
            filtersText += `Date: ${currentFilters.dateFrom} to ${currentFilters.dateTo} `;
          }
          if (currentFilters.search) {
            filtersText += `Search: ${currentFilters.search} `;
          }
          
          doc.setFontSize(10);
          doc.text(filtersText, 14, 30);
          
          // AutoTable for the data
          doc.autoTable({
            head: [['Date', 'Action', 'Role', 'User', 'IP Address']],
            body: logs.map(log => [
              formatAuditDate(log.created_at),
              log.action,
              log.role_name || 'N/A',
              log.user_email || 'System',
              log.ip_address || 'N/A'
            ]),
            startY: 40,
            styles: { fontSize: 8 },
            headStyles: { fillColor: [41, 128, 185] }
          });
          
          doc.save(`audit-logs-${new Date().toISOString().split('T')[0]}.pdf`);
        }
        
        showToast(`Exported ${logs.length} records successfully`, 'success');
        
      } catch (error) {
        console.error('Export error:', error);
        showToast(`Export failed: ${error.message}`, 'danger');
      } finally {
        // Restore button state
        const exportBtn = document.querySelector(`[onclick*="exportAuditLogs('${format}')"]`);
        if (exportBtn && originalHtml) {
          exportBtn.innerHTML = originalHtml;
          exportBtn.disabled = false;
        }
      }
    }
    
    // Update pagination controls
    function updateAuditPagination(totalPages) {
      const pagination = document.getElementById('auditPagination');
      const paginationInfo = document.getElementById('auditPaginationInfo');
      
      if (!pagination || !paginationInfo) return;
      
      // Update pagination info
      const start = Math.min((currentAuditPage - 1) * auditLogsPerPage + 1, totalPages * auditLogsPerPage);
      const end = Math.min(currentAuditPage * auditLogsPerPage, totalPages * auditLogsPerPage);
      paginationInfo.textContent = `Showing ${start} to ${end} of ${totalPages * auditLogsPerPage} entries`;
      
      // Clear existing pagination
      pagination.innerHTML = '';
      
      if (totalPages <= 1) return;
      
      // Previous button
      pagination.innerHTML += `
        <li class="page-item ${currentAuditPage === 1 ? 'disabled' : ''}">
          <a class="page-link" href="#" onclick="changeAuditPage(${currentAuditPage - 1})" aria-label="Previous">
            <span aria-hidden="true">&laquo;</span>
          </a>
        </li>
      `;
      
      // Page numbers
      const maxPages = 5;
      let startPage = Math.max(1, currentAuditPage - Math.floor(maxPages / 2));
      let endPage = Math.min(totalPages, startPage + maxPages - 1);
      
      if (endPage - startPage + 1 < maxPages) {
        startPage = Math.max(1, endPage - maxPages + 1);
      }
      
      if (startPage > 1) {
        pagination.innerHTML += `
          <li class="page-item">
            <a class="page-link" href="#" onclick="changeAuditPage(1)">1</a>
          </li>
        `;
        if (startPage > 2) {
          pagination.innerHTML += `
            <li class="page-item disabled">
              <span class="page-link">...</span>
            </li>
          `;
        }
      }
      
      for (let i = startPage; i <= endPage; i++) {
        pagination.innerHTML += `
          <li class="page-item ${i === currentAuditPage ? 'active' : ''}">
            <a class="page-link" href="#" onclick="changeAuditPage(${i})">${i}</a>
          </li>
        `;
      }
      
      if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
          pagination.innerHTML += `
            <li class="page-item disabled">
              <span class="page-link">...</span>
            </li>
          `;
        }
        pagination.innerHTML += `
          <li class="page-item">
            <a class="page-link" href="#" onclick="changeAuditPage(${totalPages})">${totalPages}</a>
          </li>
        `;
      }
      
      // Next button
      pagination.innerHTML += `
        <li class="page-item ${currentAuditPage === totalPages ? 'disabled' : ''}">
          <a class="page-link" href="#" onclick="changeAuditPage(${currentAuditPage + 1})" aria-label="Next">
            <span aria-hidden="true">&raquo;</span>
          </a>
        </li>
      `;
    }
    
    // Change page
    function changeAuditPage(page) {
      if (page < 1 || page > Math.ceil(totalAuditLogs / auditLogsPerPage)) return;
      currentAuditPage = page;
      loadAuditLogs();
      // Scroll to top of the table
      const table = document.getElementById('auditLogsTable');
      if (table) {
        table.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    
    // Show audit log details in a modal
    function showAuditLogDetails(log) {
      const modal = new bootstrap.Modal(document.getElementById('auditLogModal'));
      const modalTitle = document.getElementById('auditLogModalLabel');
      const modalBody = document.getElementById('auditLogModalBody');
      
      if (!modal || !modalTitle || !modalBody) return;
      
      // Set modal title
      modalTitle.textContent = `Audit Log - ${log.action} ${log.role_name || 'Role'}`;
      
      // Format changes for display
      let changesHtml = '<div class="mb-3">';
      
      try {
        const changes = typeof log.changes === 'string' ? JSON.parse(log.changes) : log.changes || {};
        
        if (Object.keys(changes).length === 0) {
          changesHtml += '<p>No changes recorded</p>';
        } else {
          changesHtml += '<div class="table-responsive"><table class="table table-sm">';
          changesHtml += '<thead><tr><th>Field</th><th>Old Value</th><th>New Value</th></tr></thead><tbody>';
          
          Object.entries(changes).forEach(([field, change]) => {
            const oldValue = typeof change.old === 'object' ? JSON.stringify(change.old) : change.old;
            const newValue = typeof change.new === 'object' ? JSON.stringify(change.new) : change.new;
            
            changesHtml += `
              <tr>
                <td><strong>${field}</strong></td>
                <td class="text-danger">${oldValue || '<em>empty</em>'}</td>
                <td class="text-success">${newValue || '<em>empty</em>'}</td>
              </tr>
            `;
          });
          
          changesHtml += '</tbody></table></div>';
        }
      } catch (e) {
        console.error('Error parsing changes:', e);
        changesHtml += '<p class="text-danger">Error parsing changes data</p>';
      }
      
      changesHtml += '</div>';
      
      // Set modal content
      modalBody.innerHTML = `
        <div class="row mb-3">
          <div class="col-md-6">
            <p><strong>Date:</strong> ${formatAuditDate(log.created_at)}</p>
            <p><strong>Action:</strong> <span class="badge ${log.action === 'CREATE' ? 'bg-success' : log.action === 'UPDATE' ? 'bg-warning text-dark' : 'bg-danger'}">${log.action}</span></p>
            <p><strong>Role:</strong> ${log.role_name || 'N/A'}</p>
          </div>
          <div class="col-md-6">
            <p><strong>User:</strong> ${log.user_email || 'System'}</p>
            ${log.ip_address ? `<p><strong>IP Address:</strong> ${log.ip_address}</p>` : ''}
            ${log.user_agent ? `<p><strong>User Agent:</strong> <small class="text-muted">${log.user_agent}</small></p>` : ''}
          </div>
        </div>
        <div class="border-top pt-3">
          <h6 class="mb-3">Changes:</h6>
          ${changesHtml}
        </div>
      `;
      
      // Show the modal
      modal.show();
    }
    
    // Helper function to show toast notifications
    function showToast(message, type = 'info') {
      console.log(`Toast [${type}]: ${message}`);
      
      // Create simple toast element
      const toast = document.createElement('div');
      toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : type === 'warning' ? '#f59e0b' : '#3b82f6'};
        color: white;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        z-index: 10000;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        animation: slideIn 0.3s ease;
      `;
      toast.textContent = message;
      
      document.body.appendChild(toast);
      
      // Remove after 3 seconds
      setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
          if (document.body.contains(toast)) {
            document.body.removeChild(toast);
          }
        }, 300);
      }, 3000);
    }
    
    // Initialize debounced search
    const debouncedSearchAuditLogs = debounce(loadAuditLogs, 500);
    
    // Dynamic title update function
    function updatePageTitle(section) {
      const sectionTitles = {
        'home': 'Dashboard',
        'costing': 'Costing Analysis',
        'management-desk': 'Management Desk',
        'financial-matrix': 'Financial Matrix',
        'style-analysis': 'Style Analysis',
        'order-management': 'Order Management',
        'production': 'Production',
        'quality': 'Quality',
        'hr': 'HR',
        'settings': 'Settings'
      };
      
      const title = sectionTitles[section] || 'Dashboard';
      document.title = `${title} !ERO`;
    }

    // Initialize tooltips
    document.addEventListener('DOMContentLoaded', function() {
      const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
      tooltipTriggerList.map(function (tooltipTriggerEl) {
        return new bootstrap.Tooltip(tooltipTriggerEl);
      });
    });

    // Function to render audit logs in the table
    function renderAuditLogs(logs, tbody) {
      if (!tbody) {
        const table = document.querySelector('#auditLogsTable');
        if (!table) return;
        
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }
      
      if (!logs || logs.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" class="text-center py-4">
              <i class="fas fa-inbox fa-2x text-muted mb-2"></i>
              <p class="mb-0">No audit logs found</p>
              <p class="text-muted small">When role changes are made, they will appear here.</p>
            </td>
          </tr>
        `;
        return;
      }
      
      tbody.innerHTML = logs.map(log => `
        <tr class="audit-log-row" style="cursor: pointer;" onclick="showAuditLogDetails(${JSON.stringify(log).replace(/'/g, '&#39;')})">
          <td>${formatAuditDate(log.created_at)}</td>
          <td>
            <span class="badge ${log.action === 'CREATE' ? 'bg-success' : log.action === 'UPDATE' ? 'bg-warning text-dark' : 'bg-danger'}">
              <i class="fas ${log.action === 'CREATE' ? 'fa-plus-circle' : log.action === 'UPDATE' ? 'fa-edit' : 'fa-trash-alt'} me-1"></i>
              ${log.action}
            </span>
          </td>
          <td>${log.role_name || 'N/A'}</td>
          <td>${log.user_name || log.user_email || 'System'}</td>
          <td class="changes-preview" title="${log.action === 'UPDATE' ? 'Click to view changes' : ''}">
            ${log.action === 'UPDATE' ? 'Permissions updated' : log.action === 'CREATE' ? 'Role created' : 'Role deleted'}
          </td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary" onclick="event.stopPropagation(); showAuditLogDetails(${JSON.stringify(log).replace(/'/g, '&#39;')})">
              <i class="fas fa-eye"></i> View
            </button>
          </td>
        </tr>
      `).join('');
    }

    // Update pagination
    function updateAuditPagination(totalPages, totalItems) {
      const pagination = document.getElementById('auditPagination');
      const paginationInfo = document.getElementById('auditPaginationInfo');
      
      if (!pagination || !paginationInfo) return;
      
      // Update pagination info
      const start = Math.min((currentAuditPage - 1) * auditLogsPerPage + 1, totalItems);
      const end = Math.min(currentAuditPage * auditLogsPerPage, totalItems);
      paginationInfo.textContent = `Showing ${start} to ${end} of ${totalItems} entries`;
      
      // Clear existing pagination
      pagination.innerHTML = '';
      
      if (totalPages <= 1) return;
      
      // Previous button
      pagination.innerHTML += `
        <li class="page-item ${currentAuditPage === 1 ? 'disabled' : ''}">
          <a class="page-link" href="#" data-page="${currentAuditPage - 1}" aria-label="Previous">
            <span aria-hidden="true">&laquo;</span>
          </a>
        </li>
      `;
      
      // Page numbers
      const maxPages = 5;
      let startPage = Math.max(1, currentAuditPage - Math.floor(maxPages / 2));
      let endPage = Math.min(totalPages, startPage + maxPages - 1);
      
      if (endPage - startPage + 1 < maxPages) {
        startPage = Math.max(1, endPage - maxPages + 1);
      }
      
      if (startPage > 1) {
        pagination.innerHTML += `
          <li class="page-item">
            <a class="page-link" href="#" data-page="1">1</a>
          </li>
          ${startPage > 2 ? '<li class="page-item disabled"><span class="page-link">...</span></li>' : ''}
        `;
      }
      
      for (let i = startPage; i <= endPage; i++) {
        pagination.innerHTML += `
          <li class="page-item ${i === currentAuditPage ? 'active' : ''}">
            <a class="page-link" href="#" data-page="${i}">${i}</a>
          </li>
        `;
      }
      
      if (endPage < totalPages) {
        pagination.innerHTML += `
          ${endPage < totalPages - 1 ? '<li class="page-item disabled"><span class="page-link">...</span></li>' : ''}
          <li class="page-item">
            <a class="page-link" href="#" data-page="${totalPages}">${totalPages}</a>
          </li>
        `;
      }
      
      // Next button
      pagination.innerHTML += `
        <li class="page-item ${currentAuditPage === totalPages ? 'disabled' : ''}">
          <a class="page-link" href="#" data-page="${currentAuditPage + 1}" aria-label="Next">
            <span aria-hidden="true">&raquo;</span>
          </a>
        </li>
      `;
      
      // Add event listeners to pagination links
      document.querySelectorAll('#auditPagination .page-link').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const page = parseInt(link.closest('a').getAttribute('data-page'));
          if (!isNaN(page)) {
            currentAuditPage = page;
            loadAuditLogs();
            // Scroll to top of the table
            document.getElementById('audit-logs-section').scrollIntoView({ behavior: 'smooth' });
          }
        });
      });
    }

    // Production Planning Settings and Form Functions
    let poWisePlanningEnabled = null;
    let stylePlanReviewPlanId = null;
    let stylePlanReviewAction = null;
    let stylePlanApprovalFilter = 'all';
    let stylePlanApprovalData = { plans: [], purchaseOrders: [], poColorRows: [], allPOPlans: [] };
    let productionPlanStylesById = new Map();
    let productionPlanAllocationLoadSequence = 0;

    function getProductionPlanInputSnapshot(form) {
      return JSON.stringify([...form.querySelectorAll('input, select, textarea')].map((input, index) => ({
        key: input.id || input.name || input.dataset.rampDay || String(index),
        type: input.type || input.tagName,
        value: input.type === 'checkbox' || input.type === 'radio' ? input.checked : input.value
      })));
    }

    function setProductionPlanApprovalState(form, state) {
      const button = document.getElementById('submitProductionPlanApprovalButton');
      const reminder = document.getElementById('productionPlanApprovalReminder');
      const canSubmit = Boolean(form && state === 'calculated' &&
        form.dataset.calculatedSnapshot === getProductionPlanInputSnapshot(form));
      if (button) {
        button.disabled = !canSubmit;
        button.style.opacity = canSubmit ? '1' : '0.6';
        button.style.cursor = canSubmit ? 'pointer' : 'not-allowed';
      }
      if (!reminder) return;
      if (state === 'calculated' && canSubmit) {
        reminder.textContent = "Plan calculated! Please click 'Submit for Approval' before leaving this page.";
        reminder.style.display = 'block';
      } else if (state === 'stale') {
        reminder.textContent = 'Plan inputs changed. Click Calculate again before submitting for approval.';
        reminder.style.display = 'block';
      } else {
        reminder.textContent = '';
        reminder.style.display = 'none';
      }
    }

    function isGuidedPlanExitBlocked(form) {
      if (form?.dataset.guidedApprovalRequired !== 'true' ||
          form.dataset.approvalSubmitted === 'true' ||
          form.style.display === 'none') return false;
      window.showAppNotification?.(
        'Submit this Production Plan for Approval before leaving this page.',
        'warning'
      );
      return true;
    }

    function bindProductionPlanApprovalGuard(form) {
      if (!form || form.dataset.approvalGuardBound === 'true') return;
      const markInputsChanged = event => {
        if (!event.target.matches?.('input, select, textarea')) return;
        form.dataset.planInputsEdited = 'true';
        delete form.dataset.calculatedSnapshot;
        setProductionPlanApprovalState(form, 'stale');
      };
      form.addEventListener('input', markInputsChanged);
      form.addEventListener('change', markInputsChanged);
      if (!window.productionPlanApprovalExitGuardBound) {
        window.addEventListener('beforeunload', event => {
          const currentForm = document.getElementById('productionPlanForm');
          if (currentForm?.dataset.guidedApprovalRequired !== 'true' ||
              currentForm.dataset.approvalSubmitted === 'true' ||
              currentForm.style.display === 'none') return;
          event.preventDefault();
          event.returnValue = '';
        });
        window.productionPlanApprovalExitGuardBound = true;
      }
      form.dataset.approvalGuardBound = 'true';
    }

    async function loadPOWisePlanningSetting() {
      if (poWisePlanningEnabled === null) {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        poWisePlanningEnabled = await window.productionPlanningApi.getSetting();
      }
      const settingInput = document.getElementById('poWisePlanningEnabled');
      if (settingInput) settingInput.checked = poWisePlanningEnabled;
      return poWisePlanningEnabled;
    }

    async function openPlanningSettingsDialog() {
      if (!window.hasPermission?.('settings_company')) {
        window.showAppNotification?.('You do not have permission to change company planning settings.', 'error');
        return;
      }
      try {
        await loadPOWisePlanningSetting();
        const dialog = document.getElementById('poWisePlanningSettingsDialog');
        if (dialog) dialog.style.display = 'flex';
      } catch (error) {
        window.showAppNotification?.(`Company planning setting could not be loaded: ${error.message}`, 'error');
      }
    }

    function closePlanningSettingsDialog() {
      const dialog = document.getElementById('poWisePlanningSettingsDialog');
      if (dialog) dialog.style.display = 'none';
    }

    async function savePOWisePlanningSetting() {
      const settingInput = document.getElementById('poWisePlanningEnabled');
      if (!settingInput) return;
      try {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        await window.productionPlanningApi.setSetting(settingInput.checked);
        poWisePlanningEnabled = settingInput.checked;
        window.showAppNotification?.('Company planning setting saved.', 'success');
        const form = document.getElementById('productionPlanForm');
        const allocation = productionPlanAllocations.find(item =>
          item.id === form?.dataset.factoryAllocationId
        );
        if (allocation) {
          await loadPlanPOOptions(allocation, allocation.purchaseOrderId || '');
        } else if (form?.dataset.styleNumber) {
          const styleOrderIds = form.dataset.styleOrderId ? [form.dataset.styleOrderId] : [];
          await loadPlanPOOptions(
            styleOrderIds.length ? { styleOrderId: styleOrderIds[0], color: '' } : null,
            '',
            styleOrderIds
          );
        }
        closePlanningSettingsDialog();
      } catch (error) {
        console.error('Could not save company planning setting:', error);
        window.showAppNotification?.(`Company planning setting could not be saved: ${error.message}`, 'error');
      }
    }

    async function loadPlanPOOptions(allocation, selectedPurchaseOrderId = '', suppliedStyleOrderIds = []) {
      const group = document.getElementById('planPurchaseOrderGroup');
      const select = document.getElementById('planPurchaseOrder');
      const remainingLabel = document.getElementById('planPORemaining');
      const form = document.getElementById('productionPlanForm');
      if (!group || !select || !form) return;

      group.style.display = 'block';
      select.replaceChildren(new Option('Loading purchase orders...', ''));
      select.disabled = true;
      const styleOrderIds = suppliedStyleOrderIds.length
        ? suppliedStyleOrderIds
        : (allocation?.styleOrderId ? [allocation.styleOrderId] : []);
      if (!styleOrderIds.length) {
        select.replaceChildren(new Option('Select a style order first', ''));
        select.disabled = true;
        if (remainingLabel) remainingLabel.textContent = 'Select a style linked to a style order to load its POs.';
        return;
      }

      try {
        const poData = await window.productionPlanningApi.listForStyles(styleOrderIds);
        const { purchaseOrders, poColorRows: colorRows, linkedPlans } = poData;
        if (!purchaseOrders.length) {
          select.replaceChildren(new Option('No purchase orders for this style', ''));
          select.disabled = true;
          if (remainingLabel) remainingLabel.textContent = '';
          return;
        }

        const allocationColor = String(allocation?.color || '').trim().toLocaleLowerCase();
        const editPlanId = form.dataset.editPlanId || '';
        const selectedAllocation = productionPlanAllocations.find(item =>
          item.id === form.dataset.factoryAllocationId
        );
        select.replaceChildren(new Option('Select PO', ''));

        purchaseOrders.forEach(po => {
          const poColors = colorRows.filter(row => row.po_id === po.id);
          const matchingColors = poColors.filter(row =>
            String(row.color || '').trim().toLocaleLowerCase() === allocationColor
          );
          const quantity = matchingColors.length
            ? matchingColors.reduce((total, row) => total + Number(row.total_quantity || 0), 0)
            : (!allocationColor
              ? (poColors.length
                ? poColors.reduce((total, row) => total + Number(row.total_quantity || 0), 0)
                : Number(po.total_quantity || 0))
              : (poColors.length ? 0 : Number(po.total_quantity || 0)));
          const existingPlans = linkedPlans.filter(plan =>
            plan.purchase_order_id === po.id &&
            (!allocationColor ||
              String(plan.allocation_color || '').trim().toLocaleLowerCase() === allocationColor) &&
            plan.id !== editPlanId &&
            plan.approval_status !== 'rejected'
          );
          const alreadyPlanned = existingPlans.reduce((total, plan) =>
            total + Number(plan.order_quantity || 0), 0);
          const poRemaining = Math.max(0, quantity - alreadyPlanned);
          const allocationPlanned = selectedAllocation
            ? existingPlans.reduce((total, plan) =>
              total + (plan.factory_allocation_id === selectedAllocation.id
                ? Number(plan.order_quantity || 0)
                : 0), 0)
            : 0;
          const allocationRemaining = selectedAllocation
            ? Math.max(0, Number(selectedAllocation.allocQty || 0) - allocationPlanned)
            : Infinity;
          const remaining = Math.min(poRemaining, allocationRemaining);
          const deliveryDate = po.ex_factory_date || po.fob_date;
          const option = new Option(
            `${po.po_number} — PO qty ${quantity.toLocaleString()} — remaining ${remaining.toLocaleString()}${deliveryDate ? ` — delivery ${deliveryDate}` : ''}`,
            po.id
          );
          option.dataset.remaining = String(remaining);
          option.dataset.quantity = String(quantity);
          option.dataset.exFactoryDate = deliveryDate || '';
          if (remaining <= 0 && po.id !== selectedPurchaseOrderId) option.disabled = true;
          select.add(option);
        });

        select.disabled = false;
        if (selectedPurchaseOrderId) {
          select.value = selectedPurchaseOrderId;
          if (select.value) {
            form.dataset.purchaseOrderId = selectedPurchaseOrderId;
            const option = select.selectedOptions[0];
            form.dataset.poRemainingQuantity = option.dataset.remaining || '0';
            form.dataset.poExFactoryDate = option?.dataset.exFactoryDate || '';
            const quantityInput = document.getElementById('planOrderQty');
            const availableQuantity = Number(option.dataset.remaining || 0);
            if (quantityInput) {
              const currentQuantity = Number(quantityInput.value);
              quantityInput.max = String(availableQuantity);
              quantityInput.value = String(
                Number.isFinite(currentQuantity) && currentQuantity > 0
                  ? Math.min(currentQuantity, availableQuantity)
                  : availableQuantity
              );
            }
            if (remainingLabel) remainingLabel.textContent =
              `PO/color qty: ${Number(option.dataset.quantity || 0).toLocaleString()} · Available for this plan: ${Number(option.dataset.remaining || 0).toLocaleString()}`;
          }
        } else {
          delete form.dataset.purchaseOrderId;
          delete form.dataset.poRemainingQuantity;
          delete form.dataset.poExFactoryDate;
          if (remainingLabel) remainingLabel.textContent = '';
        }
      } catch (error) {
        select.replaceChildren(new Option('Unable to load purchase orders', ''));
        select.disabled = true;
        if (remainingLabel) remainingLabel.textContent = error.message;
        window.showAppNotification?.(`Purchase orders could not be loaded for planning: ${error.message}`, 'error');
      }
    }

    window.handleProductionPlanPOChange = function() {
      const select = document.getElementById('planPurchaseOrder');
      const form = document.getElementById('productionPlanForm');
      const quantityInput = document.getElementById('planOrderQty');
      const remainingLabel = document.getElementById('planPORemaining');
      const option = select?.selectedOptions[0];
      if (!select || !form || !quantityInput || !option?.value) {
        if (form) {
          delete form.dataset.purchaseOrderId;
          delete form.dataset.poRemainingQuantity;
          delete form.dataset.poExFactoryDate;
        }
        quantityInput?.removeAttribute('max');
        if (remainingLabel) remainingLabel.textContent = '';
        return;
      }

      const remaining = Number(option.dataset.remaining || 0);
      form.dataset.purchaseOrderId = option.value;
      form.dataset.poRemainingQuantity = String(remaining);
      form.dataset.poExFactoryDate = option.dataset.exFactoryDate || '';
      quantityInput.max = String(remaining);
      quantityInput.value = String(remaining);
      if (remainingLabel) remainingLabel.textContent =
        `PO/color qty: ${Number(option.dataset.quantity || 0).toLocaleString()} · Available for this plan: ${remaining.toLocaleString()}`;
    };

    function openProductionPlans() {
      console.log('Opening Production Plans');
      // Hide all tools section content
      const toolsCards = document.getElementById('toolsCards');
      if (toolsCards) toolsCards.style.display = 'none';
      // Hide page header
      const pageHeader = document.querySelector('#reports-section .page-header');
      if (pageHeader) {
        console.log('Hiding page header');
        pageHeader.style.display = 'none';
      }
      loadPOWisePlanningSetting().catch(error => {
        window.showAppNotification?.(error.message, 'error');
      });
      // Show plans management
      document.getElementById('productionPlansManagement').style.display = 'block';
      // Load saved plans
      loadSavedProductionPlans();
      // Scroll to top for better visibility
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function openCreatePlanModal() {
      console.log('Opening Create Plan Modal');
      productionLearningCurveOverrides = {};
      clearPlanLearningCurve();
      switchPlanTab('production');
      const plansScreen = document.getElementById('production-plan-vs-allocation-section');
      if (plansScreen?.style.display === 'block') {
        if (typeof window.showSection !== 'function') {
          window.showAppNotification?.('Tools screen navigation is unavailable. Refresh the page and try again.', 'error');
          return;
        }
        window.productionPlanReturnToPpa = true;
        await window.showSection('tools-section');
        const toolsSection = document.getElementById('tools-section');
        if (!toolsSection || toolsSection.style.display === 'none') {
          window.productionPlanReturnToPpa = false;
          window.showAppNotification?.('You do not have access to the Tools screen.', 'error');
          return;
        }
      }
      // Hide tools cards
      const toolsCards = document.getElementById('toolsCards');
      if (toolsCards) toolsCards.style.display = 'none';
      // Hide production plans management
      const productionPlansManagement = document.getElementById('productionPlansManagement');
      if (productionPlansManagement) productionPlansManagement.style.display = 'none';
      // Show production plan form
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (productionPlanForm) {
        console.log('Showing production plan form');
        productionPlanForm.style.display = 'block';
        bindProductionPlanApprovalGuard(productionPlanForm);
        delete productionPlanForm.dataset.guidedApprovalRequired;
        delete productionPlanForm.dataset.approvalSubmitted;
        delete productionPlanForm.dataset.planInputsEdited;
        delete productionPlanForm.dataset.calculatedSnapshot;
        setProductionPlanApprovalState(productionPlanForm, 'reset');
        const draftButton = document.getElementById('saveProductionPlanDraftButton');
        if (draftButton) draftButton.style.display = '';
        
        // Clear all input fields manually
        const inputs = productionPlanForm.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
          if (input.type === 'checkbox' || input.type === 'radio') {
            input.checked = false;
          } else {
            input.value = '';
          }
        });
        
        // Clear edit state
        delete productionPlanForm.dataset.editPlanId;
        delete productionPlanForm.dataset.factoryAllocationId;
        delete productionPlanForm.dataset.styleOrderId;
        delete productionPlanForm.dataset.styleNumber;
        delete productionPlanForm.dataset.allocationColor;
        delete productionPlanForm.dataset.manpowerAllocationId;
        delete productionPlanForm.dataset.purchaseOrderId;
        delete productionPlanForm.dataset.poRemainingQuantity;
        delete productionPlanForm.dataset.approvalStatus;
        delete productionPlanForm.dataset.planVersion;
        delete productionPlanForm.dataset.planSummary;
        const poGroup = document.getElementById('planPurchaseOrderGroup');
        if (poGroup) poGroup.style.display = 'none';
        updateProductionPlanResultHeader('', '');
        const allocationDetails = document.getElementById('planAllocationDetails');
        if (allocationDetails) allocationDetails.style.display = 'none';
        const colorSummary = document.getElementById('planColorSummary');
        if (colorSummary) colorSummary.textContent = 'Select an allocated style to load its color.';
        
        // Update plan header
        const planHeader = productionPlanForm.querySelector('h3');
        if (planHeader) {
          planHeader.innerHTML = `<i class="fas fa-plus" style="margin-right: 8px; color: #3b82f6;"></i> Create New Production Plan`;
        }
        
        // Clear KPI cards
        const kpiElements = {
          'kpiProdDays': '-',
          'kpiCalendarDays': '-',
          'kpiCutStart': '-',
          'kpiSewStart': '-',
          'kpiSewEnd': '-',
          'kpiFinEnd': '-',
          'kpiTotalCost': '-',
          'kpiAvgCpp': '-',
          'kpiSteadyCpp': '-',
          'kpiDailyCost': '-',
          'kpiTargetCpp': '-'
        };
        
        for (const [id, value] of Object.entries(kpiElements)) {
          const element = document.getElementById(id);
          if (element) {
            element.textContent = value;
          }
        }
        
        // Clear daily table
        const planTableBody = document.getElementById('planTableBody');
        if (planTableBody) {
          planTableBody.innerHTML = `
            <tr>
              <td colspan="12" style="padding: 48px; text-align: center; color: #6b7280;">
                <i class="fas fa-calculator" style="font-size: 48px; color: #d1d5db; margin-bottom: 16px;"></i>
                <p style="margin: 0; font-size: 16px;">Click "Calculate" to generate production plan</p>
              </td>
            </tr>
          `;
        }
        
        // Hide Department WIP section
        const departmentWIPSection = document.getElementById('departmentWIPSection');
        if (departmentWIPSection) {
          departmentWIPSection.style.display = 'none';
        }

        resetFabricLots();
        await loadStylesDropdown();
        updateProductionPlanRampSummary();
        
        // Scroll to top for better visibility
        window.scrollTo({ top: 0, behavior: 'smooth' });
        
        console.log('✅ Form reset for new plan');
      } else {
        console.error('productionPlanForm not found');
      }
    }

    let productionPlanAllocations = [];
    let productionLearningCurveRows = [];
    let productionLearningCurveOverrides = {};

    function updateProductionPlanResultHeader(styleNumber, color) {
      const title = document.getElementById('planResultTitle');
      if (title) {
        title.textContent = styleNumber
          ? `${styleNumber}${color ? ` - ${color}` : ''} Plan`
          : 'Production Plan';
      }
      const version = document.getElementById('planResultVersion');
      if (version) {
        version.textContent = `Version ${document.getElementById('planVersion')?.value || '1'}`;
      }
    }

    async function loadStylesDropdown() {
      console.log('Loading styles dropdown...');
      const styleSelect = document.getElementById('planStyle');
      if (!styleSelect) {
        console.error('planStyle dropdown not found');
        return;
      }

      try {
        const companyId = window.tenantContext.getCompanyId();
        const supabase = await ensureSupabaseClient();
        await loadPOWisePlanningSetting();
        const styles = [];
        productionPlanStylesById = new Map();
        const pageSize = 500;
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await supabase
            .from('style_orders')
            .select('id, style_number, style_name, customer, product_category')
            .eq('company_id', companyId)
            .order('style_number')
            .range(offset, offset + pageSize - 1);

          if (error) throw error;
          styles.push(...(data || []));
          if (!data || data.length < pageSize) break;
        }

        if (typeof window.loadFactoryAllocations === 'function') {
          await window.loadFactoryAllocations();
        }
        productionPlanAllocations = typeof window.getFactoryAllocationsForProductionPlan === 'function'
          ? window.getFactoryAllocationsForProductionPlan()
          : [];

        styleSelect.replaceChildren(new Option('Select Style', ''));
        const styleOptions = document.createElement('optgroup');
        styleOptions.label = 'Style Orders (manual entry)';
        if (styles && styles.length > 0) {
          styles.forEach(style => {
            const styleValue = style.style_number || style.style_name;
            if (style.id) productionPlanStylesById.set(String(style.id), style);
            const option = document.createElement('option');
            option.value = String(style.id);
            option.dataset.styleNumber = styleValue || '';
            option.dataset.buyer = style.customer || '';
            option.textContent = `${style.style_number || style.style_name} - ${style.customer || 'Unknown'}`;
            styleOptions.appendChild(option);
          });
          styleSelect.appendChild(styleOptions);
        }
        const allocationOptions = document.createElement('optgroup');
        allocationOptions.label = 'Factory Allocations (select a specific color)';
        productionPlanAllocations.forEach(allocation => {
          const option = document.createElement('option');
          option.value = `allocation:${allocation.id}`;
          option.textContent = [
            allocation.styleNumber,
            allocation.buyer,
            allocation.color,
            allocation.factory,
            `${Number(allocation.allocQty || 0).toLocaleString()} pcs`
          ].filter(Boolean).join(' - ');
          allocationOptions.appendChild(option);
        });
        if (productionPlanAllocations.length) styleSelect.appendChild(allocationOptions);

        await loadPlanPOOptions(null);
        console.log(`✅ Loaded ${styles.length} styles and ${productionPlanAllocations.length} allocations into dropdown`);
      } catch (error) {
        console.error('Exception loading styles:', error);
        window.showAppNotification?.(`Styles could not be loaded for the production plan: ${error.message}`, 'error');
        throw error;
      }
    }

    function setProductionPlanComponent(category) {
      const componentSelect = document.getElementById('planComponent');
      if (!componentSelect) return;
      const selectedCategory = String(category || '').trim();
      componentSelect.querySelectorAll('option[data-style-product-category]').forEach(option => option.remove());
      if (selectedCategory && ![...componentSelect.options].some(option => option.value === selectedCategory)) {
        const option = new Option(selectedCategory, selectedCategory);
        option.dataset.styleProductCategory = 'true';
        componentSelect.add(option);
      }
      componentSelect.value = selectedCategory;
    }

    function clearProductionPlanManpowerInputs() {
      ['planMachines', 'planTailors', 'planHelpers', 'planCheckers', 'planPressmen',
        'planHours', 'planTailorRate', 'planHelperRate', 'planCheckerRate', 'planPressmanRate']
        .forEach(id => {
          const input = document.getElementById(id);
          if (input) input.value = '';
        });
    }

    function applyProductionPlanManpowerValues(manpower, allocationId) {
      const values = {
        planMachines: manpower.machines,
        planTailors: manpower.tailors,
        planHelpers: manpower.helpers,
        planCheckers: manpower.checkers,
        planPressmen: manpower.pressmen,
        planHours: manpower.hours,
        planTailorRate: manpower.tailorRate,
        planHelperRate: manpower.helperRate,
        planCheckerRate: manpower.checkerRate,
        planPressmanRate: manpower.pressmanRate
      };
      Object.entries(values).forEach(([id, value]) => {
        const input = document.getElementById(id);
        if (input) input.value = value === null || value === undefined ? '' : String(value);
      });
      const form = document.getElementById('productionPlanForm');
      if (form) form.dataset.manpowerAllocationId = allocationId;
    }

    async function applyFactoryAllocationToProductionPlan(
      allocation,
      requestSequence = ++productionPlanAllocationLoadSequence
    ) {
      const form = document.getElementById('productionPlanForm');
      if (!form || !allocation?.id) return;
      productionLearningCurveOverrides = {};
      delete form.dataset.planSummary;
      clearPlanLearningCurve();
      if (!productionPlanAllocations.some(item => item.id === allocation.id)) {
        productionPlanAllocations.push(allocation);
      }

      const styleSelect = document.getElementById('planStyle');
      const allocationValue = `allocation:${allocation.id}`;
      if (styleSelect && ![...styleSelect.options].some(option => option.value === allocationValue)) {
        const option = new Option(
          [allocation.styleNumber, allocation.buyer, allocation.color, allocation.factory].filter(Boolean).join(' - '),
          allocationValue
        );
        styleSelect.add(option);
      }

      if (styleSelect) styleSelect.value = allocationValue;
      form.dataset.factoryAllocationId = allocation.id;
      form.dataset.styleOrderId = allocation.styleOrderId || '';
      form.dataset.styleNumber = allocation.styleNumber || '';
      form.dataset.allocationColor = allocation.color || '';
      form.dataset.manpowerAllocationId = '';
      updateProductionPlanResultHeader(allocation.styleNumber, allocation.color);

      document.getElementById('planModeType').value = 'style-linked';
      document.getElementById('planName').value = `${allocation.styleNumber} - ${allocation.color || 'Color'} - Production Plan`;
      document.getElementById('planBuyer').value = allocation.buyer || '';
      document.getElementById('planOrderQty').value = String(allocation.allocQty ?? allocation.orderQty ?? '');
      setProductionPlanComponent(
        productionPlanStylesById.get(String(allocation.styleOrderId || ''))?.product_category
          || allocation.product
          || ''
      );
      document.getElementById('planSAM').value = String(allocation.sam ?? '');
      const allocationFactoryName = String(allocation.factory || '').split(/\s+\(/, 1)[0].trim();
      document.getElementById('planManufacturingUnit').value =
        allocation.manufacturingUnit || allocationFactoryName;
      document.getElementById('planLineNumber').value = String(allocation.linesRequired ?? '');
      document.getElementById('planDailyOutput').value = String(allocation.dailyOutput ?? '');
      document.getElementById('planStartDate').value = allocation.startDate || '';
      document.getElementById('planColorSummary').textContent = allocation.color || 'No color assigned';
      clearProductionPlanManpowerInputs();
      delete form.dataset.purchaseOrderId;
      delete form.dataset.poRemainingQuantity;
      const poSelect = document.getElementById('planPurchaseOrder');
      if (poSelect) poSelect.replaceChildren(new Option('Select PO', ''));
      await loadPlanPOOptions(allocation, allocation.purchaseOrderId || '');
      if (requestSequence !== productionPlanAllocationLoadSequence ||
          styleSelect?.value !== allocationValue) return;

      const allocationDetails = document.getElementById('planAllocationDetails');
      allocationDetails.style.display = 'block';
      document.getElementById('planAllocatedQuantity').textContent = String(allocation.allocQty ?? 0);
      document.getElementById('planAllocationFloor').textContent = allocation.floor || '-';
      document.getElementById('planAllocationDailyOutput').textContent = String(allocation.dailyOutput || '-');
      document.getElementById('planAllocationEndDate').textContent = allocation.endDate || '-';
      document.getElementById('planAllocationPlannedPcd').textContent = allocation.plannedPcd || '-';

      if (typeof window.getFactoryManpowerDataForProductionPlan !== 'function') {
        window.showAppNotification?.('Manpower data is unavailable. Refresh and try again.', 'error');
        return;
      }
      const manpower = await window.getFactoryManpowerDataForProductionPlan(allocation.id);
      if (requestSequence !== productionPlanAllocationLoadSequence ||
          styleSelect?.value !== allocationValue) return;
      if (!manpower) {
        document.getElementById('planPeakEff').value = '';
        window.showAppNotification?.('No saved Manpower Plan was found for this factory allocation. Add manpower for this allocation first.', 'error');
        return;
      }

      document.getElementById('planManufacturingUnit').value =
        manpower.manufacturingUnit || allocation.manufacturingUnit || allocationFactoryName;
      applyProductionPlanManpowerValues(manpower, allocation.id);
      if (!(Number(document.getElementById('planTailors')?.value) > 0)) {
        window.showAppNotification?.('The saved Manpower Plan has no tailors for this allocation. Update the Manpower Plan, then reopen Create Production Plan.', 'warning');
      }
      const planHoursValue = Number(document.getElementById('planHours')?.value);
      const overtimeToggle = document.getElementById('planOvertime');
      if (overtimeToggle && Number.isFinite(planHoursValue) && planHoursValue > 8) {
        overtimeToggle.checked = true;
        if (typeof updateToggleStyle === 'function') updateToggleStyle('planOvertime');
      }
      document.getElementById('planPeakEff').value = '60';
      document.getElementById('planDaysToPeak').value = '4';
      updateProductionPlanRampSummary();
      updateProductionPlanBaseCost();
      autoCalculateProductionPlanIfReady();
    }

    function autoCalculateProductionPlanIfReady() {
      const requiredIds = [
        'planSAM', 'planOrderQty', 'planDailyOutput', 'planStartDate',
        'planMachines', 'planTailors', 'planHelpers', 'planCheckers', 'planPressmen',
        'planHours', 'planTailorRate', 'planHelperRate', 'planCheckerRate', 'planPressmanRate'
      ];
      const ready = requiredIds.every(id => {
        const value = document.getElementById(id)?.value;
        return value !== '' && value !== null && value !== undefined;
      });
      if (!ready) return;
      if (getFabricMode() === 'lot_wise' &&
          !getFabricLots().some(lot => lot.arrival_date && Number(lot.qty) > 0)) {
        return;
      }
      try {
        calculateProductionPlan();
      } catch (error) {
        console.warn('Auto production plan calculation skipped:', error);
      }
    }

    window.handleProductionPlanStyleChange = async function() {
      const form = document.getElementById('productionPlanForm');
      const selectedValue = document.getElementById('planStyle')?.value || '';
      const requestSequence = ++productionPlanAllocationLoadSequence;
      const allocationId = selectedValue.startsWith('allocation:')
        ? selectedValue.slice('allocation:'.length)
        : '';
      const allocation = productionPlanAllocations.find(item => item.id === allocationId);

      if (allocation) {
        try {
          await applyFactoryAllocationToProductionPlan(allocation, requestSequence);
        } catch (error) {
          console.error('Unable to load manpower details for production plan:', error);
          window.showAppNotification?.(`Manpower details could not be loaded: ${error.message}`, 'error');
        }
        return;
      }

      if (allocationId) {
        window.showAppNotification?.('That factory allocation is no longer available. Reload the style list and select it again.', 'error');
        return;
      }

      const selectedStyle = productionPlanStylesById.get(selectedValue);
      productionLearningCurveOverrides = {};
      const selectedStyleNumber = selectedStyle?.style_number || selectedStyle?.style_name || '';
      const matchingAllocations = productionPlanAllocations.filter(item =>
        (selectedStyle?.id && String(item.styleOrderId || '') === String(selectedStyle.id)) ||
        (!item.styleOrderId &&
          String(item.styleNumber || '').trim().toLocaleLowerCase() ===
            String(selectedStyleNumber).trim().toLocaleLowerCase())
      );
      if (matchingAllocations.length === 1) {
        try {
          await applyFactoryAllocationToProductionPlan(matchingAllocations[0], requestSequence);
        } catch (error) {
          console.error('Unable to load the planned style details:', error);
          window.showAppNotification?.(`Factory allocation details could not be loaded: ${error.message}`, 'error');
        }
        return;
      }
      if (matchingAllocations.length > 1) {
        window.showAppNotification?.(
          'This style has multiple planned color allocations. Select the required color from Factory Allocations.',
          'info'
        );
      }

      if (form) {
        delete form.dataset.factoryAllocationId;
        delete form.dataset.allocationColor;
        delete form.dataset.manpowerAllocationId;
        delete form.dataset.planSummary;
      }
      const styleNumber = selectedStyle?.style_number || selectedStyle?.style_name || '';
      productionLearningCurveOverrides = {};
      clearPlanLearningCurve();
      const selectedStyleOrderIds = selectedStyle?.id ? [String(selectedStyle.id)] : [];
      if (form) {
        form.dataset.styleNumber = styleNumber;
        form.dataset.styleOrderId = selectedStyleOrderIds[0] || '';
      }
      updateProductionPlanResultHeader(styleNumber, '');
      document.getElementById('planName').value = styleNumber ? `${styleNumber} - Production Plan` : '';
      document.getElementById('planBuyer').value = selectedStyle?.customer || selectedStyle?.buyer_name || '';
      document.getElementById('planOrderQty').value = '';
      setProductionPlanComponent(selectedStyle?.product_category || '');
      document.getElementById('planSAM').value = '';
      document.getElementById('planManufacturingUnit').value = '';
      document.getElementById('planLineNumber').value = '';
      document.getElementById('planDailyOutput').value = '';
      document.getElementById('planStartDate').value = '';
      document.getElementById('planPeakEff').value = '60';
      document.getElementById('planDaysToPeak').value = '4';
      updateProductionPlanRampSummary();
      clearProductionPlanManpowerInputs();
      document.getElementById('planColorSummary').textContent = 'Select an allocated style to load its color.';
      const allocationDetails = document.getElementById('planAllocationDetails');
      if (allocationDetails) allocationDetails.style.display = 'none';
      try {
        await loadPlanPOOptions(
          selectedStyleOrderIds.length ? { styleOrderId: selectedStyleOrderIds[0], color: '' } : null,
          '',
          selectedStyleOrderIds
        );
      } catch (error) {
        window.showAppNotification?.(`Purchase orders could not be loaded for planning: ${error.message}`, 'error');
      }
    };

    window.openProductionPlanFromAllocation = async function(allocation) {
      if (!allocation?.id || !allocation.styleNumber) {
        window.showAppNotification?.('Factory allocation details are incomplete. Reopen the allocation and try again.', 'error');
        return;
      }
      if (document.getElementById('production-plan-vs-allocation-section')?.style.display === 'block') {
        window.productionPlanReturnToPpa = true;
      }
      if (typeof window.showSection !== 'function') {
        window.showAppNotification?.('Tools screen navigation is unavailable. Refresh the page and try again.', 'error');
        return;
      }

      try {
        await window.showSection('tools-section');
        const toolsSection = document.getElementById('tools-section');
        if (!toolsSection || toolsSection.style.display === 'none') {
          window.showAppNotification?.('You do not have access to the Tools screen.', 'error');
          return;
        }

        await openCreatePlanModal();

        const linkedAllocation = productionPlanAllocations.find(item => item.id === allocation.id) || allocation;
        await applyFactoryAllocationToProductionPlan(linkedAllocation);
        const form = document.getElementById('productionPlanForm');
        if (form?.dataset.manpowerAllocationId === String(linkedAllocation.id)) {
          form.dataset.guidedApprovalRequired = 'true';
          delete form.dataset.approvalSubmitted;
          delete form.dataset.planInputsEdited;
          delete form.dataset.calculatedSnapshot;
          setProductionPlanApprovalState(form, 'reset');
          const draftButton = document.getElementById('saveProductionPlanDraftButton');
          if (draftButton) draftButton.style.display = 'none';
        }
      } catch (error) {
        console.error('Could not open Production Plan from factory allocation:', error);
        window.showAppNotification?.(`Production Plan could not be opened: ${error.message}`, 'error');
      }
    };

    function updateProductionPlanBaseCost() {
      const inputValues = [
        'planTailors', 'planHelpers', 'planCheckers', 'planPressmen',
        'planTailorRate', 'planHelperRate', 'planCheckerRate', 'planPressmanRate', 'planHours'
      ].map(id => document.getElementById(id)?.value);
      const baseCost = document.getElementById('planBaseCost');
      if (!baseCost || inputValues.some(value => value === '' || value === null || value === undefined)) {
        if (baseCost) baseCost.textContent = '-';
        return;
      }

      const [tailors, helpers, checkers, pressmen, tailorRate, helperRate, checkerRate, pressmanRate, hours] =
        inputValues.map(Number);
      if (![tailors, helpers, checkers, pressmen, tailorRate, helperRate, checkerRate, pressmanRate, hours]
        .every(Number.isFinite)) {
        baseCost.textContent = '-';
        return;
      }

      const hourlyCost = tailors * tailorRate + helpers * helperRate + checkers * checkerRate + pressmen * pressmanRate;
      const overtime = document.getElementById('planOvertime')?.checked || false;
      const cost = overtime && hours > 8
        ? hourlyCost * (8 + (hours - 8) * 2)
        : hourlyCost * hours;
      baseCost.textContent = `₹${cost.toLocaleString()}`;
    }

    function updateProductionPlanRampSummary() {
      const summary = document.getElementById('planRampSummary');
      if (!summary) return;
      renderProductionPlanRampPreview();
    }

    function productionPlanRampPreviewOptions() {
      const sam = Number(document.getElementById('planSAM')?.value);
      const tailors = Number(document.getElementById('planTailors')?.value);
      const hours = Number(document.getElementById('planHours')?.value);
      const daysToPeak = Number(document.getElementById('planDaysToPeak')?.value);
      if (Number.isInteger(daysToPeak) && daysToPeak > 0) {
        Object.keys(productionLearningCurveOverrides).forEach(day => {
          if (Number(day) > daysToPeak) delete productionLearningCurveOverrides[day];
        });
      }
      const dailyCapacityAt100Percent = tailors * hours * 60 / sam;
      return {
        dailyCapacityAt100Percent,
        peakEfficiencyPercent: Number(document.getElementById('planPeakEff')?.value),
        daysToPeak,
        efficiencyOverrides: productionLearningCurveOverrides
      };
    }

    function renderProductionPlanRampPreview() {
      const summary = document.getElementById('planRampSummary');
      const body = document.getElementById('planRampCurvePreviewRows');
      if (!summary || !body) return [];
      try {
        if (!window.ProductionLearningCurve) {
          throw new Error('The ramp-up calculator is unavailable. Reload the dashboard and try again.');
        }
        const options = productionPlanRampPreviewOptions();
        const previewRows = window.ProductionLearningCurve.buildPreview(options);
        const capacity = options.dailyCapacityAt100Percent;
        summary.textContent =
          `100% SAM capacity: ${capacity.toFixed(1)} pcs/day · Overrides update the calculated plan.`;
        body.innerHTML = previewRows.map(row => {
          const overridden = Object.prototype.hasOwnProperty.call(productionLearningCurveOverrides, String(row.day));
          const efficiency = row.efficiencyPercent.toFixed(2).replace(/\.?0+$/, '');
          return `
            <tr>
              <td>Day ${row.day}${row.peakReached ? ' · Peak' : row.targetPeakDay ? ' · Target' : ''}</td>
              <td>
                <input type="number" min="0" max="100" step="0.01" aria-label="Day ${row.day} efficiency percentage"
                  data-ramp-day="${row.day}" value="${efficiency}"
                  oninput="updateProductionPlanRampPreview(this)" onchange="recalculateProductionPlanAfterOverride()">
                <small data-ramp-mode="${row.day}">${overridden ? 'Manual' : 'Auto'}</small>
              </td>
              <td data-ramp-output="${row.day}">${row.output.toLocaleString()}</td>
            </tr>
          `;
        }).join('');
        return previewRows;
      } catch (error) {
        summary.textContent = error instanceof Error ? error.message : 'Complete SAM, Tailors, Hours, Peak Eff. %, and Days to Peak to preview the curve.';
        body.innerHTML = '<tr><td colspan="3">Ramp-up preview is not available until the inputs are valid.</td></tr>';
        return [];
      }
    }

    function updateProductionPlanRampPreview(input) {
      const day = Number(input?.dataset.rampDay);
      if (!Number.isInteger(day) || day <= 0) return;
      if (input.value === '') {
        delete productionLearningCurveOverrides[String(day)];
      } else if (input.validity.valid) {
        productionLearningCurveOverrides[String(day)] = Number(input.value);
      } else {
        const summary = document.getElementById('planRampSummary');
        if (summary) summary.textContent = 'Efficiency overrides must be between 0% and 100%.';
        return;
      }
      try {
        const options = productionPlanRampPreviewOptions();
        const previewRows = window.ProductionLearningCurve.buildPreview(options);
        const summary = document.getElementById('planRampSummary');
        if (summary) {
          summary.textContent =
            `100% SAM capacity: ${options.dailyCapacityAt100Percent.toFixed(1)} pcs/day · Overrides update the calculated plan.`;
        }
        previewRows.forEach(row => {
          const outputCell = document.querySelector(`[data-ramp-output="${row.day}"]`);
          const mode = document.querySelector(`[data-ramp-mode="${row.day}"]`);
          if (outputCell) outputCell.textContent = row.output.toLocaleString();
          if (mode) {
            mode.textContent = Object.prototype.hasOwnProperty.call(
              productionLearningCurveOverrides,
              String(row.day)
            ) ? 'Manual' : 'Auto';
          }
        });
      } catch (error) {
        const summary = document.getElementById('planRampSummary');
        if (summary) summary.textContent = error instanceof Error ? error.message : 'The ramp-up preview could not be updated.';
      }
    }

    function recalculateProductionPlanAfterOverride() {
      const form = document.getElementById('productionPlanForm');
      const invalidInput = [...(form?.querySelectorAll('[data-ramp-day]') || [])]
        .find(input => !input.validity.valid);
      if (invalidInput) {
        invalidInput.reportValidity();
        return;
      }
      if (form?.dataset.planSummary) calculateProductionPlan();
      renderProductionPlanRampPreview();
    }

    function savedProductionPlanOverrides(plan) {
      let summary = plan?.plan_summary || {};
      if (typeof summary === 'string') {
        try {
          summary = JSON.parse(summary);
        } catch (error) {
          throw new Error(`Saved production plan summary is invalid: ${error.message}`);
        }
      }
      if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
        throw new Error('Saved production plan summary has an invalid format.');
      }
      const savedOverrides = summary.efficiencyOverrides;
      if (savedOverrides === undefined || savedOverrides === null) return {};
      if (typeof savedOverrides !== 'object' || Array.isArray(savedOverrides)) {
        throw new Error('Saved daily efficiency overrides have an invalid format.');
      }
      return Object.entries(savedOverrides).reduce((overrides, [day, value]) => {
        const dayNumber = Number(day);
        const efficiency = Number(value);
        if (!Number.isInteger(dayNumber) || dayNumber <= 0 ||
            !Number.isFinite(efficiency) || efficiency < 0 || efficiency > 100) {
          throw new Error(`Saved Day ${day} efficiency must be between 0% and 100%.`);
        }
        overrides[String(dayNumber)] = efficiency;
        return overrides;
      }, {});
    }

    async function returnToProductionPlansTab() {
      if (!window.productionPlanReturnToPpa) return false;
      if (typeof window.showSection !== 'function') {
        window.showAppNotification?.('Production Plan Vs Allocation navigation is unavailable. Refresh the page and try again.', 'error');
        return false;
      }
      await window.showSection('production-plan-vs-allocation-section');
      const plansScreen = document.getElementById('production-plan-vs-allocation-section');
      if (!plansScreen || plansScreen.style.display === 'none') {
        window.showAppNotification?.('Production Plan Vs Allocation could not be opened.', 'error');
        return false;
      }
      if (typeof window.ProductionPlanVsAllocation?.showPlansTab !== 'function') {
        window.showAppNotification?.('Production Plans view is unavailable. Refresh the application and retry.', 'error');
        return false;
      }
      await window.ProductionPlanVsAllocation.showPlansTab();
      window.productionPlanReturnToPpa = false;
      return true;
    }

    async function closeProductionPlanForm() {
      console.log('Closing Production Plan Form');
      // Hide production plan form
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (isGuidedPlanExitBlocked(productionPlanForm)) return;
      if (productionPlanForm) {
        productionPlanForm.style.display = 'none';
        delete productionPlanForm.dataset.returnToStylePlanApprovals;
      }
      if (await returnToProductionPlansTab()) return;
      // Show production plans management
      const productionPlansManagement = document.getElementById('productionPlansManagement');
      if (productionPlansManagement) productionPlansManagement.style.display = 'block';
    }

    function getFabricMode() {
      return document.getElementById('planFabricModeLotWise')?.checked ? 'lot_wise' : 'one_shot';
    }

    function handleFabricModeChange() {
      const wrap = document.getElementById('planFabricLotsWrap');
      if (wrap) wrap.style.display = getFabricMode() === 'lot_wise' ? 'block' : 'none';
      if (getFabricMode() === 'lot_wise' && !document.querySelector('#planFabricLotsBody tr')) {
        addFabricLotRow();
      }
      updateFabricLotsSummary();
    }

    function scheduleFabricLotRecalc() {
      const form = document.getElementById('productionPlanForm');
      if (!form?.dataset.planSummary) return;
      clearTimeout(form._fabricRecalcTimer);
      form._fabricRecalcTimer = setTimeout(() => {
        try {
          calculateProductionPlan();
        } catch (error) {
          window.showAppNotification?.(`Could not recalculate the plan: ${error.message}`, 'error');
        }
      }, 400);
    }
    window.productionPlanFabricChanged = scheduleFabricLotRecalc;

    function addFabricLotRow(lot) {
      const body = document.getElementById('planFabricLotsBody');
      if (!body) return;
      if (!body.dataset.recalcBound) {
        body.dataset.recalcBound = '1';
        body.addEventListener('change', event => {
          if (!event.target.matches?.('.plan-fabric-lot-date, .plan-fabric-lot-qty')) return;
          scheduleFabricLotRecalc();
        });
      }
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid #f3f4f6';
      tr.innerHTML = `
        <td class="plan-fabric-lot-label" style="padding: 3px 4px; color: #6b7280;">Lot</td>
        <td style="padding: 3px 4px;"><input type="date" class="plan-fabric-lot-date" value="${lot?.arrival_date || ''}" style="width: 100%; padding: 4px 6px; border: 1px solid #e5e7eb; border-radius: 4px; font-size: 11px;"></td>
        <td style="padding: 3px 4px;"><input type="number" min="1" step="1" class="plan-fabric-lot-qty" value="${lot?.qty ?? ''}" placeholder="pcs" style="width: 100%; padding: 4px 6px; border: 1px solid #e5e7eb; border-radius: 4px; font-size: 11px;"></td>
        <td style="padding: 3px 4px; text-align: right;"><button type="button" onclick="this.closest('tr').remove(); renumberFabricLots(); updateFabricLotsSummary(); window.productionPlanFabricChanged?.();" style="background: none; border: none; color: #dc2626; cursor: pointer; font-size: 11px;" title="Remove lot"><i class="fas fa-trash"></i></button></td>`;
      body.appendChild(tr);
      tr.querySelectorAll('input').forEach(input => input.addEventListener('input', updateFabricLotsSummary));
      renumberFabricLots();
      updateFabricLotsSummary();
    }

    function renumberFabricLots() {
      document.querySelectorAll('#planFabricLotsBody tr').forEach((tr, index) => {
        const label = tr.querySelector('.plan-fabric-lot-label');
        if (label) label.textContent = `Lot ${index + 1}`;
      });
    }

    function normalizeLotDateInput(value) {
      const raw = String(value || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw);
      if (dmy) {
        const day = Number(dmy[1]);
        const month = Number(dmy[2]);
        const year = Number(dmy[3]);
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
          return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        }
      }
      return raw;
    }

    function getFabricLots() {
      return [...document.querySelectorAll('#planFabricLotsBody tr')].map((tr, index) => ({
        lot_no: index + 1,
        arrival_date: normalizeLotDateInput(tr.querySelector('.plan-fabric-lot-date')?.value || ''),
        qty: parseInt(tr.querySelector('.plan-fabric-lot-qty')?.value, 10)
      }));
    }

    function isValidIsoDate(value) {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
      if (!match) return false;
      const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      return date.getFullYear() === Number(match[1]) &&
        date.getMonth() === Number(match[2]) - 1 &&
        date.getDate() === Number(match[3]);
    }

    function formatLotDate(value) {
      if (!isValidIsoDate(value)) return String(value || '—');
      const [year, month, day] = value.split('-').map(Number);
      return new Date(year, month - 1, day).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function updateFabricLotsSummary() {
      const el = document.getElementById('planFabricLotsSummary');
      if (!el) return;
      const total = getFabricLots().reduce((sum, lot) =>
        sum + (Number.isFinite(lot.qty) && lot.qty > 0 ? lot.qty : 0), 0);
      const orderQty = parseInt(document.getElementById('planOrderQty')?.value, 10);
      el.textContent = `Total Planned Fabric: ${total.toLocaleString()} / ${Number.isFinite(orderQty) ? orderQty.toLocaleString() : 0} pcs`;
    }

    function resetFabricLots() {
      const oneShot = document.getElementById('planFabricModeOneShot');
      const lotWise = document.getElementById('planFabricModeLotWise');
      if (oneShot) oneShot.checked = true;
      if (lotWise) lotWise.checked = false;
      const body = document.getElementById('planFabricLotsBody');
      if (body) body.innerHTML = '';
      const wrap = document.getElementById('planFabricLotsWrap');
      if (wrap) wrap.style.display = 'none';
      updateFabricLotsSummary();
    }

    function loadFabricLotsIntoForm(summary) {
      resetFabricLots();
      const mode = summary?.fabric_mode === 'lot_wise' ? 'lot_wise' : 'one_shot';
      const lots = Array.isArray(summary?.fabric_lots) ? summary.fabric_lots : [];
      if (mode === 'lot_wise') {
        const lotWise = document.getElementById('planFabricModeLotWise');
        if (lotWise) lotWise.checked = true;
        const wrap = document.getElementById('planFabricLotsWrap');
        if (wrap) wrap.style.display = 'block';
        lots.forEach(lot => addFabricLotRow({
          arrival_date: lot.arrival_date || '',
          qty: lot.qty
        }));
        if (!lots.length) addFabricLotRow();
      }
      updateFabricLotsSummary();
    }

    function updatePlanMilestoneStatus(sewEndDate, finEndDate) {
      const el = document.getElementById('planMilestoneStatus');
      if (!el) return;
      const form = document.getElementById('productionPlanForm');
      const rawTarget = String(form?.dataset.poExFactoryDate || '').slice(0, 10);
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(rawTarget);
      if (!match || !sewEndDate || !finEndDate) {
        el.style.display = 'none';
        el.innerHTML = '';
        return;
      }
      const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      const dayMs = 86400000;
      const fmt = date => date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      const chip = (label, actual) => {
        const diffDays = Math.round((target - actual) / dayMs);
        const onTime = diffDays >= 0;
        const color = onTime ? '#166534' : '#b91c1c';
        const bg = onTime ? '#f0fdf4' : '#fef2f2';
        const border = onTime ? '#bbf7d0' : '#fecaca';
        const status = onTime
          ? (diffDays === 0 ? 'ON TIME' : `ON TIME · ${diffDays}d early`)
          : `DELAY · ${Math.abs(diffDays)}d late`;
        return `<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:${bg};border:1px solid ${border};color:${color};font-weight:600;">${label}: ${fmt(actual)} vs Ex-Factory ${fmt(target)} — ${status}</span>`;
      };
      el.style.display = 'flex';
      el.style.background = '#fffbeb';
      el.style.border = '1px solid #fde68a';
      el.innerHTML = chip('Sewing End', sewEndDate) + chip('Finishing End', finEndDate);
    }

    function calculateProductionPlan() {
      console.log('Calculating Production Plan');
      clearPlanLearningCurve();
      const milestoneStatus = document.getElementById('planMilestoneStatus');
      if (milestoneStatus) milestoneStatus.style.display = 'none';
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (productionPlanForm) {
        delete productionPlanForm.dataset.planSummary;
        delete productionPlanForm.dataset.calculatedSnapshot;
        setProductionPlanApprovalState(productionPlanForm, 'calculating');
      }
      const invalidRampOverride = [...document.querySelectorAll('#planRampCurvePreviewRows [data-ramp-day]')]
        .find(input => !input.validity.valid);
      if (invalidRampOverride) {
        invalidRampOverride.reportValidity();
        return;
      }
      const selectedStyleValue = document.getElementById('planStyle')?.value || '';
      const allocationId = selectedStyleValue.startsWith('allocation:')
        ? selectedStyleValue.slice('allocation:'.length)
        : '';
      const selectedAllocation = allocationId
        ? productionPlanAllocations.find(allocation => allocation.id === allocationId)
        : null;
      if (allocationId && !selectedAllocation) {
        window.showAppNotification?.('The selected factory allocation is unavailable. Reload the style list and select it again.', 'error');
        return;
      }
      if (!selectedAllocation) {
        window.showAppNotification?.('Select an allocated style with a saved Manpower Plan before calculating.', 'error');
        return;
      }
      if (selectedAllocation) {
        if (productionPlanForm?.dataset.manpowerAllocationId !== selectedAllocation.id) {
          window.showAppNotification?.('Wait for the selected allocation and its Manpower Plan to finish loading, then calculate again.', 'error');
          return;
        }
        const allocationOrderQty = Number(selectedAllocation.allocQty);
        if (!productionPlanForm?.dataset.purchaseOrderId &&
            Number.isFinite(allocationOrderQty) && allocationOrderQty > 0) {
          document.getElementById('planOrderQty').value = String(allocationOrderQty);
        }
        const allocationDailyOutput = Number(selectedAllocation.dailyOutput);
        if (Number.isFinite(allocationDailyOutput) && allocationDailyOutput > 0) {
          document.getElementById('planDailyOutput').value = String(allocationDailyOutput);
        }
        const allocationSAM = Number(selectedAllocation.sam);
        if (Number.isFinite(allocationSAM) && allocationSAM > 0) {
          document.getElementById('planSAM').value = String(allocationSAM);
        }
        if (selectedAllocation.startDate) {
          document.getElementById('planStartDate').value = selectedAllocation.startDate;
        }
        document.getElementById('planBuyer').value = selectedAllocation.buyer || '';
        document.getElementById('planColorSummary').textContent = selectedAllocation.color || 'No color assigned';
        productionPlanForm.dataset.factoryAllocationId = selectedAllocation.id;
        productionPlanForm.dataset.styleNumber = selectedAllocation.styleNumber || '';
        productionPlanForm.dataset.allocationColor = selectedAllocation.color || '';
        updateProductionPlanResultHeader(selectedAllocation.styleNumber, selectedAllocation.color);
      }
      const sam = parseFloat(document.getElementById('planSAM').value);
      const peakEff = parseFloat(document.getElementById('planPeakEff').value);
      const daysToPeak = Number(document.getElementById('planDaysToPeak').value);
      const machines = parseInt(document.getElementById('planMachines').value, 10);
      const tailors = parseInt(document.getElementById('planTailors').value, 10);
      const helpers = parseInt(document.getElementById('planHelpers').value, 10);
      const checkers = parseInt(document.getElementById('planCheckers').value, 10);
      const pressman = parseInt(document.getElementById('planPressmen').value, 10);
      const startDate = document.getElementById('planStartDate').value;
      const hours = parseFloat(document.getElementById('planHours').value);
      const cutWIPInput = document.getElementById('planCutWIP').value;
      const finWIPInput = document.getElementById('planFinWIP').value;
      const cutWIP = cutWIPInput === '' ? 3 : Number(cutWIPInput);
      const finWIP = finWIPInput === '' ? 3 : Number(finWIPInput);
      const orderQty = parseInt(document.getElementById('planOrderQty').value, 10);
      const dailyOutput = parseInt(document.getElementById('planDailyOutput').value, 10);
      const dailyCapacityAt100Percent = tailors * hours * 60 / sam;

      const missingFields = [];
      if (!Number.isFinite(sam) || sam <= 0) missingFields.push('SAM');
      if (!Number.isFinite(orderQty) || orderQty <= 0) missingFields.push('order quantity');
      if (!Number.isFinite(dailyOutput) || dailyOutput <= 0) missingFields.push('daily output');
      if (!startDate) missingFields.push('start date');
      if (!Number.isFinite(peakEff) || peakEff <= 0) missingFields.push('peak efficiency');
      if (!Number.isInteger(daysToPeak) || daysToPeak <= 0) missingFields.push('whole-number days to peak');
      if (!Number.isFinite(tailors) || tailors <= 0) missingFields.push('positive tailor count');
      if (!Number.isFinite(helpers) || helpers < 0) missingFields.push('helper count');
      if (!Number.isFinite(checkers) || checkers < 0) missingFields.push('checker count');
      if (!Number.isFinite(pressman) || pressman < 0) missingFields.push('pressman count');
      if (!Number.isFinite(hours) || hours <= 0) missingFields.push('shift hours');
      if (!Number.isFinite(dailyCapacityAt100Percent) || dailyCapacityAt100Percent <= 0) {
        missingFields.push('positive SAM-based sewing capacity');
      }
      if (!Number.isFinite(machines) || machines < 0) missingFields.push('machine count');
      if (!Number.isInteger(cutWIP) || cutWIP < 0) missingFields.push('cutting WIP days');
      if (!Number.isInteger(finWIP) || finWIP < 0) missingFields.push('finishing WIP days');
      if (missingFields.length) {
        window.showAppNotification?.(`Enter valid values for: ${missingFields.join(', ')}.`, 'error');
        return;
      }

      const fabricMode = getFabricMode();
      let fabricLots = [];
      if (fabricMode === 'lot_wise') {
        fabricLots = getFabricLots()
          .filter(lot => lot.arrival_date || Number.isFinite(lot.qty))
          .sort((a, b) => a.arrival_date.localeCompare(b.arrival_date));
        const invalidLot = fabricLots.find(lot => !lot.arrival_date || !Number.isFinite(lot.qty) || lot.qty <= 0);
        const badDateLot = fabricLots.find(lot => lot.arrival_date && !isValidIsoDate(lot.arrival_date));
        if (!fabricLots.length || invalidLot || badDateLot) {
          const badLotNo = badDateLot ? `Lot ${badDateLot.lot_no} has an invalid arrival date ("${badDateLot.arrival_date}") — pick the date from the calendar picker.` : '';
          window.showAppNotification?.(
            badLotNo || 'Lot-Wise mode needs at least one lot with a valid arrival date and fabric quantity.',
            'error'
          );
          return;
        }
        const totalFabric = fabricLots.reduce((sum, lot) => sum + lot.qty, 0);
        if (totalFabric < orderQty) {
          window.showAppNotification?.(`Total planned fabric (${totalFabric.toLocaleString()} pcs) is less than the order quantity (${orderQty.toLocaleString()} pcs). Add more lots.`, 'error');
          return;
        }
      }

      const includeSundays = document.getElementById('planIncludeSundays').checked || false;
      const overtime = document.getElementById('planOvertime').checked || false;
      const tailorRate = parseFloat(document.getElementById('planTailorRate').value);
      const helperRate = parseFloat(document.getElementById('planHelperRate').value);
      const checkerRate = parseFloat(document.getElementById('planCheckerRate').value);
      const pressmanRate = parseFloat(document.getElementById('planPressmanRate').value);
      if (![tailorRate, helperRate, checkerRate, pressmanRate].every(rate => Number.isFinite(rate) && rate >= 0)) {
        window.showAppNotification?.('Hourly wage rates from the Manpower Plan are required to calculate production cost.', 'error');
        return;
      }

      let learningCurveRows;
      try {
        if (!window.ProductionLearningCurve) {
          throw new Error('The learning curve calculator is unavailable. Reload the dashboard and try again.');
        }
        learningCurveRows = window.ProductionLearningCurve.build({
          startDate,
          peakDailyOutput: dailyOutput,
          dailyCapacityAt100Percent,
          orderQuantity: orderQty,
          peakEfficiencyPercent: peakEff,
          daysToPeak,
          includeSundays,
          efficiencyOverrides: productionLearningCurveOverrides
        });
      } catch (error) {
        window.showAppNotification?.(error instanceof Error ? error.message : 'The learning curve could not be calculated.', 'error');
        return;
      }

      const baseDailyCost = (tailors * tailorRate + helpers * helperRate + checkers * checkerRate + pressman * pressmanRate) * hours;
      let actualDailyCost = baseDailyCost;
      if (overtime && hours > 8) {
        const hourlyLaborCost = tailors * tailorRate + helpers * helperRate + checkers * checkerRate + pressman * pressmanRate;
        actualDailyCost = hourlyLaborCost * (8 + (hours - 8) * 2);
      }

      const makeDate = value => {
        const [year, month, day] = value.split('-').map(Number);
        return new Date(year, month - 1, day);
      };
      const addDays = (date, days) => {
        const result = new Date(date);
        result.setDate(result.getDate() + days);
        return result;
      };
      const isWorkingDay = date => includeSundays || date.getDay() !== 0;
      const addWorkingDays = (date, days) => {
        const result = new Date(date);
        let remaining = Math.abs(days);
        const direction = days < 0 ? -1 : 1;
        while (remaining > 0) {
          result.setDate(result.getDate() + direction);
          if (isWorkingDay(result)) remaining--;
        }
        return result;
      };
      const toDateKey = date => [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')
      ].join('-');
      const formatDate = date => date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
      const fabricAvailableOn = dateKey => {
        if (fabricMode !== 'lot_wise') return Infinity;
        return fabricLots.reduce((sum, lot) =>
          lot.arrival_date <= dateKey ? sum + lot.qty : sum, 0);
      };
      const fabricLotLabelFor = (date, cuttingToday, cuttingDone) => {
        if (fabricMode !== 'lot_wise') return '';
        const key = toDateKey(date);
        const arrived = fabricLots.filter(lot => lot.arrival_date <= key);
        const pending = fabricLots.find(lot => lot.arrival_date > key);
        const allArrivedFabricUsed = fabricAvailableOn(key) <= cuttingDone;
        if (cuttingToday === 0 && cuttingDone < orderQty && pending && allArrivedFabricUsed) {
          return `Wait: Lot ${pending.lot_no} (${formatDate(makeDate(pending.arrival_date))})`;
        }
        if (arrived.length) return `Lot ${arrived[arrived.length - 1].lot_no}`;
        if (pending) return `Wait: Lot ${pending.lot_no}`;
        return '';
      };
      const sewStartDate = makeDate(startDate);
      const cutStartDate = addWorkingDays(sewStartDate, -cutWIP);
      const sewingOutputs = [];
      let totalSewn = 0;
      let sewingProductionDays = 0;
      let sewingWorkdayNumber = 0;
      let finishingProduced = 0;
      let cuttingProduced = 0;
      let sewEndDate = null;
      let finEndDate = null;
      let currentDate = new Date(cutStartDate);
      const scheduleRows = [];
      const maxScheduleDays = 10000;
      let learningCurveExtended = false;

      for (let day = 1; day <= maxScheduleDays; day++) {
        const working = isWorkingDay(currentDate);
        let cuttingToday = 0;
        let sewingToday = 0;
        let finishingToday = 0;
        let efficiency = '';

        if (working) {
          if (cuttingProduced < orderQty) {
            const fabricCap = fabricAvailableOn(toDateKey(currentDate));
            const fabricRemaining = Math.max(0, fabricCap - cuttingProduced);
            cuttingToday = Math.min(dailyOutput, orderQty - cuttingProduced, fabricRemaining);
            cuttingProduced += cuttingToday;
          }

          if (currentDate >= sewStartDate) {
            sewingWorkdayNumber++;
            if (totalSewn < orderQty) {
              const cutWipAvailable = fabricMode === 'lot_wise'
                ? Math.max(0, cuttingProduced - totalSewn)
                : Infinity;
              if (fabricMode === 'lot_wise' && cutWipAvailable <= 0) {
                sewingToday = 0;
                sewingOutputs[sewingWorkdayNumber - 1] = 0;
              } else {
                sewingProductionDays++;
                let curveRow = learningCurveRows[sewingProductionDays - 1];
                if (!curveRow) {
                  curveRow = learningCurveRows[learningCurveRows.length - 1] || {
                    output: Math.round(dailyCapacityAt100Percent * peakEff / 100),
                    efficiencyPercent: peakEff
                  };
                  learningCurveExtended = true;
                }
                sewingToday = curveRow.output;
                if (fabricMode === 'lot_wise') {
                  sewingToday = Math.min(sewingToday, cutWipAvailable, orderQty - totalSewn);
                }
                totalSewn += sewingToday;
                sewingOutputs[sewingWorkdayNumber - 1] = sewingToday;
                efficiency = `${curveRow.efficiencyPercent.toFixed(2).replace(/\.?0+$/, '')}%`;
                if (totalSewn >= orderQty) sewEndDate = new Date(currentDate);
              }
            } else {
              sewingOutputs[sewingWorkdayNumber - 1] = 0;
            }

            const finishingIndex = sewingWorkdayNumber - finWIP - 1;
            if (finishingIndex >= 0) {
              finishingToday = sewingOutputs[finishingIndex] || 0;
              finishingProduced += finishingToday;
              if (finishingProduced >= orderQty && !finEndDate) finEndDate = new Date(currentDate);
            }
          }
        }

        scheduleRows.push({
          date: new Date(currentDate),
          working,
          hours: working ? hours : '—',
          cutting: cuttingToday,
          sewing: sewingToday,
          efficiency,
          finishing: finishingToday,
          cumulativeSewing: totalSewn,
          cumulativeCutting: cuttingProduced,
          cumulativeFinishing: finishingProduced,
          costPerPiece: sewingToday ? actualDailyCost / sewingToday : null,
          fabricLot: working ? fabricLotLabelFor(currentDate, cuttingToday, cuttingProduced) : ''
        });

        if (finishingProduced >= orderQty) break;
        currentDate = addDays(currentDate, 1);
      }

      if (!sewEndDate || !finEndDate) {
        const lastRow = scheduleRows[scheduleRows.length - 1];
        const pendingLot = fabricMode === 'lot_wise'
          ? fabricLots.find(lot => lot.arrival_date > toDateKey(lastRow?.date || currentDate))
          : null;
        const formatFullDate = date => Number.isFinite(date?.getTime?.())
          ? date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
          : '—';
        const fabricNote = fabricMode === 'lot_wise'
          ? ` Fabric arrived by ${formatFullDate(lastRow?.date || currentDate)}: ${fabricAvailableOn(toDateKey(lastRow?.date || currentDate)).toLocaleString()} pcs` +
            (pendingLot ? `; next lot ${pendingLot.lot_no} arrives ${formatLotDate(pendingLot.arrival_date)}.` : '.')
          : '';
        window.showAppNotification?.(
          `The production schedule could not be completed within ${scheduleRows.length.toLocaleString()} days (till ${formatFullDate(lastRow?.date || currentDate)}). ` +
          `Cut ${cuttingProduced.toLocaleString()}/${orderQty.toLocaleString()} pcs, sewn ${Math.floor(totalSewn).toLocaleString()}/${orderQty.toLocaleString()} pcs, finished ${Math.floor(finishingProduced).toLocaleString()}/${orderQty.toLocaleString()} pcs.${fabricNote} ` +
          `Check order quantity, daily output, and fabric lot dates.`,
          'error'
        );
        return;
      }
      productionLearningCurveRows = learningCurveRows;
      if (learningCurveExtended) {
        window.showAppNotification?.('Learning curve reached its computed limit — the schedule continued at the last computed daily output. Review the ramp-up curve in Charts.', 'info');
      }
      if (document.getElementById('planChartsTabContent')?.style.display === 'block') {
        renderPlanLearningCurve();
      } else {
        const curveMessage = document.getElementById('planLearningCurveMessage');
        if (curveMessage) curveMessage.textContent = 'Plan calculated. Open Charts to view the learning curve.';
      }

      const productionDays = sewingProductionDays;
      const calendarDays = scheduleRows.length;
      const workingDays = scheduleRows.filter(row => row.working).length;
      const totalLaborCost = actualDailyCost * sewingProductionDays;
      const cuttingStartDate = scheduleRows.find(row => row.cutting > 0)?.date || cutStartDate;

      document.getElementById('kpiProdDays').textContent = productionDays;
      document.getElementById('kpiCalDays').textContent = calendarDays;
      document.getElementById('kpiCutStart').textContent = formatDate(cuttingStartDate);
      document.getElementById('kpiSewStart').textContent = formatDate(sewStartDate);
      document.getElementById('kpiSewEnd').textContent = formatDate(sewEndDate);
      document.getElementById('kpiFinEnd').textContent = formatDate(finEndDate);
      document.getElementById('kpiTotalCost').textContent = '₹' + totalLaborCost.toLocaleString();

      const steadyCpp = (actualDailyCost / dailyOutput).toFixed(2);
      const avgCpp = (totalLaborCost / orderQty).toFixed(2);
      document.getElementById('kpiAvgCpp').textContent = avgCpp;
      document.getElementById('kpiSteadyCpp').textContent = steadyCpp;
      document.getElementById('kpiDailyCost').textContent = actualDailyCost.toLocaleString();
      document.getElementById('kpiTargetCpp').textContent = '-';
      updatePlanMilestoneStatus(sewEndDate, finEndDate);

      const tableBody = document.getElementById('planTableBody');
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const selectedColor = document.getElementById('planColorSummary').textContent || '-';
      const safeColor = selectedColor.replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
      tableBody.innerHTML = scheduleRows.map((row, index) => `
        <tr style="border-bottom: 1px solid #f3f4f6; ${row.sewing ? 'background: #f0fdf4;' : ''}">
          <td style="padding: 8px 10px; color: #6b7280;">${index + 1}</td>
          <td style="padding: 8px 10px; color: #374151;">${formatDate(row.date)}</td>
          <td style="padding: 8px 10px; color: #374151;">${dayNames[row.date.getDay()]}</td>
          <td style="padding: 8px 10px; color: #374151;">${row.hours}</td>
          <td style="padding: 8px 10px; color: #374151;">${row.cutting || ''}</td>
          <td style="padding: 8px 10px; color: ${row.sewing ? '#374151' : '#6b7280'};">${row.sewing || ''}</td>
          <td style="padding: 8px 10px; color: ${row.efficiency ? '#374151' : '#6b7280'};">${row.efficiency}</td>
          <td style="padding: 8px 10px; color: #374151;">${safeColor}</td>
          <td style="padding: 8px 10px; color: ${row.finishing ? '#374151' : '#6b7280'};">${row.finishing || ''}</td>
          <td style="padding: 8px 10px; color: #374151;">${row.cumulativeSewing || ''}</td>
          <td style="padding: 8px 10px; color: ${row.fabricLot ? '#374151' : '#6b7280'}; font-size: 11px;">${row.fabricLot || ''}</td>
          <td style="padding: 8px 10px; color: #374151;">${row.costPerPiece ? `₹${row.costPerPiece.toFixed(2)}` : ''}</td>
        </tr>
      `).join('');

      const wipSummary = generateDepartmentWIPReport(
        startDate, cutWIP, finWIP, productionDays, dailyOutput, orderQty,
        cutStartDate, sewStartDate, sewEndDate, finEndDate, includeSundays,
        scheduleRows, peakEff, daysToPeak, learningCurveRows, dailyCapacityAt100Percent
      );
      if (productionPlanForm) {
        productionPlanForm.dataset.planSummary = JSON.stringify({
          fabric_mode: fabricMode,
          fabric_lots: fabricMode === 'lot_wise'
            ? fabricLots.map(lot => ({
                lot_no: lot.lot_no,
                arrival_date: lot.arrival_date,
                qty: lot.qty
              }))
            : [],
          sewingStartDate: toDateKey(sewStartDate),
          sewingEndDate: toDateKey(sewEndDate),
          dailySchedule: scheduleRows.map(row => ({
            d: toDateKey(row.date),
            w: row.working ? 1 : 0,
            c: Math.round(row.cutting || 0),
            s: Math.round(row.sewing || 0),
            f: Math.round(row.finishing || 0)
          })),
          productionDays,
          calendarDays,
          totalLaborCost,
          averageCpp: Number(avgCpp),
          cuttingStartDate: toDateKey(cuttingStartDate),
          dailyCapacityAt100Percent,
          efficiencyOverrides: { ...productionLearningCurveOverrides },
          learningCurveRows: learningCurveRows.map(row => ({
            ...row,
            date: toDateKey(row.date)
          })),
          ...wipSummary
        });
        productionPlanForm.dataset.calculatedSnapshot = getProductionPlanInputSnapshot(productionPlanForm);
        setProductionPlanApprovalState(productionPlanForm, 'calculated');
      }

      console.log('Production plan calculated successfully:', {
        style: productionPlanForm?.dataset.styleNumber,
        color: selectedColor,
        productionDays,
        calendarDays,
        workingDays
      });
      updateProductionPlanResultHeader(productionPlanForm?.dataset.styleNumber, productionPlanForm?.dataset.allocationColor);
    }
    
    function generateDepartmentWIPReport(startDate, cutWIP, finWIP, productionDays, dailyOutput, orderQty, cutStartDate, sewStartDate, sewEndDate, finEndDate, includeSundays, scheduleRows, peakEff, daysToPeak, learningCurveRows, dailyCapacityAt100Percent) {
      console.log('Generating Department WIP Report');
      
      const wipSection = document.getElementById('departmentWIPSection');
      wipSection.style.display = 'block';
      
      // Calculate Cutting Department WIP
      const cuttingWIPDetails = document.getElementById('cuttingWIPDetails');
      const cuttingWIPQty = Math.max(0, ...scheduleRows.map(row =>
        row.cumulativeCutting - row.cumulativeSewing
      ));
      const cuttingRows = scheduleRows.filter(row => row.cutting > 0);
      const cuttingWorkDays = cuttingRows.length;
      const cuttingStartDate = new Date(cuttingRows[0]?.date || cutStartDate);
      const cuttingEndDate = new Date(cuttingRows[cuttingRows.length - 1]?.date || cutStartDate);
      
      cuttingWIPDetails.innerHTML = `
        <div style="margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">WIP Period:</span>
            <span>${cuttingStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} - ${cuttingEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Total Days:</span>
            <span>${cuttingWorkDays} working days</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">WIP Quantity:</span>
            <span>${cuttingWIPQty.toLocaleString()} pcs</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="font-weight: 500;">Handover to Sewing:</span>
            <span>${sewStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.6); padding: 8px; border-radius: 4px; font-size: 11px;">
          <strong>Daily WIP Schedule:</strong><br>
          Peak cutting WIP: ${cuttingWIPQty.toLocaleString()} pcs<br>
          Cutting runs for ${cuttingWorkDays} working days before completion
        </div>
      `;
      
      // Calculate Sewing Department WIP
      const sewingWIPDetails = document.getElementById('sewingWIPDetails');
      const sewingWIPQty = orderQty;
      const peakSewingOutput = Math.round(dailyCapacityAt100Percent * peakEff / 100);
      const sewingPeakWIP = Math.max(0, ...scheduleRows.map(row =>
        row.cumulativeSewing - row.cumulativeFinishing
      ));
      
      sewingWIPDetails.innerHTML = `
        <div style="margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Sewing Period:</span>
            <span>${sewStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} - ${sewEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Production Days:</span>
            <span>${productionDays} days</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Total Quantity:</span>
            <span>${sewingWIPQty.toLocaleString()} pcs</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="font-weight: 500;">Peak WIP Level:</span>
            <span>${sewingPeakWIP.toLocaleString()} pcs</span>
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.6); padding: 8px; border-radius: 4px; font-size: 11px;">
          <strong>Daily Sewing Output:</strong><br>
          Day 1: ${learningCurveRows[0]?.output ?? 0} pcs (${learningCurveRows[0]?.efficiencyPercent.toFixed(2).replace(/\.?0+$/, '') ?? '0'}% efficiency)<br>
          Day ${daysToPeak}+: up to ${peakSewingOutput.toLocaleString()} pcs (${peakEff}% efficiency)<br>
          Handover to Finishing: ${sewEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
        </div>
      `;
      
      // Calculate Finishing Department WIP
      const finishingWIPDetails = document.getElementById('finishingWIPDetails');
      const finishingWIPQty = orderQty;
      const firstFinishingRow = scheduleRows.find(row => row.finishing > 0);
      const finStartDate = firstFinishingRow ? firstFinishingRow.date : new Date(sewEndDate);
      
      finishingWIPDetails.innerHTML = `
        <div style="margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Finishing Period:</span>
            <span>${finStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} - ${finEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">WIP Days:</span>
            <span>${finWIP} days</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-weight: 500;">Total Quantity:</span>
            <span>${finishingWIPQty.toLocaleString()} pcs</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="font-weight: 500;">Daily Throughput:</span>
            <span>${dailyOutput.toLocaleString()} pcs/day</span>
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.6); padding: 8px; border-radius: 4px; font-size: 11px;">
          <strong>Finishing Schedule:</strong><br>
          Input from Sewing: ${sewEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}<br>
          Final Delivery: ${finEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}<br>
          Maintain ${finWIP} days buffer for quality check
        </div>
      `;

      const formatWipDate = date => date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
      return {
        cutting: {
          period: `${formatWipDate(cuttingStartDate)} - ${formatWipDate(cuttingEndDate)}`,
          workDays: cuttingWorkDays,
          wipQuantity: cuttingWIPQty,
          handover: formatWipDate(sewStartDate)
        },
        sewing: {
          period: `${formatWipDate(sewStartDate)} - ${formatWipDate(sewEndDate)}`,
          productionDays,
          dailyOutput: peakSewingOutput,
          totalQuantity: sewingWIPQty,
          peakWip: sewingPeakWIP,
          handover: formatWipDate(sewEndDate)
        },
        finishing: {
          period: `${formatWipDate(finStartDate)} - ${formatWipDate(finEndDate)}`,
          wipDays: finWIP,
          totalQuantity: finishingWIPQty,
          dailyThroughput: dailyOutput,
          finalDelivery: formatWipDate(finEndDate)
        }
      };

    }

    function updateToggleStyle(toggleId) {
      const checkbox = document.getElementById(toggleId);
      const label = document.getElementById(toggleId + 'Label');
      const toggle = document.getElementById(toggleId + 'Toggle');
      
      if (checkbox.checked) {
        label.style.backgroundColor = '#3b82f6';
        toggle.style.transform = 'translateX(16px)';
      } else {
        label.style.backgroundColor = '#e5e7eb';
        toggle.style.transform = 'translateX(0)';
      }
    }

    function switchPlanTab(tab) {
      if (tab !== 'production' && tab !== 'charts') return;
      const tablePanel = document.getElementById('planTabContent');
      const chartsPanel = document.getElementById('planChartsTabContent');
      if (!tablePanel || !chartsPanel) return;
      const showCharts = tab === 'charts';
      tablePanel.style.display = showCharts ? 'none' : 'block';
      chartsPanel.style.display = showCharts ? 'block' : 'none';
      document.querySelectorAll('#productionPlanForm [data-plan-tab]').forEach(button => {
        const active = button.dataset.planTab === tab;
        button.style.background = active ? 'white' : 'transparent';
        button.style.borderBottomColor = active ? '#3b82f6' : 'transparent';
        button.style.color = active ? '#3b82f6' : '#6b7280';
        button.setAttribute('aria-selected', String(active));
      });
      if (showCharts) renderPlanLearningCurve();
    }

    function renderPlanLearningCurve() {
      const canvas = document.getElementById('planLearningCurveChart');
      const message = document.getElementById('planLearningCurveMessage');
      const badge = document.getElementById('planLearningCurvePeakBadge');
      if (!canvas || !message || !badge) return;
      window.ProductionLearningCurve?.destroy(canvas);
      badge.hidden = true;
      badge.textContent = '';
      if (!productionLearningCurveRows.length) {
        message.textContent = 'Calculate a production plan to view its learning curve.';
        return;
      }
      try {
        if (!window.ProductionLearningCurve) {
          throw new Error('The learning curve chart is unavailable. Reload the dashboard and try again.');
        }
        const result = window.ProductionLearningCurve.render(canvas, productionLearningCurveRows);
        const finalDay = productionLearningCurveRows[productionLearningCurveRows.length - 1];
        message.textContent = result.peakReached
          ? `${productionLearningCurveRows.length} stitching working days · Peak efficiency reached on Day ${result.peakDay}; order completes on Day ${finalDay.day}.`
          : `Order completes on Day ${finalDay.day} before peak efficiency is reached.`;
        if (result.peakReached) {
          badge.textContent = `Day ${result.peakDay} · Peak Reached`;
          badge.hidden = false;
        }
      } catch (error) {
        message.textContent = error instanceof Error ? error.message : 'The learning curve could not be rendered.';
      }
    }

    function clearPlanLearningCurve() {
      productionLearningCurveRows = [];
      const canvas = document.getElementById('planLearningCurveChart');
      const message = document.getElementById('planLearningCurveMessage');
      const badge = document.getElementById('planLearningCurvePeakBadge');
      window.ProductionLearningCurve?.destroy(canvas);
      if (message) message.textContent = 'Calculate a production plan to view its learning curve.';
      if (badge) {
        badge.textContent = '';
        badge.hidden = true;
      }
    }

    function backToToolsCards() {
      console.log('Back to Tools Cards');
      if (isGuidedPlanExitBlocked(document.getElementById('productionPlanForm'))) return;
      if (document.getElementById('production-plan-vs-allocation-section')?.style.display === 'block'
        && document.getElementById('productionPlansManagement')?.closest('#production-plan-vs-allocation-section')) {
        window.ProductionPlanVsAllocation?.showOverviewTab();
        return;
      }
      // Show cards and hide all other sections
      const toolsCards = document.getElementById('toolsCards');
      if (toolsCards) {
        console.log('Showing toolsCards');
        toolsCards.style.display = 'grid';
      }
      const productionPlansManagement = document.getElementById('productionPlansManagement');
      if (productionPlansManagement) {
        console.log('Hiding productionPlansManagement');
        productionPlansManagement.style.display = 'none';
      }
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (productionPlanForm) {
        console.log('Hiding productionPlanForm');
        productionPlanForm.style.display = 'none';
      }
      const stylePlanApprovals = document.getElementById('stylePlanApprovals');
      if (stylePlanApprovals) stylePlanApprovals.style.display = 'none';
      // Show page header
      const pageHeader = document.querySelector('.pageHeader');
      if (pageHeader) pageHeader.style.display = 'block';
    }

    function switchProductionPlanTab(tab) {
      console.log('Switching to tab:', tab);
      // This function is no longer used, kept for compatibility
    }

    async function submitProductionPlan() {
      console.log('Submitting Production Plan');
      
      // Check if we're editing an existing plan
      const productionPlanForm = document.getElementById('productionPlanForm');
      const editPlanId = productionPlanForm?.dataset.editPlanId;
      const submitForApproval = productionPlanForm?.dataset.submitForApproval === 'true';
      if (productionPlanForm?.dataset.guidedApprovalRequired === 'true' && !submitForApproval) {
        window.showAppNotification?.('This guided Production Plan must be submitted for approval before leaving.', 'warning');
        return;
      }
      if (submitForApproval) {
        const calculatedSnapshot = productionPlanForm?.dataset.calculatedSnapshot || '';
        if (!calculatedSnapshot || calculatedSnapshot !== getProductionPlanInputSnapshot(productionPlanForm)) {
          setProductionPlanApprovalState(productionPlanForm, 'stale');
          window.showAppNotification?.('Calculate the latest plan inputs before submitting for approval.', 'warning');
          return;
        }
      } else {
        if (productionPlanForm) {
          delete productionPlanForm.dataset.planSummary;
          delete productionPlanForm.dataset.calculatedSnapshot;
        }
        calculateProductionPlan();
      }
      let planSummary = null;
      try {
        planSummary = JSON.parse(productionPlanForm?.dataset.planSummary || 'null');
      } catch (error) {
        window.showAppNotification?.(`Production plan summary could not be prepared: ${error.message}`, 'error');
        return;
      }
      if (!planSummary ||
          !Number.isFinite(Number(planSummary.productionDays)) ||
          !Number.isFinite(Number(planSummary.calendarDays)) ||
          !Number.isFinite(Number(planSummary.totalLaborCost)) ||
          !Number.isFinite(Number(planSummary.averageCpp))) {
        window.showAppNotification?.('Calculate a valid production schedule before saving this plan.', 'error');
        return;
      }
      const selectedQuantity = Number(document.getElementById('planOrderQty')?.value);
      try {
        if (productionPlanForm?.dataset.styleOrderId && await loadPOWisePlanningSetting() &&
            !productionPlanForm.dataset.purchaseOrderId) {
          window.showAppNotification?.('Select a purchase order before saving this PO-wise plan.', 'error');
          return;
        }
      } catch (error) {
        window.showAppNotification?.(`Company planning setting could not be loaded: ${error.message}`, 'error');
        return;
      }
      if (productionPlanForm?.dataset.purchaseOrderId) {
        const remainingQuantity = Number(productionPlanForm.dataset.poRemainingQuantity);
        if (!Number.isInteger(selectedQuantity) || selectedQuantity <= 0 ||
            !Number.isFinite(remainingQuantity) || selectedQuantity > remainingQuantity) {
          window.showAppNotification?.(`Planned quantity must be a whole number from 1 to ${Number.isFinite(remainingQuantity) ? remainingQuantity : 0}.`, 'error');
          return;
        }
      }

      // Get plan data from form with correct column names
      const planData = {
        factory_allocation_id: productionPlanForm?.dataset.factoryAllocationId || null,
        purchase_order_id: productionPlanForm?.dataset.purchaseOrderId || null,
        allocation_color: productionPlanForm?.dataset.allocationColor || null,
        approval_status: submitForApproval ? 'pending' : 'draft',
        approval_comment: null,
        approval_requested_at: submitForApproval ? new Date().toISOString() : null,
        reviewed_by: null,
        reviewed_at: null,
        plan_name: document.getElementById('planName')?.value || 'Untitled Plan',
        version: document.getElementById('planVersion')?.value || '1.0',
        mode_type: document.getElementById('planModeType')?.value || 'manual',
        buyer: document.getElementById('planBuyer')?.value || '',
        style: productionPlanForm?.dataset.styleNumber || document.getElementById('planStyle')?.value || '',
        component: document.getElementById('planComponent')?.value || '',
        order_quantity: parseInt(document.getElementById('planOrderQty')?.value) || null,
        daily_output: parseInt(document.getElementById('planDailyOutput')?.value, 10) || null,
        tailor_count: parseInt(document.getElementById('planTailors')?.value, 10) || 0,
        sam_minutes: parseFloat(document.getElementById('planSAM')?.value) || null,
        peak_efficiency_percent: parseFloat(document.getElementById('planPeakEff')?.value) || null,
        days_to_peak: parseInt(document.getElementById('planDaysToPeak')?.value) || null,
        cutting_start_date: planSummary.cuttingStartDate || null,
        machines: parseInt(document.getElementById('planMachines')?.value) || null,
        helpers: parseInt(document.getElementById('planHelpers')?.value) || null,
        checkers: parseInt(document.getElementById('planCheckers')?.value) || null,
        pressmen: parseInt(document.getElementById('planPressmen')?.value) || null,
        start_date: document.getElementById('planStartDate')?.value || null,
        default_hours: parseFloat(document.getElementById('planHours')?.value) || null,
        include_sundays: document.getElementById('planIncludeSundays')?.checked || false,
        cutting_wip_days: document.getElementById('planCutWIP')?.value === ''
          ? null
          : parseInt(document.getElementById('planCutWIP')?.value, 10),
        finishing_wip_days: document.getElementById('planFinWIP')?.value === ''
          ? null
          : parseInt(document.getElementById('planFinWIP')?.value, 10),
        hourly_tailor_rate: parseFloat(document.getElementById('planTailorRate')?.value) || null,
        hourly_helper_rate: parseFloat(document.getElementById('planHelperRate')?.value) || null,
        hourly_checker_rate: parseFloat(document.getElementById('planCheckerRate')?.value) || null,
        hourly_pressman_rate: parseFloat(document.getElementById('planPressmanRate')?.value) || null,
        manufacturing_unit: document.getElementById('planManufacturingUnit')?.value || '',
        line_number: parseInt(document.getElementById('planLineNumber')?.value) || null,
        base_daily_cost: parseFloat(document.getElementById('planBaseCost')?.textContent?.replace(/[₹,]/g, '')) || null,
        avg_cpp: Number(planSummary.averageCpp),
        total_output: null,
        total_days: Number(planSummary.productionDays),
        calendar_days: Number(planSummary.calendarDays),
        total_labor_cost: Number(planSummary.totalLaborCost),
        plan_summary: planSummary
      };

      console.log('Plan data:', planData);

      try {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        const savedPlan = await window.productionPlanningApi.savePlan(planData, editPlanId);
        window.ProductionPlanVsAllocation?.focusPlanDate?.(savedPlan || planData);
        let allocationPcdSyncError = null;
        let allocationPcdRefreshError = null;
        const linkedAllocationId = savedPlan?.factory_allocation_id || planData.factory_allocation_id;
        const savedCuttingStartDate = savedPlan?.cutting_start_date || planData.cutting_start_date;
        if (linkedAllocationId && savedCuttingStartDate) {
          try {
            if (typeof window.productionPlanningApi.syncFactoryAllocationPlannedPcd !== 'function') {
              throw new Error('Factory Allocation PCD sync is unavailable. Refresh the application and try again.');
            }
            const updatedAllocation = await window.productionPlanningApi.syncFactoryAllocationPlannedPcd(
              linkedAllocationId,
              savedCuttingStartDate
            );
            const linkedAllocation = productionPlanAllocations.find(allocation =>
              String(allocation.id) === String(updatedAllocation.id)
            );
            if (linkedAllocation) linkedAllocation.plannedPcd = updatedAllocation.planned_pcd;
            const plannedPcdDisplay = document.getElementById('planAllocationPlannedPcd');
            if (plannedPcdDisplay &&
                String(productionPlanForm?.dataset.factoryAllocationId || '') === String(updatedAllocation.id)) {
              plannedPcdDisplay.textContent = updatedAllocation.planned_pcd || '-';
            }
          } catch (error) {
            allocationPcdSyncError = error;
          }
          if (!allocationPcdSyncError) {
            try {
              if (typeof window.loadFactoryAllocations !== 'function') {
                throw new Error('Factory Allocation data cannot be refreshed. Reopen the allocation screen to reload it.');
              }
              const allocationsLoaded = await window.loadFactoryAllocations();
              if (allocationsLoaded === false) {
                throw new Error('Factory Allocation data could not be refreshed. Reopen the allocation screen to reload it.');
              }
              window.renderAllocationGrid?.();
              window.updateFooterMetrics?.();
              if (typeof window.getFactoryAllocationsForProductionPlan === 'function') {
                productionPlanAllocations = window.getFactoryAllocationsForProductionPlan();
              }
            } catch (error) {
              allocationPcdRefreshError = error;
            }
          }
        }
        window.showAppNotification?.(submitForApproval
          ? 'Production Plan submitted for approval.'
          : 'Production Plan saved as draft.', 'success');
        if (allocationPcdSyncError) {
          window.showAppNotification?.(
            `Production Plan was saved, but Planned PCD could not be synced to Factory Allocation: ${allocationPcdSyncError.message}`,
            'error'
          );
        }
        if (allocationPcdRefreshError) {
          window.showAppNotification?.(
            `Planned PCD was synced, but the Factory Allocation screen could not be refreshed: ${allocationPcdRefreshError.message}`,
            'error'
          );
        }
        const returnToStylePlanApprovals =
          productionPlanForm?.dataset.returnToStylePlanApprovals === 'true';
        
        // Clear edit state
        if (productionPlanForm) {
          if (submitForApproval) {
            productionPlanForm.dataset.approvalSubmitted = 'true';
            delete productionPlanForm.dataset.guidedApprovalRequired;
          }
          delete productionPlanForm.dataset.editPlanId;
          delete productionPlanForm.dataset.submitForApproval;
          delete productionPlanForm.dataset.returnToStylePlanApprovals;
        }

        if (submitForApproval) {
          window.productionPlanReturnToPpa = false;
          await openStylePlanApprovals(savedPlan?.id);
        } else {
          await backToProductionPlansList();
          if (returnToStylePlanApprovals) openStylePlanApprovals();
        }
      } catch (error) {
        console.error('Error in submitProductionPlan:', error);
        window.showAppNotification?.(`Production Plan could not be saved: ${error.message}`, 'error');
      }
    }

    async function submitProductionPlanForApproval() {
      const form = document.getElementById('productionPlanForm');
      if (!form) return;
      form.dataset.submitForApproval = 'true';
      try {
        await submitProductionPlan();
      } finally {
        delete form.dataset.submitForApproval;
      }
    }

    async function backToProductionPlansList() {
      console.log('Back to Production Plans List');
      // Hide production plan form and show production plans management
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (isGuidedPlanExitBlocked(productionPlanForm)) return;
      if (productionPlanForm) {
        productionPlanForm.style.display = 'none';
      }
      if (await returnToProductionPlansTab()) return;
      const productionPlansManagement = document.getElementById('productionPlansManagement');
      if (productionPlansManagement) {
        productionPlansManagement.style.display = 'block';
      }
      const stylePlanApprovals = document.getElementById('stylePlanApprovals');
      if (stylePlanApprovals) stylePlanApprovals.style.display = 'none';

      // Load saved plans into table
      loadSavedProductionPlans();
    }

    async function loadProductionPlansFromDatabase() {
      if (!window.productionPlanningApi) {
        throw new Error('Production planning service is unavailable. Refresh the page and try again.');
      }
      return window.productionPlanningApi.listAllPlans();
    }

    async function deleteProductionPlanFromDatabase(planId) {
      if (!window.productionPlanningApi) {
        throw new Error('Production planning service is unavailable. Refresh the page and try again.');
      }
      await window.productionPlanningApi.deletePlan(planId);
      return { success: true };
    }

    async function loadSavedProductionPlans() {
      console.log('Loading saved production plans');
      const tableBody = document.getElementById('productionPlansTableBody');
      if (!tableBody) return;

      let savedPlans;
      try {
        savedPlans = await loadProductionPlansFromDatabase();
        const poIds = [...new Set(savedPlans.map(plan => plan.purchase_order_id).filter(Boolean))];
        if (poIds.length) {
          const purchaseOrders = await window.productionPlanningApi.listPurchaseOrdersByIds(poIds);
          const poNumbers = new Map(purchaseOrders.map(po => [po.id, po.po_number]));
          savedPlans.forEach(plan => { plan.po_number = poNumbers.get(plan.purchase_order_id) || ''; });
        }
      } catch (error) {
        console.error('Error loading saved production plans:', error);
        tableBody.innerHTML = '<tr><td colspan="13" class="ppa-plan-list-empty ppa-plan-list-empty--error">Production plans could not be loaded. Please try again.</td></tr>';
        window.showAppNotification?.(`Production plans could not be loaded: ${error.message}`, 'error');
        return;
      }

      // Cache plans globally for view functionality
      window.cachedProductionPlans = savedPlans;

      if (savedPlans.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="13" class="ppa-plan-list-empty">
              <i class="fas fa-clipboard-list" aria-hidden="true"></i>
              <p>No production plans found.</p>
              <button type="button" class="ppa-management-button ppa-management-button--primary" onclick="openCreatePlanModal()">
                <i class="fas fa-plus" aria-hidden="true"></i> Create First Plan
                </button>
            </td>
          </tr>
        `;
        return;
      }

      const approvalLabels = {
        draft: 'Draft',
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
        changes_requested: 'Changes Requested'
      };
      tableBody.innerHTML = savedPlans.map((plan, index) => {
        const mode = plan.mode_type === 'manual' ? 'manual' : 'style-linked';
        const status = String(plan.approval_status || 'draft').toLowerCase();
        const statusClass = status.replace(/[^a-z0-9_-]/g, '');
        const createdAt = plan.created_at ? new Date(plan.created_at) : null;
        const createdDate = createdAt && !Number.isNaN(createdAt.getTime())
          ? createdAt.toLocaleDateString()
          : '—';
        const averageCpp = plan.avg_cpp === null || plan.avg_cpp === undefined || plan.avg_cpp === ''
          ? NaN
          : Number(plan.avg_cpp);
        const averageCppLabel = Number.isFinite(averageCpp)
          ? `Rs. ${averageCpp.toFixed(2)}`
          : '—';
        const searchText = [
          plan.plan_name, plan.version, mode, plan.buyer, plan.style, plan.component,
          averageCppLabel, plan.po_number, plan.order_quantity, plan.creator_name,
          approvalLabels[status] || status, createdDate
        ].filter(Boolean).join(' ').toLocaleLowerCase();
        return `
          <tr class="ppa-plan-list-row" data-plan-id="${escapeStitchPlanReportHtml(plan.id)}" data-plan-mode="${mode}" data-search="${escapeStitchPlanReportHtml(searchText)}">
            <td class="ppa-plan-list-name">${escapeStitchPlanReportHtml(plan.plan_name || 'Untitled')}</td>
            <td><span class="ppa-plan-list-version">${escapeStitchPlanReportHtml(plan.version || '—')}</span></td>
            <td>${mode === 'manual' ? 'Manual' : 'Style Linked'}</td>
            <td>${escapeStitchPlanReportHtml(plan.buyer || '—')}</td>
            <td class="ppa-plan-list-emphasis">${escapeStitchPlanReportHtml(plan.style || '—')}</td>
            <td>${escapeStitchPlanReportHtml(plan.component || '—')}</td>
            <td class="ppa-plan-list-money">${escapeStitchPlanReportHtml(averageCppLabel)}</td>
            <td>${escapeStitchPlanReportHtml(plan.po_number || '—')}</td>
            <td class="ppa-plan-list-number">${Number(plan.order_quantity || 0).toLocaleString()}</td>
            <td><span class="ppa-plan-list-status ppa-plan-list-status--${statusClass}">${escapeStitchPlanReportHtml(approvalLabels[status] || status)}</span></td>
            <td>${escapeStitchPlanReportHtml(plan.creator_name || '—')}</td>
            <td>${escapeStitchPlanReportHtml(createdDate)}</td>
            <td>
              <div class="ppa-plan-list-row-actions">
                <button type="button" class="ppa-plan-list-action" onclick="viewProductionPlan(${index})" aria-label="View or edit plan" title="View or edit plan">
                  <i class="fas fa-eye" aria-hidden="true"></i>
                </button>
                <button type="button" class="ppa-plan-list-action ppa-plan-list-action--delete" onclick="deleteProductionPlan('${escapeStitchPlanReportHtml(plan.id)}')" aria-label="Delete plan" title="Delete plan">
                  <i class="fas fa-trash" aria-hidden="true"></i>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('') + `
        <tr id="productionPlansNoResults" hidden>
          <td colspan="13" class="ppa-plan-list-empty">No production plans match these filters.</td>
        </tr>
      `;
      filterProductionPlanList();
    }

    async function openStylePlanApprovals(focusPlanId) {
      try {
        const approvalsSection = document.getElementById('stylePlanApprovals');
        const plansScreen = approvalsSection?.closest('#production-plan-vs-allocation-section');
        const plansPanel = document.getElementById('ppa-panel-plans');
        if (!approvalsSection || !plansScreen) {
          throw new Error('Style Plan Approval view is unavailable. Refresh the application and retry.');
        }
        const isPlansScreenVisible = () =>
          getComputedStyle(plansScreen).display !== 'none';
        if (!isPlansScreenVisible() || plansPanel?.hidden) {
          if (typeof window.showSection !== 'function') {
            throw new Error('Production Plan Vs Allocation navigation is unavailable. Refresh and retry.');
          }
          if (!isPlansScreenVisible()) {
            await window.showSection('production-plan-vs-allocation-section');
          }
          if (!isPlansScreenVisible()) {
            throw new Error('Production Plan Vs Allocation could not be opened.');
          }
          if (typeof window.ProductionPlanVsAllocation?.showPlansTab !== 'function') {
            throw new Error('Production Plans tab is unavailable. Refresh and retry.');
          }
          await window.ProductionPlanVsAllocation.showPlansTab();
          if (!isPlansScreenVisible()) {
            throw new Error('Production Plan Vs Allocation could not be opened.');
          }
        }
        const plansSection = document.getElementById('productionPlansManagement');
        if (plansSection) plansSection.style.display = 'none';
        if (approvalsSection) approvalsSection.style.display = 'block';
        await loadStylePlanApprovals();
        if (focusPlanId) {
          filterStylePlanApprovals('pending');
          const targetRow = [...(document.getElementById('stylePlanApprovalRows')?.rows || [])]
            .find(row => row.dataset.planId === String(focusPlanId));
          if (targetRow) {
            targetRow.style.outline = '2px solid #2563eb';
            targetRow.style.outlineOffset = '-2px';
            targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      } catch (error) {
        window.showAppNotification?.(`Style Plan Approval could not be opened: ${error.message}`, 'error');
      }
    }

    function closeStylePlanApprovals() {
      const approvalsSection = document.getElementById('stylePlanApprovals');
      const plansSection = document.getElementById('productionPlansManagement');
      if (approvalsSection) approvalsSection.style.display = 'none';
      if (plansSection) plansSection.style.display = 'block';
    }

    function filterStylePlanApprovals(status) {
      stylePlanApprovalFilter = status;
      document.querySelectorAll('[data-approval-filter]').forEach(button => {
        button.classList.toggle('is-active', button.dataset.approvalFilter === status);
      });
      renderStylePlanApprovalRows();
    }

    function getOptionalProductionPlanNumber(value) {
      if (value === null || value === undefined || value === '') return NaN;
      const number = Number(value);
      return Number.isFinite(number) ? number : NaN;
    }

    function getStylePlanApprovalQuantities(plan) {
      const { purchaseOrders, poColorRows, allPOPlans } = stylePlanApprovalData;
      const po = purchaseOrders.find(item => item.id === plan.purchase_order_id);
      const poColors = poColorRows.filter(item => item.po_id === plan.purchase_order_id);
      const planColor = String(plan.allocation_color || '').trim().toLocaleLowerCase();
      const matchingColors = poColors.filter(item =>
        String(item.color || '').trim().toLocaleLowerCase() === planColor
      );
      const poQuantity = matchingColors.length
        ? matchingColors.reduce((total, item) => total + Number(item.total_quantity || 0), 0)
        : (!planColor && poColors.length === 0 ? Number(po?.total_quantity || 0) : 0);
      const plannedQuantity = allPOPlans
        .filter(item =>
          item.purchase_order_id === plan.purchase_order_id &&
          String(item.allocation_color || '').trim().toLocaleLowerCase() === planColor &&
          item.approval_status !== 'rejected'
        )
        .reduce((total, item) => total + Number(item.order_quantity || 0), 0);
      return {
        po,
        poQuantity,
        plannedQuantity,
        remainingQuantity: Math.max(0, poQuantity - plannedQuantity)
      };
    }

    function renderStylePlanApprovalRows() {
      const tableBody = document.getElementById('stylePlanApprovalRows');
      if (!tableBody) return;
      const { plans } = stylePlanApprovalData;
      const visiblePlans = stylePlanApprovalFilter === 'all'
        ? plans
        : plans.filter(plan => plan.approval_status === stylePlanApprovalFilter);
      tableBody.replaceChildren();
      if (!visiblePlans.length) {
        const row = tableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 2;
        cell.className = 'ppa-approval-empty';
        cell.textContent = stylePlanApprovalFilter === 'all'
          ? 'No production plans found.'
          : 'No plans match this approval status.';
        return;
      }

      visiblePlans.forEach(plan => {
        const row = tableBody.insertRow();
        row.dataset.planId = String(plan.id || '');
        const version = String(plan.version || '1').trim();
        const versionLabel = /^v/i.test(version) ? version : `v${version}`;
        const status = String(plan.approval_status || 'draft').toLowerCase();
        const statusLabel = {
          draft: 'Draft',
          pending: 'Pending Review',
          approved: 'Approved',
          rejected: 'Rejected',
          changes_requested: 'Changes Requested'
        }[status] || status;

        row.innerHTML = `
          <td>
            <div class="ppa-approval-style">${escapeStitchPlanReportHtml(plan.style || plan.plan_name || '—')}</div>
            <div class="ppa-approval-plan">${escapeStitchPlanReportHtml(plan.plan_name || 'Untitled plan')} <span>${escapeStitchPlanReportHtml(versionLabel)}</span></div>
            <div class="ppa-approval-subtext">Buyer: ${escapeStitchPlanReportHtml(plan.buyer || '—')}</div>
            <div class="ppa-approval-subtext">Status: ${escapeStitchPlanReportHtml(statusLabel)}</div>
          </td>
          <td><div class="ppa-approval-actions"></div></td>
        `;

        const actions = row.querySelector('.ppa-approval-actions');
        const addButton = (label, className, handler) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `ppa-approval-action ${className || ''}`.trim();
          button.textContent = label;
          button.addEventListener('click', handler);
          actions.appendChild(button);
        };
        addButton('View PDF', 'ppa-approval-action--pdf', () => viewStylePlanPDF(plan.id));
        addButton('View Plan Details', 'ppa-approval-action--details', () =>
          openStylePlanDetails(plan)
        );
        if (status === 'draft') {
          addButton('Submit for Review', 'ppa-approval-action--resubmit', () =>
            submitStylePlanForReview(plan.id)
          );
        }
        if (status === 'rejected' &&
            window.hasPermission?.('production_planning_edit') === true) {
          addButton('Edit & Resubmit', 'ppa-approval-action--resubmit', () =>
            editRejectedStylePlan(plan.id)
          );
        }
        if (status === 'approved') {
          addButton('Unapprove', 'ppa-approval-action--changes', () =>
            reviewStylePlan(plan.id, 'pending')
          );
          addButton('Reject', 'ppa-approval-action--reject', () =>
            reviewStylePlan(plan.id, 'rejected')
          );
        }
        if (['pending', 'changes_requested'].includes(status)) {
          addButton('Approve', 'ppa-approval-action--approve', () => reviewStylePlan(plan.id, 'approved'));
          addButton('Request Changes', 'ppa-approval-action--changes', () => reviewStylePlan(plan.id, 'changes_requested'));
          addButton('Reject', 'ppa-approval-action--reject', () => reviewStylePlan(plan.id, 'rejected'));
        }
      });
    }

    async function editRejectedStylePlan(planId) {
      const planIndex = stylePlanApprovalData.plans.findIndex(plan =>
        String(plan.id) === String(planId)
      );
      const plan = stylePlanApprovalData.plans[planIndex];
      if (!plan || String(plan.approval_status || '').toLowerCase() !== 'rejected') {
        window.showAppNotification?.('This rejected plan is no longer available. Refresh the approval list.', 'error');
        return;
      }
      if (window.hasPermission?.('production_planning_edit') !== true) {
        window.showAppNotification?.('You do not have permission to edit and resubmit this production plan.', 'error');
        return;
      }
      try {
        await viewProductionPlan(planIndex);
        const form = document.getElementById('productionPlanForm');
        if (!form) throw new Error('Production Plan form is unavailable.');
        form.dataset.returnToStylePlanApprovals = 'true';
      } catch (error) {
        window.showAppNotification?.(`Rejected plan could not be opened for editing: ${error.message}`, 'error');
      }
    }

    function openStylePlanDetails(planOrId) {
      const plan = planOrId && typeof planOrId === 'object'
        ? planOrId
        : stylePlanApprovalData.plans.find(item => String(item.id) === String(planOrId));
      if (!plan) {
        window.showAppNotification?.('This production plan is no longer available. Refresh the approval list.', 'error');
        return;
      }
      let summary = plan.plan_summary || {};
      if (typeof summary === 'string') {
        try {
          summary = JSON.parse(summary);
        } catch {
          summary = {};
        }
      }
      if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
        summary = {};
      }
      const productionDays = getOptionalProductionPlanNumber(summary.productionDays ?? plan.total_days);
      const calendarDays = getOptionalProductionPlanNumber(summary.calendarDays ?? plan.calendar_days);
      const savedTotalCost = summary.totalLaborCost ?? plan.total_labor_cost;
      const totalCost = getOptionalProductionPlanNumber(savedTotalCost);
      const averageCpp = getOptionalProductionPlanNumber(summary.averageCpp ?? plan.avg_cpp);
      const { po, poQuantity, plannedQuantity, remainingQuantity } =
        getStylePlanApprovalQuantities(plan);
      const displayedPlannedQuantity = po
        ? plannedQuantity
        : Number(plan.order_quantity || 0);
      const statusLabels = {
        draft: 'Draft',
        pending: 'Pending Review',
        approved: 'Approved',
        rejected: 'Rejected',
        changes_requested: 'Changes Requested'
      };
      const status = plan.approval_status || 'draft';
      const version = String(plan.version || '1').trim();
      const versionLabel = /^v/i.test(version) ? version : `v${version}`;
      const reviewedDate = plan.reviewed_at
        ? new Date(plan.reviewed_at).toLocaleDateString()
        : 'Not reviewed';
      const hours = getOptionalProductionPlanNumber(plan.default_hours);
      const formatNumber = value => Number.isFinite(value)
        ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
        : '—';
      const formatMoney = value => Number.isFinite(value)
        ? `Rs. ${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
      const shiftLabel = Number.isFinite(hours)
        ? `Shift ${hours > 8 ? '> 8' : '≤ 8'} hrs · ${formatNumber(hours)} hrs`
        : '—';
      const renderDetailField = (label, value) => `
        <div class="ppa-plan-details-field">
          <span>${label}</span>
          <strong>${escapeStitchPlanReportHtml(value)}</strong>
        </div>
      `;
      const renderWipCard = (title, data, fields) => {
        const rows = fields.map(([label, key, suffix]) => {
          const value = data?.[key];
          const shown = value === undefined || value === null || value === ''
            ? '—'
            : `${value}${suffix || ''}`;
          return `<div><span>${label}</span><strong>${escapeStitchPlanReportHtml(shown)}</strong></div>`;
        }).join('');
        return `<article class="ppa-plan-details-wip"><h4>${title}</h4>${rows}</article>`;
      };
      const title = document.getElementById('stylePlanDetailsTitle');
      const body = document.getElementById('stylePlanDetailsBody');
      if (title) title.textContent = `${plan.style || plan.plan_name || 'Production Plan'} — Plan Details`;
      if (body) {
        body.innerHTML = `
          <div class="ppa-plan-details-record">
            ${renderDetailField('Style', plan.style || '—')}
            ${renderDetailField('Plan Name & Version', `${plan.plan_name || 'Untitled plan'} · ${versionLabel}`)}
            ${renderDetailField('Buyer', plan.buyer || '—')}
            ${renderDetailField('PO Number', po?.po_number || 'Style-wise')}
            ${renderDetailField('PO Qty', po ? formatNumber(poQuantity) : '—')}
            ${renderDetailField('Planned Qty', formatNumber(displayedPlannedQuantity))}
            ${renderDetailField('Remaining Qty', po ? formatNumber(remainingQuantity) : '—')}
            ${renderDetailField('Start Date', plan.start_date || '—')}
            ${renderDetailField('Total Cost', formatMoney(totalCost))}
            ${renderDetailField('Production Days', Number.isFinite(productionDays) ? `${formatNumber(productionDays)} days` : '—')}
            ${renderDetailField('Shift', shiftLabel)}
            ${renderDetailField('Status', statusLabels[status] || 'Draft')}
            ${renderDetailField('Reviewer', plan.reviewer_name || '—')}
            ${renderDetailField('Reviewed', reviewedDate)}
          </div>
          <div class="ppa-plan-details-metrics">
            <div><span>Calendar Days</span><strong>${escapeStitchPlanReportHtml(formatNumber(calendarDays))}</strong></div>
            <div><span>Average CPP</span><strong>${escapeStitchPlanReportHtml(formatMoney(averageCpp))}</strong></div>
          </div>
          <div class="ppa-plan-details-wip-grid">
            ${renderWipCard('Cutting Department WIP', summary.cutting, [
              ['Period', 'period'], ['Working Days', 'workDays', ' days'],
              ['WIP Quantity', 'wipQuantity', ' pcs'], ['Handover to Sewing', 'handover']
            ])}
            ${renderWipCard('Sewing Department', summary.sewing, [
              ['Period', 'period'], ['Production Days', 'productionDays', ' days'],
              ['Daily Output', 'dailyOutput', ' pcs/day'],
              ['Total Quantity', 'totalQuantity', ' pcs'], ['Peak WIP', 'peakWip', ' pcs'],
              ['Handover', 'handover']
            ])}
            ${renderWipCard('Finishing Department WIP', summary.finishing, [
              ['Period', 'period'], ['WIP Days', 'wipDays', ' days'],
              ['Total Quantity', 'totalQuantity', ' pcs'],
              ['Daily Throughput', 'dailyThroughput', ' pcs/day'], ['Final Delivery', 'finalDelivery']
            ])}
          </div>
          ${summary.cutting && summary.sewing && summary.finishing
            ? ''
            : '<p class="ppa-plan-details-note">WIP breakdown is not saved for this plan. Recalculate and save it to store the full schedule details.</p>'}
        `;
      }
      const dialog = document.getElementById('stylePlanDetailsDialog');
      if (dialog) dialog.style.display = 'flex';
    }

    function closeStylePlanDetails() {
      const dialog = document.getElementById('stylePlanDetailsDialog');
      if (dialog) dialog.style.display = 'none';
    }

    async function loadStylePlanApprovals() {
      const tableBody = document.getElementById('stylePlanApprovalRows');
      if (!tableBody) return;
      tableBody.replaceChildren();
      const loadingRow = tableBody.insertRow();
      loadingRow.insertCell().colSpan = 2;
      loadingRow.cells[0].textContent = 'Loading plans awaiting review...';
      loadingRow.cells[0].className = 'ppa-approval-empty';

      try {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        stylePlanApprovalData =
          await window.productionPlanningApi.listApprovals();
        window.cachedProductionPlans = stylePlanApprovalData.plans;
        window.stylePlanApprovalPlans = stylePlanApprovalData.plans;
        const counts = stylePlanApprovalData.plans.reduce((result, plan) => {
          result[plan.approval_status] = (result[plan.approval_status] || 0) + 1;
          return result;
        }, {});
        document.querySelectorAll('[data-approval-count]').forEach(element => {
          const status = element.dataset.approvalCount;
          element.textContent = String(status === 'all'
            ? stylePlanApprovalData.plans.length
            : counts[status] || 0);
        });
        renderStylePlanApprovalRows();
      } catch (error) {
        tableBody.replaceChildren();
        const row = tableBody.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 2;
        cell.textContent = `Could not load style plan approvals: ${error.message}`;
        cell.className = 'ppa-approval-empty ppa-approval-empty--error';
        window.showAppNotification?.(`Style plan approvals could not be loaded: ${error.message}`, 'error');
      }
    }

    async function submitStylePlanForReview(planId) {
      try {
        if (typeof window.productionPlanningApi?.submitPlanForReview !== 'function') {
          throw new Error('Plan submission service is unavailable. Refresh the page and try again.');
        }
        await window.productionPlanningApi.submitPlanForReview(planId);
        window.showAppNotification?.('Style plan submitted for review.', 'success');
        await loadStylePlanApprovals();
      } catch (error) {
        window.showAppNotification?.(`Could not submit the style plan: ${error.message}`, 'error');
      }
    }

    async function reviewStylePlan(planId, status) {
      if (!['approved', 'pending', 'rejected', 'changes_requested'].includes(status)) return;
      stylePlanReviewPlanId = planId;
      stylePlanReviewAction = status;
      const dialog = document.getElementById('stylePlanReviewDialog');
      const title = document.getElementById('stylePlanReviewTitle');
      const comment = document.getElementById('stylePlanReviewComment');
      const hint = document.getElementById('stylePlanReviewCommentHint');
      const submit = document.getElementById('stylePlanReviewSubmit');
      const actionLabels = {
        approved: 'Approve style plan',
        pending: 'Unapprove style plan',
        rejected: 'Reject style plan',
        changes_requested: 'Request changes'
      };
      if (title) title.textContent = actionLabels[status];
      if (comment) comment.value = '';
      if (hint) hint.textContent = status === 'approved' ? 'Optional' : 'Required for this action';
      if (submit) {
        submit.textContent = status === 'approved'
          ? 'Confirm Approval'
          : status === 'pending'
            ? 'Confirm Unapproval'
            : 'Confirm Review';
      }
      if (dialog) dialog.style.display = 'flex';
    }

    function closeStylePlanReviewDialog() {
      const dialog = document.getElementById('stylePlanReviewDialog');
      if (dialog) dialog.style.display = 'none';
      stylePlanReviewPlanId = null;
      stylePlanReviewAction = null;
    }

    async function saveStylePlanReviewComment() {
      const comment = document.getElementById('stylePlanReviewComment')?.value.trim() || '';
      if (!comment && stylePlanReviewAction !== 'approved') {
        window.showAppNotification?.('Enter a comment before unapproving, rejecting, or requesting changes.', 'error');
        return;
      }
      if (!stylePlanReviewPlanId || !stylePlanReviewAction) return;
      const saved = await saveStylePlanReview(stylePlanReviewPlanId, stylePlanReviewAction, comment);
      if (saved) closeStylePlanReviewDialog();
    }

    async function saveStylePlanReview(planId, status, comment) {
      try {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        await window.productionPlanningApi.reviewPlan(planId, status, comment);
        window.showAppNotification?.(status === 'pending'
          ? 'Style plan unapproved and returned to Pending Review.'
          : `Style plan ${status.replace('_', ' ')}.`, 'success');
        await loadStylePlanApprovals();
        if (status === 'pending') filterStylePlanApprovals('pending');
        return true;
      } catch (error) {
        window.showAppNotification?.(`Could not update style plan approval: ${error.message}`, 'error');
        return false;
      }
    }

    async function viewStylePlanPDF(planId) {
      const plans = window.stylePlanApprovalPlans || [];
      const planIndex = plans.findIndex(plan => plan.id === planId);
      if (planIndex < 0) {
        window.showAppNotification?.('This production plan is no longer available. Refresh the approval list.', 'error');
        return;
      }
      await viewProductionPlan(planIndex);
      calculateProductionPlan();
      exportProductionPlanPDF();
    }

    async function viewProductionPlan(index) {
      console.log('Viewing production plan:', index);
      
      // Use cached plans directly
      if (!window.cachedProductionPlans || !window.cachedProductionPlans[index]) {
        console.error('Plan not found at index:', index);
        return;
      }

      const plan = window.cachedProductionPlans[index];
      try {
        productionLearningCurveOverrides = savedProductionPlanOverrides(plan);
      } catch (error) {
        window.showAppNotification?.(`Saved daily efficiency overrides could not be loaded: ${error.message}`, 'error');
        return;
      }
      if (document.getElementById('production-plan-vs-allocation-section')?.style.display === 'block') {
        if (typeof window.showSection !== 'function') {
          window.showAppNotification?.('Tools screen navigation is unavailable. Refresh the page and try again.', 'error');
          return;
        }
        window.productionPlanReturnToPpa = true;
        await window.showSection('tools-section');
        const toolsSection = document.getElementById('tools-section');
        if (!toolsSection || toolsSection.style.display === 'none') {
          window.productionPlanReturnToPpa = false;
          window.showAppNotification?.('You do not have access to the Tools screen.', 'error');
          return;
        }
      }
      await loadStylesDropdown();
      const planAllocation = plan.factory_allocation_id
        ? productionPlanAllocations.find(allocation => allocation.id === plan.factory_allocation_id)
        : null;
      const allocationColor = planAllocation?.color || '';
      
      // Hide production plans management
      const productionPlansManagement = document.getElementById('productionPlansManagement');
      if (productionPlansManagement) productionPlansManagement.style.display = 'none';
      
      // Show production plan form
      const productionPlanForm = document.getElementById('productionPlanForm');
      if (productionPlanForm) {
        productionPlanForm.style.display = 'block';
        bindProductionPlanApprovalGuard(productionPlanForm);
        delete productionPlanForm.dataset.guidedApprovalRequired;
        delete productionPlanForm.dataset.approvalSubmitted;
        delete productionPlanForm.dataset.planInputsEdited;
        delete productionPlanForm.dataset.calculatedSnapshot;
        setProductionPlanApprovalState(productionPlanForm, 'reset');
        const draftButton = document.getElementById('saveProductionPlanDraftButton');
        if (draftButton) draftButton.style.display = '';
        clearProductionPlanManpowerInputs();
        
        // Populate form with saved data
        if (document.getElementById('planName')) document.getElementById('planName').value = plan.plan_name || '';
        if (document.getElementById('planVersion')) document.getElementById('planVersion').value = plan.version || '1.0';
        if (document.getElementById('planModeType')) document.getElementById('planModeType').value = plan.mode_type || 'manual';
        const planStyleSelect = document.getElementById('planStyle');
        const matchingStyleOption = [...(planStyleSelect?.options || [])].find(option =>
          option.dataset.styleNumber === plan.style
          && (!plan.buyer || option.dataset.buyer === plan.buyer)
        ) || [...(planStyleSelect?.options || [])].find(option => option.dataset.styleNumber === plan.style);
        const selectedStyleValue = plan.factory_allocation_id
          ? `allocation:${plan.factory_allocation_id}`
          : matchingStyleOption?.value || '';
        if (planStyleSelect) planStyleSelect.value = selectedStyleValue;
        const selectedStyle = productionPlanStylesById.get(matchingStyleOption?.value || '');
        if (document.getElementById('planBuyer')) {
          document.getElementById('planBuyer').value = selectedStyle?.customer || plan.buyer || '';
        }
        if (document.getElementById('planOrderQty')) document.getElementById('planOrderQty').value = plan.order_quantity || '';
        if (document.getElementById('planDailyOutput')) document.getElementById('planDailyOutput').value = plan.daily_output || '';
        if (document.getElementById('planSAM')) document.getElementById('planSAM').value = plan.sam_minutes || '';
        if (document.getElementById('planPeakEff')) document.getElementById('planPeakEff').value = plan.peak_efficiency_percent || '';
        if (document.getElementById('planDaysToPeak')) document.getElementById('planDaysToPeak').value = plan.days_to_peak || '';
        if (document.getElementById('planStartDate')) document.getElementById('planStartDate').value = plan.start_date || '';
        if (document.getElementById('planIncludeSundays')) document.getElementById('planIncludeSundays').checked = plan.include_sundays || false;
        if (document.getElementById('planCutWIP')) document.getElementById('planCutWIP').value = plan.cutting_wip_days ?? '';
        if (document.getElementById('planFinWIP')) document.getElementById('planFinWIP').value = plan.finishing_wip_days ?? '';
        if (document.getElementById('planTailorRate')) document.getElementById('planTailorRate').value = plan.hourly_tailor_rate || '';
        if (document.getElementById('planHelperRate')) document.getElementById('planHelperRate').value = plan.hourly_helper_rate || '';
        if (document.getElementById('planCheckerRate')) document.getElementById('planCheckerRate').value = plan.hourly_checker_rate || '';
        if (document.getElementById('planPressmanRate')) document.getElementById('planPressmanRate').value = plan.hourly_pressman_rate || '';
        if (document.getElementById('planManufacturingUnit')) document.getElementById('planManufacturingUnit').value = plan.manufacturing_unit || '';
        if (document.getElementById('planLineNumber')) document.getElementById('planLineNumber').value = plan.line_number || '';
        
        // Store the plan ID for editing
        productionPlanForm.dataset.editPlanId = plan.id;
        productionPlanForm.dataset.factoryAllocationId = plan.factory_allocation_id || '';
        productionPlanForm.dataset.styleNumber = plan.style || '';
        productionPlanForm.dataset.styleOrderId = planAllocation?.styleOrderId
          || selectedStyle?.id
          || '';
        productionPlanForm.dataset.allocationColor = allocationColor;
        productionPlanForm.dataset.manpowerAllocationId = plan.factory_allocation_id || '';
        productionPlanForm.dataset.approvalStatus = plan.approval_status || 'draft';
        productionPlanForm.dataset.planVersion = plan.version || '1.0';
        setProductionPlanComponent(selectedStyle?.product_category || plan.component || '');
        try {
          if (planAllocation) {
            await loadPlanPOOptions(planAllocation, plan.purchase_order_id || '');
            if (typeof window.getFactoryManpowerDataForProductionPlan !== 'function') {
              throw new Error('Manpower data is unavailable. Refresh and try again.');
            }
            const manpower = await window.getFactoryManpowerDataForProductionPlan(planAllocation.id);
            if (!manpower) {
              throw new Error('No saved Manpower Plan was found for this factory allocation.');
            }
            applyProductionPlanManpowerValues(manpower, planAllocation.id);
            updateProductionPlanBaseCost();
          } else {
            productionPlanForm.dataset.manpowerAllocationId = '';
            window.showAppNotification?.(
              'This plan has no linked allocation Manpower Plan. Select an allocated style with saved manpower to calculate.',
              'info'
            );
          }
          if (document.getElementById('planColorSummary')) {
            document.getElementById('planColorSummary').textContent = allocationColor || 'No color assigned';
          }
          updateProductionPlanResultHeader(plan.style || '', allocationColor);
          updateProductionPlanRampSummary();

          let planSummaryForForm = plan.plan_summary;
          if (typeof planSummaryForForm === 'string') {
            try { planSummaryForForm = JSON.parse(planSummaryForForm); } catch (error) { planSummaryForForm = null; }
          }
          loadFabricLotsIntoForm(planSummaryForForm);

          // Update plan header with style name
          const planHeader = productionPlanForm.querySelector('h3');
          if (planHeader) {
            planHeader.innerHTML = `<i class="fas fa-edit" style="margin-right: 8px; color: #3b82f6;"></i> Edit Plan: ${plan.plan_name || plan.style || 'Untitled'}`;
          }
        } catch (restoreError) {
          window.showAppNotification?.(`Some saved plan details could not be restored: ${restoreError.message}`, 'error');
        }

        // Auto-calculate to populate KPI cards and daily table
        setTimeout(() => {
          try {
            calculateProductionPlan();
          } catch (calcError) {
            window.showAppNotification?.(`Could not recalculate the saved plan: ${calcError.message}`, 'error');
          }
        }, 100);
        
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
        
        console.log('✅ Production plan loaded into form:', plan);
      }
    }

    // Reports Section Functions
    function openLineWipTrackingReport() {
      if (!window.hasPermission('reports')) {
        window.showAppNotification?.('You do not have permission to view this report.', 'error');
        return;
      }
      const reportSection = document.getElementById('line-wip-efficiency-hourly-report-section');
      if (!reportSection || typeof window.LineWipEfficiencyHourlyReport?.load !== 'function') {
        window.showAppNotification?.('The Line WIP report screen is unavailable. Refresh the application and retry.', 'error');
        return;
      }
      document.querySelectorAll('.content-section').forEach(section => {
        section.style.display = 'none';
      });
      reportSection.style.display = 'block';
      window.LineWipEfficiencyHourlyReport.load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openSewingFloorTvCommand() {
      if (!window.hasPermission('reports')) {
        window.showAppNotification?.('You do not have permission to view this dashboard.', 'error');
        return;
      }
      const section = document.getElementById('sewing-floor-tv-command-section');
      if (!section || typeof window.SewingFloorTvCommand?.load !== 'function') {
        window.showAppNotification?.('The Sewing Floor TV Command is unavailable. Refresh the application and retry.', 'error');
        return;
      }
      document.querySelectorAll('.content-section').forEach(item => { item.style.display = 'none'; });
      section.style.display = 'block';
      window.SewingFloorTvCommand.load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function openWIPReport() {
      if (!window.hasPermission('report_wip_view') && !window.hasPermission('report_wip')) {
        window.showAppNotification?.('You do not have permission to view the WIP Report.', 'error');
        return;
      }
      console.log('Opening WIP Report');
      // Hide reports cards
      const reportsCards = document.getElementById('reportsCards');
      if (reportsCards) reportsCards.style.display = 'none';
      const consolidatedReport = document.getElementById('consolidatedStitchPlanManagement');
      if (consolidatedReport) consolidatedReport.style.display = 'none';
      const stylePlanReport = document.getElementById('stylePlanReportManagement');
      if (stylePlanReport) stylePlanReport.style.display = 'none';
      // Hide page header
      const pageHeader = document.querySelector('.page-header');
      if (pageHeader) {
        pageHeader.style.display = 'none';
      }
      // Show WIP report management
      const wipReportManagement = document.getElementById('wipReportManagement');
      if (wipReportManagement) {
        wipReportManagement.style.display = 'block';
      }
      // Load styles dropdown
      loadWIPReportStyles();
      // Load existing plans count
      loadWIPReportPlansCount();
      // Scroll to top
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function backToReportsCards() {
      console.log('Back to Reports Cards');
      // Show cards and hide all other sections
      const reportsCards = document.getElementById('reportsCards');
      if (reportsCards) {
        reportsCards.style.display = 'grid';
      }
      const wipReportManagement = document.getElementById('wipReportManagement');
      if (wipReportManagement) {
        wipReportManagement.style.display = 'none';
      }
      const consolidatedReport = document.getElementById('consolidatedStitchPlanManagement');
      if (consolidatedReport) consolidatedReport.style.display = 'none';
      const stylePlanReport = document.getElementById('stylePlanReportManagement');
      if (stylePlanReport) stylePlanReport.style.display = 'none';
      // Show page header
      const pageHeader = document.querySelector('#reports-section .page-header');
      if (pageHeader) {
        pageHeader.style.display = 'block';
      }
    }

    async function openStylePlanReport() {
      if (!window.hasPermission('report_style_plan_view') && !window.hasPermission('report_style_plan')) {
        window.showAppNotification?.('You do not have permission to view the Style Plan report.', 'error');
        return;
      }

      const reportsCards = document.getElementById('reportsCards');
      if (reportsCards) reportsCards.style.display = 'none';
      const wipReport = document.getElementById('wipReportManagement');
      if (wipReport) wipReport.style.display = 'none';
      const consolidatedReport = document.getElementById('consolidatedStitchPlanManagement');
      if (consolidatedReport) consolidatedReport.style.display = 'none';
      const report = document.getElementById('stylePlanReportManagement');
      const dashboard = report?.querySelector('#stylePlanDashboard');
      if (report) report.style.display = 'block';
      const pageHeader = document.querySelector('#reports-section .page-header');
      if (pageHeader) pageHeader.style.display = 'none';

      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (!dashboard) {
        window.showAppNotification?.('The Style Plan report screen is unavailable. Refresh the application and try again.', 'error');
        return;
      }

      try {
        dashboard.querySelector('[data-style-plan-body]')?.replaceChildren();
        if (typeof window.ProductionPlanVsAllocation?.ensureReady !== 'function') {
          throw new Error('Production allocation screens are unavailable. Refresh the application and try again.');
        }
        await window.ProductionPlanVsAllocation.ensureReady();
        const allocationContent = document.querySelector(
          '#production-plan-vs-allocation-section #factory-allocation-content'
        );
        if (!allocationContent || typeof window.loadFactoryAllocationContent !== 'function') {
          throw new Error('Factory allocation data services are unavailable. Refresh the application and try again.');
        }

        const wasLoaded = allocationContent.dataset.factoryAllocationLoaded === 'true';
        const initialLoad = window.loadFactoryAllocationContent();
        if (initialLoad && typeof initialLoad.then === 'function') {
          await initialLoad;
        } else if (wasLoaded && typeof window.loadFactoryAllocations === 'function') {
          const loaded = await window.loadFactoryAllocations();
          if (loaded === false) throw new Error('Factory allocation data could not be loaded.');
        } else {
          throw new Error('Factory allocation data could not be initialized. Refresh the application and try again.');
        }

        if (typeof window.renderStylePlanDashboard !== 'function') {
          throw new Error('The Style Plan report renderer is unavailable. Refresh the application and try again.');
        }
        window.renderStylePlanDashboard(dashboard);
      } catch (error) {
        const body = dashboard.querySelector('[data-style-plan-body]');
        if (body) {
          const row = document.createElement('tr');
          const cell = document.createElement('td');
          cell.className = 'style-plan-empty';
          cell.colSpan = 1;
          cell.textContent = `Unable to load Style Plan: ${error.message}`;
          row.appendChild(cell);
          body.replaceChildren(row);
        }
        window.showAppNotification?.(`Unable to load Style Plan: ${error.message}`, 'error');
      }
    }

    let consolidatedStitchPlanRows = [];
    let consolidatedStitchLineAvailability = [];

    function openConsolidatedStitchPlanReport() {
      if (!window.hasPermission('report_stitch_plan_view') && !window.hasPermission('report_stitch_plan')) {
        window.showAppNotification?.('You do not have permission to view the Consolidated Stitch Plan Report.', 'error');
        return;
      }
      const reportsCards = document.getElementById('reportsCards');
      if (reportsCards) reportsCards.style.display = 'none';
      const wipReportManagement = document.getElementById('wipReportManagement');
      if (wipReportManagement) wipReportManagement.style.display = 'none';
      const stylePlanReport = document.getElementById('stylePlanReportManagement');
      if (stylePlanReport) stylePlanReport.style.display = 'none';
      const report = document.getElementById('consolidatedStitchPlanManagement');
      if (report) report.style.display = 'block';
      const pageHeader = document.querySelector('#reports-section .page-header');
      if (pageHeader) pageHeader.style.display = 'none';
      loadConsolidatedStitchPlanReport();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function escapeStitchPlanReportHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }

    function getFilteredConsolidatedStitchPlanRows() {
      const from = document.getElementById('stitchPlanReportFrom')?.value || '';
      const to = document.getElementById('stitchPlanReportTo')?.value || '';
      if (from && to && from > to) {
        throw new Error('Production From date must be on or before Production To date.');
      }
      const filters = {
        buyer: document.getElementById('stitchPlanFilterBuyer')?.value || '',
        style: document.getElementById('stitchPlanFilterStyle')?.value || '',
        color: document.getElementById('stitchPlanFilterColor')?.value || '',
        factory: document.getElementById('stitchPlanFilterFactory')?.value || '',
        floor: document.getElementById('stitchPlanFilterFloor')?.value || '',
        line: document.getElementById('stitchPlanFilterLine')?.value || ''
      };
      return consolidatedStitchPlanRows.filter(row =>
        (!from || (row.end_date || row.start_date || '') >= from) &&
        (!to || (row.start_date || row.end_date || '') <= to) &&
        (!filters.buyer || row.buyer_name === filters.buyer) &&
        (!filters.style || row.style_number === filters.style) &&
        (!filters.color || row.color === filters.color) &&
        (!filters.factory || row.factory_unit_name === filters.factory) &&
        (!filters.floor || row.floor_name === filters.floor) &&
        (!filters.line || row.line_numbers.includes(Number(filters.line)))
      );
    }

    function populateConsolidatedStitchPlanFilters() {
      const optionsById = [
        ['stitchPlanFilterBuyer', 'buyer_name', 'All Buyers'],
        ['stitchPlanFilterStyle', 'style_number', 'All Styles'],
        ['stitchPlanFilterColor', 'color', 'All Colors'],
        ['stitchPlanFilterFactory', 'factory_unit_name', 'All Factory Units'],
        ['stitchPlanFilterFloor', 'floor_name', 'All Floors']
      ];
      optionsById.forEach(([id, key, placeholder]) => {
        const select = document.getElementById(id);
        if (!select) return;
        const previousValue = select.value;
        const lineLocationValues = key === 'factory_unit_name'
          ? consolidatedStitchLineAvailability.map(line => line.factory_name)
          : key === 'floor_name'
            ? consolidatedStitchLineAvailability.map(line => line.floor_name)
            : [];
        const values = [...new Set([
          ...consolidatedStitchPlanRows.map(row => row[key]),
          ...lineLocationValues
        ].filter(value => value && value !== '—'))]
          .sort((left, right) => String(left).localeCompare(String(right)));
        select.replaceChildren(new Option(placeholder, ''));
        values.forEach(value => select.add(new Option(value, value)));
        if (values.includes(previousValue)) select.value = previousValue;
      });
      const lineSelect = document.getElementById('stitchPlanFilterLine');
      if (lineSelect) {
        const previousValue = lineSelect.value;
        const lineNumbers = [...new Set([
          ...consolidatedStitchPlanRows.flatMap(row => row.line_numbers),
          ...consolidatedStitchLineAvailability.map(line => line.line_number)
        ])].sort((a, b) => a - b);
        lineSelect.replaceChildren(new Option('All Lines', ''));
        lineNumbers.forEach(number => lineSelect.add(new Option(`Line ${number}`, String(number))));
        if (lineNumbers.includes(Number(previousValue))) lineSelect.value = previousValue;
      }
    }

    function applyConsolidatedStitchPlanFilters() {
      renderConsolidatedStitchPlanReport();
    }

    function clearConsolidatedStitchPlanFilters() {
      [
        'stitchPlanFilterBuyer',
        'stitchPlanFilterStyle',
        'stitchPlanFilterColor',
        'stitchPlanFilterFactory',
        'stitchPlanFilterFloor',
        'stitchPlanFilterLine',
        'stitchPlanReportFrom',
        'stitchPlanReportTo'
      ].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.value = '';
      });
      renderConsolidatedStitchPlanReport();
    }

    async function loadAllCompanyReportRows(supabase, table, companyId) {
      const pageSize = 500;
      const rows = [];
      let offset = 0;
      let page;
      do {
        const { data, error } = await supabase
          .from(table)
          .select('*')
          .eq('company_id', companyId)
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        page = data || [];
        rows.push(...page);
        offset += pageSize;
      } while (page.length === pageSize);
      return rows;
    }

    async function loadConsolidatedStitchPlanReport() {
      const tbody = document.getElementById('stitchPlanReportRows');
      const availabilityBody = document.getElementById('stitchPlanLineAvailabilityRows');
      const count = document.getElementById('stitchPlanReportCount');
      const metrics = document.getElementById('stitchPlanReportMetrics');
      if (!tbody || !count) return;
      tbody.innerHTML = '<tr><td colspan="19" style="padding:24px;text-align:center;color:#64748b;">Loading allocated stitching plans…</td></tr>';
      if (availabilityBody) availabilityBody.innerHTML = '<tr><td colspan="8" style="padding:24px;text-align:center;color:#64748b;">Loading line availability…</td></tr>';
      count.textContent = '';
      if (metrics) metrics.replaceChildren();
      try {
        const supabase = await ensureSupabaseClient();
        if (!supabase) throw new Error('Supabase is unavailable. Refresh the page and try again.');
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user?.email) throw new Error('Your session has expired. Sign in again to view this report.');
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('company_id')
          .eq('email', user.email)
          .maybeSingle();
        if (profileError) throw profileError;
        if (!profile?.company_id) throw new Error('Your profile is not linked to a company. Contact your administrator.');

        const [allocations, plans, designations, factories, floors] = await Promise.all([
          loadAllCompanyReportRows(supabase, 'factory_allocations', profile.company_id),
          loadAllCompanyReportRows(supabase, 'factory_manpower_plans', profile.company_id),
          loadAllCompanyReportRows(supabase, 'manpower_designations', profile.company_id),
          loadAllCompanyReportRows(supabase, 'factory_capacity_master', profile.company_id),
          loadAllCompanyReportRows(supabase, 'units', profile.company_id)
        ]);
        const designationById = new Map(designations.map(item => [item.id, item]));
        const planByAllocationId = new Map(plans.map(plan => [plan.factory_allocation_id, plan]));
        const getAllocationFloorName = row => {
          const value = row.floor_name || String(row.factory_name || '').match(/\(([^:]+):/)?.[1] || '';
          return String(value).replace(/\s+\(\d+\s+lines?\)\s*$/i, '').trim();
        };
        const factoryForAllocation = row => {
          const allocationFactoryName = String(row.factory_name || '').split(/\s+\(/, 1)[0].trim().toLowerCase();
          return factories.find(factory =>
            String(factory.unit_name || '').trim().toLowerCase() === allocationFactoryName
          );
        };
        const floorForAllocation = (row, factory) => {
          const allocationFloorName = getAllocationFloorName(row).toLowerCase();
          return floors.find(floor =>
            floor.factory_capacity_master_id === factory?.id &&
            String(floor.name || '').trim().toLowerCase() === allocationFloorName
          );
        };
        const getPlanDesignationCounts = plan => {
          const counts = plan?.designation_counts || {};
          const legacyRoleFields = [
            ['tailor_grade_a_double_plus', /a\+\+/i, true],
            ['tailor_grade_a_plus', /a\+(?!\+)/i, true],
            ['tailor_grade_a', /(^|[^a-z])a([^a-z]|$)/i, true],
            ['tailor_grade_b', /(^|[^a-z])b([^a-z]|$)/i, true],
            ['tailor_grade_c', /(^|[^a-z])c([^a-z]|$)/i, true],
            ['helper_count', /helper/i, false],
            ['checker_count', /checker/i, false],
            ['pressman_count', /pressman/i, false]
          ];
          legacyRoleFields.forEach(([field, pattern, tailor]) => {
            const designation = designations.find(item => {
              if (!plan?.unit_id || item.unit_id !== plan.unit_id) return false;
              const name = item.grade_label || item.designation_name || '';
              const isTailor = item.is_tailor_grade === true || Boolean(item.grade_label) ||
                /tailor/i.test(item.designation_name || '');
              return isTailor === tailor && pattern.test(name);
            });
            if (designation && !Number(counts[designation.id] || 0) && Number(plan?.[field] || 0) > 0) {
              counts[designation.id] = Number(plan[field]);
            }
          });
          return counts;
        };
        const getRoleBreakdown = plan => {
          const counts = getPlanDesignationCounts(plan);
          const tailors = [];
          const staff = [];
          let tailorTotal = 0;
          let staffTotal = 0;
          Object.entries(counts).forEach(([designationId, rawCount]) => {
            const count = Math.max(0, Number(rawCount || 0));
            if (!count) return;
            const designation = designationById.get(designationId);
            const name = designation?.grade_label || designation?.designation_name || 'Saved role';
            const isTailor = designation &&
              (designation.is_tailor_grade === true || Boolean(designation.grade_label) ||
                /tailor/i.test(designation.designation_name || ''));
            if (isTailor) {
              tailorTotal += count;
              tailors.push(`${name}: ${count}`);
            } else {
              staffTotal += count;
              staff.push(`${name}: ${count}`);
            }
          });
          return {
            tailorBreakdown: `${tailorTotal} total${tailors.length ? ` (${tailors.join(', ')})` : ''}`,
            otherStaffBreakdown: `${staffTotal} total${staff.length ? ` (${staff.join(', ')})` : ''}`
          };
        };
        consolidatedStitchPlanRows = allocations
          .filter(row => row.status === 'allocated' && Number(row.allocation_quantity || 0) > 0)
          .map(row => {
            const plan = planByAllocationId.get(row.id);
            const factory = factoryForAllocation(row);
            const floor = floorForAllocation(row, factory);
            const roleBreakdown = getRoleBreakdown(plan);
            const designationCounts = getPlanDesignationCounts(plan);
            const lineNumbers = [...new Set(
              (String(row.factory_name || '').match(/\bLine\s+0*(\d+)\b/gi) || [])
                .map(line => Number(line.match(/\d+/)?.[0]))
                .filter(Number.isFinite)
            )];
            const numericValue = value =>
              value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
                ? null
                : Number(value);
            const quantity = Number(row.allocation_quantity || 0);
            const manpowerPlanQuantity = plan && Number(plan.planned_quantity) > 0
              ? Number(plan.planned_quantity)
              : (plan ? quantity : null);
            const costQuantity = manpowerPlanQuantity ?? quantity;
            const lineCount = lineNumbers.length || Number(row.lines_required || 0);
            const dailyOutputPerLine = Number(row.daily_output || 0);
            const totalDailyOutput = dailyOutputPerLine * lineCount;
            const planCost = numericValue(plan?.total_manufacturing_cost);
            const allocationCost = numericValue(row.total_manufacturing_cost);
            const planDailyCost = numericValue(plan?.daily_manufacturing_cost);
            const allocationDailyCost = numericValue(row.daily_manufacturing_cost);
            const calculatedDailyManpowerCost = Object.entries(designationCounts).reduce((sum, [designationId, rawCount]) => {
              const designation = designationById.get(designationId);
              if (!designation || designation.unit_id !== plan?.unit_id) return sum;
              const workingDays = Number(designation.working_days_per_month || 0);
              if (workingDays <= 0) return sum;
              return sum + Number(designation.monthly_base_salary || 0) / workingDays *
                Math.max(0, Number(rawCount || 0));
            }, 0);
            const dailyManpowerCost = calculatedDailyManpowerCost > 0
              ? calculatedDailyManpowerCost
              : (planDailyCost ?? allocationDailyCost);
            const calculatedTotalCost = dailyManpowerCost !== null && dailyManpowerCost > 0 && totalDailyOutput > 0 && costQuantity > 0
              ? dailyManpowerCost * costQuantity / totalDailyOutput
              : null;
            const totalCost = calculatedTotalCost ?? planCost ?? allocationCost;
            const storedPerPieceCost = numericValue(plan?.per_piece_manufacturing_cost) ??
              numericValue(row.per_piece_manufacturing_cost);
            const perPieceCost = totalCost > 0 && costQuantity > 0
              ? totalCost / costQuantity
              : (storedPerPieceCost > 0 ? storedPerPieceCost : null);
            return {
              ...row,
              buyer_name: row.buyer_name || '—',
              factory_unit_name: factory?.unit_name || row.factory_name || '—',
              floor_name: getAllocationFloorName(row) || '—',
              line_numbers: lineNumbers,
              assigned_lines: lineNumbers.length ? lineNumbers.map(number => `Line ${number}`).join(', ') : '—',
              manpower_plan_quantity: manpowerPlanQuantity,
              total_budget: totalCost > 0 ? totalCost : null,
              per_day_cost: dailyManpowerCost,
              daily_production_expense: dailyManpowerCost > 0 && totalDailyOutput > 0
                ? dailyManpowerCost / totalDailyOutput
                : null,
              total_daily_output: totalDailyOutput,
              per_piece_cost: perPieceCost,
              style_sam: row.booking_sam ?? row.sam ?? null,
              pcd_date: row.est_pcd_date || null,
              ex_factory_date: row.fob_date || null,
              tailor_breakdown: roleBreakdown.tailorBreakdown,
              other_staff_breakdown: roleBreakdown.otherStaffBreakdown,
              _factory_capacity_id: factory?.id || '',
              _floor_id: floor?.id || '',
              _plan_exists: Boolean(plan)
            };
          });
        consolidatedStitchLineAvailability = [];
        factories.forEach(factory => {
          const factoryFloors = floors.filter(floor =>
            floor.factory_capacity_master_id === factory.id && floor.is_active !== false
          );
          factoryFloors.forEach(floor => {
            const firstLine = Number(floor.line_start) || 1;
            const lineCount = Number(floor.lines) || 0;
            for (let lineNumber = firstLine; lineNumber < firstLine + lineCount; lineNumber++) {
              const bookings = consolidatedStitchPlanRows
                .filter(row => row._factory_capacity_id === factory.id &&
                  (row._floor_id === floor.id || (!row._floor_id &&
                    String(row.floor_name || '').trim() === String(floor.name || '').trim())) &&
                  (String(row.factory_name || '').match(/\bLine\s+0*(\d+)\b/gi) || [])
                    .some(line => Number(line.match(/\d+/)?.[0]) === lineNumber))
                .sort((left, right) => String(left.start_date || '').localeCompare(String(right.start_date || '')));
              consolidatedStitchLineAvailability.push({
                factory_name: factory.unit_name || '',
                floor_name: floor.name || '',
                line_number: lineNumber,
                bookings
              });
            }
          });
        });
        populateConsolidatedStitchPlanFilters();
        renderConsolidatedStitchPlanReport();
      } catch (error) {
        consolidatedStitchPlanRows = [];
        consolidatedStitchLineAvailability = [];
        count.textContent = '';
        tbody.innerHTML = `<tr><td colspan="19" style="padding:24px;text-align:center;color:#b91c1c;">Unable to load Consolidate Stitch Plan Report: ${escapeStitchPlanReportHtml(error.message || 'Unknown error')}</td></tr>`;
        if (availabilityBody) availabilityBody.innerHTML = `<tr><td colspan="8" style="padding:24px;text-align:center;color:#b91c1c;">Unable to load line availability: ${escapeStitchPlanReportHtml(error.message || 'Unknown error')}</td></tr>`;
      }
    }

    function formatStitchPlanReportCurrency(value) {
      if (value === null || value === undefined || value === '') return '—';
      const amount = Number(value);
      return Number.isFinite(amount)
        ? amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
        : '—';
    }

    function getFilteredLineAvailability() {
      const from = document.getElementById('stitchPlanReportFrom')?.value || '';
      const to = document.getElementById('stitchPlanReportTo')?.value || '';
      if (from && to && from > to) {
        throw new Error('Production From date must be on or before Production To date.');
      }
      const now = new Date();
      const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      const checkDate = from || to || localToday;
      const dateFrom = from || checkDate;
      const dateTo = to || checkDate;
      const filters = {
        factory: document.getElementById('stitchPlanFilterFactory')?.value || '',
        floor: document.getElementById('stitchPlanFilterFloor')?.value || '',
        line: document.getElementById('stitchPlanFilterLine')?.value || ''
      };
      return consolidatedStitchLineAvailability.map(line => {
        const overlappingBookings = line.bookings.filter(booking => {
          const bookingStart = booking.start_date || '';
          const bookingEnd = booking.end_date || '';
          return (!bookingStart || bookingStart <= dateTo) &&
            (!bookingEnd || bookingEnd >= dateFrom);
        });
        const nextBookings = line.bookings.filter(booking =>
          booking.start_date && booking.start_date > dateTo
        );
        const previousBookings = line.bookings.filter(booking =>
          booking.end_date && booking.end_date < dateFrom
        );
        const displayBookings = overlappingBookings.length
          ? overlappingBookings
          : (nextBookings.length
            ? nextBookings.slice(0, 1)
            : previousBookings.slice(-1));
        const blockingBookings = overlappingBookings
          .slice()
          .sort((left, right) => String(left.end_date || '9999-12-31').localeCompare(String(right.end_date || '9999-12-31')));
        const lastBooking = blockingBookings[blockingBookings.length - 1];
        const freeFrom = lastBooking?.end_date
          ? new Date(new Date(`${lastBooking.end_date}T00:00:00`).getTime() + 86400000).toISOString().slice(0, 10)
          : (blockingBookings.length ? 'Not set' : dateFrom);
        return {
          ...line,
          overlappingBookings,
          displayBookings,
          free: overlappingBookings.length === 0,
          freeFrom,
          availabilityLabel: overlappingBookings.length
            ? 'Booked'
            : (nextBookings.length ? `Free until ${nextBookings[0].start_date}` : 'Free')
        };
      }).filter(line =>
        (!filters.factory || line.factory_name === filters.factory) &&
        (!filters.floor || line.floor_name === filters.floor) &&
        (!filters.line || line.line_number === Number(filters.line))
      );
    }

    function renderConsolidatedStitchPlanMetrics(rows) {
      const container = document.getElementById('stitchPlanReportMetrics');
      if (!container) return;
      const bookedLineKeys = new Set(rows.flatMap(row =>
        row.line_numbers.map(number => `${row._factory_capacity_id}:${row._floor_id}:${number}`)
      ));
      const bookedStyleKeys = new Set(rows.map(row => `${row.buyer_name}\u0000${row.style_number}\u0000${row.color}`));
      const orderQuantities = new Map();
      rows.forEach(row => {
        const key = row.style_order_id || `${row.buyer_name}\u0000${row.style_number}\u0000${row.color}`;
        if (!orderQuantities.has(key)) {
          orderQuantities.set(key, Number(row.original_order_quantity || row.order_quantity || row.allocation_quantity || 0));
        }
      });
      const totalOrderQty = [...orderQuantities.values()].reduce((sum, quantity) => sum + quantity, 0);
      const totalCost = rows.reduce((sum, row) => sum + (Number(row.total_budget) || 0), 0);
      const cards = [
        ['Total Lines Booked', bookedLineKeys.size.toLocaleString(), 'Unique factory / floor lines', '#2563eb'],
        ['Styles Booked', bookedStyleKeys.size.toLocaleString(), 'Buyer, style and color combinations', '#7c3aed'],
        ['Total Style Cost', formatStitchPlanReportCurrency(totalCost), 'For filtered allocations', '#0f766e'],
        ['Total Order Qty', totalOrderQty.toLocaleString(), 'Distinct style orders', '#d97706']
      ];
      container.innerHTML = cards.map(([title, value, detail, color]) => `
        <div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid ${color};border-radius:10px;padding:16px;box-shadow:0 1px 3px rgba(15,23,42,.05);">
          <div style="font-size:12px;font-weight:600;color:#64748b;">${title}</div>
          <div style="font-size:21px;font-weight:700;color:#1e293b;margin-top:7px;">${value}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:4px;">${detail}</div>
        </div>`).join('');
    }

    function renderConsolidatedStitchPlanReport() {
      const tbody = document.getElementById('stitchPlanReportRows');
      const availabilityBody = document.getElementById('stitchPlanLineAvailabilityRows');
      const count = document.getElementById('stitchPlanReportCount');
      if (!tbody || !count) return;
      try {
        const rows = getFilteredConsolidatedStitchPlanRows();
        const availability = getFilteredLineAvailability();
        renderConsolidatedStitchPlanMetrics(rows);
        count.textContent = `${rows.length.toLocaleString()} allocation${rows.length === 1 ? '' : 's'} · ${availability.filter(line => line.free).length.toLocaleString()} lines free`;
        if (!rows.length) {
          tbody.innerHTML = '<tr><td colspan="19" style="padding:24px;text-align:center;color:#64748b;">No allocated stitching plans match the selected filters.</td></tr>';
        } else {
          tbody.innerHTML = rows.map(row => `<tr style="border-top:1px solid #e5e7eb;">
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.buyer_name || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.style_number || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.color || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.factory_unit_name || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.floor_name || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.assigned_lines)}</td>
            <td style="padding:12px;text-align:right;">${row.style_sam === null ? '—' : Number(row.style_sam).toLocaleString()}</td>
            <td style="padding:12px;text-align:right;">${Number(row.allocation_quantity || 0).toLocaleString()}</td>
            <td style="padding:12px;text-align:right;">${row.manpower_plan_quantity === null ? '—' : Number(row.manpower_plan_quantity).toLocaleString()}</td>
            <td style="padding:12px;text-align:right;">${Number(row.daily_output || 0).toLocaleString()}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.pcd_date || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.ex_factory_date || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.start_date || '—')}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.end_date || '—')}</td>
            <td style="padding:12px;text-align:right;">${formatStitchPlanReportCurrency(row.total_budget)}</td>
            <td style="padding:12px;text-align:right;">${formatStitchPlanReportCurrency(row.daily_production_expense)}</td>
            <td style="padding:12px;text-align:right;">${formatStitchPlanReportCurrency(row.per_piece_cost)}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.tailor_breakdown)}</td>
            <td style="padding:12px;">${escapeStitchPlanReportHtml(row.other_staff_breakdown)}</td>
          </tr>`).join('');
        }
        if (availabilityBody) {
          if (!availability.length) {
            availabilityBody.innerHTML = '<tr><td colspan="8" style="padding:24px;text-align:center;color:#64748b;">No factory floor lines are configured for this company.</td></tr>';
          } else {
            availabilityBody.innerHTML = availability.map(line => {
              const bookings = line.displayBookings;
              const bookingStyle = bookings.map(row => row.style_number || 'Allocated style').join(', ');
              const bookingFrom = bookings.map(row => row.start_date || 'Unknown').join(', ');
              const bookingTo = bookings.map(row => row.end_date || 'Unknown').join(', ');
              return `<tr style="border-top:1px solid #e5e7eb;">
                <td style="padding:12px;">${escapeStitchPlanReportHtml(line.factory_name)}</td>
                <td style="padding:12px;">${escapeStitchPlanReportHtml(line.floor_name)}</td>
                <td style="padding:12px;">${line.line_number}</td>
                <td style="padding:12px;font-weight:600;color:${line.free ? '#047857' : '#b91c1c'};">${escapeStitchPlanReportHtml(line.availabilityLabel)}</td>
                <td style="padding:12px;">${escapeStitchPlanReportHtml(bookingStyle || '—')}</td>
                <td style="padding:12px;">${escapeStitchPlanReportHtml(bookingFrom || '—')}</td>
                <td style="padding:12px;">${escapeStitchPlanReportHtml(bookingTo || '—')}</td>
                <td style="padding:12px;">${escapeStitchPlanReportHtml(line.freeFrom)}</td>
              </tr>`;
            }).join('');
          }
        }
      } catch (error) {
        count.textContent = '';
        const metrics = document.getElementById('stitchPlanReportMetrics');
        if (metrics) metrics.replaceChildren();
        tbody.innerHTML = `<tr><td colspan="19" style="padding:24px;text-align:center;color:#b91c1c;">${escapeStitchPlanReportHtml(error.message)}</td></tr>`;
        if (availabilityBody) availabilityBody.innerHTML = `<tr><td colspan="8" style="padding:24px;text-align:center;color:#b91c1c;">${escapeStitchPlanReportHtml(error.message)}</td></tr>`;
      }
    }

    function exportConsolidatedStitchPlanReport() {
      try {
        if (!window.XLSX) throw new Error('Excel export library is unavailable. Refresh the page and try again.');
        const rows = getFilteredConsolidatedStitchPlanRows();
        if (!rows.length) throw new Error('There are no allocated stitching plans to export for the selected dates.');
        const summaryByStyle = new Map();
        rows.forEach(row => {
          const key = `${row.style_number || ''}\u0000${row.color || ''}`;
          const summary = summaryByStyle.get(key) || {
            style: row.style_number || '',
            color: row.color || '',
            allocations: 0,
            totalLines: 0,
            allocatedQty: 0,
            manpowerPlanQty: 0,
            totalBudget: 0
          };
          summary.allocations += 1;
          summary.totalLines += Number(row.lines_required || 0);
          summary.allocatedQty += Number(row.allocation_quantity || 0);
          summary.manpowerPlanQty += Number(row.manpower_plan_quantity || 0);
          summary.totalBudget += Number(row.total_budget || 0);
          summaryByStyle.set(key, summary);
        });
        const workbook = XLSX.utils.book_new();
        const summarySheet = XLSX.utils.json_to_sheet([...summaryByStyle.values()].map(row => ({
          Style: row.style,
          Color: row.color,
          Allocations: row.allocations,
          'Total Lines': row.totalLines,
          'Total Allocated Qty': row.allocatedQty,
          'Total Manpower Plan Qty': row.manpowerPlanQty,
          'Total Budget': row.totalBudget
        })));
        const detailSheet = XLSX.utils.json_to_sheet(rows.map(row => ({
          Buyer: row.buyer_name || '',
          Style: row.style_number || '',
          Color: row.color || '',
          'Factory Unit': row.factory_unit_name || '',
          Floor: row.floor_name || '',
          Lines: row.assigned_lines,
          'Style SAM': row.style_sam,
          'Allocated Qty': Number(row.allocation_quantity || 0),
          'Manpower Plan Qty': row.manpower_plan_quantity,
          'Daily Output / Line': Number(row.daily_output || 0),
          'PCD Date': row.pcd_date || '',
          'Ex Factory': row.ex_factory_date || '',
          'Production From': row.start_date || '',
          'Production To': row.end_date || '',
          'Total Style Cost': row.total_budget,
          'Daily Production Expense': row.daily_production_expense,
          'Per Piece Cost': row.per_piece_cost,
          'Tailors (Grade-wise)': row.tailor_breakdown,
          'Other Staff': row.other_staff_breakdown
        })));
        const availabilitySheet = XLSX.utils.json_to_sheet(getFilteredLineAvailability().map(line => ({
          Factory: line.factory_name,
          Floor: line.floor_name,
          'Line No.': line.line_number,
          Availability: line.availabilityLabel,
          'Booked Style': line.displayBookings.map(row => row.style_number || 'Allocated style').join(', '),
          'Booked From': line.displayBookings.map(row => row.start_date || 'Unknown').join(', '),
          'Booked To': line.displayBookings.map(row => row.end_date || 'Unknown').join(', '),
          'Free From': line.freeFrom
        })));
        XLSX.utils.book_append_sheet(workbook, summarySheet, 'Style Summary');
        XLSX.utils.book_append_sheet(workbook, detailSheet, 'Allocation Details');
        XLSX.utils.book_append_sheet(workbook, availabilitySheet, 'Line Availability');
        XLSX.writeFile(workbook, `Consolidate_Stitch_Plan_${new Date().toISOString().slice(0, 10)}.xlsx`);
      } catch (error) {
        const count = document.getElementById('stitchPlanReportCount');
        if (count) count.textContent = error.message || 'Unable to export report.';
      }
    }

    async function loadWIPReportStyles() {
      console.log('Loading styles for WIP Report');
      try {
        const supabase = await ensureSupabaseClient();
        const { data: styles, error } = await supabase
          .from('style_orders')
          .select('style_name')
          .not('style_name', 'is', null)
          .order('style_name');
        
        if (error) {
          console.error('Error loading styles:', error);
          return;
        }
        
        const styleSelect = document.getElementById('wipReportStyle');
        if (styleSelect) {
          // Keep "All Styles" option
          styleSelect.innerHTML = '<option value="all">All Styles</option>';
          
          // Add unique styles
          const uniqueStyles = [...new Set(styles.map(s => s.style_name))];
          uniqueStyles.forEach(style => {
            const option = document.createElement('option');
            option.value = style;
            option.textContent = style;
            styleSelect.appendChild(option);
          });
        }
      } catch (error) {
        console.error('Error in loadWIPReportStyles:', error);
      }
    }

    async function loadWIPReportPlansCount() {
      console.log('Loading WIP Report plans count');
      try {
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        const count = await window.productionPlanningApi.countPlans();
        const countElement = document.getElementById('wipPlansCount');
        if (countElement) {
          countElement.textContent = count;
        }
      } catch (error) {
        console.error('Error in loadWIPReportPlansCount:', error);
      }
    }

    async function generateWIPReportExcel() {
      console.log('Generating WIP Report Excel');
      
      try {
        // Get filter values
        const startDate = document.getElementById('wipReportStartDate').value;
        const endDate = document.getElementById('wipReportEndDate').value;
        const department = document.getElementById('wipReportDepartment').value;
        const styleFilter = document.getElementById('wipReportStyle').value;
        if (!window.productionPlanningApi) {
          throw new Error('Production planning service is unavailable. Refresh the page and try again.');
        }
        const plans = await window.productionPlanningApi.listPlansForWipReport({
          startDate,
          endDate,
          style: styleFilter
        });
        
        if (!plans || plans.length === 0) {
          alert('No production plans found for the selected criteria.');
          return;
        }
        
        console.log('Loaded plans for WIP report:', plans.length);
        
        // Create workbook
        const wb = XLSX.utils.book_new();
        
        // Summary Sheet
        const summaryData = [
          ['WIP Report Summary'],
          ['Generated on', new Date().toLocaleDateString()],
          ['Total Plans', plans.length],
          [''],
          ['Plan Summary'],
          ['Plan Name', 'Style', 'Buyer', 'Order Qty', 'Start Date', 'Cut WIP Days', 'Fin WIP Days']
        ];
        
        plans.forEach(plan => {
          summaryData.push([
            plan.plan_name || '-',
            plan.style || '-',
            plan.buyer || '-',
            plan.order_quantity || '-',
            plan.start_date || '-',
            plan.cutting_wip_days || '-',
            plan.finishing_wip_days || '-'
          ]);
        });
        
        const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');
        
        // Cutting Department Sheet
        if (department === 'all' || department === 'cutting') {
          const cuttingData = [
            ['Cutting Department WIP Analysis'],
            [''],
            ['Style', 'Buyer', 'Order Qty', 'Start Date', 'WIP Days', 'WIP Quantity', 'Handover Date']
          ];
          
          plans.forEach(plan => {
            const orderQty = plan.order_quantity || 0;
            const cutWIPDays = plan.cutting_wip_days || 3;
            const dailyOutput = 315; // Based on existing calculation
            const wipQuantity = dailyOutput * cutWIPDays;
            const startDate = plan.start_date ? new Date(plan.start_date) : new Date();
            const handoverDate = new Date(startDate);
            handoverDate.setDate(startDate.getDate() + cutWIPDays);
            
            cuttingData.push([
              plan.style || '-',
              plan.buyer || '-',
              orderQty,
              plan.start_date || '-',
              cutWIPDays,
              wipQuantity,
              handoverDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
            ]);
          });
          
          const wsCutting = XLSX.utils.aoa_to_sheet(cuttingData);
          XLSX.utils.book_append_sheet(wb, wsCutting, 'Cutting');
        }
        
        // Sewing Department Sheet
        if (department === 'all' || department === 'sewing') {
          const sewingData = [
            ['Sewing Department WIP Analysis'],
            [''],
            ['Style', 'Buyer', 'Order Qty', 'Production Days', 'Sewing Period', 'Peak WIP Level']
          ];
          
          plans.forEach(plan => {
            const orderQty = plan.order_quantity || 0;
            const dailyOutput = 315;
            const productionDays = Math.ceil(orderQty / dailyOutput);
            const cutWIPDays = plan.cutting_wip_days || 3;
            const startDate = plan.start_date ? new Date(plan.start_date) : new Date();
            const sewStartDate = new Date(startDate);
            sewStartDate.setDate(startDate.getDate() + cutWIPDays);
            const sewEndDate = new Date(sewStartDate);
            sewEndDate.setDate(sewStartDate.getDate() + productionDays - 1);
            const peakWIP = Math.min(dailyOutput * 5, orderQty);
            
            sewingData.push([
              plan.style || '-',
              plan.buyer || '-',
              orderQty,
              productionDays,
              `${sewStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} - ${sewEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`,
              peakWIP
            ]);
          });
          
          const wsSewing = XLSX.utils.aoa_to_sheet(sewingData);
          XLSX.utils.book_append_sheet(wb, wsSewing, 'Sewing');
        }
        
        // Finishing Department Sheet
        if (department === 'all' || department === 'finishing') {
          const finishingData = [
            ['Finishing Department WIP Analysis'],
            [''],
            ['Style', 'Buyer', 'Order Qty', 'WIP Days', 'Finishing Period', 'Daily Throughput']
          ];
          
          plans.forEach(plan => {
            const orderQty = plan.order_quantity || 0;
            const finWIPDays = plan.finishing_wip_days || 3;
            const dailyOutput = 315;
            const productionDays = Math.ceil(orderQty / dailyOutput);
            const cutWIPDays = plan.cutting_wip_days || 3;
            const startDate = plan.start_date ? new Date(plan.start_date) : new Date();
            const sewEndDate = new Date(startDate);
            sewEndDate.setDate(startDate.getDate() + cutWIPDays + productionDays - 1);
            const finStartDate = new Date(sewEndDate);
            finStartDate.setDate(sewEndDate.getDate() + 1);
            const finEndDate = new Date(sewEndDate);
            finEndDate.setDate(sewEndDate.getDate() + finWIPDays);
            
            finishingData.push([
              plan.style || '-',
              plan.buyer || '-',
              orderQty,
              finWIPDays,
              `${finStartDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} - ${finEndDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}`,
              dailyOutput
            ]);
          });
          
          const wsFinishing = XLSX.utils.aoa_to_sheet(finishingData);
          XLSX.utils.book_append_sheet(wb, wsFinishing, 'Finishing');
        }
        
        // Day-wise detailed sheet (optional - for comprehensive analysis)
        const dayWiseData = [
          ['Day-wise WIP Analysis'],
          [''],
          ['Style', 'Day', 'Date', 'Department', 'WIP Quantity', 'Status']
        ];
        
        plans.forEach(plan => {
          const orderQty = plan.order_quantity || 0;
          const dailyOutput = 315;
          const productionDays = Math.ceil(orderQty / dailyOutput);
          const cutWIPDays = plan.cutting_wip_days || 3;
          const finWIPDays = plan.finishing_wip_days || 3;
          const startDate = plan.start_date ? new Date(plan.start_date) : new Date();
          
          const totalDays = cutWIPDays + productionDays + finWIPDays;
          
          for (let day = 1; day <= totalDays; day++) {
            const currentDate = new Date(startDate);
            currentDate.setDate(startDate.getDate() + day - 1);
            const dateStr = currentDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
            
            let department = '';
            let wipQty = '';
            let status = '';
            
            if (day <= cutWIPDays) {
              department = 'Cutting';
              wipQty = dailyOutput * day;
              status = 'Building WIP';
            } else if (day <= cutWIPDays + productionDays) {
              department = 'Sewing';
              wipQty = Math.min(dailyOutput * (day - cutWIPDays), orderQty);
              status = 'Production';
            } else {
              department = 'Finishing';
              wipQty = orderQty;
              status = 'Final Processing';
            }
            
            dayWiseData.push([
              plan.style || '-',
              day,
              dateStr,
              department,
              wipQty,
              status
            ]);
          }
        });
        
        const wsDayWise = XLSX.utils.aoa_to_sheet(dayWiseData);
        XLSX.utils.book_append_sheet(wb, wsDayWise, 'Day-wise Analysis');
        
        // Save file
        const fileName = `WIP_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
        XLSX.writeFile(wb, fileName);
        
        console.log('✅ WIP Report Excel exported successfully');
        alert('WIP Report generated successfully!');
        
        // Update preview
        updateWIPReportPreview(plans.length);
        
      } catch (error) {
        console.error('Error generating WIP report:', error);
        alert('Error generating WIP report: ' + error.message);
      }
    }

    function updateWIPReportPreview(plansCount) {
      const preview = document.getElementById('wipReportPreview');
      if (preview) {
        preview.innerHTML = `
          <div style="text-align: center;">
            <i class="fas fa-check-circle" style="font-size: 48px; margin-bottom: 16px; color: #10b981;"></i>
            <p style="margin: 0; font-size: 16px; color: #10b981; font-weight: 600;">Report Generated Successfully!</p>
            <p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">Included ${plansCount} production plans</p>
            <p style="margin: 8px 0 0 0; font-size: 14px; color: #6b7280;">Check your downloads folder for the Excel file</p>
          </div>
        `;
      }
    }

    async function deleteProductionPlan(planId) {
      console.log('Deleting production plan:', planId);
      
      if (confirm('Are you sure you want to delete this plan?')) {
        try {
          await deleteProductionPlanFromDatabase(planId);
          
          console.log('✅ Plan deleted successfully');
          loadSavedProductionPlans();
          if (typeof window.loadFactoryAllocations === 'function') {
            await window.loadFactoryAllocations();
          }
          const freshTab = document.querySelector('#factory-allocation-content [data-style-allocation-tab="fresh"]');
          if (freshTab) freshTab.click();
          if (typeof window.renderAllocationGrid === 'function') {
            window.renderAllocationGrid();
          }
          if (typeof window.updateFooterMetrics === 'function') {
            window.updateFooterMetrics();
          }
          window.showAppNotification?.('Production Plan deleted. The linked style is returned to Fresh - Unallocated.', 'success');
        } catch (error) {
          console.error('Error in deleteProductionPlan:', error);
          window.showAppNotification?.(`Production Plan could not be deleted: ${error.message}`, 'error');
        }
      }
    }

    function getProductionPlanReportHeading() {
      const form = document.getElementById('productionPlanForm');
      const status = String(form?.dataset.approvalStatus || 'draft').trim().toLowerCase();
      const version = String(
        document.getElementById('planVersion')?.value || form?.dataset.planVersion || '1.0'
      ).trim();
      const stages = {
        draft: 'Draft',
        pending: 'Pending Review',
        pending_review: 'Pending Review',
        changes_requested: 'Changes Requested',
        rejected: 'Rejected'
      };
      const planStage = status === 'approved' ? 'Approved Plan' : 'Initial Plan';
      const stage = status === 'approved' ? '' : ` | ${stages[status] || 'Draft'}`;
      return `Production Plan Report - ${planStage} (Version ${version}${stage})`;
    }

    function exportProductionPlanPDF() {
      const JsPDF = window.jspdf?.jsPDF || window.jsPDF;
      if (typeof JsPDF !== 'function') {
        window.showAppNotification?.('PDF export is unavailable because jsPDF did not load.', 'error');
        return;
      }

      const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      if (typeof doc.autoTable !== 'function') {
        window.showAppNotification?.('PDF export is unavailable because the table plugin did not load.', 'error');
        return;
      }

      const planName = document.getElementById('planName')?.value || 'Production Plan';
      const buyer = document.getElementById('planBuyer')?.value || '-';
      const style = document.getElementById('productionPlanForm')?.dataset.styleNumber
        || document.getElementById('planStyle')?.selectedOptions[0]?.dataset.styleNumber
        || document.getElementById('planStyle')?.value
        || '-';
      const orderQty = document.getElementById('planOrderQty')?.value || '-';
      const readText = id => document.getElementById(id)?.textContent?.trim() || '—';
      const formatPdfCurrency = value => {
        const text = String(value ?? '').trim();
        if (!text || text === '-' || text === '—') return '—';
        return `Rs. ${text.replace(/₹/g, '').replace(/^Rs\.?\s*/i, '').trim()}`;
      };
      const parsePdfNumber = value => {
        const parsed = Number(String(value ?? '').replace(/,/g, '').replace(/[^\d.-]/g, ''));
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const formatPdfNumber = value => Number(value || 0).toLocaleString('en-IN', {
        maximumFractionDigits: 2
      });
      const readWipRows = id => {
        const details = document.getElementById(id);
        const rows = [...(details?.children[0]?.children || [])].map(row => {
          const cells = [...row.children];
          return [cells[0]?.textContent?.trim() || '', cells[1]?.textContent?.trim() || ''];
        }).filter(row => row[0] || row[1]);
        return rows.length ? rows : [['Status', 'No data']];
      };

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const summaryWidth = (pageWidth - margin * 2 - 8) / 2;
      const rightSummaryX = margin + summaryWidth + 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text(getProductionPlanReportHeading(), pageWidth / 2, 13, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`Generated on ${new Date().toLocaleDateString()}`, pageWidth / 2, 19, { align: 'center' });

      const summaryTableOptions = {
        startY: 24,
        tableWidth: summaryWidth,
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2, lineColor: [203, 213, 225], lineWidth: 0.2 },
        headStyles: { fillColor: [31, 41, 55], textColor: [255, 255, 255], fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: summaryWidth * 0.42, fontStyle: 'bold' } }
      };
      doc.autoTable({
        ...summaryTableOptions,
        margin: { left: margin, right: pageWidth - margin - summaryWidth },
        head: [['Plan Details', 'Value']],
        body: [
          ['Plan Name', planName],
          ['Buyer', buyer],
          ['Style', style],
          ['Order Quantity', orderQty]
        ]
      });
      const planDetailsEnd = doc.lastAutoTable.finalY;
      doc.autoTable({
        ...summaryTableOptions,
        margin: { left: rightSummaryX, right: margin },
        head: [['Key Performance Indicators', 'Value']],
        body: [
          ['Production Days', readText('kpiProdDays')],
          ['Calendar Days', readText('kpiCalendarDays')],
          ['Total Cost', formatPdfCurrency(readText('kpiTotalCost'))],
          ['Average CPP', formatPdfCurrency(readText('kpiAvgCpp'))]
        ]
      });

      const wipTop = Math.max(planDetailsEnd, doc.lastAutoTable.finalY) + 7;
      const cardGap = 5;
      const cardWidth = (pageWidth - margin * 2 - cardGap * 2) / 3;
      const wipCards = [
        { title: 'Cutting Department', id: 'cuttingWIPDetails', color: [245, 158, 11] },
        { title: 'Sewing Department', id: 'sewingWIPDetails', color: [2, 132, 199] },
        { title: 'Finishing Department', id: 'finishingWIPDetails', color: [5, 150, 105] }
      ];
      let wipBottom = wipTop;
      wipCards.forEach((card, index) => {
        const left = margin + index * (cardWidth + cardGap);
        doc.autoTable({
          startY: wipTop,
          margin: { left, right: pageWidth - left - cardWidth },
          tableWidth: cardWidth,
          theme: 'grid',
          head: [[card.title, '']],
          body: readWipRows(card.id),
          styles: { font: 'helvetica', fontSize: 7.2, cellPadding: 1.7, lineColor: [203, 213, 225], lineWidth: 0.2 },
          headStyles: { fillColor: card.color, textColor: [255, 255, 255], fontStyle: 'bold' },
          columnStyles: { 0: { cellWidth: cardWidth * 0.48, fontStyle: 'bold' } }
        });
        wipBottom = Math.max(wipBottom, doc.lastAutoTable.finalY);
      });

      const tableBody = document.getElementById('planTableBody');
      const rawScheduleRows = [...(tableBody?.querySelectorAll('tr') || [])]
        .map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent.trim()))
        .filter(row => row.length === 11);
      const scheduleRows = rawScheduleRows.map(row => row.map((value, index) => {
        if (!value) return '—';
        if (index === 10) return formatPdfCurrency(value);
        return value;
      }));
      const totals = {
        cutting: rawScheduleRows.reduce((sum, row) => sum + parsePdfNumber(row[4]), 0),
        sewing: rawScheduleRows.reduce((sum, row) => sum + parsePdfNumber(row[5]), 0),
        finishing: rawScheduleRows.reduce((sum, row) => sum + parsePdfNumber(row[8]), 0)
      };
      const totalCost = formatPdfCurrency(readText('kpiTotalCost'));
      const averageCpp = formatPdfCurrency(readText('kpiAvgCpp'));
      const summaryFooter = [[
        { content: 'Total / Summary' },
        { content: `Total Cutting: ${formatPdfNumber(totals.cutting)}`, colSpan: 2 },
        { content: `Total Sewing: ${formatPdfNumber(totals.sewing)}`, colSpan: 2 },
        { content: `Total Finishing: ${formatPdfNumber(totals.finishing)}`, colSpan: 2 },
        { content: `Total Labor Cost: ${totalCost}`, colSpan: 2 },
        { content: `Average CPP: ${averageCpp}`, colSpan: 2 }
      ]];

      let scheduleTop = wipBottom + 8;
      if (scheduleTop > pageHeight - 28) {
        doc.addPage();
        scheduleTop = 16;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('Daily Production Schedule', margin, scheduleTop);
      doc.autoTable({
        startY: scheduleTop + 4,
        margin: { left: margin, right: margin, bottom: 14 },
        head: [[
          'Day #', 'Date', 'Day', 'Hrs', 'Cutting Out', 'Sewing Out',
          'Eff %', 'Color', 'Finishing Out', 'Cum. Sewn', 'CPP (Rs.)'
        ]],
        body: scheduleRows.length
          ? scheduleRows
          : [['—', '—', '—', '—', '—', '—', '—', '—', '—', '—', '—']],
        foot: summaryFooter,
        showHead: 'everyPage',
        showFoot: 'lastPage',
        theme: 'grid',
        styles: { font: 'helvetica', fontSize: 7.2, cellPadding: 1.6, overflow: 'linebreak', lineColor: [203, 213, 225], lineWidth: 0.2 },
        headStyles: { fillColor: [31, 41, 55], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
        footStyles: { fillColor: [226, 232, 240], textColor: [15, 23, 42], fontStyle: 'bold', halign: 'center' },
        alternateRowStyles: { fillColor: [245, 247, 250] },
        columnStyles: {
          0: { halign: 'center', cellWidth: 14 },
          1: { halign: 'center', cellWidth: 21 },
          2: { halign: 'center', cellWidth: 15 },
          3: { halign: 'right', cellWidth: 14 },
          4: { halign: 'right', cellWidth: 24 },
          5: { halign: 'right', cellWidth: 24 },
          6: { halign: 'right', cellWidth: 16 },
          7: { halign: 'center', cellWidth: 24 },
          8: { halign: 'right', cellWidth: 24 },
          9: { halign: 'right', cellWidth: 26 },
          10: { halign: 'right', cellWidth: 32 }
        }
      });

      doc.save(`${planName.replace(/\s+/g, '_')}_Production_Plan.pdf`);
      window.showAppNotification?.('Production Plan PDF exported.', 'success');
    }

    function exportProductionPlanExcel() {
      console.log('Exporting Production Plan to Excel');
      
      const planName = document.getElementById('planName')?.value || 'Production Plan';
      const buyer = document.getElementById('planBuyer')?.value || '-';
      const style = document.getElementById('productionPlanForm')?.dataset.styleNumber
        || document.getElementById('planStyle')?.selectedOptions[0]?.dataset.styleNumber
        || document.getElementById('planStyle')?.value
        || '-';
      const orderQty = document.getElementById('planOrderQty')?.value || '-';
      
      // Create workbook
      const wb = XLSX.utils.book_new();
      
      // Plan Details Sheet
      const planData = [
        [getProductionPlanReportHeading()],
        ['Generated on', new Date().toLocaleDateString()],
        [''],
        ['Plan Details'],
        ['Field', 'Value'],
        ['Plan Name', planName],
        ['Buyer', buyer],
        ['Style', style],
        ['Order Quantity', orderQty],
        [''],
        ['Key Performance Indicators'],
        ['Metric', 'Value'],
        ['Production Days', document.getElementById('kpiProdDays')?.textContent || '-'],
        ['Calendar Days', document.getElementById('kpiCalendarDays')?.textContent || '-'],
        ['Cutting Start', document.getElementById('kpiCutStart')?.textContent || '-'],
        ['Sewing Start', document.getElementById('kpiSewStart')?.textContent || '-'],
        ['Sewing End', document.getElementById('kpiSewEnd')?.textContent || '-'],
        ['Finishing End', document.getElementById('kpiFinEnd')?.textContent || '-'],
        ['Total Cost', document.getElementById('kpiTotalCost')?.textContent || '-'],
        ['Average CPP', document.getElementById('kpiAvgCpp')?.textContent || '-'],
        ['Steady CPP', document.getElementById('kpiSteadyCpp')?.textContent || '-'],
        ['Daily Cost', document.getElementById('kpiDailyCost')?.textContent || '-'],
        ['Target CPP', document.getElementById('kpiTargetCpp')?.textContent || '-']
      ];
      
      const ws1 = XLSX.utils.aoa_to_sheet(planData);
      XLSX.utils.book_append_sheet(wb, ws1, 'Plan Details');
      
      // Department WIP Sheet
      const wipData = [
        ['Department WIP Schedule'],
        [''],
        ['Cutting Department'],
        ['Metric', 'Value']
      ];
      
      // Extract Cutting WIP data
      const cuttingDiv = document.getElementById('cuttingWIPDetails');
      if (cuttingDiv) {
        const firstDiv = cuttingDiv.querySelector('div');
        if (firstDiv) {
          const flexDivs = firstDiv.querySelectorAll('div');
          flexDivs.forEach(div => {
            const spans = div.querySelectorAll('span');
            if (spans.length === 2) {
              wipData.push([spans[0].textContent.trim(), spans[1].textContent.trim()]);
            }
          });
        }
      }
      
      wipData.push([''], ['Sewing Department'], ['Metric', 'Value']);
      
      // Extract Sewing WIP data
      const sewingDiv = document.getElementById('sewingWIPDetails');
      if (sewingDiv) {
        const firstDiv = sewingDiv.querySelector('div');
        if (firstDiv) {
          const flexDivs = firstDiv.querySelectorAll('div');
          flexDivs.forEach(div => {
            const spans = div.querySelectorAll('span');
            if (spans.length === 2) {
              wipData.push([spans[0].textContent.trim(), spans[1].textContent.trim()]);
            }
          });
        }
      }
      
      wipData.push([''], ['Finishing Department'], ['Metric', 'Value']);
      
      // Extract Finishing WIP data
      const finishingDiv = document.getElementById('finishingWIPDetails');
      if (finishingDiv) {
        const firstDiv = finishingDiv.querySelector('div');
        if (firstDiv) {
          const flexDivs = firstDiv.querySelectorAll('div');
          flexDivs.forEach(div => {
            const spans = div.querySelectorAll('span');
            if (spans.length === 2) {
              wipData.push([spans[0].textContent.trim(), spans[1].textContent.trim()]);
            }
          });
        }
      }
      
      const wsWIP = XLSX.utils.aoa_to_sheet(wipData);
      XLSX.utils.book_append_sheet(wb, wsWIP, 'Department WIP');
      
      // Daily Schedule Sheet
      const tableBody = document.getElementById('planTableBody');
      if (tableBody) {
        const rows = tableBody.querySelectorAll('tr');
        const scheduleData = [['Day', 'Date', 'Day', 'Hrs', 'Cutting', 'Sewing', 'Eff %', 'Color', 'Finishing', 'Cum. Sewing', 'CPP ₹']];
        
        rows.forEach(row => {
          const cells = row.querySelectorAll('td');
          if (cells.length > 0) {
            const rowData = [];
            cells.forEach(cell => {
              rowData.push(cell.textContent.trim());
            });
            scheduleData.push(rowData);
          }
        });
        
        const ws2 = XLSX.utils.aoa_to_sheet(scheduleData);
        XLSX.utils.book_append_sheet(wb, ws2, 'Daily Schedule');
      }
      
      // Save file
      XLSX.writeFile(wb, `${planName.replace(/\s+/g, '_')}_Production_Plan.xlsx`);
      console.log('✅ Excel exported successfully');
    }

    async function deleteProductionPlan(planId) {
      console.log('Deleting production plan:', planId);
      
      if (confirm('Are you sure you want to delete this plan?')) {
        try {
          await deleteProductionPlanFromDatabase(planId);
          
          console.log('✅ Plan deleted successfully');
          loadSavedProductionPlans();
          if (typeof window.loadFactoryAllocations === 'function') {
            await window.loadFactoryAllocations();
          }
          const freshTab = document.querySelector('#factory-allocation-content [data-style-allocation-tab="fresh"]');
          if (freshTab) freshTab.click();
          if (typeof window.renderAllocationGrid === 'function') {
            window.renderAllocationGrid();
          }
          if (typeof window.updateFooterMetrics === 'function') {
            window.updateFooterMetrics();
          }
          window.showAppNotification?.('Production Plan deleted. The linked style is returned to Fresh - Unallocated.', 'success');
        } catch (error) {
          console.error('Error in deleteProductionPlan:', error);
          window.showAppNotification?.(`Production Plan could not be deleted: ${error.message}`, 'error');
        }
      }
    }

    function filterProductionPlanList() {
      const tableBody = document.getElementById('productionPlansTableBody');
      if (!tableBody) return;
      const searchTerm = document.getElementById('productionPlansSearch')?.value
        .trim()
        .toLocaleLowerCase() || '';
      const selectedMode = document.getElementById('productionPlansModeFilter')?.value || 'all';
      const rows = [...tableBody.querySelectorAll('tr[data-plan-id]')];
      let visibleCount = 0;
      rows.forEach(row => {
        const matchesSearch = !searchTerm || row.dataset.search.includes(searchTerm);
        const matchesMode = selectedMode === 'all' || row.dataset.planMode === selectedMode;
        row.hidden = !(matchesSearch && matchesMode);
        if (!row.hidden) visibleCount += 1;
      });
      const noResults = document.getElementById('productionPlansNoResults');
      if (noResults) noResults.hidden = visibleCount > 0;
    }

    // Show audit log details in modal
    function showAuditLogDetails(log) {
      // Parse the log if it's a string (for direct function calls)
      if (typeof log === 'string') {
        try {
          log = JSON.parse(log);
        } catch (e) {
          console.error('Error parsing log data:', e);
          return;
        }
      }

      const modal = document.getElementById('auditLogModal');
      if (!modal) {
        console.error('Audit log modal not found');
        return;
      }

      const details = document.getElementById('auditLogDetails');
      if (!details) {
        console.error('Audit log details container not found');
        return;
      }

      // Format the action badge
      const actionBadgeClass = `badge-audit-${(log.action || '').toLowerCase()}`;
      
      // Format the details
      let detailsHtml = `
        <div class="audit-log-details">
          <div class="row mb-3">
            <div class="col-md-6">
              <p><strong>Action:</strong> <span class="badge-audit ${actionBadgeClass}">${log.action || 'N/A'}</span></p>
              <p><strong>Date & Time:</strong> ${formatAuditDate(log.created_at)}</p>
              <p><strong>Role:</strong> ${log.role_name || 'N/A'}</p>
            </div>
            <div class="col-md-6">
              <p><strong>User:</strong> ${log.user_name || log.user_email || 'System'}</p>
              ${log.ip_address ? `<p><strong>IP Address:</strong> ${log.ip_address}</p>` : ''}
              ${log.user_agent ? `<p><strong>User Agent:</strong> ${log.user_agent}</p>` : ''}
            </div>
          </div>
      `;

      // Add permissions diff if this is an update
      if (log.action === 'UPDATE' && log.old_permissions && log.new_permissions) {
        try {
          const oldPerms = typeof log.old_permissions === 'string' ? JSON.parse(log.old_permissions) : log.old_permissions;
          const newPerms = typeof log.new_permissions === 'string' ? JSON.parse(log.new_permissions) : log.new_permissions;
          
          detailsHtml += `
            <div class="mt-4">
              <h6>Permission Changes:</h6>
              <div class="permission-diff">
                <pre>${generateDiff(oldPerms, newPerms)}</pre>
              </div>
            </div>
          `;
        } catch (e) {
          console.error('Error parsing permissions:', e);
          detailsHtml += `
            <div class="alert alert-warning">
              Could not parse permission changes. Showing raw data.
            </div>
            <div class="mt-3">
              <h6>Old Permissions:</h6>
              <pre class="bg-light p-2 rounded">${JSON.stringify(log.old_permissions, null, 2)}</pre>
            </div>
            <div class="mt-3">
              <h6>New Permissions:</h6>
              <pre class="bg-light p-2 rounded">${JSON.stringify(log.new_permissions, null, 2)}</pre>
            </div>
          `;
        }
      } else if (log.action === 'CREATE' && log.new_permissions) {
        // For new roles, just show the initial permissions
        try {
          const perms = typeof log.new_permissions === 'string' ? JSON.parse(log.new_permissions) : log.new_permissions;
          detailsHtml += `
            <div class="mt-3">
              <h6>Initial Permissions:</h6>
              <pre class="bg-light p-2 rounded">${JSON.stringify(perms, null, 2)}</pre>
            </div>
          `;
        } catch (e) {
          console.error('Error parsing permissions:', e);
          detailsHtml += `
            <div class="mt-3">
              <h6>Initial Permissions (Raw):</h6>
              <pre class="bg-light p-2 rounded">${log.new_permissions}</pre>
            </div>
          `;
        }
      } else if (log.action === 'DELETE' && log.old_permissions) {
        // For deleted roles, show the last known permissions
        try {
          const perms = typeof log.old_permissions === 'string' ? JSON.parse(log.old_permissions) : log.old_permissions;
          detailsHtml += `
            <div class="mt-3">
              <h6>Final Permissions:</h6>
              <pre class="bg-light p-2 rounded">${JSON.stringify(perms, null, 2)}</pre>
            </div>
          `;
        } catch (e) {
          console.error('Error parsing permissions:', e);
          detailsHtml += `
            <div class="mt-3">
              <h6>Final Permissions (Raw):</h6>
              <pre class="bg-light p-2 rounded">${log.old_permissions}</pre>
            </div>
          `;
        }
      }

      detailsHtml += '</div>'; // Close audit-log-details
      details.innerHTML = detailsHtml;
      
      // Show the modal
      const modalInstance = new bootstrap.Modal(modal);
      modalInstance.show();
    }

    // Helper function to generate diff between old and new permissions
    function generateDiff(oldObj, newObj) {
      // If either is not an object, return simple comparison
      if (typeof oldObj !== 'object' || typeof newObj !== 'object' || !oldObj || !newObj) {
        if (oldObj !== newObj) {
          return `<span class="diff-removed">${JSON.stringify(oldObj)}</span> → <span class="diff-added">${JSON.stringify(newObj)}</span>`;
        }
        return `<span class="diff-unchanged">${JSON.stringify(oldObj)}</span>`;
      }
      
      // If arrays, compare each item
      if (Array.isArray(oldObj) || Array.isArray(newObj)) {
        const oldArr = Array.isArray(oldObj) ? oldObj : [];
        const newArr = Array.isArray(newObj) ? newObj : [];
        
        // If both are empty, return empty array
        if (oldArr.length === 0 && newArr.length === 0) {
          return '[]';
        }
        
        // Find added and removed items
        const added = newArr.filter(item => !oldArr.includes(item));
        const removed = oldArr.filter(item => !newArr.includes(item));
        const unchanged = oldArr.filter(item => newArr.includes(item));
        
        // Format the output
        let result = '[';
        
        // Show removed items first (with strikethrough)
        removed.forEach((item, index) => {
          result += `\n  <span class="diff-removed">${JSON.stringify(item)}</span>,`;
        });
        
        // Then unchanged items
        unchanged.forEach((item, index) => {
          result += `\n  <span class="diff-unchanged">${JSON.stringify(item)}</span>,`;
        });
        
        // Then added items (in green)
        added.forEach((item, index) => {
          result += `\n  <span class="diff-added">${JSON.stringify(item)}</span>,`;
        });
        
        // Remove trailing comma if any items exist
        if (removed.length > 0 || unchanged.length > 0 || added.length > 0) {
          result = result.slice(0, -1);
        }
        
        result += '\n]';
        return result;
      }
      
      // For objects, compare each property
      const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
      let result = '{';
      let hasChanges = false;
      
      for (const key of allKeys) {
        const oldVal = oldObj[key];
        const newVal = newObj[key];
        
        // Skip undefined values in both
        if (oldVal === undefined && newVal === undefined) continue;
        
        // Property was added
        if (oldVal === undefined) {
          result += `\n  <span class="diff-added">"${key}": ${JSON.stringify(newVal, null, 2).replace(/\n/g, '\n  ')}</span>,`;
          hasChanges = true;
          continue;
        }
        
        // Property was removed
        if (newVal === undefined) {
          result += `\n  <span class="diff-removed">"${key}": ${JSON.stringify(oldVal, null, 2).replace(/\n/g, '\n  ')}</span>,`;
          hasChanges = true;
          continue;
        }
        
        // Property exists in both, compare values
        if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
          // For objects/arrays, show the diff
          if ((typeof oldVal === 'object' && oldVal !== null) || (typeof newVal === 'object' && newVal !== null)) {
            result += `\n  "${key}": ${generateDiff(oldVal, newVal).replace(/\n/g, '\n  ')},`;
          } else {
            // For primitives, show before/after
            result += `\n  <span>"${key}": <span class="diff-removed">${JSON.stringify(oldVal)}</span> → <span class="diff-added">${JSON.stringify(newVal)}</span></span>,`;
          }
          hasChanges = true;
        } else {
          // No changes
          result += `\n  <span class="diff-unchanged">"${key}": ${JSON.stringify(oldVal, null, 2).replace(/\n/g, '\n  ')}</span>,`;
        }
      }
      
      // Remove trailing comma if any properties exist
      if (hasChanges) {
        result = result.slice(0, -1) + '\n';
      }
      
      result += '}';
      return result;
    }
  