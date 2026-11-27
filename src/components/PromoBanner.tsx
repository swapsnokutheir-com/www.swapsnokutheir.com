import { useEffect, useState } from 'react';
import { ArrowRight, Clock, X } from 'lucide-react';
import type { Lang } from '../data/i18n';
import type { SiteAnnouncement } from '../types/commerce';

interface PromoBannerProps {
  lang: Lang;
  announcement?: SiteAnnouncement | null;
  featuredTitle?: string;
  featuredSlug?: string | null;
  onExploreDrop: (slugOrUrl?: string | null) => void;
}

interface CountdownParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

const DROP_CYCLE_MS = 72 * 60 * 60 * 1000;

function computeRemainingParts(nowMs: number, targetIso?: string | null): CountdownParts {
  let remainingMs = Math.max(1000, DROP_CYCLE_MS - (nowMs % DROP_CYCLE_MS));
  if (targetIso) {
    const parsedTarget = new Date(targetIso).getTime();
    if (Number.isFinite(parsedTarget) && parsedTarget > nowMs) {
      remainingMs = parsedTarget - nowMs;
    }
  }
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

export function PromoBanner({
  lang,
  announcement,
  featuredTitle,
  featuredSlug,
  onExploreDrop,
}: PromoBannerProps) {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('sk_promo_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const targetIso = announcement?.countdown_target || null;
  const [timeLeft, setTimeLeft] = useState<CountdownParts>(() => computeRemainingParts(Date.now(), targetIso));

  useEffect(() => {
    if (dismissed) return;
    setTimeLeft(computeRemainingParts(Date.now(), targetIso));
    const id = window.setInterval(() => {
      setTimeLeft(computeRemainingParts(Date.now(), targetIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [dismissed, targetIso]);

  if (dismissed) return null;
  if (announcement && announcement.active === 0) return null;

  const legacyBgSet = new Set(['#171717', '#174C3C', '#59122B', '#0B0B0B']);
  const legacyTextSet = new Set(['#FAF4FA', '#F6F3EC', '#F5F0E7']);
  const legacyAccentSet = new Set(['#F5D89B', '#C7A66A', '#D8C6A5']);

  const bgColor =
    announcement?.bg_color && !legacyBgSet.has(announcement.bg_color)
      ? announcement.bg_color
      : '#0F1A2C';
  const textColor =
    announcement?.text_color && !legacyTextSet.has(announcement.text_color)
      ? announcement.text_color
      : '#F7F5F0';
  const accentColor =
    announcement?.accent_color && !legacyAccentSet.has(announcement.accent_color)
      ? announcement.accent_color
      : '#D6C19A';

  const headline = announcement
    ? lang === 'bn'
      ? announcement.text_bn
      : announcement.text_en
    : lang === 'bn'
    ? 'উইন্টার ও এক্সপোর্ট কালেকশন — ২০% পর্যন্ত ছাড় ও ৫,০০০+ টাকায় ফ্রি ডেলিভারি'
    : featuredTitle
    ? `NEW EXPORT DROP · ${featuredTitle} — UP TO 20% OFF`
    : 'EXPORT COLLECTION — UP TO 20% OFF — FREE DELIVERY OVER 5,000 BDT';

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('sk_promo_banner_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label={lang === 'bn' ? 'সিজনাল অফার ও কাউন্টডাউন' : 'Seasonal drop announcement'}
      style={{ backgroundColor: bgColor, color: textColor }}
      className="relative z-40 border-b border-white/12"
    >
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2 sm:px-6 lg:px-8 text-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium tracking-wide truncate">
            {headline}
          </span>
          <button
            type="button"
            onClick={() => onExploreDrop(announcement?.link_url || featuredSlug || '/shop?filter=discount')}
            style={{ color: accentColor }}
            className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 hover:opacity-85 whitespace-nowrap cursor-pointer rounded-sm"
          >
            <span>{lang === 'bn' ? 'এখনই কিনুন' : 'Shop Now'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className="flex items-center gap-1.5 font-mono-tabular"
            aria-label={lang === 'bn' ? 'অফার শেষ হওয়ার সময় বাকি' : 'Time remaining for campaign'}
          >
            <Clock className="h-3.5 w-3.5 opacity-80 shrink-0 hidden sm:inline" aria-hidden="true" />
            <span className="text-[11px] font-medium opacity-85 hidden md:inline">
              {lang === 'bn' ? 'বাকি সময়:' : 'Ends in'}
            </span>
            <div className="flex items-center gap-1 text-[11px] font-semibold">
              <span className="rounded bg-[#17243A] px-1.5 py-0.5 text-[#F7F5F0]">
                {timeLeft.days}
                {lang === 'bn' ? 'দি' : 'd'}
              </span>
              <span aria-hidden="true" className="font-bold opacity-70">:</span>
              <span className="rounded bg-[#17243A] px-1.5 py-0.5 text-[#F7F5F0]">
                {timeLeft.hours}
                {lang === 'bn' ? 'ঘ' : 'h'}
              </span>
              <span aria-hidden="true" className="font-bold opacity-70">:</span>
              <span className="rounded bg-[#17243A] px-1.5 py-0.5 text-[#F7F5F0]">
                {timeLeft.minutes}
                {lang === 'bn' ? 'মি' : 'm'}
              </span>
              <span aria-hidden="true" className="font-bold opacity-70">:</span>
              <span style={{ color: accentColor }} className="rounded bg-[#17243A] px-1.5 py-0.5">
                {timeLeft.seconds}
                {lang === 'bn' ? 'সে' : 's'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label={lang === 'bn' ? 'অফার ব্যানার বন্ধ করুন' : 'Dismiss announcement'}
            className="inline-flex h-6 w-6 items-center justify-center rounded opacity-80 hover:bg-white/10 hover:opacity-100 transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
