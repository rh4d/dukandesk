import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, PackagePlus, Plus, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatUsd, productToIqd } from '../utils/format.js';
import Modal from '../components/Modal.jsx';
import BarcodeScannerModal from '../components/BarcodeScannerModal.jsx';

const EMPTY_FORM = {
  name: '',
  sku: '',
  category: 'General',
  currency: 'IQD',
  cost_price: '',
  selling_price: '',
  stock_qty: '10',
  low_stock_threshold: '5'
};

export default function InventoryPage({ store }) {
  const { t } = useLang();
  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const rate = store?.exchange_rate || 1500;

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/products');
      setProducts(res.products || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, [store?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, query]);

  function openAddModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setModalOpen(true);
  }

  function openEditModal(p) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      currency: p.currency,
      cost_price: String(p.cost_price),
      selling_price: String(p.selling_price),
      stock_qty: String(p.stock_qty),
      low_stock_threshold: String(p.low_stock_threshold)
    });
    setError('');
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        cost_price: Number(form.cost_price) || 0,
        selling_price: Number(form.selling_price) || 0,
        stock_qty: Math.max(0, Math.floor(Number(form.stock_qty) || 0)),
        low_stock_threshold: Math.max(0, Math.floor(Number(form.low_stock_threshold) || 5))
      };

      if (editingId) {
        await apiFetch(`/api/products/${editingId}`, { method: 'PATCH', body: payload });
      } else {
        await apiFetch('/api/products', { method: 'POST', body: payload });
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRestock(productId, qty = 10) {
    await apiFetch(`/api/products/${productId}/restock`, {
      method: 'POST',
      body: { qty }
    });
    await loadProducts();
  }

  async function handleDelete(productId) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await apiFetch(`/api/products/${productId}`, { method: 'DELETE' });
    await loadProducts();
  }

  const previewCost = Number(form.cost_price) || 0;
  const previewSell = Number(form.selling_price) || 0;
  const previewProfit = previewSell - previewCost;
  const previewMargin = previewSell > 0 ? Math.round((previewProfit / previewSell) * 100) : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.inventory.title}</h1>
          <p className="page-subtitle">{t.inventory.subtitle}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <Plus size={17} />
            {t.inventory.addProduct}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="search-box" style={{ maxInlineSize: 380 }}>
            <Search size={17} />
            <input
              className="input"
              placeholder={t.common.search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <span className="badge badge-navy num">{filtered.length}</span>
        </div>

        {loading && products.length === 0 ? (
          <div className="empty-state">{t.common.loading}</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">{t.common.noData}</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.inventory.productName}</th>
                  <th>{t.inventory.currency}</th>
                  <th>{t.inventory.costPrice}</th>
                  <th>{t.inventory.sellingPrice}</th>
                  <th>{t.inventory.unitProfit}</th>
                  <th>{t.inventory.stockQty}</th>
                  <th>{t.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const costIqd = productToIqd(p.cost_price, p.currency, rate);
                  const sellIqd = productToIqd(p.selling_price, p.currency, rate);
                  const unitProfitIqd = sellIqd - costIqd;
                  const marginPct = sellIqd > 0 ? Math.round((unitProfitIqd / sellIqd) * 100) : 0;
                  const isLow = p.stock_qty <= p.low_stock_threshold;

                  return (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--navy-deep)' }}>{p.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          <span className="num">{p.sku}</span> • {p.category}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${p.currency === 'USD' ? 'badge-emerald' : 'badge-stone'}`}>
                          {p.currency}
                        </span>
                      </td>
                      <td className="num">
                        {p.currency === 'USD'
                          ? formatUsd(p.cost_price)
                          : formatIqd(p.cost_price, t.common.iqd)}
                      </td>
                      <td>
                        <div className="num" style={{ fontWeight: 700 }}>
                          {p.currency === 'USD'
                            ? formatUsd(p.selling_price)
                            : formatIqd(p.selling_price, t.common.iqd)}
                        </div>
                        {p.currency === 'USD' && (
                          <div className="num" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            ≈ {formatIqd(sellIqd, t.common.iqd)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div
                          className="num"
                          style={{
                            fontWeight: 700,
                            color: unitProfitIqd >= 0 ? 'var(--emerald)' : 'var(--crimson)'
                          }}
                        >
                          {formatIqd(unitProfitIqd, t.common.iqd)}
                        </div>
                        <div className="num" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {marginPct}% {t.inventory.margin}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${isLow ? 'badge-crimson' : 'badge-emerald'} num`}>
                          {p.stock_qty}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-emerald btn-sm"
                            onClick={() => handleRestock(p.id, 10)}
                            title="+10"
                          >
                            <PackagePlus size={14} />
                            {t.inventory.restock}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditModal(p)}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--crimson)' }}
                            onClick={() => handleDelete(p.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? t.inventory.editProduct : t.inventory.addProduct}
      >
        {error && <div className="alert-banner alert-error">{error}</div>}
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label">{t.inventory.productName}</label>
              <input
                className="input"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.sku}</label>
              <div className="input-action-group">
                <input
                  className="input"
                  dir="ltr"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  placeholder="SKU-101 / 6291041..."
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm scan-inline-btn"
                  onClick={() => setScannerOpen(true)}
                  title={t.scanner.scanBarcode}
                >
                  <ScanBarcode size={16} />
                  <span>{t.scanner.scanShort}</span>
                </button>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.category}</label>
              <input
                className="input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.currency}</label>
              <select
                className="select"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              >
                <option value="IQD">IQD (د.ع)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.stockQty}</label>
              <input
                className="input"
                type="number"
                min="0"
                dir="ltr"
                value={form.stock_qty}
                onChange={(e) => setForm({ ...form, stock_qty: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.costPrice} ({form.currency})</label>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                dir="ltr"
                required
                value={form.cost_price}
                onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.sellingPrice} ({form.currency})</label>
              <input
                className="input"
                type="number"
                step="any"
                min="0"
                dir="ltr"
                required
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
              />
            </div>

            <div className="form-field">
              <label className="form-label">{t.inventory.lowThreshold}</label>
              <input
                className="input"
                type="number"
                min="0"
                dir="ltr"
                value={form.low_stock_threshold}
                onChange={(e) => setForm({ ...form, low_stock_threshold: e.target.value })}
              />
            </div>

            <div className="form-field" style={{ justifyContent: 'flex-end' }}>
              <div
                style={{
                  background: 'var(--emerald-soft)',
                  border: '1px solid var(--emerald-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.5rem 0.75rem',
                  fontSize: '0.82rem'
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>{t.inventory.unitProfit}: </span>
                <strong className="num" style={{ color: 'var(--emerald)' }}>
                  {form.currency === 'USD'
                    ? formatUsd(previewProfit)
                    : formatIqd(previewProfit, t.common.iqd)}{' '}
                  ({previewMargin}%)
                </strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginBlockStart: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? t.common.loading : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setForm((prev) => ({ ...prev, sku: code }))}
        title={t.scanner.skuTitle}
      />
    </div>
  );
}
