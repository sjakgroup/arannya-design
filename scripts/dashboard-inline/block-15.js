
    // Expose jsPDF to global scope for autoTable
    document.addEventListener('DOMContentLoaded', function() {
      if (typeof window.jspdf !== 'undefined') {
        window.jsPDF = window.jspdf.jsPDF;
        // Expose autoTable to global scope
        if (window.jspdf.autoTable) {
          window.autoTable = window.jspdf.autoTable;
        }
      } else {
        console.error('jsPDF not loaded correctly');
      }
    });
  