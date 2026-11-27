import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { RefreshCw, ShieldCheck, SmartphoneNfc } from 'lucide-react';
import type { DigitalMembershipCard as DigitalMembershipCardType } from '../types/commerce';
import { SkMonogramSvg } from './BrandMark';

interface DigitalMembershipCardProps {
  card: DigitalMembershipCardType;
  verifyUrl: string;
  compact?: boolean;
}

export function DigitalMembershipCard({
  card,
  verifyUrl,
  compact = false,
}: DigitalMembershipCardProps) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verifyUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0B1422', light: '#F7F4ED' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  const bgHex = card.tier_card_bg_hex || '#0B1422';
  const secondaryHex = card.tier_card_secondary_hex || '#172A43';
  const accentHex = card.tier_card_accent_hex || '#D8C29A';

  const memberSinceStr = new Date(card.member_since).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
  });

  const statusTone =
    card.status === 'active'
      ? 'border-[#32856A]/60 bg-[#32856A]/20 text-[#4CC38A]'
      : 'border-[#E0736D]/60 bg-[#E0736D]/20 text-[#E0736D]';

  return (
    <div className="space-y-3">
      <div
        className={`relative mx-auto w-full ${compact ? 'max-w-[440px]' : 'max-w-[520px]'} overflow-hidden rounded-2xl border p-5 sm:p-6 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] transition-all`}
        style={{
          backgroundColor: bgHex,
          borderColor: `${accentHex}70`,
          backgroundImage: `radial-gradient(circle at 18% 12%, ${secondaryHex} 0%, ${bgHex} 58%, #17191C 100%)`,
          minHeight: compact ? '258px' : '295px',
        }}
      >
        {/* Subtle luxury guilloche stripe texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: `repeating-linear-gradient(135deg, ${accentHex} 0px, ${accentHex} 1px, transparent 1px, transparent 18px)`,
          }}
        />

        {side === 'front' ? (
          <div className="relative z-10 flex h-full flex-col justify-between gap-5">
            {/* Header Row: Brand + Tier Badge */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <SkMonogramSvg className="h-10 w-10 shrink-0" variant="navy" />
                <div>
                  <div className="font-display text-base sm:text-lg font-semibold tracking-[0.14em] text-[#F7F4ED]">
                    SWAPNO KUTHEIR
                  </div>
                  <div className="text-[10px] font-medium uppercase tracking-[0.2em]" style={{ color: accentHex }}>
                    Digital Atelier Identity
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1">
                <span
                  className="rounded border px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-wider"
                  style={{ borderColor: accentHex, color: accentHex, backgroundColor: 'rgba(11,20,34,0.6)' }}
                >
                  {card.tier_name_en} Tier
                </span>
                <span className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase ${statusTone}`}>
                  {card.status}
                </span>
              </div>
            </div>

            {/* EMV / Future NFC Smart Chip Motif */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="h-8 w-11 rounded-md border flex items-center justify-center"
                  style={{ borderColor: `${accentHex}88`, backgroundColor: 'rgba(216,194,154,0.12)' }}
                  title="Future Physical NFC Smart Card Chip Architecture Ready"
                >
                  <SmartphoneNfc className="h-4 w-4" style={{ color: accentHex }} />
                </div>
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#9B7950]">
                  Cryptographic QR · NFC Ready (Future)
                </div>
              </div>
            </div>

            {/* Member Name + ID + QR Pad */}
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0 space-y-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9B7950]">
                    Member Name
                  </div>
                  <div className="truncate font-display text-xl sm:text-2xl font-semibold text-[#F7F4ED]">
                    {card.display_name}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-[#9B7950]">Member ID</div>
                    <div className="font-mono-tabular text-xs sm:text-sm font-bold tracking-wider" style={{ color: accentHex }}>
                      {card.member_id}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-[#9B7950]">Member Since</div>
                    <div className="font-mono-tabular text-xs text-[#F7F4ED]">
                      {memberSinceStr}
                    </div>
                  </div>
                </div>
              </div>

              {/* Scannable High-Contrast Ivory QR Verification Pad */}
              <div className="shrink-0 rounded-lg border border-[#D8C29A]/50 bg-[#F7F4ED] p-1.5 text-center shadow-md">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Verification QR for ${card.member_id}`}
                    className="h-20 w-20 sm:h-22 sm:w-22 object-contain"
                  />
                ) : (
                  <div className="h-20 w-20 bg-[#E8E3DA] animate-pulse rounded" />
                )}
                <div className="mt-0.5 text-[8px] font-mono-tabular font-bold uppercase tracking-wider text-[#0B1422]">
                  Verify Token
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ---------------- CARD BACK ---------------- */
          <div className="relative z-10 flex h-full flex-col justify-between gap-4">
            <div className="-mx-5 -mt-1 border-y border-[#D8C29A]/25 bg-[#070B12] px-5 py-2.5 flex items-center justify-between text-[10px] font-mono-tabular">
              <span style={{ color: accentHex }}>CRAFTED IN BANGLADESH · DESIGNED FOR THE WORLD</span>
              <span className="text-[#9B7950]">v{card.token_version}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-8 space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accentHex }}>
                  {card.tier_name_en} Tier Privileges
                </div>
                <ul className="space-y-1 text-[11px] text-[#F7F4ED]/90">
                  {(card.tier_benefits.length > 0
                    ? card.tier_benefits.slice(0, 3)
                    : ['Official SWAPNO KUTHEIR Digital Atelier Identity']
                  ).map((benefit, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: accentHex }} />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[10px] leading-relaxed text-[#9B7950]">
                  Privacy-Preserving QR: Zero personal data is encoded inside this QR code. Verification validates an opaque revocable token via swapsnokutheir.com.
                </p>
              </div>

              <div className="sm:col-span-4 flex flex-col items-center">
                <div className="rounded-lg border border-[#D8C29A]/50 bg-[#F7F4ED] p-1.5 text-center shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Back Verification QR for ${card.member_id}`}
                      className="h-20 w-20 object-contain"
                    />
                  ) : (
                    <div className="h-20 w-20 bg-[#E8E3DA] animate-pulse rounded" />
                  )}
                </div>
                <span className="mt-1 font-mono-tabular text-[10px]" style={{ color: accentHex }}>
                  {card.member_id}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[10px] font-mono-tabular text-[#C8B69E]">
              <span>Issued: {new Date(card.member_since).toISOString().slice(0, 10)}</span>
              <span>{card.expires_at ? `Exp: ${card.expires_at.slice(0, 10)}` : 'Non-Expiring Digital Pass'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Flip Card Controls */}
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C29A]/40 bg-[#172A43]/60 px-3 py-1.5 text-xs font-medium text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#D8C29A]" />
          <span>{side === 'front' ? 'Flip to Back Layout' : 'Flip to Front Layout'}</span>
        </button>
      </div>
    </div>
  );
}
