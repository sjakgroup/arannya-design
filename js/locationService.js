import { supabase } from './auth.js';
import { TABLES, ROLES, ERROR_MESSAGES } from './config.js';

class LocationService {
  // Get all locations accessible by the current user
  static async getUserLocations() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];

      const { data, error } = await supabase
        .from(TABLES.USER_LOCATIONS)
        .select(`
          role,
          location:locations (
            id,
            name,
            address,
            city,
            state,
            country,
            status
          )
        `)
        .eq('user_id', user.id)
        .eq('status', 'active');

      if (error) throw error;
      return data.map(item => ({
        ...item.location,
        userRole: item.role
      }));
    } catch (error) {
      console.error('Error fetching user locations:', error);
      return [];
    }
  }

  // Get current location from session storage
  static getCurrentLocation() {
    return JSON.parse(sessionStorage.getItem('currentLocation'));
  }

  // Set current location in session storage
  static setCurrentLocation(location) {
    if (!location) {
      sessionStorage.removeItem('currentLocation');
    } else {
      sessionStorage.setItem('currentLocation', JSON.stringify(location));
    }
  }

  // Check if user has access to a location
  static async hasLocationAccess(locationId, requiredRole = ROLES.USER) {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return false;

      const { data, error } = await supabase
        .from(TABLES.USER_LOCATIONS)
        .select('role')
        .eq('user_id', user.id)
        .eq('location_id', locationId)
        .single();

      if (error || !data) return false;

      // Check if user's role meets the required role
      const roleHierarchy = [ROLES.USER, ROLES.MANAGER, ROLES.ADMIN];
      const userRoleIndex = roleHierarchy.indexOf(data.role);
      const requiredRoleIndex = roleHierarchy.indexOf(requiredRole);

      return userRoleIndex >= requiredRoleIndex;
    } catch (error) {
      console.error('Error checking location access:', error);
      return false;
    }
  }

  // Get database connection for current location
  static async getLocationDatabase() {
    const currentLocation = this.getCurrentLocation();
    if (!currentLocation) return null;

    try {
      const { data, error } = await supabase
        .from(TABLES.LOCATION_DATABASES)
        .select('*')
        .eq('location_id', currentLocation.id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error getting location database:', error);
      return null;
    }
  }

  // Switch to a different location
  static async switchLocation(locationId) {
    try {
      const hasAccess = await this.hasLocationAccess(locationId);
      if (!hasAccess) {
        throw new Error(ERROR_MESSAGES.LOCATION.ACCESS_DENIED);
      }

      const { data: location, error } = await supabase
        .from(TABLES.LOCATIONS)
        .select('*')
        .eq('id', locationId)
        .single();

      if (error) throw error;
      if (!location) throw new Error(ERROR_MESSAGES.LOCATION.NOT_FOUND);

      // Set the new location
      this.setCurrentLocation(location);
      
      // Dispatch event that location has changed
      window.dispatchEvent(new CustomEvent('locationChanged', { detail: location }));
      
      return location;
    } catch (error) {
      console.error('Error switching location:', error);
      throw error;
    }
  }
}

export default LocationService;
