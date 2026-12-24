import { authService } from './supabaseClient.js';
import { createCompanyWithAdmin } from './company-service.js';

class RegistrationHandler {
    /**
     * Register a new company with admin user
     * @param {Object} companyData - Company information
     * @param {Object} adminUserData - Admin user information
     * @param {string} password - User's password
     * @returns {Promise<Object>} Result of the registration
     */
    async registerCompany(companyData, adminUserData, password) {
        try {
            // 1. Create auth user first
            const { user, error: signUpError } = await authService.signUp(
                adminUserData.email, 
                password,
                {
                    first_name: adminUserData.first_name,
                    last_name: adminUserData.last_name,
                    phone: adminUserData.phone,
                    role: 'admin',
                    email: adminUserData.email
                }
            );

            if (signUpError) throw signUpError;
            if (!user) throw new Error('Failed to create user account');

            // 2. Create company and admin profile using the stored procedure
            const companyResult = await createCompanyWithAdmin({
                admin_email: adminUserData.email,
                admin_first_name: adminUserData.first_name,
                admin_last_name: adminUserData.last_name,
                admin_phone: adminUserData.phone,
                company_name: companyData.name,
                industry: companyData.industry,
                company_email: companyData.email || adminUserData.email,
                company_phone: companyData.phone || adminUserData.phone,
                company_address: companyData.address || 'Not provided',
                city: companyData.city || 'Not provided',
                state: companyData.state || 'Not provided',
                pincode: companyData.pincode || '000000',
                gst_number: companyData.gst_number || 'Not provided',
                is_admin_created: true  // Mark as admin-created user
            });

            if (!companyResult.success) {
                // If company creation fails, delete the auth user
                await authService.admin.deleteUser(user.id);
                throw new Error(companyResult.error || 'Failed to create company');
            }

            // 3. Get the created company and user details
            const company = companyResult.data;
            
            if (!company || !company.id) {
                throw new Error('Company was created but could not be retrieved');
            }
            
            return {
                success: true,
                user: {
                    id: user.id,
                    email: user.email,
                    first_name: adminUserData.first_name,
                    last_name: adminUserData.last_name,
                    role: 'admin'
                },
                company: {
                    id: company.id,
                    name: company.name,
                    industry: company.industry
                }
            };
        } catch (error) {
            console.error('Registration error:', error);
            throw error;
        }
    }

    /**
     * Add a new factory to a company
     * @param {string} companyId - The ID of the company
     * @param {Object} factoryData - Factory data
     * @param {string} userId - The ID of the user creating the factory
     * @returns {Promise<Object>} The created factory
     */
    async addFactory(companyId, factoryData, userId) {
        try {
            const { data, error } = await supabase
                .from('factories')
                .insert([
                    {
                        ...factoryData,
                        company_id: companyId,
                        created_by: userId,
                        is_active: true,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    }
                ])
                .select();

            if (error) throw error;
            return data[0];
        } catch (error) {
            console.error('Error adding factory:', error);
            throw error;
        }
    }

    /**
     * Add a new user to a company
     * @param {string} companyId - The ID of the company
     * @param {Object} userData - User data
     * @param {string} [role='user'] - User role
     * @returns {Promise<Object>} The created user with temporary password
     */
    async addCompanyUser(companyId, userData, role = 'user') {
        try {
            // Generate a temporary password
            const tempPassword = this.generateTempPassword();
            
            // 1. Create auth user
            const { user, error: signUpError } = await authService.signUp(
                userData.email,
                tempPassword,
                {
                    first_name: userData.first_name,
                    last_name: userData.last_name,
                    phone: userData.phone,
                    role: role,
                    email: userData.email
                }
            );

            if (signUpError) throw signUpError;
            if (!user) throw new Error('Failed to create user account');

            // 2. Create user profile
            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .insert([
                    {
                        id: user.id,
                        first_name: userData.first_name,
                        last_name: userData.last_name,
                        email: userData.email,
                        phone: userData.phone,
                        role: role,
                        company_id: companyId,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    }
                ])
                .select();

            if (profileError) throw profileError;

            // 3. Create application user record
            const { data: appUser, error: userError } = await supabase
                .from('users')
                .insert([
                    {
                        auth_user_id: user.id,
                        email: userData.email,
                        first_name: userData.first_name,
                        last_name: userData.last_name,
                        phone: userData.phone,
                        job_title: userData.job_title,
                        department_id: userData.department_id,
                        company_id: companyId,
                        role: role,
                        is_active: true,
                        created_by: userData.created_by,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    }
                ])
                .select();

            if (userError) throw userError;

            // Return user data with temporary password (for email notification)
            return {
                ...appUser[0],
                temp_password: tempPassword
            };
        } catch (error) {
            console.error('Error adding user:', error);
            
            // Rollback: Delete the auth user if it was created
            if (user?.id) {
                try {
                    await authService.admin.deleteUser(user.id);
                } catch (deleteError) {
                    console.error('Failed to rollback auth user:', deleteError);
                }
            }
            
            throw error;
        }
    }

    // Generate a temporary password
    generateTempPassword() {
        const length = 12;
        const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
        let password = '';
        
        // Ensure at least one of each character type
        password += 'abcdefghijklmnopqrstuvwxyz'.charAt(Math.floor(Math.random() * 26));
        password += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.charAt(Math.floor(Math.random() * 26));
        password += '0123456789'.charAt(Math.floor(Math.random() * 10));
        password += '!@#$%^&*'.charAt(Math.floor(Math.random() * 8));
        
        // Fill the rest of the password
        for (let i = password.length; i < length; i++) {
            password += charset.charAt(Math.floor(Math.random() * charset.length));
        }
        
        // Shuffle the password
        return password.split('').sort(() => 0.5 - Math.random()).join('');
    }
}

export default new RegistrationHandler();
