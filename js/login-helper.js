import { supabase } from './config.js';

export async function handleLogin(email, password) {
  try {
    // First, try to sign in normally
    let { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // If login was successful, return the data
    if (!error) {
      return { data, error: null };
    }

    // If email is not confirmed, try to update the user's status
    if (error?.message.includes('Email not confirmed')) {
      console.log('Email not confirmed, attempting to update user status');
      
      try {
        // Get the user ID by email
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('id')
          .eq('email', email)
          .single();
          
        if (userError) throw userError;
        
        // Update the user's email confirmation status
        const { error: updateError } = await supabase.auth.admin.updateUserById(
          userData.id,
          { email_confirm: true }
        );
        
        if (updateError) throw updateError;
        
        // Try to log in again after updating the user
        const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        
        if (loginError) throw loginError;
        
        console.log('Successfully updated user verification status');
        return { data: loginData, error: null };
      } catch (bypassError) {
        console.error('Error updating user verification status:', bypassError);
        return { 
          data: null, 
          error: new Error('Please verify your email before signing in. Check your inbox or spam folder.') 
        };
      }
    }
    
    // For all other errors, return them as is
    return { data: null, error };
    
  } catch (error) {
    console.error('Login error:', error);
    return { data: null, error };
  }
}

export function setupResendVerification(email) {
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
}
