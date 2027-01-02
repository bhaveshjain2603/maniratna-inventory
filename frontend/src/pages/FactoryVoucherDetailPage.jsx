import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowBack, PictureAsPdf } from '@mui/icons-material';
import api from '../utils/api';
import { exportFactoryVoucherPdf } from '../utils/factoryVoucherPdf';
import { fineWeightByItemType, weightBreakdownCards } from '../utils/voucherItems';

const FactoryVoucherDetailPage = ({ purchase = false }) => {
  const { id } = useParams();
  const base = purchase ? '/factory/purchases' : '/factory/returns';
  const endpoint = purchase ? '/factory-purchases' : '/factory-vouchers';
  const [voucher, setVoucher] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get(`${endpoint}/${id}`).then((response) => setVoucher(response.data.voucher))
      .catch((error) => toast.error(error.response?.data?.message || 'Unable to load factory voucher'))
      .finally(() => setLoading(false));
  }, [id, endpoint]);
  if (loading) return <p className="p-8 text-center">Loading factory voucher…</p>;
  if (!voucher) return <div><Link to={base}>← Factory voucher history</Link><p>Factory voucher not found.</p></div>;
  const orderedItems = [...(voucher.items || [])].sort((a, b) => Number(Number(a.stoneWeight) > 0) - Number(Number(b.stoneWeight) > 0));
  const weightTotals = orderedItems.reduce((sum, item) => {
    const gross = Number(item.grossWeight || 0);
    const hasStone = Number(item.stoneWeight || 0) > 0;
    sum.plainGross += hasStone ? 0 : gross;
    sum.stoneGross += hasStone ? gross : 0;
    return sum;
  }, { plainGross: 0, stoneGross: 0 });
  const fineWeightBreakdown = fineWeightByItemType(voucher.items);
  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Link to={base} className="rounded-lg p-2 hover:bg-gray-100"><ArrowBack/></Link><div><p className="text-sm text-gray-500">{purchase ? "Factory purchase voucher" : "Factory return voucher"}</p><h1 className="text-2xl font-bold text-matte-black">{voucher.factoryVoucherNumber}</h1></div></div><div className="flex gap-2">{voucher.status === 'Draft' ? <Link to={`${base}/${id}/edit`} className="rounded-lg bg-matte-black px-4 py-2 text-white">Edit draft</Link> : <button onClick={() => !exportFactoryVoucherPdf(voucher, purchase) && toast.error('Allow pop-ups to print the voucher')} className="rounded-lg border px-4 py-2"><PictureAsPdf className="mr-1"/>Export PDF</button>}</div></header>
    <section className="grid gap-4 rounded-xl bg-white p-5 shadow-sm md:grid-cols-3">{[['Date', new Date(voucher.voucherDate).toLocaleDateString('en-IN')], ['Factory', voucher.factorySnapshot?.name || '—'], ['Contact', voucher.factorySnapshot?.phone || '—'], ['Address', voucher.factorySnapshot?.address || '—'], ['Status', voucher.status]].map(([label, value]) => <div key={label}><p className="text-xs text-gray-500">{label}</p><p className="font-semibold">{value}</p></div>)}</section>
    <section className="overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px]">
          <thead className="bg-matte-black text-xs text-white">
            <tr>
              {['Sl. No.', 'Product Code', ...(purchase ? ['Category'] : []), 'Gross Weight', ...(voucher.stoneLess === false ? [] : ['Stone Weight']), 'Net Weight', ...(purchase ? [] : ['Percentage (%)', 'Fine Weight']), ...(voucher.stoneLess === false ? [] : ['Stone Amount'])].map((heading) => (
                <th key={heading} className={`p-3 ${heading === 'Product Code' ? 'text-left' : heading === 'Stone Amount' ? 'text-right' : 'text-center'}`}>{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {orderedItems.map((item, index) => (
              <tr key={`${item.productCode}-${index}`}>
                <td className="p-3 text-center">{index + 1}</td>
                <td className="p-3 text-left font-semibold">{item.factoryTagNumber || item.productCode}</td>
                {purchase && <td className="p-3 text-center">{item.category}</td>}
                <td className="p-3 text-center">{Number(item.grossWeight).toFixed(3)} g</td>
                {voucher.stoneLess !== false && <td className="p-3 text-center">{item.stoneWeight == null ? '—' : `${Number(item.stoneWeight).toFixed(3)} g`}</td>}
                <td className="p-3 text-center">{Number(item.netWeight ?? item.grossWeight).toFixed(3)} g</td>
                {!purchase && <><td className="p-3 text-center">{item.percentage == null ? '—' : `${Number(item.percentage).toFixed(2)}%`}</td>
                <td className="p-3 text-center">{item.percentage == null ? '—' : `${Number(item.fineWeight || 0).toFixed(3)} g`}</td></>}
                {voucher.stoneLess !== false && <td className="p-3 text-right">{item.stoneAmount == null ? '—' : `₹${Number(item.stoneAmount).toFixed(2)}`}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
    <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {[
        ['Total Products', voucher.totals?.totalProducts],
        ['Gross weight', `${Number(voucher.totals?.totalGrossWeight || 0).toFixed(3)} g`],
        ...(purchase
          ? weightBreakdownCards(voucher.items, voucher.stoneLess !== false).map(([label, value]) => [label, `${value.toFixed(3)} g`])
          : [['Total Gross Weight (Plain Items)', `${weightTotals.plainGross.toFixed(3)} g`], ['Total Gross Weight (Stone Items)', `${weightTotals.stoneGross.toFixed(3)} g`]]),
        ...(voucher.stoneLess === false ? [] : [['Stone weight', `${Number(voucher.totals?.totalStoneWeight || 0).toFixed(3)} g`]]),
        ['Net weight', `${Number(voucher.totals?.totalNetWeight || 0).toFixed(3)} g`],
        ...(!purchase ? [
          ['Fine weight', `${Number(voucher.totals?.totalFineWeight || 0).toFixed(3)} g`],
          ['Total Fine Weight (Plain Items)', `${fineWeightBreakdown.plain.toFixed(3)} g`],
          ['Total Fine Weight (Stone Items)', `${fineWeightBreakdown.stone.toFixed(3)} g`],
        ] : []),
        ...(voucher.stoneLess === false ? [] : [['Stone amount', `₹${Number(voucher.totals?.totalStoneAmount || 0).toFixed(2)}`]]),
      ].map(([label, value]) => <div key={label} className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 font-bold">{value ?? '—'}</p></div>)}
    </section>
  </div>;
};

export default FactoryVoucherDetailPage;
