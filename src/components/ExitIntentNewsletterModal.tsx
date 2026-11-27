import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Mail, X, CheckCircle2, Sparkles, Copy, Check, ArrowRight, ShieldCheck, Gift } from 'lucide-react';
import type { Lang } from '../data/i18n';

interface ExitIntentNewsletterModalProps {
  lang: Lang;
  isHomePage: boolean;
  onNavigateUrl?: (url: string) => void;
}

const STORAGE_KEY_DISMISSED = 'sk_exit_newsletter_dismissed_at';
const STORAGE_KEY_SUBSCRIBED = 'sk_exit_newsletter_subscribed';
const COOLDOWN_DAYS = 7;
const MIN_HOMEPAGE_TIME_MS = 6000; // 6 seconds minimum before arming exit-intent

export function ExitIntentNewsletterModal({
  lang,
  isHomePage,
  onNavigateUrl,
}: ExitIntentNewsletterModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [couponCode, setCouponCode] = useState('ATELIER10');
  const [copiedCoupon, setCopiedCoupon] = useState(false);

  const armedRef = useRef(false);
  const hasTriggeredRef = useRef(false);

  // Check if eligible to show
  const isEligible = useCallback(() => {
    if (!isHomePage) return false;
    if (typeof window === 'undefined') return false;

    // Already subscribed
    if (localStorage.getItem(STORAGE_KEY_SUBSCRIBED) === 'true') {
      return false;
    }

    // Dismissed within cooldown window
    const dismissedAt = localStorage.getItem(STORAGE_KEY_DISMISSED);
    if (dismissedAt) {
      const elapsedMs = Date.now() - parseInt(dismissedAt, 10);
      const cooldownMs = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
      if (elapsedMs < cooldownMs) {
        return false;
      }
    }

    return true;
  }, [isHomePage]);

  // Arm exit intent detector after minimum time on homepage
  useEffect(() => {
    if (!isHomePage) return;
    armedRef.current = false;
    hasTriggeredRef.current = false;

    const timer = setTimeout(() => {
      if (isEligible()) {
        armedRef.current = true;
      }
    }, MIN_HOMEPAGE_TIME_MS);

    return () => clearTimeout(timer);
  }, [isHomePage, isEligible]);

  // Desktop mouse leave trigger
  useEffect(() => {
    if (!isHomePage) return;

    const handleMouseLeave = (e: MouseEvent) => {
      // User moves mouse up towards top of browser window (address bar / tabs)
      if (e.clientY <= 20 && armedRef.current && !hasTriggeredRef.current) {
        if (isEligible()) {
          hasTriggeredRef.current = true;
          setIsOpen(true);
        }
      }
    };

    // Mobile / tab switch visibility trigger
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && armedRef.current && !hasTriggeredRef.current) {
        // Arm so when they come back it greets them
        hasTriggeredRef.current = true;
      } else if (document.visibilityState === 'visible' && hasTriggeredRef.current && !isOpen) {
        if (isEligible()) {
          setIsOpen(true);
        }
      }
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isHomePage, isOpen, isEligible]);

  // Close with ESC key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY_DISMISSED, Date.now().toString());
    } catch {
      // ignore storage error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(cleanEmail)) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক ইমেইল ঠিকানা দিন (যেমন: name@example.com)'
          : 'Please enter a valid email address (e.g. name@example.com)'
      );
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/v1/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          phone: phone.trim() || undefined,
          source: 'exit_intent_homepage_modal',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Subscription failed');
      }

      setCouponCode(data.couponCode || 'ATELIER10');
      setSuccess(true);
      try {
        localStorage.setItem(STORAGE_KEY_SUBSCRIBED, 'true');
      } catch {
        // ignore storage error
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not subscribe right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = () => {
    void navigator.clipboard.writeText(couponCode);
    setCopiedCoupon(true);
    setTimeout(() => {
      setCopiedCoupon(false);
      setIsOpen(false);
      if (onNavigateUrl) {
        onNavigateUrl('/shop');
      }
    }, 1800);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-newsletter-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={handleDismiss}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-[#D6C19A]/40 bg-[#0F1A2C] p-6 sm:p-8 text-[#F7F5F0] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle decorative gold glow */}
        <div className="absolute -right-24 -top-24 h-48 w-48 rounded-full bg-[#D6C19A]/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 h-48 w-48 rounded-full bg-[#17243A] blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          className="absolute top-4 right-4 z-10 rounded-full border border-white/10 bg-white/5 p-2 text-[#B8AA96] hover:bg-white/10 hover:text-[#F7F5F0] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {!success ? (
          <div className="relative z-10 space-y-6">
            {/* Header Badge */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6C19A]/40 bg-[#D6C19A]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#D6C19A]">
                <Sparkles className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'এক্সপোর্ট ড্রপ প্রিভিলেজ' : 'Private Export Overrun Access'}
              </span>
            </div>

            {/* Headline & Description */}
            <div className="space-y-2">
              <h2 id="exit-newsletter-title" className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F7F5F0]">
                {lang === 'bn'
                  ? 'বিদায়ের আগে — আমাদের প্রিমিয়াম এক্সপোর্ট ড্রপ ও ১০% গিফট নিন'
                  : 'Wait — Unlock 10% Off & Access Private Export Overrun Drops'}
              </h2>
              <p className="text-xs sm:text-sm text-[#B8AA96] leading-relaxed">
                {lang === 'bn'
                  ? 'ইউরোপ ও স্ক্যান্ডিনেভিয়ান বায়ারদের শিপমেন্ট শেষ হওয়ার পর অরিজিনাল এক্সপোর্ট সারপ্লাস পিসগুলো সবার আগে দেখতে এবং ১০% ওয়েলকাম ডিসকাউন্ট পেতে ইমেইল সাবস্ক্রাইব করুন।'
                  : 'Receive quiet release alerts whenever factory-direct export overruns produced by Redbud International land, plus enjoy 10% off your first luxury order.'}
              </p>
            </div>

            {/* Incentive Callout Box */}
            <div className="rounded-xl border border-[#D6C19A]/30 bg-[#17243A]/80 p-3.5 sm:p-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#D6C19A]/15 text-[#D6C19A]">
                <Gift className="h-5 w-5" />
              </div>
              <div className="text-xs font-mono-tabular">
                <div className="text-[#D6C19A] font-bold uppercase tracking-wider">
                  {lang === 'bn' ? '১০% ওয়েলকাম ভাউচার' : 'Instant 10% Welcome Voucher'}
                </div>
                <div className="text-[#B8AA96]">
                  {lang === 'bn'
                    ? 'কোড: ATELIER10 (২,০০০ টাকার অধিক অর্ডারে প্রযোজ্য)'
                    : 'Use Code: ATELIER10 on orders over BDT 2,000'}
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-3">
              <div>
                <label htmlFor="exit-email-input" className="block text-xs font-medium text-[#B8AA96] mb-1">
                  {lang === 'bn' ? 'আপনার ইমেইল ঠিকানা *' : 'Email Address *'}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#B8AA96]" />
                  <input
                    id="exit-email-input"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={lang === 'bn' ? 'you@domain.com' : 'you@domain.com'}
                    className="w-full rounded-lg border border-white/15 bg-[#17243A] pl-10 pr-4 py-2.5 text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]/60 focus:border-[#D6C19A] focus:outline-none focus:ring-1 focus:ring-[#D6C19A]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="exit-phone-input" className="block text-xs font-medium text-[#B8AA96] mb-1">
                  {lang === 'bn' ? 'হোয়াটসঅ্যাপ / ফোন নম্বর (ঐচ্ছিক ড্রপ নোটিফিকেশন)' : 'WhatsApp / Phone (Optional for instant drop alert)'}
                </label>
                <input
                  id="exit-phone-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+880 1700 000000"
                  className="w-full rounded-lg border border-white/15 bg-[#17243A] px-4 py-2 text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]/60 focus:border-[#D6C19A] focus:outline-none focus:ring-1 focus:ring-[#D6C19A]"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-400 font-mono-tabular">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#D6C19A] px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#0F1A2C] hover:bg-[#E2D2B3] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
              >
                {loading ? (
                  <span>{lang === 'bn' ? 'সংরক্ষণ করা হচ্ছে...' : 'Unlocking Voucher...'}</span>
                ) : (
                  <>
                    <span>{lang === 'bn' ? '১০% ডিসকাউন্ট আনলক করুন ও যুক্ত হোন' : 'Unlock 10% Off & Access Drops'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center justify-between pt-1 text-[11px] text-[#B8AA96]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {lang === 'bn' ? 'স্প্যামমুক্ত ও সুরক্ষিত' : 'Zero spam. Respecting privacy.'}
              </span>
              <button
                type="button"
                onClick={handleDismiss}
                className="hover:text-[#F7F5F0] underline-offset-2 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'না, ধন্যবাদ' : 'No thanks, continue browsing'}
              </button>
            </div>
          </div>
        ) : (
          /* Success Screen */
          <div className="relative z-10 text-center space-y-6 py-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F7F5F0]">
                {lang === 'bn' ? 'স্বাগতম! আপনার ভাউচার প্রস্তুত' : 'Welcome to the Atelier Drops!'}
              </h2>
              <p className="text-xs sm:text-sm text-[#B8AA96] max-w-sm mx-auto leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার ইমেইলে ড্রপ কনফার্মেশন পাঠানো হয়েছে। নিচের কুপন কোড ব্যবহার করে চেকআউটে তাৎক্ষণিক ১০% ছাড় উপভোগ করুন:'
                  : 'Your VIP notification preference has been saved. Copy your 10% voucher code below for immediate checkout discount:'}
              </p>
            </div>

            {/* Voucher Card */}
            <div className="mx-auto max-w-xs rounded-xl border-2 border-dashed border-[#D6C19A] bg-[#17243A] p-4 text-center space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-[#B8AA96]">
                {lang === 'bn' ? 'আপনার ব্যক্তিগত ভাউচার' : 'Your Personal Voucher'}
              </div>
              <div className="font-mono-tabular text-2xl font-bold tracking-widest text-[#D6C19A]">
                {couponCode}
              </div>
              <div className="text-[11px] text-[#B8AA96]">
                {lang === 'bn' ? '১০% ছাড় (২০০০+ টাকা অর্ডারে)' : '10% Off on orders over BDT 2,000'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D6C19A] px-6 py-3 text-xs font-bold uppercase tracking-wider text-[#0F1A2C] hover:bg-[#E2D2B3] transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
            >
              {copiedCoupon ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'কোড কপি হয়েছে!' : 'Code Copied!'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'কোড কপি করে শপিং করুন' : 'Copy Code & Shop Now'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
