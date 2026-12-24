import { supabase } from '../../config';
import { showNotification } from '../utils/notifications';

// Constants
const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecialChar: true
};

const PHONE_VALIDATORS = {
  'US': /^\+1\d{10}$/,
  'IN': /^\+91[6-9]\d{9}$/,
  'UK': /^\+44\d{10}$/,
  'default': /^\+[1-9]\d{1,14}$/ // E.164 format
};

export const registrationHandler = {
  // Handle company registration
  async register(registrationData) {
    let authData = null;
    
    try {
      // Step 1: Validate input data
      const validationError = this.validateRegistrationData(registrationData);
      if (validationError) {
        return { success: false, error: validationError };
      }

      // Step 2: Call the stored procedure
      const { data, error } = await supabase.rpc('create_company_with_admin', {
        company_name: registrationData.companyName,
        industry: registrationData.industry || '',
        company_email: registrationData.email,
        company_phone: registrationData.phone,
        company_address: registrationData.address || '',
        city: registrationData.city || '',
        state: registrationData.state || '',
        pincode: registrationData.pincode || '',
        gst_number: registrationData.gstNumber || null,
        admin_email: registrationData.email,
        admin_first_name: registrationData.firstName,
        admin_last_name: registrationData.lastName,
        admin_phone: registrationData.phone,
        admin_password: registrationData.password
      });

      if (error) throw error;
      if (!data.success) {
        return { success: false, error: data.error };
      }

      // Auto-login the user
      const { data: loginResponse, error: loginError } = await supabase.auth.signInWithPassword({
        email: registrationData.email,
        password: registrationData.password
      });

      if (loginError) throw loginError;
      authData = loginResponse;

      return {
        success: true,
        data: {
          ...data,
          user: authData.user
        }
      };
    } catch (error) {
      console.error('Registration error:', error);
      
      // Clean up if anything failed
      if (authData?.user) {
        try {
          await supabase.auth.admin.deleteUser(authData.user.id);
        } catch (cleanupError) {
          console.error('Error during cleanup:', cleanupError);
        }
      }
      
      return {
        success: false,
        error: error.message || 'Registration failed. Please try again.'
      };
    }
  },

  // Validate registration data with enhanced checks
  validateRegistrationData(data) {
    // Check required fields
    const requiredFields = {
      firstName: 'First name',
      lastName: 'Last name',
      email: 'Email',
      password: 'Password',
      confirmPassword: 'Confirm password',
      companyName: 'Company name',
      phone: 'Phone number',
      address: 'Address',
      city: 'City',
      state: 'State/Province',
      pincode: 'Pincode'
    };

    // Check for missing required fields
    for (const [field, displayName] of Object.entries(requiredFields)) {
      if (!data[field] || data[field].trim() === '') {
        return `${displayName} is required`;
      }
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(data.email)) {
      return 'Please enter a valid email address';
    }

    // Validate password strength
    const passwordErrors = this.validatePassword(data.password);
    if (passwordErrors.length > 0) {
      return passwordErrors[0];
    }

    // Check if passwords match
    if (data.password !== data.confirmPassword) {
      return 'Passwords do not match';
    }

    // Basic phone validation (can be enhanced with country codes)
    const phoneRegex = /^[0-9]{10,15}$/;
    if (!phoneRegex.test(data.phone.replace(/\D/g, ''))) {
      return 'Please enter a valid phone number';
    }

    // Basic pincode validation
    if (data.pincode && !/^[0-9]{4,10}$/.test(data.pincode)) {
      return 'Please enter a valid pincode';
    }

    // Validate GST number if provided
    if (data.gstNumber && !this.validateGSTNumber(data.gstNumber, 'IN')) {
      return 'Please enter a valid GST number (e.g., 22AAAAA0000A1Z5)';
    }

    return null;
  },

  // Password validation helper
  validatePassword(password) {
    const errors = [];
    
    if (password.length < PASSWORD_REQUIREMENTS.minLength) {
      return [`Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`];
    }
    
    if (PASSWORD_REQUIREMENTS.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    
    if (PASSWORD_REQUIREMENTS.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    
    if (PASSWORD_REQUIREMENTS.requireNumber && !/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    
    if (PASSWORD_REQUIREMENTS.requireSpecialChar && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }
    
    return errors;
  },
  
  // Phone number validation by country
  validatePhoneNumber(phone, country) {
    const phoneNumber = phone.trim();
    const validator = PHONE_VALIDATORS[country] || PHONE_VALIDATORS.default;
    
    if (!validator.test(phoneNumber)) {
      return 'Please enter a valid phone number with country code (e.g., +91XXXXXXXXXX)';
    }
    
    return null;
  },
  
  // GST number validation by country (India specific)
  validateGSTNumber(gstNumber, country = 'IN') {
    // Indian GSTIN format: 22AAAAA0000A1Z5
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    
    if (!gstRegex.test(gstNumber)) {
      return false;
    }
    
    // Additional validation can be added here if needed
    return true;
  },
  
  // Format field name for error messages
  formatFieldName(field) {
    return field
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .replace('Gst', 'GST');
  },

  // Check if email is available
  async checkEmailAvailability(email) {
    if (!email) return { available: false, error: 'Email is required' };
    
    try {
      // Basic email format validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return { available: false, error: 'Please enter a valid email address' };
      }
      
      // Check if email domain is valid
      const domain = email.split('@')[1];
      if (!domain || !domain.includes('.')) {
        return { available: false, error: 'Please enter a valid email domain' };
      }
      
      // Check if email is disposable
      const isDisposable = await this.checkDisposableEmail(domain);
      if (isDisposable) {
        return { 
          available: false, 
          error: 'Disposable email addresses are not allowed' 
        };
      }
      
      // Check if email already exists
      const { exists, error } = await companyService.checkEmailExists(email);
      
      if (error) throw error;
      
      return { 
        available: !exists,
        message: exists ? 'This email is already registered' : 'Email is available'
      };
    } catch (error) {
      console.error('Error checking email availability:', error);
      return { 
        available: false, 
        error: error.message || 'Error checking email availability' 
      };
    }
  },

  // Check if phone is available
  async checkPhoneAvailability(phone, country) {
    if (!phone) return { available: false, error: 'Phone number is required' };
    
    try {
      // Validate phone number format first
      const phoneError = this.validatePhoneNumber(phone, country);
      if (phoneError) {
        return { available: false, error: phoneError };
      }
      
      // Check if phone already exists
      const { exists, error } = await companyService.checkPhoneExists(phone);
      
      if (error) throw error;
      
      return { 
        available: !exists,
        message: exists ? 'This phone number is already in use' : 'Phone number is available'
      };
    } catch (error) {
      console.error('Error checking phone availability:', error);
      return { 
        available: false, 
        error: error.message || 'Error checking phone availability' 
      };
    }
  },

  // Check if GST is available
  async checkGstAvailability(gstNumber, country) {
    if (!gstNumber) return { available: true };
    
    try {
      // Validate GST format first
      if (!this.validateGSTNumber(gstNumber, country)) {
        return { 
          available: false, 
          error: 'Please enter a valid GST number for your country' 
        };
      }
      
      // Check if GST already exists
      const { exists, error } = await companyService.checkGstExists(gstNumber);
      
      if (error) throw error;
      
      return { 
        available: !exists,
        message: exists ? 'This GST number is already registered' : 'GST number is available'
      };
    } catch (error) {
      console.error('Error checking GST availability:', error);
      return { 
        available: false, 
        error: error.message || 'Error checking GST number' 
      };
    }
  },
  
  // Check if email domain is disposable
  async checkDisposableEmail(domain) {
    try {
      // You can implement your own disposable email check here
      // This is a simple example that checks against a small list
      const disposableDomains = [
        'tempmail.com', 'mailinator.com', 'guerrillamail.com',
        '10minutemail.com', 'yopmail.com', 'temp-mail.org'
      ];
      
      return disposableDomains.some(d => domain.endsWith(d));
    } catch (error) {
      console.error('Error checking disposable email:', error);
      return false; // Allow registration if check fails
    }
  }
};

export default registrationHandler;
