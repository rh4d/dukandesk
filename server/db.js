import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = process.env.DB_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const DB_PATH = path.join(dataDir, 'dukandesk.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

/**
 * Returns current date/time in Iraq / Kurdistan time (UTC+3).
 */
export function getIraqDate(offsetDays = 0, offsetHours = 0) {
  const now = new Date();
  const iraqMs = now.getTime() + 3 * 60 * 60 * 1000 + offsetDays * 86400000 + offsetHours * 3600000;
  return new Date(iraqMs);
}

export function getIraqDateStr(offsetDays = 0) {
  return getIraqDate(offsetDays).toISOString().slice(0, 10);
}

export function getIraqDateTimeStr(offsetDays = 0, offsetHours = 0) {
  return getIraqDate(offsetDays, offsetHours).toISOString().replace('T', ' ').slice(0, 19);
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name_ku TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      exchange_rate REAL NOT NULL DEFAULT 1500,
      subscription_status TEXT NOT NULL DEFAULT 'trial',
      subscription_plan TEXT NOT NULL DEFAULT 'Pro Store',
      monthly_fee_iqd INTEGER NOT NULL DEFAULT 25000,
      trial_ends_at TEXT,
      subscription_expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'store_owner',
      phone TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      currency TEXT NOT NULL DEFAULT 'IQD',
      cost_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      low_stock_threshold INTEGER NOT NULL DEFAULT 5,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      balance_iqd INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      receipt_no TEXT NOT NULL,
      customer_id INTEGER,
      customer_name TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      subtotal_iqd INTEGER NOT NULL DEFAULT 0,
      discount_iqd INTEGER NOT NULL DEFAULT 0,
      total_iqd INTEGER NOT NULL DEFAULT 0,
      cost_total_iqd INTEGER NOT NULL DEFAULT 0,
      profit_iqd INTEGER NOT NULL DEFAULT 0,
      paid_iqd INTEGER NOT NULL DEFAULT 0,
      debt_added_iqd INTEGER NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      exchange_rate_used REAL NOT NULL DEFAULT 1500,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER,
      sold_by_user_id INTEGER,
      sold_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      qty INTEGER NOT NULL,
      unit_price_iqd INTEGER NOT NULL,
      unit_cost_iqd INTEGER NOT NULL,
      line_total_iqd INTEGER NOT NULL,
      line_profit_iqd INTEGER NOT NULL,
      original_currency TEXT NOT NULL DEFAULT 'IQD',
      original_unit_price REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS qarz_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount_iqd INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'qarz',
      sale_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      amount_iqd INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      expense_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subscription_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      months INTEGER NOT NULL,
      amount_iqd INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      reference TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      recorded_by INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
    CREATE INDEX IF NOT EXISTS idx_customers_store ON customers(store_id);
    CREATE INDEX IF NOT EXISTS idx_sales_store_created ON sales(store_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_qarz_customer ON qarz_transactions(customer_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_store_date ON expenses(store_id, expense_date);
  `);

  // Safe migrations for existing SQLite databases
  const ensureColumn = (table, column, definition) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  ensureColumn('users', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('sales', 'sold_by_user_id', 'INTEGER');
  ensureColumn('sales', 'sold_by_name', "TEXT NOT NULL DEFAULT ''");

  // Backfill sold_by_user_id and sold_by_name for existing sales records
  db.exec(`
    UPDATE sales
    SET sold_by_user_id = COALESCE(sold_by_user_id, created_by),
        sold_by_name = COALESCE(
          NULLIF(sold_by_name, ''),
          (SELECT u.name FROM users u WHERE u.id = COALESCE(sales.sold_by_user_id, sales.created_by)),
          ''
        )
    WHERE sold_by_user_id IS NULL OR sold_by_name = '';
  `);
}

export function roundIqd(val) {
  return Math.round(Number(val) || 0);
}

export function toIqd(price, currency, exchangeRate) {
  const num = Number(price) || 0;
  if (currency === 'USD') {
    return roundIqd(num * (Number(exchangeRate) || 1500));
  }
  return roundIqd(num);
}
