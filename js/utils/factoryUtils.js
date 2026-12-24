import { supabase } from '../config.js';
import { showNotification } from './notifications.js';

/**
 * Utility class for factory-related operations
 */
export class FactoryUtils {
  /**
   * Get the current selected factory ID
   * @returns {string|null} The selected factory ID or null if not set
   */
  static getSelectedFactoryId() {
    return sessionStorage.getItem('selectedFactoryId');
  }

  /**
   * Set the selected factory ID
   * @param {string} factoryId - The factory ID to set as selected
   */
  static setSelectedFactoryId(factoryId) {
    if (!factoryId) {
      sessionStorage.removeItem('selectedFactoryId');
    } else {
      sessionStorage.setItem('selectedFactoryId', factoryId);
    }
  }

  /**
   * Get the current factory context
   * @returns {Promise<Object>} The factory context with ID and name
   */
  static async getFactoryContext() {
    const factoryId = this.getSelectedFactoryId();
    if (!factoryId) {
      return { id: null, name: 'No Factory Selected' };
    }

    try {
      const { data, error } = await supabase
        .from('factories')
        .select('id, name')
        .eq('id', factoryId)
        .single();

      if (error) throw error;
      
      return data || { id: factoryId, name: 'Unknown Factory' };
    } catch (error) {
      console.error('Error getting factory context:', error);
      showNotification('Error loading factory information', 'error');
      return { id: factoryId, name: 'Error Loading Factory' };
    }
  }

  /**
   * Check if the user has access to the specified factory
   * @param {string} factoryId - The factory ID to check access for
   * @param {string} userId - The user ID to check access for
   * @returns {Promise<boolean>} True if the user has access, false otherwise
   */
  static async hasFactoryAccess(factoryId, userId) {
    if (!factoryId || !userId) return false;

    try {
      const { data, error } = await supabase
        .rpc('has_factory_access', {
          p_user_id: userId,
          p_factory_id: factoryId
        });

      if (error) throw error;
      return data === true;
    } catch (error) {
      console.error('Error checking factory access:', error);
      return false;
    }
  }

  /**
   * Get all factories the user has access to
   * @param {string} userId - The user ID to get factories for
   * @returns {Promise<Array>} Array of factory objects
   */
  static async getUserFactories(userId) {
    if (!userId) return [];

    try {
      const { data, error } = await supabase
        .rpc('get_user_factories', {
          p_user_id: userId
        });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error getting user factories:', error);
      showNotification('Error loading factories', 'error');
      return [];
    }
  }

  /**
   * Update the factory dropdown in the UI
   * @param {string} selectedFactoryId - The ID of the factory to select
   * @param {Array} factories - Array of factory objects
   */
  static updateFactoryDropdown(selectedFactoryId, factories) {
    const factorySelect = document.getElementById('factorySelect');
    if (!factorySelect) return;

    // Clear existing options
    factorySelect.innerHTML = '';

    // Add default option
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = 'Select a factory';
    factorySelect.appendChild(defaultOption);

    // Add factory options
    factories.forEach(factory => {
      const option = document.createElement('option');
      option.value = factory.id;
      option.textContent = factory.name || `Factory ${factory.id.substring(0, 8)}`;
      option.selected = factory.id === selectedFactoryId;
      factorySelect.appendChild(option);
    });
  }

  /**
   * Initialize the factory selector component
   * @param {string} userId - The current user's ID
   * @param {Function} onFactoryChange - Callback when factory selection changes
   */
  static async initFactorySelector(userId, onFactoryChange) {
    if (!userId) {
      console.warn('No user ID provided for factory selector initialization');
      return;
    }

    try {
      // Get user's factories
      const factories = await this.getUserFactories(userId);
      
      // Update the dropdown
      const selectedFactoryId = this.getSelectedFactoryId();
      this.updateFactoryDropdown(selectedFactoryId, factories);

      // Set up change handler
      const factorySelect = document.getElementById('factorySelect');
      if (factorySelect) {
        factorySelect.addEventListener('change', async (e) => {
          const newFactoryId = e.target.value;
          this.setSelectedFactoryId(newFactoryId);
          
          if (onFactoryChange) {
            const factory = factories.find(f => f.id === newFactoryId);
            onFactoryChange(newFactoryId, factory);
          }
          
          // Dispatch event for other components
          const event = new CustomEvent('factory-updated', {
            detail: {
              selectedFactoryId: newFactoryId,
              factory: factories.find(f => f.id === newFactoryId) || null
            },
            bubbles: true
          });
          document.dispatchEvent(event);
        });
      }
      
      // If no factory is selected but we have factories, select the first one
      if (!selectedFactoryId && factories.length > 0) {
        this.setSelectedFactoryId(factories[0].id);
        
        if (onFactoryChange) {
          onFactoryChange(factories[0].id, factories[0]);
        }
        
        // Dispatch initial factory selection
        const event = new CustomEvent('factory-updated', {
          detail: {
            selectedFactoryId: factories[0].id,
            factory: factories[0]
          },
          bubbles: true
        });
        document.dispatchEvent(event);
      }
      
      return factories;
    } catch (error) {
      console.error('Error initializing factory selector:', error);
      showNotification('Error initializing factory selector', 'error');
      return [];
    }
  }
}

export default FactoryUtils;
