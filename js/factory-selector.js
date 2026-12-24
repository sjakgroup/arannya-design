// Factory Selector Module
class FactorySelector {
  constructor() {
    this.currentFactory = null;
    this.factories = [];
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    
    console.log('Initializing factory selector...');
    
    // Check if factory selector exists in DOM, with retry mechanism
    let factorySelector = document.querySelector('.location-switcher select');
    let retries = 0;
    const maxRetries = 10;
    
    while (!factorySelector && retries < maxRetries) {
      console.log(`Factory selector not found, retrying... (${retries + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, 100));
      factorySelector = document.querySelector('.location-switcher select');
      retries++;
    }
    
    if (!factorySelector) {
      console.log('Factory selector not found in DOM after retries, giving up');
      return;
    }

    // Load factories
    await this.loadFactories();
    
    // Setup event listeners
    this.setupEventListeners();
    
    this.initialized = true;
    console.log('Factory selector initialized');
  }

  async loadFactories() {
    try {
      const sb = (typeof supabase !== 'undefined' && supabase) || (window && window.supabase);
      if (!sb) {
        console.warn('Supabase client not available yet, skipping factory load');
        return;
      }

      if (!sb.auth || typeof sb.auth.getUser !== 'function') {
        console.warn('Supabase auth not available yet, skipping factory load');
        return;
      }

      const { data: { user }, error: userError } = await sb.auth.getUser();
      if (userError) throw userError;

      if (!user) {
        console.log('No authenticated user found');
        return;
      }

      // Get user's company ID
      // Prefer profiles.id = auth user id (matches dashboard.html); fallback to auth_user_id if present
      let { data: profile, error: profileError } = await sb
        .from('profiles')
        .select('company_id')
        .eq('id', user.id)
        .single();

      if (profileError || !profile?.company_id) {
        const fallback = await sb
          .from('profiles')
          .select('company_id')
          .eq('auth_user_id', user.id)
          .single();
        profile = fallback.data;
        profileError = fallback.error;
      }

      if (!profile) {
        console.log('No profile found for user', profileError || '');
        return;
      }

      // Load factories for company
      const { data: factories, error } = await sb
        .from('factories')
        .select('*')
        .eq('company_id', profile.company_id)
        .order('factory_name');

      if (error) throw error;

      this.factories = factories || [];
      console.log(`Loaded ${this.factories.length} factories`);

      // Update dropdown
      this.updateFactoryDropdown();

    } catch (error) {
      console.error('Error loading factories:', error);
    }
  }

  updateFactoryDropdown() {
    const factorySelector = document.querySelector('.location-switcher select');
    if (!factorySelector) return;

    // Clear existing options
    factorySelector.innerHTML = '';

    // Add factories
    this.factories.forEach(factory => {
      const option = document.createElement('option');
      option.value = factory.id;
      option.textContent = factory.factory_name || factory.name || `Factory ${factory.id}`;
      factorySelector.appendChild(option);
    });

    // Select first factory if available
    if (this.factories.length > 0) {
      this.currentFactory = this.factories[0];
      factorySelector.value = this.factories[0].id;
    }
  }

  setupEventListeners() {
    const factorySelector = document.querySelector('.location-switcher select');
    if (!factorySelector) return;

    // Remove existing event listeners to prevent duplicates
    const newFactorySelector = factorySelector.cloneNode(true);
    factorySelector.parentNode.replaceChild(newFactorySelector, factorySelector);

    newFactorySelector.addEventListener('change', (e) => {
      const factoryId = e.target.value;

      // Prefer loaded list, but fall back to the dropdown options (dashboard.html populates the dropdown)
      this.currentFactory = this.factories.find(f => f.id === factoryId);
      if (!this.currentFactory) {
        const selectedOption = newFactorySelector.options[newFactorySelector.selectedIndex];
        const name = selectedOption ? selectedOption.textContent : null;
        this.currentFactory = {
          id: factoryId,
          factory_name: name,
          name
        };
      }

      console.log('Factory changed to:', this.currentFactory);
      
      // Trigger factory change event
      this.onFactoryChange(this.currentFactory);
    });
  }

  onFactoryChange(factory) {
    // Persist selection for pages/components that read from storage
    try {
      // BaseFactoryAwareManager reads from sessionStorage
      sessionStorage.setItem('selectedFactoryId', factory?.id || '');

      localStorage.setItem('selectedFactoryId', factory?.id || '');
      localStorage.setItem('currentFactory', JSON.stringify({
        id: factory?.id || null,
        name: factory?.factory_name || factory?.name || null,
        canManage: true
      }));
    } catch (e) {
      console.warn('Unable to persist currentFactory in localStorage', e);
    }

    // Dispatch events for compatibility with existing code
    document.dispatchEvent(new CustomEvent('factory-updated', {
      detail: {
        selectedFactoryId: factory?.id || null,
        factory: factory || null
      },
      bubbles: true
    }));

    document.dispatchEvent(new CustomEvent('factoryChanged', {
      detail: { factory }
    }));

    document.dispatchEvent(new CustomEvent('factory-changed', {
      detail: { factory }
    }));

    window.dispatchEvent(new CustomEvent('factoryChanged', {
      detail: { factory }
    }));
  }

  getCurrentFactory() {
    return this.currentFactory;
  }

  getAllFactories() {
    return this.factories;
  }
}

// Initialize factory selector
let factorySelector;

export async function initFactorySelector() {
  // This initializer is used by dashboard.html via an ES module import
  factorySelector = new FactorySelector();
  await factorySelector.init();
  window.factorySelector = factorySelector;
}

export { FactorySelector };
