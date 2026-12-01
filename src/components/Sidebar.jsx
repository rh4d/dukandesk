import React from 'react';
import {
  BookOpen,
  LayoutDashboard,
  LogOut,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store
} from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { formatIqd } from '../utils/format.js';

export default function Sidebar({
  activeTab,
  onSelectTab,
  user,
  store,
  isInspecting,
  onLogout,
  mobileOpen,
  onCloseMobile
}) {
  const { lang, setLang, t, getStoreName } = useLang();

  const isSuperAdmin = user?.role === 'super_admin';
  const isCashier = user?.role === 'cashier';
  const showStoreNav = !isSuperAdmin || isInspecting;

  const storeItems = isCashier
    ? [
        { id: 'pos', label: t.nav.pos, icon: ShoppingBag },
        { id: 'qarz', label: t.nav.qarz, icon: BookOpen },
        { id: 'sales', label: t.nav.todayReceipts, icon: Receipt }
      ]
    : [
        { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { id: 'pos', label: t.nav.pos, icon: ShoppingBag },
        { id: 'inventory', label: t.nav.inventory, icon: Package },
        { id: 'qarz', label: t.nav.qarz, icon: BookOpen },
        { id: 'sales', label: t.nav.salesExpenses, icon: Receipt },
        { id: 'settings', label: t.nav.settings, icon: Settings }
      ];

  const handleClick = (id) => {
    onSelectTab(id);
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && <div className="sidebar-overlay" onClick={onCloseMobile} />}
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Store size={20} />
          </div>
          <div>
            <div className="brand-title">{t.appName}</div>
            <div className="brand-sub">Sulaymaniyah SaaS</div>
          </div>
        </div>

        {store && showStoreNav && (
          <div className="store-chip">
            <span className="store-chip-name">{getStoreName(store)}</span>
            <div className="store-chip-meta">
              <span>{t.common.exchangeRateLabel}</span>
              <strong className="num">
                {formatIqd((store.exchange_rate || 1500) * 100, t.common.iqd)}
              </strong>
            </div>
          </div>
        )}

        <nav className="sidebar-nav">
          {isSuperAdmin && (
            <button
              type="button"
              className={`nav-item ${activeTab === 'admin' && !isInspecting ? 'active' : ''}`}
              onClick={() => handleClick('admin')}
            >
              <ShieldCheck size={18} />
              <span>{t.nav.admin}</span>
            </button>
          )}

          {showStoreNav &&
            storeItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => handleClick(item.id)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="sidebar-footer">
          <div className="lang-switcher" role="group" aria-label="Language switcher">
            <button
              type="button"
              className={`lang-btn ${lang === 'ku' ? 'active' : ''}`}
              onClick={() => setLang('ku')}
            >
              کوردی
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'ar' ? 'active' : ''}`}
              onClick={() => setLang('ar')}
            >
              عربي
            </button>
            <button
              type="button"
              className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
              onClick={() => setLang('en')}
            >
              EN
            </button>
          </div>

          <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)', paddingInline: '0.25rem' }}>
            <div style={{ fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
              <span>{user?.name}</span>
              {user?.role && (
                <span className={`role-pill ${isCashier ? 'role-cashier' : 'role-owner'}`}>
                  {t.roles?.[user.role] || user.role}
                </span>
              )}
            </div>
            <div className="num" style={{ fontSize: '0.73rem', opacity: 0.85, marginBlockStart: 2 }}>{user?.email}</div>
          </div>

          <button type="button" className="btn btn-sidebar-ghost" onClick={onLogout}>
            <LogOut size={16} />
            <span>{t.common.logout}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
