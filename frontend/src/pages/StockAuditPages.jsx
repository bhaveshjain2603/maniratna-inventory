import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  PlayArrow,
  Visibility,
  PictureAsPdf,
  DeleteOutline,
} from "@mui/icons-material";
import toast from "react-hot-toast";
import api from "../utils/api";
import { exportStockAuditPdf } from "../utils/stockAuditPdf";

const categories = [
  "Earrings",
  "Earrings (Without Tag)",
  "Gents Ring",
  "Gents Ring (Without Tag)",
  "Ladies Ring",
  "Ladies Ring (Without Tag)",
  "Baby Rings",
  "Baby Rings (Without Tag)",
  "Couple Ring",
  "God Ring",
  "Bracelets",
  "Chain",
  "Baby Bangle",
  "Pendant",
  "Other",
];
const card = "rounded-xl bg-white p-4 shadow-sm";
const button =
  "rounded-lg bg-matte-black px-4 py-2 font-semibold text-white disabled:opacity-50";
const outline = "rounded-lg border border-gray-300 px-4 py-2 font-medium";
const input = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2";
const grams = (n) => `${Number(n || 0).toFixed(3)} g`;
const date = (d) => (d ? new Date(d).toLocaleDateString("en-IN") : "—");
const errorToast = (e) =>
  toast.error(
    e.response?.data?.message || "Unable to complete stock audit action",
  );
const Cards = ({ values }) => (
  <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
    {values.map(([label, value]) => (
      <div key={label} className={card}>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="mt-1 font-bold">{value}</p>
      </div>
    ))}
  </section>
);
const Nav = () => (
  <div className="flex flex-wrap gap-2">
    <Link className={outline} to="/stock-audits">
      Dashboard
    </Link>
    <Link className={outline} to="/stock-audits/history">
      History
    </Link>
    <Link className={button} to="/stock-audits/new">
      Start New Audit
    </Link>
  </div>
);

export function StockAuditDashboard({ history = false }) {
  const [data, setData] = useState(null);
  const [last, setLast] = useState(null);
  const [working, setWorking] = useState(false);
  const [auditToDelete, setAuditToDelete] = useState(null);
  const viewPdf = async (audit) => {
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      toast.error("Allow popups to view the PDF report");
      return;
    }
    setWorking(true);
    try {
      const { data: report } = await api.get(
        `/stock-audits/${audit._id}/report`,
      );
      if (!exportStockAuditPdf(report, reportWindow))
        throw new Error("Unable to open report");
    } catch (e) {
      reportWindow.close();
      errorToast(e);
    } finally {
      setWorking(false);
    }
  };
  const deleteAudit = async (audit) => {
    setWorking(true);
    try {
      await api.delete(`/stock-audits/${audit._id}`);
      setAuditToDelete(null);
      const { data: fresh } = await api.get("/stock-audits");
      setData(fresh);
      setLast(null);
      if (fresh.lastCompletedId)
        setLast((await api.get(`/stock-audits/${fresh.lastCompletedId}`)).data);
      toast.success("Stock audit deleted");
    } catch (e) {
      errorToast(e);
    } finally {
      setWorking(false);
    }
  };
  useEffect(() => {
    api
      .get("/stock-audits")
      .then(async ({ data: result }) => {
        setData(result);
        if (result.lastCompletedId) {
          const response = await api.get(
            `/stock-audits/${result.lastCompletedId}`,
          );
          setLast(response.data);
        }
      })
      .catch(errorToast);
  }, []);
  const loadMore = async () => {
    try {
      const { data: next } = await api.get("/stock-audits", {
        params: { page: data.page + 1 },
      });
      setData((old) => ({ ...next, audits: [...old.audits, ...next.audits] }));
    } catch (e) {
      errorToast(e);
    }
  };
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {history ? "Stock Audit History" : "Stock Audit"}
        </h1>
        <Nav />
      </div>
      {!history && (
        <Cards
          values={[
            ["Available tagged stock", data?.availableStock ?? "—"],
            ["Last audit", date(last?.audit.auditDate)],
            ["Products verified", last?.summary.verified ?? "—"],
            ["Missing products", last?.summary.missing ?? "—"],
            ["Unexpected products", last?.summary.unexpected ?? "—"],
            ["Accuracy", last ? `${last.summary.accuracy}%` : "—"],
          ]}
        />
      )}
      <section className={card}>
        <h2 className="mb-3 text-lg font-semibold">
          {history ? "All audits" : "Recent audits"}
        </h2>
        {!data ? (
          <p className="text-center">Loading audits…</p>
        ) : !data.audits.length ? (
          <p className="text-gray-500 text-center">No audits yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-matte-black text-white">
                <tr>
                  {[
                    "Audit",
                    "Date",
                    "Type",
                    "Verified / Expected",
                    "Missing",
                    "Status",
                    "Action",
                  ].map((h) => (
                    <th key={h} className={h === "Action" ? "p-3 text-center" : "p-3"}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {(history ? data.audits : data.audits.slice(0, 5)).map((a) => (
                  <tr key={a._id}>
                    <td className="p-3 font-semibold">{a.auditNumber}</td>
                    <td className="p-3">{date(a.auditDate)}</td>
                    <td className="p-3">
                      {a.auditType}
                      {a.category ? ` · ${a.category}` : ""}
                    </td>
                    <td className="p-3">
                      {a.counts.verified || 0} / {a.counts.expected || 0}
                    </td>
                    <td className="p-3">{a.counts.missing || 0}</td>
                    <td className="p-3">{a.status}</td>
                    <td className="p-3 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          aria-label={
                            a.status === "Finalized"
                              ? "View audit"
                              : "Resume audit"
                          }
                          title={
                            a.status === "Finalized"
                              ? "View audit"
                              : "Resume audit"
                          }
                          className={outline}
                          to={`/stock-audits/${a._id}`}
                        >
                          {a.status === "Finalized" ? (
                            <Visibility fontSize="small" />
                          ) : (
                            <PlayArrow fontSize="small" />
                          )}
                        </Link>
                        <button
                          type="button"
                          aria-label="View PDF report"
                          title="View PDF report"
                          disabled={working}
                          className={outline}
                          onClick={() => viewPdf(a)}
                        >
                          <PictureAsPdf fontSize="small" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete audit"
                          title="Delete audit"
                          disabled={working}
                          className="rounded-lg border border-red-300 px-4 py-2 text-red-700"
                          onClick={() => setAuditToDelete(a)}
                        >
                          <DeleteOutline fontSize="small" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {history && data && data.audits.length < data.total && (
          <button
            type="button"
            className={`${outline} mt-3`}
            onClick={loadMore}
          >
            Load more
          </button>
        )}
      </section>
      {auditToDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="delete-audit-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 id="delete-audit-title" className="text-xl font-bold text-red-700">Delete stock audit</h2>
            <p className="mt-3 text-sm text-gray-700">
              Delete <strong>{auditToDelete.auditNumber}</strong> and all its audit findings? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" autoFocus disabled={working} className={outline} onClick={() => setAuditToDelete(null)}>Cancel</button>
              <button type="button" disabled={working} className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-50" onClick={() => deleteAudit(auditToDelete)}>
                {working ? "Deleting…" : "Delete audit"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

const CandidatePicker = ({ candidates, onSelect, onClose }) => (
  <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
    <section
      role="dialog"
      aria-modal="true"
      className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5"
    >
      <h2 className="text-lg font-bold">
        Select the matching in-stock product
      </h2>
      <p className="my-2 text-sm text-gray-600">
        Compare the inventory ID and weights with the physical tag.
      </p>
      <div className="space-y-2">
        {candidates.map((p) => (
          <button
            key={String(p.product || p._id)}
            type="button"
            onClick={() => onSelect(p)}
            className="block w-full rounded-lg border p-3 text-left hover:border-gold"
          >
            <span className="font-semibold">
              {p.productCode} · {p.category}
            </span>
            <span className="block text-sm">
              Tag {p.factoryTagNumber || p.productCode} · Gross{" "}
              {grams(p.gross ?? p.weight?.gross)} · Stone{" "}
              {grams(p.stone ?? p.weight?.stone)} · Net{" "}
              {grams(p.net ?? p.weight?.net)}
            </span>
            {p.verified && (
              <span className="text-xs text-amber-700">Already verified</span>
            )}
          </button>
        ))}
      </div>
      <button type="button" className={`${outline} mt-4`} onClick={onClose}>
        Cancel
      </button>
    </section>
  </div>
);

export function StockAuditCreate() {
  const navigate = useNavigate();
  const [type, setType] = useState("Full");
  const [category, setCategory] = useState("");
  const [auditDate, setAuditDate] = useState(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10),
  );
  const [remarks, setRemarks] = useState("");
  const [code, setCode] = useState("");
  const [selected, setSelected] = useState([]);
  const [candidates, setCandidates] = useState(null);
  const [busy, setBusy] = useState(false);
  const select = (p) => {
    const id = String(p._id || p.product);
    if (selected.some((s) => String(s._id || s.product) === id)) {
      toast.error("Product already selected");
      return;
    }
    setSelected((old) => [...old, p]);
    setCandidates(null);
    setCode("");
  };
  const lookup = async () => {
    if (!code.trim()) return;
    try {
      const { data } = await api.get(
        `/products/tag/${encodeURIComponent(code.trim())}`,
      );
      const matches = data.products.filter((p) => p.status === "In Stock");
      if (!matches.length) return toast.error("No matching in-stock product");
      if (matches.length === 1) select(matches[0]);
      else setCandidates(matches);
    } catch (e) {
      errorToast(e);
    }
  };
  const start = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/stock-audits", {
        auditType: type,
        category,
        auditDate,
        remarks,
        productIds: selected.map((p) => p._id || p.product),
      });
      navigate(`/stock-audits/${data.audit._id}`);
    } catch (err) {
      errorToast(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Nav />
      <h1 className="text-2xl font-bold">Start New Stock Audit</h1>
      <form onSubmit={start} className={`${card} space-y-4`}>
        <label className="block text-sm">
          Audit date
          <input
            type="date"
            required
            className={input}
            value={auditDate}
            onChange={(e) => setAuditDate(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          Audit type
          <select
            className={input}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="Full">Full Stock Audit</option>
            <option value="Category">Category Audit</option>
            <option value="Selected">Selected Product Audit</option>
          </select>
        </label>
        {type === "Category" && (
          <label className="block text-sm">
            Category
            <select
              required
              className={input}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        {type === "Selected" && (
          <div className="space-y-2">
            <label className="text-sm">Scan or enter a tag</label>
            <div className="flex gap-2">
              <input
                className={input}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    lookup();
                  }
                }}
              />
              <button type="button" className={button} onClick={lookup}>
                Add
              </button>
            </div>
            {selected.map((p) => (
              <div
                key={String(p._id || p.product)}
                className="flex justify-between rounded border p-2 text-sm"
              >
                {p.productCode}
                <button
                  type="button"
                  onClick={() =>
                    setSelected((old) => old.filter((s) => s !== p))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        <label className="block text-sm">
          Remarks
          <textarea
            className={input}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </label>
        <button disabled={busy} className={button}>
          Start Audit
        </button>
      </form>
      {candidates && (
        <CandidatePicker
          candidates={candidates}
          onSelect={select}
          onClose={() => setCandidates(null)}
        />
      )}
    </div>
  );
}

const ItemEditor = ({ item, auditId, onSaved }) => {
  const [actual, setActual] = useState(item.actualGross ?? "");
  const [tolerance, setTolerance] = useState(item.tolerance ?? 0.002);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const [remarks, setRemarks] = useState(item.remarks || "");
  const [resolution, setResolution] = useState(item.resolution || "");
  const save = async () => {
    try {
      await api.patch(`/stock-audits/${auditId}/items/${item._id}`, {
        actualGross: actual,
        tolerance,
        quantity,
        remarks,
        resolution,
      });
      toast.success("Audit item saved");
      await onSaved();
    } catch (e) {
      errorToast(e);
    }
  };
  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        Weight and review details
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Actual gross (g)
          <input
            type="number"
            min="0"
            step="0.001"
            className={input}
            value={actual}
            onChange={(e) => setActual(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Tolerance (g)
          <input
            type="number"
            min="0"
            step="0.001"
            className={input}
            value={tolerance}
            onChange={(e) => setTolerance(e.target.value)}
          />
        </label>
        {item.category.includes("Without Tag") && (
          <label className="text-sm">
            Physical quantity
            <input
              type="number"
              min="0"
              step="1"
              className={input}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
        )}
        <label className="text-sm">
          Resolution
          <select
            className={input}
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
          >
            {[
              "",
              "Located",
              "With customer",
              "Sent to factory",
              "Transaction pending",
              "Physical stock missing",
              "Under investigation",
              "Weight reviewed",
              "Outside audit scope",
            ].map((r) => (
              <option key={r} value={r}>
                {r || "Select reason"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Remarks
          <input
            className={input}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </label>
      </div>
      <button type="button" className={`${button} mt-3`} onClick={save}>
        Save details
      </button>
    </details>
  );
};

const EventEditor = ({ event, auditId, onSaved }) => {
  const [remarks, setRemarks] = useState(event.remarks || "");
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="font-semibold">
        {event.code} · {event.reason}
      </p>
      <input
        className={input}
        placeholder="Review reason"
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
      />
      <button
        type="button"
        className={outline}
        onClick={async () => {
          try {
            await api.patch(`/stock-audits/${auditId}/events/${event._id}`, {
              remarks,
            });
            await onSaved();
          } catch (e) {
            errorToast(e);
          }
        }}
      >
        Save reason
      </button>
    </div>
  );
};

export function StockAuditDetail() {
  const { id } = useParams();
  // Reserved paths must never be sent to the audit detail API.
  if (id === "new" || id === "create") return <StockAuditCreate />;
  if (id === "history") return <StockAuditDashboard history />;
  return <StockAuditDetailView key={id} />;
}

function StockAuditDetailView() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [code, setCode] = useState("");
  const [candidates, setCandidates] = useState(null);
  const [busy, setBusy] = useState(false);
  const [verificationFilter, setVerificationFilter] = useState("All");
  const [visibleRows, setVisibleRows] = useState(200);
  const scanRef = useRef(null);
  const load = async () => {
    const response = await api.get(`/stock-audits/${id}`);
    setData(response.data);
    setLoadError("");
  };
  useEffect(() => {
    load().catch((error) => {
      setLoadError(
        error.response?.data?.message || "Unable to load stock audit",
      );
      errorToast(error);
    });
  }, [id]);
  const scan = async (productId) => {
    if (!code.trim() || busy) return;
    setBusy(true);
    try {
      const { data: result } = await api.post(`/stock-audits/${id}/scan`, {
        code: code.trim(),
        productId,
      });
      if (result.candidates) {
        setCandidates(result.candidates);
        return;
      }
      setCandidates(null);
      setCode("");
      if (result.exception || result.unexpected)
        toast.error(result.exception || "Product recorded outside audit scope");
      else if (result.verified)
        toast.success(`${result.productCode || code.trim()} verified`);
      else toast("Scan recorded. Check the audit list.");
      await load();
    } catch (e) {
      errorToast(e);
      setCandidates(null);
      setCode("");
    } finally {
      setBusy(false);
      requestAnimationFrame(() => scanRef.current?.focus());
    }
  };
  const action = async (name) => {
    setBusy(true);
    try {
      await api.post(`/stock-audits/${id}/${name}`);
      await load();
      toast.success(
        name === "review" ? "Audit ready for review" : "Audit finalized",
      );
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };
  if (loadError)
    return (
      <div className="space-y-3 p-6">
        <p>{loadError}</p>
        <Nav />
      </div>
    );
  if (!data) return <p className="p-6 text-center">Loading stock audit…</p>;
  const { audit, items, events, summary } = data;
  const finalized = audit.status === "Finalized";
  const auditProducts = items.filter((item) => item.expected);
  const visibleProducts = auditProducts.filter((item) =>
    verificationFilter === "All" || (verificationFilter === "Verified" ? Boolean(item.scannedAt) : !item.scannedAt));
  const status = (i) =>
    i.disposition ||
    (i.scannedAt ? (i.expected ? "Verified" : "Unexpected") : "Pending");
  const discrepancies = items.filter((i) =>
    ["Missing", "Unexpected", "Weight Mismatch", "Moved During Audit"].includes(
      status(i),
    ),
  );
  const weightCards = (w) => [
    ["Gross", grams(w.gross)],
    ["Plain gross", grams(w.plainGross)],
    ["Stone items gross", grams(w.stoneGross)],
    ["Stone", grams(w.stone)],
    ["Net", grams(w.net)],
  ];
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">Stock Audit · {audit.status}</p>
          <h1 className="text-2xl font-bold">{audit.auditNumber}</h1>
        </div>
        <Nav />
      </div>
      <section className={card}>
        <p>
          {audit.auditType} {audit.category && `· ${audit.category}`} ·{" "}
          {date(audit.auditDate)} · {audit.conductorName}
        </p>
        {audit.remarks && (
          <p className="text-sm text-gray-600">{audit.remarks}</p>
        )}
      </section>
      <Cards
        values={[
          ["Expected", summary.expected],
          ["Verified", summary.verified],
          ["Remaining", summary.remaining],
          ["Unexpected", summary.unexpected],
          ["Missing", summary.missing],
          ["Moved during audit", summary.moved],
          ["Weight mismatches", summary.mismatches],
          ["Accuracy", `${summary.accuracy}%`],
        ]}
      />
      {!finalized && (
        <section className={card}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              scan();
            }}
            className="flex gap-2"
          >
            <input
              ref={scanRef}
              autoFocus
              className={input}
              placeholder="Scan or enter factory tag / inventory ID"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button disabled={busy} className={button}>
              Verify
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              disabled={busy}
              className={outline}
              onClick={() => action("review")}
            >
              Review Audit
            </button>
            {audit.status === "Review" && (
              <button
                disabled={busy}
                className={button}
                onClick={() => {
                  if (
                    window.confirm(
                      "Finalize this audit? Findings will be locked.",
                    )
                  )
                    action("finalize");
                }}
              >
                Finalize Audit
              </button>
            )}
            <Link to="/stock-audits/history" className={outline}>
              Save and return to history
            </Link>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Scans and saved details are stored immediately. Review discrepancies
            before finalizing.
          </p>
        </section>
      )}
      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Audit products</h2>
          <select aria-label="Filter verification status" value={verificationFilter} onChange={(event) => {
            setVerificationFilter(event.target.value);
            setVisibleRows(200);
          }} className="rounded-lg border px-3 py-2 text-sm">
            <option>All</option><option>Verified</option><option>Unverified</option>
          </select>
        </div>
        <div className="max-h-[480px] overflow-auto rounded-lg border" onScroll={(event) => {
          const el = event.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 150)
            setVisibleRows((count) => Math.min(count + 200, visibleProducts.length));
        }}>
          <table className="w-full min-w-[760px] text-sm">
            <thead className="sticky top-0 z-10 bg-matte-black text-white">
              <tr>{["Factory Tag", "Category", "Gross", "Stone", "Tag", "Net", "Status"].map((heading) =>
                <th key={heading} className="h-10 px-3 text-center first:text-left">{heading}</th>)}</tr>
            </thead>
            <tbody className="divide-y">{visibleProducts.slice(0, visibleRows).map((item) => (
              <tr key={item._id} className="h-11">
                <td className="px-3 font-semibold">{item.factoryTagNumber || item.productCode}</td>
                <td className="px-3 text-center">{item.category}</td>
                {[item.gross, item.stone, item.tag, item.net].map((value, index) =>
                  <td key={index} className="px-3 text-center">{grams(value)}</td>)}
                <td className="px-3 text-center"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${item.scannedAt ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                  {item.scannedAt ? "Verified" : "Unverified"}
                </span></td>
              </tr>
            ))}</tbody>
          </table>
          {!visibleProducts.length && <p className="p-5 text-center text-sm text-gray-500">No matching products.</p>}
        </div>
      </section>
      <section className={card}>
        <h2 className="mb-3 text-lg font-semibold">Weight reconciliation</h2>
        {[
          ["Expected", summary.expectedWeight],
          ["Verified", summary.verifiedWeight],
          ["Pending", summary.pendingWeight],
        ].map(([label, w]) => (
          <div key={label} className="mb-3">
            <p className="font-semibold">{label}</p>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
              {weightCards(w).map(([k, v]) => (
                <div key={k} className="rounded bg-gray-50 p-2 text-sm">
                  {k}
                  <br />
                  <b>{v}</b>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      {(audit.status === "Review" || finalized) && discrepancies.length > 0 && (
        <details className={card}>
          <summary className="cursor-pointer font-semibold">
            Review discrepancies ({discrepancies.length})
          </summary>
          <div className="mt-3 space-y-3">
            {discrepancies.map((i) => (
              <div key={i._id} className="rounded-lg border p-3">
                <p className="font-semibold">
                  {i.productCode} · {status(i)}
                </p>
                <p className="text-sm">
                  {i.category} · Gross {grams(i.gross)}
                </p>
                {i.movement && (
                  <p className="text-xs">
                    {i.movement.reference} · {date(i.movement.date)}
                  </p>
                )}
                {!finalized && (
                  <ItemEditor
                    key={`${i._id}-${i.updatedAt}`}
                    item={i}
                    auditId={id}
                    onSaved={load}
                  />
                )}
                {finalized && (
                  <p className="text-sm">
                    {i.resolution} {i.remarks}
                  </p>
                )}
                {!finalized && i.scannedAt && (
                  <button
                    type="button"
                    className="mt-2 text-sm text-red-700"
                    onClick={async () => {
                      if (!window.confirm("Remove this scan from the audit?"))
                        return;
                      try {
                        await api.post(
                          `/stock-audits/${id}/items/${i._id}/undo-scan`,
                        );
                        await load();
                        toast.success("Scan removed");
                      } catch (e) {
                        errorToast(e);
                      }
                    }}
                  >
                    Undo scan
                  </button>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
      {!!events.length && (
        <section className={`${card} space-y-2`}>
          <h2 className="text-lg font-semibold">Scan exceptions</h2>
          {events.map((e) =>
            finalized ? (
              <p key={e._id}>
                {e.code} · {e.reason} · {e.remarks}
              </p>
            ) : (
              <EventEditor key={e._id} event={e} auditId={id} onSaved={load} />
            ),
          )}
        </section>
      )}
      <button
        className={outline}
        onClick={() => {
          if (!exportStockAuditPdf({ audit, items, events, summary }))
            toast.error("Allow popups to print the stock audit report");
        }}
      >
        Print / Save PDF report
      </button>
      {candidates && (
        <CandidatePicker
          candidates={candidates}
          onSelect={(p) => scan(p.product)}
          onClose={() => {
            setCandidates(null);
            scanRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}
