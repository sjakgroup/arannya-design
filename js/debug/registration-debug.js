// Registration Debug
console.log('=== Registration Debug ===');

// Override registration handler to add debug
async function debugRegistration(registrationData) {
    try {
        console.log('Starting registration with data:', registrationData);
        
        const supabase = window.supabaseClient.get();
        console.log('Supabase client:', supabase);
        
        // Test the stored procedure directly
        console.log('Testing create_company_with_admin procedure...');
        const { data, error } = await supabase.rpc('create_company_with_admin', {
            company_name: registrationData.companyName,
            industry: registrationData.industry || '',
            company_email: registrationData.email,
            company_phone: registrationData.phone,
            company_address: registrationData.address || '',
            city: registrationData.city || '',
            state: registrationData.state || '',
            pincode: registrationData.pincode || '',
            gst_number: registrationData.gstNumber || null,
            admin_email: registrationData.email,
            admin_first_name: registrationData.firstName,
            admin_last_name: registrationData.lastName,
            admin_phone: registrationData.phone,
            admin_password: registrationData.password
        });
        
        console.log('RPC Response:', { data, error });
        
        if (error) {
            console.error('RPC Error:', error);
            return { success: false, error: error.message };
        }
        
        if (!data || !data[0]) {
            console.error('No data returned from RPC');
            return { success: false, error: 'No response from server' };
        }
        
        const result = data[0];
        console.log('Registration result:', result);
        
        if (!result.success) {
            console.error('Registration failed:', result.message);
            return { success: false, error: result.message };
        }
        
        console.log('Registration successful:', result);
        return { success: true, data: result };
        
    } catch (error) {
        console.error('Registration exception:', error);
        return { success: false, error: error.message };
    }
}

// Make it available globally
window.debugRegistration = debugRegistration;

// Test current user session
async function checkAuthSession() {
    const supabase = window.supabaseClient.get();
    const { data: { session }, error } = await supabase.auth.getSession();
    console.log('Current session:', session);
    console.log('Session error:', error);
    return session;
}

window.checkAuthSession = checkAuthSession;
