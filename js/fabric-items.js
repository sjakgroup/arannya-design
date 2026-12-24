// Fabric Items Management Module
import { supabase } from './config.js';

class FabricItemsManager {
    constructor() {
        this.fabricItems = [];
        this.baseGroups = [];
        this.init();
    }

    async init() {
        console.log('🚀 Fabric Items Manager initializing...');
        try {
            await this.loadBaseGroups();
            await this.loadFabricItems();
            this.setupEventListeners();
            this.updateMetrics();
            console.log('✅ Fabric Items Manager initialized successfully');
        } catch (error) {
            console.error('❌ Error initializing Fabric Items Manager:', error);
            window.showAppNotification?.(`Fabric items could not be loaded: ${error.message}`, 'error');
        }
    }

    async getCurrentCompanyId() {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user?.email) throw new Error('User is not authenticated.');

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('email', user.email)
            .maybeSingle();
        if (profileError) throw profileError;
        if (!profile?.company_id) {
            throw new Error('Your profile is not associated with a company.');
        }

        return profile.company_id;
    }

    async loadBaseGroups() {
        try {
            console.log('📥 Loading base groups...');
            
            // Get company ID for filtering
            const companyId = await this.getCurrentCompanyId();
            if (!companyId) {
                throw new Error('Company ID not found. Please log in again.');
            }
            
            const { data: baseGroupsData, baseGroupsError } = await supabase
                .from('fabric_base_groups')
                .select('*')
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

    async loadFabricItems() {
        try {
            console.log('📥 Loading fabric items...');
            
            // Get company ID for filtering
            const companyId = await this.getCurrentCompanyId();
            if (!companyId) {
                throw new Error('Company ID not found. Please log in again.');
            }
            
            // Load fabric items with base group information
            const { data, error } = await supabase
                .from('fabric_items')
                .select(`
                    id, code, fabric, base_group, composition, gsm, width, width_unit, supplier, price, stage, status, is_active, company_id, created_at, updated_at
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
                    this.showToast('Permission denied accessing fabric items', 'error');
                }
                throw error;
            }

            this.fabricItems = data || [];
            console.log('✅ Fabric items loaded:', this.fabricItems.length);
            
            // Update UI
            this.renderFabricItemsTable();
            this.populateBaseGroupDropdown();
            this.updateMetrics();
            
        } catch (error) {
            console.error('❌ Error loading fabric items:', error);
            this.showToast('Failed to load fabric items', 'error');
        }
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
    }

    handleFabricSearch(searchTerm) {
        const filteredItems = this.fabricItems.filter(item => 
            item.fabric?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.composition?.toLowerCase().includes(searchTerm.toLowerCase())
        );
        this.renderFabricItemsTable(filteredItems);
    }

    handleFabricFilter(filterType, value) {
        let filteredItems = this.fabricItems;
        
        if (filterType === 'base_group' && value !== 'all') {
            filteredItems = filteredItems.filter(item => item.base_group === value);
        }
        
        if (filterType === 'stage' && value !== 'all') {
            filteredItems = filteredItems.filter(item => item.stage === value);
        }
        
        this.renderFabricItemsTable(filteredItems);
    }

    handleBaseGroupsSearch(searchTerm) {
        const filteredGroups = this.baseGroups.filter(group => 
            group.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            group.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            group.fabric_type?.toLowerCase().includes(searchTerm.toLowerCase())
        );
        this.renderFabricBaseGroupsTable(filteredGroups);
    }

    renderFabricItemsTable(items = this.fabricItems) {
        const tableBody = document.getElementById('fabricItemsTableBody');
        if (!tableBody) return;

        if (items.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center py-8 text-gray-500">
                        <div class="flex flex-col items-center">
                            <i class="fas fa-box-open text-4xl mb-4 text-gray-300"></i>
                            <span class="text-lg font-medium">No fabric items found</span>
                            <span class="text-sm mt-1">Add your first fabric item to get started</span>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        tableBody.innerHTML = items.map(item => `
            <tr class="hover:bg-gray-50 border-b border-gray-100">
                <td class="px-4 py-3">
                    <div class="font-medium text-gray-900">${item.code || 'N/A'}</div>
                </td>
                <td class="px-4 py-3">
                    <div class="font-medium text-gray-900">${item.fabric || 'N/A'}</div>
                    <div class="text-sm text-gray-500">${item.composition || 'N/A'}</div>
                </td>
                <td class="px-4 py-3">
                    <span class="px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                        ${this.getBaseGroupName(item)}
                    </span>
                </td>
                <td class="px-4 py-3 text-gray-900">${item.gsm || 'N/A'}</td>
                <td class="px-4 py-3">
                    <span class="px-2 py-1 text-xs font-medium rounded-full ${this.getStageColor(item.stage)}">
                        ${item.stage || 'N/A'}
                    </span>
                </td>
                <td class="px-4 py-3">
                    <span class="px-2 py-1 text-xs font-medium rounded-full ${item.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                        ${item.is_active ? 'Active' : 'Inactive'}
                    </span>
                </td>
                <td class="px-4 py-3 text-gray-500 text-sm">
                    ${new Date(item.created_at).toLocaleDateString()}
                </td>
                <td class="px-4 py-3">
                    <div class="flex space-x-2">
                        <button onclick="fabricItemsManager.editFabricItem('${item.id}')" 
                                class="text-blue-600 hover:text-blue-800 font-medium text-sm">
                            Edit
                        </button>
                        <button onclick="fabricItemsManager.deleteFabricItem('${item.id}')" 
                                class="text-red-600 hover:text-red-800 font-medium text-sm">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    renderFabricBaseGroupsTable(groups = this.baseGroups) {
        const tableBody = document.getElementById('baseGroupsTableBody');
        if (!tableBody) return;

        if (groups.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center py-8 text-gray-500">
                        <div class="flex flex-col items-center">
                            <i class="fas fa-layer-group text-4xl mb-4 text-gray-300"></i>
                            <span class="text-lg font-medium">No base groups found</span>
                            <span class="text-sm mt-1">Create your first base group to organize fabrics</span>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        tableBody.innerHTML = groups.map(group => `
            <tr class="hover:bg-gray-50 border-b border-gray-100">
                <td class="px-4 py-3">
                    <div class="font-medium text-gray-900">${group.code}</div>
                </td>
                <td class="px-4 py-3">
                    <div class="font-medium text-gray-900">${group.name}</div>
                    <div class="text-sm text-gray-500">${group.description || 'No description'}</div>
                </td>
                <td class="px-4 py-3">
                    <span class="px-2 py-1 text-xs font-medium rounded-full bg-purple-100 text-purple-800">
                        ${group.fabric_type || 'N/A'}
                    </span>
                </td>
                <td class="px-4 py-3 text-center">
                    <span class="inline-flex items-center px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                        ${group.item_count || 0} items
                    </span>
                </td>
                <td class="px-4 py-3">
                    <span class="px-2 py-1 text-xs font-medium rounded-full ${group.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}">
                        ${group.is_active ? 'Active' : 'Inactive'}
                    </span>
                </td>
                <td class="px-4 py-3">
                    <div class="flex space-x-2">
                        <button onclick="fabricItemsManager.editBaseGroup('${group.id}')" 
                                class="text-blue-600 hover:text-blue-800 font-medium text-sm">
                            Edit
                        </button>
                        <button onclick="fabricItemsManager.deleteBaseGroup('${group.id}')" 
                                class="text-red-600 hover:text-red-800 font-medium text-sm">
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    getStageColor(stage) {
        const colors = {
            'greige': 'bg-yellow-100 text-yellow-800',
            'finished': 'bg-green-100 text-green-800',
            'semi-finished': 'bg-blue-100 text-blue-800'
        };
        return colors[stage] || 'bg-gray-100 text-gray-800';
    }

    extractGroupNameFromCode(baseGroup) {
        // Extract readable name from base group code
        const nameMap = {
            'Corduroy': 'Corduroy',
            '1x1 Rib': '1x1 Rib',
            'Jersey': 'Jersey',
            'Interlock': 'Interlock',
            'French Terry': 'French Terry',
            'Polyester': 'Polyester',
            'Cotton': 'Cotton',
            'Lycra': 'Lycra',
            'Viscose': 'Viscose',
            'Modal': 'Modal'
        };
        return nameMap[baseGroup] || baseGroup;
    }

    populateBaseGroupDropdown() {
        const dropdown = document.querySelector('#fabric-items-content select');
        if (!dropdown) return;

        // Clear existing options except "All Base Groups"
        dropdown.innerHTML = '<option value="all">All Base Groups</option>';
        
        // Add base groups with code and name
        this.baseGroups.forEach(group => {
            const option = document.createElement('option');
            option.value = group.code;
            option.textContent = `${group.code} - ${group.name}`;
            dropdown.appendChild(option);
        });
    }

    updateMetrics() {
        // Update Fabric Items metrics
        const activeItems = this.fabricItems.filter(item => item.status === 'active').length;
        const greigeItems = this.fabricItems.filter(item => item.stage === 'greige').length;
        const finishedItems = this.fabricItems.filter(item => item.stage === 'finished').length;
        const unassignedItems = this.fabricItems.filter(item => !item.base_group).length;

        // Update Fabric Items metrics
        const fabricItemsMetrics = document.getElementById('fabricItemsMetrics');
        if (fabricItemsMetrics) {
            fabricItemsMetrics.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-blue-600">${this.fabricItems.length}</div>
                        <div class="text-sm text-gray-600">Total Items</div>
                    </div>
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-green-600">${activeItems}</div>
                        <div class="text-sm text-gray-600">Active Items</div>
                    </div>
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-yellow-600">${greigeItems}</div>
                        <div class="text-sm text-gray-600">Greige Stage</div>
                    </div>
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-purple-600">${finishedItems}</div>
                        <div class="text-sm text-gray-600">Finished Stage</div>
                    </div>
                </div>
            `;
        }

        // Update Base Groups metrics
        const baseGroupsMetrics = document.getElementById('baseGroupsMetrics');
        if (baseGroupsMetrics) {
            const activeGroups = this.baseGroups.filter(group => group.is_active).length;
            const totalItemsInGroups = this.baseGroups.reduce((sum, group) => sum + (group.item_count || 0), 0);

            baseGroupsMetrics.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-blue-600">${this.baseGroups.length}</div>
                        <div class="text-sm text-gray-600">Total Base Groups</div>
                    </div>
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-green-600">${activeGroups}</div>
                        <div class="text-sm text-gray-600">Active Groups</div>
                    </div>
                    <div class="bg-white p-4 rounded-lg border border-gray-200">
                        <div class="text-2xl font-bold text-purple-600">${totalItemsInGroups}</div>
                        <div class="text-sm text-gray-600">Total Items in Groups</div>
                    </div>
                </div>
            `;
        }
    }

    showToast(message, type = 'info') {
        // Simple toast notification implementation
        const toast = document.createElement('div');
        toast.className = `fixed top-4 right-4 px-4 py-3 rounded-lg shadow-lg z-50 ${
            type === 'error' ? 'bg-red-500 text-white' :
            type === 'success' ? 'bg-green-500 text-white' :
            type === 'warning' ? 'bg-yellow-500 text-white' :
            'bg-blue-500 text-white'
        }`;
        toast.textContent = message;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }

    // Placeholder methods for future implementation
    editFabricItem(id) {
        console.log('📝 Editing fabric item:', id);
        this.showToast('Edit functionality coming soon', 'info');
    }

    deleteFabricItem(id) {
        console.log('🗑️ Deleting fabric item:', id);
        this.showToast('Delete functionality coming soon', 'info');
    }

    editBaseGroup(id) {
        console.log('📝 Editing base group:', id);
        this.showToast('Edit functionality coming soon', 'info');
    }

    deleteBaseGroup(id) {
        console.log('🗑️ Deleting base group:', id);
        this.showToast('Delete functionality coming soon', 'info');
    }
}

// Initialize the fabric items manager
export const fabricItemsManager = new FabricItemsManager();
