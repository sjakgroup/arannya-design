// Simple and Reliable Tab Manager
document.addEventListener('DOMContentLoaded', function() {
  const container = document.querySelector('.tabs-container');
  if (!container) return;

  const tabs = container.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-pane');
  
  // First, hide all panels and remove active classes
  panels.forEach(panel => {
    panel.style.display = 'none';
    panel.classList.remove('active');
  });
  
  // Deactivate all tabs
  tabs.forEach(tab => {
    tab.classList.remove('active');
  });

  function showTab(tabId) {
    if (!tabId) return;
    
    // Hide all panels and remove active class
    panels.forEach(panel => {
      panel.style.display = 'none';
      panel.classList.remove('active');
    });
    
    // Deactivate all tabs
    tabs.forEach(tab => {
      tab.classList.remove('active');
      tab.setAttribute('aria-selected', 'false');
    });
    
    // Show selected tab and activate its button
    const panel = document.getElementById(tabId);
    const tab = container.querySelector(`[data-tab="${tabId}"]`);
    
    if (panel) {
      panel.style.display = 'block';
      panel.classList.add('active');
      
      // Scroll to top when switching tabs
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    }
    
    if (tab) {
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
    }
    
    // Update URL without adding to history
    if (history.replaceState) {
      const url = new URL(window.location);
      if (url.hash !== `#${tabId}`) {
        url.hash = tabId;
        history.replaceState(null, '', url);
      }
    }
    
    localStorage.setItem('activeTab', tabId);
  }
  
  // Add click handlers to all tab buttons
  tabs.forEach(tab => {
    tab.addEventListener('click', function(e) {
      e.preventDefault();
      const tabId = this.getAttribute('data-tab');
      console.log('Tab clicked:', tabId);
      showTab(tabId);
    });
  });
  
  // Handle browser back/forward
  window.addEventListener('popstate', function() {
    const tabId = window.location.hash.substring(1) || 'company';
    console.log('Popstate - showing tab:', tabId);
    showTab(tabId);
  });
  
  // Initial load
  const tabId = window.location.hash.substring(1) || 
               localStorage.getItem('activeTab') || 
               'company';
  
  // Small delay to ensure all elements are loaded
  setTimeout(() => {
    showTab(tabId);
  }, 100);
  
  // Show the settings section on page load
  const settingsSection = document.getElementById('settings-section');
  if (settingsSection) {
    settingsSection.style.display = 'block';
  }
});
