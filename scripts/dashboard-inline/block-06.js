
    // Handle Masters section tab switching
    document.addEventListener('DOMContentLoaded', function() {
      // Tab switching for Masters section
      const tabButtons = document.querySelectorAll('#masters-section .tab-btn');
      const tabPanes = document.querySelectorAll('#masters-section .tab-pane');
      
      tabButtons.forEach(button => {
        button.addEventListener('click', function() {
          const tabId = this.getAttribute('data-tab');
          
          // Update active tab button
          tabButtons.forEach(btn => btn.classList.remove('active'));
          this.classList.add('active');
          
          // Show corresponding tab pane
          tabPanes.forEach(pane => {
            pane.classList.remove('active');
            if (pane.id === tabId) {
              pane.classList.add('active');
            }
          });
          
          // Show form when tab is clicked - Call our function
          console.log('Tab clicked, calling showMasterForm for:', tabId);
          showMasterForm(tabId);
        });
      });
      
      // Function to show master form
      function showMasterForm(tabName) {
        console.log('Showing form for tab:', tabName); // Debug log
        
        // Hide all forms first
        const allForms = document.querySelectorAll('#masters-section .card[id*="FormContainer"]');
        console.log('Found forms:', allForms.length); // Debug log
        allForms.forEach(form => form.style.display = 'none');
        
        // Show the appropriate form based on the tab
        switch(tabName) {
          case 'departments':
            const deptForm = document.getElementById('mastersDepartmentFormContainer');
            console.log('Department form found:', !!deptForm); // Debug log
            if (deptForm) {
              deptForm.style.display = 'block';
              console.log('Department form shown'); // Debug log
            }
            break;
          case 'system-roles':
            // Find and show system roles form
            const roleForm = document.querySelector('#masters-section #system-roles .card[id*="FormContainer"]');
            console.log('Role form found:', !!roleForm); // Debug log
            if (roleForm) {
              roleForm.style.display = 'block';
              console.log('Role form shown'); // Debug log
            }
            break;
        }
      }
      
      // Handle Add Machine Type button
      const addMachineTypeBtn = document.getElementById('addMachineTypeBtn');
      if (addMachineTypeBtn) {
        addMachineTypeBtn.addEventListener('click', function(e) {
          e.preventDefault();
          alert('Add Machine Type functionality will be implemented here');
          // TODO: Implement add machine type functionality
        });
      }
    });
  