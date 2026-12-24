// Supabase Configuration
const supabaseConfig = {
    url: 'https://cmpyafmdtbfjkfehxmun.supabase.co',
    anonKey: 'sb_publishable_jzjzt3R5GLAang1ZQiawzQ_l4lOxADx'
};

// Initialize Supabase client
let supabaseClient = null;

function initSupabase() {
    if (!supabaseClient) {
        supabaseClient = window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey);
    }
    return supabaseClient;
}

// Auto-initialize
document.addEventListener('DOMContentLoaded', () => {
    initSupabase();
});

// Export for global use
window.supabaseClient = {
    get: () => supabaseClient || initSupabase()
};

window.supabase = supabaseClient || initSupabase();
