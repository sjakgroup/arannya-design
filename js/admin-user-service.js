import { supabase } from './supabaseClient.js';

export class AdminUserService {
  // Create a new user without email confirmation (admin only)
  static async createUserWithoutConfirmation(userData) {
    try {
      // 1. Create auth user
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: userData.email,
        password: userData.password,
        email_confirm: true, // Skip email confirmation
        user_metadata: {
          first_name: userData.first_name,
          last_name: userData.last_name,
          role: userData.role || 'user'
        }
      });

      if (authError) throw authError;

      // 2. Create profile in public.profiles
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .insert([{
          id: authData.user.id,
          email: userData.email,
          first_name: userData.first_name,
          last_name: userData.last_name,
          role: userData.role || 'user',
          is_active: true,
          created_by: userData.created_by
        }])
        .select();

      if (profileError) throw profileError;

      // 3. If factories are specified, grant access
      if (userData.factories && userData.factories.length > 0) {
        const factoryAccess = userData.factories.map(factoryId => ({
          user_id: authData.user.id,
          factory_id: factoryId,
          access_level: 'user',
          created_by: userData.created_by
        }));

        const { error: accessError } = await supabase
          .from('user_factories')
          .insert(factoryAccess);

        if (accessError) console.error('Error granting factory access:', accessError);
      }

      return {
        success: true,
        user: {
          ...profileData[0],
          id: authData.user.id
        }
      };
    } catch (error) {
      console.error('Error in createUserWithoutConfirmation:', error);
      return {
        success: false,
        error: error.message || 'Failed to create user'
      };
    }
  }

  // Update user details (admin only)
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
        .from('profiles')
        .update(updates)
        .eq('id', userId)
        .select();

      if (error) throw error;

      return { success: true, user: data[0] };
    } catch (error) {
      console.error('Error updating user:', error);
      return { success: false, error: error.message };
    }
  }

  // Get all users with their factory access
  static async getUsersWithAccess() {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          user_factories(
            factory_id,
            factory:factories(id, name)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return {
        success: true,
        users: data.map(user => ({
          ...user,
          factory_access: user.user_factories?.map(uf => uf.factory) || []
        }))
      };
    } catch (error) {
      console.error('Error getting users:', error);
      return { success: false, error: error.message };
    }
  }

  // Toggle user active status
  static async toggleUserStatus(userId, isActive) {
    try {
      // Update auth user
      const { error: authError } = await supabase.auth.admin.updateUserById(userId, {
        user_metadata: { is_active: isActive }
      });

      if (authError) throw authError;

      // Update profile
      const { data, error } = await supabase
        .from('profiles')
        .update({ is_active: isActive })
        .eq('id', userId)
        .select();

      if (error) throw error;

      return { success: true, user: data[0] };
    } catch (error) {
      console.error('Error toggling user status:', error);
      return { success: false, error: error.message };
    }
  }

  // Get all factories for dropdown
  static async getFactoriesForDropdown() {
    try {
      const { data, error } = await supabase
        .from('factories')
        .select('id, name')
        .eq('is_active', true)
        .order('name');

      if (error) throw error;

      return { success: true, factories: data };
    } catch (error) {
      console.error('Error getting factories:', error);
      return { success: false, error: error.message };
    }
  }
}

export default AdminUserService;
