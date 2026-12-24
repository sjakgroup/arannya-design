import { supabase } from './config.js';
import { showNotification } from '../utils/notifications';
import { generateStrongPassword } from '../utils/helpers';

// Cache for storing user data
let userCache = new Map();

// Cache for storing role data
let roleCache = new Map();

// Cache for storing permission data
let permissionCache = new Map();

// Cache TTL in milliseconds (5 minutes)
const CACHE_TTL = 5 * 60 * 1000;

// Clear cache entries older than TTL
const cleanCache = (cache) => {
  const now = Date.now();
  for (const [key, { timestamp }] of cache.entries()) {
    if (now - timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  }
};

export const userService = {
  // Get current user's profile with role and permissions
  async getCurrentUser() {
    try {
      const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
      
      if (authError) throw authError;
      if (!authUser) return { success: false, error: 'Not authenticated' };
      
      // Check cache first
      const cacheKey = `user_${authUser.id}`;
      const cachedData = userCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: { ...cachedData.data, auth: authUser } };
      }
      
      // Get user with role and permissions
      const { data, error } = await supabase
        .from('user_permissions')
        .select('*')
        .eq('user_id', authUser.id);
      
      if (error) throw error;
      
      if (!data || data.length === 0) {
        return { success: false, error: 'User not found' };
      }
      
      // Transform the data into a more usable format
      const userData = {
        id: authUser.id,
        email: authUser.email,
        role: {
          id: data[0].role_id,
          name: data[0].role_name
        },
        permissions: {},
        rawPermissions: data.map(perm => ({
          id: perm.permission_id,
          name: perm.permission_name,
          category: perm.permission_category
        }))
      };
      
      // Group permissions by category
      data.forEach(perm => {
        if (perm.permission_name) {
          if (!userData.permissions[perm.permission_category]) {
            userData.permissions[perm.permission_category] = [];
          }
          userData.permissions[perm.permission_category].push(perm.permission_name);
        }
      });
      
      // Update cache
      userCache.set(cacheKey, {
        data: userData,
        timestamp: Date.now()
      });
      
      return { 
        success: true, 
        data: { ...userData, auth: authUser } 
      };
      
    } catch (error) {
      console.error('Error getting current user:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get user data' 
      };
    }
  },
  
  // Check if current user has a specific permission
  async hasPermission(permissionName) {
    try {
      // For superadmin, always return true
      const { data: userData } = await this.getCurrentUser();
      if (userData?.is_superadmin) return true;
      
      // Check if user has the permission
      if (userData?.permissions) {
        return Object.values(userData.permissions)
          .flat()
          .includes(permissionName);
      }
      
      return false;
    } catch (error) {
      console.error('Error checking permission:', error);
      return false;
    }
  },
  
  // Get all users with pagination and filtering
  async getUsers(options = {}) {
    const {
      page = 1,
      pageSize = 10,
      searchTerm = '',
      roleId = null,
      companyId = null,
      sortBy = 'created_at',
      sortAscending = false
    } = options;
    
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    
    try {
      let query = supabase
        .from('users')
        .select(`
          *,
          role:user_roles(*),
          company:companies(id, name)
        `, { count: 'exact' })
        .eq('is_deleted', false);
      
      // Apply search filter
      if (searchTerm) {
        query = query.or(
          `email.ilike.%${searchTerm}%,first_name.ilike.%${searchTerm}%,last_name.ilike.%${searchTerm}%`
        );
      }
      
      // Apply role filter
      if (roleId) {
        query = query.eq('role_id', roleId);
      }
      
      // Apply company filter (for non-superadmins)
      const { data: currentUser } = await this.getCurrentUser();
      if (!currentUser?.is_superadmin && currentUser?.company_id) {
        query = query.eq('company_id', currentUser.company_id);
      } else if (companyId) {
        query = query.eq('company_id', companyId);
      }
      
      // Apply sorting
      query = query.order(sortBy, { ascending: sortAscending });
      
      // Apply pagination
      query = query.range(from, to);
      
      const { data, count, error } = await query;
      
      if (error) throw error;
      
      return { 
        success: true, 
        data,
        pagination: {
          currentPage: page,
          totalPages: Math.ceil(count / pageSize),
          totalItems: count,
          pageSize
        }
      };
      
    } catch (error) {
      console.error('Error fetching users:', error);
      showNotification(`Error loading users: ${error.message}`, 'error');
      return { 
        success: false, 
        error: error.message,
        data: []
      };
    }
  },
  
  // Get a single user by ID
  async getUserById(userId) {
    try {
      // Check cache first
      const cacheKey = `user_${userId}`;
      const cachedData = userCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      const { data, error } = await supabase
        .from('users')
        .select(`
          *,
          role:user_roles(*),
          company:companies(id, name)
        `)
        .eq('id', userId)
        .single();
      
      if (error) throw error;
      
      // Update cache
      userCache.set(cacheKey, {
        data,
        timestamp: Date.now()
      });
      
      return { success: true, data };
      
    } catch (error) {
      console.error(`Error fetching user ${userId}:`, error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch user' 
      };
    }
  },
  
  // Create a new user
  async createUser(userData) {
    try {
      const { data, error } = await supabase.rpc('create_user_with_role', {
        email: userData.email,
        password: userData.password,
        role_name: userData.roleName,
        company_id: userData.companyId || null
      });
      
      if (error) throw error;
      
      // Clear relevant caches
      userCache.clear();
      
      return { 
        success: true, 
        data: { id: data, ...userData },
        message: 'User created successfully'
      };
      
    } catch (error) {
      console.error('Error creating user:', error);
      return { 
        success: false, 
        error: error.message,
        code: error.code
      };
    }
  },
  
  // Update an existing user with factory access
  async updateUser(userId, updates) {
    const { factory_ids, ...userUpdates } = updates;
    
    try {
      // 1. Update user profile
      const { data, error } = await supabase
        .from('users')
        .update(userUpdates)
        .eq('id', userId)
        .select()
        .single();
      
      if (error) throw error;
      
      // 2. Update factory access if factory_ids provided
      if (Array.isArray(factory_ids)) {
        // Delete existing factory access
        const { error: deleteError } = await supabase
          .from('factory_access')
          .delete()
          .eq('user_id', userId);
          
        if (deleteError) throw deleteError;
        
        // Add new factory access if any
        if (factory_ids.length > 0) {
          const factoryAccess = factory_ids.map(factory_id => ({
            user_id: userId,
            factory_id,
            company_id: userUpdates.company_id || data.company_id
          }));
          
          const { error: accessError } = await supabase
            .from('factory_access')
            .insert(factoryAccess);
            
          if (accessError) throw accessError;
        }
      }
      
      // Clear caches
      userCache.clear();
      
      return { 
        success: true, 
        data: { 
          ...data,
          factory_ids: factory_ids || []
        } 
      };
      
    } catch (error) {
      console.error('Error updating user:', error);
      showNotification(`Failed to update user: ${error.message}`, 'error');
      return { 
        success: false, 
        error: error.message,
        code: error.code
      };
    }
  },
  
  // Get user's factory access
  async getUserFactories(userId) {
    try {
      const { data, error } = await supabase
        .from('factory_access')
        .select('factory_id')
        .eq('user_id', userId);
        
      if (error) throw error;
      
      return { 
        success: true, 
        data: data.map(item => item.factory_id) 
      };
      
    } catch (error) {
      console.error('Error fetching user factories:', error);
      return { success: false, error: error.message };
    }
  },
  
  // Delete a user (soft delete)
  async deleteUser(userId) {
    try {
      const { error } = await supabase
        .from('users')
        .update({ 
          is_deleted: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId);
      
      if (error) throw error;
      
      // Clear relevant caches
      userCache.delete(`user_${userId}`);
      
      return { 
        success: true, 
        message: 'User deleted successfully' 
      };
      
    } catch (error) {
      console.error(`Error deleting user ${userId}:`, error);
      return { 
        success: false, 
        error: error.message || 'Failed to delete user' 
      };
    }
  },
  
  // Get all roles
  async getRoles() {
    try {
      // Check cache first
      const cacheKey = 'all_roles';
      const cachedData = roleCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      const { data, error } = await supabase
        .from('user_roles')
        .select('*')
        .eq('is_deleted', false)
        .order('name');
      
      if (error) throw error;
      
      // Update cache
      roleCache.set(cacheKey, {
        data,
        timestamp: Date.now()
      });
      
      return { success: true, data };
      
    } catch (error) {
      console.error('Error fetching roles:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch roles' 
      };
    }
  },
  
  // Get all permissions
  async getPermissions() {
    try {
      // Check cache first
      const cacheKey = 'all_permissions';
      const cachedData = permissionCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      const { data, error } = await supabase
        .from('permissions')
        .select('*')
        .eq('is_deleted', false)
        .order('category')
        .order('name');
      
      if (error) throw error;
      
      // Group by category
      const groupedData = data.reduce((acc, perm) => {
        if (!acc[perm.category]) {
          acc[perm.category] = [];
        }
        acc[perm.category].push(perm);
        return acc;
      }, {});
      
      // Update cache
      permissionCache.set(cacheKey, {
        data: groupedData,
        timestamp: Date.now()
      });
      
      return { success: true, data: groupedData };
      
    } catch (error) {
      console.error('Error fetching permissions:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch permissions' 
      };
    }
  },
  
  // Update role permissions
  async updateRolePermissions(roleId, permissionIds) {
    try {
      // Start a transaction
      const { data, error } = await supabase.rpc('update_role_permissions', {
        p_role_id: roleId,
        p_permission_ids: permissionIds
      });
      
      if (error) throw error;
      
      // Clear relevant caches
      roleCache.clear();
      permissionCache.clear();
      
      // Clear user caches since permissions might have changed
      userCache.clear();
      
      return { 
        success: true, 
        data,
        message: 'Role permissions updated successfully'
      };
      
    } catch (error) {
      console.error(`Error updating permissions for role ${roleId}:`, error);
      return { 
        success: false, 
        error: error.message || 'Failed to update role permissions' 
      };
    }
  }
};

export default userService;
