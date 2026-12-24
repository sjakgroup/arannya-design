import { supabase } from '../config.js';

export class FactoryManager {
  constructor() {
    this.factories = [];
    this.selectedFactoryId = sessionStorage.getItem('selectedFactoryId');
    this.initialize();
  }

  async initialize() {
    await this.loadFactories();
    this.setupEventListeners();
    
    // If we have a selected factory ID but it's not in the loaded factories, clear the selection
    if (this.selectedFactoryId && !this.factories.some(f => f.id === this.selectedFactoryId)) {
      this.clearSelection();
    }
    
    // If no factory is selected but we have factories, select the first one
    if (!this.selectedFactoryId && this.factories.length > 0) {
      this.selectFactory(this.factories[0].id);
    }
  }

  async loadFactories() {
    try {
      console.log('Loading factories...');
      
      const { data, error } = await supabase
        .from('factories')
        .select('*')
        .order('factory_name', { ascending: true });
      
      if (error) throw error;
      
      this.factories = data || [];
      console.log(`Loaded ${this.factories.length} factories`);
      
      // If we have factories but none is selected, select the first one
      if (this.factories.length > 0 && !this.selectedFactoryId) {
        this.selectFactory(this.factories[0].id);
      }
      
      return this.factories;
    } catch (error) {
      console.error('Error loading factories:', error);
      this.showNotification('Error loading factories', 'error');
      return [];
    }
  }

  selectFactory(factoryId) {
    if (!factoryId) return;
    
    const factory = this.factories.find(f => f.id === factoryId);
    if (!factory) {
      console.warn(`Factory with ID ${factoryId} not found`);
      return;
    }

    const factoryDisplayName = factory.factory_name || factory.name || `Factory ${factoryId}`;
    
    // Update the selected factory ID
    this.selectedFactoryId = factoryId;
    sessionStorage.setItem('selectedFactoryId', factoryId);
    
    // Update the dropdown if it exists
    const factorySelect = document.getElementById('factorySelect');
    if (factorySelect) {
      factorySelect.value = factoryId;
    }
    
    // Dispatch factory-updated event
    this.dispatchFactoryUpdated(factory);
    
    console.log(`Selected factory: ${factoryDisplayName} (${factoryId})`);
    this.showNotification(`Selected factory: ${factoryDisplayName}`, 'success');
  }
  
  clearSelection() {
    this.selectedFactoryId = null;
    sessionStorage.removeItem('selectedFactoryId');
    this.dispatchFactoryUpdated(null);
  }
  
  dispatchFactoryUpdated(factory) {
    const event = new CustomEvent('factory-updated', {
      detail: {
        selectedFactoryId: factory?.id || null,
        factory: factory || null
      },
      bubbles: true
    });
    document.dispatchEvent(event);
  }
  
  getSelectedFactory() {
    if (!this.selectedFactoryId) return null;
    return this.factories.find(f => f.id === this.selectedFactoryId) || null;
  }
  
  setupEventListeners() {
    // Handle factory selection from dropdown
    const factorySelect = document.getElementById('factorySelect');
    if (factorySelect) {
      factorySelect.addEventListener('change', (e) => {
        this.selectFactory(e.target.value);
      });
    }
    
    // Listen for factory updates from other components
    document.addEventListener('factory-created', (e) => {
      this.factories.push(e.detail.factory);
      this.selectFactory(e.detail.factory.id);
    });
    
    document.addEventListener('factory-updated', (e) => {
      const index = this.factories.findIndex(f => f.id === e.detail.factory.id);
      if (index !== -1) {
        this.factories[index] = e.detail.factory;
      }
    });
    
    document.addEventListener('factory-deleted', (e) => {
      this.factories = this.factories.filter(f => f.id !== e.detail.factoryId);
      if (this.selectedFactoryId === e.detail.factoryId) {
        this.clearSelection();
        if (this.factories.length > 0) {
          this.selectFactory(this.factories[0].id);
        }
      }
    });
  }
  
  showNotification(message, type = 'info') {
    // Implement your notification system here
    console.log(`[${type.toUpperCase()}] ${message}`);
    // Example: toast.show(message, { type });
  }
}

// Create a singleton instance
export const factoryManager = new FactoryManager();

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // The manager initializes itself
});
