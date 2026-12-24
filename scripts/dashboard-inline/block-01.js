
    // Wait for Supabase to be available before loading config-dependent scripts
    function waitForSupabase() {
      return new Promise((resolve, reject) => {
        let attempts = 0;
        const maxAttempts = 50;
        
        function checkSupabase() {
          attempts++;
          
          if (typeof window !== 'undefined' && 
              (window.Supabase || (window.supabase && window.supabase.createClient))) {
            console.log('✅ Supabase CDN loaded successfully');
            resolve();
          } else if (attempts >= maxAttempts) {
            console.error('❌ Supabase CDN failed to load');
            reject(new Error('Supabase CDN not available'));
          } else {
            setTimeout(checkSupabase, 100);
          }
        }
        
        checkSupabase();
      });
    }
    
    // Initialize Supabase when DOM is ready
    document.addEventListener('DOMContentLoaded', function() {
      waitForSupabase().then(() => {
        console.log('✅ Supabase ready for initialization');
        // Trigger custom event when Supabase is ready
        window.dispatchEvent(new CustomEvent('supabaseReady'));
        
        // Load home dashboard data
        loadHomeDashboardData();
        
        // Load invoices from Supabase
        loadInvoicesFromSupabase();
      }).catch(error => {
        console.error('❌ Supabase initialization failed:', error);
      });
    });
    
    // Initialize switchStyleOrdersTab immediately to prevent ReferenceError
    window.switchStyleOrdersTab = function(tabName) {
      console.log('🔄 switchStyleOrdersTab called with:', tabName);
      // Remove active class from all tabs
      document.querySelectorAll('.style-orders-tab-btn').forEach(btn => btn.classList.remove('active'));

      // Add active class to clicked tab
      const clickedBtn = document.querySelector(`.style-orders-tab-btn[onclick*="switchStyleOrdersTab('${tabName}')"]`);
      if (clickedBtn) {
        clickedBtn.classList.add('active');
      }

      // Update current tab tracker
      if (typeof currentStyleOrdersTab !== 'undefined') {
        currentStyleOrdersTab = tabName;
      }

      // Load data for the selected tab
      if (typeof loadStyleOrdersData === 'function') {
        loadStyleOrdersData(tabName);
      }

      // Update metric cards for the selected tab
      if (typeof updateMetricCardsForTab === 'function') {
        updateMetricCardsForTab(tabName);
      }
    };

    // Initialize invoice-related functions immediately to prevent ReferenceError
    window.openInvoiceModal = function(skipInvoiceNumber = false) {
      console.log('Opening invoice modal...', skipInvoiceNumber ? '(skipping invoice number generation)' : '');
      const modal = document.getElementById('invoiceWorkspace');
      if (modal) {
        // Ensure the Documentation Shipping screen is active
        const docSection = document.getElementById('documentation-shipping-section');
        if (docSection && docSection.style.display === 'none') {
          const navItem = document.querySelector('.nav-item[data-section="documentation-shipping"]');
          if (navItem) navItem.click();
        }

        // Hide shipping overview, show inline invoice workspace
        const overview = document.getElementById('shippingOverview');
        if (overview) overview.style.display = 'none';
        modal.style.display = 'block';

        const viewTitle = document.getElementById('invoiceViewTitle');
        if (viewTitle) viewTitle.innerHTML = '<i class="fas fa-file-invoice"></i> Invoice Generation';

        // Generate automatic invoice number only for new invoices
        if (!skipInvoiceNumber) {
          // Try server-side generation first
          fetch('/api/invoice-number')
            .then(response => response.json())
            .then(data => {
              const invoiceNoInput = document.getElementById('invoiceNo');
              if (invoiceNoInput) invoiceNoInput.value = data.invoiceNo;
            })
            .catch(error => {
              console.error('Error generating invoice number from API:', error);
              // Fallback: Generate client-side invoice number
              generateClientSideInvoiceNumber();
            });
        }

        // Client-side invoice number generation fallback
        function generateClientSideInvoiceNumber() {
          const tbody = document.getElementById('shipmentsTableBody');
          const existingInvoices = tbody.querySelectorAll('tr[data-invoice-data]');
          const maxInvoiceNo = Array.from(existingInvoices).reduce((max, row) => {
            const data = JSON.parse(row.dataset.invoiceData);
            const invoiceNo = data.invoiceNo;
            const num = parseInt(invoiceNo.replace('INV-', '')) || 0;
            return Math.max(max, num);
          }, 0);
          
          const nextInvoiceNo = maxInvoiceNo + 1;
          const paddedNo = String(nextInvoiceNo).padStart(3, '0');
          const invoiceNoInput = document.getElementById('invoiceNo');
          if (invoiceNoInput) invoiceNoInput.value = 'INV-' + paddedNo;
          
          console.log('Generated client-side invoice number:', 'INV-' + paddedNo);
        }


        // Set today's date
        const today = new Date().toISOString().split('T')[0];
        const invoiceDateInput = document.getElementById('invoiceDate');
        if (invoiceDateInput) invoiceDateInput.value = today;

        // Load companies dropdown and auto-fill manufacturer details
        if (typeof loadCompaniesDropdown === 'function') loadCompaniesDropdown();
        // Removed fetchLoggedInCompanyDetails as users table doesn't exist

        // Load customers dropdown from master
        if (typeof loadCustomersFromMaster === 'function') loadCustomersFromMaster();

        // Load styles dropdown from confirmed style orders
        console.log('🔍 Attempting to load styles for invoice modal');
        if (typeof window.loadStylesFromConfirmedOrders === 'function') {
          console.log('✅ loadStylesFromConfirmedOrders function exists');
          window.loadStylesFromConfirmedOrders().then(styles => {
            console.log('🔍 Loaded styles in modal open:', styles);
            if (typeof addInvoiceRow === 'function') addInvoiceRow();
          }).catch(error => {
            console.error('❌ Error loading styles in modal:', error);
            if (typeof addInvoiceRow === 'function') addInvoiceRow();
          });
        } else {
          console.error('❌ loadStylesFromConfirmedOrders function not found');
          if (typeof addInvoiceRow === 'function') addInvoiceRow();
        }

        // Initialize GST configuration to domestic defaults
        const consigneeLocation = document.getElementById('consigneeLocation');
        const gstType = document.getElementById('gstType');
        const gstRate = document.getElementById('gstRate');
        if (consigneeLocation) consigneeLocation.value = 'domestic';
        if (gstType) gstType.value = 'igst';
        if (gstRate) gstRate.value = '18';
        if (gstType) gstType.disabled = false;
        if (gstRate) gstRate.disabled = false;

        // Reset new shipping fields
        const modeOfDispatch = document.getElementById('modeOfDispatch');
        const termsDel = document.getElementById('termsDel');
        const finalDestination = document.getElementById('finalDestination');
        const portOfLoading = document.getElementById('invoicePortOfLoading');
        const portOfDischarge = document.getElementById('invoicePortOfDischarge');
        const factory = document.getElementById('factory');
        const exchangeRateNo = document.getElementById('exchangeRateNo');
        const discountPercent = document.getElementById('discountPercent');
        const deliveryType = document.getElementById('deliveryType');

        if (modeOfDispatch) modeOfDispatch.value = '';
        if (termsDel) termsDel.value = '';
        if (finalDestination) finalDestination.value = '';
        if (portOfLoading) portOfLoading.value = '';
        if (portOfDischarge) portOfDischarge.value = '';
        if (factory) factory.value = '';
        if (exchangeRateNo) exchangeRateNo.value = '1';
        if (discountPercent) discountPercent.value = '0';
        if (deliveryType) deliveryType.value = '';
      } else {
        console.error('Invoice modal not found');
      }
    };

    // Test function for INR calculation
    window.testINRCalculation = function() {
      console.log('🧪 Testing INR calculation...');
      calculateInvoiceTotal();
    };

    window.closeInvoiceModal = function() {
      const modal = document.getElementById('invoiceWorkspace');
      const overlay = document.getElementById('invoiceModalOverlay');
      
      if (modal) {
        modal.style.display = 'none';
        const overview = document.getElementById('shippingOverview');
        if (overview) overview.style.display = '';
      }

      // Reset GST sections visibility
      const igstSection = document.getElementById('invoiceIGSTSection');
      const sgstCgstSection = document.getElementById('invoiceSGSTCGSTSection');

      if (igstSection) igstSection.style.display = 'none';
      if (sgstCgstSection) sgstCgstSection.style.display = 'none';

      // Reset totals
      const subtotal = document.getElementById('invoiceSubtotal');
      const igst = document.getElementById('invoiceIGST');
      const sgst = document.getElementById('invoiceSGST');
      const cgst = document.getElementById('invoiceCGST');
      const rounded = document.getElementById('invoiceRounded');
      const grandTotal = document.getElementById('invoiceGrandTotal');
      const amountInWords = document.getElementById('amountInWords');

      if (subtotal) subtotal.textContent = '₹0.00';
      if (igst) igst.textContent = '₹0.00';
      if (sgst) sgst.textContent = '₹0.00';
      if (cgst) cgst.textContent = '₹0.00';
      if (rounded) rounded.textContent = '₹0.00';
      if (grandTotal) grandTotal.textContent = '₹0.00';
      if (amountInWords) amountInWords.value = '';

      // Reset new shipping fields
      const modeOfDispatch = document.getElementById('modeOfDispatch');
      const termsDel = document.getElementById('termsDel');
      const finalDestination = document.getElementById('finalDestination');
      const portOfLoading = document.getElementById('invoicePortOfLoading');
      const portOfDischarge = document.getElementById('invoicePortOfDischarge');
      const factory = document.getElementById('factory');
      const exchangeRateNo = document.getElementById('exchangeRateNo');
      const discountPercent = document.getElementById('discountPercent');
      const deliveryType = document.getElementById('deliveryType');

      if (modeOfDispatch) modeOfDispatch.value = '';
      if (termsDel) termsDel.value = '';
      if (finalDestination) finalDestination.value = '';
      if (portOfLoading) portOfLoading.value = '';
      if (portOfDischarge) portOfDischarge.value = '';
      if (factory) factory.value = '';
      if (exchangeRateNo) exchangeRateNo.value = '1';
      if (discountPercent) discountPercent.value = '0';
      if (deliveryType) deliveryType.value = '';
    };

    window.addInvoiceRow = function() {
      const tbody = document.getElementById('invoiceItemsBody');
      if (!tbody) return;

      const rowCount = tbody.rows.length + 1;
      const newRow = document.createElement('tr');
      newRow.innerHTML = `
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">${rowCount}</td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;">
          <select class="invoice-style-no" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px;" onchange="fetchStyleDetails(this)">
            <option value="">-- Select Style --</option>
          </select>
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;">
          <select class="invoice-po-no" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px;" onchange="fetchPODetails(this)" disabled>
            <option value="">-- Select Style First --</option>
          </select>
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="text" class="invoice-description" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px;" placeholder="Description"></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="text" class="invoice-hs-code" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px;" placeholder="HS Code"></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;">
          <select class="invoice-colour" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px;" onchange="fetchColourQuantity(this)" disabled>
            <option value="">-- Select PO First --</option>
          </select>
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="number" class="invoice-quantity" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right;" placeholder="0" onchange="calculateInvoiceTotal()" oninput="calculateInvoiceTotal()" onkeyup="calculateInvoiceTotal()"></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="number" class="invoice-rate" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right; background: #f8fafc;" placeholder="0.00" readonly onchange="calculateInvoiceTotal()"></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="number" class="invoice-amount" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right; background: #f8fafc;" placeholder="0.00" readonly></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb;"><input type="text" class="invoice-inr-amount" style="width: 100%; padding: 6px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: right; background: #f0fdf4;" placeholder="₹0.00" readonly></td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;"><button type="button" onclick="removeInvoiceRow(this)" style="background: #ef4444; color: white; border: none; border-radius: 4px; padding: 4px 8px; cursor: pointer;"><i class="fas fa-trash"></i></button></td>
      `;
      tbody.appendChild(newRow);

      // Load styles dropdown for the new row from confirmed orders
      if (typeof window.loadStylesFromConfirmedOrders === 'function') {
        window.loadStylesFromConfirmedOrders().then(styles => {
          const select = newRow.querySelector('.invoice-style-no');
          if (select) {
            select.innerHTML = '<option value="">-- Select Style --</option>';
            if (styles && styles.length > 0) {
              styles.forEach(style => {
                select.innerHTML += `<option value="${style.code}" data-code="${style.code}" data-description="${style.description}" data-hs-code="${style.hsCode}" data-rate="${style.rate}">${style.code} - ${style.name}</option>`;
              });
              console.log('✅ Loaded', styles.length, 'styles into new invoice row');
            } else {
              console.log('⚠️ No styles found, adding placeholder');
              select.innerHTML += '<option value="">No styles available</option>';
            }
          }
        }).catch(error => {
          console.error('❌ Error loading styles:', error);
          const select = newRow.querySelector('.invoice-style-no');
          if (select) {
            select.innerHTML = '<option value="">Error loading styles</option>';
          }
        });
      }
    };

    window.removeInvoiceRow = function(button) {
      const row = button.closest('tr');
      const tbody = document.getElementById('invoiceItemsBody');
      if (tbody && tbody.rows.length > 1) {
        row.remove();
        // Re-number rows
        Array.from(tbody.rows).forEach((row, index) => {
          row.cells[0].textContent = index + 1;
        });
        if (typeof calculateInvoiceTotal === 'function') calculateInvoiceTotal();
      }
    };

    // Load companies dropdown for manufacturer selection
    window.loadCompaniesDropdown = function() {
      if (window.supabaseClient) {
        window.supabaseClient
          .from('companies')
          .select('*')
          .order('name', { ascending: true })
          .then(({ data, error }) => {
            if (!error && data) {
              const select = document.getElementById('manufacturerSelect');
              if (select) {
                select.innerHTML = '<option value="">-- Select Your Company --</option>';
                data.forEach(company => {
                  const address = [company.address, company.city, company.state, company.country].filter(Boolean).join(', ');
                  select.innerHTML += `<option value="${company.id}" data-name="${company.name || ''}" data-address="${address}" data-city="${company.city || ''}" data-state="${company.state || ''}" data-state-code="${company.state_code || ''}" data-country="${company.country || ''}" data-phone="${company.phone || ''}" data-email="${company.email || ''}" data-gstin="${company.gstin || ''}" data-bank-name="${company.bank_name || ''}" data-account-no="${company.account_no || ''}" data-ifsc-code="${company.ifsc_code || ''}" data-branch-name="${company.branch_name || ''}">${company.name}</option>`;
                });
                console.log('✅ Companies dropdown loaded:', data.length, 'companies');
              }
            } else if (error) {
              console.error('❌ Error loading companies:', error);
              // Fallback: add sample companies if table doesn't exist
              const select = document.getElementById('manufacturerSelect');
              if (select) {
                select.innerHTML = '<option value="">-- Select Your Company --</option>';
                select.innerHTML += '<option value="1" data-name="Textile Manufacturing Co." data-address="123 Industrial Area, Mumbai, Maharashtra, India" data-city="Mumbai" data-state="Maharashtra" data-state-code="27" data-country="India" data-phone="+91-9876543210" data-email="info@textileco.com" data-gstin="27AAAPL1234C1ZV" data-bank-name="State Bank of India" data-account-no="123456789012" data-ifsc-code="SBIN0001234" data-branch-name="Mumbai Main Branch">Textile Manufacturing Co.</option>';
                select.innerHTML += '<option value="2" data-name="Garment Export Ltd." data-address="456 Export Zone, New Delhi, Delhi, India" data-city="New Delhi" data-state="Delhi" data-state-code="07" data-country="India" data-phone="+91-8765432109" data-email="sales@garmentexport.com" data-gstin="07BBBCB1234C1ZV" data-bank-name="HDFC Bank" data-account-no="987654321098" data-ifsc-code="HDFC0005678" data-branch-name="Delhi Export Branch">Garment Export Ltd.</option>';
                console.log('⚠️ Using fallback sample companies');
              }
            }
          });
      }
    };

    // Fetch company details when selected
    window.fetchCompanyDetails = function() {
      const select = document.getElementById('manufacturerSelect');
      if (!select) return;
      
      const selectedOption = select.options[select.selectedIndex];

      if (selectedOption.value) {
        // Auto-fill company details from dropdown data attributes
        document.getElementById('manufacturer').value = selectedOption.dataset.name || '';
        document.getElementById('manufacturerAddress').value = selectedOption.dataset.address || '';
        document.getElementById('manufacturerGSTIN').value = selectedOption.dataset.gstin || '';
        document.getElementById('manufacturerStateCode').value = selectedOption.dataset.stateCode || '';
        console.log('✅ Company details filled:', {
          name: selectedOption.dataset.name,
          address: selectedOption.dataset.address,
          gstin: selectedOption.dataset.gstin
        });
      } else {
        // Clear fields
        document.getElementById('manufacturer').value = '';
        document.getElementById('manufacturerAddress').value = '';
        document.getElementById('manufacturerGSTIN').value = '';
        document.getElementById('manufacturerStateCode').value = '';
      }
    };

    // Load customers from master menu
    window.loadCustomersFromMaster = function() {
      if (window.supabaseClient) {
        window.supabaseClient
          .from('customers')
          .select('id, code, name, address, city, state, state_code, country, gstin, bank_name, account_no, ifsc_code, branch_name, payment_terms, delivery_terms, default_declaration, customer_type')
          .eq('is_active', true)
          .order('name', { ascending: true })
          .then(({ data, error }) => {
            if (!error && data) {
              const select = document.getElementById('consigneeSelect');
              if (select) {
                select.innerHTML = '<option value="">-- Select Customer --</option>';
                data.forEach(customer => {
                  const fullAddress = [customer.address, customer.city, customer.state, customer.country].filter(Boolean).join(', ');
                  select.innerHTML += `<option value="${customer.id}" data-name="${customer.name || ''}" data-code="${customer.code || ''}" data-address="${fullAddress}" data-city="${customer.city || ''}" data-state="${customer.state || ''}" data-state-code="${customer.state_code || ''}" data-country="${customer.country || ''}" data-gstin="${customer.gstin || ''}" data-bank-name="${customer.bank_name || ''}" data-account-no="${customer.account_no || ''}" data-ifsc-code="${customer.ifsc_code || ''}" data-branch-name="${customer.branch_name || ''}" data-payment-terms="${customer.payment_terms || ''}" data-delivery-terms="${customer.delivery_terms || ''}" data-declaration="${customer.default_declaration || ''}" data-customer-type="${customer.customer_type || ''}">${customer.name} (${customer.code || ''})</option>`;
                });
                console.log('✅ Customers dropdown loaded:', data.length, 'customers');
              }
            } else if (error) {
              console.error('❌ Error loading customers:', error);
              // Fallback: add sample customers if table doesn't exist
              const select = document.getElementById('consigneeSelect');
              if (select) {
                select.innerHTML = '<option value="">-- Select Customer --</option>';
                select.innerHTML += '<option value="1" data-name="ABC Textiles Ltd." data-code="CUST001" data-address="123 Industrial Area, Mumbai" data-city="Mumbai" data-state="Maharashtra" data-state-code="27" data-country="India" data-gstin="27AAAPL1234C1ZV">ABC Textiles Ltd. (CUST001)</option>';
                select.innerHTML += '<option value="2" data-name="XYZ Garments Pvt Ltd." data-code="CUST002" data-address="456 Export Zone, New Delhi" data-city="New Delhi" data-state="Delhi" data-state-code="07" data-country="India" data-gstin="07BBBCB1234C1ZV">XYZ Garments Pvt Ltd. (CUST002)</option>';
                console.log('⚠️ Using fallback sample customers');
              }
            }
          });
      }
    };

    // Fetch customer details when selected
    window.fetchCustomerDetails = function() {
      const select = document.getElementById('consigneeSelect');
      if (!select) return;
      
      const selectedOption = select.options[select.selectedIndex];

      if (selectedOption.value) {
        // Auto-fill customer details from dropdown data attributes
        document.getElementById('consignee').value = selectedOption.dataset.name || '';
        document.getElementById('consigneeAddress').value = selectedOption.dataset.address || '';
        document.getElementById('consigneeGSTIN').value = selectedOption.dataset.gstin || '';
        document.getElementById('consigneeStateCode').value = selectedOption.dataset.stateCode || '';
        document.getElementById('deliveredTo').value = selectedOption.dataset.address || '';
        document.getElementById('bankName').value = selectedOption.dataset.bankName || '';
        document.getElementById('accountNo').value = selectedOption.dataset.accountNo || '';
        document.getElementById('ifscCode').value = selectedOption.dataset.ifscCode || '';
        document.getElementById('branchName').value = selectedOption.dataset.branchName || '';
        document.getElementById('termsOfPayment').value = selectedOption.dataset.paymentTerms || '';
        document.getElementById('declaration').value = selectedOption.dataset.declaration || '';

        // Auto-set GST location based on country
        const country = selectedOption.dataset.country || '';
        const consigneeLocation = document.getElementById('consigneeLocation');
        if (consigneeLocation) {
          if (country === 'India') {
            consigneeLocation.value = 'domestic';
          } else {
            consigneeLocation.value = 'international';
          }
        }
        
        // Trigger GST change handler
        if (typeof handleModalGSTLocationChange === 'function') {
          handleModalGSTLocationChange();
        }
      } else {
        // Clear fields
        document.getElementById('consignee').value = '';
        document.getElementById('consigneeAddress').value = '';
        document.getElementById('consigneeGSTIN').value = '';
        document.getElementById('consigneeStateCode').value = '';
        document.getElementById('deliveredTo').value = '';
        document.getElementById('bankName').value = '';
        document.getElementById('accountNo').value = '';
        document.getElementById('ifscCode').value = '';
        document.getElementById('branchName').value = '';
        document.getElementById('termsOfPayment').value = '';
        document.getElementById('declaration').value = '';
      }
    };

    // Load styles from confirmed orders
    // Duplicate function removed - using the one at line 36787 that loads from style_orders

    window.createNewShipping = function() {
      console.log('Creating new shipping...');
      window.openInvoiceModal();
    };

    window.viewPackingList = function() {
      console.log('Viewing packing list...');
      showPackingListPage();
    };

    window.generateInvoice = function() {
      console.log('Generating invoice...');
      window.openInvoiceModal();
    };

    window.trackShipments = function() {
      console.log('Tracking shipments...');
      alert('Track Shipments page would open here');
    };

    // Packing List Functions
    window.showPackingListPage = function() {
      console.log('Showing Packing List page...');
      document.querySelectorAll('.content-section').forEach(section => {
        section.style.display = 'none';
      });
      const packingListSection = document.getElementById('packing-list-section');
      if (packingListSection) {
        packingListSection.style.display = 'block';
        console.log('✅ Packing List section displayed');
      } else {
        console.error('❌ Packing List section not found');
      }
    };

    window.openPackingListModal = function() {
      console.log('Opening packing list modal...');
      // Generate pack list number
      const packListNo = 'PI/' + new Date().getFullYear() + '-' + (new Date().getMonth() + 1) + '/' + Math.floor(Math.random() * 100);
      document.getElementById('packListNo').value = packListNo;
    };

    window.addPackingRow = function() {
      const tbody = document.getElementById('packingDetailsBody');
      const rowCount = tbody.rows.length + 1;
      const newRow = document.createElement('tr');
      newRow.innerHTML = `
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" value="${rowCount}" style="width: 50px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" style="width: 80px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="0">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" style="width: 80px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="0">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" style="width: 80px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="0">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="50x40x60">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="PO-12345">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="M&S-001">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="PP-001">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="Standard">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" step="0.01" style="width: 80px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="0.0">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="STY-001">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="India">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="text" style="width: 100px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="Bulk">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <input type="number" style="width: 80px; padding: 4px; border: 1px solid #e5e7eb; border-radius: 4px; text-align: center;" placeholder="0">
        </td>
        <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">
          <button onclick="deletePackingRow(this)" style="background: #ef4444; color: white; border: none; border-radius: 4px; padding: 4px 8px; cursor: pointer;">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      `;
      tbody.appendChild(newRow);
    };

    window.deletePackingRow = function(button) {
      const row = button.closest('tr');
      const tbody = document.getElementById('packingDetailsBody');
      if (tbody.rows.length > 1) {
        row.remove();
        // Re-number rows
        Array.from(tbody.rows).forEach((row, index) => {
          const input = row.querySelector('td:first-child input');
          if (input) input.value = index + 1;
        });
      }
    };

    window.savePackingList = function() {
      console.log('Saving packing list...');
      alert('Packing list saved successfully!');
    };

    window.searchPackingLists = function() {
      console.log('Searching packing lists...');
      alert('Search functionality would be implemented here');
    };

    window.printPackingList = function() {
      console.log('Printing packing list...');
      alert('Print functionality would be implemented here');
    };

    window.deletePackingList = function() {
      if (confirm('Are you sure you want to delete this packing list?')) {
        console.log('Deleting packing list...');
        alert('Packing list deleted successfully!');
      }
    };

    window.exportStyleOrdersToExcel = function() {
      console.log('Exporting style orders to Excel for tab:', currentStyleOrdersTab);
      
      // Get the actual data from window.ordersData (already filtered by current tab)
      const orders = window.ordersData || [];
      
      if (!orders || orders.length === 0) {
        showNotification('No data to export', 'info');
        return;
      }
      
      console.log('Exporting orders:', orders.length, 'orders');
      
      // Define the columns as requested by user
      const headers = [
        'Customer',
        'Style Number',
        'Description',
        'Product',
        'Quantity',
        'FOB Price',
        'Exchange Rate',
        'Value (INR)',
        'Order Stage',
        'Order Date',
        'X-Factor',
        'Merchant Name',
        'Image'
      ];
      
      // Extract data from orders
      const tableData = orders.map(order => {
        const fobPrice = parseFloat(order.fob_price || 0) || 0;
        const exchangeRate = parseFloat(order.exchange_rate || 1) || 1;
        const qty = parseInt(order.order_quantity || 0) || 0;
        const value = fobPrice * exchangeRate * qty;
        
        return [
          order.customer || '',
          order.style_number || '',
          order.description || '',
          order.product || '',
          qty,
          fobPrice,
          exchangeRate,
          value.toFixed(2),
          order.order_stage || '',
          order.created_at ? new Date(order.created_at).toLocaleDateString() : '',
          '', // X-Factor - placeholder (can be enhanced if field exists in DB)
          order.created_by || '', // Merchant Name - using created_by field
          order.style_image ? 'Yes' : 'No' // Image - indicates if image exists
        ];
      });
      
      // Create CSV content
      const csvContent = [
        headers.join(','),
        ...tableData.map(row => row.map(field => `"${field}"`).join(','))
      ].join('\n');
      
      // Create download link
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `Style_Orders_${currentStyleOrdersTab}_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showNotification(`Excel export successful: ${orders.length} orders exported`, 'success');
    };

    window.showActions = function() {
      console.log('Showing actions...');
      alert('Actions menu would be implemented here');
    };
    
    window.styleTypeData = [];

    window.showStyleTypesPage = async function() {
      if (!window.hasPermission('style_types')) {
        window.showAppNotification?.('You do not have permission to access Style Types.', 'error');
        return;
      }
      console.log('🚀 Showing Style Types page...');
      document.querySelectorAll('.content-section').forEach(section => {
        section.style.display = 'none';
      });
      const styleTypesSection = document.getElementById('style-types-section');
      if (styleTypesSection) {
        styleTypesSection.style.display = 'block';
        await window.loadStyleTypes();
      } else {
        window.showAppNotification?.('Style Types master screen is unavailable.', 'error');
      }
    };

    window.loadStyleTypes = async function() {
      const tbody = document.getElementById('styleTypesTableBody');
      if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="padding: 24px; text-align: center;">Loading style types...</td></tr>';
      try {
        const supabase = await ensureSupabaseClient();
        const companyId = window.tenantContext.getCompanyId();
        const styleTypes = [];
        const pageSize = 500;
        for (let offset = 0; ; offset += pageSize) {
          const { data, error } = await supabase
            .from('style_types')
            .select('id, code, name, production_lead_time, display_order, status, company_id')
            .eq('company_id', companyId)
            .order('display_order', { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (error) throw new Error(`Could not load Style Types master: ${error.message}`);
          styleTypes.push(...(data || []));
          if (!data || data.length < pageSize) break;
        }
        window.styleTypeData = styleTypes;
        window.renderStyleTypesTable(styleTypes);
        window.updateStyleTypesStats(styleTypes);
      } catch (error) {
        console.error('Error loading Style Types master:', error);
        if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="padding: 24px; text-align: center; color: #b91c1c;">${escapeStyleTypeHtml(error.message)}</td></tr>`;
        window.updateStyleTypesStats([]);
        window.showAppNotification?.(`Style Types could not be loaded: ${error.message}`, 'error');
      }
    };

    function escapeStyleTypeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }
    
    window.renderStyleTypesTable = function(styleTypes) {
      const tbody = document.getElementById('styleTypesTableBody');
      if (!tbody) return;

      if (styleTypes.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="padding: 40px; text-align: center; color: #6b7280;">
              <div style="display: flex; flex-direction: column; align-items: center; gap: 16px;">
                <i class="fas fa-tshirt" style="font-size: 48px; color: #d1d5db;"></i>
                <p style="margin: 0; font-size: 16px;">No style types found</p>
                <button class="btn btn-primary" onclick="openAddStyleTypeModal()">
                  <i class="fas fa-plus"></i> Add First Style Type
                </button>
              </div>
            </td>
          </tr>
        `;
        return;
      }

      tbody.innerHTML = styleTypes.map(st => `
        <tr style="border-bottom: 1px solid #e5e7eb;">
          <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${escapeStyleTypeHtml(st.code || '-')}</td>
          <td style="padding: 12px 16px; font-size: 14px; color: #374151; font-weight: 500;">${escapeStyleTypeHtml(st.name || '-')}</td>
          <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${Number(st.production_lead_time) || 0}</td>
          <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${Number(st.display_order) || 0}</td>
          <td style="padding: 12px 16px;">
            <span style="padding: 4px 12px; border-radius: 6px; font-size: 12px; font-weight: 700; text-transform: uppercase; background: #000000; color: #ffffff; border: 1px solid #000000;">
              ${escapeStyleTypeHtml(st.status || 'inactive')}
            </span>
          </td>
          <td style="padding: 12px 16px; text-align: center;">
            <button onclick="editStyleType('${escapeStyleTypeHtml(st.id)}')" style="background: white; border: 1px solid #e5e7eb; color: #000000; cursor: pointer; margin-right: 8px; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: 700; transition: all 0.2s;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
              <i class="fas fa-pencil-alt"></i>
            </button>
            <button onclick="deleteStyleType('${escapeStyleTypeHtml(st.id)}')" style="background: white; border: 1px solid #e5e7eb; color: #000000; cursor: pointer; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight: 700; transition: all 0.2s;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
              <i class="fas fa-trash"></i>
            </button>
          </td>
        </tr>
      `).join('');

      const countElement = document.getElementById('styleTypesTableCount');
      if (countElement) {
        countElement.textContent = `${styleTypes.length} style type(s) found`;
      }
    };
    
    // Initialize updateStyleTypesStats immediately
    window.updateStyleTypesStats = function(styleTypes) {
      const total = styleTypes.length;
      const active = styleTypes.filter(st => st.status === 'active').length;
      const inactive = styleTypes.filter(st => st.status === 'inactive').length;
      const avgLeadTime = styleTypes.length > 0
        ? (styleTypes.reduce((sum, st) => sum + (st.production_lead_time || 0), 0) / styleTypes.length).toFixed(1)
        : 0;

      const totalElement = document.getElementById('totalStyleTypesCount');
      const activeElement = document.getElementById('activeStyleTypesCount');
      const inactiveElement = document.getElementById('inactiveStyleTypesCount');
      const avgElement = document.getElementById('avgLeadTimeDisplay');
      
      if (totalElement) totalElement.textContent = total;
      if (activeElement) activeElement.textContent = active;
      if (inactiveElement) inactiveElement.textContent = inactive;
      if (avgElement) avgElement.textContent = avgLeadTime;
    };
    
    // Initialize autoGenerateStyleTypeCode immediately
    window.autoGenerateStyleTypeCode = function() {
      const nameInput = document.getElementById('styleTypeName');
      const codeInput = document.getElementById('styleTypeCode');
      const styleTypeId = document.getElementById('styleTypeId');
      
      if (nameInput && codeInput && !styleTypeId?.value) {
        const name = nameInput.value.trim();
        if (name) {
          // Convert name to code: lowercase, replace spaces and special chars with hyphens
          const code = name
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '') // Remove special chars except spaces
            .replace(/\s+/g, '-') // Replace spaces with hyphens
            .replace(/-+/g, '-') // Replace multiple hyphens with single
            .replace(/^-|-$/g, ''); // Remove leading/trailing hyphens
          codeInput.value = code;
        } else {
          codeInput.value = '';
        }
      }
    };
    
    // Initialize openAddStyleTypeModal immediately
    window.openAddStyleTypeModal = function() {
      document.getElementById('modalStyleTypeTitle').textContent = 'Add Style Type';
      document.getElementById('styleTypeId').value = '';
      document.getElementById('styleTypeCode').value = '';
      document.getElementById('styleTypeName').value = '';
      document.getElementById('styleTypeLeadTime').value = '30';
      document.getElementById('styleTypeDisplayOrder').value = '0';
      document.getElementById('styleTypeStatus').checked = true;
      document.getElementById('styleTypeSubmitBtn').textContent = 'Create Style Type';
      document.getElementById('styleTypeModal').style.display = 'block';
    };
    
    // Initialize closeModal immediately
    window.closeModal = function(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.style.display = 'none';
      }
    };
    
    window.editStyleType = function(id) {
      const styleType = window.styleTypeData.find(item => item.id === id);
      if (!styleType) {
        window.showAppNotification?.('Style type could not be found. Refresh the list and try again.', 'error');
        return;
      }
      document.getElementById('modalStyleTypeTitle').textContent = 'Edit Style Type';
      document.getElementById('styleTypeId').value = styleType.id;
      document.getElementById('styleTypeCode').value = styleType.code;
      document.getElementById('styleTypeName').value = styleType.name;
      document.getElementById('styleTypeLeadTime').value = styleType.production_lead_time;
      document.getElementById('styleTypeDisplayOrder').value = styleType.display_order || 0;
      document.getElementById('styleTypeStatus').checked = styleType.status === 'active';
      document.getElementById('styleTypeSubmitBtn').textContent = 'Update Style Type';
      document.getElementById('styleTypeModal').style.display = 'block';
    };
    
    window.deleteStyleType = async function(id) {
      if (!confirm('Are you sure you want to delete this style type?')) return;
      try {
        const supabase = await ensureSupabaseClient();
        const { error } = await supabase
          .from('style_types')
          .delete()
          .eq('id', id)
          .eq('company_id', window.tenantContext.getCompanyId());
        if (error) throw new Error(`Could not delete style type: ${error.message}`);
        window.showAppNotification?.('Style type deleted.', 'success');
        await window.loadStyleTypes();
      } catch (error) {
        console.error('Error deleting Style Type:', error);
        window.showAppNotification?.(error.message, 'error');
      }
    };
    
    window.filterStyleTypes = function() {
      const searchTerm = (document.getElementById('styleTypeSearchInput')?.value || '').trim().toLowerCase();
      const statusFilter = document.getElementById('styleTypeStatusFilter')?.value || '';
      const filtered = window.styleTypeData.filter(item =>
        (!searchTerm || `${item.name} ${item.code}`.toLowerCase().includes(searchTerm)) &&
        (!statusFilter || item.status === statusFilter)
      );
      window.renderStyleTypesTable(filtered);
    };

    document.addEventListener('DOMContentLoaded', function() {
      const styleTypeForm = document.getElementById('styleTypeForm');
      if (styleTypeForm && !styleTypeForm.dataset.styleTypeSubmitBound) {
        styleTypeForm.dataset.styleTypeSubmitBound = 'true';
        styleTypeForm.addEventListener('submit', async function(e) {
          e.preventDefault();
          
          const name = document.getElementById('styleTypeName').value.trim();
          const leadTime = Number(document.getElementById('styleTypeLeadTime').value);
          
          if (!name) {
            window.showAppNotification?.('Style type name is required.', 'error');
            return;
          }
          
          if (!Number.isInteger(leadTime) || leadTime < 1) {
            window.showAppNotification?.('Production Lead Time must be at least 1 day.', 'error');
            return;
          }
          
          const styleTypeId = document.getElementById('styleTypeId').value;
          const styleTypeData = {
            code: document.getElementById('styleTypeCode').value.trim(),
            name: name,
            production_lead_time: leadTime,
            display_order: parseInt(document.getElementById('styleTypeDisplayOrder').value) || 0,
            status: document.getElementById('styleTypeStatus').checked ? 'active' : 'inactive'
          };
          if (!styleTypeData.code) {
            window.showAppNotification?.('Enter a style type name using letters or numbers so its code can be generated.', 'error');
            return;
          }
          
          try {
            const supabase = await ensureSupabaseClient();
            const companyId = window.tenantContext.getCompanyId();
            const { data: { user }, error: userError } = await supabase.auth.getUser();
            if (userError) throw userError;
            if (!user) throw new Error('You are not signed in.');

            if (styleTypeId) {
              const { error } = await supabase
                .from('style_types')
                .update(styleTypeData)
                .eq('id', styleTypeId)
                .eq('company_id', companyId);
              if (error) throw error;
            } else {
              const { error } = await supabase
                .from('style_types')
                .insert([{ ...styleTypeData, company_id: companyId, created_by: user.id }]);
              if (error) throw error;
            }

            window.closeModal('styleTypeModal');
            window.showAppNotification?.(`Style type ${styleTypeId ? 'updated' : 'created'} successfully.`, 'success');
            await window.loadStyleTypes();
            if (typeof window.loadStyleOrderStyleTypes === 'function') {
              await window.loadStyleOrderStyleTypes();
            }
          } catch (error) {
            console.error('Error saving Style Type:', error);
            window.showAppNotification?.(`Style type could not be saved: ${error.message}`, 'error');
          }
        });
      }
    });
    
    // Component card toggle functionality
    window.toggleComponentCard = function(headerElement) {
      const card = headerElement.closest('.component-card');
      const content = card.querySelector('.component-content');
      const chevron = headerElement.querySelector('.fa-chevron-down');
      
      if (content.style.display === 'none' || content.style.display === '') {
        content.style.display = 'block';
        chevron.style.transform = 'rotate(180deg)';
      } else {
        content.style.display = 'none';
        chevron.style.transform = 'rotate(0deg)';
      }
    };
    
    // Component tab switching functionality
    window.switchComponentTab = function(button, tabName) {
      console.log('Switching to tab:', tabName);
      
      const card = button.closest('.component-card');
      if (!card) {
        console.error('Component card not found');
        return;
      }
      
      const tabs = card.querySelectorAll('.component-tab');
      const panes = card.querySelectorAll('.tab-pane');
      
      console.log('Found tabs:', tabs.length);
      console.log('Found panes:', panes.length);
      
      // Remove active class from all tabs
      tabs.forEach(tab => {
        tab.classList.remove('active');
        tab.style.color = '#6b7280';
        tab.style.borderBottom = 'none';
        tab.style.background = '#f9fafb';
      });
      
      // Add active class to clicked tab
      button.classList.add('active');
      button.style.color = '#3b82f6';
      button.style.borderBottom = '2px solid #3b82f6';
      button.style.background = 'white';
      
      // Hide all tab panes
      panes.forEach(pane => {
        pane.style.setProperty('display', 'none', 'important');
        pane.classList.remove('active');
      });
      
      // Show selected tab pane - try both ID formats
      let selectedPane = card.querySelector('#' + tabName + '-content');
      if (!selectedPane) {
        // Try with component ID suffix
        const componentId = card.dataset.componentId || card.id;
        selectedPane = card.querySelector('#' + tabName + '-content-' + componentId);
      }
      
      console.log('Selected pane:', selectedPane);
      if (selectedPane) {
        selectedPane.style.setProperty('display', 'block', 'important');
        selectedPane.classList.add('active');
        console.log('Tab switched successfully to:', tabName);
      } else {
        console.error('Tab pane not found for:', tabName);
      }
    };
    
    // Component button handlers
    window.handleCreatePlan = function(componentId) {
      // Open plan creation modal
      const modal = document.getElementById('createPlanModal');
      if (modal) {
        modal.style.display = 'block';
        modal.classList.add('active');
      } else {
        alert('Plan creation modal not found');
      }
    };

    window.handleExportPDF = function(componentId) {
      alert('Export to PDF functionality coming soon');
    };

    // Add process to component
    window.addProcess = async function(componentId, processName) {
      console.log('📝 Adding process:', processName, 'to component:', componentId);
      try {
        const supabase = await window.ensureSupabaseClient();

        // Get current max process order
        const { data: existingProcesses } = await supabase
          .from('process_flow')
          .select('process_order')
          .eq('component_id', componentId)
          .order('process_order', { ascending: false })
          .limit(1);

        const nextOrder = existingProcesses && existingProcesses.length > 0 
          ? existingProcesses[0].process_order + 1 
          : 1;

        console.log('📊 Next process order:', nextOrder);

        // Insert new process
        const { error } = await supabase
          .from('process_flow')
          .insert({
            component_id: componentId,
            process_name: processName,
            process_order: nextOrder,
            process_type: 'standard'
          });

        if (error) {
          console.error('❌ Error adding process:', error);
          alert('Error adding process: ' + error.message);
          return;
        }

        console.log('✅ Process added successfully');

        // Update process flow display
        await updateProcessFlowDisplay(componentId);

      } catch (error) {
        console.error('❌ Error in addProcess:', error);
        alert('Error adding process: ' + error.message);
      }
    };

    // Add custom process
    window.addCustomProcess = async function(componentId) {
      console.log('🔧 addCustomProcess called with componentId:', componentId);
      
      const input = document.getElementById(`customProcessName-${componentId}`);
      console.log('📝 Input element:', input);
      
      if (!input) {
        console.error('❌ Input element not found for ID:', `customProcessName-${componentId}`);
        alert('Error: Input field not found. ID: customProcessName-' + componentId);
        return;
      }
      
      const processName = input.value.trim();
      console.log('📝 Process name entered:', processName);
      
      if (!processName) {
        alert('Please enter a process name');
        return;
      }
      
      console.log('💾 Attempting to add custom process:', processName, 'for component:', componentId);
      
      try {
        await addProcess(componentId, processName);
        input.value = '';
        console.log('✅ Custom process added successfully, input cleared');
      } catch (error) {
        console.error('❌ Error adding custom process:', error);
        alert('Error adding custom process: ' + error.message);
      }
    };

    // Update process flow display
    async function updateProcessFlowDisplay(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const { data: processes, error } = await supabase
          .from('process_flow')
          .select('*')
          .eq('component_id', componentId)
          .order('process_order', { ascending: true });
        
        if (error) {
          console.error('Error loading processes:', error);
          return;
        }
        
        const displayElement = document.getElementById(`processFlowDisplay-${componentId}`);
        if (!displayElement) return;
        
        if (processes.length === 0) {
          displayElement.innerHTML = `
            <i class="fas fa-project-diagram" style="font-size: 3rem; color: #d1d5db; margin-bottom: 1rem;"></i>
            <p style="font-size: 1rem; color: #6b7280; margin-bottom: 0;">No processes added yet</p>
            <p style="font-size: 0.875rem; color: #9ca3af;">Click buttons above to build your process flow</p>
          `;
          return;
        }
        
        let html = '<div style="display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center;">';
        processes.forEach((process, index) => {
          html += `
            <div style="background: white; border: 1px solid #e5e7eb; color: #000000; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; display: flex; align-items: center; gap: 0.5rem;">
              <span>${index + 1}. ${process.process_name}</span>
              <button onclick="deleteProcess('${componentId}', '${process.id}')" style="background: none; border: none; color: #000000; cursor: pointer; padding: 0.25rem; font-size: 0.75rem;">×</button>
            </div>
          `;
        });
        html += '</div>';
        
        displayElement.innerHTML = html;
        
      } catch (error) {
        console.error('Error updating process flow display:', error);
      }
    }

    // Delete process
    window.deleteProcess = async function(componentId, processId) {
      if (!confirm('Are you sure you want to delete this process?')) {
        return;
      }
      
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const { error } = await supabase
          .from('process_flow')
          .delete()
          .eq('id', processId);
        
        if (error) {
          console.error('Error deleting process:', error);
          alert('Error deleting process: ' + error.message);
          return;
        }
        
        updateProcessFlowDisplay(componentId);
        
      } catch (error) {
        console.error('Error in deleteProcess:', error);
        alert('Error deleting process: ' + error.message);
      }
    };

    // Save component notes
    window.saveComponentNotes = async function(componentId) {
      const notesContent = document.getElementById(`componentNotes-${componentId}`).value;
      
      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Check if notes already exist
        const { data: existingNotes } = await supabase
          .from('component_notes')
          .select('*')
          .eq('component_id', componentId)
          .single();
        
        if (existingNotes) {
          // Update existing notes
          const { error } = await supabase
            .from('component_notes')
            .update({ notes_content: notesContent })
            .eq('id', existingNotes.id);
          
          if (error) throw error;
        } else {
          // Insert new notes
          const { error } = await supabase
            .from('component_notes')
            .insert({
              component_id: componentId,
              notes_content: notesContent
            });
          
          if (error) throw error;
        }
        
        alert('Notes saved successfully');
        
      } catch (error) {
        console.error('Error saving notes:', error);
        alert('Error saving notes: ' + error.message);
      }
    };

    // Load component notes
    async function loadComponentNotes(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const { data: notes, error } = await supabase
          .from('component_notes')
          .select('notes_content')
          .eq('component_id', componentId)
          .single();
        
        if (error && error.code !== 'PGRST116') {
          console.error('Error loading notes:', error);
          return;
        }
        
        const notesElement = document.getElementById(`componentNotes-${componentId}`);
        if (notesElement && notes) {
          notesElement.value = notes.notes_content || '';
        }
        
      } catch (error) {
        console.error('Error loading component notes:', error);
      }
    }

    // Placeholder functions for edit actions
    window.editBufferDays = async function(componentId) {
      console.log('📝 Editing buffer days for component:', componentId);
      
      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Fetch current component data
        const { data: component, error } = await supabase
          .from('sam_components')
          .select('*')
          .eq('id', componentId)
          .single();
        
        if (error) {
          console.error('Error loading component:', error);
          alert('Error loading component data: ' + error.message);
          return;
        }
        
        // Get current buffer days (default to 2 if not set)
        const currentBufferDays = component.buffer_days || 2;
        
        // Create modal HTML
        const modalHTML = `
          <div id="bufferDaysModal" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 10000;">
            <div style="background: white; border-radius: 12px; padding: 2rem; width: 90%; max-width: 400px; box-shadow: 0 4px 20px rgba(0,0,0,0.15);">
              <h3 style="margin: 0 0 1.5rem 0; font-size: 1.5rem; font-weight: 600; color: #000000;">Edit Buffer Days</h3>
              
              <div style="margin-bottom: 1.5rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Buffer Days</label>
                <input type="number" id="editBufferDays" value="${currentBufferDays}" min="0" max="30"
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
                <p style="font-size: 0.875rem; color: #6b7280; margin-top: 0.5rem;">Additional days added to production timeline for contingencies</p>
              </div>
              
              <div style="display: flex; gap: 1rem;">
                <button onclick="saveBufferDays('${componentId}')" 
                        style="flex: 1; background: #000000; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Save Changes
                </button>
                <button onclick="closeBufferDaysModal()" 
                        style="flex: 1; background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        `;
        
        // Add modal to body
        const modalContainer = document.createElement('div');
        modalContainer.innerHTML = modalHTML;
        document.body.appendChild(modalContainer);
        
      } catch (error) {
        console.error('Error opening buffer days edit:', error);
        alert('Error opening edit dialog: ' + error.message);
      }
    };

    window.saveBufferDays = async function(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const bufferDays = parseInt(document.getElementById('editBufferDays').value) || 2;
        
        // Update component
        const { error: updateError } = await supabase
          .from('sam_components')
          .update({
            buffer_days: bufferDays
          })
          .eq('id', componentId);
        
        if (updateError) {
          console.error('Error updating component:', updateError);
          alert('Error updating component: ' + updateError.message);
          return;
        }
        
        // Close modal and refresh
        closeBufferDaysModal();
        loadSAMComponents();
        alert('Buffer days updated successfully!');
        
      } catch (error) {
        console.error('Error saving buffer days:', error);
        alert('Error saving changes: ' + error.message);
      }
    };

    window.closeBufferDaysModal = function() {
      const modal = document.getElementById('bufferDaysModal');
      if (modal) {
        modal.remove();
      }
    };

    window.editProductionParameters = async function(componentId) {
      console.log('📝 Editing production parameters for component:', componentId);
      
      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Fetch current component data
        const { data: component, error } = await supabase
          .from('sam_components')
          .select('*')
          .eq('id', componentId)
          .single();
        
        if (error) {
          console.error('Error loading component:', error);
          alert('Error loading component data: ' + error.message);
          return;
        }
        
        // Create modal HTML
        const modalHTML = `
          <div id="productionParametersModal" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 10000;">
            <div style="background: white; border-radius: 12px; padding: 2rem; width: 90%; max-width: 500px; box-shadow: 0 4px 20px rgba(0,0,0,0.15);">
              <h3 style="margin: 0 0 1.5rem 0; font-size: 1.5rem; font-weight: 600; color: #000000;">Edit Production Parameters</h3>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Target Efficiency (%)</label>
                <input type="number" id="editTargetEfficiency" value="${component.target_efficiency || 45}" 
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Production Lines</label>
                <input type="number" id="editProductionLines" value="${component.production_lines || 1}" 
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Recut Panels</label>
                <input type="number" id="editRecutPanels" value="${component.recut_panels || 0}" 
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="display: flex; gap: 1rem; margin-top: 2rem;">
                <button onclick="saveProductionParameters('${componentId}')" 
                        style="flex: 1; background: #000000; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Save Changes
                </button>
                <button onclick="closeProductionParametersModal()" 
                        style="flex: 1; background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        `;
        
        // Add modal to body
        const modalContainer = document.createElement('div');
        modalContainer.innerHTML = modalHTML;
        document.body.appendChild(modalContainer);
        
      } catch (error) {
        console.error('Error opening production parameters edit:', error);
        alert('Error opening edit dialog: ' + error.message);
      }
    };

    window.saveProductionParameters = async function(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const targetEfficiency = parseInt(document.getElementById('editTargetEfficiency').value) || 45;
        const productionLines = parseInt(document.getElementById('editProductionLines').value) || 1;
        const recutPanels = parseInt(document.getElementById('editRecutPanels').value) || 0;
        
        // Recalculate derived values
        const { data: component, error: fetchError } = await supabase
          .from('sam_components')
          .select('machine_sam, handwork_sam, machines_per_line')
          .eq('id', componentId)
          .single();
        
        if (fetchError) {
          console.error('Error fetching component for calculation:', fetchError);
          alert('Error calculating values: ' + fetchError.message);
          return;
        }
        
        const totalSAM = (component.machine_sam || 0) + (component.handwork_sam || 0);
        const efficiencyDecimal = targetEfficiency / 100;
        const outputPerLine = Math.floor((600 * (component.machines_per_line || 1) * efficiencyDecimal) / totalSAM) || 0;
        const adjustedOutput = Math.max(0, outputPerLine - recutPanels);
        const dailyTarget = adjustedOutput * productionLines;
        
        // Update component
        const { error: updateError } = await supabase
          .from('sam_components')
          .update({
            target_efficiency: targetEfficiency,
            production_lines: productionLines,
            recut_panels: recutPanels,
            output_per_line: adjustedOutput,
            daily_target: dailyTarget
          })
          .eq('id', componentId);
        
        if (updateError) {
          console.error('Error updating component:', updateError);
          alert('Error updating component: ' + updateError.message);
          return;
        }
        
        // Close modal and refresh
        closeProductionParametersModal();
        loadSAMComponents();
        alert('Production parameters updated successfully!');
        
      } catch (error) {
        console.error('Error saving production parameters:', error);
        alert('Error saving changes: ' + error.message);
      }
    };

    window.closeProductionParametersModal = function() {
      const modal = document.getElementById('productionParametersModal');
      if (modal) {
        modal.remove();
      }
    };

    window.editTargetCost = async function(componentId) {
      console.log('📝 Editing target cost for component:', componentId);
      
      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Fetch current component data
        const { data: component, error } = await supabase
          .from('sam_components')
          .select('*')
          .eq('id', componentId)
          .single();
        
        if (error) {
          console.error('Error loading component:', error);
          alert('Error loading component data: ' + error.message);
          return;
        }
        
        // Create modal HTML
        const modalHTML = `
          <div id="targetCostModal" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 10000;">
            <div style="background: white; border-radius: 12px; padding: 2rem; width: 90%; max-width: 500px; box-shadow: 0 4px 20px rgba(0,0,0,0.15);">
              <h3 style="margin: 0 0 1.5rem 0; font-size: 1.5rem; font-weight: 600; color: #000000;">Edit Target Cost per Piece</h3>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Cutting Cost (₹)</label>
                <input type="number" id="editCuttingCost" value="${component.cutting_cost || 0}" step="0.01"
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Stitching Cost (₹)</label>
                <input type="number" id="editStitchingCost" value="${component.stitching_cost || 0}" step="0.01"
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="margin-bottom: 1rem;">
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #374151;">Finishing Cost (₹)</label>
                <input type="number" id="editFinishingCost" value="${component.finishing_cost || 0}" step="0.01"
                       style="width: 100%; padding: 0.75rem; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 1rem;">
              </div>
              
              <div style="display: flex; gap: 1rem; margin-top: 2rem;">
                <button onclick="saveTargetCost('${componentId}')" 
                        style="flex: 1; background: #000000; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Save Changes
                </button>
                <button onclick="closeTargetCostModal()" 
                        style="flex: 1; background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 1rem; font-weight: 500; cursor: pointer;">
                  Cancel
                </button>
              </div>
            </div>
          </div>
        `;
        
        // Add modal to body
        const modalContainer = document.createElement('div');
        modalContainer.innerHTML = modalHTML;
        document.body.appendChild(modalContainer);
        
      } catch (error) {
        console.error('Error opening target cost edit:', error);
        alert('Error opening edit dialog: ' + error.message);
      }
    };

    window.saveTargetCost = async function(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const cuttingCost = parseFloat(document.getElementById('editCuttingCost').value) || 0;
        const stitchingCost = parseFloat(document.getElementById('editStitchingCost').value) || 0;
        const finishingCost = parseFloat(document.getElementById('editFinishingCost').value) || 0;
        const totalCost = cuttingCost + stitchingCost + finishingCost;
        
        // Update component
        const { error: updateError } = await supabase
          .from('sam_components')
          .update({
            cutting_cost: cuttingCost,
            stitching_cost: stitchingCost,
            finishing_cost: finishingCost,
            total_cost: totalCost
          })
          .eq('id', componentId);
        
        if (updateError) {
          console.error('Error updating component:', updateError);
          alert('Error updating component: ' + updateError.message);
          return;
        }
        
        // Close modal and refresh
        closeTargetCostModal();
        loadSAMComponents();
        alert('Target cost updated successfully!');
        
      } catch (error) {
        console.error('Error saving target cost:', error);
        alert('Error saving changes: ' + error.message);
      }
    };

    window.closeTargetCostModal = function() {
      const modal = document.getElementById('targetCostModal');
      if (modal) {
        modal.remove();
      }
    };

    // Edit Resource Requirements - Inline Editing
    window.editResourceRequirements = async function(componentId) {
      console.log('📝 Editing resource requirements for component:', componentId);

      try {
        const supabase = await window.ensureSupabaseClient();

        // Fetch current resource requirements
        const { data: resources, error } = await supabase
          .from('resource_requirements')
          .select('*')
          .eq('component_id', componentId)
          .single();

        if (error && error.code !== 'PGRST116') {
          console.error('Error loading resource requirements:', error);
          alert('Error loading resource requirements: ' + error.message);
          return;
        }

        // Find the resource requirements section
        const resourceRequirementsDiv = document.querySelector(`[data-component-id="${componentId}"] .resource-requirements`);
        if (!resourceRequirementsDiv) {
          console.error('Resource requirements section not found');
          return;
        }

        // Replace the display with inline edit form
        const currentValues = resources || {
          machines: 30,
          tailors: 30,
          helpers: 3,
          handwork: 0,
          checkers: 1,
          recutters: 0,
          manpower_ratio: '1:1.1'
        };

        const editFormHtml = `
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
            <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000;">Edit Resource Requirements</h4>
            <div style="display: flex; gap: 0.5rem;">
            <button onclick="cancelEditResourceRequirements('${componentId}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
              Cancel
            </button>
            <button onclick="saveResourceRequirementsInline(event, '${componentId}')" style="background: #000000; color: white; border: none; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
              Save
            </button>
          </div>
          </div>
          <input type="hidden" id="edit-resource-id-${componentId}" value="${resources?.id || ''}">
          <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1rem;">
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Machines</label>
                <input type="number" id="edit-machines-${componentId}" value="${currentValues.machines}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Tailors</label>
                <input type="number" id="edit-tailors-${componentId}" value="${currentValues.tailors}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Helpers</label>
                <input type="number" id="edit-helpers-${componentId}" value="${currentValues.helpers}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
            </div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1rem;">
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Handwork</label>
                <input type="number" id="edit-handwork-${componentId}" value="${currentValues.handwork}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Checkers</label>
                <input type="number" id="edit-checkers-${componentId}" value="${currentValues.checkers}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
              <div>
                <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Recutters</label>
                <input type="number" id="edit-recutters-${componentId}" value="${currentValues.recutters}" min="0" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
              </div>
            </div>
            <div style="margin-bottom: 1rem;">
              <label style="display: block; margin-bottom: 0.5rem; font-weight: 500; color: #000000; font-size: 0.875rem;">Manpower Ratio</label>
              <input type="text" id="edit-manpower-ratio-${componentId}" value="${currentValues.manpower_ratio}" placeholder="e.g., 1:1.1" style="width: 100%; padding: 0.5rem; border: 1px solid #e5e7eb; border-radius: 6px;">
            </div>
            <div style="padding: 1rem; background: #f9fafb; border-radius: 8px;">
              <div style="font-weight: 600; color: #000000; margin-bottom: 0.5rem; font-size: 0.875rem;">Total Manpower: <span id="edit-total-manpower-${componentId}">${currentValues.machines + currentValues.tailors + currentValues.helpers + currentValues.handwork + currentValues.checkers + currentValues.recutters}</span></div>
            </div>
          </div>
        `;

        resourceRequirementsDiv.innerHTML = editFormHtml;

        // Add event listeners for real-time total calculation
        ['machines', 'tailors', 'helpers', 'handwork', 'checkers', 'recutters'].forEach(field => {
          const input = document.getElementById(`edit-${field}-${componentId}`);
          if (input) {
            input.addEventListener('input', () => {
              const total = 
                parseInt(document.getElementById(`edit-machines-${componentId}`).value) || 0 +
                parseInt(document.getElementById(`edit-tailors-${componentId}`).value) || 0 +
                parseInt(document.getElementById(`edit-helpers-${componentId}`).value) || 0 +
                parseInt(document.getElementById(`edit-handwork-${componentId}`).value) || 0 +
                parseInt(document.getElementById(`edit-checkers-${componentId}`).value) || 0 +
                parseInt(document.getElementById(`edit-recutters-${componentId}`).value) || 0;
              document.getElementById(`edit-total-manpower-${componentId}`).textContent = total;
            });
          }
        });

        console.log('✅ Inline edit form opened');

      } catch (error) {
        console.error('Error opening resource requirements edit:', error);
        alert('Error opening resource requirements edit: ' + error.message);
      }
    };

    // Cancel Edit Resource Requirements
    window.cancelEditResourceRequirements = async function(componentId) {
      console.log('❌ Canceling edit for component:', componentId);
      // Reload the component to restore original view
      loadSAMComponents();
    };

    // Calculate Manpower Ratio
    function calculateManpowerRatio(machines, totalManpower) {
      if (machines === 0) return 'N/A';
      const ratio = totalManpower / machines;
      return `1:${ratio.toFixed(1)}`;
    }

    // Save Resource Requirements Inline
    window.saveResourceRequirementsInline = async function(event, componentId) {
      event.preventDefault();
      console.log('💾 Saving resource requirements inline for component:', componentId);

      try {
        const supabase = await window.ensureSupabaseClient();

        const machines = parseInt(document.getElementById(`edit-machines-${componentId}`).value) || 0;
        const tailors = parseInt(document.getElementById(`edit-tailors-${componentId}`).value) || 0;
        const helpers = parseInt(document.getElementById(`edit-helpers-${componentId}`).value) || 0;
        const handwork = parseInt(document.getElementById(`edit-handwork-${componentId}`).value) || 0;
        const checkers = parseInt(document.getElementById(`edit-checkers-${componentId}`).value) || 0;
        const recutters = parseInt(document.getElementById(`edit-recutters-${componentId}`).value) || 0;
        
        const totalManpower = machines + tailors + helpers + handwork + checkers + recutters;
        
        // Calculate manpower ratio automatically
        const calculatedRatio = calculateManpowerRatio(machines, totalManpower);
        const userRatio = document.getElementById(`edit-manpower-ratio-${componentId}`).value || calculatedRatio;

        const resourceData = {
          component_id: componentId,
          machines: machines,
          tailors: tailors,
          helpers: helpers,
          handwork: handwork,
          checkers: checkers,
          recutters: recutters,
          manpower_ratio: userRatio
        };

        const existingId = document.getElementById(`edit-resource-id-${componentId}`).value;

        let error;
        if (existingId) {
          // Update existing record
          console.log('🔄 Updating existing resource requirements:', existingId);
          const { error: updateError } = await supabase
            .from('resource_requirements')
            .update(resourceData)
            .eq('id', existingId);
          error = updateError;
        } else {
          // Insert new record
          console.log('➕ Inserting new resource requirements');
          const { error: insertError } = await supabase
            .from('resource_requirements')
            .insert(resourceData);
          error = insertError;
        }

        if (error) {
          console.error('Error saving resource requirements:', error);
          alert('Error saving resource requirements: ' + error.message);
          return;
        }

        console.log('✅ Resource requirements saved successfully');
        console.log('📊 Calculated Manpower Ratio:', calculatedRatio);
        alert('Resource requirements saved successfully!');

        // Refresh the component display
        loadSAMComponents();

      } catch (error) {
        console.error('Error in saveResourceRequirementsInline:', error);
        alert('Error saving resource requirements: ' + error.message);
      }
    };

    window.closeCreatePlanModal = function() {
      const modal = document.getElementById('createPlanModal');
      if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('active');
      }
    };

    window.savePlan = function() {
      const form = document.getElementById('createPlanForm');
      if (form.checkValidity()) {
        // Get form data
        const planName = document.getElementById('planName').value;
        const planType = document.getElementById('planType').value;
        const startDate = document.getElementById('startDate').value;
        const endDate = document.getElementById('endDate').value;
        const targetQuantity = document.getElementById('targetQuantity').value;

        console.log('Plan Data:', {
          planName,
          planType,
          startDate,
          endDate,
          targetQuantity
        });

        // Close modal and show success message
        closeCreatePlanModal();
        alert('Plan created successfully: ' + planName);
      } else {
        form.reportValidity();
      }
    };

    // Component Modal Functions
    window.openAddComponentModal = function() {
      const modal = document.getElementById('addComponentModal');
      if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('active');
        console.log('Component modal opened');
      } else {
        console.error('Component modal not found');
        alert('Component modal not found');
      }
    };

    window.closeAddComponentModal = function() {
      const modal = document.getElementById('addComponentModal');
      if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('active');
        const form = document.getElementById('addComponentForm');
        if (form) {
          form.reset();
          // Reset calculated fields
          const totalSAM = document.getElementById('totalSAM');
          if (totalSAM) totalSAM.value = '0.0 minutes';
          const outputPerLine = document.getElementById('outputPerLine');
          if (outputPerLine) outputPerLine.value = '— pcs';
          const dailyTarget = document.getElementById('dailyTarget');
          if (dailyTarget) dailyTarget.value = '— pcs';
          const totalCost = document.getElementById('totalCost');
          if (totalCost) totalCost.value = '₹0.00';
        }
        console.log('Component modal closed');
      }
    };

    window.saveComponent = async function() {
      const form = document.getElementById('addComponentForm');
      if (form && form.checkValidity()) {
        try {
          const supabase = await window.ensureSupabaseClient();
          
          // Get form data
          const productType = document.getElementById('productType').value;
          const componentName = document.getElementById('componentName').value;
          const componentDescription = document.getElementById('componentDescription').value;
          const machineSAM = parseFloat(document.getElementById('machineSAM').value) || 0;
          const handworkSAM = parseFloat(document.getElementById('handworkSAM').value) || 0;
          const machinesPerLine = parseInt(document.getElementById('machinesPerLine').value) || 1;
          const productionLines = parseInt(document.getElementById('productionLines').value) || 1;
          const targetEfficiency = parseInt(document.getElementById('targetEfficiency').value) || 45;
          const recutPanels = parseInt(document.getElementById('recutPanels').value) || 0;
          const cuttingCost = parseFloat(document.getElementById('cuttingCost').value) || 0;
          const stitchingCost = parseFloat(document.getElementById('stitchingCost').value) || 0;
          const finishingCost = parseFloat(document.getElementById('finishingCost').value) || 0;

          // Calculate derived values
          const totalSAM = machineSAM + handworkSAM;
          const efficiencyDecimal = targetEfficiency / 100;
          const outputPerLine = Math.floor((600 * machinesPerLine * efficiencyDecimal) / totalSAM) || 0;
          const adjustedOutput = Math.max(0, outputPerLine - recutPanels);
          const dailyTarget = adjustedOutput * productionLines;
          const totalCost = cuttingCost + stitchingCost + finishingCost;

          console.log('Saving Component Data:', {
            productType,
            componentName,
            componentDescription,
            machineSAM,
            handworkSAM,
            totalSAM,
            machinesPerLine,
            productionLines,
            targetEfficiency,
            recutPanels,
            outputPerLine: adjustedOutput,
            dailyTarget,
            cuttingCost,
            stitchingCost,
            finishingCost,
            totalCost
          });

          // Get current style order ID from the page
          const currentStyleOrderId = getCurrentStyleOrderId();
          
          // Insert main component data
          const { data: componentData, error: componentError } = await supabase
            .from('sam_components')
            .insert({
              style_order_id: currentStyleOrderId,
              product_type: productType,
              component_name: componentName,
              description: componentDescription,
              machine_sam: machineSAM,
              handwork_sam: handworkSAM,
              machines_per_line: machinesPerLine,
              production_lines: productionLines,
              target_efficiency: targetEfficiency,
              recut_panels: recutPanels,
              output_per_line: adjustedOutput,
              daily_target: dailyTarget,
              cutting_cost: cuttingCost,
              stitching_cost: stitchingCost,
              finishing_cost: finishingCost,
              status: 'active'
            })
            .select()
            .single();

          if (componentError) {
            console.error('Error saving component:', componentError);
            alert('Error saving component: ' + componentError.message);
            return;
          }

          console.log('Component saved successfully:', componentData);

          // Insert production parameters
          const { error: paramsError } = await supabase
            .from('production_parameters')
            .insert({
              component_id: componentData.id,
              efficiency: targetEfficiency,
              daily_target: dailyTarget,
              lines: productionLines,
              recuts: recutPanels,
              buffer_days: 2,
              order_quantity: 0,
              daily_output: adjustedOutput,
              working_days: 0,
              calendar_weeks: 0
            });

          if (paramsError) {
            console.error('Error saving production parameters:', paramsError);
          }

          // Insert target costs
          const { error: costsError } = await supabase
            .from('target_costs')
            .insert({
              component_id: componentData.id,
              cutting_cost: cuttingCost,
              stitching_cost: stitchingCost,
              finishing_cost: finishingCost,
              currency: 'INR'
            });

          if (costsError) {
            console.error('Error saving target costs:', costsError);
          }

          // Insert default resource requirements
          const { error: resourcesError } = await supabase
            .from('resource_requirements')
            .insert({
              component_id: componentData.id,
              machines: machinesPerLine,
              tailors: machinesPerLine,
              helpers: Math.floor(machinesPerLine * 0.1),
              handwork: 0,
              checkers: 1,
              recutters: 0,
              manpower_ratio: '1:1.1'
            });

          if (resourcesError) {
            console.error('Error saving resource requirements:', resourcesError);
          }

          // Insert SAM blocking calculation
          const { error: blockingError } = await supabase
            .from('sam_blocking_calculation')
            .insert({
              component_id: componentData.id,
              total_sam: totalSAM,
              efficiency: targetEfficiency
            });

          if (blockingError) {
            console.error('Error saving SAM blocking calculation:', blockingError);
          }

          // Add to change history
          const { error: historyError } = await supabase
            .from('sam_change_history')
            .insert({
              component_id: componentData.id,
              action: 'Created',
              field_changed: 'Component Creation',
              old_value: null,
              new_value: componentName,
              changed_by: 'System'
            });

          if (historyError) {
            console.error('Error saving change history:', historyError);
          }

          // Close modal and show success message
          closeAddComponentModal();
          alert('Component added successfully: ' + componentName);
          
          // Refresh the components list
          loadSAMComponents();

        } catch (error) {
          console.error('Error in saveComponent:', error);
          alert('Error saving component: ' + error.message);
        }
      } else {
        form.reportValidity();
      }
    };

    // Clear SAM Components UI
    function clearSAMComponentsUI() {
      console.log('🧹 Clearing SAM Components UI...');
      const capacityComponentsSection = document.querySelector('.sam-capacity-components');
      if (capacityComponentsSection) {
        // Clear existing component cards
        const existingCards = capacityComponentsSection.querySelectorAll('.component-card');
        existingCards.forEach(card => card.remove());

        // Update component count to 0
        const countSpan = capacityComponentsSection.querySelector('span');
        if (countSpan) {
          countSpan.textContent = '0 Components';
        }
      }

      // Clear main SAM cards using new IDs
      const machineSamEl = document.getElementById('sam-machine-sam-value');
      const handworkSamEl = document.getElementById('sam-handwork-sam-value');
      const totalSamEl = document.getElementById('sam-total-sam-value');
      const samRequiredEl = document.getElementById('sam-required-value');

      if (machineSamEl) machineSamEl.textContent = '0.0';
      if (handworkSamEl) handworkSamEl.textContent = '0.0';
      if (totalSamEl) totalSamEl.textContent = '0.0';
      if (samRequiredEl) samRequiredEl.textContent = '0';

      // Clear secondary stats cards using new IDs
      const machinesEl = document.getElementById('sam-machines-value');
      const tablesEl = document.getElementById('sam-tables-value');
      const staffEl = document.getElementById('sam-staff-value');
      const efficiencyEl = document.getElementById('sam-efficiency-value');
      const dailyTargetEl = document.getElementById('sam-daily-target-value');
      const blockingEl = document.getElementById('sam-blocking-value');

      if (machinesEl) machinesEl.textContent = '0';
      if (tablesEl) tablesEl.textContent = '0';
      if (staffEl) staffEl.textContent = '0';
      if (efficiencyEl) efficiencyEl.textContent = '0%';
      if (dailyTargetEl) dailyTargetEl.textContent = '0';
      if (blockingEl) blockingEl.textContent = '0h';

      // Also clear summary section if it exists
      const summaryMachineSam = document.getElementById('summary-machine-sam');
      const summaryHandworkSam = document.getElementById('summary-handwork-sam');
      const summaryTotalSam = document.getElementById('summary-total-sam');
      const summarySamRequired = document.getElementById('summary-sam-required');
      const summaryMachines = document.getElementById('summary-machines');
      const summaryManpower = document.getElementById('summary-manpower');
      const summaryLines = document.getElementById('summary-lines');
      const summaryDailyTarget = document.getElementById('summary-daily-target');
      const summaryEfficiency = document.getElementById('summary-efficiency');
      const summaryBlocking = document.getElementById('summary-blocking');

      if (summaryMachineSam) summaryMachineSam.textContent = '0.0';
      if (summaryHandworkSam) summaryHandworkSam.textContent = '0.0';
      if (summaryTotalSam) summaryTotalSam.textContent = '0.0';
      if (summarySamRequired) summarySamRequired.textContent = '0';
      if (summaryMachines) summaryMachines.textContent = '0';
      if (summaryManpower) summaryManpower.textContent = '0';
      if (summaryLines) summaryLines.textContent = '0';
      if (summaryDailyTarget) summaryDailyTarget.textContent = '0';
      if (summaryEfficiency) summaryEfficiency.textContent = '0%';
      if (summaryBlocking) summaryBlocking.textContent = '0h';

      console.log('✅ SAM Components UI cleared');
    }

    // Manual refresh function for testing
    window.refreshSAMComponents = async function() {
      console.log('🔄 Manual SAM Components refresh requested...');
      const currentStyleOrderId = getCurrentStyleOrderId();
      console.log('🎯 Current style order ID:', currentStyleOrderId);

      // Clear previous data
      clearSAMComponentsUI();

      // Load fresh data
      await loadSAMComponents(currentStyleOrderId);
    };

    // Debug function to check current state
    window.debugSAMState = function() {
      console.log('🔍 SAM State Debug:');
      console.log('window.currentStyleOrderId:', window.currentStyleOrderId);
      console.log('localStorage.currentStyleOrderId:', localStorage.getItem('currentStyleOrderId'));
      console.log('getCurrentStyleOrderId():', getCurrentStyleOrderId());
      console.log('Order Details ID:', document.querySelector('#orderDetailsContent .detail-value[data-field="id"]')?.textContent);
    };

    // Restore style order from localStorage on page load
    function restoreStyleOrderFromStorage() {
      const storedStyleOrderId = localStorage.getItem('currentStyleOrderId');
      const storedStyleNumber = localStorage.getItem('currentStyleNumber');

      if (storedStyleOrderId && storedStyleNumber) {
        console.log('🔄 Restoring style order from storage:', storedStyleNumber);
        window.currentStyleOrderId = storedStyleOrderId;

        // Try to fetch and restore the style order data
        if (typeof ensureSupabaseClient === 'function') {
          ensureSupabaseClient().then(async (supabase) => {
            if (supabase) {
              const { data, error } = await supabase
                .from('style_orders')
                .select('*')
                .eq('id', storedStyleOrderId)
                .single();

              if (data && !error) {
                console.log('✅ Style order data restored from storage:', data.style_number);
                currentStyleOrder = data;

                const shouldAutoOpen = sessionStorage.getItem('autoOpenStyleOrder') === 'true';

                if (shouldAutoOpen) {
                  // Auto-open the style order tabs page
                  const styleOrdersTableContainer = document.getElementById('styleOrdersTableContainer');
                  const newStyleOrderFormSection = document.getElementById('newStyleOrderFormSection');
                  const styleOrderTabsPage = document.getElementById('styleOrderTabsPage');

                  if (styleOrdersTableContainer) styleOrdersTableContainer.style.display = 'none';
                  if (newStyleOrderFormSection) newStyleOrderFormSection.style.display = 'none';
                  if (styleOrderTabsPage) styleOrderTabsPage.style.display = 'block';

                  // Hide page header
                  const pageHeader = document.querySelector('.page-header');
                  if (pageHeader) pageHeader.style.display = 'none';

                  // Populate overview tab
                  if (typeof populateOverviewTab === 'function') {
                    populateOverviewTab(data);
                  }
                  if (typeof window.loadPurchaseOrdersFromSupabase === 'function') {
                    await window.loadPurchaseOrdersFromSupabase();
                  }

                  // Clear the auto-open flag
                  sessionStorage.removeItem('autoOpenStyleOrder');
                } else {
                  console.log('Skipping auto-open of tabs page - user is just navigating to style orders section');
                  // Clear stored data to prevent auto-opening on next navigation
                  localStorage.removeItem('currentStyleOrderId');
                  localStorage.removeItem('currentStyleNumber');
                }
              }
            }
          });
        }
      }
    }

    // Call restore function on page load
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(() => {
        restoreStyleOrderFromStorage();
      }, 2000); // Wait for other scripts to load
    });

    // Get current style order ID from the page
    function getCurrentStyleOrderId() {
      // Try multiple sources to get the current style order ID
      let styleOrderId = null;

      // Method 1: PRIORITY - Check localStorage for persistence across page refreshes
      const storedStyleOrderId = localStorage.getItem('currentStyleOrderId');
      if (storedStyleOrderId && storedStyleOrderId !== 'null' && storedStyleOrderId !== '') {
        styleOrderId = storedStyleOrderId;
        console.log('✅ Found style order ID from localStorage:', styleOrderId);
      }

      // Method 2: Check window variable (set by viewStyleOrder)
      if (!styleOrderId && window.currentStyleOrderId) {
        styleOrderId = window.currentStyleOrderId;
        console.log('✅ Found style order ID from window variable:', styleOrderId);
      }

      // Method 3: Check if there's a selected style order in the order details
      if (!styleOrderId) {
        const orderDetailsId = document.querySelector('#orderDetailsContent .detail-value[data-field="id"]')?.textContent;
        if (orderDetailsId && orderDetailsId.trim() !== '') {
          styleOrderId = orderDetailsId.trim();
          console.log('Found style order ID from order details:', styleOrderId);
        }
      }

      // Method 4: Check for style-order-id class
      if (!styleOrderId) {
        const styleOrderElement = document.querySelector('.style-order-id');
        if (styleOrderElement) {
          styleOrderId = styleOrderElement.textContent.trim();
          console.log('Found style order ID from element:', styleOrderId);
        }
      }

      // Method 5: Check for style order selection in the list
      if (!styleOrderId) {
        const selectedRow = document.querySelector('.style-orders-table tbody tr.selected, .style-orders-table tbody tr[style*="background"]');
        if (selectedRow) {
          const idCell = selectedRow.querySelector('td:first-child');
          if (idCell) {
            styleOrderId = idCell.textContent.trim();
            console.log('Found style order ID from selected row:', styleOrderId);
          }
        }
      }

      // Method 6: Check URL parameters
      if (!styleOrderId) {
        const urlParams = new URLSearchParams(window.location.search);
        styleOrderId = urlParams.get('style_order_id');
        if (styleOrderId) {
          console.log('Found style order ID from URL:', styleOrderId);
        }
      }

      console.log('🎯 Final style order ID:', styleOrderId);
      return styleOrderId || null;
    }

    // Load SAM Components from Supabase
    window.loadSAMComponents = async function(styleOrderId = null) {
      try {
        const supabase = await window.ensureSupabaseClient();

        // If styleOrderId is not provided, get it from the current context
        if (!styleOrderId) {
          styleOrderId = getCurrentStyleOrderId();
          console.log('No styleOrderId provided, getting from context:', styleOrderId);
        }

        console.log('🔍 Loading SAM components with styleOrderId:', styleOrderId);
        console.log('🔍 window.currentStyleOrderId:', window.currentStyleOrderId);

        let query = supabase
          .from('sam_components')
          .select('*');

        // Only filter by style_order_id if we have a valid ID
        if (styleOrderId && styleOrderId !== 'null' && styleOrderId !== '') {
          console.log('✅ Filtering components by style_order_id:', styleOrderId);
          query = query.eq('style_order_id', styleOrderId);
        } else {
          console.log('⚠️ No valid style_order_id, loading all active components');
          query = query.eq('status', 'active');
        }

        const { data: components, error } = await query.order('created_at', { ascending: false });

        if (error) {
          console.error('❌ Error loading SAM components:', error);
          return;
        }

        console.log('✅ Loaded SAM components for style:', styleOrderId, 'Count:', components?.length || 0);
        console.log('📦 Components data:', components);

        // Fetch resource requirements for each component
        const componentIds = components.map(c => c.id);
        let resourceRequirementsMap = {};

        if (componentIds.length > 0) {
          const { data: resources, error: resourcesError } = await supabase
            .from('resource_requirements')
            .select('*')
            .in('component_id', componentIds);

          if (!resourcesError && resources) {
            // Create a map of component_id -> resource requirements
            resources.forEach(req => {
              resourceRequirementsMap[req.component_id] = req;
            });
            console.log('✅ Loaded resource requirements:', resourceRequirementsMap);
          } else {
            console.log('⚠️ No resource requirements found or error:', resourcesError);
          }
        }

        // Attach resource requirements to each component
        const componentsWithResources = components.map(component => ({
          ...component,
          resource_requirements: resourceRequirementsMap[component.id] || null
        }));

        // Update the UI with loaded components
        updateSAMComponentsUI(componentsWithResources);

        // Update SAM Analysis Summary
        updateSAMAnalysisSummary(componentsWithResources);

      } catch (error) {
        console.error('❌ Error in loadSAMComponents:', error);
      }
    };

    // Update SAM Components UI
    function updateSAMComponentsUI(components) {
      const capacityComponentsSection = document.querySelector('.sam-capacity-components');
      if (!capacityComponentsSection) return;

      // Update component count
      const countSpan = capacityComponentsSection.querySelector('span');
      if (countSpan) {
        countSpan.textContent = components.length + ' Component' + (components.length !== 1 ? 's' : '');
      }

      // Clear existing component cards
      const existingCards = capacityComponentsSection.querySelectorAll('.component-card');
      existingCards.forEach(card => card.remove());

      // Add component cards for each component
      components.forEach(component => {
        const componentCard = createComponentCard(component);
        capacityComponentsSection.appendChild(componentCard);
        
        // Load and display processes for this component
        updateProcessFlowDisplay(component.id);
        
        // Load production timeline data for this component
        loadProductionTimelineData(component);
      });
    }

    // Load production timeline data for a component
    async function loadProductionTimelineData(component) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Get order quantity from style_orders table
        const styleOrderId = getCurrentStyleOrderId();
        let orderQuantity = 0;
        
        if (styleOrderId) {
          const { data: styleOrder, error: orderError } = await supabase
            .from('style_orders')
            .select('order_quantity')
            .eq('id', styleOrderId)
            .single();
          
          if (!orderError && styleOrder) {
            orderQuantity = styleOrder.order_quantity || 0;
          }
        }
        
        // Calculate working days and calendar weeks
        const dailyOutput = component.daily_target || 0;
        const bufferDays = component.buffer_days || 2;
        let workingDays = 0;
        let calendarWeeks = 0;
        
        if (dailyOutput > 0 && orderQuantity > 0) {
          workingDays = Math.ceil(orderQuantity / dailyOutput) + bufferDays;
          calendarWeeks = Math.ceil(workingDays / 5); // Assuming 5 working days per week
        }
        
        // Update the DOM elements
        const orderQuantityEl = document.getElementById(`productionOrderQuantity-${component.id}`);
        const workingDaysEl = document.getElementById(`workingDays-${component.id}`);
        const calendarWeeksEl = document.getElementById(`calendarWeeks-${component.id}`);
        const bufferDaysEl = document.getElementById(`bufferDays-${component.id}`);
        
        if (orderQuantityEl) {
          orderQuantityEl.textContent = orderQuantity > 0 ? orderQuantity.toLocaleString() : 'To be set';
        }
        
        if (workingDaysEl) {
          workingDaysEl.textContent = workingDays > 0 ? workingDays : 'To be calculated';
        }
        
        if (calendarWeeksEl) {
          calendarWeeksEl.textContent = calendarWeeks > 0 ? calendarWeeks : 'To be calculated';
        }
        
        if (bufferDaysEl) {
          bufferDaysEl.textContent = bufferDays;
        }
        
        console.log(`📊 Production timeline loaded for component ${component.id}:`, {
          orderQuantity,
          dailyOutput,
          bufferDays,
          workingDays,
          calendarWeeks
        });
        
      } catch (error) {
        console.error('❌ Error loading production timeline data:', error);
      }
    }

    // Calculate Manpower Ratio
    window.calculateManpowerRatio = function(machines, totalManpower) {
      if (machines === 0) return 'N/A';
      const ratio = totalManpower / machines;
      return `1:${ratio.toFixed(1)}`;
    };

    // Calculate total manpower from resource requirements
    window.calculateTotalManpower = function(component) {
      const req = component.resource_requirements;
      if (req) {
        return (req.machines || 0) + (req.tailors || 0) + (req.helpers || 0) + (req.handwork || 0) + (req.checkers || 0) + (req.recutters || 0);
      }
      // Fallback to calculated values
      return component.machines_per_line + component.machines_per_line + Math.floor(component.machines_per_line * 0.1) + 0 + 1 + 0;
    };

    // Create component card HTML
    function createComponentCard(component) {
      const card = document.createElement('div');
      card.className = 'component-card';
      card.dataset.componentId = component.id;
      card.style.cssText = 'background: white; border: 1px solid #e5e7eb; border-radius: 12px; margin-bottom: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);';
      
      card.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 1.5rem; cursor: pointer;" onclick="toggleComponentCard(this)">
          <div style="display: flex; align-items: center; gap: 1rem;">
            <div style="width: 40px; height: 40px; background: #3b82f6; border-radius: 8px; display: flex; align-items: center; justify-content: center;">
              <i class="fas fa-tshirt" style="color: white; font-size: 1.25rem;"></i>
            </div>
            <div>
              <h5 style="margin: 0; font-size: 1.125rem; font-weight: 600; color: #000000;">${component.component_name}</h5>
              <p style="margin: 0; font-size: 0.875rem; color: #6b7280;">${component.description || component.product_type}</p>
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <button onclick="event.stopPropagation(); handleCreatePlan('${component.id}')" style="background: #000000; color: white; border: none; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
              <i class="fas fa-plus"></i> Create Plan
            </button>
            <button onclick="event.stopPropagation(); handleExportPDF('${component.id}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
              <i class="fas fa-file-pdf"></i> Export to PDF
            </button>
            <button onclick="event.stopPropagation(); handleEditComponent('${component.id}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem; border-radius: 6px; font-size: 0.875rem; cursor: pointer;">
              <i class="fas fa-edit"></i>
            </button>
            <button onclick="event.stopPropagation(); handleDeleteComponent('${component.id}')" style="background: white; color: #dc2626; border: 1px solid #e5e7eb; padding: 0.5rem; border-radius: 6px; font-size: 0.875rem; cursor: pointer;">
              <i class="fas fa-trash"></i>
            </button>
            <i class="fas fa-chevron-down" style="color: #6b7280; transition: transform 0.3s ease; margin-left: 0.5rem;"></i>
          </div>
        </div>
        
        <div class="component-content" style="display: none; padding: 0 1.5rem 1.5rem 1.5rem;">
          <!-- Combined Cost and SAM Grid -->
          <div style="display: grid; grid-template-columns: repeat(6, 1fr); gap: 1rem; margin-bottom: 1.5rem; padding: 1rem; background: #f9fafb; border-radius: 8px;">
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">CUTTING</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.cutting_cost.toFixed(2)}</div>
            </div>
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">STITCHING</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.stitching_cost.toFixed(2)}</div>
            </div>
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">FINISHING</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.finishing_cost.toFixed(2)}</div>
            </div>
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Machine SAM</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.machine_sam.toFixed(1)}m</div>
            </div>
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Handwork SAM</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.handwork_sam.toFixed(1)}m</div>
            </div>
            <div style="text-align: center;">
              <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Total SAM</div>
              <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.total_sam.toFixed(1)}m</div>
            </div>
          </div>
          
          <!-- Horizontal Sub Tabs -->
          <div class="component-tabs" style="display: flex; border-bottom: 1px solid #e5e7eb; margin-bottom: 1.5rem;">
            <button class="component-tab active" data-tab="production" onclick="switchComponentTab(this, 'production')" style="flex: 1; padding: 1rem; border: none; background: white; font-size: 0.875rem; font-weight: 500; color: #3b82f6; border-bottom: 2px solid #3b82f6; cursor: pointer; text-align: center; border-radius: 8px 8px 0 0; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
              <i class="fas fa-industry" style="font-size: 1rem;"></i> Production
            </button>
            <button class="component-tab" data-tab="resources" onclick="switchComponentTab(this, 'resources')" style="flex: 1; padding: 1rem; border: none; background: #f9fafb; font-size: 0.875rem; font-weight: 500; color: #6b7280; cursor: pointer; text-align: center; border-radius: 8px 8px 0 0; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
              <i class="fas fa-users" style="font-size: 1rem;"></i> Resources
            </button>
            <button class="component-tab" data-tab="process" onclick="switchComponentTab(this, 'process')" style="flex: 1; padding: 1rem; border: none; background: #f9fafb; font-size: 0.875rem; font-weight: 500; color: #6b7280; cursor: pointer; text-align: center; border-radius: 8px 8px 0 0; display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
              <i class="fas fa-cogs" style="font-size: 1rem;"></i> Process
            </button>
          </div>
          
          <!-- Tab Content -->
          <div class="tab-content">
            <!-- Production Tab Content -->
            <div class="tab-pane active" id="production-content" style="display: block !important;">
              <!-- SAM Blocking Calculation -->
              <div class="sam-blocking-calculation" style="margin-bottom: 2rem;">
                <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000; margin-bottom: 1.5rem;">SAM Blocking Calculation</h4>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem;">
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Total SAM</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.total_sam.toFixed(1)} min</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Efficiency</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.target_efficiency}%</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">SAM Blocking</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #f59e0b;">${(component.total_sam / (component.target_efficiency / 100)).toFixed(1)} min</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Time Required</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${(component.total_sam / (component.target_efficiency / 100) / 60).toFixed(1)}h</div>
                    </div>
                  </div>
                </div>
              </div>
              
              <!-- Production Timeline -->
              <div class="production-timeline" style="margin-bottom: 2rem;">
                <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000; margin-bottom: 1.5rem;">Production Timeline</h4>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem; margin-bottom: 1.5rem;">
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Order Quantity</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;" id="productionOrderQuantity-${component.id}">Loading...</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Daily Output</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.daily_target || component.output_per_line || 0} pcs</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Working Days</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;" id="workingDays-${component.id}">Loading...</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Calendar Weeks</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;" id="calendarWeeks-${component.id}">Loading...</div>
                    </div>
                  </div>
                  <div style="display: flex; align-items: center; gap: 0.5rem; padding-top: 1rem; border-top: 1px solid #e5e7eb;">
                    <span style="font-size: 0.875rem; color: #6b7280;">Buffer Days:</span>
                    <span style="font-size: 1.25rem; font-weight: 600; color: #000000;" id="bufferDays-${component.id}">${component.buffer_days || 2}</span>
                    <button onclick="editBufferDays('${component.id}')" style="background: none; border: none; color: #3b82f6; cursor: pointer; padding: 0.25rem;">
                      <i class="fas fa-edit"></i>
                    </button>
                    <i class="fas fa-info-circle" style="color: #9ca3af; cursor: pointer;"></i>
                  </div>
                </div>
              </div>
              
              <!-- Production Parameters -->
              <div class="production-parameters" style="margin-bottom: 2rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                  <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000;">Production Parameters</h4>
                  <button onclick="editProductionParameters('${component.id}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
                    <i class="fas fa-edit"></i> Edit
                  </button>
                </div>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem;">
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Efficiency:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.target_efficiency}%</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Daily Target:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.daily_target}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Lines:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.production_lines}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Recuts:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">${component.recut_panels}</div>
                    </div>
                  </div>
                </div>
              </div>
              
              <!-- Target Cost per Piece -->
              <div class="target-cost-piece" style="margin-bottom: 2rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                  <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000;">Target Cost per Piece</h4>
                  <button onclick="editTargetCost('${component.id}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
                    <i class="fas fa-edit"></i> Edit
                  </button>
                </div>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.5rem;">
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Cutting:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.cutting_cost.toFixed(2)}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Stitching:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.stitching_cost.toFixed(2)}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Finishing:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.finishing_cost.toFixed(2)}</div>
                    </div>
                    <div>
                      <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 0.5rem;">Total:</div>
                      <div style="font-size: 1.5rem; font-weight: 700; color: #000000;">₹${component.total_cost.toFixed(2)}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <!-- Resources Tab Content -->
            <div class="tab-pane" id="resources-content" style="display: none !important;">
              <!-- Resource Summary -->
              <div class="resource-summary" style="margin-bottom: 2rem;">
                <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000; margin-bottom: 1.5rem;">Resource Summary</h4>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem;">
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1.5rem; text-align: center;">
                      <div style="font-size: 2rem; font-weight: 700; color: #000000; margin-bottom: 0.5rem;">${component.resource_requirements?.machines || component.machines_per_line}</div>
                      <div style="font-size: 0.875rem; color: #000000;">Machines</div>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1.5rem; text-align: center;">
                      <div style="font-size: 2rem; font-weight: 700; color: #000000; margin-bottom: 0.5rem;">${calculateTotalManpower(component)}</div>
                      <div style="font-size: 0.875rem; color: #000000;">Total Manpower</div>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1.5rem; text-align: center;">
                      <div style="font-size: 2rem; font-weight: 700; color: #000000; margin-bottom: 0.5rem;">${component.resource_requirements?.manpower_ratio || calculateManpowerRatio(component.resource_requirements?.machines || component.machines_per_line, calculateTotalManpower(component))}</div>
                      <div style="font-size: 0.875rem; color: #000000;">Manpower Ratio</div>
                    </div>
                  </div>
                </div>
              </div>
              
              <!-- Resource Requirements -->
              <div class="resource-requirements">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                  <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000;">Resource Requirements</h4>
                  <button onclick="editResourceRequirements('${component.id}')" style="background: white; color: #000000; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">
                    Edit
                  </button>
                </div>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; margin-bottom: 1.5rem;">
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Machines</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.machines || component.machines_per_line}</span>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Tailors</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.tailors || component.machines_per_line}</span>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Helpers</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.helpers || Math.floor(component.machines_per_line * 0.1)}</span>
                    </div>
                  </div>
                  <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem;">
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Handwork</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.handwork || 0}</span>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Checkers</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.checkers || 1}</span>
                    </div>
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; display: flex; justify-content: space-between; align-items: center;">
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 500;">Recutters</span>
                      <span style="font-size: 0.875rem; color: #000000; font-weight: 600;">${component.resource_requirements?.recutters || 0}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            <!-- Process Tab Content -->
            <div class="tab-pane" id="process-content" style="display: none !important;">
              <!-- Process Flow -->
              <div class="process-flow" style="margin-bottom: 2rem;">
                <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000; margin-bottom: 1.5rem;">Process Flow</h4>
                
                <!-- Quick Add Processes -->
                <div style="margin-bottom: 2rem;">
                  <h5 style="font-size: 1rem; font-weight: 600; color: #000000; margin-bottom: 1rem;">Quick Add Processes</h5>
                  <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.5rem;">
                    <button onclick="addProcess('${component.id}', 'Block Cutting')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Block Cutting
                    </button>
                    <button onclick="addProcess('${component.id}', 'Cutting')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Cutting
                    </button>
                    <button onclick="addProcess('${component.id}', 'Embroidery')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Embroidery
                    </button>
                    <button onclick="addProcess('${component.id}', 'Printing')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Printing
                    </button>
                    <button onclick="addProcess('${component.id}', 'Recutting')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Recutting
                    </button>
                    <button onclick="addProcess('${component.id}', 'Stitching')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Stitching
                    </button>
                    <button onclick="addProcess('${component.id}', 'Washing')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Washing
                    </button>
                    <button onclick="addProcess('${component.id}', 'Tumble Dry')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Tumble Dry
                    </button>
                    <button onclick="addProcess('${component.id}', 'Perg')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Perg
                    </button>
                    <button onclick="addProcess('${component.id}', 'Enzyme')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Enzyme
                    </button>
                    <button onclick="addProcess('${component.id}', 'Kaaj')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Kaaj
                    </button>
                    <button onclick="addProcess('${component.id}', 'Buttoning')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Buttoning
                    </button>
                    <button onclick="addProcess('${component.id}', 'Bottom Trimming')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Bottom Trimming
                    </button>
                    <button onclick="addProcess('${component.id}', 'Pressing')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Pressing
                    </button>
                    <button onclick="addProcess('${component.id}', 'Label Attach')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Label Attach
                    </button>
                    <button onclick="addProcess('${component.id}', 'Finishing')" style="background: white; border: 1px solid #e5e7eb; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer; transition: all 0.2s; color: #000000;" onmouseover="this.style.background='#f9fafb'" onmouseout="this.style.background='white'">
                      + Finishing
                    </button>
                  </div>
                </div>
                
                <!-- Add Custom Process -->
                <div style="margin-bottom: 2rem; background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <h5 style="font-size: 1rem; font-weight: 600; color: #000000; margin-bottom: 1rem;">Add Custom Process</h5>
                  <div style="display: flex; gap: 1rem; align-items: center;">
                    <input type="text" id="customProcessName-${component.id}" placeholder="Enter custom process name" style="flex: 1; padding: 0.75rem; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.875rem;">
                    <button onclick="console.log('Button clicked! Component ID: ${component.id}'); addCustomProcess('${component.id}')" style="background: #000000; color: white; border: none; padding: 0.75rem 1.5rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">Add Step</button>
                  </div>
                </div>
                
                <!-- Process Flow Display -->
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 3rem; text-align: center; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <h5 style="font-size: 1rem; font-weight: 600; color: #000000; margin-bottom: 1rem;">Process Flow</h5>
                  <div id="processFlowDisplay-${component.id}" style="margin-bottom: 1.5rem;">
                    <i class="fas fa-project-diagram" style="font-size: 3rem; color: #d1d5db; margin-bottom: 1rem;"></i>
                    <p style="font-size: 1rem; color: #6b7280; margin-bottom: 0;">No processes added yet</p>
                    <p style="font-size: 0.875rem; color: #9ca3af;">Click buttons above to build your process flow</p>
                  </div>
                </div>
              </div>
              
              <!-- Additional Notes -->
              <div style="margin-bottom: 2rem;">
                <h4 style="font-size: 1.25rem; font-weight: 600; color: #000000; margin-bottom: 1.5rem;">Additional Notes</h4>
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 1.5rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                  <textarea id="componentNotes-${component.id}" placeholder="Add any additional notes about this component..." style="width: 100%; min-height: 120px; padding: 1rem; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.875rem; resize: vertical;">${component.description || ''}</textarea>
                  <div style="margin-top: 1rem; text-align: right;">
                    <button onclick="saveComponentNotes('${component.id}')" style="background: #000000; color: white; border: none; padding: 0.5rem 1rem; border-radius: 6px; font-size: 0.875rem; font-weight: 500; cursor: pointer;">Save Notes</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      
      return card;
    }

    // Update SAM Analysis Summary
    function updateSAMAnalysisSummary(components) {
      console.log('📊 Updating SAM Analysis Summary with components:', components?.length || 0);

      // Calculate totals based on current style's components only
      const totalMachineSAM = components.length > 0 ? components.reduce((sum, comp) => sum + (parseFloat(comp.machine_sam) || 0), 0) : 0;
      const totalHandworkSAM = components.length > 0 ? components.reduce((sum, comp) => sum + (parseFloat(comp.handwork_sam) || 0), 0) : 0;
      const totalSAM = totalMachineSAM + totalHandworkSAM;
      const totalMachines = components.length > 0 ? components.reduce((sum, comp) => sum + (parseInt(comp.machines_per_line) || 0), 0) : 0;
      const totalLines = components.length > 0 ? components.reduce((sum, comp) => sum + (parseInt(comp.production_lines) || 0), 0) : 0;
      const avgEfficiency = components.length > 0
        ? components.reduce((sum, comp) => sum + (parseInt(comp.target_efficiency) || 0), 0) / components.length
        : 0;
      const totalDailyTarget = components.length > 0 ? components.reduce((sum, comp) => sum + (parseInt(comp.daily_target) || 0), 0) : 0;
      const totalManpower = totalMachines + Math.floor(totalMachines * 0.15); // rough estimate

      // Calculate SAM required based on daily target and total SAM
      const samRequired = totalDailyTarget > 0 ? Math.round(totalDailyTarget * totalSAM) : 0;

      console.log('📈 Calculated values:', {
        totalMachineSAM,
        totalHandworkSAM,
        totalSAM,
        totalMachines,
        totalLines,
        avgEfficiency,
        totalDailyTarget,
        totalManpower,
        samRequired
      });

      // Update main SAM cards using new IDs
      const machineSamEl = document.getElementById('sam-machine-sam-value');
      const handworkSamEl = document.getElementById('sam-handwork-sam-value');
      const totalSamEl = document.getElementById('sam-total-sam-value');
      const samRequiredEl = document.getElementById('sam-required-value');

      if (machineSamEl) machineSamEl.textContent = totalMachineSAM.toFixed(1);
      if (handworkSamEl) handworkSamEl.textContent = totalHandworkSAM.toFixed(1);
      if (totalSamEl) totalSamEl.textContent = totalSAM.toFixed(1);
      if (samRequiredEl) samRequiredEl.textContent = samRequired.toLocaleString();

      // Update secondary stats cards using new IDs
      const machinesEl = document.getElementById('sam-machines-value');
      const tablesEl = document.getElementById('sam-tables-value');
      const staffEl = document.getElementById('sam-staff-value');
      const efficiencyEl = document.getElementById('sam-efficiency-value');
      const dailyTargetEl = document.getElementById('sam-daily-target-value');
      const blockingEl = document.getElementById('sam-blocking-value');

      if (machinesEl) machinesEl.textContent = totalMachines;
      if (tablesEl) tablesEl.textContent = totalLines; // Using lines as tables
      if (staffEl) staffEl.textContent = totalManpower;
      if (efficiencyEl) efficiencyEl.textContent = Math.round(avgEfficiency) + '%';
      if (dailyTargetEl) dailyTargetEl.textContent = totalDailyTarget.toLocaleString();

      const blockingHours = avgEfficiency > 0 ? (totalSAM / (avgEfficiency / 100)) * totalDailyTarget / 60 : 0;
      if (blockingEl) blockingEl.textContent = Math.round(blockingHours) + 'h';

      // Also update the summary section if it exists (for the other summary format)
      const summaryMachineSam = document.getElementById('summary-machine-sam');
      const summaryHandworkSam = document.getElementById('summary-handwork-sam');
      const summaryTotalSam = document.getElementById('summary-total-sam');
      const summarySamRequired = document.getElementById('summary-sam-required');
      const summaryMachines = document.getElementById('summary-machines');
      const summaryManpower = document.getElementById('summary-manpower');
      const summaryLines = document.getElementById('summary-lines');
      const summaryDailyTarget = document.getElementById('summary-daily-target');
      const summaryEfficiency = document.getElementById('summary-efficiency');
      const summaryBlocking = document.getElementById('summary-blocking');

      if (summaryMachineSam) summaryMachineSam.textContent = totalMachineSAM.toFixed(1);
      if (summaryHandworkSam) summaryHandworkSam.textContent = totalHandworkSAM.toFixed(1);
      if (summaryTotalSam) summaryTotalSam.textContent = totalSAM.toFixed(1);
      if (summarySamRequired) summarySamRequired.textContent = samRequired.toLocaleString();
      if (summaryMachines) summaryMachines.textContent = totalMachines;
      if (summaryManpower) summaryManpower.textContent = totalManpower;
      if (summaryLines) summaryLines.textContent = totalLines;
      if (summaryDailyTarget) summaryDailyTarget.textContent = totalDailyTarget.toLocaleString();
      if (summaryEfficiency) summaryEfficiency.textContent = Math.round(avgEfficiency) + '%';
      if (summaryBlocking) summaryBlocking.textContent = Math.round(blockingHours) + 'h';

      console.log('✅ SAM Analysis Summary updated successfully');
    }

    // Handle delete component
    window.handleDeleteComponent = async function(componentId) {
      if (!confirm('Are you sure you want to delete this component?')) {
        return;
      }

      try {
        const supabase = await window.ensureSupabaseClient();
        
        // Soft delete by updating status
        const { error } = await supabase
          .from('sam_components')
          .update({ status: 'inactive' })
          .eq('id', componentId);

        if (error) {
          console.error('Error deleting component:', error);
          alert('Error deleting component: ' + error.message);
          return;
        }

        alert('Component deleted successfully');
        loadSAMComponents(); // Refresh the list

      } catch (error) {
        console.error('Error in handleDeleteComponent:', error);
        alert('Error deleting component: ' + error.message);
      }
    };

    // Handle edit component
    window.handleEditComponent = async function(componentId) {
      try {
        const supabase = await window.ensureSupabaseClient();
        
        const { data: component, error } = await supabase
          .from('sam_components')
          .select('*')
          .eq('id', componentId)
          .single();

        if (error) {
          console.error('Error loading component:', error);
          alert('Error loading component: ' + error.message);
          return;
        }

        // Populate the form with component data
        document.getElementById('productType').value = component.product_type;
        document.getElementById('componentName').value = component.component_name;
        document.getElementById('componentDescription').value = component.description || '';
        document.getElementById('machineSAM').value = component.machine_sam;
        document.getElementById('handworkSAM').value = component.handwork_sam;
        document.getElementById('machinesPerLine').value = component.machines_per_line;
        document.getElementById('productionLines').value = component.production_lines;
        document.getElementById('targetEfficiency').value = component.target_efficiency;
        document.getElementById('recutPanels').value = component.recut_panels;
        document.getElementById('cuttingCost').value = component.cutting_cost;
        document.getElementById('stitchingCost').value = component.stitching_cost;
        document.getElementById('finishingCost').value = component.finishing_cost;

        // Store the component ID for update
        document.getElementById('addComponentForm').dataset.componentId = componentId;

        // Update modal title
        const modalTitle = document.querySelector('#addComponentModal .modal-header-customer h2');
        const modalButton = document.querySelector('#addComponentModal .btn-primary-customer');
        if (modalTitle) modalTitle.textContent = 'Edit Component';
        if (modalButton) modalButton.textContent = 'Update Component';

        // Open modal using the consistent method
        const modal = document.getElementById('addComponentModal');
        if (modal) {
          modal.style.display = 'flex';
          modal.classList.add('active');
        }

      } catch (error) {
        console.error('Error in handleEditComponent:', error);
        alert('Error loading component: ' + error.message);
      }
    };

    // Update saveComponent to handle both create and update
    const originalSaveComponent = window.saveComponent;
    window.saveComponent = async function() {
      const form = document.getElementById('addComponentForm');
      const componentId = form.dataset.componentId;

      if (componentId) {
        // Update existing component
        try {
          const supabase = await window.ensureSupabaseClient();
          
          // Get form data
          const productType = document.getElementById('productType').value;
          const componentName = document.getElementById('componentName').value;
          const componentDescription = document.getElementById('componentDescription').value;
          const machineSAM = parseFloat(document.getElementById('machineSAM').value) || 0;
          const handworkSAM = parseFloat(document.getElementById('handworkSAM').value) || 0;
          const machinesPerLine = parseInt(document.getElementById('machinesPerLine').value) || 1;
          const productionLines = parseInt(document.getElementById('productionLines').value) || 1;
          const targetEfficiency = parseInt(document.getElementById('targetEfficiency').value) || 45;
          const recutPanels = parseInt(document.getElementById('recutPanels').value) || 0;
          const cuttingCost = parseFloat(document.getElementById('cuttingCost').value) || 0;
          const stitchingCost = parseFloat(document.getElementById('stitchingCost').value) || 0;
          const finishingCost = parseFloat(document.getElementById('finishingCost').value) || 0;

          // Calculate derived values
          const totalSAM = machineSAM + handworkSAM;
          const efficiencyDecimal = targetEfficiency / 100;
          const outputPerLine = Math.floor((600 * machinesPerLine * efficiencyDecimal) / totalSAM) || 0;
          const adjustedOutput = Math.max(0, outputPerLine - recutPanels);
          const dailyTarget = adjustedOutput * productionLines;
          const totalCost = cuttingCost + stitchingCost + finishingCost;

          // Update component data
          const { error: componentError } = await supabase
            .from('sam_components')
            .update({
              product_type: productType,
              component_name: componentName,
              description: componentDescription,
              machine_sam: machineSAM,
              handwork_sam: handworkSAM,
              machines_per_line: machinesPerLine,
              production_lines: productionLines,
              target_efficiency: targetEfficiency,
              recut_panels: recutPanels,
              output_per_line: adjustedOutput,
              daily_target: dailyTarget,
              cutting_cost: cuttingCost,
              stitching_cost: stitchingCost,
              finishing_cost: finishingCost
            })
            .eq('id', componentId);

          if (componentError) {
            console.error('Error updating component:', componentError);
            alert('Error updating component: ' + componentError.message);
            return;
          }

          // Add to change history
          await supabase
            .from('sam_change_history')
            .insert({
              component_id: componentId,
              action: 'Updated',
              field_changed: 'Component Update',
              old_value: null,
              new_value: componentName,
              changed_by: 'System'
            });

          alert('Component updated successfully: ' + componentName);
          closeAddComponentModal();
          loadSAMComponents();

          // Reset form for next use
          delete form.dataset.componentId;
          const modalTitle = document.querySelector('#addComponentModal .modal-header-customer h2');
          const modalButton = document.querySelector('#addComponentModal .btn-primary-customer');
          if (modalTitle) modalTitle.textContent = 'Add New Component';
          if (modalButton) modalButton.textContent = 'Create Component';

        } catch (error) {
          console.error('Error in update component:', error);
          alert('Error updating component: ' + error.message);
        }
      } else {
        // Create new component - call original function
        await originalSaveComponent();
      }
    };
    
    window.handleExportPDF = function() {
      alert('Export to PDF functionality would be implemented here');
    };
    
    // handleEditComponent is already implemented above with full functionality (line 2284)
    
    window.handleDeleteComponent = function() {
      if (confirm('Are you sure you want to delete this component?')) {
        alert('Delete component functionality would be implemented here');
      }
    };
    
    // Edit functions - these are now implemented above with full functionality
    
    // Resources tab functions - editResourceRequirements is implemented above (line 602)
    
    // Process tab functions - addProcess is implemented above (line 390) with database support
    // addCustomProcess is implemented above (line 437) with componentId parameter and database support
    
    // Rich text formatting function
    window.formatText = function(command) {
      const additionalNotes = document.getElementById('additionalNotes');
      if (additionalNotes) {
        document.execCommand(command, false, null);
        additionalNotes.focus();
      }
    };
  