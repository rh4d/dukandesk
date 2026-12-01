import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Minus, Plus, ScanBarcode, Search, ShoppingBag, Trash2, UserPlus } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatUsd, iqdToUsd, productToIqd } from '../utils/format.js';
import { playErrorBeep, playScanBeep } from '../utils/audio.js';
import ReceiptModal from '../components/ReceiptModal.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';
import Modal from '../components/Modal.jsx';

export default function PosPage({ store }) {
  const { t } = useLang();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [cart, setCart] = useState([]);
  const [discountIqd, setDiscountIqd] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [paidUpfrontIqd, setPaidUpfrontIqd] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [completedSale, setCompletedSale] = useState(null);
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const rate = store?.exchange_rate || 1500;

  function showToast(type, message) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  async function loadPosData() {
    const [pRes, cRes] = await Promise.all([apiFetch('/api/products'), apiFetch('/api/customers')]);
    setProducts(pRes.products || []);
    setCustomers(cRes.customers || []);
  }

  useEffect(() => {
    loadPosData();
  }, [store?.id]);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, query, category]);

  function addToCart(product) {
    setError('');
    if (product.stock_qty <= 0) return false;
    let added = false;
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock_qty) return prev;
        added = true;
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      added = true;
      return [...prev, { product, qty: 1 }];
    });
    return added;
  }

  function handleBarcodeMatch(rawCode, { fromCamera = false } = {}) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    const lower = code.toLowerCase();

    // 1. Exact SKU / Barcode match first
    let match = products.find((p) => String(p.sku || '').trim().toLowerCase() === lower);

    // 2. Fallback: if typed in search box and only one product matches
    if (!match && !fromCamera) {
      const matches = products.filter(
        (p) =>
          p.name.toLowerCase().includes(lower) ||
          String(p.sku || '').toLowerCase().includes(lower)
      );
      if (matches.length === 1) {
        match = matches[0];
      }
    }

    if (!match) {
      playErrorBeep();
      showToast('error', `${t.scanner.productNotFound}: ${code}`);
      return;
    }

    if (match.stock_qty <= 0) {
      playErrorBeep();
      showToast('error', `${match.name} — ${t.pos.outOfStock}`);
      return;
    }

    const existingInCart = cart.find((item) => item.product.id === match.id);
    if (existingInCart && existingInCart.qty >= match.stock_qty) {
      playErrorBeep();
      showToast('error', `${match.name} — ${t.pos.outOfStock}`);
      return;
    }

    addToCart(match);
    if (!fromCamera) {
      playScanBeep();
    }
    setQuery('');
    showToast('success', `${t.scanner.addedToCart}: ${match.name}`);
  }

  function handleSearchKeyDown(e) {
    if (e.key === 'Enter' && query.trim()) {
      e.preventDefault();
      handleBarcodeMatch(query, { fromCamera: false });
    }
  }

  function updateQty(productId, delta) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const next = item.qty + delta;
          if (next <= 0) return null;
          if (next > item.product.stock_qty) return item;
          return { ...item, qty: next };
        })
        .filter(Boolean)
    );
  }

  function removeItem(productId) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  const subtotalIqd = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + productToIqd(item.product.selling_price, item.product.currency, rate) * item.qty,
        0
      ),
    [cart, rate]
  );

  const effectiveDiscount = Math.min(subtotalIqd, Math.max(0, Math.round(Number(discountIqd) || 0)));
  const totalIqd = Math.max(0, subtotalIqd - effectiveDiscount);
  const paidUpfront =
    paymentMethod === 'qarz'
      ? Math.min(totalIqd, Math.max(0, Math.round(Number(paidUpfrontIqd) || 0)))
      : totalIqd;
  const addedToQarz = paymentMethod === 'qarz' ? Math.max(0, totalIqd - paidUpfront) : 0;

  async function handleCheckout() {
    setError('');
    if (cart.length === 0) return;
    if (paymentMethod === 'qarz' && !selectedCustomerId) {
      setError(t.pos.customerRequiredForQarz);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch('/api/sales', {
        method: 'POST',
        body: {
          items: cart.map((c) => ({ product_id: c.product.id, qty: c.qty })),
          discount_iqd: effectiveDiscount,
          payment_method: paymentMethod,
          customer_id: selectedCustomerId ? Number(selectedCustomerId) : null,
          paid_iqd: paymentMethod === 'qarz' ? paidUpfront : totalIqd
        }
      });

      setCompletedSale(res.sale);
      setCart([]);
      setDiscountIqd('');
      setPaidUpfrontIqd('');
      await loadPosData();
    } catch (err) {
      setError(err.code === 'CUSTOMER_REQUIRED_FOR_QARZ' ? t.pos.customerRequiredForQarz : err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickAddCustomer(e) {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const res = await apiFetch('/api/customers', {
      method: 'POST',
      body: { name: newCustName.trim(), phone: newCustPhone.trim() }
    });
    setCustomers((prev) => [res.customer, ...prev]);
    setSelectedCustomerId(String(res.customer.id));
    setNewCustName('');
    setNewCustPhone('');
    setQuickCustOpen(false);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.pos.title}</h1>
          <p className="page-subtitle">{t.pos.subtitle}</p>
        </div>
        <div className="badge badge-navy" style={{ paddingBlock: '0.45rem', paddingInline: '0.85rem', fontSize: '0.82rem' }}>
          {t.common.exchangeRateLabel}: <strong className="num">{formatIqd(rate * 100, t.common.iqd)}</strong>
        </div>
      </div>

      <div className="pos-layout">
        {/* Left: Product Catalog */}
        <div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginBlockEnd: '0.85rem' }}>
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={t.pos.searchPlaceholder}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary scan-trigger-btn"
              onClick={() => setScannerOpen(true)}
            >
              <ScanBarcode size={18} />
              <span>{t.scanner.scanBarcode}</span>
            </button>
          </div>

          <div className="pill-tabs">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`pill-tab ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat === 'all' ? t.common.all : cat}
              </button>
            ))}
          </div>

          <div className="pos-products-grid">
            {filteredProducts.map((p) => {
              const priceIqd = productToIqd(p.selling_price, p.currency, rate);
              const priceUsd = p.currency === 'USD' ? p.selling_price : iqdToUsd(priceIqd, rate);
              const isOut = p.stock_qty <= 0;
              const isLow = !isOut && p.stock_qty <= p.low_stock_threshold;

              return (
                <button
                  key={p.id}
                  type="button"
                  className="pos-tile"
                  disabled={isOut}
                  onClick={() => addToCart(p)}
                >
                  <div className="pos-tile-top">
                    <span className="pos-tile-sku num">{p.sku}</span>
                    <span
                      className={`badge ${
                        isOut ? 'badge-crimson' : isLow ? 'badge-amber' : 'badge-emerald'
                      }`}
                    >
                      {isOut ? t.pos.outOfStock : `${p.stock_qty} ${t.pos.inStock}`}
                    </span>
                  </div>

                  <div className="pos-tile-name">{p.name}</div>

                  <div>
                    <div className="pos-tile-price num">{formatIqd(priceIqd, t.common.iqd)}</div>
                    <div className="pos-tile-usd num">
                      {formatUsd(priceUsd)} {p.currency === 'USD' ? '(USD)' : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Touch Cart & Checkout */}
        <aside className="pos-cart">
          <div className="card-header" style={{ marginBlockEnd: 0 }}>
            <h2 className="card-title">
              <ShoppingBag size={18} />
              {t.pos.cartTitle}
            </h2>
            <span className="badge badge-navy num">{cart.reduce((a, b) => a + b.qty, 0)}</span>
          </div>

          {error && <div className="alert-banner alert-error" style={{ marginBlockEnd: 0 }}>{error}</div>}

          {cart.length === 0 ? (
            <div className="empty-state" style={{ paddingBlock: '1.5rem' }}>{t.pos.emptyCart}</div>
          ) : (
            <div className="cart-items">
              {cart.map(({ product, qty }) => {
                const unitIqd = productToIqd(product.selling_price, product.currency, rate);
                return (
                  <div key={product.id} className="cart-item">
                    <div style={{ minInlineSize: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{product.name}</div>
                      <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {formatIqd(unitIqd * qty, t.common.iqd)}
                      </div>
                    </div>
                    <div className="qty-stepper">
                      <button type="button" className="qty-btn" onClick={() => updateQty(product.id, -1)}>
                        <Minus size={14} />
                      </button>
                      <span className="num" style={{ minInlineSize: 22, textAlign: 'center', fontWeight: 700 }}>
                        {qty}
                      </span>
                      <button type="button" className="qty-btn" onClick={() => updateQty(product.id, 1)}>
                        <Plus size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ paddingInline: '0.4rem', color: 'var(--crimson)' }}
                      onClick={() => removeItem(product.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Customer Selector */}
          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">{t.pos.selectCustomer}</label>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ paddingBlock: 2 }}
                onClick={() => setQuickCustOpen(true)}
              >
                <UserPlus size={14} />
                {t.pos.quickAddCustomer}
              </button>
            </div>
            <select
              className="select"
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
            >
              <option value="">{t.pos.walkIn}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.balance_iqd > 0 ? `(${formatIqd(c.balance_iqd, t.common.iqd)})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Discount */}
          <div className="form-field">
            <label className="form-label">{t.pos.discount}</label>
            <input
              className="input"
              type="number"
              min="0"
              step="250"
              dir="ltr"
              value={discountIqd}
              onChange={(e) => setDiscountIqd(e.target.value)}
              placeholder="0"
            />
          </div>

          {/* Payment Method */}
          <div className="form-field">
            <label className="form-label">{t.pos.paymentMethod}</label>
            <div className="payment-methods">
              {['cash', 'fib', 'fastpay', 'zaincash', 'qarz'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`pay-option ${m === 'qarz' ? 'qarz' : ''} ${paymentMethod === m ? 'active' : ''}`}
                  onClick={() => setPaymentMethod(m)}
                >
                  {t.payments[m]}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === 'qarz' && (
            <div className="form-field">
              <label className="form-label">{t.pos.paidNow}</label>
              <input
                className="input"
                type="number"
                min="0"
                step="250"
                dir="ltr"
                value={paidUpfrontIqd}
                onChange={(e) => setPaidUpfrontIqd(e.target.value)}
                placeholder="0"
              />
            </div>
          )}

          {/* Totals */}
          <div className="cart-summary">
            <div className="summary-row">
              <span>{t.pos.subtotal}</span>
              <span className="num">{formatIqd(subtotalIqd, t.common.iqd)}</span>
            </div>
            {effectiveDiscount > 0 && (
              <div className="summary-row" style={{ color: 'var(--crimson)' }}>
                <span>{t.pos.discount}</span>
                <span className="num">-{formatIqd(effectiveDiscount, t.common.iqd)}</span>
              </div>
            )}
            <div className="summary-row summary-total">
              <span>{t.pos.total}</span>
              <span style={{ textAlign: 'end' }}>
                <div className="num">{formatIqd(totalIqd, t.common.iqd)}</div>
                <div className="num" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                  ≈ {formatUsd(iqdToUsd(totalIqd, rate))}
                </div>
              </span>
            </div>
            {paymentMethod === 'qarz' && (
              <div className="summary-row" style={{ color: 'var(--amber)', fontWeight: 700 }}>
                <span>{t.pos.addedToQarz}</span>
                <span className="num">{formatIqd(addedToQarz, t.common.iqd)}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-lg ${paymentMethod === 'qarz' ? 'btn-amber' : 'btn-primary'}`}
            disabled={cart.length === 0 || submitting}
            onClick={handleCheckout}
          >
            {submitting ? t.common.loading : t.pos.completeSale}
          </button>
        </aside>
      </div>

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => handleBarcodeMatch(code, { fromCamera: true })}
        title={t.scanner.posTitle}
      />

      {/* Floating Scan Toast */}
      {toast && (
        <div className={`toast-banner toast-${toast.type}`} role="status" aria-live="polite">
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Receipt Modal */}
      <ReceiptModal
        open={Boolean(completedSale)}
        sale={completedSale}
        store={store}
        onClose={() => setCompletedSale(null)}
      />

      {/* Quick Add Customer Modal */}
      <Modal open={quickCustOpen} onClose={() => setQuickCustOpen(false)} title={t.qarz.addCustomer} maxWidth={420}>
        <form onSubmit={handleQuickAddCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-field">
            <label className="form-label">{t.qarz.customerName}</label>
            <input className="input" required value={newCustName} onChange={(e) => setNewCustName(e.target.value)} />
          </div>
          <div className="form-field">
            <label className="form-label">{t.common.phone}</label>
            <input
              className="input"
              dir="ltr"
              placeholder="+964 770 ..."
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setQuickCustOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary">{t.common.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
