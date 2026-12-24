import { supabase, TABLES } from './config.js';

/**
 * Initialize the database with all required tables and relationships
 */
export async function initializeDatabase() {
  try {
    console.log('Starting database initialization...');
    
    // 1. Create companies table
    await createCompaniesTable();
    
    // 2. Create profiles table
    await createProfilesTable();
    
    // 3. Create factories table
    await createFactoriesTable();
    
    // 4. Create departments table
    await createDepartmentsTable();
    
    // 5. Create users table
    await createUsersTable();
    
    // 6. Create user_factories junction table
    await createUserFactoriesTable();
    
    // 7. Set up Row Level Security (RLS) policies
    await setupRLSPolicies();
    
    // 8. Create helper functions
    await createHelperFunctions();
    
    console.log('✅ Database initialization completed successfully!');
    return true;
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    return false;
  }
}

async function createCompaniesTable() {
  const { error } = await supabase.rpc('create_companies_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create companies table: ${error.message}`);
  }
  console.log('✅ Companies table ready');
}

async function createProfilesTable() {
  const { error } = await supabase.rpc('create_profiles_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create profiles table: ${error.message}`);
  }
  console.log('✅ Profiles table ready');
}

async function createFactoriesTable() {
  const { error } = await supabase.rpc('create_factories_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create factories table: ${error.message}`);
  }
  console.log('✅ Factories table ready');
}

async function createDepartmentsTable() {
  const { error } = await supabase.rpc('create_departments_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create departments table: ${error.message}`);
  }
  console.log('✅ Departments table ready');
}

async function createUsersTable() {
  const { error } = await supabase.rpc('create_users_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create users table: ${error.message}`);
  }
  console.log('✅ Users table ready');
}

async function createUserFactoriesTable() {
  const { error } = await supabase.rpc('create_user_factories_table');
  if (error && !error.message.includes('already exists')) {
    throw new Error(`Failed to create user_factories table: ${error.message}`);
  }
  console.log('✅ User_Factories table ready');
}

async function setupRLSPolicies() {
  // Enable RLS on all tables
  const tables = [
    TABLES.COMPANIES,
    TABLES.PROFILES,
    TABLES.FACTORIES,
    TABLES.USERS,
    'departments',
    'user_factories'
  ];
  
  for (const table of tables) {
    const { error } = await supabase
      .rpc('enable_rls', { table_name: table });
      
    if (error && !error.message.includes('already enabled')) {
      console.warn(`⚠️ Could not enable RLS on ${table}:`, error.message);
    }
  }
  
  console.log('✅ RLS policies set up');
}

async function createHelperFunctions() {
  // Function to update timestamps
  const { error: timestampError } = await supabase.rpc('create_update_timestamp_function');
  if (timestampError && !timestampError.message.includes('already exists')) {
    console.warn('⚠️ Could not create update_timestamp function:', timestampError.message);
  }
  
  // Function to handle new user registration
  const { error: userHandlerError } = await supabase.rpc('create_handle_new_user_function');
  if (userHandlerError && !userHandlerError.message.includes('already exists')) {
    console.warn('⚠️ Could not create handle_new_user function:', userHandlerError.message);
  }
  
  console.log('✅ Helper functions created');
}

// If this script is run directly, initialize the database
if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    const initButton = document.getElementById('init-db');
    if (initButton) {
      initButton.addEventListener('click', async () => {
        initButton.disabled = true;
        initButton.textContent = 'Initializing...';
        
        const success = await initializeDatabase();
        
        if (success) {
          initButton.textContent = '✅ Database Ready';
          initButton.style.backgroundColor = '#10B981';
        } else {
          initButton.textContent = '❌ Initialization Failed';
          initButton.style.backgroundColor = '#EF4444';
        }
      });
    }
  });
}
