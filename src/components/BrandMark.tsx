import { useId } from 'react';

interface BrandMarkProps {
  className?: string;
  variant?: 'dark' | 'light' | 'navy';
  compact?: boolean;
}

interface SkMonogramProps {
  className?: string;
  variant?: 'navy' | 'light' | 'champagne';
  glass?: boolean;
}

/**
 * High-precision geometric SK Luxury Atelier Hanger Emblem.
 * Combines a tailored garment hanger hook & sloped shoulder yoke with bespoke SK monogram geometry.
 */
export function SkMonogramSvg({
  className = 'h-8 w-8',
  variant = 'navy',
  glass = false,
}: SkMonogramProps) {
  const uid = useId().replace(/:/g, '');
  const goldGradId = `sk-gold-grad-${uid}`;
  const ringGradId = `sk-ring-grad-${uid}`;
  const glowFilterId = `sk-glow-${uid}`;

  const frameFill = variant === 'light' ? '#FFFFFF' : '#0E1828';
  const strokeTop = variant === 'light' ? '#9B7334' : '#F4E5C7';
  const strokeMid = variant === 'light' ? '#C59A4B' : '#D8C29A';
  const strokeBot = variant === 'light' ? '#6D4F1D' : '#8E6D3B';

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      shapeRendering="geometricPrecision"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldGradId} x1="18" y1="14" x2="104" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={strokeTop} />
          <stop offset="48%" stopColor={strokeMid} />
          <stop offset="100%" stopColor={strokeBot} />
        </linearGradient>
        <linearGradient id={ringGradId} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={strokeTop} stopOpacity="0.92" />
          <stop offset="50%" stopColor={strokeMid} stopOpacity="0.55" />
          <stop offset="100%" stopColor={strokeBot} stopOpacity="0.88" />
        </linearGradient>
        <filter id={glowFilterId} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="2.2" floodColor="#D8C29A" floodOpacity="0.28" />
        </filter>
      </defs>

      {!glass && (
        <>
          <rect
            x="4"
            y="4"
            width="112"
            height="112"
            rx="22"
            fill={frameFill}
            stroke={`url(#${ringGradId})`}
            strokeWidth="2.4"
          />
          <rect
            x="10"
            y="10"
            width="100"
            height="100"
            rx="17"
            stroke={`url(#${goldGradId})`}
            strokeOpacity="0.28"
            strokeWidth="1.1"
          />
        </>
      )}

      {/* Outer Halo Circle framing the Hanger + SK */}
      <circle
        cx="60"
        cy="63"
        r={glass ? 50 : 42}
        stroke={`url(#${ringGradId})`}
        strokeWidth={glass ? '2.2' : '1.9'}
        strokeOpacity={glass ? '0.82' : '0.78'}
      />

      {/* Tailored Garment Hanger Hook & Sloped Shoulders */}
      <g filter={glass ? `url(#${glowFilterId})` : undefined}>
        <path
          d="M55.5 24.5C55.5 19.8 59.3 16 64 16C68.2 16 71.2 19 71.2 22.8C71.2 26.2 68.4 28.2 64.5 29.8L60 31.8"
          stroke={`url(#${goldGradId})`}
          strokeWidth={glass ? '3.4' : '3.6'}
          strokeLinecap="round"
        />
        <path
          d="M60 31.8L25.5 47.2C24.2 47.8 24.7 49.6 26.1 49.6H93.9C95.3 49.6 95.8 47.8 94.5 47.2L60 31.8Z"
          stroke={`url(#${goldGradId})`}
          strokeWidth={glass ? '3.1' : '3.3'}
          strokeLinejoin="round"
        />

        {/* Bespoke Atelier 'S' */}
        <path
          d="M53.5 60.5C53.5 55.6 48.6 52.8 42.6 52.8C36 52.8 31.2 56.8 31.2 62.6C31.2 69 36.8 71.6 43.4 73.8C50.4 76.1 54.6 79 54.6 85.4C54.6 92 49.1 96.4 41.5 96.4C35 96.4 30.2 93.4 29.2 88.4"
          stroke={`url(#${goldGradId})`}
          strokeWidth={glass ? '5.2' : '5.5'}
          strokeLinecap="round"
        />

        {/* Architectural Tailored 'K' */}
        <path
          d="M64 53.5V95.8M64 75.5L88.5 53.5M72.6 67.8L90.2 95.8"
          stroke={`url(#${goldGradId})`}
          strokeWidth={glass ? '5.2' : '5.5'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/** Backwards-compatible alias for any module importing HangerEmblemSvg */
export function HangerEmblemSvg({ className = 'h-7 w-7', glass = false }: { className?: string; glass?: boolean }) {
  return <SkMonogramSvg className={className} glass={glass} variant="navy" />;
}

export function BrandMark({
  className = 'h-9 w-9',
  variant = 'dark',
  compact = false,
}: BrandMarkProps) {
  const isLightSurface = variant === 'light';
  const primaryTextClass = isLightSurface ? 'text-[#20201E]' : 'text-[#F7F5F0]';
  const subTextClass = isLightSurface ? 'text-[#66615A]' : 'text-[#D6C19A]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <SkMonogramSvg
        className={className}
        variant={isLightSurface ? 'light' : 'navy'}
      />
      <span className="flex flex-col leading-none text-left">
        <span className={`font-display text-sm sm:text-[17px] font-semibold tracking-[0.14em] ${primaryTextClass}`}>
          {compact ? 'SK' : 'SWAPNO KUTHEIR'}
        </span>
        <span className={`mt-0.5 text-[10px] font-medium tracking-[0.06em] ${subTextClass}`}>
          স্বপ্নকুঠির
        </span>
      </span>
    </span>
  );
}
