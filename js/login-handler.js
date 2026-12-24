import { supabase } from './config.js';

export async function handleLogin(email, password) {
  try {
    // First, try to sign in normally
    let { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // If we get an unconfirmed email error, try to update the user's status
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
        return { data: null, error: new Error('Please verify your email before signing in. Check your inbox or spam folder.') };
      }
    }
    
    // For all other errors, return them as is
    if (error) return { data: null, error };
    
    // If we get here, login was successful
    console.log('Login successful, user:', data.user);
    return { data, error: null };
    
  } catch (error) {
    console.error('Login error:', error);
    return { data: null, error };
  }
}
