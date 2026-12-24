// Factory Switcher Component
// Note: supabase should be available globally from config.js

class FactorySwitcher {
    constructor() {
        this.factories = [];
        this.selectedFactory = null;
        this.currentUser = null;
        this.container = document.getElementById('factory-selector-container');
        this.init();
    }

    async init() {
        if (!this.container) return;
        
        // Get current user
        await this.getCurrentUser();
        
        if (this.currentUser) {
            await this.loadFactories();
            this.render();
        }
    }

    async getCurrentUser() {
        try {
            // First check if we have a session
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            if (sessionError || !session) {
                console.log('No active session for factory switcher');
                return;
            }
            
            const { data: { user }, error } = await supabase.auth.getUser();
            if (error) {
                console.log('Auth error for factory switcher:', error.message);
                return;
            }
            this.currentUser = user;
        } catch (error) {
            // Don't log auth errors as they're expected during initialization
            if (!error.message.includes('Auth') && !error.message.includes('session')) {
                console.error('Error getting current user:', error);
            }
        }
    }

    async loadFactories() {
        try {
            // Get user's internal ID from users table
            const { data: userData, error: userError } = await supabaseClient.get()
                .from('users')
                .select('id')
                .eq('auth_user_id', this.currentUser.id)
                .single();

            if (userError) throw userError;

            // Get user's factories
            const { data: factories, error } = await supabaseClient.get()
                .rpc('get_user_factories', { p_user_id: userData.id });

            if (error) throw error;
            
            this.factories = factories || [];
            
            // Set first factory as default if none selected
            if (this.factories.length > 0 && !this.selectedFactory) {
                this.selectedFactory = this.factories[0];
                this.saveSelectedFactory();
            }
        } catch (error) {
            console.error('Error loading factories:', error);
        }
    }

    render() {
        if (!this.container) return;

        const switcherHTML = `
            <div class="factory-switcher">
                <div class="factory-label">
                    <i class="fas fa-industry"></i>
                    <span>Factory:</span>
                </div>
                <select id="factorySelect" class="factory-select">
                    ${this.factories.map(factory => `
                        <option value="${factory.id}" ${factory.id === this.selectedFactory?.id ? 'selected' : ''}>
                            ${factory.factory_name} (${factory.factory_code})
                        </option>
                    `).join('')}
                </select>
                ${this.factories.length === 0 ? `
                    <div class="no-factories">
                        <i class="fas fa-exclamation-triangle"></i>
                        <span>No factories assigned</span>
                    </div>
                ` : ''}
            </div>
        `;

        this.container.innerHTML = switcherHTML;
        this.attachEventListeners();
    }

    attachEventListeners() {
        const select = document.getElementById('factorySelect');
        if (select) {
            select.addEventListener('change', (e) => {
                const factoryId = e.target.value;
                this.selectFactory(factoryId);
            });
        }
    }

    selectFactory(factoryId) {
        const factory = this.factories.find(f => f.id === factoryId);
        if (factory) {
            this.selectedFactory = factory;
            this.saveSelectedFactory();
            
            // Trigger factory change event
            this.onFactoryChange(factory);
        }
    }

    saveSelectedFactory() {
        if (this.selectedFactory) {
            localStorage.setItem('selectedFactoryId', this.selectedFactory.id);
            localStorage.setItem('selectedFactoryName', this.selectedFactory.factory_name);
        }
    }

    loadSelectedFactory() {
        const savedId = localStorage.getItem('selectedFactoryId');
        if (savedId) {
            this.selectedFactory = this.factories.find(f => f.id === savedId);
        }
    }

    onFactoryChange(factory) {
        console.log('Factory changed to:', factory);
        
        // Update UI elements that depend on factory
        this.updateFactoryDependentUI();
        
        // Trigger custom event
        window.dispatchEvent(new CustomEvent('factoryChanged', {
            detail: { factory }
        }));
    }

    updateFactoryDependentUI() {
        // Update company brand with factory info
        const companyBrand = document.querySelector('.company-brand');
        if (companyBrand && this.selectedFactory) {
            companyBrand.innerHTML = `
                <i class="fas fa-industry"></i>
                <span>${this.selectedFactory.factory_name}</span>
            `;
        }

        // Update page titles
        const pageHeaders = document.querySelectorAll('.page-header h1');
        pageHeaders.forEach(header => {
            if (header.textContent === 'Dashboard') {
                header.textContent = `${this.selectedFactory.factory_name} Dashboard`;
            }
        });
    }

    // Public methods
    getSelectedFactory() {
        return this.selectedFactory;
    }

    async refreshFactories() {
        await this.loadFactories();
        this.render();
    }
}

// Initialize factory switcher when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.factorySwitcher = new FactorySwitcher();
});

// Export for use in other modules
window.FactorySwitcher = FactorySwitcher;
