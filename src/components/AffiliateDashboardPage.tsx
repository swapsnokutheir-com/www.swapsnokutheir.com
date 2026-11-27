import { useEffect, useState } from 'react';
import { Award, Check, Copy, RefreshCw } from 'lucide-react';
import type { UserProfile } from '../types/commerce';
import type { Lang } from '../data/i18n';

interface AffiliateDashboardPageProps {
  lang: Lang;
  user: UserProfile | null;
  onOpenAccount: () => void;
}

interface AffiliateProfile {
  id: string;
  code: string;
  status: string;
  commission_rate: number;
  total_sales_bdt: number;
  earned_commission_bdt: number;
  paid_commission_bdt: number;
}

interface AffiliatePayout {
  id: string;
  amount_bdt: number;
  method: string;
  account_ref: string;
  status: string;
  created_at: string;
}

export function AffiliateDashboardPage({
  lang,
  user,
  onOpenAccount,
}: AffiliateDashboardPageProps) {
  const [affiliate, setAffiliate] = useState<AffiliateProfile | null>(null);
  const [payouts, setPayouts] = useState<AffiliatePayout[]>([]);
  const [loading, setLoading] = useState(false);
  const [preferredCode, setPreferredCode] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('500');
  const [payoutMethod, setPayoutMethod] = useState('bKash');
  const [accountRef, setAccountRef] = useState('');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');

  const loadAffiliate = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/affiliates/me');
      if (res.ok) {
        const d = await res.json();
        setAffiliate(d.affiliate || null);
        setPayouts(d.payouts || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAffiliate();
  }, [user]);

  const applyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/v1/affiliates/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: preferredCode }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Could not submit application.');
      return;
    }
    setMsg(`Submitted code ${d.code}. Awaiting approval.`);
    void loadAffiliate();
  };

  const requestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/v1/affiliates/payout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amountBdt: Number(payoutAmount),
        method: payoutMethod,
        accountRef,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Payout request failed.');
      return;
    }
    setMsg('Payout request recorded.');
    setAccountRef('');
    void loadAffiliate();
  };

  const copyReferralLink = () => {
    if (!affiliate) return;
    const url = `${window.location.origin}/?ref=${affiliate.code}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const available = affiliate ? Math.max(0, affiliate.earned_commission_bdt - affiliate.paid_commission_bdt) : 0;

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-6 text-[#F5F0E7]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            {lang === 'bn' ? 'স্বপ্নকুঠির পার্টনার নেটওয়ার্ক' : 'SINGLE-LEVEL AFFILIATE PROGRAM'}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অ্যাফিলিয়েট ও ক্রিয়েটর ড্যাশবোর্ড' : 'Affiliate Partner Dashboard'}
          </h1>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => void loadAffiliate()}
            className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#131418] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        )}
      </div>

      {!user ? (
        <div className="rounded-lg border border-white/10 bg-[#131418] p-8 text-center space-y-4">
          <Award className="mx-auto h-10 w-10 text-[#D6C19A]" />
          <h2 className="text-lg font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অ্যাফিলিয়েট ড্যাশবোর্ডে প্রবেশ করতে সাইন ইন করুন' : 'Sign in to access Affiliate Program'}
          </h2>
          <p className="mx-auto max-w-md text-xs text-[#C8B69E]">
            {lang === 'bn'
              ? 'স্বচ্ছ ৬% সরাসরি বিক্রয় কমিশন (কোনো এমএলএম নয়) এবং আপনার ফলোয়ারদের জন্য ৫% স্বাগতম ছাড়।'
              : 'Transparent 6% commission on verified purchases with a 5% buyer discount—single-level attribution with zero recruitment tiers.'}
          </p>
          <button
            type="button"
            onClick={onOpenAccount}
            className="rounded-md bg-[#D6C19A] px-5 py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn' ? 'সাইন ইন / রেজিস্টার' : 'Sign In / Register'}
          </button>
        </div>
      ) : !affiliate ? (
        <form onSubmit={applyCode} className="mx-auto max-w-md rounded-lg border border-white/10 bg-[#131418] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'আপনার রেফারেল কোড নির্বাচন করুন' : 'Claim Your Referral Code'}
          </h2>
          <input
            required
            minLength={4}
            maxLength={14}
            value={preferredCode}
            onChange={(e) => setPreferredCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="e.g. TARIQ6"
            className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
          {msg && <p className="text-xs text-[#D6C19A]">{msg}</p>}
          <button
            type="submit"
            className="w-full rounded-md bg-[#D6C19A] py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn' ? 'আবেদন জমা দিন' : 'Submit Partner Application'}
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4 space-y-2">
              <span className="text-[11px] uppercase text-[#8E867B]">Referral Code</span>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tabular text-lg font-bold text-[#D6C19A]">{affiliate.code}</span>
                <button
                  type="button"
                  onClick={copyReferralLink}
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#0B0C0F] px-2 py-1 text-[11px] font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3 text-[#4CC38A]" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Link'}
                </button>
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Attributed Sales</span>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#F5F0E7]">
                BDT {affiliate.total_sales_bdt.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">
                Earned ({Math.round(affiliate.commission_rate * 100)}%)
              </span>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#F5F0E7]">
                BDT {affiliate.earned_commission_bdt.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Available Payout</span>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#4CC38A]">
                BDT {available.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={requestPayout} className="lg:col-span-5 rounded-lg border border-white/10 bg-[#131418] p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'কমিশন উত্তোলনের অনুরোধ' : 'Request Commission Payout'}
              </h3>
              <input
                required
                type="number"
                min={500}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="Min BDT 500"
                className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
              >
                <option value="bKash">bKash Personal / Merchant</option>
                <option value="Nagad">Nagad Wallet</option>
                <option value="Bank Transfer">Bangladesh Bank EFTN</option>
              </select>
              <input
                required
                value={accountRef}
                onChange={(e) => setAccountRef(e.target.value)}
                placeholder="Wallet / Bank Account Reference"
                className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
              {msg && <p className="text-[#D6C19A]">{msg}</p>}
              <button
                type="submit"
                disabled={affiliate.status !== 'approved' || available < 500}
                className="w-full rounded bg-[#D6C19A] py-2.5 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 cursor-pointer"
              >
                {lang === 'bn' ? 'পেআউট অনুরোধ পাঠান' : 'Submit Payout Request'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-lg border border-white/10 bg-[#131418] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'পেআউট ইতিহাস' : 'Payout Ledger'}
              </h3>
              {payouts.length === 0 ? (
                <p className="text-xs text-[#C8B69E]">No payout requests submitted yet.</p>
              ) : (
                <div className="space-y-2 text-xs font-mono-tabular">
                  {payouts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded border border-white/10 bg-[#0B0C0F] p-3">
                      <div>
                        <div className="font-semibold text-[#F5F0E7]">
                          BDT {p.amount_bdt.toLocaleString()} · {p.method}
                        </div>
                        <div className="text-[#C8B69E]">{p.account_ref}</div>
                      </div>
                      <span className="uppercase font-semibold text-[#D6C19A]">{p.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
