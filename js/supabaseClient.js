import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = 'YOUR_SUPABASE_URL'
const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Helper function to handle errors
const handleError = (error) => {
    console.error('Supabase Error:', error)
    throw error
}

// Company operations
export const companyService = {
    // Create a new company
    async createCompany(companyData, userId) {
        const { data, error } = await supabase
            .from('companies')
            .insert([{ ...companyData, created_by: userId }])
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Get company by ID
    async getCompany(companyId) {
        const { data, error } = await supabase
            .from('companies')
            .select('*')
            .eq('id', companyId)
            .single()
        
        if (error) handleError(error)
        return data
    },

    // Update company
    async updateCompany(companyId, updates) {
        const { data, error } = await supabase
            .from('companies')
            .update(updates)
            .eq('id', companyId)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    }
}

// Profile operations
export const profileService = {
    // Create or update profile
    async upsertProfile(profileData) {
        const { data, error } = await supabase
            .from('profiles')
            .upsert(profileData)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Get profile by user ID
    async getProfile(userId) {
        const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single()
        
        if (error && error.code !== 'PGRST116') handleError(error) // PGRST116 means no rows returned
        return data
    }
}

// Factory operations
export const factoryService = {
    // Create a new factory
    async createFactory(factoryData) {
        const { data, error } = await supabase
            .from('factories')
            .insert([factoryData])
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Get factories by company
    async getCompanyFactories(companyId) {
        const { data, error } = await supabase
            .from('factories')
            .select('*')
            .eq('company_id', companyId)
        
        if (error) handleError(error)
        return data || []
    },

    // Update factory
    async updateFactory(factoryId, updates) {
        const { data, error } = await supabase
            .from('factories')
            .update(updates)
            .eq('id', factoryId)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    }
}

// User operations
export const userService = {
    // Create a new application user
    async createUser(userData) {
        const { data, error } = await supabase
            .from('users')
            .insert([userData])
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Get user by ID
    async getUser(userId) {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .single()
        
        if (error) handleError(error)
        return data
    },

    // Get users by company
    async getCompanyUsers(companyId) {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('company_id', companyId)
        
        if (error) handleError(error)
        return data || []
    },

    // Update user
    async updateUser(userId, updates) {
        const { data, error } = await supabase
            .from('users')
            .update(updates)
            .eq('id', userId)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    }
}

// Factory User Access operations
export const factoryAccessService = {
    // Grant factory access to user
    async grantAccess(userId, factoryId, accessLevel = 'user') {
        const { data, error } = await supabase
            .from('user_factories')
            .upsert({
                user_id: userId,
                factory_id: factoryId,
                access_level: accessLevel,
                created_by: (await supabase.auth.getUser()).data.user?.id
            })
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Revoke factory access from user
    async revokeAccess(userId, factoryId) {
        const { error } = await supabase
            .from('user_factories')
            .delete()
            .eq('user_id', userId)
            .eq('factory_id', factoryId)
        
        if (error) handleError(error)
        return true
    },

    // Get user's accessible factories
    async getUserFactories(userId) {
        const { data, error } = await supabase
            .from('user_factories')
            .select('factories(*)')
            .eq('user_id', userId)
        
        if (error) handleError(error)
        return data?.map(item => item.factories) || []
    },

    // Get users with access to a factory
    async getFactoryUsers(factoryId) {
        const { data, error } = await supabase
            .from('user_factories')
            .select('users(*)')
            .eq('factory_id', factoryId)
        
        if (error) handleError(error)
        return data?.map(item => item.users) || []
    }
}

// Size Groups operations
export const sizeGroupsService = {
    // Create a new size group
    async createSizeGroup(sizeGroupData) {
        const { data, error } = await supabase
            .from('size_groups')
            .insert([sizeGroupData])
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Get size groups by company
    async getCompanySizeGroups(companyId) {
        const { data, error } = await supabase
            .from('size_groups')
            .select('*')
            .eq('company_id', companyId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
        
        if (error) handleError(error)
        return data || []
    },

    // Get size groups by factory
    async getFactorySizeGroups(factoryId) {
        const { data, error } = await supabase
            .from('size_groups')
            .select('*')
            .eq('factory_id', factoryId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
        
        if (error) handleError(error)
        return data || []
    },

    // Update size group
    async updateSizeGroup(sizeGroupId, updates) {
        const { data, error } = await supabase
            .from('size_groups')
            .update(updates)
            .eq('id', sizeGroupId)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Delete size group (soft delete)
    async deleteSizeGroup(sizeGroupId) {
        const { data, error } = await supabase
            .from('size_groups')
            .update({ is_active: false })
            .eq('id', sizeGroupId)
            .select()
        
        if (error) handleError(error)
        return data?.[0]
    },

    // Hard delete size group
    async hardDeleteSizeGroup(sizeGroupId) {
        const { error } = await supabase
            .from('size_groups')
            .delete()
            .eq('id', sizeGroupId)
        
        if (error) handleError(error)
        return true
    },

    // Get size group by ID
    async getSizeGroup(sizeGroupId) {
        const { data, error } = await supabase
            .from('size_groups')
            .select('*')
            .eq('id', sizeGroupId)
            .single()
        
        if (error) handleError(error)
        return data
    }
}

// Auth operations
export const authService = {
    // Sign up new user
    async signUp(email, password, profileData) {
        // Check if this is an admin-created user
        const isAdminCreated = profileData.role === 'admin' || profileData.is_admin_created;
        
        // Prepare user metadata
        const userMetadata = {
            first_name: profileData.first_name,
            last_name: profileData.last_name,
            is_admin_created: isAdminCreated
        };

        // Sign up the user
        const { data: authData, error: signUpError } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: userMetadata,
                emailRedirectTo: `${window.location.origin}/auth/callback`,
                // Auto-confirm email for admin-created users
                emailConfirm: isAdminCreated
            }
        });

        if (signUpError) throw signUpError;

        // For admin-created users, we need to ensure they're marked as verified
        if (isAdminCreated && authData.user) {
            // Update the user's email confirmation status
            const { error: updateError } = await supabase.auth.updateUser({
                email_confirm: true
            });
            
            if (updateError) console.warn('Could not update user confirmation status:', updateError);
        }

        // Create profile in the database
        if (authData.user) {
            const { error: profileError } = await supabase
                .from('profiles')
                .upsert({
                    id: authData.user.id,
                    ...profileData,
                    email: authData.user.email,
                    email_verified: isAdminCreated, // Mark as verified for admin-created users
                    is_admin_created: isAdminCreated
                });

            if (profileError) throw profileError;
        }

        return authData
    },

    // Sign in user
    async signIn(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        })

        if (error) throw error
        return data
    },

    // Sign out user
    async signOut() {
        const { error } = await supabase.auth.signOut()
        if (error) throw error
    },

    // Get current user session
    async getSession() {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        return data.session
    },

    // Get current user
    async getCurrentUser() {
        const { data: { user }, error } = await supabase.auth.getUser()
        if (error) throw error
        return user
    }
}

export default {
    companyService,
    profileService,
    factoryService,
    userService,
    factoryAccessService,
    sizeGroupsService,
    authService
}
