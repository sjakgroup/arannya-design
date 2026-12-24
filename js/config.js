// config.js - Centralized Supabase Configuration

// Supabase configuration
const supabaseUrl = 'https://cmpyafmdtbfjkfehxmun.supabase.co';
const supabaseAnonKey = 'sb_publishable_jzjzt3R5GLAang1ZQiawzQ_l4lOxADx';

// Initialize Supabase client directly
let supabaseClient = null;
let initializationPromise = null;

function createSupabaseClient() {
    if (!supabaseClient) {
        try {
            console.log("🔍 Checking Supabase availability...");
            console.log("window.Supabase:", typeof window.Supabase);
            console.log("window.supabase:", typeof window.supabase);
            console.log("window.supabase.createClient:", typeof window.supabase?.createClient);
            
            // Try to create client directly using the global Supabase from CDN (browser)
            if (typeof window !== 'undefined' && window.Supabase) {
                supabaseClient = new window.Supabase(supabaseUrl, supabaseAnonKey);
                console.log("✅ Supabase client created using window.Supabase");
            }
            // Try using window.supabase.createClient (browser)
            else if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
                supabaseClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
                console.log("✅ Supabase client created using window.supabase.createClient");
            }
            // Use existing window.supabase client (browser)
            else if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.from === 'function') {
                supabaseClient = window.supabase;
                console.log("✅ Using existing window.supabase client");
            }
            // Try to import from CDN (newer versions)
            else if (typeof window !== 'undefined' && typeof window.supabase === 'object') {
                // Try to access createClient from the supabase object
                if (window.supabase.createClient) {
                    supabaseClient = window.supabase.createClient(supabaseUrl, supabaseAnonKey);
                    console.log("✅ Supabase client created using window.supabase.createClient");
                } else {
                    console.warn("⚠️ window.supabase exists but createClient not available");
                }
            }
            // Node.js environment - try to import and create client
            else if (typeof window === 'undefined') {
                try {
                    // Dynamic import for Node.js environment
                    const { createClient } = require('@supabase/supabase-js');
                    supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
                    console.log("✅ Supabase client created for Node.js environment");
                } catch (nodeError) {
                    console.warn("⚠️ Could not create Supabase client in Node.js:", nodeError.message);
                    throw new Error('Supabase not available in this environment');
                }
            }
            // Last resort: create a mock that will be updated later (browser)
            else {
                console.warn("⚠️ Supabase not available yet, creating placeholder");
                
                // Create a mock client that throws meaningful errors
                supabaseClient = {
                    from: (table) => { 
                        throw new Error(`Supabase client not initialized. Cannot access table '${table}'. Please ensure Supabase CDN is loaded before config.js.`);
                    },
                    auth: {
                        getUser: () => { throw new Error('Supabase client not initialized. Cannot getUser(). Please ensure Supabase CDN is loaded.'); },
                        getSession: () => { throw new Error('Supabase client not initialized. Cannot getSession(). Please ensure Supabase CDN is loaded.'); },
                        onAuthStateChange: () => { throw new Error('Supabase client not initialized. Cannot onAuthStateChange(). Please ensure Supabase CDN is loaded.'); }
                    }
                };
                
                // Set up a listener to update when Supabase becomes available
                if (typeof window !== 'undefined') {
                    console.log("🔄 Setting up listener for Supabase availability...");
                    let checkCount = 0;
                    const maxChecks = 100; // 10 seconds max
                    
                    const checkInterval = setInterval(() => {
                        checkCount++;
                        console.log(`🔍 Checking for Supabase... Attempt ${checkCount}/${maxChecks}`);
                        
                        // Try to create the client again
                        const tempClient = createSupabaseClient();
                        if (tempClient && typeof tempClient.from === 'function' && tempClient.from.toString().includes('Supabase client not initialized') === false) {
                            supabaseClient = tempClient;
                            console.log("✅ Supabase client updated from placeholder");
                            clearInterval(checkInterval);
                        } else if (checkCount >= maxChecks) {
                            console.error("❌ Supabase failed to load after 10 seconds");
                            clearInterval(checkInterval);
                        }
                    }, 100);
                }
            }
        } catch (error) {
            console.error("❌ Error creating Supabase client:", error);
            supabaseClient = {
                from: () => { throw new Error('Supabase client initialization failed: ' + error.message); },
                auth: {
                    getUser: () => { throw new Error('Supabase client initialization failed: ' + error.message); },
                    getSession: () => { throw new Error('Supabase client initialization failed: ' + error.message); },
                    onAuthStateChange: () => { throw new Error('Supabase client initialization failed: ' + error.message); }
                }
            };
        }
    }
    return supabaseClient;
}

// Async initialization function
async function ensureSupabaseInitialized() {
    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = new Promise((resolve, reject) => {
        if (typeof window !== 'undefined') {
            // Wait for the supabaseReady event or check if already available
            function initializeClient() {
                try {
                    const client = createSupabaseClient();
                    if (client && typeof client.from === 'function' && 
                        client.from.toString().includes('Supabase client not initialized') === false) {
                        console.log("✅ Supabase client successfully initialized");
                        resolve(client);
                    } else {
                        reject(new Error('Supabase client initialization failed'));
                    }
                } catch (error) {
                    reject(error);
                }
            }

            // If Supabase is already available, initialize immediately
            if (window.Supabase || (window.supabase && window.supabase.createClient)) {
                initializeClient();
            } else {
                // Wait for the supabaseReady event
                window.addEventListener('supabaseReady', initializeClient);
                
                // Also set a timeout in case the event doesn't fire
                setTimeout(() => {
                    window.removeEventListener('supabaseReady', initializeClient);
                    reject(new Error('Supabase initialization timeout'));
                }, 5000);
            }
        } else {
            // Node.js environment - initialize immediately
            try {
                const client = createSupabaseClient();
                resolve(client);
            } catch (error) {
                reject(error);
            }
        }
    });

    return initializationPromise;
}

// Try to initialize immediately
createSupabaseClient();

// Also try to use global client if it exists (for dashboard.html)
if (typeof window !== 'undefined' && window.supabaseClient) {
    supabaseClient = window.supabaseClient;
    console.log("✅ Using global supabaseClient from window");
}

// Set the client globally for backward compatibility
if (typeof window !== 'undefined') {
    window.supabaseClient = supabaseClient;
}

// Export functions
export function setSupabaseClient(client) {
    supabaseClient = client;
    if (typeof window !== 'undefined') {
        window.supabaseClient = client;
    }
}

export function getSupabaseClient() {
    return supabaseClient;
}

export { supabaseClient as supabase };
export { ensureSupabaseInitialized };
export { createSupabaseClient };

// Export table constants
export const TABLES = {
  COMPANIES: 'companies',
  USERS: 'users',
  PROFILES: 'profiles',
  FACTORIES: 'factories',
  DEPARTMENTS: 'departments',
  USER_ROLES: 'user_roles',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  ROLE_PERMISSIONS: 'role_permissions',
  USER_FACTORIES: 'user_factories',
  USER_FACTORY_ACCESS: 'user_factory_access',
  SYSTEM_ROLES: 'system_roles',
  AUDIT_LOGS: 'audit_logs',
  SIZE_GROUPS: 'size_groups',
  STYLE_ORDERS: 'style_orders',
  PURCHASE_ORDERS: 'purchase_orders',
  PO_COLOR_QUANTITIES: 'po_color_quantities'
};
