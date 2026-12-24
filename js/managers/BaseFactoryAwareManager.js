import { supabase } from '../config.js';
import { showNotification } from '../utils/notifications.js';

/**
 * Base class for all factory-aware data managers
 * Provides common CRUD operations and factory-based data loading
 */
export class BaseFactoryAwareManager {
  /**
   * Create a new factory-aware manager
   * @param {string} tableName - The name of the Supabase table
   * @param {Object} options - Configuration options
   * @param {string} options.orderBy - Column to order by (default: 'name')
   * @param {boolean} options.ascending - Sort order (default: true)
   */
  constructor(tableName, options = {}) {
    this.tableName = tableName;
    this.items = [];
    this.factoryId = sessionStorage.getItem('selectedFactoryId');
    this.orderBy = options.orderBy || 'name';
    this.ascending = options.ascending !== false;
    this.debug = true; // Set to false in production
    this.initialize();
  }

  /**
   * Initialize the manager
   */
  initialize() {
    this.log(`Initializing ${this.constructor.name} for ${this.tableName}`);
    this.setupEventListeners();
    
    // Load initial data if factory is already selected
    if (this.factoryId) {
      this.loadItems();
    } else {
      this.log('No factory selected, waiting for factory selection...');
    }
  }

  /**
   * Set up event listeners
   */
  setupEventListeners() {
    // Listen for factory changes - handle multiple event names for compatibility
    const handleFactoryChange = (e) => {
      let factoryId;
      
      // Handle different event formats
      if (e.detail.factory?.id) {
        factoryId = e.detail.factory.id;
      } else if (e.detail.selectedFactoryId) {
        factoryId = e.detail.selectedFactoryId;
      } else if (e.detail.factoryId) {
        factoryId = e.detail.factoryId;
      }
      
      if (factoryId) {
        this.log(`Factory changed to: ${factoryId}`);
        this.factoryId = factoryId;
        this.loadItems();
      }
    };
    
    // Listen for different factory change events
    document.addEventListener('factory-changed', handleFactoryChange);
    document.addEventListener('factoryChanged', handleFactoryChange);
    document.addEventListener('factory-updated', handleFactoryChange);

    // Listen for refresh requests
    document.addEventListener('refresh-data', () => {
      this.log('Received refresh request');
      this.loadItems();
    });
  }

  /**
   * Load items from the database
   */
  async loadItems() {
    if (!this.factoryId) {
      this.log('No factory selected — skipping load', 'warn');
      this.showNotification('Please select a factory first', 'warning');
      return;
    }

    this.log(`Loading items for factory: ${this.factoryId}`);
    this.showLoading(true);
    
    try {
      let query = supabase
        .from(this.tableName)
        .select('*')
        .eq('factory_id', this.factoryId);
      
      // Add ordering if specified
      if (this.orderBy) {
        query = query.order(this.orderBy, { ascending: this.ascending });
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      this.items = data || [];
      this.log(`Loaded ${this.items.length} items`);
      
      // Render the items
      this.renderItems();
      
      // Dispatch event that items were loaded
      this.dispatchEvent('items-loaded', { count: this.items.length });
      
      return this.items;
      
    } catch (error) {
      const errorMsg = `Error loading ${this.tableName}: ${error.message}`;
      this.log(errorMsg, 'error');
      this.showError(errorMsg);
      this.items = [];
      return [];
    } finally {
      this.showLoading(false);
    }
  }

  /**
   * Show or hide loading state
   * @param {boolean} isLoading - Whether to show loading state
   */
  showLoading(isLoading) {
    const container = document.getElementById(`${this.tableName}Container`);
    const loadingEl = document.getElementById(`${this.tableName}Loading`);
    const errorEl = document.getElementById(`${this.tableName}Error`);
    
    if (loadingEl) {
      loadingEl.style.display = isLoading ? 'block' : 'none';
    }
    
    if (errorEl) {
      errorEl.style.display = 'none';
    }
    
    if (container) {
      container.style.opacity = isLoading ? '0.7' : '1';
      container.style.pointerEvents = isLoading ? 'none' : 'auto';
    }
  }

  /**
   * Show an error message
   * @param {string} message - The error message
   */
  showError(message) {
    console.error(`[${this.constructor.name}]`, message);
    
    // Show in UI if error element exists
    const errorEl = document.getElementById(`${this.tableName}Error`);
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.style.display = 'block';
    }
    
    // Show toast notification
    this.showNotification(message, 'error');
  }

  /**
   * Show a notification
   * @param {string} message - The message to show
   * @param {string} type - The type of notification (success, error, warning, info)
   */
  showNotification(message, type = 'info') {
    this.log(`[${type.toUpperCase()}] ${message}`);
    
    // Use the notification utility if available
    if (typeof showNotification === 'function') {
      showNotification(message, type);
    } else {
      // Fallback to console
      const logMethod = {
        success: console.log,
        error: console.error,
        warning: console.warn,
        info: console.info
      }[type] || console.log;
      
      logMethod(`[${this.constructor.name}] ${message}`);
    }
  }

  /**
   * Log a message to the console if debugging is enabled
   * @param {string} message - The message to log
   * @param {string} level - The log level (log, info, warn, error)
   */
  log(message, level = 'log') {
    if (!this.debug) return;
    
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] [${this.constructor.name}] ${message}`;
    
    switch (level) {
      case 'info':
        console.info(logMessage);
        break;
      case 'warn':
        console.warn(logMessage);
        break;
      case 'error':
        console.error(logMessage);
        break;
      case 'debug':
        console.debug(logMessage);
        break;
      default:
        console.log(logMessage);
    }
  }

  /**
   * Dispatch a custom event
   * @param {string} eventName - The name of the event
   * @param {Object} detail - The event details
   */
  dispatchEvent(eventName, detail = {}) {
    const event = new CustomEvent(`${this.tableName}:${eventName}`, {
      detail: {
        ...detail,
        manager: this,
        tableName: this.tableName,
        factoryId: this.factoryId
      },
      bubbles: true
    });
    
    document.dispatchEvent(event);
  }

  /**
   * Render the items (must be implemented by child classes)
   */
  renderItems() {
    throw new Error('renderItems() must be implemented by child class');
  }

  /**
   * Refresh the data
   */
  refresh() {
    this.log('Refreshing data...');
    return this.loadItems();
  }

  /**
   * Create a new item
   * @param {Object} itemData - The item data
   * @returns {Promise<Object>} The created item
   */
  async createItem(itemData) {
    try {
      if (!this.factoryId) {
        throw new Error('No factory selected');
      }

      this.log(`Creating new item in ${this.tableName}`, 'info');
      
      const item = {
        ...itemData,
        factory_id: this.factoryId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .insert([item])
        .select();

      if (error) throw error;
      
      this.log(`Successfully created item: ${data?.[0]?.id || 'unknown'}`, 'success');
      this.showNotification('Item created successfully', 'success');
      
      // Refresh the data
      await this.refresh();
      
      // Dispatch event
      this.dispatchEvent('item-created', { item: data[0] });
      
      return data?.[0];
      
    } catch (error) {
      const errorMsg = `Error creating item: ${error.message}`;
      this.log(errorMsg, 'error');
      this.showError(errorMsg);
      throw error;
    }
  }

  /**
   * Update an item
   * @param {string} id - The ID of the item to update
   * @param {Object} updates - The updates to apply
   * @returns {Promise<Object>} The updated item
   */
  async updateItem(id, updates) {
    try {
      this.log(`Updating item ${id} in ${this.tableName}`, 'info');
      
      const updateData = {
        ...updates,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from(this.tableName)
        .update(updateData)
        .eq('id', id)
        .select();

      if (error) throw error;
      
      this.log(`Successfully updated item: ${id}`, 'success');
      this.showNotification('Item updated successfully', 'success');
      
      // Refresh the data
      await this.refresh();
      
      // Dispatch event
      this.dispatchEvent('item-updated', { 
        id, 
        updates: updateData,
        item: data?.[0] 
      });
      
      return data?.[0];
      
    } catch (error) {
      const errorMsg = `Error updating item: ${error.message}`;
      this.log(errorMsg, 'error');
      this.showError(errorMsg);
      throw error;
    }
  }

  /**
   * Delete an item
   * @param {string} id - The ID of the item to delete
   * @returns {Promise<boolean>} True if successful
   */
  async deleteItem(id) {
    try {
      if (!confirm('Are you sure you want to delete this item?')) {
        return false;
      }
      
      this.log(`Deleting item ${id} from ${this.tableName}`, 'warn');
      
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      this.log(`Successfully deleted item: ${id}`, 'success');
      this.showNotification('Item deleted successfully', 'success');
      
      // Refresh the data
      await this.refresh();
      
      // Dispatch event
      this.dispatchEvent('item-deleted', { id });
      
      return true;
      
    } catch (error) {
      const errorMsg = `Error deleting item: ${error.message}`;
      this.log(errorMsg, 'error');
      this.showError(errorMsg);
      throw error;
    }
  }
}
