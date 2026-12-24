// Create Sample Factories Directly
const createSampleFactories = async () => {
  try {
    console.log('Creating sample factories...');
    
    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;

    // Get user's profile
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('auth_user_id', user.id)
      .single();

    if (profileError || !profile) {
      console.error('No profile found:', profileError);
      return;
    }

    const companyId = profile.company_id;
    console.log('Company ID:', companyId);

    // Check if factories already exist
    const { data: existingFactories, error: checkError } = await supabase
      .from('factories')
      .select('count')
      .eq('company_id', companyId);

    if (checkError) {
      console.error('Error checking existing factories:', checkError);
      return;
    }

    if (existingFactories && existingFactories.length > 0) {
      console.log('Factories already exist, skipping creation');
      return;
    }

    // Create sample factories
    const sampleFactories = [
      {
        name: 'Main Factory',
        location: 'Industrial Area, Sector 1',
        address: '123 Industrial Road, Sector 1',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        pincode: '400001',
        contact_person: 'John Doe',
        contact_phone: '+91-9876543210',
        contact_email: 'main@factory.com',
        status: 'active',
        is_active: true,
        company_id: companyId
      },
      {
        name: 'Secondary Factory',
        location: 'Industrial Park, Sector 2',
        address: '456 Park Avenue, Sector 2',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        pincode: '400002',
        contact_person: 'Jane Smith',
        contact_phone: '+91-9876543211',
        contact_email: 'secondary@factory.com',
        status: 'active',
        is_active: true,
        company_id: companyId
      },
      {
        name: 'Warehouse Unit',
        location: 'Logistics Hub, Sector 3',
        address: '789 Logistics Street, Sector 3',
        city: 'Mumbai',
        state: 'Maharashtra',
        country: 'India',
        pincode: '400003',
        contact_person: 'Mike Johnson',
        contact_phone: '+91-9876543212',
        contact_email: 'warehouse@factory.com',
        status: 'active',
        is_active: true,
        company_id: companyId
      }
    ];

    console.log('Adding sample factories...');

    // Insert factories
    for (const factory of sampleFactories) {
      const { data, error } = await supabase
        .from('factories')
        .insert([factory])
        .select();

      if (error) {
        console.error('Error adding factory:', factory.name, error);
      } else {
        console.log('Successfully added factory:', factory.name, data);
      }
    }

    console.log('Sample factories created successfully!');

    // Refresh the page to show new factories
    setTimeout(() => {
      window.location.reload();
    }, 2000);

  } catch (error) {
    console.error('Error creating sample factories:', error);
  }
};

// Auto-run when page loads
document.addEventListener('DOMContentLoaded', () => {
  // Wait for authentication to be ready
  setTimeout(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        console.log('User authenticated, creating sample factories...');
        await createSampleFactories();
      }
    } catch (error) {
      console.error('Error in auto-create factories:', error);
    }
  }, 3000);
});

// Make function available globally
window.createSampleFactories = createSampleFactories;
