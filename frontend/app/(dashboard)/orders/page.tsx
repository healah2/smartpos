'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { FileSearch, Printer, RotateCcw, Search, X } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import { useAuth } from '@/contexts/auth-context';

interface SaleLine {
  id: number;
  productName: string;
  batch: string;
  quantity: number;
  returnedQuantity: number;
  returnableQuantity: number;
  unitPrice: string;
  lineTotal: string;
}

interface SaleReturn {
  kind: string;
  reason: string;
  refundMethod: string;
  refundAmount: string;
  createdAt: string;
}

interface Sale {
  id: number;
  receiptNumber: string;
  cashierName: string;
  storeName: string;
  subtotal: string;
  taxTotal: string;
  taxRate: string;
  total: string;
  paymentMethod: string;
  amountPaid: string;
  changeDue: string;
  status: string;
  refundedTotal: string;
  createdAt: string;
  items: SaleLine[];
  returns: SaleReturn[];
}

const paymentLabels: Record<string, string> = {
  CASH: 'Cash', MPESA: 'M-Pesa', CARD: 'Card', PAYPAL: 'PayPal',
};
const money = (value: number | string) =>
  `KES ${Number(value).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function printOrderReceipt(sale: Sale) {
  const popup = window.open('', '_blank', 'width=420,height=700');
  if (!popup) return;
  const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] as string);
  const rows = sale.items.map((item) =>
    `<tr><td>${safe(item.productName)}<br><small>${safe(item.batch)} × ${item.quantity}</small></td><td>${money(item.lineTotal)}</td></tr>`,
  ).join('');
  popup.document.write(`<!doctype html><html><head><title>${safe(sale.receiptNumber)}</title><style>body{font:14px Arial,sans-serif;max-width:360px;margin:24px auto;color:#111}h1{text-align:center;font-size:20px}p{text-align:center;color:#555}table{width:100%;border-collapse:collapse;margin:20px 0}td{padding:8px 0;border-bottom:1px dashed #bbb}td:last-child{text-align:right;white-space:nowrap}small{color:#555}.line{display:flex;justify-content:space-between;padding:4px 0}.total{font-weight:bold;font-size:18px;border-top:2px solid #111;padding-top:12px;text-align:right}.foot{text-align:center;margin-top:24px}</style></head><body><h1>SALES RECEIPT</h1><p>${safe(sale.storeName)}<br>${safe(sale.receiptNumber)}<br>${new Date(sale.createdAt).toLocaleString()}<br>Served by ${safe(sale.cashierName)}</p><table>${rows}</table><div class="line"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div><div class="line"><span>Demo tax (${Number(sale.taxRate)}%)</span><span>${money(sale.taxTotal)}</span></div><div class="total">Total: ${money(sale.total)}</div><p>Paid by ${safe(paymentLabels[sale.paymentMethod] || sale.paymentMethod)} · Paid ${money(sale.amountPaid)}${sale.paymentMethod === 'CASH' ? `<br>Change ${money(sale.changeDue)}` : ''}</p><p class="foot">Thank you for shopping with us.</p><script>window.print()</script></body></html>`);
  popup.document.close();
}

export default function OrdersPage() {
  const { token, user } = useAuth();
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [returnKind, setReturnKind] = useState<'REFUND' | 'VOID'>('REFUND');
  const [returnQuantities, setReturnQuantities] = useState<Record<number, string>>({});
  const [returnReason, setReturnReason] = useState('');
  const [refundMethod, setRefundMethod] = useState('CASH');
  const [isReturning, setIsReturning] = useState(false);
  const isManager = user?.role === 'ADMIN' || user?.occupation === 'MANAGER';

  const loadSales = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (!token) return;
    setIsLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);
    try {
      const response = await fetch(`/api/sales${params.size ? `?${params.toString()}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load sales.');
      setSales(data.sales as Sale[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load sales.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void loadSales(); }, [token]);

  const openReturn = (sale: Sale, kind: 'REFUND' | 'VOID') => {
    setSelectedSale(sale);
    setReturnKind(kind);
    setReturnQuantities(Object.fromEntries(sale.items.map((item) => [item.id, '0'])));
    setReturnReason('');
    setRefundMethod(sale.paymentMethod);
    setError('');
  };

  const submitReturn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !selectedSale) return;
    setIsReturning(true);
    setError('');
    try {
      const response = await fetch(`/api/sales/${selectedSale.id}/returns`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: returnKind,
          reason: returnReason,
          refundMethod,
          cashierName: user ? `${user.firstName} ${user.lastName}`.trim() : 'Staff',
          items: selectedSale.items.map((item) => ({ saleItemId: item.id, quantity: Number(returnQuantities[item.id]) || 0 })).filter((item) => item.quantity > 0),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to process the return.');
      setSelectedSale(null);
      setNotice(`${returnKind === 'VOID' ? 'Sale voided' : `Refund of ${money(data.refundAmount)} recorded`}.`);
      await loadSales();
    } catch (returnError) {
      setError(returnError instanceof Error ? returnError.message : 'Unable to process the return.');
    } finally {
      setIsReturning(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6">
        <div className="mb-6"><p className="text-sm font-semibold text-blue-300">Transaction records</p><h1 className="mt-1 text-3xl font-bold text-white">Sales history</h1><p className="mt-1 text-gray-400">Find completed sales, reprint receipts, and process returns.</p></div>

        <form onSubmit={loadSales} className="mb-5 grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_auto] xl:items-end">
          <label className="text-sm text-gray-300">Receipt or cashier
            <div className="relative mt-2"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sales..." className="w-full rounded-lg border border-white/10 bg-slate-950/40 py-2.5 pl-9 pr-3 text-white outline-none focus:border-blue-400" /></div>
          </label>
          <label className="text-sm text-gray-300">From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5 text-white outline-none focus:border-blue-400" /></label>
          <label className="text-sm text-gray-300">To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5 text-white outline-none focus:border-blue-400" /></label>
          <button type="submit" disabled={isLoading} className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"><Search className="h-4 w-4" />Find sales</button>
        </form>

        {error && !selectedSale && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-200">{notice}</p>}
        <div className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
          {isLoading ? <p className="p-10 text-center text-gray-300">Loading sales...</p> : sales.length === 0 ? <div className="p-12 text-center"><FileSearch className="mx-auto mb-3 h-10 w-10 text-gray-500" /><p className="font-medium text-white">No sales found</p><p className="mt-1 text-sm text-gray-400">Try a different receipt number or date range.</p></div> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="border-b border-white/10 bg-white/5 text-gray-400"><tr><th className="px-4 py-3 font-medium">Receipt</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Cashier</th><th className="px-4 py-3 font-medium">Store</th><th className="px-4 py-3 font-medium">Payment</th><th className="px-4 py-3 font-medium">Total</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead><tbody className="divide-y divide-white/10">{sales.map((sale) => (
              <tr key={sale.id} className="text-gray-200"><td className="px-4 py-4 font-medium text-white">{sale.receiptNumber}<p className="mt-1 text-xs text-gray-500">{sale.items.length} product line(s)</p></td><td className="px-4 py-4">{new Date(sale.createdAt).toLocaleString()}</td><td className="px-4 py-4">{sale.cashierName}</td><td className="px-4 py-4">{sale.storeName}</td><td className="px-4 py-4">{paymentLabels[sale.paymentMethod] || sale.paymentMethod}</td><td className="px-4 py-4">{money(sale.total)}{Number(sale.refundedTotal) > 0 && <p className="mt-1 text-xs text-amber-200">Refunded {money(sale.refundedTotal)}</p>}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs ${sale.status === 'COMPLETED' ? 'bg-green-500/10 text-green-200' : sale.status === 'VOID' ? 'bg-red-500/10 text-red-200' : 'bg-amber-500/10 text-amber-200'}`}>{sale.status.replaceAll('_', ' ')}</span></td><td className="px-4 py-4"><div className="flex justify-end gap-2"><button type="button" onClick={() => printOrderReceipt(sale)} aria-label={`Reprint receipt ${sale.receiptNumber}`} className="rounded-lg border border-white/10 p-2 text-gray-300 hover:bg-white/10 hover:text-white"><Printer className="h-4 w-4" /></button>{sale.status !== 'VOID' && sale.items.some((item) => item.returnableQuantity > 0) && <button type="button" onClick={() => openReturn(sale, 'REFUND')} className="flex items-center gap-1 rounded-lg border border-amber-400/20 px-2.5 py-2 text-xs text-amber-100 hover:bg-amber-500/10"><RotateCcw className="h-4 w-4" />Return</button>}{isManager && sale.status !== 'VOID' && <button type="button" onClick={() => openReturn(sale, 'VOID')} className="rounded-lg border border-red-400/20 px-2.5 py-2 text-xs text-red-200 hover:bg-red-500/10">Void</button>}</div></td></tr>
            ))}</tbody></table></div>
          )}
        </div>
      </div>

      {selectedSale && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <form onSubmit={submitReturn} className="my-auto max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-amber-200">{returnKind === 'VOID' ? 'Void sale' : 'Return items'}</p><h2 className="mt-1 text-xl font-bold text-white">{selectedSale.receiptNumber}</h2><p className="mt-1 text-sm text-gray-400">Original total {money(selectedSale.total)}</p></div><button type="button" onClick={() => setSelectedSale(null)} aria-label="Close return dialog" className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button></div>
            <div className="space-y-3">{selectedSale.items.map((item) => <div key={item.id} className="grid gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-[1fr_140px] sm:items-center"><div><p className="font-medium text-white">{item.productName}</p><p className="mt-1 text-xs text-gray-400">Batch {item.batch} · sold {item.quantity} · already returned {item.returnedQuantity} · available {item.returnableQuantity}</p></div>{returnKind === 'VOID' ? <p className="text-sm text-gray-300">Return {item.returnableQuantity} to stock</p> : <label className="text-xs text-gray-400">Quantity to return<input type="number" min="0" max={item.returnableQuantity} step="1" disabled={!item.returnableQuantity} value={returnQuantities[item.id] ?? '0'} onChange={(event) => setReturnQuantities((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2 text-white" /></label>}</div>)}</div>
            {returnKind === 'REFUND' && <label className="mt-4 block text-sm text-gray-300">Refund method<select value={refundMethod} onChange={(event) => setRefundMethod(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5 text-white"><option value="CASH">Cash</option><option value="MPESA">M-Pesa</option><option value="CARD">Card</option><option value="PAYPAL">PayPal</option></select></label>}
            <label className="mt-4 block text-sm text-gray-300">Reason<textarea required maxLength={500} rows={2} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5 text-white" placeholder="Reason for return or void" /></label>
            {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
            <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setSelectedSale(null)} className="rounded-lg border border-white/15 px-4 py-2.5 text-gray-200 hover:bg-white/5">Cancel</button><button type="submit" disabled={isReturning || (returnKind === 'REFUND' && !Object.values(returnQuantities).some((quantity) => Number(quantity) > 0))} className="rounded-lg bg-amber-600 px-4 py-2.5 font-semibold text-white hover:bg-amber-500 disabled:opacity-50">{isReturning ? 'Processing...' : returnKind === 'VOID' ? 'Void sale and restock' : 'Process refund'}</button></div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
