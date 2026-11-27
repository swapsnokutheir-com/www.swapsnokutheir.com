import { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { useFirebase } from '../contexts/FirebaseContext';

interface WishlistToastProps {
  lang: Lang;
  onViewWishlist: () => void;
}

export function WishlistToast({ lang, onViewWishlist }: WishlistToastProps) {
  const { wishlistToast, dismissWishlistToast } = useFirebase();
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!wishlistToast) {
      setVisible(false);
      return;
    }

    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [wishlistToast]);

  useEffect(() => {
    if (!wishlistToast || paused) return;

    const timer = window.setTimeout(() => {
      setVisible(false);
      window.setTimeout(() => {
        dismissWishlistToast();
      }, 180);
    }, 3600);

    return () => window.clearTimeout(timer);
  }, [wishlistToast, paused, dismissWishlistToast]);

  if (!wishlistToast) return null;

  const title = lang === 'bn' ? wishlistToast.nameBn : wishlistToast.name;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`fixed bottom-5 right-5 z-[60] w-[calc(100vw-2.5rem)] max-w-sm rounded-lg border border-[#D8C6A5]/35 bg-[#171717]/95 p-3.5 text-[#F5F0E7] shadow-2xl backdrop-blur-md transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-white/12 bg-[#0B0B0B]">
          <img
            src={resolveProductMedia(wishlistToast.mediaKey)}
            alt={wishlistToast.name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-1 right-1 inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#0B0B0B]/90"
          >
            <Heart className="h-2.5 w-2.5 fill-[#D8C6A5] text-[#D8C6A5]" />
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#D8C6A5]">
              {lang === 'bn' ? 'উইশলিস্টে সংরক্ষিত হয়েছে' : 'Saved to Wishlist'}
            </span>
            <button
              type="button"
              onClick={dismissWishlistToast}
              aria-label={lang === 'bn' ? 'নোটিফিকেশন বন্ধ করুন' : 'Dismiss notification'}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#C8B69E] hover:text-[#F5F0E7] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D8C6A5] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="truncate text-xs font-semibold text-[#F5F0E7]">{title}</p>

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[#C8B69E]">
            <span className="truncate font-mono-tabular">
              {wishlistToast.selectedSize} · {wishlistToast.selectedColor} · BDT{' '}
              {wishlistToast.priceBdt.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => {
                dismissWishlistToast();
                onViewWishlist();
              }}
              className="shrink-0 whitespace-nowrap font-medium text-[#F5F0E7] underline decoration-[#D8C6A5]/60 underline-offset-2 hover:text-[#D8C6A5] cursor-pointer"
            >
              {lang === 'bn' ? 'উইশলিস্ট দেখুন' : 'View Wishlist'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
