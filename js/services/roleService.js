// Role Service - Centralized dynamic role management
import { supabase, ensureSupabaseInitialized } from '../config.js';

// Cache for storing role data
let roleCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Clear cache entries older than TTL
const cleanCache = () => {
  const now = Date.now();
  for (const [key, { timestamp }] of roleCache.entries()) {
    if (now - timestamp > CACHE_TTL) {
      roleCache.delete(key);
    }
  }
};

export const roleService = {
  // Get all system roles dynamically from roles table
  async getSystemRoles() {
    try {
      // Check cache first
      const cacheKey = 'system_roles';
      const cachedData = roleCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      // Ensure Supabase is initialized
      const initializedSupabase = await ensureSupabaseInitialized();
      
      // Fetch from roles table (filter system roles)
      const { data, error } = await initializedSupabase
        .from('roles')
        .select('*')
        .eq('is_system_role', true) // Only system roles
        .order('name', { ascending: true });
      
      if (error) throw error;
      
      // Update cache
      roleCache.set(cacheKey, {
        data: data || [],
        timestamp: Date.now()
      });
      
      return { success: true, data: data || [] };
      
    } catch (error) {
      console.error('Error fetching system roles:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch system roles' 
      };
    }
  },

  // Get all user roles (from roles table - custom roles)
  async getUserRoles() {
    try {
      // Check cache first
      const cacheKey = 'user_roles';
      const cachedData = roleCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      // Ensure Supabase is initialized
      const initializedSupabase = await ensureSupabaseInitialized();
      
      // Fetch from roles table (filter custom roles)
      const { data, error } = await initializedSupabase
        .from('roles')
        .select('*')
        .eq('is_system_role', false) // Only custom roles
        .order('name', { ascending: true });
      
      if (error) throw error;
      
      // Update cache
      roleCache.set(cacheKey, {
        data: data || [],
        timestamp: Date.now()
      });
      
      return { success: true, data: data || [] };
      
    } catch (error) {
      console.error('Error fetching user roles:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch user roles' 
      };
    }
  },

  // Get all roles from roles table (main roles table)
  async getRoles() {
    try {
      // Check cache first
      const cacheKey = 'all_roles';
      const cachedData = roleCache.get(cacheKey);
      
      if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
        return { success: true, data: cachedData.data };
      }
      
      // Ensure Supabase is initialized
      const initializedSupabase = await ensureSupabaseInitialized();
      
      // Fetch from roles table (all roles)
      const { data, error } = await initializedSupabase
        .from('roles')
        .select('*')
        .order('name', { ascending: true });
      
      if (error) throw error;
      
      // Update cache
      roleCache.set(cacheKey, {
        data: data || [],
        timestamp: Date.now()
      });
      
      return { success: true, data: data || [] };
      
    } catch (error) {
      console.error('Error fetching roles:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch roles' 
      };
    }
  },

  // Populate role dropdown dynamically
  async populateRoleDropdown(selectElementId, options = {}) {
    const {
      includeEmpty = true,
      emptyText = 'Select Role',
      useSystemRoles = true,
      valueField = 'id',
      textField = 'name',
      showDescription = false
    } = options;

    try {
      const selectElement = document.getElementById(selectElementId);
      if (!selectElement) {
        console.warn(`Select element with ID '${selectElementId}' not found`);
        return { success: false, error: 'Select element not found' };
      }

      // Clear existing options
      selectElement.innerHTML = '';

      // Add empty option if requested
      if (includeEmpty) {
        const emptyOption = document.createElement('option');
        emptyOption.value = '';
        emptyOption.textContent = emptyText;
        selectElement.appendChild(emptyOption);
      }

      // Get roles based on preference
      let rolesResult;
      if (useSystemRoles) {
        rolesResult = await this.getSystemRoles();
      } else {
        rolesResult = await this.getRoles();
      }

      if (!rolesResult.success) {
        throw new Error(rolesResult.error);
      }

      const roles = rolesResult.data;

      // Add role options
      roles.forEach(role => {
        const option = document.createElement('option');
        option.value = role[valueField] || role.id;
        
        let displayText = role[textField] || role.name;
        
        if (showDescription && role.description) {
          displayText += ` - ${role.description}`;
        }
        
        option.textContent = displayText;
        
        // Add title attribute for tooltip
        if (role.description) {
          option.title = role.description;
        }
        
        // Add data attributes for additional info
        option.setAttribute('data-role-id', role.id);
        option.setAttribute('data-role-key', role.key || '');
        option.setAttribute('data-role-description', role.description || '');
        
        selectElement.appendChild(option);
      });

      console.log(`✅ Successfully populated ${roles.length} roles in '${selectElementId}' dropdown`);
      
      return { 
        success: true, 
        data: { 
          rolesCount: roles.length,
          selectElementId 
        } 
      };

    } catch (error) {
      console.error(`Error populating role dropdown '${selectElementId}':`, error);
      
      // Show error in dropdown
      const selectElement = document.getElementById(selectElementId);
      if (selectElement) {
        selectElement.innerHTML = '<option value="">Error loading roles</option>';
      }
      
      return { 
        success: false, 
        error: error.message 
      };
    }
  },

  // Check if user has specific role
  async hasRole(userId, roleKey) {
    try {
      const initializedSupabase = await ensureSupabaseInitialized();
      
      const { data, error } = await initializedSupabase
        .from('user_roles')
        .select('roles!inner(name)')
        .eq('user_id', userId)
        .eq('roles.name', roleKey)
        .eq('is_active', true)
        .single();
      
      if (error) return false;
      return !!data;
      
    } catch (error) {
      console.error('Error checking user role:', error);
      return false;
    }
  },

  // Clear role cache
  clearCache() {
    roleCache.clear();
    console.log('Role cache cleared');
  },

  // Get role by name
  async getRoleByKey(roleKey) {
    try {
      const initializedSupabase = await ensureSupabaseInitialized();
      
      const { data, error } = await initializedSupabase
        .from('roles')
        .select('*')
        .eq('name', roleKey)
        .single();
      
      if (error) throw error;
      return { success: true, data };
      
    } catch (error) {
      console.error('Error fetching role by key:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to fetch role' 
      };
    }
  }
};

// Export for backward compatibility
export default roleService;
