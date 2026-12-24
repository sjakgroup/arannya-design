import { supabase } from '../supabaseClient.js';

export class UserManagementService {
  /**
   * Create a new user with email confirmation skipped (admin only)
   * @param {Object} userData - User data including email, password, profile info
   * @returns {Promise<{success: boolean, data: Object|null, error: string|null}>}
   */
  static async createUser(userData) {
    try {
      console.log('Creating user with data:', JSON.stringify(userData, null, 2));
      
      // 1. Create auth user
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: userData.email,
        password: userData.password,
        email_confirm: true, // Skip email confirmation
        user_metadata: {
          first_name: userData.firstName,
          last_name: userData.lastName,
          role: userData.role || 'user'
        }
      });

      if (authError) {
        console.error('Auth error:', authError);
        throw new Error(authError.message || 'Failed to create auth user');
      }

      console.log('Auth user created:', authData.user.id);

      // 2. Create profile in public.users table
      const { data: userProfile, error: profileError } = await supabase
        .from('users')
        .insert([{
          auth_user_id: authData.user.id,
          email: userData.email,
          first_name: userData.firstName,
          last_name: userData.lastName,
          role: userData.role || 'user',
          company_id: userData.companyId,
          is_active: true,
          created_by: userData.createdBy
        }])
        .select()
        .single();

      if (profileError) {
        console.error('Profile creation error:', profileError);
        // Clean up auth user if profile creation fails
        await supabase.auth.admin.deleteUser(authData.user.id);
        throw new Error(profileError.message || 'Failed to create user profile');
      }

      console.log('User profile created:', userProfile.id);

      // 3. If factories are specified, grant access
      if (userData.factories && userData.factories.length > 0) {
        const factoryAccess = userData.factories.map(factoryId => ({
          user_id: userProfile.id,
          factory_id: factoryId,
          access_level: 'user',
          created_by: userData.createdBy
        }));

        const { error: accessError } = await supabase
          .from('user_factories')
          .insert(factoryAccess);

        if (accessError) {
          console.error('Error granting factory access:', accessError);
          // Don't fail the whole operation for factory access errors
        }
      }

      return {
        success: true,
        data: {
          ...userProfile,
          id: authData.user.id // Return auth ID for consistency
        }
      };
    } catch (error) {
      console.error('Error in createUser:', error);
      return {
        success: false,
        error: error.message || 'Failed to create user',
        details: error
      };
    }
  }

  /**
   * Get all users with their factory access
   * @param {string} companyId - Company ID to filter users
   * @returns {Promise<{success: boolean, data: Array|null, error: string|null}>}
   */
  static async getUsers(companyId) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select(`
          *,
          company:companies(id, name),
          user_factories(
            factory_id,
            factory:factories(id, name)
          )
        `)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return {
        success: true,
        data: data.map(user => ({
          ...user,
          factory_access: user.user_factories?.map(uf => uf.factory) || []
        }))
      };
    } catch (error) {
      console.error('Error getting users:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch users',
        details: error
      };
    }
  }

  /**
   * Update user details
   * @param {string} userId - User ID to update
   * @param {Object} updates - Fields to update
   * @returns {Promise<{success: boolean, data: Object|null, error: string|null}>}
   */
  static async updateUser(userId, updates) {
    try {
      // Update auth user if email is being changed
      if (updates.email) {
        const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
          email: updates.email,
          user_metadata: {
            first_name: updates.first_name,
            last_name: updates.last_name,
            role: updates.role
          }
        });

        if (authError) throw authError;
      }

      // Update profile
      const { data, error } = await supabase
        .from('users')
        .update(updates)
        .eq('auth_user_id', userId)
        .select()
        .single();

      if (error) throw error;

      return { success: true, data };
    } catch (error) {
      console.error('Error updating user:', error);
      return {
        success: false,
        error: error.message || 'Failed to update user',
        details: error
      };
    }
  }

  /**
   * Toggle user active status
   * @param {string} userId - User ID to update
   * @param {boolean} isActive - New status
   * @returns {Promise<{success: boolean, data: Object|null, error: string|null}>}
   */
  static async toggleUserStatus(userId, isActive) {
    try {
      // Update auth user
      const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
        user_metadata: { is_active: isActive }
      });

      if (authError) throw authError;

      // Update profile
      const { data, error } = await supabase
        .from('users')
        .update({ is_active: isActive })
        .eq('auth_user_id', userId)
        .select()
        .single();

      if (error) throw error;

      return { success: true, data };
    } catch (error) {
      console.error('Error toggling user status:', error);
      return {
        success: false,
        error: error.message || 'Failed to update user status',
        details: error
      };
    }
  }

  /**
   * Get all active factories for dropdown
   * @param {string} companyId - Company ID to filter factories
   * @returns {Promise<{success: boolean, data: Array|null, error: string|null}>}
   */
  static async getFactories(companyId) {
    try {
      const { data, error } = await supabase
        .from('factories')
        .select('id, name')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('name');

      if (error) throw error;

      return { success: true, data };
    } catch (error) {
      console.error('Error getting factories:', error);
      return {
        success: false,
        error: error.message || 'Failed to fetch factories',
        details: error
      };
    }
  }
}

export default UserManagementService;
