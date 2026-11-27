import React, { useState, useEffect } from 'react';

export interface OptimizedImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'placeholder'> {
  src: string;
  alt: string;
  /**
   * Aspect ratio to reserve space and completely eliminate Cumulative Layout Shift (CLS).
   * Examples: '4/3', '1/1', '16/9', '3/4', '21/9', or any custom CSS ratio.
   * Defaults to '4/3' for fashion garments if not specified.
   */
  aspectRatio?: string;
  /**
   * Set to true for hero images and above-the-fold content to prioritize Largest Contentful Paint (LCP).
   * When true: loading="eager", fetchPriority="high", decoding="async".
   * When false (default): loading="lazy", decoding="async".
   */
  priority?: boolean;
  /**
   * Optional custom low-quality blur image data URL (base64) or SVG.
   * If omitted, a luxury midnight-navy & champagne gold shimmer placeholder is used.
   */
  blurDataUrl?: string;
  /**
   * Custom fallback image URL if the main source fails to load.
   */
  fallbackSrc?: string;
  /**
   * Additional classes for the outer aspect-ratio container.
   */
  containerClassName?: string;
  /**
   * Additional overlay children to render inside the preserved aspect container (e.g. badges, buttons).
   */
  children?: React.ReactNode;
}

/**
 * Custom High-Performance Image Component
 * Designed to maximize Core Web Vitals (CLS, LCP, INP):
 * - Intrinsic aspect-ratio container prevents layout shifts (CLS = 0)
 * - Native asynchronous image decoding (`decoding="async"`)
 * - Native lazy loading with optional eager/high-priority LCP preloading
 * - Luxury blurred placeholder cross-fade on load
 * - Graceful fallback handling for broken or network-dropped assets
 */
export function OptimizedImage({
  src,
  alt,
  aspectRatio = '4/3',
  priority = false,
  blurDataUrl,
  fallbackSrc,
  containerClassName = '',
  className = '',
  children,
  onLoad,
  onError,
  style,
  ...rest
}: OptimizedImageProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(src);
  const [hasError, setHasError] = useState(false);

  // Sync internal src if external prop changes
  useEffect(() => {
    setCurrentSrc(src);
    setHasError(false);
    setIsLoaded(false);
  }, [src]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    setIsLoaded(true);
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
    } else {
      setHasError(true);
    }
    onError?.(e);
  };

  // Convert aspect ratio string like "4/3" to css format if needed
  const containerStyle: React.CSSProperties = {
    aspectRatio: aspectRatio.includes('/') ? aspectRatio.replace('/', ' / ') : aspectRatio,
    ...style,
  };

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#0A0B0E] ${containerClassName}`}
      style={containerStyle}
    >
      {/* 1. Blurred Luxury Placeholder Layer (Visible until image loads) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ease-out ${
          isLoaded ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {blurDataUrl ? (
          <img
            src={blurDataUrl}
            alt=""
            aria-hidden="true"
            className="h-full w-full object-cover filter blur-md scale-105"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-tr from-[#08090C] via-[#11141A] to-[#151D28] animate-pulse">
            {/* Subtle luxury brand watermark shimmer */}
            <div className="absolute inset-0 flex items-center justify-center opacity-15">
              <span className="font-display text-xl tracking-[0.25em] text-[#D8C29A]">SK</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Main Image Element with non-blocking decode & smooth cross-fade */}
      {!hasError ? (
        <img
          src={currentSrc}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={handleLoad}
          onError={handleError}
          className={`h-full w-full object-cover transition-all duration-500 ease-out ${
            isLoaded ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-[1.02] blur-xs'
          } ${className}`}
          {...rest}
        />
      ) : (
        /* 3. Graceful Luxury Fallback UI on Error */
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C0E12] p-4 text-center">
          <div className="rounded-full border border-[#D8C29A]/30 bg-[#172A43]/50 p-2 text-[#D8C29A]">
            <span className="font-display text-xs tracking-wider font-semibold">SK</span>
          </div>
          <p className="mt-2 text-[10px] uppercase tracking-wider text-[#C8B69E]">
            {alt || 'Garment Preview'}
          </p>
        </div>
      )}

      {/* 4. Overlay Children (Badges, Wishlist Buttons, Overlays) */}
      {children}
    </div>
  );
}

// Named alias export for convenience
export const Image = OptimizedImage;
export default OptimizedImage;
