import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowBack, PictureAsPdf } from '@mui/icons-material';
import api from '../utils/api';
import { exportFactoryVoucherPdf } from '../utils/factoryVoucherPdf';

const FactoryVoucherDetailPage = () => {
  const { id } = useParams();
  const [voucher, setVoucher] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get(`/factory-vouchers/${id}`).then((response) => setVoucher(response.data.voucher))
      .catch((error) => toast.error(error.response?.data?.message || 'Unable to load factory voucher'))
      .finally(() => setLoading(false));
  }, [id]);
  if (loading) return <p className="p-8 text-center">Loading factory voucher…</p>;
  if (!voucher) return <div><Link to="/factory">← Factory voucher history</Link><p>Factory voucher not found.</p></div>;
  const orderedItems = [...(voucher.items || [])].sort((a, b) => Number(Number(a.stoneWeight) > 0) - Number(Number(b.stoneWeight) > 0));
  const weightTotals = orderedItems.reduce((sum, item) => {
    const gross = Number(item.grossWeight || 0);
    const hasStone = Number(item.stoneWeight || 0) > 0;
    sum.plainGross += hasStone ? 0 : gross;
    sum.stoneGross += hasStone ? gross : 0;
    return sum;
  }, { plainGross: 0, stoneGross: 0 });
  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Link to="/factory" className="rounded-lg p-2 hover:bg-gray-100"><ArrowBack/></Link><div><p className="text-sm text-gray-500">Factory voucher</p><h1 className="text-2xl font-bold text-matte-black">{voucher.factoryVoucherNumber}</h1></div></div><div className="flex gap-2">{voucher.status === 'Draft' ? <Link to={`/factory/${id}/edit`} className="rounded-lg bg-matte-black px-4 py-2 text-white">Edit draft</Link> : <button onClick={() => !exportFactoryVoucherPdf(voucher) && toast.error('Allow pop-ups to print the voucher')} className="rounded-lg border px-4 py-2"><PictureAsPdf className="mr-1"/>Export PDF</button>}</div></header>
    <section className="grid gap-4 rounded-xl bg-white p-5 shadow-sm md:grid-cols-3">{[['Date', new Date(voucher.voucherDate).toLocaleDateString('en-IN')], ['Factory', voucher.factorySnapshot?.name || '—'], ['Contact', voucher.factorySnapshot?.phone || '—'], ['Address', voucher.factorySnapshot?.address || '—'], ['Status', voucher.status]].map(([label, value]) => <div key={label}><p className="text-xs text-gray-500">{label}</p><p className="font-semibold">{value}</p></div>)}</section>
    <section className="overflow-x-auto rounded-xl bg-white shadow-sm"><table className="w-full min-w-[750px]"><thead className="bg-matte-black text-left text-xs text-white"><tr>{['Sl. No.', 'Product Code', 'Category', 'Gross Weight', ...(voucher.stoneLess === false ? [] : ['Stone Weight']), 'Net Weight'].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead><tbody className="divide-y">{orderedItems.map((item, index) => <tr key={`${item.productCode}-${index}`}><td className="p-3">{index + 1}</td><td className="p-3 font-semibold">{item.productCode}</td><td className="p-3">{item.category}</td><td className="p-3">{Number(item.grossWeight).toFixed(3)} g</td>{voucher.stoneLess !== false && <td className="p-3">{item.stoneWeight == null ? '—' : `${Number(item.stoneWeight).toFixed(3)} g`}</td>}<td className="p-3">{voucher.stoneLess === false ? `${Number(item.grossWeight).toFixed(3)} g` : item.netWeight == null ? '—' : `${Number(item.netWeight).toFixed(3)} g`}</td></tr>)}</tbody></table></section>
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">{[['Total Products', voucher.totals?.totalProducts], ['Total Gross Weight', `${Number(voucher.totals?.totalGrossWeight || 0).toFixed(3)} g`], ['Total Gross Weight (Plain Items)', `${weightTotals.plainGross.toFixed(3)} g`], ['Total Gross Weight (Stone Items)', `${weightTotals.stoneGross.toFixed(3)} g`], ['Total Stone Weight', voucher.stoneLess === false ? '—' : `${Number(voucher.totals?.totalStoneWeight || 0).toFixed(3)} g`], ['Total Net Weight', `${Number(voucher.stoneLess === false ? voucher.totals?.totalGrossWeight || 0 : voucher.totals?.totalNetWeight || 0).toFixed(3)} g`]].map(([label, value]) => <div key={label} className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 font-bold">{value ?? '—'}</p></div>)}</section>
  </div>;
};

export default FactoryVoucherDetailPage;
