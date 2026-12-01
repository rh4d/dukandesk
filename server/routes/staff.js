import express from 'express';
import { db, getIraqDateTimeStr } from '../db.js';
import { hashPassword, requireAuth, requireOwnerOrAdmin, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext, requireOwnerOrAdmin);

// GET /api/staff — List store staff & cashiers
router.get('/', (req, res) => {
  const staff = db
    .prepare(
      `SELECT id, store_id, name, email, role, phone, is_active, created_at
       FROM users
       WHERE store_id = ?
       ORDER BY CASE WHEN role = 'cashier' THEN 0 ELSE 1 END, id DESC`
    )
    .all(req.store.id);

  res.json({ staff });
});

// POST /api/staff — Create a new cashier account for this store
router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const phone = String(req.body?.phone || '').trim();

  if (!name || !email || password.length < 6) {
    return res.status(400).json({ error: 'Name, email, and password (min 6 chars) are required' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'EMAIL_EXISTS' });
  }

  const now = getIraqDateTimeStr();
  const result = db
    .prepare(
      `INSERT INTO users (store_id, name, email, password_hash, role, phone, is_active, created_at)
       VALUES (?, ?, ?, ?, 'cashier', ?, 1, ?)`
    )
    .run(req.store.id, name, email, hashPassword(password), phone, now);

  const member = db
    .prepare('SELECT id, store_id, name, email, role, phone, is_active, created_at FROM users WHERE id = ?')
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ staff: member });
});

// PATCH /api/staff/:id/toggle — Enable or disable a cashier account
router.patch('/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  const member = db
    .prepare('SELECT id, store_id, name, email, role, phone, is_active, created_at FROM users WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);

  if (!member) {
    return res.status(404).json({ error: 'Staff account not found' });
  }
  if (member.role !== 'cashier') {
    return res.status(400).json({ error: 'Cannot disable store owner account' });
  }

  const nextActive = member.is_active ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ? AND store_id = ?').run(nextActive, id, req.store.id);

  const updated = db
    .prepare('SELECT id, store_id, name, email, role, phone, is_active, created_at FROM users WHERE id = ?')
    .get(id);

  res.json({ staff: updated });
});

export default router;
