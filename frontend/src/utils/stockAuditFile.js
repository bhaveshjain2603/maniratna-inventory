// Render the report to A4 pages and package the pages as a PDF for sharing.
export const createStockAuditFile = async ({ audit, items = [], events = [], summary }) => {
  const width = 794, height = 1123, scale = 2;
  const pages = [];
  let ctx, y;
  const newPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width * scale; canvas.height = height * scale;
    ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
    pages.push(canvas);
    ctx.textAlign = 'center'; ctx.fillStyle = '#14243d'; ctx.font = 'bold 25px Arial';
    ctx.fillText('MANIRATNA JEWELS', width / 2, 53);
    ctx.fillStyle = '#b18b35'; ctx.font = 'bold 15px Arial'; ctx.fillText('STOCK AUDIT REPORT', width / 2, 78);
    ctx.fillStyle = '#777'; ctx.font = '12px Arial'; ctx.fillText('Jewellery That Speaks Your Style.', width / 2, 97);
    ctx.fillStyle = '#c9a34a'; ctx.fillRect(32, 112, width - 64, 3);
    ctx.textAlign = 'left'; y = 140;
  };
  const text = (value, x, at, size = 11, color = '#202a39', bold = false) => {
    ctx.font = `${bold ? 'bold ' : ''}${size}px Arial`; ctx.fillStyle = color;
    ctx.fillText(String(value ?? '—'), x, at);
  };
  const line = () => { ctx.fillStyle = '#ddd'; ctx.fillRect(32, y, width - 64, 1); };
  const ensure = (space) => { if (y + space > height - 45) newPage(); };
  const header = () => {
    ensure(27); ctx.fillStyle = '#14243d'; ctx.fillRect(32, y, width - 64, 25);
    ['No.', 'Inventory ID', 'Factory Tag', 'Category', 'Gross', 'Stone', 'Net', 'Status'].forEach((h, i) =>
      text(h, [39, 72, 200, 322, 445, 512, 579, 646][i], y + 17, 10, '#fff', true));
    y += 25;
  };
  newPage();
  const date = audit.auditDate ? new Date(audit.auditDate).toLocaleDateString('en-IN') : '—';
  text(`Audit Number: ${audit.auditNumber}`, 32, y, 12, '#14243d', true);
  text(`Audit Date: ${date}`, 410, y, 12); y += 20;
  text(`Audit Type: ${audit.auditType}`, 32, y, 12); text(`Status: ${audit.status}`, 410, y, 12); y += 20;
  text(`Conducted By: ${audit.conductorName || '—'}`, 32, y, 12); y += 24;
  header();
  const sorted = [...items].sort((a, b) => String(a.category || '').localeCompare(String(b.category || ''), 'en', { sensitivity: 'base' }) ||
    String(a.productCode || '').localeCompare(String(b.productCode || ''), 'en', { numeric: true, sensitivity: 'base' }));
  sorted.forEach((item, i) => {
    if (y + 23 > height - 45) { newPage(); header(); }
    const values = [i + 1, item.productCode, item.factoryTagNumber, item.category, ...['gross', 'stone', 'net'].map((k) => Number(item[k] || 0).toFixed(3)),
      item.disposition || (item.scannedAt ? (item.expected ? 'Verified' : 'Unexpected') : 'Pending')];
    values.forEach((v, col) => {
      const x = [39, 72, 200, 322, 445, 512, 579, 646][col];
      const max = [30, 123, 117, 120, 63, 63, 63, 110][col];
      ctx.font = '10px Arial';
      let label = String(v ?? '—');
      while (label.length > 1 && ctx.measureText(label).width > max) label = label.slice(0, -2) + '…';
      text(label, x, y + 15, 10);
    });
    y += 22; line();
  });
  y += 20; ensure(180);
  text('Audit Summary', 32, y, 15, '#14243d', true); y += 20;
  for (const [label, value] of [
    ['Expected', summary.expected], ['Verified', summary.verified], ['Missing', summary.missing],
    ['Unexpected', summary.unexpected], ['Accuracy', `${summary.accuracy}%`],
    ['Expected gross', `${Number(summary.expectedWeight?.gross || 0).toFixed(3)} g`],
    ['Verified gross', `${Number(summary.verifiedWeight?.gross || 0).toFixed(3)} g`],
  ]) { ensure(18); text(label, 32, y); text(value, 220, y, 11, '#14243d', true); y += 18; }
  for (const e of events) { ensure(20); text(`${e.code} · ${e.reason} · ${e.remarks || ''}`, 32, y); y += 18; }
  y += 38; ensure(50); text('Conducted By', 32, y, 12); text('Authorized Signature', 480, y, 12);
  const encoder = new TextEncoder();
  const chunks = [], offsets = [0]; let length = 0;
  const add = (part) => { const bytes = typeof part === 'string' ? encoder.encode(part) : part; chunks.push(bytes); length += bytes.length; };
  const object = (id, body) => { offsets[id] = length; add(`${id} 0 obj\n`); add(body); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < pages.length; i++) {
    const id = 3 + i * 3;
    const jpeg = await new Promise((resolve) => pages[i].toBlob(resolve, 'image/jpeg', 0.92));
    if (!jpeg) throw new Error('Unable to render PDF page');
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    offsets[id + 1] = length; add(`${id + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width * scale} /Height ${height * scale} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`);
    add(bytes); add('\nendstream\nendobj\n');
    const command = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
    object(id + 2, `<< /Length ${command.length} >>\nstream\n${command}\nendstream`);
  }
  const xref = length;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) add(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
};
