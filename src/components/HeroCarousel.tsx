import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { HeroCampaignSlide } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { HeroFabricVideo } from './HeroFabricVideo';

interface HeroCarouselProps {
  lang: Lang;
  slides: HeroCampaignSlide[];
  onNavigateUrl: (url: string) => void;
  onOpenTryOn: () => void;
  onInspectFeatured: () => void;
}

const FALLBACK_SLIDES: HeroCampaignSlide[] = [
  {
    id: 'slide_default_01',
    slide_type: 'image',
    title_en: 'New Season. Export Grade Tailoring.',
    title_bn: 'নতুন সিজন। অরিজিনাল এক্সপোর্ট স্টাইল।',
    subtitle_en:
      'Post-shipment international buyer-spec menswear, Supima polos, chinos, and tailored jackets—up to 20% off.',
    subtitle_bn:
      'পোস্ট-শিপমেন্ট আন্তর্জাতিক বায়ার-স্পেক মেনস কালেকশন, সুপিমা পোলো ও টেইলার্ড জ্যাকেট—২০% পর্যন্ত বিশেষ ছাড়।',
    discount_badge: 'UP TO 20% OFF',
    cta_text_en: 'Shop Collection',
    cta_text_bn: 'কালেকশন দেখুন',
    cta_url: '/shop',
    media_key: 'hero_editorial',
    media_data_url: null,
    starts_at: null,
    ends_at: null,
    sort_order: 1,
    active: 1,
  },
  {
    id: 'slide_default_02',
    slide_type: 'video',
    title_en: 'Tactile Export Fabric Study',
    title_bn: 'অরিজিনাল এক্সপোর্ট ফেব্রিকের মান যাচাই',
    subtitle_en:
      'Italian 340 GSM Merino twill, 260 GSM combed Supima cotton & French-seam heritage silk-linen.',
    subtitle_bn:
      'ইতালিয়ান ৩৪০ জিএসএম মেরিনো টুইল, ২৬০ জিএসএম সুপিমা কটন ও ফ্রেঞ্চ-সিম সিল্ক-লিনেন ফিনিশ।',
    discount_badge: 'ORIGINAL GSM',
    cta_text_en: 'Inspect Tailoring',
    cta_text_bn: 'ফেব্রিক দেখুন',
    cta_url: '/category/shirts',
    media_key: 'fabric_merino_twill',
    media_data_url: null,
    starts_at: null,
    ends_at: null,
    sort_order: 2,
    active: 1,
  },
];

export function HeroCarousel({
  lang,
  slides,
  onNavigateUrl,
  onOpenTryOn,
  onInspectFeatured,
}: HeroCarouselProps) {
  const activeSlides = slides.length > 0 ? slides : FALLBACK_SLIDES;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = index % activeSlides.length;
  const slide = activeSlides[safeIndex];

  useEffect(() => {
    if (activeSlides.length <= 1 || paused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % activeSlides.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [activeSlides.length, paused]);

  const goPrev = () => setIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  const goNext = () => setIndex((prev) => (prev + 1) % activeSlides.length);

  const title = lang === 'bn' ? slide.title_bn : slide.title_en;
  const subtitle = lang === 'bn' ? slide.subtitle_bn : slide.subtitle_en;
  const ctaText = lang === 'bn' ? slide.cta_text_bn : slide.cta_text_en;
  const imgSrc = slide.media_data_url || resolveProductMedia(slide.media_key);

  return (
    <section
      aria-label={lang === 'bn' ? 'প্রধান প্রোমোশনাল ক্যাম্পেইন' : 'Featured Promotional Campaigns'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden border-b border-white/10 bg-[#0A0B0D]"
    >
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Editorial Copy Card: Atelier Obsidian on Deep Canvas */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-white/12 bg-[#131418] p-6 sm:p-8 lg:p-10 shadow-[0_20px_48px_-20px_rgba(0,0,0,0.8)]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.14em]">
                <div className="flex items-center gap-2 text-[#D6C19A]">
                  <span>{slide.discount_badge || (lang === 'bn' ? 'এক্সপোর্ট ড্রপ' : 'Export Drop')}</span>
                  <span aria-hidden="true" className="text-[#8E867B]">·</span>
                  <span className="text-[#C8B69E]">
                    {lang === 'bn' ? 'স্বপ্নকুঠির' : 'Swapno Kutheir'}
                  </span>
                </div>
                <span className="font-mono-tabular text-[#C8B69E]">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(activeSlides.length).padStart(2, '0')}
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight text-[#F5F0E7] leading-[1.12] text-balance">
                {title}
              </h1>

              <p className="text-sm sm:text-[15px] leading-relaxed text-[#C8B69E]">
                {subtitle}
              </p>
            </div>

            <div className="mt-7 space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateUrl(slide.cta_url || '/shop')}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-[#D6C19A] px-5 py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{ctaText}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onOpenTryOn}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-[#1A1C22] px-4 py-3 text-sm font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4 text-[#D6C19A]" />
                  <span>{lang === 'bn' ? 'ভার্চুয়াল ট্রাই-অন' : 'AI Try-On'}</span>
                </button>
              </div>

              {/* Carousel Stepper Controls */}
              {activeSlides.length > 1 && (
                <div className="flex items-center justify-between border-t border-white/10 pt-4">
                  <div className="flex items-center gap-2" role="tablist" aria-label="Campaign slides">
                    {activeSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === safeIndex}
                        aria-label={`Slide ${idx + 1}: ${lang === 'bn' ? s.title_bn : s.title_en}`}
                        onClick={() => setIndex(idx)}
                        className={`h-1.5 rounded transition-all cursor-pointer ${
                          idx === safeIndex
                            ? 'w-8 bg-[#D6C19A]'
                            : 'w-4 bg-white/20 hover:bg-[#C8B69E]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={goPrev}
                      aria-label={lang === 'bn' ? 'পূর্ববর্তী স্লাইড' : 'Previous slide'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      aria-label={lang === 'bn' ? 'পরবর্তী স্লাইড' : 'Next slide'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Media Stage: Video Fabric Slide OR Editorial Image */}
          {slide.slide_type === 'video' ? (
            <HeroFabricVideo
              lang={lang}
              embedded
              onInspectFeatured={onInspectFeatured}
            />
          ) : (
            <div className="lg:col-span-7 relative overflow-hidden rounded-lg border border-white/12 bg-[#0B0C0F] min-h-[340px] sm:min-h-[420px] lg:min-h-[470px] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.8)]">
              <img
                src={imgSrc}
                alt={title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center lg:absolute lg:inset-0"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0D]/92 via-[#0A0B0D]/30 to-transparent"
              />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#D6C19A]">
                    {lang === 'bn' ? '১০০% অরিজিনাল এক্সপোর্ট কোয়ালিটি' : '100% Verified Export Tailoring'}
                  </div>
                  <p className="text-xs text-[#F5F0E7]/90 font-mono-tabular">
                    {lang === 'bn'
                      ? 'ঢাকা ২৪-৪৮ ঘণ্টা · ক্যাশ অন ডেলিভারি ও সহজ রিটার্ন'
                      : 'Dhaka 24-48h Delivery · Cash on Delivery & 7-Day Returns'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateUrl(slide.cta_url || '/shop')}
                  className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {ctaText}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
