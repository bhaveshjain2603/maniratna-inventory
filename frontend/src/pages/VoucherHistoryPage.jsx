import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Add, PictureAsPdf, Visibility } from "@mui/icons-material";
import api from "../utils/api";
import { exportVoucherPdf } from "../utils/voucherPdf";

const VoucherHistoryPage = () => {
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    startDate: "",
    endDate: "",
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ vouchers: [], total: 0, pages: 0 });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .get("/vouchers", { params: { ...filters, page, limit: 10 } })
        .then((response) => setData(response.data))
        .catch(() => toast.error("Unable to load voucher history"))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [filters, page]);
  const update = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const weight = (value, places = 3) =>
    `${Number(value || 0).toFixed(places)} g`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">Sales documentation</p>
          <h1 className="text-2xl md:text-3xl font-bold text-matte-black">
            Voucher history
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
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl bg-white p-4 shadow-sm">
        <input
          value={filters.search}
          onChange={(e) => update("search", e.target.value)}
          placeholder="Voucher number or customer"
          className="rounded-lg border p-2.5"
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
        <label className="text-xs text-gray-500">
          From
          <input
            type="date"
            value={filters.startDate}
            onChange={(e) => update("startDate", e.target.value)}
            className="mt-1 block w-full rounded-lg border p-2"
          />
        </label>
        <label className="text-xs text-gray-500">
          To
          <input
            type="date"
            value={filters.endDate}
            onChange={(e) => update("endDate", e.target.value)}
            className="mt-1 block w-full rounded-lg border p-2"
          />
        </label>
      </section>
      <section className="overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px]">
            <thead className="bg-matte-black text-left text-xs text-white">
              <tr>
                {[
                  "Voucher",
                  "Date",
                  "Customer",
                  "Products",
                  "Gross",
                  "Net",
                  "Fine",
                  "Stone less",
                  "Stone amount",
                  "Status",
                  "Actions",
                ].map((head) => (
                  <th key={head} className="p-3">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan="12" className="p-10 text-center">
                    Loading vouchers…
                  </td>
                </tr>
              ) : data.vouchers.length === 0 ? (
                <tr>
                  <td colSpan="12" className="p-10 text-center text-gray-500">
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
                    <td className="p-3">{voucher.totals?.totalProducts}</td>
                    <td className="p-3">
                      {weight(voucher.totals?.totalGrossWeight)}
                    </td>
                    <td className="p-3">
                      {weight(voucher.totals?.totalNetWeight)}
                    </td>
                    <td className="p-3">
                      {weight(voucher.totals?.totalFineWeight, 3)}
                    </td>
                    <td className="p-3">{voucher.stoneLess ? "ON" : "OFF"}</td>
                    <td className="p-3">
                      {voucher.stoneLess
                        ? `₹${Number(voucher.totals?.totalStoneAmount || 0).toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="p-3">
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
        <div className="flex items-center justify-between border-t p-4 text-sm">
          <span>
            {data.total} voucher{data.total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, data.pages)}
            </span>
            <button
              disabled={page >= data.pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
export default VoucherHistoryPage;
