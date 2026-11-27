import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
  UserCheck,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { Lang } from '../data/i18n';
import type { LeadershipProfile, PublicSocialLink } from '../types/commerce';

interface DigitalBusinessCardPageProps {
  slug: 'chairman' | 'managing-director';
  lang: Lang;
  initialProfile?: LeadershipProfile | null;
  socialLinks?: PublicSocialLink[];
  onNavigateUrl: (url: string) => void;
  onOpenLiza: () => void;
}

export function DigitalBusinessCardPage({
  slug,
  lang,
  initialProfile = null,
  socialLinks: passedSocialLinks = [],
  onNavigateUrl,
  onOpenLiza,
}: DigitalBusinessCardPageProps) {
  const [profile, setProfile] = useState<LeadershipProfile | null>(initialProfile);
  const [socialLinks, setSocialLinks] = useState<PublicSocialLink[]>(passedSocialLinks);
  const [loading, setLoading] = useState(!initialProfile);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadedPng, setDownloadedPng] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(!initialProfile);
    fetch(`/api/v1/leadership/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.profile) setProfile(data.profile as LeadershipProfile);
        if (Array.isArray(data.socialLinks)) setSocialLinks(data.socialLinks as PublicSocialLink[]);
      })
      .catch(() => {
        // Keep initialProfile fallback if offline
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, initialProfile]);

  const cardUrl = `https://swapsnokutheir.com/${slug}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(cardUrl, {
      width: 240,
      margin: 1,
      color: {
        dark: '#17243A',
        light: '#F7F5F0',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [cardUrl]);

  const handleDownloadCardPng = async () => {
    if (!profile || downloadingPng) return;
    setDownloadingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 680;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Midnight Navy Gradient Background matching website identity
      const grad = ctx.createLinearGradient(0, 0, 1200, 680);
      grad.addColorStop(0, '#17243A');
      grad.addColorStop(0.55, '#0F1A2C');
      grad.addColorStop(1, '#17243A');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 680);

      // Champagne Gold Outer & Inner Foil Borders
      ctx.strokeStyle = '#D6C19A';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, 1152, 632);
      ctx.strokeStyle = 'rgba(214, 193, 154, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, 36, 1128, 608);

      // Header Band
      ctx.fillStyle = 'rgba(15, 26, 44, 0.9)';
      ctx.fillRect(37, 37, 1126, 94);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(37, 131);
      ctx.lineTo(1163, 131);
      ctx.stroke();

      ctx.fillStyle = '#F7F5F0';
      ctx.font = 'bold 30px Georgia, serif';
      ctx.fillText('SWAPNO KUTHEIR  ·  স্বপ্ন কুঠির', 72, 92);

      ctx.fillStyle = '#D6C19A';
      ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('OFFICIAL EXECUTIVE VISITING CARD', 1128, 90);
      ctx.textAlign = 'left';

      // Portrait / Monogram Box
      const photoBoxX = 72;
      const photoBoxY = 176;
      const photoSize = 230;

      const drawFallbackMonogram = () => {
        ctx.fillStyle = '#0F1A2C';
        ctx.fillRect(photoBoxX, photoBoxY, photoSize, photoSize);
        ctx.strokeStyle = '#D6C19A';
        ctx.lineWidth = 3;
        ctx.strokeRect(photoBoxX, photoBoxY, photoSize, photoSize);
        const mono = profile.name
          .split(/\s+/)
          .map((w) => w[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase();
        ctx.fillStyle = '#D6C19A';
        ctx.font = 'bold 76px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(mono, photoBoxX + photoSize / 2, photoBoxY + photoSize / 2 + 26);
        ctx.textAlign = 'left';
      };

      if (profile.photo_data_url) {
        try {
          const portraitImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = profile.photo_data_url || '';
          });
          ctx.save();
          ctx.beginPath();
          ctx.rect(photoBoxX, photoBoxY, photoSize, photoSize);
          ctx.clip();
          ctx.drawImage(portraitImg, photoBoxX, photoBoxY, photoSize, photoSize);
          ctx.restore();
          ctx.strokeStyle = '#D6C19A';
          ctx.lineWidth = 3;
          ctx.strokeRect(photoBoxX, photoBoxY, photoSize, photoSize);
        } catch {
          drawFallbackMonogram();
        }
      } else {
        drawFallbackMonogram();
      }

      // Name & Designation
      ctx.fillStyle = '#D6C19A';
      ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(profile.designation.toUpperCase(), 340, 204);

      ctx.fillStyle = '#F7F5F0';
      ctx.font = 'bold 48px Georgia, serif';
      ctx.fillText(profile.name, 340, 260);

      ctx.fillStyle = '#B8AA96';
      ctx.font = '18px system-ui, -apple-system, sans-serif';
      ctx.fillText('Global Export-Grade Menswear & Heritage Craft · Redbud International', 340, 298);

      // Divider
      ctx.strokeStyle = 'rgba(214, 193, 154, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(340, 326);
      ctx.lineTo(910, 326);
      ctx.stroke();

      // Contact Lines
      const lines = [
        { label: 'DIRECT PHONE', val: profile.direct_phone },
        { label: 'WHATSAPP', val: profile.whatsapp_number },
        { label: 'OFFICIAL EMAIL', val: profile.email },
        { label: 'WEBSITE', val: 'https://swapsnokutheir.com' },
        { label: 'OFFICE', val: profile.office_address.slice(0, 62) },
      ];
      lines.forEach((item, idx) => {
        const y = 372 + idx * 48;
        ctx.fillStyle = '#D6C19A';
        ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.label, 340, y);
        ctx.fillStyle = '#F7F5F0';
        ctx.font = '600 20px monospace';
        ctx.fillText(item.val, 495, y);
      });

      // QR Code Block (Bottom Right)
      if (qrDataUrl) {
        try {
          const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = qrDataUrl;
          });
          ctx.fillStyle = '#F7F5F0';
          ctx.fillRect(948, 360, 186, 224);
          ctx.strokeStyle = '#D6C19A';
          ctx.lineWidth = 2;
          ctx.strokeRect(948, 360, 186, 224);
          ctx.drawImage(qrImg, 961, 372, 160, 160);
          ctx.fillStyle = '#17243A';
          ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('SCAN TO VISIT WEBSITE', 1041, 558);
          ctx.font = '11px monospace';
          ctx.fillText(`/${profile.slug}`, 1041, 574);
          ctx.textAlign = 'left';
        } catch {
          // ignore QR canvas draw error
        }
      }

      // Footer Tagline
      ctx.fillStyle = '#D6C19A';
      ctx.font = '15px system-ui, -apple-system, sans-serif';
      ctx.fillText('স্বপ্ন কুঠির · বিশ্বাসে আমাদের আস্থা, আপনাদের সহযোগিতায় আমাদের সাফল্য', 72, 620);

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `swapnokutheir-${profile.slug}-visiting-card.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setDownloadedPng(true);
      setTimeout(() => setDownloadedPng(false), 2500);
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleShare = async () => {
    const shareTitle = profile
      ? `${profile.name} — ${profile.designation} | স্বপ্ন কুঠির (Swapno Kutheir)`
      : 'Swapno Kutheir Leadership Card';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: shareTitle,
          text: `${profile?.name || ''} · ${profile?.designation || ''} · https://swapsnokutheir.com`,
          url: cardUrl,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(cardUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(cardUrl).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    }
  };

  if (loading && !profile) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-[#C8B69E]">
        {lang === 'bn' ? 'অফিসিয়াল ডিজিটাল কার্ড লোড হচ্ছে...' : 'Loading official digital business card...'}
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4 text-[#F5F0E7]">
        <p className="text-sm text-[#C8B69E]">
          {lang === 'bn' ? 'লিডারশিপ প্রোফাইল পাওয়া যায়নি।' : 'Leadership profile could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigateUrl('/contact')}
          className="rounded bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
        >
          {lang === 'bn' ? 'কন্টাক্ট পেজে যান' : 'Go to Contact Center'}
        </button>
      </section>
    );
  }

  const initials = profile.name
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const waHref = `https://wa.me/${profile.whatsapp_number.replace(/[^0-9]/g, '')}`;
  const siblingSlug = slug === 'chairman' ? 'managing-director' : 'chairman';
  const siblingLabel =
    slug === 'chairman'
      ? lang === 'bn'
        ? 'ম্যানেজিং ডিরেক্টর কার্ড দেখুন'
        : 'View Managing Director Card'
      : lang === 'bn'
      ? 'চেয়ারম্যান কার্ড দেখুন'
      : 'View Chairman Card';

  const displayChannels = socialLinks.filter(
    (s) => s.page_url && !s.page_url.startsWith('/contact') && s.platform !== 'voice'
  );

  return (
    <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:py-14 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigateUrl('/contact')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C8B69E] hover:text-[#D6C19A] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {lang === 'bn' ? 'অফিসিয়াল কন্টাক্ট সেন্টার' : 'Corporate Contact Center'}
        </button>
        <button
          type="button"
          onClick={() => onNavigateUrl(`/${siblingSlug}`)}
          className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer whitespace-nowrap"
        >
          <UserCheck className="h-3.5 w-3.5 text-[#D6C19A]" />
          {siblingLabel}
        </button>
      </div>

      {/* Luxury Executive Digital Card in Premium Navy + Soft Champagne Foil */}
      <div className="overflow-hidden rounded-2xl border border-[#D6C19A]/45 bg-gradient-to-br from-[#17243A] via-[#0F1A2C] to-[#17243A] shadow-2xl text-[#F7F5F0]">
        <div className="border-b border-white/12 px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-[#0F1A2C]/80">
          <BrandMark variant="dark" className="h-8 w-8" />
          <div className="text-right">
            <span className="block text-[10px] uppercase tracking-[0.22em] text-[#D6C19A]">
              {lang === 'bn' ? 'অফিসিয়াল ডিজিটাল ভিজিটিং কার্ড' : 'OFFICIAL DIGITAL VISITING CARD'}
            </span>
            <span className="text-xs font-medium text-[#F7F5F0]">স্বপ্ন কুঠির (Swapno Kutheir)</span>
          </div>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-4 flex flex-col items-center text-center space-y-4">
            {profile.photo_data_url ? (
              <div className="h-44 w-44 rounded-2xl overflow-hidden border-2 border-[#D6C19A]/60 bg-[#0F1A2C] shadow-lg">
                <img
                  src={profile.photo_data_url}
                  alt={`${profile.name} — ${profile.designation}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-44 w-44 flex-col items-center justify-center rounded-2xl border border-[#D6C19A]/45 bg-[#0F1A2C] px-4">
                <span className="font-display text-4xl font-bold tracking-wider text-[#D6C19A]">{initials}</span>
                <span className="mt-2 text-[10px] uppercase tracking-[0.16em] text-[#B8AA96]">
                  {lang === 'bn' ? 'অফিসিয়াল প্রোফাইল' : 'Official Profile'}
                </span>
              </div>
            )}

            {qrDataUrl && (
              <div className="rounded-xl border border-[#D6C19A]/40 bg-[#F7F5F0] p-2.5 shadow-md">
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${profile.name} Digital Card`}
                  className="h-28 w-28 mx-auto"
                />
                <span className="mt-1 block text-[10px] font-semibold tracking-wider text-[#17243A]">
                  {lang === 'bn' ? 'স্ক্যান করলে ওয়েবসাইটে যাবে' : 'SCAN TO VISIT WEBSITE'}
                </span>
              </div>
            )}
          </div>

          <div className="md:col-span-8 space-y-5">
            <div>
              <span className="inline-block rounded border border-[#D6C19A]/40 bg-[#D6C19A]/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
                {profile.designation}
              </span>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#F7F5F0]">
                {profile.name}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#B8AA96]">
                {lang === 'bn' && profile.bio_bn ? profile.bio_bn : profile.bio_en}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <a
                href={`tel:${profile.direct_phone}`}
                className="flex items-center gap-3 rounded-lg border border-white/12 bg-[#0F1A2C]/80 p-3.5 hover:border-[#D6C19A] transition-colors"
              >
                <Phone className="h-4 w-4 text-[#D6C19A] shrink-0" />
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-[#B8AA96]">
                    {lang === 'bn' ? 'সরাসরি ফোন' : 'Direct Phone'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-[#F7F5F0]">{profile.direct_phone}</span>
                </div>
              </a>

              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-lg border border-white/12 bg-[#0F1A2C]/80 p-3.5 hover:border-[#32856A] transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-[#32856A] shrink-0" />
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-[#B8AA96]">WhatsApp</span>
                  <span className="font-mono-tabular font-semibold text-[#F7F5F0]">{profile.whatsapp_number}</span>
                </div>
              </a>

              <a
                href={`mailto:${profile.email}`}
                className="flex items-center gap-3 rounded-lg border border-white/12 bg-[#0F1A2C]/80 p-3.5 hover:border-[#D6C19A] transition-colors"
              >
                <Mail className="h-4 w-4 text-[#D6C19A] shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-[#B8AA96]">Email</span>
                  <span className="block truncate font-mono-tabular font-semibold text-[#F7F5F0]">{profile.email}</span>
                </div>
              </a>

              <a
                href={profile.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-lg border border-white/12 bg-[#0F1A2C]/80 p-3.5 hover:border-[#D6C19A] transition-colors"
              >
                <Globe className="h-4 w-4 text-[#D6C19A] shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-[#B8AA96]">Official Website</span>
                  <span className="block truncate font-mono-tabular font-semibold text-[#F7F5F0]">{profile.website_url}</span>
                </div>
              </a>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-white/10 bg-[#0F1A2C]/60 p-3.5 text-xs text-[#B8AA96]">
              <MapPin className="h-4 w-4 text-[#D6C19A] shrink-0 mt-0.5" />
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-[#D6C19A]">
                  {lang === 'bn' ? 'অফিসিয়াল ঠিকানা' : 'Official Office Address'}
                </span>
                <span className="text-[#F7F5F0]">{profile.office_address}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <a
                href={`tel:${profile.direct_phone}`}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] whitespace-nowrap shrink-0"
              >
                <Phone className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'কল করুন' : 'Call Now'}
              </a>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#32856A]/60 bg-[#32856A]/20 px-4 py-2.5 text-xs font-semibold text-[#F7F5F0] hover:bg-[#32856A]/35 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#D6C19A]" />
                WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void handleDownloadCardPng()}
                disabled={downloadingPng}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A] bg-[#D6C19A]/20 px-4 py-2.5 text-xs font-semibold text-[#F7F5F0] hover:bg-[#D6C19A] hover:text-[#17243A] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {downloadedPng ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                {downloadedPng
                  ? lang === 'bn'
                    ? 'কার্ড ডাউনলোড হয়েছে'
                    : 'Card Downloaded'
                  : lang === 'bn'
                  ? 'ভিজিটিং কার্ড (PNG)'
                  : 'Download Card (PNG)'}
              </button>
              <a
                href={`/api/v1/leadership/${encodeURIComponent(profile.slug)}/vcard`}
                download={`swapnokuthi-${profile.slug}.vcf`}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A]/50 bg-[#D6C19A]/15 px-4 py-2.5 text-xs font-semibold text-[#D6C19A] hover:bg-[#D6C19A]/25 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'সেভ কন্টাক্ট (.vcf)' : 'Save Contact (.vcf)'}
              </a>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-medium text-[#F7F5F0] hover:border-[#D6C19A] cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#D6C19A]" /> : <Share2 className="h-3.5 w-3.5" />}
                {copied ? (lang === 'bn' ? 'লিংক কপি হয়েছে' : 'Link Copied') : lang === 'bn' ? 'শেয়ার কার্ড' : 'Share Card'}
              </button>
            </div>

            {displayChannels.length > 0 && (
              <div className="pt-3 border-t border-white/12 space-y-2">
                <span className="block text-[10px] uppercase tracking-[0.16em] text-[#B8AA96]">
                  {lang === 'bn' ? 'স্বপ্ন কুঠির অফিশিয়াল চ্যানেল' : 'OFFICIAL SWAPNO KUTHEIR CHANNELS'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {displayChannels.slice(0, 8).map((ch) => (
                    <a
                      key={ch.id}
                      href={ch.page_url}
                      target={ch.page_url.startsWith('http') ? '_blank' : undefined}
                      rel={ch.page_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0F1A2C] px-2.5 py-1 text-[11px] text-[#F7F5F0] hover:border-[#D6C19A] capitalize"
                    >
                      <span>{ch.platform.replace(/_/g, ' ')}</span>
                      <ExternalLink className="h-3 w-3 text-[#B8AA96]" />
                    </a>
                  ))}
                  <button
                    type="button"
                    onClick={onOpenLiza}
                    className="inline-flex items-center gap-1.5 rounded border border-[#D6C19A]/45 bg-[#D6C19A]/15 px-2.5 py-1 text-[11px] font-medium text-[#D6C19A] cursor-pointer"
                  >
                    Ask LISA AI
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
