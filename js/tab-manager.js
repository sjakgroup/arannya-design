// Simple Tab Manager
document.addEventListener('DOMContentLoaded', () => {
  function initTabs() {
    const container = document.querySelector('.tabs-container');
    if (!container) return setTimeout(initTabs, 100);
    
    const tabs = container.querySelectorAll('.tab-btn');
    const panels = container.querySelectorAll('.tab-pane');
    
    function showTab(id) {
      if (!id) return;
      
      // Hide all panels
      panels.forEach(p => p.style.display = 'none');
      
      // Deactivate all tabs
      tabs.forEach(t => t.classList.remove('active'));
      
      // Show selected
      const panel = document.getElementById(id);
      const tab = container.querySelector(`[data-tab="${id}"]`);
      
      if (panel) panel.style.display = 'block';
      if (tab) tab.classList.add('active');
      
      // Update URL
      if (history.pushState) {
        const url = new URL(window.location);
        if (url.hash !== `#${id}`) {
          url.hash = id;
          window.history.pushState({}, '', url);
        }
      }
      
      localStorage.setItem('activeTab', id);
    }
    
    // Add click handlers
    tabs.forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        showTab(tab.getAttribute('data-tab'));
      });
    });
    
    // Handle browser navigation
    window.addEventListener('popstate', () => {
      showTab(window.location.hash.substring(1) || 'company');
    });
    
    // Initial load
    const tabId = window.location.hash.substring(1) || 
                 localStorage.getItem('activeTab') || 
                 'company';
    showTab(tabId);
  }
  
  initTabs();
});
