import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowBack, DeleteOutline, PersonAddAlt1 } from "@mui/icons-material";
import toast from "react-hot-toast";
import api from "../utils/api";
import { fineWeightFromUnits, fineWeightUnits } from "../utils/fineWeight";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const number = (value) => Number(value || 0);
const weight = (value) => number(value).toFixed(3);
const emptyFactory = { name: "", phone: "", address: "" };

export default function FactoryPurchaseCreatePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [factories, setFactories] = useState([]);
  const [categories, setCategories] = useState([]);
  const [factoryId, setFactoryId] = useState("");
  const [factoryForm, setFactoryForm] = useState(emptyFactory);
  const [showFactory, setShowFactory] = useState(false);
  const [date, setDate] = useState(today);
  const [voucherNumber, setVoucherNumber] = useState("");
  const [stoneLess, setStoneLess] = useState(true);
  const [settlementType, setSettlementType] = useState("Outright");
  const [purchaseValue, setPurchaseValue] = useState("");
  const [makingCharges, setMakingCharges] = useState("");
  const [code, setCode] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));
  const [confirm, setConfirm] = useState(false);
  const [savedDraftId, setSavedDraftId] = useState(id || null);

  useEffect(() => {
    Promise.all([
      api.get("/factory-vouchers/factories"),
      api.get("/factory-purchases/categories"),
    ])
      .then(([f, c]) => {
        setFactories(f.data.factories || []);
        setCategories(c.data.categories || []);
      })
      .catch(() => toast.error("Unable to load factory or category options"));
  }, []);
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api
      .get(`/factory-purchases/${id}`)
      .then(({ data: { voucher } }) => {
        if (!active) return;
        if (voucher.status !== "Draft") {
          navigate(`/factory/purchases/${id}`, { replace: true });
          return;
        }
        setVoucherNumber(voucher.factoryVoucherNumber);
        setFactoryId(String(voucher.factory));
        setDate(new Date(voucher.voucherDate).toISOString().slice(0, 10));
        setStoneLess(voucher.stoneLess !== false);
        setSettlementType(voucher.settlementType || "Outright");
        setPurchaseValue(voucher.purchaseValue || "");
        setMakingCharges(voucher.makingCharges || "");
        setItems(
          (voucher.items || []).map((item, index) => ({
            ...item,
            rowId: index + 1,
            percentage: item.percentage ?? "",
          })),
        );
      })
      .catch((error) => {
        if (active) {
          toast.error(error.response?.data?.message || "Unable to load draft");
          navigate("/factory/purchases");
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [id, navigate]);

  const addItem = (event) => {
    event.preventDefault();
    const tag = code.trim();
    if (!tag) return;
    setItems((current) => [
      {
        rowId: Math.max(0, ...current.map((item) => item.rowId)) + 1,
        factoryTagNumber: tag,
        category: "",
        grossWeight: "",
        stoneWeight: "",
        tagWeight: "",
        percentage: "",
        stoneRate: 1000,
      },
      ...current,
    ]);
    setCode("");
    toast.success(`${tag} added to purchase voucher`);
  };
  const change = (rowId, field, value) =>
    setItems((current) =>
      current.map((item) =>
        item.rowId === rowId ? { ...item, [field]: value } : item,
      ),
    );
  const net = (item) =>
    number(item.grossWeight) -
    (stoneLess ? number(item.stoneWeight) + number(item.tagWeight) : 0);
  const totals = items.reduce(
    (sum, item) => ({
      gross: sum.gross + number(item.grossWeight),
      stone: sum.stone + (stoneLess ? number(item.stoneWeight) : 0),
      net: sum.net + net(item),
      fine:
        sum.fine +
        fineWeightUnits(Number(net(item).toFixed(3)), number(item.percentage)),
      amount:
        sum.amount +
        (stoneLess ? number(item.stoneWeight) * number(item.stoneRate) : 0),
    }),
    { gross: 0, stone: 0, net: 0, fine: 0, amount: 0 },
  );
  const saveFactory = async (event) => {
    event.preventDefault();
    try {
      const { data } = await api.post(
        "/factory-vouchers/factories",
        factoryForm,
      );
      setFactories((current) =>
        [...current, data.factory].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setFactoryId(data.factory._id);
      setFactoryForm(emptyFactory);
      setShowFactory(false);
      toast.success("Factory added");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save factory");
    }
  };
  const valid = (final) => {
    if (!factoryId || !date || !items.length) {
      toast.error("Select a factory and date, and add at least one product");
      return false;
    }
    if (
      items.some(
        (item) =>
          !item.category ||
          !item.factoryTagNumber?.trim() ||
          number(item.grossWeight) <= 0 ||
          number(item.stoneWeight) < 0 ||
          number(item.tagWeight) < 0 ||
          number(item.stoneRate) < 0 ||
          number(item.stoneWeight) + number(item.tagWeight) >
            number(item.grossWeight) ||
          (final && (item.percentage === "" || item.percentage == null)) ||
          (item.percentage !== "" &&
            (number(item.percentage) < 0 || number(item.percentage) > 100)),
      )
    ) {
      toast.error(
        "Complete each product category, weight and percentage before finalizing",
      );
      return false;
    }
    return true;
  };
  const save = async (final = false) => {
    if (!valid(final)) {
      setConfirm(false);
      return;
    }
    setBusy(true);
    try {
      const payload = { factoryId, voucherDate: date, stoneLess, items, settlementType, purchaseValue: settlementType === "Outright" ? Number(purchaseValue || 0) : 0, makingCharges: Number(makingCharges || 0) };
      const { data } = savedDraftId
        ? await api.put(`/factory-purchases/${savedDraftId}/draft`, payload)
        : await api.post("/factory-purchases/drafts", payload);
      const savedId = data.voucher._id;
      setSavedDraftId(savedId);
      if (final) {
        await api.post(`/factory-purchases/${savedId}/finalize`);
        toast.success("Purchase finalized. Products added to In Stock.");
        navigate(`/factory/purchases/${savedId}`, { replace: true });
      } else {
        toast.success("Purchase draft saved");
        if (!id)
          navigate(`/factory/purchases/${savedId}/edit`, { replace: true });
        else setVoucherNumber(data.voucher.factoryVoucherNumber);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save purchase");
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };
  const deleteDraft = async () => {
    if (!window.confirm("Delete this purchase draft?")) return;
    try {
      await api.delete(`/factory-purchases/${id}/draft`);
      toast.success("Draft deleted");
      navigate("/factory/purchases");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to delete draft");
    }
  };
  const input = (item, field, label, step = "0.001") => (
    <input
      aria-label={label}
      type="number"
      min="0"
      step={step}
      value={item[field] ?? ""}
      onChange={(event) => change(item.rowId, field, event.target.value)}
      className="w-24 rounded border p-2"
    />
  );
  if (loading) return <p className="p-8">Loading purchase voucher…</p>;
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex items-center gap-3">
        <Link
          to="/factory/purchases"
          className="rounded-lg p-2 hover:bg-gray-100"
        >
          <ArrowBack />
        </Link>
        <div>
          <p className="text-sm text-gray-500">Factory / Purchase</p>
          <h1 className="text-2xl font-bold">
            {id ? "Edit" : "Create"} purchase voucher
          </h1>
        </div>
      </header>
      <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Voucher information</h2>
        <p className="text-sm text-gray-600">
          Voucher number: <strong>{voucherNumber || "Assigned on save"}</strong>
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <label>
            Voucher date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-lg border p-2.5"
            />
          </label>
          <label>
            Factory
            <select
              value={factoryId}
              onChange={(e) => setFactoryId(e.target.value)}
              className="mt-1 w-full rounded-lg border p-2.5"
            >
              <option value="">Select a factory</option>
              {factories.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setShowFactory(!showFactory)}
            className="self-end rounded-lg border border-gold p-2.5"
          >
            <PersonAddAlt1 className="mr-2" />
            {showFactory ? "Close factory form" : "Add factory"}
          </button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label>
            Settlement type
            <select value={settlementType} onChange={(e) => setSettlementType(e.target.value)} className="mt-1 w-full rounded-lg border p-2.5">
              <option value="Outright">Outright purchase</option>
              <option value="Manufacturing">Manufacturing / gold settlement</option>
            </select>
          </label>
          {settlementType === "Outright" && <label>
            Purchase value excluding stone charges (₹)
            <input type="number" min="0" step="0.01" value={purchaseValue} onChange={(e) => setPurchaseValue(e.target.value)} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>}
          <label>
            Making charges payable (₹)
            <input type="number" min="0" step="0.01" value={makingCharges} onChange={(e) => setMakingCharges(e.target.value)} className="mt-1 w-full rounded-lg border p-2.5" />
          </label>
        </div>
        {showFactory && (
          <form
            onSubmit={saveFactory}
            className="grid gap-3 rounded-lg bg-gray-50 p-4 md:grid-cols-3"
          >
            {["name", "phone", "address"].map((field) => (
              <input
                key={field}
                required={field === "name"}
                placeholder={field}
                value={factoryForm[field]}
                onChange={(e) =>
                  setFactoryForm({ ...factoryForm, [field]: e.target.value })
                }
                className="rounded border p-2"
              />
            ))}
            <button className="rounded-lg bg-matte-black p-2 text-white">
              Save factory
            </button>
          </form>
        )}
      </section>
      <section className="flex items-center justify-between gap-3 rounded-xl border-2 border-gold bg-amber-50 p-4">
        <div>
          <p className="font-bold">STONE LESS</p>
          <p className="text-sm text-gray-600">
            {stoneLess
              ? "On · Net weight deducts stone and tag weight."
              : "Off · Voucher net equals gross weight."}
          </p>
        </div>
        <label className="flex items-center gap-2">
          {stoneLess ? "ON" : "OFF"}
          <input
            type="checkbox"
            checked={stoneLess}
            onChange={(e) => setStoneLess(e.target.checked)}
            className="h-5 w-5"
          />
        </label>
      </section>
      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">Add incoming products</h2>
        <form onSubmit={addItem} className="flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Scan or enter factory tag number"
            className="min-w-0 flex-1 rounded-lg border p-2.5"
          />
          <button className="rounded-lg bg-matte-black px-5 py-2 text-white">
            Add
          </button>
        </form>
        <p className="mt-2 text-xs text-gray-500">
          Select a category and enter weights for each physical product.
          Repeated tags receive unique inventory IDs when finalized.
        </p>
      </section>
      <section className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full min-w-[1050px] text-sm">
          <thead className="bg-matte-black text-white">
            <tr>
              {[
                "Sl. No.",
                "Product Code",
                "Category",
                "Gross Weight",
                "Stone Weight",
                "Tag Weight",
                "Net Weight",
                "Percentage (%)",
                "Fine Weight",
                ...(stoneLess ? ["Stone Rate", "Stone Amount"] : []),
                "",
              ].map((label, i) => (
                <th key={i} className="p-3 text-left">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.length ? (
              items.map((item, index) => (
                <tr key={item.rowId}>
                  <td className="p-3">{index + 1}</td>
                  <td className="p-2">
                    <input
                      aria-label="Factory tag number"
                      value={item.factoryTagNumber}
                      onChange={(e) =>
                        change(item.rowId, "factoryTagNumber", e.target.value)
                      }
                      className="w-28 rounded border p-2"
                    />
                  </td>
                  <td className="p-2">
                    <select
                      aria-label="Category"
                      value={item.category}
                      onChange={(e) =>
                        change(item.rowId, "category", e.target.value)
                      }
                      className="w-40 rounded border p-2"
                    >
                      <option value="">Select category</option>
                      {categories.map((cat) => (
                        <option key={cat}>{cat}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-2">
                    {input(item, "grossWeight", "Gross weight")}
                  </td>
                  <td className="p-2">
                    {input(item, "stoneWeight", "Stone weight")}
                  </td>
                  <td className="p-2">
                    {input(item, "tagWeight", "Tag weight")}
                  </td>
                  <td className="p-2">{weight(net(item))}</td>
                  <td className="p-2">
                    {input(item, "percentage", "Percentage", "0.01")}
                  </td>
                  <td className="p-2">
                    {item.percentage === ""
                      ? "—"
                      : weight((net(item) * number(item.percentage)) / 100)}
                  </td>
                  {stoneLess && (
                    <>
                      <td className="p-2">
                        {input(item, "stoneRate", "Stone rate", "0.01")}
                      </td>
                      <td className="p-2 text-right">
                        ₹
                        {(
                          number(item.stoneWeight) * number(item.stoneRate)
                        ).toFixed(2)}
                      </td>
                    </>
                  )}
                  <td className="p-2">
                    <button
                      type="button"
                      aria-label="Remove product"
                      onClick={() =>
                        setItems((current) =>
                          current.filter((entry) => entry.rowId !== item.rowId),
                        )
                      }
                      className="text-red-600"
                    >
                      <DeleteOutline />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={12} className="p-8 text-center text-gray-500">
                  No products added yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Products", items.length],
          ["Gross weight", `${weight(totals.gross)} g`],
          ...(stoneLess ? [["Stone weight", `${weight(totals.stone)} g`]] : []),
          ["Net weight", `${weight(totals.net)} g`],
          ["Fine weight", `${weight(fineWeightFromUnits(totals.fine))} g`],
          ...(stoneLess
            ? [["Stone amount", `₹${totals.amount.toFixed(2)}`]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="font-bold">{value}</p>
          </div>
        ))}
      </section>
      <div className="flex flex-wrap justify-end gap-3">
        <Link to="/factory/purchases" className="rounded-lg border px-5 py-2">
          Back
        </Link>
        {id && (
          <button
            onClick={deleteDraft}
            disabled={busy}
            className="rounded-lg border border-red-300 px-5 py-2 text-red-700"
          >
            Delete draft
          </button>
        )}
        <button
          onClick={() => save(false)}
          disabled={busy}
          className="rounded-lg border px-5 py-2"
        >
          Save as draft
        </button>
        <button
          onClick={() => valid(true) && setConfirm(true)}
          disabled={busy || !items.length}
          className="rounded-lg bg-matte-black px-5 py-2 text-white"
        >
          Finalize voucher
        </button>
      </div>
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-6"
          >
            <h2 className="text-xl font-bold">Confirm purchase finalization</h2>
            <p>
              Finalize this purchase and add {items.length} products to In
              Stock?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirm(false)}
                className="rounded border px-4 py-2"
              >
                Cancel
              </button>
              <button
                disabled={busy}
                onClick={() => save(true)}
                className="rounded bg-matte-black px-4 py-2 text-white"
              >
                {busy ? "Finalizing…" : "Confirm finalization"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
