import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Initialize admin client with service role key
const supabaseAdmin = createClient(
  'https://olwcqqwlhkfcfwkdsyyn.supabase.co',
  'YOUR_SERVICE_ROLE_KEY', // Replace with your actual service role key
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

export const adminService = {
  // Confirm user email
  async confirmUserEmail(userId) {
    try {
      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email_confirm: true
      });
      
      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Error confirming user email:', error);
      return { success: false, error };
    }
  },
  
  // Get user by email
  async getUserByEmail(email) {
    try {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers();
      if (error) throw error;
      
      const user = data.users.find(u => u.email === email);
      return { success: true, user };
    } catch (error) {
      console.error('Error getting user by email:', error);
      return { success: false, error };
    }
  }
};

// Make it available globally for debugging
window.adminService = adminService;
