import express from 'express';
import { db, getIraqDateStr, getIraqDateTimeStr } from '../db.js';
import { createToken, hashPassword, requireAuth, verifyPassword } from '../auth.js';

const router = express.Router();

function slugify(str) {
  const base = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'store'}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// POST /api/auth/login
router.post('/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
  }
  if (user.is_active === 0) {
    return res.status(403).json({ error: 'ACCOUNT_DISABLED' });
  }

  let store = null;
  if (user.role !== 'super_admin') {
    store = db.prepare('SELECT * FROM stores WHERE id = ?').get(user.store_id);
    if (!store) {
      return res.status(403).json({ error: 'Store not found' });
    }
    if (store.subscription_status === 'suspended') {
      return res.status(403).json({ error: 'STORE_SUSPENDED' });
    }
  }

  const token = createToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      store_id: user.store_id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone
    },
    store
  });
});

// POST /api/auth/register (14-day free trial store registration)
router.post('/register', (req, res) => {
  const ownerName = String(req.body?.owner_name || '').trim();
  const storeName = String(req.body?.store_name || '').trim();
  const storeNameKu = String(req.body?.name_ku || storeName).trim();
  const storeNameAr = String(req.body?.name_ar || storeName).trim();
  const storeNameEn = String(req.body?.name_en || storeName).trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const phone = String(req.body?.phone || '').trim();
  const address = String(req.body?.address || 'سلێمانی — Sulaymaniyah').trim();
  const exchangeRate = Number(req.body?.exchange_rate) || 1500;

  if (!ownerName || !storeNameKu || !email || password.length < 6) {
    return res.status(400).json({ error: 'Please fill all required fields (password min 6 chars)' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'EMAIL_EXISTS' });
  }

  const now = getIraqDateTimeStr();
  const trialEnds = getIraqDateStr(14);
  const slug = slugify(storeNameEn || storeNameKu);

  try {
    db.exec('BEGIN');
    const storeRes = db
      .prepare(
        `INSERT INTO stores
         (slug, name_ku, name_ar, name_en, category, phone, address, exchange_rate,
          subscription_status, subscription_plan, monthly_fee_iqd, trial_ends_at, subscription_expires_at, created_at)
         VALUES (?, ?, ?, ?, 'general', ?, ?, ?, 'trial', '14-Day Free Trial', 25000, ?, ?, ?)`
      )
      .run(slug, storeNameKu, storeNameAr, storeNameEn, phone, address, exchangeRate, trialEnds, trialEnds, now);

    const storeId = Number(storeRes.lastInsertRowid);
    const userRes = db
      .prepare(
        `INSERT INTO users (store_id, name, email, password_hash, role, phone, is_active, created_at)
         VALUES (?, ?, ?, ?, 'store_owner', ?, 1, ?)`
      )
      .run(storeId, ownerName, email, hashPassword(password), phone, now);

    db.exec('COMMIT');

    const user = db
      .prepare('SELECT id, store_id, name, email, role, phone FROM users WHERE id = ?')
      .get(Number(userRes.lastInsertRowid));
    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
    const token = createToken(user);

    res.status(201).json({ token, user, store });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message || 'Registration failed' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  const store = req.activeStoreId
    ? db.prepare('SELECT * FROM stores WHERE id = ?').get(req.activeStoreId)
    : null;
  res.json({
    user: req.user,
    store,
    is_inspecting: req.isInspecting
  });
});

export default router;
