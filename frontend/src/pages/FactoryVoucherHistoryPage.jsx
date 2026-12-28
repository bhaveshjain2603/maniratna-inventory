import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Add, PictureAsPdf, Visibility } from "@mui/icons-material";
import api from "../utils/api";
import { exportFactoryVoucherPdf } from "../utils/factoryVoucherPdf";
import { grossWeightByItemType } from "../utils/voucherItems";

const weight = (value) => `${Number(value || 0).toFixed(3)} g`;

const FactoryVoucherHistoryPage = () => {
  const [filters, setFilters] = useState({ search: "", status: "" });
  const [stats, setStats] = useState(null);
  const [data, setData] = useState({ vouchers: [], total: 0, pages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const update = (key, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    api
      .get("/factory-vouchers/stats")
      .then((response) => setStats(response.data))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .get("/factory-vouchers", { params: { ...filters, page, limit: 10 } })
        .then((response) => setData(response.data))
        .catch((error) =>
          toast.error(
            error.response?.data?.message ||
              "Unable to load factory voucher history",
          ),
        )
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [filters, page]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">Factory</p>
          <h1 className="text-2xl font-bold text-matte-black md:text-3xl">
            Factory return voucher history
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
        <Link to="/factory/purchases" className="rounded-lg border px-4 py-2.5 font-semibold">Purchase history</Link>
        <Link to="/factory/purchases/new" className="rounded-lg border border-gold px-4 py-2.5 font-semibold">Purchase voucher</Link>
        <Link
          to="/factory/new"
          className="rounded-lg bg-matte-black px-4 py-2.5 font-semibold text-white"
        >
          <Add className="mr-1" />
          Create return voucher
        </Link>
        </div>
      </header>
      {stats && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {[
            ["Total vouchers", stats.totalVouchers],
            ["Draft vouchers", stats.draftVouchers],
            ["Finalized vouchers", stats.finalizedVouchers],
            ["Products returned", stats.totalProductsReturned],
            ["Gross returned", weight(stats.totalGrossWeightReturned)],
            ["Net returned", weight(stats.totalNetWeightReturned)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white p-4 shadow-sm">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="mt-1 font-bold">{value}</p>
            </div>
          ))}
        </section>
      )}
      {stats?.recentVouchers?.length > 0 && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Recent factory vouchers</h2>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {stats.recentVouchers.map((voucher) => (
              <Link
                key={voucher._id}
                to={
                  voucher.status === "Draft"
                    ? `/factory/${voucher._id}/edit`
                    : `/factory/${voucher._id}`
                }
                className="rounded-lg border p-3 hover:bg-gray-50"
              >
                <p className="font-semibold text-amber-800">
                  {voucher.factoryVoucherNumber}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {voucher.factorySnapshot?.name || "Factory"} ·{" "}
                  {voucher.status}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="grid grid-cols-1 gap-2 rounded-lg bg-white p-3 shadow sm:grid-cols-2">
        <input
          value={filters.search}
          onChange={(event) => update("search", event.target.value)}
          placeholder="Voucher number"
          className="rounded-lg border p-2.5"
        />
        <select
          value={filters.status}
          onChange={(event) => update("status", event.target.value)}
          className="rounded-lg border p-2.5"
        >
          <option value="">All statuses</option>
          <option>Draft</option>
          <option>Finalized</option>
        </select>
      </section>
      <section className="overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="divide-y xl:hidden">
          {loading ? <p className="p-8 text-center">Loading factory vouchers…</p> :
            !data.vouchers.length ? <p className="p-8 text-center text-gray-500">No factory vouchers found</p> :
            data.vouchers.map((voucher) => {
              const breakdown = grossWeightByItemType(voucher.items);
              const totals = voucher.totals || {};
              return <article key={voucher._id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-semibold text-amber-800">{voucher.factoryVoucherNumber}</p>
                    <p className="mt-1 text-xs text-gray-500">{new Date(voucher.voucherDate).toLocaleDateString("en-IN")}</p></div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${voucher.status === "Draft" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>{voucher.status}</span>
                </div>
                <p className="mt-3 text-lg font-medium text-gray-800">{voucher.factorySnapshot?.name || "Factory not specified"}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-gray-50 p-3 text-sm">
                  {[
                    ["Products", totals.totalProducts ?? 0],
                    ["Gross weight", weight(totals.totalGrossWeight)],
                    ["Total Gross Weight (Plain Items)", weight(breakdown.plain)],
                    ["Total Gross Weight (Stone Items)", weight(breakdown.stone)],
                    ["Net weight", weight(totals.totalNetWeight)],
                    ["Fine weight", weight(totals.totalFineWeight)],
                    ["Stone less", voucher.stoneLess !== false ? "On" : "Off"],
                    ...(voucher.stoneLess !== false ? [["Stone amount", `₹${Number(totals.totalStoneAmount || 0).toFixed(2)}`]] : []),
                  ].map(([label, value]) => <div key={label}><dt className="text-xs text-gray-500">{label}</dt><dd className="font-medium">{value}</dd></div>)}
                </dl>
                <div className="mt-3 flex gap-2">
                  <Link to={voucher.status === "Draft" ? `/factory/${voucher._id}/edit` : `/factory/${voucher._id}`} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium">
                    <Visibility fontSize="small" />{voucher.status === "Draft" ? "Edit draft" : "View voucher"}
                  </Link>
                  {voucher.status === "Finalized" && <button type="button" onClick={() => !exportFactoryVoucherPdf(voucher) && toast.error("Allow pop-ups to print the voucher")} className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium">
                    <PictureAsPdf fontSize="small" />View PDF
                  </button>}
                </div>
              </article>;
            })}
        </div>
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[850px]">
            <thead className="bg-matte-black text-left text-xs text-white">
              <tr>
                {[
                  "Factory Voucher",
                  "Date",
                  "Factory",
                  "Products",
                  "Gross",
                  "Net",
                  "Stone amount",
                  "Status",
                  "Created",
                  "Actions",
                ].map((heading) => (
                  <th key={heading} className={heading === "Stone amount" ? "p-3 text-right" : "p-3"}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center">
                    Loading factory vouchers…
                  </td>
                </tr>
              ) : !data.vouchers.length ? (
                <tr>
                  <td colSpan={10} className="p-10 text-center text-gray-500">
                    No factory vouchers found
                  </td>
                </tr>
              ) : (
                data.vouchers.map((voucher) => (
                  <tr key={voucher._id} className="text-sm hover:bg-gray-50">
                    <td className="p-3 font-semibold text-amber-800">
                      {voucher.factoryVoucherNumber}
                    </td>
                    <td className="p-3">
                      {new Date(voucher.voucherDate).toLocaleDateString(
                        "en-IN",
                      )}
                    </td>
                    <td className="p-3">
                      {voucher.factorySnapshot?.name || "—"}
                    </td>
                    <td className="p-3">
                      {voucher.totals?.totalProducts || 0}
                    </td>
                    <td className="p-3">
                      {weight(voucher.totals?.totalGrossWeight)}
                    </td>
                    <td className="p-3">
                      {weight(voucher.totals?.totalNetWeight)}
                    </td>
                    <td className="p-3 text-right">
                      {voucher.stoneLess !== false
                        ? `₹${Number(voucher.totals?.totalStoneAmount || 0).toFixed(2)}`
                        : "—"}
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${voucher.status === "Draft" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
                      >
                        {voucher.status}
                      </span>
                    </td>
                    <td className="p-3">
                      {new Date(voucher.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="p-3">
                      <div className="flex gap-1">
                        <Link
                          title={
                            voucher.status === "Draft"
                              ? "Edit draft"
                              : "View details"
                          }
                          to={
                            voucher.status === "Draft"
                              ? `/factory/${voucher._id}/edit`
                              : `/factory/${voucher._id}`
                          }
                          className="rounded p-2 hover:bg-gray-100"
                        >
                          <Visibility fontSize="small" />
                        </Link>
                        {voucher.status === "Finalized" && (
                          <button
                            title="Export PDF"
                            onClick={() =>
                              !exportFactoryVoucherPdf(voucher) &&
                              toast.error("Allow pop-ups to print the voucher")
                            }
                            className="rounded p-2 hover:bg-gray-100"
                          >
                            <PictureAsPdf fontSize="small" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-3 border-t p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span>
            {data.total} voucher{data.total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center justify-between gap-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <span>
              Page {page} of {Math.max(1, data.pages)}
            </span>
            <button
              disabled={page >= data.pages}
              onClick={() => setPage((current) => current + 1)}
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

export default FactoryVoucherHistoryPage;
