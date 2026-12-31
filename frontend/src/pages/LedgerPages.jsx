import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../utils/api";
import { exportLedgerPdf } from "../utils/ledgerPdf";

const dimensions = ["gold", "stone", "cash"];
const labels = { gold: "Fine gold", stone: "Stone amount", cash: "Cash" };
const zero = () => ({ gold: 0, stone: 0, cash: 0 });
const money = (n) =>
  "₹" +
  (Number(n || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const display = (key, n) =>
  key === "gold"
    ? (Number(n || 0) / 1000).toLocaleString("en-IN", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 6,
        useGrouping: false,
      }) + " g"
    : money(n);
const today = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (key) => parts.find((p) => p.type === key).value;
  return [part("year"), part("month"), part("day")].join("-");
};
const currentYear = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === "year").value);
  const month = Number(parts.find((p) => p.type === "month").value);
  return year - (month < 4 ? 1 : 0);
};
const yearLabel = (year) => year + "–" + String(Number(year) + 1).slice(-2);
const panel = "rounded-xl bg-white p-4 shadow-sm sm:p-5";
const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white p-2.5";
const button =
  "rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-100 disabled:opacity-50";
const primary =
  "rounded-lg bg-matte-black px-4 py-2 text-white disabled:opacity-50";
const errorMessage = (e) =>
  e.response?.data?.message || "Unable to complete the ledger request";
const dateText = (date) =>
  new Date(date).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" });

function Header({ title, children }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <Link to="/ledger" className="text-sm text-gray-500">
          Ledger
        </Link>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </header>
  );
}

function useAccounts(type, revision = 0) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get("/ledger/accounts", { params: { type } })
      .then(({ data }) => {
        if (active) setAccounts(data.accounts);
      })
      .catch((e) => active && toast.error(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [type, revision]);
  return { accounts, loading };
}

export function LedgerDashboard() {
  const [revision, setRevision] = useState(0);
  const { accounts, loading } = useAccounts(undefined, revision);
  const [periods, setPeriods] = useState([]);
  const [year, setYear] = useState(String(currentYear()));
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [legacyType, setLegacyType] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .get("/ledger/periods")
      .then(({ data }) => setPeriods(data.periods))
      .catch((e) => toast.error(errorMessage(e)));
  }, []);
  const totals = accounts.reduce(
    (sum, a) => {
      dimensions.forEach((k) => {
        sum.receivable[k] += Math.max(0, -(a.balance[k] || 0));
        sum.payable[k] += Math.max(0, a.balance[k] || 0);
      });
      return sum;
    },
    { receivable: zero(), payable: zero() },
  );
  const run = async () => {
    setBusy(true);
    try {
      if (action === "import") {
        const { data } = await api.post("/ledger/import", {
          from,
          to,
          legacyPurchaseType: legacyType,
        });
        toast.success(data.imported + " vouchers posted");
        if (data.missingParty)
          toast.error(
            data.missingParty +
              " vouchers skipped because their party is missing",
          );
        setRevision((n) => n + 1);
      } else {
        const closed = action === "close";
        await api.put("/ledger/periods/" + year, { closed });
        const { data } = await api.get("/ledger/periods");
        setPeriods(data.periods);
        toast.success(
          closed ? "Financial year closed" : "Financial year reopened",
        );
      }
      setAction("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Header title="Ledger dashboard">
        <Link className={primary} to="/ledger/entries">
          Add entry
        </Link>
        <Link className={button} to="/ledger/opening">
          Opening balance
        </Link>
      </Header>
      {["receivable", "payable"].map((side) => (
        <section key={side} className={panel}>
          <h2 className="mb-3 text-lg font-semibold">
            {side === "receivable"
              ? "Receivable from parties"
              : "Payable to parties"}
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {dimensions.map((k) => (
              <div key={k} className="rounded-lg bg-gray-50 p-3">
                <p className="text-sm text-gray-600">{labels[k]}</p>
                <strong>{display(k, totals[side][k])}</strong>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className={panel}>
        <h2 className="mb-3 text-lg font-semibold">Party ledgers</h2>
        <div className="flex flex-wrap gap-3">
          <Link className={button} to="/ledger/customers">
            Customer ledger
          </Link>
          <Link className={button} to="/ledger/factories">
            Factory ledger
          </Link>
        </div>
        {loading ? (
          <p className="mt-4">Loading accounts…</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-matte-black text-white">
                <tr>
                  {[
                    "Party",
                    "Type",
                    ...dimensions.map((k) => labels[k]),
                    "Statement",
                  ].map((l) => (
                    <th key={l} className="p-3 text-left">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {accounts
                  .filter((a) => a.account)
                  .map((a) => (
                    <tr key={a.partyType + a.party} className="border-b">
                      <td className="p-3">{a.name}</td>
                      <td>{a.partyType}</td>
                      {dimensions.map((k) => (
                        <td key={k} className="px-3">
                          {display(k, a.balance[k])}
                        </td>
                      ))}
                      <td>
                        <Link
                          className="text-amber-700 underline"
                          to={
                            "/ledger/" +
                            (a.partyType === "Customer"
                              ? "customers"
                              : "factories") +
                            "?party=" +
                            a.party
                          }
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!accounts.some((a) => a.account) && (
              <p className="p-4 text-gray-500">No ledger postings yet.</p>
            )}
          </div>
        )}
      </section>
      <section className={panel}>
        <h2 className="text-lg font-semibold">
          Financial years and historical entries
        </h2>
        <p className="my-2 text-sm text-gray-600">
          Import finalized vouchers once for a date range. Check opening
          balances and settlement types before importing.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            Financial year starting
            <input
              className={field}
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
          </label>
          <button
            className={button}
            onClick={() =>
              setAction(
                periods.find((p) => p.year === year)?.closed ? "open" : "close",
              )
            }
          >
            {periods.find((p) => p.year === year)?.closed
              ? "Reopen year"
              : "Close year"}
          </button>
          <button className={button} onClick={() => setAction("import")}>
            Import vouchers
          </button>
        </div>
      </section>
      {action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className={panel + " w-full max-w-md space-y-3"}
          >
            <h2 className="text-xl font-bold">
              {action === "import"
                ? "Import historical vouchers"
                : (action === "close" ? "Close " : "Reopen ") + yearLabel(year)}
            </h2>
            {action === "import" ? (
              <>
                <label className="block">
                  From
                  <input
                    type="date"
                    className={field}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label className="block">
                  To
                  <input
                    type="date"
                    className={field}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
                <label className="block">
                  Settlement for older purchases without a type
                  <select
                    className={field}
                    value={legacyType}
                    onChange={(e) => setLegacyType(e.target.value)}
                  >
                    <option value="">Select if applicable</option>
                    <option>Outright</option>
                    <option>Manufacturing</option>
                  </select>
                </label>
                <p className="text-sm text-gray-600">
                  Already posted vouchers are skipped. Older outright purchase
                  values may be incomplete.
                </p>
              </>
            ) : (
              <p>
                {action === "close"
                  ? "Posting in this financial year will be blocked."
                  : "Posting in this financial year will be allowed."}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button className={button} onClick={() => setAction("")}>
                Cancel
              </button>
              <button
                className={primary}
                disabled={busy || (action === "import" && (!from || !to))}
                onClick={run}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const issuedHeaders = [
  "Sl. No.",
  "Date",
  "G. Wt. (g)",
  "St. Wt. (g)",
  "Tag Less (g)",
  "N. Wt. (g)",
  "%",
  "Fine Wt. (g)",
  "St. Amt. (₹)",
];
const receivedHeaders = [
  "Sl. No.",
  "Date",
  "Wt. (g)",
  "%",
  "Fine Wt. (g)",
  "St. Amt. (₹)",
];
const grams = (n) => Number(n || 0).toFixed(3);
const fineGrams = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 6,
    useGrouping: false,
  });
function sheetEntries(entries, issued, partyType) {
  return entries
    .filter((e) => {
      if (e.type === "Opening balance") return false;
      if (
        e.sourceType === "Manual" &&
        ["Gold issued", "Gold received"].includes(e.type)
      ) {
        const usesIssuedLayout =
          partyType === "Factory"
            ? e.type === "Gold received"
            : e.type === "Gold issued";
        return issued === usesIssuedLayout;
      }
      const isIssued =
        e.gold < 0 || (e.sourceType === "Sales" && e.salesGroups?.length);
      return issued === isIssued;
    })
    .flatMap((e) =>
      issued && e.sourceType === "Sales" && e.salesGroups?.length
        ? e.salesGroups.map((g, index) => ({
            entry: {
              ...e,
              gold: -g.fine * 1000,
              weights: g,
              percentage: g.percentage,
            },
            group: g,
            index,
          }))
        : [{ entry: e }],
    );
}
function goldSheet(entries, issued, partyType) {
  return sheetEntries(entries, issued, partyType).map(
    ({ entry: e, group }, i) => {
      const fine = Math.abs(e.gold) / 1000;
      const w = e.weights || {};
      const net = w.net ?? fine;
      const pct = e.percentage ?? (net ? (fine / net) * 100 : 0);
      return [
        i + 1,
        dateText(e.date) + (group ? " · " + group.category : ""),
        ...(issued
          ? [
              w.gross == null ? "—" : grams(w.gross),
              w.stone == null ? "—" : grams(w.stone),
              w.tag == null ? "—" : grams(w.tag),
              w.net == null ? "—" : grams(w.net),
              w.net == null ? "—" : pct.toFixed(2),
            ]
          : [grams(net), pct.toFixed(2)]),
        fineGrams(fine),
        (issued && w.stone != null
          ? Number(w.stone) * 1000
          : Math.abs(e.stone || 0) / 100
        ).toFixed(2),
      ];
    },
  );
}
function sheetTotals(rows, issued) {
  const sum = (index) =>
    grams(rows.reduce((total, row) => total + (Number(row[index]) || 0), 0));
  const amount = (index) =>
    rows
      .reduce((total, row) => total + (Number(row[index]) || 0), 0)
      .toFixed(2);
  const fineTotal = (index) =>
    fineGrams(
      rows.reduce((total, row) => total + (Number(row[index]) || 0), 0),
    );
  return issued
    ? ["Total", "", sum(2), sum(3), sum(4), sum(5), "", fineTotal(7), amount(8)]
    : ["Total", "", sum(2), "", fineTotal(4), amount(5)];
}
function printLedger(type, statement) {
  const issued = goldSheet(statement.entries, true, type);
  const received = goldSheet(statement.entries, false, type);
  const factory = type === "Factory";
  const balances = [
    ["Opening balance", statement.opening],
    ["Closing balance", statement.closing],
  ].map(([label, values]) => [
    label,
    dimensions.map((key) => [labels[key], display(key, values[key])]),
  ]);
  const moneyRows = statement.entries
    .filter((e) => e.stone || e.cash || e.type === "Opening balance")
    .map((e) => [
      dateText(e.date),
      e.type,
      e.type === "Opening balance" ? display("gold", e.gold) : "—",
      display("stone", e.stone),
      display("cash", e.cash),
    ]);
  if (
    !exportLedgerPdf({
      type,
      statement,
      issued,
      received,
      issuedHeaders: factory ? receivedHeaders : issuedHeaders,
      receivedHeaders: factory ? issuedHeaders : receivedHeaders,
      issuedTitle: factory ? "RECEIVED" : "ISSUED",
      receivedTitle: factory ? "ISSUED" : "RECEIVED",
      issuedTotal: sheetTotals(issued, true),
      receivedTotal: sheetTotals(received, false),
      balances,
      moneyRows,
    })
  ) {
    toast.error("Allow pop-ups to print the ledger PDF");
  }
}
function SalesFineInput({ value, max, onSave }) {
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(value);
  }, [value]);
  const save = async () => {
    if (draft === value) return;
    if (
      draft === "" ||
      !Number.isFinite(Number(draft)) ||
      Number(draft) < 0 ||
      Number(draft) > max
    ) {
      setDraft(value);
      toast.error("Enter a fine weight between zero and net weight");
      return;
    }
    setSaving(true);
    try {
      await onSave(draft);
    } catch (e) {
      toast.error(errorMessage(e));
      setDraft(value);
    } finally {
      setSaving(false);
    }
  };
  return (
    <input
      aria-label="Fine weight"
      type="number"
      min="0"
      max={max}
      step="0.000001"
      disabled={saving}
      className="w-24 rounded border border-gray-300 p-1 text-right"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
function GoldSheet({ entries, issued, partyType, onRevision }) {
  const rows = goldSheet(entries, issued, partyType);
  const sources = sheetEntries(entries, issued, partyType);
  const headers = issued ? issuedHeaders : receivedHeaders;
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full border-collapse whitespace-nowrap text-sm">
        <thead>
          <tr>
            <th
              colSpan={headers.length}
              className="border bg-gray-100 p-2 text-center text-base"
            >
              {partyType === "Factory"
                ? issued ? "RECEIVED" : "ISSUED"
                : issued ? "ISSUED" : "RECEIVED"}
            </th>
          </tr>
          <tr>
            {headers.map((h) => (
              <th key={h} className="border p-2 text-center">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={row[0]}>
              {row.map((v, i) => {
                const source = sources[rowIndex];
                return (
                  <td key={i} className="border px-2 py-1.5 text-right">
                    {issued && i === 7 && source.group ? (
                      <SalesFineInput
                        value={v}
                        max={source.group.net}
                        onSave={async (fine) => {
                          await api.patch(
                            "/ledger/entries/" +
                              source.entry._id +
                              "/sales-groups/" +
                              source.index,
                            { fine },
                          );
                          toast.success("Ledger fine weight updated");
                          onRevision();
                        }}
                      />
                    ) : (
                      v
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td
                colSpan={headers.length}
                className="border p-3 text-center text-gray-500"
              >
                No entries
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="bg-gray-100 font-semibold">
            {sheetTotals(rows, issued).map((v, i) => (
              <td key={i} className="border p-2 text-right">
                {v}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function exportExcel(statement) {
  const escape = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const row = (cells) =>
    "<Row>" +
    cells
      .map(
        (v) => '<Cell><Data ss:Type="String">' + escape(v) + "</Data></Cell>",
      )
      .join("") +
    "</Row>";
  const issued = goldSheet(
    statement.entries,
    true,
    statement.account.partyType,
  );
  const received = goldSheet(
    statement.entries,
    false,
    statement.account.partyType,
  );
  const issuedRows = [issuedHeaders, ...issued, sheetTotals(issued, true)];
  const receivedRows = [
    receivedHeaders,
    ...received,
    sheetTotals(received, false),
  ];
  const sheets = Array.from(
    { length: Math.max(issuedRows.length, receivedRows.length) },
    (_, i) => [
      ...(issuedRows[i] || Array(issuedHeaders.length).fill("")),
      "",
      ...(receivedRows[i] || Array(receivedHeaders.length).fill("")),
    ],
  );
  const rows = [
    ["MANIRATNA JEWELS", "Ledger statement"],
    [statement.account.name, statement.from + " to " + statement.to],
    ["ISSUED", ...Array(issuedHeaders.length).fill(""), "RECEIVED"],
    ...sheets,
    [],
    ["Balance", ...dimensions.map((k) => labels[k])],
    ["Opening", ...dimensions.map((k) => display(k, statement.opening[k]))],
    ["Closing", ...dimensions.map((k) => display(k, statement.closing[k]))],
    [],
    ["Date", "Type", "Fine gold", "Stone amount", "Cash"],
    ...statement.entries
      .filter((e) => e.stone || e.cash || e.type === "Opening balance")
      .map((e) => [
        dateText(e.date),
        e.type,
        e.type === "Opening balance" ? display("gold", e.gold) : "",
        display("stone", e.stone),
        display("cash", e.cash),
      ]),
  ];
  const xml =
    '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Ledger"><Table>' +
    rows.map(row).join("") +
    "</Table></Worksheet></Workbook>";
  const url = URL.createObjectURL(
    new Blob([xml], { type: "application/vnd.ms-excel" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    "Ledger-" + statement.account.name.replace(/[^a-z0-9_-]/gi, "_") + ".xls";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LedgerStatement({ type }) {
  const { accounts } = useAccounts(type);
  const [params, setParams] = useSearchParams();
  const party = params.get("party") || "";
  const [year, setYear] = useState(String(currentYear()));
  const [from, setFrom] = useState(currentYear() + "-04-01");
  const [to, setTo] = useState(currentYear() + 1 + "-03-31");
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [reversing, setReversing] = useState(null);
  useEffect(() => {
    let active = true;
    setStatement(null);
    if (!party || !from || !to || from > to) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    api
      .get("/ledger/statement", { params: { type, party, year, from, to } })
      .then(({ data }) => active && setStatement({ ...data, from, to }))
      .catch((e) => active && toast.error(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [type, party, year, from, to, revision]);
  const reverse = async () => {
    try {
      await api.post("/ledger/entries/" + reversing + "/reverse");
      setReversing(null);
      setRevision((n) => n + 1);
      toast.success("Entry reversed");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <style>{`@media print {
      body * { visibility: hidden; }
      #ledger-print, #ledger-print * { visibility: visible; }
      #ledger-print { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; }
      #ledger-print .ledger-scroll { overflow: visible !important; }
      #ledger-print .no-print { display: none !important; }
      #ledger-print table { font-size: 9pt; }
      #ledger-print .gold-sheets { display: grid !important; grid-template-columns: 2fr 1fr; gap: 8px; }
      #ledger-print .gold-sheets th, #ledger-print .gold-sheets td { padding: 3px !important; }
      @page { size: landscape; margin: 10mm; }
      body:has(#ledger-print) *:has(#ledger-print) { overflow: visible !important; height: auto !important; position: static !important; display: block !important; }
    }`}</style>
      <Header title={type + " ledger"}>
        <Link
          className={button}
          to={"/ledger/entries?type=" + type + "&party=" + party}
        >
          Add entry
        </Link>
        <button
          className={button}
          disabled={!statement}
          onClick={() => printLedger(type, statement)}
        >
          Print / PDF
        </button>
        <button
          className={button}
          disabled={!statement}
          onClick={() => exportExcel(statement)}
        >
          Excel
        </button>
      </Header>
      <section className={panel + " grid gap-4 sm:grid-cols-2 xl:grid-cols-4"}>
        <label>
          Account
          <select
            className={field}
            value={party}
            onChange={(e) =>
              setParams(e.target.value ? { party: e.target.value } : {})
            }
          >
            <option value="">Select {type.toLowerCase()}</option>
            {accounts.map((a) => (
              <option key={a.party} value={a.party}>
                {a.name}
                {a.phone ? " · " + a.phone : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Financial year
          <select
            className={field}
            value={year}
            onChange={(e) => {
              const y = e.target.value;
              setYear(y);
              setFrom(y + "-04-01");
              setTo(Number(y) + 1 + "-03-31");
            }}
          >
            {Array.from(
              new Set([
                Number(year),
                ...Array.from({ length: 12 }, (_, i) => currentYear() + 1 - i),
              ]),
            )
              .sort((a, b) => b - a)
              .map((y) => (
                <option key={y} value={y}>
                  {yearLabel(y)}
                </option>
              ))}
          </select>
        </label>
        <label>
          From date
          <input
            type="date"
            className={field}
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          To date
          <input
            type="date"
            className={field}
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </section>
      {loading && <p>Loading statement…</p>}
      {statement && (
        <section id="ledger-print" className={panel}>
          <div className="mb-4 text-center">
            <h2 className="text-xl font-bold">MANIRATNA JEWELS</h2>
            <p>
              {type} ledger · {statement.account.name} ·{" "}
              {dateText(from + "T00:00:00+05:30")} to{" "}
              {dateText(to + "T00:00:00+05:30")}
            </p>
          </div>
          <div className="ledger-scroll space-y-4">
            <div className="gold-sheets grid gap-4 xl:grid-cols-[2fr_1fr]">
              <GoldSheet
                entries={statement.entries}
                issued
                partyType={type}
                onRevision={() => setRevision((n) => n + 1)}
              />
              <GoldSheet
                entries={statement.entries}
                issued={false}
                partyType={type}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {["Balance", ...dimensions.map((k) => labels[k])].map(
                      (l) => (
                        <th
                          key={l}
                          className="border bg-gray-100 p-2 text-right"
                        >
                          {l}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["Opening", statement.opening],
                    ["Closing", statement.closing],
                  ].map(([label, balance]) => (
                    <tr key={label}>
                      <td className="border p-2 font-semibold">{label}</td>
                      {dimensions.map((k) => (
                        <td key={k} className="border p-2 text-right">
                          {display(k, balance[k])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {statement.entries.some(
              (e) => e.stone || e.cash || e.type === "Opening balance",
            ) && (
              <div className="overflow-x-auto">
                <h3 className="mb-2 font-semibold">
                  Opening entries, stone and cash
                </h3>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      {[
                        "Date",
                        "Type",
                        "Fine gold",
                        "Stone amount",
                        "Cash",
                      ].map((l) => (
                        <th
                          key={l}
                          className="border bg-gray-100 p-2 text-right"
                        >
                          {l}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {statement.entries
                      .filter(
                        (e) =>
                          e.stone || e.cash || e.type === "Opening balance",
                      )
                      .map((e) => (
                        <tr key={e._id}>
                          <td className="border p-2">{dateText(e.date)}</td>
                          <td className="border p-2">{e.type}</td>
                          <td className="border p-2 text-right">
                            {e.type === "Opening balance"
                              ? display("gold", e.gold)
                              : "—"}
                          </td>
                          <td className="border p-2 text-right">
                            {display("stone", e.stone)}
                          </td>
                          <td className="border p-2 text-right">
                            {display("cash", e.cash)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="no-print space-y-2">
              {statement.entries
                .filter((e) => e.sourceType === "Manual")
                .map((e) => (
                  <div key={e._id} className="flex items-center gap-3 text-sm">
                    <span>
                      {dateText(e.date)} · {e.type}
                    </span>
                    <button
                      className={button}
                      onClick={() => setReversing(e._id)}
                    >
                      Reverse
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </section>
      )}
      {reversing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className={panel + " w-full max-w-md"}
          >
            <h2 className="text-lg font-bold">Reverse manual entry?</h2>
            <p>A reversing entry will be added to the ledger.</p>
            <div className="mt-3 flex justify-end gap-2">
              <button className={button} onClick={() => setReversing(null)}>
                Cancel
              </button>
              <button className={primary} onClick={reverse}>
                Reverse
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function LedgerEntryForm({ opening = false }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [partyType, setPartyType] = useState(
    params.get("type") === "Factory" ? "Factory" : "Customer",
  );
  const [party, setParty] = useState(params.get("party") || "");
  const { accounts, loading } = useAccounts(partyType);
  const [date, setDate] = useState(today);
  const [type, setType] = useState(opening ? "Opening balance" : "Gold issued");
  const [amounts, setAmounts] = useState({
    gold: "",
    stone: "",
    cash: "",
    grossWeight: "",
    stoneWeight: "",
    tagWeight: "",
    weight: "",
    percentage: "",
  });
  const [busy, setBusy] = useState(false);
  const [fineOverride, setFineOverride] = useState(null);
  const issued = type === "Gold issued";
  const received = type === "Gold received";
  const goldMovement = issued || received;
  const issuedEntry = partyType === "Factory" ? received : issued;
  const receivedEntry = partyType === "Factory" ? issued : received;
  const visibleDimensions = issuedEntry
    ? ["grossWeight", "stoneWeight", "tagWeight", "percentage"]
    : receivedEntry
      ? ["weight", "percentage", "stone"]
      : type === "Payment received"
        ? ["cash"]
        : dimensions;
  const inputLabels = {
    ...labels,
    grossWeight: "Gross weight (g)",
    stoneWeight: "Stone weight (g)",
    tagWeight: "Tag less (g)",
    weight: "Weight (g)",
    percentage: "Percentage (%)",
  };
  const numeric = (value) => Number(value || 0);
  const net =
    Math.round(
      (numeric(issuedEntry ? amounts.grossWeight : amounts.weight) -
        (issuedEntry
          ? numeric(amounts.stoneWeight) + numeric(amounts.tagWeight)
          : 0)) *
        1000,
    ) / 1000;
  const fine = Math.round(net * numeric(amounts.percentage) * 10) / 1000;
  const submit = async (event) => {
    event.preventDefault();
    if (
      !party ||
      !(goldMovement
        ? net > 0 && amounts.percentage !== ""
        : visibleDimensions.some((k) => Number(amounts[k])))
    ) {
      toast.error("Select a party and complete the amounts");
      return;
    }
    setBusy(true);
    try {
      const values = Object.fromEntries(
        visibleDimensions.map((key) => [key, amounts[key]]),
      );
      await api.post("/ledger/entries", {
        partyType,
        party,
        date,
        type,
        ...values,
        ...(goldMovement && fineOverride !== null && fineOverride !== ""
          ? { fineWeight: fineOverride }
          : {}),
      });
      toast.success("Ledger entry posted");
      navigate(
        "/ledger/" +
          (partyType === "Customer" ? "customers" : "factories") +
          "?party=" +
          party,
      );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Header title={opening ? "Opening balance" : "Add ledger entry"} />
      <form onSubmit={submit} className={panel + " space-y-4"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            Party type
            <select
              className={field}
              value={partyType}
              onChange={(e) => {
                setPartyType(e.target.value);
                setParty("");
              }}
            >
              <option>Customer</option>
              <option>Factory</option>
            </select>
          </label>
          <label>
            Account
            <select
              required
              className={field}
              value={party}
              onChange={(e) => setParty(e.target.value)}
            >
              <option value="">
                {loading ? "Loading…" : "Select account"}
              </option>
              {accounts.map((a) => (
                <option key={a.party} value={a.party}>
                  {a.name}
                  {a.phone ? " · " + a.phone : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input
              required
              type="date"
              className={field}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Entry type
            <select
              className={field}
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setAmounts({});
                setFineOverride(null);
              }}
            >
              {(opening
                ? ["Opening balance"]
                : ["Gold issued", "Gold received", "Payment received"]
              ).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-sm text-gray-600">
          {goldMovement
            ? partyType === "Factory"
              ? "Factory entries use the opposite flow. Gold received uses the received layout; gold issued uses the issued layout."
              : "Enter positive values. The entry type determines the direction."
            : type === "Payment received"
              ? "Enter positive values. The entry type determines the direction."
              : "Enter positive values for payables and negative values for receivables."}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleDimensions.map((k) => (
            <label key={k}>
              {inputLabels[k] +
                (goldMovement ? "" : k === "gold" ? " (g)" : " (₹)")}
              <input
                type="number"
                required={
                  goldMovement &&
                  ["grossWeight", "weight", "percentage"].includes(k)
                }
                min={
                  goldMovement || type === "Payment received" ? 0 : undefined
                }
                max={k === "percentage" ? 100 : undefined}
                step={
                  k === "percentage" ||
                  k === "stone" ||
                  (!goldMovement && k !== "gold")
                    ? "0.01"
                    : "0.001"
                }
                className={field}
                value={amounts[k] ?? ""}
                onChange={(e) =>
                  setAmounts({ ...amounts, [k]: e.target.value })
                }
              />
            </label>
          ))}
        </div>
        {goldMovement && (
          <div className="grid grid-cols-2 gap-3">
            {issuedEntry && (
              <div className="rounded-lg bg-gray-50 p-3">
                Net weight <strong>{net.toFixed(3)} g</strong>
              </div>
            )}
            <label className="rounded-lg bg-gray-50 p-3">
              Fine weight (g)
              <input
                type="number"
                min="0"
                max={net > 0 ? net : undefined}
                step="0.000001"
                className={field}
                value={fineOverride ?? fine.toFixed(3)}
                onChange={(e) => setFineOverride(e.target.value)}
              />
              {fineOverride !== null && (
                <button
                  type="button"
                  className="mt-1 text-sm text-amber-700 underline"
                  onClick={() => setFineOverride(null)}
                >
                  Use calculated weight
                </button>
              )}
            </label>
            {issuedEntry && (
              <label>
                St. Amt. (₹)
                <input
                  className={field}
                  type="text"
                  readOnly
                  value={(
                    Math.round(numeric(amounts.stoneWeight) * 1000 * 100) / 100
                  ).toFixed(2)}
                />
              </label>
            )}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Link to="/ledger" className={button}>
            Cancel
          </Link>
          <button disabled={busy} className={primary}>
            Post entry
          </button>
        </div>
      </form>
    </div>
  );
}
