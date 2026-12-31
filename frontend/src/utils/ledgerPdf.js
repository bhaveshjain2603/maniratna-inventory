const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export function exportLedgerPdf({ type, statement, issued, received, issuedHeaders, receivedHeaders, issuedTitle = "ISSUED", receivedTitle = "RECEIVED", issuedTotal, receivedTotal, balances }) {
  const cells = (row) => row.map((value) => "<td>" + escapeHtml(value) + "</td>").join("");
  const headings = (headers) => headers.map((h) => "<th>" + escapeHtml(h) + "</th>").join("");
  const gap = '<td class="gap"></td>';
  const blank = (n) => '<td colspan="' + n + '"></td>';
  const sideBySide = `<table class="paired"><thead><tr><th colspan="${issuedHeaders.length}">${escapeHtml(issuedTitle)}</th><th class="gap"></th><th colspan="${receivedHeaders.length}">${escapeHtml(receivedTitle)}</th></tr>
    <tr>${headings(issuedHeaders)}<th class="gap"></th>${headings(receivedHeaders)}</tr></thead><tbody>
    ${Array.from({ length: Math.max(issued.length, received.length, 1) }, (_, i) => "<tr>" +
      (issued[i] ? cells(issued[i]) : !issued.length && i === 0 ? '<td colspan="' + issuedHeaders.length + '">No entries</td>' : blank(issuedHeaders.length)) + gap +
      (received[i] ? cells(received[i]) : !received.length && i === 0 ? '<td colspan="' + receivedHeaders.length + '">No entries</td>' : blank(receivedHeaders.length)) + "</tr>").join("")}
    </tbody><tfoot><tr>${issuedTotal ? cells(issuedTotal) : blank(issuedHeaders.length)}${gap}${receivedTotal ? cells(receivedTotal) : blank(receivedHeaders.length)}</tr></tfoot></table>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Maniratna Jewels Ledger</title><style>
    @page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}
    body{font:12px Arial,sans-serif;color:#202a39;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    header{text-align:center;border-bottom:3px solid #c9a34a;padding:0 0 15px;margin-bottom:22px}
    h1{font-size:25px;letter-spacing:2px;margin:0;color:#14243d}
    h2{font-size:15px;letter-spacing:3px;color:#b18b35;margin:8px 0}
    header p,footer{color:#777}header p{margin:4px}
    .details{display:grid;grid-template-columns:1fr 1fr;gap:9px 20px;margin-bottom:20px}
    .details strong,h3{color:#14243d}h3{font-size:13px;letter-spacing:1px;margin:16px 0 7px}
    table{width:100%;border-collapse:collapse;font-size:10px}
    .paired{table-layout:auto;font-size:8px}
    .paired th,.paired td{padding:5px 2px;overflow-wrap:anywhere}
    .paired .gap{width:8px;min-width:8px;padding:0;background:white;border:0}
    .paired tfoot{display:table-row-group}
    thead{display:table-header-group}th{background:#14243d;color:white;padding:8px 4px;text-align:center}
    td{border-bottom:1px solid #ddd;padding:7px 4px;text-align:center}
    tfoot td{font-weight:bold;border-top:2px solid #c9a34a;background:#f5f3ed}
    tr{break-inside:avoid}.summary{margin:20px 0 24px auto;width:65%;border-top:2px solid #c9a34a;padding-top:10px;break-inside:avoid}
    .summary div{display:flex;justify-content:space-between;padding:4px 0}
    .note{font-size:10px;color:#666}footer{text-align:center;margin-top:30px}
    </style></head><body><header><h1>MANIRATNA JEWELS</h1><h2>${escapeHtml(type.toUpperCase())} LEDGER</h2>
    <p>Jewellery That Speaks Your Style.</p></header>
    <section class="details"><div><strong>Party:</strong> ${escapeHtml(statement.account.name)}</div>
    <div><strong>Contact:</strong> ${escapeHtml(statement.account.phone || "—")}</div>
    <div><strong>From:</strong> ${escapeHtml(statement.from)}</div><div><strong>To:</strong> ${escapeHtml(statement.to)}</div></section>
    ${sideBySide}
    <section class="summary"><h3>Balances</h3>${balances.map(([label, values]) =>
      "<div><strong>" + escapeHtml(label) + "</strong></div>" + values.map(([key, value]) =>
        "<div><span>" + escapeHtml(key) + "</span><strong>" + escapeHtml(value) + "</strong></div>").join("")).join("")}
    <p class="note">Positive = payable to party. Negative = receivable from party.</p></section>
    <footer>Thank you for choosing MANIRATNA JEWELS<br>Jewellery That Speaks Your Style.</footer>
    <script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}
