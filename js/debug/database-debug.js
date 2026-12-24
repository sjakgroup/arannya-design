// Debug Database Connection
console.log('=== Database Debug ===');

// Test Supabase connection
async function debugDatabase() {
    try {
        const supabase = window.supabaseClient.get();
        console.log('Supabase client:', supabase);
        
        // Test 1: Check current user
        console.log('Testing current user...');
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        
        if (authError) {
            console.error('Auth error:', authError);
        } else {
            console.log('Current user:', user);
            
            if (user) {
                // Test 2: Check user's company using direct query
                console.log('Testing user company with direct query...');
                const { data: userData, error: userDataError } = await supabase
                    .from('users')
                    .select('company_id, companies(*)')
                    .eq('auth_user_id', user.id)
                    .single();
                
                if (userDataError) {
                    console.error('User data error:', userDataError);
                    
                    // Try alternative query without RLS
                    console.log('Trying direct company lookup by email...');
                    const { data: directCompany, error: directError } = await supabase
                        .from('companies')
                        .select('*')
                        .eq('email', user.email)
                        .single();
                    
                    if (directError) {
                        console.error('Direct company lookup error:', directError);
                    } else {
                        console.log('Direct company found:', directCompany);
                    }
                } else {
                    console.log('User company data:', userData);
                }
            }
        }
        
        // Test 3: Check all companies (admin view)
        console.log('Testing all companies (admin view)...');
        const { data: allCompanies, error: allCompaniesError } = await supabase
            .from('companies')
            .select('*')
            .limit(10);
        
        if (allCompaniesError) {
            console.error('All companies error:', allCompaniesError);
        } else {
            console.log('All companies found:', allCompanies.length, allCompanies);
        }
        
    } catch (error) {
        console.error('Debug error:', error);
    }
}

// Run debug when page loads
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(debugDatabase, 2000);
});

// Also make it available globally
window.debugDatabase = debugDatabase;
