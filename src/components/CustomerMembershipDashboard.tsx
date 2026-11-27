import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldCheck,
  SmartphoneNfc,
} from 'lucide-react';
import type {
  DigitalMembershipCard as DigitalMembershipCardType,
  MembershipTier,
  PhysicalSmartCard,
  UserProfile,
} from '../types/commerce';
import type { Lang } from '../data/i18n';
import { downloadMembershipCardPdf, downloadMembershipCardPng } from '../lib/membershipCardExport';
import { navigateTo } from '../lib/router';
import { DigitalMembershipCard } from './DigitalMembershipCard';

interface CustomerMembershipDashboardProps {
  user: UserProfile | null;
  lang: Lang;
  onOpenAuth?: () => void;
  compact?: boolean;
}

export function CustomerMembershipDashboard({
  user,
  lang,
  onOpenAuth,
  compact = false,
}: CustomerMembershipDashboardProps) {
  const [card, setCard] = useState<DigitalMembershipCardType | null>(null);
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [physicalCards, setPhysicalCards] = useState<PhysicalSmartCard[]>([]);
  const [physicalOrderingEnabled, setPhysicalOrderingEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedMemberId, setCopiedMemberId] = useState(false);

  // Physical card request form
  const [cardMaterial, setCardMaterial] = useState<'pvc' | 'metal' | 'nfc_smart'>('nfc_smart');
  const [shippingAddress, setShippingAddress] = useState('');

  const loadMembership = useCallback(async () => {
    if (!user) {
      setCard(null);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/v1/membership/me');
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not load membership record.');
        return;
      }
      setCard(data.membership || null);
      setPhysicalCards(Array.isArray(data.physicalCards) ? data.physicalCards : []);
      setTiers(Array.isArray(data.tiers) ? data.tiers : []);
      setPhysicalOrderingEnabled(Boolean(data.physicalCardOrderingEnabled));
    } catch {
      setErrorMsg('Network error loading digital membership.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMembership();
  }, [loadMembership]);

  const verifyUrl =
    card && typeof window !== 'undefined'
      ? `${window.location.origin}/verify-member?token=${encodeURIComponent(card.verification_token)}`
      : card
      ? `https://swapsnokutheir.com/verify-member?token=${encodeURIComponent(card.verification_token)}`
      : '';

  const handleDownloadPng = async () => {
    if (!card || !verifyUrl) return;
    setBusyAction('png');
    setNotice('');
    try {
      await downloadMembershipCardPng(card, verifyUrl);
      setNotice(lang === 'bn' ? 'ডিজিটাল মেম্বারশিপ কার্ড (PNG) ডাউনলোড সম্পন্ন।' : 'High-resolution PNG card downloaded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export PNG');
    } finally {
      setBusyAction('');
    }
  };

  const handleDownloadPdf = async () => {
    if (!card || !verifyUrl) return;
    setBusyAction('pdf');
    setNotice('');
    try {
      await downloadMembershipCardPdf(card, verifyUrl);
      setNotice(lang === 'bn' ? 'ফ্রন্ট ও ব্যাক পেজসহ PDF কার্ড ডাউনলোড সম্পন্ন।' : 'Multi-page Front & Back PDF card downloaded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export PDF');
    } finally {
      setBusyAction('');
    }
  };

  const handleRotateQr = async () => {
    if (!card) return;
    setBusyAction('rotate');
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch('/api/v1/membership/me/rotate-qr', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not rotate QR verification token.');
        return;
      }
      setCard(data.membership);
      setNotice(
        lang === 'bn'
          ? 'নতুন QR ভেরিফিকেশন টোকেন তৈরি হয়েছে। পুরনো QR বাতিল করা হয়েছে।'
          : 'QR verification token rotated. Previous QR code has been revoked.'
      );
    } catch {
      setErrorMsg('Network error rotating QR token.');
    } finally {
      setBusyAction('');
    }
  };

  const handleRequestPhysicalCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!card) return;
    setBusyAction('phys');
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch('/api/v1/membership/physical-cards/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardMaterial, shippingAddress }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to submit physical card request.');
        return;
      }
      setShippingAddress('');
      setNotice('Physical Smart Card pre-request queued under Future Capability Fulfillment.');
      await loadMembership();
    } catch {
      setErrorMsg('Network error submitting physical card request.');
    } finally {
      setBusyAction('');
    }
  };

  const handleReportLostCard = async (physCardId: string) => {
    setBusyAction(`lost_${physCardId}`);
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/membership/physical-cards/${encodeURIComponent(physCardId)}/report-lost`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to process lost card replacement.');
        return;
      }
      setNotice('Old NFC token deactivated and replacement Smart Card request created.');
      await loadMembership();
    } catch {
      setErrorMsg('Network error reporting lost card.');
    } finally {
      setBusyAction('');
    }
  };

  const handleCopyMemberId = async () => {
    if (!card) return;
    try {
      await navigator.clipboard.writeText(card.member_id);
      setCopiedMemberId(true);
      setTimeout(() => setCopiedMemberId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-[#D8C29A]/35 bg-[#0B1422] p-6 text-[#F7F4ED] space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#D8C29A]">
          <Award className="h-4 w-4" />
          <span>{lang === 'bn' ? 'স্বপ্ন কুঠির ডিজিটাল মেম্বারশিপ' : 'SWAPNO KUTHEIR DIGITAL MEMBERSHIP'}</span>
        </div>
        <h3 className="font-display text-2xl font-semibold text-[#F7F4ED]">
          {lang === 'bn'
            ? 'রেজিস্ট্রেশন করলেই স্বয়ংক্রিয় ডিজিটাল মেম্বারশিপ কার্ড পান'
            : 'Automatic Digital Atelier Membership Upon Registration'}
        </h3>
        <p className="text-xs sm:text-sm text-[#C8B69E] leading-relaxed">
          {lang === 'bn'
            ? 'অ্যাকাউন্ট তৈরি করার সাথে সাথে আপনার নামে একটি ইউনিক মেম্বার আইডি, QR ভেরিফিকেশন টোকেন, এবং PNG/PDF কার্ড তৈরি হয়ে যাবে।'
            : 'Create your customer account to automatically receive a unique Member ID, revocable QR verification pass, and downloadable PNG & PDF card.'}
        </p>
        {onOpenAuth && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-md bg-[#D8C29A] px-4 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] cursor-pointer"
          >
            {lang === 'bn' ? 'সাইন ইন / মেম্বার হোন' : 'Sign In / Join Membership'}
          </button>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label="Digital Membership Dashboard"
      className="rounded-xl border border-[#D8C29A]/30 bg-[#0B1422] p-5 sm:p-6 text-[#F7F4ED] space-y-6 shadow-xl"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8C29A]">
            <Award className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'স্মার্ট মেম্বারশিপ ও আইডেন্টিটি' : 'DIGITAL MEMBERSHIP IDENTITY'}</span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#F7F4ED]">
            {lang === 'bn' ? 'আপনার ডিজিটাল মেম্বারশিপ কার্ড' : 'Your Atelier Membership Card'}
          </h2>
        </div>

        {card && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMemberId()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C29A]/45 bg-[#172A43] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#D8C29A] hover:border-[#D8C29A] cursor-pointer"
            >
              <span>{card.member_id}</span>
              {copiedMemberId ? <Check className="h-3.5 w-3.5 text-[#4CC38A]" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => void loadMembership()}
              aria-label="Refresh membership card"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-[#17191C] text-[#C8B69E] hover:border-[#D8C29A] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-md border border-[#E0736D]/45 bg-[#E0736D]/10 px-3.5 py-2.5 text-xs text-[#E0736D]">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="rounded-md border border-[#32856A]/50 bg-[#32856A]/15 px-3.5 py-2.5 text-xs text-[#4CC38A]">
          {notice}
        </div>
      )}

      {loading && !card ? (
        <div className="h-64 rounded-xl border border-white/10 bg-[#17191C] animate-pulse" />
      ) : card ? (
        <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-12'} gap-6 items-start`}>
          {/* Left: Interactive Card + Export Actions */}
          <div className={`${compact ? '' : 'lg:col-span-6'} space-y-4`}>
            <DigitalMembershipCard card={card} verifyUrl={verifyUrl} compact={compact} />

            {/* PNG / PDF Download & Verification Preview Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busyAction !== ''}
                onClick={() => void handleDownloadPng()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#D8C29A] px-3 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{busyAction === 'png' ? 'Rendering...' : 'Download PNG'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== ''}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D8C29A]/50 bg-[#172A43] px-3 py-2 text-xs font-semibold text-[#F7F4ED] hover:border-[#D8C29A] disabled:opacity-50 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[#D8C29A]" />
                <span>{busyAction === 'pdf' ? 'Building PDF...' : 'Download PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTo(`/verify-member?token=${encodeURIComponent(card.verification_token)}`)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#17191C] px-3 py-2 text-xs font-medium text-[#F7F4ED] hover:border-[#D8C29A] cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#D8C29A]" />
                <span>QR Verify Preview</span>
              </button>
            </div>
          </div>

          {/* Right: Metadata, Benefits, Token Security & Future NFC Card Readiness */}
          <div className={`${compact ? '' : 'lg:col-span-6'} space-y-4`}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-white/10 bg-[#17191C] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9B7950]">Membership Tier</div>
                <div className="mt-1 font-semibold text-[#D8C29A]">{card.tier_name_en}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#17191C] p-3">
                <div className="text-[10px] uppercase tracking-wider text-[#9B7950]">Status</div>
                <div className="mt-1 font-mono-tabular font-semibold uppercase text-[#4CC38A]">
                  {card.status}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#17191C] p-3 col-span-2 sm:col-span-1">
                <div className="text-[10px] uppercase tracking-wider text-[#9B7950]">Issued On</div>
                <div className="mt-1 font-mono-tabular text-[#F7F4ED]">
                  {new Date(card.member_since).toISOString().slice(0, 10)}
                </div>
              </div>
            </div>

            {/* Configured Tier Benefits */}
            <div className="rounded-lg border border-white/10 bg-[#17191C] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#D8C29A]">
                  Active Tier Benefits {card.tier_discount_pct > 0 ? `(${card.tier_discount_pct}% Configured Checkout Privilege)` : ''}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#C8B69E]">
                  Spend: BDT {Number(card.lifetime_spend_bdt || 0).toLocaleString()}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#F7F4ED]/90">
                {card.tier_benefits.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#D8C29A] shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Revocable QR Security Panel */}
            <div className="rounded-lg border border-white/10 bg-[#17191C] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-[#F7F4ED]">
                  QR Verification Security (Token v{card.token_version})
                </div>
                <p className="text-[11px] text-[#C8B69E]">
                  Opaque revocable token with zero PII. Rotate anytime if your card screenshot is shared.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction === 'rotate'}
                onClick={() => void handleRotateQr()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C29A]/45 bg-[#0B1422] px-3 py-1.5 text-xs font-medium text-[#D8C29A] hover:bg-[#D8C29A] hover:text-[#0B1422] transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${busyAction === 'rotate' ? 'animate-spin' : ''}`} />
                <span>Rotate / Revoke QR</span>
              </button>
            </div>

            {/* Physical & NFC Smart Card Future Architecture Panel */}
            <div className="rounded-lg border border-[#D8C29A]/30 bg-[#172A43]/35 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F7F4ED]">
                  <SmartphoneNfc className="h-4 w-4 text-[#D8C29A]" />
                  <span>Physical &amp; NFC Smart Card</span>
                </div>
                <span className="rounded border border-[#D8C29A]/45 bg-[#0B1422] px-2 py-0.5 font-mono-tabular text-[10px] uppercase text-[#D8C29A]">
                  Future Capability · Architecture Ready
                </span>
              </div>

              {physicalOrderingEnabled ? (
                <form onSubmit={handleRequestPhysicalCard} className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={cardMaterial}
                      onChange={(e) => setCardMaterial(e.target.value as 'pvc' | 'metal' | 'nfc_smart')}
                      className="rounded-md border border-white/15 bg-[#0B1422] px-2.5 py-2 text-xs text-[#F7F4ED]"
                    >
                      <option value="nfc_smart">NFC Smart Card (Midnight Navy)</option>
                      <option value="metal">Brushed Metal Atelier Card</option>
                      <option value="pvc">Matte PVC Card</option>
                    </select>
                    <input
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Delivery address for future fulfillment"
                      className="rounded-md border border-white/15 bg-[#0B1422] px-2.5 py-2 text-xs text-[#F7F4ED] placeholder:text-[#9B7950]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'phys'}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#D8C29A] px-3.5 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] disabled:opacity-50 cursor-pointer"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>{busyAction === 'phys' ? 'Submitting Request...' : 'Request Physical Smart Card'}</span>
                  </button>
                </form>
              ) : (
                <p className="text-[11px] text-[#C8B69E] leading-relaxed">
                  Physical PVC, Metal, and NFC Smart Card fulfillment is architected and awaiting batch launch activation by administration. Your Digital QR Membership Card is active immediately.
                </p>
              )}

              {physicalCards.length > 0 && (
                <div className="space-y-2 border-t border-white/10 pt-2.5">
                  {physicalCards.map((pc) => (
                    <div
                      key={pc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#0B1422]/85 px-3 py-2 text-[11px]"
                    >
                      <div>
                        <span className="font-semibold uppercase text-[#D8C29A]">{pc.card_material.replace('_', ' ')}</span>
                        <span className="mx-1.5 text-[#9B7950]">·</span>
                        <span className="font-mono-tabular text-[#F7F4ED]">•••• {pc.card_last4}</span>
                        <span className="mx-1.5 text-[#9B7950]">·</span>
                        <span className="uppercase font-mono-tabular text-[#4CC38A]">{pc.card_status}</span>
                      </div>
                      {pc.card_status !== 'lost_replaced' && pc.card_status !== 'deactivated' && (
                        <button
                          type="button"
                          onClick={() => void handleReportLostCard(pc.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#E0736D]/45 px-2 py-1 text-[10px] font-medium text-[#E0736D] hover:bg-[#E0736D]/15 cursor-pointer"
                        >
                          <AlertTriangle className="h-3 w-3" /> Report Lost &amp; Replace
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {tiers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tiers.map((t) => (
                    <span
                      key={t.id}
                      className={`rounded border px-2 py-0.5 text-[10px] font-mono-tabular ${
                        t.code === card.tier_code
                          ? 'border-[#D8C29A] bg-[#D8C29A]/20 text-[#D8C29A] font-semibold'
                          : 'border-white/10 bg-[#0B1422]/60 text-[#9B7950]'
                      }`}
                    >
                      {t.name_en}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
