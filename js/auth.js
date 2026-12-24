import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_CONFIG } from './config.js';

export const supabase = createClient(SUPABASE_CONFIG.URL, SUPABASE_CONFIG.ANON_KEY);

// Check if user is authenticated
// Redirects to login page if not authenticated
// Returns user data if authenticated
export async function requireAuth(redirectTo = '/') {
  const { data: { user }, error } = await supabase.auth.getUser();
  
  if (error || !user) {
    window.location.href = redirectTo;
    return null;
  }
  
  return user;
}

// Check if user is logged in
export async function isAuthenticated() {
  const { data: { user } } = await supabase.auth.getUser();
  return user !== null;
}

// Handle logout
export async function logout(redirectTo = '/') {
  await supabase.auth.signOut();
  window.location.href = redirectTo;
}

// Get current user
export async function getCurrentUser() {
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

// Redirect if already authenticated
export async function redirectIfAuthenticated(redirectTo = '/dashboard.html') {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    window.location.href = redirectTo;
  }
}

// Handle protected routes
export async function protectRoute(route) {
  if (route.includes('dashboard')) {
    return await requireAuth();
  }
  return null;
}

// Auth functions
const auth = {
  // Handle user sign up
  async signUp(email, password, userData) {
    try {
      // Create user with email and password
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: userData.firstName,
            last_name: userData.lastName,
            phone: userData.phone,
            company_name: userData.companyName,
            gst_number: userData.gstNumber,
            address: userData.address,
            city: userData.city,
            state: userData.state,
            country: userData.country,
            postal_code: userData.postalCode
          }
        }
      });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Sign up error:', error);
      return { success: false, error: error.message };
    }
  },

  // Handle user sign in
  async signIn(email, password) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Sign in error:', error);
      return { success: false, error: error.message };
    }
  },

  // Handle user sign out
  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Sign out error:', error);
      return { success: false, error: error.message };
    }
  },

  // Get current user session
  async getSession() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      return { success: true, session };
    } catch (error) {
      console.error('Get session error:', error);
      return { success: false, error: error.message };
    }
  },

  // Handle password reset
  async resetPassword(email) {
    try {
      const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password.html`
      });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Password reset error:', error);
      return { success: false, error: error.message };
    }
  },

  // Update user profile
  async updateProfile(updates) {
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: updates
      });

      if (error) throw error;
      return { success: true, data };
    } catch (error) {
      console.error('Update profile error:', error);
      return { success: false, error: error.message };
    }
  }
};

// Auth state change listener
supabase.auth.onAuthStateChange((event, session) => {
  console.log('Auth state changed:', event);
  
  // If user is signed in and on login page, redirect to dashboard
  if (event === 'SIGNED_IN' && window.location.pathname === '/') {
    window.location.href = 'dashboard.html';
  }
  
  // If user is signed out and on dashboard, redirect to login
  if (event === 'SIGNED_OUT' && window.location.pathname.includes('dashboard')) {
    window.location.href = 'index.html';
  }
});

// Expose auth functions to window
window.auth = auth;
