import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowBack, PictureAsPdf } from "@mui/icons-material";
import api from "../utils/api";
import { exportVoucherPdf } from "../utils/voucherPdf";
import {
  grossWeightByItemType,
  fineWeightByItemType,
  sortVoucherItemsPlainFirst,
} from "../utils/voucherItems";

const VoucherDetailPage = () => {
  const { id } = useParams();
  const [voucher, setVoucher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showCancel, setShowCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelMessage, setCancelMessage] = useState("");
  useEffect(() => {
    api
      .get(`/vouchers/${id}`)
      .then((response) => setVoucher(response.data.voucher))
      .catch((error) =>
        toast.error(error.response?.data?.message || "Unable to load voucher"),
      )
      .finally(() => setLoading(false));
  }, [id]);
  const cancel = async () => {
    if (!reason.trim()) {
      toast.error("Enter a cancellation reason");
      return;
    }
    setBusy(true);
    setCancelMessage("");
    try {
      const response = await api.post(`/vouchers/${id}/cancel`, { reason }, { timeout: 45000 });
      setVoucher(response.data.voucher);
      setShowCancel(false);
      toast.success("Voucher cancelled and products restored");
    } catch (error) {
      if (!error.response) {
        // A timed out request may still have committed on the server.
        try {
          const { data } = await api.get(`/vouchers/${id}`, { timeout: 10000 });
          setVoucher(data.voucher);
          if (data.voucher.status === "Cancelled") {
            setShowCancel(false);
            toast.success("Voucher cancelled and products restored");
            return;
          }
        } catch { /* The current voucher status could not be confirmed. */ }
        setCancelMessage("Cancellation could not be confirmed. Refresh the voucher status before trying again.");
      } else {
        setCancelMessage(error.response.data?.message || "Unable to cancel voucher");
      }
      toast.error(error.response?.data?.message || "Cancellation could not be confirmed");
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <p className="p-8 text-center">Loading voucher…</p>;
  if (!voucher)
    return (
      <div className="space-y-4">
        <Link to="/vouchers" className="text-amber-800">
          ← Voucher history
        </Link>
        <p>Voucher not found.</p>
      </div>
    );
  const stoneLess = Boolean(voucher.stoneLess);
  const totals = voucher.totals || {};
  const grossWeightBreakdown = grossWeightByItemType(voucher.items);
  const fineWeightBreakdown = fineWeightByItemType(voucher.items);
  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/vouchers" className="rounded-lg p-2 hover:bg-gray-100">
            <ArrowBack />
          </Link>
          <div>
            <p className="text-sm text-gray-500">Voucher history</p>
            <h1 className="text-2xl font-bold text-matte-black">
              {voucher.voucherNumber}
            </h1>
          </div>
        </div>
        <div className="flex gap-2">
          {voucher.status === "Draft" ? (
            <Link
              to={`/vouchers/${voucher._id}/edit`}
              className="rounded-lg bg-matte-black px-4 py-2 font-semibold text-white"
            >
              Edit draft
            </Link>
          ) : <button
            onClick={() =>
              exportVoucherPdf(voucher) ||
              toast.error("Allow pop-ups to print the voucher")
            }
            className="rounded-lg border px-4 py-2"
          >
            <PictureAsPdf className="mr-1" />
            Export PDF
          </button>}
          {voucher.status === "Finalized" && (
            <button
              onClick={() => setShowCancel(true)}
              className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white"
            >
              Cancel voucher
            </button>
          )}
        </div>
      </div>
      <section className="grid md:grid-cols-3 gap-4 rounded-xl bg-white p-5 shadow-sm">
        <div>
          <p className="text-xs text-gray-500">Date</p>
          <p className="font-semibold">
            {new Date(voucher.voucherDate).toLocaleDateString("en-IN")}
          </p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Customer</p>
          <p className="font-semibold">{voucher.customerSnapshot?.name}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Contact</p>
          <p className="font-semibold">
            {voucher.customerSnapshot?.phone || "—"}
          </p>
        </div>
        {voucher.customerSnapshot?.address && (
          <div className="md:col-span-2">
            <p className="text-xs text-gray-500">Address</p>
            <p>{voucher.customerSnapshot.address}</p>
          </div>
        )}
        <div>
          <p className="text-xs text-gray-500">STONE LESS</p>
          <p className="font-semibold">{stoneLess ? "ON" : "OFF"}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">Status</p>
          <p className="font-semibold">{voucher.status}</p>
        </div>
        {voucher.status === "Cancelled" && (
          <div>
            <p className="text-xs text-gray-500">Cancelled</p>
            <p>
              {voucher.cancellationReason} ·{" "}
              {new Date(voucher.cancelledAt).toLocaleDateString("en-IN")}
            </p>
          </div>
        )}
      </section>
      <section className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full min-w-[700px]">
          <thead className="bg-matte-black text-left text-xs text-white">
            <tr>
              {[
                "Sl. No.",
                "Product Code",
                "Gross Weight",
                ...(stoneLess ? ["Stone Weight"] : []),
                "Net Weight",
                "Percentage (%)",
                "Fine Weight",
                ...(stoneLess ? ["Stone Amount"] : []),
              ].map((heading) => (
                <th key={heading} className={`p-3 ${heading === "Product Code" ? "text-left" : heading === "Stone Amount" ? "text-right" : "text-center"}`}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {sortVoucherItemsPlainFirst(voucher.items).map((item, index) => (
              <tr key={String(item.product || item.productCode)}>
                <td className="p-3 text-center">{index + 1}</td>
                <td className="p-3 font-semibold">{item.factoryTagNumber || item.productCode}</td>
                <td className="p-3 text-center">{Number(item.grossWeight).toFixed(3)}</td>
                {stoneLess && (
                  <td className="p-3 text-center">
                    {Number(item.stoneWeight || 0).toFixed(3)}
                  </td>
                )}
                <td className="p-3 text-center">{Number(item.netWeight).toFixed(3)}</td>
                <td className="p-3 text-center">{Number(item.percentage).toFixed(2)}%</td>
                <td className="p-3 text-center">{Number(item.fineWeight).toFixed(3)}</td>
                {stoneLess && (
                  <td className="p-3 text-right">
                    ₹{Number(item.stoneAmount || 0).toFixed(2)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {[
          ["Total Products", totals.totalProducts],
          [
            "Total Gross Weight",
            `${Number(totals.totalGrossWeight).toFixed(3)} g`,
          ],
          [
            "Total Gross Weight (Plain Items)",
            `${grossWeightBreakdown.plain.toFixed(3)} g`,
          ],
          [
            "Total Gross Weight (Stone Items)",
            `${grossWeightBreakdown.stone.toFixed(3)} g`,
          ],
          ...(stoneLess
            ? [
                [
                  "Total Stone Weight",
                  `${Number(totals.totalStoneWeight).toFixed(3)} g`,
                ],
              ]
            : []),
          ["Total Net Weight", `${Number(totals.totalNetWeight).toFixed(3)} g`],
          [
            "Total Fine Weight",
            `${Number(totals.totalFineWeight).toFixed(3)} g`,
          ],
          ["Total Fine Weight (Plain Items)", `${fineWeightBreakdown.plain.toFixed(3)} g`],
          ["Total Fine Weight (Stone Items)", `${fineWeightBreakdown.stone.toFixed(3)} g`],
          ...(stoneLess
            ? [
                [
                  "Total Stone Amount",
                  `₹${Number(totals.totalStoneAmount).toFixed(2)}`,
                ],
              ]
            : []),
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">{label}</p>
            <p className="mt-1 font-bold">{value}</p>
          </div>
        ))}
      </section>
      {showCancel && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-xl bg-white p-6"
          >
            <h2 className="text-lg font-bold">
              Cancel voucher {voucher.voucherNumber}?
            </h2>
            <p className="my-3 text-sm text-gray-600">
              Products will return to In Stock. The original voucher and SOLD
              history remain recorded.
            </p>
            <label className="text-sm font-medium">
              Reason
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows="3"
                className="mt-1 w-full rounded-lg border p-2"
              />
            </label>
            {cancelMessage && <p role="alert" className="mt-3 text-sm text-red-700">{cancelMessage}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowCancel(false)}
                disabled={busy}
                className="rounded-lg border px-4 py-2"
              >
                Keep voucher
              </button>
              <button
                onClick={cancel}
                disabled={busy}
                className="rounded-lg bg-red-700 px-4 py-2 text-white"
              >
                {busy ? "Cancelling…" : "Confirm cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default VoucherDetailPage;
