import express from 'express';
import { db, getIraqDateTimeStr, roundIqd } from '../db.js';
import { requireAuth, requireOwnerOrAdmin, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext);

// GET /api/customers
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT * FROM customers
       WHERE store_id = ?
       ORDER BY balance_iqd DESC, name ASC`
    )
    .all(req.store.id);

  if (q) {
    rows = rows.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }

  const totalDebt = rows.reduce((acc, c) => acc + Math.max(0, c.balance_iqd), 0);
  res.json({
    customers: rows,
    total_debt_iqd: totalDebt,
    exchange_rate: req.store.exchange_rate
  });
});

// POST /api/customers
router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = String(req.body?.phone || '').trim();
  const notes = String(req.body?.notes || '').trim();
  const opening_balance = Math.max(0, roundIqd(req.body?.opening_balance_iqd || 0));

  if (!name) {
    return res.status(400).json({ error: 'Customer name is required' });
  }

  const now = getIraqDateTimeStr();
  try {
    db.exec('BEGIN');
    const result = db
      .prepare(
        `INSERT INTO customers (store_id, name, phone, notes, balance_iqd, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(req.store.id, name, phone, notes, opening_balance, now);

    const customerId = Number(result.lastInsertRowid);
    if (opening_balance > 0) {
      db.prepare(
        `INSERT INTO qarz_transactions (store_id, customer_id, type, amount_iqd, payment_method, sale_id, note, created_at)
         VALUES (?, ?, 'debt', ?, 'qarz', NULL, ?, ?)`
      ).run(req.store.id, customerId, opening_balance, 'Opening Qarz balance', now);
    }
    db.exec('COMMIT');

    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    res.status(201).json({ customer });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/customers/:id
router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!existing) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const name = String(req.body?.name ?? existing.name).trim();
  const phone = String(req.body?.phone ?? existing.phone).trim();
  const notes = String(req.body?.notes ?? existing.notes).trim();

  if (!name) {
    return res.status(400).json({ error: 'Customer name is required' });
  }

  db.prepare('UPDATE customers SET name = ?, phone = ?, notes = ? WHERE id = ? AND store_id = ?').run(
    name,
    phone,
    notes,
    id,
    req.store.id
  );
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  res.json({ customer });
});

// GET /api/customers/:id/transactions
router.get('/:id/transactions', (req, res) => {
  const id = Number(req.params.id);
  const customer = db
    .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const transactions = db
    .prepare(
      `SELECT qt.*, s.receipt_no
       FROM qarz_transactions qt
       LEFT JOIN sales s ON s.id = qt.sale_id
       WHERE qt.customer_id = ? AND qt.store_id = ?
       ORDER BY qt.created_at DESC, qt.id DESC`
    )
    .all(id, req.store.id);

  res.json({ customer, transactions });
});

// POST /api/customers/:id/repay
router.post('/:id/repay', (req, res) => {
  const id = Number(req.params.id);
  const amount = roundIqd(req.body?.amount_iqd);
  const allowedMethods = ['cash', 'fib', 'fastpay', 'zaincash'];
  const paymentMethod = allowedMethods.includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  const note = String(req.body?.note || '').trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Repayment amount must be greater than 0' });
  }

  const customer = db
    .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const appliedAmount = Math.min(amount, Math.max(0, customer.balance_iqd)) || amount;
  const newBalance = Math.max(0, customer.balance_iqd - appliedAmount);
  const now = getIraqDateTimeStr();

  try {
    db.exec('BEGIN');
    db.prepare('UPDATE customers SET balance_iqd = ? WHERE id = ? AND store_id = ?').run(
      newBalance,
      id,
      req.store.id
    );
    const txRes = db
      .prepare(
        `INSERT INTO qarz_transactions (store_id, customer_id, type, amount_iqd, payment_method, sale_id, note, created_at)
         VALUES (?, ?, 'repayment', ?, ?, NULL, ?, ?)`
      )
      .run(req.store.id, id, appliedAmount, paymentMethod, note || `Repayment (${paymentMethod.toUpperCase()})`, now);
    db.exec('COMMIT');

    const updatedCustomer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    const transaction = db.prepare('SELECT * FROM qarz_transactions WHERE id = ?').get(Number(txRes.lastInsertRowid));
    res.status(201).json({ customer: updatedCustomer, transaction });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message });
  }
});

// POST /api/customers/:id/add-debt (manual debt adjustment)
router.post('/:id/add-debt', (req, res) => {
  const id = Number(req.params.id);
  const amount = roundIqd(req.body?.amount_iqd);
  const note = String(req.body?.note || '').trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Amount must be greater than 0' });
  }

  const customer = db
    .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }

  const now = getIraqDateTimeStr();
  try {
    db.exec('BEGIN');
    db.prepare('UPDATE customers SET balance_iqd = balance_iqd + ? WHERE id = ? AND store_id = ?').run(
      amount,
      id,
      req.store.id
    );
    const txRes = db
      .prepare(
        `INSERT INTO qarz_transactions (store_id, customer_id, type, amount_iqd, payment_method, sale_id, note, created_at)
         VALUES (?, ?, 'debt', ?, 'qarz', NULL, ?, ?)`
      )
      .run(req.store.id, id, amount, note || 'Manual Qarz entry', now);
    db.exec('COMMIT');

    const updatedCustomer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    const transaction = db.prepare('SELECT * FROM qarz_transactions WHERE id = ?').get(Number(txRes.lastInsertRowid));
    res.status(201).json({ customer: updatedCustomer, transaction });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/customers/:id
router.delete('/:id', requireOwnerOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const customer = db
    .prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!customer) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  if (customer.balance_iqd > 0) {
    return res.status(400).json({ error: 'Cannot delete customer with unpaid Qarz balance' });
  }
  db.prepare('DELETE FROM customers WHERE id = ? AND store_id = ?').run(id, req.store.id);
  res.json({ deleted: true, id });
});

export default router;
