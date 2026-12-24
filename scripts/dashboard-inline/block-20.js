
        // Add Component Card Functions
        function openAddComponentCard() {
            document.getElementById('addComponentCard').style.display = 'block';
        }
        
        function closeAddComponentCard() {
            document.getElementById('addComponentCard').style.display = 'none';
            resetAddComponentForm();
        }
        
        function resetAddComponentForm() {
            const addComponentForm = document.getElementById('addComponentForm');
            if (addComponentForm) addComponentForm.reset();
            const totalSAM = document.getElementById('totalSAM');
            if (totalSAM) totalSAM.value = '0.0 minutes';
            const outputPerLine = document.getElementById('outputPerLine');
            if (outputPerLine) outputPerLine.value = '— pcs';
            const dailyTarget = document.getElementById('dailyTarget');
            if (dailyTarget) dailyTarget.value = '— pcs';
            const totalCost = document.getElementById('totalCost');
            if (totalCost) totalCost.value = '₹0.00';
        }
        
        function calculateTotalSAM() {
            const machineSAM = parseFloat(document.getElementById('machineSAM').value) || 0;
            const handworkSAM = parseFloat(document.getElementById('handworkSAM').value) || 0;
            const totalSAM = machineSAM + handworkSAM;
            document.getElementById('totalSAM').value = totalSAM.toFixed(1) + ' minutes';
            calculateProduction(); // Recalculate production when SAM changes
        }
        
        function calculateProduction() {
            const machinesPerLine = parseFloat(document.getElementById('machinesPerLine').value) || 1;
            const productionLines = parseFloat(document.getElementById('productionLines').value) || 1;
            const targetEfficiency = parseFloat(document.getElementById('targetEfficiency').value) || 45;
            const recutPanels = parseFloat(document.getElementById('recutPanels').value) || 0;
            const totalSAM = parseFloat(document.getElementById('machineSAM').value) || 0;
            const handworkSAM = parseFloat(document.getElementById('handworkSAM').value) || 0;
            const combinedSAM = totalSAM + handworkSAM;
            
            if (combinedSAM > 0) {
                // Formula: (600 × Machines × Efficiency%) ÷ Total SAM (10-hour day)
                // 600 minutes = 10 hours × 60 minutes
                const efficiencyDecimal = targetEfficiency / 100;
                const outputPerLine = Math.floor((600 * machinesPerLine * efficiencyDecimal) / combinedSAM);
                
                // Apply recut panels reduction
                const adjustedOutput = Math.max(0, outputPerLine - recutPanels);
                
                document.getElementById('outputPerLine').value = adjustedOutput + ' pcs';
                
                // Daily Production Target: Output per Line × Production Lines
                const dailyTarget = adjustedOutput * productionLines;
                document.getElementById('dailyTarget').value = dailyTarget + ' pcs';
            } else {
                document.getElementById('outputPerLine').value = '— pcs';
                document.getElementById('dailyTarget').value = '— pcs';
            }
        }
        
        function calculateTotalCost() {
            const cuttingCost = parseFloat(document.getElementById('cuttingCost').value) || 0;
            const stitchingCost = parseFloat(document.getElementById('stitchingCost').value) || 0;
            const finishingCost = parseFloat(document.getElementById('finishingCost').value) || 0;
            const totalCost = cuttingCost + stitchingCost + finishingCost;
            document.getElementById('totalCost').value = '₹' + totalCost.toFixed(2);
        }
        
        // Handle form submission
        const addComponentForm = document.getElementById('addComponentForm');
        if (addComponentForm) {
            addComponentForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Get form values
            const formData = {
                productType: document.getElementById('productType').value,
                componentName: document.getElementById('componentName').value,
                description: document.getElementById('componentDescription').value,
                machineSAM: document.getElementById('machineSAM').value,
                handworkSAM: document.getElementById('handworkSAM').value,
                totalSAM: document.getElementById('totalSAM').value,
                machinesPerLine: document.getElementById('machinesPerLine').value,
                productionLines: document.getElementById('productionLines').value,
                targetEfficiency: document.getElementById('targetEfficiency').value,
                recutPanels: document.getElementById('recutPanels').value,
                outputPerLine: document.getElementById('outputPerLine').value,
                dailyTarget: document.getElementById('dailyTarget').value,
                cuttingCost: document.getElementById('cuttingCost').value,
                stitchingCost: document.getElementById('stitchingCost').value,
                finishingCost: document.getElementById('finishingCost').value,
                totalCost: document.getElementById('totalCost').value
            };
            
            // Validate required fields
            if (!formData.productType || !formData.componentName || !formData.machineSAM || !formData.handworkSAM) {
                alert('Please fill in all required fields marked with *');
                return;
            }
            
            // Add new row to the table
            addComponentToTable(formData);
            
            // Close card and reset form
            closeAddComponentCard();
            
            // Show success message
            alert('Component added successfully!');
        });
        }
        
        function addComponentToTable(data) {
            const tableBody = document.querySelector('.sam-components-table tbody');
            const newRow = document.createElement('tr');
            newRow.style.borderBottom = '1px solid #f3f4f6';
            
            newRow.innerHTML = `
                <td style="padding: 1rem;">
                    <div style="font-weight: 500; color: #000000;">${data.componentName}</div>
                    <div style="font-size: 0.75rem; color: #6b7280; margin-top: 0.25rem;">${data.productType}</div>
                </td>
                <td style="padding: 1rem; text-align: center;">
                    <span style="background: #eff6ff; color: #000000; padding: 0.25rem 0.75rem; border-radius: 12px; font-size: 0.875rem; font-weight: 500;">${data.machineSAM}m</span>
                </td>
                <td style="padding: 1rem; text-align: center;">
                    <span style="background: #f0fdf4; color: #000000; padding: 0.25rem 0.75rem; border-radius: 12px; font-size: 0.875rem; font-weight: 500;">${data.handworkSAM}m</span>
                </td>
                <td style="padding: 1rem; text-align: center;">
                    <span style="background: #f3f4f6; color: #000000; padding: 0.25rem 0.75rem; border-radius: 12px; font-size: 0.875rem; font-weight: 500;">${data.totalSAM}</span>
                </td>
                <td style="padding: 1rem; text-align: center;">
                    <div style="display: flex; gap: 0.5rem; justify-content: center;">
                        <button style="background: #000000; color: white; border: none; padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; cursor: pointer;">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button style="background: #dc2626; color: white; border: none; padding: 0.25rem 0.5rem; border-radius: 4px; font-size: 0.75rem; cursor: pointer;" onclick="this.closest('tr').remove()">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            
            tableBody.appendChild(newRow);
        }
        
        // Fabric Selector Modal Functions
        let currentFabricTargetField = null;

        function openFabricModal(button) {
          // Find the target input field
          const container = button.closest('div');
          const inputField = container.querySelector('input[type="text"]');
          
          if (inputField) {
            currentFabricTargetField = inputField;
            
            // Show the fabric selector modal
            document.getElementById('fabricSelectorModal').style.display = 'block';
            
            // Reset form
            resetFabricSelectorForm();
            
            // Add event listeners for auto-generation
            addFabricSelectorListeners();
          }
        }

        function closeFabricSelectorModal() {
          document.getElementById('fabricSelectorModal').style.display = 'none';
          currentFabricTargetField = null;
        }

        function resetFabricSelectorForm() {
          document.getElementById('fabricSelectorForm').reset();
          document.getElementById('generatedFabricName').innerHTML = '<span style="color: #9ca3af;">Fill details above to generate fabric name...</span>';
        }

        function addFabricSelectorListeners() {
          const fields = [
            'selectorFabricGroup',
            'selectorComposition', 
            'selectorCount',
            'selectorConstruction',
            'selectorCuttableWidth',
            'selectorGSM',
            'selectorColor',
            'selectorDescription'
          ];

          fields.forEach(fieldId => {
            const field = document.getElementById(fieldId);
            if (field) {
              field.removeEventListener('input', generateFabricName);
              field.removeEventListener('change', generateFabricName);
              field.addEventListener('input', generateFabricName);
              field.addEventListener('change', generateFabricName);
            }
          });
        }

        function generateFabricName() {
          const group = document.getElementById('selectorFabricGroup').value;
          const composition = document.getElementById('selectorComposition').value;
          const count = document.getElementById('selectorCount').value;
          const construction = document.getElementById('selectorConstruction').value;
          const width = document.getElementById('selectorCuttableWidth').value;
          const gsm = document.getElementById('selectorGSM').value;
          const color = document.getElementById('selectorColor').value;
          const description = document.getElementById('selectorDescription').value;

          let fabricName = '';
          
          if (group) fabricName += group;
          if (composition) fabricName += (fabricName ? ' ' : '') + composition;
          if (count) fabricName += (fabricName ? ' ' : '') + count;
          if (construction) fabricName += (fabricName ? ' ' : '') + construction;
          if (width) fabricName += (fabricName ? ' ' : '') + width + '"';
          if (gsm) fabricName += (fabricName ? ' ' : '') + gsm + ' GSM';
          if (color) fabricName += (fabricName ? ' ' : '') + color;
          if (description) fabricName += (fabricName ? ' ' : '') + description;

          const displayElement = document.getElementById('generatedFabricName');
          if (fabricName) {
            displayElement.innerHTML = `<span style="color: #1f2937;">${fabricName}</span>`;
          } else {
            displayElement.innerHTML = '<span style="color: #9ca3af;">Fill details above to generate fabric name...</span>';
          }
        }

        function saveFabricFromSelector() {
          const group = document.getElementById('selectorFabricGroup').value;
          const composition = document.getElementById('selectorComposition').value;
          const count = document.getElementById('selectorCount').value;
          const construction = document.getElementById('selectorConstruction').value;
          const width = document.getElementById('selectorCuttableWidth').value;
          const gsm = document.getElementById('selectorGSM').value;
          const color = document.getElementById('selectorColor').value;
          const description = document.getElementById('selectorDescription').value;

          // Generate fabric name
          let fabricName = '';
          if (group) fabricName += group;
          if (composition) fabricName += (fabricName ? ' ' : '') + composition;
          if (count) fabricName += (fabricName ? ' ' : '') + count;
          if (construction) fabricName += (fabricName ? ' ' : '') + construction;
          if (width) fabricName += (fabricName ? ' ' : '') + width + '"';
          if (gsm) fabricName += (fabricName ? ' ' : '') + gsm + ' GSM';
          if (color) fabricName += (fabricName ? ' ' : '') + color;
          if (description) fabricName += (fabricName ? ' ' : '') + description;

          // Update the target field
          if (currentFabricTargetField && fabricName) {
            currentFabricTargetField.value = fabricName;
            
            // Trigger change event for any listeners
            const event = new Event('input', { bubbles: true });
            currentFabricTargetField.dispatchEvent(event);
          }

          // Close modal
          closeFabricSelectorModal();
          
          // Show success message
          showNotification('Fabric details added successfully!', 'success');
        }

        function showNotification(message, type = 'info') {
          // Create notification element
          const notification = document.createElement('div');
          notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 16px 24px;
            background: ${type === 'success' ? '#10b981' : '#3b82f6'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
            z-index: 10000;
            font-size: 14px;
            font-weight: 500;
            animation: slideIn 0.3s ease-out;
          `;
          notification.textContent = message;
          
          // Add animation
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
          
          document.body.appendChild(notification);
          
          // Remove after 3 seconds
          setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => {
              if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
              }
            }, 300);
          }, 3000);
        }

        // Add click event to the Add Component button
        document.addEventListener('DOMContentLoaded', function() {
            const addComponentBtn = document.querySelector('.btn-add-component');
            if (addComponentBtn) {
                addComponentBtn.addEventListener('click', openAddComponentCard);
            }
        });
    