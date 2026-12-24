// Configuration for Supabase client
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// Supabase Project Configuration
const SUPABASE_URL = 'https://cmpyafmdtbfjkfehxmun.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_jzjzt3R5GLAang1ZQiawzQ_l4lOxADx';

// Create and export the Supabase client
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
    storageKey: 'sb-auth-token'
  }
});

// Export table constants
export const TABLES = {
  COMPANIES: 'companies',
  USERS: 'users',
  PROFILES: 'users',  // Changed from 'profiles' to 'users' since user data is in users table
  USER_FACTORIES: 'user_factories',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  FACTORIES: 'factories'
};

// For backward compatibility
export const getSupabaseClient = () => {
  console.warn('getSupabaseClient() is deprecated. Import { supabase } directly from config.js');
  return supabase;
};

export const getSupabaseInstance = getSupabaseClient;

// Log successful initialization
console.log('✅ Supabase client exported successfully');

// For backward compatibility with older imports
if (typeof window !== 'undefined') {
  window.supabase = supabase;
}
