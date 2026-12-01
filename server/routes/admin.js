import express from 'express';
import { db, getIraqDateStr, getIraqDateTimeStr, roundIqd } from '../db.js';
import { hashPassword, requireAuth, requireSuperAdmin } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireSuperAdmin);

function slugify(str) {
  const base = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `${base || 'store'}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function addMonthsToDateStr(baseDateStr, months) {
  const today = getIraqDateStr();
  const start = baseDateStr && baseDateStr > today ? baseDateStr : today;
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

// GET /api/admin/overview
router.get('/overview', (req, res) => {
  const stores = db
    .prepare(
      `SELECT
         s.*,
         u.name as owner_name,
         u.email as owner_email,
         u.phone as owner_phone,
         (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.is_active = 1) as product_count,
         (SELECT COUNT(*) FROM sales sl WHERE sl.store_id = s.id) as sales_count,
         (SELECT COALESCE(SUM(total_iqd), 0) FROM sales sl WHERE sl.store_id = s.id) as gmv_iqd,
         (SELECT COALESCE(SUM(balance_iqd), 0) FROM customers c WHERE c.store_id = s.id) as total_qarz_iqd
       FROM stores s
       LEFT JOIN users u ON u.store_id = s.id AND u.role IN ('owner', 'store_owner')
       ORDER BY s.created_at DESC, s.id DESC`
    )
    .all();

  const payments = db
    .prepare(
      `SELECT sp.*, s.name_en as store_name_en, s.name_ku as store_name_ku, s.name_ar as store_name_ar
       FROM subscription_payments sp
       JOIN stores s ON s.id = sp.store_id
       ORDER BY sp.created_at DESC, sp.id DESC
       LIMIT 30`
    )
    .all();

  const activeStores = stores.filter((s) => s.subscription_status === 'active');
  const trialStores = stores.filter((s) => s.subscription_status === 'trial');
  const suspendedStores = stores.filter((s) => s.subscription_status === 'suspended');

  const mrrIqd = activeStores.reduce((sum, s) => sum + (Number(s.monthly_fee_iqd) || 0), 0);
  const referenceRate = 1500;
  const mrrUsd = Number((mrrIqd / referenceRate).toFixed(2));
  const totalCollectedIqd = payments.reduce((sum, p) => sum + (Number(p.amount_iqd) || 0), 0);

  res.json({
    metrics: {
      mrr_iqd: mrrIqd,
      mrr_usd: mrrUsd,
      reference_rate: referenceRate,
      total_stores: stores.length,
      active_stores: activeStores.length,
      trial_stores: trialStores.length,
      suspended_stores: suspendedStores.length,
      total_collected_iqd: totalCollectedIqd
    },
    stores,
    payments
  });
});

// POST /api/admin/stores (Onboard new store)
router.post('/stores', (req, res) => {
  const name_ku = String(req.body?.name_ku || '').trim();
  const name_ar = String(req.body?.name_ar || name_ku).trim();
  const name_en = String(req.body?.name_en || name_ku).trim();
  const owner_name = String(req.body?.owner_name || '').trim();
  const owner_email = String(req.body?.owner_email || '').trim().toLowerCase();
  const owner_password = String(req.body?.owner_password || 'demo123');
  const phone = String(req.body?.phone || '').trim();
  const address = String(req.body?.address || 'سلێمانی — Sulaymaniyah').trim();
  const monthly_fee_iqd = Math.max(0, roundIqd(req.body?.monthly_fee_iqd ?? 25000));
  const subscription_status = ['trial', 'active'].includes(req.body?.subscription_status)
    ? req.body.subscription_status
    : 'trial';
  const initial_months = Math.max(0, Math.floor(Number(req.body?.initial_months) || 0));
  const payment_method = ['fib', 'fastpay', 'zaincash', 'cash'].includes(req.body?.payment_method)
    ? req.body.payment_method
    : 'fib';

  if (!name_ku || !owner_name || !owner_email || owner_password.length < 6) {
    return res.status(400).json({ error: 'Store name, owner name, email, and password (min 6 chars) are required' });
  }

  const existingUser = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(owner_email);
  if (existingUser) {
    return res.status(409).json({ error: 'EMAIL_EXISTS' });
  }

  const now = getIraqDateTimeStr();
  const trialEnds = getIraqDateStr(14);
  const expiresAt =
    subscription_status === 'active'
      ? addMonthsToDateStr(getIraqDateStr(), initial_months || 1)
      : trialEnds;
  const planName = subscription_status === 'active' ? 'Pro Store' : '14-Day Free Trial';
  const slug = slugify(name_en || name_ku);

  try {
    db.exec('BEGIN');
    const storeRes = db
      .prepare(
        `INSERT INTO stores
         (slug, name_ku, name_ar, name_en, category, phone, address, exchange_rate,
          subscription_status, subscription_plan, monthly_fee_iqd, trial_ends_at, subscription_expires_at, created_at)
         VALUES (?, ?, ?, ?, 'general', ?, ?, 1500, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slug,
        name_ku,
        name_ar,
        name_en,
        phone,
        address,
        subscription_status,
        planName,
        monthly_fee_iqd,
        trialEnds,
        expiresAt,
        now
      );

    const storeId = Number(storeRes.lastInsertRowid);
    db.prepare(
      `INSERT INTO users (store_id, name, email, password_hash, role, phone, created_at)
       VALUES (?, ?, ?, ?, 'owner', ?, ?)`
    ).run(storeId, owner_name, owner_email, hashPassword(owner_password), phone, now);

    if (subscription_status === 'active' && initial_months > 0) {
      db.prepare(
        `INSERT INTO subscription_payments (store_id, months, amount_iqd, payment_method, reference, note, recorded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        storeId,
        initial_months,
        monthly_fee_iqd * initial_months,
        payment_method,
        `INIT-${storeId}`,
        `Initial ${initial_months}-month subscription`,
        req.user.id,
        now
      );
    }

    db.exec('COMMIT');

    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
    res.status(201).json({ store, owner_email });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/stores/:id/renew (Record FIB/FastPay/ZainCash renewal: 1/3/6/12 months)
router.post('/stores/:id/renew', (req, res) => {
  const storeId = Number(req.params.id);
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
  if (!store) {
    return res.status(404).json({ error: 'Store not found' });
  }

  const months = [1, 3, 6, 12].includes(Number(req.body?.months)) ? Number(req.body.months) : 1;
  const allowedMethods = ['fib', 'fastpay', 'zaincash', 'cash'];
  const paymentMethod = allowedMethods.includes(req.body?.payment_method) ? req.body.payment_method : 'fib';
  const amountIqd =
    req.body?.amount_iqd !== undefined && req.body?.amount_iqd !== ''
      ? Math.max(0, roundIqd(req.body.amount_iqd))
      : roundIqd((store.monthly_fee_iqd || 25000) * months);
  const reference = String(req.body?.reference || '').trim();
  const note = String(req.body?.note || '').trim();

  const newExpiry = addMonthsToDateStr(store.subscription_expires_at, months);
  const now = getIraqDateTimeStr();

  try {
    db.exec('BEGIN');
    db.prepare(
      `UPDATE stores
       SET subscription_status = 'active',
           subscription_plan = 'Pro Store',
           subscription_expires_at = ?
       WHERE id = ?`
    ).run(newExpiry, storeId);

    const payRes = db
      .prepare(
        `INSERT INTO subscription_payments (store_id, months, amount_iqd, payment_method, reference, note, recorded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        storeId,
        months,
        amountIqd,
        paymentMethod,
        reference || `${paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
        note || `${months}-month renewal via ${paymentMethod.toUpperCase()}`,
        req.user.id,
        now
      );
    db.exec('COMMIT');

    const updatedStore = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
    const payment = db.prepare('SELECT * FROM subscription_payments WHERE id = ?').get(Number(payRes.lastInsertRowid));
    res.status(201).json({ store: updatedStore, payment });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/stores/:id/status (suspend / activate / trial)
router.patch('/stores/:id/status', (req, res) => {
  const storeId = Number(req.params.id);
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
  if (!store) {
    return res.status(404).json({ error: 'Store not found' });
  }

  const status = String(req.body?.status || '').trim();
  if (!['active', 'suspended', 'trial'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  db.prepare('UPDATE stores SET subscription_status = ? WHERE id = ?').run(status, storeId);
  const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId);
  res.json({ store: updated });
});

export default router;
