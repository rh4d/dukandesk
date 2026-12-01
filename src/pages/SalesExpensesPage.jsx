import React, { useEffect, useState } from 'react';
import { Plus, Receipt, Search, Trash2, Wallet } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { apiFetch } from '../utils/api.js';
import { formatIqd, formatShortDateTime, formatUsd, iqdToUsd } from '../utils/format.js';
import ReceiptModal from '../components/ReceiptModal.jsx';
import Modal from '../components/Modal.jsx';

export default function SalesExpensesPage({ store, user }) {
  const { t } = useLang();
  const isCashier = user?.role === 'cashier';
  const [subTab, setSubTab] = useState('sales');
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [todayExpensesIqd, setTodayExpensesIqd] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expForm, setExpForm] = useState({
    category: 'generator',
    description: '',
    amount_iqd: '',
    payment_method: 'cash'
  });

  const rate = store?.exchange_rate || 1500;

  async function loadAll() {
    if (isCashier) {
      const sRes = await apiFetch('/api/sales?today=1');
      setSales(sRes.sales || []);
      return;
    }
    const [sRes, eRes] = await Promise.all([apiFetch('/api/sales'), apiFetch('/api/expenses')]);
    setSales(sRes.sales || []);
    setExpenses(eRes.expenses || []);
    setTodayExpensesIqd(eRes.today_total_iqd || 0);
  }

  useEffect(() => {
    if (isCashier) setSubTab('sales');
    loadAll();
  }, [store?.id, isCashier]);

  async function handleAddExpense(e) {
    e.preventDefault();
    await apiFetch('/api/expenses', {
      method: 'POST',
      body: {
        ...expForm,
        amount_iqd: Number(expForm.amount_iqd) || 0
      }
    });
    setExpForm({ category: 'generator', description: '', amount_iqd: '', payment_method: 'cash' });
    setExpenseModalOpen(false);
    await loadAll();
  }

  async function handleDeleteExpense(id) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await apiFetch(`/api/expenses/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  const filteredSales = sales.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.receipt_no.toLowerCase().includes(q) ||
      (s.customer_name || '').toLowerCase().includes(q) ||
      (s.sold_by_name || '').toLowerCase().includes(q) ||
      s.payment_method.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {isCashier ? t.salesExpenses.todayReceiptsTitle : t.salesExpenses.title}
          </h1>
          <p className="page-subtitle">
            {isCashier ? t.salesExpenses.todayReceiptsSubtitle : t.salesExpenses.subtitle}
          </p>
        </div>
        {!isCashier && (
          <div className="header-actions">
            <button type="button" className="btn btn-primary" onClick={() => setExpenseModalOpen(true)}>
              <Plus size={16} />
              {t.salesExpenses.addExpense}
            </button>
          </div>
        )}
      </div>

      {!isCashier && (
        <div className="pill-tabs" style={{ marginBlockEnd: '1rem' }}>
          <button
            type="button"
            className={`pill-tab ${subTab === 'sales' ? 'active' : ''}`}
            onClick={() => setSubTab('sales')}
          >
            <Receipt size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
            {t.salesExpenses.salesTab} ({sales.length})
          </button>
          <button
            type="button"
            className={`pill-tab ${subTab === 'expenses' ? 'active' : ''}`}
            onClick={() => setSubTab('expenses')}
          >
            <Wallet size={15} style={{ verticalAlign: 'middle', marginInlineEnd: 6 }} />
            {t.salesExpenses.expensesTab} ({expenses.length})
          </button>
        </div>
      )}

      {subTab === 'sales' ? (
        <div className="card">
          <div className="card-header">
            <div className="search-box" style={{ maxInlineSize: 360 }}>
              <Search size={17} />
              <input
                className="input"
                placeholder={t.common.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredSales.length === 0 ? (
            <div className="empty-state">{t.common.noData}</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t.salesExpenses.receiptNo}</th>
                    <th>{t.salesExpenses.customer}</th>
                    <th>{t.salesExpenses.soldBy}</th>
                    <th>{t.salesExpenses.itemsCount}</th>
                    <th>{t.salesExpenses.method}</th>
                    <th>{t.salesExpenses.total}</th>
                    {!isCashier && <th>{t.salesExpenses.profit}</th>}
                    <th>{t.common.date}</th>
                    <th>{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSales.map((s) => (
                    <tr key={s.id}>
                      <td><strong className="num">{s.receipt_no}</strong></td>
                      <td>{s.customer_name || t.pos.walkIn}</td>
                      <td>
                        <span className="badge badge-stone">{s.sold_by_name || '—'}</span>
                      </td>
                      <td className="num">{(s.items || []).reduce((a, b) => a + b.qty, 0)}</td>
                      <td>
                        <span className={`badge ${s.payment_method === 'qarz' ? 'badge-amber' : 'badge-navy'}`}>
                          {t.payments[s.payment_method] || s.payment_method}
                        </span>
                      </td>
                      <td>
                        <div className="num" style={{ fontWeight: 700 }}>{formatIqd(s.total_iqd, t.common.iqd)}</div>
                        <div className="num" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {formatUsd(iqdToUsd(s.total_iqd, s.exchange_rate_used || rate))}
                        </div>
                      </td>
                      {!isCashier && (
                        <td style={{ color: 'var(--emerald)', fontWeight: 700 }}>
                          <span className="num">{formatIqd(s.profit_iqd, t.common.iqd)}</span>
                        </td>
                      )}
                      <td className="num" style={{ color: 'var(--text-muted)' }}>
                        {formatShortDateTime(s.created_at)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedSale(s)}
                        >
                          <Receipt size={14} />
                          {t.salesExpenses.viewReceipt}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">{t.salesExpenses.expensesTab}</h2>
            <span className="badge badge-crimson" style={{ fontSize: '0.84rem', paddingBlock: '0.35rem', paddingInline: '0.75rem' }}>
              {t.salesExpenses.todayExpenses}:{' '}
              <strong className="num">{formatIqd(todayExpensesIqd, t.common.iqd)}</strong>
            </span>
          </div>

          {expenses.length === 0 ? (
            <div className="empty-state">{t.common.noData}</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t.salesExpenses.expenseCategory}</th>
                    <th>{t.salesExpenses.expenseDesc}</th>
                    <th>{t.salesExpenses.method}</th>
                    <th>{t.salesExpenses.expenseAmount}</th>
                    <th>{t.common.date}</th>
                    <th>{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td>
                        <span className="badge badge-stone">
                          {t.salesExpenses.categories[exp.category] || exp.category}
                        </span>
                      </td>
                      <td>{exp.description || '—'}</td>
                      <td>{t.payments[exp.payment_method] || exp.payment_method}</td>
                      <td>
                        <strong className="num" style={{ color: 'var(--crimson)' }}>
                          -{formatIqd(exp.amount_iqd, t.common.iqd)}
                        </strong>
                      </td>
                      <td className="num" style={{ color: 'var(--text-muted)' }}>{exp.expense_date}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--crimson)' }}
                          onClick={() => handleDeleteExpense(exp.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ReceiptModal
        open={Boolean(selectedSale)}
        sale={selectedSale}
        store={store}
        onClose={() => setSelectedSale(null)}
      />

      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={t.salesExpenses.addExpense}
        maxWidth={460}
      >
        <form onSubmit={handleAddExpense} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-field">
            <label className="form-label">{t.salesExpenses.expenseCategory}</label>
            <select
              className="select"
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
            >
              {Object.entries(t.salesExpenses.categories).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">{t.salesExpenses.expenseDesc}</label>
            <input
              className="input"
              required
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
            />
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">{t.salesExpenses.expenseAmount}</label>
              <input
                className="input"
                type="number"
                min="1"
                dir="ltr"
                required
                value={expForm.amount_iqd}
                onChange={(e) => setExpForm({ ...expForm, amount_iqd: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">{t.salesExpenses.method}</label>
              <select
                className="select"
                value={expForm.payment_method}
                onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })}
              >
                {['cash', 'fib', 'fastpay', 'zaincash'].map((m) => (
                  <option key={m} value={m}>{t.payments[m]}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setExpenseModalOpen(false)}>
              {t.common.cancel}
            </button>
            <button type="submit" className="btn btn-primary">{t.common.save}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
