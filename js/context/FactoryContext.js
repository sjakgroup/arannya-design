import { createContext, useContext, useState, useEffect, useCallback } from 'https://esm.sh/react';
import { supabase } from '../config.js';

const FactoryContext = createContext();

// Custom event name for factory change
export const FACTORY_CHANGED_EVENT = 'factory-changed';

export const FactoryProvider = ({ children }) => {
  const [factories, setFactories] = useState([]);
  const [selectedFactory, setSelectedFactory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSingleFactory, setIsSingleFactory] = useState(false);

  // Fetch factories with error handling and loading states
  const fetchFactories = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        setError("User not authenticated");
        return [];
      }

      const { data, error: fetchError } = await supabase
        .rpc('get_user_factories', { p_user_id: user.id });

      if (fetchError) throw fetchError;

      return data || [];
    } catch (err) {
      console.error('Error fetching factories:', err);
      setError('Failed to load factories');
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize factories and set up the selected factory
  useEffect(() => {
    const initializeFactories = async () => {
      const data = await fetchFactories();
      if (data.length === 0) return;

      setFactories(data);
      
      // Check if user has only one factory
      if (data.length === 1) {
        setIsSingleFactory(true);
        setSelectedFactory(data[0]);
        return;
      }
      
      // For multiple factories, check localStorage for previous selection
      const savedFactoryId = localStorage.getItem('selectedFactoryId');
      const factoryToSelect = data.find(f => f.id === savedFactoryId) || data[0];
      setSelectedFactory(factoryToSelect);
    };

    initializeFactories();
  }, [fetchFactories]);

  // Handle factory selection with event dispatching
  const handleSetSelectedFactory = useCallback((factory) => {
    if (!factory) return;
    
    setSelectedFactory(prevFactory => {
      // Only update and dispatch event if factory actually changed
      if (!prevFactory || prevFactory.id !== factory.id) {
        localStorage.setItem('selectedFactoryId', factory.id);
        
        // Dispatch custom event when factory changes
        document.dispatchEvent(new CustomEvent(FACTORY_CHANGED_EVENT, {
          detail: { 
            factory,
            previousFactory: prevFactory 
          }
        }));
        
        return factory;
      }
      return prevFactory;
    });
  }, []);

  // Refresh factory data
  const refreshFactories = useCallback(async () => {
    const data = await fetchFactories();
    setFactories(data);
    
    // Update selected factory in case its data changed
    if (selectedFactory) {
      const updatedFactory = data.find(f => f.id === selectedFactory.id);
      if (updatedFactory) {
        setSelectedFactory(updatedFactory);
      }
    }
    
    return data;
  }, [fetchFactories, selectedFactory]);

  // Context value to be provided
  const contextValue = {
    factories,
    selectedFactory,
    setSelectedFactory: handleSetSelectedFactory,
    refreshFactories,
    loading,
    error,
    isSingleFactory
  };

  return React.createElement(
    FactoryContext.Provider,
    { value: contextValue },
    children
  );
};

/**
 * Custom hook to access factory context
 * @returns {Object} Factory context with:
 * - factories: Array of available factories
 * - selectedFactory: Currently selected factory
 * - setSelectedFactory: Function to change the selected factory
 * - refreshFactories: Function to refresh factory data
 * - loading: Boolean indicating if data is being loaded
 * - error: Any error that occurred
 * - isSingleFactory: Boolean indicating if user has access to only one factory
 */
export const useFactory = () => {
  const context = useContext(FactoryContext);
  if (context === undefined) {
    throw new Error('useFactory must be used within a FactoryProvider');
  }
  return context;
};

/**
 * Hook to listen for factory changes
 * @param {Function} callback - Function to call when factory changes
 * @param {Array} deps - Dependencies for the effect
 */
export const useFactoryChange = (callback, deps = []) => {
  useEffect(() => {
    const handleFactoryChange = (event) => {
      callback(event.detail);
    };

    document.addEventListener(FACTORY_CHANGED_EVENT, handleFactoryChange);
    return () => {
      document.removeEventListener(FACTORY_CHANGED_EVENT, handleFactoryChange);
    };
  }, [callback, ...deps]);
};
