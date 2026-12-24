import { supabase } from '../supabaseClient.js';
import { validateEmail, sanitizeInput, validateUuid, validateSecretKey } from '../utils/validation.js';

// Error messages
const ERROR_MESSAGES = {
  INVALID_EMAIL: 'Please provide a valid email address',
  INVALID_UUID: 'Invalid ID format',
  INVALID_SECRET: 'Invalid company secret key',
  USER_EXISTS: 'A user with this email already exists',
  COMPANY_NOT_FOUND: 'Company not found or access denied',
  UNAUTHORIZED: 'You do not have permission to perform this action',
  USER_NOT_FOUND: 'User not found',
  ROLE_NOT_FOUND: 'Role not found',
  FACTORY_NOT_FOUND: 'One or more factories not found'
};

/**
 * User Service
 * Handles all user-related operations including creation, role assignment, and factory access
 */
export class UserService {
  /**
   * Creates a new user with the specified role and factory access
   * @param {Object} options - User creation options
   * @param {string} options.companyId - The company ID
   * @param {string} options.secretKey - The company secret key for verification
   * @param {string} options.email - User's email
   * @param {string} options.password - User's password
   * @param {string} options.firstName - User's first name
   * @param {string} options.lastName - User's last name
   * @param {string} options.roleId - ID of the role to assign
   * @param {Array<string>} [options.factoryIds=[]] - Array of factory IDs for access
   * @param {string} options.createdBy - ID of the user creating this user
   * @returns {Promise<Object>} Result of the operation
   */
  static async createUser({ 
    companyId, 
    secretKey, 
    email, 
    password, 
    firstName, 
    lastName, 
    roleId, 
    factoryIds = [], 
    createdBy 
  }) {
    try {
      // Validate inputs
      if (!validateEmail(email)) {
        throw new Error(ERROR_MESSAGES.INVALID_EMAIL);
      }

      if (!validateUuid(companyId) || !validateUuid(roleId) || 
          (createdBy && !validateUuid(createdBy))) {
        throw new Error(ERROR_MESSAGES.INVALID_UUID);
      }

      if (!validateSecretKey(secretKey)) {
        throw new Error(ERROR_MESSAGES.INVALID_SECRET);
      }

      // Verify company and secret key
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .select('id, company_secret_key')
        .eq('id', companyId)
        .single();

      if (companyError || !company) {
        throw new Error(ERROR_MESSAGES.COMPANY_NOT_FOUND);
      }

      if (company.company_secret_key !== secretKey) {
        throw new Error(ERROR_MESSAGES.INVALID_SECRET);
      }

      // Check if user already exists
      const { data: existingUser } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingUser) {
        throw new Error(ERROR_MESSAGES.USER_EXISTS);
      }

      // Verify role exists and belongs to company
      const { data: role } = await supabase
        .from('roles')
        .select('id')
        .eq('id', roleId)
        .eq('company_id', companyId)
        .single();

      if (!role) {
        throw new Error(ERROR_MESSAGES.ROLE_NOT_FOUND);
      }

      // Verify factories exist and belong to company
      if (factoryIds.length > 0) {
        const { data: validFactories, error: factoryError } = await supabase
          .from('factories')
          .select('id')
          .eq('company_id', companyId)
          .in('id', factoryIds);

        if (factoryError || !validFactories || validFactories.length !== factoryIds.length) {
          throw new Error(ERROR_MESSAGES.FACTORY_NOT_FOUND);
        }
      }

      // Start transaction
      const { data: user, error: createError } = await supabase.rpc('create_company_user', {
        p_email: email,
        p_password: password,
        p_first_name: sanitizeInput(firstName),
        p_last_name: sanitizeInput(lastName),
        p_company_id: companyId,
        p_role_id: roleId,
        p_factory_ids: factoryIds,
        p_created_by: createdBy
      });

      if (createError) throw createError;

      return {
        success: true,
        data: user
      };
    } catch (error) {
      console.error('Error in UserService.createUser:', error);
      return {
        success: false,
        error: error.message || 'Failed to create user',
        code: error.code
      };
    }
  }

  /**
   * Gets all users for a company with their roles and factory access
   * @param {string} companyId - The company ID
   * @param {string} [currentUserId] - Optional current user ID for permission checks
   * @returns {Promise<Object>} List of users with their details
   */
  static async getUsers(companyId, currentUserId = null) {
    try {
      if (!validateUuid(companyId)) {
        throw new Error(ERROR_MESSAGES.INVALID_UUID);
      }

      // If current user is provided, check if they have permission to view users
      if (currentUserId) {
        const hasPermission = await this.checkPermission(currentUserId, 'can_view_users');
        if (!hasPermission) {
          throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
        }
      }

      // Get users with their roles and factory access
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          email,
          first_name,
          last_name,
          phone,
          is_active,
          created_at,
          updated_at,
          user_roles(
            role_id,
            roles(
              id,
              name,
              permissions
            )
          ),
          factory_access(
            factory_id,
            factories(
              id,
              name,
              address
            )
          )
        `)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Transform the data for easier consumption
      const users = data.map(user => ({
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        fullName: `${user.first_name} ${user.last_name}`,
        phone: user.phone,
        isActive: user.is_active,
        roles: user.user_roles?.map(ur => ({
          id: ur.roles?.id,
          name: ur.roles?.name,
          permissions: ur.roles?.permissions || {}
        })) || [],
        factories: user.factory_access?.map(fa => ({
          id: fa.factories?.id,
          name: fa.factories?.name,
          address: fa.factories?.address
        })) || [],
        createdAt: user.created_at,
        updatedAt: user.updated_at
      }));

      return {
        success: true,
        data: users
      };
    } catch (error) {
      console.error('Error in UserService.getUsers:', error);
      return {
        success: false,
    }

      };
    } catch (error) {
      console.error('Error in UserService.getUsers:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch users',
        code: error.code
      };
    }
  }

/**
 * Updates a user's information
 * @param {string} userId - The ID of the user to update
 * @param {Object} updates - Fields to update
 * @param {string} [updates.firstName] - New first name
 * @param {string} [updates.lastName] - New last name
 * @param {string} [updates.phone] - New phone number
 * @param {boolean} [updates.isActive] - Whether the user is active
 * @param {string} [updates.roleId] - New role ID (requires permission)
 * @param {Array<string>} [updates.factoryIds] - New factory access (requires permission)
 * @param {string} currentUserId - ID of the user making the request
 * @returns {Promise<Object>} Result of the operation
 */
static async updateUser(userId, updates, currentUserId) {
  try {
    if (!validateUuid(userId) || !validateUuid(currentUserId)) {
      throw new Error(ERROR_MESSAGES.INVALID_UUID);
    }

    // Get current user's permissions
    const isAdmin = await this.checkPermission(currentUserId, 'can_manage_users');
    const isSelf = userId === currentUserId;

    // Non-admin users can only update their own basic info
    if (!isAdmin && !isSelf) {
      throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
    }

    // Only admins can update role, factory access, or active status
    if ((updates.roleId || updates.factoryIds || 'isActive' in updates) && !isAdmin) {
      throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
    }

    // Start transaction
    let updatedUser;
    
    // Update basic profile if needed
    if (updates.firstName || updates.lastName || updates.phone || 'isActive' in updates) {
      const profileUpdates = {};
      if (updates.firstName) profileUpdates.first_name = sanitizeInput(updates.firstName);
      if (updates.lastName) profileUpdates.last_name = sanitizeInput(updates.lastName);
      if (updates.phone !== undefined) profileUpdates.phone = updates.phone;
      if ('isActive' in updates) profileUpdates.is_active = updates.isActive;
      profileUpdates.updated_at = new Date().toISOString();

      const { data: userData, error: updateError } = await supabase
        .from('profiles')
        .update(profileUpdates)
        .eq('id', userId)
        .select()
        .single();

      if (updateError) throw updateError;
      updatedUser = userData;
    }

    // Update role if needed (admin only)
    if (updates.roleId && isAdmin) {
      await this.updateUserRole(userId, updates.roleId, currentUserId);
    }

    // Update factory access if needed (admin only)
    if (updates.factoryIds && isAdmin) {
      await this.updateUserFactories(userId, updates.factoryIds, currentUserId);
    }

    // If we didn't update the profile but need to return user data
    if (!updatedUser) {
      const { data: userData, error: fetchError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (fetchError) throw fetchError;
      updatedUser = userData;
    }

    return { 
      success: true, 
      data: updatedUser 
    };
  } catch (error) {
    console.error('Error updating user:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to update user',
      code: error.code
    };
  }
}

/**
 * Deactivates a user (soft delete)
 * @param {string} userId - The ID of the user to deactivate
 * @param {string} currentUserId - ID of the user making the request
 * @returns {Promise<Object>} Result of the operation
 */
static async deactivateUser(userId, currentUserId) {
  try {
    if (!validateUuid(userId) || !validateUuid(currentUserId)) {
      throw new Error(ERROR_MESSAGES.INVALID_UUID);
    }

    // Check if current user has permission to deactivate users
    const hasPermission = await this.checkPermission(currentUserId, 'can_manage_users');
    if (!hasPermission) {
      throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
    }

    // Soft delete by setting is_active to false
    const { error } = await supabase
      .from('profiles')
      .update({ 
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    if (error) throw error;

    return { success: true };
  } catch (error) {
    console.error('Error deactivating user:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to deactivate user',
      code: error.code
    };
  }
}

/**
 * Updates a user's role
 * @param {string} userId - The ID of the user
 * @param {string} roleId - The new role ID
 * @param {string} currentUserId - ID of the user making the request
 * @returns {Promise<Object>} Result of the operation
 */
static async updateUserRole(userId, roleId, currentUserId) {
  try {
    if (!validateUuid(userId) || !validateUuid(roleId) || !validateUuid(currentUserId)) {
      throw new Error(ERROR_MESSAGES.INVALID_UUID);
    }

    // Check if current user has permission to update roles
    const hasPermission = await this.checkPermission(currentUserId, 'can_manage_roles');
    if (!hasPermission) {
      throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
    }

    // Verify the role exists
    const { data: role, error: roleError } = await supabase
      .from('roles')
      .select('id')
      .eq('id', roleId)
      .single();

    if (roleError || !role) {
      throw new Error(ERROR_MESSAGES.ROLE_NOT_FOUND);
    }

    // Remove all existing roles (users can only have one role in this implementation)
    const { error: deleteError } = await supabase
      .from('user_roles')
      .delete()
      .eq('user_id', userId);

    if (deleteError) throw deleteError;

    // Add the new role
    const { error: insertError } = await supabase
      .from('user_roles')
      .insert([
        { 
          user_id: userId, 
          role_id: roleId,
          created_by: currentUserId,
          created_at: new Date().toISOString()
        }
      ]);

    if (insertError) throw insertError;

    return { success: true };
  } catch (error) {
    console.error('Error updating user role:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to update user role',
      code: error.code
    };
  }
}

/**
 * Updates a user's factory access
 * @param {string} userId - The ID of the user
 * @param {Array<string>} factoryIds - Array of factory IDs
 * @param {string} currentUserId - ID of the user making the request
 * @returns {Promise<Object>} Result of the operation
 */
static async updateUserFactories(userId, factoryIds, currentUserId) {
  try {
    if (!validateUuid(userId) || !validateUuid(currentUserId) || 
        !Array.isArray(factoryIds) || factoryIds.some(id => !validateUuid(id))) {
      throw new Error(ERROR_MESSAGES.INVALID_UUID);
    }

    // Check if current user has permission to update factory access
    const hasPermission = await this.checkPermission(currentUserId, 'can_manage_factories');
    if (!hasPermission) {
      throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
    }

    // Start transaction
    const { error: deleteError } = await supabase
      .from('factory_access')
      .delete()
      .eq('user_id', userId);

    if (deleteError) throw deleteError;

    // If no factory IDs provided, we're done
    if (factoryIds.length === 0) {
      return { success: true };
    }

    // Add new factory access
    const factoryAccess = factoryIds.map(factoryId => ({
      user_id: userId,
      factory_id: factoryId,
      created_by: currentUserId,
      created_at: new Date().toISOString()
    }));

    const { error: insertError } = await supabase
      .from('factory_access')
      .insert(factoryAccess);

    if (insertError) throw insertError;

    return { success: true };
  } catch (error) {
    console.error('Error updating user factories:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to update user factory access',
      code: error.code
    };
  }
}

/**
 * Checks if a user has a specific permission
 * @param {string} userId - The ID of the user
 * @param {string} permission - The permission to check
 * @returns {Promise<boolean>} Whether the user has the permission
 */
static async checkPermission(userId, permission) {
  try {
    if (!validateUuid(userId)) {
      console.error('Invalid user ID:', userId);
      return false;
    }

    const { data, error } = await supabase
      .from('user_roles')
      .select(`
        roles (
          permissions->${permission}
        )
      `)
      .eq('user_id', userId);

    if (error) {
      console.error('Error checking permission:', error);
      return false;
    }

    // Check if any of the user's roles have the permission
    return data.some(ur => 
      ur.roles && 
      ur.roles.permissions && 
      ur.roles.permissions[permission] === true
    );
  } catch (error) {
    console.error('Error in checkPermission:', error);
    return false;
  }
}

/**
 * Gets all available roles for a company
 * @param {string} companyId - The company ID
 * @returns {Promise<Object>} List of roles
 */
static async getCompanyRoles(companyId) {
  try {
    if (!validateUuid(companyId)) {
      throw new Error(ERROR_MESSAGES.INVALID_UUID);
    }

    const { data, error } = await supabase
      .from('roles')
      .select('*')
      .eq('company_id', companyId)
      .order('name');

    if (error) throw error;

    return { 
      success: true, 
      data: data.map(role => ({
        id: role.id,
        name: role.name,
        description: role.description,
        permissions: role.permissions || {},
        isSystemRole: role.is_system_role || false,
        createdAt: role.created_at,
        updatedAt: role.updated_at
      }))
    };
  } catch (error) {
    console.error('Error getting company roles:', error);
    return { 
      success: false, 
      error: error.message || 'Failed to get company roles',
      code: error.code
    };
  }
}

static async deleteUser(userId) {
  try {
    // First delete from auth.users (requires admin privileges)
    const { error: authError } = await supabase.auth.admin.deleteUser(userId);
    if (authError) throw authError;

    // Then delete from profiles (cascading will handle user_factories)
    const { error: profileError } = await supabase
      .from('profiles')
      .delete()
      .eq('id', userId);

    if (profileError) throw profileError;

    return { success: true };
  } catch (error) {
    console.error('Error in UserService.deleteUser:', error);
    return {
      success: false,
      error: error.message || 'Failed to delete user',
      code: error.code
    };
  }
}
