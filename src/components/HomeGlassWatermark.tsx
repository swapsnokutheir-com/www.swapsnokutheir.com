import { useId } from 'react';
import { SkMonogramSvg } from './BrandMark';

/**
 * Full-site luxury bespoke twill weave & sculpted champagne-gold SK Hanger watermark ambient layer.
 * Renders cleanly underneath storefront content at subtle contrast so every section reads crisply
 * while carrying the signature Swapno Kutheir atelier emblem across the entire website.
 */
export function HomeGlassWatermark() {
  const uid = useId().replace(/:/g, '');
  const twillPatternId = `sk-global-twill-${uid}`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Subtle High-DPI Woven Suiting Twill Micro-Texture across entire site */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.18]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id={twillPatternId}
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(38)"
          >
            <line x1="0" y1="0" x2="0" y2="12" stroke="#D8C29A" strokeOpacity="0.16" strokeWidth="1" />
            <line x1="6" y1="0" x2="6" y2="12" stroke="#1F3656" strokeOpacity="0.55" strokeWidth="1.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${twillPatternId})`} />
      </svg>

      {/* Atmospheric Sapphire & Champagne Specular Lighting */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 78% 22%, rgba(216, 194, 154, 0.085) 0%, rgba(23, 42, 67, 0.16) 36%, transparent 68%), radial-gradient(circle at 18% 78%, rgba(216, 194, 154, 0.065) 0%, rgba(11, 20, 34, 0.22) 45%, transparent 72%)',
        }}
      />

      {/* Primary Floating SK Hanger Crest Watermark (Upper-Right Editorial Balance) */}
      <div className="absolute right-[-6vw] top-[14vh] sm:right-[4vw] sm:top-[12vh] opacity-[0.068] transition-opacity duration-700">
        <div className="relative flex items-center justify-center">
          <div
            className="absolute h-[420px] w-[420px] sm:h-[580px] sm:w-[580px] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(216, 194, 154, 0.36) 0%, rgba(216, 194, 154, 0.08) 48%, transparent 72%)',
            }}
          />
          <SkMonogramSvg
            glass
            variant="champagne"
            className="relative h-[340px] w-[340px] sm:h-[480px] sm:w-[480px] lg:h-[540px] lg:w-[540px]"
          />
        </div>
      </div>

      {/* Secondary Subtle Lower-Left Repeating Hanger Crest for Long-Scroll Pages */}
      <div className="hidden md:block absolute left-[-5vw] bottom-[6vh] opacity-[0.048]">
        <SkMonogramSvg
          glass
          variant="champagne"
          className="h-[360px] w-[360px] lg:h-[420px] lg:w-[420px]"
        />
      </div>
    </div>
  );
}
