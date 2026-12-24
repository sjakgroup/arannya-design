// Initialize Supabase and global variables
import { supabase, getSupabaseInstance } from './config.js';

// Make Supabase available globally
window.supabase = supabase;
window.getSupabaseInstance = getSupabaseInstance;

// Define TABLES constant
window.TABLES = {
  FACTORIES: 'factories',
  USERS: 'users',
  USER_FACTORY_ACCESS: 'user_factory_access'
};

// Initialize currentFactory in global scope
window.currentFactory = JSON.parse(localStorage.getItem('currentFactory') || 'null');
console.log('Supabase and globals initialized');

// Update loadSavedFactory function
function loadSavedFactory() {
  try {
    const savedFactory = localStorage.getItem('currentFactory');
    if (savedFactory) {
      window.currentFactory = JSON.parse(savedFactory);
      console.log('Loaded factory from localStorage:', window.currentFactory);
      return true;
    }
  } catch (error) {
    console.error('Error loading saved factory:', error);
    localStorage.removeItem('currentFactory');
    window.currentFactory = null;
  }
  console.log('No saved factory found in localStorage');
  return false;
}

// Export the function
export { loadSavedFactory };
