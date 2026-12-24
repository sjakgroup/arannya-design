import LocationService from './locationService.js';

class LocationSwitcher {
  constructor() {
    this.dropdown = null;
    this.currentLocationElement = null;
    this.locations = [];
    this.init();
  }

  async init() {
    await this.loadLocations();
    this.render();
    this.setupEventListeners();
  }

  async loadLocations() {
    this.locations = await LocationService.getUserLocations();
    const currentLocation = LocationService.getCurrentLocation();
    
    // If no location is selected, try to select the first one
    if (!currentLocation && this.locations.length > 0) {
      await LocationService.switchLocation(this.locations[0].id);
    }
  }

  render() {
    // Create dropdown container
    this.dropdown = document.createElement('div');
    this.dropdown.className = 'location-switcher';
    
    // Create button
    const button = document.createElement('button');
    button.className = 'location-switcher__button';
    button.innerHTML = `
      <span class="location-switcher__current">
        ${this.getCurrentLocationName()}
      </span>
      <span class="location-switcher__icon">▼</span>
    `;
    
    // Create dropdown menu
    const menu = document.createElement('div');
    menu.className = 'location-switcher__menu';
    
    // Add location items
    this.locations.forEach(location => {
      const item = document.createElement('div');
      item.className = 'location-switcher__item';
      item.dataset.locationId = location.id;
      item.textContent = location.name;
      
      if (location.id === LocationService.getCurrentLocation()?.id) {
        item.classList.add('active');
      }
      
      menu.appendChild(item);
    });
    
    this.dropdown.appendChild(button);
    this.dropdown.appendChild(menu);
    
    // Add to DOM
    const nav = document.querySelector('nav');
    if (nav) {
      nav.appendChild(this.dropdown);
    }
    
    this.currentLocationElement = this.dropdown.querySelector('.location-switcher__current');
  }

  setupEventListeners() {
    // Toggle dropdown
    const button = this.dropdown.querySelector('.location-switcher__button');
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.dropdown.classList.toggle('is-open');
    });
    
    // Handle location selection
    const items = this.dropdown.querySelectorAll('.location-switcher__item');
    items.forEach(item => {
      item.addEventListener('click', async (e) => {
        const locationId = e.currentTarget.dataset.locationId;
        await this.switchLocation(locationId);
      });
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!this.dropdown.contains(e.target)) {
        this.dropdown.classList.remove('is-open');
      }
    });
    
    // Listen for location changes
    window.addEventListener('locationChanged', () => {
      this.updateCurrentLocation();
    });
  }

  async switchLocation(locationId) {
    try {
      await LocationService.switchLocation(locationId);
      this.dropdown.classList.remove('is-open');
      this.updateCurrentLocation();
    } catch (error) {
      console.error('Failed to switch location:', error);
      alert(error.message || 'Failed to switch location');
    }
  }

  updateCurrentLocation() {
    const currentLocation = LocationService.getCurrentLocation();
    if (this.currentLocationElement && currentLocation) {
      this.currentLocationElement.textContent = currentLocation.name;
    }
    
    // Update active state in dropdown
    const items = this.dropdown.querySelectorAll('.location-switcher__item');
    items.forEach(item => {
      if (item.dataset.locationId === currentLocation?.id) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });
  }

  getCurrentLocationName() {
    const currentLocation = LocationService.getCurrentLocation();
    return currentLocation?.name || 'Select Location';
  }
}

// Initialize location switcher when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new LocationSwitcher();
});

export default LocationSwitcher;
