import React, { useEffect, useState } from 'react';
import { ArrowLeft, Menu } from 'lucide-react';
import { useLang } from './i18n/LanguageContext.jsx';
import { apiFetch, getToken, setInspectStoreId, setToken } from './utils/api.js';
import Sidebar from './components/Sidebar.jsx';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import PosPage from './pages/PosPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import QarzPage from './pages/QarzPage.jsx';
import SalesExpensesPage from './pages/SalesExpensesPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import AdminPage from './pages/AdminPage.jsx';

export default function App() {
  const { t, getStoreName } = useLang();
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [store, setStore] = useState(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  async function restoreSession() {
    if (!getToken()) {
      setBooting(false);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
      setStore(data.store);
      setIsInspecting(Boolean(data.is_inspecting));
      if (data.user.role === 'super_admin' && !data.is_inspecting) {
        setActiveTab('admin');
      } else if (data.user.role === 'cashier') {
        setActiveTab('pos');
      } else {
        setActiveTab('dashboard');
      }
    } catch {
      setToken('');
      setInspectStoreId('');
      setUser(null);
      setStore(null);
    } finally {
      setBooting(false);
    }
  }

  useEffect(() => {
    restoreSession();
  }, []);

  function handleAuthSuccess(data) {
    setToken(data.token);
    setInspectStoreId('');
    setUser(data.user);
    setStore(data.store || null);
    setIsInspecting(false);
    setActiveTab(
      data.user.role === 'super_admin'
        ? 'admin'
        : data.user.role === 'cashier'
        ? 'pos'
        : 'dashboard'
    );
  }

  function handleLogout() {
    setToken('');
    setInspectStoreId('');
    setUser(null);
    setStore(null);
    setIsInspecting(false);
    setActiveTab('dashboard');
  }

  function handleInspectStore(targetStore) {
    setInspectStoreId(targetStore.id);
    setStore(targetStore);
    setIsInspecting(true);
    setActiveTab('dashboard');
  }

  function handleExitInspect() {
    setInspectStoreId('');
    setStore(null);
    setIsInspecting(false);
    setActiveTab('admin');
  }

  function handleSelectTab(tab) {
    if (tab === 'admin' && isInspecting) {
      handleExitInspect();
      return;
    }
    setActiveTab(tab);
  }

  if (booting) {
    return (
      <div style={{ minBlockSize: '100vh', display: 'grid', placeItems: 'center', color: 'var(--navy)' }}>
        <strong>{t.common.loading}</strong>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const isCashier = user.role === 'cashier';

  const renderPage = () => {
    if (user.role === 'super_admin' && !isInspecting) {
      return <AdminPage onInspectStore={handleInspectStore} />;
    }

    if (isCashier) {
      switch (activeTab) {
        case 'qarz':
          return <QarzPage store={store} />;
        case 'sales':
          return <SalesExpensesPage store={store} user={user} />;
        case 'pos':
        default:
          return <PosPage store={store} />;
      }
    }

    switch (activeTab) {
      case 'pos':
        return <PosPage store={store} />;
      case 'inventory':
        return <InventoryPage store={store} />;
      case 'qarz':
        return <QarzPage store={store} />;
      case 'sales':
        return <SalesExpensesPage store={store} user={user} />;
      case 'settings':
        return <SettingsPage store={store} onStoreUpdated={(updated) => setStore(updated)} />;
      case 'dashboard':
      default:
        return <DashboardPage store={store} onNavigate={setActiveTab} />;
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        store={store}
        isInspecting={isInspecting}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="main-area">
        <header className="mobile-topbar">
          <button
            type="button"
            className="btn btn-sidebar-ghost btn-sm"
            onClick={() => setMobileOpen(true)}
            aria-label="Open Menu"
          >
            <Menu size={18} />
          </button>
          <strong>{store ? getStoreName(store) : t.appName}</strong>
          <span style={{ inlineSize: 32 }} />
        </header>

        {isInspecting && store && (
          <div className="inspect-banner">
            <div>
              {t.common.inspectingBanner} <strong>{getStoreName(store)}</strong>
            </div>
            <button type="button" className="btn btn-sidebar-ghost btn-sm" onClick={handleExitInspect}>
              <ArrowLeft size={15} />
              {t.common.backToAdmin}
            </button>
          </div>
        )}

        <main className="page-content">{renderPage()}</main>
      </div>
    </div>
  );
}
