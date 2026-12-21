import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../utils/api';

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const OpeningBalancesPage = () => {
  const [ledgerType, setLedgerType] = useState('SALES');
  const [parties, setParties] = useState([]);
  const [entries, setEntries] = useState([]);
  const [cutoverDate, setCutoverDate] = useState(null);
  const [form, setForm] = useState({ partyId: '', effectiveDate: today(), openingFineWeight: '0', openingStoneAmount: '0', sourceReference: '', remarks: '' });
  const [editingId, setEditingId] = useState('');
  const [saving, setSaving] = useState(false);
  const partyType = ledgerType === 'SALES' ? 'customer' : 'factory';
  const loadEntries = async () => {
    const response = await api.get('/ledger/opening-balances');
    setEntries(response.data.entries || []);
  };
  const loadParties = async (type = ledgerType) => {
    const response = await api.get(`/ledger/${type === 'SALES' ? 'sales' : 'purchase'}/parties`);
    setParties(response.data.parties || []);
  };
  useEffect(() => {
    loadEntries().catch(() => toast.error('Unable to load opening balances'));
    loadParties().catch(() => toast.error('Unable to load parties'));
    api.get('/ledger/config').then((response) => setCutoverDate(response.data.cutoverDate)).catch(() => {});
  }, []);
  useEffect(() => {
    loadParties(ledgerType).catch(() => toast.error('Unable to load parties'));
  }, [ledgerType]);

  const clearForm = () => {
    setEditingId('');
    setForm({ partyId: '', effectiveDate: today(), openingFineWeight: '0', openingStoneAmount: '0', sourceReference: '', remarks: '' });
  };
  const saveDraft = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ledgerType, ...form };
      if (editingId) await api.patch(`/ledger/opening-balances/${editingId}`, payload);
      else await api.post('/ledger/opening-balances', payload);
      toast.success('Opening balance draft saved');
      clearForm();
      await loadEntries();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save opening balance');
    } finally {
      setSaving(false);
    }
  };
  const editDraft = (entry) => {
    setLedgerType(entry.ledgerType);
    setEditingId(entry._id);
    setForm({
      partyId: String(entry.partyId),
      effectiveDate: new Date(entry.transactionDate).toISOString().slice(0, 10),
      openingFineWeight: String(entry.openingFineWeight || 0),
      openingStoneAmount: String(entry.openingStoneAmount || 0),
      sourceReference: entry.referenceNumber || '',
      remarks: entry.remarks || '',
    });
  };
  const confirm = async (id) => {
    if (!window.confirm('Confirm this opening balance? Confirmed opening balances are locked.')) return;
    try {
      await api.post(`/ledger/opening-balances/${id}/confirm`);
      toast.success('Opening balance confirmed');
      if (editingId === id) clearForm();
      await loadEntries();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to confirm opening balance');
    }
  };
  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-gray-500">Ledger migration</p><h1 className="text-2xl font-bold text-matte-black">Opening balances</h1></div><div className="flex gap-2 text-sm"><Link to="/ledger/sales" className="rounded-lg border px-3 py-2">Sales Ledger</Link><Link to="/ledger/purchase" className="rounded-lg border px-3 py-2">Purchase Ledger</Link></div></header>
    <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-gray-700">Configured application cutover date: {cutoverDate ? new Date(cutoverDate).toLocaleDateString('en-IN') : 'Not configured'}.</p>
    <section className="rounded-xl bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold">Initialize a ledger</h2>
      <form onSubmit={saveDraft} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <label className="text-sm">Ledger type<select value={ledgerType} onChange={(event) => { setLedgerType(event.target.value); setForm((current) => ({ ...current, partyId: '' })); }} disabled={Boolean(editingId)} className="mt-1 w-full rounded-lg border p-2.5"><option value="SALES">Sales Ledger · Customer</option><option value="PURCHASE">Purchase Ledger · Factory</option></select></label>
        <label className="text-sm">{partyType === 'customer' ? 'Customer' : 'Factory'}<select required value={form.partyId} onChange={(event) => setForm({ ...form, partyId: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"><option value="">Select {partyType}</option>{parties.map((party) => <option value={party._id} key={party._id}>{party.name}</option>)}</select></label>
        <label className="text-sm">Effective date<input required type="date" value={form.effectiveDate} onChange={(event) => setForm({ ...form, effectiveDate: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
        <label className="text-sm">Opening Fine Weight (g)<input required type="number" step="0.001" value={form.openingFineWeight} onChange={(event) => setForm({ ...form, openingFineWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
        <label className="text-sm">Opening Stone Amount (₹)<input required type="number" step="0.01" value={form.openingStoneAmount} onChange={(event) => setForm({ ...form, openingStoneAmount: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
        <label className="text-sm">Source reference<input value={form.sourceReference} onChange={(event) => setForm({ ...form, sourceReference: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" placeholder="Workbook/source reference or migration note"/></label>
        <label className="text-sm md:col-span-2 xl:col-span-3">Remarks<textarea rows={2} value={form.remarks} onChange={(event) => setForm({ ...form, remarks: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
        <div className="flex gap-2 md:col-span-2 xl:col-span-3"><button disabled={saving} className="rounded-lg border border-matte-black px-4 py-2 font-semibold">{saving ? 'Saving…' : editingId ? 'Save Draft Changes' : 'Save Draft'}</button>{editingId && <button type="button" onClick={clearForm} className="rounded-lg border px-4 py-2">Cancel edit</button>}</div>
      </form>
    </section>
    <section className="overflow-hidden rounded-xl bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[950px]"><thead className="bg-matte-black text-left text-xs text-white"><tr>{['Ledger', 'Party', 'Effective date', 'Opening Fine Weight', 'Opening Stone Amount', 'Source reference', 'Status', 'Actions'].map((heading) => <th className="p-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{entries.map((entry) => <tr key={entry._id} className="text-sm"><td className="p-3">{entry.ledgerType}</td><td className="p-3">{entry.partyNameSnapshot || '—'}</td><td className="p-3">{new Date(entry.transactionDate).toLocaleDateString('en-IN')}</td><td className="p-3">{Number(entry.openingFineWeight || 0).toFixed(3)} g</td><td className="p-3">₹{Number(entry.openingStoneAmount || 0).toFixed(2)}</td><td className="p-3">{entry.referenceNumber || '—'}</td><td className="p-3">{entry.status}</td><td className="p-3">{entry.status === 'Draft' ? <div className="flex gap-2"><button onClick={() => editDraft(entry)} className="rounded border px-3 py-1">Edit</button><button onClick={() => confirm(entry._id)} className="rounded bg-matte-black px-3 py-1 text-white">Confirm</button></div> : <span className="text-xs text-gray-500">Confirmed {entry.confirmedAt ? new Date(entry.confirmedAt).toLocaleDateString('en-IN') : ''}</span>}</td></tr>)}{!entries.length && <tr><td colSpan={8} className="p-8 text-center text-gray-500">No opening balances have been entered</td></tr>}</tbody></table></div></section>
  </div>;
};

export default OpeningBalancesPage;
