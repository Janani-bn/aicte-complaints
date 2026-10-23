import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const downloadCSV = (columns, rows, filename) => {
  const escape = (val) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [
    columns.map(c => escape(c.header)).join(','),
    ...rows.map(row => columns.map(c => escape(row[c.key])).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

export const downloadPDF = (title, columns, rows, filename) => {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(14);
  doc.setTextColor(30, 27, 75);
  doc.text(`AICTE Complaint Dashboard — ${title}`, 14, 15);
  doc.setFontSize(8);
  doc.setTextColor(100);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);
  autoTable(doc, {
    startY: 28,
    head: [columns.map(c => c.header)],
    body: rows.map(row => columns.map(c => String(row[c.key] ?? '—'))),
    styles: { fontSize: 7.5, cellPadding: 3 },
    headStyles: { fillColor: [30, 27, 75], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 255] },
    margin: { left: 14, right: 14 },
  });
  doc.save(filename);
};
