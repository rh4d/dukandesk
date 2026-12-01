import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Power, Save, ShieldCheck, Store, UserPlus, Users } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd } from '../utils/format.js';
import Modal from '../components/Modal.jsx';

export default function SettingsPage({ store, onStoreUpdated }) {
  const { t } = useLang();
  const [form, setForm] = useState({
    name_ku: '',
    name_ar: '',
    name_en: '',
    phone: '',
    address: '',
    exchange_rate: '1500'
  });
  const [payments, setPayments] = useState([]);
  const [staff, setStaff] = useState([]);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  async function loadStaff() {
    try {
      const res = await apiFetch('/api/staff');
      setStaff(res.staff || []);
    } catch {
      // Ignore if unauthorized
    }
  }

  useEffect(() => {
    async function loadStore() {
      const [res] = await Promise.all([apiFetch('/api/store'), loadStaff()]);
      const s = res.store;
      if (s) {
        setForm({
          name_ku: s.name_ku || '',
          name_ar: s.name_ar || '',
          name_en: s.name_en || '',
          phone: s.phone || '',
          address: s.address || '',
          exchange_rate: String(s.exchange_rate || 1500)
        });
      }
      setPayments(res.payments || []);
    }
    loadStore();
  }, [store?.id]);

  async function handleCreateCashier(e) {
    e.preventDefault();
    setStaffError('');
    setStaffSaving(true);
    try {
      await apiFetch('/api/staff', {
        method: 'POST',
        body: staffForm
      });
      setStaffForm({ name: '', email: '', password: '', phone: '' });
      setStaffModalOpen(false);
      setSavedMsg(t.staff.createdSuccess);
      await loadStaff();
    } catch (err) {
      setStaffError(err.code === 'EMAIL_EXISTS' ? t.auth.emailExists : err.message);
    } finally {
      setStaffSaving(false);
    }
  }

  async function handleToggleStaff(memberId) {
    setTogglingId(memberId);
    setError('');
    try {
      await apiFetch(`/api/staff/${memberId}/toggle`, { method: 'PATCH' });
      await loadStaff();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingId(null);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    setSaving(true);
    try {
      const res = await apiFetch('/api/store', {
        method: 'PATCH',
        body: {
          ...form,
          exchange_rate: Number(form.exchange_rate) || 1500
        }
      });
      onStoreUpdated?.(res.store);
      setSavedMsg(t.common.savedSuccess);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const rateNum = Number(form.exchange_rate) || 1500;
  const statusKey = store?.subscription_status || 'trial';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.settings.title}</h1>
          <p className="page-subtitle">{t.settings.subtitle}</p>
        </div>
      </div>

      {error && <div className="alert-banner alert-error">{error}</div>}
      {savedMsg && (
        <div className="alert-banner alert-success" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={17} />
          {savedMsg}
        </div>
      )}

      <div className="two-col-grid">
        {/* Store Profile & Exchange Rate Form */}
        <form onSubmit={handleSubmit} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h2 className="card-title">
            <Store size={18} />
            {t.settings.storeInfo}
          </h2>

          <div className="form-field">
            <label className="form-label">{t.settings.nameKu}</label>
            <input
              className="input"
              required
              value={form.name_ku}
              onChange={(e) => setForm({ ...form, name_ku: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">{t.settings.nameAr}</label>
            <input
              className="input"
              required
              value={form.name_ar}
              onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">{t.settings.nameEn}</label>
            <input
              className="input"
              dir="ltr"
              required
              value={form.name_en}
              onChange={(e) => setForm({ ...form, name_en: e.target.value })}
            />
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">{t.common.phone}</label>
              <input
                className="input"
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.auth.address}</label>
              <input
                className="input"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </div>

          <div
            style={{
              background: 'var(--stone-bg)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem'
            }}
          >
            <h3 className="card-title" style={{ marginBlockEnd: '0.75rem', fontSize: '0.94rem' }}>
              <Coins size={17} color="var(--amber)" />
              {t.settings.exchangeSection}
            </h3>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">{t.settings.ratePerOne}</label>
                <input
                  className="input"
                  type="number"
                  step="1"
                  min="100"
                  dir="ltr"
                  required
                  value={form.exchange_rate}
                  onChange={(e) => setForm({ ...form, exchange_rate: e.target.value })}
                />
              </div>
              <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                <div className="badge badge-amber" style={{ paddingBlock: '0.62rem', paddingInline: '0.85rem', fontSize: '0.85rem' }}>
                  $100 = <strong className="num">{formatIqd(rateNum * 100, t.common.iqd)}</strong>
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? t.common.loading : t.common.save}
            </button>
          </div>
        </form>

        {/* Subscription Status Card */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h2 className="card-title">
            <ShieldCheck size={18} color="var(--emerald)" />
            {t.settings.subscriptionCard}
          </h2>

          <div className="stack-list">
            <div className="list-row">
              <span>{t.settings.status}</span>
              <span
                className={`badge ${
                  statusKey === 'active'
                    ? 'badge-emerald'
                    : statusKey === 'trial'
                    ? 'badge-amber'
                    : 'badge-crimson'
                }`}
              >
                {t.settings.statusLabels[statusKey] || statusKey}
              </span>
            </div>
            <div className="list-row">
              <span>{t.settings.plan}</span>
              <strong>{store?.subscription_plan || 'Pro Store'}</strong>
            </div>
            <div className="list-row">
              <span>{t.settings.monthlyFee}</span>
              <strong className="num">{formatIqd(store?.monthly_fee_iqd || 25000, t.common.iqd)}</strong>
            </div>
            <div className="list-row">
              <span>{t.settings.expiresAt}</span>
              <strong className="num">{store?.subscription_expires_at || store?.trial_ends_at || '—'}</strong>
            </div>
          </div>

          {payments.length > 0 && (
            <div>
              <h3 style={{ fontSize: '0.9rem', margin: '0.5rem 0 0.6rem', color: 'var(--navy-deep)' }}>
                {t.admin.recentPayments}
              </h3>
              <div className="stack-list">
                {payments.map((p) => (
                  <div key={p.id} className="list-row">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                        {p.months} {t.admin.months} • {String(p.payment_method).toUpperCase()}
                      </div>
                      <div className="num" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {p.reference} • {String(p.created_at).slice(0, 10)}
                      </div>
                    </div>
                    <strong className="num" style={{ color: 'var(--emerald)' }}>
                      {formatIqd(p.amount_iqd, t.common.iqd)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Staff / Cashiers Management Card */}
      <div className="card" style={{ marginBlockStart: '1.25rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Users size={18} color="var(--navy)" />
              {t.staff.sectionTitle}
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {t.staff.sectionSubtitle}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setStaffError('');
              setStaffModalOpen(true);
            }}
          >
            <UserPlus size={16} />
            {t.staff.addCashier}
          </button>
        </div>

        {staff.length === 0 ? (
          <div className="empty-state">{t.staff.noStaff}</div>
        ) : (
          <div className="stack-list">
            {staff.map((m) => {
              const isCashier = m.role === 'cashier';
              const isActive = m.is_active !== 0;
              return (
                <div key={m.id} className="list-row">
                  <div className="list-row-main">
                    <div className="list-row-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span>{m.name}</span>
                      <span className={`badge ${isCashier ? 'badge-navy' : 'badge-amber'}`}>
                        {t.roles?.[m.role] || m.role}
                      </span>
                      <span className={`badge ${isActive ? 'badge-emerald' : 'badge-crimson'}`}>
                        {isActive ? t.staff.active : t.staff.disabled}
                      </span>
                    </div>
                    <div className="list-row-sub num">
                      {m.email}
                      {m.phone ? ` • ${m.phone}` : ''}
                    </div>
                  </div>
                  {isCashier && (
                    <button
                      type="button"
                      className={`btn btn-sm ${isActive ? 'btn-secondary' : 'btn-emerald'}`}
                      disabled={togglingId === m.id}
                      onClick={() => handleToggleStaff(m.id)}
                    >
                      <Power size={14} />
                      {isActive ? t.staff.disableBtn : t.staff.enableBtn}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Cashier Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={t.staff.addCashier}
        maxWidth={460}
      >
        {staffError && <div className="alert-banner alert-error">{staffError}</div>}
        <form onSubmit={handleCreateCashier} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-field">
            <label className="form-label">{t.staff.fullName}</label>
            <input
              className="input"
              required
              value={staffForm.name}
              onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              placeholder="Hawar Kamal"
            />
          </div>
          <div className="form-field">
            <label className="form-label">{t.staff.email}</label>
            <input
              className="input"
              type="email"
              dir="ltr"
              required
              value={staffForm.email}
              onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              placeholder="cashier2@dukandesk.krd"
            />
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">{t.staff.password}</label>
              <input
                className="input"
                type="password"
                dir="ltr"
                minLength={6}
                required
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                placeholder="••••••"
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.staff.phone}</label>
              <input
                className="input"
                dir="ltr"
                value={staffForm.phone}
                onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                placeholder="+964 770 ..."
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginBlockStart: '0.35rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setStaffModalOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={staffSaving}>
              <UserPlus size={16} />
              {staffSaving ? t.common.loading : t.staff.createBtn}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
