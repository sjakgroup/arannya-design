import { FactorySelector } from './FactorySelector.js';

export const Header = () => {
  return (
    `<header class="app-header">
      <div class="header-content">
        <div class="logo">
          <h1>SJAK</h1>
        </div>
        <div class="header-actions">
          <div id="factory-selector-container"></div>
          <div class="user-menu">
            <button id="user-menu-button" class="user-menu-button">
              <i class="fas fa-user"></i>
              <span id="username">User</span>
              <i class="fas fa-chevron-down"></i>
            </button>
            <div id="user-dropdown" class="user-dropdown">
              <a href="#" id="profile-link">Profile</a>
              <a href="#" id="settings-link">Settings</a>
              <a href="#" id="logout-link">Logout</a>
            </div>
          </div>
        </div>
      </div>
    </header>`
  );
};

export const initHeader = async () => {
  // Render the header
  const headerElement = document.createElement('div');
  headerElement.innerHTML = Header();
  document.body.insertBefore(headerElement.firstChild, document.body.firstChild);

  // Initialize factory selector
  const factorySelectorContainer = document.getElementById('factory-selector-container');
  if (factorySelectorContainer) {
    const factorySelector = document.createElement('factory-selector');
    factorySelectorContainer.appendChild(factorySelector);
  }

  // Initialize user menu toggle
  const userMenuButton = document.getElementById('user-menu-button');
  const userDropdown = document.getElementById('user-dropdown');
  
  if (userMenuButton && userDropdown) {
    userMenuButton.addEventListener('click', (e) => {
      e.stopPropagation();
      userDropdown.classList.toggle('show');
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!userMenuButton.contains(e.target) && !userDropdown.contains(e.target)) {
        userDropdown.classList.remove('show');
      }
    });
  }

  // Set username if available
  const { data: { user } } = await supabase.auth.getUser();
  const usernameElement = document.getElementById('username');
  if (usernameElement && user) {
    usernameElement.textContent = user.email || 'User';
  }

  // Logout handler
  const logoutLink = document.getElementById('logout-link');
  if (logoutLink) {
    logoutLink.addEventListener('click', async (e) => {
      e.preventDefault();
      const { error } = await supabase.auth.signOut();
      if (!error) {
        window.location.href = '/index.html';
      }
    });
  }
};
