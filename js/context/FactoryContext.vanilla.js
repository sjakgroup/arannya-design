/**
 * Factory Context - Vanilla JavaScript Implementation
 * This provides factory selection and management functionality
 */

// Event name for factory change
export const FACTORY_CHANGED_EVENT = 'factory-changed';

class FactoryContext {
  constructor() {
    this.factories = [];
    this.selectedFactory = null;
    this.loading = false;
    this.error = null;
    this.listeners = new Set();
    
    // Load initial factory state from session storage
    this.initialize();
  }
  
  async initialize() {
    try {
      this.loading = true;
      await this.loadFactories();
      
      // Try to restore selected factory from session storage
      const savedFactoryId = sessionStorage.getItem('selectedFactoryId');
      if (savedFactoryId) {
        const factory = this.factories.find(f => f.id === savedFactoryId);
        if (factory) {
          this.selectedFactory = factory;
        }
      }
      
      // If no factory is selected and we have factories, select the first one
      if (!this.selectedFactory && this.factories.length > 0) {
        this.selectedFactory = this.factories[0];
      }
      
      this.notifyListeners();
    } catch (error) {
      console.error('Error initializing FactoryContext:', error);
      this.error = error;
    } finally {
      this.loading = false;
    }
  }
  
  async loadFactories() {
    // In a real implementation, this would fetch from your API
    // For now, we'll use a placeholder
    this.factories = [
      { id: 'default', name: 'Default Factory' }
    ];
  }
  
  setSelectedFactory(factory) {
    if (factory && this.factories.some(f => f.id === factory.id)) {
      this.selectedFactory = factory;
      sessionStorage.setItem('selectedFactoryId', factory.id);
      this.notifyListeners();
      
      // Dispatch custom event
      const event = new CustomEvent(FACTORY_CHANGED_EVENT, {
        detail: { factory }
      });
      window.dispatchEvent(event);
      return true;
    }
    return false;
  }
  
  getCurrentFactory() {
    return this.selectedFactory;
  }
  
  isSingleFactory() {
    return this.factories.length === 1;
  }
  
  addListener(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }
  
  notifyListeners() {
    const context = {
      factories: [...this.factories],
      selectedFactory: this.selectedFactory,
      loading: this.loading,
      error: this.error,
      isSingleFactory: this.isSingleFactory(),
      setSelectedFactory: this.setSelectedFactory.bind(this),
      getCurrentFactory: this.getCurrentFactory.bind(this),
      refreshFactories: this.initialize.bind(this)
    };
    
    for (const listener of this.listeners) {
      try {
        listener(context);
      } catch (error) {
        console.error('Error in FactoryContext listener:', error);
      }
    }
  }
}

// Create a singleton instance
export const factoryContext = new FactoryContext();

// For backward compatibility
window.factoryContext = factoryContext;

// Initialize when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => factoryContext.initialize());
} else {
  factoryContext.initialize();
}
