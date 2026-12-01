import express from 'express';
import { db } from '../db.js';
import { requireAuth, requireOwnerOrAdmin, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext, requireOwnerOrAdmin);

// GET /api/store
router.get('/', (req, res) => {
  const payments = db
    .prepare(
      `SELECT id, months, amount_iqd, payment_method, reference, note, created_at
       FROM subscription_payments
       WHERE store_id = ?
       ORDER BY created_at DESC LIMIT 20`
    )
    .all(req.store.id);
  res.json({ store: req.store, payments });
});

// PATCH /api/store
router.patch('/', (req, res) => {
  const name_ku = String(req.body?.name_ku ?? req.store.name_ku).trim();
  const name_ar = String(req.body?.name_ar ?? req.store.name_ar).trim();
  const name_en = String(req.body?.name_en ?? req.store.name_en).trim();
  const phone = String(req.body?.phone ?? req.store.phone).trim();
  const address = String(req.body?.address ?? req.store.address).trim();
  const exchange_rate = Number(req.body?.exchange_rate ?? req.store.exchange_rate);

  if (!name_ku || !name_ar || !name_en) {
    return res.status(400).json({ error: 'Store names in all languages are required' });
  }
  if (!Number.isFinite(exchange_rate) || exchange_rate < 100 || exchange_rate > 10000) {
    return res.status(400).json({ error: 'Invalid USD to IQD exchange rate' });
  }

  db.prepare(
    `UPDATE stores
     SET name_ku = ?, name_ar = ?, name_en = ?, phone = ?, address = ?, exchange_rate = ?
     WHERE id = ?`
  ).run(name_ku, name_ar, name_en, phone, address, exchange_rate, req.store.id);

  const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.store.id);
  res.json({ store: updated });
});

export default router;
