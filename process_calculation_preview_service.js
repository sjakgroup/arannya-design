// ========================================
// PROCESS CALCULATION PREVIEW SERVICE
// ========================================

class ProcessCalculationPreviewService {
    constructor() {
        this.tableName = 'process_calculation_preview';
        this.companyId = 'c67ce8ee-3b5c-49ea-9b1c-a59e2c26377d';
    }

    /**
     * Save calculation preview data to Supabase
     * @param {Object} calculationData - The calculation data from the preview
     * @param {UUID} styleOrderId - The style order ID
     * @returns {Promise<Object>} - The saved records
     */
    async saveCalculationPreview(calculationData, styleOrderId = null) {
        try {
            console.log('Saving calculation preview data:', calculationData);
            
            // First, delete any existing calculations for this style order
            if (styleOrderId) {
                await this.deleteExistingCalculations(styleOrderId);
            }

            const records = this.formatCalculationData(calculationData, styleOrderId);
            
            const { data, error } = await window.supabaseClient
                .from(this.tableName)
                .insert(records)
                .select();

            if (error) {
                console.error('Error saving calculation preview:', error);
                throw error;
            }

            console.log('Successfully saved calculation preview:', data);
            return data;
        } catch (error) {
            console.error('Error in saveCalculationPreview:', error);
            throw error;
        }
    }

    /**
     * Format calculation data for database insertion
     * @param {Object} calculationData - Raw calculation data
     * @param {UUID} styleOrderId - Style order ID
     * @returns {Array} - Formatted records array
     */
    formatCalculationData(calculationData, styleOrderId) {
        const records = [];
        const currentDate = new Date().toISOString().split('T')[0];

        // Extract process steps from calculation data
        const processSteps = this.extractProcessSteps(calculationData);

        processSteps.forEach((step, index) => {
            // Add INPUT record
            if (step.inputFabric) {
                records.push({
                    item_name: step.inputFabric,
                    input_output_type: 'INPUT',
                    processed_name: step.processName,
                    colorway: step.colorway || 'All Colors',
                    color: step.color || 'N/A',
                    consumption_per_pc: step.consumptionPerPc || 0,
                    required_qty: step.requiredQty || 0,
                    rate: step.rate || 0,
                    total_value: step.totalValue || 0,
                    process_step_number: step.stepNumber,
                    process_type: step.processType,
                    style_order_id: styleOrderId,
                    status: 'Calculated',
                    is_input: true,
                    is_output: false,
                    is_final_output: false,
                    company_id: this.companyId,
                    calculation_date: currentDate
                });
            }

            // Add OUTPUT record
            if (step.outputFabric) {
                records.push({
                    item_name: step.outputFabric,
                    input_output_type: 'OUTPUT',
                    processed_name: step.processName,
                    colorway: step.colorway || 'All Colors',
                    color: step.color || 'N/A',
                    consumption_per_pc: step.consumptionPerPc || 0,
                    required_qty: step.requiredQty || 0,
                    rate: step.rate || 0,
                    total_value: step.totalValue || 0,
                    process_step_number: step.stepNumber,
                    process_type: step.processType,
                    style_order_id: styleOrderId,
                    status: 'Calculated',
                    is_input: false,
                    is_output: true,
                    is_final_output: step.isFinalOutput || false,
                    company_id: this.companyId,
                    calculation_date: currentDate
                });
            }
        });

        return records;
    }

    /**
     * Extract process steps from calculation data
     * @param {Object} calculationData - Raw calculation data
     * @returns {Array} - Array of process steps
     */
    extractProcessSteps(calculationData) {
        const processSteps = [];
        
        // Get all process steps from DOM
        const processStepElements = document.querySelectorAll('.process-step');
        
        processStepElements.forEach((stepElement, index) => {
            const stepNumber = index + 1;
            const inputFabric = stepElement.querySelector('.input-fabric')?.value;
            const outputFabric = stepElement.querySelector('.output-fabric')?.value;
            const processName = stepElement.querySelector('.process-name')?.value || 
                              stepElement.querySelector('.process-type')?.value || 
                              `Process ${stepNumber}`;
            
            // Get calculation values from the calculation preview table
            const calculationValues = this.getCalculationValuesForStep(stepNumber);
            
            processSteps.push({
                stepNumber,
                inputFabric,
                outputFabric,
                processName,
                processType: processName,
                colorway: calculationValues.colorway,
                color: calculationValues.color,
                consumptionPerPc: calculationValues.consumptionPerPc,
                requiredQty: calculationValues.requiredQty,
                rate: calculationValues.rate,
                totalValue: calculationValues.totalValue,
                isFinalOutput: index === processStepElements.length - 1
            });
        });

        return processSteps;
    }

    /**
     * Get calculation values for a specific step from the preview table
     * @param {Number} stepNumber - The step number
     * @returns {Object} - Calculation values
     */
    getCalculationValuesForStep(stepNumber) {
        // Get values from the calculation preview table
        const tableBody = document.getElementById('fabricSummaryTableBody');
        if (!tableBody) {
            return this.getDefaultValues();
        }
        
        const rows = tableBody.querySelectorAll('tr');
        
        // Find the row for this step number
        let targetRow = null;
        for (const row of rows) {
            const stepCell = row.querySelector('td:first-child');
            if (stepCell && stepCell.textContent.includes(`Step ${stepNumber}`)) {
                targetRow = row;
                break;
            }
        }
        
        if (!targetRow) {
            // If no specific step row found, try to get values from form inputs
            return this.getValuesFromForm();
        }
        
        const cells = targetRow.querySelectorAll('td');
        
        // Extract values from table cells
        const itemCell = cells[1]?.textContent || '';
        const inputOutputCell = cells[2]?.textContent || '';
        const colorwayCell = cells[3]?.textContent || 'All Colors';
        const colorCell = cells[4]?.textContent || 'N/A';
        const consumptionCell = cells[5]?.textContent || '0';
        const requiredQtyCell = cells[6]?.textContent || '0';
        const rateCell = cells[7]?.textContent || '0';
        const totalValueCell = cells[8]?.textContent || '0';
        
        // Extract color from colorway
        let color = colorCell;
        if (colorwayCell && colorwayCell !== 'All Colors') {
            const parts = colorwayCell.split('-');
            if (parts.length >= 2) {
                color = parts[0];
            }
        }
        
        return {
            colorway: colorwayCell,
            color: color,
            consumptionPerPc: parseFloat(consumptionCell) || 0,
            requiredQty: parseFloat(requiredQtyCell) || 0,
            rate: parseFloat(rateCell) || 0,
            totalValue: parseFloat(totalValueCell) || 0,
            itemName: itemCell
        };
    }
    
    /**
     * Get values from form inputs as fallback
     * @returns {Object} - Form values
     */
    getValuesFromForm() {
        const colorwaySelect = document.getElementById('colorway');
        const colorwayValue = colorwaySelect?.value || '';
        const orderQty = parseFloat(document.getElementById('orderQuantity')?.value) || 1000;
        const consumptionPerPc = parseFloat(document.getElementById('finishedConsPerPc')?.value) || 0;
        const buffer = parseFloat(document.getElementById('buffer')?.value) || 0;
        const rate = parseFloat(document.getElementById('processingRate')?.value) || 0;
        
        // Calculate required quantity and total value
        const bufferMultiplier = 1 + (buffer / 100);
        const requiredQty = orderQty * consumptionPerPc * bufferMultiplier;
        const totalValue = requiredQty * rate;
        
        // Extract color from colorway
        let color = 'N/A';
        if (colorwayValue && colorwayValue !== 'all-colors') {
            const parts = colorwayValue.split('-');
            if (parts.length >= 2) {
                color = parts[0];
            }
        }
        
        return {
            colorway: colorwayValue || 'All Colors',
            color: color,
            consumptionPerPc: consumptionPerPc,
            requiredQty: requiredQty,
            rate: rate,
            totalValue: totalValue
        };
    }

    /**
     * Get default values when no data is available
     * @returns {Object} - Default values
     */
    getDefaultValues() {
        return {
            colorway: 'All Colors',
            color: 'N/A',
            consumptionPerPc: 0,
            requiredQty: 0,
            rate: 0,
            totalValue: 0
        };
    }

    /**
     * Delete existing calculations for a style order
     * @param {UUID} styleOrderId - Style order ID
     * @returns {Promise<void>}
     */
    async deleteExistingCalculations(styleOrderId) {
        try {
            const { error } = await window.supabaseClient
                .from(this.tableName)
                .delete()
                .eq('style_order_id', styleOrderId)
                .eq('company_id', this.companyId);

            if (error) {
                console.error('Error deleting existing calculations:', error);
                throw error;
            }
        } catch (error) {
            console.error('Error in deleteExistingCalculations:', error);
            throw error;
        }
    }

    /**
     * Get all calculation preview data from Supabase (for current company)
     * @returns {Promise<Array>} - Array of calculation records
     */
    async getAllCalculations() {
        try {
            const { data, error } = await window.supabaseClient
                .from(this.tableName)
                .select('*')
                .eq('company_id', this.companyId)
                .order('created_at', { ascending: false })
                .order('process_step_number', { ascending: true })
                .order('input_output_type', { ascending: true });

            if (error) {
                console.error('Error fetching all calculations:', error);
                throw error;
            }

            return data || [];
        } catch (error) {
            console.error('Error in getAllCalculations:', error);
            throw error;
        }
    }

    /**
     * Get calculation preview data from Supabase
     * @param {UUID} styleOrderId - Style order ID
     * @returns {Promise<Array>} - Array of calculation records
     */
    async getCalculationPreview(styleOrderId) {
        try {
            const { data, error } = await window.supabaseClient
                .from(this.tableName)
                .select('*')
                .eq('style_order_id', styleOrderId)
                .eq('company_id', this.companyId)
                .order('process_step_number', { ascending: true })
                .order('input_output_type', { ascending: true });

            if (error) {
                console.error('Error fetching calculation preview:', error);
                throw error;
            }

            return data || [];
        } catch (error) {
            console.error('Error in getCalculationPreview:', error);
            throw error;
        }
    }

    /**
     * Get all calculations for a date range
     * @param {Date} startDate - Start date
     * @param {Date} endDate - End date
     * @returns {Promise<Array>} - Array of calculation records
     */
    async getCalculationsByDateRange(startDate, endDate) {
        try {
            const { data, error } = await window.supabaseClient
                .from(this.tableName)
                .select('*')
                .eq('company_id', this.companyId)
                .gte('calculation_date', startDate.toISOString().split('T')[0])
                .lte('calculation_date', endDate.toISOString().split('T')[0])
                .order('calculation_date', { ascending: false })
                .order('process_step_number', { ascending: true });

            if (error) {
                console.error('Error fetching calculations by date range:', error);
                throw error;
            }

            return data || [];
        } catch (error) {
            console.error('Error in getCalculationsByDateRange:', error);
            throw error;
        }
    }

    /**
     * Delete a specific calculation item by ID
     * @param {UUID} itemId - The ID of the calculation item to delete
     * @returns {Promise<boolean>} - Success status
     */
    async deleteCalculationItem(itemId) {
        try {
            const supabase = await window.ensureSupabaseClient();
            
            const { error } = await supabase
                .from(this.tableName)
                .delete()
                .eq('id', itemId)
                .eq('company_id', this.companyId);
            
            if (error) {
                console.error('Error deleting calculation item:', error);
                throw error;
            }
            
            console.log(`Successfully deleted calculation item: ${itemId}`);
            return true;
        } catch (error) {
            console.error('Error in deleteCalculationItem:', error);
            throw error;
        }
    }

    /**
     * Clean up old calculation records (older than 30 days)
     * @returns {Promise<number>} - Number of deleted records
     */
    async cleanupOldCalculations() {
        try {
            const supabase = await window.ensureSupabaseClient();
            
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            
            const { data, error } = await supabase
                .from(this.tableName)
                .delete()
                .lt('created_at', thirtyDaysAgo.toISOString())
                .eq('company_id', this.companyId);
            
            if (error) {
                console.error('Error cleaning up old calculations:', error);
                throw error;
            }
            
            console.log(`Cleaned up ${data ? data.length : 0} old calculation records`);
            return data ? data.length : 0;
        } catch (error) {
            console.error('Error in cleanupOldCalculations:', error);
            throw error;
        }
    }
}

// Create global instance
window.processCalculationPreviewService = new ProcessCalculationPreviewService();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ProcessCalculationPreviewService;
}
