
    // Tab switching functionality for Materials tabs
    document.addEventListener('DOMContentLoaded', function() {
      const materialsTabs = document.querySelectorAll('.materials-tab');
      const addButton = document.getElementById('add-button');
      const addButtonText = document.getElementById('add-button-text');
      
      // Force button visibility and debug
      if (addButton) {
        console.log('Add button found:', addButton);
        addButton.style.display = 'inline-flex !important';
        addButton.style.visibility = 'visible !important';
        addButton.style.opacity = '1 !important';
        addButton.style.position = 'relative !important';
        addButton.style.zIndex = '9999 !important';
        console.log('Add button styles applied');
      } else {
        console.error('Add button not found!');
      }
      
      // Tab button text configurations
      const buttonTexts = {
        0: 'Add Fabric',           // All Items
        1: 'Add Material',         // Materials
        2: 'Add Process',          // Processes
        3: 'Add Direct Value',     // Direct Value Added
        4: 'Add Indirect Value'    // Indirect Value Added
      };
      
      materialsTabs.forEach((tab, index) => {
        tab.addEventListener('click', function() {
          // Remove active class from all tabs
          materialsTabs.forEach(t => t.classList.remove('active'));
          
          // Add active class to clicked tab
          this.classList.add('active');
          
          // Update add button text
          if (addButtonText) {
            addButtonText.textContent = buttonTexts[index];
          }
        });
      });
      
      // Add Material button click handler - show form in main page
      if (addButton) {
        addButton.addEventListener('click', function() {
          // Get current active tab index
          const activeTab = document.querySelector('.materials-tab.active');
          const activeIndex = Array.from(materialsTabs).indexOf(activeTab);
          
          // Show form in main page based on active tab
          const contentArea = document.querySelector('.materials-content-area');
          
          let formContent = '';
          switch(activeIndex) {
            case 0: // All Items - show material form by default
            case 1: // Materials
              formContent = getMaterialForm();
              break;
            case 2: // Processes
              formContent = getProcessForm();
              break;
            case 3: // Direct Value Added
              formContent = getDirectValueForm();
              break;
            case 4: // Indirect Value Added
              formContent = getIndirectValueForm();
              break;
          }
          
          if (contentArea) {
            contentArea.innerHTML = formContent;
            
            // Initialize form sections after content is loaded
            setTimeout(() => {
              toggleFormSections();
              
              // Load color variants if material form is displayed
              if (activeIndex === 0 || activeIndex === 1) { // All Items or Materials
                loadColorVariantsForFabricForm();
              }
            }, 100);
          }
        });
      }
      
      // Fallback button click handler
      window.handleAddButtonClick = function() {
        console.log('🚪 Add Material button clicked...');
        
        // Get current active tab index
        const activeTab = document.querySelector('#bom-tabs .nav-link.active');
        const activeTabIndex = activeTab ? parseInt(activeTab.dataset.tab) : 0;
        
        console.log('📋 Current active tab index:', activeTabIndex);
        
        if (activeTabIndex === 1) { // Materials tab
          console.log('🧵 Opening fabric form for materials...');
          openFabricFormInMaterials();
        }
      };
      
      // Toggle form sections based on BOM item type selection
      function toggleFormSections() {
        const materialTypeRadio = document.getElementById('materialType');
        const processTypeRadio = document.getElementById('processRadioType');
        const materialFormSection = document.getElementById('materialFormSection');
        const processFormSection = document.getElementById('processFormSection');
        
        console.log('toggleFormSections called');
        console.log('Material radio checked:', materialTypeRadio?.checked);
        console.log('Process radio checked:', processTypeRadio?.checked);
        
        if (materialTypeRadio && materialTypeRadio.checked) {
          console.log('Showing material form');
          if (materialFormSection) materialFormSection.style.display = 'block';
          if (processFormSection) processFormSection.style.display = 'none';
        } else if (processTypeRadio && processTypeRadio.checked) {
          console.log('Showing process form');
          if (materialFormSection) materialFormSection.style.display = 'none';
          if (processFormSection) processFormSection.style.display = 'block';
          processFormSection.style.display = 'none';
          console.log('✅ Process form section hidden');
        }
        
        // Initialize all form fields
        initializeModalFields();
        
        // Load color variants
        loadColorVariantsForFabricForm();
        
        // Open the modal
        try {
          const modal = new bootstrap.Modal(modalElement, {
            backdrop: 'static',
            keyboard: true,
            focus: true
          });
          
          // Add event listener for when modal is shown
          modalElement.addEventListener('shown.bs.modal', function () {
            console.log('✅ Modal is now visible');
            // Double-check visibility of all sections
            if (materialFormSection) {
              materialFormSection.style.display = 'block';
              materialFormSection.style.visibility = 'visible';
              materialFormSection.style.opacity = '1';
            }
          });
          
          modal.show();
          console.log('✅ Modal opened successfully');
          
        } catch (error) {
          console.error('❌ Error opening modal:', error);
        }
      }
      
      // Function to initialize modal fields
      function initializeModalFields() {
        console.log('🔧 Initializing modal fields...');
        
        // Set default values for critical fields
        const fields = [
          { id: 'materialTypeSelect', value: 'fabric' },
          { id: 'fabricType', value: 'process' },
          { id: 'fabricComposition', value: 'cotton' },
          { id: 'fabricGSM', value: '180' },
          { id: 'fabricWidth', value: '58' },
          { id: 'consumption', value: '1.5' },
          { id: 'bufferPercentage', value: '2' },
          { id: 'greigePurchaseShrinkage', value: '0' },
          { id: 'greigePurchaseWastage', value: '2' },
          { id: 'greigePurchaseBuffer', value: '2' },
          { id: 'greigePurchaseRate', value: '150' }
        ];
        
        fields.forEach(field => {
          const element = document.getElementById(field.id);
          if (element) {
            element.value = field.value;
            console.log(`✅ Set ${field.id} = ${field.value}`);
          } else {
            console.warn(`⚠️ Field ${field.id} not found`);
          }
        });
        
        // Ensure fabric type is properly set to process
        selectFabricType('process');
        
        console.log('✅ Modal fields initialized');
      }
    });
    
        
        
    // Toggle form sections based on BOM item type selection
    function toggleFormSections() {
      const materialTypeRadio = document.getElementById('materialType');
      const processTypeRadio = document.getElementById('processRadioType');
      const materialFormSection = document.getElementById('materialFormSection');
      const processFormSection = document.getElementById('processFormSection');
      
      console.log('toggleFormSections called');
      console.log('Material radio checked:', materialTypeRadio?.checked);
      console.log('Process radio checked:', processTypeRadio?.checked);
      
      if (materialTypeRadio && materialTypeRadio.checked) {
        console.log('Showing material form');
        if (materialFormSection) materialFormSection.style.display = 'block';
        if (processFormSection) processFormSection.style.display = 'none';
      } else if (processTypeRadio && processTypeRadio.checked) {
        console.log('Showing process form');
        if (materialFormSection) materialFormSection.style.display = 'none';
        if (processFormSection) processFormSection.style.display = 'block';
      }
    }
    
    // Form content generators
    function getMaterialForm() {
      return `
        <div class="tab-form active">
          <form id="addMaterialForm" data-bom-type="material" method="post" onsubmit="return handleBOMFormSubmit(event)">
            
            
            
            
            <!-- Fabric Information Section -->
            <div class="mb-4">
              <h6 class="mb-3">Fabric Information</h6>
              <div class="row">
                <!-- Fabric Type Tabs -->
                <div class="col-md-12 mb-3">
                  <label class="form-label">Fabric Type *</label>
                  <ul class="nav nav-tabs" id="fabricTypeTabs" role="tablist">
                    <li class="nav-item" role="presentation">
                      <button class="nav-link active" id="process-fabric-tab" data-bs-toggle="tab" data-bs-target="#process-fabric" type="button" role="tab" aria-controls="process-fabric" aria-selected="true" onclick="selectFabricType('process')">
                        Greige - Processing
                      </button>
                    </li>
                  </ul>
                  <input type="hidden" id="fabricType" name="fabricType" value="process">
                </div>
                
                <!-- Common Fabric Detail Fields (hidden for Process Fabric) -->
                <div id="commonFabricFields" style="display: none;">
                  <div class="col-md-12 mb-3">
                    <label for="fabric_full_name" class="form-label">Fabric Full Name (Auto-generated)</label>
                    <input type="text" class="form-control bg-light" id="fabric_full_name" name="fabric_full_name" readonly placeholder="Auto-generated from all fabric details...">
                    <small class="text-muted">This will be automatically generated from: Fabric Group + Composition + Count + Construction + Width + Color + GSM + Description</small>
                  </div>
                  <div class="row">
                    <div class="col-md-6 mb-3">
                      <label for="fabricGroup" class="form-label">Fabric Group *</label>
                      <input type="text" class="form-control" id="fabricGroup" name="fabricGroup" placeholder="e.g., Cotton, Polyester, Silk" onchange="updateFabricFullName()">
                    </div>
                    <div class="col-md-6 mb-3">
                      <label for="composition" class="form-label">Composition *</label>
                      <input type="text" class="form-control" id="composition" name="composition" placeholder="e.g., 100% Cotton" onchange="updateFabricFullName()">
                    </div>
                  </div>
                  <div class="row">
                    <div class="col-md-4 mb-3">
                      <label for="count" class="form-label">Count</label>
                      <input type="text" class="form-control" id="count" name="count" placeholder="e.g., 60's" onchange="updateFabricFullName()">
                    </div>
                    <div class="col-md-4 mb-3">
                      <label for="construction" class="form-label">Construction</label>
                      <input type="text" class="form-control" id="construction" name="construction" placeholder="e.g., 2/1 Twill" onchange="updateFabricFullName()">
                    </div>
                    <div class="col-md-4 mb-3">
                      <label for="width" class="form-label">Width (inches)</label>
                      <input type="number" class="form-control" id="width" name="width" placeholder="e.g., 58" onchange="updateFabricFullName()">
                    </div>
                  </div>
                  <div class="row">
                    <div class="col-md-4 mb-3">
                      <label for="gsm" class="form-label">GSM</label>
                      <input type="number" class="form-control" id="gsm" name="gsm" placeholder="e.g., 200" onchange="updateFabricFullName()">
                    </div>
                    <div class="col-md-4 mb-3">
                      <label for="materialColor" class="form-label">Color</label>
                      <input type="text" class="form-control" id="materialColor" name="materialColor" placeholder="e.g., Navy Blue" onchange="updateFabricFullName()">
                    </div>
                    <div class="col-md-4 mb-3">
                      <label for="description" class="form-label">Description</label>
                      <input type="text" class="form-control" id="description" name="description" placeholder="Optional specifications or notes..." onchange="updateFabricFullName()">
                    </div>
                  </div>
                </div>
              </div>
            </div>

            
            
            
            <!-- Fabric Specifications Section -->
            <div class="mb-4">
              <h6 class="mb-3">Fabric Specifications</h6>
              
              <!-- Main Fabric Fields -->
              <div id="mainFabricFields" style="display: block;">
                <div class="row">
                  <div class="col-md-12 mb-3">
                    <label for="colorwaySelection" class="form-label">Colorway Selection</label>
                    <div class="form-control-container">
                      <div class="color-options-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 5px; max-height: 200px; overflow-y: auto; border: 1px solid #dee2e6; border-radius: 0.375rem; padding: 10px; background: #f8f9fa;">
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="White" id="colorway_White" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">White</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Ivory" id="colorway_Ivory" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Ivory</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Cream" id="colorway_Cream" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Cream</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Beige" id="colorway_Beige" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Beige</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Light Grey" id="colorway_LightGrey" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Light Grey</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Grey" id="colorway_Grey" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Grey</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Charcoal" id="colorway_Charcoal" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Charcoal</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Black" id="colorway_Black" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Black</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Navy" id="colorway_Navy" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Navy</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Royal Blue" id="colorway_RoyalBlue" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Royal Blue</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Sky Blue" id="colorway_SkyBlue" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Sky Blue</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Baby Blue" id="colorway_BabyBlue" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Baby Blue</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Red" id="colorway_Red" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Red</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Maroon" id="colorway_Maroon" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Maroon</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Burgundy" id="colorway_Burgundy" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Burgundy</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Pink" id="colorway_Pink" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Pink</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Fuchsia" id="colorway_Fuchsia" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Fuchsia</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Purple" id="colorway_Purple" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Purple</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Lavender" id="colorway_Lavender" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Lavender</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Green" id="colorway_Green" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Green</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Forest Green" id="colorway_ForestGreen" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Forest Green</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Olive" id="colorway_Olive" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Olive</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Khaki" id="colorway_Khaki" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Khaki</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Brown" id="colorway_Brown" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Brown</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Coffee" id="colorway_Coffee" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Coffee</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Yellow" id="colorway_Yellow" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Yellow</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Orange" id="colorway_Orange" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Orange</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Peach" id="colorway_Peach" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Peach</span>
                        </label>
                        <label class="color-option-label">
                          <input type="checkbox" class="color-option-checkbox" value="Custom" id="colorway_Custom" name="colorwayColors" onchange="updateFabricFullName()" style="display: none;">
                          <span class="color-option-button">Custom Color</span>
                        </label>
                      </div>
                      <div class="mt-2">
                        <div class="form-check">
                          <input class="form-check-input" type="checkbox" id="selectAllColorsForColorway" name="selectAllColorsForColorway" onchange="toggleColorwaySelection()">
                          <label class="form-check-label" for="selectAllColorsForColorway">
                            <strong>Select All Colors (Colorway)</strong><br>
                            <small class="text-muted">Check this to include all colors in the colorway</small>
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6 mb-3">
                    <label for="qtyOverride" class="form-label">Qty Override (optional)</label>
                    <input type="number" class="form-control" id="qtyOverride" name="qtyOverride" placeholder="Leave blank to use selected colors qty" onchange="updateFabricFullName()">
                  </div>
                </div>
              </div>

              <!-- Greige Fabric Fields -->
              <div id="greigeFabricFields" style="display: none;">
                <div class="row">
                  <div class="col-md-4 mb-3">
                    <label for="greigeWidth" class="form-label">Width (inches) *</label>
                    <input type="number" class="form-control" id="greigeWidth" name="greigeWidth" placeholder="e.g., 58">
                  </div>
                  <div class="col-md-4 mb-3">
                    <label for="greigeGsm" class="form-label">GSM *</label>
                    <input type="number" class="form-control" id="greigeGsm" name="greigeGsm" placeholder="e.g., 180">
                  </div>
                  <div class="col-md-4 mb-3">
                    <label for="greigeComposition" class="form-label">Composition *</label>
                    <input type="text" class="form-control" id="greigeComposition" name="greigeComposition" placeholder="e.g., 100% Cotton">
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6 mb-3">
                    <label for="greigeConstruction" class="form-label">Construction</label>
                    <input type="text" class="form-control" id="greigeConstruction" name="greigeConstruction" placeholder="e.g., Plain Weave">
                  </div>
                  <div class="col-md-6 mb-3">
                    <label for="greigeQuantity" class="form-label">Quantity (meters) *</label>
                    <input type="number" class="form-control" id="greigeQuantity" name="greigeQuantity" placeholder="e.g., 5000">
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-12 mb-3">
                    <label for="greigeDescription" class="form-label">Greige Fabric Description</label>
                    <textarea class="form-control" id="greigeDescription" name="greigeDescription" rows="2" placeholder="Describe the greige fabric specifications..." onchange="updateFabricFullName()"></textarea>
                  </div>
                </div>
              </div>

              <!-- Process Fabric Fields -->
              <div id="processFabricFields" style="display: block;">
                <!-- Finished Fabric Details -->
                <div class="card border-primary mb-4">
                  <div class="card-header bg-primary text-white">
                    <h6 class="mb-0">Finished Fabric - Processing Details</h6>
                  </div>
                  <div class="card-body">
                    <div class="row">
                      <div class="col-md-12 mb-3">
                        <label for="finishedFabricName" class="form-label">Finished Fabric Name *</label>
                        <div class="d-flex align-items-center gap-2">
                          <input type="text" class="form-control" id="finishedFabricName" name="finishedFabricName" placeholder="e.g., Cotton Twill Dyed" readonly style="flex: 1;">
                          <button type="button" class="btn btn-outline-primary" onclick="openFabricSpecModal()" id="finishedFabricAddBtn" style="display: block !important; visibility: visible !important; opacity: 1 !important; position: relative !important; z-index: 99999 !important; min-width: auto !important; width: auto !important; height: auto !important; padding: 8px 16px !important;">
                            <i class="fas fa-plus"></i> Add Fabric
                          </button>
                        </div>
                      </div>
                    </div>
                    <div class="row">
                      <div class="col-md-12 mb-3">
                        <label for="finishedDescription" class="form-label">Description</label>
                        <textarea class="form-control" id="finishedDescription" name="finishedDescription" rows="2" placeholder="Optional notes about the finished fabric..."></textarea>
                      </div>
                    </div>
                    
                    <!-- Fabric Specifications -->
                    <h6 class="mb-3">Fabric Specifications</h6>
                    <div class="row">
                      <div class="col-md-3 mb-3">
                        <label for="finishedWidth" class="form-label">Cuttable Width (in) *</label>
                        <input type="number" class="form-control" id="finishedWidth" name="finishedWidth" placeholder="e.g., 60">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="finishedGsm" class="form-label">GSM *</label>
                        <input type="number" class="form-control" id="finishedGsm" name="finishedGsm" placeholder="e.g., 200">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="finishedComposition" class="form-label">Composition *</label>
                        <input type="text" class="form-control" id="finishedComposition" name="finishedComposition" placeholder="e.g., 100% Cotton">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="finishedConstruction" class="form-label">Construction *</label>
                        <input type="text" class="form-control" id="finishedConstruction" name="finishedConstruction" placeholder="e.g., 2/1 Twill">
                      </div>
                    </div>
                    
                                        
                    <!-- Consumption After Processing -->
                    <h6 class="mb-3">Consumption (after processing)</h6>
                    <div class="row">
                      <div class="col-md-3 mb-3">
                        <label for="finishedConsumption" class="form-label">Finished Cons/Pc *</label>
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="finishedColor" class="form-label">Color</label>
                        <select class="form-select" id="finishedColor" name="finishedColor" onchange="updateFinishedFabricCalculations()">
                          <option value="">Loading colors...</option>
                        </select>
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="bufferPercentage" class="form-label">Buffer % *</label>
                        <input type="number" class="form-control" id="bufferPercentage" name="bufferPercentage" step="0.1" placeholder="e.g., 2" onchange="calculateProcessSummary()">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="samValue" class="form-label">SAM (Minutes) *</label>
                        <input type="number" class="form-control" id="samValue" name="samValue" step="0.01" placeholder="e.g., 15.5" onchange="calculateProcessSummary()">
                        <small class="text-muted">Standard Allowed Minute for processing</small>
                      </div>
                    </div>

                    <!-- Color Selection Section -->
                    <div class="mb-4">
                      <h6 class="mb-3">Color Selection for Fabric Calculation</h6>
                      <div class="card border-light bg-light">
                        <div class="card-body">
                          <div class="row">
                            <div class="col-md-12 mb-3">
                              <div class="form-check">
                                <input class="form-check-input" type="checkbox" id="calculateForAllColors" name="calculateForAllColors" onchange="toggleColorSelection()">
                                <label class="form-check-label" for="calculateForAllColors">
                                  <strong>Calculate for All Colors (Total Order Quantity)</strong>
                                </label>
                              </div>
                              <small class="text-muted">Check this to calculate fabric requirement for all colors combined</small>
                            </div>
                          </div>
                          
                          <div id="individualColorSelection" style="display: none;">
                            <hr>
                            <h6 class="mb-3">Select Specific Colors:</h6>
                            <div class="row mb-3">
                              <div class="col-md-12">
                                <label for="colorSelectionForCalculation" class="form-label">Choose Color:</label>
                                <select class="form-select" id="colorSelectionForCalculation" name="colorSelectionForCalculation">
                                  <option value="">Select a color...</option>
                                  <!-- Color options will be dynamically loaded -->
                                </select>
                              </div>
                            </div>
                            <div class="row" id="colorCheckboxes">
                              <!-- Color checkboxes will be dynamically loaded from order color variants -->
                              <div class="col-md-12 text-center">
                                <div class="spinner-border spinner-border-sm" role="status">
                                  <span class="visually-hidden">Loading colors...</span>
                                </div>
                                <span class="ms-2">Loading available colors...</span>
                              </div>
                            </div>
                            
                            <div class="mt-3">
                              <small class="text-muted">
                                <strong>Selected Quantity:</strong> <span id="selectedQuantity">0</span> pcs
                              </small>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Multi-Step Process Management -->
                <div class="card border-success mb-4">
                  <div class="card-header bg-success text-white d-flex justify-content-between align-items-center">
                    <h6 class="mb-0">Processing Steps</h6>
                    <button type="button" class="btn btn-light btn-sm" onclick="addProcessStep()">
                      <i class="fas fa-plus"></i> Add Process Step
                    </button>
                  </div>
                  <div class="card-body">
                    <div id="processSteps">
                      <!-- Process steps will be dynamically added here -->
                    </div>
                  </div>
                </div>

                <!-- Greige Fabric Purchase Details -->
                <div class="card border-warning mb-4">
                  <div class="card-header bg-warning text-dark">
                    <h6 class="mb-0">Greige Fabric - Purchase Details</h6>
                  </div>
                  <div class="card-body">
                    <div class="row">
                      <div class="col-md-6 mb-3">
                        <label for="greigeFabricName" class="form-label">Greige Fabric Name *</label>
                        <input type="text" class="form-control" id="greigeFabricName" name="greigeFabricName" placeholder="e.g., Cotton Twill Greige">
                      </div>
                      <div class="col-md-6 mb-3">
                        <label for="greigeVendor" class="form-label">Greige Vendor *</label>
                        <select class="form-select" id="greigeVendor" name="greigeVendor">
                          <option value="">Select vendor...</option>
                        </select>
                      </div>
                    </div>
                    <div class="row">
                      <div class="col-md-3 mb-3">
                        <label for="greigePurchaseWidth" class="form-label">Greige Width (in) *</label>
                        <input type="number" class="form-control" id="greigePurchaseWidth" name="greigePurchaseWidth" placeholder="e.g., 60">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="greigePurchaseGsm" class="form-label">Greige GSM *</label>
                        <input type="number" class="form-control" id="greigePurchaseGsm" name="greigePurchaseGsm" placeholder="e.g., 100">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="greigePurchaseShrinkage" class="form-label">Shrinkage % *</label>
                        <input type="number" class="form-control" id="greigePurchaseShrinkage" name="greigePurchaseShrinkage" step="0.1" placeholder="e.g., 0" onchange="calculateProcessSummary()">
                      </div>
                      <div class="col-md-3 mb-3">
                        <label for="greigePurchaseWastage" class="form-label">Wastage % *</label>
                        <input type="number" class="form-control" id="greigePurchaseWastage" name="greigePurchaseWastage" step="0.1" placeholder="e.g., 0" onchange="calculateProcessSummary()">
                      </div>
                    </div>
                    <div class="row">
                      <div class="col-md-6 mb-3">
                        <label for="greigePurchaseBuffer" class="form-label">Greige Buffer % *</label>
                        <input type="number" class="form-control" id="greigePurchaseBuffer" name="greigePurchaseBuffer" step="0.1" placeholder="e.g., 2" onchange="calculateProcessSummary()">
                      </div>
                      <div class="col-md-6 mb-3">
                        <label for="greigePurchaseRate" class="form-label">Greige Rate/Unit *</label>
                        <input type="number" class="form-control" id="greigePurchaseRate" name="greigePurchaseRate" step="0.01" placeholder="e.g., 150.00" onchange="calculateProcessSummary()">
                      </div>
                    </div>
                    <div class="row">
                      <div class="col-md-12 mb-3">
                        <label for="greigePurchaseRemarks" class="form-label">Remarks</label>
                        <textarea class="form-control" id="greigePurchaseRemarks" name="greigePurchaseRemarks" rows="2" placeholder="Any notes about greige fabric purchase..."></textarea>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Process Calculation Form -->
                <div class="card border-info mb-4">
                  <div class="card-header bg-info text-white">
                    <h6 class="mb-0">Process Calculation Settings</h6>
                  </div>
                  <div class="card-body">
                    <div class="row">
                      <div class="col-md-12">
                        <form id="processCalculationForm">
                          <div class="row">
                            <div class="col-md-4">
                              <div class="form-group">
                                <label for="colorSelectionForCalculation" class="form-label">Select Color</label>
                                <select class="form-control" id="colorSelectionForCalculation">
                                  <option value="">Select Color</option>
                                  <option value="White">White</option>
                                  <option value="Black">Black</option>
                                  <option value="Red">Red</option>
                                  <option value="Navy">Navy</option>
                                  <option value="Grey">Grey</option>
                                </select>
                              </div>
                            </div>
                            <div class="col-md-4">
                              <div class="form-group">
                                <label for="calculationMethod" class="form-label">Calculation Method</label>
                                <select class="form-control" id="calculationMethod">
                                  <option value="standard">Standard</option>
                                  <option value="optimized">Optimized</option>
                                  <option value="conservative">Conservative</option>
                                  <option value="custom">Custom</option>
                                </select>
                              </div>
                            </div>
                            <div class="col-md-4">
                              <div class="form-group">
                                <label for="priorityLevel" class="form-label">Priority Level</label>
                                <select class="form-control" id="priorityLevel">
                                  <option value="normal">Normal</option>
                                  <option value="high">High</option>
                                  <option value="urgent">Urgent</option>
                                  <option value="express">Express</option>
                                </select>
                              </div>
                            </div>
                          </div>
                          <div class="row">
                            <div class="col-md-4">
                              <div class="form-group">
                                <label for="samValue" class="form-label">SAM Value (minutes)</label>
                                <input type="number" class="form-control" id="samValue" placeholder="Enter SAM value" step="0.1" min="0">
                              </div>
                            </div>
                            <div class="col-md-4">
                              <div class="form-group">
                                <div class="form-check mt-4">
                                  <input class="form-check-input" type="checkbox" id="calculateForAllColors">
                                  <label class="form-check-label" for="calculateForAllColors">
                                    Calculate for All Colors
                                  </label>
                                </div>
                              </div>
                            </div>
                            <div class="col-md-4">
                              <div class="form-group">
                                <button type="button" class="btn btn-primary mt-4" onclick="calculateProcessSummary()">
                                  <i class="fas fa-calculator"></i> Calculate Process Summary
                                </button>
                              </div>
                            </div>
                          </div>
                        </form>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Calculation Results -->
                <div class="card border-success mb-4">
                  <div class="card-header bg-success text-white">
                    <h6 class="mb-0">Calculation Results</h6>
                  </div>
                  <div class="card-body">
                    <div class="row">
                      <div class="col-md-12">
                        <div id="processCalculationSummary">
                          <!-- Calculation summary will be displayed here -->
                          <div class="alert alert-info">
                            <i class="fas fa-info-circle"></i> Configure the calculation settings above and click "Calculate Process Summary" to see results.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            
            
            <!-- Consumption & Allowances Section -->
            <div class="mb-4">
              <h6 class="mb-3">Consumption & Allowances</h6>
              <div class="row">
                <div class="col-md-3 mb-3">
                  <label for="consPc" class="form-label">Cons/Pc *</label>
                  <input type="number" class="form-control" id="consPc" name="consPc" placeholder="e.g., 1.5" step="0.01" required oninput="updateFabricCalculations()">
                </div>
                <div class="col-md-3 mb-3">
                  <label for="uom" class="form-label">UOM *</label>
                  <select class="form-select" id="uom" name="uom" required>
                    <option value="Meters">Meters</option>
                    <option value="Yards">Yards</option>
                    <option value="Kg">Kg</option>
                    <option value="Pcs">Pcs</option>
                  </select>
                </div>
                <div class="col-md-3 mb-3">
                  <label for="bufferPercentage" class="form-label">Buffer %</label>
                  <input type="number" class="form-control" id="bufferPercentage" name="bufferPercentage" value="2" step="0.1" oninput="updateFabricCalculations()">
                </div>
                <div class="col-md-3 mb-3">
                  <label for="shrinkagePercentage" class="form-label">Shrinkage %</label>
                  <input type="number" class="form-control" id="shrinkagePercentage" name="shrinkagePercentage" value="0" step="0.1" oninput="updateFabricCalculations()">
                </div>
              </div>
            </div>

            <!-- Estimated Rate Section -->
            <div class="mb-4">
              <h6 class="mb-3">Estimated Rate</h6>
              <div class="row">
                <div class="col-md-6 mb-3">
                  <label for="estimatedRate" class="form-label">Estimated Rate</label>
                  <input type="number" class="form-control" id="estimatedRate" name="estimatedRate" placeholder="e.g., 150.00" step="0.01" oninput="updateFabricCalculations()">
                </div>
                <div class="col-md-6 mb-3">
                  <label for="currency" class="form-label">Currency</label>
                  <select class="form-select" id="currency" name="currency">
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Vendor & Remarks Section -->
            <div class="mb-4">
              <h6 class="mb-3">Vendor & Remarks</h6>
              <div class="row">
                <div class="col-md-6 mb-3">
                  <label for="suggestedVendor" class="form-label">Suggested Vendor</label>
                  <select class="form-select" id="suggestedVendor" name="suggestedVendor">
                    <option value="">Select vendor...</option>
                    <option value="vendor1">Vendor 1</option>
                    <option value="vendor2">Vendor 2</option>
                    <option value="vendor3">Vendor 3</option>
                  </select>
                </div>
                <div class="col-md-6 mb-3">
                  <label for="remarks" class="form-label">Remarks</label>
                  <textarea class="form-control" id="remarks" name="remarks" rows="3" placeholder="Any additional notes..."></textarea>
                </div>
              </div>
            </div>

            <!-- Summary Section -->
            <div class="mb-4">
              <div class="card bg-light">
                <div class="card-body">
                  <div class="row">
                    <div class="col-md-4">
                      <small class="text-muted">Base Qty:</small>
                      <strong id="baseQty">10,000 pcs</strong>
                    </div>
                    <div class="col-md-4">
                      <small class="text-muted">Total Required:</small>
                      <strong id="totalRequired">0 meters</strong>
                    </div>
                    <div class="col-md-4">
                      <small class="text-muted">Est. Cost:</small>
                      <strong id="estCost">—</strong>
                    </div>
                  </div>
                  <div class="mt-2">
                    <small class="text-muted" id="colorInfoDisplay" style="display: none;"></small>
                  </div>
                  <div class="mt-2">
                    <small class="text-muted">Total = cons/pc × qty × (1 + buffer% + color wastage%) | Cost = total × rate × color factor</small>
                  </div>
                </div>
              </div>
            </div>

            <!-- Action Buttons -->
            <div class="d-flex justify-content-between align-items-center">
              <button type="button" class="btn btn-outline-info btn-sm" onclick="testColorBasedCalculations()" title="Test color-based calculations">
                <i class="fas fa-flask"></i> Test Colors
              </button>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-secondary" onclick="clearForm()">
                  <i class="fas fa-times"></i> Cancel
                </button>
                <button type="submit" class="btn btn-primary">
                  <i class="fas fa-plus-circle"></i> Add Fabric
                </button>
              </div>
            </div>
          </form>
        </div>
      `;
    }
    
    // Handle fabric type tab selection
    function selectFabricType(fabricType) {
      // Update hidden input value
      document.getElementById('fabricType').value = fabricType;
      
      // Update tab active states
      const tabs = document.querySelectorAll('#fabricTypeTabs .nav-link');
      tabs.forEach(tab => tab.classList.remove('active'));
      
      // Set active tab (only process tab exists)
      if (fabricType === 'process') {
        document.getElementById('process-fabric-tab').classList.add('active');
      }
      
      // Show/hide common fabric fields
      const commonFabricFields = document.getElementById('commonFabricFields');
      if (fabricType === 'process') {
        commonFabricFields.style.display = 'none';
      } else {
        commonFabricFields.style.display = 'block';
      }
      
      // Call existing toggle function
      toggleFabricFields(fabricType);
    }
    
    // Toggle fabric fields based on fabric type selection
    function toggleFabricFields(fabricType) {
      console.log('toggleFabricFields called with fabricType:', fabricType);
      
      // Get all fabric field sections
      const mainFabricFields = document.getElementById('mainFabricFields');
      const greigeFabricFields = document.getElementById('greigeFabricFields');
      const processFabricFields = document.getElementById('processFabricFields');
      const commonFabricFields = document.getElementById('commonFabricFields');
      
      // Hide all fabric type fields first
      if (mainFabricFields) mainFabricFields.style.display = 'none';
      if (greigeFabricFields) greigeFabricFields.style.display = 'none';
      if (processFabricFields) processFabricFields.style.display = 'none';
      if (commonFabricFields) commonFabricFields.style.display = 'none';
      
      // Show relevant fields based on fabric type (only process exists)
      if (fabricType === 'process') {
        if (processFabricFields) processFabricFields.style.display = 'block';
        // Don't show common fields for process fabric - it has its own structure
      }
    }
    
    // Update Colorway Dropdown function
    function updateColorwayDropdown(colorwaySelect, colorVariants) {
      console.log('DEBUG: Updating colorway dropdown with variants:', colorVariants);
      
      if (!colorwaySelect || !colorVariants || colorVariants.length === 0) {
        console.warn('⚠️ No colorway select or variants found');
        return;
      }
      
      let totalQuantity = 0;
      colorVariants.forEach(variant => {
        totalQuantity += variant.quantity || 0;
      });
      
      let colorwayOptions = '<option value="">Select colorway...</option>';
      
      // Add "All Colors" option
      if (totalQuantity > 0) {
        colorwayOptions += `<option value="all-colors-${totalQuantity}">All Colors (${totalQuantity.toLocaleString()} pcs)</option>`;
      }
      
      // Add individual color options
      colorVariants.forEach((variant, index) => {
        const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
        const quantity = variant.quantity || 0;
        const colorwayValue = `${colorName.toLowerCase().replace(/\s+/g, '-')}-${quantity}`;
        console.log('Adding color option:', colorName, quantity, colorwayValue);
        colorwayOptions += `<option value="${colorwayValue}">${colorName} (${quantity.toLocaleString()} pcs)</option>`;
      });
      
      colorwayOptions += '<option value="custom">Custom Colorway</option>';
      
      console.log('Final colorway options:', colorwayOptions);
      colorwaySelect.innerHTML = colorwayOptions;
      console.log('Colorway dropdown updated successfully');
    }

    // Load color variants for fabric form - UNIFIED FUNCTION
    async function loadColorVariantsForFabricForm() {
      console.log('🎨 Loading color variants for fabric form...');
      
      try {
        // Get current style order number
        const currentStyleOrderNumber = document.querySelector('#orderDetailsContent .detail-value[data-field="style_number"]')?.textContent;
        
        if (!currentStyleOrderNumber) {
          console.error('❌ No style order found for color variant loading');
          const colorCheckboxes = document.getElementById('colorCheckboxes');
          if (colorCheckboxes) {
            colorCheckboxes.innerHTML = '<div class="col-md-12 text-center text-muted">No style order found</div>';
          } else {
            console.warn('⚠️ colorCheckboxes container not found');
          }
          return;
        }
        
        // Get Supabase client
        const supabase = await window.ensureSupabaseClient();
        if (!supabase) {
          console.error('❌ Supabase client not available');
          const colorCheckboxes = document.getElementById('colorCheckboxes');
          if (colorCheckboxes) {
            colorCheckboxes.innerHTML = '<div class="col-md-12 text-center text-danger">Database connection error</div>';
          } else {
            console.warn('⚠️ colorCheckboxes container not found');
          }
          return;
        }
        
        // Fetch style order UUID and company ID
        const { data: styleOrderData, error: styleOrderError } = await supabase
          .from('style_orders')
          .select('id, company_id')
          .eq('style_number', currentStyleOrderNumber)
          .single();
        
        if (styleOrderError || !styleOrderData) {
          console.error('❌ Error fetching style order:', styleOrderError);
          const colorCheckboxes = document.getElementById('colorCheckboxes');
          if (colorCheckboxes) {
            colorCheckboxes.innerHTML = '<div class="col-md-12 text-center text-danger">Style order not found</div>';
          } else {
            console.warn('⚠️ colorCheckboxes container not found');
          }
          return;
        }
        
        // Fetch color variants without strict company filter
        const { data: colorVariants, error: colorError } = await supabase
          .from('color_variants')
          .select('*')
          .eq('style_order_id', styleOrderData.id)
          .order('created_at', { ascending: true });
        
        if (colorError) {
          console.error('❌ Error fetching color variants:', colorError);
          const colorCheckboxes = document.getElementById('colorCheckboxes');
          if (colorCheckboxes) {
            colorCheckboxes.innerHTML = '<div class="col-md-12 text-center text-danger">Error loading colors</div>';
          } else {
            console.warn('⚠️ colorCheckboxes container not found');
          }
          return;
        }
        
        console.log('🎨 Color variants loaded for fabric form:', colorVariants);
        
        // Update colorway dropdown - THIS IS THE KEY FIX
        const colorwaySelect = document.getElementById('colorway');
        if (colorwaySelect) {
          console.log('DEBUG: Updating colorway dropdown with variants:', colorVariants);
          updateColorwayDropdown(colorwaySelect, colorVariants);
        } else {
          console.warn('⚠️ colorwaySelect element not found');
        }
        
        // Generate color checkboxes
        const colorCheckboxesContainer = document.getElementById('colorCheckboxes');
        
        // Check if container exists
        if (colorCheckboxesContainer) {
          if (!colorVariants || colorVariants.length === 0) {
            console.warn('⚠️ No color variants found for style order:', currentStyleOrderNumber);
            colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-muted">No colors available for this style order</div>';
          } else {
            let checkboxesHTML = '';
            colorVariants.forEach((variant, index) => {
              const colorId = `color_${variant.id || index}`;
              const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
              const quantity = variant.quantity || 0;
              
              checkboxesHTML += `
                <div class="col-md-4 mb-2">
                  <div class="form-check">
                    <input class="form-check-input color-checkbox" type="checkbox" 
                           id="${colorId}" 
                           name="selected_colors" 
                           value="${colorName}" 
                           data-quantity="${quantity}"
                           onchange="updateSelectedColors()">
                    <label class="form-check-label" for="${colorId}">
                      ${colorName} (${quantity.toLocaleString()} pcs)
                    </label>
                  </div>
                </div>
              `;
            });
            
            colorCheckboxesContainer.innerHTML = checkboxesHTML;
          }
        } else {
          console.warn('⚠️ colorCheckboxes container not found, skipping color checkbox population');
        }
        
        // Also populate color dropdown with same colors
        const finishedColorSelect = document.getElementById('finishedColor');
        if (finishedColorSelect) {
          let dropdownOptions = '<option value="">Select color...</option>';
          colorVariants.forEach((variant, index) => {
            const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
            dropdownOptions += `<option value="${colorName}">${colorName}</option>`;
          });
          finishedColorSelect.innerHTML = dropdownOptions;
        }
        
        // Don't update fabric calculations on form load to prevent temporary data
        // updateFabricCalculations();
        
        // Calculate total quantity for logging
        const totalQuantity = colorVariants.reduce((sum, variant) => sum + (variant.quantity || 0), 0);
        console.log('Colorway dropdown populated with current style colors:', colorVariants.length, 'Total quantity:', totalQuantity);
        
        console.log('Color checkboxes and dropdown generated successfully');
        
        // Don't trigger initial calculation after loading colors to prevent temporary data
        // updateSelectedColors();
        // updateFabricCalculations();
        
      } catch (error) {
        console.error('❌ Error in loadColorVariantsForFabricForm:', error);
        const colorCheckboxes = document.getElementById('colorCheckboxes');
        if (colorCheckboxes) {
          colorCheckboxes.innerHTML = '<div class="col-md-12 text-center text-danger">Failed to load colors</div>';
        } else {
          console.warn('⚠️ colorCheckboxes container not found');
        }
      }
    }
      
        
    // Color Selection Functions for Fabric
    function toggleColorSelection() {
      const selectAllCheckbox = document.getElementById('calculateForAllColors');
      const individualSelection = document.getElementById('individualColorSelection');
      const selectedQuantitySpan = document.getElementById('selectedQuantity');
      
      if (selectAllCheckbox.checked) {
        individualSelection.style.display = 'none';
        // Clear all individual selections
        document.querySelectorAll('.color-checkbox').forEach(checkbox => {
          checkbox.checked = false;
        });
        
        // Update quantity for all colors
        if (selectedQuantitySpan) {
          selectedQuantitySpan.textContent = '10,000';
        }
        
        // When "Calculate for All Colors" is selected, disable the individual color dropdown
        const finishedColorSelect = document.getElementById('finishedColor');
        if (finishedColorSelect) {
          finishedColorSelect.disabled = true;
          finishedColorSelect.value = '';
        }
        
        console.log('📊 "Calculate for All Colors" enabled - using average color factors');
      } else {
        individualSelection.style.display = 'block';
        
        // Re-enable the individual color dropdown
        const finishedColorSelect = document.getElementById('finishedColor');
        if (finishedColorSelect) {
          finishedColorSelect.disabled = false;
        }
        
        // Calculate quantity from selected colors
        const selectedCheckboxes = document.querySelectorAll('.color-checkbox:checked');
        let totalQuantity = 0;
        
        selectedCheckboxes.forEach(checkbox => {
          // Get quantity from data-quantity attribute of dynamically loaded colors
          const quantity = parseInt(checkbox.dataset.quantity) || 0;
          totalQuantity += quantity;
        });
        
        if (selectedQuantitySpan) {
          selectedQuantitySpan.textContent = totalQuantity.toLocaleString();
        }
        
        console.log('🎨 Individual color selection enabled');
      }
      
      updateColorwayDisplay();
      updateFabricCalculations();
      calculateProcessSummary(); // Trigger process summary recalculation
    }
    
    function updateSelectedColors() {
      // Calculate quantity from selected colors
      const selectedCheckboxes = document.querySelectorAll('.color-checkbox:checked');
      const selectedQuantitySpan = document.getElementById('selectedQuantity');
      let totalQuantity = 0;
      
      selectedCheckboxes.forEach(checkbox => {
        // Get quantity from data-quantity attribute of dynamically loaded colors
        const quantity = parseInt(checkbox.dataset.quantity) || 0;
        totalQuantity += quantity;
      });
      
      if (selectedQuantitySpan) {
        selectedQuantitySpan.textContent = totalQuantity.toLocaleString();
      }
      
      updateColorwayDisplay();
      updateFabricCalculations();
      calculateProcessSummary(); // Trigger process summary recalculation
    }
    
    // Add Form Color Selection Functions
    function toggleAddFormColorSelection() {
      const selectAllCheckbox = document.getElementById('addFormCalculateForAllColors');
      const individualSelection = document.getElementById('addFormIndividualColorSelection');
      const selectedQuantitySpan = document.getElementById('addFormSelectedQuantity');
      
      if (selectAllCheckbox.checked) {
        individualSelection.style.display = 'none';
        document.querySelectorAll('.add-form-color-checkbox').forEach(checkbox => {
          checkbox.checked = false;
        });
        
        if (selectedQuantitySpan) {
          selectedQuantitySpan.textContent = '10,000';
        }
        
        const finishedColorSelect = document.getElementById('addFormFinishedColor');
        if (finishedColorSelect) {
          finishedColorSelect.disabled = true;
          finishedColorSelect.value = '';
        }
      } else {
        individualSelection.style.display = 'block';
        const finishedColorSelect = document.getElementById('addFormFinishedColor');
        if (finishedColorSelect) {
          finishedColorSelect.disabled = false;
        }
      }
      
      calculateAddFormProcessSummary();
    }
    
    async function calculateAddFormProcessSummary() {
      try {
        const calculateForAllColors = document.getElementById('addFormCalculateForAllColors')?.checked || false;
        const consumption = parseFloat(document.getElementById('addFormFinishedConsumption')?.value) || 0;
        const bufferPercentage = parseFloat(document.getElementById('addFormBufferPercentage')?.value) || 0;
        const greigeShrinkage = parseFloat(document.getElementById('addFormGreigePurchaseShrinkage')?.value) || 0;
        const greigeWastage = parseFloat(document.getElementById('addFormGreigePurchaseWastage')?.value) || 0;
        const greigeBuffer = parseFloat(document.getElementById('addFormGreigePurchaseBuffer')?.value) || 0;
        const greigeRate = parseFloat(document.getElementById('addFormGreigePurchaseRate')?.value) || 0;
        
        let colorFactors = { dyeingCost: 1.0, processingTime: 1.0, wastage: 0.05 };
        
        if (calculateForAllColors) {
          // Get current style colors dynamically
          const currentStyleOrderNumber = document.querySelector('#orderDetailsContent .detail-value[data-field="style_number"]')?.textContent;
          
          if (currentStyleOrderNumber) {
            try {
              const supabase = await window.ensureSupabaseClient();
              if (supabase) {
                const { data: styleOrderData } = await supabase
                  .from('style_orders')
                  .select('id')
                  .eq('style_number', currentStyleOrderNumber)
                  .single();
                
                if (styleOrderData) {
                  const { data: colorVariants } = await supabase
                    .from('color_variants')
                    .select('name')
                    .eq('style_order_id', styleOrderData.id);
                  
                  if (colorVariants && colorVariants.length > 0) {
                    const allColors = colorVariants.map(v => v.name);
                    let totalDyeingCost = 0, totalProcessingTime = 0, totalWastage = 0;
                    
                    allColors.forEach(color => {
                      const factors = getColorFactors(color);
                      totalDyeingCost += factors.dyeingCost;
                      totalProcessingTime += factors.processingTime;
                      totalWastage += factors.wastage;
                    });
                    
                    colorFactors = {
                      dyeingCost: totalDyeingCost / allColors.length,
                      processingTime: totalProcessingTime / allColors.length,
                      wastage: totalWastage / allColors.length
                    };
                  }
                }
              }
            } catch (error) {
              console.error('Error fetching colors for calculation:', error);
              // Fallback to default values
            }
          }
        }
        
        const finishedWithBuffer = consumption * (1 + bufferPercentage / 100);
        const finishedWithColorWastage = finishedWithBuffer * (1 + colorFactors.wastage);
        const greigeWithWastage = finishedWithColorWastage * (1 + greigeWastage / 100);
        const greigeWithShrinkage = greigeWithWastage * (1 + greigeShrinkage / 100);
        const greigeWithBuffer = greigeWithShrinkage * (1 + greigeBuffer / 100);
        
        const greigeConsumption = greigeWithBuffer;
        const greigeCost = greigeConsumption * greigeRate;
        
        const summaryDiv = document.getElementById('addFormCalculationSummary');
        if (summaryDiv) {
          summaryDiv.innerHTML = `
            <div class="row">
              <div class="col-md-6">
                <strong>Greige Consumption:</strong> ${greigeConsumption.toFixed(4)}<br>
                <strong>Greige Rate:</strong> ₹${greigeRate.toFixed(2)}<br>
                <strong>Color Wastage:</strong> ${(colorFactors.wastage * 100).toFixed(1)}%
              </div>
              <div class="col-md-6">
                <strong>Total Fabric Cost:</strong> ₹${greigeCost.toFixed(2)}<br>
                <strong>Mode:</strong> ${calculateForAllColors ? 'All Colors (Average)' : 'Individual Color'}
              </div>
            </div>
          `;
        }
      } catch (error) {
        console.error('❌ Error in calculateAddFormProcessSummary:', error);
      }
    }
    
    function updateAddFormSelectedColors() {
      const selectedCheckboxes = document.querySelectorAll('.add-form-color-checkbox:checked');
      const selectedQuantitySpan = document.getElementById('addFormSelectedQuantity');
      let totalQuantity = 0;
      
      selectedCheckboxes.forEach(checkbox => {
        const quantity = parseInt(checkbox.dataset.quantity) || 0;
        totalQuantity += quantity;
      });
      
      if (selectedQuantitySpan) {
        selectedQuantitySpan.textContent = totalQuantity.toLocaleString();
      }
      
      calculateAddFormProcessSummary();
    }
    
    async function loadColorVariantsForAddForm() {
      try {
        console.log('Loading color variants for Add Form...');
        
        const colorCheckboxesContainer = document.getElementById('addFormColorCheckboxes');
        if (!colorCheckboxesContainer) {
          console.error('Add Form color checkboxes container not found');
          return;
        }
        
        // Get current style order number
        const currentStyleOrderNumber = document.querySelector('#orderDetailsContent .detail-value[data-field="style_number"]')?.textContent;
        
        if (!currentStyleOrderNumber) {
          console.error('No style order found for color variant loading');
          colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-muted">No style order found</div>';
          return;
        }
        
        // Get Supabase client
        const supabase = await window.ensureSupabaseClient();
        if (!supabase) {
          console.error('Supabase client not available');
          colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-danger">Database connection error</div>';
          return;
        }
        
        // Fetch style order UUID
        const { data: styleOrderData, error: styleOrderError } = await supabase
          .from('style_orders')
          .select('id')
          .eq('style_number', currentStyleOrderNumber)
          .single();
        
        if (styleOrderError || !styleOrderData) {
          console.error('Error fetching style order:', styleOrderError);
          colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-danger">Style order not found</div>';
          return;
        }
        
        // Fetch color variants
        const { data: colorVariants, error: colorError } = await supabase
          .from('color_variants')
          .select('*')
          .eq('style_order_id', styleOrderData.id)
          .order('created_at', { ascending: true });
        
        if (colorError) {
          console.error('Error fetching color variants:', colorError);
          colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-danger">Error loading colors</div>';
          return;
        }
        
        console.log('Color variants loaded for Add Form:', colorVariants);
        
        if (!colorVariants || colorVariants.length === 0) {
          colorCheckboxesContainer.innerHTML = '<div class="col-md-12 text-center text-muted">No color variants found</div>';
          return;
        }
        
        let checkboxesHTML = '';
        colorVariants.forEach((variant, index) => {
          const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
          const quantity = variant.quantity || 0;
          const colorId = `addFormColor_${variant.id || index}`;
          
          checkboxesHTML += `
            <div class="col-md-4 mb-2">
              <div class="form-check">
                <input class="form-check-input add-form-color-checkbox" type="checkbox" id="${colorId}" 
                       data-quantity="${quantity}" onchange="updateAddFormSelectedColors()">
                <label class="form-check-label" for="${colorId}">
                  ${colorName} (${quantity.toLocaleString()} pcs)
                </label>
              </div>
            </div>
          `;
        });
        
        colorCheckboxesContainer.innerHTML = checkboxesHTML;
        
        const finishedColorSelect = document.getElementById('addFormFinishedColor');
        if (finishedColorSelect) {
          let dropdownOptions = '<option value="">Select color...</option>';
          colorVariants.forEach((variant, index) => {
            const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
            dropdownOptions += `<option value="${colorName}">${colorName}</option>`;
          });
          finishedColorSelect.innerHTML = dropdownOptions;
        }
        
        // Populate the add form colorway dropdown
        const addFormColorwaySelect = document.getElementById('addFormColorway');
        if (addFormColorwaySelect) {
          let colorwayOptions = '<option value="">Select colorway...</option>';
          colorVariants.forEach((variant, index) => {
            const colorName = variant.name || variant.color_name || `Color ${index + 1}`;
            const quantity = variant.quantity || 0;
            const colorwayValue = `${colorName.toLowerCase().replace(/\s+/g, '-')}-${quantity}`;
            colorwayOptions += `<option value="${colorwayValue}">${colorName} (${quantity.toLocaleString()} pcs)</option>`;
          });
          colorwayOptions += '<option value="custom">Custom Colorway</option>';
          addFormColorwaySelect.innerHTML = colorwayOptions;
          console.log('Add Form colorway dropdown populated with current style colors:', colorVariants.length);
        }
        
        console.log('Add Form color checkboxes and dropdown generated successfully');
        
        updateAddFormSelectedColors();
        calculateAddFormProcessSummary();
        
      } catch (error) {
        console.error('Error in loadColorVariantsForAddForm:', error);
        document.getElementById('addFormColorCheckboxes').innerHTML = '<div class="col-md-12 text-center text-danger">Failed to load colors</div>';
      }
    }
    
    function updateAddFormSelectedColors() {
      const selectedCheckboxes = document.querySelectorAll('.add-form-color-checkbox:checked');
      const selectedQuantitySpan = document.getElementById('addFormSelectedQuantity');
      let totalQuantity = 0;
      
      selectedCheckboxes.forEach(checkbox => {
        const quantity = parseInt(checkbox.dataset.quantity) || 0;
        totalQuantity += quantity;
      });
      
      if (selectedQuantitySpan) {
        selectedQuantitySpan.textContent = totalQuantity.toLocaleString();
      }
      
      calculateAddFormProcessSummary();
    }
    
    function updateAddFormFinishedFabricCalculations() {
      calculateAddFormProcessSummary();
    }
    
    function updateColorwayDisplay() {
      try {
        const selectAllCheckbox = document.getElementById('selectAllColors');
        const colorwayInput = document.getElementById('colorway');
        const selectedCheckboxes = document.querySelectorAll('.color-checkbox:checked');
        
        if (selectAllCheckbox && selectAllCheckbox.checked) {
          if (colorwayInput) {
            colorwayInput.value = 'All Colors (10,000 pcs)';
          }
        } else if (selectedCheckboxes.length > 0) {
          const selectedColors = Array.from(selectedCheckboxes).map(cb => cb.value);
          // Calculate total quantity from selected colors
          let totalQuantity = 0;
          selectedCheckboxes.forEach(checkbox => {
            const quantity = parseInt(checkbox.dataset.quantity) || 0;
            totalQuantity += quantity;
          });
          
          if (colorwayInput) {
            colorwayInput.value = `${selectedColors.join(', ')} (${totalQuantity.toLocaleString()} pcs)`;
          }
        } else {
          if (colorwayInput) {
            colorwayInput.value = '';
          }
        }
        
        // Trigger process summary recalculation when colorway changes
        calculateProcessSummary();
      } catch (error) {
        console.error('Error updating colorway display:', error);
      }
    }
    
    // Get fabric details from BOM table
    function getFabricDetailsFromBOM() {
      try {
        console.log('🔍 Getting fabric details from BOM table...');
        
        const bomTableBody = document.getElementById('materialsTableBody');
        if (!bomTableBody) {
          console.log('⚠️ BOM table body not found');
          return [];
        }
        
        const rows = bomTableBody.getElementsByTagName('tr');
        const fabricDetails = [];
        
        console.log(`📊 Found ${rows.length} rows in BOM table`);
        
        // Also check if table has any data at all
        console.log('📋 First few rows content:');
        for (let i = 0; i < Math.min(3, rows.length); i++) {
          const row = rows[i];
          const cells = row.getElementsByTagName('td');
          if (cells.length > 0) {
            console.log(`Row ${i} - Type: "${cells[0]?.textContent?.trim()}" - Details: "${cells[11]?.textContent?.trim()}"`);
          }
        }
        
        Array.from(rows).forEach((row, index) => {
          const cells = row.getElementsByTagName('td');
          console.log(`🔍 Row ${index}: Found ${cells.length} cells`);
          
          if (cells.length >= 13) {
            // Extract fabric information from BOM table row
            const fabricInfo = {
              type: cells[0]?.textContent?.trim() || 'Material',
              itemGroup: cells[1]?.textContent?.trim() || 'N/A',
              materialType: cells[2]?.textContent?.trim() || 'N/A',
              color: cells[3]?.textContent?.trim() || 'N/A',
              width: cells[4]?.textContent?.trim() || 'N/A',
              consumption: cells[5]?.textContent?.trim() || '0',
              unit: cells[6]?.textContent?.trim() || 'N/A',
              rate: cells[7]?.textContent?.trim() || '0',
              buffer: cells[8]?.textContent?.trim() || '0%',
              cost: cells[9]?.textContent?.trim() || '₹0',
              supplier: cells[10]?.textContent?.trim() || 'N/A',
              fabricFullName: cells[11]?.textContent?.trim() || 'N/A', // This is the Fabric Details column
              fabricDetails: cells[11]?.textContent?.trim() || 'N/A' // Same as fabricFullName for clarity
            };
            
            console.log(`📦 Row ${index} fabric info:`, fabricInfo);
            
            // Only add if it's a fabric type and has valid fabric details
            if (fabricInfo.type.includes('FABRIC') && fabricInfo.fabricDetails !== 'N/A') {
              fabricDetails.push(fabricInfo);
              console.log('✅ Added fabric to list:', fabricInfo.fabricDetails);
            } else if (fabricInfo.type.includes('FABRIC') && fabricInfo.fabricDetails !== 'N/A') {
              // Also add if type contains FABRIC but case might be different
              fabricDetails.push(fabricInfo);
              console.log('✅ Added fabric (case-insensitive):', fabricInfo.fabricDetails);
            } else if (fabricInfo.fabricDetails !== 'N/A' && fabricInfo.fabricDetails.length > 5) {
              // Fallback: add any item with substantial fabric details
              fabricDetails.push(fabricInfo);
              console.log('✅ Added fallback fabric:', fabricInfo.fabricDetails);
            } else {
              console.log(`⏭️ Skipped row ${index} - Type: "${fabricInfo.type}", Details: "${fabricInfo.fabricDetails}"`);
            }
          } else {
            console.log(`⚠️ Row ${index} has only ${cells.length} cells, expected 13`);
          }
        });
        
        console.log(`✅ Found ${fabricDetails.length} fabric items in BOM table`);
        return fabricDetails;
        
      } catch (error) {
        console.error('❌ Error getting fabric details from BOM:', error);
        return [];
      }
    }
    
    // Populate Final Fabric Output dropdown with existing fabric details
    function populateFinalFabricOutputDropdown() {
      try {
        console.log('🔧 Populating Final Fabric Output dropdown...');
        
        const finalFabricOutputField = document.getElementById('finishedFabricName');
        if (!finalFabricOutputField) {
          console.error('❌ finishedFabricName field not found!');
          return;
        }
        
        // Get fabric items from BOM table first, then fall back to global fabric items
        const bomFabricDetails = getFabricDetailsFromBOM();
        const globalFabricItems = window.fabricItems || [];
        
        // Combine BOM fabrics with global fabric items, prioritizing BOM fabrics
        let allFabricItems = [];
        
        // Add fabrics from BOM table
        bomFabricDetails.forEach(bomFabric => {
          allFabricItems.push({
            id: 'BOM-' + bomFabric.fabricDetails.replace(/\s+/g, '-'),
            fabric: bomFabric.fabricDetails,
            name: bomFabric.fabricDetails,
            source: 'BOM',
            details: bomFabric
          });
        });
        
        // Add fabrics from global items if not already added from BOM
        globalFabricItems.forEach(item => {
          const exists = allFabricItems.some(fabric => fabric.fabric === item.fabric || fabric.name === item.name);
          if (!exists) {
            allFabricItems.push({
              ...item,
              source: 'Global'
            });
          }
        });
        
        if (allFabricItems.length === 0) {
          console.log('⚠️ No fabric items found to populate dropdown');
          return;
        }
        
        // Clear existing options
        finalFabricOutputField.innerHTML = '';
        
        // Create options for each fabric item with only the fabric name
        allFabricItems.forEach(item => {
          // Create option element
          const option = document.createElement('option');
          option.value = item.id || item.code || 'FABRIC-' + Math.random().toString(36).substr(2, 9);
          option.textContent = item.fabric || item.name || 'Unknown Fabric';
          
          // Add data attributes for BOM source if applicable
          if (item.source === 'BOM') {
            option.setAttribute('data-source', 'BOM');
            option.setAttribute('data-details', JSON.stringify(item.details));
          }
          
          // Add to dropdown
          finalFabricOutputField.appendChild(option);
        });
        
        console.log(`✅ Final Fabric Output dropdown populated with ${allFabricItems.length} fabric options`);
        
      } catch (error) {
        console.error('❌ Error populating Final Fabric Output dropdown:', error);
      }
    }

    // Initialize fabric dropdown with proper DOM readiness check
    function initializeFabricDropdown() {
      try {
        // Wait a bit for DOM to be ready if needed
        setTimeout(() => {
          const finalFabricOutputField = document.getElementById('finishedFabricName');
          if (finalFabricOutputField) {
            console.log('✅ finishedFabricName field found, populating dropdown...');
            populateFinalFabricOutputDropdown();
            
            // Add event listener if not already added
            if (!finalFabricOutputField.hasAttribute('data-listener-added')) {
              finalFabricOutputField.addEventListener('change', displaySelectedFabricDetails);
              finalFabricOutputField.setAttribute('data-listener-added', 'true');
              console.log('✅ Event listener added to fabric dropdown');
            }
          } else {
            console.log('⏳ finishedFabricName field not found yet, retrying...');
            // Retry after a short delay
            setTimeout(initializeFabricDropdown, 500);
          }
        }, 100);
      } catch (error) {
        console.error('❌ Error initializing fabric dropdown:', error);
      }
    }
    function displaySelectedFabricDetails() {
      try {
        const finalFabricOutputField = document.getElementById('finishedFabricName');
        if (!finalFabricOutputField) return;
        
        const selectedOption = finalFabricOutputField.options[finalFabricOutputField.selectedIndex];
        if (!selectedOption) return;
        
        // Get fabric details from data attributes
        const fabricDetails = selectedOption.getAttribute('data-details');
        const source = selectedOption.getAttribute('data-source');
        
        // Find or create a field to display fabric details
        let fabricDetailsField = document.getElementById('selected_fabric_details');
        if (!fabricDetailsField) {
          // Create the field if it doesn't exist
          const fieldContainer = document.createElement('div');
          fieldContainer.className = 'col-md-12 mb-3';
          fieldContainer.innerHTML = `
            <label for="selected_fabric_details" class="form-label">Selected Fabric Details</label>
            <textarea class="form-control bg-light" id="selected_fabric_details" rows="3" readonly placeholder="Fabric details will appear here..."></textarea>
            <small class="text-muted">Complete fabric information from BOM table</small>
          `;
          
          // Insert after the fabric type field
          finalFabricOutputField.parentNode.parentNode.insertBefore(fieldContainer, finalFabricOutputField.parentNode.nextSibling);
          fabricDetailsField = document.getElementById('selected_fabric_details');
        }
        
        if (fabricDetails && source === 'BOM') {
          // Parse and display BOM fabric details
          const details = JSON.parse(fabricDetails);
          const formattedDetails = `
Type: ${details.type}
Item Group: ${details.itemGroup}
Material Type: ${details.materialType}
Color: ${details.color}
Width: ${details.width}
Consumption: ${details.consumption} ${details.unit}
Rate: ${details.rate}
Buffer: ${details.buffer}
Supplier: ${details.supplier}
Full Details: ${details.fabricFullName}
          `.trim();
          
          fabricDetailsField.value = formattedDetails;
          console.log('📋 Displayed BOM fabric details:', formattedDetails);
        } else {
          // For non-BOM fabrics, show basic info
          fabricDetailsField.value = `Fabric: ${selectedOption.textContent}\nSource: ${source || 'Global'}`;
        }
        
      } catch (error) {
        console.error('❌ Error displaying fabric details:', error);
      }
    }
    function updateFabricFullName() {
      try {
        console.log('Updating fabric full name...');
        
        // Get all fabric detail values
        const fabricGroup = document.getElementById('fabricGroup')?.value || '';
        const composition = document.getElementById('composition')?.value || '';
        const count = document.getElementById('count')?.value || '';
        const construction = document.getElementById('construction')?.value || '';
        const width = document.getElementById('width')?.value || '';
        const gsm = document.getElementById('gsm')?.value || '';
        const color = document.getElementById('materialColor')?.value || '';
        const description = document.getElementById('description')?.value || '';
        
        // Build fabric full name array
        const fullName = [];
        if (fabricGroup) fullName.push(fabricGroup);
        if (composition) fullName.push(composition);
        if (count) fullName.push(count);
        if (construction) fullName.push(construction);
        if (width) fullName.push(`${width}"`);
        if (color) fullName.push(color);
        if (gsm) fullName.push(`${gsm} GSM`);
        if (description) fullName.push(description);
        
        console.log('Full name array before join:', fullName);
        
        const finalName = fullName.join(' ');
        console.log('Generated fabric full name:', finalName);
        
        // Set the generated full name to the fabric_full_name field
        const fabricFullNameField = document.getElementById('fabric_full_name');
        if (fabricFullNameField) {
          fabricFullNameField.value = finalName;
          console.log('Fabric full name updated successfully!');
        } else {
          console.error('fabric_full_name field not found!');
        }
        
        // Also update the Final Fabric Type field with only the fabric group/name
        const finalFabricTypeField = document.getElementById('finalFabricType');
        if (finalFabricTypeField) {
          finalFabricTypeField.value = fabricGroup || '';
          console.log('Final Fabric Type field updated successfully!');
        } else {
          console.error('finalFabricType field not found!');
        }
        
        // Populate the Final Fabric Output dropdown with existing fabric details
        // populateFinalFabricOutputDropdown();
        
        // Add event listener to display fabric details when selection changes
        // const finalFabricOutputField = document.getElementById('finishedFabricName');
        // if (finalFabricOutputField) {
        //   finalFabricOutputField.addEventListener('change', displaySelectedFabricDetails);
        // }
        
      } catch (error) {
        console.error('❌ Error updating fabric full name:', error);
      }
    }
    
    // Multi-Step Process Management Functions
    // Reusing processStepCounter from above (line 15765)
    let processSteps = [];
    
    function addProcessStep() {
      processStepCounter++;
      const stepId = `process_${processStepCounter}`;
      
      const processStepHTML = `
        <div class="card mb-3 process-step-card" id="${stepId}">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h6 class="mb-0">Process Step ${processStepCounter}</h6>
            <button type="button" class="btn btn-sm btn-outline-danger" onclick="removeProcessStep('${stepId}')">
              <i class="fas fa-trash"></i> Remove
            </button>
          </div>
          <div class="card-body">
            <div class="row">
              <div class="col-md-4 mb-3">
                <label class="form-label">Process Name *</label>
                <select class="form-select process-name" onchange="updateProcessName('${stepId}')">
                  <option value="">Select process...</option>
                  <option value="Dyeing">Dyeing</option>
                  <option value="Bleaching">Bleaching</option>
                  <option value="Printing">Printing</option>
                  <option value="Finishing">Finishing</option>
                  <option value="Washing">Washing</option>
                  <option value="Mercerizing">Mercerizing</option>
                  <option value="Calendering">Calendering</option>
                  <option value="Singeing">Singeing</option>
                </select>
              </div>
              <div class="col-md-3 mb-3">
                <label class="form-label">Processor Vendor *</label>
                <select class="form-select processor-vendor" onchange="calculateProcessSummary()">
                  <option value="">Select processor...</option>
                  <option value="processor1">Processor 1</option>
                  <option value="processor2">Processor 2</option>
                  <option value="processor3">Processor 3</option>
                </select>
              </div>
              <div class="col-md-2 mb-3">
                <label class="form-label">Processing Rate/Unit *</label>
                <input type="number" class="form-control processing-rate" step="0.01" placeholder="e.g., 25.00" onchange="calculateProcessSummary()">
              </div>
              <div class="col-md-3 mb-3">
                <label class="form-label">Currency</label>
                <select class="form-select currency" onchange="calculateProcessSummary()">
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
            </div>
            <div class="row">
              <div class="col-md-3 mb-3">
                <label class="form-label">Input Quantity (meters) *</label>
                <input type="number" class="form-control input-quantity" step="0.01" placeholder="e.g., 1000" onchange="calculateProcessSummary()">
              </div>
              <div class="col-md-3 mb-3">
                <label class="form-label">Output Quantity (meters) *</label>
                <input type="number" class="form-control output-quantity" step="0.01" placeholder="e.g., 950" onchange="calculateProcessSummary()">
              </div>
              <div class="col-md-3 mb-3">
                <label class="form-label">Processing Loss %</label>
                <input type="number" class="form-control processing-loss" step="0.1" placeholder="e.g., 5" onchange="calculateProcessSummary()">
              </div>
              <div class="col-md-3 mb-3">
                <label class="form-label">Processing Time (days)</label>
                <input type="number" class="form-control processing-time" placeholder="e.g., 3">
              </div>
            </div>
            <div class="row">
              <div class="col-md-12 mb-3">
                <label class="form-label">Process Remarks</label>
                <textarea class="form-control process-remarks" rows="2" placeholder="Any specific requirements for this process..."></textarea>
              </div>
            </div>
          </div>
        </div>
      `;
      
      document.getElementById('processSteps').insertAdjacentHTML('beforeend', processStepHTML);
      
      // Add to process steps array
      processSteps.push({
        id: stepId,
        stepNumber: processStepCounter
      });
      
      console.log(`✅ Process step ${processStepCounter} added`);
    }
    
    function removeProcessStep(stepId) {
      const element = document.getElementById(stepId);
      if (element) {
        element.remove();
        
        // Remove from process steps array
        processSteps = processSteps.filter(step => step.id !== stepId);
        
        calculateProcessSummary();
        console.log(`✅ Process step ${stepId} removed`);
      }
    }
    
    function updateProcessName(stepIdOrElement) {
      if (!stepIdOrElement) {
        console.error('stepIdOrElement is not provided');
        return;
      }
      
      let selectElement, cardHeader;
      
      // Check if it's an HTML element (select) or a string ID
      if (typeof stepIdOrElement === 'object' && stepIdOrElement.tagName === 'SELECT') {
        // It's a select element
        selectElement = stepIdOrElement;
        const processStep = selectElement.closest('.process-step');
        if (processStep) {
          cardHeader = processStep.querySelector('.card-header h6');
        }
      } else {
        // It's a string ID
        const stepId = stepIdOrElement;
        selectElement = document.querySelector(`#${stepId} .process-name`);
        cardHeader = document.querySelector(`#${stepId} .card-header h6`);
      }
      
      if (selectElement && cardHeader) {
        const processName = selectElement.value;
        let stepNumber;
        
        if (typeof stepIdOrElement === 'object') {
          // Get step ID from the process step element
          const processStep = selectElement.closest('.process-step');
          if (processStep) {
            stepNumber = processSteps.find(step => step.id === processStep.id)?.stepNumber;
          }
        } else {
          // It's a string ID
          stepNumber = processSteps.find(step => step.id === stepIdOrElement)?.stepNumber;
        }
        
        if (processName) {
          cardHeader.textContent = `Process Step ${stepNumber || '?'}: ${processName}`;
        } else {
          cardHeader.textContent = `Process Step ${stepNumber || '?'}`;
        }
      }
    }
    
    // Function to update finished fabric calculations based on color
    function updateFinishedFabricCalculations() {
      const colorSelectionElement = document.getElementById('colorSelectionForCalculation');
      const colorSelectionInfoDisplay = document.getElementById('colorSelectionInfoDisplay');
      const calculateForAllColors = document.getElementById('calculateForAllColors')?.checked || false;
      
      if (!colorSelectionElement || !colorSelectionInfoDisplay) {
        console.warn('Color selection elements not found');
        return;
      }
      
      if (calculateForAllColors) {
        // Show information for all colors mode
        colorSelectionInfoDisplay.innerHTML = `
          <div class="alert alert-info mt-2">
            <strong>📊 All Colors Mode</strong><br>
            <small>Using average factors for all colors: White, Black, Red, Navy, Grey</small><br>
            <small>Average dyeing cost factor: 1.28</small><br>
            <small>Average processing time factor: 1.24</small><br>
            <small>Average wastage factor: 11.0%</small>
          </div>
        `;
        colorSelectionInfoDisplay.style.display = 'block';
        console.log('📊 Displaying average color factors for all colors');
      } else {
        const selectedColor = colorSelectionElement.value;
        
        if (selectedColor) {
          // Get color-specific factors
          const colorFactors = getColorFactors(selectedColor);
          
          // Display color information
          colorSelectionInfoDisplay.innerHTML = `
            <div class="alert alert-info mt-2">
              <strong>🎨 ${selectedColor} Color Factors:</strong><br>
              <small>Dyeing Cost Factor: ${colorFactors.dyeingCost.toFixed(2)}</small><br>
              <small>Processing Time Factor: ${colorFactors.processingTime.toFixed(2)}</small><br>
              <small>Wastage Factor: ${(colorFactors.wastage * 100).toFixed(1)}%</small>
            </div>
          `;
          colorSelectionInfoDisplay.style.display = 'block';
          
          console.log(`🎨 Updated finished fabric calculations for ${selectedColor}:`, colorFactors);
        } else {
          colorSelectionInfoDisplay.style.display = 'none';
          console.log('No color selected, hiding color info');
        }
      }
      
      // Trigger process summary recalculation
      calculateProcessSummary();
    }
    
    // Function to toggle color selection for calculation
    function toggleColorSelectionForCalculation() {
      const calculateForAllColorsCheckbox = document.getElementById('calculateForAllColors');
      const colorSelectionSelect = document.getElementById('colorSelectionForCalculation');
      
      if (!calculateForAllColorsCheckbox || !colorSelectionSelect) {
        console.warn('Color selection toggle elements not found');
        return;
      }
      
      const isAllColorsSelected = calculateForAllColorsCheckbox.checked;
      
      if (isAllColorsSelected) {
        // Disable individual color selection when "all colors" is checked
        colorSelectionSelect.disabled = true;
        colorSelectionSelect.value = '';
        console.log('📊 All colors mode enabled - individual color selection disabled');
      } else {
        // Enable individual color selection when "all colors" is unchecked
        colorSelectionSelect.disabled = false;
        console.log('🎨 Individual color selection enabled');
      }
      
      // Update calculations
      updateFinishedFabricCalculations();
    }
    
    // Function to toggle colorway selection in Fabric Specifications
    function toggleColorwaySelection() {
      const selectAllColorsCheckbox = document.getElementById('selectAllColorsForColorway');
      const colorwaySelectionSelect = document.getElementById('colorwaySelection');
      
      if (!selectAllColorsCheckbox || !colorwaySelectionSelect) {
        console.warn('Colorway selection toggle elements not found');
        return;
      }
      
      const isAllColorsSelected = selectAllColorsCheckbox.checked;
      
      if (isAllColorsSelected) {
        // Disable individual color selection when "all colors" is checked
        colorwaySelectionSelect.disabled = true;
        colorwaySelectionSelect.value = '';
        console.log('📊 All colors mode enabled for colorway - individual color selection disabled');
      } else {
        // Enable individual color selection when "all colors" is unchecked
        colorwaySelectionSelect.disabled = false;
        console.log('🎨 Individual color selection enabled for colorway');
      }
      
      // Update fabric name and calculations
      updateFabricFullName();
    }
    
    // Alias function for backward compatibility
    function calculateFabric() {
      updateFabricCalculations();
    }
    
    function calculateProcessSummary() {
      console.log('?? Starting calculateProcessSummary...');
      
      // Check if fabric item modal is visible
      const fabricItemModal = document.getElementById('fabricItemModal');
      if (!fabricItemModal || fabricItemModal.style.display === 'none') {
        console.log('?? Fabric modal not visible, skipping calculation');
        return;
      }
      
      // Get the processCalculationSummary element first
      const processCalculationSummaryElement = document.getElementById('processCalculationSummary');
      if (!processCalculationSummaryElement) {
        console.error('?? processCalculationSummary element not found in DOM');
        return;
      }
      
      // Try to get elements with better error handling
      const consumptionElement = document.getElementById('consPc') || document.getElementById('finishedConsPc');
      const bufferPercentageElement = document.getElementById('bufferPercentage');
      const rateElement = document.getElementById('estimatedRate') || document.getElementById('processingRate') || document.getElementById('processRate');
      const colorSelectionElement = document.getElementById('colorSelectionForCalculation');
      const colorwaySelect = document.getElementById('colorway');
      const shrinkageElement = document.getElementById('shrinkagePercentage');
      
      console.log('?? Element availability:', {
        consumption: !!consumptionElement,
        bufferPercentage: !!bufferPercentageElement,
        rate: !!rateElement,
        colorSelection: !!colorSelectionElement,
        colorway: !!colorwaySelect,
        shrinkage: !!shrinkageElement,
        processCalculationSummary: !!processCalculationSummaryElement
      });
      
      try {
        console.log('?? Calculating process summary...');
        
        // Check if "Calculate for All Colors" is selected
        const calculateForAllColors = document.getElementById('calculateForAllColors')?.checked || false;
        const selectAllColors = calculateForAllColors; // Define selectAllColors variable
        
        // Get SAM value if available
        const samValue = parseFloat(document.getElementById('samValue')?.value) || 0;
        
        // Get fabric consumption and color - using available field IDs
        const consumptionElement = document.getElementById('consPc');
        const bufferPercentageElement = document.getElementById('bufferPercentage');
        const rateElement = document.getElementById('rate');
        const colorSelectionElement = document.getElementById('colorSelectionForCalculation');
        const colorwaySelect = document.getElementById('colorway');
        const shrinkageElement = document.getElementById('shrinkagePercentage');
        
        const consumption = parseFloat(consumptionElement?.value) || 0;
        const bufferPercentage = parseFloat(bufferPercentageElement?.value) || 0;
        const rate = parseFloat(rateElement?.value) || 0;
        const colorSelection = colorSelectionElement?.value || '';
        const shrinkagePercentage = parseFloat(shrinkageElement?.value) || 0;
        
        // Get colorway quantity
        let colorwayQuantity = 1000; // Default base quantity
        if (colorwaySelect && colorwaySelect.value) {
          const colorwayValue = colorwaySelect.value;
          if (colorwayValue.includes('all-colors-')) {
            colorwayQuantity = parseInt(colorwayValue.split('-')[2]) || 1000;
          } else if (colorwayValue !== 'custom') {
            const parts = colorwayValue.split('-');
            if (parts.length >= 2) {
              colorwayQuantity = parseInt(parts[parts.length - 1]) || 1000;
            }
          }
        }
        
        console.log('🎨 Colorway quantity extracted:', colorwayQuantity, 'from', colorwaySelect?.value);
        
        console.log('📊 Element availability:', {
          consumption: !!consumptionElement,
          bufferPercentage: !!bufferPercentageElement,
          rate: !!rateElement,
          colorSelection: !!colorSelectionElement
        });
        
        console.log('📊 Input values:', {
          consumption,
          bufferPercentage,
          rate,
          colorSelection,
          calculateForAllColors,
          samValue,
          shrinkagePercentage,
          colorwayQuantity
        });
        
        // Get color factors or use average for all colors
        let colorFactors;
        let colorDescription;
        
        if (calculateForAllColors) {
          // Calculate average factors for all colors
          const allColors = ['White', 'Black', 'Red', 'Navy', 'Grey'];
          let totalDyeingCost = 0;
          let totalProcessingTime = 0;
          let totalWastage = 0;
          
          allColors.forEach(color => {
            const factors = getColorFactors(color);
            totalDyeingCost += factors.dyeingCost;
            totalProcessingTime += factors.processingTime;
            totalWastage += factors.wastage;
          });
          
          colorFactors = {
            dyeingCost: totalDyeingCost / allColors.length,
            processingTime: totalProcessingTime / allColors.length,
            wastage: totalWastage / allColors.length
          };
          
          colorDescription = 'All Colors (Average Factors)';
          console.log('📊 Using average color factors for all colors:', colorFactors);
        } else {
          // Use specific color factors
          colorFactors = colorSelection ? getColorFactors(colorSelection) : { dyeingCost: 1.0, processingTime: 1.0, wastage: 0.05 };
          colorDescription = colorSelection || 'Default';
          console.log(`🎨 Using specific color factors for ${colorSelection}:`, colorFactors);
        }
        
        // Get greige fabric details
        const greigeShrinkage = parseFloat(document.getElementById('greigePurchaseShrinkage')?.value) || 0;
        const greigeWastage = parseFloat(document.getElementById('greigePurchaseWastage')?.value) || 0;
        const greigeBuffer = parseFloat(document.getElementById('greigePurchaseBuffer')?.value) || 0;
        const greigeRate = parseFloat(document.getElementById('greigePurchaseRate')?.value) || 0;
        
        // Calculate total processing costs
        let totalProcessingCost = 0;
        let totalProcessingLoss = 0;
        
        // Get all process steps
        const processStepElements = document.querySelectorAll('.process-step-card');
        processStepElements.forEach(stepElement => {
          const inputQuantity = parseFloat(stepElement.querySelector('.input-quantity')?.value) || 0;
          const outputQuantity = parseFloat(stepElement.querySelector('.output-quantity')?.value) || 0;
          const processingRate = parseFloat(stepElement.querySelector('.processing-rate')?.value) || 0;
          
          if (inputQuantity > 0) {
            // Apply color-based processing time factor to cost
            const adjustedProcessingRate = processingRate * colorFactors.processingTime;
            const stepCost = inputQuantity * adjustedProcessingRate;
            totalProcessingCost += stepCost;
            
            if (outputQuantity > 0) {
              const stepLoss = ((inputQuantity - outputQuantity) / inputQuantity) * 100;
              totalProcessingLoss += stepLoss;
            }
          }
        });
        
        // Calculate greige consumption (working backwards from finished fabric)
        // Include color-specific wastage in the calculation
        const consumptionWithBuffer = consumption * (1 + bufferPercentage / 100);
        const consumptionWithColorWastage = consumptionWithBuffer * (1 + colorFactors.wastage);
        
        const greigeWithWastage = consumptionWithColorWastage * (1 + greigeWastage / 100);
        const greigeWithShrinkage = greigeWithWastage * (1 + greigeShrinkage / 100);
        const greigeWithBuffer = greigeWithShrinkage * (1 + greigeBuffer / 100);
        
        const greigeConsumption = greigeWithBuffer;
        const greigeCost = greigeConsumption * greigeRate;
        
        // Apply color-based dyeing cost factor and include SAM calculation
        const adjustedTotalProcessingCost = totalProcessingCost * colorFactors.dyeingCost;
        
        // Calculate SAM-based cost if SAM value is provided
        let samCost = 0;
        if (samValue > 0) {
          // Assuming SAM rate is ₹2 per minute (this can be made configurable)
          const samRate = 2; // ₹2 per minute
          samCost = samValue * samRate;
          console.log(`📐 SAM Cost Calculation: ${samValue} minutes × ₹${samRate}/minute = ₹${samCost.toFixed(2)}`);
        }
        
        // User's specific calculation: 1000×1.5+7(5+2)×1605
        // Where: 1000 = base quantity, 1.5 = consumption, 7 = factor, (5+2) = shrinkage+buffer, 1605 = rate
        const userCalculation = colorwayQuantity * consumption + 7 * (shrinkagePercentage + bufferPercentage) * rate;
        
        // Also calculate the standard way for comparison
        const standardCalculation = colorwayQuantity * consumption * (1 + (shrinkagePercentage + bufferPercentage) / 100) * rate;
        
        const totalFabricCost = greigeCost + adjustedTotalProcessingCost + samCost;
        
        // Update calculation summary display
        const summaryHTML = `
          <div class="row">
            <div class="col-md-6">
              <h6 class="text-primary">Greige Consumption</h6>
              <p><strong>Greige Cons/Pc:</strong> ${greigeConsumption.toFixed(4)} meters/pc</p>
              <p><strong>Calculation:</strong> ${consumption} × (1 + ${bufferPercentage}% buffer) × (1 + ${(colorFactors.wastage * 100).toFixed(1)}% wastage) × (1 + ${greigeWastage}% wastage) × (1 + ${greigeShrinkage}% shrinkage) × (1 + ${greigeBuffer}% buffer) = ${greigeConsumption.toFixed(4)} meters/pc</p>
              <p class="text-info"><strong>Color Mode:</strong> ${colorDescription}</p>
              <p class="text-info"><strong>Color Factors Applied:</strong> Cost ×${colorFactors.dyeingCost.toFixed(2)}, Wastage ${(colorFactors.wastage * 100).toFixed(1)}%, Processing Time ×${colorFactors.processingTime.toFixed(2)}</p>
            </div>
            <div class="col-md-6">
              <h6 class="text-success">Processing Details</h6>
              <p><strong>Number of Processes:</strong> ${processStepElements.length}</p>
              <p><strong>Base Processing Cost:</strong> ${totalProcessingCost.toFixed(2)}</p>
              ${colorFactors.dyeingCost !== 1.0 ? `<p><strong>Color-Adjusted Cost:</strong> ${adjustedTotalProcessingCost.toFixed(2)} (factor ×${colorFactors.dyeingCost.toFixed(2)})</p>` : ''}
              ${samValue > 0 ? `<p><strong>SAM Cost:</strong> ${samCost.toFixed(2)} (${samValue} minutes × ${samRate}/min)</p>` : ''}
              <p><strong>Average Processing Loss:</strong> ${processStepElements.length > 0 ? (totalProcessingLoss / processStepElements.length).toFixed(2) : 0}%</p>
              ${selectAllColors ? '<p class="text-warning"><strong>Note:</strong> Calculations use average factors for all colors</p>' : ''}
            </div>
          </div>
          <hr>
          <div class="row">
            <div class="col-md-4">
              <h6 class="text-warning">Greige Purchase</h6>
              <p><strong>Cons/Pc:</strong> ${greigeConsumption.toFixed(4)} meters</p>
              <p><strong>Buffer %:</strong> ${greigeBuffer}%</p>
              <p><strong>Rate:</strong> ${greigeRate.toFixed(2)}/meter</p>
              <p><strong>Total Cost:</strong> ${greigeCost.toFixed(2)}</p>
            </div>
            <div class="col-md-4">
              <h6 class="text-info">Processed Fabric</h6>
              <p><strong>Cons/Pc:</strong> ${consumption.toFixed(4)} meters</p>
              <p><strong>Buffer %:</strong> ${bufferPercentage}%</p>
              <p><strong>Color Mode:</strong> ${colorDescription}</p>
              <p><strong>Processing Cost:</strong> ${adjustedTotalProcessingCost.toFixed(2)}</p>
            </div>
            <div class="col-md-4">
              <h6 class="text-danger">Combined Fabric Cost</h6>
              <p><strong>Greige Cost:</strong> ${greigeCost.toFixed(2)}</p>
              <p><strong>Processing Cost:</strong> ${adjustedTotalProcessingCost.toFixed(2)}</p>
              ${samValue > 0 ? `<p><strong>SAM Cost:</strong> ${samCost.toFixed(2)}</p>` : ''}
              <p><strong>Total Cost:</strong> <strong> ${totalFabricCost.toFixed(2)}</strong></p>
              <p><strong>Cost/Pc:</strong> ${totalFabricCost.toFixed(4)}/pc</p>
            </div>
          </div>
          <hr>
          <div class="row">
            <div class="col-md-12">
              <h6 class="text-success">?? Finished Fabric Name Calculation</h6>
              <div class="alert alert-info">
                <p><strong>Colorway Quantity:</strong> ${colorwayQuantity} pcs</p>
                <p><strong>Finished Cons/Pc:</strong> ${consumption}</p>
                <p><strong>Shrinkage %:</strong> ${shrinkagePercentage}%</p>
                <p><strong>Buffer %:</strong> ${bufferPercentage}%</p>
                <p><strong>Rate:</strong> ${rate}</p>
                <hr>
                <p><strong>User Formula:</strong> ${colorwayQuantity} × ${consumption} + 7(${shrinkagePercentage} + ${bufferPercentage}) × ${rate}</p>
                <p><strong>?? User Calculation:</strong> <strong>${userCalculation.toFixed(2)}</strong></p>
                <p><strong>?? Standard Calculation:</strong> ${standardCalculation.toFixed(2)}</p>
                <p class="text-muted"><small>Formula: Quantity × Consumption × (1 + (Shrinkage+Buffer)/100) × Rate</small></p>
              </div>
            </div>
          </div>
        `;
        
        // Update the DOM element
        processCalculationSummaryElement.innerHTML = summaryHTML;
        
        console.log('?? Process summary calculated successfully', {
          userCalculation,
          standardCalculation,
          colorwayQuantity,
          consumption,
          shrinkagePercentage,
          bufferPercentage,
          rate
        });
        
      } catch (error) {
        console.error('❌ Error calculating process summary:', error);
        console.error('❌ Error stack:', error.stack);
        
        // Try to show error message to user
        const processCalculationSummaryElement = document.getElementById('processCalculationSummary');
        if (processCalculationSummaryElement) {
          processCalculationSummaryElement.innerHTML = `
            <div class="alert alert-danger">
              <h6>❌ Error in Process Calculation</h6>
              <p>${error.message}</p>
              <small>Please check the console for more details.</small>
            </div>
          `;
        }
      }
    }
    
    // Global error handler for debugging
    window.addEventListener('error', function(event) {
      console.error('Global JavaScript Error:', {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        error: event.error?.stack || event.error
      });
    });
    
    // Test function to check if all required elements are available
    function testProcessCalculationElements() {
      console.log('Testing process calculation elements...');
      
      const requiredElements = [
        'processCalculationSummary'
      ];
      
      // Optional elements that may or may not exist
      const optionalElements = [
        'colorway',         // New calculation field ID
        'qtyOverride',      // New calculation field ID
        'calculateForAllColors',
        'colorSelectionForCalculation',
        'calculationMethod',
        'priorityLevel',
        'finishedConsPc',
        'shrinkage',
        'buffer',
        'processingRate',
        'samValue'
      ];
      
      const results = {
        required: {},
        optional: {},
        allRequiredAvailable: true
      };
      
      // Check required elements
      requiredElements.forEach(elementId => {
        const element = document.getElementById(elementId);
        results.required[elementId] = !!element;
        if (!element) {
          results.allRequiredAvailable = false;
          console.warn(`Required element not found: ${elementId}`);
        } else {
          console.log(`Required element found: ${elementId}`);
        }
      });
      
      // Check optional elements
      optionalElements.forEach(elementId => {
        const element = document.getElementById(elementId);
        results.optional[elementId] = !!element;
        if (element) {
          console.log(`Optional element found: ${elementId}`);
        } else {
          console.info(`Optional element not found: ${elementId}`);
        }
      });
      
      // Additional checks for form elements (only if they exist)
      const additionalChecks = {
        'calculateForAllColors_checked': () => {
          const elem = document.getElementById('calculateForAllColors');
          return elem && typeof elem.checked !== 'undefined';
        }
      };
      
      const additionalResults = {};
      Object.keys(additionalChecks).forEach(checkName => {
        try {
          additionalResults[checkName] = additionalChecks[checkName]();
          if (!additionalResults[checkName]) {
            console.warn(`Required additional check failed: ${checkName}`);
            results.allRequiredAvailable = false;
          } else {
            console.log(`Required additional check passed: ${checkName}`);
          }
        } catch (error) {
          console.warn(`Additional check error for ${checkName}:`, error);
          additionalResults[checkName] = false;
          results.allRequiredAvailable = false;
        }
      });
      
      // Check values for calculation fields
      const valueChecks = {
        'colorway_value': () => document.getElementById('colorway')?.value || 'NOT_FOUND',
        'qtyOverride_value': () => document.getElementById('qtyOverride')?.value || 'NOT_FOUND',
        'calculationMethod_value': () => document.getElementById('calculationMethod')?.value || 'NOT_FOUND',
        'priorityLevel_value': () => document.getElementById('priorityLevel')?.value || 'NOT_FOUND',
        'consPc_value': () => document.getElementById('consPc')?.value || 'NOT_FOUND',
        'bufferPercentage_value': () => document.getElementById('bufferPercentage')?.value || 'NOT_FOUND',
        'rate_value': () => document.getElementById('rate')?.value || 'NOT_FOUND',
        'samValue_value': () => document.getElementById('samValue')?.value || 'NOT_FOUND',
        'calculateForAllColors': () => document.getElementById('calculateForAllColors')?.checked || 'NOT_FOUND'
      };
      
      const valueResults = {};
      Object.keys(valueChecks).forEach(checkName => {
        try {
          valueResults[checkName] = valueChecks[checkName]();
          if (valueResults[checkName] !== 'NOT_FOUND') {
            console.log(`Optional additional check passed: ${checkName}`);
          } else {
            console.info(`Optional additional check failed: ${checkName}`);
          }
        } catch (error) {
          console.warn(`Value check error for ${checkName}:`, error);
          valueResults[checkName] = 'ERROR';
        }
      });
      
      console.log('Element availability test results:', results);
      console.log('Additional check results:', additionalResults);
      console.log('Value check results:', valueResults);
      console.log('Complete test results:', {
        ...results,
        additional: additionalResults,
        values: valueResults
      });
      
      console.log(`Final result - All required elements available: ${results.allRequiredAvailable}`);
      
      return {
        ...results,
        additional: additionalResults,
        values: valueResults,
        allRequiredAvailable: results.allRequiredAvailable
      };
    }
    
    // Manual test function that can be called from console
    window.debugProcessCalculation = function() {
      console.log('Starting manual debug of process calculation...');
      
      console.log('Step 1: Testing element availability...');
      const elementsTest = testProcessCalculationElements();
      
      // Test getting values from the new calculation fields
      console.log('Testing calculation field values:');
      const testValues = {
        'colorway': document.getElementById('colorway')?.value || 'NOT_FOUND',
        'qtyOverride': document.getElementById('qtyOverride')?.value || 'NOT_FOUND',
        'calculationMethod': document.getElementById('calculationMethod')?.value || 'NOT_FOUND',
        'priorityLevel': document.getElementById('priorityLevel')?.value || 'NOT_FOUND',
        'consPc': document.getElementById('consPc')?.value || 'NOT_FOUND',
        'bufferPercentage': document.getElementById('bufferPercentage')?.value || 'NOT_FOUND',
        'rate': document.getElementById('rate')?.value || 'NOT_FOUND',
        'samValue': document.getElementById('samValue')?.value || 'NOT_FOUND',
        'calculateForAllColors': document.getElementById('calculateForAllColors')?.checked || 'NOT_FOUND'
      };
      console.log('📊 Current field values:', testValues);
      
      if (elementsTest) {
        console.log('✅ All elements available. Proceeding with test calculation...');
        
        // Test the calculation logic
        console.log('🧮 Testing calculation logic...');
        const testCalculation = {
          colorway: document.getElementById('colorway')?.value || 'Test Colorway',
          qtyOverride: document.getElementById('qtyOverride')?.value || '100',
          calculationMethod: document.getElementById('calculationMethod')?.value || 'standard',
          priorityLevel: document.getElementById('priorityLevel')?.value || 'normal',
          consPc: parseFloat(document.getElementById('consPc')?.value) || 0.25,
          bufferPercentage: parseFloat(document.getElementById('bufferPercentage')?.value) || 3,
          rate: parseFloat(document.getElementById('rate')?.value) || 8,
          samValue: parseFloat(document.getElementById('samValue')?.value) || 15,
          calculateForAllColors: document.getElementById('calculateForAllColors')?.checked || false
        };
        console.log('📊 Current field values:', testCalculation);
        
        // Try to trigger calculateProcessSummary manually
        try {
          calculateProcessSummary();
          console.log('✅ calculateProcessSummary executed successfully');
        } catch (error) {
          console.error('❌ calculateProcessSummary failed:', error);
        }
      } else {
        console.error('❌ Cannot proceed with calculation - missing elements');
      }
      
      console.log('🔍 Debug complete. Check above logs for details.');
    };
    
    // Auto-test function that runs on page load
    window.autoTestProcessCalculation = function() {
      console.log('🤖 Running auto-test on page load...');
      
      // Wait for DOM to be fully loaded
      setTimeout(() => {
        debugProcessCalculation();
      }, 1000);
    };
    
    // Enhanced fabric calculation function with available fields
    function updateFabricCalculations() {
      console.log('🧮 Updating fabric calculations with available fields...');
      
      try {
        // Get all calculation field values
        const colorway = document.getElementById('colorway')?.value || '';
        const qtyOverride = document.getElementById('qtyOverride')?.value || '';
        const calculationMethod = document.getElementById('calculationMethod')?.value || 'standard';
        const priorityLevel = document.getElementById('priorityLevel')?.value || 'normal';
        
        // Get greige fabric values (since finished fabric fields were removed)
        const consPc = parseFloat(document.getElementById('consPc')?.value) || 0;
        const bufferPercentage = parseFloat(document.getElementById('bufferPercentage')?.value) || 0;
        const rate = parseFloat(document.getElementById('rate')?.value) || 0;
        
        // Parse colorway to get quantity
        let baseQuantity = 0;
        if (colorway && colorway !== 'custom') {
          const match = colorway.match(/(\d+)$/);
          if (match) {
            baseQuantity = parseInt(match[1]);
          }
        }
        
        // Use override quantity if provided
        const finalQuantity = qtyOverride ? parseFloat(qtyOverride) : baseQuantity;
        
        // Apply calculation method factors
        const methodFactors = {
          'standard': 1.0,
          'optimized': 0.95,
          'conservative': 1.1,
          'custom': 1.0
        };
        
        const methodFactor = methodFactors[calculationMethod] || 1.0;
        
        // Apply priority level factors
        const priorityFactors = {
          'normal': 1.0,
          'high': 1.05,
          'urgent': 1.1,
          'express': 1.15
        };
        
        const priorityFactor = priorityFactors[priorityLevel] || 1.0;
        
        // Calculate total consumption with all factors
        const adjustedConsumption = consPc * methodFactor;
        const totalConsumption = (adjustedConsumption * finalQuantity * (1 + bufferPercentage/100));
        
        // Calculate total cost
        const totalCost = totalConsumption * rate * priorityFactor;
        
        // Update calculation preview
        updateCalculationPreview({
          colorway: colorway,
          quantity: finalQuantity,
          method: calculationMethod,
          priority: priorityLevel,
          totalConsumption: totalConsumption.toFixed(2),
          totalCost: totalCost.toFixed(2),
          methodFactor: methodFactor,
          priorityFactor: priorityFactor
        });
        
        console.log('✅ Fabric calculations updated:', {
          colorway,
          quantity: finalQuantity,
          method: calculationMethod,
          priority: priorityLevel,
          totalConsumption: totalConsumption.toFixed(2),
          totalCost: totalCost.toFixed(2)
        });
        
      } catch (error) {
        console.error('❌ Error updating fabric calculations:', error);
      }
    }
    
    // Update calculation preview table with processed item from finished fabric name
    function updateCalculationPreviewWithProcessedItem(fabricName) {
      try {
        console.log('Updating calculation preview with processed item:', fabricName);
        
        // Get form values for calculations
        const consumption = parseFloat(document.getElementById('consumption')?.value || 0);
        const shrinkage = parseFloat(document.getElementById('shrinkage')?.value || 0);
        const buffer = parseFloat(document.getElementById('buffer')?.value || 0);
        const wastage = parseFloat(document.getElementById('wastage')?.value || 0);
        const rate = parseFloat(document.getElementById('rate')?.value || 0);
        
        // Calculate total quantity with all factors
        const baseQty = consumption || 1;
        const shrinkageFactor = 1 + (shrinkage / 100);
        const bufferFactor = 1 + (buffer / 100);
        const wastageFactor = 1 + (wastage / 100);
        const totalQty = baseQty * shrinkageFactor * bufferFactor * wastageFactor;
        const totalValue = rate * totalQty;
        
        // Update the Greige Purchase table with processed item
        const tableBody = document.getElementById('greigePurchaseTableBody');
        if (tableBody) {
          tableBody.innerHTML = `
            <tr style="background: #e8f5e8;">
              <td style="padding: 12px; border: 1px solid #d1d5db; font-weight: 500;">${fabricName}</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; color: #059669; font-weight: 600;">Processed</td>
              <td style="padding: 12px; border: 1px solid #d1d5db;">Finished fabric after processing</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right;">${totalQty.toFixed(4)}</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right;">${rate > 0 ? 'Rs.' + rate.toFixed(2) : '0.00'}</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right; font-weight: 600; color: #dc2626;">${rate > 0 ? 'Rs.' + totalValue.toFixed(2) : 'Rs.0.00'}</td>
            </tr>
          `;
        }
        
        // Update summary cards
        const totalConsumptionEl = document.getElementById('totalConsumption');
        const bufferAppliedEl = document.getElementById('bufferApplied');
        const totalCostEl = document.getElementById('totalCost');
        
        if (totalConsumptionEl) {
          totalConsumptionEl.textContent = totalQty.toFixed(4);
        }
        if (bufferAppliedEl) {
          bufferAppliedEl.textContent = `${buffer.toFixed(1)}%`;
        }
        if (totalCostEl) {
          totalCostEl.textContent = rate > 0 ? `Rs.${totalValue.toFixed(2)}` : 'Rs.0.00';
        }
        
        console.log('Calculation preview updated:', {
          fabricName,
          type: 'Processed',
          quantity: totalQty,
          rate: rate,
          value: totalValue
        });
        
      } catch (error) {
        console.error('Error updating calculation preview with processed item:', error);
      }
    }

    // Update process calculations for each process step
    function updateProcessCalculations(element) {
      try {
        const processStep = element.closest('.process-step');
        if (!processStep) return;
        
        // Get values from the process step
        const qty = parseFloat(processStep.querySelector('.process-qty')?.value || 0);
        const rate = parseFloat(processStep.querySelector('.process-rate')?.value || 0);
        const shrinkage = parseFloat(processStep.querySelector('.process-shrinkage')?.value || 0);
        const wastage = parseFloat(processStep.querySelector('.process-wastage')?.value || 0);
        const buffer = parseFloat(processStep.querySelector('.process-buffer')?.value || 0);
        
        // Calculate total quantity with factors
        const shrinkageFactor = 1 + (shrinkage / 100);
        const wastageFactor = 1 + (wastage / 100);
        const bufferFactor = 1 + (buffer / 100);
        const totalQty = qty * shrinkageFactor * wastageFactor * bufferFactor;
        const amount = rate * totalQty;
        
        // Update amount field
        const amountField = processStep.querySelector('.process-amount');
        if (amountField) {
          amountField.value = amount.toFixed(2);
        }
        
        // Update the overall calculation preview
        updateOverallCalculationPreview();
        
        console.log('Process calculations updated:', {
          qty: totalQty.toFixed(4),
          rate: rate,
          amount: amount.toFixed(2),
          factors: { shrinkage, wastage, buffer }
        });
        
      } catch (error) {
        console.error('Error updating process calculations:', error);
      }
    }
    
    // Update overall calculation preview with all process steps
    function updateOverallCalculationPreview() {
      try {
        const processSteps = document.querySelectorAll('.process-step');
        const tableBody = document.getElementById('greigePurchaseTableBody');
        
        if (!tableBody || processSteps.length === 0) return;
        
        let tableHTML = '';
        let totalConsumption = 0;
        let totalCost = 0;
        let maxBuffer = 0;
        
        processSteps.forEach((step, index) => {
          const inputFabric = step.querySelector('.input-fabric')?.value || `Input ${index + 1}`;
          const outputFabric = step.querySelector('.output-fabric')?.value || `Output ${index + 1}`;
          const qty = parseFloat(step.querySelector('.process-qty')?.value || 0);
          const rate = parseFloat(step.querySelector('.process-rate')?.value || 0);
          const amount = parseFloat(step.querySelector('.process-amount')?.value || 0);
          const buffer = parseFloat(step.querySelector('.process-buffer')?.value || 0);
          
          // Add input fabric row
          if (qty > 0 && rate > 0) {
            tableHTML += `
              <tr style="background: #f0f9ff;">
                <td style="padding: 10px; border: 1px solid #d1d5db; font-weight: 500;">${inputFabric}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; color: #0ea5e9; font-weight: 600;">Input</td>
                <td style="padding: 10px; border: 1px solid #d1d5db;">Input for process step ${index + 1}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${qty.toFixed(4)}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Rs.${rate.toFixed(2)}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right; font-weight: 600;">Rs.${amount.toFixed(2)}</td>
              </tr>
            `;
            
            // Add output fabric row
            tableHTML += `
              <tr style="background: #e8f5e8;">
                <td style="padding: 10px; border: 1px solid #d1d5db; font-weight: 500;">${outputFabric}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; color: #059669; font-weight: 600;">Processed</td>
                <td style="padding: 10px; border: 1px solid #d1d5db;">Output from process step ${index + 1}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${qty.toFixed(4)}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Rs.${rate.toFixed(2)}</td>
                <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right; font-weight: 600;">Rs.${amount.toFixed(2)}</td>
              </tr>
            `;
            
            totalConsumption += qty;
            totalCost += amount;
            maxBuffer = Math.max(maxBuffer, buffer);
          }
        });
        
        // Add finished fabric row if finished fabric name exists
        const finishedFabricName = document.getElementById('finishedFabricName')?.value;
        if (finishedFabricName && totalConsumption > 0) {
          tableHTML += `
            <tr style="background: #fef3c7; border: 2px solid #f59e0b;">
              <td style="padding: 12px; border: 1px solid #d1d5db; font-weight: 600; color: #92400e;">${finishedFabricName}</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; color: #d97706; font-weight: 700;">Finished</td>
              <td style="padding: 12px; border: 1px solid #d1d5db;">Final finished fabric</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right; font-weight: 600;">${totalConsumption.toFixed(4)}</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right;">-</td>
              <td style="padding: 12px; border: 1px solid #d1d5db; text-align: right; font-weight: 700; color: #dc2626;">Rs.${totalCost.toFixed(2)}</td>
            </tr>
          `;
        }
        
        if (tableHTML) {
          tableBody.innerHTML = tableHTML;
          
          // Update summary cards
          const totalConsumptionEl = document.getElementById('totalConsumption');
          const bufferAppliedEl = document.getElementById('bufferApplied');
          const totalCostEl = document.getElementById('totalCost');
          const fabricTypeEl = document.getElementById('fabricType');
          
          if (totalConsumptionEl) {
            totalConsumptionEl.textContent = `${totalConsumption.toFixed(4)} m`;
          }
          if (bufferAppliedEl) {
            bufferAppliedEl.textContent = `${maxBuffer.toFixed(1)}%`;
          }
          if (totalCostEl) {
            totalCostEl.textContent = `Rs ${totalCost.toFixed(2)}`;
          }
          if (fabricTypeEl) {
            fabricTypeEl.textContent = hasActiveProcessSteps ? 'Processed Fabric' : 'Greige Fabric';
          }
        }
        
      } catch (error) {
        console.error('Error updating overall calculation preview:', error);
      }
    }

    // Test function to verify calculation preview table
    function testCalculationPreviewTable() {
      console.log('Testing Calculation Preview Table...');
      
      // Test with sample data
      const sampleData = {
        inputFabric: 'Cotton Greige Fabric',
        outputFabric: 'Cotton Processed Fabric',
        qty: 1.5000,
        rate: 150.00,
        shrinkage: 5.0,
        wastage: 2.0,
        buffer: 3.0
      };
      
      // Calculate expected values
      const shrinkageFactor = 1 + (sampleData.shrinkage / 100);
      const wastageFactor = 1 + (sampleData.wastage / 100);
      const bufferFactor = 1 + (sampleData.buffer / 100);
      const totalQty = sampleData.qty * shrinkageFactor * wastageFactor * bufferFactor;
      const amount = sampleData.rate * totalQty;
      
      console.log('Sample calculation:', {
        baseQty: sampleData.qty,
        factors: { shrinkageFactor, wastageFactor, bufferFactor },
        totalQty: totalQty.toFixed(4),
        amount: amount.toFixed(2)
      });
      
      // Update table with test data
      const tableBody = document.getElementById('greigePurchaseTableBody');
      if (tableBody) {
        tableBody.innerHTML = `
          <tr style="background: #f0f9ff;">
            <td style="padding: 10px; border: 1px solid #d1d5db; font-weight: 500;">${sampleData.inputFabric}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; color: #0ea5e9; font-weight: 600;">Input</td>
            <td style="padding: 10px; border: 1px solid #d1d5db;">Test input fabric</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${totalQty.toFixed(4)}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Rs.${sampleData.rate.toFixed(2)}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right; font-weight: 600;">Rs.${amount.toFixed(2)}</td>
          </tr>
          <tr style="background: #e8f5e8;">
            <td style="padding: 10px; border: 1px solid #d1d5db; font-weight: 500;">${sampleData.outputFabric}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; color: #059669; font-weight: 600;">Processed</td>
            <td style="padding: 10px; border: 1px solid #d1d5db;">Test processed fabric</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">${totalQty.toFixed(4)}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right;">Rs.${sampleData.rate.toFixed(2)}</td>
            <td style="padding: 10px; border: 1px solid #d1d5db; text-align: right; font-weight: 600;">Rs.${amount.toFixed(2)}</td>
          </tr>
        `;
        
        // Update summary cards
        const totalConsumptionEl = document.getElementById('totalConsumption');
        const bufferAppliedEl = document.getElementById('bufferApplied');
        const totalCostEl = document.getElementById('totalCost');
        
        if (totalConsumptionEl) totalConsumptionEl.textContent = totalQty.toFixed(4);
        if (bufferAppliedEl) bufferAppliedEl.textContent = `${sampleData.buffer.toFixed(1)}%`;
        if (totalCostEl) totalCostEl.textContent = `Rs.${amount.toFixed(2)}`;
        
        console.log('Test data loaded successfully!');
      }
    }

    // Update calculation preview display
    function updateCalculationPreview(data) {
      try {
        const previewElement = document.getElementById('calculationPreview');
        if (previewElement) {
          previewElement.innerHTML = `
            <div class="alert alert-info" style="margin-top: 15px;">
              <h6 style="margin-bottom: 10px; color: #1e40af;">
                <i class="fas fa-chart-line"></i> Calculation Preview
              </h6>
              <div class="row">
                <div class="col-md-6">
                  <small><strong>Colorway:</strong> ${data.colorway || 'Not selected'}</small><br>
                  <small><strong>Quantity:</strong> ${data.quantity || 0} pcs</small><br>
                  <small><strong>Method:</strong> ${data.method} (Factor: ${data.methodFactor})</small>
                </div>
                <div class="col-md-6">
                  <small><strong>Priority:</strong> ${data.priority} (Factor: ${data.priorityFactor})</small><br>
                  <small><strong>Total Consumption:</strong> ${data.totalConsumption} units</small><br>
                  <small><strong>Total Cost:</strong> ₹${data.totalCost}</small>
                </div>
              </div>
            </div>
          `;
        }
      } catch (error) {
        console.error('❌ Error updating calculation preview:', error);
      }
    }
    function updateFinishedFabricName() {
      try {
        // Since Finished Fabric section was removed, this function now works with available fields
        // Get all field values from remaining form fields
        const greigeName = document.getElementById('greigeName')?.value || '';
        const supplier = document.getElementById('supplier')?.value || '';
        const width = document.getElementById('greigeWidth')?.value || '';
        const gsm = document.getElementById('greigeGsm')?.value || '';
        const rate = document.getElementById('rate')?.value || '';
        const uom = document.getElementById('uom')?.value || '';
        
        // Build the fabric name array
        const nameParts = [];
        
        // Add greige name if available
        if (greigeName) {
          nameParts.push(greigeName);
        }
        
        // Add supplier if available
        if (supplier) {
          nameParts.push(`(${supplier})`);
        }
        
        // Add width if available
        if (width) {
          nameParts.push(`${width}"`);
        }
        
        // Add GSM if available
        if (gsm) {
          nameParts.push(`${gsm} GSM`);
        }
        
        // Add rate if available
        if (rate) {
          nameParts.push(`₹${rate}/${uom}`);
        }
        
        // Combine all parts
        const finishedFabricName = nameParts.join(' - ');
        
        // Try to update the finished fabric name field if it exists, otherwise log it
        const finishedFabricNameField = document.getElementById('finishedFabricName');
        if (finishedFabricNameField) {
          finishedFabricNameField.value = finishedFabricName;
          console.log('🏷️ Updated Fabric Name:', finishedFabricName);
        } else {
          console.log('🏷️ Generated Fabric Name (field not found):', finishedFabricName);
        }
        
      } catch (error) {
        console.error('❌ Error updating fabric name:', error);
      }
    }
    
    // Setup event listeners for auto-generation and calculations
    function setupFabricNameAutoGeneration() {
      console.log('🔧 Setting up fabric name auto-generation and calculation listeners...');
      
      // List of field IDs to monitor for changes (greige fabric fields)
      const fabricSpecFields = [
        'greigeName',
        'supplier', 
        'greigeWidth',
        'greigeGsm',
        'rate',
        'uom'
      ];
      
      // List of calculation field IDs to monitor
      const calculationFields = [
        'colorway',
        'qtyOverride',
        'calculationMethod',
        'priorityLevel'
      ];
      
      // Add event listeners to fabric specification fields
      fabricSpecFields.forEach(fieldId => {
        const field = document.getElementById(fieldId);
        if (field) {
          field.addEventListener('input', updateFinishedFabricName);
          field.addEventListener('change', updateFinishedFabricName);
          console.log(`✅ Added fabric spec listener to field: ${fieldId}`);
        } else {
          console.log(`⚠️ Fabric spec field not found: ${fieldId}`);
        }
      });
      
      // Add event listeners to calculation fields
      calculationFields.forEach(fieldId => {
        const field = document.getElementById(fieldId);
        if (field) {
          field.addEventListener('input', updateFabricCalculations);
          field.addEventListener('change', updateFabricCalculations);
          console.log(`✅ Added calculation listener to field: ${fieldId}`);
        } else {
          console.log(`⚠️ Calculation field not found: ${fieldId}`);
        }
      });
      
      // Initial population when modal opens
      const fabricSpecModal = document.getElementById('fabricSpecModal');
      if (fabricSpecModal) {
        fabricSpecModal.addEventListener('shown.bs.modal', function() {
          console.log('📝 Fabric spec modal opened, updating fabric name...');
          updateFinishedFabricName();
          updateFabricCalculations();
        });
      }
      
      // Also setup for main fabric item modal
      const fabricItemModal = document.getElementById('fabricItemModal');
      if (fabricItemModal) {
        fabricItemModal.addEventListener('shown.bs.modal', function() {
          console.log('📝 Fabric item modal opened, initializing calculations...');
          setTimeout(() => {
            updateFabricCalculations();
          }, 500);
        });
      }
      
      console.log('✅ Fabric name auto-generation and calculation setup complete!');
    }

    function openFabricSpecModal() {
      console.log('Opening fabric specification modal...');
      
      // Find the target input field (Finished Fabric Name field)
      const targetField = document.getElementById('finishedFabricName');
      
      if (targetField) {
        currentFabricTargetField = targetField;
        
        // Show the fabric selector modal
        document.getElementById('fabricSelectorModal').style.display = 'block';
        
        // Reset form
        resetFabricSelectorForm();
        
        // Add event listeners for auto-generation
        addFabricSelectorListeners();
      } else {
        console.error('Finished Fabric Name field not found!');
      }
    }
    
    // Function to open fabric modal for field selection
    function openFabricModal(buttonElement) {
      console.log('Opening fabric modal for field selection...');
      
      // Store the target field reference
      const targetField = buttonElement.previousElementSibling;
      window.currentFabricTargetField = targetField;
      
      // Open the fabric item modal
      openFabricItemModal();
    }
    
    // Function to open fabric item modal
    function openFabricItemModal() {
      console.log('🖱️ Opening fabric item modal...');
      
      // Set fabric type to process before doing anything else
      selectFabricType('process');
      
      // Aggressive cleanup of any old tabs
      setTimeout(() => {
        const allTabsContainers = document.querySelectorAll('.nav-tabs');
        allTabsContainers.forEach(container => {
          if (container.id === 'fabricTypeTabs') {
            const buttons = container.querySelectorAll('.nav-link');
            buttons.forEach(button => {
              const text = button.textContent.trim();
              if (text === 'Main Fabric' || text === 'Greige Fabric') {
                console.log('🗑️ Removing old tab in modal:', text);
                button.parentElement.remove();
              }
            });
          }
        });
      }, 50);
      
      // Load color variants for the default fabric type
      loadColorVariants('process');
      
      // Initialize modal fields
      initializeModalFields();
      
      // Initialize auto-formatting for fabric fields
      setTimeout(() => {
        initializeAutoFormatting();
        initializeFabricNameUpdater();
      }, 100);
      
      // Show the modal
      const modal = new bootstrap.Modal(document.getElementById('fabricItemModal'));
      modal.show();
    }
    
    // Color Selection and Material Calculation Functions
    function updateMaterialCalculation() {
      console.log('🎨 Updating material calculation based on color selection...');
      
      try {
        const colorSelect = document.getElementById('fabricColor');
        const selectedColor = colorSelect.value;
        const customColorRow = document.getElementById('customColorRow');
        const customColorInput = document.getElementById('customColor');
        
        // Show/hide custom color input
        if (selectedColor === 'Custom') {
          customColorRow.style.display = 'block';
          customColorInput.setAttribute('required', 'required');
        } else {
          customColorRow.style.display = 'none';
          customColorInput.removeAttribute('required');
          customColorInput.value = '';
        }
        
        // Update material calculation based on selected color
        if (selectedColor && selectedColor !== '') {
          updateMaterialCalculationByColor(selectedColor);
        }
        
        console.log('✅ Color selection updated:', selectedColor);
        
      } catch (error) {
        console.error('❌ Error updating material calculation:', error);
      }
    }
    
    function updateMaterialCalculationByColor(color) {
      console.log('🧮 Calculating material requirements for color:', color);
      
      try {
        // Get current form values
        const fabricGroup = document.getElementById('fabricGroup').value.trim();
        const composition = document.getElementById('composition').value.trim();
        const gsm = parseFloat(document.getElementById('gsm').value) || 0;
        const width = parseFloat(document.getElementById('width').value) || 0;
        
        // Color-specific calculation factors (can be customized based on actual requirements)
        const colorFactors = {
          'White': { dyeingCost: 0.5, processingTime: 1.0, wastage: 0.02 },
          'Black': { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.04 },
          'Navy Blue': { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 },
          'Royal Blue': { dyeingCost: 1.1, processingTime: 1.2, wastage: 0.03 },
          'Sky Blue': { dyeingCost: 0.8, processingTime: 1.1, wastage: 0.025 },
          'Red': { dyeingCost: 1.3, processingTime: 1.4, wastage: 0.045 },
          'Maroon': { dyeingCost: 1.4, processingTime: 1.4, wastage: 0.045 },
          'Green': { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 },
          'Olive Green': { dyeingCost: 1.1, processingTime: 1.3, wastage: 0.035 },
          'Yellow': { dyeingCost: 0.9, processingTime: 1.1, wastage: 0.025 },
          'Orange': { dyeingCost: 1.1, processingTime: 1.2, wastage: 0.03 },
          'Pink': { dyeingCost: 0.8, processingTime: 1.1, wastage: 0.025 },
          'Purple': { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.04 },
          'Brown': { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 },
          'Grey': { dyeingCost: 0.7, processingTime: 1.0, wastage: 0.02 },
          'Charcoal': { dyeingCost: 0.9, processingTime: 1.1, wastage: 0.025 },
          'Beige': { dyeingCost: 0.6, processingTime: 1.0, wastage: 0.02 },
          'Cream': { dyeingCost: 0.5, processingTime: 1.0, wastage: 0.02 },
          'Ivory': { dyeingCost: 0.5, processingTime: 1.0, wastage: 0.02 },
          'Gold': { dyeingCost: 1.8, processingTime: 1.5, wastage: 0.05 },
          'Silver': { dyeingCost: 1.6, processingTime: 1.4, wastage: 0.045 },
          'Burgundy': { dyeingCost: 1.3, processingTime: 1.3, wastage: 0.04 },
          'Teal': { dyeingCost: 1.1, processingTime: 1.2, wastage: 0.03 },
          'Magenta': { dyeingCost: 1.4, processingTime: 1.4, wastage: 0.045 },
          'Cyan': { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 },
          'Lime': { dyeingCost: 0.9, processingTime: 1.1, wastage: 0.025 },
          'Indigo': { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.04 },
          'Custom': { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 }
        };
        
        const factors = colorFactors[color] || colorFactors['Custom'];
        
        // Store color-specific factors for later use in calculations
        const colorCalculationData = {
          color: color,
          factors: factors,
          timestamp: new Date().toISOString()
        };
        
        // Update hidden field or data attribute with color calculation data
        const modal = document.getElementById('fabricSpecModal');
        modal.setAttribute('data-color-calculation', JSON.stringify(colorCalculationData));
        
        // Show calculation preview (optional - can be displayed to user)
        showCalculationPreview(color, factors);
        
        console.log('✅ Material calculation updated for', color, ':', factors);
        
      } catch (error) {
        console.error('❌ Error in color-based calculation:', error);
      }
    }
    
    function showCalculationPreview(color, factors) {
      console.log('📊 Showing calculation preview for', color);
      
      try {
        // Create or update preview section
        let previewDiv = document.getElementById('calculationPreview');
        
        if (!previewDiv) {
          // Create preview div if it doesn't exist
          previewDiv = document.createElement('div');
          previewDiv.id = 'calculationPreview';
          previewDiv.className = 'alert alert-info mt-3';
          previewDiv.style.cssText = 'font-size: 0.9em;';
          
          // Insert after the form
          const form = document.getElementById('fabricSpecForm');
          form.parentNode.insertBefore(previewDiv, form.nextSibling);
        }
        
        // Update preview content
        previewDiv.innerHTML = `
          <strong>Material Calculation Preview for ${color}:</strong><br>
          <small>
            • Dyeing Cost Factor: ${factors.dyeingCost}x<br>
            • Processing Time Factor: ${factors.processingTime}x<br>
            • Wastage Factor: ${(factors.wastage * 100).toFixed(1)}%<br>
            <em class="text-muted">These factors will be applied to material calculations</em>
          </small>
        `;
        
      } catch (error) {
        console.error('❌ Error showing calculation preview:', error);
      }
    }
    
    // Function to get color-based calculation factors
    function getColorBasedFactors(color) {
      try {
        const modal = document.getElementById('fabricSpecModal');
        const calculationData = modal.getAttribute('data-color-calculation');
        
        if (calculationData) {
          const data = JSON.parse(calculationData);
          if (data.color === color) {
            return data.factors;
          }
        }
        
        // Fallback to default factors
        return { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 };
        
      } catch (error) {
        console.error('❌ Error getting color factors:', error);
        return { dyeingCost: 1.0, processingTime: 1.2, wastage: 0.03 };
      }
    }
    
    // Update saveFabricSpecifications function to handle custom color
    function saveFabricSpecifications() {
      console.log('💾 Saving fabric specifications...');
      
      try {
        // Get form values
        const fabricGroup = document.getElementById('fabricGroup').value.trim();
        const composition = document.getElementById('composition').value.trim();
        const count = document.getElementById('count').value.trim();
        const construction = document.getElementById('construction').value.trim();
        const width = document.getElementById('width').value.trim();
        const gsm = document.getElementById('gsm').value.trim();
        const fabricColorSelect = document.getElementById('fabricColor').value.trim();
        const customColor = document.getElementById('customColor').value.trim();
        const fabricDescription = document.getElementById('fabricDescription').value.trim();
        
        // Determine final color value
        let finalColor = fabricColorSelect;
        if (fabricColorSelect === 'Custom' && customColor) {
          finalColor = customColor;
        } else if (fabricColorSelect === 'Custom' && !customColor) {
          alert('Please enter a custom color name');
          return;
        }
        
        // Validate required fields
        if (!fabricGroup || !composition || !fabricColorSelect) {
          alert('Please fill in all required fields (Fabric Group, Composition, and Color)');
          return;
        }
        
        // Generate fabric name from specifications
        let fabricName = '';
        
        // Add fabric group
        if (fabricGroup) {
          fabricName += fabricGroup;
        }
        
        // Add construction if available
        if (construction) {
          fabricName += ' ' + construction;
        }
        
        // Add composition
        if (composition) {
          fabricName += ' ' + composition;
        }
        
        // Add count if available
        if (count) {
          fabricName += ' ' + count;
        }
        
        // Add GSM if available
        if (gsm) {
          fabricName += ' ' + gsm + ' GSM';
        }
        
        // Add color to fabric name
        if (finalColor) {
          fabricName += ' - ' + finalColor;
        }
        
        // Set the generated fabric name to the main field
        document.getElementById('finishedFabricName').value = fabricName.trim();
        
        // Also set the color if fabric color is provided
        if (finalColor && !document.getElementById('finishedColor').value.trim()) {
          document.getElementById('finishedColor').value = finalColor;
        }
        
        // Get color-based calculation factors
        const colorFactors = getColorBasedFactors(fabricColorSelect);
        
        // Store detailed specifications (for future use or display)
        const fabricSpecs = {
          group: fabricGroup,
          composition: composition,
          count: count,
          construction: construction,
          width: width,
          gsm: gsm,
          color: finalColor,
          colorSelection: fabricColorSelect,
          customColor: customColor,
          description: fabricDescription,
          generatedName: fabricName.trim(),
          calculationFactors: colorFactors,
          timestamp: new Date().toISOString()
        };
        
        // Store in data attribute for reference
        document.getElementById('finishedFabricName').setAttribute('data-fabric-specs', JSON.stringify(fabricSpecs));
        
        // Close the modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('fabricSpecModal'));
        modal.hide();
        
        // Show success message
        showSuccessMessage(`Fabric "${fabricName.trim()}" has been added successfully!<br>
          <small class="text-muted">
            Color: ${finalColor}<br>
            Dyeing Cost Factor: ${colorFactors.dyeingCost}x | 
            Processing Time: ${colorFactors.processingTime}x | 
            Wastage: ${(colorFactors.wastage * 100).toFixed(1)}%
          </small>`);
        
        console.log('✅ Fabric specifications saved:', fabricSpecs);
        console.log('✅ Generated fabric name:', fabricName.trim());
        
        // Update fabric calculations to include color factors
        updateFabricCalculations();
        
      } catch (error) {
        console.error('❌ Error saving fabric specifications:', error);
        alert('Error saving fabric specifications. Please try again.');
      }
    }
    
    function showSuccessMessage(message) {
      // Create a temporary success message
      const successDiv = document.createElement('div');
      successDiv.className = 'alert alert-success alert-dismissible fade show position-fixed';
      successDiv.style.cssText = 'top: 20px; right: 20px; z-index: 9999; min-width: 300px;';
      successDiv.innerHTML = `
        <i class="fas fa-check-circle"></i> ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
      `;
      
      document.body.appendChild(successDiv);
      
      // Auto-remove after 3 seconds
      setTimeout(() => {
        if (successDiv.parentNode) {
          successDiv.parentNode.removeChild(successDiv);
        }
      }, 3000);
    }
    
    // Function to get stored fabric specifications
    function getStoredFabricSpecs() {
      const fabricNameField = document.getElementById('finishedFabricName');
      const specsData = fabricNameField.getAttribute('data-fabric-specs');
      
      if (specsData) {
        try {
          return JSON.parse(specsData);
        } catch (error) {
          console.error('Error parsing fabric specs:', error);
          return null;
        }
      }
      
      return null;
    }
    
    // Test function to manually trigger fabric calculations
    function testFabricCalculations() {
      console.log('🧪 Testing fabric calculations...');
      updateFabricCalculations();
    }
    
    // Comprehensive test function for color-based calculations
    function testColorBasedCalculations() {
      console.log('🧪 Testing Color-Based Fabric Calculations...');
      
      // Test data for different colors
      const testColors = [
        { color: 'White', expected: { dyeingCost: 1, processingTime: 1, wastage: 0.05 } },
        { color: 'Black', expected: { dyeingCost: 1.3, processingTime: 1.5, wastage: 0.12 } },
        { color: 'Red', expected: { dyeingCost: 1.5, processingTime: 1.8, wastage: 0.15 } },
        { color: 'Navy', expected: { dyeingCost: 1.4, processingTime: 1.6, wastage: 0.13 } },
        { color: 'Grey', expected: { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.10 } }
      ];
      
      testColors.forEach((test, index) => {
        console.log(`\n--- Test ${index + 1}: ${test.color} ---`);
        
        // Simulate fabric specifications
        const mockFabricSpecs = {
          color: test.color,
          calculationFactors: test.expected
        };
        
        // Set up test values
        document.getElementById('consPc').value = '2.5';
        document.getElementById('bufferPercentage').value = '5';
        document.getElementById('shrinkagePercentage').value = '3';
        document.getElementById('estimatedRate').value = '100';
        
        // Mock fabric specs data
        const fabricNameElement = document.getElementById('finishedFabricName');
        if (fabricNameElement) {
          fabricNameElement.setAttribute('data-fabric-specs', JSON.stringify(mockFabricSpecs));
        }
        
        // Run calculation
        updateFabricCalculations();
        
        // Verify results
        const estCostDisplay = document.getElementById('estCost');
        const totalRequiredDisplay = document.getElementById('totalRequired');
        
        console.log(`Expected dyeing cost factor: ${test.expected.dyeingCost}`);
        console.log(`Expected processing time factor: ${test.expected.processingTime}`);
        console.log(`Expected wastage factor: ${(test.expected.wastage * 100).toFixed(1)}%`);
        console.log(`Cost display: ${estCostDisplay?.textContent}`);
        console.log(`Required display: ${estCostDisplay?.title}`);
        console.log(`Wastage display: ${totalRequiredDisplay?.title}`);
      });
      
      console.log('\n✅ Color-based calculation tests completed!');
      console.log('💡 Check the console logs and tooltips for detailed verification.');
    }
    
    // Add test functions to window object for console access
    window.testFabricCalculations = testFabricCalculations;
    window.testColorBasedCalculations = testColorBasedCalculations;
    window.testFinishedFabricColors = testFinishedFabricColors;
    
    // Test function for finished fabric color calculations
    function testFinishedFabricColors() {
      console.log('🎨 Testing Finished Fabric Color Calculations...');
      
      const testColors = [
        { color: 'White', expected: { dyeingCost: 1.0, processingTime: 1.0, wastage: 0.05 } },
        { color: 'Black', expected: { dyeingCost: 1.3, processingTime: 1.5, wastage: 0.12 } },
        { color: 'Red', expected: { dyeingCost: 1.5, processingTime: 1.8, wastage: 0.15 } },
        { color: 'Navy', expected: { dyeingCost: 1.4, processingTime: 1.6, wastage: 0.13 } },
        { color: 'Grey', expected: { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.10 } }
      ];
      
      testColors.forEach((test, index) => {
        console.log(`\n--- Finished Fabric Test ${index + 1}: ${test.color} ---`);
        
        // Set up test values for finished fabric
        document.getElementById('consumption').value = '1.8';
        document.getElementById('bufferPercentage').value = '3';
        document.getElementById('finishedColor').value = test.color;
        document.getElementById('greigePurchaseShrinkage').value = '1';
        document.getElementById('greigePurchaseWastage').value = '2';
        document.getElementById('greigePurchaseBuffer').value = '2';
        document.getElementById('greigePurchaseRate').value = '120';
        
        // Trigger calculation
        updateFinishedFabricCalculations();
        calculateProcessSummary();
        
        // Verify color factors
        const colorFactors = getColorFactors(test.color);
        console.log(`✓ Color factors for ${test.color}:`, colorFactors);
        console.log(`✓ Expected factors:`, test.expected);
        
        const factorsMatch = JSON.stringify(colorFactors) === JSON.stringify(test.expected);
        console.log(`${factorsMatch ? '✅' : '❌'} Color factors ${factorsMatch ? 'match' : 'do not match'} expected values`);
        
        // Check color info display
        const colorInfoDisplay = document.getElementById('finishedColorInfoDisplay');
        if (colorInfoDisplay && colorInfoDisplay.style.display !== 'none') {
          console.log(`✓ Color info displayed: ${colorInfoDisplay.textContent}`);
        } else {
          console.log('❌ Color info not displayed');
        }
      });
      
      console.log('\n✅ Finished fabric color calculation tests completed!');
      console.log('💡 Check the process summary for color-adjusted calculations.');
    }
    
    // Function to get color-specific factors for dyeing cost, processing time, and wastage
    function getColorFactors(color) {
      // Default factors for unknown colors
      const defaultFactors = {
        dyeingCost: 1.0,
        processingTime: 1.0,
        wastage: 0.05
      };
      
      // Color-specific factors (these can be adjusted based on actual requirements)
      const colorFactorsMap = {
        'White': { dyeingCost: 0.8, processingTime: 0.9, wastage: 0.03 },
        'Black': { dyeingCost: 1.2, processingTime: 1.3, wastage: 0.08 },
        'Red': { dyeingCost: 1.3, processingTime: 1.2, wastage: 0.07 },
        'Blue': { dyeingCost: 1.1, processingTime: 1.1, wastage: 0.06 },
        'Green': { dyeingCost: 1.15, processingTime: 1.15, wastage: 0.065 },
        'Yellow': { dyeingCost: 1.25, processingTime: 1.2, wastage: 0.07 },
        'Brown': { dyeingCost: 1.1, processingTime: 1.0, wastage: 0.05 },
        'Grey': { dyeingCost: 0.9, processingTime: 1.0, wastage: 0.04 },
        'Navy': { dyeingCost: 1.2, processingTime: 1.2, wastage: 0.07 },
        'Burgundy': { dyeingCost: 1.3, processingTime: 1.3, wastage: 0.08 }
      };
      
      // Return factors for the color, or default if not found
      return colorFactorsMap[color] || defaultFactors;
    }
    
    // Function to calculate finished fabric with color factors
    function calculateFinishedFabricWithColor(consumption, bufferPercentage, finishedColor) {
      // Get color factors
      const colorFactors = getColorFactors(finishedColor);
      
      // Calculate total consumption including color wastage
      const totalConsumption = consumption * (1 + bufferPercentage/100) * (1 + colorFactors.wastage);
      
      // Update any displays that show consumption
      const consumptionDisplay = document.getElementById('totalFinishedConsumption');
      if (consumptionDisplay) {
        consumptionDisplay.textContent = totalConsumption.toFixed(4);
        consumptionDisplay.title = `Includes color wastage: ${(colorFactors.wastage * 100).toFixed(1)}% for ${finishedColor}`;
      }
      
      // Update processing cost if rate is available
      const processingRate = parseFloat(document.getElementById('processingRate')?.value || 0);
      if (processingRate) {
        const totalCost = totalConsumption * processingRate * colorFactors.dyeingCost;
        const costDisplay = document.getElementById('totalProcessingCost');
        if (costDisplay) {
          costDisplay.textContent = `₹${totalCost.toFixed(2)}`;
          costDisplay.title = `Cost includes ${finishedColor} dyeing factor: ×${colorFactors.dyeingCost}`;
        }
      }
      
      console.log(`Processing calculations updated for ${finishedColor}:`, {
        consumption: totalConsumption.toFixed(4),
        wastageFactor: colorFactors.wastage,
        costFactor: colorFactors.dyeingCost
      });
    }
    
    function getProcessForm() {
      return `
        <div class="tab-form active">
          <form id="addProcessForm">
            <div class="mb-4">
              <h6 class="mb-3">Process Details</h6>
              <div class="card border-0 bg-light p-3">
                <div class="mb-3">
                  <label class="form-label">Process Name</label>
                  <input type="text" class="form-control" placeholder="e.g., Cutting, Stitching, Printing">
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Type</label>
                  <select class="form-select">
                    <option>Select Process Type</option>
                    <option>Cutting</option>
                    <option>Stitching</option>
                    <option>Printing</option>
                    <option>Embroidery</option>
                    <option>Washing</option>
                    <option>Packing</option>
                  </select>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Rate per Piece</label>
                    <input type="number" class="form-control" placeholder="0.00">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Time (minutes)</label>
                    <input type="number" class="form-control" placeholder="0">
                  </div>
                </div>
              </div>
            </div>
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-secondary" onclick="clearForm()">Clear</button>
              <button type="submit" class="btn btn-primary">Add Process</button>
            </div>
          </form>
        </div>
      `;
    }
    
    function getDirectValueForm() {
      return `
        <div class="tab-form active">
          <form id="addDirectValueForm">
            <div class="mb-4">
              <h6 class="mb-3">Process Details</h6>
              <div class="card border-0 bg-light p-3">
                <div class="mb-3">
                  <label class="form-label">Process *</label>
                  <select class="form-select" required>
                    <option value="">Select a process</option>
                    <option>Cutting</option>
                    <option>Stitching</option>
                    <option>Printing</option>
                    <option>Embroidery</option>
                    <option>Washing</option>
                    <option>Packing</option>
                    <option>Finishing</option>
                    <option>Quality Control</option>
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Description</label>
                  <textarea class="form-control" rows="3" placeholder="Describe the process requirements..."></textarea>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Type</label>
                  <div class="d-flex gap-4">
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="directProcessType" id="directOutsourced" value="outsourced" checked>
                      <label class="form-check-label" for="directOutsourced">
                        Outsourced
                      </label>
                    </div>
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="directProcessType" id="directInhouse" value="inhouse">
                      <label class="form-check-label" for="directInhouse">
                        In-house
                      </label>
                    </div>
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Planned Quantity *</label>
                    <input type="number" class="form-control" placeholder="4542" value="4542" required>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">UOM *</label>
                    <select class="form-select" required>
                      <option value="">Select</option>
                      <option value="pieces" selected>Pieces</option>
                      <option value="meters">Meters</option>
                      <option value="kg">Kilograms</option>
                      <option value="sets">Sets</option>
                    </select>
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Target Issue Date</label>
                    <input type="date" class="form-control" value="2026-03-04">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Lead Time (Days)</label>
                    <input type="number" class="form-control" placeholder="0" value="0">
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Expected Completion Date</label>
                    <input type="date" class="form-control" value="2026-03-04">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Priority</label>
                    <select class="form-select">
                      <option value="normal" selected>Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
            
            <div class="mb-4">
              <h6 class="mb-3">Additional Information</h6>
              <div class="card border-0 bg-light p-3">
                <div class="mb-3">
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" id="directSampleRequired">
                    <label class="form-check-label" for="directSampleRequired">
                      Sample Required
                    </label>
                  </div>
                </div>
                <div class="mb-3">
                  <label class="form-label">Notes</label>
                  <textarea class="form-control" rows="3" placeholder="Additional notes or requirements..."></textarea>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Image</label>
                  <div class="border-dashed border-2 border-secondary p-4 rounded text-center">
                    <i class="fas fa-cloud-upload-alt text-3xl text-muted mb-2"></i>
                    <p class="mb-1">Drag and drop an image, or click to browse</p>
                    <p class="text-muted small">Max file size: 2MB. Supported: JPG, PNG, GIF</p>
                    <input type="file" class="d-none" accept="image/*">
                  </div>
                </div>
              </div>
            </div>
            
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-secondary" onclick="clearForm()">Cancel</button>
              <button type="submit" class="btn btn-primary">Add Process</button>
            </div>
          </form>
        </div>
      `;
    }
    
    function getIndirectValueForm() {
      return `
        <div class="tab-form active">
          <form id="addIndirectValueForm">
            <div class="mb-4">
              <h6 class="mb-3">Process Details</h6>
              <div class="card border-0 bg-light p-3">
                <div class="mb-3">
                  <label class="form-label">Process *</label>
                  <select class="form-select" required>
                    <option value="">Select a process</option>
                    <option>Cutting</option>
                    <option>Stitching</option>
                    <option>Printing</option>
                    <option>Embroidery</option>
                    <option>Washing</option>
                    <option>Packing</option>
                    <option>Finishing</option>
                    <option>Quality Control</option>
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Description</label>
                  <textarea class="form-control" rows="3" placeholder="Describe the process requirements..."></textarea>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Type</label>
                  <div class="d-flex gap-4">
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="indirectProcessType" id="indirectOutsourced" value="outsourced" checked>
                      <label class="form-check-label" for="indirectOutsourced">
                        Outsourced
                      </label>
                    </div>
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="indirectProcessType" id="indirectInhouse" value="inhouse">
                      <label class="form-check-label" for="indirectInhouse">
                        In-house
                      </label>
                    </div>
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Planned Quantity *</label>
                    <input type="number" class="form-control" placeholder="4542" value="4542" required>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">UOM *</label>
                    <select class="form-select" required>
                      <option value="">Select</option>
                      <option value="pieces" selected>Pieces</option>
                      <option value="meters">Meters</option>
                      <option value="kg">Kilograms</option>
                      <option value="sets">Sets</option>
                    </select>
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Target Issue Date</label>
                    <input type="date" class="form-control" value="2026-03-04">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Lead Time (Days)</label>
                    <input type="number" class="form-control" placeholder="0" value="0">
                  </div>
                </div>
                <div class="row">
                  <div class="col-md-6">
                    <label class="form-label">Expected Completion Date</label>
                    <input type="date" class="form-control" value="2026-03-04">
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Priority</label>
                    <select class="form-select">
                      <option value="normal" selected>Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
            
            <div class="mb-4">
              <h6 class="mb-3">Additional Information</h6>
              <div class="card border-0 bg-light p-3">
                <div class="mb-3">
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" id="indirectSampleRequired">
                    <label class="form-check-label" for="indirectSampleRequired">
                      Sample Required
                    </label>
                  </div>
                </div>
                <div class="mb-3">
                  <label class="form-label">Notes</label>
                  <textarea class="form-control" rows="3" placeholder="Additional notes or requirements..."></textarea>
                </div>
                <div class="mb-3">
                  <label class="form-label">Process Image</label>
                  <div class="border-dashed border-2 border-secondary p-4 rounded text-center">
                    <i class="fas fa-cloud-upload-alt text-3xl text-muted mb-2"></i>
                    <p class="mb-1">Drag and drop an image, or click to browse</p>
                    <p class="text-muted small">Max file size: 2MB. Supported: JPG, PNG, GIF</p>
                    <input type="file" class="d-none" accept="image/*">
                  </div>
                </div>
              </div>
            </div>
            
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-secondary" onclick="clearForm()">Cancel</button>
              <button type="submit" class="btn btn-primary">Add Process</button>
            </div>
          </form>
        </div>
      `;
    }
    
    // Clear form function
    function clearForm() {
      // Reset the form fields instead of replacing the entire content area
      const forms = document.querySelectorAll('.tab-form form');
      forms.forEach(form => {
        if (form) {
          form.reset();
        }
      });
      
      // Check if we're in the BOM context - if so, don't replace the table and reload BOM data
      const bomSection = document.querySelector('.bom-detail-section');
      if (bomSection) {
        console.log('🔄 In BOM section, reloading BOM data after form clear...');
        loadBOMData();
        return;
      }
      
      // If we're in the main content area (not modal), restore the table
      const contentArea = document.querySelector('.materials-content-area');
      if (contentArea && !contentArea.querySelector('.modal')) {
        // Get current active tab to show appropriate table
        const activeTab = document.querySelector('.materials-tab.active');
        const activeIndex = Array.from(document.querySelectorAll('.materials-tab')).indexOf(activeTab);
        
        // Restore the appropriate table based on active tab
        let tableContent = '';
        switch(activeIndex) {
          case 0: // All Items - Material Form Fields
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Item Group</th>
                      <th>Material Type</th>
                      <th>Color</th>
                      <th>Width</th>
                      <th>Cons/Pc</th>
                      <th>Unit</th>
                      <th>Rate</th>
                      <th>Buffer %</th>
                      <th>Est. Cost</th>
                      <th>Supplier</th>
                      <th>Fabric Details</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBody">
                    <tr>
                      <td colspan="13" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-inbox"></i>
                          <p>No items added. Click 'Add Fabric' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
            break;
          case 1: // Materials - Material Form Fields
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Item Group</th>
                      <th>Material Type</th>
                      <th>Color</th>
                      <th>Width</th>
                      <th>Cons/Pc</th>
                      <th>Unit</th>
                      <th>Rate</th>
                      <th>Buffer %</th>
                      <th>Est. Cost</th>
                      <th>Supplier</th>
                      <th>Fabric Details</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBody">
                    <tr>
                      <td colspan="13" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-cube"></i>
                          <p>No materials added. Click 'Add Material' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
            break;
          case 2: // Processes - Process Form Fields
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Item Group</th>
                      <th>Material Type</th>
                      <th>Color</th>
                      <th>Width</th>
                      <th>Cons/Pc</th>
                      <th>Unit</th>
                      <th>Rate</th>
                      <th>Buffer %</th>
                      <th>Est. Cost</th>
                      <th>Supplier</th>
                      <th>Fabric Details</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBody">
                    <tr>
                      <td colspan="13" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-cog"></i>
                          <p>No processes added. Click 'Add Process' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
            break;
          case 3: // Direct Value Added - Direct Value Form Fields
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Process</th>
                      <th>Process Description</th>
                      <th>Process Type</th>
                      <th>Planned Quantity</th>
                      <th>UOM</th>
                      <th>Target Issue Date</th>
                      <th>Lead Time (Days)</th>
                      <th>Expected Completion Date</th>
                      <th>Priority</th>
                      <th>Sample Required</th>
                      <th>Notes</th>
                      <th>Process Image</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBodyTemplate">
                    <tr>
                      <td colspan="13" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-chart-line"></i>
                          <p>No direct costs added. Click 'Add Direct Value' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
            break;
          case 4: // Indirect Value Added - Indirect Value Form Fields
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Process</th>
                      <th>Process Description</th>
                      <th>Process Type</th>
                      <th>Planned Quantity</th>
                      <th>UOM</th>
                      <th>Target Issue Date</th>
                      <th>Lead Time (Days)</th>
                      <th>Expected Completion Date</th>
                      <th>Priority</th>
                      <th>Sample Required</th>
                      <th>Notes</th>
                      <th>Process Image</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBodyTemplate">
                    <tr>
                      <td colspan="13" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-chart-bar"></i>
                          <p>No indirect costs added. Click 'Add Indirect Value' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
            break;
          default:
            tableContent = `
              <div class="bom-materials-table-container">
                <table class="bom-materials-table">
                  <thead>
                    <tr>
                      <th>Fabric Base Group</th>
                      <th>Fabric Variant</th>
                      <th>Width</th>
                      <th>Color</th>
                      <th>Pantone Reference</th>
                      <th>Costing Consumption</th>
                      <th>Final Consumption</th>
                      <th>Costing Rate</th>
                      <th>Buffer %</th>
                      <th>Supplier</th>
                      <th>Image</th>
                    </tr>
                  </thead>
                  <tbody id="materialsTableBodyTemplate">
                    <tr>
                      <td colspan="11" class="text-center">
                        <div class="no-items-message">
                          <i class="fas fa-inbox"></i>
                          <p>No items added. Click 'Add Fabric' to get started.</p>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
        }
        
        contentArea.innerHTML = tableContent;
        
        // Display BOM data if available
        if (typeof displayBOMData === 'function') {
          // Load BOM data for current order
          loadBOMData();
        }
      }
    }
  