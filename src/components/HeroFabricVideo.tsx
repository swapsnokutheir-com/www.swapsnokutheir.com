import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { HERO_FABRIC_VIDEO_SRC, MEDIA_MAP } from '../data/media';
import type { Lang } from '../data/i18n';

interface HeroFabricVideoProps {
  lang: Lang;
  embedded?: boolean;
  onInspectFeatured: () => void;
}

interface FabricChapter {
  labelEn: string;
  labelBn: string;
  specEn: string;
  specBn: string;
}

const FABRIC_CHAPTERS: FabricChapter[] = [
  {
    labelEn: 'Italian Merino Wool Twill',
    labelBn: 'ইতালিয়ান মেরিনো উল টুইল',
    specEn: '340 GSM · Diagonal Drape & Tailored Seam',
    specBn: '৩৪০ জিএসএম · ডায়াগনাল ড্রেপ ও টেইলার্ড স্টিচ',
  },
  {
    labelEn: 'Long-Staple Supima Cotton',
    labelBn: 'লং-স্ট্যাপল সুপিমা কটন',
    specEn: '260 GSM · Combed Weave & Mother-of-Pearl',
    specBn: '২৬০ জিএসএম · কম্বড উইভ ও মাদার-অব-পার্ল',
  },
  {
    labelEn: 'Brushed Midnight Cashmere',
    labelBn: 'ব্রাশড মিডনাইট কাশ্মীর',
    specEn: '12-Gauge Knit · High-Density Soft Finish',
    specBn: '১২-গেজ নিট · হাই-ডেনসিটি সফট ফিনিশ',
  },
  {
    labelEn: 'Artisanal Silk-Linen Blend',
    labelBn: 'আর্টিসানাল সিল্ক-লিনেন ব্লেন্ড',
    specEn: 'Tonal Jacquard · French Seam Construction',
    specBn: 'টোনাল জ্যাকার্ড · ফ্রেঞ্চ সিম ফিনিশিং',
  },
];

function chapterIndexForTime(seconds: number): number {
  const normalized = seconds % 14;
  if (normalized < 3.5) return 0;
  if (normalized < 7.0) return 1;
  if (normalized < 10.5) return 2;
  return 3;
}

export function HeroFabricVideo({ lang, embedded = false, onInspectFeatured }: HeroFabricVideoProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !prefersReducedMotion);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);
  const [activeChapter, setActiveChapter] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => {
      setPrefersReducedMotion(mediaQuery.matches);
      if (mediaQuery.matches && videoRef.current) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || videoFailed) return;
    video.muted = true;
    if (prefersReducedMotion) {
      video.pause();
      setIsPlaying(false);
      return;
    }
    const playPromise = video.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [prefersReducedMotion, videoFailed]);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video || videoFailed) return;
    if (video.paused) {
      video.muted = true;
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const chapter = FABRIC_CHAPTERS[activeChapter] || FABRIC_CHAPTERS[0];

  return (
    <div
      className={`lg:col-span-7 relative overflow-hidden rounded-lg border border-white/12 bg-[#0B0C0F] shadow-[0_20px_48px_-20px_rgba(0,0,0,0.8)] ${
        embedded ? 'min-h-[340px] sm:min-h-[420px] lg:min-h-[470px]' : 'min-h-[360px] lg:min-h-[460px]'
      }`}
    >
      {videoFailed ? (
        <img
          src={MEDIA_MAP.fabric_merino_twill}
          alt={
            lang === 'bn'
              ? 'স্বপ্নকুঠির এক্সপোর্ট-গ্রেড মেরিনো উল এবং সুপিমা কটন ফেব্রিক টেক্সচার'
              : 'Swapno Kutheir export-grade merino wool twill and Supima cotton fabric texture'
          }
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center lg:absolute lg:inset-0 opacity-90"
        />
      ) : (
        <video
          ref={videoRef}
          src={HERO_FABRIC_VIDEO_SRC}
          poster={MEDIA_MAP.fabric_merino_twill}
          autoPlay={!prefersReducedMotion}
          muted
          loop
          playsInline
          preload="auto"
          aria-label={
            lang === 'bn'
              ? 'এক্সপোর্ট-গ্রেড ফেব্রিকের মান প্রদর্শনী ব্যাকগ্রাউন্ড ভিডিও'
              : 'Subtle macro textile showcase video highlighting export-grade fabric weave and tailoring'
          }
          onTimeUpdate={(e) => {
            const idx = chapterIndexForTime(e.currentTarget.currentTime);
            setActiveChapter((prev) => (prev === idx ? prev : idx));
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onError={() => setVideoFailed(true)}
          className="h-full w-full object-cover object-center lg:absolute lg:inset-0 opacity-90"
        />
      )}

      {/* Measured Obsidian scrim for WCAG AA legibility across all frames */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A0B0D]/92 via-[#0A0B0D]/30 to-[#0A0B0D]/15"
      />

      {/* Pause / Play control for WCAG 2.2.2 */}
      {!videoFailed && (
        <button
          type="button"
          onClick={togglePlayback}
          aria-label={
            isPlaying
              ? lang === 'bn'
                ? 'ফেব্রিক ভিডিও বিরতি দিন'
                : 'Pause fabric showcase video'
              : lang === 'bn'
              ? 'ফেব্রিক ভিডিও চালু করুন'
              : 'Play fabric showcase video'
          }
          className="absolute top-4 right-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/25 bg-[#0A0B0D]/80 text-[#F5F0E7] backdrop-blur-sm transition-colors hover:border-[#D6C19A] hover:text-[#D6C19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6C19A] cursor-pointer"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      )}

      {/* Editorial overlay anchored at bottom */}
      <div className="absolute bottom-5 left-5 right-5 z-10 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#D6C19A]">
            <span className="uppercase tracking-[0.18em]">
              {lang === 'bn' ? 'ফেব্রিক কোয়ালিটি স্টাডি' : 'Featured Fabric Study'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#F5F0E7]/90">
              {lang === 'bn' ? chapter.labelBn : chapter.labelEn}
            </span>
          </div>
          <p className="font-display text-2xl sm:text-[1.75rem] font-medium leading-tight text-[#F5F0E7]">
            {lang === 'bn'
              ? 'নোয়ার উল ওভারশার্ট ও মেরিনো ট্রাউজার'
              : 'Noir Wool Overshirt & Merino Trouser'}
          </p>
          <p className="text-xs text-[#C8B69E] font-mono-tabular">
            {lang === 'bn' ? chapter.specBn : chapter.specEn}
          </p>
        </div>

        <button
          type="button"
          onClick={onInspectFeatured}
          className="shrink-0 whitespace-nowrap rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] transition-colors hover:bg-[#E5D3B0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6C19A] cursor-pointer"
        >
          {lang === 'bn' ? 'পোশাক দেখুন' : 'Inspect Piece'}
        </button>
      </div>
    </div>
  );
}
