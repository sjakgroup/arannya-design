
// Global MIS PCD Popup Function
function showMISPCDPopup() {
  console.log('🔍 MIS PCD Popup clicked');
  const ordersData = window.ordersData || [];
  const misPCDOrders = ordersData.filter(o => o.order_stage === 'confirmed' && o.est_pcd_date);
  
  console.log('📊 MIS PCD Orders found:', misPCDOrders.length);
  
  if (misPCDOrders.length === 0) {
    showNotification('No MIS PCD orders found', 'info');
    return;
  }

  const popup = document.createElement('div');
  popup.style.cssText = `
    position: fixed;
    top: 0;
    right: 0;
    transform: none;
    background: white;
    border-radius: 12px 0 0 12px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    z-index: 10001;
    overflow-y: auto;
    padding: 0;
    width: 50%;
    height: 100vh;
  `;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 10000;
  `;
  overlay.onclick = () => {
    document.body.removeChild(overlay);
    document.body.removeChild(popup);
  };

  let tableHTML = `
    <div style="padding: 24px; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; position: relative;">
      <div>
        <h2 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 600; color: #1f2937;">MIS PCD Orders</h2>
        <p style="margin: 0; font-size: 14px; color: #6b7280;">${misPCDOrders.length} orders with confirmed PCD dates</p>
      </div>
      <button onclick="this.closest('div').parentElement.previousSibling.remove(); this.closest('div').parentElement.remove();" style="position: absolute; top: 24px; right: 24px; background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280; padding: 4px;">&times;</button>
    </div>
    <div style="padding: 16px 24px; display: flex; gap: 12px; border-bottom: 1px solid #e5e7eb;">
      <button onclick="exportMISPCDToExcel()" style="padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 6px;">
        <i class="fas fa-file-excel"></i> Export Excel
      </button>
      <button onclick="exportMISPCDToPDF()" style="padding: 8px 16px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 6px;">
        <i class="fas fa-file-pdf"></i> Export PDF
      </button>
    </div>
    <div style="padding: 0 24px 24px 24px; overflow-x: auto;">
      <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
        <thead>
          <tr style="background: #f9fafb;">
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Image</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Buyer</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Style Number</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Product</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Color</th>
            <th style="padding: 12px 16px; text-align: right; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Quantity</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">PCD Date</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">FOB Date</th>
          </tr>
        </thead>
        <tbody>
  `;

  misPCDOrders.forEach(order => {
    const pcdDate = order.est_pcd_date ? new Date(order.est_pcd_date) : null;
    const fobDate = order.fob_date ? new Date(order.fob_date) : null;
    
    tableHTML += `
      <tr style="border-bottom: 1px solid #e5e7eb; hover:bg-gray-50;">
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.style_image ? `<img src="${order.style_image}" alt="" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px;">` : '<span style="color: #9ca3af;">No image</span>'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151; font-weight: 500;">${order.customer || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.style_number || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.product || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.color || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151; text-align: right; font-weight: 500;">${order.order_quantity ? order.order_quantity.toLocaleString() : (order.quantity ? order.quantity.toLocaleString() : '0')}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${pcdDate ? pcdDate.toLocaleDateString() : 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${fobDate ? fobDate.toLocaleDateString() : 'N/A'}</td>
      </tr>
    `;
  });

  tableHTML += `
        </tbody>
      </table>
    </div>
  `;

  popup.innerHTML = tableHTML;
  document.body.appendChild(overlay);
  document.body.appendChild(popup);
}

// Export Generic Data to Excel
async function exportGenericToExcel(title, buttonElement) {
  console.log('Exporting to Excel:', title);
  // Get orders from the popup table
  const popup = buttonElement.closest('div[style*="position: fixed"]');
  if (!popup) {
    showNotification('Popup not found', 'error');
    return;
  }
  
  const table = popup.querySelector('table');
  if (!table) {
    showNotification('Table not found', 'error');
    return;
  }
  
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const rows = tbody.querySelectorAll('tr');
  
  if (rows.length === 0) {
    showNotification('No data to export', 'warning');
    return;
  }
  
  // Get headers from thead
  const headerCells = thead.querySelectorAll('th');
  const headers = Array.from(headerCells).map(th => th.textContent.trim());
  
  // Try to use ExcelJS for real .xlsx
  if (typeof ExcelJS !== 'undefined') {
    try {
      console.log('📦 Using ExcelJS for Excel export with images');
      
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(title);
      
      // Add headers
      worksheet.columns = headers.map((header, index) => {
        if (index === 0) {
          return { header, key: header.toLowerCase().replace(/\s+/g, '_'), width: 15 }; // Image column narrower
        }
        return { header, key: header.toLowerCase().replace(/\s+/g, '_'), width: 20 };
      });
      
      // Add data rows
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const cells = row.querySelectorAll('td');
        const rowData = [];
        
        for (let j = 0; j < cells.length; j++) {
          const cell = cells[j];
          const img = cell.querySelector('img');
          
          if (img && j === 0) {
            rowData.push(''); // Empty, will add image below
          } else if (cell.textContent.trim() === '' || cell.textContent.trim() === 'No image') {
            rowData.push('No Image');
          } else {
            rowData.push(cell.textContent.trim());
          }
        }
        
        worksheet.addRow(rowData);
        
        // Add image to first column if present
        const firstCell = cells[0];
        const img = firstCell.querySelector('img');
        if (img && img.src) {
          try {
            // Extract base64 data
            const base64Data = img.src.split(',')[1];
            const binaryString = atob(base64Data);
            const bytes = new Uint8Array(binaryString.length);
            for (let k = 0; k < binaryString.length; k++) {
              bytes[k] = binaryString.charCodeAt(k);
            }
            
            // Add image to workbook
            const imageId = workbook.addImage({
              buffer: bytes,
              extension: 'png'
            });
            
            // Add image to cell
            worksheet.addImage(imageId, {
              tl: { col: 0, row: i + 1 },
              ext: { width: 60, height: 60 }
            });
            
            // Set row height for image
            worksheet.getRow(i + 2).height = 50;
          } catch (imgError) {
            console.warn('Failed to add image for row', i + 1, ':', imgError);
            worksheet.getCell(i + 2, 1).value = 'Image Error';
          }
        } else {
          worksheet.getCell(i + 2, 1).value = 'No Image';
        }
      }
      
      // Style header row
      worksheet.getRow(1).font = { bold: true, size: 12 };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };
      
      // Generate buffer and download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${title.replace(/\s+/g, '_')}.xlsx`;
      link.click();
      
      showNotification('Excel exported successfully with images (.xlsx format)', 'success');
      return;
    } catch (error) {
      console.error('❌ ExcelJS export error:', error);
      console.log('Falling back to CSV export');
    }
  }
  
  // Fallback to CSV
  console.log('📦 Using CSV fallback');
  
  const escapeCSV = (value) => {
    if (value === null || value === undefined) return '';
    const stringValue = String(value).trim();
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };
  
  const csvContent = [
    headers.map(escapeCSV).join(','),
    ...Array.from(rows).map(row => {
      const cells = row.querySelectorAll('td');
      return Array.from(cells).map((cell, index) => {
        const img = cell.querySelector('img');
        if (img) {
          return escapeCSV('Image Available');
        }
        if (cell.textContent.trim() === '' || cell.textContent.trim() === 'No image') {
          return escapeCSV('No Image');
        }
        return escapeCSV(cell.textContent.trim());
      }).join(',');
    })
  ].join('\n');
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${title.replace(/\s+/g, '_')}.csv`;
  link.click();
  
  showNotification('Excel exported successfully (CSV format)', 'success');
}

// Export Generic Data to PDF with images
function exportGenericToPDF(title, buttonElement) {
  console.log('Exporting to PDF:', title);
  
  // Get orders from the popup table
  const popup = buttonElement.closest('div[style*="position: fixed"]');
  if (!popup) {
    showNotification('Popup not found', 'error');
    return;
  }
  
  const table = popup.querySelector('table');
  if (!table) {
    showNotification('Table not found', 'error');
    return;
  }
  
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const rows = tbody.querySelectorAll('tr');
  
  if (rows.length === 0) {
    showNotification('No data to export', 'warning');
    return;
  }
  
  // Check if jsPDF is available
  if (typeof window.jsPDF === 'undefined') {
    alert('PDF library not loaded. Please refresh the page.');
    return;
  }
  
  try {
    const doc = new window.jsPDF();
    
    // Get headers
    const headerCells = thead.querySelectorAll('th');
    const headers = Array.from(headerCells).map(th => th.textContent.trim());
    
    // Calculate column widths based on number of columns
    const numCols = headers.length;
    const colWidth = 180 / numCols;
    const colWidths = headers.map((_, index) => index === 0 ? 20 : colWidth); // First column for images
    
    // Add title
    doc.setFontSize(18);
    doc.text(title, 14, 22);
    doc.setFontSize(11);
    doc.text(`Total Records: ${rows.length}`, 14, 30);
    
    // Manual table drawing with images
    let y = 40;
    const rowHeight = 30;
    const imgSize = 25;
    
    // Draw header row
    doc.setFillColor(59, 130, 246);
    doc.rect(14, y, 180, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont(undefined, 'bold');
    
    let xPos = 14;
    headers.forEach((header, index) => {
      doc.text(header, xPos + 2, y + 5);
      xPos += colWidths[index];
    });
    
    doc.setTextColor(0, 0, 0);
    doc.setFont(undefined, 'normal');
    y += 8;
    
    // Draw data rows
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.querySelectorAll('td');
      
      // Check if we need a new page
      if (y + rowHeight > 280) {
        doc.addPage();
        y = 20;
        
        // Redraw header on new page
        doc.setFillColor(59, 130, 246);
        doc.rect(14, y, 180, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(8);
        doc.setFont(undefined, 'bold');
        
        xPos = 14;
        headers.forEach((header, index) => {
          doc.text(header, xPos + 2, y + 5);
          xPos += colWidths[index];
        });
        
        doc.setTextColor(0, 0, 0);
        doc.setFont(undefined, 'normal');
        y += 8;
      }
      
      // Draw row border
      doc.setDrawColor(200, 200, 200);
      doc.rect(14, y, 180, rowHeight);
      
      xPos = 14;
      
      // Handle image column
      const firstCell = cells[0];
      const img = firstCell.querySelector('img');
      
      if (img && img.src) {
        try {
          // Add image to PDF
          doc.addImage(img.src, 'PNG', xPos + 2, y + 2, imgSize, imgSize);
        } catch (imgError) {
          console.warn('Failed to add image for row', i + 1, ':', imgError);
          doc.setFontSize(7);
          doc.text('Error', xPos + 2, y + 15);
        }
      } else {
        doc.setFontSize(7);
        doc.text('No Image', xPos + 2, y + 15);
      }
      
      xPos += colWidths[0];
      
      // Add other columns
      doc.setFontSize(7);
      for (let j = 1; j < cells.length; j++) {
        const cell = cells[j];
        let text = cell.textContent.trim();
        if (text.length > 15) {
          text = text.substring(0, 12) + '...';
        }
        doc.text(text, xPos + 2, y + 15);
        xPos += colWidths[j];
      }
      
      y += rowHeight;
    }
    
    doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
    showNotification('PDF exported successfully with images', 'success');
  } catch (error) {
    console.error('PDF export error:', error);
    alert('Error exporting PDF: ' + error.message);
  }
}

// Delayed Quantity Popup
function showDelayedQuantityPopup() {
  console.log('🔍 Delayed Quantity Popup clicked');
  const ordersData = window.ordersData || [];
  const delayedOrders = ordersData.filter(o => o.order_stage === 'confirmed' && (new Date(o.est_pcd_date) < new Date()));

  console.log('📊 Delayed Orders found:', delayedOrders.length);

  if (delayedOrders.length === 0) {
    showNotification('No delayed orders found', 'info');
    return;
  }

  // Create custom popup for delayed quantity (right side like other popups)
  const popup = document.createElement('div');
  popup.style.cssText = `
    position: fixed;
    top: 0;
    right: 0;
    transform: none;
    background: white;
    border-radius: 12px 0 0 12px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    z-index: 10001;
    overflow-y: auto;
    padding: 0;
    width: 60%;
    height: 100vh;
  `;

  const popupContent = document.createElement('div');
  popupContent.style.cssText = `
    background: white;
    border-radius: 12px 0 0 12px;
    width: 100%;
    height: 100%;
    overflow-y: auto;
  `;

  // Build table rows
  const tableRows = delayedOrders.map((order, index) => {
    const buyerName = order.buyer_name || order.customer_name || 'Unknown';
    const styleNo = order.style_no || 'N/A';
    const poNumber = order.po_number || order.order_number || 'N/A';
    const quantity = order.order_quantity || order.quantity || 0;
    const pcdDate = order.est_pcd_date ? new Date(order.est_pcd_date).toLocaleDateString() : 'N/A';
    const daysOverdue = order.est_pcd_date ? Math.floor((new Date() - new Date(order.est_pcd_date)) / (1000 * 60 * 60 * 24)) : 0;
    
    return `
      <tr style="border-bottom: 1px solid #e5e7eb;">
        <td style="padding: 12px; text-align: center;">
          <div style="width: 40px; height: 40px; background: #fef2f2; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
            <i class="fas fa-exclamation-triangle" style="color: #ef4444;"></i>
          </div>
        </td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${buyerName}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${styleNo}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${poNumber}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${quantity}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${pcdDate}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">
          <span style="background: #fef2f2; color: #dc2626; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500;">${daysOverdue} days</span>
        </td>
      </tr>
    `;
  }).join('');

  const totalDelayedQuantity = delayedOrders.reduce((sum, o) => sum + (o.order_quantity || o.quantity || 0), 0);

  popupContent.innerHTML = `
    <div style="padding: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
        <div>
          <h2 style="font-size: 24px; font-weight: 600; color: #1f2937; margin: 0;">Delayed Quantity</h2>
          <p style="font-size: 14px; color: #6b7280; margin: 4px 0 0 0;">${delayedOrders.length} orders behind schedule (${totalDelayedQuantity.toLocaleString()} units)</p>
        </div>
        <button onclick="this.closest('div').parentElement.parentElement.remove()" style="background: #f3f4f6; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; color: #6b7280; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
      </div>

      <!-- Export Buttons -->
      <div style="display: flex; gap: 12px; margin-bottom: 24px;">
        <button onclick="exportDelayedOrders('excel')" style="background: #10b981; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-excel"></i> Export Excel
        </button>
        <button onclick="exportDelayedOrders('pdf')" style="background: #ef4444; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-pdf"></i> Export PDF
        </button>
      </div>

      <!-- Delayed Orders Table -->
      <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <div style="padding: 16px; background: #fef2f2; border-bottom: 1px solid #e5e7eb;">
          <h3 style="font-size: 16px; font-weight: 600; color: #dc2626; margin: 0;">Delayed Orders (${delayedOrders.length} POs)</h3>
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #fef2f2; border-bottom: 2px solid #e5e7eb;">
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Status</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Buyer</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Style</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">PO Number</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Quantity</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">PCD Date</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Days Overdue</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      </div>
    </div>
  `;

  popup.appendChild(popupContent);
  document.body.appendChild(popup);

  // Close on background click
  popup.addEventListener('click', (e) => {
    if (e.target === popup) {
      popup.remove();
    }
  });
}

// Export Delayed Orders function
function exportDelayedOrders(format) {
  console.log(`📤 Exporting delayed orders as ${format}`);
  
  const ordersData = window.ordersData || [];
  const delayedOrders = ordersData.filter(o => o.order_stage === 'confirmed' && o.est_pcd_date && new Date(o.est_pcd_date) < new Date());
  
  if (delayedOrders.length === 0) {
    showNotification('No delayed orders to export', 'info');
    return;
  }
  
  if (format === 'excel') {
    exportToExcel(delayedOrders, 'Delayed Orders');
  } else if (format === 'pdf') {
    exportToPDF(delayedOrders, 'Delayed Orders');
  }
}

// Week Shipments Popup
function showWeekShipmentsPopup() {
  console.log('🔍 Week Shipments Popup clicked');
  const ordersData = window.ordersData || [];
  const now = new Date();
  
  // Calculate this week's date range
  const thisWeekStart = new Date(now);
  thisWeekStart.setDate(now.getDate() - now.getDay());
  thisWeekStart.setHours(0, 0, 0, 0);
  const thisWeekEnd = new Date(thisWeekStart);
  thisWeekEnd.setDate(thisWeekStart.getDate() + 6);
  thisWeekEnd.setHours(23, 59, 59, 999);
  
  // Calculate next week's date range
  const nextWeekStart = new Date(thisWeekEnd);
  nextWeekStart.setDate(thisWeekEnd.getDate() + 1);
  nextWeekStart.setHours(0, 0, 0, 0);
  const nextWeekEnd = new Date(nextWeekStart);
  nextWeekEnd.setDate(nextWeekStart.getDate() + 6);
  nextWeekEnd.setHours(23, 59, 59, 999);
  
  // Filter this week's shipments
  const thisWeekShipments = ordersData.filter(o => {
    const fobDate = o.fob_date ? new Date(o.fob_date) : null;
    const pcdDate = o.est_pcd_date ? new Date(o.est_pcd_date) : null;
    const shippedDate = o.shipped_date ? new Date(o.shipped_date) : null;
    
    const fobThisWeek = fobDate && fobDate >= thisWeekStart && fobDate <= thisWeekEnd;
    const pcdThisWeek = pcdDate && pcdDate >= thisWeekStart && pcdDate <= thisWeekEnd;
    const shippedThisWeek = shippedDate && shippedDate >= thisWeekStart && shippedDate <= thisWeekEnd;
    
    return fobThisWeek || pcdThisWeek || shippedThisWeek;
  });
  
  // Filter next week's shipments
  const nextWeekShipments = ordersData.filter(o => {
    const fobDate = o.fob_date ? new Date(o.fob_date) : null;
    const pcdDate = o.est_pcd_date ? new Date(o.est_pcd_date) : null;
    const shippedDate = o.shipped_date ? new Date(o.shipped_date) : null;
    
    const fobNextWeek = fobDate && fobDate >= nextWeekStart && fobDate <= nextWeekEnd;
    const pcdNextWeek = pcdDate && pcdDate >= nextWeekStart && pcdDate <= nextWeekEnd;
    const shippedNextWeek = shippedDate && shippedDate >= nextWeekStart && shippedDate <= nextWeekEnd;
    
    return fobNextWeek || pcdNextWeek || shippedNextWeek;
  });
  
  console.log('📊 This Week Shipments found:', thisWeekShipments.length);
  console.log('📊 Next Week Shipments found:', nextWeekShipments.length);
  console.log('📅 This Week Date range:', { thisWeekStart: thisWeekStart.toISOString(), thisWeekEnd: thisWeekEnd.toISOString() });
  console.log('📅 Next Week Date range:', { nextWeekStart: nextWeekStart.toISOString(), nextWeekEnd: nextWeekEnd.toISOString() });
  
  if (thisWeekShipments.length === 0 && nextWeekShipments.length === 0) {
    showNotification('No shipments scheduled for this week or next week', 'info');
    return;
  }

  // Create custom popup matching the image design (right side like overdue/approval popups)
  const popup = document.createElement('div');
  popup.style.cssText = `
    position: fixed;
    top: 0;
    right: 0;
    transform: none;
    background: white;
    border-radius: 12px 0 0 12px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    z-index: 10001;
    overflow-y: auto;
    padding: 0;
    width: 60%;
    height: 100vh;
  `;

  const popupContent = document.createElement('div');
  popupContent.style.cssText = `
    background: white;
    border-radius: 12px 0 0 12px;
    width: 100%;
    height: 100%;
    overflow-y: auto;
  `;

  // Build table rows for this week
  const thisWeekTableRows = thisWeekShipments.map((shipment, index) => {
    const buyerName = shipment.buyer_name || shipment.customer_name || shipment.customer || 'Unknown';
    const styleNo = shipment.style_no || shipment.style_number || shipment.style_number_code || 'N/A';
    const poNumber = shipment.po_number || shipment.order_number || shipment.purchase_order || 'N/A';
    const quantity = shipment.order_quantity || shipment.quantity || shipment.total_quantity || 0;
    const shipped = shipment.shipped_date ? 'Shipped' : 'Pending';
    const status = shipment.order_stage || shipment.status || 'pending';
    
    // Format dates for display
    const fobDate = shipment.fob_date ? new Date(shipment.fob_date).toLocaleDateString() : 'N/A';
    const pcdDate = shipment.est_pcd_date ? new Date(shipment.est_pcd_date).toLocaleDateString() : 'N/A';
    
    return `
      <tr style="border-bottom: 1px solid #e5e7eb;">
        <td style="padding: 12px; text-align: center;">
          <div style="width: 40px; height: 40px; background: #f3f4f6; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
            <i class="fas fa-image" style="color: #9ca3af;"></i>
          </div>
        </td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${buyerName}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${styleNo}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${poNumber}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${quantity}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${fobDate}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">
          <span style="background: ${shipped === 'Shipped' ? '#dcfce7' : '#fef3c7'}; color: ${shipped === 'Shipped' ? '#166534' : '#92400e'}; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500;">${shipped}</span>
        </td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">
          <span style="background: #f3f4f6; color: #6b7280; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500;">${status}</span>
        </td>
      </tr>
    `;
  }).join('');

  // Build table rows for next week
  const nextWeekTableRows = nextWeekShipments.map((shipment, index) => {
    const buyerName = shipment.buyer_name || shipment.customer_name || shipment.customer || 'Unknown';
    const styleNo = shipment.style_no || shipment.style_number || shipment.style_number_code || 'N/A';
    const poNumber = shipment.po_number || shipment.order_number || shipment.purchase_order || 'N/A';
    const quantity = shipment.order_quantity || shipment.quantity || shipment.total_quantity || 0;
    const shipped = shipment.shipped_date ? 'Shipped' : 'Pending';
    const status = shipment.order_stage || shipment.status || 'pending';
    
    // Format dates for display
    const fobDate = shipment.fob_date ? new Date(shipment.fob_date).toLocaleDateString() : 'N/A';
    const pcdDate = shipment.est_pcd_date ? new Date(shipment.est_pcd_date).toLocaleDateString() : 'N/A';
    
    return `
      <tr style="border-bottom: 1px solid #e5e7eb;">
        <td style="padding: 12px; text-align: center;">
          <div style="width: 40px; height: 40px; background: #f3f4f6; border-radius: 8px; display: flex; align-items: center; justify-content: center; margin: 0 auto;">
            <i class="fas fa-image" style="color: #9ca3af;"></i>
          </div>
        </td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${buyerName}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${styleNo}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151;">${poNumber}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${quantity}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">${fobDate}</td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">
          <span style="background: ${shipped === 'Shipped' ? '#dcfce7' : '#fef3c7'}; color: ${shipped === 'Shipped' ? '#166534' : '#92400e'}; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500;">${shipped}</span>
        </td>
        <td style="padding: 12px; font-size: 14px; color: #374151; text-align: center;">
          <span style="background: #f3f4f6; color: #6b7280; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: 500;">${status}</span>
        </td>
      </tr>
    `;
  }).join('');

  popupContent.innerHTML = `
    <div style="padding: 24px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
        <div>
          <h2 style="font-size: 24px; font-weight: 600; color: #1f2937; margin: 0;">This Week</h2>
          <p style="font-size: 14px; color: #6b7280; margin: 4px 0 0 0;">${thisWeekShipments.length} POs scheduled for this week, ${nextWeekShipments.length} for next week</p>
        </div>
        <button onclick="this.closest('div').parentElement.parentElement.remove()" style="background: #f3f4f6; border: none; border-radius: 50%; width: 40px; height: 40px; font-size: 20px; color: #6b7280; cursor: pointer; display: flex; align-items: center; justify-content: center;">&times;</button>
      </div>

      <!-- Export Buttons -->
      <div style="display: flex; gap: 12px; margin-bottom: 24px;">
        <button onclick="exportWeekShipments('excel', 'this-week')" style="background: #10b981; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-excel"></i> Export This Week (Excel)
        </button>
        <button onclick="exportWeekShipments('pdf', 'this-week')" style="background: #ef4444; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-pdf"></i> Export This Week (PDF)
        </button>
        <button onclick="exportWeekShipments('excel', 'next-week')" style="background: #f59e0b; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-excel"></i> Export Next Week (Excel)
        </button>
        <button onclick="exportWeekShipments('pdf', 'next-week')" style="background: #6366f1; color: white; border: none; border-radius: 8px; padding: 12px 20px; font-size: 14px; font-weight: 500; cursor: pointer; display: flex; align-items: center; gap: 8px;">
          <i class="fas fa-file-pdf"></i> Export Next Week (PDF)
        </button>
      </div>

      <!-- This Week's Shipments Table -->
      <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; margin-bottom: 24px;">
        <div style="padding: 16px; background: #f9fafb; border-bottom: 1px solid #e5e7eb;">
          <h3 style="font-size: 16px; font-weight: 600; color: #1f2937; margin: 0;">This Week's Shipments (${thisWeekShipments.length} POs)</h3>
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #f9fafb; border-bottom: 2px solid #e5e7eb;">
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Image</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Buyer</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Style</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">PO Number</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Quantity</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">FOB Date</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Shipped</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${thisWeekTableRows}
          </tbody>
        </table>
      </div>

      <!-- Next Week's Shipments Table -->
      <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <div style="padding: 16px; background: #fef3c7; border-bottom: 1px solid #e5e7eb;">
          <h3 style="font-size: 16px; font-weight: 600; color: #92400e; margin: 0;">Next Week's Shipments (${nextWeekShipments.length} POs)</h3>
        </div>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="background: #fef3c7; border-bottom: 2px solid #e5e7eb;">
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Image</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Buyer</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Style</th>
              <th style="padding: 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">PO Number</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Quantity</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">FOB Date</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Shipped</th>
              <th style="padding: 12px; text-align: center; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${nextWeekTableRows}
          </tbody>
        </table>
      </div>
    </div>
  `;

  popup.appendChild(popupContent);
  document.body.appendChild(popup);

  // Close button functionality
  const closeBtn = popupContent.querySelector('button');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      popup.remove();
    });
  }

  // Close on background click (outside the popup)
  popup.addEventListener('click', (e) => {
    if (e.target === popup) {
      popup.remove();
    }
  });
}

// Export Week Shipments function
function exportWeekShipments(format, week) {
  console.log(`📤 Exporting ${week} shipments as ${format}`);
  
  const ordersData = window.ordersData || [];
  const now = new Date();
  
  // Calculate date range based on week
  let startDate, endDate;
  if (week === 'this-week') {
    startDate = new Date(now);
    startDate.setDate(now.getDate() - now.getDay());
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);
    endDate.setHours(23, 59, 59, 999);
  } else {
    startDate = new Date(now);
    startDate.setDate(now.getDate() - now.getDay() + 7);
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);
    endDate.setHours(23, 59, 59, 999);
  }
  
  // Filter shipments for the selected week
  const filteredShipments = ordersData.filter(o => {
    const fobDate = o.fob_date ? new Date(o.fob_date) : null;
    const pcdDate = o.est_pcd_date ? new Date(o.est_pcd_date) : null;
    const shippedDate = o.shipped_date ? new Date(o.shipped_date) : null;
    
    const fobInRange = fobDate && fobDate >= startDate && fobDate <= endDate;
    const pcdInRange = pcdDate && pcdDate >= startDate && pcdDate <= endDate;
    const shippedInRange = shippedDate && shippedDate >= startDate && shippedDate <= endDate;
    
    return fobInRange || pcdInRange || shippedInRange;
  });
  
  if (filteredShipments.length === 0) {
    showNotification(`No shipments found for ${week}`, 'info');
    return;
  }
  
  if (format === 'excel') {
    exportToExcel(filteredShipments, `${week.replace('-', ' ')} Shipments`);
  } else if (format === 'pdf') {
    exportToPDF(filteredShipments, `${week.replace('-', ' ')} Shipments`);
  }
}

// Export to Excel function (generic, used for popups and other exports)
function exportToExcel(data, filename) {
  // Create CSV content
  const headers = ['Buyer', 'Style No', 'PO Number', 'Quantity', 'FOB Date', 'PCD Date', 'Shipped Date', 'Status'];
  const csvContent = [
    headers.join(','),
    ...data.map(row => [
      row.buyer_name || row.customer_name || row.customer || '',
      row.style_no || row.style_number || row.style_number_code || '',
      row.po_number || row.order_number || row.purchase_order || '',
      row.order_quantity || row.quantity || row.total_quantity || 0,
      row.fob_date || '',
      row.est_pcd_date || '',
      row.shipped_date || '',
      row.order_stage || row.status || ''
    ].map(field => `"${field}"`).join(','))
  ].join('\n');
  
  // Create download link
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  showNotification(`Excel export successful: ${filename}.csv`, 'success');
}

// Export to PDF function
function exportToPDF(data, filename) {
  // Create HTML content for PDF
  const htmlContent = `
    <html>
    <head>
      <title>${filename}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 20px; }
        h1 { color: #1f2937; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid #e5e7eb; padding: 8px; text-align: left; }
        th { background: #f9fafb; font-weight: 600; }
      </style>
    </head>
    <body>
      <h1>${filename}</h1>
      <p>Total Shipments: ${data.length}</p>
      <table>
        <thead>
          <tr>
            <th>Buyer</th>
            <th>Style No</th>
            <th>PO Number</th>
            <th>Quantity</th>
            <th>FOB Date</th>
            <th>PCD Date</th>
            <th>Shipped Date</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${data.map(row => `
            <tr>
              <td>${row.buyer_name || row.customer_name || row.customer || ''}</td>
              <td>${row.style_no || row.style_number || row.style_number_code || ''}</td>
              <td>${row.po_number || row.order_number || row.purchase_order || ''}</td>
              <td>${row.order_quantity || row.quantity || row.total_quantity || 0}</td>
              <td>${row.fob_date || ''}</td>
              <td>${row.est_pcd_date || ''}</td>
              <td>${row.shipped_date || ''}</td>
              <td>${row.order_stage || row.status || ''}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </body>
    </html>
  `;
  
  // Create a new window and print
  const printWindow = window.open('', '_blank');
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.print();
  
  showNotification(`PDF export successful: ${filename}`, 'success');
}

// Overdue POs Popup
function showOverduePOsPopup() {
  console.log('🔍 Overdue POs Popup clicked');
  const ordersData = window.ordersData || [];
  const overduePOs = ordersData.filter(o => o.order_stage === 'confirmed' && o.est_pcd_date && new Date(o.est_pcd_date) < new Date());

  console.log('📊 Overdue POs found:', overduePOs.length);

  if (overduePOs.length === 0) {
    showNotification('No overdue POs found', 'info');
    return;
  }

  createGenericPopup('Overdue POs', overduePOs.length + ' late deliveries', overduePOs);
}

// PCDs This Week Popup
function showPCDsThisWeekPopup() {
  console.log('🔍 PCDs This Week Popup clicked');
  const ordersData = window.ordersData || [];
  const now = new Date();
  const weekStart = new Date(now.setDate(now.getDate() - now.getDay()));
  const weekEnd = new Date(now.setDate(now.getDate() - now.getDay() + 6));
  const pcdsThisWeek = ordersData.filter(o => {
    if (o.order_stage !== 'confirmed') return false;
    const pcdDate = o.est_pcd_date ? new Date(o.est_pcd_date) : null;
    return pcdDate && pcdDate >= weekStart && pcdDate <= weekEnd;
  });
  
  console.log('📊 PCDs This Week found:', pcdsThisWeek.length);
  
  if (pcdsThisWeek.length === 0) {
    showNotification('No PCDs scheduled this week', 'info');
    return;
  }

  createGenericPopup('PCDs This Week', pcdsThisWeek.length + ' pending dates', pcdsThisWeek);
}

// Make functions globally available
window.showWeekShipmentsPopup = showWeekShipmentsPopup;
window.showDelayedQuantityPopup = showDelayedQuantityPopup;
window.showOverduePOsPopup = showOverduePOsPopup;
window.showPCDsThisWeekPopup = showPCDsThisWeekPopup;
window.exportWeekShipments = exportWeekShipments;
window.exportDelayedOrders = exportDelayedOrders;
window.exportToExcel = exportToExcel;
window.exportToPDF = exportToPDF;

// Generic Popup Creator
function createGenericPopup(title, subtitle, orders) {
  const popup = document.createElement('div');
  popup.style.cssText = `
    position: fixed;
    top: 0;
    right: 0;
    transform: none;
    background: white;
    border-radius: 12px 0 0 12px;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    z-index: 10001;
    overflow-y: auto;
    padding: 0;
    width: 50%;
    height: 100vh;
  `;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 10000;
  `;
  overlay.onclick = () => {
    document.body.removeChild(overlay);
    document.body.removeChild(popup);
  };

  let tableHTML = `
    <div style="padding: 24px; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; position: relative;">
      <div>
        <h2 style="margin: 0 0 4px 0; font-size: 20px; font-weight: 600; color: #1f2937;">${title}</h2>
        <p style="margin: 0; font-size: 14px; color: #6b7280;">${subtitle}</p>
      </div>
      <button onclick="this.closest('div').parentElement.previousSibling.remove(); this.closest('div').parentElement.remove();" style="position: absolute; top: 24px; right: 24px; background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280; padding: 4px;">&times;</button>
    </div>
    <div style="padding: 16px 24px; display: flex; gap: 12px; border-bottom: 1px solid #e5e7eb;">
      <button onclick="exportGenericToExcel('${title}', this)" style="padding: 8px 16px; background: #10b981; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 6px;">
        <i class="fas fa-file-excel"></i> Export Excel
      </button>
      <button onclick="exportGenericToPDF('${title}')" style="padding: 8px 16px; background: #ef4444; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; font-size: 14px; display: flex; align-items: center; gap: 6px;">
        <i class="fas fa-file-pdf"></i> Export PDF
      </button>
    </div>
    <div style="padding: 0 24px 24px 24px; overflow-x: auto;">
      <table style="width: 100%; border-collapse: collapse; margin-top: 16px;">
        <thead>
          <tr style="background: #f9fafb;">
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Image</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Buyer</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Style Number</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Product</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Color</th>
            <th style="padding: 12px 16px; text-align: right; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Quantity</th>
            <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #6b7280; border-bottom: 2px solid #e5e7eb;">Status</th>
          </tr>
        </thead>
        <tbody>
  `;

  orders.forEach(order => {
    tableHTML += `
      <tr style="border-bottom: 1px solid #e5e7eb; hover:bg-gray-50;">
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.style_image ? `<img src="${order.style_image}" alt="" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px;">` : '<span style="color: #9ca3af;">No image</span>'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151; font-weight: 500;">${order.customer || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.style_number || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.product || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.color || 'N/A'}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151; text-align: right; font-weight: 500;">${order.order_quantity ? order.order_quantity.toLocaleString() : (order.quantity ? order.quantity.toLocaleString() : '0')}</td>
        <td style="padding: 12px 16px; font-size: 14px; color: #374151;">${order.order_stage || 'N/A'}</td>
      </tr>
    `;
  });

  tableHTML += `
        </tbody>
      </table>
    </div>
  `;

  popup.innerHTML = tableHTML;
  document.body.appendChild(overlay);
  document.body.appendChild(popup);
  
  console.log('✅ MIS PCD Popup displayed');
}

// Export to Excel function with image support (using ExcelJS for real .xlsx with images)
async function exportMISPCDToExcel() {
  console.log('🔍 Starting Excel export...');
  
  // Get data from the popup table
  const popup = document.querySelector('[style*="position: fixed"][style*="right: 0"]');
  if (!popup) {
    alert('Popup not found');
    return;
  }
  
  const table = popup.querySelector('table');
  if (!table) {
    alert('Table not found');
    return;
  }
  
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const rows = tbody.querySelectorAll('tr');
  
  if (rows.length === 0) {
    alert('No data to export');
    return;
  }
  
  // Get headers from thead
  const headerCells = thead.querySelectorAll('th');
  const headers = Array.from(headerCells).map(th => th.textContent.trim());
  
  // Try to use ExcelJS for real .xlsx with images
  if (typeof ExcelJS !== 'undefined') {
    try {
      console.log('📦 Using ExcelJS for Excel export with images');
      
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('MIS PCD Orders');
      
      // Add headers
      worksheet.columns = headers.map((header, index) => {
        if (index === 0) {
          return { header, key: header.toLowerCase().replace(/\s+/g, '_'), width: 15 }; // Image column narrower
        }
        return { header, key: header.toLowerCase().replace(/\s+/g, '_'), width: 20 };
      });
      
      // Add data rows
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const cells = row.querySelectorAll('td');
        const rowData = [];
        
        for (let j = 0; j < cells.length; j++) {
          const cell = cells[j];
          const img = cell.querySelector('img');
          
          if (img && j === 0) {
            // Handle image column - add placeholder text
            rowData.push(''); // Empty, will add image below
          } else if (cell.textContent.trim() === '' || cell.textContent.trim() === 'No image') {
            rowData.push('No Image');
          } else {
            rowData.push(cell.textContent.trim());
          }
        }
        
        worksheet.addRow(rowData);
        
        // Add image to first column if present
        const firstCell = cells[0];
        const img = firstCell.querySelector('img');
        if (img && img.src) {
          try {
            // Extract base64 data
            const base64Data = img.src.split(',')[1];
            const binaryString = atob(base64Data);
            const bytes = new Uint8Array(binaryString.length);
            for (let k = 0; k < binaryString.length; k++) {
              bytes[k] = binaryString.charCodeAt(k);
            }
            
            // Add image to workbook
            const imageId = workbook.addImage({
              buffer: bytes,
              extension: 'png'
            });
            
            // Add image to cell
            worksheet.addImage(imageId, {
              tl: { col: 0, row: i + 1 }, // Row i+1 (0-indexed header + i)
              ext: { width: 60, height: 60 }
            });
            
            // Set row height for image
            worksheet.getRow(i + 2).height = 50;
          } catch (imgError) {
            console.warn('Failed to add image for row', i + 1, ':', imgError);
            worksheet.getCell(i + 2, 1).value = 'Image Error';
          }
        } else {
          worksheet.getCell(i + 2, 1).value = 'No Image';
        }
      }
      
      // Style header row
      worksheet.getRow(1).font = { bold: true, size: 12 };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };
      
      // Generate buffer and download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'MIS_PCD_Orders.xlsx';
      link.click();
      
      showNotification('Excel exported successfully with images (.xlsx format)', 'success');
      return;
    } catch (error) {
      console.error('❌ ExcelJS export error:', error);
      console.log('Falling back to CSV export');
    }
  }
  
  // Fallback to CSV
  console.log('📦 Using CSV fallback');
  
  const escapeCSV = (value) => {
    if (value === null || value === undefined) return '';
    const stringValue = String(value).trim();
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    return stringValue;
  };
  
  const csvContent = [
    headers.map(escapeCSV).join(','),
    ...Array.from(rows).map(row => {
      const cells = row.querySelectorAll('td');
      return Array.from(cells).map((cell, index) => {
        const img = cell.querySelector('img');
        if (img) {
          return escapeCSV('Image Available');
        }
        if (cell.textContent.trim() === '' || cell.textContent.trim() === 'No image') {
          return escapeCSV('No Image');
        }
        return escapeCSV(cell.textContent.trim());
      }).join(',');
    })
  ].join('\n');
  
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'MIS_PCD_Orders.csv';
  link.click();
  
  showNotification('Excel exported successfully (CSV format)', 'success');
}

// Export to PDF function using jsPDF with images
function exportMISPCDToPDF() {
  console.log('Exporting to PDF: MIS PCD Orders');
  
  // Get data from the popup table
  const popup = document.querySelector('[style*="position: fixed"][style*="right: 0"]');
  if (!popup) {
    alert('Popup not found');
    return;
  }
  
  const table = popup.querySelector('table');
  if (!table) {
    alert('Table not found');
    return;
  }
  
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  const rows = tbody.querySelectorAll('tr');
  
  if (rows.length === 0) {
    alert('No data to export');
    return;
  }
  
  // Check if jsPDF is available
  if (typeof window.jsPDF === 'undefined') {
    alert('PDF library not loaded. Please refresh the page.');
    return;
  }
  
  try {
    const doc = new window.jsPDF();
    
    // Get headers
    const headerCells = thead.querySelectorAll('th');
    const headers = Array.from(headerCells).map(th => th.textContent.trim());
    
    // Add title
    doc.setFontSize(18);
    doc.text('MIS PCD Orders', 14, 22);
    doc.setFontSize(11);
    doc.text(`Total Orders: ${rows.length}`, 14, 30);
    
    // Manual table drawing with images
    let y = 40;
    const colWidths = [20, 25, 20, 20, 20, 15, 20, 20]; // Column widths
    const rowHeight = 30;
    const imgSize = 25;
    
    // Draw header row
    doc.setFillColor(59, 130, 246);
    doc.rect(14, y, 180, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont(undefined, 'bold');
    
    let xPos = 14;
    headers.forEach((header, index) => {
      doc.text(header, xPos + 2, y + 5);
      xPos += colWidths[index];
    });
    
    doc.setTextColor(0, 0, 0);
    doc.setFont(undefined, 'normal');
    y += 8;
    
    // Draw data rows
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.querySelectorAll('td');
      
      // Check if we need a new page
      if (y + rowHeight > 280) {
        doc.addPage();
        y = 20;
        
        // Redraw header on new page
        doc.setFillColor(59, 130, 246);
        doc.rect(14, y, 180, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(8);
        doc.setFont(undefined, 'bold');
        
        xPos = 14;
        headers.forEach((header, index) => {
          doc.text(header, xPos + 2, y + 5);
          xPos += colWidths[index];
        });
        
        doc.setTextColor(0, 0, 0);
        doc.setFont(undefined, 'normal');
        y += 8;
      }
      
      // Draw row border
      doc.setDrawColor(200, 200, 200);
      doc.rect(14, y, 180, rowHeight);
      
      xPos = 14;
      
      // Handle image column
      const firstCell = cells[0];
      const img = firstCell.querySelector('img');
      
      if (img && img.src) {
        try {
          // Add image to PDF
          doc.addImage(img.src, 'PNG', xPos + 2, y + 2, imgSize, imgSize);
        } catch (imgError) {
          console.warn('Failed to add image for row', i + 1, ':', imgError);
          doc.setFontSize(7);
          doc.text('Error', xPos + 2, y + 15);
        }
      } else {
        doc.setFontSize(7);
        doc.text('No Image', xPos + 2, y + 15);
      }
      
      xPos += colWidths[0];
      
      // Add other columns
      doc.setFontSize(7);
      for (let j = 1; j < cells.length; j++) {
        const cell = cells[j];
        let text = cell.textContent.trim();
        if (text.length > 15) {
          text = text.substring(0, 12) + '...';
        }
        doc.text(text, xPos + 2, y + 15);
        xPos += colWidths[j];
      }
      
      y += rowHeight;
    }
    
    doc.save('MIS_PCD_Orders.pdf');
    showNotification('PDF exported successfully with images', 'success');
  } catch (error) {
    console.error('PDF export error:', error);
    alert('Error exporting PDF: ' + error.message);
  }
}

// Stat Card Popup Functions
function showVolumePopup() {
  const orders = window.ordersData || [];
  const currentTab = window.currentStyleOrdersTab || 'active-enquiry';
  
  let filteredOrders = orders;
  let title = 'Enquiry Volume';
  
  if (currentTab === 'active-enquiry') {
    filteredOrders = orders.filter(o => o.order_stage === 'active-enquiry');
    title = 'Active Enquiries';
  } else if (currentTab === 'confirmed') {
    filteredOrders = orders.filter(o => o.order_stage === 'confirmed');
    title = 'Confirmed Orders';
  } else if (currentTab === 'complete') {
    filteredOrders = orders.filter(o => o.order_stage === 'complete');
    title = 'Completed Orders';
  } else if (currentTab === 'dropped') {
    filteredOrders = orders.filter(o => o.order_stage === 'dropped');
    title = 'Dropped Orders';
  }
  
  showOrdersPopup(title, filteredOrders);
}

function showValuePopup() {
  const orders = window.ordersData || [];
  const currentTab = window.currentStyleOrdersTab || 'active-enquiry';
  
  let filteredOrders = orders;
  let title = 'Enquiry Value';
  
  if (currentTab === 'active-enquiry') {
    filteredOrders = orders.filter(o => o.order_stage === 'active-enquiry');
    title = 'Active Enquiries Value';
  } else if (currentTab === 'confirmed') {
    filteredOrders = orders.filter(o => o.order_stage === 'confirmed');
    title = 'Confirmed Orders Value';
  } else if (currentTab === 'complete') {
    filteredOrders = orders.filter(o => o.order_stage === 'complete');
    title = 'Completed Orders Value';
  } else if (currentTab === 'dropped') {
    filteredOrders = orders.filter(o => o.order_stage === 'dropped');
    title = 'Dropped Orders Value';
  }
  
  showOrdersPopup(title, filteredOrders);
}

function showQuantityPopup() {
  const orders = window.ordersData || [];
  const currentTab = window.currentStyleOrdersTab || 'active-enquiry';
  
  let filteredOrders = orders;
  let title = 'Active Styles';
  
  if (currentTab === 'active-enquiry') {
    filteredOrders = orders.filter(o => o.order_stage === 'active-enquiry');
    title = 'Active Enquiries';
  } else if (currentTab === 'confirmed') {
    filteredOrders = orders.filter(o => o.order_stage === 'confirmed');
    title = 'Confirmed Orders';
  } else if (currentTab === 'complete') {
    filteredOrders = orders.filter(o => o.order_stage === 'complete');
    title = 'Completed Orders';
  } else if (currentTab === 'dropped') {
    filteredOrders = orders.filter(o => o.order_stage === 'dropped');
    title = 'Dropped Orders';
  }
  
  showOrdersPopup(title, filteredOrders);
}

function showConversionPopup() {
  const orders = window.ordersData || [];
  const currentTab = window.currentStyleOrdersTab || 'active-enquiry';
  
  let filteredOrders = orders;
  let title = 'Conversion Rate';
  
  if (currentTab === 'active-enquiry') {
    filteredOrders = orders.filter(o => o.order_stage === 'active-enquiry');
    title = 'Active Enquiries';
  } else if (currentTab === 'confirmed') {
    filteredOrders = orders.filter(o => o.order_stage === 'confirmed');
    title = 'Confirmed Orders';
  } else if (currentTab === 'complete') {
    filteredOrders = orders.filter(o => o.order_stage === 'complete');
    title = 'Completed Orders';
  } else if (currentTab === 'dropped') {
    filteredOrders = orders.filter(o => o.order_stage === 'dropped');
    title = 'Dropped Orders';
  }
  
  showOrdersPopup(title, filteredOrders);
}

function showOrdersPopup(title, orders) {
  // Remove existing popup if any
  const existingPopup = document.getElementById('statCardPopup');
  if (existingPopup) {
    existingPopup.remove();
  }
  
  // Create popup HTML
  const popupHtml = `
    <div id="statCardPopup" style="display: flex; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 10000; justify-content: center; align-items: center;">
      <div style="background: white; border-radius: 12px; width: 90%; max-width: 900px; max-height: 80vh; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);">
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="margin: 0; font-size: 20px; font-weight: 600;">${title}</h3>
            <p style="margin: 4px 0 0 0; opacity: 0.9; font-size: 14px;">Total: ${orders.length} orders</p>
          </div>
          <button onclick="closeStatCardPopup()" style="background: rgba(255,255,255,0.2); border: none; color: white; padding: 8px 12px; border-radius: 6px; cursor: pointer; font-size: 16px;">✕</button>
        </div>
        <div style="padding: 0; max-height: calc(80vh - 80px); overflow-y: auto;">
          <table style="width: 100%; border-collapse: collapse;">
            <thead style="position: sticky; top: 0; background: #f9fafb; z-index: 10;">
              <tr>
                <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Buyer</th>
                <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Style Number</th>
                <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Order No</th>
                <th style="padding: 12px 16px; text-align: right; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Quantity</th>
                <th style="padding: 12px 16px; text-align: right; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Value (₹)</th>
                <th style="padding: 12px 16px; text-align: left; font-weight: 600; font-size: 13px; color: #374151; border-bottom: 2px solid #e5e7eb;">Stage</th>
              </tr>
            </thead>
            <tbody>
              ${orders.length === 0 ? '<tr><td colspan="6" style="padding: 40px; text-align: center; color: #64748b;">No orders found</td></tr>' : 
                orders.map(order => `
                  <tr style="border-bottom: 1px solid #f3f4f6; hover: background: #f9fafb;">
                    <td style="padding: 12px 16px; font-size: 13px; color: #374151;">${order.customer || 'N/A'}</td>
                    <td style="padding: 12px 16px; font-size: 13px; color: #374151;">${order.style_number || 'N/A'}</td>
                    <td style="padding: 12px 16px; font-size: 13px; color: #374151;">${order.style_number || 'N/A'}</td>
                    <td style="padding: 12px 16px; text-align: right; font-size: 13px; color: #374151;">${(order.order_quantity || order.quantity || 0).toLocaleString()}</td>
                    <td style="padding: 12px 16px; text-align: right; font-size: 13px; color: #374151;">${((order.order_value || 0) / 100000).toFixed(2)}L</td>
                    <td style="padding: 12px 16px; font-size: 13px; color: #374151;">${order.order_stage || 'N/A'}</td>
                  </tr>
                `).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  
  // Add popup to body
  document.body.insertAdjacentHTML('beforeend', popupHtml);
  
  // Close on backdrop click
  document.getElementById('statCardPopup').addEventListener('click', function(e) {
    if (e.target.id === 'statCardPopup') {
      closeStatCardPopup();
    }
  });
}

function closeStatCardPopup() {
  const popup = document.getElementById('statCardPopup');
  if (popup) {
    popup.remove();
  }
}

let homeSummaryPopupPreviousOverflow = '';

function escapeHomePopupValue(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatHomePopupDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

function closeHomeSummaryPopup() {
  const popup = document.getElementById('homeSummaryPopup');
  if (!popup) return;
  popup.remove();
  document.body.style.overflow = homeSummaryPopupPreviousOverflow;
  document.removeEventListener('keydown', handleHomeSummaryPopupKeydown);
}

function handleHomeSummaryPopupKeydown(event) {
  if (event.key === 'Escape') closeHomeSummaryPopup();
}

function buildHomeSummaryReport(title, orders) {
  const report = document.createElement('section');
  report.style.cssText = 'box-sizing:border-box;width:1120px;padding:32px;color:#1f2937;font-family:Arial,sans-serif;background:#f4f7fb;';
  const totalQuantity = orders.reduce((sum, order) => {
    const quantity = Number(order.order_quantity || order.quantity || order.total_quantity || 0);
    return sum + (Number.isFinite(quantity) ? quantity : 0);
  }, 0);
  const statusCount = new Set(orders.map(order => order.order_stage || order.status).filter(Boolean)).size;
  const reportRows = orders.map((order, index) => {
    const buyer = order.buyer_name || order.customer_name || order.customer || '—';
    const style = order.style_no || order.style_number || order.style_number_code || '—';
    const po = order.po_number || order.order_number || order.purchase_order || '—';
    const quantity = Number(order.order_quantity || order.quantity || order.total_quantity || 0);
    const status = order.order_stage || order.status || '—';
    const rowBackground = index % 2 === 0 ? '#ffffff' : '#f0f6fb';
    const cellStyle = `padding:11px 12px;border-bottom:1px solid #dce5ef;background:${rowBackground};color:#26384b;font-size:11px;`;
    return `<tr style="page-break-inside:avoid;">
      <td style="${cellStyle}font-weight:600;">${escapeHomePopupValue(buyer)}</td>
      <td style="${cellStyle}">${escapeHomePopupValue(style)}</td>
      <td style="${cellStyle}">${escapeHomePopupValue(po)}</td>
      <td style="${cellStyle}text-align:right;font-weight:700;color:#0f766e;">${Number.isFinite(quantity) ? quantity.toLocaleString() : '0'}</td>
      <td style="${cellStyle}">${escapeHomePopupValue(formatHomePopupDate(order.est_pcd_date))}</td>
      <td style="${cellStyle}">${escapeHomePopupValue(formatHomePopupDate(order.fob_date))}</td>
      <td style="${cellStyle}"><span style="display:inline-block;padding:4px 8px;border-radius:12px;background:#e0f2fe;color:#075985;font-size:10px;font-weight:700;">${escapeHomePopupValue(status)}</span></td>
    </tr>`;
  }).join('');

  report.innerHTML = `
    <div style="overflow:hidden;border-radius:14px;background:#fff;box-shadow:0 8px 24px rgba(15,42,67,.10);">
      <header style="position:relative;overflow:hidden;padding:26px 30px;background:linear-gradient(120deg,#10243d 0%,#1e3a5f 58%,#0f766e 100%);color:#fff;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:24px;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="display:flex;width:48px;height:48px;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.35);border-radius:13px;background:rgba(255,255,255,.14);font-size:15px;font-weight:800;letter-spacing:1px;">AD</div>
            <div>
              <div style="font-size:12px;font-weight:700;letter-spacing:1.8px;">ARANNYA DESIGN</div>
              <div style="margin-top:4px;color:#dbeafe;font-size:10px;">Information &amp; Engineering Tool</div>
            </div>
          </div>
          <div style="padding:7px 11px;border:1px solid rgba(255,255,255,.3);border-radius:20px;color:#e6fffb;font-size:10px;font-weight:700;letter-spacing:.8px;">BUSINESS REPORT</div>
        </div>
        <h1 style="margin:24px 0 6px;color:#fff;font-size:25px;font-weight:700;">${escapeHomePopupValue(title)} Report</h1>
        <div style="color:#dbeafe;font-size:11px;">Generated ${escapeHomePopupValue(new Date().toLocaleString())}</div>
      </header>
      <main style="padding:22px 26px 24px;">
        <div style="display:flex;gap:12px;margin-bottom:22px;">
          <div style="flex:1;padding:14px 16px;border:1px solid #dbeafe;border-radius:10px;background:#eff6ff;">
            <div style="color:#64748b;font-size:9px;font-weight:700;letter-spacing:1px;">TOTAL ORDERS</div>
            <div style="margin-top:6px;color:#1d4ed8;font-size:21px;font-weight:800;">${orders.length.toLocaleString()}</div>
          </div>
          <div style="flex:1;padding:14px 16px;border:1px solid #ccfbf1;border-radius:10px;background:#f0fdfa;">
            <div style="color:#64748b;font-size:9px;font-weight:700;letter-spacing:1px;">TOTAL QUANTITY</div>
            <div style="margin-top:6px;color:#0f766e;font-size:21px;font-weight:800;">${totalQuantity.toLocaleString()}</div>
          </div>
          <div style="flex:1;padding:14px 16px;border:1px solid #ede9fe;border-radius:10px;background:#f5f3ff;">
            <div style="color:#64748b;font-size:9px;font-weight:700;letter-spacing:1px;">STATUS TYPES</div>
            <div style="margin-top:6px;color:#6d28d9;font-size:21px;font-weight:800;">${statusCount.toLocaleString()}</div>
          </div>
        </div>
        <div style="margin-bottom:10px;color:#10243d;font-size:13px;font-weight:700;">Order Details</div>
        <table style="width:100%;border-collapse:separate;border-spacing:0;overflow:hidden;border:1px solid #dce5ef;border-radius:9px;font-size:11px;">
          <thead style="display:table-header-group;"><tr>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">BUYER</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">STYLE</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">PO NUMBER</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:right;font-size:9px;letter-spacing:.6px;">QUANTITY</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">PCD</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">FOB</th>
            <th style="padding:11px 12px;background:#1e3a5f;color:#fff;text-align:left;font-size:9px;letter-spacing:.6px;">STATUS</th>
          </tr></thead>
          <tbody>${reportRows || '<tr><td colspan="7" style="padding:20px;text-align:center;color:#64748b;">No matching records</td></tr>'}</tbody>
        </table>
        <footer style="display:flex;justify-content:space-between;gap:16px;margin-top:18px;padding-top:11px;border-top:1px solid #e2e8f0;color:#64748b;font-size:9px;">
          <span>Confidential business report · Arannya Design</span>
          <span>Prepared for internal use</span>
        </footer>
      </main>
    </div>
  `;
  return report;
}

async function exportHomeSummaryReport(format, title, orders) {
  const fileName = title.trim().replace(/[^\w-]+/g, '_') || 'Home_Summary';
  if (format === 'excel') {
    if (typeof window.XLSX === 'undefined') {
      showNotification('Excel export is unavailable. Refresh the page and try again.', 'error');
      return;
    }
    try {
      const rows = orders.map(order => [
        order.buyer_name || order.customer_name || order.customer || '',
        order.style_no || order.style_number || order.style_number_code || '',
        order.po_number || order.order_number || order.purchase_order || '',
        Number(order.order_quantity || order.quantity || order.total_quantity || 0),
        formatHomePopupDate(order.est_pcd_date),
        formatHomePopupDate(order.fob_date),
        order.order_stage || order.status || ''
      ]);
      const worksheet = window.XLSX.utils.aoa_to_sheet([
        [`${title} Report`],
        [`Generated ${new Date().toLocaleString()}`, `${orders.length} records`],
        ['Buyer', 'Style', 'PO Number', 'Quantity', 'PCD', 'FOB', 'Status'],
        ...rows
      ]);
      worksheet['!cols'] = [
        { wch: 24 }, { wch: 20 }, { wch: 20 }, { wch: 14 },
        { wch: 16 }, { wch: 16 }, { wch: 18 }
      ];
      worksheet['!autofilter'] = {
        ref: `A3:G${Math.max(3, orders.length + 3)}`
      };
      const workbook = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(workbook, worksheet, 'Summary Report');
      window.XLSX.writeFile(workbook, `${fileName}.xlsx`);
      showNotification('Excel report downloaded.', 'success');
    } catch (error) {
      console.error('Home summary Excel export failed:', error);
      showNotification(`Excel export failed: ${error.message || 'Please try again.'}`, 'error');
    }
    return;
  }

  const report = buildHomeSummaryReport(title, orders);
  if (format === 'pdf') {
    if (typeof window.html2pdf !== 'function') {
      showNotification('PDF export is unavailable. Refresh the page and try again.', 'error');
      return;
    }
    try {
      await window.html2pdf()
        .set({
          margin: 10,
          filename: `${fileName}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: '#f4f7fb' },
          pagebreak: { mode: ['css', 'legacy'] },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape', compress: true }
        })
        .from(report)
        .save();
      showNotification('PDF report downloaded.', 'success');
    } catch (error) {
      console.error('Home summary PDF export failed:', error);
      showNotification(`PDF export failed: ${error.message || 'Please try again.'}`, 'error');
    }
    return;
  }

  if (format === 'doc') {
    const documentHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHomePopupValue(title)} Report</title></head><body>${report.outerHTML}</body></html>`;
    const blob = new Blob(['\ufeff', documentHtml], { type: 'application/msword;charset=utf-8' });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `${fileName}.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    showNotification('Word report downloaded.', 'success');
  }
}

function openHomeSummaryPopup(title, orders) {
  closeHomeSummaryPopup();
  homeSummaryPopupPreviousOverflow = document.body.style.overflow;

  const popup = document.createElement('div');
  popup.id = 'homeSummaryPopup';
  popup.setAttribute('role', 'presentation');
  popup.style.cssText = 'position:fixed;inset:0;z-index:11000;display:flex;align-items:stretch;justify-content:flex-end;padding:0;background:rgba(15,23,42,.5);';

  const rows = orders.map(order => {
    const buyer = order.buyer_name || order.customer_name || order.customer || '—';
    const style = order.style_no || order.style_number || order.style_number_code || '—';
    const po = order.po_number || order.order_number || order.purchase_order || '—';
    const quantity = Number(order.order_quantity || order.quantity || order.total_quantity || 0);
    const status = order.order_stage || order.status || '—';
    const cellStyle = 'padding:12px 14px;border-bottom:1px solid #e2e8f0;color:#334155;font-size:13px;';
    return `
      <tr>
        <td style="${cellStyle}">${escapeHomePopupValue(buyer)}</td>
        <td style="${cellStyle}">${escapeHomePopupValue(style)}</td>
        <td style="${cellStyle}">${escapeHomePopupValue(po)}</td>
        <td style="${cellStyle}text-align:right;font-weight:600;">${Number.isFinite(quantity) ? quantity.toLocaleString() : '0'}</td>
        <td style="${cellStyle}">${escapeHomePopupValue(formatHomePopupDate(order.est_pcd_date))}</td>
        <td style="${cellStyle}">${escapeHomePopupValue(formatHomePopupDate(order.fob_date))}</td>
        <td style="${cellStyle}">${escapeHomePopupValue(status)}</td>
      </tr>
    `;
  }).join('');
  const headerStyle = 'padding:11px 14px;border-bottom:1px solid #cbd5e1;color:#475569;font-size:11px;font-weight:700;text-align:left;text-transform:uppercase;white-space:nowrap;';

  popup.innerHTML = `
    <section role="dialog" aria-modal="true" aria-labelledby="homeSummaryPopupTitle" style="display:flex;flex-direction:column;width:min(900px,80vw);height:100%;overflow:hidden;border:1px solid #e2e8f0;border-radius:14px 0 0 14px;background:#fff;box-shadow:0 24px 60px rgba(15,23,42,.24);">
      <header style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:20px 24px;border-bottom:1px solid #e2e8f0;">
        <div>
          <h2 id="homeSummaryPopupTitle" style="margin:0;color:#10243d;font-size:20px;font-weight:700;">${escapeHomePopupValue(title)}</h2>
          <p style="margin:5px 0 0;color:#64748b;font-size:13px;">${orders.length.toLocaleString()} matching orders</p>
        </div>
        <button type="button" data-home-popup-close aria-label="Close details" style="width:36px;height:36px;border:0;border-radius:8px;background:#f1f5f9;color:#475569;font-size:22px;cursor:pointer;">&times;</button>
      </header>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 24px;border-bottom:1px solid #e2e8f0;">
        <span style="color:#64748b;font-size:13px;">Order details</span>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;">
          <button type="button" data-home-popup-export="excel" style="display:inline-flex;align-items:center;gap:8px;padding:9px 13px;border:0;border-radius:8px;background:#15803d;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">
            <i class="fas fa-file-excel" aria-hidden="true"></i> Excel
          </button>
          <button type="button" data-home-popup-export="pdf" style="display:inline-flex;align-items:center;gap:8px;padding:9px 13px;border:0;border-radius:8px;background:#b42318;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">
            <i class="fas fa-file-pdf" aria-hidden="true"></i> PDF
          </button>
          <button type="button" data-home-popup-export="doc" style="display:inline-flex;align-items:center;gap:8px;padding:9px 13px;border:0;border-radius:8px;background:#1d4ed8;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">
            <i class="fas fa-file-word" aria-hidden="true"></i> Word
          </button>
        </div>
      </div>
      <div style="overflow:auto;padding:0 24px 20px;">
        <table style="width:100%;min-width:760px;border-collapse:collapse;margin-top:12px;">
          <thead style="position:sticky;top:0;z-index:1;background:#f8fafc;">
            <tr>
              <th style="${headerStyle}">Buyer</th><th style="${headerStyle}">Style</th><th style="${headerStyle}">PO Number</th><th style="${headerStyle}text-align:right;">Quantity</th><th style="${headerStyle}">PCD</th><th style="${headerStyle}">FOB</th><th style="${headerStyle}">Status</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="7" style="padding:32px;text-align:center;color:#64748b;">No orders match this card.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
  `;

  popup.querySelector('[data-home-popup-close]').addEventListener('click', closeHomeSummaryPopup);
  popup.querySelectorAll('[data-home-popup-export]').forEach(button => {
    button.addEventListener('click', () => {
      exportHomeSummaryReport(button.dataset.homePopupExport, title, orders);
    });
  });
  popup.addEventListener('click', event => {
    if (event.target === popup) closeHomeSummaryPopup();
  });

  document.body.appendChild(popup);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', handleHomeSummaryPopupKeydown);
  popup.querySelector('[data-home-popup-close]').focus();
}

function getHomeSummaryDateRanges() {
  const now = new Date();
  const startOfThisWeek = new Date(now);
  startOfThisWeek.setDate(now.getDate() - now.getDay());
  startOfThisWeek.setHours(0, 0, 0, 0);
  const endOfThisWeek = new Date(startOfThisWeek);
  endOfThisWeek.setDate(startOfThisWeek.getDate() + 7);
  const endOfNextWeek = new Date(endOfThisWeek);
  endOfNextWeek.setDate(endOfThisWeek.getDate() + 7);
  return { now, startOfThisWeek, endOfThisWeek, endOfNextWeek };
}

function showHomeSummaryCardDetails(cardId) {
  const orders = Array.isArray(window.ordersData) ? window.ordersData : [];
  const { now, startOfThisWeek, endOfThisWeek, endOfNextWeek } = getHomeSummaryDateRanges();
  const inRange = (value, start, end) => {
    if (!value) return false;
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && date >= start && date < end;
  };

  const definitions = {
    homePendingToShip: {
      title: 'Pending to Ship',
      filter: order => order.order_stage === 'confirmed' &&
        (!order.shipped_date || new Date(order.shipped_date) > now)
    },
    homeActiveOrders: {
      title: 'Active Orders',
      filter: order => order.order_stage === 'confirmed'
    },
    homeDelayedQuantity: {
      title: 'Delayed Quantity',
      filter: order => order.order_stage === 'confirmed' && order.est_pcd_date &&
        new Date(order.est_pcd_date) < now
    },
    homeTotalConfirmed: {
      title: 'Total Confirmed',
      filter: order => order.order_stage === 'confirmed'
    },
    homeWeekShipments: {
      title: 'Shipments (Next 14 Days)',
      filter: order => order.order_stage === 'confirmed' &&
        [order.fob_date, order.est_pcd_date, order.shipped_date].some(date =>
          inRange(date, startOfThisWeek, endOfNextWeek)
        )
    },
    homeOverduePOs: {
      title: 'Overdue POs',
      filter: order => order.order_stage === 'confirmed' && order.est_pcd_date &&
        new Date(order.est_pcd_date) < now
    },
    homePCDsThisWeek: {
      title: 'PCDs This Week',
      filter: order => order.order_stage === 'confirmed' &&
        inRange(order.est_pcd_date, startOfThisWeek, endOfThisWeek)
    },
    homeMISPCD: {
      title: 'Missing PCD',
      filter: order => order.order_stage === 'confirmed' && !order.est_pcd_date
    }
  };
  const definition = definitions[cardId];
  if (!definition) return;

  let matchingOrders = orders.filter(definition.filter);
  if (cardId === 'homeWeekShipments' || cardId === 'homeOverduePOs') {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const next14Days = new Date(now);
    next14Days.setDate(next14Days.getDate() + 14);
    const ordersById = new Map(orders.map(order => [order.id, order]));
    const purchaseOrders = Array.isArray(window.purchaseOrdersData) ? window.purchaseOrdersData : [];
    matchingOrders = purchaseOrders.filter(purchaseOrder => {
      const styleOrder = ordersById.get(purchaseOrder.style_order_id);
      if (!styleOrder || styleOrder.order_stage !== 'confirmed' || styleOrder.shipped_date) return false;
      if (!purchaseOrder.ex_factory_date) return false;
      const shipmentDate = cardId === 'homeWeekShipments'
        ? purchaseOrder.ex_factory_date
        : purchaseOrder.fob_date;
      if (!shipmentDate) return false;
      const scheduledDate = new Date(`${String(shipmentDate).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(scheduledDate.getTime())) return false;
      return cardId === 'homeWeekShipments'
        ? scheduledDate >= now && scheduledDate < next14Days
        : scheduledDate < now;
    }).map(purchaseOrder => {
      const styleOrder = ordersById.get(purchaseOrder.style_order_id);
      return {
        ...styleOrder,
        ...purchaseOrder,
        order_quantity: Number(purchaseOrder.total_quantity) || 0
      };
    });
  }
  openHomeSummaryPopup(definition.title, matchingOrders);
}

function initializeHomeSummaryCards() {
  const summaryContainer = document.querySelector('.summary-cards-container');
  if (!summaryContainer) return;

  summaryContainer.querySelectorAll(':scope > div').forEach(card => {
    const metric = card.querySelector('[id^="home"]');
    if (!metric) return;
    card.dataset.homeSummaryCard = metric.id;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-haspopup', 'dialog');
    card.style.cursor = 'pointer';
  });

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : event.target.parentElement;
    const card = target?.closest('.summary-cards-container [data-home-summary-card]');
    if (!card) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showHomeSummaryCardDetails(card.dataset.homeSummaryCard);
  }, true);

  document.addEventListener('keydown', event => {
    const target = event.target instanceof Element ? event.target : event.target.parentElement;
    const card = target?.closest('.summary-cards-container [data-home-summary-card]');
    if (!card || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    showHomeSummaryCardDetails(card.dataset.homeSummaryCard);
  }, true);
}

initializeHomeSummaryCards();
window.closeHomeSummaryPopup = closeHomeSummaryPopup;
window.showMISPCDPopup = () => showHomeSummaryCardDetails('homeMISPCD');
window.showDelayedQuantityPopup = () => showHomeSummaryCardDetails('homeDelayedQuantity');
window.showWeekShipmentsPopup = () => showHomeSummaryCardDetails('homeWeekShipments');
window.showOverduePOsPopup = () => showHomeSummaryCardDetails('homeOverduePOs');
window.showPCDsThisWeekPopup = () => showHomeSummaryCardDetails('homePCDsThisWeek');
