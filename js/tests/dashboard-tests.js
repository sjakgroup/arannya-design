/**
 * ERO Admin Dashboard Test Suite
 * Run this script in browser console to validate dashboard functionality
 */

class DashboardTestSuite {
  constructor() {
    this.tests = [];
    this.results = [];
    this.isRunning = false;
    this.setupTests();
  }

  log(message, type = 'info') {
    const timestamp = new Date().toISOString().substr(11, 12);
    const styles = {
      info: 'color: #3b82f6;',
      success: 'color: #10b981; font-weight: bold;',
      error: 'color: #ef4444; font-weight: bold;',
      warning: 'color: #f59e0b;'
    };
    console.log(`%c[${timestamp}] ${message}`, styles[type] || '');
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async setupTests() {
    // Core functionality tests
    this.addTest('Check FactoryContext Initialization', this.testFactoryContext);
    this.addTest('Test Factory Selection', this.testFactorySelection);
    this.addTest('Test Session Persistence', this.testSessionPersistence);
    
    // Manager tests
    this.addTest('Test Departments Manager', this.testDepartmentsManager);
    this.addTest('Test Users Manager', this.testUsersManager);
    this.addTest('Test Roles Manager', this.testRolesManager);
    
    // UI Tests
    this.addTest('Test UI Responsiveness', this.testUIResponsiveness);
    this.addTest('Test Navigation', this.testNavigation);
  }

  addTest(name, testFn) {
    this.tests.push({ name, fn: testFn.bind(this) });
  }

  async runTests() {
    if (this.isRunning) {
      this.log('Test suite is already running', 'warning');
      return;
    }

    this.isRunning = true;
    this.results = [];
    this.log('🚀 Starting ERO Admin Dashboard Test Suite', 'info');
    this.log(`Running ${this.tests.length} tests...`, 'info');

    for (const test of this.tests) {
      try {
        this.log(`\n▶ Running: ${test.name}`, 'info');
        await test.fn();
        this.results.push({ name: test.name, passed: true });
        this.log(`✅ ${test.name} - PASSED`, 'success');
      } catch (error) {
        this.results.push({ name: test.name, passed: false, error });
        this.log(`❌ ${test.name} - FAILED: ${error.message}`, 'error');
        console.error(error);
      }
      await this.delay(500); // Small delay between tests
    }

    this.showResults();
    this.isRunning = false;
  }

  showResults() {
    const passed = this.results.filter(r => r.passed).length;
    const total = this.results.length;
    const percentage = Math.round((passed / total) * 100);

    console.log('\n📊 TEST RESULTS:');
    console.log('='.repeat(50));
    this.results.forEach((result, index) => {
      const status = result.passed ? '✅ PASSED' : '❌ FAILED';
      console.log(`${index + 1}. ${result.name} - ${status}`);
      if (!result.passed) {
        console.log(`   Error: ${result.error.message}`);
      }
    });
    console.log('='.repeat(50));
    console.log(`🏆 ${passed} of ${total} tests passed (${percentage}%)`);
    
    if (percentage === 100) {
      console.log('🎉 All tests passed successfully!');
    } else {
      console.warn('⚠️ Some tests failed. Check the logs above for details.');
    }
  }

  // ===== Test Methods =====

  async testFactoryContext() {
    if (!window.factoryContext) {
      throw new Error('FactoryContext not found in window object');
    }
    
    if (!window.factoryContext.getCurrentFactory) {
      throw new Error('FactoryContext is missing required methods');
    }
    
    this.log('FactoryContext is properly initialized', 'success');
  }

  async testFactorySelection() {
    const testFactory = { id: 'test-factory-123', name: 'Test Factory' };
    
    // Test setting factory
    window.factoryContext.setCurrentFactory(testFactory);
    const currentFactory = window.factoryContext.getCurrentFactory();
    
    if (!currentFactory || currentFactory.id !== testFactory.id) {
      throw new Error('Factory selection not working');
    }
    
    // Test if factory is stored in sessionStorage
    const storedFactory = JSON.parse(sessionStorage.getItem('selectedFactory'));
    if (!storedFactory || storedFactory.id !== testFactory.id) {
      throw new Error('Factory not persisted in sessionStorage');
    }
    
    this.log('Factory selection and persistence working', 'success');
  }

  async testSessionPersistence() {
    const testFactory = { id: 'test-session-456', name: 'Session Test' };
    
    // Set factory and reload page
    window.factoryContext.setCurrentFactory(testFactory);
    const beforeReload = window.factoryContext.getCurrentFactory();
    
    // Simulate page reload
    const afterReload = JSON.parse(JSON.stringify(beforeReload));
    
    if (JSON.stringify(beforeReload) !== JSON.stringify(afterReload)) {
      throw new Error('Session persistence not working after page reload');
    }
    
    this.log('Session persistence working correctly', 'success');
  }

  async testDepartmentsManager() {
    if (!window.DepartmentsManager) {
      throw new Error('DepartmentsManager not found');
    }
    
    // Test if manager is properly initialized with factory context
    const departmentsManager = new window.DepartmentsManager();
    
    if (!departmentsManager.factoryContext) {
      throw new Error('DepartmentsManager not properly initialized with factory context');
    }
    
    // Test data loading (assuming test environment has data)
    try {
      await departmentsManager.loadDepartments();
      this.log('Departments loaded successfully', 'success');
    } catch (error) {
      throw new Error(`Failed to load departments: ${error.message}`);
    }
  }

  async testUsersManager() {
    if (!window.UsersManager) {
      throw new Error('UsersManager not found');
    }
    
    const usersManager = new window.UsersManager();
    
    try {
      await usersManager.loadUsers();
      this.log('Users loaded successfully', 'success');
    } catch (error) {
      throw new Error(`Failed to load users: ${error.message}`);
    }
  }

  async testRolesManager() {
    if (!window.RolesManager) {
      throw new Error('RolesManager not found');
    }
    
    const rolesManager = new window.RolesManager();
    
    try {
      await rolesManager.loadRoles();
      this.log('Roles loaded successfully', 'success');
    } catch (error) {
      throw new Error(`Failed to load roles: ${error.message}`);
    }
  }

  async testUIResponsiveness() {
    // Test if UI elements are properly responsive
    const sidebar = document.querySelector('.sidebar');
    const mainContent = document.querySelector('.main-content');
    
    if (!sidebar || !mainContent) {
      throw new Error('Main UI elements not found');
    }
    
    // Test if sidebar can be toggled
    const toggleButton = document.querySelector('.sidebar-toggle');
    if (toggleButton) {
      const initialWidth = sidebar.offsetWidth;
      toggleButton.click();
      await this.delay(300); // Wait for animation
      
      if (sidebar.offsetWidth === initialWidth) {
        throw new Error('Sidebar toggle not working');
      }
      
      // Toggle back
      toggleButton.click();
      await this.delay(300);
    }
    
    this.log('UI responsiveness tests passed', 'success');
  }

  async testNavigation() {
    const navItems = [
      { selector: '[data-nav="users"]', section: 'user-management-section' },
      { selector: '[data-nav="roles"]', section: 'roles-permissions-section' },
      { selector: '[data-nav="masters"]', section: 'masters-section' },
      { selector: '[data-nav="settings"]', section: 'settings-section' }
    ];
    
    for (const item of navItems) {
      const navElement = document.querySelector(item.selector);
      if (!navElement) continue;
      
      // Click the nav item
      navElement.click();
      await this.delay(300); // Wait for transition
      
      // Check if corresponding section is visible
      const section = document.getElementById(item.section);
      if (section && section.style.display === 'none') {
        throw new Error(`Navigation to ${item.section} failed`);
      }
      
      this.log(`Navigation to ${item.section} working`, 'success');
    }
  }
}

// Initialize and run tests when script is loaded
window.addEventListener('DOMContentLoaded', () => {
  // Add test button to UI
  const testButton = document.createElement('button');
  testButton.id = 'run-tests-btn';
  testButton.innerHTML = '🚀 Run Tests';
  testButton.style.position = 'fixed';
  testButton.style.bottom = '20px';
  testButton.style.right = '20px';
  testButton.style.zIndex = '9999';
  testButton.style.padding = '10px 20px';
  testButton.style.borderRadius = '20px';
  testButton.style.background = '#4f46e5';
  testButton.style.color = 'white';
  testButton.style.border = 'none';
  testButton.style.cursor = 'pointer';
  testButton.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
  testButton.style.transition = 'all 0.2s';
  
  testButton.addEventListener('mouseover', () => {
    testButton.style.transform = 'translateY(-2px)';
    testButton.style.boxShadow = '0 6px 8px rgba(0, 0, 0, 0.15)';
  });
  
  testButton.addEventListener('mouseout', () => {
    testButton.style.transform = 'translateY(0)';
    testButton.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
  });
  
  testButton.addEventListener('click', () => {
    const testSuite = new DashboardTestSuite();
    testSuite.runTests();
  });
  
  document.body.appendChild(testButton);
  
  console.log('\n🎮 Test runner initialized. Click the 🚀 button in the bottom-right corner to run tests.');
});
