import { useEffect, useState } from 'react';
import { Award, Gift, Sparkles, Wallet } from 'lucide-react';
import type { UserProfile } from '../types/commerce';
import type { Lang } from '../data/i18n';

interface LoyaltyPointsWidgetProps {
  user: UserProfile | null;
  lang: Lang;
  onRefreshUser?: () => void;
}

interface CreditLedgerEntry {
  id: string;
  entry_type: string;
  amount_bdt: number;
  direction: 'credit' | 'debit';
  notes: string;
  created_at: string;
}

export function LoyaltyPointsWidget({ user, lang, onRefreshUser }: LoyaltyPointsWidgetProps) {
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [convertAmount, setConvertAmount] = useState('500');
  const [converting, setConverting] = useState(false);
  const [notice, setNotice] = useState('');
  const [voucherResult, setVoucherResult] = useState<{ code: string; amountBdt: number } | null>(null);

  const creditBalance = Number(user?.credit_balance_bdt || 0);
  const loyaltyPoints = creditBalance;
  const tierName =
    creditBalance >= 10000
      ? lang === 'bn'
        ? 'প্লাটিনাম ভিআইপি (Platinum VIP)'
        : 'Platinum VIP Atelier Tier'
      : creditBalance >= 3000
      ? lang === 'bn'
        ? 'গোল্ড মেম্বার (Gold Member)'
        : 'Gold Member Tier'
      : lang === 'bn'
      ? 'সিলভার মেম্বার (Silver Member)'
      : 'Silver Member Tier';

  useEffect(() => {
    if (!user) return;
    setLoadingLedger(true);
    fetch('/api/v1/loyalty/ledger')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.entries)) {
          setLedger(data.entries as CreditLedgerEntry[]);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingLedger(false));
  }, [user]);

  const handleConvertToVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setConverting(true);
    setNotice('');
    setVoucherResult(null);
    try {
      const res = await fetch('/api/v1/loyalty/vouchers/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountBdt: Number(convertAmount) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || 'Could not convert credits.');
        return;
      }
      setVoucherResult({ code: data.voucher.code, amountBdt: data.voucher.amount_bdt });
      setNotice(lang === 'bn' ? 'সফলভাবে গিফট ভাউচারে রূপান্তরিত হয়েছে!' : 'Successfully converted to gift voucher!');
      if (onRefreshUser) onRefreshUser();
      const ledgerRes = await fetch('/api/v1/loyalty/ledger');
      if (ledgerRes.ok) {
        const lData = await ledgerRes.json();
        if (lData && Array.isArray(lData.entries)) setLedger(lData.entries);
      }
    } finally {
      setConverting(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 text-center space-y-3">
        <Award className="mx-auto h-8 w-8 text-[#D6C19A]" />
        <h3 className="text-sm font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'লয়্যালটি পয়েন্ট ও ক্যাশব্যাক প্রোগ্রাম' : 'Loyalty Points & Cashback Program'}
        </h3>
        <p className="text-xs text-[#C8B69E] max-w-md mx-auto">
          {lang === 'bn'
            ? 'প্রতিটি কেনাকাটায় ২% থেকে ৩% পর্যন্ত লয়্যালটি ক্যাশব্যাক ও পয়েন্ট অর্জন করতে সাইন ইন করুন।'
            : 'Sign in to earn 2% to 3% loyalty cashback and points on every purchase at Swapno Kutheir.'}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-white/10 bg-[#131418] p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{tierName}</span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'লয়্যালটি পয়েন্ট ও ক্রেডিট ওয়ালেট' : 'Loyalty Points & Store Credit Wallet'}
          </h2>
          <p className="text-xs text-[#C8B69E]">
            {lang === 'bn'
              ? 'অর্ডার সম্পন্ন করার পর স্বয়ংক্রিয়ভাবে ক্যাশব্যাক ক্রেডিট যুক্ত হয় যা চেকআউটে রিডিম করা যায়।'
              : 'Earned automatically on verified orders. Redeem store credits instantly during secure checkout.'}
          </p>
        </div>

        <div className="flex items-center gap-4 rounded-lg border border-[#D6C19A]/35 bg-[#111927] px-5 py-3 font-mono-tabular text-[#F5F0E7]">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#C8B69E]">
              {lang === 'bn' ? 'উপলব্ধ পয়েন্ট' : 'Available Points'}
            </div>
            <div className="text-xl font-bold text-[#D6C19A]">{loyaltyPoints.toLocaleString()} PTS</div>
          </div>
          <div className="h-8 w-px bg-white/15" />
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#C8B69E]">
              {lang === 'bn' ? 'ক্রেডিট ব্যালেন্স' : 'Credit Balance'}
            </div>
            <div className="text-xl font-bold text-[#F5F0E7]">BDT {creditBalance.toLocaleString()}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-white/10 bg-[#0B0C0F] p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-[#F5F0E7]">
            <Gift className="h-4 w-4 text-[#D6C19A]" />
            <span>{lang === 'bn' ? 'গিফট ভাউচার তৈরি করুন' : 'Mint Gift Voucher from Credits'}</span>
          </div>
          <p className="text-xs text-[#C8B69E]">
            {lang === 'bn'
              ? 'আপনার জমানো ক্রেডিট দিয়ে যেকোনো সময় সিঙ্গেল-ইউজ ডিসকাউন্ট ভাউচার তৈরি করুন।'
              : 'Convert your available store credit into a transferable single-use gift voucher code.'}
          </p>

          <form onSubmit={handleConvertToVoucher} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#C8B69E] mb-1">
                {lang === 'bn' ? 'রূপান্তর পরিমাণ (BDT)' : 'Conversion Amount (BDT)'}
              </label>
              <input
                type="number"
                min={100}
                max={creditBalance}
                value={convertAmount}
                onChange={(e) => setConvertAmount(e.target.value)}
                className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 font-mono-tabular text-sm text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={converting || creditBalance < 100 || Number(convertAmount) > creditBalance}
              className="w-full rounded bg-[#D6C19A] py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 cursor-pointer transition-colors"
            >
              {converting ? (lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Minting Voucher...') : lang === 'bn' ? 'ভাউচার কোড নিন' : 'Mint Voucher Code'}
            </button>
          </form>

          {notice && <p className="text-xs text-[#D6C19A]">{notice}</p>}
          {voucherResult && (
            <div className="rounded border border-[#4CC38A]/40 bg-[#4CC38A]/10 p-3 text-xs space-y-1">
              <div className="font-semibold text-[#4CC38A]">Voucher Code Generated ✓</div>
              <div className="font-mono-tabular text-sm font-bold text-[#F5F0E7]">{voucherResult.code}</div>
              <div className="text-[11px] text-[#C8B69E]">Worth BDT {voucherResult.amountBdt} · Apply at checkout</div>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-white/10 bg-[#0B0C0F] p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#F5F0E7]">
            <Wallet className="h-4 w-4 text-[#D6C19A]" />
            <span>{lang === 'bn' ? 'কীভাবে পয়েন্ট কাজ করে' : 'How Loyalty Points Work'}</span>
          </div>
          <ol className="space-y-2 text-[#C8B69E] list-decimal pl-4">
            <li>
              {lang === 'bn'
                ? 'প্রতিটি সফল অর্ডারে ২% (ফোন ভেরিফাইড হলে ৩%) ক্যাশব্যাক পয়েন্ট ওয়ালেটে জমা হয়।'
                : 'Earn 2% standard cashback (or 3% with phone OTP verification) on every completed order.'}
            </li>
            <li>
              {lang === 'bn'
                ? 'চেকআউট করার সময় আপনার ওয়ালেটে থাকা ক্রেডিট থেকে যেকোনো পরিমাণ টাকা রিডিম করতে পারেন।'
                : 'During secure checkout, toggle store credit redemption to instantly deduct from your order total.'}
            </li>
            <li>
              {lang === 'bn'
                ? 'পয়েন্টগুলো আজীবন মেয়াদী এবং স্বপ্ন কুঠিরের যেকোনো পণ্যে ব্যবহার করা যায়।'
                : 'Points never expire and can be applied across apparel, lifestyle, and future multi-category items.'}
            </li>
          </ol>
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-white/10">
        <h3 className="text-sm font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'পয়েন্ট ও লেনদেনের ইতিহাস' : 'Points & Credit Ledger History'}
        </h3>
        {loadingLedger ? (
          <p className="text-xs text-[#C8B69E]">Loading history...</p>
        ) : ledger.length === 0 ? (
          <p className="text-xs text-[#C8B69E]">
            {lang === 'bn' ? 'কোনো লেনদেনের ইতিহাস পাওয়া যায়নি।' : 'No credit ledger transactions yet.'}
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1 font-mono-tabular text-xs">
            {ledger.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0C0F] px-3 py-2"
              >
                <div>
                  <span className={entry.direction === 'credit' ? 'text-[#4CC38A] font-semibold' : 'text-[#E0736D] font-semibold'}>
                    {entry.direction === 'credit' ? '+' : '-'}BDT {Math.abs(entry.amount_bdt).toLocaleString()}
                  </span>
                  <span className="ml-2 font-sans text-[#F5F0E7]">{entry.notes}</span>
                </div>
                <span className="text-[11px] text-[#8E867B]">{String(entry.created_at).slice(0, 16).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
