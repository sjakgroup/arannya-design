// Size Groups Management Module
import { supabase } from '/js/config.js';

class SizeGroupsManager {
    constructor() {
        this.currentCompanyId = null;
        this.currentFactoryId = null;
        this.sizeGroups = [];
        this.init();
    }

    async init() {
        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setupEventListeners());
        } else {
            this.setupEventListeners();
        }

        // Listen for factory/company changes
        window.addEventListener('factoryChanged', (event) => {
            this.currentFactoryId = event.detail.factoryId;
            this.loadSizeGroups();
        });

        window.addEventListener('companyChanged', (event) => {
            this.currentCompanyId = event.detail.companyId;
            this.currentFactoryId = null;
            this.loadSizeGroups();
        });
    }

    setupEventListeners() {
        // Size Groups page navigation
        const sizeGroupsLink = document.querySelector('a[onclick="showSizeGroupsPage()"]');
        if (sizeGroupsLink) {
            sizeGroupsLink.addEventListener('click', () => {
                this.loadSizeGroups();
            });
        }

        // Form submissions
        const addForm = document.getElementById('newSizeGroupForm');
        if (addForm) {
            addForm.addEventListener('submit', (event) => this.handleAddSizeGroup(event));
        }

        const editForm = document.getElementById('editSizeGroupForm');
        if (editForm) {
            editForm.addEventListener('submit', (event) => this.handleEditSizeGroup(event));
        }

        // Size input handlers
        const newSizeInput = document.getElementById('newSizeInput');
        if (newSizeInput) {
            newSizeInput.addEventListener('keypress', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    this.addSizeToGroup();
                }
            });
        }

        const editSizeInput = document.getElementById('editSizeInput');
        if (editSizeInput) {
            editSizeInput.addEventListener('keypress', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    this.addSizeToEditGroup();
                }
            });
        }
    }

    async loadSizeGroups() {
        try {
            console.log('🔄 Loading size groups...');
            
            // Load all size groups from existing table
            const { data: sizeGroups, error } = await supabase
                .from('size_groups')
                .select('*')
                .eq('is_active', true)
                .order('created_at', { ascending: false });
            
            if (error) {
                console.error('❌ Error loading size groups:', error);
                throw error;
            }
            
            this.sizeGroups = sizeGroups || [];
            this.renderSizeGroupsTable();
            
            console.log('✅ Size groups loaded:', this.sizeGroups.length);
        } catch (error) {
            console.error('❌ Error loading size groups:', error);
            this.showToast('Error loading size groups', 'error');
        }
    }

    renderSizeGroupsTable() {
        const tableBody = document.querySelector('#size-groups-page .table tbody');
        if (!tableBody) return;

        if (this.sizeGroups.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align: center; padding: 40px; color: #6b7280;">
                        <div style="margin-bottom: 16px;">
                            <i class="fas fa-folder-open" style="font-size: 48px; color: #d1d5db;"></i>
                        </div>
                        <div style="font-size: 16px; margin-bottom: 8px;">No size groups found</div>
                        <div style="font-size: 14px;">Create your first size group to get started</div>
                    </td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = this.sizeGroups.map(group => {
            console.log('🔍 Processing group:', group);
            
            // Parse sizes from description field since sizes field doesn't exist in database
            let sizes = [];
            if (group.description) {
                // Extract sizes from description text
                // Description format: "Sizes: 0-3M, 3-6M, 6-9M, 9-12M, 12-18M, 18-24M, 2-3Y"
                const sizesMatch = group.description.match(/Sizes?:\s*(.+)/);
                if (sizesMatch) {
                    const sizesText = sizesMatch[1].trim();
                    // Split by comma and clean up
                    sizes = sizesText.split(',').map(s => s.trim()).filter(s => s.length > 0);
                } else {
                    console.warn('⚠️ Could not extract sizes from description:', group.description);
                    // Fallback: try to parse as JSON if description looks like JSON
                    try {
                        const parsed = JSON.parse(group.description);
                        if (Array.isArray(parsed)) {
                            sizes = parsed;
                        }
                    } catch (e) {
                        console.warn('⚠️ Failed to parse description as JSON:', e);
                    }
                }
            }
            
            console.log('🔍 Extracted sizes:', sizes);
            
            return `
            <tr>
                <td style="padding: 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; color: #374151;">
                    <div>
                        <div style="font-weight: 500; margin-bottom: 4px;">${group.name}</div>
                        ${group.description ? `<div style="font-size: 12px; color: #6b7280;">${group.description.substring(0, 100)}${group.description.length > 100 ? '...' : ''}</div>` : ''}
                    </div>
                </td>
                <td style="padding: 16px; border-bottom: 1px solid #f3f4f6;">
                    <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                        ${(sizes || []).map(size => `
                            <span style="padding: 4px 8px; background: #f3f4f6; border-radius: 4px; font-size: 12px; color: #374151;">${size}</span>
                        `).join('')}
                    </div>
                </td>
                <td style="padding: 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; color: #374151;">${(sizes || []).length}</td>
                <td style="padding: 16px; border-bottom: 1px solid #f3f4f6;">
                    <div style="display: flex; gap: 8px;">
                        <button onclick="window.sizeGroupsManager.editSizeGroup('${group.id}', '${group.name.replace(/'/g, "\\'").replace(/\(/g, '\\(').replace(/\)/g, '\\)')}', ${JSON.stringify(sizes).replace(/"/g, '&quot;')})" style="padding: 6px 8px; background: none; border: none; color: #3b82f6; cursor: pointer; font-size: 14px;" title="Edit">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="window.sizeGroupsManager.deleteSizeGroup('${group.id}')" style="padding: 6px 8px; background: none; border: none; color: #ef4444; cursor: pointer; font-size: 14px;" title="Delete">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `}).join('');
    }

    async handleAddSizeGroup(event) {
        event.preventDefault();
        
        try {
            const groupName = document.getElementById('newSizeGroupName').value;
            const sizes = window.newSizeGroupSizes || [];
            
            if (!groupName || sizes.length === 0) {
                this.showToast('Please fill in the size group name and add at least one size', 'error');
                return;
            }

            const { data: { user } } = await supabase.auth.getUser();
            
            // Match existing table structure - convert sizes to description format
            const descriptionText = sizes.length > 0 ? `Sizes: ${sizes.join(', ')}` : '';
            const sizeGroupData = {
                name: groupName,
                description: descriptionText,
                created_by: user?.id
            };

            const { data: newSizeGroup, error } = await supabase
                .from('size_groups')
                .insert([sizeGroupData])
                .select();
                
            if (error) {
                console.error('❌ Error creating size group:', error);
                throw error;
            }
            
            // Add to local array and re-render
            this.sizeGroups.unshift(newSizeGroup[0]);
            this.renderSizeGroupsTable();
            
            // Reset form and close
            this.toggleAddSizeGroupForm();
            window.newSizeGroupSizes = [];
            window.updateNewSizesDisplay();
            
            this.showToast(`Size group "${groupName}" created successfully!`, 'success');
            console.log('✅ Size group created:', newSizeGroup[0]);
            
        } catch (error) {
            console.error('❌ Error creating size group:', error);
            this.showToast('Error creating size group', 'error');
        }
    }

    async handleEditSizeGroup(event) {
        event.preventDefault();
        
        try {
            const groupId = document.getElementById('editSizeGroupId').value;
            const groupName = document.getElementById('editSizeGroupName').value;
            const sizes = window.editSizeGroupSizes || [];
            
            if (!groupName || sizes.length === 0) {
                this.showToast('Please fill in the size group name and add at least one size', 'error');
                return;
            }

            // Convert sizes to description format for database
            const descriptionText = sizes.length > 0 ? `Sizes: ${sizes.join(', ')}` : '';
            const updateData = {
                name: groupName,
                description: descriptionText
            };

            const { data: updatedGroup, error } = await supabase
                .from('size_groups')
                .update(updateData)
                .eq('id', groupId)
                .select();
                
            if (error) {
                console.error('❌ Error updating size group:', error);
                throw error;
            }
            
            // Update local array and re-render
            const index = this.sizeGroups.findIndex(g => g.id === groupId);
            if (index !== -1) {
                this.sizeGroups[index] = updatedGroup[0];
            }
            this.renderSizeGroupsTable();
            
            // Reset form and close
            this.toggleEditSizeGroupForm();
            window.editSizeGroupSizes = [];
            window.updateEditSizesDisplay();
            
            this.showToast(`Size group "${groupName}" updated successfully!`, 'success');
            console.log('✅ Size group updated:', updatedGroup[0]);
            
        } catch (error) {
            console.error('❌ Error updating size group:', error);
            this.showToast('Error updating size group', 'error');
        }
    }

    async editSizeGroup(id, name, sizes) {
        console.log('🔧 Editing size group:', { id, name, sizes });
        
        // Unescape the group name
        const unescapedName = name.replace(/\\\(/g, '(').replace(/\\\)/g, ')');
        
        // Find the group to get current sizes from description
        const group = this.sizeGroups.find(g => g.id === id);
        let currentSizes = [];
        
        if (group && group.description) {
            // Extract sizes from description
            const sizesMatch = group.description.match(/Sizes?:\s*(.+)/);
            if (sizesMatch) {
                const sizesText = sizesMatch[1].trim();
                currentSizes = sizesText.split(',').map(s => s.trim()).filter(s => s.length > 0);
            }
        }
        
        // Use provided sizes or fallback to current sizes
        const finalSizes = sizes && sizes.length > 0 ? sizes : currentSizes;
        
        // Populate form with existing data
        const idField = document.getElementById('editSizeGroupId');
        const nameField = document.getElementById('editSizeGroupName');
        
        if (idField) idField.value = id;
        if (nameField) nameField.value = unescapedName;
        
        window.editSizeGroupSizes = [...finalSizes];
        window.updateEditSizesDisplay();
        
        // Show edit form
        this.toggleEditSizeGroupForm();
    }

    async deleteSizeGroup(id) {
        if (!confirm('Are you sure you want to delete this size group?')) {
            return;
        }
        
        try {
            const { error } = await supabase
                .from('size_groups')
                .update({ is_active: false })
                .eq('id', id);
                
            if (error) {
                console.error('❌ Error deleting size group:', error);
                throw error;
            }
            
            // Remove from local array and re-render
            this.sizeGroups = this.sizeGroups.filter(g => g.id !== id);
            this.renderSizeGroupsTable();
            
            this.showToast('Size group deleted successfully!', 'success');
            console.log('✅ Size group deleted:', id);
            
        } catch (error) {
            console.error('❌ Error deleting size group:', error);
            this.showToast('Error deleting size group', 'error');
        }
    }

    toggleAddSizeGroupForm() {
        const formCard = document.getElementById('addSizeGroupFormCard');
        const sizeGroupsTable = document.querySelector('#size-groups-page .table-responsive');
        
        if (formCard.style.display === 'none' || !formCard.style.display) {
            formCard.style.display = 'block';
            if (sizeGroupsTable) sizeGroupsTable.style.display = 'none';
            
            // Reset form
            document.getElementById('newSizeGroupForm').reset();
            window.newSizeGroupSizes = [];
            window.updateNewSizesDisplay();
            
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            formCard.style.display = 'none';
            if (sizeGroupsTable) sizeGroupsTable.style.display = 'block';
        }
    }

    toggleEditSizeGroupForm() {
        const formCard = document.getElementById('editSizeGroupFormCard');
        const sizeGroupsTable = document.querySelector('#size-groups-page .table-responsive');
        
        if (formCard.style.display === 'none' || !formCard.style.display) {
            formCard.style.display = 'block';
            if (sizeGroupsTable) sizeGroupsTable.style.display = 'none';
        } else {
            formCard.style.display = 'none';
            if (sizeGroupsTable) sizeGroupsTable.style.display = 'block';
        }
    }

    addSizeToGroup() {
        const input = document.getElementById('newSizeInput');
        const size = input.value.trim();
        
        console.log('🔧 Add size called:', { size, inputExists: !!input, inputValue: input.value });
        
        if (size && !window.newSizeGroupSizes.includes(size)) {
            window.newSizeGroupSizes.push(size);
            window.updateNewSizesDisplay();
            input.value = '';
            input.focus();
            console.log('✅ Size added:', size, 'Total sizes:', window.newSizeGroupSizes);
        } else {
            console.log('❌ Size not added:', { size, reason: !size ? 'Empty size' : 'Size already exists', currentSizes: window.newSizeGroupSizes });
        }
    }

    addSizeToEditGroup() {
        const input = document.getElementById('editSizeInput');
        const size = input.value.trim();
        
        if (size && !window.editSizeGroupSizes.includes(size)) {
            window.editSizeGroupSizes.push(size);
            window.updateEditSizesDisplay();
            input.value = '';
            input.focus();
        }
    }

    showToast(message, type = 'info') {
        // Create toast element
        const toast = document.createElement('div');
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 16px 20px;
            background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 2000;
            font-size: 14px;
            font-weight: 500;
            max-width: 300px;
            animation: slideIn 0.3s ease;
        `;
        toast.textContent = message;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }
}

// Initialize Size Groups Manager
window.sizeGroupsManager = new SizeGroupsManager();

// Initialize global variables for edit functionality
window.editSizeGroupSizes = [];
window.newSizeGroupSizes = [];

// Make functions globally accessible for inline onclick handlers
window.toggleAddSizeGroupForm = () => window.sizeGroupsManager.toggleAddSizeGroupForm();
window.toggleEditSizeGroupForm = () => window.sizeGroupsManager.toggleEditSizeGroupForm();
window.addSizeToGroup = () => window.sizeGroupsManager.addSizeToGroup();
window.addSizeToEditGroup = () => window.sizeGroupsManager.addSizeToEditGroup();
window.editSizeGroup = (id, name, sizes) => window.sizeGroupsManager.editSizeGroup(id, name, sizes);
window.deleteSizeGroup = (id) => window.sizeGroupsManager.deleteSizeGroup(id);
window.removeEditSize = (index) => {
    if (window.editSizeGroupSizes) {
        window.editSizeGroupSizes.splice(index, 1);
        window.updateEditSizesDisplay();
    }
};
window.updateEditSizesDisplay = () => {
    const container = document.getElementById('editSizeTags');
    const placeholder = document.getElementById('editSizesPlaceholder');
    const hiddenInput = document.getElementById('editHiddenSizesInput');
    
    if (!container || !window.editSizeGroupSizes) return;
    
    if (window.editSizeGroupSizes.length === 0) {
        container.innerHTML = '';
        if (placeholder) placeholder.style.display = 'block';
        if (hiddenInput) hiddenInput.value = '';
    } else {
        if (placeholder) placeholder.style.display = 'none';
        container.innerHTML = window.editSizeGroupSizes.map((size, index) => `
            <span style="padding: 6px 12px; background: #3b82f6; color: white; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 6px;">
                ${size}
                <button type="button" onclick="removeEditSize(${index})" style="background: none; border: none; color: white; cursor: pointer; font-size: 14px; padding: 0; width: 16px; height: 16px; display: flex; align-items: center; justify-content: center;">
                    <i class="fas fa-times"></i>
                </button>
            </span>
        `).join('');
        if (hiddenInput) hiddenInput.value = window.editSizeGroupSizes.join(',');
    }
};

window.updateNewSizesDisplay = () => {
    const container = document.getElementById('newSizeTags');
    const placeholder = document.getElementById('newSizesPlaceholder');
    const hiddenInput = document.getElementById('newHiddenSizesInput');
    
    if (!container || !window.newSizeGroupSizes) return;
    
    if (window.newSizeGroupSizes.length === 0) {
        container.innerHTML = '';
        if (placeholder) placeholder.style.display = 'block';
        if (hiddenInput) hiddenInput.value = '';
    } else {
        if (placeholder) placeholder.style.display = 'none';
        container.innerHTML = window.newSizeGroupSizes.map((size, index) => `
            <span style="padding: 6px 12px; background: #3b82f6; color: white; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 6px;">
                ${size}
                <button type="button" onclick="removeNewSize(${index})" style="background: none; border: none; color: white; cursor: pointer; font-size: 14px; padding: 0; width: 16px; height: 16px; display: flex; align-items: center; justify-content: center;">
                    <i class="fas fa-times"></i>
                </button>
            </span>
        `).join('');
        if (hiddenInput) hiddenInput.value = window.newSizeGroupSizes.join(',');
    }
};

window.removeNewSize = (index) => {
    if (window.newSizeGroupSizes) {
        window.newSizeGroupSizes.splice(index, 1);
        window.updateNewSizesDisplay();
    }
};

export { SizeGroupsManager };
