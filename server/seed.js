import { db, getIraqDateStr, getIraqDateTimeStr, toIqd } from './db.js';
import { hashPassword } from './auth.js';

function ensureDemoCashier() {
  const existingCashier = db
    .prepare("SELECT id FROM users WHERE lower(email) = 'cashier@dukandesk.krd'")
    .get();
  if (existingCashier) return existingCashier.id;

  const suliMobile = db.prepare("SELECT id FROM stores WHERE slug = 'suli-mobile'").get();
  if (!suliMobile) return null;

  const res = db
    .prepare(
      `INSERT INTO users (store_id, name, email, password_hash, role, phone, is_active, created_at)
       VALUES (?, ?, ?, ?, 'cashier', ?, 1, ?)`
    )
    .run(
      suliMobile.id,
      'Hawar Kamal',
      'cashier@dukandesk.krd',
      hashPassword('demo123'),
      '+9647701524499',
      getIraqDateTimeStr(-10)
    );
  return Number(res.lastInsertRowid);
}

export function seedDatabase() {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (existingUsers.count > 0) {
    ensureDemoCashier();
    return;
  }

  const now = getIraqDateTimeStr();
  const today = getIraqDateStr();
  const yesterday = getIraqDateStr(-1);
  const twoDaysAgo = getIraqDateStr(-2);

  // 1. SaaS Founder Super Admin
  db.prepare(
    `INSERT INTO users (store_id, name, email, password_hash, role, phone, created_at)
     VALUES (NULL, ?, ?, ?, 'super_admin', ?, ?)`
  ).run(
    'Karwan Mustafa',
    'admin@dukandesk.krd',
    hashPassword('admin123'),
    '+9647701000001',
    now
  );

  // 2. Demo Store 1: Suli Mobile & Accessories (Active Pro Plan)
  const store1Res = db
    .prepare(
      `INSERT INTO stores
       (slug, name_ku, name_ar, name_en, category, phone, address, exchange_rate,
        subscription_status, subscription_plan, monthly_fee_iqd, trial_ends_at, subscription_expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'suli-mobile',
      'سولی مۆبایل و ئەکسسوارات',
      'سولي موبايل والاكسسوارات',
      'Suli Mobile & Accessories',
      'electronics',
      '+9647701524410',
      'شەقامی مەولەوی، سلێمانی — Mawlawi St, Sulaymaniyah',
      1500,
      'active',
      'Pro Store',
      30000,
      getIraqDateStr(-15),
      getIraqDateStr(75),
      getIraqDateTimeStr(-45)
    );
  const store1Id = Number(store1Res.lastInsertRowid);

  const user1Res = db
    .prepare(
      `INSERT INTO users (store_id, name, email, password_hash, role, phone, created_at)
       VALUES (?, ?, ?, ?, 'owner', ?, ?)`
    )
    .run(
      store1Id,
      'Rawa Sherzad',
      'mobile@dukandesk.krd',
      hashPassword('demo123'),
      '+9647701524410',
      getIraqDateTimeStr(-45)
    );
  const user1Id = Number(user1Res.lastInsertRowid);

  // Subscription renewal payment for Suli Mobile
  db.prepare(
    `INSERT INTO subscription_payments (store_id, months, amount_iqd, payment_method, reference, note, recorded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    store1Id,
    3,
    90000,
    'fib',
    'FIB-882410',
    '3-month Pro renewal via FIB',
    1,
    getIraqDateTimeStr(-15)
  );

  // Products for Suli Mobile (Mix of USD and IQD items)
  const mobileProducts = [
    ['SM-CHG-20', 'Apple 20W USB-C Adapter (Original)', 'Chargers', 'USD', 11, 16, 18, 5],
    ['SM-CBL-TC', 'Anker Type-C Fast Cable 1.8m', 'Cables', 'USD', 4.5, 8, 26, 6],
    ['SM-PWR-20K', 'Anker PowerCore 20,000mAh', 'Power Banks', 'USD', 22, 32, 4, 5],
    ['SM-AIR-PRO', 'AirPods Pro 2 Silicone Case', 'Cases', 'IQD', 3000, 7000, 32, 8],
    ['SM-GLS-16', 'iPhone 16 Pro Ceramic Screen Glass', 'Protection', 'IQD', 2000, 6000, 3, 10],
    ['SM-SAM-45', 'Samsung 45W Super Fast Charger', 'Chargers', 'USD', 14, 21, 12, 4],
    ['SM-EAR-BL', 'JBL Tune 520BT Wireless Headset', 'Audio', 'USD', 31, 45, 2, 4],
    ['SM-MAG-15', 'MagSafe Clear Case iPhone 15/16', 'Cases', 'IQD', 4500, 10000, 21, 6],
    ['SM-CAR-HL', 'Magnetic Dashboard Car Holder', 'Accessories', 'IQD', 5000, 11000, 14, 5],
    ['SM-SIM-AD', 'USB-C to 3.5mm Audio Adapter', 'Cables', 'IQD', 2500, 5000, 4, 6]
  ];

  const mobileProductIds = {};
  const insertProduct = db.prepare(
    `INSERT INTO products
     (store_id, sku, name, category, currency, cost_price, selling_price, stock_qty, low_stock_threshold, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );

  for (const p of mobileProducts) {
    const res = insertProduct.run(store1Id, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], getIraqDateTimeStr(-30));
    mobileProductIds[p[0]] = {
      id: Number(res.lastInsertRowid),
      sku: p[0],
      name: p[1],
      currency: p[3],
      cost_price: p[4],
      selling_price: p[5]
    };
  }

  // Customers with Qarz for Suli Mobile
  const insertCustomer = db.prepare(
    `INSERT INTO customers (store_id, name, phone, notes, balance_iqd, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const mCust1 = Number(
    insertCustomer.run(store1Id, 'سۆران ئەحمەد — Soran Ahmed', '+9647702345611', 'Regular wholesale buyer (Salim St)', 135000, getIraqDateTimeStr(-20)).lastInsertRowid
  );
  const mCust2 = Number(
    insertCustomer.run(store1Id, 'دانا عومەر — Dana Omar', '+9647503112290', 'Neighbor shop owner', 68000, getIraqDateTimeStr(-14)).lastInsertRowid
  );
  const mCust3 = Number(
    insertCustomer.run(store1Id, 'هێمن کەریم — Hemn Karim', '+9647714098871', 'Pays end of month', 45000, getIraqDateTimeStr(-10)).lastInsertRowid
  );
  const mCust4 = Number(
    insertCustomer.run(store1Id, 'تارا محەمەد — Tara Mohammed', '+9647709981204', 'VIP customer', 0, getIraqDateTimeStr(-8)).lastInsertRowid
  );

  // Qarz history for Suli Mobile
  const insertQarz = db.prepare(
    `INSERT INTO qarz_transactions (store_id, customer_id, type, amount_iqd, payment_method, sale_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertQarz.run(store1Id, mCust1, 'debt', 185000, 'qarz', null, 'Chargers & power banks on credit', getIraqDateTimeStr(-6));
  insertQarz.run(store1Id, mCust1, 'repayment', 50000, 'fib', null, 'Partial payment via FIB', getIraqDateTimeStr(-2));
  insertQarz.run(store1Id, mCust2, 'debt', 98000, 'qarz', null, 'JBL Headset + cables', getIraqDateTimeStr(-5));
  insertQarz.run(store1Id, mCust2, 'repayment', 30000, 'cash', null, 'Cash repayment in store', getIraqDateTimeStr(0, -3));
  insertQarz.run(store1Id, mCust3, 'debt', 45000, 'qarz', null, 'Accessories bundle', getIraqDateTimeStr(-3));

  // Helper to insert seeded sale
  function addSeedSale(storeId, userId, sellerName, rate, receiptNo, items, discountIqd, paymentMethod, customer, createdAt, paidOverride = null) {
    let subtotal = 0;
    let costTotal = 0;
    const prepared = items.map(({ prod, qty }) => {
      const unitPrice = toIqd(prod.selling_price, prod.currency, rate);
      const unitCost = toIqd(prod.cost_price, prod.currency, rate);
      const lineTotal = unitPrice * qty;
      const lineCost = unitCost * qty;
      subtotal += lineTotal;
      costTotal += lineCost;
      return { prod, qty, unitPrice, unitCost, lineTotal, lineProfit: lineTotal - lineCost };
    });
    const total = Math.max(0, subtotal - discountIqd);
    const profit = total - costTotal;
    const paid = paidOverride !== null ? paidOverride : paymentMethod === 'qarz' ? 0 : total;
    const debtAdded = Math.max(0, total - paid);

    const sRes = db
      .prepare(
        `INSERT INTO sales
         (store_id, receipt_no, customer_id, customer_name, customer_phone,
          subtotal_iqd, discount_iqd, total_iqd, cost_total_iqd, profit_iqd,
          paid_iqd, debt_added_iqd, payment_method, exchange_rate_used, notes, created_by, sold_by_user_id, sold_by_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)`
      )
      .run(
        storeId,
        receiptNo,
        customer ? customer.id : null,
        customer ? customer.name : '',
        customer ? customer.phone : '',
        subtotal,
        discountIqd,
        total,
        costTotal,
        profit,
        paid,
        debtAdded,
        paymentMethod,
        rate,
        userId,
        userId,
        sellerName || '',
        createdAt
      );
    const saleId = Number(sRes.lastInsertRowid);
    const insItem = db.prepare(
      `INSERT INTO sale_items
       (sale_id, product_id, product_name, sku, qty, unit_price_iqd, unit_cost_iqd, line_total_iqd, line_profit_iqd, original_currency, original_unit_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const row of prepared) {
      insItem.run(
        saleId,
        row.prod.id,
        row.prod.name,
        row.prod.sku,
        row.qty,
        row.unitPrice,
        row.unitCost,
        row.lineTotal,
        row.lineProfit,
        row.prod.currency,
        row.prod.selling_price
      );
    }
    return saleId;
  }

  const cashier1Id = ensureDemoCashier();

  // Seed today's & recent sales for Suli Mobile
  addSeedSale(
    store1Id, user1Id, 'Rawa Sherzad', 1500, 'DD-1001',
    [{ prod: mobileProductIds['SM-CHG-20'], qty: 2 }, { prod: mobileProductIds['SM-GLS-16'], qty: 2 }],
    2000, 'cash', null, `${today} 10:15:00`
  );
  addSeedSale(
    store1Id, cashier1Id || user1Id, 'Hawar Kamal', 1500, 'DD-1002',
    [{ prod: mobileProductIds['SM-PWR-20K'], qty: 1 }, { prod: mobileProductIds['SM-CBL-TC'], qty: 2 }],
    0, 'fib', { id: mCust4, name: 'تارا محەمەد — Tara Mohammed', phone: '+9647709981204' }, `${today} 12:40:00`
  );
  addSeedSale(
    store1Id, cashier1Id || user1Id, 'Hawar Kamal', 1500, 'DD-1003',
    [{ prod: mobileProductIds['SM-EAR-BL'], qty: 1 }, { prod: mobileProductIds['SM-MAG-15'], qty: 1 }],
    2500, 'fastpay', null, `${today} 15:20:00`
  );
  addSeedSale(
    store1Id, user1Id, 'Rawa Sherzad', 1500, 'DD-0998',
    [{ prod: mobileProductIds['SM-SAM-45'], qty: 2 }, { prod: mobileProductIds['SM-AIR-PRO'], qty: 3 }],
    0, 'cash', null, `${yesterday} 16:05:00`
  );

  // Expenses for Suli Mobile
  const insertExpense = db.prepare(
    `INSERT INTO expenses (store_id, category, description, amount_iqd, payment_method, expense_date, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertExpense.run(store1Id, 'generator', 'مۆلیدەی گەڕەک — Neighborhood Generator (Ampere fee)', 15000, 'cash', today, `${today} 09:30:00`);
  insertExpense.run(store1Id, 'supplies', 'چا و خواردنەوە بۆ میوان — Tea & shop supplies', 5000, 'cash', today, `${today} 11:00:00`);
  insertExpense.run(store1Id, 'rent', 'بەشێک لە کرێی دووکان — Partial shop rent', 150000, 'fib', twoDaysAgo, `${twoDaysAgo} 14:00:00`);

  // 3. Demo Store 2: Bakhtiari Mini Market (Active 14-day Trial)
  const store2Res = db
    .prepare(
      `INSERT INTO stores
       (slug, name_ku, name_ar, name_en, category, phone, address, exchange_rate,
        subscription_status, subscription_plan, monthly_fee_iqd, trial_ends_at, subscription_expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'bakhtiari-market',
      'مینی مارکێتی بەختیاری',
      'ميني ماركت بختياري',
      'Bakhtiari Mini Market',
      'grocery',
      '+9647704891122',
      'گەڕەکی بەختیاری، سلێمانی — Bakhtiari Quarter, Sulaymaniyah',
      1500,
      'trial',
      '14-Day Free Trial',
      25000,
      getIraqDateStr(10),
      getIraqDateStr(10),
      getIraqDateTimeStr(-4)
    );
  const store2Id = Number(store2Res.lastInsertRowid);

  const user2Res = db
    .prepare(
      `INSERT INTO users (store_id, name, email, password_hash, role, phone, created_at)
       VALUES (?, ?, ?, ?, 'owner', ?, ?)`
    )
    .run(
      store2Id,
      'Shwan Jalal',
      'market@dukandesk.krd',
      hashPassword('demo123'),
      '+9647704891122',
      getIraqDateTimeStr(-4)
    );
  const user2Id = Number(user2Res.lastInsertRowid);

  const marketProducts = [
    ['BM-TEA-500', 'چای مەحموود ٥٠٠ گرام — Mahmood Tea 500g', 'Grocery', 'IQD', 5250, 6500, 24, 6],
    ['BM-RIC-5K', 'برنجی بەسمەتی ٥ کیلۆ — Basmati Rice 5kg', 'Grocery', 'IQD', 11000, 13500, 14, 5],
    ['BM-OIL-1L', 'ڕۆنی شل ١ لیتر — Cooking Oil 1L', 'Grocery', 'IQD', 2250, 3000, 4, 8],
    ['BM-YOG-1K', 'ماستی خۆماڵی شارەزوور — Local Kurdish Yogurt 1kg', 'Dairy', 'IQD', 1750, 2500, 18, 6],
    ['BM-WTR-12', 'ئاوی خواردنەوە سێت ١٢ دانە — Water Pack 12x500ml', 'Drinks', 'IQD', 1500, 2250, 30, 10],
    ['BM-COF-31', 'نێسکافێ ٣ لە ١ پاکەت — Nescafe 3in1 Box', 'Drinks', 'IQD', 4000, 5500, 3, 6],
    ['BM-EGG-30', 'هێلکە تەبەق ٣٠ دانە — Egg Tray 30pcs', 'Dairy', 'IQD', 4750, 6000, 9, 5],
    ['BM-SUG-2K', 'شەکر ٢ کیلۆ — White Sugar 2kg', 'Grocery', 'IQD', 2500, 3250, 22, 6],
    ['BM-CLN-1L', 'تایت و پاککەرەوە — Dish Soap 1L', 'Household', 'IQD', 1500, 2250, 15, 5],
    ['BM-SNK-CH', 'چپسی پەتاتە — Family Potato Chips', 'Snacks', 'IQD', 750, 1250, 2, 10]
  ];

  const marketProductIds = {};
  for (const p of marketProducts) {
    const res = insertProduct.run(store2Id, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], getIraqDateTimeStr(-4));
    marketProductIds[p[0]] = {
      id: Number(res.lastInsertRowid),
      sku: p[0],
      name: p[1],
      currency: p[3],
      cost_price: p[4],
      selling_price: p[5]
    };
  }

  const gCust1 = Number(
    insertCustomer.run(store2Id, 'کاک ئازاد — Kak Azad', '+9647705567788', 'House #14 Bakhtiari', 82500, getIraqDateTimeStr(-4)).lastInsertRowid
  );
  const gCust2 = Number(
    insertCustomer.run(store2Id, 'خاتوو نەسرین — Mrs. Nasrin', '+9647506678899', 'Monthly grocery tab', 41000, getIraqDateTimeStr(-3)).lastInsertRowid
  );
  const gCust3 = Number(
    insertCustomer.run(store2Id, 'بەرزان حەسەن — Barzan Hassan', '+9647712233445', 'Opposite mosque', 26500, getIraqDateTimeStr(-2)).lastInsertRowid
  );

  insertQarz.run(store2Id, gCust1, 'debt', 102500, 'qarz', null, 'Weekly household groceries', getIraqDateTimeStr(-3));
  insertQarz.run(store2Id, gCust1, 'repayment', 20000, 'cash', null, 'Paid cash at counter', getIraqDateTimeStr(-1));
  insertQarz.run(store2Id, gCust2, 'debt', 41000, 'qarz', null, 'Rice, oil & tea', getIraqDateTimeStr(-2));
  insertQarz.run(store2Id, gCust3, 'debt', 26500, 'qarz', null, 'Dairy & drinks', getIraqDateTimeStr(-1));

  addSeedSale(
    store2Id, user2Id, 'Shwan Jalal', 1500, 'DD-2001',
    [{ prod: marketProductIds['BM-TEA-500'], qty: 2 }, { prod: marketProductIds['BM-RIC-5K'], qty: 1 }, { prod: marketProductIds['BM-YOG-1K'], qty: 2 }],
    500, 'cash', null, `${today} 08:50:00`
  );
  addSeedSale(
    store2Id, user2Id, 'Shwan Jalal', 1500, 'DD-2002',
    [{ prod: marketProductIds['BM-EGG-30'], qty: 2 }, { prod: marketProductIds['BM-WTR-12'], qty: 3 }, { prod: marketProductIds['BM-OIL-1L'], qty: 2 }],
    0, 'zaincash', null, `${today} 11:35:00`
  );
  addSeedSale(
    store2Id, user2Id, 'Shwan Jalal', 1500, 'DD-2003',
    [{ prod: marketProductIds['BM-COF-31'], qty: 2 }, { prod: marketProductIds['BM-SUG-2K'], qty: 2 }],
    0, 'cash', null, `${today} 14:15:00`
  );

  insertExpense.run(store2Id, 'generator', 'مۆلیدەی ساردکەرەوەکان — Fridge generator fee', 10000, 'cash', today, `${today} 08:15:00`);
  insertExpense.run(store2Id, 'supplies', 'کیسەی نایلۆن — Plastic shopping bags', 3000, 'cash', today, `${today} 10:20:00`);

  // 4. Extra Active Store for realistic Super Admin MRR tracking
  const store3Res = db
    .prepare(
      `INSERT INTO stores
       (slug, name_ku, name_ar, name_en, category, phone, address, exchange_rate,
        subscription_status, subscription_plan, monthly_fee_iqd, trial_ends_at, subscription_expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'raparin-pharmacy-cosmetics',
      'کۆزمەتیک و عەتری ڕاپەڕین',
      'كوزمتك وعطور رابرين',
      'Raparin Cosmetics & Perfumes',
      'cosmetics',
      '+9647708812233',
      'ڕاپەڕین، سلێمانی — Raparin, Sulaymaniyah',
      1500,
      'active',
      'Pro Store',
      25000,
      getIraqDateStr(-25),
      getIraqDateStr(20),
      getIraqDateTimeStr(-40)
    );
  const store3Id = Number(store3Res.lastInsertRowid);

  db.prepare(
    `INSERT INTO users (store_id, name, email, password_hash, role, phone, created_at)
     VALUES (?, ?, ?, ?, 'owner', ?, ?)`
  ).run(
    store3Id,
    'Lana Fariq',
    'raparin@dukandesk.krd',
    hashPassword('demo123'),
    '+9647708812233',
    getIraqDateTimeStr(-40)
  );

  db.prepare(
    `INSERT INTO subscription_payments (store_id, months, amount_iqd, payment_method, reference, note, recorded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    store3Id,
    1,
    25000,
    'fastpay',
    'FP-554092',
    '1-month Pro renewal via FastPay',
    1,
    getIraqDateTimeStr(-10)
  );
}
