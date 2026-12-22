'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ClipboardList, Plus, Trash2, Truck } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import { useAuth } from '@/contexts/auth-context';

interface Option { id: number; name: string }
interface Product { id: number; name: string; batch: string; quantity: number; costPrice: string; storeId: number }
interface Line { productId: string; quantity: string; unitCost: string }
interface Delivery { id: number; supplierName: string; storeName: string; reference: string; receivedBy: string; receivedAt: string; items: { productName: string; batch: string; quantity: number; unitCost: string }[] }

export default function DeliveriesPage() {
  const { token, user } = useAuth();
  const [suppliers, setSuppliers] = useState<Option[]>([]);
  const [stores, setStores] = useState<Option[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([{ productId: '', quantity: '1', unitCost: '' }]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [supplierRes, storeRes, productRes, deliveryRes] = await Promise.all([
        fetch('/api/suppliers', { headers, cache: 'no-store' }), fetch('/api/stores', { headers, cache: 'no-store' }),
        fetch('/api/products', { headers, cache: 'no-store' }), fetch('/api/deliveries', { headers, cache: 'no-store' }),
      ]);
      const [supplierData, storeData, productData, deliveryData] = await Promise.all([supplierRes.json(), storeRes.json(), productRes.json(), deliveryRes.json()]);
      for (const [response, data] of [[supplierRes, supplierData], [storeRes, storeData], [productRes, productData], [deliveryRes, deliveryData]] as const) if (!response.ok) throw new Error(data.error || 'Unable to load delivery data.');
      setSuppliers(supplierData.suppliers); setStores(storeData.stores); setProducts(productData.products); setDeliveries(deliveryData.deliveries);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load delivery data.'); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!token) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/deliveries', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ supplierId: Number(supplierId), storeId: Number(storeId), reference, note, receivedBy: user ? `${user.firstName} ${user.lastName}`.trim() : 'Staff', items: lines.map((line) => ({ productId: Number(line.productId), quantity: Number(line.quantity), unitCost: Number(line.unitCost) })) }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to receive delivery.');
      setNotice('Supplier delivery received and stock updated.'); setReference(''); setNote(''); setLines([{ productId: '', quantity: '1', unitCost: '' }]); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to receive delivery.'); }
    finally { setSaving(false); }
  };
  const storeProducts = products.filter((product) => !storeId || product.storeId === Number(storeId));

  return <DashboardLayout><div className="p-4 sm:p-6">
    <div className="mb-6"><p className="text-sm font-semibold text-blue-300">Inventory receiving</p><h1 className="mt-1 text-3xl font-bold text-white">Supplier deliveries</h1><p className="mt-1 text-gray-400">Record incoming batches and update stock quantities and cost prices.</p></div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}{notice && <p role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-200">{notice}</p>}
    <form onSubmit={submit} className="mb-6 rounded-xl border border-white/10 bg-white/5 p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-gray-300">Supplier<select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-3 text-white"><option value="">Select supplier</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-sm text-gray-300">Receiving store<select required value={storeId} onChange={(event) => { setStoreId(event.target.value); setLines((current) => current.map((line) => ({ ...line, productId: '' }))); }} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-3 text-white"><option value="">Select store</option>{stores.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-sm text-gray-300">Delivery reference<input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-3 text-white" placeholder="Invoice or delivery note" /></label><label className="text-sm text-gray-300">Note<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-3 text-white" placeholder="Optional" /></label></div>
      <div className="mt-6 flex items-center justify-between"><h2 className="font-semibold text-white">Received products</h2><button type="button" onClick={() => setLines((current) => [...current, { productId: '', quantity: '1', unitCost: '' }])} className="flex items-center gap-1 rounded-lg border border-white/15 px-3 py-2 text-sm text-white"><Plus className="h-4 w-4"/>Add batch</button></div>
      <div className="mt-3 space-y-3">{lines.map((line, index) => <div key={index} className="grid gap-3 rounded-lg border border-white/10 p-3 sm:grid-cols-[1fr_130px_150px_auto] sm:items-end"><label className="text-xs text-gray-400">Product batch<select required value={line.productId} onChange={(event) => { const product = storeProducts.find((item) => item.id === Number(event.target.value)); setLines((current) => current.map((entry, i) => i === index ? { ...entry, productId: event.target.value, unitCost: product?.costPrice || '' } : entry)); }} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white"><option value="">Select product batch</option>{storeProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.batch} ({product.quantity} in stock)</option>)}</select></label><label className="text-xs text-gray-400">Quantity<input required min="1" step="1" type="number" value={line.quantity} onChange={(event) => setLines((current) => current.map((entry, i) => i === index ? { ...entry, quantity: event.target.value } : entry))} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white" /></label><label className="text-xs text-gray-400">Unit cost (KES)<input required min="0" step="0.01" type="number" value={line.unitCost} onChange={(event) => setLines((current) => current.map((entry, i) => i === index ? { ...entry, unitCost: event.target.value } : entry))} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2.5 text-sm text-white" /></label><button type="button" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, i) => i !== index))} className="rounded-lg p-2 text-red-200 hover:bg-red-500/10 disabled:opacity-30" aria-label="Remove batch"><Trash2 className="h-4 w-4"/></button></div>)}</div>
      <div className="mt-5 flex justify-end"><button disabled={saving} className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"><Truck className="h-4 w-4"/>{saving ? 'Receiving…' : 'Receive delivery'}</button></div>
    </form>
    <section className="overflow-hidden rounded-xl border border-white/10 bg-white/5"><div className="flex items-center gap-2 border-b border-white/10 p-4"><ClipboardList className="h-5 w-5 text-blue-300"/><h2 className="font-semibold text-white">Recent deliveries</h2></div>{deliveries.length ? <div className="divide-y divide-white/10">{deliveries.map((delivery) => <article key={delivery.id} className="p-4"><div className="flex flex-wrap justify-between gap-2"><div><p className="font-medium text-white">{delivery.supplierName} · {delivery.storeName}</p><p className="mt-1 text-xs text-gray-400">{delivery.reference || 'No reference'} · received by {delivery.receivedBy}</p></div><time className="text-xs text-gray-400">{new Date(delivery.receivedAt).toLocaleString()}</time></div><p className="mt-3 text-sm text-gray-300">{delivery.items.map((item) => `${item.productName} (${item.batch}) × ${item.quantity} @ KES ${item.unitCost}`).join(' · ')}</p></article>)}</div> : <p className="p-8 text-center text-sm text-gray-400">No supplier deliveries recorded yet.</p>}</section>
  </div></DashboardLayout>;
}
