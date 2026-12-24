// Add Sample Factories for Testing
const addSampleFactories = async () => {
  try {
    // Get current user and company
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

    // Sample factories data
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
        company_id: companyId
      }
    ];

    console.log('Adding sample factories for company:', companyId);

    // Add factories to database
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

    console.log('Sample factories added successfully!');
    
    // Reload factory selector
    if (window.factorySelector) {
      await window.factorySelector.loadFactories();
    }

  } catch (error) {
    console.error('Error adding sample factories:', error);
  }
};

// Auto-run when page loads
document.addEventListener('DOMContentLoaded', () => {
  // Add sample factories if none exist
  setTimeout(async () => {
    const { data: existingFactories, error } = await supabase
      .from('factories')
      .select('count');

    if (!error && existingFactories.length === 0) {
      console.log('No factories found, adding sample data...');
      await addSampleFactories();
    }
  }, 2000);
});

// Make function available globally
window.addSampleFactories = addSampleFactories;
