import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, BookOpen, MessageCircle, Plus, Search, UserPlus } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatShortDateTime, formatUsd, iqdToUsd } from '../utils/format.js';
import { buildQarzReminderWhatsAppUrl } from '../utils/whatsapp.js';
import Modal from '../components/Modal.jsx';

export default function QarzPage({ store }) {
  const { lang, t } = useLang();
  const [customers, setCustomers] = useState([]);
  const [totalDebtIqd, setTotalDebtIqd] = useState(0);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [custForm, setCustForm] = useState({ name: '', phone: '', notes: '', opening_balance_iqd: '' });

  const [repayOpen, setRepayOpen] = useState(false);
  const [repayForm, setRepayForm] = useState({ amount_iqd: '', payment_method: 'cash', note: '' });

  const [debtOpen, setDebtOpen] = useState(false);
  const [debtForm, setDebtForm] = useState({ amount_iqd: '', note: '' });

  const rate = store?.exchange_rate || 1500;

  async function loadCustomers(keepSelectedId = selectedId) {
    setLoading(true);
    try {
      const res = await apiFetch('/api/customers');
      const list = res.customers || [];
      setCustomers(list);
      setTotalDebtIqd(res.total_debt_iqd || 0);
      const nextId = keepSelectedId && list.some((c) => c.id === keepSelectedId)
        ? keepSelectedId
        : list[0]?.id || null;
      setSelectedId(nextId);
      if (nextId) {
        await loadTransactions(nextId);
      } else {
        setTransactions([]);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadTransactions(custId) {
    if (!custId) return;
    const res = await apiFetch(`/api/customers/${custId}/transactions`);
    setTransactions(res.transactions || []);
  }

  useEffect(() => {
    loadCustomers(null);
  }, [store?.id]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) || null,
    [customers, selectedId]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [customers, query]);

  async function handleSelectCustomer(c) {
    setSelectedId(c.id);
    await loadTransactions(c.id);
  }

  async function handleAddCustomer(e) {
    e.preventDefault();
    const res = await apiFetch('/api/customers', {
      method: 'POST',
      body: {
        ...custForm,
        opening_balance_iqd: Number(custForm.opening_balance_iqd) || 0
      }
    });
    setCustForm({ name: '', phone: '', notes: '', opening_balance_iqd: '' });
    setAddCustOpen(false);
    await loadCustomers(res.customer.id);
  }

  async function handleRepay(e) {
    e.preventDefault();
    if (!selectedCustomer) return;
    await apiFetch(`/api/customers/${selectedCustomer.id}/repay`, {
      method: 'POST',
      body: {
        amount_iqd: Number(repayForm.amount_iqd) || 0,
        payment_method: repayForm.payment_method,
        note: repayForm.note
      }
    });
    setRepayForm({ amount_iqd: '', payment_method: 'cash', note: '' });
    setRepayOpen(false);
    await loadCustomers(selectedCustomer.id);
  }

  async function handleManualDebt(e) {
    e.preventDefault();
    if (!selectedCustomer) return;
    await apiFetch(`/api/customers/${selectedCustomer.id}/add-debt`, {
      method: 'POST',
      body: {
        amount_iqd: Number(debtForm.amount_iqd) || 0,
        note: debtForm.note
      }
    });
    setDebtForm({ amount_iqd: '', note: '' });
    setDebtOpen(false);
    await loadCustomers(selectedCustomer.id);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.qarz.title}</h1>
          <p className="page-subtitle">{t.qarz.subtitle}</p>
        </div>
        <div className="header-actions">
          <div className="badge badge-amber" style={{ paddingBlock: '0.45rem', paddingInline: '0.9rem', fontSize: '0.84rem' }}>
            {t.qarz.totalOwed}:{' '}
            <strong className="num">{formatIqd(totalDebtIqd, t.common.iqd)}</strong>{' '}
            (<span className="num">{formatUsd(iqdToUsd(totalDebtIqd, rate))}</span>)
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setAddCustOpen(true)}>
            <UserPlus size={16} />
            {t.qarz.addCustomer}
          </button>
        </div>
      </div>

      <div className="qarz-layout">
        {/* Left: Customer List */}
        <div className="card">
          <div className="card-header">
            <div className="search-box">
              <Search size={17} />
              <input
                className="input"
                placeholder={t.common.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          {loading && customers.length === 0 ? (
            <div className="empty-state">{t.common.loading}</div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">{t.common.noData}</div>
          ) : (
            <div className="stack-list">
              {filtered.map((c) => {
                const isSelected = c.id === selectedId;
                const waUrl = buildQarzReminderWhatsAppUrl({ customer: c, store, lang });
                return (
                  <div
                    key={c.id}
                    className={`customer-row-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectCustomer(c)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                      <div>
                        <div style={{ fontWeight: 800, color: 'var(--navy-deep)', fontSize: '0.95rem' }}>{c.name}</div>
                        <div className="num" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBlockStart: 2 }}>
                          {c.phone || '—'}
                        </div>
                        {c.notes && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBlockStart: 3 }}>
                            {c.notes}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: 'end' }}>
                        {c.balance_iqd > 0 ? (
                          <>
                            <div className="num" style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--amber)' }}>
                              {formatIqd(c.balance_iqd, t.common.iqd)}
                            </div>
                            <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              ≈ {formatUsd(iqdToUsd(c.balance_iqd, rate))}
                            </div>
                          </>
                        ) : (
                          <span className="badge badge-emerald">{t.qarz.settled}</span>
                        )}
                      </div>
                    </div>

                    {c.balance_iqd > 0 && (
                      <div
                        style={{ display: 'flex', gap: '0.45rem', marginBlockStart: '0.7rem', flexWrap: 'wrap' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={() => {
                            setSelectedId(c.id);
                            setRepayForm({ amount_iqd: String(c.balance_iqd), payment_method: 'cash', note: '' });
                            setRepayOpen(true);
                          }}
                        >
                          {t.qarz.collectPayment}
                        </button>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-whatsapp btn-sm"
                        >
                          <MessageCircle size={14} />
                          {t.dashboard.remindWhatsapp}
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Customer Ledger & History */}
        <div className="card">
          {!selectedCustomer ? (
            <div className="empty-state">{t.qarz.selectCustomerHint}</div>
          ) : (
            <div>
              <div className="card-header">
                <div>
                  <h2 className="card-title">
                    <BookOpen size={18} />
                    {selectedCustomer.name}
                  </h2>
                  <div className="num" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBlockStart: 3 }}>
                    {selectedCustomer.phone}
                  </div>
                </div>
                <div style={{ textAlign: 'end' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t.qarz.balance}</div>
                  <div className="num" style={{ fontWeight: 800, fontSize: '1.22rem', color: selectedCustomer.balance_iqd > 0 ? 'var(--amber)' : 'var(--emerald)' }}>
                    {formatIqd(selectedCustomer.balance_iqd, t.common.iqd)}
                  </div>
                  <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    ≈ {formatUsd(iqdToUsd(selectedCustomer.balance_iqd, rate))}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBlockEnd: '1.1rem' }}>
                <button
                  type="button"
                  className="btn btn-emerald btn-sm"
                  disabled={selectedCustomer.balance_iqd <= 0}
                  onClick={() => {
                    setRepayForm({ amount_iqd: String(selectedCustomer.balance_iqd), payment_method: 'cash', note: '' });
                    setRepayOpen(true);
                  }}
                >
                  <ArrowDownLeft size={15} />
                  {t.qarz.collectPayment}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setDebtForm({ amount_iqd: '', note: '' });
                    setDebtOpen(true);
                  }}
                >
                  <Plus size={15} />
                  {t.qarz.addManualDebt}
                </button>
                {selectedCustomer.balance_iqd > 0 && (
                  <a
                    href={buildQarzReminderWhatsAppUrl({ customer: selectedCustomer, store, lang })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-whatsapp btn-sm"
                  >
                    <MessageCircle size={15} />
                    {t.dashboard.remindWhatsapp}
                  </a>
                )}
              </div>

              <h3 style={{ fontSize: '0.92rem', margin: '0 0 0.7rem', color: 'var(--navy-deep)' }}>
                {t.qarz.historyTitle}
              </h3>

              {transactions.length === 0 ? (
                <div className="empty-state">{t.common.noData}</div>
              ) : (
                <div className="stack-list">
                  {transactions.map((tx) => {
                    const isRepay = tx.type === 'repayment';
                    return (
                      <div key={tx.id} className="list-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <span
                            className={`badge ${isRepay ? 'badge-emerald' : 'badge-amber'}`}
                            style={{ padding: '0.35rem' }}
                          >
                            {isRepay ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                          </span>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                              {isRepay ? t.qarz.repaymentEntry : t.qarz.debtEntry}{' '}
                              {tx.receipt_no ? `(${tx.receipt_no})` : ''}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {tx.note || (t.payments[tx.payment_method] || tx.payment_method)} •{' '}
                              <span className="num">{formatShortDateTime(tx.created_at)}</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ textAlign: 'end' }}>
                          <div
                            className="num"
                            style={{
                              fontWeight: 800,
                              color: isRepay ? 'var(--emerald)' : 'var(--amber)'
                            }}
                          >
                            {isRepay ? '-' : '+'}
                            {formatIqd(tx.amount_iqd, t.common.iqd)}
                          </div>
                          <span className="badge badge-stone" style={{ fontSize: '0.7rem' }}>
                            {t.payments[tx.payment_method] || tx.payment_method}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      <Modal open={addCustOpen} onClose={() => setAddCustOpen(false)} title={t.qarz.addCustomer} maxWidth={460}>
        <form onSubmit={handleAddCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-field">
            <label className="form-label">{t.qarz.customerName}</label>
            <input
              className="input"
              required
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">{t.common.phone}</label>
            <input
              className="input"
              dir="ltr"
              placeholder="+964 770 ..."
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">{t.qarz.openingBalance}</label>
            <input
              className="input"
              type="number"
              min="0"
              step="250"
              dir="ltr"
              value={custForm.opening_balance_iqd}
              onChange={(e) => setCustForm({ ...custForm, opening_balance_iqd: e.target.value })}
              placeholder="0"
            />
          </div>
          <div className="form-field">
            <label className="form-label">{t.common.notes}</label>
            <input
              className="input"
              value={custForm.notes}
              onChange={(e) => setCustForm({ ...custForm, notes: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddCustOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary">{t.common.save}</button>
          </div>
        </form>
      </Modal>

      {/* Collect Repayment Modal */}
      <Modal open={repayOpen} onClose={() => setRepayOpen(false)} title={t.qarz.collectPayment} maxWidth={460}>
        <form onSubmit={handleRepay} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">{t.qarz.repayAmount}</label>
              {selectedCustomer && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRepayForm({ ...repayForm, amount_iqd: String(selectedCustomer.balance_iqd) })}
                >
                  {t.qarz.fullBalance}
                </button>
              )}
            </div>
            <input
              className="input"
              type="number"
              min="1"
              dir="ltr"
              required
              value={repayForm.amount_iqd}
              onChange={(e) => setRepayForm({ ...repayForm, amount_iqd: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">{t.pos.paymentMethod}</label>
            <div className="payment-methods" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
              {['cash', 'fib', 'fastpay', 'zaincash'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`pay-option ${repayForm.payment_method === m ? 'active' : ''}`}
                  onClick={() => setRepayForm({ ...repayForm, payment_method: m })}
                >
                  {t.payments[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">{t.common.notes}</label>
            <input
              className="input"
              value={repayForm.note}
              onChange={(e) => setRepayForm({ ...repayForm, note: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setRepayOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-emerald">{t.qarz.collectPayment}</button>
          </div>
        </form>
      </Modal>

      {/* Manual Debt Modal */}
      <Modal open={debtOpen} onClose={() => setDebtOpen(false)} title={t.qarz.addManualDebt} maxWidth={420}>
        <form onSubmit={handleManualDebt} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-field">
            <label className="form-label">{t.admin.amountIqd}</label>
            <input
              className="input"
              type="number"
              min="1"
              dir="ltr"
              required
              value={debtForm.amount_iqd}
              onChange={(e) => setDebtForm({ ...debtForm, amount_iqd: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">{t.common.notes}</label>
            <input
              className="input"
              value={debtForm.note}
              onChange={(e) => setDebtForm({ ...debtForm, note: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setDebtOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-amber">{t.qarz.addManualDebt}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
