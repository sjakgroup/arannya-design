import { supabase, TABLES } from './config.js';

// Helper function to validate UUID
function isValidUUID(uuid) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

class FactoryManager {
  constructor() {
    this.factories = [];
    this.managers = [];
    this.notificationTimeout = null;
    this.init();
  }

  async init() {
    try {
      await this.loadManagers();
      await this.loadFactories();
      this.setupEventListeners();
    } catch (error) {
      console.error('Error initializing FactoryManager:', error);
      this.showNotification('Failed to initialize factory manager', 'error');
    }
  }

  async getCurrentCompanyId(user) {
    if (window.currentUserCompanyId) {
      return window.currentUserCompanyId;
    }
    if (!user?.email) {
      throw new Error('Your authenticated user profile is unavailable.');
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('email', user.email)
      .maybeSingle();
    if (error) throw error;
    if (!profile?.company_id) {
      throw new Error('Your account is not associated with a company.');
    }
    return profile.company_id;
  }

  async loadManagers() {
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('User is not authenticated.');
      const companyId = await this.getCurrentCompanyId(user);

      const profiles = [];
      const pageSize = 100;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, email, full_name, role')
          .eq('company_id', companyId)
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        profiles.push(...(data || []));
        if (!data || data.length < pageSize) break;
      }

      const roleIds = [...new Set(
        profiles
          .map(profile => profile.role)
          .filter(role => typeof role === 'string' && isValidUUID(role))
      )];
      let roles = [];
      if (roleIds.length) {
        const { data, error } = await supabase
          .from('system_roles')
          .select('id, name')
          .in('id', roleIds);
        if (error) throw error;
        roles = data || [];
      }
      const managerRoleIds = new Set(
        roles
          .filter(role => /admin|manager/i.test((role.name || '').trim()))
          .map(role => role.id)
      );

      this.managers = profiles
        .filter(profile => {
          const role = typeof profile.role === 'string' ? profile.role : '';
          return managerRoleIds.has(role) || /admin|manager/i.test(role.trim());
        })
        .map(manager => ({
        ...manager,
        full_name: manager.full_name || manager.email || 'Unnamed manager'
        }));

      this.populateManagerDropdown();
      return this.managers;
    } catch (error) {
      console.error('Error in loadManagers:', error);
      this.managers = [];
      this.showNotification(
        `Failed to load managers: ${error.message}`,
        'error'
      );
      return this.managers;
    }
  }

  populateManagerDropdown() {
    const managerSelect = document.getElementById('manager_id');
    if (!managerSelect) return;

    const selectedManagerId = managerSelect.value;
    managerSelect.replaceChildren(new Option(
      this.managers.length ? 'Select Manager (optional)' : 'No Admin/Manager users found (optional)',
      ''
    ));

    this.managers.forEach(manager => {
      const option = new Option(
        `${manager.full_name}${manager.email && manager.full_name !== manager.email ? ` (${manager.email})` : ''}`,
        manager.id
      );
      managerSelect.appendChild(option);
    });

    if (selectedManagerId) managerSelect.value = selectedManagerId;
  }

  async loadFactories() {
    try {
      // Show loading state
      const container = document.getElementById('factoriesContainer');
      if (container) {
        const loadingState = container.querySelector('.loading-state');
        const emptyState = container.querySelector('.empty-state');
        
        if (loadingState) loadingState.style.display = 'block';
        if (emptyState) emptyState.style.display = 'none';
      }

      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('User is not authenticated.');
      const companyId = await this.getCurrentCompanyId(user);

      // Load factories for the current company
      let { data, error } = await supabase
        .from(TABLES.FACTORIES)
        .select('*')
        .eq('company_id', companyId)
        .order('name', { ascending: true });
        
      // If successful, try to get manager data separately
      if (!error && data && data.length > 0) {
        // Get unique manager IDs
        const managerIds = [...new Set(data.map(f => f.manager_id).filter(Boolean))];
        let managers = [];
        
        if (managerIds.length > 0) {
          const { data: managerData, error: managerError } = await supabase
            .from('profiles')
            .select('id, email')
            .in('id', managerIds);
          if (managerError) throw managerError;
          managers = managerData || [];
        }
        
        // Map manager data to factories
        data = data.map(factory => ({
          ...factory,
          manager: managers.find(m => m.id === factory.manager_id) || null
        }));
      }

      if (error) {
        console.error('Error in factories query:', error);
        
        // If the query with join fails, try a simpler query
        console.warn('Falling back to basic factories query...');
        const { data: simpleData, error: simpleError } = await supabase
          .from(TABLES.FACTORIES)
          .select('*')
          .eq('company_id', companyId)
          .order('name', { ascending: true });
          
        if (simpleError) throw simpleError;
        
        this.factories = (simpleData || []).map(factory => ({
          ...factory,
          manager: null
        }));
      } else {
        // Process the data with manager information
        this.factories = (data || []).map(factory => ({
          ...factory,
          manager: factory.manager ? {
            ...factory.manager,
            full_name: factory.manager.email || 'Unnamed manager'
          } : null
        }));
      }
      
      console.log(`Loaded ${this.factories.length} factories`);
      this.renderFactories();
      return this.factories;
      
    } catch (error) {
      console.error('Error in loadFactories:', error);
      
      // Hide loading state
      const container = document.getElementById('factoriesContainer');
      if (container) {
        const loadingState = container.querySelector('.loading-state');
        if (loadingState) loadingState.style.display = 'none';
      }
      
      // Show error message to user
      this.showNotification(
        `Unable to load factory data: ${error.message || 'Please check your connection and try again.'}`,
        'error'
      );
      
      // Show empty state
      this.factories = [];
      this.renderFactories();
      
      return [];
    }
  }

  async getCurrentUser() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      return user;
    } catch (error) {
      console.error('Error getting current user:', error);
      return null;
    }
  }

  renderFactories() {
    const container = document.getElementById('factoriesContainer');
    if (!container) {
      console.error('Factories container not found');
      return;
    }

    // Hide loading state if visible
    const loadingState = container.querySelector('.loading-state');
    if (loadingState) loadingState.style.display = 'none';

    // Get the add new factory card to keep it at the end
    const addNewCard = container.querySelector('.factory-card.add-new');
    
    // Clear existing factory cards (but keep the add new card)
    const existingCards = container.querySelectorAll('.factory-card:not(.add-new)');
    existingCards.forEach(card => card.remove());

    if (this.factories.length === 0) {
      // Show empty state
      const emptyState = container.querySelector('.empty-state');
      if (emptyState) emptyState.style.display = 'block';
      return;
    } else {
      // Hide empty state if visible
      const emptyState = container.querySelector('.empty-state');
      if (emptyState) emptyState.style.display = 'none';
      
      // Add factory cards before the add new card
      const fragment = document.createDocumentFragment();
      this.factories.forEach(factory => {
        const div = document.createElement('div');
        div.innerHTML = this.createFactoryCard(factory);
        fragment.appendChild(div.firstElementChild);
      });
      
      // Insert all factories before the add new card
      if (addNewCard) {
        container.insertBefore(fragment, addNewCard);
      } else {
        container.appendChild(fragment);
      }
    }

    this.setupFactoryCardEventListeners();
  }

  createFactoryCard(factory) {
    const statusClass = factory.is_active ? 'status-active' : 'status-inactive';
    const statusText = factory.is_active ? 'Active' : 'Inactive';
    const managerName = factory.manager ? 
      `${factory.manager.first_name || ''} ${factory.manager.last_name || ''}`.trim() : 
      'No manager assigned';
    
    return `
      <div class="factory-card" data-id="${factory.id}">
        <div class="factory-header">
          <h3>${factory.name || 'Unnamed Factory'}</h3>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <div class="factory-details">
          <p><i class="fas fa-map-marker-alt"></i> ${factory.location || 'Location not specified'}</p>
          <p><i class="fas fa-phone"></i> ${factory.phone || 'N/A'}</p>
          <p><i class="fas fa-envelope"></i> ${factory.email || 'No email'}</p>
          <p><i class="fas fa-user-tie"></i> ${managerName}</p>
        </div>
        <div class="factory-actions">
          <button class="btn btn-sm btn-edit edit-factory" data-id="${factory.id}" title="Edit factory">
            <i class="fas fa-edit"></i> Edit
          </button>
          <button class="btn btn-sm btn-delete delete-factory" data-id="${factory.id}" title="Delete factory">
            <i class="fas fa-trash"></i> Delete
          </button>
        </div>
      </div>
    `;
  }

  setupEventListeners() {
    // Add factory buttons - using event delegation for dynamically added elements
    document.addEventListener('click', (e) => {
      // Check if the clicked element or its parent has the add-factory-btn class or is the add factory card
      const addButton = e.target.closest('.add-factory-btn, #addFactoryCard, #addFactoryBtnTop, #addFactoryBtnEmpty');
      if (addButton) {
        e.preventDefault();
        this.showAddFactoryModal();
      }
      
      // Handle toggle switch clicks
      const toggleSwitch = e.target.closest('.toggle-switch');
      if (toggleSwitch) {
        const checkbox = toggleSwitch.previousElementSibling;
        if (checkbox && checkbox.type === 'checkbox') {
          // Toggle the checkbox state
          checkbox.checked = !checkbox.checked;
          
          // Create and dispatch change event
          const event = new Event('change', { bubbles: true });
          checkbox.dispatchEvent(event);
        }
      }
      
      // Handle clicks on the toggle label
      const toggleLabel = e.target.closest('label[for="is_active"]');
      if (toggleLabel) {
        const checkbox = document.getElementById('is_active');
        if (checkbox) {
          checkbox.checked = !checkbox.checked;
          const event = new Event('change', { bubbles: true });
          checkbox.dispatchEvent(event);
        }
      }
    });
    
    // Handle toggle state changes
    document.addEventListener('change', (e) => {
      if (e.target.name === 'is_active') {
        const toggleSwitch = e.target.nextElementSibling;
        if (toggleSwitch && toggleSwitch.classList.contains('toggle-switch')) {
          const toggleCircle = toggleSwitch.querySelector('div');
          if (toggleCircle) {
            const isChecked = e.target.checked;
            toggleSwitch.style.backgroundColor = isChecked ? '#4f46e5' : '#9ca3af';
            toggleCircle.style.transform = isChecked ? 'translateX(20px)' : 'translateX(2px)';
            
            // Add smooth transitions
            toggleSwitch.style.transition = 'background-color 0.3s ease';
            toggleCircle.style.transition = 'transform 0.3s ease';
          }
        }
      }
    });

    // Modal Close Button - Event delegation
    document.body.addEventListener('click', (e) => {
      if (e.target.matches('.modal .close, .modal .close *')) {
        e.preventDefault();
        this.closeModal();
      }
    });

    // Form Submission - Only bind once
    const factoryForm = document.getElementById('factoryForm');
    if (factoryForm && !factoryForm.dataset.initialized) {
      factoryForm.dataset.initialized = 'true';
      factoryForm.addEventListener('submit', (e) => this.handleFormSubmit(e));
    }

    // Close modal when clicking outside
    window.addEventListener('click', (e) => {
      const modal = document.getElementById('factoryModal');
      if (e.target === modal) {
        this.closeModal();
      }
    });
  }

  setupFactoryCardEventListeners() {
    // Edit Buttons
    document.querySelectorAll('.edit-factory').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const factoryId = e.currentTarget.dataset.id;
        this.editFactory(factoryId);
      });
    });

    // Delete Buttons
    document.querySelectorAll('.delete-factory').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const factoryId = e.currentTarget.dataset.id;
        this.confirmDelete(factoryId);
      });
    });
  }

  showAddFactoryModal() {
    const modal = document.getElementById('factoryModal');
    const modalTitle = document.getElementById('modalTitle');
    const factoryForm = document.getElementById('factoryForm');
    
    if (!modal || !modalTitle || !factoryForm) {
      console.error('Required modal elements not found');
      return;
    }
    
    // Reset modal state
    modal.dataset.mode = 'add';
    delete modal.dataset.id;
    
    // Clear form
    factoryForm.reset();
    
    // Reset UI text
    modalTitle.textContent = 'Add New Factory';
    const submitButton = factoryForm.querySelector('button[type="submit"]');
    if (submitButton) {
      const textSpan = submitButton.querySelector('#submitButtonText');
      if (textSpan) textSpan.textContent = 'Create Factory';
      
      const spinner = submitButton.querySelector('#submitButtonSpinner');
      if (spinner) spinner.style.display = 'none';
      
      submitButton.disabled = false;
    }
    
    // Show the modal
    modal.style.display = 'block';
    
    // Focus on the first input field
    const firstInput = factoryForm.querySelector('input:not([type="hidden"]):not([type="submit"])');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 100);
    }
  }

  async editFactory(factoryId) {
    try {
      const { data, error } = await supabase
        .from(TABLES.FACTORIES)
        .select('*')
        .eq('id', factoryId)
        .single();

      if (error) throw error;
      if (!data) {
        this.showNotification('Factory not found', 'error');
        return;
      }

      const modal = document.getElementById('factoryModal');
      const modalTitle = document.getElementById('modalTitle');
      const factoryForm = document.getElementById('factoryForm');
      
      if (!modal || !modalTitle || !factoryForm) {
        console.error('Required modal elements not found');
        return;
      }
      
      // Reset form first
      factoryForm.reset();
      
      // Set form data-id
      factoryForm.dataset.id = factoryId;
      console.log('Set form data-id to:', factoryId);
      
      // Set modal mode
      modal.dataset.mode = 'edit';
      modalTitle.textContent = 'Edit Factory';
      
      // Update submit button text
      const submitButton = factoryForm.querySelector('button[type="submit"]');
      if (submitButton) {
        const textSpan = submitButton.querySelector('#submitButtonText');
        if (textSpan) textSpan.textContent = 'Update Factory';
        
        const spinner = submitButton.querySelector('#submitButtonSpinner');
        if (spinner) spinner.style.display = 'none';
        
        submitButton.disabled = false;
      }
      
      // Set form values
      Object.keys(data).forEach(key => {
        if (key === 'id') return; // Skip ID field
        
        const input = factoryForm.querySelector(`[name="${key}"]`);
        if (input) {
          if (input.type === 'checkbox') {
            // For checkboxes, set the checked property
            input.checked = Boolean(data[key]);
            // Also set the value to ensure form submission works
            input.value = data[key] ? 'on' : '';
          } else if (data[key] !== null && data[key] !== undefined) {
            input.value = data[key];
          }
        }
      });
      
      // Ensure the is_active checkbox is properly set and update the custom toggle UI
      const isActiveCheckbox = factoryForm.querySelector('input[name="is_active"]');
      
      // Prepare data for submission
      const factoryData = {
        name: data.name,
        address: data.address || null,
        city: data.city || null,
        state: data.state || null,
        pincode: data.pincode || null,
        country: data.country || 'India',
        phone: data.phone || null,
        email: data.email || null,
        manager_id: data.manager_id || null,
        is_active: data.is_active !== undefined ? Boolean(data.is_active) : true,
        daily_capacity: parseInt(data.daily_capacity || 0, 10),
        company_id: data.company_id,
        updated_at: new Date().toISOString()
      };
      
      console.log('Form submission data:', factoryData);
      
      // Update the checkbox state
      isActiveCheckbox.checked = factoryData.is_active;
      
      // Manually trigger the change event to update the UI
      const event = new Event('change', { bubbles: true });
      isActiveCheckbox.dispatchEvent(event);
      
      console.log('Set is_active checkbox to:', factoryData.is_active, 'for factory:', factoryId);
      
      // Show the modal
      modal.style.display = 'block';
      
      // Focus on the first input field
      const firstInput = factoryForm.querySelector('input:not([type="hidden"]):not([type="submit"])');
      if (firstInput) {
        setTimeout(() => firstInput.focus(), 100);
      }
      
    } catch (error) {
      console.error('Error editing factory:', error);
      this.showNotification('Failed to load factory details. Please try again.', 'error');
    }
  }

  async handleFormSubmit(e) {
    e.preventDefault();
    
    const form = e.target;
    const formData = new FormData(form);
    const submitButton = form.querySelector('button[type="submit"]');
    const factoryId = form.dataset.id || '';
    const isEdit = !!factoryId;

    // Helper function to update button state
    const updateButtonState = (isLoading) => {
      if (!submitButton) return;
      
      // Disable the button
      submitButton.disabled = isLoading;
      
      // Find spinner and text elements within the button
      const spinner = submitButton.querySelector('#submitButtonSpinner');
      const text = submitButton.querySelector('#submitButtonText');
      
      if (spinner) {
        spinner.style.display = isLoading ? 'inline-block' : 'none';
      }
      
      if (text) {
        text.textContent = isLoading 
          ? (isEdit ? 'Saving...' : 'Creating...')
          : (isEdit ? 'Update Factory' : 'Create Factory');
      }
    };

    try {
      // Update button to loading state
      updateButtonState(true);
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('User not authenticated');
      }
      
      const companyId = await this.getCurrentCompanyId(user);
      
      // Basic validation
      const factoryName = formData.get('name')?.trim();
      if (!factoryName) {
        throw new Error('Factory name is required');
      }
      
      if (factoryName.length < 2) {
        throw new Error('Factory name must be at least 2 characters long');
      }

      // Get the form element to properly handle checkbox state
      const isActiveCheckbox = form.querySelector('input[name="is_active"]');
      
      // Prepare data for submission
      const factoryData = {
        name: factoryName,
        address: formData.get('address')?.trim() || null,
        city: formData.get('factory_city')?.trim() || null,
        state: formData.get('factory_state')?.trim() || null,
        pincode: formData.get('pincode')?.trim() || null,
        country: formData.get('factory_country')?.trim() || 'India',
        phone: formData.get('phone')?.trim() || null,
        email: formData.get('email')?.trim()?.toLowerCase() || null,
        manager_id: formData.get('manager_id') || null,
        is_active: isActiveCheckbox ? isActiveCheckbox.checked : true,
        daily_capacity: parseInt(formData.get('daily_capacity') || 0, 10),
        company_id: companyId,
        updated_at: new Date().toISOString()
      };
      
      console.log('Form submission data:', factoryData);
      let result;
      if (isEdit && factoryId) {
        // For updates, first verify the factory exists and belongs to the user's company
        const { data: existingFactory, error: fetchError } = await supabase
          .from('factories')
          .select('id, company_id')
          .eq('id', factoryId)
          .eq('company_id', companyId)
          .single();
          
        if (fetchError || !existingFactory) {
          throw new Error('Factory not found or you do not have permission to edit it');
        }

        // Update existing factory directly (avoid RPC dependency)
        const updatePayload = {
          // Preferred schema
          factory_name: factoryData.name,
          street_address: factoryData.address,
          city: factoryData.city,
          state: factoryData.state,
          pincode: factoryData.pincode,
          country: factoryData.country,
          phone: factoryData.phone,
          email: factoryData.email,
          manager_id: factoryData.manager_id,
          daily_capacity: factoryData.daily_capacity,
          is_active: factoryData.is_active,
          company_id: factoryData.company_id,
          updated_at: factoryData.updated_at,

          // Backward-compatible columns (exist in your table too)
          name: factoryData.name,
          address: {
            street_address: factoryData.address,
            city: factoryData.city,
            state: factoryData.state,
            pincode: factoryData.pincode,
            country: factoryData.country
          }
        };

        const { data, error } = await supabase
          .from('factories')
          .update(updatePayload)
          .eq('id', factoryId)
          .eq('company_id', companyId)
          .select('*')
          .single();
          
        if (error) {
          console.error('Update error details:', error);
          throw new Error(this.getUserFriendlyError(error));
        }
        result = data;
        this.showNotification('Factory updated successfully', 'success');
      } else {
        // Create new factory directly (avoid RPC dependency)
        const insertPayload = {
          factory_name: factoryData.name,
          factory_code: `FACT-${Date.now()}`,
          company_id: factoryData.company_id,
          street_address: factoryData.address,
          city: factoryData.city,
          state: factoryData.state,
          pincode: factoryData.pincode,
          country: factoryData.country,
          phone: factoryData.phone,
          email: factoryData.email,
          manager_id: factoryData.manager_id,
          daily_capacity: factoryData.daily_capacity,
          is_active: factoryData.is_active,
          created_at: new Date().toISOString(),
          updated_at: factoryData.updated_at,

          // Backward-compatible columns
          name: factoryData.name,
          address: {
            street_address: factoryData.address,
            city: factoryData.city,
            state: factoryData.state,
            pincode: factoryData.pincode,
            country: factoryData.country
          }
        };

        const { data, error } = await supabase
          .from('factories')
          .insert(insertPayload)
          .select('*')
          .single();
          
        if (error) {
          console.error('Insert error details:', error);
          throw new Error(this.getUserFriendlyError(error));
        }
        result = data;
        this.showNotification('Factory added successfully', 'success');
      }
      
      // Refresh the factories list
      await this.loadFactories();
      this.closeModal();
      return result;
      
    } catch (error) {
      console.error('Error saving factory:', error);
      this.showNotification(error.message || 'Failed to save factory. Please try again.', 'error');
      throw error;
    } finally {
      // Reset button state
      updateButtonState(false);
    }
  }

  async confirmDelete(factoryId) {
    if (!confirm('Are you sure you want to delete this factory? This action cannot be undone.')) {
      return;
    }
    
    try {
      // Show loading state
      this.showNotification('Deleting factory...', 'info');
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('User not authenticated');
      }
      
      const companyId = await this.getCurrentCompanyId(user);
      console.log('Deleting factory with ID:', factoryId, 'and company ID:', companyId);
      
      // First, verify the factory exists and belongs to the company
      const { data: factory, error: fetchError } = await supabase
        .from('factories')
        .select('id')
        .eq('id', factoryId)
        .eq('company_id', companyId)
        .single();
        
      if (fetchError || !factory) {
        throw new Error('Factory not found or you do not have permission to delete it');
      }
      
      // Delete the factory
      const { error } = await supabase
        .from('factories')
        .delete()
        .eq('id', factoryId);

      if (error) throw error;
      
      // Update local state and UI
      this.factories = this.factories.filter(factory => factory.id !== factoryId);
      this.renderFactories();
      
      // Show success message
      this.showNotification('Factory deleted successfully', 'success');
      
      // Close any open modal
      this.closeModal();
      
      // Reload factories to ensure consistency
      await this.loadFactories();
      
    } catch (error) {
      console.error('Error deleting factory:', error);
      this.showNotification(this.getUserFriendlyError(error) || 'Failed to delete factory', 'error');
      
      // Try to reload the factories list anyway to ensure consistency
      try {
        await this.loadFactories();
      } catch (reloadError) {
        console.error('Error reloading factories after delete error:', reloadError);
      }
    }
  }

  // Helper method to convert database errors to user-friendly messages
  getUserFriendlyError(error) {
    if (!error) return 'An unknown error occurred';
    
    console.error('Error details:', error);
    
    // Handle RPC function errors first
    if (error.message && error.message.includes('permission denied for function')) {
      return 'You do not have permission to perform this action. Please contact your administrator to update your permissions.';
    }
    
    // Handle RPC constraint violations
    if (error.message && error.message.includes('violates')) {
      if (error.message.includes('unique constraint')) {
        if (error.message.includes('factories_name_company_id_key')) {
          return 'A factory with this name already exists in your company.';
        }
        if (error.message.includes('factories_email_key')) {
          return 'This email is already in use by another factory.';
        }
        return 'This operation would create a duplicate entry. Please check your input.';
      }
      
      if (error.message.includes('foreign key constraint')) {
        if (error.message.includes('manager_id_fkey')) {
          return 'The selected manager is not valid or has been removed.';
        }
        if (error.message.includes('company_id_fkey')) {
          return 'Invalid company information. Please contact support.';
        }
        return 'Invalid reference in one of the fields. Please check your input.';
      }
    }
    
    // Handle specific error codes
    if (error.code) {
      switch (error.code) {
        case '23505': // Unique violation
          return 'A factory with this name already exists';
        case '42501': // Insufficient privilege
          return 'You do not have permission to perform this action';
        case '42P01': // Undefined table
          return 'Database configuration error. Please contact support.';
        case 'PGRST116': // Missing primary key
          return 'Invalid operation. Please refresh the page and try again.';
        case 'P0001': // Custom error from RPC
          return error.message || 'Operation failed. Please try again.';
      }
    }
    
    // Handle HTTP status codes
    if (error.status) {
      switch (error.status) {
        case 400:
          if (error.message && error.message.includes('JWT')) {
            return 'Session expired. Please log in again.';
          }
          return 'Invalid data provided. Please check your input.';
        case 401:
          return 'Authentication required. Please log in again.';
        case 403:
          return 'You do not have permission to perform this action';
        case 404:
          return 'The requested resource was not found';
        case 500:
          return 'A server error occurred. Please try again later.';
      }
    }
    
    // Handle specific error messages
    if (error.message) {
      if (error.message.includes('JWT') || error.message.includes('auth')) {
        return 'Session expired. Please log in again.';
      }
      if (error.message.includes('permission denied')) {
        return 'You do not have permission to perform this action. Please contact your administrator.';
      }
      
      // Return the original error message if we don't have a specific handler for it
      return error.message;
    }
    
    // Default error message
    return 'An error occurred while processing your request';
  }

  closeModal() {
    const modal = document.getElementById('factoryModal');
    const form = document.getElementById('factoryForm');
    
    if (!modal) return;
    
    // Hide the modal with fade-out animation
    modal.style.opacity = '0';
    
    // Reset form if it exists
    if (form) {
      // Reset form values
      form.reset();
      
      // Reset any custom form state
      delete form.dataset.id;
      
      // Reset submit button state
      const submitButton = form.querySelector('button[type="submit"]');
      if (submitButton) {
        submitButton.disabled = false;
        
        const textSpan = submitButton.querySelector('#submitButtonText');
        if (textSpan) textSpan.textContent = 'Create Factory';
        
        const spinner = submitButton.querySelector('#submitButtonSpinner');
        if (spinner) spinner.style.display = 'none';
      }
      
      // Clear validation states
      const inputs = form.querySelectorAll('input, select, textarea');
      inputs.forEach(input => {
        input.classList.remove('is-invalid');
        input.setCustomValidity('');
      });
      
      // Clear any stored manager ID
      const managerInput = form.querySelector('#manager_name');
      if (managerInput) {
        managerInput.value = '';
      }
    }
    
    // Clear any error messages
    const errorMessages = document.querySelectorAll('.error-message');
    errorMessages.forEach(el => {
      if (el) el.textContent = '';
    });
    
    // Remove any error classes from inputs
    const errorInputs = document.querySelectorAll('.error');
    errorInputs.forEach(el => {
      if (el) el.classList.remove('error');
    });
    
    // Wait for the fade-out animation to complete before hiding
    setTimeout(() => {
      if (modal) {
        modal.style.display = 'none';
        modal.style.opacity = '1';
      }
    }, 300);
  }

  showNotification(message, type = 'info') {
    // Create notification element if it doesn't exist
    let notification = document.getElementById('global-notification');
    
    if (!notification) {
      notification = document.createElement('div');
      notification.id = 'global-notification';
      notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 20px;
        border-radius: 4px;
        color: white;
        font-weight: 500;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        z-index: 10000;
        max-width: 350px;
        opacity: 0;
        transform: translateX(100%);
        transition: opacity 0.3s, transform 0.3s;
        display: flex;
        align-items: center;
        gap: 10px;
      `;
      document.body.appendChild(notification);
    }

    // Set notification content and style based on type
    const typeStyles = {
      success: { bgColor: '#10B981', icon: 'check-circle' },
      error: { bgColor: '#EF4444', icon: 'exclamation-circle' },
      warning: { bgColor: '#F59E0B', icon: 'exclamation-triangle' },
      info: { bgColor: '#3B82F6', icon: 'info-circle' }
    };

    const style = typeStyles[type] || typeStyles.info;
    
    notification.innerHTML = `
      <i class="fas fa-${style.icon}"></i>
      <span>${message}</span>
    `;
    notification.style.backgroundColor = style.bgColor;

    // Show notification
    notification.style.opacity = '1';
    notification.style.transform = 'translateX(0)';

    // Auto-hide after 5 seconds
    clearTimeout(this.notificationTimeout);
    this.notificationTimeout = setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transform = 'translateX(100%)';
    }, 5000);
  }
}

// Export the FactoryManager class
export { FactoryManager };

// Initialize the factory manager when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  // Only initialize on the factories page
  if (document.querySelector('.factories-grid')) {
    window.factoryManager = new FactoryManager();
  }
});
