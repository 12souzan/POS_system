'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import Logo from '@/components/Logo';
import { ErrorText, Field, Modal } from '@/components/ui';
import { api, fdate, imgUrl, money } from '@/lib/api';
import { useSettings } from '@/lib/settings';

type CartLine = { product: any; qty: number; price?: number };

export default function POS() {
  const { settings } = useSettings();
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [special, setSpecial] = useState<Map<number, number>>(new Map()); // price this customer paid LAST time, per product
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderDiscount, setOrderDiscount] = useState('');
  const [shipping, setShipping] = useState('');
  const [method, setMethod] = useState('cash');
  const [paid, setPaid] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);
  const [refresh, setRefresh] = useState(0);
  // Phones and small tablets show one panel at a time: the products, or the cart.
  const [view, setView] = useState<'products' | 'cart'>('products');
  const searchRef = useRef<HTMLInputElement>(null);

  // Focus the search on big screens only: on a phone it would pop the keyboard over the products.
  useEffect(() => { if (window.matchMedia('(min-width: 1024px)').matches) searchRef.current?.focus(); }, []);

  useEffect(() => {
    Promise.all([api('/categories?all=1'), api('/customers?all=1')]).then(([c, cu]) => {
      setCategories(c.data); setCustomers(cu.data);
      setCustomerId(String(cu.data[cu.data.length - 1]?.id ?? ''));
    }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!customerId) { setSpecial(new Map()); return; }
    api(`/customers/${customerId}/last-prices`).then((r: any[]) => setSpecial(new Map(r.map((x) => [x.productId, x.price])))).catch(() => setSpecial(new Map()));
  }, [customerId, refresh]);

  useEffect(() => {
    const t = setTimeout(() => {
      api(`/products?limit=60&search=${encodeURIComponent(search)}&categoryId=${categoryId}`)
        .then((r) => setProducts(r.data.filter((p: any) => p.isActive))).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [search, categoryId, refresh]);

  /** price typed on the line > price this customer paid last time > main price */
  const basePrice = (p: any) => special.get(p.id) ?? p.price;
  const priceOf = (l: CartLine) => l.price ?? basePrice(l.product);
  const customer = customers.find((c) => String(c.id) === customerId);

  const totals = useMemo(() => {
    const sub = cart.reduce((a, l) => a + priceOf(l) * l.qty, 0);
    return { sub, grand: sub - Number(orderDiscount || 0) + Number(shipping || 0) };
  }, [cart, orderDiscount, shipping, special]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (p: any) => setCart((c) => {
    const i = c.findIndex((l) => l.product.id === p.id);
    if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
    return [...c, { product: p, qty: 1 }];
  });
  const patch = (id: number, v: Partial<CartLine>) => setCart((c) => c.map((l) => (l.product.id === id ? { ...l, ...v } : l)));
  const step = (l: CartLine, by: number) => patch(l.product.id, { qty: Math.max(0, +(l.qty + by).toFixed(3)) });
  const inCart = useMemo(() => new Map(cart.map((l) => [l.product.id, l.qty])), [cart]);
  const items = cart.reduce((a, l) => a + l.qty, 0);

  const submit = async (status: 'completed' | 'draft') => {
    setError(''); setBusy(true);
    try {
      const amount = status === 'completed' ? (paid === '' ? totals.grand : Number(paid)) : 0;
      const sale = await api('/sales', {
        method: 'POST',
        body: {
          customerId: customerId ? +customerId : null, saleStatus: status,
          orderDiscount: Number(orderDiscount || 0), shippingCost: Number(shipping || 0),
          items: cart.map((l) => ({ productId: l.product.id, qty: l.qty, unitPrice: priceOf(l) })),
          payment: amount > 0 ? { amount, method } : undefined,
        },
      });
      setReceipt(sale); setCart([]); setPaid(''); setOrderDiscount(''); setShipping(''); setView('products');
      setRefresh((n) => n + 1);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-4 pb-24 lg:h-[calc(100dvh-3rem)] lg:grid-cols-[1fr_420px] lg:grid-rows-[minmax(0,1fr)] lg:pb-0">
      <div className={`flex min-h-0 flex-col ${view === 'cart' ? 'max-lg:hidden' : ''}`}>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div className="relative w-full sm:w-72">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input ref={searchRef} type="search" enterKeyHint="search" className="input !py-2.5 !pl-9 sm:!py-2" placeholder="Search name or code…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input !py-2.5 sm:!w-52 sm:!py-2" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="grid auto-rows-max grid-cols-2 content-start gap-3 sm:grid-cols-3 lg:flex-1 lg:overflow-y-auto xl:grid-cols-4">
          {products.map((p) => {
            const sp = special.get(p.id);
            const n = inCart.get(p.id);
            return (
              <button key={p.id} onClick={() => add(p)} disabled={p.qty <= 0}
                className={`card relative overflow-hidden text-left transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md active:scale-[0.98] disabled:opacity-40 ${n ? 'border-amber-400 ring-1 ring-amber-300' : ''}`}>
                {n ? <span className="absolute right-2 top-2 z-10 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900 shadow">×{n}</span> : null}
                <div className="flex h-24 w-full items-center justify-center bg-slate-100 text-slate-300">
                  {p.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={imgUrl(p.image)} alt="" className="h-full w-full object-cover" />
                    : <Icon name="bulb" className="h-8 w-8" />}
                </div>
                <div className="p-3">
                  <div className="line-clamp-2 text-sm font-medium">{p.name}</div>
                  <div className="mt-0.5 text-xs text-slate-500">{p.code}</div>
                  <div className="mt-2 flex items-end justify-between">
                    <span title={sp != null ? `${customer?.name} paid this last time` : undefined} className={`font-semibold ${sp != null ? 'text-orange-600' : 'text-brand-700'}`}>{money(sp ?? p.price)}<span className="text-[11px] font-normal text-slate-400"> / {p.unit?.unitCode ?? 'unit'}</span></span>
                    <span className={`text-xs ${p.alertQuantity != null && p.qty <= p.alertQuantity ? 'font-medium text-orange-600' : 'text-slate-500'}`}>{p.qty} {p.unit?.unitCode}</span>
                  </div>
                </div>
              </button>
            );
          })}
          {!products.length && <p className="col-span-full py-10 text-center text-slate-400">No products found</p>}
        </div>
      </div>

      <div className={`card flex min-h-0 flex-col p-4 ${view === 'products' ? 'max-lg:hidden' : ''}`}>
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <button className="btn-ghost !px-3" onClick={() => setView('products')}><Icon name="back" className="h-4 w-4" /> Products</button>
          <span className="text-sm font-semibold">Cart · {cart.length} {cart.length === 1 ? 'line' : 'lines'}</span>
        </div>
        <select className="input mb-3 !py-2.5 sm:!py-2" value={customerId} onChange={(e) => { setCustomerId(e.target.value); setCart((c) => c.map((l) => ({ ...l, price: undefined }))); }}>
          <option value="">No customer</option>
          {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <div className="lg:flex-1 lg:overflow-y-auto">
          {cart.map((l) => {
            const eff = priceOf(l), isSpecial = special.has(l.product.id) && l.price === undefined;
            const changed = l.price !== undefined && l.price !== basePrice(l.product);
            return (
              <div key={l.product.id} className="border-b border-slate-100 py-2 text-sm max-lg:py-2.5">
                <div className="flex items-start gap-2">
                  <div className="flex-1 font-medium">{l.product.name}</div>
                  <div className="font-semibold lg:hidden">{money(eff * l.qty)}</div>
                  <button className="-m-1 p-1 text-slate-400 hover:text-red-500" aria-label={`Remove ${l.product.name}`} onClick={() => setCart((c) => c.filter((x) => x.product.id !== l.product.id))}><Icon name="x" className="h-5 w-5 lg:h-4 lg:w-4" /></button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 max-lg:mt-1.5">
                  <div className="flex items-center">
                    <button type="button" className="h-9 w-9 rounded-l-lg border border-slate-300 bg-white text-lg leading-none text-slate-600 active:bg-slate-100 lg:hidden" aria-label="Less" onClick={() => step(l, -1)}>−</button>
                    <input type="number" inputMode="decimal" min={0} step="any" className="input !w-16 !rounded-none !px-2 text-center max-lg:!h-9 max-lg:border-x-0 lg:!w-20 lg:!rounded-lg lg:text-left" value={l.qty} onChange={(e) => patch(l.product.id, { qty: Number(e.target.value) })} aria-label="Quantity" />
                    <button type="button" className="h-9 w-9 rounded-r-lg border border-slate-300 bg-white text-lg leading-none text-slate-600 active:bg-slate-100 lg:hidden" aria-label="More" onClick={() => step(l, 1)}>+</button>
                  </div>
                  <span className="text-xs text-slate-400">{l.product.unit?.unitCode} ×</span>
                  <input type="number" inputMode="decimal" min={0} step="any" className={`input !w-24 !px-2 max-lg:!h-9 ${isSpecial || changed ? 'border-orange-300 bg-orange-50' : ''}`} value={eff}
                    onChange={(e) => patch(l.product.id, { price: Number(e.target.value) })} title="Price per 1 unit — change it for this sale only" aria-label="Price per unit" />
                  {isSpecial && <span className="text-[11px] text-orange-600" title={`${customer?.name} paid this last time`}>last price</span>}
                  {changed && customerId && <span className="text-[11px] text-orange-600">new price (remembered after the sale)</span>}
                  <div className="ml-auto hidden w-20 text-right font-medium lg:block">{money(eff * l.qty)}</div>
                </div>
              </div>
            );
          })}
          {!cart.length && (
            <div className="py-10 text-center text-sm text-slate-400">
              Cart is empty
              <button className="btn-ghost mx-auto mt-3 flex lg:hidden" onClick={() => setView('products')}>Add products</button>
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field label="Discount"><input className="input" type="number" inputMode="decimal" value={orderDiscount} onChange={(e) => setOrderDiscount(e.target.value)} /></Field>
          <Field label="Shipping"><input className="input" type="number" inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} /></Field>
        </div>
        <div className="my-3 space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{money(totals.sub)}</span></div>
          <div className="flex justify-between text-lg font-semibold"><span>Total</span><span>{money(totals.grand)}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Payment method">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Cash</option><option value="whish">Whish</option></select>
          </Field>
          <Field label="Amount received"><input className="input" type="number" inputMode="decimal" placeholder={money(totals.grand)} value={paid} onChange={(e) => setPaid(e.target.value)} /></Field>
        </div>
        <p className="mt-1 text-xs text-slate-400">Empty = full total. A lower amount leaves the rest unpaid (orange) — add the next payments later from the invoice.</p>
        <ErrorText msg={error} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-ghost max-lg:!py-3" disabled={!cart.length || busy} onClick={() => submit('draft')}>Save draft</button>
          <button className="btn-primary max-lg:!py-3" disabled={!cart.length || busy} onClick={() => submit('completed')}>{busy ? 'Saving…' : 'Pay & complete'}</button>
        </div>
      </div>

      {/* Phones / small tablets: always-visible cart bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pt-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden print:hidden" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        {view === 'products' ? (
          <button className="flex w-full items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-left text-white active:bg-slate-800 disabled:opacity-60" disabled={!cart.length} onClick={() => setView('cart')}>
            <span className="relative">
              <Icon name="cart" className="h-6 w-6" />
              {cart.length > 0 && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-amber-400 px-1.5 text-center text-[11px] font-bold leading-5 text-slate-900">{+items.toFixed(2)}</span>}
            </span>
            <span className="flex-1">
              <span className="block text-xs text-slate-300">{cart.length ? `${cart.length} ${cart.length === 1 ? 'product' : 'products'} in cart` : 'Tap products to add them'}</span>
              <span className="block text-lg font-semibold leading-tight">{money(totals.grand)}</span>
            </span>
            <span className="text-sm font-medium text-amber-300">View cart →</span>
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <div className="text-xs text-slate-500">Total</div>
              <div className="text-lg font-semibold leading-tight">{money(totals.grand)}</div>
            </div>
            <button className="btn-primary !px-5 !py-3" disabled={!cart.length || busy} onClick={() => submit('completed')}>{busy ? 'Saving…' : 'Pay & complete'}</button>
          </div>
        )}
      </div>

      {receipt && (
        <Modal title="Sale completed" onClose={() => setReceipt(null)}>
          <div className="print-area space-y-2 bg-white text-sm">
            <div className="flex flex-col items-center text-center">
              <Logo size={64} />
              <div className="mt-1 text-lg font-bold">{settings.companyName}</div>
              {settings.address && <div className="text-xs text-slate-500">{settings.address}</div>}
              {settings.phone && <div className="text-xs text-slate-500">{settings.phone}</div>}
              <div className="mt-1">{receipt.referenceNo} · {fdate(receipt.createdAt)}</div>
              {receipt.customer && <div>{receipt.customer.name}</div>}
            </div>
            <table className="w-full"><tbody>
              {receipt.items.map((i: any) => (<tr key={i.id}><td>{i.product.name} — {i.qty} {i.product.unit?.unitCode} × {money(i.unitPrice)}</td><td className="text-right">{money(i.total)}</td></tr>))}
            </tbody></table>
            <div className="border-t pt-2">
              {receipt.orderDiscount > 0 && <div className="flex justify-between"><span>Discount</span><span>{money(receipt.orderDiscount)}</span></div>}
              {receipt.shippingCost > 0 && <div className="flex justify-between"><span>Shipping</span><span>{money(receipt.shippingCost)}</span></div>}
              <div className="flex justify-between font-semibold"><span>Total</span><span>{money(receipt.grandTotal)}</span></div>
              <div className="flex justify-between"><span>Paid{receipt.payments?.[0] ? ` (${receipt.payments[0].method})` : ''}</span><span>{money(receipt.paidAmount)}</span></div>
              {receipt.grandTotal - receipt.paidAmount > 0.001 && <div className="flex justify-between font-semibold text-orange-700"><span>Due</span><span>{money(receipt.grandTotal - receipt.paidAmount)}</span></div>}
              {receipt.payments?.[0]?.change > 0 && <div className="flex justify-between"><span>Change</span><span>{money(receipt.payments[0].change)}</span></div>}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 print:hidden sm:flex sm:justify-end">
            <button className="btn-ghost" onClick={() => setReceipt(null)}>Close</button>
            <button className="btn-primary" onClick={() => window.print()}><Icon name="printer" className="h-4 w-4" /> Print receipt</button>
          </div>
        </Modal>
      )}
    </div>
  );
}