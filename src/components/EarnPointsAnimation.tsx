import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Sparkles, TrendingUp, X } from 'lucide-react';
import type { Lang } from '../data/i18n';

export interface EarnPointsAnimationProps {
  variant: 'toast' | 'inline-celebration';
  lang: Lang;
  eventId?: number | string;
  itemName?: string;
  earnedPoints: number;
  previousBalance: number;
  bagProjectedPoints?: number;
  earnRatePct?: number;
  isGuest?: boolean;
  onDismiss?: () => void;
  onOpenWallet?: () => void;
}

interface TierMeta {
  name: string;
  nameBn: string;
  min: number;
  next: number | null;
  nextName: string;
  nextNameBn: string;
}

function getTierMeta(balance: number): TierMeta {
  if (balance >= 10000) {
    return {
      name: 'Platinum',
      nameBn: 'প্ল্যাটিনাম',
      min: 10000,
      next: null,
      nextName: 'Platinum',
      nextNameBn: 'প্ল্যাটিনাম',
    };
  }
  if (balance >= 3000) {
    return {
      name: 'Gold',
      nameBn: 'গোল্ড',
      min: 3000,
      next: 10000,
      nextName: 'Platinum',
      nextNameBn: 'প্ল্যাটিনাম',
    };
  }
  return {
    name: 'Silver',
    nameBn: 'সিলভার',
    min: 0,
    next: 3000,
    nextName: 'Gold',
    nextNameBn: 'গোল্ড',
  };
}

export function EarnPointsAnimation({
  variant,
  lang,
  eventId,
  itemName,
  earnedPoints,
  previousBalance,
  bagProjectedPoints,
  earnRatePct = 2,
  isGuest = false,
  onDismiss,
  onOpenWallet,
}: EarnPointsAnimationProps) {
  const safePrev = Math.max(0, Math.round(previousBalance));
  const safeEarned = Math.max(0, Math.round(earnedPoints));
  const targetBalance = safePrev + safeEarned;

  const [displayBalance, setDisplayBalance] = useState<number>(safePrev);
  const [displayDelta, setDisplayDelta] = useState<number>(0);
  const [progressScale, setProgressScale] = useState<number>(0);
  const [paused, setPaused] = useState<boolean>(false);

  const effectiveBalance = variant === 'toast' ? safePrev + (bagProjectedPoints ?? safeEarned) : targetBalance;
  const tier = getTierMeta(effectiveBalance);
  const targetRatio = tier.next
    ? Math.max(0.04, Math.min(1, (effectiveBalance - tier.min) / (tier.next - tier.min)))
    : 1;

  // Compositor-safe balance count-up animation via requestAnimationFrame
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayBalance(targetBalance);
      setDisplayDelta(safeEarned);
      setProgressScale(targetRatio);
      return;
    }

    setDisplayBalance(safePrev);
    setDisplayDelta(0);
    setProgressScale(
      tier.next ? Math.max(0.02, Math.min(1, (safePrev - tier.min) / (tier.next - tier.min))) : 1
    );

    const startTime = performance.now();
    const duration = 850;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayBalance(Math.round(safePrev + (targetBalance - safePrev) * eased));
      setDisplayDelta(Math.round(safeEarned * eased));
      if (t >= 0.08) {
        setProgressScale(targetRatio);
      }
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [eventId, safePrev, safeEarned, targetBalance, targetRatio, tier.min, tier.next]);

  // Auto-dismiss timer for floating toast (pauses on hover)
  useEffect(() => {
    if (variant !== 'toast' || !onDismiss || paused) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 4800);
    return () => window.clearTimeout(timer);
  }, [variant, eventId, onDismiss, paused]);

  if (variant === 'inline-celebration') {
    const pointsNeeded = tier.next ? Math.max(0, tier.next - effectiveBalance) : 0;

    return (
      <div
        key={`celebration-${eventId ?? targetBalance}`}
        className="relative overflow-hidden rounded-lg border border-[#D6C19A]/45 bg-[#0B0C0F] p-5 text-left space-y-4"
        aria-live="polite"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-[#D6C19A]/15 to-transparent sk-sheen-slide"
        />

        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#D6C19A]/40 bg-[#1A1C22] text-[#D6C19A]">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D6C19A]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4CC38A]" />
                <span>
                  {isGuest
                    ? lang === 'bn'
                      ? 'লয়্যালটি রিওয়ার্ড প্রজেকশন'
                      : 'LOYALTY REWARD ESTIMATE'
                    : lang === 'bn'
                    ? 'পয়েন্ট যুক্ত হয়েছে'
                    : 'LOYALTY CREDITS BANKED'}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5 font-mono-tabular">
                <span className="text-xl font-bold text-[#F5F0E7]">
                  {isGuest
                    ? `${safeEarned.toLocaleString()} PTS`
                    : `${displayBalance.toLocaleString()} PTS`}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4CC38A] sk-points-rise">
                  +{displayDelta.toLocaleString()} PTS
                </span>
              </div>
            </div>
          </div>

          <div className="text-right font-mono-tabular">
            <div className="text-[10px] uppercase tracking-wider text-[#C8B69E]">
              {lang === 'bn' ? 'মেম্বার টিয়ার' : 'Member Tier'}
            </div>
            <div className="text-xs font-semibold text-[#D6C19A]">
              {lang === 'bn' ? tier.nameBn : tier.name} · {earnRatePct}% Cashback
            </div>
          </div>
        </div>

        {/* Compositor-only scaleX tier meter */}
        <div className="relative space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#C8B69E] font-mono-tabular">
            <span>
              {tier.next
                ? lang === 'bn'
                  ? `${lang === 'bn' ? tier.nextNameBn : tier.nextName} টিয়ারে আর ${pointsNeeded.toLocaleString()} PTS বাকি`
                  : `${pointsNeeded.toLocaleString()} PTS to ${tier.nextName}`
                : lang === 'bn'
                ? 'সর্বোচ্চ প্ল্যাটিনাম টিয়ার অর্জিত'
                : 'Maximum Platinum Tier Active'}
            </span>
            <span>
              {tier.next
                ? `${effectiveBalance.toLocaleString()} / ${tier.next.toLocaleString()} PTS`
                : `${effectiveBalance.toLocaleString()} PTS`}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded bg-[#1A1C22] border border-white/10">
            <div
              className="h-full w-full bg-gradient-to-r from-[#B88940] via-[#D6C19A] to-[#4CC38A] transition-transform duration-700 ease-out"
              style={{
                transform: `scaleX(${progressScale})`,
                transformOrigin: 'left',
              }}
            />
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#C8B69E] border-t border-white/10 pt-3">
          <span>
            {isGuest
              ? lang === 'bn'
                ? `সাইন ইন বা OTP ভেরিফাই করলে ভবিষ্যতের অর্ডারে +${safeEarned.toLocaleString()} PTS (৳${safeEarned.toLocaleString()}) সরাসরি ওয়ালেটে জমা হবে।`
                : `Sign in on your next order to bank +${safeEarned.toLocaleString()} PTS (BDT ${safeEarned.toLocaleString()}) in your Atelier wallet.`
              : lang === 'bn'
              ? `পূর্ববর্তী ব্যালেন্স ৳${safePrev.toLocaleString()} থেকে বেড়ে এখন ৳${targetBalance.toLocaleString()} (১ PTS = ১ টাকা)।`
              : `Balance updated from BDT ${safePrev.toLocaleString()} to BDT ${targetBalance.toLocaleString()} (1 PTS = BDT 1).`}
          </span>
          {onOpenWallet && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="text-xs font-semibold text-[#D6C19A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'ওয়ালেট দেখুন →' : 'Open Wallet →'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Floating toast notification (bottom-left, non-overlapping with FloatingCommsBar / WishlistToast)
  const projectedTotal = safePrev + (bagProjectedPoints ?? safeEarned);

  return (
    <aside
      key={`toast-${eventId ?? safeEarned}`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="fixed bottom-5 left-5 z-[55] w-[calc(100vw-2.5rem)] max-w-sm overflow-hidden rounded-lg border border-[#D6C19A]/45 bg-[#131418]/95 p-4 text-[#F5F0E7] shadow-2xl backdrop-blur-md transition-transform duration-200"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-[#D6C19A]/14 to-transparent sk-sheen-slide"
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D6C19A]/40 bg-[#1A1C22] text-[#D6C19A]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
              <TrendingUp className="h-3 w-3 text-[#4CC38A]" />
              <span>
                {lang === 'bn'
                  ? `ব্যাগে যোগ · ${earnRatePct}% ক্যাশব্যাক`
                  : `ADDED TO BAG · ${earnRatePct}% POINTS`}
              </span>
            </div>
            {itemName && (
              <div className="mt-0.5 truncate text-xs font-medium text-[#F5F0E7]">
                {itemName}
              </div>
            )}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss loyalty update"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-white/10 bg-[#1A1C22] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="relative mt-3 flex items-baseline justify-between gap-2 rounded-md border border-white/10 bg-[#0B0C0F] px-3 py-2 font-mono-tabular">
        <div>
          <span className="block text-[10px] font-sans text-[#C8B69E]">
            {lang === 'bn' ? 'অর্জিত সম্ভাব্য পয়েন্ট' : 'Reward Unlock'}
          </span>
          <span className="text-sm font-bold text-[#4CC38A] sk-points-rise inline-block">
            +{displayDelta.toLocaleString()} PTS
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] font-sans text-[#C8B69E]">
            {lang === 'bn' ? 'চেকআউট শেষে ব্যালেন্স' : 'Projected Balance'}
          </span>
          <span className="text-sm font-semibold text-[#F5F0E7]">
            {projectedTotal.toLocaleString()} PTS
          </span>
        </div>
      </div>

      <div className="relative mt-3 space-y-1.5">
        <div className="h-1.5 w-full overflow-hidden rounded bg-[#1A1C22] border border-white/10">
          <div
            className="h-full w-full bg-gradient-to-r from-[#B88940] via-[#D6C19A] to-[#4CC38A] transition-transform duration-700 ease-out"
            style={{
              transform: `scaleX(${progressScale})`,
              transformOrigin: 'left',
            }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-[#C8B69E] font-mono-tabular">
          <span>
            {lang === 'bn' ? tier.nameBn : tier.name}{' '}
            {tier.next ? `(${projectedTotal.toLocaleString()}/${tier.next.toLocaleString()})` : '(MAX)'}
          </span>
          {onOpenWallet && (
            <button
              type="button"
              onClick={() => {
                onDismiss?.();
                onOpenWallet();
              }}
              className="font-sans font-semibold text-[#D6C19A] hover:underline cursor-pointer"
            >
              {lang === 'bn' ? 'লয়্যালটি ওয়ালেট →' : 'Loyalty Wallet →'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
