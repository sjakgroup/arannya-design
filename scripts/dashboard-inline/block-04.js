
    // Reinitialize tab manager when settings section is shown
    document.addEventListener('DOMContentLoaded', function() {
      // Handle navigation to settings section
      const settingsNav = document.querySelector('a[data-section="settings-section"]');
      if (settingsNav) {
        settingsNav.addEventListener('click', function() {
          // Small delay to ensure the section is visible before initializing
          setTimeout(() => {
            if (window.initializeTabManager) {
              console.log('Reinitializing tab manager for settings section');
              window.initializeTabManager(true);
            }
          }, 100);
        });
      }
      
      // Also initialize tab manager on any navigation
      document.querySelectorAll('.nav-link[data-section]').forEach(link => {
        link.addEventListener('click', function() {
          setTimeout(() => {
            if (window.initializeTabManager) {
              window.initializeTabManager(true);
            }
          }, 100);
        });
      });
    });
  