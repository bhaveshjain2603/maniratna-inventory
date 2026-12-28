import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Add, ArrowBack, PictureAsPdf, Visibility } from '@mui/icons-material';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { exportFactoryVoucherPdf } from '../utils/factoryVoucherPdf';

export default function FactoryPurchaseHistoryPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ vouchers: [], pages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/factory-purchases', { params: { page } }).then((response) => {
      if (active) setData(response.data);
    }).catch((error) => { if (active) toast.error(error.response?.data?.message || 'Unable to load purchases'); })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [page]);
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><Link to="/factory" className="rounded-lg p-2"><ArrowBack /></Link>
        <div><p className="text-sm text-gray-500">Factory</p><h1 className="text-2xl font-bold md:text-3xl">Purchase voucher history</h1></div></div>
      <div className="flex flex-wrap gap-2"><Link to="/factory" className="rounded-lg border px-4 py-2">Return vouchers</Link>
        <Link to="/factory/purchases/new" className="rounded-lg bg-matte-black px-4 py-2.5 font-semibold text-white"><Add className="mr-1" />Create purchase voucher</Link></div>
    </header>
    <section className="overflow-hidden rounded-xl bg-white shadow-sm">
      {loading ? <p className="p-8 text-center">Loading purchases…</p> : !data.vouchers.length ? <p className="p-8 text-center text-gray-500">No purchase vouchers found</p> : <>
        <div className="divide-y md:hidden">{data.vouchers.map((voucher) => <article key={voucher._id} className="space-y-2 p-4">
          <div className="flex justify-between"><strong>{voucher.factoryVoucherNumber}</strong><span>{voucher.status}</span></div>
          <p>{voucher.factorySnapshot?.name}</p><p className="text-sm text-gray-500">{new Date(voucher.voucherDate).toLocaleDateString('en-IN')}</p>
          <p>{voucher.totals?.totalProducts || 0} products · {Number(voucher.totals?.totalGrossWeight || 0).toFixed(3)} g</p>
          <div className="flex gap-2"><Link to={`/factory/purchases/${voucher._id}`} className="rounded border px-3 py-2"><Visibility fontSize="small" /> View</Link>
            {voucher.status === 'Draft' ? <Link to={`/factory/purchases/${voucher._id}/edit`} className="rounded border px-3 py-2">Edit draft</Link> :
              <button onClick={() => !exportFactoryVoucherPdf(voucher, true) && toast.error('Allow pop-ups to print')} className="rounded border px-3 py-2"><PictureAsPdf fontSize="small" /> PDF</button>}</div>
        </article>)}</div>
        <div className="hidden overflow-x-auto md:block"><table className="w-full text-sm"><thead className="bg-matte-black text-white"><tr>
          {['Voucher', 'Date', 'Factory', 'Products', 'Gross', 'Net', 'Status', 'Actions'].map((h) => <th key={h} className="p-3 text-left">{h}</th>)}
        </tr></thead><tbody className="divide-y">{data.vouchers.map((voucher) => <tr key={voucher._id}>
          <td className="p-3 font-semibold">{voucher.factoryVoucherNumber}</td><td className="p-3">{new Date(voucher.voucherDate).toLocaleDateString('en-IN')}</td>
          <td className="p-3">{voucher.factorySnapshot?.name}</td><td className="p-3">{voucher.totals?.totalProducts || 0}</td>
          <td className="p-3">{Number(voucher.totals?.totalGrossWeight || 0).toFixed(3)} g</td><td className="p-3">{Number(voucher.totals?.totalNetWeight || 0).toFixed(3)} g</td>
          <td className="p-3">{voucher.status}</td><td className="p-3"><div className="flex gap-2">
            <Link aria-label="View voucher" to={`/factory/purchases/${voucher._id}`} className="rounded border p-2"><Visibility fontSize="small" /></Link>
            {voucher.status === 'Draft' ? <Link to={`/factory/purchases/${voucher._id}/edit`} className="rounded border p-2">Edit</Link> :
              <button aria-label="View PDF" onClick={() => !exportFactoryVoucherPdf(voucher, true) && toast.error('Allow pop-ups to print')} className="rounded border p-2"><PictureAsPdf fontSize="small" /></button>}
          </div></td>
        </tr>)}</tbody></table></div>
      </>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-sm"><span>{data.total} vouchers</span>
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button>
        <span>Page {page} of {Math.max(1, data.pages)}</span><button disabled={page >= data.pages} onClick={() => setPage(page + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></footer>
    </section>
  </div>;
}
