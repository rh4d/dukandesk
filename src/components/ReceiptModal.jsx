import React, { useEffect, useState } from 'react';
import { MessageCircle, Printer } from 'lucide-react';
import Modal from './Modal.jsx';
import { useLang } from '../i18n/LanguageContext.jsx';
import { formatIqd, formatShortDateTime, formatUsd, iqdToUsd } from '../utils/format.js';
import { buildReceiptWhatsAppUrl } from '../utils/whatsapp.js';

export default function ReceiptModal({ sale, store, open, onClose }) {
  const { lang, t, getStoreName } = useLang();
  const [phone, setPhone] = useState('');

  useEffect(() => {
    if (sale) {
      setPhone(sale.customer_phone || '');
    }
  }, [sale]);

  if (!open || !sale) return null;

  const rate = sale.exchange_rate_used || store?.exchange_rate || 1500;
  const waUrl = buildReceiptWhatsAppUrl({ sale, store, phone, lang });

  return (
    <Modal open={open} onClose={onClose} title={`${t.receipt.title} — ${sale.receipt_no}`} maxWidth={500}>
      <div className="receipt-sheet printable-receipt">
        <div className="receipt-head">
          <div style={{ fontWeight: 800, fontSize: '1.12rem', color: 'var(--navy-deep)' }}>
            {getStoreName(store)}
          </div>
          {store?.address && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBlockStart: 2 }}>
              {store.address}
            </div>
          )}
          {store?.phone && (
            <div className="num" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBlockStart: 2 }}>
              {store.phone}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.8rem',
              marginBlockStart: 10,
              color: 'var(--text-secondary)'
            }}
          >
            <span>
              {t.receipt.receiptNo}: <strong className="num">{sale.receipt_no}</strong>
            </span>
            <span className="num">{formatShortDateTime(sale.created_at)}</span>
          </div>
          {sale.customer_name && (
            <div style={{ fontSize: '0.82rem', marginBlockStart: 4, textAlign: 'start' }}>
              {t.receipt.customer}: <strong>{sale.customer_name}</strong>
            </div>
          )}
          {sale.sold_by_name && (
            <div style={{ fontSize: '0.8rem', marginBlockStart: 3, textAlign: 'start', color: 'var(--text-secondary)' }}>
              {t.receipt.soldBy}: <strong>{sale.sold_by_name}</strong>
            </div>
          )}
        </div>

        <table className="receipt-items">
          <thead>
            <tr>
              <th>{t.receipt.item}</th>
              <th>{t.receipt.qty}</th>
              <th style={{ textAlign: 'end' }}>{t.receipt.price}</th>
            </tr>
          </thead>
          <tbody>
            {(sale.items || []).map((item, idx) => (
              <tr key={item.id || idx}>
                <td>{item.product_name}</td>
                <td className="num">×{item.qty}</td>
                <td style={{ textAlign: 'end' }}>
                  <span className="num">{formatIqd(item.line_total_iqd, t.common.iqd)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="cart-summary">
          <div className="summary-row">
            <span>{t.receipt.subtotal}</span>
            <span className="num">{formatIqd(sale.subtotal_iqd, t.common.iqd)}</span>
          </div>
          {sale.discount_iqd > 0 && (
            <div className="summary-row" style={{ color: 'var(--crimson)' }}>
              <span>{t.receipt.discount}</span>
              <span className="num">-{formatIqd(sale.discount_iqd, t.common.iqd)}</span>
            </div>
          )}
          <div className="summary-row summary-total">
            <span>{t.receipt.total}</span>
            <span style={{ textAlign: 'end' }}>
              <div className="num">{formatIqd(sale.total_iqd, t.common.iqd)}</div>
              <div className="num" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                ≈ {formatUsd(iqdToUsd(sale.total_iqd, rate))}
              </div>
            </span>
          </div>
          <div className="summary-row" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <span>{t.pos.paymentMethod}</span>
            <strong>{t.payments[sale.payment_method] || sale.payment_method}</strong>
          </div>
          {sale.debt_added_iqd > 0 && (
            <>
              <div className="summary-row" style={{ fontSize: '0.82rem' }}>
                <span>{t.receipt.paid}</span>
                <span className="num">{formatIqd(sale.paid_iqd, t.common.iqd)}</span>
              </div>
              <div className="summary-row" style={{ fontSize: '0.84rem', color: 'var(--amber)', fontWeight: 700 }}>
                <span>{t.receipt.qarzAdded}</span>
                <span className="num">{formatIqd(sale.debt_added_iqd, t.common.iqd)}</span>
              </div>
            </>
          )}
        </div>

        <div style={{ textAlign: 'center', marginBlockStart: 12, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          {t.receipt.thankYou}
        </div>
      </div>

      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div className="form-field">
          <label className="form-label">{t.receipt.whatsappPhoneLabel}</label>
          <input
            className="input"
            dir="ltr"
            placeholder="+964 770 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-whatsapp"
            style={{ flex: 1 }}
          >
            <MessageCircle size={17} />
            {t.receipt.sendWhatsapp}
          </a>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={17} />
            {t.common.print}
          </button>
        </div>
      </div>
    </Modal>
  );
}
