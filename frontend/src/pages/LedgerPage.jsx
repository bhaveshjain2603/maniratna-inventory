import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../utils/api';

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const money = (value) => `₹${Number(value || 0).toFixed(2)}`;
const grams = (value) => `${Number(value || 0).toFixed(3)} g`;

const LedgerPage = ({ ledgerType }) => {
  const sales = ledgerType === 'SALES';
  const label = sales ? 'Sales Ledger' : 'Purchase Ledger';
  const partyLabel = sales ? 'Customer' : 'Factory';
  const [parties, setParties] = useState([]);
  const [partyId, setPartyId] = useState('');
  const [ledger, setLedger] = useState(null);
  const [search, setSearch] = useState('');
  const [reference, setReference] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [modalOpen, setModalOpen] = useState(false);
  const [entryMode, setEntryMode] = useState('normal');
  const [reconciliation, setReconciliation] = useState({ comparedFineWeight: '', comparedStoneAmount: '', remarks: '' });
  const [reconciliations, setReconciliations] = useState([]);
  const [form, setForm] = useState({ transactionDate: today(), referenceNumber: '', fineWeight: '0', stoneAmount: '0', entryType: 'RECEIVED', receivedFineWeight: '0', issuedFineWeight: '0', receivedStoneAmount: '0', issuedStoneAmount: '0', issuedGrossWeight: '0', issuedStoneWeight: '0', issuedTagLessWeight: '0', issuedNetWeight: '0', issuedPercentage: '0', particulars: '' });
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const loadParties = async () => {
    const response = await api.get(`/ledger/${sales ? 'sales' : 'purchase'}/parties`, { params: { search } });
    setParties(response.data.parties || []);
  };
  const loadLedger = async (id = partyId) => {
    if (!id) return;
    const response = await api.get(`/ledger/${sales ? 'sales' : 'purchase'}/${id}`, { params: { reference, startDate, endDate, page, limit: 50 } });
    setLedger(response.data);
  };
  useEffect(() => {
    setLoading(true);
    loadParties().catch((error) => toast.error(error.response?.data?.message || `Unable to load ${label.toLowerCase()}`)).finally(() => setLoading(false));
  }, [ledgerType, search]);
  useEffect(() => {
    if (!partyId) { setLedger(null); return; }
    loadLedger(partyId).catch((error) => toast.error(error.response?.data?.message || 'Unable to load party ledger'));
  }, [partyId, ledgerType, reference, startDate, endDate, page]);
  useEffect(() => {
    if (!partyId) { setReconciliations([]); return; }
    const type = sales ? 'CUSTOMER' : 'FACTORY';
    api.get(`/ledger/reconciliation/${type}/${partyId}`)
      .then((response) => setReconciliations(response.data.reconciliations || []))
      .catch(() => setReconciliations([]));
  }, [partyId, ledgerType]);

  const visibleParties = useMemo(() => [...parties].filter((party) => {
    if (balanceFilter === 'positive') return party.fineWeightBalance > 0 || party.stoneAmountBalance > 0;
    if (balanceFilter === 'negative') return party.fineWeightBalance < 0 || party.stoneAmountBalance < 0;
    if (balanceFilter === 'zero') return party.fineWeightBalance === 0 && party.stoneAmountBalance === 0;
    return true;
  }).sort((a, b) => sortBy === 'fine'
    ? a.fineWeightBalance - b.fineWeightBalance
    : sortBy === 'stone'
      ? a.stoneAmountBalance - b.stoneAmountBalance
      : a.name.localeCompare(b.name)), [parties, balanceFilter, sortBy]);

  const submitEntry = async (event) => {
    event.preventDefault();
    const historical = entryMode === 'historical';
    const fineWeight = Number(form.fineWeight || 0);
    const stoneAmount = Number(form.stoneAmount || 0);
    if (!historical && (fineWeight < 0 || stoneAmount < 0 || (!fineWeight && !stoneAmount))) {
      toast.error('Enter a positive fine weight or stone amount');
      return;
    }
    const historicalValues = ['receivedFineWeight', 'issuedFineWeight', 'receivedStoneAmount', 'issuedStoneAmount', 'issuedGrossWeight', 'issuedStoneWeight', 'issuedTagLessWeight', 'issuedNetWeight', 'issuedPercentage'].map((key) => Number(form[key] || 0));
    if (historical && (historicalValues.some((value) => !Number.isFinite(value) || value < 0)
      || Number(form.issuedPercentage || 0) > 100
      || (form.entryType === 'RECEIVED' ? historicalValues[1] !== 0 || historicalValues[3] !== 0 : historicalValues[0] !== 0 || historicalValues[2] !== 0)
      || (form.entryType === 'RECEIVED' ? historicalValues[0] === 0 && historicalValues[2] === 0 : historicalValues[1] === 0 && historicalValues[3] === 0))) {
      toast.error('Enter a positive value in the selected transaction direction');
      return;
    }
    setSaving(true);
    try {
      const idempotency = idempotencyKey || (globalThis.crypto?.randomUUID?.() || `ledger-${Date.now()}-${Math.random().toString(16).slice(2)}`);
      const endpoint = historical
        ? `/ledger/${sales ? 'sales' : 'purchase'}/historical-entries`
        : sales ? '/ledger/sales/receipts' : '/ledger/purchase/settlements';
      await api.post(endpoint, historical
        ? { partyId, ...form, receivedFineWeight: Number(form.receivedFineWeight || 0), issuedFineWeight: Number(form.issuedFineWeight || 0), receivedStoneAmount: Number(form.receivedStoneAmount || 0), issuedStoneAmount: Number(form.issuedStoneAmount || 0), issuedGrossWeight: Number(form.issuedGrossWeight || 0), issuedStoneWeight: Number(form.issuedStoneWeight || 0), issuedTagLessWeight: Number(form.issuedTagLessWeight || 0), issuedNetWeight: Number(form.issuedNetWeight || 0), issuedPercentage: Number(form.issuedPercentage || 0), idempotencyKey: idempotency }
        : { partyId, ...form, fineWeight, stoneAmount, idempotencyKey: idempotency });
      toast.success(historical ? 'Historical ledger entry added' : sales ? 'Receipt added' : 'Settlement added');
      setModalOpen(false);
      setIdempotencyKey('');
      setForm({ transactionDate: today(), referenceNumber: '', fineWeight: '0', stoneAmount: '0', entryType: 'RECEIVED', receivedFineWeight: '0', issuedFineWeight: '0', receivedStoneAmount: '0', issuedStoneAmount: '0', issuedGrossWeight: '0', issuedStoneWeight: '0', issuedTagLessWeight: '0', issuedNetWeight: '0', issuedPercentage: '0', particulars: '' });
      await Promise.all([loadParties(), loadLedger()]);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to save ledger entry');
    } finally {
      setSaving(false);
    }
  };
  const submitReconciliation = async (event) => {
    event.preventDefault();
    try {
      const response = await api.post('/ledger/reconciliation', { ledgerType, partyId, ...reconciliation, comparedFineWeight: Number(reconciliation.comparedFineWeight), comparedStoneAmount: Number(reconciliation.comparedStoneAmount) });
      setReconciliations((current) => [response.data.reconciliation, ...current]);
      toast.success(response.data.reconciliation.status === 'MATCHED' ? 'Ledger balances matched' : 'Reconciliation saved with differences');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reconcile ledger');
    }
  };
  const reverseEntry = async (entry) => {
    if (!window.confirm(`Add a reversal for ${entry.referenceNumber || entry.entryType}? The original entry will remain in the ledger.`)) return;
    try {
      await api.post(`/ledger/entries/${entry._id}/reverse`, { remarks: 'Manual ledger correction' });
      toast.success('Reversal entry added');
      await Promise.all([loadParties(), loadLedger()]);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to reverse ledger entry');
    }
  };

  const entries = ledger?.entries || [];
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm text-gray-500">Ledger</p><h1 className="text-2xl font-bold text-matte-black">{label}</h1></div>
      <Link to="/ledger/opening-balances" className="rounded-lg border px-4 py-2.5 text-sm font-semibold">Opening balances</Link>
    </header>
    <section className="grid gap-3 md:grid-cols-3">
      <label className="text-sm">Search {partyLabel.toLowerCase()}<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${partyLabel.toLowerCase()} by name`} className="mt-1 w-full rounded-lg border p-2.5" /></label>
      <label className="text-sm">Select {partyLabel.toLowerCase()}<select value={partyId} onChange={(event) => setPartyId(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5"><option value="">Choose {partyLabel.toLowerCase()}</option>{parties.map((party) => <option value={party._id} key={party._id}>{party.name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">Sort by<select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5"><option value="name">Name</option><option value="fine">Fine weight</option><option value="stone">Stone amount</option></select></label>
        <label className="text-sm">Balance filter<select value={balanceFilter} onChange={(event) => setBalanceFilter(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5"><option value="all">All balances</option><option value="positive">Positive</option><option value="negative">Negative</option><option value="zero">Zero</option></select></label>
      </div>
    </section>
    {!partyId ? (
      <section className="overflow-x-auto rounded-xl bg-white shadow-sm">
        {loading ? <p className="p-8 text-center text-gray-500">Loading {label.toLowerCase()}…</p> : <table className="w-full min-w-[650px]"><thead className="bg-matte-black text-left text-xs text-white"><tr>{[partyLabel, 'Fine Weight Balance', 'Stone Amount Balance', 'Last Transaction'].map((heading) => <th className="p-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{visibleParties.map((party) => <tr className="cursor-pointer hover:bg-gray-50" key={party._id} onClick={() => setPartyId(party._id)}><td className="p-3 font-semibold">{party.name}</td><td className={`p-3 ${party.fineWeightBalance < 0 ? 'text-red-700' : ''}`}>{grams(party.fineWeightBalance)}</td><td className={`p-3 ${party.stoneAmountBalance < 0 ? 'text-red-700' : ''}`}>{money(party.stoneAmountBalance)}</td><td className="p-3">{party.lastTransactionDate ? new Date(party.lastTransactionDate).toLocaleDateString('en-IN') : '—'}</td></tr>)}{!visibleParties.length && <tr><td colSpan={4} className="p-8 text-center text-gray-500">No {partyLabel.toLowerCase()} records found</td></tr>}</tbody></table>}
      </section>
    ) : ledger && <>
      <div className="flex flex-wrap items-center justify-between gap-3"><button type="button" onClick={() => setPartyId('')} className="rounded-lg border px-4 py-2">← All {partyLabel.toLowerCase()}s</button><div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setEntryMode('normal'); setIdempotencyKey(globalThis.crypto?.randomUUID?.() || `ledger-${Date.now()}-${Math.random().toString(16).slice(2)}`); setModalOpen(true); }} className="rounded-lg bg-matte-black px-4 py-2.5 font-semibold text-white">{sales ? 'Add Receipt' : 'Add Settlement'}</button><button type="button" onClick={() => { setEntryMode('historical'); setIdempotencyKey(globalThis.crypto?.randomUUID?.() || `ledger-${Date.now()}-${Math.random().toString(16).slice(2)}`); setModalOpen(true); }} className="rounded-lg border border-matte-black px-4 py-2.5 font-semibold">Add Historical Entry</button></div></div>
      <section className="rounded-xl bg-white p-5 shadow-sm"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div><p className="text-xs text-gray-500">{partyLabel}</p><p className="font-semibold">{ledger.party.name}</p></div><div><p className="text-xs text-gray-500">Opening Fine Weight</p><p className="font-semibold">{grams(ledger.openingFineWeight)}</p></div><div><p className="text-xs text-gray-500">Current Fine Weight Balance</p><p className={`font-semibold ${ledger.fineWeightBalance < 0 ? 'text-red-700' : ''}`}>{grams(ledger.fineWeightBalance)}</p></div><div><p className="text-xs text-gray-500">Opening Stone Amount</p><p className="font-semibold">{money(ledger.openingStoneAmount)}</p></div><div><p className="text-xs text-gray-500">Current Stone Amount Balance</p><p className={`font-semibold ${ledger.stoneAmountBalance < 0 ? 'text-red-700' : ''}`}>{money(ledger.stoneAmountBalance)}</p></div><div><p className="text-xs text-gray-500">Ledger Period</p><p className="font-semibold">{ledger.ledgerPeriod}</p></div></div></section>
      <section className="grid gap-2 rounded-lg bg-white p-3 sm:grid-cols-3"><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} aria-label="Start date" className="rounded-lg border p-2.5"/><input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} aria-label="End date" className="rounded-lg border p-2.5"/><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Search reference number" className="rounded-lg border p-2.5"/></section>
      <section className="overflow-hidden rounded-xl bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[1300px]"><thead className="bg-matte-black text-left text-xs text-white"><tr>{['Date', 'Reference No.', 'Particulars', 'Type', 'Received Fine Wt.', 'Issued Fine Wt.', 'Fine Wt. Balance', 'Received Stone Amount', 'Issued Stone Amount', 'Stone Amount Balance', 'Action'].map((heading) => <th className="p-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{entries.map((entry) => <tr key={entry._id} className="text-sm"><td className="p-3">{new Date(entry.transactionDate).toLocaleDateString('en-IN')}</td><td className="p-3">{entry.referenceNumber || '—'}</td><td className="p-3">{entry.particulars || entry.entryType}</td><td className="p-3">{entry.entryType}{entry.source === 'LEGACY_MANUAL' ? ' · Historical' : ''}</td><td className="p-3">{grams(entry.receivedFineWeight)}</td><td className="p-3">{grams(entry.issuedFineWeight)}</td><td className="p-3 font-medium">{grams(entry.fineWeightBalance)}</td><td className="p-3">{money(entry.receivedStoneAmount)}</td><td className="p-3">{money(entry.issuedStoneAmount)}</td><td className="p-3 font-medium">{money(entry.stoneAmountBalance)}</td><td className="p-3">{entry.entryType !== 'REVERSAL' && <button type="button" onClick={() => reverseEntry(entry)} className="rounded border px-2 py-1 text-xs">Reverse</button>}</td></tr>)}{!entries.length && <tr><td colSpan={11} className="p-8 text-center text-gray-500">No ledger entries match these filters</td></tr>}</tbody></table></div><div className="flex items-center justify-between border-t p-4 text-sm"><span>{ledger.total} entries</span><div className="flex items-center gap-3"><button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded border px-3 py-1 disabled:opacity-40">Previous</button><span>Page {page} of {Math.max(1, ledger.pages)}</span><button disabled={page >= ledger.pages} onClick={() => setPage((value) => value + 1)} className="rounded border px-3 py-1 disabled:opacity-40">Next</button></div></div></section>
      <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Reconciliation</h2><p className="text-sm text-gray-500">Compare the calculated ledger balance with the closing balance you read from your workbook. Comparison values are saved for audit and do not change this ledger.</p></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${reconciliations[0]?.status === 'MATCHED' ? 'bg-green-100 text-green-800' : reconciliations.length ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>{reconciliations[0]?.status || 'NOT RECONCILED'}</span></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-gray-50 p-3 text-sm"><p className="mb-2 font-semibold">Historical transaction totals</p><p>Received Fine Weight {grams(ledger.totals?.receivedFineWeight)}</p><p>Issued Fine Weight {grams(ledger.totals?.issuedFineWeight)}</p><p>Received Stone Amount {money(ledger.totals?.receivedStoneAmount)}</p><p>Issued Stone Amount {money(ledger.totals?.issuedStoneAmount)}</p></div>
          <div className="rounded-lg bg-gray-50 p-3 text-sm"><p className="mb-2 font-semibold">Calculated closing balance</p><p>Fine Weight {grams(ledger.fineWeightBalance)}</p><p>Stone Amount {money(ledger.stoneAmountBalance)}</p></div>
        </div>
        <form onSubmit={submitReconciliation} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Workbook closing Fine Weight (g)<input required type="number" step="0.001" value={reconciliation.comparedFineWeight} onChange={(event) => setReconciliation({ ...reconciliation, comparedFineWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
          <label className="text-sm">Workbook closing Stone Amount (₹)<input required type="number" step="0.01" value={reconciliation.comparedStoneAmount} onChange={(event) => setReconciliation({ ...reconciliation, comparedStoneAmount: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
          <label className="text-sm sm:col-span-2">Remarks<input value={reconciliation.remarks} onChange={(event) => setReconciliation({ ...reconciliation, remarks: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5"/></label>
          <div className="sm:col-span-2"><button className="rounded-lg bg-matte-black px-4 py-2.5 font-semibold text-white">Confirm reconciliation</button></div>
        </form>
        {!!reconciliations.length && <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead className="bg-gray-100 text-left"><tr>{['Date', 'Status', 'Fine Weight · App / Workbook / Difference', 'Stone Amount · App / Workbook / Difference', 'Remarks'].map((heading) => <th key={heading} className="p-2">{heading}</th>)}</tr></thead><tbody className="divide-y">{reconciliations.map((record) => <tr key={record._id}><td className="p-2">{new Date(record.reconciledAt).toLocaleDateString('en-IN')}</td><td className={`p-2 font-semibold ${record.status === 'MATCHED' ? 'text-green-700' : 'text-amber-700'}`}>{record.status}</td><td className="p-2">{grams(record.applicationFineWeight)} / {grams(record.comparedFineWeight)} / {grams(record.fineWeightDifference)}</td><td className="p-2">{money(record.applicationStoneAmount)} / {money(record.comparedStoneAmount)} / {money(record.stoneAmountDifference)}</td><td className="p-2">{record.remarks || '—'}</td></tr>)}</tbody></table></div>}
      </section>
    </>}
    {modalOpen && (
      <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4">
        <form onSubmit={submitEntry} className="my-4 w-full max-w-2xl space-y-4 rounded-xl bg-white p-6">
          <h2 className="text-xl font-bold">{entryMode === 'historical' ? 'Add historical ledger entry' : sales ? 'Add customer receipt' : 'Add factory settlement'}</h2>
          <label className="block text-sm">{partyLabel}<input readOnly value={ledger?.party.name || ''} className="mt-1 w-full rounded-lg border bg-gray-50 p-2.5" /></label>
          <label className="block text-sm">Transaction date<input required type="date" value={form.transactionDate} onChange={(event) => setForm({ ...form, transactionDate: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
          <label className="block text-sm">Reference number<input value={form.referenceNumber} onChange={(event) => setForm({ ...form, referenceNumber: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
          {entryMode === 'historical' ? (
            <section className="space-y-3">
              <label className="block text-sm">Transaction type
                <select value={form.entryType} onChange={(event) => setForm({ ...form, entryType: event.target.value, receivedFineWeight: '0', issuedFineWeight: '0', receivedStoneAmount: '0', issuedStoneAmount: '0', issuedGrossWeight: '0', issuedStoneWeight: '0', issuedTagLessWeight: '0', issuedNetWeight: '0', issuedPercentage: '0' })} className="mt-1 w-full rounded-lg border p-2.5">
                  <option value="RECEIVED">RECEIVED</option>
                  <option value="ISSUED">ISSUED</option>
                </select>
              </label>
              {form.entryType === 'RECEIVED' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">Received Fine Weight (g)<input type="number" min="0" step="0.001" value={form.receivedFineWeight} onChange={(event) => setForm({ ...form, receivedFineWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Received Stone Amount (₹)<input type="number" min="0" step="0.01" value={form.receivedStoneAmount} onChange={(event) => setForm({ ...form, receivedStoneAmount: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">Gross Weight (g)<input type="number" min="0" step="0.001" value={form.issuedGrossWeight} onChange={(event) => setForm({ ...form, issuedGrossWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Stone Weight (g)<input type="number" min="0" step="0.001" value={form.issuedStoneWeight} onChange={(event) => setForm({ ...form, issuedStoneWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Tag Less (g)<input type="number" min="0" step="0.001" value={form.issuedTagLessWeight} onChange={(event) => setForm({ ...form, issuedTagLessWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Net Weight (g)<input type="number" min="0" step="0.001" value={form.issuedNetWeight} onChange={(event) => setForm({ ...form, issuedNetWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Percentage (%)<input type="number" min="0" max="100" step="0.01" value={form.issuedPercentage} onChange={(event) => setForm({ ...form, issuedPercentage: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Fine Weight (g)<input type="number" min="0" step="0.001" value={form.issuedFineWeight} onChange={(event) => setForm({ ...form, issuedFineWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                  <label className="text-sm">Stone Amount (₹)<input type="number" min="0" step="0.01" value={form.issuedStoneAmount} onChange={(event) => setForm({ ...form, issuedStoneAmount: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
                </div>
              )}
              <p className="text-xs text-gray-500">Source is saved as LEGACY_MANUAL. This entry only changes the ledger.</p>
            </section>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">{sales ? 'Received' : 'Issued'} fine weight (g)<input type="number" min="0" step="0.001" value={form.fineWeight} onChange={(event) => setForm({ ...form, fineWeight: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
              <label className="text-sm">{sales ? 'Received' : 'Issued'} stone amount (₹)<input type="number" min="0" step="0.01" value={form.stoneAmount} onChange={(event) => setForm({ ...form, stoneAmount: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
            </div>
          )}
          <label className="block text-sm">Particulars / remarks<textarea rows={2} value={form.particulars} onChange={(event) => setForm({ ...form, particulars: event.target.value })} className="mt-1 w-full rounded-lg border p-2.5" /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2">Cancel</button>
            <button disabled={saving} className="rounded-lg bg-matte-black px-4 py-2 text-white">{saving ? 'Saving…' : entryMode === 'historical' ? 'Post historical entry' : 'Save entry'}</button>
          </div>
        </form>
      </div>
    )}  </div>;
};

export default LedgerPage;
