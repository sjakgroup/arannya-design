
// Auto-update Finished Fabric Name based on filled fields
function updateFinishedFabricName() {
  console.log('🔧 Updating finished fabric name...');
  
  const fields = {
    fabricGroup: document.getElementById('fabricGroup')?.value,
    composition: document.getElementById('composition')?.value,
    count: document.getElementById('count')?.value,
    construction: document.getElementById('construction')?.value,
    cuttableWidth: document.getElementById('cuttableWidth')?.value,
    gsm: document.getElementById('gsm')?.value,
    fabricColor: document.getElementById('fabricColor')?.value,
    description: document.getElementById('fabricDescription')?.value
  };
  
  console.log('📋 Current field values:', fields);
  
  const finishedFabricNameField = document.getElementById('finishedFabricName');
  if (!finishedFabricNameField) {
    console.log('ℹ️ Finished fabric name field not found - modal might not be open');
    return;
  }
  
  // Build the fabric name from filled fields
  const fabricParts = [];
  
  if (fields.fabricGroup) {
    fabricParts.push(fields.fabricGroup);
    console.log('✅ Added fabric group:', fields.fabricGroup);
  }
  if (fields.composition) {
    fabricParts.push(fields.composition);
    console.log('✅ Added composition:', fields.composition);
  }
  if (fields.count) {
    fabricParts.push(fields.count);
    console.log('✅ Added count:', fields.count);
  }
  if (fields.construction) {
    fabricParts.push(fields.construction);
    console.log('✅ Added construction:', fields.construction);
  }
  if (fields.cuttableWidth) {
    fabricParts.push(`${fields.cuttableWidth}"`);
    console.log('✅ Added width:', fields.cuttableWidth);
  }
  if (fields.gsm) {
    fabricParts.push(`${fields.gsm} GSM`);
    console.log('✅ Added GSM:', fields.gsm);
  }
  if (fields.fabricColor) {
    fabricParts.push(fields.fabricColor);
    console.log('✅ Added color:', fields.fabricColor);
  }
  if (fields.description) {
    fabricParts.push(fields.description);
    console.log('✅ Added description:', fields.description);
  }
  
  // Combine all parts
  const combinedName = fabricParts.join(' ');
  console.log('🎯 Combined name:', combinedName);
  
  // Update the finished fabric name field
  finishedFabricNameField.value = combinedName;
  console.log('✅ Finished fabric name updated successfully!');
}

// Format text function - converts to Title Case with proper spacing
function formatFabricText(text) {
  if (!text) return text;
  
  return text
    .toUpperCase()
    .replace(/\s+/g, ' ') // Convert multiple spaces to single space first
    .replace(/(\d+)%([A-Z])/g, '$1 % $2') // Fix %COTTON to % COTTON
    .replace(/(\d+)%/g, '$1 %') // Add space before % if not followed by letter
    .replace(/(\d+)GSM/g, '$1 GSM') // Add space before GSM
    .replace(/(\d+)X(\d+)/g, '$1 X $2') // Add spaces around X
    .replace(/(\d+)\s+(\d+)"/g, '$1/$2"') // Fix 120 58" to 120/58"
    .replace(/(\d+)\/(\d+)/g, '$1/$2') // Keep fractions as is
    .replace(/([A-Z]+)(\d+)/g, '$1 $2') // Add space between letters and numbers
    .replace(/(\d+)([A-Z]+)/g, '$1 $2') // Add space between numbers and letters
    .replace(/\s+/g, ' ') // Convert multiple spaces to single space
    .trim();
}

// Initialize auto-formatting for all fabric-related fields
function initializeAutoFormatting() {
  console.log('🎨 Initializing auto-formatting for fabric fields...');
  
  // All fabric-related input field IDs
  const fabricFieldIds = [
    // Add Fabric Item Modal fields
    'fabricGroup', 'composition', 'count', 'construction', 
    'cuttableWidth', 'gsm', 'fabricColor', 'fabricDescription',
    'finishedFabricName', 'greigeName', 'supplier',
    
    // Other fabric-related fields
    'materialsSupplied'
  ];
  
  let formattedFields = 0;
  
  // Process ID-based fields
  fabricFieldIds.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) {
      // Add auto-formatting on input
      field.addEventListener('input', function() {
        autoFormatText(this);
      });
      
      field.addEventListener('change', function() {
        autoFormatText(this);
      });
      
      // Also format on blur (when user leaves the field)
      field.addEventListener('blur', function() {
        autoFormatText(this);
      });
      
      formattedFields++;
      console.log(`✅ Auto-formatting enabled for ${fieldId}`);
    } else {
      console.log(`ℹ️ Field not found: ${fieldId}`);
    }
  });
  
  // Special handling for Finished Fabric Name field to auto-populate Input Fabric fields and Calculation Preview
  const finishedFabricNameField = document.getElementById('finishedFabricName');
  if (finishedFabricNameField) {
    // Remove existing listener to prevent duplicates
    finishedFabricNameField.removeEventListener('input', finishedFabricNameField._inputFabricHandler);
    
    // Create and store the event handler
    finishedFabricNameField._inputFabricHandler = function() {
      const formattedValue = formatFabricText(this.value);
      if (this.value !== formattedValue) {
        this.value = formattedValue;
      }
      
      // Auto-populate Input Fabric field only in the first (greige) process step
      const firstProcessStep = document.querySelector('.process-step');
      if (firstProcessStep) {
        const inputFabricField = firstProcessStep.querySelector('.input-fabric');
        if (inputFabricField && !inputFabricField.value) {
          // Only update if the field is empty
          inputFabricField.value = formattedValue;
          console.log('Updated Input Fabric in first process step:', formattedValue);
          
          // Add visual indicator that this was auto-updated
          inputFabricField.style.backgroundColor = '#e8f5e8';
          setTimeout(() => {
            inputFabricField.style.backgroundColor = '';
          }, 1000);
        }
      }
      
      // Update single process flow display
      updateFabricFieldsForSingle();
      
      // Auto-populate Calculation Preview table with processed item
      if (this.value) {
        updateCalculationPreviewWithProcessedItem(this.value);
      }
    };
    
    // Add the event listener
    finishedFabricNameField.addEventListener('input', finishedFabricNameField._inputFabricHandler);
    finishedFabricNameField.addEventListener('change', finishedFabricNameField._inputFabricHandler);
    
    formattedFields++;
    console.log('Auto-population enabled for Finished Fabric Name field');
  }
  
  // Process class-based fields (for Input Fabric fields and others)
  const fabricFieldClasses = [
    '.input-fabric',           // Input Fabric fields
    '.output-fabric',          // Output Fabric fields
    '.fabric-name',            // Fabric name fields
    '.construction-field',     // Construction fields
    '.composition-field',      // Composition fields
    '.gsm-field',             // GSM fields
    '.hsn-code-field'         // HSN Code fields
  ];
  
  fabricFieldClasses.forEach(selector => {
    const fields = document.querySelectorAll(selector);
    fields.forEach(field => {
      // Remove existing listeners to prevent duplicates
      field.removeEventListener('input', autoFormatText);
      field.removeEventListener('change', autoFormatText);
      field.removeEventListener('blur', autoFormatText);
      
      // Add auto-formatting on input
      field.addEventListener('input', function() {
        autoFormatText(this);
        // Trigger calculation if this is an input fabric field
        if (field.classList.contains('input-fabric')) {
          console.log('Input fabric field changed, updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if output fabric field
        if (field.classList.contains('output-fabric')) {
          console.log('Output fabric field changed, updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if process name field
        if (field.classList.contains('process-name')) {
          console.log('Process name field changed, updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
      });
      
      field.addEventListener('change', function() {
        autoFormatText(this);
        // Trigger calculation if this is an input fabric field
        if (field.classList.contains('input-fabric')) {
          console.log('Input fabric field changed (change), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if output fabric field
        if (field.classList.contains('output-fabric')) {
          console.log('Output fabric field changed (change), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if process name field
        if (field.classList.contains('process-name')) {
          console.log('Process name field changed (change), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
      });
      
      // Also format on blur (when user leaves the field)
      field.addEventListener('blur', function() {
        autoFormatText(this);
        // Trigger calculation if this is an input fabric field
        if (field.classList.contains('input-fabric')) {
          console.log('Input fabric field changed (blur), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if output fabric field
        if (field.classList.contains('output-fabric')) {
          console.log('Output fabric field changed (blur), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
        // Also update if process name field
        if (field.classList.contains('process-name')) {
          console.log('Process name field changed (blur), updating calculation preview...');
          calculateGreigePurchase();
          updateFabricFieldsForSingle();
        }
      });
      
      formattedFields++;
      console.log(`✅ Auto-formatting enabled for ${selector} field`);
    });
  });
  
  console.log(`🎉 Auto-formatting initialized for ${formattedFields} fields!`);
}

// Auto-format text on input
function autoFormatText(element) {
  const originalValue = element.value;
  const formattedValue = formatFabricText(originalValue);
  
  if (originalValue !== formattedValue) {
    element.value = formattedValue;
    console.log(`🎨 Formatted "${originalValue}" → "${formattedValue}"`);
  }
}

// Add event listeners to all relevant fields
function initializeFabricNameUpdater() {
  console.log('🚀 Initializing fabric name updater...');
  
  const fieldIds = [
    'fabricGroup', 'composition', 'count', 'construction', 
    'cuttableWidth', 'gsm', 'fabricColor', 'fabricDescription'
  ];
  
  let attachedListeners = 0;
  
  fieldIds.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) {
      // Remove existing listeners to prevent duplicates
      field.removeEventListener('input', updateFinishedFabricName);
      field.removeEventListener('change', updateFinishedFabricName);
      
      // Update on input change with auto-formatting
      field.addEventListener('input', function() {
        console.log(`📝 Input detected in ${fieldId}:`, this.value);
        
        // Auto-format the text
        autoFormatText(this);
        
        updateFinishedFabricName();
      });
      
      field.addEventListener('change', function() {
        console.log(`🔄 Change detected in ${fieldId}:`, this.value);
        
        // Auto-format the text
        autoFormatText(this);
        
        updateFinishedFabricName();
      });
      
      attachedListeners++;
      console.log(`✅ Event listeners attached to ${fieldId}`);
    } else {
      console.log(`ℹ️ Field not found (modal might not be open): ${fieldId}`);
    }
  });
  
  console.log(`🎉 Initialization complete! Attached ${attachedListeners} listeners.`);
  
  // Test with a sample update if finished fabric name field exists
  if (document.getElementById('finishedFabricName')) {
    setTimeout(() => {
      console.log('🧪 Testing fabric name updater...');
      updateFinishedFabricName();
    }, 500);
  }
}

// Function to be called when fabric modal is opened
function setupFabricNameAutoUpdate() {
  console.log('🎯 Setting up fabric name auto-update for modal...');
  
  // Wait a bit for DOM to be ready
  setTimeout(() => {
    initializeFabricNameUpdater();
  }, 100);
}

// Monitor for modal opening
function monitorFabricModal() {
  // Check every 2 seconds if fabric form is visible
  setInterval(() => {
    const fabricForm = document.getElementById('fabric-form-content');
    const finishedFabricNameField = document.getElementById('finishedFabricName');
    
    if (fabricForm && finishedFabricNameField && 
        fabricForm.style.display !== 'none' && 
        fabricForm.offsetParent !== null) {
      
      // Check if we already have listeners (avoid duplicate setup)
      const fabricGroupField = document.getElementById('fabricGroup');
      if (fabricGroupField && !fabricGroupField.hasAttribute('data-fabric-listener')) {
        console.log('🎯 Fabric modal detected, setting up auto-update...');
        initializeFabricNameUpdater();
        
        // Mark fields as having listeners
        const fieldIds = [
          'fabricGroup', 'composition', 'count', 'construction', 
          'cuttableWidth', 'gsm', 'fabricColor', 'fabricDescription'
        ];
        
        fieldIds.forEach(fieldId => {
          const field = document.getElementById(fieldId);
          if (field) {
            field.setAttribute('data-fabric-listener', 'true');
          }
        });
      }
    }
  }, 2000);
}

// Start monitoring when page loads
document.addEventListener('DOMContentLoaded', function() {
  console.log('📱 Starting fabric modal monitoring...');
  monitorFabricModal();
});

// Also initialize after a delay to ensure all elements are loaded
setTimeout(() => {
  console.log('🔄 Delayed initialization check...');
  initializeFabricNameUpdater();
}, 3000);

