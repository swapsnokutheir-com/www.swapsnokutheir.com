import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Mic,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CinematicCampaign } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { HERO_FABRIC_VIDEO_SRC, resolveProductMedia } from '../data/media';
import { SkMonogramSvg } from './BrandMark';

interface CinematicHeroProps {
  lang: Lang;
  campaigns: CinematicCampaign[];
  onNavigateUrl: (url: string) => void;
  onDiscoverStory: () => void;
  onAskLiza: () => void;
}

const FALLBACK_CAMPAIGN: CinematicCampaign = {
  id: 'cmp_craft_bd_01',
  title_en: 'CRAFTED IN BANGLADESH. DESIGNED FOR THE WORLD.',
  title_bn: 'বাংলাদেশের তৈরি পোশাক। আন্তর্জাতিক মান এখন আপনার নাগালে।',
  subtitle_en:
    'Export-quality international apparel brands — Supima cotton, Belgian linen, and Dhaka handloom craftsmanship — authenticated direct from exporter house Redbud International after global inspection.',
  subtitle_bn:
    'আন্তর্জাতিক মানের যেসব ব্র্যান্ডের পোশাক সামগ্রী এতদিন বিদেশে রপ্তানি হতো, তা এখন আপনাদের হাতের নাগালে। আন্তর্জাতিক রপ্তানিকারক প্রতিষ্ঠান রেডবাড ইন্টারন্যাশনাল-এর শিপমেন্ট-পরবর্তী যাচাইকৃত এক্সপোর্ট কোয়ালিটি পোশাক সরাসরি আপনার জন্য।',
  eyebrow_en: 'DESIGNED FOR BANGLADESHI APPAREL · EXPORT QUALITY · REDBUD INTERNATIONAL EXPORTER HOUSE',
  eyebrow_bn: 'বাংলাদেশের তৈরি পোশাকের জন্য ডিজাইনকৃত · এক্সপোর্ট কোয়ালিটি · রেডবাড ইন্টারন্যাশনাল (রপ্তানিকারক)',
  desktop_video_url: HERO_FABRIC_VIDEO_SRC,
  mobile_video_url: HERO_FABRIC_VIDEO_SRC,
  desktop_poster_url: 'media:cinematic_hero_desktop',
  mobile_poster_url: 'media:cinematic_hero_mobile',
  thumbnail_url: 'media:cinematic_hero_desktop',
  cta_primary_label_en: 'Explore Collection',
  cta_primary_label_bn: 'কালেকশন দেখুন',
  cta_primary_url: '/shop',
  cta_secondary_label_en: 'Discover Our Story',
  cta_secondary_label_bn: 'আমাদের গল্প জানুন',
  cta_secondary_url: '#brand-story',
  cta_liza_label_en: 'Ask LIZA',
  cta_liza_label_bn: 'LIZA-কে জিজ্ঞাসা করুন',
  linked_target_type: 'all',
  linked_target_slug: null,
  starts_at: null,
  ends_at: null,
  sort_order: 1,
  enabled: 1,
  impressions_count: 0,
  clicks_count: 0,
  conversions_count: 0,
  attributed_revenue_bdt: 0,
};

export function CinematicHero({
  lang,
  campaigns,
  onNavigateUrl,
  onDiscoverStory,
  onAskLiza,
}: CinematicHeroProps) {
  const activeList = campaigns.length > 0 ? campaigns : [FALLBACK_CAMPAIGN];
  const [index, setIndex] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !prefersReducedMotion);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [videoReady, setVideoReady] = useState<boolean>(false);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackedImpressionsRef = useRef<Set<string>>(new Set());

  const safeIndex = index % activeList.length;
  const campaign = activeList[safeIndex];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mobileMq = window.matchMedia('(max-width: 767px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMobileChange = () => setIsMobileViewport(mobileMq.matches);
    const onMotionChange = () => {
      setPrefersReducedMotion(motionMq.matches);
      if (motionMq.matches) setIsPlaying(false);
    };
    mobileMq.addEventListener('change', onMobileChange);
    motionMq.addEventListener('change', onMotionChange);
    return () => {
      mobileMq.removeEventListener('change', onMobileChange);
      motionMq.removeEventListener('change', onMotionChange);
    };
  }, []);

  const videoSrc = isMobileViewport
    ? campaign.mobile_video_url || campaign.desktop_video_url || HERO_FABRIC_VIDEO_SRC
    : campaign.desktop_video_url || campaign.mobile_video_url || HERO_FABRIC_VIDEO_SRC;

  const posterSrc = resolveProductMedia(
    isMobileViewport ? campaign.mobile_poster_url : campaign.desktop_poster_url
  );

  // Reset video load flags cleanly when active campaign or viewport changes
  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [videoSrc, campaign.id]);

  // Sync play/pause & mute state on the <video> element
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = isMuted;
    if (isPlaying && !prefersReducedMotion && !videoFailed) {
      vid.play().catch(() => {
        // Browser blocked autoplay; poster remains clean
      });
    } else {
      vid.pause();
    }
  }, [isPlaying, isMuted, prefersReducedMotion, videoSrc, videoFailed]);

  // Track campaign impression once per active campaign per session mount
  useEffect(() => {
    if (!campaign.id || trackedImpressionsRef.current.has(campaign.id)) return;
    trackedImpressionsRef.current.add(campaign.id);
    fetch(`/api/v1/campaigns/${encodeURIComponent(campaign.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'impression' }),
    }).catch(() => {});
  }, [campaign.id]);

  const recordCampaignClick = () => {
    try {
      sessionStorage.setItem('sk_attributed_campaign', campaign.id);
    } catch {
      // ignore
    }
    fetch(`/api/v1/campaigns/${encodeURIComponent(campaign.id)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click' }),
    }).catch(() => {});
  };

  const handleExploreCollection = () => {
    recordCampaignClick();
    if (campaign.linked_target_type === 'product' && campaign.linked_target_slug) {
      onNavigateUrl(`/product/${encodeURIComponent(campaign.linked_target_slug)}`);
      return;
    }
    if (campaign.linked_target_type === 'category' && campaign.linked_target_slug) {
      onNavigateUrl(`/category/${encodeURIComponent(campaign.linked_target_slug)}`);
      return;
    }
    onNavigateUrl(campaign.cta_primary_url || '/shop');
  };

  const handleDiscoverStory = () => {
    recordCampaignClick();
    if (campaign.cta_secondary_url && campaign.cta_secondary_url.startsWith('/')) {
      onNavigateUrl(campaign.cta_secondary_url);
      return;
    }
    onDiscoverStory();
  };

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (isPlaying) {
      vid.pause();
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      vid.play().catch(() => {});
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const title = lang === 'bn' ? campaign.title_bn : campaign.title_en;
  const subtitle = lang === 'bn' ? campaign.subtitle_bn : campaign.subtitle_en;
  const eyebrow = lang === 'bn' ? campaign.eyebrow_bn : campaign.eyebrow_en;
  const primaryLabel = lang === 'bn' ? campaign.cta_primary_label_bn : campaign.cta_primary_label_en;
  const secondaryLabel = lang === 'bn' ? campaign.cta_secondary_label_bn : campaign.cta_secondary_label_en;
  const lizaLabel = lang === 'bn' ? campaign.cta_liza_label_bn : campaign.cta_liza_label_en;

  return (
    <section
      aria-label={lang === 'bn' ? 'সিনেম্যাটিক ফ্যাশন ক্যাম্পেইন' : 'Cinematic Fashion Campaign Hero'}
      className="relative w-full overflow-hidden bg-[#0B1422] border-b border-[#D8C29A]/25"
    >
      {/* Full-Bleed Responsive Video & Poster Stage */}
      <div className="relative min-h-[540px] sm:min-h-[600px] lg:min-h-[660px] flex items-end">
        {/* Static Optimized Poster Fallback Layer (Always rendered underneath) */}
        <img
          src={posterSrc}
          alt={title}
          className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
          style={{ opacity: videoReady && !videoFailed && !prefersReducedMotion ? 0.25 : 1 }}
        />

        {/* Responsive Campaign Video Layer (Desktop 16:9 / Mobile 9:16) */}
        {!prefersReducedMotion && !videoFailed && videoSrc && (
          <video
            key={`${campaign.id}-${isMobileViewport ? 'mob' : 'desk'}`}
            ref={videoRef}
            src={videoSrc}
            poster={posterSrc}
            autoPlay
            loop
            muted={isMuted}
            playsInline
            preload="metadata"
            onCanPlay={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Cinematic Midnight Navy Overlays for Crisp Editorial Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1422] via-[#0B1422]/62 to-[#0B1422]/32"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09111D]/95 via-[#0B1422]/58 to-transparent"
        />

        {/* Sculpted Illuminated SK Hanger Crest Focal Backdrop (Matches Brand Watermark Language) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[-10%] sm:right-[3%] lg:right-[6%] top-1/2 -translate-y-1/2 flex items-center justify-center opacity-50 sm:opacity-75"
        >
          <div
            className="absolute h-[300px] w-[300px] sm:h-[440px] sm:w-[440px] lg:h-[520px] lg:w-[520px] rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(216, 194, 154, 0.24) 0%, rgba(23, 42, 67, 0.28) 46%, transparent 72%)',
            }}
          />
          <SkMonogramSvg
            glass
            variant="champagne"
            className="relative h-[260px] w-[260px] sm:h-[380px] sm:w-[380px] lg:h-[440px] lg:w-[440px] opacity-65 drop-shadow-[0_0_28px_rgba(216,194,154,0.22)]"
          />
        </div>

        {/* Foreground Content & Controls */}
        <div className="relative z-10 mx-auto w-full max-w-[1360px] px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
          <div className="max-w-3xl space-y-5">
            {/* Editorial Signature Line & Export Quality Verification */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.26em] text-[#D8C29A]">
                <span className="h-px w-8 bg-[#D8C29A]/70" />
                <span>
                  {lang === 'bn'
                    ? 'বাংলাদেশের তৈরি পোশাকের জন্য ডিজাইনকৃত'
                    : 'DESIGNED FOR BANGLADESHI APPAREL'}
                </span>
                <span className="h-px w-8 bg-[#D8C29A]/70" />
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium tracking-wide text-[#F7F4ED]/90">
                <Sparkles className="h-3.5 w-3.5 text-[#D8C29A] shrink-0" />
                <span className="text-[#D8C29A] font-semibold">
                  {lang === 'bn' ? 'এক্সপোর্ট কোয়ালিটি' : 'Export Quality'}
                </span>
                <span aria-hidden="true" className="text-[#9B7950]">
                  ·
                </span>
                <span>
                  {lang === 'bn'
                    ? 'রেডবাড ইন্টারন্যাশনাল (আন্তর্জাতিক রপ্তানিকারক)'
                    : 'Redbud International · Verified Exporter'}
                </span>
                <span aria-hidden="true" className="text-[#9B7950]">
                  ·
                </span>
                <span className="text-[#C8B69E]">{eyebrow}</span>
              </div>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight text-[#F7F4ED] leading-[1.09] text-balance drop-shadow-sm">
              {title}
            </h1>

            <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#F7F4ED]/90">
              {subtitle}
            </p>

            {/* Unboxed Export Credibility Sub-Caption */}
            <p className="text-xs sm:text-[13px] font-medium text-[#D8C29A]/95 tracking-wide">
              {lang === 'bn'
                ? 'আন্তর্জাতিক মানের যেসব ব্র্যান্ডের পোশাক সামগ্রী এখন আপনাদের হাতের নাগালে — AQL 2.5 মান যাচাইকৃত ও ৬৪ জেলায় ক্যাশ অন ডেলিভারি।'
                : 'International-grade export apparel now within your reach — AQL 2.5 inspected with 64-district Cash on Delivery.'}
            </p>

            {/* Primary 3 Editorial CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleExploreCollection}
                className="inline-flex items-center gap-2 rounded-md bg-[#D8C29A] px-5 py-3 text-xs sm:text-sm font-semibold text-[#0B1422] hover:bg-[#E7D5B3] transition-colors shadow-lg cursor-pointer whitespace-nowrap"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleDiscoverStory}
                className="inline-flex items-center gap-2 rounded-md border border-[#F7F4ED]/35 bg-[#172A43]/75 backdrop-blur-xs px-5 py-3 text-xs sm:text-sm font-medium text-[#F7F4ED] hover:border-[#D8C29A] hover:bg-[#172A43] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="h-4 w-4 text-[#D8C29A]" />
                <span>{secondaryLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  recordCampaignClick();
                  onAskLiza();
                }}
                className="inline-flex items-center gap-2 rounded-md border border-[#D8C29A]/50 bg-[#0B1422]/85 backdrop-blur-xs px-4 py-3 text-xs sm:text-sm font-semibold text-[#D8C29A] hover:bg-[#D8C29A] hover:text-[#0B1422] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                <span>{lizaLabel}</span>
              </button>
            </div>
          </div>

          {/* Bottom Bar: Campaign Switcher + Accessible Video Transport & Sound Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#F7F4ED]/15 pt-4">
            <div className="flex items-center gap-3">
              {activeList.length > 1 && (
                <div className="flex items-center gap-2" role="tablist" aria-label="Cinematic campaigns">
                  <button
                    type="button"
                    onClick={() => setIndex((prev) => (prev - 1 + activeList.length) % activeList.length)}
                    aria-label={lang === 'bn' ? 'পূর্ববর্তী ক্যাম্পেইন' : 'Previous campaign'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#F7F4ED]/25 bg-[#0B1422]/80 text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {activeList.map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === safeIndex}
                      aria-label={`Campaign ${idx + 1}: ${lang === 'bn' ? c.title_bn : c.title_en}`}
                      onClick={() => setIndex(idx)}
                      className={`h-1.5 rounded transition-all cursor-pointer ${
                        idx === safeIndex ? 'w-8 bg-[#D8C29A]' : 'w-4 bg-[#F7F4ED]/30 hover:bg-[#D8C29A]/60'
                      }`}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() => setIndex((prev) => (prev + 1) % activeList.length)}
                    aria-label={lang === 'bn' ? 'পরবর্তী ক্যাম্পেইন' : 'Next campaign'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#F7F4ED]/25 bg-[#0B1422]/80 text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="ml-1 font-mono-tabular text-[11px] text-[#D8C29A]">
                    {String(safeIndex + 1).padStart(2, '0')} / {String(activeList.length).padStart(2, '0')}
                  </span>
                </div>
              )}

              <span className="hidden sm:inline-block text-[11px] font-mono-tabular text-[#F7F4ED]/75">
                {isMobileViewport ? '9:16 Portrait Feed' : '16:9 Cinema Frame'} ·{' '}
                {prefersReducedMotion ? 'Reduced-Motion Poster' : videoReady ? '4K Stream Active' : 'Loading Poster'}
              </span>
            </div>

            {/* WCAG Play/Pause & Optional Sound Control */}
            <div className="flex items-center gap-2">
              {!prefersReducedMotion && !videoFailed && (
                <>
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-pressed={isPlaying}
                    aria-label={isPlaying ? 'Pause campaign film' : 'Play campaign film'}
                    className="inline-flex items-center gap-1.5 rounded border border-[#F7F4ED]/25 bg-[#0B1422]/80 px-3 py-1.5 text-[11px] font-medium text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5 text-[#D8C29A]" /> : <Play className="h-3.5 w-3.5 text-[#D8C29A]" />}
                    <span>{isPlaying ? (lang === 'bn' ? 'বিরতি' : 'Pause') : lang === 'bn' ? 'চালু করুন' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-pressed={!isMuted}
                    aria-label={isMuted ? 'Unmute campaign audio' : 'Mute campaign audio'}
                    className="inline-flex items-center gap-1.5 rounded border border-[#F7F4ED]/25 bg-[#0B1422]/80 px-3 py-1.5 text-[11px] font-medium text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
                  >
                    {isMuted ? (
                      <VolumeX className="h-3.5 w-3.5 text-[#9B7950]" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-[#D8C29A]" />
                    )}
                    <span>{isMuted ? (lang === 'bn' ? 'শব্দ বন্ধ' : 'Muted') : lang === 'bn' ? 'শব্দ চালু' : 'Sound On'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
