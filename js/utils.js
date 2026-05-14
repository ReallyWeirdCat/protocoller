// src/js/utils.js
/**
 * Utility functions: timers, ID generation, base64 conversion, PDF export.
 */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

function formatTime(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function exportToPdf(result) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 20;
  doc.setFontSize(18);
  doc.text(`Protocol: ${result.protocolName}`, 14, y);
  y += 10;
  doc.setFontSize(12);
  doc.text(`Date: ${new Date(result.date).toLocaleString()}`, 14, y);
  y += 10;
  doc.text(`Status: ${result.overallStatus}`, 14, y);
  y += 10;

  result.actions.forEach((action, idx) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(14);
    doc.text(`${idx + 1}. ${action.name} (${action.status}) - ${formatTime(action.elapsed)}`, 14, y);
    y += 8;
    if (action.checklist && action.checklist.length > 0) {
      action.checklist.forEach(item => {
        doc.setFontSize(10);
        doc.text(`   - ${item}`, 18, y);
        y += 6;
      });
    }
    if (action.photo) {
      doc.addImage(action.photo, 'JPEG', 14, y, 40, 30);
      y += 35;
    }
    y += 4;
  });

  if (result.comments) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.text('Comments:', 14, y);
    y += 6;
    doc.setFontSize(10);
    const splitComments = doc.splitTextToSize(result.comments, 180);
    doc.text(splitComments, 14, y);
  }

  doc.save(`protocol-${result.id}.pdf`);
}
