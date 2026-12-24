import { registrationHandler } from '../handlers/registration-handler';
import { showNotification } from '../utils/notifications';

export class RegistrationForm {
  constructor() {
    this.form = document.getElementById('registrationForm');
    this.submitBtn = this.form?.querySelector('button[type="submit"]');
    this.fields = {
      firstName: this.form?.querySelector('#firstName'),
      lastName: this.form?.querySelector('#lastName'),
      email: this.form?.querySelector('#email'),
      password: this.form?.querySelector('#password'),
      confirmPassword: this.form?.querySelector('#confirmPassword'),
      companyName: this.form?.querySelector('#companyName'),
      phone: this.form?.querySelector('#phone'),
      gstNumber: this.form?.querySelector('#gstNumber'),
      address: this.form?.querySelector('#address'),
      city: this.form?.querySelector('#city'),
      state: this.form?.querySelector('#state'),
      country: this.form?.querySelector('#country'),
      postalCode: this.form?.querySelector('#postalCode')
    };

    this.init();
  }

  init() {
    if (!this.form) return;

    // Add event listeners
    this.form.addEventListener('submit', this.handleSubmit.bind(this));
    
    // Add real-time validation
    Object.entries(this.fields).forEach(([key, input]) => {
      if (input) {
        input.addEventListener('blur', () => this.validateField(key, input));
        
        // For email, phone, and GST, add debounced validation
        if (['email', 'phone', 'gstNumber'].includes(key)) {
          input.addEventListener('input', this.debounce(() => {
            this.validateUniqueField(key, input.value);
          }, 500));
        }
      }
    });
  }

  debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  async validateUniqueField(field, value) {
    if (!value) return;

    try {
      let result;
      const fieldElement = this.fields[field];
      
      switch (field) {
        case 'email':
          result = await registrationHandler.checkEmailAvailability(value);
          break;
        case 'phone':
          result = await registrationHandler.checkPhoneAvailability(value);
          break;
        case 'gstNumber':
          result = await registrationHandler.checkGstAvailability(value);
          break;
      }

      const errorElement = fieldElement.nextElementSibling;
      if (result.available) {
        fieldElement.classList.remove('is-invalid');
        fieldElement.classList.add('is-valid');
        if (errorElement && errorElement.classList.contains('invalid-feedback')) {
          errorElement.remove();
        }
      } else {
        this.showFieldError(fieldElement, `${field === 'gstNumber' ? 'GST' : this.formatFieldName(field)} is already in use`);
      }
    } catch (error) {
      console.error(`Error validating ${field}:`, error);
    }
  }

  validateField(fieldName, input) {
    const value = input.value.trim();
    let error = '';

    // Required field validation
    if (['firstName', 'lastName', 'email', 'password', 'confirmPassword', 
         'companyName', 'phone', 'address', 'city', 'state', 'country', 'postalCode'].includes(fieldName) && !value) {
      error = `${this.formatFieldName(fieldName)} is required`;
    } 
    // Email validation
    else if (fieldName === 'email' && value) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(value)) {
        error = 'Please enter a valid email address';
      }
    }
    // Password validation
    else if (fieldName === 'password' && value && value.length < 8) {
      error = 'Password must be at least 8 characters long';
    }
    // Confirm password validation
    else if (fieldName === 'confirmPassword' && value !== this.fields.password.value) {
      error = 'Passwords do not match';
    }
    // Phone validation
    else if (fieldName === 'phone' && value) {
      const phoneRegex = /^[0-9\+\s-]+$/;
      if (!phoneRegex.test(value)) {
        error = 'Please enter a valid phone number';
      }
    }

    // Update UI based on validation
    if (error) {
      this.showFieldError(input, error);
    } else {
      this.showFieldValid(input);
    }

    return !error;
  }

  showFieldError(input, message) {
    input.classList.add('is-invalid');
    input.classList.remove('is-valid');
    
    let errorElement = input.nextElementSibling;
    if (!errorElement || !errorElement.classList.contains('invalid-feedback')) {
      errorElement = document.createElement('div');
      errorElement.className = 'invalid-feedback';
      input.parentNode.insertBefore(errorElement, input.nextSibling);
    }
    
    errorElement.textContent = message;
  }

  showFieldValid(input) {
    input.classList.remove('is-invalid');
    input.classList.add('is-valid');
    
    const errorElement = input.nextElementSibling;
    if (errorElement && errorElement.classList.contains('invalid-feedback')) {
      errorElement.remove();
    }
  }

  formatFieldName(field) {
    return field
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase());
  }

  async handleSubmit(e) {
    e.preventDefault();
    
    // Validate all fields
    let isValid = true;
    Object.entries(this.fields).forEach(([key, input]) => {
      if (input) {
        const fieldValid = this.validateField(key, input);
        if (!fieldValid) isValid = false;
      }
    });

    if (!isValid) {
      showNotification('Please fix the errors in the form', 'error');
      return;
    }

    // Prepare registration data
    const registrationData = {
      firstName: this.fields.firstName.value.trim(),
      lastName: this.fields.lastName.value.trim(),
      email: this.fields.email.value.trim(),
      password: this.fields.password.value,
      confirmPassword: this.fields.confirmPassword.value,
      companyName: this.fields.companyName.value.trim(),
      phone: this.fields.phone.value.trim(),
      gstNumber: this.fields.gstNumber?.value.trim() || '',
      address: this.fields.address.value.trim(),
      city: this.fields.city.value.trim(),
      state: this.fields.state.value.trim(),
      country: this.fields.country.value.trim(),
      postalCode: this.fields.postalCode.value.trim()
    };

    // Disable submit button and show loading state
    this.setLoading(true);

    try {
      const result = await registrationHandler.register(registrationData);
      
      if (result.success) {
        // Show success message and redirect
        showNotification('Registration successful! Please check your email to verify your account.', 'success');
        this.showSuccessScreen(result.data);
      } else {
        showNotification(result.error || 'Registration failed. Please try again.', 'error');
      }
    } catch (error) {
      console.error('Registration error:', error);
      showNotification(error.message || 'An error occurred during registration', 'error');
    } finally {
      this.setLoading(false);
    }
  }

  showSuccessScreen(data) {
    // Hide the form
    this.form.style.display = 'none';
    
    // Create success message element
    const successDiv = document.createElement('div');
    successDiv.className = 'registration-success';
    successDiv.innerHTML = `
      <div class="card">
        <div class="card-body text-center">
          <div class="mb-4">
            <i class="fas fa-check-circle text-success" style="font-size: 4rem;"></i>
          </div>
          <h2 class="card-title">Registration Successful!</h2>
          <p class="card-text">Your company <strong>${data.companyName}</strong> has been registered successfully.</p>
          
          <div class="alert alert-warning mt-4 text-left">
            <h5><i class="fas fa-key"></i> Important: Save Your Company Secret Key</h5>
            <p class="mb-2">This key is required for API access and user management.</p>
            <div class="input-group mb-2">
              <input type="text" class="form-control font-monospace" value="${data.companySecretKey}" id="secretKeyInput" readonly>
              <button class="btn btn-outline-secondary" type="button" id="copySecretKey">
                <i class="fas fa-copy"></i> Copy
              </button>
            </div>
            <small class="text-muted">Store this key securely. You won't be able to see it again.</small>
          </div>
          
          <div class="mt-4">
            <p>An email has been sent to <strong>${data.email}</strong> with instructions to verify your account.</p>
            <button class="btn btn-primary mt-3" id="goToLogin">
              <i class="fas fa-sign-in-alt me-2"></i>Go to Login
            </button>
          </div>
        </div>
      </div>
    `;
    
    // Insert after the form
    this.form.parentNode.insertBefore(successDiv, this.form.nextSibling);
    
    // Add event listeners for the success screen
    document.getElementById('copySecretKey')?.addEventListener('click', () => {
      const copyText = document.getElementById('secretKeyInput');
      copyText.select();
      document.execCommand('copy');
      showNotification('Secret key copied to clipboard', 'success');
    });
    
    document.getElementById('goToLogin')?.addEventListener('click', () => {
      window.location.href = '/login.html';
    });
  }

  setLoading(isLoading) {
    if (this.submitBtn) {
      this.submitBtn.disabled = isLoading;
      this.submitBtn.innerHTML = isLoading 
        ? '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Processing...'
        : 'Register';
    }
  }
}

// Initialize the registration form when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new RegistrationForm();
});
