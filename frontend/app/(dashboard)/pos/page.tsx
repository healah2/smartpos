'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { Banknote, CreditCard, Minus, Plus, Printer, Search, ShoppingBasket, Smartphone, Wallet, X } from 'lucide-react';
import DashboardLayout from '@/components/layout/dashboard-layout';
import { useAuth } from '@/contexts/auth-context';

interface Product {
  id: number;
  batch: string;
  name: string;
  imageUrl: string | null;
  sellingPrice: string;
  quantity: number;
  storeId: number;
  storeName: string;
  categoryName: string;
}

interface SaleItem {
  productName: string;
  batch: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

interface Sale {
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
  createdAt: string;
  items: SaleItem[];
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface Shift { id: number; openingCash: string; expectedCash: string; openedAt: string }

const money = (value: number | string) =>
  `KES ${Number(value).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const DEMO_TAX_RATE_PERCENT = 10;

const paymentMethods = [
  { id: 'CASH', label: 'Cash', icon: Banknote },
  { id: 'MPESA', label: 'M-Pesa', icon: Smartphone },
  { id: 'CARD', label: 'Card payment', icon: CreditCard },
  { id: 'PAYPAL', label: 'PayPal', icon: Wallet },
] as const;

function printReceipt(sale: Sale) {
  const popup = window.open('', '_blank', 'width=420,height=700');
  if (!popup) return;
  const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] as string);
  const rows = sale.items.map((item) =>
    `<tr><td>${safe(item.productName)}<br><small>${safe(item.batch)} × ${item.quantity}</small></td><td>${money(item.lineTotal)}</td></tr>`,
  ).join('');
  popup.document.write(`<!doctype html><html><head><title>${safe(sale.receiptNumber)}</title><style>body{font:14px Arial,sans-serif;max-width:360px;margin:24px auto;color:#111}h1{text-align:center;font-size:20px}p{text-align:center;color:#555}table{width:100%;border-collapse:collapse;margin:20px 0}td{padding:8px 0;border-bottom:1px dashed #bbb}td:last-child{text-align:right;white-space:nowrap}small{color:#555}.summary div{display:flex;justify-content:space-between;padding:4px 0}.total{font-weight:bold;font-size:18px;border-top:2px solid #111;padding-top:12px;text-align:right}.foot{text-align:center;margin-top:24px}</style></head><body><h1>SALES RECEIPT</h1><p>${safe(sale.storeName)}<br>${safe(sale.receiptNumber)}<br>${new Date(sale.createdAt).toLocaleString()}<br>Served by ${safe(sale.cashierName)}</p><table>${rows}</table><div class="summary"><div><span>Subtotal</span><span>${money(sale.subtotal)}</span></div><div><span>Demo tax (${Number(sale.taxRate)}%)</span><span>${money(sale.taxTotal)}</span></div></div><div class="total">Total: ${money(sale.total)}</div><p>Paid by ${safe(sale.paymentMethod)} · Amount paid: ${money(sale.amountPaid)}${sale.paymentMethod === 'CASH' ? `<br>Change: ${money(sale.changeDue)}` : ''}</p><p class="foot">Thank you for shopping with us.</p><script>window.print()</script></body></html>`);
  popup.document.close();
}

export default function POSPage() {
  const { token, user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<(typeof paymentMethods)[number]['id']>('CASH');
  const [amountPaid, setAmountPaid] = useState('');
  const [mpesaChoiceOpen, setMpesaChoiceOpen] = useState(false);
  const [mpesaPhoneOpen, setMpesaPhoneOpen] = useState(false);
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [mpesaFlowMode, setMpesaFlowMode] = useState<'MANUAL' | 'PROMPT' | null>(null);
  const [mpesaPromptNotice, setMpesaPromptNotice] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [shiftModal, setShiftModal] = useState<'OPEN' | 'CLOSE' | null>(null);
  const [openingCash, setOpeningCash] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [shiftError, setShiftError] = useState('');
  const isCashier = user?.occupation === 'CASHIER' || user?.role === 'CASHIER';

  const loadShift = useCallback(async () => {
    if (!token || !isCashier) return;
    setShiftLoading(true);
    try {
      const response = await fetch('/api/shifts', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load cashier shift.');
      setShift(data.shift || null);
    } catch (loadError) {
      setShiftError(loadError instanceof Error ? loadError.message : 'Unable to load cashier shift.');
    } finally { setShiftLoading(false); }
  }, [token, isCashier]);

  useEffect(() => { void loadShift(); }, [loadShift]);

  const loadProducts = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const response = await fetch('/api/products', {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to load stock.');
      setProducts(data.products);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load stock.');
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);

  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return products.filter((product) => product.quantity > 0 && (!term ||
      product.name.toLocaleLowerCase().includes(term) || product.batch.toLocaleLowerCase().includes(term)));
  }, [products, query]);

  const enteredAmountCents = cart.reduce(
    (sum, item) => sum + Math.round(Number(item.product.sellingPrice) * 100) * item.quantity,
    0,
  );
  const enteredAmount = enteredAmountCents / 100;
  const taxCents = Math.round(enteredAmountCents * DEMO_TAX_RATE_PERCENT / 100);
  const taxTotal = taxCents / 100;
  const subtotal = enteredAmount;
  const total = subtotal + taxTotal;
  const currentStoreId = cart[0]?.product.storeId;

  const addToCart = (product: Product) => {
    setError('');
    if (currentStoreId !== undefined && currentStoreId !== product.storeId) {
      setError(`This sale is for ${cart[0].product.storeName}. Finish it before adding stock from another store.`);
      return;
    }
    setCart((items) => {
      const existing = items.find((item) => item.product.id === product.id);
      if (existing) return items.map((item) => item.product.id === product.id
        ? { ...item, quantity: Math.min(item.quantity + 1, product.quantity) } : item);
      return [...items, { product, quantity: 1 }];
    });
  };

  const changeQuantity = (id: number, amount: number) => setCart((items) => items
    .map((item) => item.product.id === id
      ? { ...item, quantity: Math.min(item.product.quantity, item.quantity + amount) } : item)
    .filter((item) => item.quantity > 0));

  const saveShift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setShiftError('');
    try {
      const closing = shiftModal === 'CLOSE';
      const response = await fetch(closing ? `/api/shifts/${shift?.id}/close` : '/api/shifts', {
        method: closing ? 'POST' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(closing
          ? { closingCash: Number(countedCash) }
          : { openingCash: Number(openingCash), cashierName: user ? `${user.firstName} ${user.lastName}`.trim() : 'Cashier' }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to save cashier shift.');
      setShift(closing ? null : data.shift);
      setShiftModal(null);
      setCountedCash('');
      if (closing) setError(`Shift closed. Cash variance: ${money(data.cashVariance ?? 0)}.`);
    } catch (saveError) {
      setShiftError(saveError instanceof Error ? saveError.message : 'Unable to save cashier shift.');
    }
  };

  const checkout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cart.length) return;
    setPaymentMethod('CASH');
    setAmountPaid(total.toFixed(2));
    setMpesaFlowMode(null);
    setMpesaPromptNotice('');
    setPaymentOpen(true);
    setError('');
  };

  const makePayment = async () => {
    if (!token || !cart.length) return;
    if (isCashier && !shift) { setError('Open a cashier shift before completing sales.'); return; }
    if (paymentMethod === 'MPESA' && !mpesaFlowMode) {
      setPaymentOpen(false);
      setMpesaChoiceOpen(true);
      return;
    }
    if (!Number.isFinite(Number(amountPaid)) || Number(amountPaid) < total) {
      setError('Amount received must be at least the sale total.');
      return;
    }
    if (paymentMethod !== 'CASH' && Number(amountPaid) !== total) {
      setError('For this payment method, enter the exact sale total.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashierName: user ? `${user.firstName} ${user.lastName}`.trim() : 'Cashier',
          paymentMethod,
          amountPaid: Number(amountPaid).toFixed(2),
          items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to complete sale.');
      setReceipt(data.sale);
      setPaymentOpen(false);
      setCart([]);
      await loadProducts();
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : 'Unable to complete sale.');
      await loadProducts();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-blue-300">Cashier workspace</p>
            <h1 className="mt-1 text-3xl font-bold text-white">Point of sale</h1>
            <p className="mt-1 text-gray-400">Find products by name or batch, add them to a sale, and preview the receipt.</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-gray-300">
            {cart.length ? cart[0].product.storeName : 'Select products to begin'}
          </div>
        </div>

        {isCashier && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-4">
          <div><p className="font-semibold text-white">Cashier shift</p><p className="mt-1 text-sm text-gray-400">{shiftLoading ? 'Loading shift…' : shift ? `Open since ${new Date(shift.openedAt).toLocaleString()} · expected cash ${money(shift.expectedCash)}` : 'Open a shift before recording sales.'}</p></div>
          {shift ? <button type="button" onClick={() => { setCountedCash(shift.expectedCash); setShiftModal('CLOSE'); }} className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Close shift</button> : <button type="button" onClick={() => setShiftModal('OPEN')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500">Open shift</button>}
        </div>}
        {shiftError && <p role="alert" className="mb-4 text-sm text-red-300">{shiftError}</p>}

        {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <section className="rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5">
            <label className="relative mb-4 block">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by product name or batch..." className="w-full rounded-lg border border-white/10 bg-slate-950/40 py-3 pl-10 pr-4 text-white outline-none placeholder:text-gray-500 focus:border-blue-400" />
            </label>
            {isLoading ? <p className="p-10 text-center text-gray-400">Loading products...</p> : matches.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 p-10 text-center text-gray-400">No matching in-stock products.</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {matches.map((product) => (
                  <article key={product.id} className="flex flex-col justify-between rounded-lg border border-white/10 bg-slate-950/20 p-4">
                    <div>
                      {product.imageUrl && <div className="relative mb-3 h-36 overflow-hidden rounded-lg bg-white/5"><Image src={product.imageUrl} alt={product.name} fill unoptimized sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" /></div>}
                      <div className="flex items-start justify-between gap-2"><h2 className="font-semibold text-white">{product.name}</h2><span className="whitespace-nowrap text-sm font-semibold text-blue-200">{money(product.sellingPrice)}</span></div><p className="mt-1 text-xs text-gray-400">Batch {product.batch} · {product.categoryName}</p><p className="mt-2 text-xs text-gray-500">{product.storeName} · {product.quantity} in stock</p>
                    </div>
                    {(() => {
                      const selectedQuantity = cart.find((item) => item.product.id === product.id)?.quantity || 0;
                      return selectedQuantity ? (
                        <div className="mt-4 flex items-center justify-between rounded-lg border border-blue-400/25 bg-blue-500/10 px-3 py-2">
                          <span className="text-xs text-blue-100">In sale</span>
                          <div className="flex items-center gap-3"><button type="button" aria-label={`Decrease ${product.name} quantity`} onClick={() => changeQuantity(product.id, -1)} className="rounded border border-white/10 p-1 text-white hover:bg-white/10"><Minus className="h-3 w-3" /></button><span className="min-w-5 text-center text-sm font-semibold text-white">{selectedQuantity}</span><button type="button" aria-label={`Increase ${product.name} quantity`} disabled={selectedQuantity >= product.quantity} onClick={() => addToCart(product)} className="rounded border border-white/10 p-1 text-white hover:bg-white/10 disabled:opacity-40"><Plus className="h-3 w-3" /></button></div>
                        </div>
                      ) : <button type="button" onClick={() => addToCart(product)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-blue-400/30 bg-blue-500/10 px-3 py-2 text-sm font-medium text-blue-100 hover:bg-blue-500/20"><Plus className="h-4 w-4" />Add to sale</button>;
                    })()}
                  </article>
                ))}
              </div>
            )}
          </section>

          <form onSubmit={checkout} className="flex flex-col self-start rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5 xl:sticky xl:top-5">
            <div className="mb-5 flex items-center justify-between"><div><h2 className="text-lg font-semibold text-white">Sale summary</h2><p className="text-sm text-gray-400">{cart.reduce((sum, item) => sum + item.quantity, 0)} unit(s) · {cart.length} product(s)</p></div><ShoppingBasket className="h-5 w-5 text-blue-300" /></div>
            <div className="space-y-4 rounded-xl border border-white/10 bg-slate-950/20 p-4">
              <div className="flex justify-between gap-4 text-sm"><span className="text-gray-300">Subtotal</span><span className="font-medium text-white">{money(subtotal)}</span></div>
              <div className="flex justify-between gap-4 text-sm"><span className="text-gray-300">Demo tax ({DEMO_TAX_RATE_PERCENT}%)</span><span className="font-medium text-white">{money(taxTotal)}</span></div>
              <div className="flex justify-between gap-4 border-t border-white/10 pt-4"><span className="font-semibold text-white">Total payout</span><span className="text-xl font-bold text-white">{money(total)}</span></div>
            </div>
            <p className="mt-3 text-xs text-gray-500">Demo tax is a temporary estimate and is not connected to tax reporting.</p>
            {cart.length === 0 && <p className="mt-4 text-center text-sm text-gray-500">Add products to calculate the sale totals.</p>}
            <button type="submit" disabled={!cart.length || isSaving || (isCashier && !shift)} className="mt-5 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">{isSaving ? 'Completing sale...' : isCashier && !shift ? 'Open shift to sell' : 'Complete sale'}</button>
          </form>
        </div>
      </div>
      {shiftModal && <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4"><form onSubmit={saveShift} className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6"><h2 className="text-xl font-bold text-white">{shiftModal === 'OPEN' ? 'Open cashier shift' : 'Close cashier shift'}</h2><p className="mt-2 text-sm text-gray-400">{shiftModal === 'OPEN' ? 'Enter the cash float in the drawer.' : `Expected cash: ${money(shift?.expectedCash || 0)}. Count the drawer and enter the amount.`}</p><label className="mt-5 block text-sm text-gray-300">{shiftModal === 'OPEN' ? 'Opening cash' : 'Counted cash'} (KES)<input required min="0" step="0.01" type="number" value={shiftModal === 'OPEN' ? openingCash : countedCash} onChange={(event) => shiftModal === 'OPEN' ? setOpeningCash(event.target.value) : setCountedCash(event.target.value)} className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/40 px-4 py-3 text-white" /></label>{shiftError && <p className="mt-3 text-sm text-red-300">{shiftError}</p>}<div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setShiftModal(null)} className="rounded-lg border border-white/15 px-4 py-2 text-gray-200">Cancel</button><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">{shiftModal === 'OPEN' ? 'Open shift' : 'Close shift'}</button></div></form></div>}
      {paymentOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/70 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="payment-title" className="my-auto w-full max-w-xl rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div><p className="text-sm font-semibold text-blue-300">Payment</p><h2 id="payment-title" className="mt-1 text-xl font-bold text-white">Take payment</h2><p className="mt-1 text-sm text-gray-400">Choose how the customer is paying and confirm the amount.</p></div>
              <button type="button" onClick={() => setPaymentOpen(false)} aria-label="Close payment" className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="mb-5 rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm text-gray-400">Amount due</p><p className="mt-1 text-2xl font-bold text-white">{money(total)}</p></div>
            <fieldset>
              <legend className="mb-3 text-sm font-medium text-gray-200">Payment method</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {paymentMethods.map(({ id, label, icon: Icon }) => (
                  <button key={id} type="button" aria-pressed={paymentMethod === id} onClick={() => { setPaymentMethod(id); if (id !== 'CASH') setAmountPaid(total.toFixed(2)); }} className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-xs font-medium transition ${paymentMethod === id ? 'border-blue-400 bg-blue-500/15 text-blue-100' : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'}`}><Icon className="h-5 w-5" />{label}</button>
                ))}
              </div>
            </fieldset>
            <label className="mt-5 block text-sm font-medium text-gray-200">Amount received
              <div className="relative mt-2"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">KES</span><input type="number" min={total.toFixed(2)} step="0.01" inputMode="decimal" value={amountPaid} onChange={(event) => setAmountPaid(event.target.value)} readOnly={paymentMethod !== 'CASH'} className="w-full rounded-lg border border-white/15 bg-slate-950/40 py-3 pl-14 pr-4 text-white outline-none focus:border-blue-400 read-only:opacity-75" /></div>
            </label>
            {paymentMethod === 'CASH' && (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-green-500/20 bg-green-500/10 px-4 py-3"><span className="text-sm text-green-100/80">Change due</span><span className="font-semibold text-green-200">{money(Math.max(0, (Number(amountPaid) || 0) - total))}</span></div>
            )}
            {error && <p role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setPaymentOpen(false)} disabled={isSaving} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-gray-200 hover:bg-white/5 disabled:opacity-50">Cancel</button><button type="button" onClick={makePayment} disabled={isSaving || Number(amountPaid) < total} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50">{isSaving ? 'Processing payment...' : 'Make payment'}</button></div>
          </section>
        </div>
      )}
      {mpesaChoiceOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/70 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="mpesa-choice-title" className="my-auto w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-6 flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-green-300">M-Pesa</p><h2 id="mpesa-choice-title" className="mt-1 text-xl font-bold text-white">Choose M-Pesa payment</h2><p className="mt-1 text-sm text-gray-400">Send a payment prompt or record a payment the customer has already made.</p></div><button type="button" onClick={() => { setMpesaChoiceOpen(false); setPaymentOpen(true); }} aria-label="Close M-Pesa options" className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button></div>
            <div className="space-y-3">
              <button type="button" onClick={() => { setMpesaChoiceOpen(false); setMpesaPhoneOpen(true); setMpesaPromptNotice(''); }} className="flex w-full items-center gap-3 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-left hover:bg-green-500/15"><Smartphone className="h-5 w-5 shrink-0 text-green-300" /><span><span className="block font-semibold text-white">Send M-Pesa prompt</span><span className="mt-1 block text-xs text-gray-400">Ask the customer to approve payment on their phone.</span></span></button>
              <button type="button" onClick={() => { setMpesaChoiceOpen(false); setMpesaFlowMode('MANUAL'); setAmountPaid(total.toFixed(2)); setPaymentOpen(true); }} className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-left hover:bg-white/10"><Banknote className="h-5 w-5 shrink-0 text-blue-300" /><span><span className="block font-semibold text-white">Manual payment</span><span className="mt-1 block text-xs text-gray-400">Record an M-Pesa payment already confirmed by the cashier.</span></span></button>
            </div>
          </section>
        </div>
      )}
      {mpesaPhoneOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="mpesa-phone-title" className="my-auto w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-green-300">M-Pesa prompt</p><h2 id="mpesa-phone-title" className="mt-1 text-xl font-bold text-white">Customer phone number</h2><p className="mt-1 text-sm text-gray-400">Enter the number that should receive the payment request.</p></div><button type="button" onClick={() => { setMpesaPhoneOpen(false); setMpesaChoiceOpen(true); }} aria-label="Back to M-Pesa options" className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button></div>
            <label className="block text-sm font-medium text-gray-200">M-Pesa number<input type="tel" autoComplete="tel" inputMode="tel" placeholder="07XX XXX XXX or 2547XX XXX XXX" value={mpesaPhone} onChange={(event) => { setMpesaPhone(event.target.value); setMpesaPromptNotice(''); }} className="mt-2 w-full rounded-lg border border-white/15 bg-slate-950/40 px-4 py-3 text-white outline-none placeholder:text-gray-500 focus:border-green-400" /></label>
            <div className="mt-4 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-100/90">{mpesaPromptNotice || 'M-Pesa prompt delivery is not configured in this system yet. You can return and record a confirmed payment manually.'}</div>
            <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => { setMpesaPhoneOpen(false); setMpesaChoiceOpen(true); }} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-gray-200 hover:bg-white/5">Back</button><button type="button" disabled={!mpesaPhone.trim()} onClick={() => setMpesaPromptNotice('Prompt could not be sent because the M-Pesa gateway is not configured. No sale has been recorded. Use manual payment after confirming the customer payment.')} className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-50">Request prompt</button></div>
          </section>
        </div>
      )}
      {receipt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/70 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="receipt-title" className="my-auto w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-green-300">Sale complete</p>
                <h2 id="receipt-title" className="mt-1 text-xl font-bold text-white">Review receipt</h2>
                <p className="mt-1 text-sm text-gray-400">Check the receipt, then print when ready.</p>
              </div>
              <button type="button" onClick={() => setReceipt(null)} aria-label="Close receipt preview" className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="rounded-xl bg-white p-6 text-slate-900">
              <div className="border-b border-dashed border-slate-300 pb-4 text-center">
                <h3 className="text-lg font-bold tracking-wide">SALES RECEIPT</h3>
                <p className="mt-2 text-sm">{receipt.storeName}</p>
                <p className="mt-1 text-xs text-slate-500">{receipt.receiptNumber}</p>
                <p className="mt-1 text-xs text-slate-500">{new Date(receipt.createdAt).toLocaleString()}</p>
                <p className="mt-1 text-xs text-slate-500">Served by {receipt.cashierName}</p>
              </div>
              <div className="divide-y divide-dashed divide-slate-200">
                {receipt.items.map((item, index) => (
                  <div key={`${item.batch}-${index}`} className="flex justify-between gap-4 py-3 text-sm">
                    <div><p className="font-medium">{item.productName}</p><p className="mt-1 text-xs text-slate-500">Batch {item.batch} · {item.quantity} × {money(item.unitPrice)}</p></div>
                    <span className="whitespace-nowrap font-medium">{money(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-2 border-t border-slate-200 pt-4 text-sm text-slate-600">
                <div className="flex justify-between"><span>Subtotal</span><span>{money(receipt.subtotal)}</span></div>
                <div className="flex justify-between"><span>Demo tax ({Number(receipt.taxRate).toFixed(2)}%)</span><span>{money(receipt.taxTotal)}</span></div>
              </div>
              <div className="mt-3 flex justify-between border-t-2 border-slate-900 pt-4 text-lg font-bold text-slate-900"><span>Total</span><span>{money(receipt.total)}</span></div>
              <div className="mt-3 space-y-1 text-sm text-slate-600"><div className="flex justify-between"><span>Payment method</span><span>{paymentMethods.find(({ id }) => id === receipt.paymentMethod)?.label || receipt.paymentMethod}</span></div><div className="flex justify-between"><span>Amount paid</span><span>{money(receipt.amountPaid)}</span></div>{receipt.paymentMethod === 'CASH' && <div className="flex justify-between font-semibold text-slate-900"><span>Change</span><span>{money(receipt.changeDue)}</span></div>}</div>
              <p className="mt-5 text-center text-xs text-slate-500">Thank you for shopping with us.</p>
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setReceipt(null)} className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-gray-200 hover:bg-white/5">Close</button>
              <button type="button" onClick={() => printReceipt(receipt)} className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-500"><Printer className="h-4 w-4" />Print receipt</button>
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
