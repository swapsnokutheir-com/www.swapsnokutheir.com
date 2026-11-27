import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Shield,
  Package,
  Store,
  Share2,
  LogOut,
  ArrowRight,
  Clock,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  Heart,
  FileSpreadsheet,
  Trash2,
  Smartphone,
  Award,
  Gift,
  FileText,
  Check,
  Copy,
  CreditCard,
  ShoppingBag,
  CheckSquare,
  Square,
} from 'lucide-react';
import type { CreditLedgerEntry, GiftVoucher, Product, UserProfile } from '../types/commerce';
import { resolveProductMedia } from '../data/media';
import { useFirebase } from '../contexts/FirebaseContext';
import { GoogleSignInButton } from './GoogleSignInButton';
import { GoogleSheetsPickerPanel } from './GoogleSheetsPickerPanel';
import { OrderTracking } from './OrderTracking';
import { InvoiceReceiptModal } from './InvoiceReceiptModal';
import { CustomerMembershipDashboard } from './CustomerMembershipDashboard';

interface OrderHistoryItem {
  productId?: string;
  sku?: string;
  name?: string;
  size?: string;
  color?: string;
  qty?: number;
  unitPriceBdt?: number;
  lineTotalBdt?: number;
}

interface OrderHistoryRecord {
  id: string;
  order_number: string;
  customer_name: string;
  district: string;
  shipping_address?: string;
  payment_method: string;
  payment_status: string;
  order_status: string;
  subtotal_bdt: number;
  discount_bdt: number;
  delivery_fee_bdt: number;
  total_bdt: number;
  affiliate_code?: string | null;
  items_json?: string;
  items?: OrderHistoryItem[];
  created_at: string;
}

interface AccountPartnerModalProps {
  open: boolean;
  user: UserProfile | null;
  products?: Product[];
  initialTab?: 'account' | 'membership' | 'loyalty' | 'wishlist' | 'workspace' | 'orders' | 'track' | 'vendor' | 'affiliate';
  onInspectProductSlug?: (slug: string) => void;
  onClose: () => void;
  onAuthChange: (user: UserProfile | null) => void;
  onOpenAstraAdmin?: () => void;
  onOpenOrderTracking?: (orderNumber?: string) => void;
  onAddToCart?: (product: Product, size: string, color: string) => void;
  onOpenCompare?: (products: Product[]) => void;
}

function getOrderStatusTone(status: string): string {
  switch (status.toLowerCase()) {
    case 'delivered':
      return 'text-[#4CC38A]';
    case 'shipped':
    case 'packed':
    case 'confirmed':
      return 'text-[#D6C19A]';
    case 'cancelled':
      return 'text-[#E0736D]';
    default:
      return 'text-[#C8B69E]';
  }
}

export function AccountPartnerModal({
  open,
  user,
  products = [],
  initialTab = 'account',
  onInspectProductSlug,
  onClose,
  onAuthChange,
  onOpenAstraAdmin,
  onOpenOrderTracking,
  onAddToCart,
  onOpenCompare,
}: AccountPartnerModalProps) {
  const {
    firebaseUser,
    wishlist,
    authBusy,
    authError,
    signInGoogle,
    signOutGoogle,
    removeWishlistItem,
    clearWishlist,
  } = useFirebase();
  const [wishlistSelectedIds, setWishlistSelectedIds] = useState<Set<string>>(new Set());
  const [accountClearConfirm, setAccountClearConfirm] = useState(false);
  const [tab, setTab] = useState<'account' | 'membership' | 'loyalty' | 'wishlist' | 'workspace' | 'orders' | 'track' | 'vendor' | 'affiliate'>(initialTab);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaHint, setMfaHint] = useState('');
  const [authMsg, setAuthMsg] = useState('');

  // Phone OTP Verification & User ID copy state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [otpMsg, setOtpMsg] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [copiedUserId, setCopiedUserId] = useState(false);

  // Loyalty Wallet & Gift Vouchers
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [walletEarnRate, setWalletEarnRate] = useState<number>(2);
  const [walletLedger, setWalletLedger] = useState<CreditLedgerEntry[]>([]);
  const [walletVouchers, setWalletVouchers] = useState<GiftVoucher[]>([]);
  const [walletLoading, setWalletLoading] = useState(false);
  const [claimAmount, setClaimAmount] = useState('250');
  const [claimMsg, setClaimMsg] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [copiedVoucher, setCopiedVoucher] = useState<string | null>(null);

  // Customer Order History & Invoice Modal
  const [orderHistory, setOrderHistory] = useState<OrderHistoryRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [selectedTrackOrder, setSelectedTrackOrder] = useState('');
  const [invoiceOrderNumber, setInvoiceOrderNumber] = useState<string | null>(null);

  // Vendor Portal
  const [vendorInfo, setVendorInfo] = useState<Record<string, unknown> | null>(null);
  const [bizName, setBizName] = useState('');
  const [tradeLicense, setTradeLicense] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [vendorDistrict, setVendorDistrict] = useState('Dhaka');
  const [vendorMsg, setVendorMsg] = useState('');

  // Affiliate Portal
  const [affInfo, setAffInfo] = useState<Record<string, unknown> | null>(null);
  const [affPayouts, setAffPayouts] = useState<Array<Record<string, unknown>>>([]);
  const [affCodeInput, setAffCodeInput] = useState('');
  const [payoutAmt, setPayoutAmt] = useState('500');
  const [payoutRef, setPayoutRef] = useState('');
  const [affMsg, setAffMsg] = useState('');

  const loadOrderHistory = useCallback(async () => {
    if (!user) {
      setOrderHistory([]);
      setOrdersError('');
      return;
    }
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const res = await fetch('/api/v1/orders');
      const data = await res.json();
      if (!res.ok) {
        setOrdersError(data.error || 'Unable to load your order history.');
        return;
      }
      setOrderHistory(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setOrdersError('Network error retrieving your order history.');
    } finally {
      setOrdersLoading(false);
    }
  }, [user]);

  const loadWallet = useCallback(async () => {
    if (!user) {
      setWalletLedger([]);
      setWalletVouchers([]);
      return;
    }
    setWalletLoading(true);
    try {
      const res = await fetch('/api/v1/loyalty/wallet');
      const data = await res.json();
      if (res.ok) {
        setWalletBalance(Number(data.creditBalanceBdt || 0));
        setWalletEarnRate(Number(data.earnRatePct || 2));
        setWalletLedger(Array.isArray(data.ledger) ? data.ledger : []);
        setWalletVouchers(Array.isArray(data.vouchers) ? data.vouchers : []);
      }
    } catch {
      // ignore network error
    } finally {
      setWalletLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (user?.phone) {
      setOtpPhone(user.phone);
    }
    if (user?.credit_balance_bdt !== undefined) {
      setWalletBalance(Number(user.credit_balance_bdt || 0));
    }
  }, [user]);

  useEffect(() => {
    if (!open || !user) return;
    fetch('/api/v1/vendors/me')
      .then((r) => r.json())
      .then((d) => setVendorInfo(d.vendor || null))
      .catch(() => {});
    fetch('/api/v1/affiliates/me')
      .then((r) => r.json())
      .then((d) => {
        setAffInfo(d.affiliate || null);
        setAffPayouts(d.payouts || []);
      })
      .catch(() => {});
    void loadOrderHistory();
    void loadWallet();
  }, [open, user, loadOrderHistory, loadWallet]);

  if (!open) return null;

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg('');
    const endpoint = authMode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authMode === 'register') {
      headers['Idempotency-Key'] = `reg_${email.trim().toLowerCase()}_${name.trim().toLowerCase()}`;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        authMode === 'login'
          ? { identifier: email.trim(), password }
          : { email: email.trim(), password, name: name.trim(), ...(regPhone.trim() ? { phone: regPhone.trim() } : {}) }
      ),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMsg(data.error || 'Authentication failed.');
      return;
    }
    if (data.requiresMfa) {
      setMfaRequired(true);
      setMfaHint(data.mfaDevChallengeHint || '');
      onAuthChange(data.user);
      setAuthMsg('MFA challenge generated for privileged account. Enter the 6-digit verification code.');
      return;
    }
    onAuthChange(data.user);
    setAuthMsg('Signed in successfully.');
  };

  const verifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg('');
    const res = await fetch('/api/v1/auth/mfa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: mfaCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthMsg(data.error || 'Invalid MFA code.');
      return;
    }
    setMfaRequired(false);
    if (user) {
      onAuthChange({ ...user, mfa_verified: 1 });
    }
    setAuthMsg('MFA verified. Privileged Astra controls unlocked.');
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpPhone.trim() || otpBusy) return;
    setOtpBusy(true);
    setOtpMsg('');
    setOtpHint('');
    try {
      const res = await fetch('/api/v1/auth/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: otpPhone.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpMsg(data.error || 'Could not send phone OTP.');
        return;
      }
      setOtpSent(true);
      setOtpPhone(data.phone || otpPhone.trim());
      setOtpHint(data.otpDevHint || '');
      setOtpMsg(
        data.smsDeliveredLive
          ? `6-digit OTP sent via live SMS to ${data.phone}.`
          : `OTP generated for ${data.phone}. Enter your 6-digit code below.`
      );
    } catch {
      setOtpMsg('Network error sending verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim() || otpBusy) return;
    setOtpBusy(true);
    setOtpMsg('');
    try {
      const res = await fetch('/api/v1/auth/phone/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: otpPhone.trim(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOtpMsg(data.error || 'Verification failed.');
        return;
      }
      setOtpSent(false);
      setOtpCode('');
      setOtpHint('');
      if (data.user) {
        onAuthChange(data.user);
      }
      setOtpMsg('Mobile number verified! 3% Loyalty Cashback tier is now active.');
      void loadWallet();
    } catch {
      setOtpMsg('Network error verifying OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleClaimVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claimBusy) return;
    setClaimBusy(true);
    setClaimMsg('');
    try {
      const res = await fetch('/api/v1/loyalty/vouchers/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountBdt: Number(claimAmount) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimMsg(data.error || 'Unable to claim voucher.');
        return;
      }
      setClaimMsg(`Created Gift Voucher ${data.voucher.code} (BDT ${Number(data.voucher.amount_bdt).toLocaleString()}).`);
      if (user && data.creditBalanceBdt !== undefined) {
        onAuthChange({ ...user, credit_balance_bdt: Number(data.creditBalanceBdt) });
      }
      await loadWallet();
    } catch {
      setClaimMsg('Network error claiming voucher.');
    } finally {
      setClaimBusy(false);
    }
  };

  const handleCopyText = async (text: string, type: 'uid' | 'voucher') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'uid') {
        setCopiedUserId(true);
        setTimeout(() => setCopiedUserId(false), 1800);
      } else {
        setCopiedVoucher(text);
        setTimeout(() => setCopiedVoucher(null), 1800);
      }
    } catch {
      // clipboard unavailable
    }
  };

  const handleLogout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    onAuthChange(null);
    setMfaRequired(false);
    setOtpSent(false);
    setOrderHistory([]);
    setWalletLedger([]);
    setWalletVouchers([]);
    setVendorInfo(null);
    setAffInfo(null);
    setAffPayouts([]);
  };

  const handleVendorApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorMsg('');
    const res = await fetch('/api/v1/vendors/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessName: bizName,
        tradeLicense,
        contactPhone: vendorPhone,
        district: vendorDistrict,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setVendorMsg(data.error || 'Submission failed.');
      return;
    }
    setVendorMsg(data.message);
    const me = await fetch('/api/v1/vendors/me').then((r) => r.json());
    setVendorInfo(me.vendor || null);
  };

  const handleAffiliateApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setAffMsg('');
    const res = await fetch('/api/v1/affiliates/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: affCodeInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAffMsg(data.error || 'Could not submit code.');
      return;
    }
    setAffMsg('Affiliate application submitted for owner approval.');
    const me = await fetch('/api/v1/affiliates/me').then((r) => r.json());
    setAffInfo(me.affiliate || null);
  };

  const handlePayoutRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAffMsg('');
    const res = await fetch('/api/v1/affiliates/payout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amountBdt: Number(payoutAmt),
        method: 'bKash',
        accountRef: payoutRef,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAffMsg(data.error || 'Payout request rejected.');
      return;
    }
    setAffMsg('Payout request queued for Admin approval.');
    const me = await fetch('/api/v1/affiliates/me').then((r) => r.json());
    setAffPayouts(me.payouts || []);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/80 p-4 backdrop-blur-xs">
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-white/15 bg-[#131418] p-6 text-[#F5F0E7] shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
              Swapno Kutheir · Member Hub
            </p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#F5F0E7]">
              Account, Wallet &amp; Partner Ecosystem
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#1A1C22] text-[#C8B69E] hover:border-[#D6C19A] hover:text-[#F5F0E7] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'account'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Shield className="h-3.5 w-3.5" /> Account &amp; OTP
          </button>
          <button
            type="button"
            onClick={() => setTab('membership')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'membership'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" /> Membership Card
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('loyalty');
              if (user) void loadWallet();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'loyalty'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span>Loyalty &amp; Vouchers</span>
            {user && (
              <span className="font-mono-tabular opacity-85">
                (BDT {Number(user.credit_balance_bdt ?? walletBalance ?? 0).toLocaleString()})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('orders');
              if (user) void loadOrderHistory();
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'orders'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Order History</span>
            {user && orderHistory.length > 0 && (
              <span className="font-mono-tabular opacity-85">({orderHistory.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('track')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'track'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Package className="h-3.5 w-3.5" /> Order Tracking
          </button>
          <button
            type="button"
            onClick={() => setTab('wishlist')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'wishlist'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Heart className="h-3.5 w-3.5" /> Wishlist
            {wishlist.length > 0 && (
              <span className="font-mono-tabular opacity-85">({wishlist.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('workspace')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'workspace'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Google Workspace
          </button>
          <button
            type="button"
            onClick={() => setTab('vendor')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'vendor'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Store className="h-3.5 w-3.5" /> Vendor Portal
          </button>
          <button
            type="button"
            onClick={() => setTab('affiliate')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'affiliate'
                ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" /> Affiliate Program
          </button>
        </div>

        <div className="mt-5">
          {tab === 'account' && (
            <div className="space-y-4">
              {user && !mfaRequired && (user.mfa_enabled === 0 || user.mfa_verified === 1) ? (
                <div className="space-y-4">
                  <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-[#F5F0E7]">{user.name}</div>
                        <div className="text-xs text-[#C8B69E]">{user.email}</div>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-mono-tabular">
                          <button
                            type="button"
                            onClick={() => void handleCopyText(user.id, 'uid')}
                            className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#131418] px-2 py-0.5 text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                            title="Copy User ID for direct sign-in"
                          >
                            <span>ID: {user.id}</span>
                            {copiedUserId ? (
                              <Check className="h-3 w-3 text-[#4CC38A]" />
                            ) : (
                              <Copy className="h-3 w-3 opacity-75" />
                            )}
                          </button>
                          <span className="rounded border border-[#D6C19A]/40 bg-[#131418] px-2 py-0.5 text-[#D6C19A] font-semibold">
                            Wallet: BDT {Number(user.credit_balance_bdt ?? 0).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold uppercase text-[#D6C19A]">
                        {user.role}
                      </span>
                    </div>
                    <div className="text-xs text-[#8E867B]">
                      Session: {user.mfa_verified === 1 ? 'Verified Session' : 'Standard Customer Session'}
                      {user.phone ? ` · Mobile: ${user.phone}` : ''}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {['owner', 'managing_director', 'admin', 'manager', 'sales_manager', 'content_manager', 'support'].includes(
                        user.role
                      ) &&
                        user.mfa_verified === 1 &&
                        onOpenAstraAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenAstraAdmin();
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                          >
                            <Shield className="h-3.5 w-3.5" /> Open Private Astra Control
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => {
                          setTab('loyalty');
                          void loadWallet();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A]/40 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:bg-[#1A1C22] hover:border-[#D6C19A] cursor-pointer"
                      >
                        <Award className="h-3.5 w-3.5 text-[#D6C19A]" /> Loyalty Wallet
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5 text-[#D6C19A]" />
                        Order History ({orderHistory.length})
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#C8B69E] hover:border-[#E0736D] hover:text-[#E0736D] cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sign Out
                      </button>
                    </div>
                  </div>

                  {/* Mobile Number Verification via Real-Time 6-Digit OTP */}
                  <div className="rounded-md border border-[#D6C19A]/40 bg-[#0B0C0F] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4 text-[#D6C19A]" />
                        <div>
                          <div className="text-xs font-semibold text-[#F5F0E7]">
                            Mobile Number &amp; Real-Time OTP Verification
                          </div>
                          <p className="text-[11px] text-[#C8B69E]">
                            Phone-verified members earn 3% cashback credits on every order and receive priority SMS drop alerts.
                          </p>
                        </div>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono-tabular text-[11px] uppercase ${
                          user.phone_verified === 1
                            ? 'border-[#4CC38A]/40 bg-[#4CC38A]/10 text-[#4CC38A]'
                            : 'border-white/15 bg-[#131418] text-[#8E867B]'
                        }`}
                      >
                        {user.phone_verified === 1 ? 'OTP Verified' : 'Unverified'}
                      </span>
                    </div>

                    <form onSubmit={handleSendPhoneOtp} className="flex flex-col sm:flex-row gap-2">
                      <input
                        required
                        type="tel"
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="+88017XXXXXXXX or 017XXXXXXXX"
                        className="flex-1 rounded-md border border-white/15 bg-[#131418] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={otpBusy}
                        className="rounded-md bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {otpBusy ? 'Sending...' : user.phone_verified === 1 ? 'Re-Verify Phone OTP' : 'Send 6-Digit OTP'}
                      </button>
                    </form>

                    {otpSent && (
                      <form onSubmit={handleVerifyPhoneOtp} className="space-y-2 border-t border-white/10 pt-3">
                        {otpHint && (
                          <div className="rounded border border-[#D6C19A]/40 bg-[#131418] px-3 py-2 text-[11px] font-mono-tabular text-[#F5F0E7]">
                            Preview Sandbox OTP Code: <strong className="text-[#D6C19A]">{otpHint}</strong>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <input
                            required
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="Enter 6-digit OTP"
                            className="flex-1 rounded-md border border-white/15 bg-[#131418] px-3 py-2 text-xs font-mono-tabular tracking-[0.2em] text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={otpBusy || otpCode.length !== 6}
                            className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 cursor-pointer"
                          >
                            Verify OTP
                          </button>
                        </div>
                      </form>
                    )}

                    {otpMsg && <p className="text-[11px] font-medium text-[#4CC38A]">{otpMsg}</p>}
                  </div>
                </div>
              ) : mfaRequired || (user && user.mfa_enabled === 1 && user.mfa_verified === 0) ? (
                <form onSubmit={verifyMfa} className="space-y-3 rounded-md border border-[#D6C19A]/40 bg-[#0B0C0F] p-4">
                  <h3 className="text-sm font-semibold text-[#F5F0E7]">Privileged Account MFA Challenge</h3>
                  <p className="text-xs text-[#C8B69E]">
                    Enter your 6-digit verification code to unlock Astra Admin &amp; Owner operations.
                  </p>
                  {mfaHint && (
                    <p className="text-xs font-mono-tabular text-[#F5F0E7]">
                      Preview Challenge Code: <strong className="text-[#D6C19A]">{mfaHint}</strong>
                    </p>
                  )}
                  <input
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="6-digit code"
                    className="w-full rounded-md border border-white/15 bg-[#131418] px-3 py-2 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                  >
                    Verify MFA
                  </button>
                </form>
              ) : (
                <form onSubmit={submitAuth} className="space-y-3">
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setAuthMode('login')}
                      className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                        authMode === 'login'
                          ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                          : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:text-[#F5F0E7]'
                      }`}
                    >
                      Sign In (Email / ID / Phone)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMode('register')}
                      className={`px-3 py-1.5 rounded-md font-medium cursor-pointer transition-colors ${
                        authMode === 'register'
                          ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                          : 'border border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:text-[#F5F0E7]'
                      }`}
                    >
                      Create Customer Account
                    </button>
                  </div>
                  {authMode === 'register' && (
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                  )}
                  <input
                    required
                    type={authMode === 'login' ? 'text' : 'email'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      authMode === 'login'
                        ? 'Email, User ID (usr_...), or Mobile (+88017...)'
                        : 'Email Address'
                    }
                    className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  {authMode === 'register' && (
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="Mobile Number (optional, e.g. +88017XXXXXXXX)"
                      className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                  )}
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 8 chars)"
                    className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-md bg-[#D6C19A] py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                  >
                    {authMode === 'login' ? 'Sign In' : 'Create Account'}
                  </button>
                </form>
              )}
              {authMsg && <p className="text-xs font-medium text-[#D6C19A]">{authMsg}</p>}

              {/* Firebase Google Account & Cloud Sync */}
              <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#F5F0E7]">
                      Google Account &amp; Cloud Sync (Firebase)
                    </div>
                    <p className="text-[11px] text-[#C8B69E]">
                      Sync your saved wishlist across devices and connect Google Picker &amp; Google Sheets.
                    </p>
                  </div>
                  {firebaseUser && (
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#4CC38A]">
                      Connected
                    </span>
                  )}
                </div>

                {firebaseUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#F5F0E7]">
                        {firebaseUser.displayName || 'Google Member'}
                      </div>
                      <div className="text-[11px] text-[#C8B69E]">{firebaseUser.email}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('wishlist')}
                        className="rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                      >
                        Wishlist ({wishlist.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('workspace')}
                        className="rounded border border-[#D6C19A]/40 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#D6C19A] hover:bg-[#1A1C22] cursor-pointer"
                      >
                        Google Picker &amp; Sheets
                      </button>
                      <button
                        type="button"
                        onClick={() => void signOutGoogle()}
                        className="rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs text-[#C8B69E] hover:border-[#E0736D] hover:text-[#E0736D] cursor-pointer"
                      >
                        Disconnect Google
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <GoogleSignInButton
                      onClick={() => void signInGoogle(true)}
                      disabled={authBusy}
                      label={authBusy ? 'Signing in...' : 'Sign in with Google'}
                    />
                    {authError && <span className="text-[11px] text-[#E0736D]">{authError}</span>}
                  </div>
                )}
              </div>

              {/* Post-Purchase Order Tracking Link */}
              <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Package className="h-4 w-4 shrink-0 text-[#D6C19A] mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-[#F5F0E7]">
                      Already placed an order?
                    </div>
                    <p className="text-[11px] text-[#C8B69E]">
                      Track real-time delivery status, courier progression, and itemized receipt.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenOrderTracking) {
                        onClose();
                        onOpenOrderTracking();
                      } else {
                        setTab('track');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Track Order Delivery
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'membership' && (
            <CustomerMembershipDashboard
              compact
              user={user}
              lang="en"
              onOpenAuth={() => setTab('account')}
            />
          )}

          {tab === 'loyalty' && (
            <div className="space-y-4">
              {!user ? (
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-5 space-y-3 text-xs">
                  <div className="text-sm font-semibold text-[#F5F0E7]">
                    Sign in to unlock Loyalty Credits &amp; Gift Vouchers
                  </div>
                  <p className="text-[#C8B69E] leading-relaxed">
                    Earn 2%–3% cashback credits on every delivered Swapno Kutheir purchase, redeem credits directly at checkout, or mint shareable SKGIFT vouchers.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('account')}
                    className="rounded-md bg-[#D6C19A] px-4 py-2 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-tabular">
                    <div className="rounded-md border border-[#D6C19A]/40 bg-[#0B0C0F] p-3.5">
                      <span className="font-sans text-[11px] text-[#8E867B]">Available Store Credit</span>
                      <div className="mt-1 text-xl font-semibold text-[#D6C19A]">
                        BDT {Number(walletBalance).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3.5">
                      <span className="font-sans text-[11px] text-[#8E867B]">Cashback Earn Rate</span>
                      <div className="mt-1 text-xl font-semibold text-[#F5F0E7]">
                        {walletEarnRate}%
                      </div>
                      <span className="font-sans text-[10px] text-[#C8B69E]">
                        {user.phone_verified === 1 ? 'OTP-Verified Tier' : 'Verify Phone OTP for 3%'}
                      </span>
                    </div>
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3.5">
                      <span className="font-sans text-[11px] text-[#8E867B]">Gift Vouchers</span>
                      <div className="mt-1 text-xl font-semibold text-[#F5F0E7]">
                        {walletVouchers.filter((v) => v.status === 'active').length} Active
                      </div>
                      <span className="font-sans text-[10px] text-[#C8B69E]">
                        Redeemable at checkout
                      </span>
                    </div>
                  </div>

                  {/* Convert Credits into Shareable Gift Voucher */}
                  <form onSubmit={handleClaimVoucher} className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                        <Gift className="h-4 w-4 text-[#D6C19A]" />
                        Convert Loyalty Credits to Gift Voucher
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadWallet()}
                        disabled={walletLoading}
                        className="inline-flex items-center gap-1 text-[11px] text-[#C8B69E] hover:text-[#D6C19A] cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${walletLoading ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                    </div>
                    <p className="text-[11px] text-[#C8B69E]">
                      Mint a single-use <code className="font-semibold text-[#D6C19A]">SKGIFT-...</code> voucher code (BDT 100 – 50,000) valid for 90 days for yourself or a recipient.
                    </p>
                    <div className="flex gap-2">
                      <input
                        required
                        type="number"
                        min={100}
                        max={50000}
                        value={claimAmount}
                        onChange={(e) => setClaimAmount(e.target.value)}
                        placeholder="Amount (BDT)"
                        className="w-36 rounded border border-white/15 bg-[#131418] px-3 py-2 font-mono-tabular text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={claimBusy || walletBalance < 100}
                        className="rounded bg-[#D6C19A] px-4 py-2 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-45 cursor-pointer"
                      >
                        {claimBusy ? 'Minting...' : 'Generate SKGIFT Code'}
                      </button>
                    </div>
                    {claimMsg && <p className="font-medium text-[#4CC38A]">{claimMsg}</p>}
                  </form>

                  {/* Gift Vouchers List */}
                  <div className="space-y-2">
                    <h4 className="font-semibold text-[#F5F0E7]">Your Gift Vouchers ({walletVouchers.length})</h4>
                    {walletVouchers.length === 0 ? (
                      <p className="rounded border border-white/10 bg-[#0B0C0F] p-3 text-[#C8B69E]">
                        No gift vouchers yet. Convert earned loyalty credits above or enter a gifted code at checkout.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {walletVouchers.map((v) => (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0C0F] px-3 py-2 font-mono-tabular"
                          >
                            <div>
                              <span className="font-semibold text-[#D6C19A]">{v.code}</span>
                              <span className="ml-2 text-[#F5F0E7]">BDT {Number(v.amount_bdt).toLocaleString()}</span>
                              <span className="ml-2 font-sans text-[11px] text-[#8E867B]">
                                (Min BDT {Number(v.min_order_bdt).toLocaleString()})
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={v.status === 'active' ? 'text-[#4CC38A] font-semibold uppercase' : 'text-[#8E867B] uppercase'}>
                                {v.status}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(v.code, 'voucher')}
                                className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#131418] px-2 py-0.5 text-[11px] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                              >
                                {copiedVoucher === v.code ? <Check className="h-3 w-3 text-[#4CC38A]" /> : <Copy className="h-3 w-3" />}
                                {copiedVoucher === v.code ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Credit Ledger */}
                  <div className="space-y-2">
                    <h4 className="font-semibold text-[#F5F0E7]">Credit Activity Ledger ({walletLedger.length})</h4>
                    {walletLedger.length === 0 ? (
                      <p className="rounded border border-white/10 bg-[#0B0C0F] p-3 text-[#C8B69E]">
                        Complete an order while signed in to earn instant loyalty credits.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {walletLedger.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0C0F] px-3 py-2"
                          >
                            <div>
                              <div className="text-[#F5F0E7]">{entry.notes}</div>
                              <div className="text-[10px] font-mono-tabular text-[#8E867B]">
                                {entry.entry_type} · {String(entry.created_at).slice(0, 10)}
                              </div>
                            </div>
                            <span
                              className={`font-mono-tabular font-semibold ${
                                entry.amount_bdt >= 0 ? 'text-[#4CC38A]' : 'text-[#D6C19A]'
                              }`}
                            >
                              {entry.amount_bdt >= 0 ? `+${entry.amount_bdt}` : entry.amount_bdt} BDT
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4">
              {!firebaseUser ? (
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-5 space-y-3 text-xs">
                  <div className="text-sm font-semibold text-[#F5F0E7]">
                    Sign in with Google to sync your cloud wishlist
                  </div>
                  <p className="text-[#C8B69E] leading-relaxed">
                    Saved export-grade garments persist securely in Cloud Firestore under your verified Google account.
                  </p>
                  <GoogleSignInButton
                    onClick={() => void signInGoogle(true)}
                    disabled={authBusy}
                    label={authBusy ? 'Signing in...' : 'Sign in with Google'}
                  />
                </div>
              ) : wishlist.length === 0 ? (
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-6 text-center space-y-2 text-xs">
                  <Heart className="mx-auto h-6 w-6 text-[#D6C19A]" />
                  <p className="text-sm font-medium text-[#F5F0E7]">Your cloud wishlist is empty.</p>
                  <p className="text-[#C8B69E]">
                    Tap the heart icon on any garment card or product sheet to save it here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Toolbar */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (wishlistSelectedIds.size === wishlist.length) {
                          setWishlistSelectedIds(new Set());
                        } else {
                          setWishlistSelectedIds(new Set(wishlist.map((w) => w.productId)));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-[#D6C19A] hover:underline cursor-pointer"
                    >
                      {wishlistSelectedIds.size === wishlist.length ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4 text-[#8E867B]" />
                      )}
                      <span>{wishlistSelectedIds.size === wishlist.length ? 'Deselect All' : 'Select All'}</span>
                    </button>

                    <div className="flex items-center gap-3">
                      {wishlistSelectedIds.size >= 2 && onOpenCompare && (
                        <button
                          type="button"
                          onClick={() => {
                            const matching = wishlist
                              .filter((w) => wishlistSelectedIds.has(w.productId))
                              .map((w) => {
                                const found = products.find((p) => p.id === w.productId || p.slug === w.slug);
                                if (found) return found;
                                return ({
                                  id: w.productId,
                                  sku: `SK-${w.productId.slice(0, 6)}`,
                                  vendor_id: null,
                                  brand_name: 'SWAPNO KUTHEIR',
                                  department: 'men',
                                  category: w.category || 'Clothing',
                                  name: w.name,
                                  name_bn: w.nameBn || w.name,
                                  slug: w.slug,
                                  description: 'Export-grade artisan tailoring specification.',
                                  description_bn: 'উন্নতমানের এক্সপোর্ট গ্রেড পোশাক।',
                                  fabric: 'Supima Cotton & Handloom Blend',
                                  care_instructions: 'Dry clean recommended.',
                                  price_bdt: Number(w.priceBdt || 1500),
                                  compare_at_bdt: null,
                                  discount_pct: 0,
                                  sizes_json: JSON.stringify([w.selectedSize || 'M']),
                                  colors_json: JSON.stringify([w.selectedColor || 'Obsidian Black']),
                                  stock_qty: 25,
                                  media_key: w.mediaKey || 'shirts_tailoring',
                                  images_json: '[]',
                                  video_url: null,
                                  size_chart_json: '[]',
                                  delivery_info: 'Standard express delivery',
                                  featured: 0,
                                  sales_count: 0,
                                  status: 'active',
                                } as Product);
                              });
                            onOpenCompare(matching);
                          }}
                          className="rounded border border-[#D6C19A]/40 bg-[#1A2C42] px-2.5 py-1 text-xs font-medium text-[#D6C19A] hover:border-[#D6C19A] cursor-pointer"
                        >
                          Compare ({wishlistSelectedIds.size})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAccountClearConfirm(true)}
                        className="text-xs text-[#E0736D] hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {accountClearConfirm && (
                    <div className="rounded-lg border border-[#E0736D]/50 bg-[#0B0C0F] p-3 space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-[#E0736D] font-semibold">
                        <AlertCircle className="h-4 w-4" />
                        <span>Clear all {wishlist.length} wishlist items?</span>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAccountClearConfirm(false)}
                          className="rounded border border-white/15 px-2.5 py-1 text-[#F5F0E7] hover:bg-white/5 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void clearWishlist();
                            setWishlistSelectedIds(new Set());
                            setAccountClearConfirm(false);
                          }}
                          className="rounded bg-[#E0736D] px-2.5 py-1 font-semibold text-white hover:bg-[#D0625D] cursor-pointer"
                        >
                          Confirm Clear
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5 max-h-[48vh] overflow-y-auto pr-1">
                    {wishlist.map((item) => {
                      const isSelected = wishlistSelectedIds.has(item.productId);
                      const prod = products.find((p) => p.id === item.productId || p.slug === item.slug) || ({
                        id: item.productId,
                        sku: `SK-${item.productId.slice(0, 6)}`,
                        vendor_id: null,
                        brand_name: 'SWAPNO KUTHEIR',
                        department: 'men',
                        category: item.category || 'Clothing',
                        name: item.name,
                        name_bn: item.nameBn || item.name,
                        slug: item.slug,
                        description: 'Export-grade artisan tailoring specification.',
                        description_bn: 'উন্নতমানের এক্সপোর্ট গ্রেড পোশাক।',
                        fabric: 'Supima Cotton & Handloom Blend',
                        care_instructions: 'Dry clean recommended.',
                        price_bdt: Number(item.priceBdt || 1500),
                        compare_at_bdt: null,
                        discount_pct: 0,
                        sizes_json: JSON.stringify([item.selectedSize || 'M']),
                        colors_json: JSON.stringify([item.selectedColor || 'Obsidian Black']),
                        stock_qty: 25,
                        media_key: item.mediaKey || 'shirts_tailoring',
                        images_json: '[]',
                        video_url: null,
                        size_chart_json: '[]',
                        delivery_info: 'Standard express delivery',
                        featured: 0,
                        sales_count: 0,
                        status: 'active',
                      } as Product);

                      return (
                        <div
                          key={item.productId}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-xs transition-colors ${
                            isSelected ? 'border-[#D6C19A] bg-[#1A2C42]/40' : 'border-white/10 bg-[#0B0C0F]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setWishlistSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(item.productId)) next.delete(item.productId);
                                  else next.add(item.productId);
                                  return next;
                                });
                              }}
                              className="text-[#D6N19A] shrink-0 cursor-pointer"
                              aria-label={isSelected ? 'Deselect item' : 'Select item'}
                            >
                              {isSelected ? (
                                <CheckSquare className="h-4 w-4 text-[#D6C19A]" />
                              ) : (
                                <Square className="h-4 w-4 text-[#8E867B]" />
                              )}
                            </button>
                            <img
                              src={resolveProductMedia(item.mediaKey)}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="h-14 w-14 rounded object-cover border border-white/10 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-[#F5F0E7]">{item.name}</div>
                              <div className="text-[11px] text-[#C8B69E]">
                                {item.category} · {item.selectedColor} · Size {item.selectedSize}
                              </div>
                              <div className="font-mono-tabular font-semibold text-[#D6C19A] mt-0.5">
                                BDT {Number(item.priceBdt).toLocaleString()}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {onAddToCart && (
                              <button
                                type="button"
                                onClick={() => onAddToCart(prod, item.selectedSize || 'M', item.selectedColor || 'Obsidian Black')}
                                className="inline-flex items-center gap-1 rounded bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer"
                              >
                                <ShoppingBag className="h-3.5 w-3.5" />
                                <span>Add</span>
                              </button>
                            )}
                            {onInspectProductSlug && (
                              <button
                                type="button"
                                onClick={() => onInspectProductSlug(item.slug)}
                                className="rounded border border-white/15 bg-[#131418] px-2.5 py-1.5 text-xs text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                              >
                                Inspect
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void removeWishlistItem(item.productId)}
                              aria-label={`Remove ${item.name} from wishlist`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-[#131418] text-[#C8B69E] hover:border-[#E0736D] hover:text-[#E0736D] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {onAddToCart && (
                    <button
                      type="button"
                      onClick={() => {
                        for (const item of wishlist) {
                          const found = products.find((p) => p.id === item.productId || p.slug === item.slug) || ({
                            id: item.productId,
                            sku: `SK-${item.productId.slice(0, 6)}`,
                            vendor_id: null,
                            brand_name: 'SWAPNO KUTHEIR',
                            department: 'men',
                            category: item.category || 'Clothing',
                            name: item.name,
                            name_bn: item.nameBn || item.name,
                            slug: item.slug,
                            description: 'Export-grade artisan tailoring specification.',
                            description_bn: 'উন্নতমানের এক্সপোর্ট গ্রেড পোশাক।',
                            fabric: 'Supima Cotton & Handloom Blend',
                            care_instructions: 'Dry clean recommended.',
                            price_bdt: Number(item.priceBdt || 1500),
                            compare_at_bdt: null,
                            discount_pct: 0,
                            sizes_json: JSON.stringify([item.selectedSize || 'M']),
                            colors_json: JSON.stringify([item.selectedColor || 'Obsidian Black']),
                            stock_qty: 25,
                            media_key: item.mediaKey || 'shirts_tailoring',
                            images_json: '[]',
                            video_url: null,
                            size_chart_json: '[]',
                            delivery_info: 'Standard express delivery',
                            featured: 0,
                            sales_count: 0,
                            status: 'active',
                          } as Product);
                          onAddToCart(found, item.selectedSize || 'M', item.selectedColor || 'Obsidian Black');
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D6C19A] py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer shadow-sm"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>Quick Add All to Cart ({wishlist.length})</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'workspace' && <GoogleSheetsPickerPanel products={products} />}

          {tab === 'orders' && (
            <div className="space-y-4">
              {!user ? (
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-5 space-y-3 text-xs">
                  <div className="text-sm font-semibold text-[#F5F0E7]">Sign in to view your past orders</div>
                  <p className="text-[#C8B69E] leading-relaxed">
                    Your Swapno Kutheir (স্বপ্নকুঠির) order history, payment status, and live shipment links are linked privately to your account.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTab('account')}
                      className="rounded-md bg-[#D6C19A] px-4 py-2 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] transition-colors cursor-pointer"
                    >
                      Sign In / Register
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('track')}
                      className="rounded-md border border-white/15 bg-[#131418] px-4 py-2 text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                    >
                      Track by Order ID
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#F5F0E7]">
                        Past Order History ({orderHistory.length})
                      </h3>
                      <p className="text-[11px] text-[#C8B69E]">
                        Orders placed under {user.email}. Click Track Shipment for live delivery progression.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ordersLoading}
                      onClick={() => void loadOrderHistory()}
                      className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0B0C0F] px-3 py-1.5 text-xs text-[#F5F0E7] hover:border-[#D6C19A] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  {ordersError && (
                    <div className="flex items-start gap-2 rounded-md border border-[#E0736D]/50 bg-[#E0736D]/10 p-3 text-xs text-[#E0736D]">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[#E0736D] mt-0.5" />
                      <span>{ordersError}</span>
                    </div>
                  )}

                  {ordersLoading && orderHistory.length === 0 ? (
                    <div className="space-y-2.5">
                      {[1, 2].map((n) => (
                        <div key={n} className="h-24 rounded-md border border-white/10 bg-[#0B0C0F] animate-pulse" />
                      ))}
                    </div>
                  ) : orderHistory.length === 0 ? (
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-6 text-center space-y-2 text-xs">
                      <Package className="mx-auto h-6 w-6 text-[#D6C19A]" />
                      <p className="text-sm font-medium text-[#F5F0E7]">No orders recorded under this account yet.</p>
                      <p className="text-[#C8B69E]">
                        Placed a guest checkout earlier? Use your SK-2026-XXXX number in Order Tracking.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('track')}
                        className="mt-2 inline-flex items-center gap-1.5 rounded border border-[#D6C19A] bg-[#131418] px-3 py-1.5 text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0A0B0D] cursor-pointer"
                      >
                        Lookup Guest Order ID
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
                      {orderHistory.map((ord) => {
                        let parsedItems: OrderHistoryItem[] = Array.isArray(ord.items) ? ord.items : [];
                        if (parsedItems.length === 0 && ord.items_json) {
                          try {
                            parsedItems = JSON.parse(ord.items_json) as OrderHistoryItem[];
                          } catch {
                            parsedItems = [];
                          }
                        }
                        const totalUnits = parsedItems.reduce((sum, it) => sum + Number(it.qty || 0), 0);

                        return (
                          <div
                            key={ord.id}
                            className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-3 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                              <div>
                                <div className="flex items-center gap-2 font-mono-tabular">
                                  <span className="text-sm font-semibold text-[#F5F0E7]">{ord.order_number}</span>
                                  <span className="text-[#8E867B]">·</span>
                                  <span className="text-[#8E867B]">{String(ord.created_at || '').slice(0, 10)}</span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#C8B69E]">
                                  {ord.customer_name} · {ord.district}
                                </div>
                              </div>

                              <div className="text-right font-mono-tabular">
                                <div className={`text-xs font-semibold uppercase ${getOrderStatusTone(ord.order_status)}`}>
                                  {ord.order_status}
                                </div>
                                <div className="text-[11px] text-[#8E867B] uppercase">
                                  {ord.payment_method} · {ord.payment_status}
                                </div>
                              </div>
                            </div>

                            {parsedItems.length > 0 && (
                              <ul className="space-y-1 text-[11px] text-[#C8B69E]">
                                {parsedItems.slice(0, 3).map((item, idx) => (
                                  <li key={idx} className="flex justify-between gap-2">
                                    <span className="truncate text-[#F5F0E7]">
                                      {item.name || item.sku || 'Garment'}{' '}
                                      <span className="text-[#8E867B]">
                                        ({item.color || 'Standard'} · {item.size || 'Free'}) × {item.qty || 1}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-mono-tabular text-[#D6C19A]">
                                      BDT {Number(item.lineTotalBdt || 0).toLocaleString()}
                                    </span>
                                  </li>
                                ))}
                                {parsedItems.length > 3 && (
                                  <li className="text-[11px] text-[#8E867B]">
                                    +{parsedItems.length - 3} more item(s) ({totalUnits} units total)
                                  </li>
                                )}
                              </ul>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                              <div className="font-mono-tabular">
                                <span className="text-[#8E867B] mr-1.5">Total:</span>
                                <span className="text-sm font-semibold text-[#F5F0E7]">
                                  BDT {Number(ord.total_bdt).toLocaleString()}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setInvoiceOrderNumber(ord.order_number)}
                                  className="inline-flex items-center gap-1 rounded bg-[#D6C19A] px-2.5 py-1.5 text-[11px] font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] transition-colors cursor-pointer"
                                >
                                  <FileText className="h-3 w-3" />
                                  Invoice / Print
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTrackOrder(ord.order_number);
                                    setTab('track');
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-[#D6C19A]/40 bg-[#131418] px-2.5 py-1.5 text-[11px] font-medium text-[#D6C19A] hover:bg-[#1A1C22] transition-colors cursor-pointer"
                                >
                                  <Package className="h-3 w-3 text-[#D6C19A]" />
                                  Track Status
                                </button>
                                {onOpenOrderTracking && (
                                  <a
                                    href={`#track-${encodeURIComponent(ord.order_number)}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      onClose();
                                      onOpenOrderTracking(ord.order_number);
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#131418] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors"
                                  >
                                    Full Receipt &amp; Map
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'track' && (
            <OrderTracking
              compact
              user={user}
              initialOrderNumber={selectedTrackOrder}
              onOpenDedicatedPage={
                onOpenOrderTracking
                  ? (orderNumber) => {
                      onClose();
                      onOpenOrderTracking(orderNumber);
                    }
                  : undefined
              }
            />
          )}

          {tab === 'vendor' && (
            <div className="space-y-4">
              {!user ? (
                <p className="text-xs text-[#C8B69E]">Sign in under Account &amp; MFA to apply or manage your vendor profile.</p>
              ) : vendorInfo ? (
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-2 text-xs text-[#C8B69E]">
                  <div className="text-sm font-semibold text-[#F5F0E7]">{String(vendorInfo.business_name)}</div>
                  <div>
                    Verification Status:{' '}
                    <strong className="uppercase text-[#D6C19A]">{String(vendorInfo.status)}</strong>
                  </div>
                  <div>
                    Selling Active:{' '}
                    {vendorInfo.selling_active === 1 ? 'Enabled' : 'Inactive (Awaiting Owner Policy Approval)'}
                  </div>
                  <div>
                    Settlement Active:{' '}
                    {vendorInfo.settlement_active === 1 ? 'Enabled' : 'Inactive (Requires Gateway Integration)'}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleVendorApply} className="space-y-3">
                  <p className="text-xs text-[#C8B69E]">
                    Multi-vendor seller applications require owner KYC verification before listings or settlements go live.
                  </p>
                  <input
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    placeholder="Atelier / Business Name"
                    className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <input
                    required
                    value={tradeLicense}
                    onChange={(e) => setTradeLicense(e.target.value)}
                    placeholder="Trade License / NID Registration"
                    className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      required
                      value={vendorPhone}
                      onChange={(e) => setVendorPhone(e.target.value)}
                      placeholder="Contact Phone"
                      className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                    <input
                      required
                      value={vendorDistrict}
                      onChange={(e) => setVendorDistrict(e.target.value)}
                      placeholder="District"
                      className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                  >
                    Submit Seller Application
                  </button>
                </form>
              )}
              {vendorMsg && <p className="text-xs font-medium text-[#4CC38A]">{vendorMsg}</p>}
            </div>
          )}

          {tab === 'affiliate' && (
            <div className="space-y-4">
              <p className="text-xs text-[#C8B69E]">
                Single-level, sale-based attribution only. Commissions apply strictly on verified eligible orders after discounts (no recruitment tiers).
              </p>
              {!user ? (
                <p className="text-xs text-[#C8B69E]">
                  Sign in first to apply for a partner code or inspect your commission ledger.
                </p>
              ) : affInfo ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                      <span className="block font-sans text-[#8E867B]">Code</span>
                      <span className="text-sm font-semibold text-[#D6C19A]">{String(affInfo.code)}</span>
                    </div>
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                      <span className="block font-sans text-[#8E867B]">Status</span>
                      <span className="uppercase text-[#F5F0E7]">{String(affInfo.status)}</span>
                    </div>
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                      <span className="block font-sans text-[#8E867B]">Attributed Sales</span>
                      <span className="text-[#F5F0E7]">BDT {Number(affInfo.total_sales_bdt).toLocaleString()}</span>
                    </div>
                    <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                      <span className="block font-sans text-[#8E867B]">Earned (6%)</span>
                      <span className="text-[#4CC38A] font-semibold">
                        BDT {Number(affInfo.earned_commission_bdt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <form onSubmit={handlePayoutRequest} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="number"
                      min={500}
                      value={payoutAmt}
                      onChange={(e) => setPayoutAmt(e.target.value)}
                      placeholder="Amount (min 500)"
                      className="rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                    <input
                      required
                      value={payoutRef}
                      onChange={(e) => setPayoutRef(e.target.value)}
                      placeholder="bKash Wallet / Bank Ref"
                      className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                    >
                      Request Payout
                    </button>
                  </form>
                  {affPayouts.length > 0 && (
                    <div className="text-xs space-y-1">
                      {affPayouts.map((p) => (
                        <div
                          key={String(p.id)}
                          className="flex justify-between rounded border border-white/10 bg-[#0B0C0F] px-3 py-2 font-mono-tabular"
                        >
                          <span className="text-[#F5F0E7]">
                            BDT {Number(p.amount_bdt).toLocaleString()} ({String(p.method)})
                          </span>
                          <span className="uppercase font-semibold text-[#D6C19A]">{String(p.status)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleAffiliateApply} className="flex gap-2">
                  <input
                    required
                    value={affCodeInput}
                    onChange={(e) => setAffCodeInput(e.target.value.toUpperCase())}
                    placeholder="Preferred Code (e.g. TARIQ6)"
                    className="flex-1 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                  >
                    Apply
                  </button>
                </form>
              )}
              {affMsg && <p className="text-xs font-medium text-[#4CC38A]">{affMsg}</p>}
            </div>
          )}
        </div>
      </div>

      <InvoiceReceiptModal
        open={Boolean(invoiceOrderNumber)}
        orderNumber={invoiceOrderNumber}
        phoneHint={user?.phone || ''}
        onClose={() => setInvoiceOrderNumber(null)}
      />
    </div>
  );
}
