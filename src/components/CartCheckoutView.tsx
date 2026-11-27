import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Gift,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import type { CartItem, InvoiceData, LisaPublicConfig, UserProfile } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { InvoiceReceiptModal } from './InvoiceReceiptModal';
import { EarnPointsAnimation } from './EarnPointsAnimation';

interface CartCheckoutViewProps {
  mode: 'cart' | 'checkout' | 'success';
  orderNumberSuccess?: string;
  lang: Lang;
  items: CartItem[];
  user?: UserProfile | null;
  seoSettings?: Record<string, string>;
  lisaConfig?: LisaPublicConfig;
  paymentGateways?: {
    cod: string;
    sslcommerz: string;
    bkash: string;
    nagad: string;
  };
  initialAffiliateCode?: string;
  onUpdateQty: (idx: number, delta: number) => void;
  onClearBag: () => void;
  onNavigateUrl: (url: string) => void;
  onRefreshUser?: () => void;
}

export function CartCheckoutView({
  mode,
  orderNumberSuccess,
  lang,
  items,
  user = null,
  seoSettings = {},
  lisaConfig,
  paymentGateways,
  initialAffiliateCode = '',
  onUpdateQty,
  onClearBag,
  onNavigateUrl,
  onRefreshUser,
}: CartCheckoutViewProps) {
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

  const [lastPlacedInvoice, setLastPlacedInvoice] = useState<InvoiceData | null>(null);
  const [lastCheckoutPoints, setLastCheckoutPoints] = useState<{
    previousBalance: number;
    earnedPoints: number;
    earnRatePct: number;
    isGuest: boolean;
  } | null>(null);
  const [lastPhoneHint, setLastPhoneHint] = useState('');
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savingCartHelp, setSavingCartHelp] = useState(false);
  const [cartHelpMsg, setCartHelpMsg] = useState('');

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
  const freeThresholdProgress = Math.min(100, Math.round((netSubtotal / 5000) * 100));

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
      setCouponMsg('Could not validate promo code.');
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
        setError(data.error || 'Unable to place order.');
        return;
      }
      const ord = data.order;
      const builtInvoice: InvoiceData = {
        invoiceNumber: ord.invoiceNumber || `INV-${ord.orderNumber}`,
        orderNumber: ord.orderNumber,
        issuedAt: ord.createdAt || new Date().toISOString(),
        seller: {
          brandName: seoSettings.brand_name_en || 'SWAPNO KUTHEIR',
          brandNameBn: seoSettings.brand_name_bn || 'স্বপ্ন কুঠির',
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
      setLastPlacedInvoice(builtInvoice);
      setLastCheckoutPoints({
        previousBalance: prevBalanceSnapshot,
        earnedPoints: isGuestOrder
          ? Math.max(10, Math.round(builtInvoice.subtotalBdt * 0.02))
          : builtInvoice.creditEarnedBdt,
        earnRatePct: earnRatePctSnapshot,
        isGuest: isGuestOrder,
      });
      setLastPhoneHint(customerPhone);
      onClearBag();
      onRefreshUser?.();
      onNavigateUrl(`/order-success/${encodeURIComponent(ord.orderNumber)}`);
    } catch {
      setError('Network error submitting order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'success' && orderNumberSuccess) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-lg border border-white/12 bg-[#131418] p-8 text-center space-y-5 shadow-xl">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#4CC38A]" />
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
              {lang === 'bn' ? 'অর্ডার নিশ্চিত হয়েছে' : 'ORDER CONFIRMED'}
            </span>
            <h1 className="font-display text-3xl font-semibold text-[#F5F0E7]">
              {lang === 'bn' ? 'আপনার অর্ডারের জন্য ধন্যবাদ' : 'Thank You for Shopping with Swapno Kutheir'}
            </h1>
            <p className="text-sm text-[#C8B69E]">
              {lang === 'bn'
                ? 'আপনার অর্ডারটি ডিসপ্যাচ টিমের কাছে এবং রিয়েল-টাইম ইনভয়েস প্রস্তুত করা হয়েছে।'
                : 'Your export-grade shipment is queued for quality check & your real-time invoice is ready.'}
            </p>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0C0F] px-5 py-4 font-mono-tabular">
            <span className="block text-[11px] uppercase text-[#C8B69E]">Order Number</span>
            <span className="text-xl font-bold text-[#D6C19A]">{orderNumberSuccess}</span>
          </div>

          {lastPlacedInvoice && lastPlacedInvoice.orderNumber === orderNumberSuccess && (
            <div className="rounded-md border border-[#D6C19A]/35 bg-[#0B0C0F] p-4 text-left text-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-[#D6C19A]">
                    {lang === 'bn' ? 'রিয়েল-টাইম অফিশিয়াল ইনভয়েস' : 'REAL-TIME OFFICIAL INVOICE'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#F5F0E7]">
                    {lastPlacedInvoice.invoiceNumber}
                  </span>
                </div>
                <span className="font-mono-tabular text-[11px] uppercase text-[#4CC38A]">
                  {lastPlacedInvoice.paymentMethod === 'cod' ? 'Cash on Delivery (COD)' : lastPlacedInvoice.paymentMethod}
                </span>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {lastPlacedInvoice.items.map((item, idx) => (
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

              <div className="border-t border-white/10 pt-2 space-y-1 font-mono-tabular text-[11px]">
                <div className="flex justify-between text-[#C8B69E]">
                  <span className="font-sans">{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                  <span>BDT {lastPlacedInvoice.subtotalBdt.toLocaleString()}</span>
                </div>
                {lastPlacedInvoice.discountBdt > 0 && (
                  <div className="flex justify-between text-[#4CC38A]">
                    <span className="font-sans">{lang === 'bn' ? 'ছাড় / ভাউচার' : 'Discount'}</span>
                    <span>-BDT {lastPlacedInvoice.discountBdt.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#C8B69E]">
                  <span className="font-sans">{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Fee'}</span>
                  <span>BDT {lastPlacedInvoice.deliveryFeeBdt.toLocaleString()}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-1.5 text-sm font-semibold text-[#F5F0E7]">
                  <span className="font-sans">{lang === 'bn' ? 'মোট পরিশোধযোগ্য' : 'Total Payable'}</span>
                  <span className="text-[#D6C19A]">BDT {lastPlacedInvoice.totalBdt.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          {lastCheckoutPoints && (
            <EarnPointsAnimation
              variant="inline-celebration"
              lang={lang}
              eventId={orderNumberSuccess}
              earnedPoints={lastCheckoutPoints.earnedPoints}
              previousBalance={lastCheckoutPoints.previousBalance}
              earnRatePct={lastCheckoutPoints.earnRatePct}
              isGuest={lastCheckoutPoints.isGuest}
              onOpenWallet={() => onNavigateUrl('/account')}
            />
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setInvoiceModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-md bg-[#D6C19A] px-5 py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              {lang === 'bn' ? 'রিয়েল-টাইম ইনভয়েস / প্রিন্ট' : 'View / Print Commercial Invoice'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateUrl(`/track-order?order=${encodeURIComponent(orderNumberSuccess)}`)}
              className="rounded-md border border-[#D6C19A]/45 bg-[#1A1C22] px-5 py-2.5 text-sm font-semibold text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0A0B0D] cursor-pointer"
            >
              {lang === 'bn' ? 'ডেলিভারি ট্র্যাক করুন' : 'Track Shipment Status'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateUrl('/shop')}
              className="rounded-md border border-white/15 bg-[#1A1C22] px-5 py-2.5 text-sm font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              {lang === 'bn' ? 'আরও শপিং করুন' : 'Continue Shopping'}
            </button>
          </div>
        </div>

        <InvoiceReceiptModal
          open={invoiceModalOpen}
          orderNumber={orderNumberSuccess}
          initialInvoice={lastPlacedInvoice?.orderNumber === orderNumberSuccess ? lastPlacedInvoice : null}
          phoneHint={lastPhoneHint}
          lang={lang}
          onClose={() => setInvoiceModalOpen(false)}
        />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => onNavigateUrl('/shop')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C8B69E] hover:text-[#D6C19A] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'bn' ? 'ক্যাটালগে ফিরুন' : 'Back to Catalogue'}</span>
        </button>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F0E7]">
          {mode === 'checkout'
            ? lang === 'bn'
              ? 'নিরাপদ চেকআউট'
              : 'Secure Checkout'
            : lang === 'bn'
            ? 'আপনার শপিং ব্যাগ'
            : 'Your Shopping Bag'}
        </h1>
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-white/10 bg-[#131418] p-12 text-center space-y-4">
          <ShoppingBag className="mx-auto h-10 w-10 text-[#D6C19A]" />
          <p className="text-sm text-[#C8B69E]">
            {lang === 'bn' ? 'আপনার শপিং ব্যাগটি বর্তমানে খালি।' : 'Your Swapno Kutheir bag is currently empty.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigateUrl('/shop')}
            className="rounded-md bg-[#D6C19A] px-5 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
          >
            {lang === 'bn' ? 'কালেকশন দেখুন' : 'Browse Collection'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Bag Items + Free Shipping Meter */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F0E7]">
                  <Truck className="h-3.5 w-3.5 text-[#D6C19A]" />
                  {netSubtotal >= 5000
                    ? lang === 'bn'
                      ? 'আপনি ফ্রি ডেলিভারি আনলক করেছেন!'
                      : 'Free Nationwide Delivery Unlocked!'
                    : lang === 'bn'
                    ? `ফ্রি ডেলিভারির জন্য আরও ৳${(5000 - netSubtotal).toLocaleString()} যোগ করুন`
                    : `Add BDT ${(5000 - netSubtotal).toLocaleString()} more for Free Delivery`}
                </span>
                <span className="font-mono-tabular font-semibold text-[#D6C19A]">{freeThresholdProgress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded bg-[#0B0C0F] border border-white/10">
                <div
                  className="h-full w-full bg-[#D6C19A] transition-transform duration-300"
                  style={{ transform: `scaleX(${freeThresholdProgress / 100})`, transformOrigin: 'left' }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={`${item.product.id}-${item.size}-${item.color}`}
                  className="flex gap-4 rounded-lg border border-white/10 bg-[#131418] p-4"
                >
                  <img
                    src={resolveProductMedia(item.product.media_key)}
                    alt={item.product.name}
                    className="h-24 w-20 rounded object-cover shrink-0 border border-white/10"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? item.product.name_bn : item.product.name}
                    </div>
                    <div className="text-xs text-[#C8B69E]">
                      {item.color} · Size {item.size} · {item.product.sku}
                    </div>
                    <div className="mt-1.5 text-sm font-mono-tabular font-semibold text-[#D6C19A]">
                      BDT {(item.product.price_bdt * item.qty).toLocaleString()}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(idx, -1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-mono-tabular text-[#F5F0E7]">{item.qty}</span>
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
          </div>

          {/* Checkout Form & Summary */}
          <form onSubmit={handlePlaceOrder} className="lg:col-span-6 rounded-lg border border-white/10 bg-[#131418] p-6 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D6C19A]">
              {lang === 'bn' ? 'ডেলিভারি ঠিকানা ও পেমেন্ট' : 'Delivery Address & Payment'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={lang === 'bn' ? 'আপনার পূর্ণ নাম' : 'Full Name'}
                className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
              <input
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={lang === 'bn' ? 'মোবাইল নম্বর (+8801...)' : 'Phone (+8801...)'}
                className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder={lang === 'bn' ? 'ইমেইল (ঐচ্ছিক)' : 'Email (optional)'}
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
                <option value="Barishal">Barishal (BDT 150)</option>
                <option value="Rangpur">Rangpur (BDT 150)</option>
                <option value="Mymensingh">Mymensingh (BDT 150)</option>
              </select>
            </div>

            <textarea
              required
              rows={2}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder={lang === 'bn' ? 'বাসা, রোড, সেক্টর / এলাকা...' : 'House, Road, Sector / Area...'}
              className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo Code (e.g. ATELIER10)"
                  className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  disabled={validatingCoupon || !couponInput.trim()}
                  className="rounded-md border border-white/15 bg-[#1A1C22] px-3.5 py-2 text-xs font-semibold text-[#D6C19A] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                >
                  {validatingCoupon ? '...' : lang === 'bn' ? 'প্রয়োগ' : 'Apply'}
                </button>
              </div>
              {couponMsg && <p className="text-[11px] font-mono-tabular text-[#D6C19A]">{couponMsg}</p>}

              <div className="flex gap-2">
                <input
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                  placeholder="Gift Voucher (e.g. SKGIFT-...)"
                  className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyVoucher()}
                  disabled={validatingVoucher || !voucherInput.trim()}
                  className="rounded-md border border-white/15 bg-[#1A1C22] px-3.5 py-2 text-xs font-semibold text-[#D6C19A] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                >
                  {validatingVoucher ? '...' : lang === 'bn' ? 'ভাউচার' : 'Voucher'}
                </button>
              </div>
              {voucherMsg && <p className="text-[11px] font-mono-tabular text-[#4CC38A]">{voucherMsg}</p>}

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
                    <span>
                      {lang === 'bn'
                        ? `স্টোর ক্রেডিট ব্যবহার করুন (ব্যালেন্স BDT ${availableCredit.toLocaleString()})`
                        : `Redeem Store Credit (BDT ${availableCredit.toLocaleString()})`}
                    </span>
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
                placeholder={lang === 'bn' ? 'পার্টনার কোড (ঐচ্ছিক, যেমন FARHAN6)' : 'Partner Code (optional, e.g. FARHAN6)'}
                className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
            </div>

            <div className="space-y-2 text-xs">
              <span className="block font-medium text-[#C8B69E]">
                {lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
              </span>
              {[
                { id: 'cod', label: 'Cash on Delivery (COD)', note: 'Active · Instant Invoice' },
                {
                  id: 'bkash_pending',
                  label: 'bKash Merchant PGW',
                  note: paymentGateways?.bkash === 'configured' ? 'Ready' : 'Requires Merchant Keys',
                },
                {
                  id: 'nagad_pending',
                  label: 'Nagad Merchant PGW',
                  note: paymentGateways?.nagad === 'configured' ? 'Ready' : 'Requires Merchant Keys',
                },
                {
                  id: 'sslcommerz_pending',
                  label: 'SSLCommerz Cards / MFS',
                  note: paymentGateways?.sslcommerz === 'configured' ? 'Ready' : 'Requires Gateway Keys',
                },
              ].map((m) => (
                <label
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-white/15 bg-[#0B0C0F] p-3 cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-[#F5F0E7]">
                    <input
                      type="radio"
                      name="checkoutPay"
                      checked={paymentMethod === m.id}
                      onChange={() => setPaymentMethod(m.id as typeof paymentMethod)}
                      className="accent-[#D6C19A]"
                    />
                    {m.label}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#C8B69E]">{m.note}</span>
                </label>
              ))}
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
                <span className="font-sans">Delivery ({netSubtotal >= 5000 ? 'Free' : district})</span>
                <span>BDT {estDelivery.toLocaleString()}</span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-base font-semibold text-[#F5F0E7]">
                <span className="font-sans">Total Payable</span>
                <span className="text-[#D6C19A]">BDT {estTotal.toLocaleString()}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D6C19A] py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{submitting ? 'Confirming Order...' : lang === 'bn' ? 'অর্ডার নিশ্চিত করুন' : 'Confirm & Place Order'}</span>
            </button>

            {(lisaConfig?.abandonedCartRecoveryEnabled ?? true) && (
              <div className="pt-2 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  disabled={savingCartHelp}
                  onClick={async () => {
                    setCartHelpMsg('');
                    if (!customerPhone.trim() || customerPhone.trim().length < 7) {
                      setCartHelpMsg(
                        lang === 'bn'
                          ? 'প্রথমে উপরের ঘরে আপনার মোবাইল / হোয়াটসঅ্যাপ নম্বর দিন।'
                          : 'Enter your phone / WhatsApp number above first so LISA team can reach you.'
                      );
                      return;
                    }
                    setSavingCartHelp(true);
                    try {
                      const res = await fetch('/api/v1/inquiries', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          inquiryType: 'abandoned_cart',
                          name: customerName.trim() || user?.name || 'Saved Cart Shopper',
                          phone: customerPhone.trim(),
                          email: customerEmail.trim() || undefined,
                          subject: `Saved Bag & Sizing Assistance (${items.length} items)`,
                          message: `Opted-in to save ${items.length} cart items (est. BDT ${estTotal.toLocaleString()}) for sizing/WhatsApp confirmation.`,
                          sourceChannel: 'checkout',
                          cartSnapshot: items.map((i) => ({
                            productId: i.product.id,
                            sku: i.product.sku,
                            name: i.product.name,
                            size: i.size,
                            color: i.color,
                            qty: i.qty,
                          })),
                        }),
                      });
                      const data = await res.json();
                      setCartHelpMsg(
                        res.ok
                          ? lang === 'bn'
                            ? `আপনার ব্যাগ সংরক্ষিত হয়েছে (${data.inquiry?.id}) — শীঘ্রই হোয়াটসঅ্যাপ/ফোনে সহায়তা পাবেন।`
                            : `Bag saved (${data.inquiry?.id}). LISA concierge team can assist via WhatsApp.`
                          : data.error || 'Could not save cart request.'
                      );
                    } catch {
                      setCartHelpMsg('Network error saving cart assistance request.');
                    } finally {
                      setSavingCartHelp(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#32856A]/50 bg-[#32856A]/15 py-2 text-xs font-medium text-[#4CC38A] hover:bg-[#32856A]/25 disabled:opacity-50 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>
                    {savingCartHelp
                      ? 'Saving...'
                      : lang === 'bn'
                      ? 'ব্যাগ সেভ ও LISA WhatsApp সহায়তা চান'
                      : 'Save Cart & Request LISA WhatsApp Assistance'}
                  </span>
                </button>
                {cartHelpMsg && <p className="text-[11px] text-[#D6C19A] text-center">{cartHelpMsg}</p>}
              </div>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
