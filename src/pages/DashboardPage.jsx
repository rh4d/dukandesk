import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  MessageCircle,
  PackagePlus,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatShortDateTime, formatUsd, iqdToUsd } from '../utils/format.js';
import { buildQarzReminderWhatsAppUrl } from '../utils/whatsapp.js';

export default function DashboardPage({ store, onNavigate }) {
  const { lang, t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restockingId, setRestockingId] = useState(null);

  async function loadDashboard() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [store?.id]);

  async function handleQuickRestock(productId) {
    setRestockingId(productId);
    try {
      await apiFetch(`/api/products/${productId}/restock`, {
        method: 'POST',
        body: { qty: 10 }
      });
      await loadDashboard();
    } finally {
      setRestockingId(null);
    }
  }

  if (loading && !data) {
    return <div className="empty-state">{t.common.loading}</div>;
  }

  const metrics = data?.metrics || {};
  const rate = data?.exchange_rate || store?.exchange_rate || 1500;
  const lowStock = data?.low_stock_products || [];
  const topDebtors = data?.top_debtors || [];
  const recentSales = data?.recent_sales || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.dashboard.title}</h1>
          <p className="page-subtitle">{t.dashboard.subtitle}</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={loadDashboard}>
            <RefreshCw size={16} />
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('pos')}>
            <ShoppingBag size={16} />
            {t.nav.pos}
          </button>
        </div>
      </div>

      {/* 4 Core KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{t.dashboard.todaySales}</span>
            <span className="kpi-icon"><Banknote size={18} /></span>
          </div>
          <div className="kpi-value num">{formatIqd(metrics.today_sales_iqd, t.common.iqd)}</div>
          <div className="kpi-sub">
            <span className="num">{formatUsd(iqdToUsd(metrics.today_sales_iqd, rate))}</span>
            <span>{metrics.today_sales_count || 0} {t.dashboard.salesCount}</span>
          </div>
        </div>

        <div className="kpi-card emerald">
          <div className="kpi-top">
            <span className="kpi-label">{t.dashboard.todayNetProfit}</span>
            <span className="kpi-icon"><TrendingUp size={18} /></span>
          </div>
          <div
            className="kpi-value num"
            style={{ color: (metrics.today_net_profit_iqd || 0) < 0 ? 'var(--crimson)' : 'var(--emerald)' }}
          >
            {formatIqd(metrics.today_net_profit_iqd, t.common.iqd)}
          </div>
          <div className="kpi-sub">
            <span className="num">{formatUsd(iqdToUsd(metrics.today_net_profit_iqd, rate))}</span>
            <span>{t.dashboard.profitFormula}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{t.dashboard.cashInDrawer}</span>
            <span className="kpi-icon"><Wallet size={18} /></span>
          </div>
          <div className="kpi-value num">{formatIqd(metrics.cash_in_drawer_iqd, t.common.iqd)}</div>
          <div className="kpi-sub">
            <span className="num">{formatUsd(iqdToUsd(metrics.cash_in_drawer_iqd, rate))}</span>
            <span>{t.payments.cash}</span>
          </div>
        </div>

        <div className="kpi-card amber">
          <div className="kpi-top">
            <span className="kpi-label">{t.dashboard.totalQarz}</span>
            <span className="kpi-icon"><BookOpen size={18} /></span>
          </div>
          <div className="kpi-value num" style={{ color: 'var(--amber)' }}>
            {formatIqd(metrics.total_qarz_iqd, t.common.iqd)}
          </div>
          <div className="kpi-sub">
            <span className="num">{formatUsd(iqdToUsd(metrics.total_qarz_iqd, rate))}</span>
            <span>{metrics.debtor_count || 0} {t.dashboard.debtorsCount}</span>
          </div>
        </div>
      </div>

      {/* Low Stock & Top Debtors */}
      <div className="two-col-grid" style={{ marginBlockEnd: '1.25rem' }}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <AlertTriangle size={18} color="var(--crimson)" />
              {t.dashboard.lowStockTitle}
            </h2>
            <span className="badge badge-crimson">{lowStock.length}</span>
          </div>

          {lowStock.length === 0 ? (
            <div className="empty-state">{t.dashboard.allInStock}</div>
          ) : (
            <div className="stack-list">
              {lowStock.map((p) => (
                <div key={p.id} className="list-row">
                  <div className="list-row-main">
                    <div className="list-row-title">{p.name}</div>
                    <div className="list-row-sub">
                      <span className="num">{p.sku}</span> •{' '}
                      <span className="badge badge-crimson">
                        <span className="num">{p.stock_qty}</span> {t.dashboard.stockLeft}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-emerald btn-sm"
                    disabled={restockingId === p.id}
                    onClick={() => handleQuickRestock(p.id)}
                  >
                    <PackagePlus size={15} />
                    {t.dashboard.restockTen}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <BookOpen size={18} color="var(--amber)" />
              {t.dashboard.topDebtorsTitle}
            </h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('qarz')}>
              {t.nav.qarz}
            </button>
          </div>

          {topDebtors.length === 0 ? (
            <div className="empty-state">{t.dashboard.noDebtors}</div>
          ) : (
            <div className="stack-list">
              {topDebtors.map((c) => {
                const waUrl = buildQarzReminderWhatsAppUrl({ customer: c, store, lang });
                return (
                  <div key={c.id} className="list-row">
                    <div className="list-row-main">
                      <div className="list-row-title">{c.name}</div>
                      <div className="list-row-sub">
                        <strong className="num" style={{ color: 'var(--amber)' }}>
                          {formatIqd(c.balance_iqd, t.common.iqd)}
                        </strong>{' '}
                        (<span className="num">{formatUsd(iqdToUsd(c.balance_iqd, rate))}</span>)
                      </div>
                    </div>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-whatsapp btn-sm"
                    >
                      <MessageCircle size={15} />
                      {t.dashboard.remindWhatsapp}
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Sales */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">{t.dashboard.recentSalesTitle}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('sales')}>
            {t.nav.salesExpenses}
          </button>
        </div>

        {recentSales.length === 0 ? (
          <div className="empty-state">{t.common.noData}</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.salesExpenses.receiptNo}</th>
                  <th>{t.salesExpenses.customer}</th>
                  <th>{t.salesExpenses.soldBy}</th>
                  <th>{t.salesExpenses.method}</th>
                  <th>{t.salesExpenses.total}</th>
                  <th>{t.salesExpenses.profit}</th>
                  <th>{t.common.date}</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((s) => (
                  <tr key={s.id}>
                    <td><strong className="num">{s.receipt_no}</strong></td>
                    <td>{s.customer_name || t.pos.walkIn}</td>
                    <td><span className="badge badge-stone">{s.sold_by_name || '—'}</span></td>
                    <td>
                      <span className={`badge ${s.payment_method === 'qarz' ? 'badge-amber' : 'badge-navy'}`}>
                        {t.payments[s.payment_method] || s.payment_method}
                      </span>
                    </td>
                    <td><strong className="num">{formatIqd(s.total_iqd, t.common.iqd)}</strong></td>
                    <td style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                      <span className="num">{formatIqd(s.profit_iqd, t.common.iqd)}</span>
                    </td>
                    <td className="num" style={{ color: 'var(--text-muted)' }}>
                      {formatShortDateTime(s.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
