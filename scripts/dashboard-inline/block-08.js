
    // Global Supabase validation function
    async function ensureSupabaseClient() {
      // Try to get Supabase from various sources
      let supabase = null;
      
      // Try to get from window.supabaseClient first (set by config.js)
      if (window.supabaseClient && typeof window.supabaseClient.from === 'function') {
        supabase = window.supabaseClient;
        console.log('✅ Using window.supabaseClient');
      }
      // Fallback to window.supabase
      else if (window.supabase && typeof window.supabase.from === 'function') {
        supabase = window.supabase;
        console.log('✅ Using window.supabase');
      }
      
      if (!supabase || typeof supabase.from !== 'function') {
        console.error('❌ No valid Supabase client found');
        console.error('Available window objects:', Object.keys(window).filter(key => key.toLowerCase().includes('supabase')));
        // Return null instead of throwing error to allow retry logic
        return null;
      }
      
      return supabase;
    }
    
    // Make it globally available
    window.ensureSupabaseClient = ensureSupabaseClient;
  