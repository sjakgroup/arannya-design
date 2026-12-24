import { html, css } from 'https://esm.sh/lit';
import { LitElement } from 'https://esm.sh/lit';
import { FACTORY_CHANGED_EVENT } from '../context/FactoryContext.js';

/**
 * Factory Selector Web Component
 * Displays a dropdown for selecting between available factories
 * Automatically hides when only one factory is available
 * Persists selection in localStorage
 * Dispatches 'factory-changed' event when selection changes
 */
export class FactorySelector extends LitElement {
  static properties = {
    factories: { type: Array },
    selectedFactory: { type: Object },
    loading: { type: Boolean },
    error: { type: String },
    isSingleFactory: { type: Boolean },
    showDropdown: { type: Boolean, state: true }
  };

  static styles = css`
    :host {
      display: block;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
    }

    .factory-selector {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .loading {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      color: #666;
      font-size: 0.9em;
    }

    .spinner {
      width: 1rem;
      height: 1rem;
      border: 2px solid #f3f3f3;
      border-top: 2px solid #3498db;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }

    select {
      padding: 0.4rem 0.8rem;
      border-radius: 4px;
      border: 1px solid #ddd;
      background-color: white;
      font-size: 0.9em;
      cursor: pointer;
      transition: border-color 0.2s, box-shadow 0.2s;
    }

    select:hover {
      border-color: #aaa;
    }

    select:focus {
      outline: none;
      border-color: #4a90e2;
      box-shadow: 0 0 0 2px rgba(74, 144, 226, 0.2);
    }

    .single-factory {
      font-weight: 500;
      color: #333;
      padding: 0.4rem 0.8rem;
      background: #f5f5f5;
      border-radius: 4px;
      font-size: 0.9em;
    }

    .error {
      color: #e74c3c;
      font-size: 0.9em;
      padding: 0.4rem 0;
    }

    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
  `;

  constructor() {
    super();
    this.factories = [];
    this.selectedFactory = null;
    this.loading = true;
    this.error = null;
    this.isSingleFactory = false;
    this.showDropdown = false;
  }

  connectedCallback() {
    super.connectedCallback();
    this.setupEventListeners();
  }

  disconnectedCallback() {
    this.cleanupEventListeners();
    super.disconnectedCallback();
  }

  setupEventListeners() {
    // Listen for factory changes from context
    this.factoryChangeHandler = (event) => {
      const { factory } = event.detail;
      this.selectedFactory = factory;
      this.requestUpdate();
    };
    
    document.addEventListener(FACTORY_CHANGED_EVENT, this.factoryChangeHandler);
  }

  cleanupEventListeners() {
    if (this.factoryChangeHandler) {
      document.removeEventListener(FACTORY_CHANGED_EVENT, this.factoryChangeHandler);
    }
  }

  handleFactoryChange(event) {
    const factoryId = event.target.value;
    const factory = this.factories.find(f => f.id === factoryId);
    
    if (factory) {
      // Dispatch the change event which will be handled by the context
      document.dispatchEvent(new CustomEvent(FACTORY_CHANGED_EVENT, {
        detail: { 
          factory,
          previousFactory: this.selectedFactory 
        },
        bubbles: true,
        composed: true
      }));
    }
  }

  render() {
    // Don't render anything if there's only one factory and no error
    if (this.isSingleFactory && !this.error) {
      return html`
        <div class="factory-selector">
          <span class="single-factory" title="Current factory">
            ${this.selectedFactory?.name || 'Factory'}
          </span>
        </div>
      `;
    }

    // Show loading state
    if (this.loading) {
      return html`
        <div class="factory-selector">
          <div class="loading">
            <div class="spinner"></div>
            <span>Loading factories...</span>
          </div>
        </div>
      `;
    }

    // Show error state
    if (this.error) {
      return html`
        <div class="factory-selector">
          <div class="error">${this.error}</div>
        </div>
      `;
    }

    // Show dropdown with factories
    return html`
      <div class="factory-selector">
        <select 
          id="factorySelect"
          @change="${this.handleFactoryChange}"
          aria-label="Select factory"
        >
          ${this.factories.map(factory => html`
            <option 
              value="${factory.id}" 
              ?selected="${this.selectedFactory?.id === factory.id}"
            >
              ${factory.name}
            </option>
          `)}
        </select>
      </div>
    `;
  }
}

// Register the custom element
if (!customElements.get('factory-selector')) {
  customElements.define('factory-selector', FactorySelector);
}

export default FactorySelector;
