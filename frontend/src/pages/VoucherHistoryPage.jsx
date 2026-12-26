import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Add, PictureAsPdf, Visibility } from "@mui/icons-material";
import api from "../utils/api";
import { exportVoucherPdf } from "../utils/voucherPdf";
import { grossWeightByItemType } from "../utils/voucherItems";

const fetchAllVouchers = async (filters) => {
  const firstPage = await api.get("/vouchers", {
    params: { ...filters, page: 1, limit: 50 },
  });
  const pages = Math.max(1, Number(firstPage.data.pages) || 1);
  const remainingPages = await Promise.all(
    Array.from({ length: pages - 1 }, (_, index) =>
      api.get("/vouchers", {
        params: { ...filters, page: index + 2, limit: 50 },
      }),
    ),
  );
  return [
    ...(firstPage.data.vouchers || []),
    ...remainingPages.flatMap((response) => response.data.vouchers || []),
  ];
};

const VoucherHistoryPage = () => {
  const [filters, setFilters] = useState({
    search: "",
    status: "",
  });
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [data, setData] = useState({ vouchers: [], customers: [], total: 0, pages: 0 });
  const [recentVouchers, setRecentVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    api.get("/vouchers", { params: { page: 1, limit: 5 } })
      .then((response) => setRecentVouchers(response.data.vouchers || []))
      .catch(() => setRecentVouchers([]));
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      setLoadError("");
      const customerRequest = selectedCustomer
        ? Promise.resolve([])
        : api.get("/vouchers/customers").then((response) => response.data.customers || []);
      Promise.all([fetchAllVouchers(filters), customerRequest])
        .then(([vouchers, customerRecords]) => {
          if (selectedCustomer) {
            const matchesCustomer = (voucher) => {
              const voucherCustomerId = voucher.customer?._id || voucher.customer;
              if (selectedCustomer.customerKey.startsWith("legacy:")) {
                return !voucherCustomerId &&
                  (voucher.customerSnapshot?.name || "Customer not specified") === selectedCustomer.customerName;
              }
              return String(voucherCustomerId || "") === selectedCustomer.customerKey;
            };
            const customerVouchers = vouchers.filter(matchesCustomer);
            const total = customerVouchers.length;
            const limit = 10;
            setData({
              vouchers: customerVouchers.slice((page - 1) * limit, page * limit),
              customers: [],
              total,
              pages: Math.ceil(total / limit),
            });
            return;
          }

          const customerCards = new Map(
            customerRecords.map((customer) => [String(customer._id), {
              customerId: customer._id,
              customerKey: String(customer._id),
              customerName: customer.name,
              phone: customer.phone || "",
              voucherCount: 0,
              latestVoucherDate: null,
            }]),
          );
          vouchers.forEach((voucher) => {
            const customerId = voucher.customer?._id || voucher.customer;
            const customerName = voucher.customerSnapshot?.name || "Customer not specified";
            const customerKey = customerId ? String(customerId) : `legacy:${customerName}`;
            const card = customerCards.get(customerKey);
            if (card) {
              card.voucherCount += 1;
              if (!card.latestVoucherDate || new Date(voucher.voucherDate) > new Date(card.latestVoucherDate)) {
                card.latestVoucherDate = voucher.voucherDate;
              }
              card.phone ||= voucher.customerSnapshot?.phone || "";
            } else {
              customerCards.set(customerKey, {
                customerId: customerId || null,
                customerKey,
                customerName,
                phone: voucher.customerSnapshot?.phone || "",
                voucherCount: 1,
                latestVoucherDate: voucher.voucherDate,
              });
            }
          });

          const searchText = filters.search.trim().toLocaleLowerCase();
          let customers = [...customerCards.values()];
          if (searchText) {
            customers = customers.filter(
              (customer) => customer.customerName.toLocaleLowerCase().includes(searchText) || customer.voucherCount > 0,
            );
          }
          customers.sort((left, right) =>
            left.customerName.localeCompare(right.customerName) ||
            left.customerKey.localeCompare(right.customerKey),
          );
          const total = customers.length;
          const limit = 12;
          setData({
            vouchers: [],
            customers: customers.slice((page - 1) * limit, page * limit),
            total,
            pages: Math.ceil(total / limit),
          });
        })
        .catch((error) => {
          const message = error.response?.data?.message || error.message || "Unable to load voucher history";
          setLoadError(message);
          toast.error(message);
        })
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [filters, page, selectedCustomer]);
  const update = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const weight = (value, places = 3) =>
    `${Number(value || 0).toFixed(places)} g`;
  const renderPagination = (label) => (
    <div className="flex flex-col gap-3 border-t p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <span>
        {data.total} {label}{data.total === 1 ? "" : "s"}
      </span>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <button
          disabled={page <= 1}
          onClick={() => setPage((current) => current - 1)}
          className="rounded border px-3 py-1 disabled:opacity-40"
        >
          Previous
        </button>
        <span>Page {page} of {Math.max(1, data.pages)}</span>
        <button
          disabled={page >= data.pages}
          onClick={() => setPage((current) => current + 1)}
          className="rounded border px-3 py-1 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">Sales documentation</p>
          <h1 className="text-2xl md:text-3xl font-bold text-matte-black">
            {selectedCustomer ? `${selectedCustomer.customerName} vouchers` : "Voucher history"}
          </h1>
        </div>
        <Link
          to="/vouchers/new"
          className="rounded-lg bg-matte-black px-4 py-2.5 font-semibold text-white"
        >
          <Add className="mr-1" />
          Create new voucher
        </Link>
      </div>
      {!selectedCustomer && recentVouchers.length > 0 && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Recent sales vouchers</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {recentVouchers.map((voucher) => (
              <Link
                key={voucher._id}
                to={voucher.status === "Draft" ? `/vouchers/${voucher._id}/edit` : `/vouchers/${voucher._id}`}
                className="rounded-lg border p-3 hover:bg-gray-50"
              >
                <p className="font-semibold text-amber-800">{voucher.voucherNumber}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {voucher.customerSnapshot?.name || "Customer not specified"} · {voucher.status}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="bg-white rounded-lg shadow p-3 md:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-4">
        <input
          type="text"
          value={filters.search}
          onChange={(e) => update("search", e.target.value)}
          placeholder="Voucher number or customer"
          className="px-3 md:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold focus:border-transparent text-xs md:text-sm"
        />
        <select
          value={filters.status}
          onChange={(e) => update("status", e.target.value)}
          className="rounded-lg border p-2.5"
        >
          <option value="">All statuses</option>
          <option>Draft</option>
          <option>Finalized</option>
          <option>Cancelled</option>
        </select>
      </section>
      {!selectedCustomer ? (
        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          {loading ? (
            <p className="p-10 text-center text-sm text-gray-500">Loading customers…</p>
          ) : loadError ? (
            <p role="alert" className="p-10 text-center text-sm text-red-700">{loadError}</p>
          ) : data.customers?.length ? (
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.customers.map((customer) => (
                <article key={customer.customerKey} className="flex flex-col rounded-xl border border-gray-200 p-4 shadow-sm">
                  <h2 className="break-words text-lg font-semibold text-matte-black">{customer.customerName}</h2>
                  {customer.phone && <p className="mt-1 text-sm text-gray-500">{customer.phone}</p>}
                  <div className="mt-4 flex items-end justify-between gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-500">Vouchers</p>
                      <p className="font-semibold">{customer.voucherCount}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500">Latest voucher</p>
                      <p className="font-medium">
                        {customer.latestVoucherDate
                          ? new Date(customer.latestVoucherDate).toLocaleDateString("en-IN")
                          : "—"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setSelectedCustomer(customer);
                      setPage(1);
                    }}
                    className="mt-4 w-full rounded-lg bg-matte-black px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
                  >
                    View vouchers
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="p-10 text-center text-sm text-gray-500">No customers found</p>
          )}
          {renderPagination("customer")}
        </section>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setSelectedCustomer(null);
              setPage(1);
            }}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            ← All customers
          </button>
      <section className="overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[950px]">
            <thead className="bg-matte-black text-left text-xs text-white">
              <tr>
                {[
                  "Voucher",
                  "Date",
                  "Customer",
                  "Products",
                  "Gross Wt.",
                  "Net Wt.",
                  "Fine Wt.",
                  "Stone less",
                  "Stone amount",
                  "Status",
                  "Actions",
                ].map((head) => (
                  <th key={head} className={head === "Stone amount" ? "p-3 text-center" : "p-3"}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan="11" className="p-10 text-center">
                    Loading vouchers…
                  </td>
                </tr>
              ) : loadError ? (
                <tr><td colSpan="11" className="p-10 text-center text-red-700">{loadError}</td></tr>
              ) : data.vouchers.length === 0 ? (
                <tr>
                  <td colSpan="11" className="p-10 text-center text-gray-500">
                    No vouchers found
                  </td>
                </tr>
              ) : (
                data.vouchers.map((voucher) => (
                  <tr key={voucher._id} className="text-sm hover:bg-gray-50">
                    <td className="p-3 font-semibold text-amber-800">
                      {voucher.voucherNumber}
                    </td>
                    <td className="p-3">
                      {new Date(voucher.voucherDate).toLocaleDateString(
                        "en-IN",
                      )}
                    </td>
                    <td className="p-3">{voucher.customerSnapshot?.name}</td>
                    <td className="p-3 text-right">{voucher.totals?.totalProducts}</td>
                    <td className="p-3 text-right">
                      {weight(voucher.totals?.totalGrossWeight)}
                    </td>
                    <td className="p-3 text-right">
                      {weight(voucher.totals?.totalNetWeight)}
                    </td>
                    <td className="p-3 text-right">
                      {weight(voucher.totals?.totalFineWeight, 3)}
                    </td>
                    <td className="p-3 text-center">{voucher.stoneLess ? "ON" : "OFF"}</td>
                    <td className="p-3 text-right">
                      {voucher.stoneLess
                        ? `₹${Number(voucher.totals?.totalStoneAmount || 0).toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${voucher.status === "Cancelled" ? "bg-red-100 text-red-800" : voucher.status === "Draft" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                      >
                        {voucher.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        <Link
                          title={voucher.status === "Draft" ? "Edit draft" : "View voucher"}
                          to={voucher.status === "Draft" ? `/vouchers/${voucher._id}/edit` : `/vouchers/${voucher._id}`}
                          className="rounded p-2 hover:bg-gray-100"
                        >
                          <Visibility fontSize="small" />
                        </Link>
                        {voucher.status !== "Draft" && <button
                          title="Export PDF"
                          onClick={() =>
                            exportVoucherPdf(voucher) ||
                            toast.error("Allow pop-ups to print the voucher")
                          }
                          className="rounded p-2 hover:bg-gray-100"
                        >
                          <PictureAsPdf fontSize="small" />
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="divide-y xl:hidden">
          {loading ? (
            <p className="p-8 text-center text-sm text-gray-500">Loading vouchers…</p>
          ) : loadError ? (
            <p role="alert" className="p-8 text-center text-sm text-red-700">{loadError}</p>
          ) : data.vouchers.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">No vouchers found</p>
          ) : (
            data.vouchers.map((voucher) => {
              const grossBreakdown = grossWeightByItemType(voucher.items);
              return (
              <article key={voucher._id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-amber-800">
                      {voucher.voucherNumber}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {new Date(voucher.voucherDate).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${voucher.status === "Cancelled" ? "bg-red-100 text-red-800" : voucher.status === "Draft" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                  >
                    {voucher.status}
                  </span>
                </div>

                <p className="mt-3 break-words text-lg font-medium text-gray-800">
                  {voucher.customerSnapshot?.name || "Customer not specified"}
                </p>

                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-gray-50 p-3 text-sm">
                  <div>
                    <dt className="text-xs text-gray-500">Products</dt>
                    <dd className="font-medium">{voucher.totals?.totalProducts ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Gross weight</dt>
                    <dd className="font-medium">{weight(voucher.totals?.totalGrossWeight)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Total Gross Weight (Plain Items)</dt>
                    <dd className="font-medium">{weight(grossBreakdown.plain)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Total Gross Weight (Stone Items)</dt>
                    <dd className="font-medium">{weight(grossBreakdown.stone)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Net weight</dt>
                    <dd className="font-medium">{weight(voucher.totals?.totalNetWeight)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Fine weight</dt>
                    <dd className="font-medium">{weight(voucher.totals?.totalFineWeight)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500">Stone less</dt>
                    <dd className="font-medium">{voucher.stoneLess ? "On" : "Off"}</dd>
                  </div>
                  {voucher.stoneLess && (
                    <div>
                      <dt className="text-xs text-gray-500">Stone amount</dt>
                      <dd className="font-medium">₹{Number(voucher.totals?.totalStoneAmount || 0).toFixed(2)}</dd>
                    </div>
                  )}
                </dl>

                <div className="mt-3 flex gap-2">
                  <Link
                    to={voucher.status === "Draft" ? `/vouchers/${voucher._id}/edit` : `/vouchers/${voucher._id}`}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50"
                  >
                    <Visibility fontSize="small" />
                    {voucher.status === "Draft" ? "Edit draft" : "View voucher"}
                  </Link>
                  {voucher.status !== "Draft" && (
                    <button
                      title="Export PDF"
                      aria-label={`Export ${voucher.voucherNumber} as PDF`}
                      onClick={() => exportVoucherPdf(voucher) || toast.error("Allow pop-ups to print the voucher")}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                      <PictureAsPdf fontSize="small" />
                      View PDF
                    </button>
                  )}
                </div>
              </article>
              );
            })
          )}
        </div>

        {renderPagination("voucher")}
      </section>
        </>
      )}
    </div>
  );
};
export default VoucherHistoryPage;
