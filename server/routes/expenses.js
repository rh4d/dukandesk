import express from 'express';
import { db, getIraqDateStr, getIraqDateTimeStr, roundIqd } from '../db.js';
import { requireAuth, requireOwnerOrAdmin, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext, requireOwnerOrAdmin);

// GET /api/expenses
router.get('/', (req, res) => {
  const expenses = db
    .prepare(
      `SELECT * FROM expenses
       WHERE store_id = ?
       ORDER BY expense_date DESC, id DESC
       LIMIT 200`
    )
    .all(req.store.id);

  const today = getIraqDateStr();
  const todayTotal = expenses
    .filter((e) => e.expense_date === today)
    .reduce((sum, e) => sum + e.amount_iqd, 0);

  res.json({
    expenses,
    today_total_iqd: todayTotal,
    exchange_rate: req.store.exchange_rate
  });
});

// POST /api/expenses
router.post('/', (req, res) => {
  const category = String(req.body?.category || 'other').trim();
  const description = String(req.body?.description || '').trim();
  const amount_iqd = roundIqd(req.body?.amount_iqd);
  const allowedMethods = ['cash', 'fib', 'fastpay', 'zaincash'];
  const payment_method = allowedMethods.includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  const expense_date = String(req.body?.expense_date || getIraqDateStr()).slice(0, 10);

  if (!Number.isFinite(amount_iqd) || amount_iqd <= 0) {
    return res.status(400).json({ error: 'Expense amount must be positive' });
  }

  const now = getIraqDateTimeStr();
  const result = db
    .prepare(
      `INSERT INTO expenses (store_id, category, description, amount_iqd, payment_method, expense_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(req.store.id, category, description, amount_iqd, payment_method, expense_date, now);

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ expense });
});

// DELETE /api/expenses/:id
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM expenses WHERE id = ? AND store_id = ?').get(id, req.store.id);
  if (!existing) {
    return res.status(404).json({ error: 'Expense not found' });
  }
  db.prepare('DELETE FROM expenses WHERE id = ? AND store_id = ?').run(id, req.store.id);
  res.json({ deleted: true, id });
});

export default router;
