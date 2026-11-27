import { useState } from 'react';
import { X, Plus, Minus, CheckCircle2, AlertCircle, Printer, Gift } from 'lucide-react';
import type { CartItem, InvoiceData, UserProfile } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { InvoiceReceiptModal } from './InvoiceReceiptModal';
import { EarnPointsAnimation } from './EarnPointsAnimation';

interface CartDrawerProps {
  open: boolean;
  lang: Lang;
  items: CartItem[];
  user?: UserProfile | null;
  seoSettings?: Record<string, string>;
  paymentGateways?: {
    cod: string;
    sslcommerz: string;
    bkash: string;
    nagad: string;
  };
  initialAffiliateCode?: string;
  onClose: () => void;
  onUpdateQty: (idx: number, delta: number) => void;
  onClearBag: () => void;
  onTrackOrder?: (orderNumber: string) => void;
  onOpenFullCheckout?: () => void;
  onRefreshUser?: () => void;
}

export function CartDrawer({
  open,
  lang,
  items,
  user = null,
  seoSettings = {},
  paymentGateways,
  initialAffiliateCode = '',
  onClose,
  onUpdateQty,
  onClearBag,
  onTrackOrder,
  onOpenFullCheckout,
  onRefreshUser,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [district, setDistrict] = useState('Dhaka');
  const [paymentMethod, setPaymentMethod] = useState<
    'cod' | 'sslcommerz_pending' | 'bkash_pending' | 'nagad_pending'
  >('cod');
  const [affiliateCode, setAffiliateCode] = useState(initialAffiliateCode);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    description: string;
    discountBdt: number;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountBdt: number;
  } | null>(null);
  const [voucherMsg, setVoucherMsg] = useState('');
  const [validatingVoucher, setValidatingVoucher] = useState(false);

  const [useLoyaltyCredit, setUseLoyaltyCredit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderNumber: string;
    invoiceNumber: string;
    subtotalBdt: number;
    totalBdt: number;
    deliveryFeeBdt: number;
    discountBdt: number;
    creditRedeemedBdt: number;
    creditEarnedBdt: number;
    previousBalanceBdt: number;
    earnRatePct: number;
    isGuest: boolean;
    couponCode?: string | null;
    voucherCode?: string | null;
    invoice: InvoiceData;
  } | null>(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.price_bdt * item.qty, 0);
  const estAffiliateDiscount = affiliateCode.trim().toUpperCase() === 'FARHAN6' ? Math.round(subtotal * 0.05) : 0;
  const estCouponDiscount = appliedCoupon ? Math.min(subtotal, appliedCoupon.discountBdt) : 0;
  const estVoucherDiscount = appliedVoucher
    ? Math.min(Math.max(0, subtotal - estAffiliateDiscount - estCouponDiscount), appliedVoucher.discountBdt)
    : 0;
  const estDiscount = Math.min(subtotal, estAffiliateDiscount + estCouponDiscount + estVoucherDiscount);
  const availableCredit = Number(user?.credit_balance_bdt || 0);
  const creditToRedeem =
    useLoyaltyCredit && user ? Math.min(availableCredit, Math.max(0, subtotal - estDiscount)) : 0;
  const netSubtotal = Math.max(0, subtotal - estDiscount - creditToRedeem);
  const estDelivery = netSubtotal >= 5000 ? 0 : district === 'Dhaka' ? 80 : 150;
  const estTotal = netSubtotal + estDelivery;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setValidatingCoupon(true);
    setCouponMsg('');
    try {
      const res = await fetch('/api/v1/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotalBdt: subtotal }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setAppliedCoupon(null);
        setCouponMsg(data.error || 'Invalid coupon code.');
        return;
      }
      setAppliedCoupon({
        code: data.coupon.code,
        description: data.coupon.description,
        discountBdt: data.discountBdt,
      });
      setCouponMsg(`Applied ${data.coupon.code}: -BDT ${Number(data.discountBdt).toLocaleString()}`);
    } catch {
      setCouponMsg('Could not validate promo code right now.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleApplyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return;
    setValidatingVoucher(true);
    setVoucherMsg('');
    try {
      const res = await fetch('/api/v1/loyalty/vouchers/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotalBdt: Math.max(0, subtotal - estAffiliateDiscount - estCouponDiscount),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setAppliedVoucher(null);
        setVoucherMsg(data.error || 'Invalid gift voucher code.');
        return;
      }
      setAppliedVoucher({
        code: data.voucher.code,
        discountBdt: data.discountBdt,
      });
      setVoucherMsg(`Gift Voucher ${data.voucher.code}: -BDT ${Number(data.discountBdt).toLocaleString()}`);
    } catch {
      setVoucherMsg('Could not validate gift voucher.');
    } finally {
      setValidatingVoucher(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const prevBalanceSnapshot = Math.max(0, Number(user?.credit_balance_bdt || 0) - creditToRedeem);
    const earnRatePctSnapshot = user?.phone_verified === 1 ? 3 : 2;
    const isGuestOrder = !user;
    let attributedCampaignId: string | undefined;
    try {
      attributedCampaignId = sessionStorage.getItem('sk_attributed_campaign') || undefined;
    } catch {
      attributedCampaignId = undefined;
    }
    try {
      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          shippingAddress,
          district,
          paymentMethod,
          affiliateCode: affiliateCode.trim() || undefined,
          couponCode: appliedCoupon?.code || (couponInput.trim() ? couponInput.trim().toUpperCase() : undefined),
          voucherCode: appliedVoucher?.code || (voucherInput.trim() ? voucherInput.trim().toUpperCase() : undefined),
          attributedCampaignId,
          redeemCreditBdt: creditToRedeem,
          items: items.map((i) => ({
            productId: i.product.id,
            size: i.size,
            color: i.color,
            qty: i.qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not place order.');
        return;
      }
      const ord = data.order;
      const builtInvoice: InvoiceData = {
        invoiceNumber: ord.invoiceNumber || `INV-${ord.orderNumber}`,
        orderNumber: ord.orderNumber,
        issuedAt: ord.createdAt || new Date().toISOString(),
        seller: {
          brandName: 'SWAPNO KUTHEIR',
          brandNameBn: 'স্বপ্ন কুঠির',
          address:
            seoSettings.office_address ||
            seoSettings.flagship_address ||
            'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.',
          supportPhone: seoSettings.support_phone || '+8809658182256',
          supportEmail: seoSettings.support_email || 'info@swapsnokutheir.com',
          website: seoSettings.official_website || 'https://swapsnokutheir.com',
        },
        customer: {
          name: ord.customerName || customerName,
          phone: ord.customerPhone || customerPhone,
          email: ord.customerEmail || customerEmail || null,
          shippingAddress: ord.shippingAddress || shippingAddress,
          district: ord.district || district,
        },
        paymentMethod: ord.paymentMethod || paymentMethod,
        paymentStatus: ord.paymentStatus || 'pending',
        orderStatus: ord.orderStatus || 'confirmed',
        items: ord.items || [],
        subtotalBdt: Number(ord.subtotalBdt || 0),
        discountBdt: Number(ord.discountBdt || 0),
        couponCode: ord.couponCode || null,
        affiliateCode: ord.affiliateCode || null,
        voucherCode: ord.voucherCode || null,
        creditRedeemedBdt: Number(ord.creditRedeemedBdt || 0),
        creditEarnedBdt: Number(ord.creditEarnedBdt || 0),
        deliveryFeeBdt: Number(ord.deliveryFeeBdt || 0),
        totalBdt: Number(ord.totalBdt || 0),
      };

      setConfirmedOrder({
        orderNumber: ord.orderNumber,
        invoiceNumber: builtInvoice.invoiceNumber,
        subtotalBdt: builtInvoice.subtotalBdt,
        totalBdt: builtInvoice.totalBdt,
        deliveryFeeBdt: builtInvoice.deliveryFeeBdt,
        discountBdt: builtInvoice.discountBdt,
        creditRedeemedBdt: builtInvoice.creditRedeemedBdt,
        creditEarnedBdt: builtInvoice.creditEarnedBdt,
        previousBalanceBdt: prevBalanceSnapshot,
        earnRatePct: earnRatePctSnapshot,
        isGuest: isGuestOrder,
        couponCode: ord.couponCode,
        voucherCode: ord.voucherCode,
        invoice: builtInvoice,
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponMsg('');
      setAppliedVoucher(null);
      setVoucherInput('');
      setVoucherMsg('');
      setUseLoyaltyCredit(false);
      onClearBag();
      onRefreshUser?.();
    } catch {
      setError('Network error while submitting order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#050608]/80 backdrop-blur-xs">
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-white/15 bg-[#131418] text-[#F5F0E7] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0B0C0F] px-6 py-4 text-[#F5F0E7]">
          <div>
            <h2 className="font-display text-2xl font-semibold">
              {lang === 'bn' ? 'শপিং ব্যাগ ও চেকআউট' : 'Shopping Bag & Checkout'}
            </h2>
            {onOpenFullCheckout && items.length > 0 && !confirmedOrder && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullCheckout();
                }}
                className="mt-0.5 text-[11px] font-medium text-[#D6C19A] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সম্পূর্ণ চেকআউট পেজে যান →' : 'Open Full Checkout View →'}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label="Close bag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-[#1A1C22] text-[#D6C19A] hover:text-[#F5F0E7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {confirmedOrder ? (
            <div className="space-y-5">
              <div className="rounded-lg border border-[#32856A]/45 bg-[#1A1C22] p-6 space-y-4">
                <div className="flex items-center gap-3 text-[#4CC38A]">
                  <CheckCircle2 className="h-6 w-6 shrink-0" />
                  <div>
                    <h3 className="text-lg font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? 'অর্ডার নিশ্চিত হয়েছে' : 'Order Confirmed'}
                    </h3>
                    <div className="text-[11px] font-mono-tabular text-[#C8B69E]">
                      {confirmedOrder.invoiceNumber}
                    </div>
                  </div>
                </div>
                <p className="text-sm text-[#C8B69E]">
                  {lang === 'bn'
                    ? 'আপনার অর্ডার ও রিয়েল-টাইম ইনভয়েস সফলভাবে তৈরি হয়েছে।'
                    : 'Your order and real-time commercial invoice are ready below.'}
                </p>
                {confirmedOrder.invoice.items.length > 0 && (
                  <div className="border-t border-white/10 pt-3 space-y-1.5 text-xs">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#D6C19A]">
                      {lang === 'bn' ? 'ক্রয়কৃত পণ্যের তালিকা' : 'Itemized Invoice Summary'} ·{' '}
                      {confirmedOrder.invoice.paymentMethod === 'cod'
                        ? 'Cash on Delivery'
                        : confirmedOrder.invoice.paymentMethod}
                    </div>
                    {confirmedOrder.invoice.items.map((item, idx) => (
                      <div key={`${item.sku}-${idx}`} className="flex justify-between gap-2 text-[11px]">
                        <span className="text-[#F5F0E7] truncate">
                          {item.name} ({item.size}, {item.color}) × {item.qty}
                        </span>
                        <span className="font-mono-tabular text-[#D6C19A] shrink-0">
                          BDT {Number(item.lineTotalBdt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="space-y-2 border-t border-white/10 pt-4 text-sm font-mono-tabular">
                  <div className="flex justify-between">
                    <span className="font-sans text-[#C8B69E]">Order Number</span>
                    <span className="font-semibold text-[#D6C19A]">{confirmedOrder.orderNumber}</span>
                  </div>
                  {confirmedOrder.discountBdt > 0 && (
                    <div className="flex justify-between text-[#4CC38A]">
                      <span className="font-sans">
                        Savings{' '}
                        {confirmedOrder.couponCode || confirmedOrder.voucherCode
                          ? `(${[confirmedOrder.couponCode, confirmedOrder.voucherCode].filter(Boolean).join(', ')})`
                          : ''}
                      </span>
                      <span>-BDT {confirmedOrder.discountBdt.toLocaleString()}</span>
                    </div>
                  )}
                  {confirmedOrder.creditRedeemedBdt > 0 && (
                    <div className="flex justify-between text-[#4CC38A]">
                      <span className="font-sans">Loyalty Credit</span>
                      <span>-BDT {confirmedOrder.creditRedeemedBdt.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="font-sans text-[#C8B69E]">Delivery Fee</span>
                    <span className="text-[#F5F0E7]">BDT {confirmedOrder.deliveryFeeBdt.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between border-t border-white/10 pt-2 text-base font-semibold text-[#F5F0E7]">
                    <span className="font-sans">Total Payable</span>
                    <span>BDT {confirmedOrder.totalBdt.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <EarnPointsAnimation
                variant="inline-celebration"
                lang={lang}
                eventId={confirmedOrder.orderNumber}
                earnedPoints={
                  confirmedOrder.isGuest
                    ? Math.max(10, Math.round(confirmedOrder.subtotalBdt * 0.02))
                    : confirmedOrder.creditEarnedBdt
                }
                previousBalance={confirmedOrder.previousBalanceBdt}
                earnRatePct={confirmedOrder.earnRatePct}
                isGuest={confirmedOrder.isGuest}
              />

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInvoiceModalOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D6C19A] py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  {lang === 'bn' ? 'রিয়েল-টাইম ইনভয়েস দেখুন / প্রিন্ট করুন' : 'View / Print Real-Time Invoice'}
                </button>
                {onTrackOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      const num = confirmedOrder.orderNumber;
                      setConfirmedOrder(null);
                      onClose();
                      onTrackOrder(num);
                    }}
                    className="w-full rounded-md border border-white/15 bg-[#1A1C22] py-2.5 text-sm font-semibold text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                  >
                    Track Delivery Status →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="w-full rounded-md border border-transparent py-2 text-xs font-medium text-[#C8B69E] hover:text-[#F5F0E7] cursor-pointer"
                >
                  Continue Exploring
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-sm text-[#C8B69E]">Your Swapno Kutheir bag is currently empty.</p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-[#D6C19A] px-5 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
              >
                Browse Collection
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {items.map((item, idx) => (
                  <div
                    key={`${item.product.id}-${item.size}-${item.color}`}
                    className="flex gap-4 rounded-lg border border-white/10 bg-[#0B0C0F] p-3"
                  >
                    <img
                      src={resolveProductMedia(item.product.media_key)}
                      alt={item.product.name}
                      className="h-20 w-16 rounded object-cover shrink-0 border border-white/10"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-sm font-semibold text-[#F5F0E7]">{item.product.name}</div>
                      <div className="text-xs text-[#C8B69E]">
                        {item.color} · Size {item.size}
                      </div>
                      <div className="mt-1 text-xs font-mono-tabular font-semibold text-[#D6C19A]">
                        BDT {(item.product.price_bdt * item.qty).toLocaleString()}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(idx, -1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-mono-tabular w-6 text-center text-[#F5F0E7]">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(idx, 1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handlePlaceOrder} className="space-y-4 border-t border-white/10 pt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D6C19A]">
                  Delivery &amp; Payment Verification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone (+8801...)"
                    className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
                  >
                    <option value="Dhaka">Dhaka Metro (BDT 80)</option>
                    <option value="Chattogram">Chattogram (BDT 150)</option>
                    <option value="Sylhet">Sylhet (BDT 150)</option>
                    <option value="Rajshahi">Rajshahi (BDT 150)</option>
                    <option value="Khulna">Khulna (BDT 150)</option>
                  </select>
                </div>

                <textarea
                  required
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House, Road, Sector / Area..."
                  className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />

                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (appliedCoupon && e.target.value.toUpperCase() !== appliedCoupon.code) {
                          setAppliedCoupon(null);
                        }
                      }}
                      placeholder="Promo Coupon Code (e.g. ATELIER10)"
                      className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyCoupon()}
                      disabled={validatingCoupon || !couponInput.trim()}
                      className="rounded-md border border-white/15 bg-[#1A1C22] px-3.5 py-2 text-xs font-semibold text-[#D6C19A] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                    >
                      {validatingCoupon ? 'Checking...' : 'Apply'}
                    </button>
                  </div>
                  {couponMsg && (
                    <p className={`text-[11px] font-mono-tabular ${appliedCoupon ? 'text-[#4CC38A]' : 'text-[#D6C19A]'}`}>
                      {couponMsg}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={voucherInput}
                      onChange={(e) => {
                        setVoucherInput(e.target.value.toUpperCase());
                        if (appliedVoucher && e.target.value.toUpperCase() !== appliedVoucher.code) {
                          setAppliedVoucher(null);
                        }
                      }}
                      placeholder="Gift Voucher Code (e.g. SKGIFT-...)"
                      className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyVoucher()}
                      disabled={validatingVoucher || !voucherInput.trim()}
                      className="rounded-md border border-white/15 bg-[#1A1C22] px-3.5 py-2 text-xs font-semibold text-[#D6C19A] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                    >
                      {validatingVoucher ? '...' : 'Voucher'}
                    </button>
                  </div>
                  {voucherMsg && (
                    <p className={`text-[11px] font-mono-tabular ${appliedVoucher ? 'text-[#4CC38A]' : 'text-[#D6C19A]'}`}>
                      {voucherMsg}
                    </p>
                  )}

                  {user && availableCredit > 0 && (
                    <label className="flex items-center justify-between rounded-md border border-[#D6C19A]/45 bg-[#0B0C0F] px-3 py-2 text-xs cursor-pointer">
                      <span className="inline-flex items-center gap-2 text-[#F5F0E7]">
                        <input
                          type="checkbox"
                          checked={useLoyaltyCredit}
                          onChange={(e) => setUseLoyaltyCredit(e.target.checked)}
                          className="accent-[#D6C19A]"
                        />
                        <Gift className="h-3.5 w-3.5 text-[#D6C19A]" />
                        <span>Redeem Store Credits (BDT {availableCredit.toLocaleString()})</span>
                      </span>
                      {useLoyaltyCredit && (
                        <span className="font-mono-tabular font-semibold text-[#4CC38A]">
                          -BDT {creditToRedeem.toLocaleString()}
                        </span>
                      )}
                    </label>
                  )}

                  <input
                    value={affiliateCode}
                    onChange={(e) => setAffiliateCode(e.target.value.toUpperCase())}
                    placeholder="Partner Referral Code (optional, e.g. FARHAN6)"
                    className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#C8B69E]">Payment Method</span>
                  <div className="space-y-2 text-xs">
                    <label className="flex items-center justify-between gap-2.5 rounded-md border border-white/15 bg-[#0B0C0F] p-3 cursor-pointer">
                      <span className="flex items-center gap-2.5 text-[#F5F0E7] font-medium">
                        <input
                          type="radio"
                          name="payMethod"
                          checked={paymentMethod === 'cod'}
                          onChange={() => setPaymentMethod('cod')}
                          className="accent-[#D6C19A]"
                        />
                        <span>Cash on Delivery (COD)</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#4CC38A]">Active</span>
                    </label>
                    <label className="flex items-center justify-between gap-2.5 rounded-md border border-white/15 bg-[#0B0C0F] p-3 text-[#C8B69E] cursor-pointer">
                      <span className="flex items-center gap-2.5 text-[#F5F0E7]">
                        <input
                          type="radio"
                          name="payMethod"
                          checked={paymentMethod === 'sslcommerz_pending'}
                          onChange={() => setPaymentMethod('sslcommerz_pending')}
                          className="accent-[#D6C19A]"
                        />
                        SSLCommerz Cards / MFS
                      </span>
                      <span className="font-mono-tabular text-[11px]">
                        {paymentGateways?.sslcommerz === 'configured' ? 'Ready' : 'Requires Gateway Keys'}
                      </span>
                    </label>
                    <label className="flex items-center justify-between gap-2.5 rounded-md border border-white/15 bg-[#0B0C0F] p-3 text-[#C8B69E] cursor-pointer">
                      <span className="flex items-center gap-2.5 text-[#F5F0E7]">
                        <input
                          type="radio"
                          name="payMethod"
                          checked={paymentMethod === 'bkash_pending'}
                          onChange={() => setPaymentMethod('bkash_pending')}
                          className="accent-[#D6C19A]"
                        />
                        bKash Merchant PGW
                      </span>
                      <span className="font-mono-tabular text-[11px]">
                        {paymentGateways?.bkash === 'configured' ? 'Ready' : 'Requires Merchant Keys'}
                      </span>
                    </label>
                    <label className="flex items-center justify-between gap-2.5 rounded-md border border-white/15 bg-[#0B0C0F] p-3 text-[#C8B69E] cursor-pointer">
                      <span className="flex items-center gap-2.5 text-[#F5F0E7]">
                        <input
                          type="radio"
                          name="payMethod"
                          checked={paymentMethod === 'nagad_pending'}
                          onChange={() => setPaymentMethod('nagad_pending')}
                          className="accent-[#D6C19A]"
                        />
                        Nagad Merchant PGW
                      </span>
                      <span className="font-mono-tabular text-[11px]">
                        {paymentGateways?.nagad === 'configured' ? 'Ready' : 'Requires Merchant Keys'}
                      </span>
                    </label>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-md border border-[#E0736D]/50 bg-[#E0736D]/10 p-3 text-xs text-[#E0736D]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-1.5 border-t border-white/10 pt-4 text-xs font-mono-tabular">
                  <div className="flex justify-between text-[#C8B69E]">
                    <span className="font-sans">Subtotal</span>
                    <span>BDT {subtotal.toLocaleString()}</span>
                  </div>
                  {estDiscount > 0 && (
                    <div className="flex justify-between text-[#4CC38A]">
                      <span className="font-sans">Discount &amp; Voucher Savings</span>
                      <span>-BDT {estDiscount.toLocaleString()}</span>
                    </div>
                  )}
                  {creditToRedeem > 0 && (
                    <div className="flex justify-between text-[#4CC38A]">
                      <span className="font-sans">Loyalty Credit Applied</span>
                      <span>-BDT {creditToRedeem.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#C8B69E]">
                    <span className="font-sans">Delivery ({netSubtotal >= 5000 ? 'Free over 5,000' : district})</span>
                    <span>BDT {estDelivery.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-base font-semibold text-[#F5F0E7]">
                    <span className="font-sans">Total</span>
                    <span className="text-[#D6C19A]">BDT {estTotal.toLocaleString()}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-md bg-[#D6C19A] py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting ? 'Confirming Order...' : 'Confirm Order'}
                </button>
              </form>
            </>
          )}
        </div>
      </aside>

      {confirmedOrder && (
        <InvoiceReceiptModal
          open={invoiceModalOpen}
          orderNumber={confirmedOrder.orderNumber}
          initialInvoice={confirmedOrder.invoice}
          lang={lang}
          onClose={() => setInvoiceModalOpen(false)}
        />
      )}
    </div>
  );
}
