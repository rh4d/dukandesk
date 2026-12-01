import { buildWhatsAppUrl, formatIqd, formatUsd, iqdToUsd } from './format.js';

export function buildReceiptWhatsAppUrl({ sale, store, phone, lang = 'ku' }) {
  const rate = sale.exchange_rate_used || store?.exchange_rate || 1500;
  const storeName =
    lang === 'ku'
      ? store?.name_ku || store?.name_en || 'DukanDesk'
      : lang === 'ar'
      ? store?.name_ar || store?.name_en || 'DukanDesk'
      : store?.name_en || store?.name_ku || 'DukanDesk';

  const iqdLabel = lang === 'en' ? 'IQD' : 'د.ع';
  const itemsLines = (sale.items || [])
    .map((it) => `• ${it.product_name} × ${it.qty} = ${formatIqd(it.line_total_iqd, iqdLabel)}`)
    .join('\n');

  const usdEq = formatUsd(iqdToUsd(sale.total_iqd, rate));
  let msg = '';

  if (lang === 'ku') {
    msg = [
      `🧾 *${storeName}*`,
      `وەسڵی ژمارە: ${sale.receipt_no}`,
      `بەروار: ${String(sale.created_at || '').slice(0, 16)}`,
      sale.sold_by_name ? `کاشێر: ${sale.sold_by_name}` : null,
      sale.customer_name ? `کڕیار: ${sale.customer_name}` : null,
      '──────────',
      itemsLines,
      '──────────',
      sale.discount_iqd > 0 ? `داشکاندن: -${formatIqd(sale.discount_iqd, iqdLabel)}` : null,
      `*کۆی گشتی: ${formatIqd(sale.total_iqd, iqdLabel)} (${usdEq})*`,
      sale.debt_added_iqd > 0
        ? `خرایە سەر قەرز: ${formatIqd(sale.debt_added_iqd, iqdLabel)}`
        : `شێوازی پارەدان: ${String(sale.payment_method || '').toUpperCase()}`,
      '',
      'سوپاس بۆ کڕینەکەتان! 🙏'
    ]
      .filter(Boolean)
      .join('\n');
  } else if (lang === 'ar') {
    msg = [
      `🧾 *${storeName}*`,
      `رقم الوصل: ${sale.receipt_no}`,
      `التاريخ: ${String(sale.created_at || '').slice(0, 16)}`,
      sale.sold_by_name ? `الكاشير: ${sale.sold_by_name}` : null,
      sale.customer_name ? `العميل: ${sale.customer_name}` : null,
      '──────────',
      itemsLines,
      '──────────',
      sale.discount_iqd > 0 ? `الخصم: -${formatIqd(sale.discount_iqd, iqdLabel)}` : null,
      `*الإجمالي: ${formatIqd(sale.total_iqd, iqdLabel)} (${usdEq})*`,
      sale.debt_added_iqd > 0
        ? `مضاف إلى الدين: ${formatIqd(sale.debt_added_iqd, iqdLabel)}`
        : `طريقة الدفع: ${String(sale.payment_method || '').toUpperCase()}`,
      '',
      'شكراً لتسوقكم معنا! 🙏'
    ]
      .filter(Boolean)
      .join('\n');
  } else {
    msg = [
      `🧾 *${storeName}*`,
      `Receipt: ${sale.receipt_no}`,
      `Date: ${String(sale.created_at || '').slice(0, 16)}`,
      sale.sold_by_name ? `Cashier: ${sale.sold_by_name}` : null,
      sale.customer_name ? `Customer: ${sale.customer_name}` : null,
      '──────────',
      itemsLines,
      '──────────',
      sale.discount_iqd > 0 ? `Discount: -${formatIqd(sale.discount_iqd, iqdLabel)}` : null,
      `*Total: ${formatIqd(sale.total_iqd, iqdLabel)} (${usdEq})*`,
      sale.debt_added_iqd > 0
        ? `Added to Qarz: ${formatIqd(sale.debt_added_iqd, iqdLabel)}`
        : `Payment: ${String(sale.payment_method || '').toUpperCase()}`,
      '',
      'Thank you for your business!'
    ]
      .filter(Boolean)
      .join('\n');
  }

  return buildWhatsAppUrl(phone || sale.customer_phone, msg);
}

export function buildQarzReminderWhatsAppUrl({ customer, store, lang = 'ku' }) {
  const rate = store?.exchange_rate || 1500;
  const iqdLabel = lang === 'en' ? 'IQD' : 'د.ع';
  const amountIqd = formatIqd(customer.balance_iqd, iqdLabel);
  const amountUsd = formatUsd(iqdToUsd(customer.balance_iqd, rate));

  const storeName =
    lang === 'ku'
      ? store?.name_ku || store?.name_en || 'DukanDesk'
      : lang === 'ar'
      ? store?.name_ar || store?.name_en || 'DukanDesk'
      : store?.name_en || store?.name_ku || 'DukanDesk';

  let msg = '';
  if (lang === 'ku') {
    msg = [
      `سڵاو و ڕێز بەڕێز ${customer.name} 🌿`,
      `بە هیوای سەلامەتی و تەندروستییەکی باش بۆ ئێوە.`,
      ``,
      `وەک بیرهێنانەوەیەکی دۆستانە لە *${storeName}*، بڕی قەرزی ماوە لەسەر هەژمارەکەتان بریتییە لە:`,
      `*${amountIqd}* (نزیکەی ${amountUsd})`,
      ``,
      `لە هەر کاتێکدا بۆتان گونجا دەتوانن بە کاش یان لە ڕێگەی FIB / FastPay / ZainCash تەسفیەی بکەن.`,
      `زۆر سوپاس بۆ متمانە و هاوکاریتان 🙏`
    ].join('\n');
  } else if (lang === 'ar') {
    msg = [
      `السلام عليكم ورحمة الله الأخ العزيز ${customer.name} 🌿`,
      `نتمنى لكم دوام الصحة والعافية.`,
      ``,
      `تذكير ودي من *${storeName}* بأن الرصيد المتبقي على حسابكم هو:`,
      `*${amountIqd}* (ما يعادل ${amountUsd})`,
      ``,
      `يمكنكم التسديد في أي وقت يناسبكم نقداً أو عبر FIB / FastPay / ZainCash.`,
      `شكراً جزيلاً لتعاملكم وثقتكم بنا 🙏`
    ].join('\n');
  } else {
    msg = [
      `Hello ${customer.name},`,
      `Warm greetings from *${storeName}*.`,
      ``,
      `This is a friendly reminder that your current Qarz balance is:`,
      `*${amountIqd}* (${amountUsd})`,
      ``,
      `Whenever convenient, you can settle via Cash, FIB, FastPay, or ZainCash.`,
      `Thank you for your continued trust!`
    ].join('\n');
  }

  return buildWhatsAppUrl(customer.phone, msg);
}

export function buildOnboardingWhatsAppUrl({ store, ownerEmail, websiteUrl, lang = 'ku' }) {
  const url = websiteUrl || window.location.origin;
  const storeName =
    lang === 'ku'
      ? store.name_ku || store.name_en
      : lang === 'ar'
      ? store.name_ar || store.name_en
      : store.name_en || store.name_ku;

  let msg = '';
  if (lang === 'ku') {
    msg = [
      `سڵاو و پیرۆزبایی لە *${storeName}* 🎉`,
      `هەژماری دووکانتان لە *DukanDesk (دووکاندێسک)* ئامادەیە!`,
      ``,
      `🔗 لینکی سیستەم: ${url}`,
      `📧 ئیمەیڵی چوونەژوورەوە: ${ownerEmail}`,
      ``,
      `ئەگەر هەر پرسیارێکتان هەبوو، ئێمە هەمیشە لە خزمەتتانداین. سەرکەوتوو بن!`
    ].join('\n');
  } else if (lang === 'ar') {
    msg = [
      `مرحباً بكم *${storeName}* 🎉`,
      `حساب متجركم على *DukanDesk (دكانديسك)* جاهز الآن!`,
      ``,
      `🔗 رابط المنصة: ${url}`,
      `📧 البريد الإلكتروني للدخول: ${ownerEmail}`,
      ``,
      `نتمنى لكم مبيعات موفقة، ونحن جاهزون لأي مساعدة!`
    ].join('\n');
  } else {
    msg = [
      `Welcome *${storeName}* to *DukanDesk*!`,
      `Your store workspace is ready.`,
      ``,
      `Website: ${url}`,
      `Login Email: ${ownerEmail}`,
      ``,
      `Reach out anytime if you need assistance getting started.`
    ].join('\n');
  }

  return buildWhatsAppUrl(store.owner_phone || store.phone, msg);
}
