import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowBack, DeleteOutline, PersonAddAlt1 } from "@mui/icons-material";
import api from "../utils/api";
import { fineWeightFromUnits, fineWeightUnits } from "../utils/fineWeight";
import { sortVoucherItemsPlainFirst } from "../utils/voucherItems";

const num = (value) => Number(value || 0);
const round = (value, digits) => Number(Number(value).toFixed(digits));
const NUMBER_RESERVATION_KEY = "maniratnaVoucherNumberReservation";
let numberReservationRequest = null;
const localDateInput = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const VoucherCreatePage = () => {
  const navigate = useNavigate();
  const { id: draftId } = useParams();
  const productInput = useRef(null);
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [customerForm, setCustomerForm] = useState({
    name: "",
    phone: "",
    address: "",
  });
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [voucherDate, setVoucherDate] = useState(localDateInput);
  const [numberReservation, setNumberReservation] = useState(null);
  const [stoneLess, setStoneLess] = useState(false);
  const [pendingMode, setPendingMode] = useState(null);
  const [code, setCode] = useState("");
  const [duplicateCandidates, setDuplicateCandidates] = useState(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showFinalize, setShowFinalize] = useState(false);
  const [draftLoading, setDraftLoading] = useState(Boolean(draftId));

  useEffect(() => {
    api
      .get("/vouchers/customers")
      .then((r) => setCustomers(r.data.customers || []))
      .catch(() => toast.error("Unable to load customers"));
  }, []);
  useEffect(() => {
    if (draftId) return undefined;
    let active = true;
    let previousReservation = null;
    try {
      previousReservation = JSON.parse(
        sessionStorage.getItem(NUMBER_RESERVATION_KEY) || "null",
      );
    } catch {
      sessionStorage.removeItem(NUMBER_RESERVATION_KEY);
    }
    if (!numberReservationRequest) {
      numberReservationRequest = api
        .post("/vouchers/number", {
          reservationId: previousReservation?.reservationId,
        })
        .then((r) => {
          sessionStorage.setItem(NUMBER_RESERVATION_KEY, JSON.stringify(r.data));
          return r.data;
        })
        .finally(() => {
          numberReservationRequest = null;
        });
    }
    numberReservationRequest
      .then((reservation) => {
        if (active) setNumberReservation(reservation);
      })
      .catch(() => {
        if (active) toast.error("Unable to reserve a voucher number");
      });
    return () => {
      active = false;
    };
  }, [draftId]);
  useEffect(() => {
    if (!draftId) return undefined;
    let active = true;
    setDraftLoading(true);
    api
      .get(`/vouchers/${draftId}`)
      .then(({ data }) => {
        if (!active) return;
        const voucher = data.voucher;
        if (voucher.status !== "Draft") {
          toast.error("Only draft vouchers can be edited");
          navigate(`/vouchers/${draftId}`, { replace: true });
          return;
        }
        setVoucherDate(new Date(voucher.voucherDate).toISOString().slice(0, 10));
        setCustomerId(String(voucher.customer?._id || voucher.customer || ""));
        setStoneLess(Boolean(voucher.stoneLess));
        setNumberReservation({ voucherNumber: voucher.voucherNumber });
        setItems((voucher.items || []).map((item) => ({
          id: item.product?._id || item.product,
          productId: String(item.product?._id || item.product),
          productCode: item.productCode,
          factoryTagNumber: item.factoryTagNumber || item.productCode,
          category: item.category,
          grossWeight: Number(item.grossWeight),
          stoneWeight: Number(item.stoneWeight || 0),
          percentage: item.percentage == null ? "" : String(item.percentage),
          stoneRate: item.stoneRate == null ? 1000 : String(item.stoneRate),
        })));
      })
      .catch((error) => {
        toast.error(error.response?.data?.message || "Unable to load draft");
        navigate("/vouchers", { replace: true });
      })
      .finally(() => active && setDraftLoading(false));
    return () => { active = false; };
  }, [draftId, navigate]);
  const selectedCustomer = customers.find(
    (customer) => customer._id === customerId,
  );
  const totals = useMemo(
    () =>
      items.reduce(
        (sum, item) => {
          const net = stoneLess
            ? item.grossWeight - item.stoneWeight
            : item.grossWeight;
          const rate = stoneLess ? num(item.stoneRate) : 0;
          const fineUnits = fineWeightUnits(round(net, 3), num(item.percentage));
          return {
            count: sum.count + 1,
            gross: round(sum.gross + item.grossWeight, 3),
            plainGross: round(
              sum.plainGross + (item.stoneWeight > 0 ? 0 : item.grossWeight),
              3,
            ),
            stoneGross: round(
              sum.stoneGross + (item.stoneWeight > 0 ? item.grossWeight : 0),
              3,
            ),
            stone: round(sum.stone + (stoneLess ? item.stoneWeight : 0), 3),
            net: round(sum.net + net, 3),
            fineUnits: sum.fineUnits + fineUnits,
            plainFineUnits: sum.plainFineUnits + (item.stoneWeight > 0 ? 0 : fineUnits),
            stoneFineUnits: sum.stoneFineUnits + (item.stoneWeight > 0 ? fineUnits : 0),
            amount: round(
              sum.amount + (stoneLess ? item.stoneWeight * rate : 0),
              2,
            ),
          };
        },
        {
          count: 0,
          gross: 0,
          plainGross: 0,
          stoneGross: 0,
          stone: 0,
          net: 0,
          fineUnits: 0,
          plainFineUnits: 0,
          stoneFineUnits: 0,
          amount: 0,
        },
      ),
    [items, stoneLess],
  );
  const fineTotal = fineWeightFromUnits(totals.fineUnits);

  const requestModeChange = (next) => {
    if (next === stoneLess) return;
    if (items.length) setPendingMode(next);
    else setStoneLess(next);
  };
  const confirmMode = () => {
    if (
      pendingMode &&
      items.some((item) => item.stoneWeight > item.grossWeight)
    ) {
      toast.error(
        "Stone weight cannot exceed gross weight for STONE LESS mode",
      );
      setPendingMode(null);
      return;
    }
    setStoneLess(pendingMode);
    if (pendingMode)
      setItems((current) =>
        current.map((item) => ({ ...item, stoneRate: item.stoneRate ?? 1000 })),
      );
    setPendingMode(null);
  };

  const lookupProductCode = async (rawCode) => {
    const productCode = String(rawCode || "").trim().toUpperCase();
    if (!productCode) return { added: false };
    try {
      const response = await api.get(
        `/vouchers/products/${encodeURIComponent(productCode)}`,
        { params: { stoneLess, draftId } },
      );
      if (response.data.products?.length > 1) {
        setDuplicateCandidates({ code: productCode, products: response.data.products });
        return { choice: true };
      }
      const product = response.data.product;
      if (!product) {
        toast.error("Product not found");
        return { added: false };
      }
      if (items.some((item) => item.productId === String(product.id))) {
        toast.error("This product is already in the voucher");
        return { added: false };
      }
      setItems((current) => [
        ...current,
        { ...product, productId: product.id, percentage: "", stoneRate: 1000 },
      ]);
      setCode("");
      requestAnimationFrame(() => productInput.current?.focus());
      toast.success(`${product.factoryTagNumber || product.productCode} added to voucher`);
      return { added: true };
    } catch (error) {
      toast.error(error.response?.data?.message || "Product not found");
      return { added: false };
    }
  };

  const addProduct = async (event) => {
    event.preventDefault();
    await lookupProductCode(code);
  };

  const selectDuplicateCandidate = (product) => {
    if (!product.eligible) return;
    if (items.some((item) => item.productId === String(product.id))) {
      toast.error("A product with this code is already in the voucher");
      setDuplicateCandidates(null);
      return;
    }
    setItems((current) => [
      ...current,
      {
        id: product.id,
        productId: String(product.id),
        productCode: product.productCode,
        factoryTagNumber: product.factoryTagNumber || product.productCode,
        category: product.category,
        grossWeight: Number(product.grossWeight),
        stoneWeight: Number(product.stoneWeight || 0),
        percentage: "",
        stoneRate: 1000,
      },
    ]);
    setCode("");
    setDuplicateCandidates(null);
    requestAnimationFrame(() => productInput.current?.focus());
    toast.success(`${product.factoryTagNumber || product.productCode} added to voucher`);
  };

  const saveCustomer = async (event) => {
    event.preventDefault();
    try {
      const response = await api.post("/vouchers/customers", customerForm);
      const customer = response.data.customer;
      setCustomers((current) =>
        current.some((entry) => entry._id === customer._id)
          ? current
          : [...current, customer],
      );
      setCustomerId(customer._id);
      setShowCustomerForm(false);
      setCustomerForm({ name: "", phone: "", address: "" });
      toast.success("Customer ready");
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to save customer");
    }
  };

  const draftPayload = () => ({
    customerId: customerId || undefined,
    voucherDate,
    stoneLess,
    reservationId: draftId ? undefined : numberReservation?.reservationId,
    items: sortVoucherItemsPlainFirst(items).map((item) => ({
      productId: item.productId,
      percentage: item.percentage === "" ? null : num(item.percentage),
      stoneRate: stoneLess ? num(item.stoneRate) : null,
    })),
  });

  const saveDraft = async () => {
    if (!draftId && !numberReservation?.reservationId) {
      toast.error("Voucher number is still loading; please retry");
      return;
    }
    setBusy(true);
    try {
      const response = draftId
        ? await api.put(`/vouchers/${draftId}/draft`, draftPayload())
        : await api.post("/vouchers/drafts", draftPayload());
      const saved = response.data.voucher;
      toast.success("Voucher saved as draft");
      if (!draftId) {
        sessionStorage.removeItem(NUMBER_RESERVATION_KEY);
        setNumberReservation({ voucherNumber: saved.voucherNumber });
        navigate(`/vouchers/${saved._id}/edit`, { replace: true });
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.response?.data?.message || "Unable to save draft");
    } finally {
      setBusy(false);
    }
  };

  const finalize = async () => {
    if (!customerId) {
      toast.error("Select a customer");
      return;
    }
    if (!items.length) {
      toast.error("Add at least one product");
      return;
    }
    if (
      items.some(
        (item) =>
          item.percentage === "" ||
          !Number.isFinite(num(item.percentage)) ||
          num(item.percentage) < 0 ||
          num(item.percentage) > 100,
      )
    ) {
      toast.error("Enter a percentage from 0 to 100 for every product");
      return;
    }
    if (
      stoneLess &&
      items.some(
        (item) =>
          !Number.isFinite(num(item.stoneRate)) || num(item.stoneRate) < 0,
      )
    ) {
      toast.error("Stone rate cannot be negative");
      return;
    }
    setBusy(true);
    try {
      if (draftId) await api.put(`/vouchers/${draftId}/draft`, draftPayload());
      const response = draftId
        ? await api.post(`/vouchers/${draftId}/finalize`)
        : await api.post("/vouchers", draftPayload());
      toast.success("Voucher finalized and products marked sold");
      sessionStorage.removeItem(NUMBER_RESERVATION_KEY);
      navigate(`/vouchers/${response.data.voucher._id}`);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to finalize voucher",
      );
    } finally {
      setBusy(false);
      setShowFinalize(false);
    }
  };

  if (draftLoading) return <p className="p-8 text-center">Loading voucher draft…</p>;

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/vouchers" className="p-2 rounded-lg hover:bg-gray-100">
          <ArrowBack />
        </Link>
        <div>
          <p className="text-sm text-gray-500">
            Voucher / {draftId ? "Draft" : "New"}
          </p>
          <h1 className="text-2xl font-bold text-matte-black">
            {draftId ? "Edit voucher draft" : "Create sales voucher"}
          </h1>
        </div>
      </div>
      <section className="bg-white rounded-xl shadow-sm p-5 space-y-4">
        <h2 className="font-semibold text-lg">Voucher information</h2>
        <p className="text-sm text-gray-600">
          Voucher number:{" "}
          <strong className="text-matte-black">
            {numberReservation?.voucherNumber || "Generating…"}
          </strong>
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          <label className="text-sm font-medium">
            Voucher date
            <input
              type="date"
              value={voucherDate}
              onChange={(e) => setVoucherDate(e.target.value)}
              className="mt-1 w-full rounded-lg border p-2.5"
            />
          </label>
          <label className="text-sm font-medium">
            Customer
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 w-full rounded-lg border p-2.5"
            >
              <option value="">Select a customer</option>
              {customers.map((customer) => (
                <option key={customer._id} value={customer._id}>
                  {customer.name}
                  {customer.phone ? ` · ${customer.phone}` : ""}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() => setShowCustomerForm((value) => !value)}
            className="self-end rounded-lg border border-gold px-4 py-2.5 text-sm font-semibold text-matte-black"
          >
            <PersonAddAlt1 className="mr-2" fontSize="small" />
            Add customer
          </button>
        </div>
        {selectedCustomer && (
          <div className="text-sm text-gray-600">
            {selectedCustomer.phone || "No phone"}
            {selectedCustomer.address ? ` · ${selectedCustomer.address}` : ""}
          </div>
        )}
        {showCustomerForm && (
          <form
            onSubmit={saveCustomer}
            className="rounded-lg bg-gray-50 p-4 grid md:grid-cols-3 gap-3"
          >
            <input
              required
              placeholder="Customer name *"
              value={customerForm.name}
              onChange={(e) =>
                setCustomerForm({ ...customerForm, name: e.target.value })
              }
              className="rounded-lg border p-2"
            />
            <input
              placeholder="Contact"
              value={customerForm.phone}
              onChange={(e) =>
                setCustomerForm({ ...customerForm, phone: e.target.value })
              }
              className="rounded-lg border p-2"
            />
            <input
              placeholder="Address"
              value={customerForm.address}
              onChange={(e) =>
                setCustomerForm({ ...customerForm, address: e.target.value })
              }
              className="rounded-lg border p-2"
            />
            <div className="md:col-span-3 flex gap-2">
              <button className="rounded-lg bg-matte-black px-4 py-2 text-white">
                Save customer
              </button>
              <button
                type="button"
                onClick={() => setShowCustomerForm(false)}
                className="rounded-lg border px-4 py-2"
              >
                Close
              </button>
            </div>
          </form>
        )}
      </section>
      <section className="rounded-xl border-2 border-gold bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="font-bold tracking-wide text-matte-black">STONE LESS</p>
          <p className="text-sm text-gray-600">
            {stoneLess
              ? "On · Net weight deducts stone weight; stone amount is calculated."
              : "Off · Net weight equals gross weight."}
          </p>
        </div>
        <label className="flex items-center gap-3 font-semibold">
          <span>{stoneLess ? "ON" : "OFF"}</span>
          <input
            type="checkbox"
            checked={stoneLess}
            onChange={(e) => requestModeChange(e.target.checked)}
            className="h-5 w-5 accent-amber-700"
          />
        </label>
      </section>
      <section className="bg-white rounded-xl shadow-sm p-5">
        <h2 className="font-semibold text-lg mb-3">Add products</h2>
        <form onSubmit={addProduct} className="flex flex-col gap-2 sm:flex-row">
          <input
            ref={productInput}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Enter product code"
            className="min-w-0 flex-1 px-3 md:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold focus:border-transparent text-xs md:text-sm"
          />
          <button className="rounded-lg bg-matte-black px-5 py-2 font-semibold text-white">
            Add
          </button>
        </form>
        <p className="mt-2 text-xs text-gray-500">
          Only available individually tagged products can be added. Percentage
          is entered for each item.
        </p>
      </section>
      {duplicateCandidates && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-3 sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="duplicate-product-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
          >
            <h2 id="duplicate-product-title" className="text-lg font-bold text-matte-black">
              Multiple products match {duplicateCandidates.code}
            </h2>
            <p className="mt-1 text-sm text-gray-600">
              Select the exact in-stock inventory item to add.
            </p>
            <div className="mt-4 space-y-2">
              {duplicateCandidates.products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  disabled={!product.eligible}
                  onClick={() => selectDuplicateCandidate(product)}
                  className="w-full rounded-xl border p-3 text-left transition enabled:hover:border-gold enabled:hover:bg-amber-50 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-70"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-matte-black">{product.factoryTagNumber || product.productCode} · {product.category}</span>
                      {product.factoryTagNumber && product.factoryTagNumber !== product.productCode && <span className="block text-sm">Inventory ID: {product.productCode}</span>}
                      <span className="mt-1 block text-sm text-gray-600">
                        Gross {Number(product.grossWeight || 0).toFixed(3)} g · Stone {Number(product.stoneWeight || 0).toFixed(3)} g
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs ${product.eligible ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
                      {product.eligible ? "In Stock" : product.status}
                    </span>
                  </span>
                  {!product.eligible && (
                    <span className="mt-2 block text-xs text-red-700">{product.unavailableReason}</span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDuplicateCandidates(null)}
              className="mt-4 w-full rounded-lg border px-4 py-2 font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
          </section>
        </div>
      )}
      <section className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-matte-black text-white">
              <tr>
                {[
                  "Sl. No.",
                  "Product Code",
                  "Gross Weight",
                  ...(stoneLess ? ["Stone Weight"] : []),
                  "Net Weight",
                  "Percentage (%)",
                  "Fine Weight",
                  ...(stoneLess ? ["Stone Rate", "Stone Amount"] : []),
                  "",
                ].map((heading, index) => (
                  <th
                    key={`${heading}-${index}`}
                    className="p-3 text-left text-xs"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {sortVoucherItemsPlainFirst(items).map((item, index) => {
                const net = stoneLess
                  ? item.grossWeight - item.stoneWeight
                  : item.grossWeight;
                return (
                  <tr key={item.productId}>
                    <td className="p-3">{index + 1}</td>
                    <td className="p-3 font-semibold">{item.factoryTagNumber || item.productCode}</td>
                    <td className="p-3">{item.grossWeight.toFixed(3)}</td>
                    {stoneLess && (
                      <td className="p-3">{item.stoneWeight.toFixed(3)}</td>
                    )}
                    <td className="p-3">{net.toFixed(3)}</td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={item.percentage}
                        onChange={(e) =>
                          setItems((current) =>
                            current.map((entry) =>
                              entry.productId === item.productId
                                ? { ...entry, percentage: e.target.value }
                                : entry,
                            ),
                          )
                        }
                        className="w-24 rounded border p-2"
                        placeholder="%"
                      />
                    </td>
                    <td className="p-3">
                      {item.percentage === ""
                        ? "—"
                        : fineWeightFromUnits(
                            fineWeightUnits(round(net, 3), num(item.percentage)),
                          ).toFixed(3)}
                    </td>
                    {stoneLess && (
                      <>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.stoneRate}
                            onChange={(e) =>
                              setItems((current) =>
                                current.map((entry) =>
                                  entry.productId === item.productId
                                    ? { ...entry, stoneRate: e.target.value }
                                    : entry,
                                ),
                              )
                            }
                            className="w-24 rounded border p-2"
                          />
                        </td>
                        <td className="p-3">
                          ₹{(item.stoneWeight * num(item.stoneRate)).toFixed(2)}
                        </td>
                      </>
                    )}
                    <td className="p-2">
                      <button
                        aria-label="Remove product"
                        onClick={() =>
                          setItems((current) =>
                            current.filter(
                              (entry) => entry.productId !== item.productId,
                            ),
                          )
                        }
                        className="rounded p-2 text-red-600 hover:bg-red-50"
                      >
                        <DeleteOutline />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td
                    colSpan={stoneLess ? 10 : 8}
                    className="p-10 text-center text-gray-500"
                  >
                    No products added yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Products", totals.count],
          ["Gross weight", `${totals.gross.toFixed(3)} g`],
          ["Total Gross Weight (Plain Items)", `${totals.plainGross.toFixed(3)} g`],
          ["Total Gross Weight (Stone Items)", `${totals.stoneGross.toFixed(3)} g`],
          ...(stoneLess
            ? [["Stone weight", `${totals.stone.toFixed(3)} g`]]
            : []),
          ["Net weight", `${totals.net.toFixed(3)} g`],
          ["Fine weight", `${fineTotal.toFixed(3)} g`],
          ["Total Fine Weight (Plain Items)", `${fineWeightFromUnits(totals.plainFineUnits).toFixed(3)} g`],
          ["Total Fine Weight (Stone Items)", `${fineWeightFromUnits(totals.stoneFineUnits).toFixed(3)} g`],
          ...(stoneLess
            ? [["Stone amount", `₹${totals.amount.toFixed(2)}`]]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="bg-white rounded-xl p-4 shadow-sm">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="mt-1 font-bold text-matte-black">{value}</p>
          </div>
        ))}
      </section>
      <div className="flex flex-wrap justify-end gap-3">
        <button
          onClick={() => {
            if (!draftId) sessionStorage.removeItem(NUMBER_RESERVATION_KEY);
            navigate("/vouchers");
          }}
          className="rounded-lg border px-5 py-2.5"
        >
          {draftId ? "Back to vouchers" : "Discard unsaved"}
        </button>
        <button
          onClick={saveDraft}
          disabled={busy}
          className="rounded-lg bg-matte-black px-5 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : draftId ? "Save Draft Changes" : "SAVE AS DRAFT"}
        </button>
        {draftId && (
          <button
            onClick={() => setShowFinalize(true)}
            disabled={busy || !items.length}
            className="rounded-lg bg-amber-700 px-5 py-2.5 font-semibold text-white disabled:opacity-50"
          >
            Finalize Voucher
          </button>
        )}
      </div>

      {pendingMode !== null && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold">Change calculation mode?</h2>
            <p className="my-4 text-sm text-gray-600">
              Changing STONE LESS will recalculate all products currently in
              this voucher. Original inventory stone weights will be used.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPendingMode(null)}
                className="rounded-lg border px-4 py-2"
              >
                Cancel
              </button>
              <button
                onClick={confirmMode}
                className="rounded-lg bg-matte-black px-4 py-2 text-white"
              >
                Confirm change
              </button>
            </div>
          </div>
        </div>
      )}
      {draftId && showFinalize && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-xl font-bold">Finalize voucher?</h2>
            <p className="mt-1 text-sm text-gray-600">
              Inventory will be marked SOLD after the server rechecks
              availability.
            </p>
            <div className="my-4 space-y-2 rounded-lg bg-gray-50 p-4 text-sm">
              <p>
                <b>Voucher number:</b>{" "}
                {numberReservation?.voucherNumber || "Generating…"}
              </p>
              <p>
                <b>Date:</b> {voucherDate}
              </p>
              <p>
                <b>Customer:</b> {selectedCustomer?.name || "Not selected"}
              </p>
              <p>
                <b>STONE LESS:</b> {stoneLess ? "ON" : "OFF"}
              </p>
              <p>
                <b>Products:</b> {totals.count}
              </p>
              <p>
                <b>Gross / Net / Fine:</b> {totals.gross.toFixed(3)} g /{" "}
                {totals.net.toFixed(3)} g / {fineTotal.toFixed(3)} g
              </p>
              <p>
                <b>Gross weight — Plain / Stone Items:</b>{" "}
                {totals.plainGross.toFixed(3)} g / {totals.stoneGross.toFixed(3)} g
              </p>
              {stoneLess && (
                <p>
                  <b>Stone total / amount:</b> {totals.stone.toFixed(3)} g / ₹
                  {totals.amount.toFixed(2)}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowFinalize(false)}
                className="rounded-lg border px-4 py-2"
              >
                Review
              </button>
              <button
                onClick={finalize}
                disabled={busy}
                className="rounded-lg bg-amber-700 px-4 py-2 text-white"
              >
                {busy ? "Finalizing…" : "Confirm Finalization"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VoucherCreatePage;
