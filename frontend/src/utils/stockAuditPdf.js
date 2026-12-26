const escapeHtml = (value = '') => String(value ?? '').replace(
  /[&<>"']/g,
  (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
);
const grams = (value) => `${Number(value || 0).toFixed(3)} g`;
const date = (value) => value ? new Date(value).toLocaleDateString('en-IN') : '—';

export const exportStockAuditPdf = ({ audit, items = [], events = [], summary }, existingWindow = null) => {
  const status = (item) => item.disposition || (item.scannedAt ? (item.expected ? 'Verified' : 'Unexpected') : 'Pending');
  const sortedItems = [...items].sort((a, b) =>
    String(a.category || '').localeCompare(String(b.category || ''), 'en', { sensitivity: 'base' }) ||
    String(a.productCode || '').localeCompare(String(b.productCode || ''), 'en', { numeric: true, sensitivity: 'base' }),
  );
  const rows = sortedItems.map((item, index) => `<tr>
    <td>${index + 1}</td><td class="code">${escapeHtml(item.productCode)}</td>
    <td class="code">${escapeHtml(item.factoryTagNumber || '—')}</td><td>${escapeHtml(item.category)}</td>
    <td>${grams(item.gross)}</td><td>${grams(item.stone)}</td><td>${grams(item.net)}</td>
    <td>${escapeHtml(status(item))}</td><td class="code">${escapeHtml([item.resolution, item.remarks, item.movement?.reference].filter(Boolean).join(' · ') || '—')}</td>
  </tr>`).join('');
  const detail = (label, value) => `<div><strong>${label}:</strong> ${escapeHtml(value || '—')}</div>`;
  const total = (label, value) => `<div><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(audit.auditNumber)}</title><style>
    @page{size:A4 portrait;margin:16mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#202a39;margin:0}
    header{text-align:center;border-bottom:3px solid #c9a34a;padding:0 0 15px;margin-bottom:22px}
    h1{font-size:25px;letter-spacing:2px;margin:0;color:#14243d}h2{font-size:15px;letter-spacing:3px;color:#b18b35;margin:8px 0}
    header p{margin:4px;color:#777}.details{display:grid;grid-template-columns:1fr 1fr;gap:9px 20px;margin-bottom:20px}
    .details strong{color:#14243d}table{width:100%;border-collapse:collapse;font-size:9px}
    thead{display:table-header-group}th{background:#14243d;color:#fff;padding:8px 3px;text-align:center}
    td{border-bottom:1px solid #ddd;padding:7px 3px;text-align:center}.code{text-align:left;padding-left:5px}
    tr{break-inside:avoid}.summary{margin:20px 0 24px auto;width:58%;border-top:2px solid #c9a34a;padding-top:12px}
    .summary div{display:flex;justify-content:space-between;padding:4px 0}.signatures{display:flex;justify-content:space-between;margin-top:65px}
    .signatures span{border-top:1px solid #555;width:38%;text-align:center;padding-top:8px}.footer{text-align:center;margin-top:30px;color:#777}
    h3{color:#14243d;margin:20px 0 8px}.exceptions p{border-bottom:1px solid #ddd;padding:5px 0;margin:0}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style></head><body>
    <header><h1>MANIRATNA JEWELS</h1><h2>STOCK AUDIT REPORT</h2><p>Jewellery That Speaks Your Style.</p></header>
    <section class="details">${detail('Audit Number', audit.auditNumber)}${detail('Audit Date', date(audit.auditDate))}
      ${detail('Audit Type', audit.auditType)}${detail('Status', audit.status)}
      ${detail('Category', audit.category || 'All applicable categories')}${detail('Conducted By', audit.conductorName)}
      ${audit.remarks ? `<div style="grid-column:1/-1"><strong>Remarks:</strong> ${escapeHtml(audit.remarks)}</div>` : ''}
    </section>
    <table><thead><tr>${['Sl. No.', 'Inventory ID', 'Factory Tag', 'Category', 'Gross', 'Stone', 'Net', 'Status', 'Remarks'].map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <section class="summary">
      ${total('Expected Products', summary.expected)}${total('Verified Products', summary.verified)}
      ${total('Missing Products', summary.missing)}${total('Unexpected Products', summary.unexpected)}
      ${total('Moved During Audit', summary.moved)}${total('Weight Mismatches', summary.mismatches)}
      ${total('Accuracy', `${summary.accuracy}%`)}
      ${total('Expected Gross Weight', grams(summary.expectedWeight?.gross))}
      ${total('Verified Gross Weight', grams(summary.verifiedWeight?.gross))}
      ${total('Expected Stone Weight', grams(summary.expectedWeight?.stone))}
      ${total('Verified Stone Weight', grams(summary.verifiedWeight?.stone))}
      ${total('Expected Net Weight', grams(summary.expectedWeight?.net))}
      ${total('Verified Net Weight', grams(summary.verifiedWeight?.net))}
    </section>
    ${events.length ? `<section class="exceptions"><h3>Scan Exceptions</h3>${events.map((e) => `<p>${escapeHtml(e.code)} · ${escapeHtml(e.reason)} · ${escapeHtml(e.remarks || '—')}</p>`).join('')}</section>` : ''}
    <section class="signatures"><span>Conducted By</span><span>Authorized Signature</span></section>
    <footer class="footer">MANIRATNA JEWELS<br>Jewellery That Speaks Your Style.</footer>
    <script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`;
  const printWindow = existingWindow || window.open('', '_blank');
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
};
