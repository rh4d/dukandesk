export function formatIqd(amount, suffix = 'IQD') {
  const num = Math.round(Number(amount) || 0);
  const formatted = new Intl.NumberFormat('en-US').format(num);
  return `${formatted} ${suffix}`;
}

export function formatUsd(amount) {
  const num = Number(amount) || 0;
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  }).format(num)}`;
}

export function iqdToUsd(amountIqd, exchangeRate = 1500) {
  const rate = Number(exchangeRate) || 1500;
  return (Number(amountIqd) || 0) / rate;
}

export function productToIqd(price, currency, exchangeRate = 1500) {
  const num = Number(price) || 0;
  if (currency === 'USD') {
    return Math.round(num * (Number(exchangeRate) || 1500));
  }
  return Math.round(num);
}

export function normalizeIraqPhone(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('964')) return digits;
  if (digits.startsWith('00964')) return digits.slice(2);
  if (digits.startsWith('07')) return `964${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 10) return `964${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone, text) {
  const normalized = normalizeIraqPhone(phone);
  const encoded = encodeURIComponent(text);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function formatShortDateTime(str) {
  if (!str) return '';
  return String(str).slice(0, 16).replace('T', ' ');
}
