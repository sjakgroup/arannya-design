
        // Size Groups Modal Functionality
        document.addEventListener('DOMContentLoaded', function() {
            const modal = document.getElementById('sizeGroupModal');
            const openBtn = document.getElementById('openSizeGroupModalBtn');
            const closeBtns = document.querySelectorAll('.close-modal');
            const form = document.getElementById('sizeGroupForm');
            const addSizeBtn = document.getElementById('addSizeBtn');
            const sizeInput = document.getElementById('sizeInput');
            const sizesDisplay = document.getElementById('sizesDisplay');
            const hiddenSizesInput = document.getElementById('hiddenSizesInput');
            
            let currentSizes = [];

            // Go back function
            window.goBack = function() {
                // Hide current section
                const sizeGroupsSection = document.getElementById('size-groups-page');
                if (sizeGroupsSection) {
                    sizeGroupsSection.style.display = 'none';
                }
                
                // Show previous section (you can customize this based on your navigation flow)
                // For example, show dashboard or masters section
                const dashboardSection = document.querySelector('.content-section:not([style*="display: none"])');
                if (dashboardSection && dashboardSection.id !== 'size-groups-page') {
                    dashboardSection.style.display = 'block';
                } else {
                    // If no other section is visible, show a default section
                    const defaultSection = document.getElementById('dashboard-section') || document.getElementById('masters-section');
                    if (defaultSection) {
                        defaultSection.style.display = 'block';
                    }
                }
            }

            // Size Group Selector Function
            window.openSizeGroupSelector = function() {
                // Open Size Groups modal
                const sizeGroupsSection = document.getElementById('size-groups-page');
                if (sizeGroupsSection) {
                    // Hide current dashboard section
                    const dashboardSection = document.getElementById('dashboard-section');
                    if (dashboardSection) {
                        dashboardSection.style.display = 'none';
                    }
                    
                    // Show Size Groups section
                    sizeGroupsSection.style.display = 'block';
                    
                    // Scroll to top
                    window.scrollTo(0, 0);
                }
            }

            // Update Size Group Card Function
            window.updateSizeGroupCard = function(sizeGroupName, sizes) {
                // Update size group name in main dashboard card
                const sizeGroupNameElement = document.querySelector('#dashboard-section .size-group-card h4');
                if (sizeGroupNameElement) {
                    sizeGroupNameElement.textContent = sizeGroupName;
                }
                
                // Update size buttons grid in main dashboard
                const sizeButtonsContainer = document.getElementById('mainSizeButtonsContainer');
                if (sizeButtonsContainer && sizes) {
                    sizeButtonsContainer.innerHTML = '';
                    sizes.forEach(size => {
                        const button = document.createElement('button');
                        button.textContent = size;
                        button.style.cssText = 'padding: 12px; border: 1px solid #d1d5db; border-radius: 6px; background: white; color: #374151; font-size: 14px; font-weight: 500; cursor: pointer; transition: all 0.2s ease;';
                        button.onmouseover = function() {
                            this.style.background='#f3f4f6';
                            this.style.borderColor='#9ca3af';
                        };
                        button.onmouseout = function() {
                            this.style.background='white';
                            this.style.borderColor='#d1d5db';
                        };
                        sizeButtonsContainer.appendChild(button);
                    });
                }
            }

            // Select Size Group Function
            window.selectSizeGroup = function(sizeGroupName, sizes) {
                // Update Size Group card in main dashboard
                updateSizeGroupCard(sizeGroupName, sizes);
                
                // Go back to main dashboard
                goBack();
                
                // Show success message
                const successMessage = document.createElement('div');
                successMessage.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #87ceeb; color: white; padding: 12px 20px; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); z-index: 10000; font-size: 14px; font-weight: 500;';
                successMessage.textContent = `Size Group "${sizeGroupName}" selected successfully!`;
                document.body.appendChild(successMessage);
                
                // Remove success message after 3 seconds
                setTimeout(() => {
                    if (successMessage.parentNode) {
                        successMessage.parentNode.removeChild(successMessage);
                    }
                }, 3000);
            }

            // Open modal for adding new size group - DISABLED - Using inline forms instead
            if (openBtn) {
                openBtn.addEventListener('click', function() {
                    // Old modal code disabled - using toggleAddSizeGroupForm() instead
                    console.log('Modal code disabled - using inline forms');
                    // resetForm();
                    // document.getElementById('sizeGroupModalTitle').textContent = 'Add New Size Group';
                    // modal.style.display = 'flex';
                });
            }

            // Close modal
            closeBtns.forEach(btn => {
                btn.addEventListener('click', function() {
                    modal.style.display = 'none';
                });
            });

            // Close modal when clicking outside
            window.addEventListener('click', function(event) {
                if (event.target === modal) {
                    modal.style.display = 'none';
                }
            });

            // Add size to the list
            if (addSizeBtn) {
                addSizeBtn.addEventListener('click', function() {
                    const size = sizeInput.value.trim();
                    if (size && !currentSizes.includes(size)) {
                        currentSizes.push(size);
                        updateSizesDisplay();
                        sizeInput.value = '';
                        sizeInput.focus();
                    }
                });
            }

            // Handle Enter key in size input
            if (sizeInput) {
                sizeInput.addEventListener('keypress', function(e) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        addSizeBtn.click();
                    }
                });
            }

            // Update sizes display
            function updateSizesDisplay() {
                if (currentSizes.length === 0) {
                    sizesDisplay.innerHTML = 'Add sizes to this group using the input above';
                    sizesDisplay.style.color = '#6b7280';
                } else {
                    sizesDisplay.innerHTML = currentSizes.map((size, index) => 
                        `<span style="display: inline-block; padding: 4px 8px; background: #f3f4f6; border-radius: 4px; margin: 2px; font-size: 12px; color: #374151;">
                            ${size}
                            <span style="margin-left: 6px; cursor: pointer; color: #6b7280;" onclick="removeSize(${index})">×</span>
                        </span>`
                    ).join('');
                    sizesDisplay.style.color = '#374151';
                }
                hiddenSizesInput.value = currentSizes.join(',');
            }

            // Remove size from list
            window.removeSize = function(index) {
                currentSizes.splice(index, 1);
                updateSizesDisplay();
            }

            // Reset form - DISABLED - Using inline forms instead
            function resetForm() {
                // Old resetForm disabled - inline forms handle their own reset
                console.log('resetForm disabled - using inline forms');
                // form.reset();
                // currentSizes = [];
                // updateSizesDisplay();
                // document.getElementById('sizeGroupId').value = '';
            }

            // Handle form submission - DISABLED - Using inline forms instead
            if (form) {
                form.addEventListener('submit', function(e) {
                    e.preventDefault();
                    console.log('Old form submission disabled - using inline forms');
                    
                    // Old form submission code disabled
                    /*
                    const sizeGroupName = document.getElementById('sizeGroupName').value.trim();
                    const sizes = currentSizes;
                    
                    if (!sizeGroupName) {
                        alert('Please enter a size group name');
                        return;
                    }

                    // Get the size group ID (empty for new, filled for edit)
                    const sizeGroupId = document.getElementById('sizeGroupId').value;
                    
                    if (sizeGroupId) {
                        // Update existing size group
                        updateSizeGroup(sizeGroupId, sizeGroupName, sizes);
                    } else {
                        // Add new size group
                        addSizeGroup(sizeGroupName, sizes);
                    }
                    
                    modal.style.display = 'none';
                    resetForm();
                    */
                });
            }

            // Add new size group to table
            function addSizeGroup(name, sizes) {
                const tableBody = document.querySelector('#size-groups-page .table tbody');
                const newRow = document.createElement('tr');
                newRow.innerHTML = `
                    <td style="padding: 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; color: #374151;">${name}</td>
                    <td style="padding: 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; color: #6b7280;">${sizes.join(', ')}</td>
                    <td style="padding: 16px; border-bottom: 1px solid #f3f4f6; font-size: 14px; color: #374151;">${sizes.length}</td>
                    <td style="padding: 16px; border-bottom: 1px solid #f3f4f6;">
                        <div style="display: flex; gap: 8px;">
                            <button style="padding: 6px 8px; background: none; border: none; color: #3b82f6; cursor: pointer; font-size: 14px;" title="Edit" onclick="editSizeGroup('${name}', '${sizes.join(',')}', ${sizes.length})">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button style="padding: 6px 8px; background: none; border: none; color: #ef4444; cursor: pointer; font-size: 14px;" title="Delete">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </td>
                `;
                tableBody.appendChild(newRow);
            }

            // Update existing size group in table
            function updateSizeGroup(id, name, sizes) {
                // Find and update the row
                const rows = document.querySelectorAll('#size-groups-page .table tbody tr');
                rows.forEach(row => {
                    const nameCell = row.cells[0];
                    if (nameCell && nameCell.textContent.includes(id)) {
                        row.cells[0].textContent = name;
                        row.cells[1].textContent = sizes.join(', ');
                        row.cells[2].textContent = sizes.length;
                        
                        // Update edit button
                        const editBtn = row.querySelector('button[title="Edit"]');
                        if (editBtn) {
                            editBtn.setAttribute('onclick', `editSizeGroup('${name}', '${sizes.join(',')}', ${sizes.length})`);
                        }
                    }
                });
            }

            // Edit size group function
            function editSizeGroup(name, sizes, total) {
                // Populate form with existing data
                document.getElementById('sizeGroupName').value = name;
                document.getElementById('sizeGroupId').value = name; // Using name as ID for this example
                currentSizes = sizes.split(', ');
                updateSizesDisplay();
                
                // Change modal title
                document.getElementById('sizeGroupModalTitle').textContent = 'Edit Size Group';
                
                // Show modal
                modal.style.display = 'flex';
            }

            // Initialize edit buttons for existing rows
            document.querySelectorAll('#size-groups-page .table tbody tr').forEach((row, index) => {
                const nameCell = row.cells[0];
                const sizesCell = row.cells[1];
                const totalCell = row.cells[2];
                const editBtn = row.querySelector('button[title="Edit"]');
                
                if (nameCell && sizesCell && totalCell && editBtn) {
                    const name = nameCell.textContent.trim();
                    const sizes = sizesCell.textContent.trim();
                    const total = totalCell.textContent.trim();
                    
                    const escapedName = name.replace(/'/g, "\\'");
                    const escapedSizes = sizes.replace(/'/g, "\\'");
                    editBtn.setAttribute('onclick', `editSizeGroup('${escapedName}', '${escapedSizes}', ${total})`);
                }
            });

            });

    