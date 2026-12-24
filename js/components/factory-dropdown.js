import { getFactories, setDefaultFactory } from '../services/factory-service.js';
import { showNotification } from '../utils/notifications.js';

export class FactoryDropdown extends HTMLElement {
    constructor() {
        super();
        this.factories = [];
        this.currentFactoryId = null;
        this.attachShadow({ mode: 'open' });
    }

    async connectedCallback() {
        await this.loadStyles();
        await this.loadFactories();
        this.render();
        this.setupEventListeners();
        this.loadCurrentFactory();
    }

    async loadStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .factory-dropdown {
                position: relative;
                min-width: 200px;
                margin-right: 1rem;
            }
            .factory-select {
                width: 100%;
                padding: 0.5rem 2rem 0.5rem 1rem;
                border: 1px solid #e2e8f0;
                border-radius: 0.375rem;
                background-color: white;
                color: #1a202c;
                font-size: 0.875rem;
                appearance: none;
                background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%234a5568' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
                background-repeat: no-repeat;
                background-position: right 0.5rem center;
                background-size: 1em 1em;
                cursor: pointer;
                transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out;
            }
            .factory-select:focus {
                outline: none;
                border-color: #4299e1;
                box-shadow: 0 0 0 3px rgba(66, 153, 225, 0.2);
            }
            .loading {
                opacity: 0.7;
                pointer-events: none;
                background-image: none;
                position: relative;
            }
            .loading::after {
                content: '';
                position: absolute;
                right: 0.5rem;
                top: 50%;
                transform: translateY(-50%);
                width: 1rem;
                height: 1rem;
                border: 2px solid #e2e8f0;
                border-top-color: #4299e1;
                border-radius: 50%;
                animation: spin 1s linear infinite;
            }
            @keyframes spin {
                to { transform: translateY(-50%) rotate(360deg); }
            }
            .error {
                color: #e53e3e;
                font-size: 0.875rem;
                margin-top: 0.25rem;
            }
        `;
        this.shadowRoot.appendChild(style);
    }

    async loadFactories() {
        try {
            this.setLoading(true);
            const { data: factories, error } = await getFactories();
            
            if (error) throw error;
            
            this.factories = factories || [];
            this.render();
            
            // If there's only one factory, set it as default
            if (this.factories.length === 1 && !this.currentFactoryId) {
                await this.handleFactoryChange(this.factories[0].id);
            }
            
            return this.factories;
        } catch (error) {
            console.error('Error loading factories:', error);
            this.showError('Failed to load factories');
            return [];
        } finally {
            this.setLoading(false);
        }
    }

    async handleFactoryChange(factoryId) {
        if (!factoryId || this.currentFactoryId === factoryId) return;
        
        try {
            this.setLoading(true);
            
            // Update the default factory for the user
            await setDefaultFactory(factoryId);
            
            // Update current factory ID
            this.currentFactoryId = factoryId;
            localStorage.setItem('currentFactoryId', factoryId);
            
            // Dispatch event to notify other components
            this.dispatchEvent(new CustomEvent('factory-changed', {
                detail: { factoryId },
                bubbles: true,
                composed: true
            }));
            
            showNotification('Factory changed successfully', 'success');
            
        } catch (error) {
            console.error('Error changing factory:', error);
            this.showError('Failed to change factory');
        } finally {
            this.setLoading(false);
        }
    }

    loadCurrentFactory() {
        // Try to get from localStorage first
        const savedFactoryId = localStorage.getItem('currentFactoryId');
        if (savedFactoryId && this.factories.some(f => f.id === savedFactoryId)) {
            this.currentFactoryId = savedFactoryId;
            this.updateSelectValue();
            return;
        }
        
        // Otherwise, find the default factory
        const defaultFactory = this.factories.find(f => f.is_default);
        if (defaultFactory) {
            this.currentFactoryId = defaultFactory.id;
            this.updateSelectValue();
        } else if (this.factories.length > 0) {
            // If no default but factories exist, use the first one
            this.currentFactoryId = this.factories[0].id;
            this.updateSelectValue();
        }
    }

    updateSelectValue() {
        const select = this.shadowRoot.querySelector('.factory-select');
        if (select && this.currentFactoryId) {
            select.value = this.currentFactoryId;
        }
    }

    setLoading(isLoading) {
        const select = this.shadowRoot.querySelector('.factory-select');
        if (select) {
            select.classList.toggle('loading', isLoading);
            select.disabled = isLoading;
        }
    }

    showError(message) {
        let errorElement = this.shadowRoot.querySelector('.error');
        if (!errorElement) {
            errorElement = document.createElement('div');
            errorElement.className = 'error';
            this.shadowRoot.appendChild(errorElement);
        }
        errorElement.textContent = message;
    }

    setupEventListeners() {
        const select = this.shadowRoot.querySelector('.factory-select');
        if (select) {
            select.addEventListener('change', (e) => {
                this.handleFactoryChange(e.target.value);
            });
        }
    }

    render() {
        this.shadowRoot.innerHTML = '';
        
        const wrapper = document.createElement('div');
        wrapper.className = 'factory-dropdown';
        
        const select = document.createElement('select');
        select.className = 'factory-select';
        select.setAttribute('aria-label', 'Select factory');
        
        if (this.factories.length === 0) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'No factories available';
            select.appendChild(option);
            select.disabled = true;
        } else {
            this.factories.forEach(factory => {
                const option = document.createElement('option');
                option.value = factory.id;
                option.textContent = factory.name;
                option.selected = factory.id === this.currentFactoryId || (this.factories.length === 1 && !this.currentFactoryId);
                select.appendChild(option);
            });
        }
        
        wrapper.appendChild(select);
        this.shadowRoot.appendChild(wrapper);
        
        // Re-add event listeners after re-rendering
        this.setupEventListeners();
    }
}

// Define the custom element
if (!customElements.get('factory-dropdown')) {
    customElements.define('factory-dropdown', FactoryDropdown);
}

// Export the class for testing purposes
export default FactoryDropdown;
