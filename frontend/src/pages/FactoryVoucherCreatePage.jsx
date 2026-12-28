import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowBack, DeleteOutline, PersonAddAlt1 } from '@mui/icons-material';
import api from '../utils/api';
import { fineWeightFromUnits, fineWeightUnits } from '../utils/fineWeight';

const num = (value) => Number(value || 0);
const round = (value, digits = 3) => Number(Number(value).toFixed(digits));

const dateToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const FactoryVoucherCreatePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [factories, setFactories] = useState([]);
  const [factoryId, setFactoryId] = useState('');
  const [factoryForm, setFactoryForm] = useState({ name: '', phone: '', address: '' });
  const [showFactoryForm, setShowFactoryForm] = useState(false);
  const [voucherNumber, setVoucherNumber] = useState('');
  const [voucherDate, setVoucherDate] = useState(dateToday);
  const [stoneLess, setStoneLess] = useState(true);
  const [code, setCode] = useState('');
  const [matches, setMatches] = useState(null);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(id));
  const [confirmFinalize, setConfirmFinalize] = useState(false);

  useEffect(() => {
    api.get('/factory-vouchers/factories').then((response) => setFactories(response.data.factories || []))
      .catch(() => toast.error('Unable to load factories'));
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api.get(`/factory-vouchers/${id}`).then(({ data }) => {
      const voucher = data.voucher;
      if (voucher.status !== 'Draft') {
        toast.error('Only draft factory vouchers can be edited');
        navigate(`/factory/returns/${id}`, { replace: true });
        return;
      }
      if (!active) return;
      setVoucherNumber(voucher.factoryVoucherNumber);
      setVoucherDate(new Date(voucher.voucherDate).toISOString().slice(0, 10));
      setFactoryId(String(voucher.factory?._id || voucher.factory || ''));
      setStoneLess(voucher.stoneLess !== false);
      setItems((voucher.items || []).map((item) => ({
        productId: String(item.product?._id || item.product),
        productCode: item.productCode,
        factoryTagNumber: item.factoryTagNumber || item.productCode,
        category: item.category,
        grossWeight: Number(item.grossWeight),
        stoneWeight: Number(item.stoneWeight || 0),
        netWeight: item.netWeight == null ? null : Number(item.netWeight),
        percentage: item.percentage == null ? '' : String(item.percentage),
        stoneRate: item.stoneRate == null ? '1000' : String(item.stoneRate),
        status: 'In Stock',
      })));
    }).catch((error) => {
      toast.error(error.response?.data?.message || 'Unable to load factory voucher draft');
      navigate('/factory/returns', { replace: true });
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id, navigate]);

  const factory = factories.find((entry) => entry._id === factoryId);
  const orderedItems = useMemo(() => [...items].sort((a, b) => Number(a.stoneWeight > 0) - Number(b.stoneWeight > 0)), [items]);
  const totals = useMemo(() => {
    const sums = items.reduce((sum, item) => {
    const net = stoneLess ? item.netWeight : item.grossWeight;
    const fine = item.percentage === '' ? 0 : fineWeightUnits(round(net), num(item.percentage));
    return {
      products: sum.products + 1,
      gross: round(sum.gross + item.grossWeight),
      plainGross: round(sum.plainGross + (item.stoneWeight > 0 ? 0 : item.grossWeight)),
      stoneGross: round(sum.stoneGross + (item.stoneWeight > 0 ? item.grossWeight : 0)),
      stone: round(sum.stone + (stoneLess ? item.stoneWeight : 0)),
      net: round(sum.net + net),
      fine: sum.fine + fine,
      plainFine: sum.plainFine + (item.stoneWeight > 0 ? 0 : fine),
      stoneFine: sum.stoneFine + (item.stoneWeight > 0 ? fine : 0),
      amount: round(sum.amount + (stoneLess ? item.stoneWeight * num(item.stoneRate) : 0), 2),
    };
    }, { products: 0, gross: 0, plainGross: 0, stoneGross: 0, stone: 0, net: 0, fine: 0, plainFine: 0, stoneFine: 0, amount: 0 });
    return { ...sums, fine: fineWeightFromUnits(sums.fine), plainFine: fineWeightFromUnits(sums.plainFine), stoneFine: fineWeightFromUnits(sums.stoneFine) };
  }, [items, stoneLess]);

  const saveFactory = async (event) => {
    event.preventDefault();
    try {
      const response = await api.post('/factory-vouchers/factories', factoryForm);
      const saved = response.data.factory;
      setFactories((current) => [...current, saved].sort((a, b) => a.name.localeCompare(b.name)));
      setFactoryId(saved._id);
      setFactoryForm({ name: '', phone: '', address: '' });
      setShowFactoryForm(false);
      toast.success('Factory added');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save factory');
    }
  };

  const addSelectedProduct = (product) => {
    if (!product.eligible && product.eligible !== undefined) return;
    if (items.some((item) => item.productId === String(product.id))) {
      toast.error('This product is already in the factory voucher');
      return;
    }
    setItems((current) => [...current, { productId: String(product.id), ...product, percentage: '', stoneRate: '1000', status: product.status || 'In Stock' }]);
    setCode('');
    setMatches(null);
    toast.success(`${product.factoryTagNumber || product.productCode} added to voucher`);
  };

  const addProduct = async (event) => {
    event.preventDefault();
    const productCode = code.trim().toUpperCase();
    if (!productCode) return;
    try {
      const { data } = await api.get(`/factory-vouchers/products/${encodeURIComponent(productCode)}`, {
        params: id ? { draftId: id } : {},
      });
      if (data.products) setMatches(data.products);
      else addSelectedProduct(data.product);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Product not found');
    }
  };

  const payload = () => ({
    factoryId,
    voucherDate,
    stoneLess,
    items: items.map((item) => ({ productId: item.productId, percentage: item.percentage === '' ? null : num(item.percentage), stoneRate: stoneLess ? num(item.stoneRate) : null })),
  });

  const saveDraft = async () => {
    if (!factoryId) return toast.error('Select a factory');
    setBusy(true);
    try {
      const response = id
        ? await api.put(`/factory-vouchers/${id}/draft`, payload())
        : await api.post('/factory-vouchers/drafts', payload());
      const saved = response.data.voucher;
      toast.success('Return voucher saved as draft');
      if (!id) navigate(`/factory/returns/${saved._id}/edit`, { replace: true });
      else setVoucherNumber(saved.factoryVoucherNumber);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save draft');
    } finally { setBusy(false); }
  };

  const finalize = async () => {
    if (items.some((item) => item.percentage === '' || !Number.isFinite(num(item.percentage)) || num(item.percentage) < 0 || num(item.percentage) > 100)) {
      toast.error('Enter a percentage from 0 to 100 for every product');
      return;
    }
    if (stoneLess && items.some((item) => !Number.isFinite(num(item.stoneRate)) || num(item.stoneRate) < 0)) {
      toast.error('Stone rate cannot be negative');
      return;
    }
    setBusy(true);
    try {
      let draftId = id;
      if (!draftId) {
        const response = await api.post('/factory-vouchers/drafts', payload());
        draftId = response.data.voucher._id;
      } else {
        await api.put(`/factory-vouchers/${draftId}/draft`, payload());
      }
      const response = await api.post(`/factory-vouchers/${draftId}/finalize`);
      toast.success('Return voucher finalized; products marked returned');
      navigate(`/factory/returns/${response.data.voucher._id}`, { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to finalize factory voucher');
    } finally {
      setBusy(false);
      setConfirmFinalize(false);
    }
  };

  const deleteDraft = async () => {
    if (!id || !window.confirm('Delete this factory voucher draft?')) return;
    try {
      await api.delete(`/factory-vouchers/${id}/draft`);
      toast.success('Draft deleted');
      navigate('/factory/returns');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to delete draft');
    }
  };

  if (loading) return <p className="p-8 text-center">Loading factory voucher…</p>;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/factory/returns" className="rounded-lg p-2 hover:bg-gray-100"><ArrowBack /></Link>
        <div>
          <p className="text-sm text-gray-500">Factory / Draft</p>
          <h1 className="text-2xl font-bold text-matte-black">{id ? 'Edit return voucher draft' : 'Create return voucher'}</h1>
        </div>
      </header>

      <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Voucher information</h2>
        <p className="text-sm text-gray-600">Voucher number: <strong className="text-matte-black">{voucherNumber || 'Assigned when draft is saved'}</strong></p>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-sm font-medium">Voucher date<input type="date" value={voucherDate} onChange={(event) => setVoucherDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5" /></label>
          <label className="text-sm font-medium">Factory<select required value={factoryId} onChange={(event) => setFactoryId(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5"><option value="">Select a factory</option>{factories.map((entry) => <option key={entry._id} value={entry._id}>{entry.name}{entry.phone ? ` · ${entry.phone}` : ''}</option>)}</select></label>
          <button type="button" onClick={() => setShowFactoryForm((value) => !value)} className="self-end rounded-lg border border-gold px-4 py-2.5 text-sm font-semibold text-matte-black"><PersonAddAlt1 className="mr-2" fontSize="small" />{showFactoryForm ? 'Close factory form' : 'Add factory'}</button>
        </div>
        {factory && <p className="text-sm text-gray-600">{factory.phone || 'No phone'}{factory.address ? ` · ${factory.address}` : ''}</p>}
        {showFactoryForm && <form onSubmit={saveFactory} className="grid gap-3 rounded-lg bg-gray-50 p-4 md:grid-cols-3"><input required placeholder="Factory name *" value={factoryForm.name} onChange={(event) => setFactoryForm({ ...factoryForm, name: event.target.value })} className="rounded-lg border p-2"/><input placeholder="Contact" value={factoryForm.phone} onChange={(event) => setFactoryForm({ ...factoryForm, phone: event.target.value })} className="rounded-lg border p-2"/><input placeholder="Address" value={factoryForm.address} onChange={(event) => setFactoryForm({ ...factoryForm, address: event.target.value })} className="rounded-lg border p-2"/><div className="md:col-span-3"><button className="rounded-lg bg-matte-black px-4 py-2 text-white">Save factory</button></div></form>}
      </section>

      <section className="rounded-xl border-2 border-gold bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div><p className="font-bold tracking-wide text-matte-black">STONE LESS</p><p className="text-sm text-gray-600">{stoneLess ? 'On · Net weight deducts stone weight.' : 'Off · Net weight equals gross weight.'}</p></div>
        <label className="flex items-center gap-3 font-semibold"><span>{stoneLess ? 'ON' : 'OFF'}</span><input type="checkbox" checked={stoneLess} onChange={(event) => setStoneLess(event.target.checked)} className="h-5 w-5 accent-amber-700" /></label>
      </section>

      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">Add products</h2>
        <form onSubmit={addProduct} className="flex flex-col gap-2 sm:flex-row"><input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Enter product code" className="min-w-0 flex-1 px-3 md:px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold focus:border-transparent text-xs md:text-sm"/><button className="rounded-lg bg-matte-black px-5 py-2 font-semibold text-white">Add</button></form>
        <p className="mt-2 text-xs text-gray-500">Only individually tagged products currently in stock can be added.</p>
        {matches && <div className="mt-4 space-y-2 rounded-lg border p-3"><h3 className="font-semibold">Select the matching inventory item</h3>
          {matches.map((product) => <button key={product.id} type="button" disabled={!product.eligible} onClick={() => addSelectedProduct(product)} className="block w-full rounded-lg border p-3 text-left disabled:opacity-50">
            <span className="font-semibold">{product.factoryTagNumber || product.productCode} · {product.category}</span>
            {product.factoryTagNumber && product.factoryTagNumber !== product.productCode && <span className="block text-sm">Inventory ID: {product.productCode}</span>}
            <span className="block text-sm">Gross {num(product.grossWeight).toFixed(3)} g · Stone {num(product.stoneWeight).toFixed(3)} g · Net {num(product.netWeight).toFixed(3)} g</span>
            {!product.eligible && <span className="text-sm text-red-700">{product.unavailableReason}</span>}
          </button>)}
          <button type="button" onClick={() => setMatches(null)} className="rounded border px-3 py-1">Cancel</button>
        </div>}
      </section>

      <section className="overflow-hidden rounded-xl bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[1000px]"><thead className="bg-matte-black text-white"><tr>{['Sl. No.', 'Product Code', 'Gross Weight', ...(stoneLess ? ['Stone Weight'] : []), 'Net Weight', 'Percentage (%)', 'Fine Weight', ...(stoneLess ? ['Stone Rate', 'Stone Amount'] : []), ''].map((heading, index) => <th key={`${heading}-${index}`} className="p-3 text-left text-xs">{heading}</th>)}</tr></thead><tbody className="divide-y">{items.length ? orderedItems.map((item, index) => {
        const net = stoneLess ? item.netWeight : item.grossWeight;
        const fine = item.percentage === '' ? null : fineWeightFromUnits(fineWeightUnits(round(net), num(item.percentage)));
        return <tr key={item.productId}><td className="p-3">{index + 1}</td><td className="p-3 font-semibold">{item.factoryTagNumber || item.productCode}</td><td className="p-3">{Number(item.grossWeight).toFixed(3)}</td>{stoneLess && <td className="p-3">{item.stoneWeight == null ? '—' : Number(item.stoneWeight).toFixed(3)}</td>}<td className="p-3">{Number(net).toFixed(3)}</td><td className="p-2"><input type="number" min="0" max="100" step="0.01" value={item.percentage} onChange={(event) => setItems((current) => current.map((entry) => entry.productId === item.productId ? { ...entry, percentage: event.target.value } : entry))} className="w-24 rounded border p-2" placeholder="%" /></td><td className="p-3">{fine == null ? '—' : `${fine.toFixed(3)} g`}</td>{stoneLess && <><td className="p-2"><input type="number" min="0" step="0.01" value={item.stoneRate} onChange={(event) => setItems((current) => current.map((entry) => entry.productId === item.productId ? { ...entry, stoneRate: event.target.value } : entry))} className="w-24 rounded border p-2" /></td><td className="p-3">₹{(item.stoneWeight * num(item.stoneRate)).toFixed(2)}</td></>}<td className="p-2"><button type="button" aria-label={`Remove ${item.productCode}`} onClick={() => setItems((current) => current.filter((entry) => entry.productId !== item.productId))} className="rounded p-2 text-red-600 hover:bg-red-50"><DeleteOutline /></button></td></tr>;
      }) : <tr><td colSpan={stoneLess ? 10 : 7} className="p-10 text-center text-gray-500">No products added yet</td></tr>}</tbody></table></div></section>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">{[['Products', totals.products], ['Gross weight', `${totals.gross.toFixed(3)} g`], ['Total Gross Weight (Plain Items)', `${totals.plainGross.toFixed(3)} g`], ['Total Gross Weight (Stone Items)', `${totals.stoneGross.toFixed(3)} g`], ...(stoneLess ? [['Stone weight', `${totals.stone.toFixed(3)} g`]] : []), ['Net weight', `${totals.net.toFixed(3)} g`], ['Fine weight', `${totals.fine.toFixed(3)} g`], ['Total Fine Weight (Plain Items)', `${totals.plainFine.toFixed(3)} g`], ['Total Fine Weight (Stone Items)', `${totals.stoneFine.toFixed(3)} g`], ...(stoneLess ? [['Stone amount', `₹${totals.amount.toFixed(2)}`]] : [])].map(([label, value]) => <div key={label} className="rounded-xl bg-white p-4 shadow-sm"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 font-bold text-matte-black">{value}</p></div>)}</section>

      <div className="flex flex-wrap justify-end gap-3"><button type="button" onClick={() => navigate('/factory/returns')} className="rounded-lg border px-5 py-2.5">Back</button>{id && <button type="button" onClick={deleteDraft} className="rounded-lg border border-red-300 px-5 py-2.5 text-red-700">Delete draft</button>}<button type="button" onClick={saveDraft} disabled={busy} className="rounded-lg border border-matte-black px-5 py-2.5 font-semibold">{busy ? 'Saving…' : 'Save as draft'}</button><button type="button" onClick={() => setConfirmFinalize(true)} disabled={busy || !items.length} className="rounded-lg bg-matte-black px-5 py-2.5 font-semibold text-white">Finalize Voucher</button></div>

      {confirmFinalize && <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-lg space-y-4 rounded-xl bg-white p-6"><h2 className="text-xl font-bold">Confirm return voucher finalization</h2><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-gray-500">Voucher number</dt><dd className="font-semibold">{voucherNumber || 'Generated on save'}</dd></div><div><dt className="text-gray-500">Date</dt><dd>{new Date(`${voucherDate}T00:00:00`).toLocaleDateString('en-IN')}</dd></div><div><dt className="text-gray-500">Factory</dt><dd>{factory?.name || 'Not selected'}</dd></div><div><dt className="text-gray-500">Products</dt><dd>{totals.products}</dd></div><div><dt className="text-gray-500">Total Gross Weight</dt><dd>{totals.gross.toFixed(3)} g</dd></div><div><dt className="text-gray-500">Total Stone Weight</dt><dd>{totals.stone.toFixed(3)} g</dd></div><div><dt className="text-gray-500">Total Net Weight</dt><dd>{totals.net == null ? '—' : `${totals.net.toFixed(3)} g`}</dd></div></dl><p className="text-sm text-gray-700">Are you sure you want to finalize this Return Voucher? All products included in this voucher will be marked as RETURNED in your inventory.</p><div className="flex justify-end gap-2"><button type="button" onClick={() => setConfirmFinalize(false)} className="rounded-lg border px-4 py-2">Cancel</button><button type="button" onClick={finalize} disabled={busy} className="rounded-lg bg-matte-black px-4 py-2 text-white">{busy ? 'Finalizing…' : 'Confirm Finalization'}</button></div></section></div>}
    </div>
  );
};

export default FactoryVoucherCreatePage;
