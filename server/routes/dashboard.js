import express from 'express';
import { db, getIraqDateStr } from '../db.js';
import { isCashier, requireAuth, requireStoreContext } from '../auth.js';

const router = express.Router();

router.use(requireAuth, requireStoreContext);

// GET /api/dashboard
router.get('/', (req, res) => {
  const storeId = req.store.id;
  const today = getIraqDateStr();
  const cashierMode = isCashier(req.user);

  // Today's sales aggregates
  const todaySalesAgg = db
    .prepare(
      `SELECT
         COUNT(*) as sales_count,
         COALESCE(SUM(total_iqd), 0) as total_sales_iqd,
         COALESCE(SUM(profit_iqd), 0) as gross_profit_iqd,
         COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN paid_iqd ELSE 0 END), 0) as cash_sales_iqd,
         COALESCE(SUM(CASE WHEN payment_method = 'qarz' THEN paid_iqd ELSE 0 END), 0) as qarz_partial_cash_iqd,
         COALESCE(SUM(CASE WHEN payment_method IN ('fib', 'fastpay', 'zaincash') THEN paid_iqd ELSE 0 END), 0) as digital_sales_iqd
       FROM sales
       WHERE store_id = ? AND substr(created_at, 1, 10) = ?`
    )
    .get(storeId, today);

  // Today's expenses
  const todayExpensesAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(amount_iqd), 0) as total_expenses_iqd,
         COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN amount_iqd ELSE 0 END), 0) as cash_expenses_iqd
       FROM expenses
       WHERE store_id = ? AND expense_date = ?`
    )
    .get(storeId, today);

  // Today's cash Qarz repayments
  const todayQarzRepay = db
    .prepare(
      `SELECT
         COALESCE(SUM(amount_iqd), 0) as total_repayments_iqd,
         COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN amount_iqd ELSE 0 END), 0) as cash_repayments_iqd
       FROM qarz_transactions
       WHERE store_id = ? AND type = 'repayment' AND substr(created_at, 1, 10) = ?`
    )
    .get(storeId, today);

  // Total customer Qarz across store
  const qarzTotal = db
    .prepare('SELECT COALESCE(SUM(balance_iqd), 0) as total_qarz_iqd, COUNT(*) as debtor_count FROM customers WHERE store_id = ? AND balance_iqd > 0')
    .get(storeId);

  // Low-stock products
  let lowStockProducts = db
    .prepare(
      `SELECT * FROM products
       WHERE store_id = ? AND is_active = 1 AND stock_qty <= low_stock_threshold
       ORDER BY stock_qty ASC, name ASC
       LIMIT 12`
    )
    .all(storeId);

  // Top debtors
  const topDebtors = db
    .prepare(
      `SELECT * FROM customers
       WHERE store_id = ? AND balance_iqd > 0
       ORDER BY balance_iqd DESC
       LIMIT 8`
    )
    .all(storeId);

  // Recent sales
  let recentSales = db
    .prepare(
      `SELECT id, receipt_no, customer_name, total_iqd, cost_total_iqd, profit_iqd, payment_method, sold_by_user_id, sold_by_name, created_at
       FROM sales
       WHERE store_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 6`
    )
    .all(storeId);

  const todaySalesIqd = Number(todaySalesAgg.total_sales_iqd) || 0;
  const todayGrossProfitIqd = Number(todaySalesAgg.gross_profit_iqd) || 0;
  const todayExpensesIqd = Number(todayExpensesAgg.total_expenses_iqd) || 0;
  const todayNetProfitIqd = todayGrossProfitIqd - todayExpensesIqd;

  const cashInDrawerIqd =
    (Number(todaySalesAgg.cash_sales_iqd) || 0) +
    (Number(todaySalesAgg.qarz_partial_cash_iqd) || 0) +
    (Number(todayQarzRepay.cash_repayments_iqd) || 0) -
    (Number(todayExpensesAgg.cash_expenses_iqd) || 0);

  if (cashierMode) {
    lowStockProducts = lowStockProducts.map(({ cost_price, ...safe }) => safe);
    recentSales = recentSales.map(({ cost_total_iqd, profit_iqd, ...safe }) => safe);

    return res.json({
      today,
      exchange_rate: req.store.exchange_rate,
      metrics: {
        today_sales_iqd: todaySalesIqd,
        today_sales_count: Number(todaySalesAgg.sales_count) || 0,
        digital_sales_iqd: Number(todaySalesAgg.digital_sales_iqd) || 0,
        today_qarz_repayments_iqd: Number(todayQarzRepay.total_repayments_iqd) || 0,
        total_qarz_iqd: Number(qarzTotal.total_qarz_iqd) || 0,
        debtor_count: Number(qarzTotal.debtor_count) || 0
      },
      low_stock_products: lowStockProducts,
      top_debtors: topDebtors,
      recent_sales: recentSales
    });
  }

  res.json({
    today,
    exchange_rate: req.store.exchange_rate,
    metrics: {
      today_sales_iqd: todaySalesIqd,
      today_sales_count: Number(todaySalesAgg.sales_count) || 0,
      today_gross_profit_iqd: todayGrossProfitIqd,
      today_expenses_iqd: todayExpensesIqd,
      today_net_profit_iqd: todayNetProfitIqd,
      cash_in_drawer_iqd: cashInDrawerIqd,
      digital_sales_iqd: Number(todaySalesAgg.digital_sales_iqd) || 0,
      today_qarz_repayments_iqd: Number(todayQarzRepay.total_repayments_iqd) || 0,
      total_qarz_iqd: Number(qarzTotal.total_qarz_iqd) || 0,
      debtor_count: Number(qarzTotal.debtor_count) || 0
    },
    low_stock_products: lowStockProducts,
    top_debtors: topDebtors,
    recent_sales: recentSales
  });
});

export default router;
