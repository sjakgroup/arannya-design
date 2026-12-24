import { supabase } from './config';
import { showNotification } from '../utils/notifications';

// Cache for storing company data
let companyCache = null;

export const companyService = {
  // Register a new company
  async registerCompany(companyData) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .insert([{
          name: companyData.companyName,
          email: companyData.email,
          phone: companyData.phone,
          gst_number: companyData.gstNumber,
          address: companyData.address,
          city: companyData.city,
          state: companyData.state,
          country: companyData.country,
          postal_code: companyData.postalCode,
          created_by: companyData.createdBy
        }])
        .select('*')
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error registering company:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to register company' 
      };
    }
  },

  // Get company by ID
  async getCompanyById(companyId, forceRefresh = false) {
    // Return cached data if available and not forcing refresh
    if (companyCache?.id === companyId && !forceRefresh) {
      return { success: true, data: companyCache, cached: true };
    }

    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('id', companyId)
        .is('is_deleted', false)
        .single();

      if (error) throw error;
      
      // Update cache
      companyCache = data;
      
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching company:', error);
      showNotification(`Error loading company: ${error.message}`, 'error');
      return { success: false, error: error.message };
    }
  },
  
  // Get current user's company
  async getMyCompany() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      
      // First try to get company from user's metadata
      if (user.user_metadata?.company_id) {
        return this.getCompanyById(user.user_metadata.company_id);
      }
      
      // Fallback to querying the users table
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('company_id')
        .eq('auth_user_id', user.id)
        .single();
        
      if (userError) throw userError;
      if (!userData?.company_id) throw new Error('No company associated with this user');
      
      return this.getCompanyById(userData.company_id);
    } catch (error) {
      console.error('Error getting user company:', error);
      return { success: false, error: error.message };
    }
  },

  // Update company
  async updateCompany(companyId, updates) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .update(updates)
        .eq('id', companyId)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error updating company:', error);
      return { success: false, error: error.message };
    }
  },

  // Get company by secret key (for API authentication)
  async getCompanyBySecretKey(secretKey) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('*')
        .eq('company_secret_key', secretKey)
        .is('is_deleted', false)
        .single();

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching company by secret key:', error);
      return { success: false, error: error.message };
    }
  },

  // Regenerate company secret key
  async regenerateSecretKey(companyId) {
    try {
      const { data, error } = await supabase.rpc('regenerate_company_secret_key', {
        p_company_id: companyId
      });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error regenerating secret key:', error);
      return { success: false, error: error.message };
    }
  },

  // Check if email exists
  async checkEmailExists(email) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('email')
        .eq('email', email)
        .is('is_deleted', false)
        .single();

      return { exists: !!data };
    } catch (error) {
      return { exists: false };
    }
  },

  // Check if phone exists
  async checkPhoneExists(phone) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('phone')
        .eq('phone', phone)
        .is('is_deleted', false)
        .single();

      return { exists: !!data };
    } catch (error) {
      return { exists: false };
    }
  },

  // Check if GST exists
  async checkGstExists(gstNumber) {
    if (!gstNumber) return { exists: false };
    
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('gst_number')
        .eq('gst_number', gstNumber)
        .is('is_deleted', false)
        .single();

      return { exists: !!data };
    } catch (error) {
      return { exists: false };
    }
  },

  // Get all companies (for super admin)
  async getAllCompanies(options = {}) {
    const {
      page = 1,
      pageSize = 10,
      searchTerm = '',
      sortBy = 'name',
      sortAscending = true
    } = options;
    
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    
    try {
      let query = supabase
        .from('active_companies')
        .select('*', { count: 'exact' });
      
      // Apply search filter
      if (searchTerm) {
        query = query.or(
          `name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`
        );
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
      console.error('Error fetching companies:', error);
      showNotification(`Error loading companies: ${error.message}`, 'error');
      return { 
        success: false, 
        error: error.message,
        data: []
      };
    }
  },
  
  // Regenerate company secret key
  async regenerateSecretKey(companyId) {
    try {
      const newKey = crypto.randomUUID();
      const { data, error } = await supabase
        .from('companies')
        .update({ 
          company_secret_key: newKey,
          updated_at: new Date().toISOString()
        })
        .eq('id', companyId)
        .select('company_secret_key')
        .single();
        
      if (error) throw error;
      
      // Clear cache
      companyCache = null;
      
      return { 
        success: true, 
        data: { newSecretKey: data.company_secret_key } 
      };
    } catch (error) {
      console.error('Error regenerating secret key:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to regenerate secret key' 
      };
    }
  },
  
  // Verify company secret key
  async verifySecretKey(companyId, secretKey) {
    try {
      const { data, error } = await supabase
        .from('companies')
        .select('id')
        .eq('id', companyId)
        .eq('company_secret_key', secretKey)
        .single();
        
      if (error) throw error;
      return { success: !!data };
    } catch (error) {
      console.error('Error verifying secret key:', error);
      return { success: false, error: error.message };
    }
  }
};

export default companyService;
