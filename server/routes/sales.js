import express from 'express';
import { db, getIraqDateStr, getIraqDateTimeStr, roundIqd, toIqd } from '../db.js';
import { isCashier, requireAuth, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext);

function sanitizeSaleForUser(sale, user) {
  if (!isCashier(user)) return sale;
  const { cost_total_iqd, profit_iqd, ...safeSale } = sale;
  if (Array.isArray(safeSale.items)) {
    safeSale.items = safeSale.items.map(({ unit_cost_iqd, line_profit_iqd, ...safeItem }) => safeItem);
  }
  return safeSale;
}

// GET /api/sales
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 100));
  const todayOnly = req.query.today === '1' || req.query.today === 'true';

  let sales;
  if (todayOnly) {
    const today = getIraqDateStr();
    sales = db
      .prepare(
        `SELECT * FROM sales
         WHERE store_id = ? AND substr(created_at, 1, 10) = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(req.store.id, today, limit);
  } else {
    sales = db
      .prepare(
        `SELECT * FROM sales
         WHERE store_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(req.store.id, limit);
  }

  if (q) {
    sales = sales.filter(
      (s) =>
        s.receipt_no.toLowerCase().includes(q) ||
        (s.customer_name || '').toLowerCase().includes(q) ||
        (s.sold_by_name || '').toLowerCase().includes(q) ||
        s.payment_method.toLowerCase().includes(q)
    );
  }

  const getItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC');
  const enriched = sales.map((s) =>
    sanitizeSaleForUser(
      {
        ...s,
        items: getItems.all(s.id)
      },
      req.user
    )
  );

  res.json({ sales: enriched, exchange_rate: req.store.exchange_rate });
});

// GET /api/sales/:id
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const sale = db.prepare('SELECT * FROM sales WHERE id = ? AND store_id = ?').get(id, req.store.id);
  if (!sale) {
    return res.status(404).json({ error: 'Sale not found' });
  }
  const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC').all(id);
  res.json({ sale: sanitizeSaleForUser({ ...sale, items }, req.user), store: req.store });
});

// POST /api/sales (Fast POS Checkout)
router.post('/', (req, res) => {
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const discountIqd = Math.max(0, roundIqd(req.body?.discount_iqd || 0));
  const allowedMethods = ['cash', 'fib', 'fastpay', 'zaincash', 'qarz'];
  const paymentMethod = allowedMethods.includes(req.body?.payment_method) ? req.body.payment_method : 'cash';
  const customerId = req.body?.customer_id ? Number(req.body.customer_id) : null;
  const notes = String(req.body?.notes || '').trim();
  const paidInput = req.body?.paid_iqd !== undefined && req.body?.paid_iqd !== '' ? roundIqd(req.body.paid_iqd) : null;

  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Cart cannot be empty' });
  }

  let customer = null;
  if (customerId) {
    customer = db.prepare('SELECT * FROM customers WHERE id = ? AND store_id = ?').get(customerId, req.store.id);
    if (!customer) {
      return res.status(404).json({ error: 'Selected customer not found' });
    }
  }

  if (paymentMethod === 'qarz' && !customer) {
    return res.status(400).json({ error: 'CUSTOMER_REQUIRED_FOR_QARZ' });
  }

  const rate = Number(req.store.exchange_rate) || 1500;
  const preparedItems = [];
  let subtotalIqd = 0;
  let costTotalIqd = 0;

  for (const item of rawItems) {
    const productId = Number(item.product_id);
    const qty = Math.floor(Number(item.qty) || 0);
    if (!productId || qty <= 0) {
      return res.status(400).json({ error: 'Invalid cart item quantity' });
    }

    const product = db
      .prepare('SELECT * FROM products WHERE id = ? AND store_id = ? AND is_active = 1')
      .get(productId, req.store.id);
    if (!product) {
      return res.status(404).json({ error: `Product #${productId} not found` });
    }
    if (product.stock_qty < qty) {
      return res.status(400).json({ error: `Insufficient stock for ${product.name} (available: ${product.stock_qty})` });
    }

    const unitPriceIqd = toIqd(product.selling_price, product.currency, rate);
    const unitCostIqd = toIqd(product.cost_price, product.currency, rate);
    const lineTotalIqd = unitPriceIqd * qty;
    const lineCostIqd = unitCostIqd * qty;
    const lineProfitIqd = lineTotalIqd - lineCostIqd;

    subtotalIqd += lineTotalIqd;
    costTotalIqd += lineCostIqd;
    preparedItems.push({
      product,
      qty,
      unitPriceIqd,
      unitCostIqd,
      lineTotalIqd,
      lineProfitIqd
    });
  }

  const effectiveDiscount = Math.min(discountIqd, subtotalIqd);
  const totalIqd = Math.max(0, subtotalIqd - effectiveDiscount);
  const profitIqd = totalIqd - costTotalIqd;

  let paidIqd = totalIqd;
  let debtAddedIqd = 0;

  if (paymentMethod === 'qarz') {
    paidIqd = paidInput !== null ? Math.min(totalIqd, Math.max(0, paidInput)) : 0;
    debtAddedIqd = Math.max(0, totalIqd - paidIqd);
  }

  const now = getIraqDateTimeStr();
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM sales WHERE store_id = ?').get(req.store.id);
  const receiptNo = `DD-${req.store.id}${String((countRow.cnt || 0) + 1001)}`;

  try {
    db.exec('BEGIN');

    const saleRes = db
      .prepare(
        `INSERT INTO sales
         (store_id, receipt_no, customer_id, customer_name, customer_phone,
          subtotal_iqd, discount_iqd, total_iqd, cost_total_iqd, profit_iqd,
          paid_iqd, debt_added_iqd, payment_method, exchange_rate_used, notes, created_by, sold_by_user_id, sold_by_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.store.id,
        receiptNo,
        customer ? customer.id : null,
        customer ? customer.name : String(req.body?.customer_name || '').trim(),
        customer ? customer.phone : String(req.body?.customer_phone || '').trim(),
        subtotalIqd,
        effectiveDiscount,
        totalIqd,
        costTotalIqd,
        profitIqd,
        paidIqd,
        debtAddedIqd,
        paymentMethod,
        rate,
        notes,
        req.user.id,
        req.user.id,
        req.user.name || '',
        now
      );

    const saleId = Number(saleRes.lastInsertRowid);

    const insertItem = db.prepare(
      `INSERT INTO sale_items
       (sale_id, product_id, product_name, sku, qty, unit_price_iqd, unit_cost_iqd, line_total_iqd, line_profit_iqd, original_currency, original_unit_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const deductStock = db.prepare(
      'UPDATE products SET stock_qty = MAX(0, stock_qty - ?) WHERE id = ? AND store_id = ?'
    );

    for (const row of preparedItems) {
      insertItem.run(
        saleId,
        row.product.id,
        row.product.name,
        row.product.sku,
        row.qty,
        row.unitPriceIqd,
        row.unitCostIqd,
        row.lineTotalIqd,
        row.lineProfitIqd,
        row.product.currency,
        row.product.selling_price
      );
      deductStock.run(row.qty, row.product.id, req.store.id);
    }

    if (debtAddedIqd > 0 && customer) {
      db.prepare('UPDATE customers SET balance_iqd = balance_iqd + ? WHERE id = ? AND store_id = ?').run(
        debtAddedIqd,
        customer.id,
        req.store.id
      );
      db.prepare(
        `INSERT INTO qarz_transactions (store_id, customer_id, type, amount_iqd, payment_method, sale_id, note, created_at)
         VALUES (?, ?, 'debt', ?, 'qarz', ?, ?, ?)`
      ).run(req.store.id, customer.id, debtAddedIqd, saleId, `POS Receipt ${receiptNo}`, now);
    }

    db.exec('COMMIT');

    const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
    const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id ASC').all(saleId);
    const updatedCustomer = customer ? db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id) : null;

    res.status(201).json({
      sale: sanitizeSaleForUser({ ...sale, items }, req.user),
      customer: updatedCustomer
    });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(500).json({ error: err.message || 'Checkout failed' });
  }
});

export default router;
