import express from 'express';
import { db, getIraqDateTimeStr } from '../db.js';
import { isCashier, requireAuth, requireOwnerOrAdmin, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext);

// GET /api/products
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();

  let rows = db
    .prepare(
      `SELECT * FROM products
       WHERE store_id = ? AND is_active = 1
       ORDER BY id DESC`
    )
    .all(req.store.id);

  if (q) {
    rows = rows.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }
  if (category && category !== 'all') {
    rows = rows.filter((p) => p.category === category);
  }

  if (isCashier(req.user)) {
    rows = rows.map(({ cost_price, ...safeProduct }) => safeProduct);
  }

  res.json({ products: rows, exchange_rate: req.store.exchange_rate });
});

// POST /api/products
router.post('/', requireOwnerOrAdmin, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const sku = String(req.body?.sku || '').trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`;
  const category = String(req.body?.category || 'General').trim() || 'General';
  const currency = req.body?.currency === 'USD' ? 'USD' : 'IQD';
  const cost_price = Number(req.body?.cost_price) || 0;
  const selling_price = Number(req.body?.selling_price) || 0;
  const stock_qty = Math.max(0, Math.floor(Number(req.body?.stock_qty) || 0));
  const low_stock_threshold = Math.max(0, Math.floor(Number(req.body?.low_stock_threshold ?? 5)));

  if (!name) {
    return res.status(400).json({ error: 'Product name is required' });
  }
  if (selling_price < 0 || cost_price < 0) {
    return res.status(400).json({ error: 'Prices must be non-negative' });
  }

  const now = getIraqDateTimeStr();
  const result = db
    .prepare(
      `INSERT INTO products
       (store_id, sku, name, category, currency, cost_price, selling_price, stock_qty, low_stock_threshold, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(req.store.id, sku, name, category, currency, cost_price, selling_price, stock_qty, low_stock_threshold, now);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ product });
});

// PATCH /api/products/:id
router.patch('/:id', requireOwnerOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM products WHERE id = ? AND store_id = ? AND is_active = 1')
    .get(id, req.store.id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found' });
  }

  const name = String(req.body?.name ?? existing.name).trim();
  const sku = String(req.body?.sku ?? existing.sku).trim();
  const category = String(req.body?.category ?? existing.category).trim() || 'General';
  const currency = req.body?.currency === 'USD' ? 'USD' : req.body?.currency === 'IQD' ? 'IQD' : existing.currency;
  const cost_price = req.body?.cost_price !== undefined ? Number(req.body.cost_price) : existing.cost_price;
  const selling_price = req.body?.selling_price !== undefined ? Number(req.body.selling_price) : existing.selling_price;
  const stock_qty = req.body?.stock_qty !== undefined ? Math.max(0, Math.floor(Number(req.body.stock_qty))) : existing.stock_qty;
  const low_stock_threshold =
    req.body?.low_stock_threshold !== undefined
      ? Math.max(0, Math.floor(Number(req.body.low_stock_threshold)))
      : existing.low_stock_threshold;

  db.prepare(
    `UPDATE products
     SET name = ?, sku = ?, category = ?, currency = ?, cost_price = ?, selling_price = ?, stock_qty = ?, low_stock_threshold = ?
     WHERE id = ? AND store_id = ?`
  ).run(name, sku, category, currency, cost_price, selling_price, stock_qty, low_stock_threshold, id, req.store.id);

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product });
});

// POST /api/products/:id/restock
router.post('/:id/restock', requireOwnerOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const qty = Math.floor(Number(req.body?.qty ?? 10));
  if (!Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ error: 'Restock quantity must be positive' });
  }

  const existing = db
    .prepare('SELECT * FROM products WHERE id = ? AND store_id = ? AND is_active = 1')
    .get(id, req.store.id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found' });
  }

  db.prepare('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ? AND store_id = ?').run(qty, id, req.store.id);
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product });
});

// DELETE /api/products/:id
router.delete('/:id', requireOwnerOrAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM products WHERE id = ? AND store_id = ?')
    .get(id, req.store.id);
  if (!existing) {
    return res.status(404).json({ error: 'Product not found' });
  }

  db.prepare('UPDATE products SET is_active = 0 WHERE id = ? AND store_id = ?').run(id, req.store.id);
  res.json({ deleted: true, id });
});

export default router;
