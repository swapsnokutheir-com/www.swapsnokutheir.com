import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Download,
  ExternalLink,
  FileDown,
  MessageSquare,
  Package,
  PackageCheck,
  Printer,
  Receipt,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { UserProfile } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { OrderStepper } from './OrderStepper';
import { InvoiceReceiptModal } from './InvoiceReceiptModal';
import { QrScannerOverlay } from './QrScannerOverlay';
import { parseScannedQrPayload } from '../lib/qrPayload';

interface OrderTrackingProps {
  user?: UserProfile | null;
  lang?: Lang;
  initialOrderNumber?: string;
  compact?: boolean;
  onBackToStorefront?: () => void;
  onOpenDedicatedPage?: (orderNumber?: string) => void;
  onOpenLiza?: () => void;
  onNavigateUrl?: (url: string) => void;
}

function escapeHtmlText(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPrintableOrderSummaryHtml(order: Record<string, unknown>): string {
  const orderNumber = escapeHtmlText(order.order_number);
  const status = escapeHtmlText(order.order_status);
  const createdAt = escapeHtmlText(String(order.created_at || '').slice(0, 10));
  const customerName = escapeHtmlText(order.customer_name);
  const district = escapeHtmlText(order.district);
  const address = order.shipping_address ? `${escapeHtmlText(order.shipping_address)}, ${district}` : district;
  const courier = order.courier_partner
    ? `${escapeHtmlText(order.courier_partner)}${order.tracking_code ? ` (${escapeHtmlText(order.tracking_code)})` : ''}`
    : 'Dispatch Desk Assigning';
  const items = Array.isArray(order.items) ? (order.items as Array<Record<string, unknown>>) : [];

  const rowsHtml = items
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;">
          <strong>${escapeHtmlText(it.name)}</strong><br/>
          <span style="color:#66615A;font-size:12px;">SKU: ${escapeHtmlText(it.sku || 'N/A')} &middot; Color: ${escapeHtmlText(it.color)} &middot; Size: ${escapeHtmlText(it.size)}</span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;">BDT ${Number(it.unitPriceBdt || 0).toLocaleString()}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;">&times; ${Number(it.qty || 1)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #E8E3DA;text-align:right;font-weight:600;">BDT ${Number(it.lineTotalBdt || 0).toLocaleString()}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Order Summary — ${orderNumber} | SWAPNO KUTHEIR</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", sans-serif; background:#F7F5F0; color:#20201E; padding:32px; margin:0; }
    .sheet { max-width:780px; margin:0 auto; background:#FFFFFF; border:1px solid #E8E3DA; border-radius:8px; padding:32px; }
    .header { display:flex; justify-content:space-between; border-bottom:2px solid #17243A; padding-bottom:16px; margin-bottom:24px; }
    .brand { font-size:20px; font-weight:700; letter-spacing:2px; color:#17243A; }
    .meta { font-size:13px; color:#66615A; margin-top:4px; }
    table { width:100%; border-collapse:collapse; font-size:13px; margin:20px 0; }
    th { text-align:left; border-bottom:1px solid #E8E3DA; padding:8px; font-size:11px; text-transform:uppercase; color:#66615A; }
    .totals { width:300px; margin-left:auto; font-size:13px; }
    .totals div { display:flex; justify-content:space-between; padding:4px 0; }
    .grand { border-top:2px solid #17243A; margin-top:8px; padding-top:8px; font-weight:700; font-size:15px; color:#17243A; }
    @media print { body { background:#FFFFFF; padding:0; } .sheet { border:none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">SWAPNO KUTHEIR | স্বপ্নকুঠির</div>
        <div class="meta">Official Order Summary &amp; Shipment Statement &middot; swapsnokutheir.com</div>
      </div>
      <div style="text-align:right;">
        <div style="font-weight:700;color:#17243A;">${orderNumber}</div>
        <div class="meta">Status: <strong style="text-transform:uppercase;">${status}</strong></div>
        <div class="meta">Placed: ${createdAt}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:13px;margin-bottom:20px;">
      <div><strong>Recipient:</strong> ${customerName}<br/><strong>Address:</strong> ${address}</div>
      <div><strong>Courier:</strong> ${courier}<br/><strong>Payment:</strong> ${escapeHtmlText(order.payment_method)} (${escapeHtmlText(order.payment_status)})</div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Garment &amp; Variant</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Qty</th>
          <th style="text-align:right;">Line Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
      <div><span>Subtotal</span><span>BDT ${Number(order.subtotal_bdt || 0).toLocaleString()}</span></div>
      ${Number(order.discount_bdt || 0) > 0 ? `<div><span>Discounts</span><span>-BDT ${Number(order.discount_bdt).toLocaleString()}</span></div>` : ''}
      ${Number(order.credit_redeemed_bdt || 0) > 0 ? `<div><span>Loyalty Credits Redeemed</span><span>-BDT ${Number(order.credit_redeemed_bdt).toLocaleString()}</span></div>` : ''}
      <div><span>Delivery Charge</span><span>BDT ${Number(order.delivery_fee_bdt || 0).toLocaleString()}</span></div>
      <div class="grand"><span>Total Payable</span><span>BDT ${Number(order.total_bdt || 0).toLocaleString()}</span></div>
    </div>
    <p style="margin-top:28px;font-size:11px;color:#66615A;border-top:1px solid #E8E3DA;padding-top:12px;">
      Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh &middot; Helpline: +8809658182256 &middot; info@swapsnokutheir.com
    </p>
  </div>
</body>
</html>`;
}

export function OrderTracking({
  user = null,
  lang = 'en',
  initialOrderNumber = '',
  compact = false,
  onBackToStorefront,
  onOpenDedicatedPage,
  onOpenLiza,
  onNavigateUrl,
}: OrderTrackingProps) {
  const [trackNum, setTrackNum] = useState(initialOrderNumber);
  const [phoneVerify, setPhoneVerify] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<Record<string, unknown> | null>(null);
  const [scannedProduct, setScannedProduct] = useState<Record<string, unknown> | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [subView, setSubView] = useState<'progress' | 'details'>('progress');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<
    Array<{ order_number: string; order_status: string; total_bdt: number }>
  >([]);

  const lookupProductTag = async (slugOrSku: string) => {
    const clean = slugOrSku.trim();
    if (!clean) return;
    setLoading(true);
    setErr('');
    setTrackedOrder(null);
    setScannedProduct(null);
    try {
      const res = await fetch(`/api/v1/products/${encodeURIComponent(clean)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.product) {
          setScannedProduct(data.product as Record<string, unknown>);
          return;
        }
      }
      const searchRes = await fetch(`/api/v1/products?search=${encodeURIComponent(clean)}&limit=1`);
      const searchData = await searchRes.json();
      if (searchRes.ok && Array.isArray(searchData?.items) && searchData.items.length > 0) {
        setScannedProduct(searchData.items[0] as Record<string, unknown>);
        return;
      }
      setErr(
        lang === 'bn'
          ? `"${clean}" কোডের জন্য কোনো অর্ডার বা গার্মেন্ট ট্যাগ পাওয়া যায়নি।`
          : `No order or physical garment tag matched "${clean}".`
      );
    } catch {
      setErr('Network error verifying garment tag.');
    } finally {
      setLoading(false);
    }
  };

  const lookupOrder = async (orderNumber: string, phoneOverride?: string) => {
    const clean = orderNumber.trim();
    if (!clean) return;
    setLoading(true);
    setErr('');
    setScannedProduct(null);
    try {
      const cleanPhone = (phoneOverride ?? phoneVerify).replace(/\D/g, '');
      const qs = cleanPhone.length >= 4 ? `?phone=${encodeURIComponent(cleanPhone)}` : '';
      const res = await fetch(`/api/v1/orders/track/${encodeURIComponent(clean)}${qs}`);
      const data = await res.json();
      if (!res.ok) {
        setTrackedOrder(null);
        setErr(data.error || 'Order not found.');
        return;
      }
      setTrackedOrder(data.order);
    } catch {
      setErr('Network error retrieving shipment status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialOrderNumber.trim()) {
      setTrackNum(initialOrderNumber.trim());
      void lookupOrder(initialOrderNumber.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderNumber]);

  useEffect(() => {
    if (!user) {
      setMyOrders([]);
      return;
    }
    fetch('/api/v1/orders')
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((d) => setMyOrders(d.orders || []))
      .catch(() => {});
  }, [user]);

  const handleQrDetected = (rawText: string) => {
    const parsed = parseScannedQrPayload(rawText);
    if (parsed.kind === 'order') {
      setTrackNum(parsed.orderNumber);
      void lookupOrder(parsed.orderNumber);
      return;
    }
    if (parsed.kind === 'product') {
      setTrackNum(parsed.slug || parsed.query);
      void lookupProductTag(parsed.slug || parsed.query);
      return;
    }
    if (parsed.kind === 'membership') {
      const targetUrl = `/verify-member?token=${encodeURIComponent(parsed.token)}`;
      if (onNavigateUrl) {
        onNavigateUrl(targetUrl);
      } else {
        window.history.pushState(null, '', targetUrl);
        window.dispatchEvent(new Event('sk:routechange'));
      }
      return;
    }
    setTrackNum(rawText);
    void lookupOrder(rawText);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseScannedQrPayload(trackNum);
    if (parsed.kind === 'product') {
      await lookupProductTag(parsed.slug || parsed.query);
      return;
    }
    if (parsed.kind === 'membership') {
      const targetUrl = `/verify-member?token=${encodeURIComponent(parsed.token)}`;
      if (onNavigateUrl) {
        onNavigateUrl(targetUrl);
      } else {
        window.history.pushState(null, '', targetUrl);
        window.dispatchEvent(new Event('sk:routechange'));
      }
      return;
    }
    await lookupOrder(parsed.kind === 'order' ? parsed.orderNumber : trackNum);
  };

  const handlePrintPdfSummary = () => {
    if (!trackedOrder) return;
    setSubView('details');
    window.setTimeout(() => {
      document.body.classList.add('sk-printing-summary');
      try {
        window.print();
      } finally {
        window.setTimeout(() => document.body.classList.remove('sk-printing-summary'), 400);
      }
    }, 80);
  };

  const handleDownloadSummaryFile = () => {
    if (!trackedOrder) return;
    const html = buildPrintableOrderSummaryHtml(trackedOrder);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Order-Summary-${String(trackedOrder.order_number || 'SK')}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const content = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3" data-summary-hide-print>
        <div>
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-[#D6C19A]" />
            <h3
              className={
                compact
                  ? 'text-sm font-semibold text-[#F5F0E7]'
                  : 'font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]'
              }
            >
              Order &amp; Delivery Tracking
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#C8B69E]">
            Enter your Swapno Kutheir (স্বপ্নকুঠির) order ID to view real-time fulfillment milestones and download your itemized PDF summary.
          </p>
        </div>

        {compact && onOpenDedicatedPage && (
          <button
            type="button"
            onClick={() => onOpenDedicatedPage(trackedOrder ? String(trackedOrder.order_number) : trackNum)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6C19A] hover:underline whitespace-nowrap cursor-pointer"
          >
            Open Full Tracking View
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2" data-summary-hide-print>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E867B]" />
          <input
            required
            value={trackNum}
            onChange={(e) => setTrackNum(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'Order ID (SK-2026-...) অথবা SKU ট্যাগ লিখুন'
                : 'Enter Order ID (SK-2026-...) or Tag SKU'
            }
            className="w-full rounded-md border border-white/15 bg-[#0B0C0F] pl-9 pr-3 py-2.5 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
        </div>
        <input
          value={phoneVerify}
          onChange={(e) => setPhoneVerify(e.target.value)}
          placeholder="Last 4+ digits of phone (optional)"
          aria-label="Phone digits for unmasked address verification"
          className="sm:w-52 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[#D6C19A]/45 bg-[#1A1C22] px-3.5 py-2.5 text-xs font-semibold text-[#F5F0E7] hover:border-[#D6C19A] hover:bg-[#23262E] transition-colors cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-[#D6C19A]" />
          <span>{lang === 'bn' ? 'QR / ট্যাগ স্ক্যান' : 'Scan QR'}</span>
        </button>
        <button
          type="submit"
          disabled={loading}
          className="whitespace-nowrap rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {loading ? 'Checking...' : 'Track Delivery'}
        </button>
      </form>

      {myOrders.length > 0 && (
        <div className="space-y-1.5" data-summary-hide-print>
          <span className="block text-[11px] uppercase tracking-wider text-[#C8B69E]">
            Your Recent Orders
          </span>
          <div className="flex flex-wrap gap-2">
            {myOrders.slice(0, 5).map((ord) => (
              <button
                key={ord.order_number}
                type="button"
                onClick={() => {
                  setTrackNum(ord.order_number);
                  void lookupOrder(ord.order_number);
                }}
                className="rounded border border-white/15 bg-[#0B0C0F] px-2.5 py-1 text-xs font-mono-tabular text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
              >
                {ord.order_number}
              </button>
            ))}
          </div>
        </div>
      )}

      {err && (
        <div className="rounded-md border border-[#E0736D]/45 bg-[#E0736D]/10 px-3.5 py-2.5 text-xs text-[#E0736D] font-medium">
          {err}
        </div>
      )}

      {scannedProduct && (
        <div className="rounded-lg border border-[#32856A]/60 bg-[#0B0C0F] p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <PackageCheck className="h-5 w-5 text-[#4CC38A] shrink-0" />
              <div>
                <div className="text-sm font-semibold text-[#F5F0E7]">
                  {lang === 'bn'
                    ? 'যাচাইকৃত ফিজিক্যাল গার্মেন্ট ট্যাগ (AQL 2.5)'
                    : 'Verified Physical Garment Tag (AQL 2.5)'}
                </div>
                <div className="text-xs text-[#C8B69E]">
                  {String(scannedProduct.name)}
                  {scannedProduct.name_bn ? ` · ${String(scannedProduct.name_bn)}` : ''}
                </div>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#D6C19A]">
              SKU: {String(scannedProduct.sku)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded border border-white/10 bg-[#131418] p-3">
              <span className="block text-[#C8B69E]">Category</span>
              <span className="font-medium text-[#F5F0E7]">{String(scannedProduct.category || '')}</span>
            </div>
            <div className="rounded border border-white/10 bg-[#131418] p-3">
              <span className="block text-[#C8B69E]">Fabric &amp; Spec</span>
              <span className="font-medium text-[#F5F0E7]">{String(scannedProduct.fabric || 'Export Certified')}</span>
            </div>
            <div className="rounded border border-white/10 bg-[#131418] p-3">
              <span className="block text-[#C8B69E]">Official Retail Price</span>
              <span className="font-mono-tabular font-semibold text-[#D6C19A]">
                BDT {Number(scannedProduct.price_bdt || 0).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const target = `/product/${encodeURIComponent(String(scannedProduct.slug || ''))}`;
                if (onNavigateUrl) {
                  onNavigateUrl(target);
                } else {
                  window.history.pushState(null, '', target);
                  window.dispatchEvent(new Event('sk:routechange'));
                }
              }}
              className="inline-flex items-center gap-1.5 rounded bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
            >
              <span>{lang === 'bn' ? 'প্রোডাক্ট ডিটেইলস দেখুন' : 'Inspect Official Product Page'}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {trackedOrder && (
        <div
          data-order-summary-sheet
          className="rounded-lg border border-white/12 bg-[#0B0C0F] p-4 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <span className="block text-[11px] uppercase tracking-wider text-[#C8B69E]">
                Order Number
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-base font-semibold text-[#D6C19A]">
                  {String(trackedOrder.order_number)}
                </span>
                <span className="text-xs font-medium uppercase text-[#4CC38A]">
                  · {String(trackedOrder.order_status)}
                </span>
                {trackedOrder.verifiedLookup === false && (
                  <span className="text-[11px] text-[#C8B69E]">
                    · Masked View (add phone digits to reveal address)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2" data-summary-hide-print>
              <div className="inline-flex rounded-md border border-white/15 bg-[#131418] p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setSubView('progress')}
                  className={`rounded px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                    subView === 'progress'
                      ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                      : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                  }`}
                >
                  Delivery Status
                </button>
                <button
                  type="button"
                  onClick={() => setSubView('details')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                    subView === 'details'
                      ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                      : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                  }`}
                >
                  <Receipt className="h-3 w-3" />
                  Order Details
                </button>
              </div>

              <button
                type="button"
                onClick={handlePrintPdfSummary}
                className="inline-flex items-center gap-1.5 rounded bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] whitespace-nowrap cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5" />
                Save PDF Summary
              </button>

              <button
                type="button"
                onClick={handleDownloadSummaryFile}
                title="Download offline summary sheet"
                className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#1A1C22] px-2.5 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
                Summary HTML
              </button>

              <button
                type="button"
                onClick={() => setInvoiceOpen(true)}
                className="inline-flex items-center gap-1.5 rounded border border-[#D6C19A]/45 bg-[#D6C19A]/15 px-3 py-1.5 text-xs font-medium text-[#D6C19A] hover:bg-[#D6C19A]/25 whitespace-nowrap cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Tax Invoice
              </button>

              <button
                type="button"
                onClick={() => void lookupOrder(String(trackedOrder.order_number))}
                aria-label="Refresh status"
                className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs text-[#F5F0E7] hover:border-[#D6C19A] whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          <OrderStepper
            status={String(trackedOrder.order_status)}
            createdAt={String(trackedOrder.created_at || '')}
          />

          {subView === 'progress' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-white/10 pt-4 text-xs font-mono-tabular">
                <div>
                  <span className="block font-sans text-[#C8B69E]">Destination</span>
                  <span className="text-[#F5F0E7] font-medium">{String(trackedOrder.district)}</span>
                </div>
                <div>
                  <span className="block font-sans text-[#C8B69E]">Delivery Window</span>
                  <span className="font-sans text-[#F5F0E7]">
                    {String(trackedOrder.estimated_delivery || 'Standard Courier')}
                  </span>
                </div>
                <div>
                  <span className="block font-sans text-[#C8B69E]">Courier &amp; Tracking</span>
                  <span className="text-[#D6C19A] font-medium">
                    {trackedOrder.courier_partner
                      ? `${String(trackedOrder.courier_partner)}${trackedOrder.tracking_code ? ` · ${String(trackedOrder.tracking_code)}` : ''}`
                      : 'Dispatch Desk Assigning'}
                  </span>
                </div>
                <div>
                  <span className="block font-sans text-[#C8B69E]">Payment &amp; Total</span>
                  <span className="text-[#F5F0E7] font-medium">
                    BDT {Number(trackedOrder.total_bdt).toLocaleString()} ({String(trackedOrder.payment_method)})
                  </span>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs"
                data-summary-hide-print
              >
                <span className="text-[#C8B69E]">
                  {Array.isArray(trackedOrder.items) ? trackedOrder.items.length : 0} item line(s) in this shipment
                </span>
                <button
                  type="button"
                  onClick={() => setSubView('details')}
                  className="font-medium text-[#D6C19A] hover:underline whitespace-nowrap cursor-pointer"
                >
                  View Order Details &amp; Itemized Summary →
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-5 border-t border-white/10 pt-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="block text-[#C8B69E]">Recipient</span>
                  <span className="font-medium text-[#F5F0E7]">{String(trackedOrder.customer_name)}</span>
                </div>
                <div>
                  <span className="block text-[#C8B69E]">Destination</span>
                  <span className="font-medium text-[#F5F0E7]">
                    {Boolean(trackedOrder.shipping_address)
                      ? `${String(trackedOrder.shipping_address)}, ${String(trackedOrder.district)}`
                      : String(trackedOrder.district)}
                  </span>
                </div>
                <div>
                  <span className="block text-[#C8B69E]">Placed On</span>
                  <span className="font-mono-tabular text-[#F5F0E7]">
                    {String(trackedOrder.created_at || '').slice(0, 10)}
                  </span>
                </div>
                <div>
                  <span className="block text-[#C8B69E]">Payment Status</span>
                  <span className="font-mono-tabular uppercase text-[#D6C19A] font-medium">
                    {String(trackedOrder.payment_method)} · {String(trackedOrder.payment_status)}
                  </span>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[#C8B69E]">
                    Order Details — Itemized Statement
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#C8B69E]">
                    {Array.isArray(trackedOrder.items)
                      ? trackedOrder.items.reduce(
                          (sum, it) => sum + Number((it as Record<string, unknown>).qty || 0),
                          0
                        )
                      : 0}{' '}
                    units total
                  </span>
                </div>

                {Array.isArray(trackedOrder.items) && trackedOrder.items.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/15 text-[11px] uppercase text-[#C8B69E]">
                          <th className="py-2 pr-3 font-medium">Item</th>
                          <th className="py-2 pr-3 font-medium text-right">Unit</th>
                          <th className="py-2 pr-3 font-medium text-right">Qty</th>
                          <th className="py-2 font-medium text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(trackedOrder.items as Array<Record<string, unknown>>).map((item, idx) => (
                          <tr key={idx} className="border-b border-white/10">
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-[#F5F0E7]">{String(item.name)}</div>
                              <div className="text-[11px] text-[#C8B69E] font-mono-tabular">
                                {String(item.sku || '')} · {String(item.color)} · Size {String(item.size)}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-tabular text-[#C8B69E] whitespace-nowrap">
                              BDT {Number(item.unitPriceBdt).toLocaleString()}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono-tabular text-[#F5F0E7] whitespace-nowrap">
                              × {Number(item.qty)}
                            </td>
                            <td className="py-2.5 text-right font-mono-tabular font-medium text-[#F5F0E7] whitespace-nowrap">
                              BDT {Number(item.lineTotalBdt).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[#C8B69E]">No item breakdown recorded for this order.</p>
                )}
              </div>

              <div className="border-t border-white/10 pt-4 space-y-2 text-xs font-mono-tabular">
                <div className="flex justify-between text-[#C8B69E]">
                  <span className="font-sans">Items Subtotal</span>
                  <span>BDT {Number(trackedOrder.subtotal_bdt).toLocaleString()}</span>
                </div>
                {Number(trackedOrder.discount_bdt) > 0 && (
                  <div className="flex justify-between text-[#4CC38A]">
                    <span className="font-sans">
                      Promotional / Referral Discount
                      {trackedOrder.affiliate_code ? ` (${String(trackedOrder.affiliate_code)})` : ''}
                    </span>
                    <span>-BDT {Number(trackedOrder.discount_bdt).toLocaleString()}</span>
                  </div>
                )}
                {Number(trackedOrder.credit_redeemed_bdt || 0) > 0 && (
                  <div className="flex justify-between text-[#4CC38A]">
                    <span className="font-sans">Loyalty Credits Redeemed</span>
                    <span>-BDT {Number(trackedOrder.credit_redeemed_bdt).toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#C8B69E]">
                  <span className="font-sans">
                    Delivery Charge ({Number(trackedOrder.delivery_fee_bdt) === 0 ? 'Free over BDT 5,000' : String(trackedOrder.district)})
                  </span>
                  <span>BDT {Number(trackedOrder.delivery_fee_bdt).toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2.5 text-sm font-semibold text-[#D6C19A]">
                  <span className="font-sans">Total Payable</span>
                  <span>BDT {Number(trackedOrder.total_bdt).toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {trackedOrder && (
        <InvoiceReceiptModal
          open={invoiceOpen}
          orderNumber={String(trackedOrder.order_number)}
          phoneHint={phoneVerify}
          onClose={() => setInvoiceOpen(false)}
        />
      )}

      <QrScannerOverlay
        open={scannerOpen}
        lang={lang}
        titleEn="Scan Order Slip, Product Tag, or Member QR"
        titleBn="অর্ডার স্লিপ, পোশাকের ট্যাগ বা মেম্বার QR স্ক্যান করুন"
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );

  if (compact) {
    return content;
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4"
        data-summary-hide-print
      >
        <p className="text-xs uppercase tracking-[0.2em] text-[#C8B69E]">
          Swapno Kutheir · swapsnokutheir.com
        </p>
        <div className="flex items-center gap-3 text-xs">
          {onOpenLiza && (
            <button
              type="button"
              onClick={onOpenLiza}
              className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#1A1C22] px-3 py-1.5 text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#D6C19A]" />
              Ask LIZA about Delivery
            </button>
          )}
          {onBackToStorefront && (
            <button
              type="button"
              onClick={onBackToStorefront}
              className="inline-flex items-center gap-1.5 text-[#C8B69E] hover:text-[#F5F0E7] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Storefront
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 sm:p-8">
        {content}
      </div>
    </section>
  );
}
