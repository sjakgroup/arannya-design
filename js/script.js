// Import Supabase client from config
import { supabase } from './config.js';

// Make supabase available globally for inline scripts
window.supabase = supabase;

// Check if Supabase is properly initialized
if (!supabase) {
  console.error('Supabase client not found. Make sure it is properly initialized in config.js');
  document.addEventListener('DOMContentLoaded', () => {
    showError('Authentication service is not available. Please refresh the page.');
  });
}

// Check if user is already logged in and setup auth state listener
async function checkAuthState() {
  try {
    console.log('Checking authentication state...');
    
    // Check for existing session
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error) {
      console.error('Error getting session:', error);
      // Clear any potentially corrupted auth data
      localStorage.removeItem('sb-auth-token');
      sessionStorage.clear();
      return null;
    }
    
    if (session) {
      try {
        if (session.user.email?.trim().toLowerCase() === 'missionsjak2022@gmail.com') {
          window.location.replace('/supervisor-approvals.html');
          return true;
        }
        await enforceCompanyApproval(supabase, session.user.id);
        console.log('User already logged in, redirecting to dashboard');
        // Use replace instead of href to prevent back button issues
        window.location.replace('dashboard.html');
        return true;
      } catch (error) {
        console.error('Company approval check failed:', error);
        showError(error.message || 'Your company is not approved yet.');
        await supabase.auth.signOut();
        return false;
      }
    }
    
    console.log('No active session, user is not logged in');
    
    // Set up auth state change listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Auth state changed:', event);
      
      if (event === 'SIGNED_OUT') {
        console.log('User signed out, ensuring clean state...');
        // Clear any remaining auth data
        localStorage.removeItem('sb-auth-token');
        sessionStorage.clear();
      }
    });
    
    // Return the subscription so it can be unsubscribed later if needed
    return subscription;
    
  } catch (error) {
    console.error('Error in checkAuthState:', error);
    showError('Failed to check authentication status. Please refresh the page.');
    return null;
  }
}

async function enforceCompanyApproval(client, userId) {
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (user?.email?.trim().toLowerCase() === 'missionsjak2022@gmail.com') return;

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('company_id')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile?.company_id) {
    await client.auth.signOut();
    throw new Error('Your company registration is pending Supervisor approval, or your account is not linked to an approved company.');
  }

  const { data: company, error: companyError } = await client
    .from('companies')
    .select('approval_status')
    .eq('id', profile.company_id)
    .maybeSingle();

  if (companyError) throw companyError;
  if (!company || company.approval_status !== 'approved') {
    await client.auth.signOut();
    throw new Error('Registration submitted! Your account is currently PENDING Supervisor authentication. You cannot log in until approved.');
  }
}

// Toggle password visibility
function togglePassword(inputId) {
  const input = document.getElementById(inputId);
  if (input) {
    input.type = input.type === 'password' ? 'text' : 'password';
  }
}

// Show error message
function showError(message, elementId = 'error-message') {
  console.error('Error:', message);
  
  let errorElement = elementId ? document.getElementById(elementId) : document.querySelector('.error-message');
  
  if (!errorElement) {
    errorElement = document.createElement('div');
    errorElement.className = 'error-message';
    errorElement.style.color = '#ef4444';
    errorElement.style.margin = '10px 0';
    errorElement.style.padding = '10px';
    errorElement.style.borderRadius = '4px';
    errorElement.style.backgroundColor = '#fee2e2';
    
    const form = document.querySelector('form');
    if (form) {
      form.prepend(errorElement);
    } else {
      document.body.prepend(errorElement);
    }
  }
  
  errorElement.textContent = message;
  errorElement.style.display = 'block';
  
  setTimeout(() => {
    errorElement.style.display = 'none';
  }, 5000);
}

// Show success message
function showSuccess(message, elementId = 'success-message') {
  console.log('Success:', message);
  
  let successElement = elementId ? document.getElementById(elementId) : document.querySelector('.success-message');
  
  if (!successElement) {
    successElement = document.createElement('div');
    successElement.className = 'success-message';
    successElement.style.color = '#065f46';
    successElement.style.margin = '10px 0';
    successElement.style.padding = '10px';
    successElement.style.borderRadius = '4px';
    successElement.style.backgroundColor = '#d1fae5';
    
    const form = document.querySelector('form');
    if (form) {
      form.prepend(successElement);
    } else {
      document.body.prepend(successElement);
    }
  }
  
  successElement.textContent = message;
  successElement.style.display = 'block';
  
  setTimeout(() => {
    successElement.style.display = 'none';
  }, 5000);
}

// Initialize the application
async function initializeApp() {
  console.log('Initializing application...');
  
  if (!supabase) {
    return showError('Authentication service is not available. Please refresh the page.');
  }
  
  try {
    // Check for success/error messages in URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    
    // Show any success/error messages from redirects
    if (urlParams.has('error')) {
      showError(decodeURIComponent(urlParams.get('error')));
    }
    
    if (urlParams.has('success')) {
      showSuccess(decodeURIComponent(urlParams.get('success')));
    }
    
    // Clear any success/error parameters from URL without refreshing
    if (urlParams.has('error') || urlParams.has('success')) {
      const newUrl = window.location.pathname;
      window.history.replaceState({}, document.title, newUrl);
    }

    // Check authentication state
    await checkAuthState();
    
    // Initialize event listeners
    initializeEventListeners();
    
    console.log('Application initialized successfully');
  } catch (error) {
    console.error('Initialization error:', error);
    showError('Failed to initialize application. Please refresh the page.');
  }
}

// Initialize event listeners
function initializeEventListeners() {
  // Login form submission
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', handleLogin);
  }
  
  // Registration form submission
  const registrationForm = document.getElementById('registrationForm');
  if (registrationForm) {
    registrationForm.addEventListener('submit', handleRegistration);
  }
  
  // Toggle password visibility - using event delegation
  document.addEventListener('click', function(e) {
    if (e.target.closest('.toggle-password')) {
      e.preventDefault();
      const button = e.target.closest('.toggle-password');
      const input = button.previousElementSibling;
      if (input) {
        if (input.type === 'password') {
          input.type = 'text';
          button.innerHTML = '<i class="fas fa-eye"></i>';
        } else {
          input.type = 'password';
          button.innerHTML = '<i class="fas fa-eye-slash"></i>';
        }
      }
    }
  });
  
  // Show/hide registration modal with better event handling
  function setupModal() {
    const showRegisterBtn = document.getElementById('showRegisterForm');
    const closeModalBtn = document.querySelector('.close-modal');
    const modal = document.getElementById('registrationModal');
    
    // Function to show modal
    function showModal() {
      if (modal) {
        modal.style.display = 'flex';
        document.body.classList.add('modal-open');
        // Focus on first input for better accessibility
        const firstInput = modal.querySelector('input:not([type="hidden"]');
        if (firstInput) firstInput.focus();
      }
    }
    
    // Function to hide modal
    function hideModal() {
      if (modal) {
        modal.style.display = 'none';
        document.body.classList.remove('modal-open');
      }
    }
    
    // Handle register button click
    if (showRegisterBtn) {
      showRegisterBtn.addEventListener('click', (e) => {
        e.preventDefault();
        showModal();
      });
    }
    
    // Handle close button click
    if (closeModalBtn) {
      closeModalBtn.addEventListener('click', hideModal);
    }
    
    // Close modal when clicking outside content
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          hideModal();
        }
      });
      
      // Prevent clicks inside modal from closing it
      const modalContent = modal.querySelector('.modal-content');
      if (modalContent) {
        modalContent.addEventListener('click', (e) => {
          e.stopPropagation();
        });
      }
    }
    
    // Close modal with Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && modal.style.display === 'flex') {
        hideModal();
      }
    });
  }
  
  // Initialize modal
  setupModal();
}

// Handle login form submission
async function handleLogin(e) {
  e.preventDefault();
  
  if (!supabase) {
    return showError('Authentication service is not available. Please refresh the page.');
  }
  
  console.log('Login form submitted');
  
  // Get form data
  const email = document.getElementById('loginEmail')?.value.trim();
  const password = document.getElementById('loginPassword')?.value;
  
  // Get the submit button to show loading state
  const submitBtn = document.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn?.innerHTML || 'Sign In';
  
  // Show loading state
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing In...';
  }
  
  try {
    console.log('Attempting to sign in with:', { email });
    
    // First, try to sign in
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (error) {
      console.error('Login error details:', error);
      
      // For admin-created users, we'll handle them differently
      if (error.message.includes('Email not confirmed')) {
        // Check if this is an admin-created user
        const { data: userData, error: userError } = await supabase
          .from('profiles')
          .select('is_admin_created')
          .eq('email', email)
          .single();
          
        if (userData?.is_admin_created) {
          // For admin-created users, sign them up again with a new password
          const { error: signUpError } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                email_confirm: true
              }
            }
          });
          
          if (signUpError) throw signUpError;
          
          // Now try to sign in again
          const { data: newData, error: newError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          
          if (newError) throw newError;
          return newData;
        }
      }
      
      throw error;
    }

    // If we get an unconfirmed email error, show the verification message
    if (error?.message.includes('Email not confirmed')) {
      console.log('Email not confirmed, showing verification message');
      
      const resendVerificationBtn = document.getElementById('resendVerification');
      if (resendVerificationBtn) {
        resendVerificationBtn.style.display = 'inline-block';
        resendVerificationBtn.onclick = async () => {
          try {
            const { error: resendError } = await supabase.auth.resend({
              type: 'signup',
              email: email,
              options: {
                emailRedirectTo: `${window.location.origin}/verify-email.html`
              }
            });
            
            if (resendError) throw resendError;
            showSuccess('A new verification email has been sent. Please check your inbox.');
            resendVerificationBtn.style.display = 'none';
          } catch (resendError) {
            console.error('Error resending verification email:', resendError);
            showError('Failed to resend verification email. Please try again later.');
          }
        };
      }
      throw new Error('Please verify your email before signing in. Check your inbox or spam folder.');
    } else if (error) {
      // For all other errors, rethrow them
      throw error;
    }
    
    // If we get here, login was successful
    console.log('Login successful, user:', data.user);
    
    // Check if email is verified
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.email_confirmed_at) {
      // If email is not verified, sign out and show message
      await supabase.auth.signOut();
      throw new Error('Please verify your email before signing in. Check your inbox or spam folder.');
    }

    if (data.user.email?.trim().toLowerCase() === 'missionsjak2022@gmail.com') {
      window.location.replace('/supervisor-approvals.html');
      return;
    }
    await enforceCompanyApproval(supabase, data.user.id);
    
    showSuccess('Login successful! Redirecting...');
    
    // Redirect to dashboard after a short delay
    setTimeout(() => {
      window.location.href = 'dashboard.html';
    }, 1000);
    
  } catch (error) {
    console.error('Login error details:', {
      message: error.message,
      name: error.name,
      code: error.code,
      status: error.status
    });
    
    // More specific error messages
    if (error.message.includes('Email not confirmed') || error.message.includes('email not confirmed')) {
      showError('Please verify your email before signing in. Check your inbox or spam folder.');
      
      // Show resend verification button
      const resendVerificationBtn = document.getElementById('resendVerification');
      if (resendVerificationBtn) {
        resendVerificationBtn.style.display = 'inline-block';
        resendVerificationBtn.onclick = async () => {
          try {
            const { error: resendError } = await supabase.auth.resend({
              type: 'signup',
              email: email,
              options: {
                emailRedirectTo: `${window.location.origin}/verify-email.html`
              }
            });
            
            if (resendError) throw resendError;
            showSuccess('A new verification email has been sent. Please check your inbox.');
            resendVerificationBtn.style.display = 'none';
          } catch (resendError) {
            console.error('Error resending verification email:', resendError);
            showError('Failed to resend verification email. Please try again later.');
          }
        };
      }
    } else if (error.message.includes('Invalid login credentials')) {
      showError('Invalid email or password. Check your credentials or reset your password.');
    } else if (error.message.includes('Email rate limit exceeded')) {
      showError('Too many login attempts. Please try again in a few minutes.');
    } else if (error.message.includes('User not found')) {
      showError('No account found with this email. Please check the email or register for a new account.');
    } else {
      showError(`Login failed: ${error.message}. Please try again or contact support.`);
    }
  } finally {
    // Reset button state
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }
}

// Handle registration form submission
async function handleRegistration(e) {
  e.preventDefault();
  console.log('=== Starting Registration Process ===');
  
  if (!supabase) {
    console.error('Supabase client not initialized');
    return showError('Registration service is not available. Please refresh the page.');
  }
  
  // Get form values
  const formData = {
    email: document.getElementById('email')?.value.trim(),
    password: document.getElementById('password')?.value,
    confirmPassword: document.getElementById('confirmPassword')?.value,
    firstName: document.getElementById('firstName')?.value.trim(),
    lastName: document.getElementById('lastName')?.value.trim(),
    phone: document.getElementById('phone')?.value.trim(),
    companyName: document.getElementById('companyName')?.value.trim(),
    industry: document.getElementById('industry')?.value,
    companyEmail: document.getElementById('companyEmail')?.value.trim(),
    companyPhone: document.getElementById('companyPhone')?.value.trim(),
    companyAddress: document.getElementById('companyAddress')?.value.trim(),
    city: document.getElementById('city')?.value.trim(),
    state: document.getElementById('state')?.value.trim(),
    pincode: document.getElementById('pincode')?.value.trim(),
    gstNumber: document.getElementById('gstNumber')?.value.trim()
  };
  
  // Destructure for easier access
  const { 
    email, password, confirmPassword, firstName, lastName, phone,
    companyName, industry, companyEmail, companyPhone, companyAddress,
    city, state, pincode, gstNumber
  } = formData;
  
  // Basic validation
  const requiredFields = {
    'Email': email,
    'Password': password,
    'Confirm Password': confirmPassword,
    'First Name': firstName,
    'Last Name': lastName,
    'Phone': phone,
    'Company Name': companyName,
    'Industry': industry
  };
  
  const missingFields = Object.entries(requiredFields)
    .filter(([_, value]) => !value)
    .map(([field]) => field);
    
  if (missingFields.length > 0) {
    const errorMsg = `Please fill in all required fields: ${missingFields.join(', ')}`;
    console.error('Validation failed:', errorMsg);
    return showError(errorMsg);
  }
  
  if (password !== confirmPassword) {
    console.error('Password mismatch');
    return showError('Passwords do not match');
  }
  
  // Email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    console.error('Invalid email format:', email);
    return showError('Please enter a valid email address');
  }
  
  // Password validation
  if (password.length < 8) {
    console.error('Password too short');
    return showError('Password must be at least 8 characters long');
  }

  if (!/^[0-9]{10}$/.test(phone)) {
    return showError('Please enter a valid 10-digit phone number');
  }

  // Show loading state
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn?.innerHTML || 'Create Account';
  
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating Account...';
  }
  
  try {
    if (!window.companyRegistrationData?.registerCompany) {
      throw new Error('Company registration service is unavailable. Please refresh and try again.');
    }

    await window.companyRegistrationData.registerCompany({
      email,
      password,
      firstName,
      lastName,
      phone,
      companyName,
      industry,
      companyEmail,
      companyPhone,
      companyAddress,
      city,
      state,
      pincode,
      gstNumber
    });
    
    const successMessage = 'Registration submitted! Your account is currently PENDING Supervisor authentication. You cannot log in until approved.';
    console.log(successMessage);

    // Show success message
    showSuccess(successMessage);

    // Redirect to login page after a delay
    setTimeout(() => {
      window.location.href = `login.html?success=${encodeURIComponent(successMessage)}`;
    }, 3000);
    
  } catch (error) {
    console.error('Registration error:', error);
    
    // Handle specific error cases
    if (error.status === 429 || /rate limit/i.test(error.message)) {
      showError(`Supabase is rate-limiting registration attempts. ${error.message}`);
    } else if (error.message.includes('already registered')) {
      showError('This email is already registered. Please try logging in instead.');
    } else if (error.message.includes('email')) {
      showError('Invalid email address. Please enter a valid email.');
    } else {
      showError(`Registration failed: ${error.message}`);
    }
  } finally {
    // Reset button state
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  }

}

// Export functions that need to be available globally
window.togglePassword = togglePassword;

// Initialize the application when the DOM is fully loaded
function init() {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
  } else {
    initializeApp();
  }
}

// Start the application
init();

// Make sure all global functions are properly exported
if (typeof handleLogin !== 'undefined') {
  window.handleLogin = handleLogin;
}

if (typeof handleRegistration !== 'undefined') {
  window.handleRegistration = handleRegistration;
}
