import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Eye,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  TrendingUp
} from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatShortDateTime, formatUsd, iqdToUsd } from '../utils/format.js';
import { buildOnboardingWhatsAppUrl } from '../utils/whatsapp.js';
import Modal from '../components/Modal.jsx';

const EMPTY_ONBOARD = {
  name_ku: '',
  name_ar: '',
  name_en: '',
  owner_name: '',
  owner_email: '',
  owner_password: '',
  phone: '',
  address: 'سلێمانی — Sulaymaniyah',
  monthly_fee_iqd: '25000',
  subscription_status: 'trial',
  initial_months: '1',
  payment_method: 'fib'
};

export default function AdminPage({ onInspectStore }) {
  const { lang, t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Onboard modal
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [onboardForm, setOnboardForm] = useState(EMPTY_ONBOARD);

  // Renew modal
  const [renewStore, setRenewStore] = useState(null);
  const [renewForm, setRenewForm] = useState({
    months: 1,
    payment_method: 'fib',
    amount_iqd: '',
    reference: '',
    note: ''
  });

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/overview');
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function handleOnboard(e) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/stores', {
        method: 'POST',
        body: {
          ...onboardForm,
          name_ar: onboardForm.name_ar || onboardForm.name_ku,
          name_en: onboardForm.name_en || onboardForm.name_ku,
          monthly_fee_iqd: Number(onboardForm.monthly_fee_iqd) || 25000,
          initial_months: Number(onboardForm.initial_months) || 1
        }
      });
      setOnboardForm(EMPTY_ONBOARD);
      setOnboardOpen(false);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  function openRenewModal(store) {
    setRenewStore(store);
    setRenewForm({
      months: 1,
      payment_method: 'fib',
      amount_iqd: String(store.monthly_fee_iqd || 25000),
      reference: '',
      note: ''
    });
  }

  function changeRenewMonths(months) {
    const fee = renewStore?.monthly_fee_iqd || 25000;
    setRenewForm((prev) => ({
      ...prev,
      months,
      amount_iqd: String(fee * months)
    }));
  }

  async function handleRenew(e) {
    e.preventDefault();
    if (!renewStore) return;
    await apiFetch(`/api/admin/stores/${renewStore.id}/renew`, {
      method: 'POST',
      body: {
        ...renewForm,
        months: Number(renewForm.months),
        amount_iqd: Number(renewForm.amount_iqd) || 0
      }
    });
    setRenewStore(null);
    await loadOverview();
  }

  async function handleToggleStatus(store) {
    const nextStatus = store.subscription_status === 'suspended' ? 'active' : 'suspended';
    await apiFetch(`/api/admin/stores/${store.id}/status`, {
      method: 'PATCH',
      body: { status: nextStatus }
    });
    await loadOverview();
  }

  if (loading && !data) {
    return <div className="empty-state">{t.common.loading}</div>;
  }

  const metrics = data?.metrics || {};
  const stores = data?.stores || [];
  const payments = data?.payments || [];
  const refRate = metrics.reference_rate || 1500;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.admin.title}</h1>
          <p className="page-subtitle">{t.admin.subtitle}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={loadOverview}>
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError('');
              setOnboardOpen(true);
            }}
          >
            <Plus size={16} />
            {t.admin.onboardBtn}
          </button>
        </div>
      </div>

      {/* SaaS KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card emerald">
          <div className="kpi-top">
            <span className="kpi-label">{t.admin.mrrIqd}</span>
            <span className="kpi-icon"><TrendingUp size={18} /></span>
          </div>
          <div className="kpi-value num" style={{ color: 'var(--emerald)' }}>
            {formatIqd(metrics.mrr_iqd, t.common.iqd)}
          </div>
          <div className="kpi-sub">
            <strong className="num">{formatUsd(metrics.mrr_usd)} / mo</strong>
            <span>USD ≈ {refRate}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{t.admin.activeStores}</span>
            <span className="kpi-icon"><CheckCircle2 size={18} /></span>
          </div>
          <div className="kpi-value num">{metrics.active_stores || 0}</div>
          <div className="kpi-sub">
            <span>{t.common.all}: {metrics.total_stores || 0}</span>
          </div>
        </div>

        <div className="kpi-card amber">
          <div className="kpi-top">
            <span className="kpi-label">{t.admin.trialStores}</span>
            <span className="kpi-icon"><Building2 size={18} /></span>
          </div>
          <div className="kpi-value num">{metrics.trial_stores || 0}</div>
          <div className="kpi-sub">
            <span>{t.settings.statusLabels.suspended}: {metrics.suspended_stores || 0}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{t.admin.totalCollected}</span>
            <span className="kpi-icon"><Banknote size={18} /></span>
          </div>
          <div className="kpi-value num">{formatIqd(metrics.total_collected_iqd, t.common.iqd)}</div>
          <div className="kpi-sub">
            <span className="num">{formatUsd(iqdToUsd(metrics.total_collected_iqd, refRate))}</span>
            <span>FIB / FastPay / ZainCash</span>
          </div>
        </div>
      </div>

      {/* Stores Table */}
      <div className="card" style={{ marginBlockEnd: '1.25rem' }}>
        <div className="card-header">
          <h2 className="card-title">{t.admin.storesTable}</h2>
          <span className="badge badge-navy num">{stores.length}</span>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.auth.storeName}</th>
                <th>{t.auth.ownerName}</th>
                <th>{t.settings.status}</th>
                <th>{t.settings.monthlyFee}</th>
                <th>{t.settings.expiresAt}</th>
                <th>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => {
                const statusBadge =
                  s.subscription_status === 'active'
                    ? 'badge-emerald'
                    : s.subscription_status === 'trial'
                    ? 'badge-amber'
                    : 'badge-crimson';

                const waUrl = buildOnboardingWhatsAppUrl({
                  store: s,
                  ownerEmail: s.owner_email || '',
                  websiteUrl: window.location.origin,
                  lang
                });

                return (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 700, color: 'var(--navy-deep)' }}>
                        {lang === 'ku' ? s.name_ku : lang === 'ar' ? s.name_ar : s.name_en}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {s.product_count} items • {s.sales_count} sales
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.owner_name || '—'}</div>
                      <div className="num" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.owner_email}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${statusBadge}`}>
                        {t.settings.statusLabels[s.subscription_status] || s.subscription_status}
                      </span>
                    </td>
                    <td>
                      <div className="num" style={{ fontWeight: 700 }}>
                        {formatIqd(s.monthly_fee_iqd, t.common.iqd)}
                      </div>
                      <div className="num" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {formatUsd(iqdToUsd(s.monthly_fee_iqd, refRate))}
                      </div>
                    </td>
                    <td className="num">{s.subscription_expires_at || s.trial_ends_at || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onInspectStore(s)}
                        >
                          <Eye size={14} />
                          {t.admin.inspectBtn}
                        </button>
                        <button
                          type="button"
                          className="btn btn-emerald btn-sm"
                          onClick={() => openRenewModal(s)}
                        >
                          {t.admin.renewBtn}
                        </button>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-whatsapp btn-sm"
                          title={t.admin.sendLoginWa}
                        >
                          <MessageCircle size={14} />
                          {t.common.whatsapp}
                        </a>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            s.subscription_status === 'suspended' ? 'btn-secondary' : 'btn-crimson'
                          }`}
                          onClick={() => handleToggleStatus(s)}
                        >
                          {s.subscription_status === 'suspended' ? (
                            <>
                              <PlayCircle size={14} />
                              {t.admin.activateBtn}
                            </>
                          ) : (
                            <>
                              <PauseCircle size={14} />
                              {t.admin.suspendBtn}
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Subscription Renewals */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">{t.admin.recentPayments}</h2>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state">{t.common.noData}</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.auth.storeName}</th>
                  <th>{t.admin.duration}</th>
                  <th>{t.salesExpenses.method}</th>
                  <th>{t.admin.reference}</th>
                  <th>{t.admin.amountIqd}</th>
                  <th>{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700 }}>
                      {lang === 'ku' ? p.store_name_ku : lang === 'ar' ? p.store_name_ar : p.store_name_en}
                    </td>
                    <td className="num">{p.months} {t.admin.months}</td>
                    <td>
                      <span className="badge badge-navy">{String(p.payment_method).toUpperCase()}</span>
                    </td>
                    <td className="num">{p.reference}</td>
                    <td style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                      <span className="num">{formatIqd(p.amount_iqd, t.common.iqd)}</span>
                    </td>
                    <td className="num" style={{ color: 'var(--text-muted)' }}>
                      {formatShortDateTime(p.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Onboard New Store Modal */}
      <Modal open={onboardOpen} onClose={() => setOnboardOpen(false)} title={t.admin.onboardBtn} maxWidth={560}>
        {error && <div className="alert-banner alert-error">{error}</div>}
        <form onSubmit={handleOnboard} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">{t.settings.nameKu}</label>
              <input
                className="input"
                required
                value={onboardForm.name_ku}
                onChange={(e) => setOnboardForm({ ...onboardForm, name_ku: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.settings.nameEn}</label>
              <input
                className="input"
                dir="ltr"
                value={onboardForm.name_en}
                onChange={(e) => setOnboardForm({ ...onboardForm, name_en: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.settings.nameAr}</label>
              <input
                className="input"
                value={onboardForm.name_ar}
                onChange={(e) => setOnboardForm({ ...onboardForm, name_ar: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.auth.ownerName}</label>
              <input
                className="input"
                required
                value={onboardForm.owner_name}
                onChange={(e) => setOnboardForm({ ...onboardForm, owner_name: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.admin.ownerEmail}</label>
              <input
                className="input"
                type="email"
                dir="ltr"
                required
                value={onboardForm.owner_email}
                onChange={(e) => setOnboardForm({ ...onboardForm, owner_email: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.admin.ownerPassword}</label>
              <input
                className="input"
                type="text"
                dir="ltr"
                minLength={6}
                required
                value={onboardForm.owner_password}
                onChange={(e) => setOnboardForm({ ...onboardForm, owner_password: e.target.value })}
                placeholder="demo123"
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.common.phone}</label>
              <input
                className="input"
                dir="ltr"
                placeholder="+964 770 ..."
                value={onboardForm.phone}
                onChange={(e) => setOnboardForm({ ...onboardForm, phone: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.settings.monthlyFee} (IQD)</label>
              <input
                className="input"
                type="number"
                dir="ltr"
                value={onboardForm.monthly_fee_iqd}
                onChange={(e) => setOnboardForm({ ...onboardForm, monthly_fee_iqd: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.admin.initialStatus}</label>
              <select
                className="select"
                value={onboardForm.subscription_status}
                onChange={(e) => setOnboardForm({ ...onboardForm, subscription_status: e.target.value })}
              >
                <option value="trial">{t.settings.statusLabels.trial}</option>
                <option value="active">{t.settings.statusLabels.active}</option>
              </select>
            </div>
            {onboardForm.subscription_status === 'active' && (
              <div className="form-field">
                <label className="form-label">{t.admin.duration}</label>
                <select
                  className="select"
                  value={onboardForm.initial_months}
                  onChange={(e) => setOnboardForm({ ...onboardForm, initial_months: e.target.value })}
                >
                  {[1, 3, 6, 12].map((m) => (
                    <option key={m} value={m}>{m} {t.admin.months}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginBlockStart: '0.4rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOnboardOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary">{t.common.save}</button>
          </div>
        </form>
      </Modal>

      {/* Renew Subscription Modal */}
      <Modal
        open={Boolean(renewStore)}
        onClose={() => setRenewStore(null)}
        title={`${t.admin.renewTitle} — ${renewStore?.name_en || ''}`}
        maxWidth={460}
      >
        <form onSubmit={handleRenew} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-field">
            <label className="form-label">{t.admin.duration}</label>
            <div className="payment-methods" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {[1, 3, 6, 12].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`pay-option ${Number(renewForm.months) === m ? 'active' : ''}`}
                  onClick={() => changeRenewMonths(m)}
                >
                  {m} {t.admin.months}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">{t.pos.paymentMethod}</label>
            <div className="payment-methods" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {['fib', 'fastpay', 'zaincash'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`pay-option ${renewForm.payment_method === m ? 'active' : ''}`}
                  onClick={() => setRenewForm({ ...renewForm, payment_method: m })}
                >
                  {t.payments[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">{t.admin.amountIqd}</label>
              <input
                className="input"
                type="number"
                dir="ltr"
                required
                value={renewForm.amount_iqd}
                onChange={(e) => setRenewForm({ ...renewForm, amount_iqd: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.admin.reference}</label>
              <input
                className="input"
                dir="ltr"
                placeholder="FIB-123456"
                value={renewForm.reference}
                onChange={(e) => setRenewForm({ ...renewForm, reference: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setRenewStore(null)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-emerald">{t.admin.renewBtn}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
