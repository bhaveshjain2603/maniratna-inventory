import { sortVoucherItemsPlainFirst, weightBreakdownCards } from "./voucherItems";

const escapeHtml = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );
const fixed = (value, digits) => Number(value || 0).toFixed(digits);

export const exportFactoryVoucherPdf = (voucher, purchase = false) => {
  const stoneLess = voucher.stoneLess !== false;
  const headers = [
    "Sl. No.",
    "Product Code",
    ...(purchase ? ["Category"] : []),
    "Gross Weight",
    ...(stoneLess ? ["Stone Weight"] : []),
    "Net Weight",
    ...(purchase ? [] : ["Percentage (%)", "Fine Weight"]),
    ...(stoneLess ? ["Stone Amount"] : []),
  ];
  const rows = sortVoucherItemsPlainFirst(voucher.items || [])
    .map(
      (item, index) =>
        `<tr><td>${index + 1}</td><td class="product-code">${escapeHtml(item.factoryTagNumber || item.productCode)}</td>${purchase ? `<td>${escapeHtml(item.category || "—")}</td>` : ""}<td>${fixed(item.grossWeight, 3)}</td>${stoneLess ? `<td>${fixed(item.stoneWeight, 3)}</td>` : ""}<td>${fixed(stoneLess ? item.netWeight : item.grossWeight, 3)}</td>${purchase ? "" : `<td>${item.percentage == null ? "—" : `${fixed(item.percentage, 2)}%`}</td><td>${item.percentage == null ? "—" : fixed(item.fineWeight, 3)}</td>`}${stoneLess ? `<td class="stone-amount">${item.stoneAmount == null ? "—" : `₹${fixed(item.stoneAmount, 2)}`}</td>` : ""}</tr>`,
    )
    .join("");
  const totals = voucher.totals || {};
  let html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(voucher.factoryVoucherNumber)}</title><style>
    @page{size:A4 portrait;margin:16mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#202a39;margin:0}header{text-align:center;border-bottom:3px solid #c9a34a;padding:0 0 15px;margin-bottom:22px}h1{font-size:25px;letter-spacing:2px;margin:0;color:#14243d}h2{font-size:15px;letter-spacing:3px;color:#b18b35;margin:8px 0}header p{margin:4px;color:#777}.details{display:grid;grid-template-columns:1fr 1fr;gap:9px 20px;margin-bottom:20px}.details strong{color:#14243d}table{width:100%;border-collapse:collapse;font-size:10px}thead{display:table-header-group}th{background:#14243d;color:#fff;padding:8px 4px;text-align:center}td{border-bottom:1px solid #ddd;padding:8px 4px;text-align:center}.product-code{text-align:left;padding-left:10px}.stone-amount{text-align:right;padding-right:10px}tr{break-inside:avoid}.summary{margin:20px 0 24px auto;width:58%;border-top:2px solid #c9a34a;padding-top:12px}.summary div{display:flex;justify-content:space-between;padding:4px 0}.signatures{display:flex;justify-content:space-between;margin-top:65px}.signatures span{border-top:1px solid #555;width:38%;text-align:center;padding-top:8px}.footer{text-align:center;margin-top:30px;color:#777} @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    </style></head><body><header><h1>MANIRATNA JEWELS</h1><h2>${purchase ? "FACTORY PURCHASE VOUCHER" : "FACTORY RETURN VOUCHER"}</h2><p>Jewellery That Speaks Your Style.</p></header><section class="details"><div><strong>Voucher Number:</strong> ${escapeHtml(voucher.factoryVoucherNumber)}</div><div><strong>Voucher Date:</strong> ${escapeHtml(new Date(voucher.voucherDate).toLocaleDateString("en-IN"))}</div><div><strong>Factory:</strong> ${escapeHtml(voucher.factorySnapshot?.name || "—")}</div><div><strong>Contact:</strong> ${escapeHtml(voucher.factorySnapshot?.phone || "—")}</div>${voucher.factorySnapshot?.address ? `<div style="grid-column:1/-1"><strong>Address:</strong> ${escapeHtml(voucher.factorySnapshot.address)}</div>` : ""}</section><table><thead><tr>${headers.map((header) => `<th>${header}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table><section class="summary"><div><span>Total Products</span><strong>${totals.totalProducts || 0}</strong></div><div><span>Total Gross Weight</span><strong>${fixed(totals.totalGrossWeight, 3)} g</strong></div>${stoneLess ? `<div><span>Total Stone Weight</span><strong>${fixed(totals.totalStoneWeight, 3)} g</strong></div>` : ""}<div><span>Total Net Weight</span><strong>${fixed(stoneLess ? totals.totalNetWeight : totals.totalGrossWeight, 3)} g</strong></div><div><span>Total Fine Weight</span><strong>${fixed(totals.totalFineWeight, 3)} g</strong></div>${stoneLess ? `<div><span>Total Stone Amount</span><strong>₹${fixed(totals.totalStoneAmount, 2)}</strong></div>` : ""}</section><section class="signatures"><span>Authorized Signature</span><span>Factory Representative Signature</span></section><footer class="footer">Thank you for choosing MANIRATNA JEWELS<br>Jewellery That Speaks Your Style.</footer><script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`;
  if (purchase) {
    html = html.replace('</style>', '.product-code{text-align:center;padding-left:4px}</style>');
    html = html.replace(/<div><span>Total Fine Weight<\/span><strong>[^<]*<\/strong><\/div>/, "");
    const cards = weightBreakdownCards(voucher.items, stoneLess)
      .map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${fixed(value, 3)} g</strong></div>`).join("");
    html = html.replace('<section class="summary">', `<section class="summary">${cards}`);
  }
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
};
