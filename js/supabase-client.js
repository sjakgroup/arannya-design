// This file is deprecated. Please use config.js instead.
// Importing the singleton instance from config.js
export { getSupabaseClient, supabase } from './config.js';

// Log a deprecation warning
console.warn('supabase-client.js is deprecated. Please update your imports to use config.js instead.');

// For backward compatibility with existing code
export default {
  ...supabase,
  getClient: () => {
    console.warn('getClient() is deprecated. Use getSupabaseClient() instead.');
    return import('./config.js').then(m => m.getSupabaseClient());
  }
};
