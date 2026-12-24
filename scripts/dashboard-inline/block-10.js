
    import { FactoryManager } from '../../js/factories.js';
    
    // Initialize Factory Manager when DOM is loaded
    document.addEventListener('DOMContentLoaded', () => {
      console.log('DOM fully loaded, initializing FactoryManager...');
      
      // Only initialize on the factories page
      if (document.querySelector('.factories-grid')) {
        console.log('Factories grid found, initializing...');
        
        try {
          // Initialize FactoryManager
          window.factoryManager = new FactoryManager();
          
          // Debug: Log all add factory buttons
          const addButtons = document.querySelectorAll('.add-factory-btn, #addFactoryCard, #addFactoryBtnTop, #addFactoryBtnEmpty');
          console.log('Found add factory buttons:', addButtons);
          
          // Add click event listeners to all add buttons
          addButtons.forEach(btn => {
            // Remove any existing event listeners to prevent duplicates
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
            
            // Add new event listener
            newBtn.addEventListener('click', handleAddFactoryClick);
          });
          
          console.log('FactoryManager initialized successfully');
        } catch (error) {
          console.error('Error initializing FactoryManager:', error);
          showToast('Failed to initialize factory manager. Please refresh the page.', 'error');
        }
      }
      
      // Handle add factory button click
      function handleAddFactoryClick(e) {
        console.log('Add factory button clicked:', e.target);
        e.preventDefault();
        
        if (window.factoryManager && typeof window.factoryManager.showAddFactoryModal === 'function') {
          window.factoryManager.showAddFactoryModal();
        } else {
          console.error('FactoryManager not properly initialized');
          // Try to reinitialize if not available
          try {
            window.factoryManager = new FactoryManager();
            if (window.factoryManager && typeof window.factoryManager.showAddFactoryModal === 'function') {
              window.factoryManager.showAddFactoryModal();
            } else {
              showToast('Failed to initialize factory manager. Please refresh the page.', 'error');
            }
          } catch (error) {
            console.error('Failed to reinitialize FactoryManager:', error);
            showToast('An error occurred. Please try again.', 'error');
          }
        }
      }
    });
  