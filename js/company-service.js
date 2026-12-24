/**
 * Company Service
 * Handles company-related operations including creation, management, and role-based access
 */

import { supabase } from './supabaseClient';

/**
 * Validates company data before creation
 * @param {Object} companyData - Company data to validate
 * @returns {{isValid: boolean, error?: string}} Validation result
 */
const validateCompanyData = (companyData) => {
  const requiredFields = [
    'company_name',
    'admin_email',
    'admin_first_name',
    'admin_last_name',
    'admin_phone'
  ];

  const missingFields = requiredFields.filter(field => !companyData[field]);
  if (missingFields.length > 0) {
    return {
      isValid: false,
      error: `Missing required fields: ${missingFields.join(', ')}`
    };
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(companyData.admin_email)) {
    return {
      isValid: false,
      error: 'Invalid email format'
    };
  }

  return { isValid: true };
};

/**
 * Creates a new company with an admin user and sets up default roles
 * @param {Object} companyData - Company and admin user data
 * @returns {Promise<Object>} Result of the operation
 */
export const createCompanyWithAdmin = async (companyData) => {
  try {
    console.log('Creating company with admin:', companyData);
    
    // Validate input data
    const { isValid, error: validationError } = validateCompanyData(companyData);
    if (!isValid) {
      throw new Error(validationError);
    }

    // Check for existing company with same email/phone/GST
    const { data: existingCompany, error: checkError } = await supabase
      .from('companies')
      .select('id')
      .or(`email.eq.${companyData.company_email},phone.eq.${companyData.company_phone},gst_number.eq.${companyData.gst_number}`)
      .single();

    if (existingCompany && !checkError) {
      throw new Error('A company with this email, phone, or GST number already exists');
    }

    // Start a transaction
    const { data, error } = await supabase.rpc('create_company_with_admin', {
      company_name: companyData.company_name,
      industry: companyData.industry || 'Other',
      company_email: companyData.company_email || companyData.admin_email,
      company_phone: companyData.company_phone || companyData.admin_phone,
      company_address: companyData.company_address || 'Not provided',
      city: companyData.city || 'Not provided',
      state: companyData.state || 'Not provided',
      pincode: companyData.pincode || '000000',
      gst_number: companyData.gst_number || 'Not provided',
      admin_email: companyData.admin_email,
      admin_first_name: companyData.admin_first_name,
      admin_last_name: companyData.admin_last_name,
      admin_phone: companyData.admin_phone
    });

    if (error || !data || !data.success) {
      console.error('Error creating company:', error || data);
      throw new Error(error?.message || data?.error || 'Failed to create company');
    }

    // Get the newly created company with secret key
    const { data: company, error: fetchError } = await supabase
      .from('companies')
      .select('*')
      .eq('id', data.company_id)
      .single();

    if (fetchError || !company) {
      console.error('Error fetching created company:', fetchError);
      throw new Error('Company was created but could not be retrieved');
    }

    // Create default roles for the company
    const { error: roleError } = await createDefaultRoles(company.id);
    if (roleError) {
      console.error('Error creating default roles:', roleError);
      throw new Error('Failed to set up company roles');
    }

    console.log('Company created successfully:', company);
    return { 
      success: true, 
      data: {
        ...company,
        // Don't expose the secret key in logs
        company_secret_key: undefined
      },
      secretKey: company.company_secret_key // Only include in the response
    };
    
  } catch (error) {
    console.error('Error in createCompanyWithAdmin:', error);
    return { 
      success: false, 
      error: error.message || 'An error occurred while creating the company',
      code: error.code
    };
  }
};

/**
 * Creates default roles for a new company
 * @param {string} companyId - The ID of the company
 * @returns {Promise<{error: Error | null}>} Error if any
 */
const createDefaultRoles = async (companyId) => {
  try {
    const defaultRoles = [
      {
        name: 'Super Admin',
        description: 'Full access to all features and settings',
        permissions: {
          can_manage_users: true,
          can_manage_roles: true,
          can_manage_factories: true,
          can_manage_settings: true,
          can_view_reports: true,
          can_export_data: true
        },
        is_system_role: true
      },
      {
        name: 'Manager',
        description: 'Can manage most features but not system settings',
        permissions: {
          can_manage_users: true,
          can_manage_roles: false,
          can_manage_factories: true,
          can_manage_settings: false,
          can_view_reports: true,
          can_export_data: true
        },
        is_system_role: true
      },
      {
        name: 'Viewer',
        description: 'Can view data but not make changes',
        permissions: {
          can_manage_users: false,
          can_manage_roles: false,
          can_manage_factories: false,
          can_manage_settings: false,
          can_view_reports: true,
          can_export_data: false
        },
        is_system_role: true
      }
    ];

    // Insert all default roles
    const { error } = await supabase
      .from('roles')
      .insert(
        defaultRoles.map(role => ({
          ...role,
          company_id: companyId,
          permissions: role.permissions
        }))
      );

    return { error };
  } catch (error) {
    console.error('Error creating default roles:', error);
    return { error };
  }
};

/**
 * Gets company details by ID with role-based access control
 * @param {string} companyId - The ID of the company to fetch
 * @param {boolean} includeSecret - Whether to include the secret key in the response
 * @returns {Promise<Object>} Company data
 */
export const getCompanyById = async (companyId, includeSecret = false) => {
  try {
    if (!companyId) {
      throw new Error('Company ID is required');
    }

    // Get the current user's company ID
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      throw new Error('User not authenticated');
    }

    // Build the select query
    let query = supabase
      .from('companies')
      .select('*')
      .eq('id', companyId);

    // Only include secret key if explicitly requested and user has permission
    if (includeSecret) {
      const hasPermission = await checkUserPermission(user.id, 'can_manage_settings');
      if (!hasPermission) {
        throw new Error('Insufficient permissions to view company secret');
      }
    } else {
      // Exclude secret key by default
      query = query.select('*').not('company_secret_key', 'is', null);
    }

    const { data, error } = await query.single();

    if (error) throw error;
    if (!data) throw new Error('Company not found');

    // Check if user has access to this company
    const hasAccess = await checkUserCompanyAccess(user.id, companyId);
    if (!hasAccess) {
      throw new Error('You do not have access to this company');
    }

    // Clean up the response
    const result = { ...data };
    if (!includeSecret) {
      delete result.company_secret_key;
    }

    return { success: true, data: result };
  } catch (error) {
    console.error('Error fetching company:', error);
    return { 
      success: false, 
      error: error.message,
      code: error.code || 'COMPANY_FETCH_ERROR'
    };
  }
};

/**
 * Checks if a user has a specific permission
 * @param {string} userId - The ID of the user
 * @param {string} permission - The permission to check
 * @returns {Promise<boolean>} Whether the user has the permission
 */
const checkUserPermission = async (userId, permission) => {
  try {
    const { data, error } = await supabase
      .from('user_roles')
      .select('roles(permissions)')
      .eq('user_id', userId)
      .not('roles.permissions', 'is', null);

    if (error) throw error;
    
    return data.some(ur => 
      ur.roles && 
      ur.roles.permissions && 
      ur.roles.permissions[permission] === true
    );
  } catch (error) {
    console.error('Error checking user permission:', error);
    return false;
  }
};

/**
 * Checks if a user has access to a specific company
 * @param {string} userId - The ID of the user
 * @param {string} companyId - The ID of the company
 * @returns {Promise<boolean>} Whether the user has access
 */
const checkUserCompanyAccess = async (userId, companyId) => {
  try {
    // First check if user is a super admin
    const { data: superAdminCheck, error: superAdminError } = await supabase
      .from('user_roles')
      .select('roles(company_id, is_system_role)')
      .eq('user_id', userId)
      .eq('roles.is_system_role', true)
      .single();

    if (superAdminCheck) return true;

    // If not super admin, check company access
    const { data, error } = await supabase
      .from('user_roles')
      .select('roles(company_id)')
      .eq('user_id', userId)
      .eq('roles.company_id', companyId)
      .single();

    if (error) throw error;
    return !!data;
  } catch (error) {
    console.error('Error checking company access:', error);
    return false;
  }
};

/**
 * Updates company information with validation and permission checks
 * @param {string} companyId - The ID of the company to update
 * @param {Object} updates - Fields to update
 * @returns {Promise<Object>} Result of the update operation
 */
export const updateCompany = async (companyId, updates) => {
  try {
    if (!companyId) {
      throw new Error('Company ID is required');
    }

    // Get the current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      throw new Error('User not authenticated');
    }

    // Check if user has permission to update company
    const hasPermission = await checkUserPermission(user.id, 'can_manage_settings');
    if (!hasPermission) {
      throw new Error('Insufficient permissions to update company');
    }

    // Prepare the update data
    const updateData = { ...updates };
    
    // Never allow updating the secret key through this method
    if ('company_secret_key' in updateData) {
      delete updateData.company_secret_key;
    }

    // Handle specific field validations
    if (updateData.email) {
      // Check for duplicate email
      const { data: existing } = await supabase
        .from('companies')
        .select('id')
        .eq('email', updateData.email)
        .neq('id', companyId)
        .single();
      
      if (existing) {
        throw new Error('A company with this email already exists');
      }
    }

    // Add updated_at timestamp
    updateData.updated_at = new Date().toISOString();

    // Perform the update
    const { data, error } = await supabase
      .from('companies')
      .update(updateData)
      .eq('id', companyId)
      .select()
      .single();

    if (error) throw error;

    // Clean up the response
    const result = { ...data };
    delete result.company_secret_key; // Never return the secret key in regular responses

    return { success: true, data: result };
  } catch (error) {
    console.error('Error updating company:', error);
    return { 
      success: false, 
      error: error.message,
      code: error.code || 'COMPANY_UPDATE_ERROR'
    };
  }
};

/**
 * Regenerates a company's secret key
 * @param {string} companyId - The ID of the company
 * @returns {Promise<Object>} The new secret key
 */
export const regenerateCompanySecret = async (companyId) => {
  try {
    if (!companyId) {
      throw new Error('Company ID is required');
    }

    // Get the current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      throw new Error('User not authenticated');
    }

    // Check if user has permission to update company
    const hasPermission = await checkUserPermission(user.id, 'can_manage_settings');
    if (!hasPermission) {
      throw new Error('Insufficient permissions to regenerate company secret');
    }

    // Generate a new secret key
    const newSecret = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    // Update the company with the new secret key
    const { data, error } = await supabase
      .from('companies')
      .update({ 
        company_secret_key: newSecret,
        updated_at: new Date().toISOString()
      })
      .eq('id', companyId)
      .select('company_secret_key')
      .single();

    if (error) throw error;

    return { 
      success: true, 
      data: {
        company_id: companyId,
        company_secret_key: data.company_secret_key
      }
    };
  } catch (error) {
    console.error('Error regenerating company secret:', error);
    return { 
      success: false, 
      error: error.message,
      code: error.code || 'SECRET_REGENERATION_ERROR'
    };
  }
};
      .from('companies')
      .update(updates)
      .eq('id', companyId);

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error('Error updating company:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Gets a company by its secret key
 * @param {string} secretKey - The company's secret key
 * @returns {Promise<Object>} Company data
 */
export const getCompanyBySecretKey = async (secretKey) => {
  try {
    if (!secretKey) {
      throw new Error('Secret key is required');
    }

    const { data, error } = await supabase
      .from('companies')
      .select('*')
      .eq('company_secret_key', secretKey)
      .single();

    if (error) throw error;
    if (!data) throw new Error('Invalid company secret key');

    // Don't return the secret key in the response
    const result = { ...data };
    delete result.company_secret_key;

    return { success: true, data: result };
  } catch (error) {
    console.error('Error getting company by secret key:', error);
    return { 
      success: false, 
      error: error.message,
      code: 'INVALID_SECRET_KEY'
    };
  }
};

// Export all functions
export default {
  createCompanyWithAdmin,
  getCompanyById,
  updateCompany,
  regenerateCompanySecret,
  getCompanyBySecretKey,
  // Internal methods (for testing)
  _internal: {
    checkUserPermission,
    checkUserCompanyAccess
  }
};
