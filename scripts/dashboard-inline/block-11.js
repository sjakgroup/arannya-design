
    // Global function to close the size group modal - DISABLED - Using inline forms instead
    window.closeSizeGroupModal = function() {
      console.log('closeSizeGroupModal disabled - using inline forms');
      // Old modal code disabled
      // document.getElementById('sizeGroupModal').style.display = 'none';
    }

    // Global function to open the size group modal - DISABLED - Using inline forms instead
    window.openSizeGroupModal = function() {
      console.log('openSizeGroupModal disabled - using toggleAddSizeGroupForm() instead');
      // Old modal code disabled
      // document.getElementById('sizeGroupModal').style.display = 'flex';
      // Reset form
      const sizeGroupForm = document.getElementById('sizeGroupForm');
      if (sizeGroupForm) sizeGroupForm.reset();
      // Clear sizes display
      document.getElementById('sizesDisplay').innerHTML = 'Add sizes to this group using the input above';
      // Reset sizes array
      window.addedSizes = [];
    }

    // Dynamic Size Management
    window.addedSizes = [];
    
    function addSize() {
      const sizeInput = document.getElementById('sizeInput');
      const size = sizeInput.value.trim();
      
      if (size && !window.addedSizes.includes(size)) {
        window.addedSizes.push(size);
        updateSizesDisplay();
        sizeInput.value = '';
        sizeInput.focus();
      }
    }
    
    function removeSize(sizeToRemove) {
      window.addedSizes = window.addedSizes.filter(size => size !== sizeToRemove);
      updateSizesDisplay();
    }
    
    function updateSizesDisplay() {
      const sizesDisplay = document.getElementById('sizesDisplay');
      const hiddenInput = document.getElementById('hiddenSizesInput');
      
      if (window.addedSizes.length === 0) {
        sizesDisplay.innerHTML = 'Add sizes to this group using the input above';
        sizesDisplay.style.color = '#6b7280';
      } else {
        sizesDisplay.innerHTML = '';
        sizesDisplay.style.color = '#374151';
        
        window.addedSizes.forEach(size => {
          const sizeTag = document.createElement('div');
          sizeTag.style.cssText = 'display: inline-block; margin: 4px; padding: 6px 12px; background: #e0e7ff; color: #3730a3; border-radius: 4px; font-size: 12px; font-weight: 500;';
          sizeTag.innerHTML = `
            ${size} <button type="button" onclick="removeSize('${size}')" style="background: none; border: none; color: #3730a3; cursor: pointer; margin-left: 6px; font-size: 12px;">×</button>
          `;
          sizesDisplay.appendChild(sizeTag);
        });
      }
      
      // Update hidden input with comma-separated values
      hiddenInput.value = window.addedSizes.join(', ');
    }

    // Size Group Form Handler
    document.addEventListener('DOMContentLoaded', function() {
      const sizeGroupForm = document.getElementById('sizeGroupForm');
      const addSizeBtn = document.getElementById('addSizeBtn');
      const sizeInput = document.getElementById('sizeInput');
      
      // Add size button click handler
      if (addSizeBtn) {
        addSizeBtn.addEventListener('click', addSize);
      }
      
      // Enter key handler for size input
      if (sizeInput) {
        sizeInput.addEventListener('keypress', function(e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            addSize();
          }
        });
      }
      
      if (sizeGroupForm) {
        sizeGroupForm.addEventListener('submit', function(e) {
          e.preventDefault();
          console.log('Old size group form submission disabled - using inline forms');
          
          // Old form submission code disabled
          /*
          const formData = {
            name: document.getElementById('sizeGroupName').value.trim(),
            sizes: window.addedSizes.join(', ')
          };
          
          if (!formData.name) {
            alert('Please enter size group name');
            return;
          }
          
          if (!formData.sizes) {
            alert('Please add at least one size');
            return;
          }
          
          console.log('Submitting size group:', formData);
          console.log('Raw sizes:', window.addedSizes);
          
          // Simulate API call
          setTimeout(() => {
            closeSizeGroupModal();
            showToast('Size group created successfully!', 'success');
            console.log('Created sizes in raw format:', window.addedSizes);
            // Reset form after closing
            if (sizeGroupForm) sizeGroupForm.reset();
            document.getElementById('sizesDisplay').innerHTML = 'Add sizes to this group using the input above';
            window.addedSizes = [];
          }, 500);
          */
        });
      }
      
      // Close modal buttons for Size Group modal - DISABLED - Using inline forms instead
      const sizeGroupModalCloseButtons = document.querySelectorAll('#sizeGroupModal .close-modal');
      sizeGroupModalCloseButtons.forEach(button => {
        button.addEventListener('click', function() {
          console.log('Modal close button disabled - using inline forms');
          // Old modal close disabled
          // closeSizeGroupModal();
        });
      });
    });
  