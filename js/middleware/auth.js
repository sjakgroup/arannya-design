import { supabase } from '../supabaseClient.js';

/**
 * Middleware to check if user is authenticated
 * Redirects to login if not authenticated
 * @param {boolean} requirePasswordReset - Whether to check for required password reset
 */
export async function requireAuth(requirePasswordReset = true) {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error || !session) {
        window.location.href = '/login.html';
        return null;
    }

    // Check if password reset is required
    if (requirePasswordReset) {
        const { data: userProfile } = await supabase
            .from('users')
            .select('requires_password_reset')
            .eq('auth_user_id', session.user.id)
            .single();

        if (userProfile?.requires_password_reset) {
            window.location.href = '/reset-password.html';
            return null;
        }
    }

    return session;
}

/**
 * Middleware to check if user is an admin
 * Redirects to dashboard if not admin
 */
export async function requireAdmin() {
    const session = await requireAuth(false);
    if (!session) return null;

    const { data: userProfile } = await supabase
        .from('users')
        .select('role')
        .eq('auth_user_id', session.user.id)
        .single();

    if (userProfile?.role !== 'admin') {
        window.location.href = '/dashboard.html';
        return null;
    }

    return session;
}
