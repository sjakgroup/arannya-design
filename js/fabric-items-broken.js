// Fabric Items Management Module
import { supabase } from './config.js';

class FabricItemsManager {
    constructor() {
        this.fabricItems = [];
        this.baseGroups = [];
        this.init();
    }

    async init() {
        try {
            console.log('🧵 Initializing Fabric Items Manager...');
            
            // Wait for supabase to be ready
            if (!supabase || typeof supabase.from !== 'function') {
                console.error('❌ Supabase client not available');
                return;
            }
            
            console.log('✅ Supabase client initialized for fabric items');
            
            // Check if required elements exist before proceeding
            const tableBody = document.getElementById('fabricItemsTableBody');
            if (!tableBody) {
                console.warn('⚠️ Fabric Items table body not found - page may not be visible');
                return;
            }
            
            await this.loadBaseGroups();
            await this.loadFabricItems();
            this.setupEventListeners();
            this.renderFabricItemsTable();
            // Don't render base groups here - let dashboard.html handle it when tab is clicked
            this.updateMetricsCards();
            console.log('✅ Fabric Items Manager initialized successfully');
        } catch (error) {
            console.error('❌ Error initializing Fabric Items Manager:', error);
        }
    }

    async loadBaseGroups() {
        try {
            console.log('🔄 Loading base groups from Supabase...');
            
            // Show loading state
            const tableBody = document.getElementById('baseGroupsTableBody');
            const metricsContainer = document.getElementById('fabricBaseGroupsMetrics');
            
            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="px-6 py-8 text-center text-gray-500">
                            <div class="animate-pulse">
                                <div class="h-4 bg-gray-200 rounded w-3/4 mx-auto"></div>
                                <div class="h-4 bg-gray-100 rounded w-1/2 mx-auto mt-2"></div>
                            </div>
                        </td>
                    </tr>`;
            }
            
            if (metricsContainer) {
                metricsContainer.innerHTML = `
                    <div class="col-span-4 flex items-center justify-center">
                        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
                        <span class="ml-2 text-gray-600">Loading metrics...</span>
                    </div>`;
            }
            
            // Get current company ID
            const companyId = await this.getCurrentCompanyId();
            if (!companyId) {
                throw new Error('Company ID not found. Please log in again.');
            }
            
            // Fetch base groups with required fields
            const { data: baseGroupsData, error: baseGroupsError } = await supabase
                .from('fabric_base_groups')
                .select(`
                    id,
                    name,
                    code,
                    category,
                    description,
                    fabric_type,
                    status,
                    created_at,
                    updated_at,
                    is_active
                `)
                .eq('company_id', companyId)
                .eq('is_active', true)
                .order('name', { ascending: true });

            if (baseGroupsError) {
                console.error('❌ Error loading base groups:', baseGroupsError);
                throw baseGroupsError;
            }

            // Fetch fabric items count for each group
            const { data: fabricItemsData, error: itemsError } = await supabase
                .from('fabric_items')
                .select('id, base_group, is_active')
                .eq('company_id', companyId)
                .eq('is_active', true);

            if (itemsError) {
                console.error('❌ Error loading fabric items:', itemsError);
                throw itemsError;
            }

            // Count items per base group
            const itemsCountByGroup = {};
            fabricItemsData.forEach(item => {
                if (item.base_group) {
                    itemsCountByGroup[item.base_group] = (itemsCountByGroup[item.base_group] || 0) + 1;
                }
            });

            // Enrich base groups with item counts
            this.baseGroups = (baseGroupsData || []).map(group => ({
                ...group,
                item_count: itemsCountByGroup[group.id] || 0
            }));
            
            console.log('✅ Base groups loaded:', this.baseGroups.length);
            
            // Update metrics and UI
            this.updateBaseGroupMetrics();
            this.renderFabricBaseGroupsTable();
            
        } catch (error) {
            console.error('❌ Error in loadBaseGroups:', error);
            this.showToast('Error loading base groups: ' + (error.message || 'Unknown error'), 'error');
            
            // Show error state in table
            const tableBody = document.getElementById('baseGroupsTableBody');
            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="px-6 py-8 text-center text-red-500">
                            <div class="flex flex-col items-center">
                                <i class="fas fa-exclamation-triangle text-2xl mb-2"></i>
                                <span>Failed to load base groups.</span>
                                <button onclick="fabricItemsManager.loadBaseGroups()" class="mt-2 px-4 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 text-sm">
                                    Retry
                                </button>
                            </div>
                        </td>
                    </tr>`;
            }
            
            // Reset metrics on error
            const metricsContainer = document.getElementById('fabricBaseGroupsMetrics');
            if (metricsContainer) {
                metricsContainer.innerHTML = `
                    <div class="col-span-4 text-center py-4 text-red-500">
                        <i class="fas fa-exclamation-circle mr-1"></i>
                        Failed to load metrics
                    </div>`;
            }
        }
    }

    createFallbackBaseGroups() {
        // Create base groups from existing fabric items
        const uniqueGroups = [...new Set(this.fabricItems.map(item => item.base_group).filter(Boolean))];
        
        this.baseGroups = uniqueGroups.map(groupCode => ({
            code: groupCode,
            name: this.extractGroupNameFromCode(groupCode),
            fabric_type: 'unknown'
        }));
        
        // Create code to name mapping
        this.baseGroupNames = {};
        this.baseGroups.forEach(group => {
            this.baseGroupNames[group.code] = group.name;
        });
        
        console.log('✅ Fallback base groups created:', this.baseGroups.length);
        this.updateBaseGroupsDropdown();
    }

    extractGroupNameFromCode(code) {
        // Map base group codes to names based on your actual database data
        const groupMap = {
            // Knitted fabrics
            'FB-K-001': '1x1 Rib',
            'FB-K-002': '2x2 Rib',
            'FB-K-003': 'Jersey',
            'FB-K-004': 'Interlock',
            'FB-K-005': 'French Terry',
            'FB-K-006': 'Fleece',
            'FB-K-007': 'Lycra Rib',
            'FB-K-008': 'Lycra Single Jersey',
            'FB-K-009': 'Thermal',
            
            // Woven fabrics
            'FB-W-001': 'Corduroy',
            'FB-W-002': 'Velvet',
            'FB-W-003': 'Denim',
            
            // Legacy codes (from your frontend example)
            'CORD-WVN-001': 'Corduroy',
            'RIB-KNT-002': '1x1 Rib',
            'JER-KNT-003': 'Jersey'
        };
        
        return groupMap[code] || code || 'Other';
    }

    async loadFabricItems() {
        try {
            console.log('🔄 Loading fabric items from Supabase...');
            
            // First test a simple query to see if the table exists
            console.log('🔍 Testing simple query...');
            const { data: testData, error: testError } = await supabase
                .from('fabric_items')
                .select('id, code, name')
                .limit(1);
                
            if (testError) {
                console.error('❌ Simple query failed:', testError);
                console.error('❌ Test error details:', JSON.stringify(testError, null, 2));
                this.showToast('Table test failed: ' + testError.message, 'error');
                return;
            }
            
            console.log('✅ Simple query successful, loading full data...');
            
            // Get company ID for filtering
            const companyId = await this.getCurrentCompanyId();
            if (!companyId) {
                throw new Error('Company ID not found. Please log in again.');
            }
            
            // Load fabric items with base group information
            const { data, error } = await supabase
                .from('fabric_items')
                .select(`
                    id, code, fabric, base_group, composition, gsm, width, width_unit, supplier, price, stage, status, is_active, company_id, created_at, updated_at, created_by,
                    fabric_base_groups!base_group_id(
                        id,
                        code,
                        name,
                        fabric_type,
                        description,
                        is_active
                    )
                `)
                .eq('is_active', true)
                .eq('company_id', companyId)
                .order('fabric')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('❌ Error loading fabric items:', error);
                console.error('❌ Full error details:', JSON.stringify(error, null, 2));
                
                if (error.code === 'PGRST116') {
                    console.log('⚠️ fabric_items table does not exist. Please run the SQL script: setup_two_table_simple.sql');
                    this.showToast('Fabric items table not found. Please run setup_two_table_simple.sql', 'warning');
                } else if (error.code === '42501') {
                    console.log('⚠️ Permission denied. Check RLS policies for fabric_items table.');
                    this.showToast('Permission denied accessing fabric items. Check database permissions.', 'error');
                } else if (error.message && error.message.includes('column')) {
                    console.log('⚠️ Column error. Check table structure.');
                    this.showToast('Column error: ' + error.message, 'error');
                } else {
                    console.log('⚠️ Other error loading fabric items:', error.message);
                    this.showToast('Error loading fabric items: ' + error.message, 'error');
                }
                this.fabricItems = [];
                return;
            }

            this.fabricItems = data || [];
            console.log('✅ Fabric items loaded:', this.fabricItems.length);
            
            // Log first few items for debugging
            if (this.fabricItems.length > 0) {
                console.log('📋 Sample fabric items:', this.fabricItems.slice(0, 3));
                console.log('📋 First item structure:', JSON.stringify(this.fabricItems[0], null, 2));
            }
            
            // Load base groups separately
            await this.loadBaseGroups();
            
        } catch (error) {
            console.error('❌ Error loading fabric items:', error);
            console.error('❌ Full error details:', JSON.stringify(error, null, 2));
            this.fabricItems = [];
            this.showToast('Error loading fabric items: ' + error.message, 'error');
        }
    }

    updateBaseGroupsFromData() {
        // Extract unique base groups from loaded fabric items
        const uniqueGroups = [...new Set(this.fabricItems.map(item => item.base_group).filter(Boolean))];
        this.baseGroups = uniqueGroups.sort(); // Sort alphabetically
        
        // Update dropdown
        this.updateBaseGroupsDropdown();
    }

    async loadBaseGroups() {
        try {
            console.log('🔄 Loading base groups from Supabase...');
            
            // Get current user and company ID (same logic as dashboard.html)
            const { data: { user }, error: userError } = await supabase.auth.getUser();
            if (userError || !user) {
                console.error('❌ No authenticated user found');
                this.createFallbackBaseGroups();
                return;
            }

            // Get user's company from user profile data
            let companyId = null;
            
            // First try to get from user profile data that was already loaded (this should work)
            if (window.currentUserProfile && window.currentUserProfile.company_id) {
                companyId = window.currentUserProfile.company_id;
                console.log('🏢 Found company ID from current user profile:', companyId);
            }
            
            // If not found, try to get from user app metadata
            if (!companyId && user.app_metadata && user.app_metadata.company_id) {
                companyId = user.app_metadata.company_id;
                console.log('🏢 Found company ID from user app metadata:', companyId);
            }
            
            // If still not found, try the users table as fallback (this is failing)
            if (!companyId) {
                console.log('🔍 Trying to fetch company ID from users table...');
                const { data: userData, error: userDataError } = await supabase
                    .from('users')
                    .select('company_id')
                    .eq('id', user.id)
                    .single();

                if (userDataError || !userData) {
                    console.error('❌ Error fetching user company:', userDataError);
                    console.log('📝 Available user data:', user);
                    console.log('📝 Available profile data:', window.currentUserProfile);
                    this.createFallbackBaseGroups();
                    return;
            const { data, error } = await supabase
                .from('fabric_base_groups')
                .select('*')
                .eq('company_id', companyId)
                .eq('is_active', true)
                .order('sort_order', { ascending: true })
                .order('name', { ascending: true });

            if (error) {
                console.error('❌ Error loading base groups:', error);
                throw error;
            }

            this.baseGroups = data || [];
            
            // Update metrics
            this.updateBaseGroupMetrics();
            
            // Render the table
            this.renderFabricBaseGroupsTable();
            
            console.log('✅ Base groups loaded:', this.baseGroups.length);
            
        } catch (error) {
            console.error('❌ Error loading base groups:', error);
            
            // Show error state in the table
            const tableBody = document.getElementById('baseGroupsTableBody');
            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="text-center py-8 text-red-500">
                            <div class="flex flex-col items-center">
                                <i class="fas fa-exclamation-triangle text-2xl mb-2"></i>
                                <span>Failed to load base groups.</span>
                                <button onclick="fabricItemsManager.loadBaseGroups()" class="mt-2 px-4 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 text-sm">
                                    Retry
                                </button>
                            </div>
                        </td>
                    </tr>`;
            }
            
            // Fallback to empty array if there's an error
            this.baseGroups = [];
        }
    }

    getBaseGroupName(item) {
        // First try to get from the joined fabric_base_groups data
        if (item.fabric_base_groups && item.fabric_base_groups.name) {
            return item.fabric_base_groups.name;
        }
        
        // Fallback to base_group field
        if (item.base_group) {
            return this.extractGroupNameFromCode(item.base_group);
        }
        
        return 'Unknown Group';
    }

    setupEventListeners() {
        // Fabric Items search functionality
        const fabricSearchInput = document.querySelector('#fabric-items-content input[placeholder="Search fabric items..."]');
        if (fabricSearchInput) {
            fabricSearchInput.addEventListener('input', (e) => this.handleFabricSearch(e.target.value));
        }

        // Fabric Items filter dropdowns
        const fabricBaseGroupDropdown = document.querySelector('#fabric-items-content select');
        if (fabricBaseGroupDropdown) {
            fabricBaseGroupDropdown.addEventListener('change', (e) => this.handleFabricFilter('base_group', e.target.value));
        }

        const fabricStageDropdown = document.querySelectorAll('#fabric-items-content select')[1];
        if (fabricStageDropdown) {
            fabricStageDropdown.addEventListener('change', (e) => this.handleFabricFilter('stage', e.target.value));
        }

        // Base Groups search functionality
        const baseGroupsSearchInput = document.querySelector('#fabric-base-groups-content input[placeholder="Search base groups..."]');
        if (baseGroupsSearchInput) {
            baseGroupsSearchInput.addEventListener('input', (e) => this.handleBaseGroupsSearch(e.target.value));
        }

        // Base Groups filter dropdowns
        const baseGroupsTypeDropdown = document.querySelector('#fabric-base-groups-content select');
        if (baseGroupsTypeDropdown) {
            baseGroupsTypeDropdown.addEventListener('change', (e) => this.handleBaseGroupsFilter('fabric_type', e.target.value));
        }

        const baseGroupsStatusDropdown = document.querySelectorAll('#fabric-base-groups-content select')[1];
        if (baseGroupsStatusDropdown) {
            baseGroupsStatusDropdown.addEventListener('change', (e) => this.handleBaseGroupsFilter('status', e.target.value));
        }
    }

    // Fabric Items search and filter functions
    handleFabricSearch(query) {
        const filtered = this.fabricItems.filter(item => 
            item.name.toLowerCase().includes(query.toLowerCase()) ||
            item.code.toLowerCase().includes(query.toLowerCase()) ||
            item.composition?.toLowerCase().includes(query.toLowerCase())
        );
        this.renderFabricItemsTable(filtered);
    }

    handleFabricFilter(filterType, value) {
        let filtered = [...this.fabricItems];
        
        if (filterType === 'base_group' && value !== 'All Base Groups') {
            filtered = filtered.filter(item => item.base_group === value);
        }
        
        if (filterType === 'stage' && value !== 'All Stages') {
            filtered = filtered.filter(item => item.stage === value);
        }
        
        this.renderFabricItemsTable(filtered);
    }

    // Base Groups search and filter functions
    handleBaseGroupsSearch(query) {
        const filtered = this.baseGroups.filter(group => 
            group.name.toLowerCase().includes(query.toLowerCase()) ||
            group.code.toLowerCase().includes(query.toLowerCase()) ||
            group.category?.toLowerCase().includes(query.toLowerCase())
        );
        this.renderFabricBaseGroupsTable(filtered);
    }

    handleBaseGroupsFilter(filterType, value) {
        let filtered = [...this.baseGroups];
        
        if (filterType === 'fabric_type' && value !== 'All Types') {
            filtered = filtered.filter(group => group.fabric_type === value);
        }
        
        if (filterType === 'status' && value !== 'All Status') {
            filtered = filtered.filter(group => group.status === value);
        }
        
        this.renderFabricBaseGroupsTable(filtered);
    }

    renderFabricItemsTable(items = this.fabricItems) {
        const tableBody = document.getElementById('fabricItemsTableBody');
        if (!tableBody) return;

        console.log(' Rendering Fabric Items Table with', items.length, 'items');

        if (items.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align: center; padding: 40px; color: #6b7280;">
                        <div style="margin-bottom: 16px;">
                            <i class="fas fa-layer-group" style="font-size: 48px; opacity: 0.3;"></i>
                        </div>
                        <div style="font-size: 16px; font-weight: 500;">No fabric items found</div>
                        <div style="font-size: 14px; margin-top: 8px;">Add your first fabric item to get started</div>
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = items.map(item => `
            <tr class="fabric-table-row">
                <td class="fabric-cell-fabric">
                    <div class="fabric-name">${this.escapeHtml(item.name)}</div>
                </td>
                <td class="fabric-cell-base-group">
                    <div class="base-group" data-base-group-id="${item.fabric_base_groups?.id || ''}">
                        <div class="font-medium text-gray-900">${this.escapeHtml(item.fabric_base_groups?.name || 'Unassigned')}</div>
                        ${item.fabric_base_groups?.code ? `<div class="text-xs text-gray-500">${this.escapeHtml(item.fabric_base_groups.code)}</div>` : ''}
                        ${item.fabric_base_groups?.fabric_type ? `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 mt-1">
                            ${this.escapeHtml(item.fabric_base_groups.fabric_type)}
                        </span>` : ''}
                    </div>
                </td>
                <td class="fabric-cell-composition">
                    <div class="composition">${this.escapeHtml(item.composition || 'N/A')}</div>
                </td>
                <td class="fabric-cell-gsm">
                    <div class="gsm">${item.gsm || 'N/A'}</div>
                </td>
                <td class="fabric-cell-stage">
                    <span class="stage-badge stage-${item.stage}">${this.capitalizeFirst(item.stage || 'N/A')}</span>
                </td>
                <td class="fabric-cell-status">
                    <span class="status-badge status-${item.status}">${this.capitalizeFirst(item.status || 'N/A')}</span>
                </td>
                <td class="fabric-cell-code">
                    <div class="fabric-code">${this.escapeHtml(item.code)}</div>
                </td>
                <td class="fabric-cell-actions">
                    <div class="action-buttons">
                        <button class="btn-action btn-edit" title="Edit" onclick="fabricItemsManager.editFabricItem('${item.id}')">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn-action btn-delete" title="Delete" onclick="fabricItemsManager.deleteFabricItem('${item.id}')">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
        
        console.log(' Fabric Items table rendered with', items.length, 'items');
    }

    updateMetricsCards() {
        // Calculate metrics for Fabric Items
        const totalItems = this.fabricItems.length;
        const activeItems = this.fabricItems.filter(item => item.status === 'active').length;
        const greigeItems = this.fabricItems.filter(item => item.stage === 'greige').length;
        const finishedItems = this.fabricItems.filter(item => item.stage === 'finished').length;
        const unassignedItems = this.fabricItems.filter(item => !item.base_group_id && !item.base_group).length;

        // Update Fabric Items metrics
        const fabricItemsMetrics = document.getElementById('fabricItemsMetrics');
        if (fabricItemsMetrics) {
            fabricItemsMetrics.innerHTML = `
                <div class="metric-card">
                    <div class="metric-value">${totalItems}</div>
                    <div class="metric-label">Total Items</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${activeItems}</div>
                    <div class="metric-label">Active</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${greigeItems}</div>
                    <div class="metric-label">Greige</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${finishedItems}</div>
                    <div class="metric-label">Finished</div>
                </div>
            `;
        }

        // Update Fabric Base Groups metrics
        const fabricBaseGroupsMetrics = document.getElementById('fabricBaseGroupsMetrics');
        const totalGroups = this.baseGroups.length;
        let activeGroups = this.baseGroups.filter(group => group.status === 'active').length;
        let wovenGroups = this.baseGroups.filter(group => group.fabric_type === 'woven').length;
        let knittedGroups = this.baseGroups.filter(group => group.fabric_type === 'knitted').length;
        
        if (fabricBaseGroupsMetrics) {
            fabricBaseGroupsMetrics.innerHTML = `
                <div class="metric-card">
                    <div class="metric-value">${totalGroups}</div>
                    <div class="metric-label">Total Groups</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${activeGroups}</div>
                    <div class="metric-label">Active</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${wovenGroups}</div>
                    <div class="metric-label">Woven</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value">${knittedGroups}</div>
                    <div class="metric-label">Knitted</div>
                </div>
            `;
        }

        console.log('📊 Fabric metrics updated:', {
            totalItems: this.fabricItems.length,
            activeItems: activeItems,
            greigeItems: greigeItems,
            finishedItems: finishedItems,
            totalGroups: this.baseGroups.length,
            activeGroups: activeGroups,
            wovenGroups: wovenGroups,
            knittedGroups: knittedGroups
        });
    }

    updateBaseGroupsMetrics() {
        const uniqueGroups = [...new Set(this.fabricItems.map(item => item.base_group).filter(Boolean))];
        const activeGroups = uniqueGroups.length;
        const wovenItems = this.fabricItems.filter(item => item.fabric_type === 'woven').length;
        const knittedItems = this.fabricItems.filter(item => item.fabric_type === 'knitted').length;

        // Update base groups metrics cards
        this.updateMetricCardValue('Total Groups', uniqueGroups.length, 'fabric-base-groups-content');
        this.updateMetricCardValue('Active', activeGroups, 'fabric-base-groups-content');
        this.updateMetricCardValue('Woven', wovenItems, 'fabric-base-groups-content');
        this.updateMetricCardValue('Knitted', knittedItems, 'fabric-base-groups-content');
    }

    updateMetricCardValue(label, value, contentId = 'fabric-items-content') {
        // Find all metric cards in specific content area and update by label text
        const content = document.getElementById(contentId);
        if (!content) return;
        
        const cards = content.querySelectorAll('.card-body');
        cards.forEach(card => {
            const labelElement = card.querySelector('h3');
            if (labelElement && labelElement.textContent.includes(label)) {
                const valueElement = card.querySelector('p[style*="font-size: 32px"]');
                if (valueElement) {
                    valueElement.textContent = value;
                }
            }
        });
    }

    /**
     * Updates the metrics cards with current base group statistics
     */
    updateBaseGroupMetrics() {
        if (!this.baseGroups || this.baseGroups.length === 0) return;
        
        const totalGroups = this.baseGroups.length;
        const activeGroups = this.baseGroups.filter(g => g.status === 'active').length;
        const wovenGroups = this.baseGroups.filter(g => g.fabric_type === 'woven').length;
        const knittedGroups = this.baseGroups.filter(g => g.fabric_type === 'knitted').length;
        
        // Update the metrics cards
        this.updateMetricCard('Total Groups', totalGroups);
        this.updateMetricCard('Active', activeGroups);
        this.updateMetricCard('Woven', wovenGroups);
        this.updateMetricCard('Knitted', knittedGroups);
    }
    
    /**
     * Updates a specific metric card with the given value
     * @param {string} label - The label of the card to update
     * @param {number} value - The value to display
     */
    updateMetricCard(label, value) {
        const cards = document.querySelectorAll('.metric-card');
        cards.forEach(card => {
            const cardLabel = card.querySelector('.metric-label');
            if (cardLabel && cardLabel.textContent.includes(label)) {
                const valueElement = card.querySelector('.metric-value');
                if (valueElement) {
                    valueElement.textContent = value;
                }
            }
        });
    }

    /**
     * Renders the fabric base groups table with the provided groups
     * @param {Array} groups - Optional array of groups to render (defaults to this.baseGroups)
     */
    renderFabricBaseGroupsTable(groups = this.baseGroups) {
        const tableBody = document.getElementById('baseGroupsTableBody');
        if (!tableBody) {
            console.warn('Base groups table body not found');
            return;
        }

        console.log('📊 Rendering Base Groups Table with', groups.length, 'groups');

        if (groups.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center py-8">
                        <div class="text-gray-500">
                            <i class="fas fa-inbox text-4xl mb-2 block"></i>
                            No base groups found
                            <p class="text-sm mt-2">Click 'Add Base Group' to create a new one</p>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        // Sort groups by name
        const sortedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name));

        tableBody.innerHTML = sortedGroups.map(group => {
            // Count fabric items in this group
            const itemCount = this.fabricItems.filter(item => 
                item.base_group_id === group.id || item.base_group === group.code
            ).length;

            // Format status
            const status = group.status === 'active' ? 'Active' : 'Inactive';
            const statusClass = group.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800';

            return `
            <tr class="hover:bg-gray-50 border-b border-gray-200 transition-colors duration-150">
                <!-- Name -->
                <td class="px-6 py-4 whitespace-nowrap">
                    <div class="text-sm font-medium text-gray-900">
                        ${this.escapeHtml(group.name || 'Unnamed Group')}
                    </div>
                </td>
                
                <!-- Category -->
                <td class="px-6 py-4 whitespace-nowrap">
                    <div class="text-sm text-gray-700">
                        ${group.category || 'Uncategorized'}
                    </div>
                </td>
                
                <!-- Description -->
                <td class="px-6 py-4">
                    <div class="text-sm text-gray-500 max-w-xs truncate" title="${this.escapeHtml(group.description || '')}">
                        ${group.description ? this.escapeHtml(group.description) : 'No description'}
                    </div>
                </td>
                
                <!-- Fabric Items Count -->
                <td class="px-6 py-4 whitespace-nowrap">
                    <div class="text-sm text-gray-700">
                        ${itemCount} item${itemCount !== 1 ? 's' : ''}
                    </div>
                </td>
                
                <!-- Status -->
                <td class="px-6 py-4 whitespace-nowrap">
                    <span class="px-2.5 py-1 text-xs font-medium rounded-full 
                        ${group.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                        ${group.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                </td>
                
                <!-- Actions -->
                <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div class="flex space-x-2 justify-end">
                        <button onclick="fabricItemsManager.viewGroupItems('${group.id || group.code}')" 
                                class="text-indigo-600 hover:text-indigo-900"
                                title="View Items">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button onclick="fabricItemsManager.editBaseGroup('${group.id || group.code}')" 
                                class="text-blue-600 hover:text-blue-900"
                                title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
        
        console.log('✅ Base Groups table rendered with', groups.length, 'groups');
    }
    }

    viewGroupItems(groupName) {
        // Filter items by base group and show in Fabric Items tab
        const groupItems = this.fabricItems.filter(item => item.base_group === groupName);
        this.renderFabricItemsTable(groupItems);
        
        // Switch to Fabric Items tab
        showMainFabricTab('fabric-items');
        
        this.showToast(`Showing ${groupItems.length} items from ${groupName}`, 'info');
    }

    editBaseGroup(groupName) {
        // For now, just show info - can be expanded later
        this.showToast(`Edit functionality for ${groupName} coming soon`, 'info');
    }

    async saveFabricItem() {
        try {
            const formData = this.getFormData();
            
            if (!this.validateFormData(formData)) {
                return;
            }

            // Check if editing or adding
            const fabricId = document.getElementById('fabricItemId')?.value;
            
            if (fabricId) {
                // Update existing fabric item
                const { data, error } = await supabase
                    .from('fabric_items')
                    .update({
                        ...formData,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', fabricId)
                    .select();

                if (error) {
                    console.error('❌ Error updating fabric item:', error);
                    throw error;
                }

                this.showToast('Fabric item updated successfully!', 'success');
                console.log('✅ Fabric item updated:', data[0]);
                
            } else {
                // Add new fabric item
                const insertData = {
                    ...formData,
                    created_by: window.userProfile?.user_id || auth.currentUser?.id,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                };

                const { data, error } = await supabase
                    .from('fabric_items')
                    .insert(insertData)
                    .select();

                if (error) {
                    console.error('❌ Error adding fabric item:', error);
                    throw error;
                }

                this.showToast('Fabric item added successfully!', 'success');
                console.log('✅ Fabric item added:', data[0]);
            }

            // Close modal and reload data
            this.closeFabricItemModal();
            await this.loadFabricItems();
            this.renderFabricItemsTable();
            this.renderFabricBaseGroupsTable();
            this.updateMetricsCards();

        } catch (error) {
            console.error('❌ Error saving fabric item:', error);
            this.showToast('Error saving fabric item', 'error');
        }
    }

    async editFabricItem(id) {
        try {
            const fabricItem = this.fabricItems.find(item => item.id === id);
            if (!fabricItem) {
                console.error('❌ Fabric item not found:', id);
                return;
            }

            console.log('🔧 Editing fabric item:', fabricItem);

            // Populate form fields
            document.getElementById('fabricCode').value = fabricItem.code || '';
            document.getElementById('fabricName').value = fabricItem.name || '';
            document.getElementById('fabricType').value = fabricItem.fabric_type || '';
            document.getElementById('composition').value = fabricItem.composition || '';
            document.getElementById('gsm').value = fabricItem.gsm || '';
            document.getElementById('width').value = fabricItem.width || '';
            document.getElementById('unit').value = fabricItem.width_unit || 'inches';
            document.getElementById('supplier').value = fabricItem.supplier || '';
            document.getElementById('price').value = fabricItem.price || '';
            document.getElementById('status').value = fabricItem.status || 'active';
            document.getElementById('description').value = fabricItem.description || '';

            // Store fabric item ID for update
            const fabricIdField = document.getElementById('fabricItemId');
            if (fabricIdField) {
                fabricIdField.value = fabricItem.id;
            } else {
                // Create hidden field if it doesn't exist
                const hiddenField = document.createElement('input');
                hiddenField.type = 'hidden';
                hiddenField.id = 'fabricItemId';
                hiddenField.value = fabricItem.id;
                document.getElementById('fabricItemForm').appendChild(hiddenField);
            }

            // Change modal title to "Edit Fabric Item"
            const modalTitle = document.querySelector('#fabricItemModal h2');
            if (modalTitle) {
                modalTitle.textContent = 'Edit Fabric Item';
            }

            // Open modal
            this.openFabricItemModal();

        } catch (error) {
            console.error('❌ Error editing fabric item:', error);
            this.showToast('Error editing fabric item', 'error');
        }
    }

    async deleteFabricItem(id) {
        if (!confirm('Are you sure you want to delete this fabric item?')) {
            return;
        }

        try {
            const { error } = await supabase
                .from('fabric_items')
                .delete()
                .eq('id', id);

            if (error) {
                console.error('❌ Error deleting fabric item:', error);
                throw error;
            }

            // Remove from local array and re-render
            this.fabricItems = this.fabricItems.filter(item => item.id !== id);
            this.renderFabricItemsTable();
            this.renderFabricBaseGroupsTable();
            this.updateMetricsCards();

            this.showToast('Fabric item deleted successfully!', 'success');
            console.log('✅ Fabric item deleted:', id);

        } catch (error) {
            console.error('❌ Error deleting fabric item:', error);
            this.showToast('Error deleting fabric item', 'error');
        }
    }

    getFormData() {
        return {
            code: document.getElementById('fabricCode').value.trim(),
            name: document.getElementById('fabricName').value.trim(),
            fabric_type: document.getElementById('fabricType').value,
            composition: document.getElementById('composition').value.trim(),
            gsm: parseFloat(document.getElementById('gsm').value) || null,
            width: parseFloat(document.getElementById('width').value) || null,
            width_unit: document.getElementById('unit').value,
            supplier: document.getElementById('supplier').value.trim(),
            price: parseFloat(document.getElementById('price').value) || null,
            status: document.getElementById('status').value,
            description: document.getElementById('description').value.trim(),
            base_group: this.extractBaseGroup(document.getElementById('fabricName').value.trim()),
            stage: this.determineStage(document.getElementById('fabricName').value.trim())
        };
    }

    validateFormData(data) {
        if (!data.code) {
            this.showToast('Fabric code is required', 'error');
            return false;
        }
        if (!data.name) {
            this.showToast('Fabric name is required', 'error');
            return false;
        }
        if (!data.fabric_type) {
            this.showToast('Fabric type is required', 'error');
            return false;
        }
        return true;
    }

    extractBaseGroup(fabricName) {
        // Extract base group from fabric name (e.g., "14w Cord" -> "Corduroy")
        const patterns = [
            /cord/i,
            /rib/i,
            /jersey/i,
            /interlock/i,
            /french.*terry/i,
            /fleece/i,
            /velvet/i,
            /denim/i,
            /linen/i,
            /silk/i,
            /wool/i
        ];

        for (const pattern of patterns) {
            if (pattern.test(fabricName)) {
                const match = fabricName.match(pattern);
                if (match) {
                    const group = match[0].toLowerCase();
                    // Map to proper group names
                    const groupMap = {
                        'cord': 'Corduroy',
                        'rib': '1x1 Rib',
                        'jersey': 'Jersey',
                        'interlock': 'Interlock',
                        'french terry': 'French Terry',
                        'fleece': 'Fleece',
                        'velvet': 'Velvet',
                        'denim': 'Denim',
                        'linen': 'Linen',
                        'silk': 'Silk',
                        'wool': 'Wool'
                    };
                    return groupMap[group] || this.capitalizeFirst(group);
                }
            }
        }

        return 'Other';
    }

    determineStage(fabricName) {
        // Determine stage from fabric name
        if (fabricName.toLowerCase().includes('greige')) {
            return 'greige';
        } else if (fabricName.toLowerCase().includes('semi')) {
            return 'semi-finished';
        } else {
            return 'finished';
        }
    }

    openFabricItemModal() {
        const modal = document.getElementById('fabricItemModal');
        const overlay = document.getElementById('fabricItemOverlay');
        
        if (modal) modal.style.display = 'block';
        if (overlay) overlay.style.display = 'block';
    }

    closeFabricItemModal() {
        const modal = document.getElementById('fabricItemModal');
        const overlay = document.getElementById('fabricItemOverlay');
        
        if (modal) modal.style.display = 'none';
        if (overlay) overlay.style.display = 'none';
        
        // Reset form
        document.getElementById('fabricItemForm').reset();
        
        // Remove hidden ID field
        const fabricIdField = document.getElementById('fabricItemId');
        if (fabricIdField) {
            fabricIdField.remove();
        }
        
        // Reset modal title
        const modalTitle = document.querySelector('#fabricItemModal h2');
        if (modalTitle) {
            modalTitle.textContent = 'Add New Fabric Item';
        }
    }

    showToast(message, type = 'info') {
        // Create toast notification
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 20px;
            background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            z-index: 10000;
            font-size: 14px;
            font-weight: 500;
            animation: slideIn 0.3s ease;
        `;
        toast.textContent = message;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    capitalizeFirst(str) {
        return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    }
}

// Global functions for inline event handlers
window.fabricItemsManager = null;
window.openFabricItemModal = () => {
    if (window.fabricItemsManager) {
        window.fabricItemsManager.openFabricItemModal();
    }
};

window.closeFabricItemModal = () => {
    if (window.fabricItemsManager) {
        window.fabricItemsManager.closeFabricItemModal();
    }
};

window.saveFabricItem = () => {
    if (window.fabricItemsManager) {
        window.fabricItemsManager.saveFabricItem();
    }
};

window.viewGroupItems = (groupName) => {
    if (window.fabricItemsManager) {
        window.fabricItemsManager.viewGroupItems(groupName);
    }
};

window.editBaseGroup = (groupName) => {
    if (window.fabricItemsManager) {
        window.fabricItemsManager.editBaseGroup(groupName);
    }
};

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('fabric-items-page') || document.getElementById('items-page')) {
        window.fabricItemsManager = new FabricItemsManager();
    }
});

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);
