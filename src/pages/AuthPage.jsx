import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Smartphone, ShoppingBasket, Store, UserCheck } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';

export default function AuthPage({ onAuthSuccess }) {
  const { lang, setLang, t } = useLang();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register state
  const [ownerName, setOwnerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  function mapError(code, fallback) {
    if (code === 'INVALID_CREDENTIALS') return t.auth.invalidCreds;
    if (code === 'STORE_SUSPENDED') return t.auth.storeSuspended;
    if (code === 'ACCOUNT_DISABLED') return t.auth.accountDisabled;
    if (code === 'EMAIL_EXISTS') return t.auth.emailExists;
    return fallback || code;
  }

  async function performLogin(loginEmail, loginPassword) {
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: { email: loginEmail, password: loginPassword }
      });
      onAuthSuccess(data);
    } catch (err) {
      setError(mapError(err.code, err.message));
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    await performLogin(email, password);
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: {
          owner_name: ownerName,
          store_name: storeName,
          name_ku: storeName,
          name_ar: storeName,
          name_en: storeName,
          phone,
          address,
          email: regEmail,
          password: regPassword
        }
      });
      onAuthSuccess(data);
    } catch (err) {
      setError(mapError(err.code, err.message));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="brand-mark">
              <Store size={21} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.25rem' }}>{t.appName}</div>
              <div style={{ fontSize: '0.78rem', opacity: 0.78 }}>دووکاندێسک • دكانديسك • DukanDesk</div>
            </div>
          </div>

          <div className="lang-switcher" style={{ minInlineSize: 185 }}>
            <button type="button" className={`lang-btn ${lang === 'ku' ? 'active' : ''}`} onClick={() => setLang('ku')}>
              کوردی
            </button>
            <button type="button" className={`lang-btn ${lang === 'ar' ? 'active' : ''}`} onClick={() => setLang('ar')}>
              عربي
            </button>
            <button type="button" className={`lang-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>
              EN
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <h1 className="auth-hero-heading">{t.appTagline}</h1>
          <p className="auth-hero-sub">{t.auth.demoSubtitle}</p>

          <div className="demo-cards">
            <button
              type="button"
              className="demo-card"
              disabled={loading}
              onClick={() => performLogin('mobile@dukandesk.krd', 'demo123')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <Smartphone size={22} color="#f2c483" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{t.auth.demoMobile}</div>
                  <div style={{ fontSize: '0.79rem', opacity: 0.78 }}>{t.auth.demoMobileDesc}</div>
                  <div className="num" style={{ fontSize: '0.74rem', opacity: 0.7, marginBlockStart: 2 }}>
                    mobile@dukandesk.krd / demo123
                  </div>
                </div>
              </div>
              <ArrowRight size={18} />
            </button>

            <button
              type="button"
              className="demo-card demo-card-cashier"
              disabled={loading}
              onClick={() => performLogin('cashier@dukandesk.krd', 'demo123')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <UserCheck size={22} color="#6ee7b7" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{t.auth.demoCashier}</div>
                  <div style={{ fontSize: '0.79rem', opacity: 0.82 }}>{t.auth.demoCashierDesc}</div>
                  <div className="num" style={{ fontSize: '0.74rem', opacity: 0.72, marginBlockStart: 2 }}>
                    cashier@dukandesk.krd / demo123
                  </div>
                </div>
              </div>
              <ArrowRight size={18} />
            </button>

            <button
              type="button"
              className="demo-card"
              disabled={loading}
              onClick={() => performLogin('market@dukandesk.krd', 'demo123')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <ShoppingBasket size={22} color="#8fe2bd" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{t.auth.demoMarket}</div>
                  <div style={{ fontSize: '0.79rem', opacity: 0.78 }}>{t.auth.demoMarketDesc}</div>
                  <div className="num" style={{ fontSize: '0.74rem', opacity: 0.7, marginBlockStart: 2 }}>
                    market@dukandesk.krd / demo123
                  </div>
                </div>
              </div>
              <ArrowRight size={18} />
            </button>

            <button
              type="button"
              className="demo-card"
              disabled={loading}
              onClick={() => performLogin('admin@dukandesk.krd', 'admin123')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <ShieldCheck size={22} color="#9ec5f8" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{t.auth.demoAdmin}</div>
                  <div style={{ fontSize: '0.79rem', opacity: 0.78 }}>{t.auth.demoAdminDesc}</div>
                  <div className="num" style={{ fontSize: '0.74rem', opacity: 0.7, marginBlockStart: 2 }}>
                    admin@dukandesk.krd / admin123
                  </div>
                </div>
              </div>
              <ArrowRight size={18} />
            </button>
          </div>
        </div>

        <div style={{ fontSize: '0.78rem', opacity: 0.7 }}>
          Sulaymaniyah, Kurdistan Region (Iraq) • IQD / USD • FIB • FastPay • ZainCash • WhatsApp +964
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-card">
          <div className="pill-tabs" style={{ marginBlockEnd: '1.25rem' }}>
            <button
              type="button"
              className={`pill-tab ${mode === 'login' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              className={`pill-tab ${mode === 'register' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              {t.auth.registerTab}
            </button>
          </div>

          {error && <div className="alert-banner alert-error">{error}</div>}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div className="form-field">
                <label className="form-label">{t.auth.email}</label>
                <input
                  className="input"
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="store@dukandesk.krd"
                />
              </div>

              <div className="form-field">
                <label className="form-label">{t.auth.password}</label>
                <input
                  className="input"
                  type="password"
                  dir="ltr"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={loading} style={{ marginBlockStart: '0.35rem' }}>
                {loading ? t.common.loading : t.auth.signInBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div className="form-field">
                <label className="form-label">{t.auth.storeName}</label>
                <input
                  className="input"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="دووکانی ..."
                />
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">{t.auth.ownerName}</label>
                  <input
                    className="input"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">{t.common.phone}</label>
                  <input
                    className="input"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.auth.phonePlaceholder}
                  />
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">{t.auth.address}</label>
                <input
                  className="input"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="سلێمانی — Sulaymaniyah"
                />
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">{t.auth.email}</label>
                  <input
                    className="input"
                    type="email"
                    dir="ltr"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">{t.auth.password}</label>
                  <input
                    className="input"
                    type="password"
                    dir="ltr"
                    minLength={6}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-emerald btn-lg" disabled={loading} style={{ marginBlockStart: '0.35rem' }}>
                {loading ? t.common.loading : t.auth.registerBtn}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
