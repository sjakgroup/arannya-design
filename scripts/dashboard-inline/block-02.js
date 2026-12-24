
    document.addEventListener('DOMContentLoaded', function() {
      const sidebarToggle = document.getElementById('sidebarToggle');
      const sidebar = document.querySelector('.sidebar');
      const mainContent = document.querySelector('.main-content');
      const topBar = document.querySelector('.top-bar');

      function alignSidebarHeader() {
        if (!sidebar || !topBar) return;
        const headerHeight = Math.ceil(topBar.getBoundingClientRect().bottom);
        sidebar.style.setProperty('--sidebar-header-height', `${headerHeight}px`);
      }

      alignSidebarHeader();
      if (topBar && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(alignSidebarHeader).observe(topBar);
      } else {
        window.addEventListener('resize', alignSidebarHeader);
      }
      
      console.log('=== SIDEBAR TOGGLE DEBUG ===');
      console.log('Button found:', sidebarToggle);
      console.log('Sidebar found:', sidebar);
      console.log('Main content found:', mainContent);
      
      if (!sidebarToggle) {
        console.error('❌ Toggle button NOT found!');
        return;
      }
      if (!sidebar) {
        console.error('❌ Sidebar NOT found!');
        return;
      }
      
      // Set initial state
      let isSidebarOpen = true;
      sidebarToggle.innerHTML = '<i class="fas fa-chevron-left"></i>';
      
      // Toggle function
      function toggleSidebar() {
        console.log('🔄 TOGGLE CLICKED - Current state:', isSidebarOpen);
        
        if (isSidebarOpen) {
          // Close sidebar - keep icons visible
          console.log('🔽 CLOSING sidebar');
          sidebar.classList.add('is-collapsed');
          sidebar.style.width = '60px';
          sidebar.style.overflow = 'hidden';
          
          // Hide text, keep icons visible
          const navTexts = sidebar.querySelectorAll('.nav-item span');
          const navIcons = sidebar.querySelectorAll('.nav-item i');
          
          navTexts.forEach(text => {
            text.style.display = 'none';
          });
          
          navIcons.forEach(icon => {
            icon.style.display = 'block';
            icon.style.margin = '0 auto';
            icon.style.fontSize = '16px';
          });
          
          // Center nav items
          const navItems = sidebar.querySelectorAll('.nav-item');
          navItems.forEach(item => {
            item.style.display = 'flex';
            item.style.justifyContent = 'center';
            item.style.padding = '12px 16px';
          });
          
          if (mainContent) mainContent.style.marginLeft = '60px';
          sidebarToggle.innerHTML = '<i class="fas fa-chevron-right" style="transition: transform 0.3s ease;"></i>';
          sidebarToggle.setAttribute('aria-label', 'Expand sidebar');
          sidebarToggle.title = 'Expand sidebar';
        } else {
          // Open sidebar
          console.log('🔼 OPENING sidebar');
          sidebar.classList.remove('is-collapsed');
          sidebar.style.width = '280px';
          sidebar.style.overflow = 'visible';
          
          // Show text and restore normal layout
          const navTexts = sidebar.querySelectorAll('.nav-item span');
          const navIcons = sidebar.querySelectorAll('.nav-item i');
          
          navTexts.forEach(text => {
            text.style.display = 'inline';
          });
          
          navIcons.forEach(icon => {
            icon.style.display = 'inline';
            icon.style.margin = '0';
            icon.style.fontSize = '14px';
          });
          
          // Restore nav items layout
          const navItems = sidebar.querySelectorAll('.nav-item');
          navItems.forEach(item => {
            item.style.display = 'flex';
            item.style.justifyContent = 'flex-start';
            item.style.padding = '12px 20px';
          });
          
          if (mainContent) mainContent.style.marginLeft = '280px';
          sidebarToggle.innerHTML = '<i class="fas fa-chevron-left" style="transition: transform 0.3s ease;"></i>';
          sidebarToggle.setAttribute('aria-label', 'Collapse sidebar');
          sidebarToggle.title = 'Collapse sidebar';
        }
        isSidebarOpen = !isSidebarOpen;
      }
      
      // Add click listener
      sidebarToggle.addEventListener('click', toggleSidebar);
      
      console.log('✅ Sidebar toggle initialized!');
    });
  