/**
 * Factory Service
 * Handles factory-related operations including CRUD operations and user access management
 */

import { supabase } from './config.js';

/**
 * Fetches all factories accessible by the current user
 * @returns {Promise<Object>} List of factories with access info or error
 */
export const getFactories = async () => {
  try {
    // Get the current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      throw new Error(userError?.message || 'No authenticated user');
    }
    
    // Call the RPC with the current user's ID
    const { data, error } = await supabase.rpc('get_factories_for_user', {
      p_user_id: user.id
    });
    
    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error('Error fetching factories:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Sets the default factory for the current user
 * @param {string} factoryId - ID of the factory to set as default
 * @returns {Promise<Object>} Success status or error
 */
export const setDefaultFactory = async (factoryId) => {
  try {
    // Get the current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      throw new Error(userError?.message || 'No authenticated user');
    }
    
    // Call the RPC with both user_id and factory_id
    const { error } = await supabase.rpc('set_default_factory', {
      p_user_id: user.id,
      p_factory_id: factoryId
    });
    
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error setting default factory:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Adds a user to a factory with specified access level
 * @param {string} userEmail - Email of the user to add
 * @param {string} factoryId - ID of the factory
 * @param {string} [accessLevel='user'] - Access level (admin, manager, user)
 * @returns {Promise<Object>} Success status or error
 */
export const addUserToFactory = async (userEmail, factoryId, accessLevel = 'user') => {
  try {
    const { error } = await supabase.rpc('add_user_to_factory', {
      user_email: userEmail,
      factory_id: factoryId,
      access_level: accessLevel
    });
    
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error adding user to factory:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Creates a new factory
 * @param {Object} factoryData - Factory data to create
 * @returns {Promise<Object>} Created factory or error
 */
export const createFactory = async (factoryData) => {
  try {
    // Get current user's company ID and user ID
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('User not authenticated');

    const { data: userData, error: userDataError } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (userDataError || !userData) throw new Error('User company not found');
    
    console.log('Creating factory for company ID:', userData.company_id);

    // Add company_id and created_by to factory data
    const factoryToCreate = {
      ...factoryData,
      company_id: userData.company_id,
      created_by: user.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { data: factory, error } = await supabase
      .from('factories')
      .insert([factoryToCreate])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data: factory };
  } catch (error) {
    console.error('Error creating factory:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Updates an existing factory
 * @param {string} factoryId - ID of the factory to update
 * @param {Object} updates - Fields to update
 * @returns {Promise<Object>} Updated factory or error
 */
export const updateFactory = async (factoryId, updates) => {
  try {
    // Verify the factory belongs to the user's company
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('User not authenticated');

    const { data: userData, error: userDataError } = await supabase
      .from('users')
      .select('company_id')
      .eq('auth_user_id', user.id)
      .single();

    if (userDataError || !userData) throw new Error('User company not found');

    // Add updated_by and updated_at
    const updatesToApply = {
      ...updates,
      updated_by: user.id,
      updated_at: new Date().toISOString()
    };

    const { data: factory, error } = await supabase
      .from('factories')
      .update(updatesToApply)
      .eq('id', factoryId)
      .eq('company_id', userData.company_id)
      .select()
      .single();

    if (error) throw error;
    if (!factory) throw new Error('Factory not found or not authorized');

    return { success: true, data: factory };
  } catch (error) {
    console.error('Error updating factory:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Deletes a factory
 * @param {string} factoryId - ID of the factory to delete
 * @returns {Promise<Object>} Success status or error
 */
export const deleteFactory = async (factoryId) => {
  try {
    // Verify the factory belongs to the user's company
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('User not authenticated');

    const { data: userData, error: userDataError } = await supabase
      .from('users')
      .select('company_id')
      .eq('auth_user_id', user.id)
      .single();

    if (userDataError || !userData) throw new Error('User company not found');

    const { error } = await supabase
      .from('factories')
      .delete()
      .eq('id', factoryId)
      .eq('company_id', userData.company_id);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error deleting factory:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Gets factory by ID
 * @param {string} factoryId - ID of the factory to fetch
 * @returns {Promise<Object>} Factory data or error
 */
export const getFactoryById = async (factoryId) => {
  try {
    // Verify the factory belongs to the user's company
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error('User not authenticated');

    const { data: userData, error: userDataError } = await supabase
      .from('users')
      .select('company_id')
      .eq('auth_user_id', user.id)
      .single();

    if (userDataError || !userData) throw new Error('User company not found');

    const { data: factory, error } = await supabase
      .from('factories')
      .select('*')
      .eq('id', factoryId)
      .eq('company_id', userData.company_id)
      .single();

    if (error) throw error;
    if (!factory) throw new Error('Factory not found or not authorized');

    return { success: true, data: factory };
  } catch (error) {
    console.error('Error fetching factory:', error);
    return { success: false, error: error.message };
  }
};
