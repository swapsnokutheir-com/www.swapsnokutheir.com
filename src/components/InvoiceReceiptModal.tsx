import { useEffect, useState } from 'react';
import { Download, Printer, ShieldCheck, X } from 'lucide-react';
import type { InvoiceData } from '../types/commerce';
import type { Lang } from '../data/i18n';

interface InvoiceReceiptModalProps {
  open: boolean;
  orderNumber?: string | null;
  initialInvoice?: InvoiceData | null;
  phoneHint?: string;
  lang?: Lang;
  onClose: () => void;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPaymentLabel(method: string): string {
  switch (method) {
    case 'cod':
      return 'Cash on Delivery (COD)';
    case 'bkash_pending':
      return 'bKash Merchant PGW';
    case 'nagad_pending':
      return 'Nagad Merchant PGW';
    case 'sslcommerz_pending':
      return 'SSLCommerz Cards / MFS';
    default:
      return method.toUpperCase();
  }
}

export function InvoiceReceiptModal({
  open,
  orderNumber,
  initialInvoice = null,
  phoneHint = '',
  lang = 'bn',
  onClose,
}: InvoiceReceiptModalProps) {
  const [invoice, setInvoice] = useState<InvoiceData | null>(initialInvoice);
  const [phoneInput, setPhoneInput] = useState(phoneHint);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setInvoice(initialInvoice);
    setError('');
  }, [initialInvoice, orderNumber, open]);

  const fetchInvoice = async (ord: string, phoneVal?: string) => {
    if (!ord) return;
    setLoading(true);
    setError('');
    try {
      const digits = (phoneVal ?? phoneInput).replace(/\D/g, '');
      const qs = digits.length >= 4 ? `?phone=${encodeURIComponent(digits)}` : '';
      const res = await fetch(`/api/v1/orders/${encodeURIComponent(ord)}/invoice${qs}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load invoice.');
        return;
      }
      setInvoice(data.invoice);
    } catch {
      setError('Network error while fetching invoice.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && !initialInvoice && orderNumber) {
      void fetchInvoice(orderNumber, phoneHint);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderNumber, initialInvoice]);

  if (!open) return null;

  const handlePrint = () => {
    document.body.classList.add('sk-printing-invoice');
    const cleanup = () => {
      document.body.classList.remove('sk-printing-invoice');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  };

  const handleDownloadHtml = () => {
    if (!invoice) return;
    const rowsHtml = invoice.items
      .map(
        (item) => `
          <tr>
            <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;">
              <strong>${escapeHtml(item.name)}</strong><br/>
              <span style="color:#66615A;font-size:12px;">${escapeHtml(item.sku)} · ${escapeHtml(item.color)} · Size ${escapeHtml(item.size)}</span>
            </td>
            <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;">BDT ${Number(item.unitPriceBdt).toLocaleString()}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;">${Number(item.qty)}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;font-weight:600;">BDT ${Number(item.lineTotalBdt).toLocaleString()}</td>
          </tr>`
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(invoice.invoiceNumber)} — Swapno Kutheir</title>
</head>
<body style="font-family:system-ui,-apple-system,sans-serif;background:#F7F5F0;color:#20201E;padding:32px;margin:0;">
  <div style="max-width:760px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E3DA;border-radius:10px;padding:32px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #17243A;padding-bottom:16px;">
      <div>
        <div style="font-size:22px;font-weight:700;letter-spacing:0.06em;color:#17243A;">${escapeHtml(invoice.seller.brandName)} | ${escapeHtml(invoice.seller.brandNameBn)}</div>
        <div style="font-size:12px;color:#66615A;margin-top:4px;">${escapeHtml(invoice.seller.address)}</div>
        <div style="font-size:12px;color:#66615A;">${escapeHtml(invoice.seller.website)} · ${escapeHtml(invoice.seller.supportPhone)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;text-transform:uppercase;color:#B88940;">Commercial Invoice</div>
        <div style="font-size:18px;font-weight:700;color:#17243A;">${escapeHtml(invoice.invoiceNumber)}</div>
        <div style="font-size:12px;color:#66615A;">Order: ${escapeHtml(invoice.orderNumber)}</div>
        <div style="font-size:12px;color:#66615A;">Date: ${escapeHtml(invoice.issuedAt.slice(0, 10))}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:20px 0;font-size:13px;">
      <div>
        <div style="font-size:11px;text-transform:uppercase;color:#B88940;">Billed & Shipped To</div>
        <div style="font-weight:600;margin-top:4px;">${escapeHtml(invoice.customer.name)}</div>
        <div>${escapeHtml(invoice.customer.phone)}</div>
        <div>${escapeHtml(invoice.customer.shippingAddress)}, ${escapeHtml(invoice.customer.district)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;text-transform:uppercase;color:#B88940;">Payment & Fulfillment</div>
        <div style="font-weight:600;margin-top:4px;">${escapeHtml(formatPaymentLabel(invoice.paymentMethod))}</div>
        <div>Payment: ${escapeHtml(invoice.paymentStatus.toUpperCase())}</div>
        <div>Status: ${escapeHtml(invoice.orderStatus.toUpperCase())}</div>
      </div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:12px;">
      <thead>
        <tr style="background:#F7F5F0;text-align:left;font-size:11px;text-transform:uppercase;color:#66615A;">
          <th style="padding:10px 8px;">Item</th>
          <th style="padding:10px 8px;text-align:right;">Unit</th>
          <th style="padding:10px 8px;text-align:right;">Qty</th>
          <th style="padding:10px 8px;text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div style="margin-top:20px;margin-left:auto;max-width:300px;font-size:13px;">
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Subtotal</span><span>BDT ${Number(invoice.subtotalBdt).toLocaleString()}</span></div>
      ${invoice.discountBdt > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#32856A;"><span>Discounts / Vouchers</span><span>-BDT ${Number(invoice.discountBdt).toLocaleString()}</span></div>` : ''}
      ${invoice.creditRedeemedBdt > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#32856A;"><span>Loyalty Credit Redeemed</span><span>-BDT ${Number(invoice.creditRedeemedBdt).toLocaleString()}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Delivery Fee</span><span>BDT ${Number(invoice.deliveryFeeBdt).toLocaleString()}</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;border-top:2px solid #17243A;font-size:16px;font-weight:700;color:#17243A;"><span>Total Payable</span><span>BDT ${Number(invoice.totalBdt).toLocaleString()}</span></div>
      ${invoice.creditEarnedBdt > 0 ? `<div style="font-size:12px;color:#32856A;text-align:right;margin-top:4px;">Loyalty Cashback Earned: +BDT ${Number(invoice.creditEarnedBdt).toLocaleString()}</div>` : ''}
    </div>
    <p style="margin-top:24px;border-top:1px solid #E8E3DA;padding-top:12px;font-size:11px;color:#66615A;text-align:center;">
      Official Computer-Generated Invoice · Swapno Kutheir (স্বপ্ন কুঠির · swapsnokutheir.com) · 7-day unworn exchange policy applies.
    </p>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoice.invoiceNumber}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      data-invoice-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#050608]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Order Invoice"
    >
      <div
        data-invoice-sheet="true"
        className="my-auto w-full max-w-3xl rounded-xl border border-[#E8E3DA] bg-[#FFFFFF] text-[#20201E] shadow-2xl overflow-hidden"
      >
        <div
          data-invoice-hide-print="true"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-[#17243A] px-5 py-3.5 text-[#F7F5F0]"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D6C19A]">
            <ShieldCheck className="h-4 w-4" />
            <span>{lang === 'bn' ? 'রিয়েল-টাইম অফিশিয়াল ইনভয়েস' : 'Real-Time Commercial Invoice'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {invoice && (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 rounded bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  {lang === 'bn' ? 'প্রিন্ট / PDF' : 'Print / Save PDF'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-[#0F1A2C] px-3 py-1.5 text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
                  {lang === 'bn' ? 'ডাউনলোড রসিদ' : 'Download Receipt'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 text-[#B8AA96] hover:text-[#F7F5F0] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#66615A]">
              {lang === 'bn' ? 'ইনভয়েস তৈরি হচ্ছে...' : 'Loading commercial invoice...'}
            </div>
          ) : error && !invoice ? (
            <div className="space-y-4">
              <div className="rounded border border-[#C75B55]/50 bg-[#C75B55]/10 p-4 text-xs text-[#C75B55]">
                {error}
              </div>
              {orderNumber && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchInvoice(orderNumber, phoneInput);
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    required
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Last 4+ digits of customer phone"
                    className="flex-1 rounded border border-[#E8E3DA] bg-[#F7F5F0] px-3 py-2 text-xs font-mono-tabular text-[#20201E]"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[#17243A] px-4 py-2 text-xs font-semibold text-[#F7F5F0] cursor-pointer"
                  >
                    Unlock Invoice
                  </button>
                </form>
              )}
            </div>
          ) : invoice ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#17243A] pb-5">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-wider text-[#17243A]">
                    {invoice.seller.brandName} · {invoice.seller.brandNameBn}
                  </h2>
                  <p className="mt-1 text-xs text-[#66615A]">{invoice.seller.address}</p>
                  <p className="text-xs text-[#66615A] font-mono-tabular">
                    {invoice.seller.website} · {invoice.seller.supportPhone}
                  </p>
                </div>
                <div className="sm:text-right font-mono-tabular">
                  <div className="text-[11px] uppercase tracking-widest text-[#B88940]">Invoice</div>
                  <div className="text-lg font-bold text-[#17243A]">{invoice.invoiceNumber}</div>
                  <div className="text-xs text-[#66615A]">Order: {invoice.orderNumber}</div>
                  <div className="text-xs text-[#66615A]">Issued: {invoice.issuedAt.slice(0, 10)}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B88940]">
                    Customer &amp; Delivery
                  </div>
                  <div className="font-semibold text-sm text-[#20201E]">{invoice.customer.name}</div>
                  <div className="font-mono-tabular text-[#66615A]">{invoice.customer.phone}</div>
                  {invoice.customer.email && <div className="text-[#66615A]">{invoice.customer.email}</div>}
                  <div className="text-[#20201E]">
                    {invoice.customer.shippingAddress}, {invoice.customer.district}
                  </div>
                </div>

                <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3.5 space-y-1 sm:text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B88940]">
                    Payment &amp; Dispatch
                  </div>
                  <div className="font-semibold text-sm text-[#20201E]">
                    {formatPaymentLabel(invoice.paymentMethod)}
                  </div>
                  <div className="font-mono-tabular uppercase text-[#66615A]">
                    Payment Status: {invoice.paymentStatus}
                  </div>
                  <div className="font-mono-tabular uppercase text-[#66615A]">
                    Fulfillment: {invoice.orderStatus}
                  </div>
                  {invoice.courierPartner && (
                    <div className="font-mono-tabular font-semibold text-[#17243A]">
                      Courier: {invoice.courierPartner}
                      {invoice.trackingCode ? ` · ${invoice.trackingCode}` : ''}
                    </div>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E8E3DA] bg-[#F7F5F0] text-[11px] uppercase tracking-wider text-[#66615A]">
                      <th className="py-2 px-2">Item Description</th>
                      <th className="py-2 px-2 text-right">Unit Price</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">Line Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E3DA]">
                    {invoice.items.map((item, idx) => (
                      <tr key={`${item.sku}-${idx}`}>
                        <td className="py-3 px-2">
                          <div className="font-semibold text-[#20201E]">{item.name}</div>
                          <div className="font-mono-tabular text-[11px] text-[#66615A]">
                            {item.sku} · {item.color} · Size {item.size}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-mono-tabular whitespace-nowrap text-[#20201E]">
                          BDT {Number(item.unitPriceBdt).toLocaleString()}
                        </td>
                        <td className="py-3 px-2 text-right font-mono-tabular whitespace-nowrap text-[#20201E]">
                          × {Number(item.qty)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap text-[#17243A]">
                          BDT {Number(item.lineTotalBdt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-xs space-y-1.5 border-t border-[#E8E3DA] pt-4 text-xs font-mono-tabular">
                <div className="flex justify-between text-[#66615A]">
                  <span className="font-sans">Items Subtotal</span>
                  <span>BDT {invoice.subtotalBdt.toLocaleString()}</span>
                </div>
                {invoice.discountBdt > 0 && (
                  <div className="flex justify-between text-[#32856A]">
                    <span className="font-sans">
                      Discounts
                      {[invoice.couponCode, invoice.voucherCode, invoice.affiliateCode].filter(Boolean).join(', ')
                        ? ` (${[invoice.couponCode, invoice.voucherCode, invoice.affiliateCode].filter(Boolean).join(', ')})`
                        : ''}
                    </span>
                    <span>-BDT {invoice.discountBdt.toLocaleString()}</span>
                  </div>
                )}
                {invoice.creditRedeemedBdt > 0 && (
                  <div className="flex justify-between text-[#32856A]">
                    <span className="font-sans">Loyalty Credit Applied</span>
                    <span>-BDT {invoice.creditRedeemedBdt.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#66615A]">
                  <span className="font-sans">Delivery Fee</span>
                  <span>BDT {invoice.deliveryFeeBdt.toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-[#17243A] pt-2.5 text-base font-bold text-[#17243A]">
                  <span className="font-sans">Total Payable</span>
                  <span>BDT {invoice.totalBdt.toLocaleString()}</span>
                </div>
                {invoice.creditEarnedBdt > 0 && (
                  <div className="pt-1 text-right text-[11px] text-[#32856A]">
                    +{invoice.creditEarnedBdt.toLocaleString()} BDT Loyalty Cashback Credited
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
