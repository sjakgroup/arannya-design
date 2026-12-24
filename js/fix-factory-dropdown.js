// Fix Factory Dropdown and Loading
const fixFactoryDropdown = async () => {
  try {
    console.log('Fixing factory dropdown...');
    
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
    console.log('Loading factories for company:', companyId);

    // Load factories
    const { data: factories, error } = await supabase
      .from('factories')
      .select('*')
      .eq('company_id', companyId)
      .order('name');

    if (error) {
      console.error('Error loading factories:', error);
      return;
    }

    console.log('Loaded factories:', factories);

    // Update dropdown
    const factoryDropdown = document.getElementById('factoryDropdown');
    if (factoryDropdown) {
      factoryDropdown.innerHTML = '';

      if (factories && factories.length > 0) {
        factories.forEach(factory => {
          const option = document.createElement('option');
          option.value = factory.id;
          option.textContent = factory.name;
          factoryDropdown.appendChild(option);
        });

        // Select first factory
        factoryDropdown.value = factories[0].id;
        console.log('Factory dropdown updated with', factories.length, 'factories');
      } else {
        factoryDropdown.innerHTML = '<option value="" disabled selected>No factories available</option>';
        console.log('No factories found for dropdown');
      }
    }

    // Trigger factory change event
    const event = new CustomEvent('factoryLoaded', { 
      detail: { factories: factories || [] } 
    });
    document.dispatchEvent(event);

  } catch (error) {
    console.error('Error fixing factory dropdown:', error);
  }
};

// Auto-run when page loads
document.addEventListener('DOMContentLoaded', () => {
  // Wait for authentication and factories to be created
  setTimeout(() => {
    fixFactoryDropdown();
  }, 5000);
});

// Make function available globally
window.fixFactoryDropdown = fixFactoryDropdown;
