import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CreditCard,
  Edit3,
  RefreshCw,
  Search,
  ShieldCheck,
  SmartphoneNfc,
  Users,
  X,
} from 'lucide-react';
import type {
  MembershipTier,
  MembershipVerificationLog,
  PhysicalSmartCard,
} from '../types/commerce';

interface AdminMemberRow {
  id: string;
  user_id: string;
  member_id: string;
  display_name: string;
  email: string;
  phone: string | null;
  role: string;
  tier_id: string;
  tier_code: string;
  tier_name_en: string;
  status: 'active' | 'suspended' | 'revoked' | 'expired';
  member_since: string;
  expires_at: string | null;
  lifetime_spend_bdt: number;
  token_version: number;
}

interface AdminPhysicalCardRow extends PhysicalSmartCard {
  member_id: string;
  display_name: string;
  tier_name_en: string;
}

export function MembershipStudioModule() {
  const [subTab, setSubTab] = useState<'overview' | 'members' | 'tiers' | 'physical'>('overview');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Overview
  const [overview, setOverview] = useState<{
    totalMembers: number;
    physicalCardsCount: number;
    physicalCardOrderingEnabled: boolean;
    byStatus: Array<{ status: string; count: number }>;
    byTier: Array<{ code: string; name_en: string; count: number }>;
  } | null>(null);
  const [logs, setLogs] = useState<MembershipVerificationLog[]>([]);

  // Members directory
  const [members, setMembers] = useState<AdminMemberRow[]>([]);
  const [searchQ, setSearchQ] = useState('');
  const [filterTier, setFilterTier] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [editingMember, setEditingMember] = useState<AdminMemberRow | null>(null);
  const [memberTierCode, setMemberTierCode] = useState('');
  const [memberStatus, setMemberStatus] = useState<'active' | 'suspended' | 'revoked' | 'expired'>('active');
  const [memberExpiresAt, setMemberExpiresAt] = useState('');
  const [memberRevokeReason, setMemberRevokeReason] = useState('');

  // Tiers
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [editingTier, setEditingTier] = useState<MembershipTier | null>(null);
  const [tierBenefitsText, setTierBenefitsText] = useState('');

  // Physical / NFC Smart Cards
  const [physicalCards, setPhysicalCards] = useState<AdminPhysicalCardRow[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      if (filterTier) qs.set('tier', filterTier);
      if (filterStatus) qs.set('status', filterStatus);

      const [ovRes, memRes, tierRes, logRes, physRes] = await Promise.all([
        fetch('/api/v1/admin/membership/overview'),
        fetch(`/api/v1/admin/membership/members?${qs.toString()}`),
        fetch('/api/v1/admin/membership/tiers'),
        fetch('/api/v1/admin/membership/verification-logs'),
        fetch('/api/v1/admin/membership/physical-cards'),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (memRes.ok) setMembers((await memRes.json()).members || []);
      if (tierRes.ok) setTiers((await tierRes.json()).tiers || []);
      if (logRes.ok) setLogs((await logRes.json()).logs || []);
      if (physRes.ok) setPhysicalCards((await physRes.json()).cards || []);
    } catch {
      setErrorMsg('Network error loading membership studio data.');
    } finally {
      setLoading(false);
    }
  }, [searchQ, filterTier, filterStatus]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleTogglePhysicalOrdering = async (enabled: boolean) => {
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch('/api/v1/admin/membership/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ physicalCardOrderingEnabled: enabled }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update setting.');
        return;
      }
      setNotice(`Physical & NFC Smart Card ordering ${enabled ? 'ENABLED' : 'PAUSED'} cleanly.`);
      await loadAll();
    } catch {
      setErrorMsg('Network error saving membership settings.');
    }
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/membership/members/${encodeURIComponent(editingMember.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tierCode: memberTierCode,
          status: memberStatus,
          expiresAt: memberExpiresAt.trim() ? new Date(memberExpiresAt).toISOString() : null,
          revocationReason: memberRevokeReason.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to update member.');
        return;
      }
      setNotice(`Updated membership ${editingMember.member_id}.`);
      setEditingMember(null);
      await loadAll();
    } catch {
      setErrorMsg('Network error updating member.');
    }
  };

  const handleRotateMemberQr = async (id: string, memberId: string) => {
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/membership/members/${encodeURIComponent(id)}/rotate-qr`, {
        method: 'POST',
      });
      if (res.ok) {
        setNotice(`Rotated QR verification token for ${memberId}; previous token revoked.`);
        await loadAll();
      }
    } catch {
      setErrorMsg('Could not rotate member QR token.');
    }
  };

  const handleSaveTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTier) return;
    setErrorMsg('');
    setNotice('');
    try {
      const benefits = tierBenefitsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/v1/admin/membership/tiers/${encodeURIComponent(editingTier.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nameEn: editingTier.name_en,
          nameBn: editingTier.name_bn,
          discountPct: editingTier.discount_pct,
          eligibilityRuleType: editingTier.eligibility_rule_type,
          minLifetimeSpendBdt: editingTier.min_lifetime_spend_bdt,
          upgradeMode: editingTier.upgrade_mode,
          validityDays: editingTier.validity_days,
          physicalCardEligible: editingTier.physical_card_eligible === 1,
          cardBgHex: editingTier.card_bg_hex,
          cardAccentHex: editingTier.card_accent_hex,
          cardSecondaryHex: editingTier.card_secondary_hex,
          active: editingTier.active === 1,
          benefits,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update membership tier.');
        return;
      }
      setNotice(`Saved configuration for tier ${editingTier.name_en}.`);
      setEditingTier(null);
      await loadAll();
    } catch {
      setErrorMsg('Network error updating tier.');
    }
  };

  const handleUpdatePhysicalCard = async (
    cardId: string,
    cardStatus: PhysicalSmartCard['card_status'],
    courierTracking: string
  ) => {
    setErrorMsg('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/admin/membership/physical-cards/${encodeURIComponent(cardId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardStatus, courierTracking: courierTracking || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to update physical smart card.');
        return;
      }
      setNotice(`Physical card ${cardId} updated to ${cardStatus}.`);
      await loadAll();
    } catch {
      setErrorMsg('Network error updating physical card.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#17243A] flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#B88940]" />
            <span>P. Membership &amp; Smart Card Studio</span>
          </h3>
          <p className="text-xs text-[#66615A]">
            Manage Digital Membership IDs, configurable 5-tier business rules, QR security logs, and Future NFC Smart Card batch controls.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#17243A] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#E8E3DA] pb-2 text-xs">
        {[
          { id: 'overview' as const, label: 'Overview & QR Audit', icon: ShieldCheck },
          { id: 'members' as const, label: `Members (${members.length})`, icon: Users },
          { id: 'tiers' as const, label: `Tiers & Rules (${tiers.length})`, icon: Award },
          { id: 'physical' as const, label: `NFC Smart Cards (${physicalCards.length})`, icon: SmartphoneNfc },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#17243A] text-[#F7F5F0]'
                  : 'border border-[#E8E3DA] bg-[#FFFFFF] text-[#17243A]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-md border border-[#32856A]/40 bg-[#32856A]/10 px-3 py-2 text-xs text-[#32856A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md border border-[#C75B55]/50 bg-[#C75B55]/10 px-3 py-2 text-xs text-[#C75B55]">
          {errorMsg}
        </div>
      )}

      {/* SUBTAB: OVERVIEW & VERIFICATION LOGS */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
            <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
              <span className="font-sans text-[11px] text-[#66615A]">Issued Digital Cards</span>
              <div className="mt-1 text-xl font-semibold text-[#17243A]">{overview?.totalMembers ?? 0}</div>
            </div>
            <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
              <span className="font-sans text-[11px] text-[#66615A]">Future NFC Requests</span>
              <div className="mt-1 text-xl font-semibold text-[#17243A]">{overview?.physicalCardsCount ?? 0}</div>
            </div>
            <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3 col-span-2 flex items-center justify-between gap-3">
              <div className="font-sans">
                <div className="font-semibold text-[#17243A]">Physical / NFC Card Ordering Flag</div>
                <div className="text-[11px] text-[#66615A]">Future Capability Gate for Member Requests</div>
              </div>
              <label className="inline-flex items-center gap-2 font-sans font-semibold text-[#17243A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(overview?.physicalCardOrderingEnabled)}
                  onChange={(e) => void handleTogglePhysicalOrdering(e.target.checked)}
                  className="h-4 w-4 accent-[#17243A]"
                />
                <span>{overview?.physicalCardOrderingEnabled ? 'Active' : 'Paused'}</span>
              </label>
            </div>
          </div>

          {overview?.byTier && (
            <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 text-xs space-y-2">
              <div className="font-semibold text-[#17243A]">Distribution Across Configurable Tiers</div>
              <div className="flex flex-wrap gap-2">
                {overview.byTier.map((row) => (
                  <span key={row.code} className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1 font-mono-tabular">
                    {row.name_en}: <strong>{row.count}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-4 space-y-2 text-xs">
            <div className="font-semibold text-[#17243A]">Recent QR Verification Audit Logs ({logs.length})</div>
            <div className="max-h-60 overflow-y-auto divide-y divide-[#E8E3DA] font-mono-tabular text-[11px]">
              {logs.length === 0 ? (
                <p className="font-sans text-[#66615A] py-2">No QR scans logged yet.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-[#17243A]">{l.member_id || 'Unknown Token'}</span>
                    <span className={l.outcome === 'verified' ? 'text-[#32856A] font-semibold uppercase' : 'text-[#C75B55] font-semibold uppercase'}>
                      {l.outcome}
                    </span>
                    <span className="text-[#66615A]">{l.verifier_ip || '-'}</span>
                    <span className="text-[#B88940]">{l.verified_at.slice(0, 19).replace('T', ' ')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB: MEMBERS DIRECTORY */}
      {subTab === 'members' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#66615A]" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search SKM Member ID, name, or email..."
                className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] pl-8 pr-3 py-1.5"
              />
            </div>
            <select
              value={filterTier}
              onChange={(e) => setFilterTier(e.target.value)}
              className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-1.5"
            >
              <option value="">All Tiers</option>
              {tiers.map((t) => (
                <option key={t.id} value={t.code}>{t.name_en}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2.5 py-1.5"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="revoked">Revoked</option>
              <option value="expired">Expired</option>
            </select>
          </div>

          {editingMember && (
            <form onSubmit={handleSaveMemberEdit} className="rounded-md border border-[#17243A]/35 bg-[#FFFFFF] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#17243A]">
                  Edit Member · {editingMember.member_id} ({editingMember.display_name})
                </span>
                <button type="button" onClick={() => setEditingMember(null)} className="cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="font-medium">Assigned Tier</span>
                  <select
                    value={memberTierCode}
                    onChange={(e) => setMemberTierCode(e.target.value)}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                  >
                    {tiers.map((t) => (
                      <option key={t.id} value={t.code}>{t.name_en}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Card Status</span>
                  <select
                    value={memberStatus}
                    onChange={(e) => setMemberStatus(e.target.value as AdminMemberRow['status'])}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="revoked">Revoked</option>
                    <option value="expired">Expired</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Expires At (optional)</span>
                  <input
                    type="date"
                    value={memberExpiresAt}
                    onChange={(e) => setMemberExpiresAt(e.target.value)}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
              </div>
              <input
                value={memberRevokeReason}
                onChange={(e) => setMemberRevokeReason(e.target.value)}
                placeholder="Revocation / Suspension note (optional)"
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
              />
              <div className="flex justify-end gap-2">
                <button type="submit" className="rounded bg-[#17243A] px-3.5 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer">
                  Save Member Changes
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {members.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular font-semibold text-[#17243A]">{m.member_id}</span>
                    <span className="font-semibold text-[#17243A]">{m.display_name}</span>
                    <span className="rounded border border-[#D6C19A] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#17243A]">
                      {m.tier_name_en}
                    </span>
                    <span
                      className={`font-mono-tabular text-[10px] uppercase font-semibold ${
                        m.status === 'active' ? 'text-[#32856A]' : 'text-[#C75B55]'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#66615A] font-mono-tabular mt-0.5">
                    {m.email} · Spend: BDT {Number(m.lifetime_spend_bdt || 0).toLocaleString()} · QR v{m.token_version}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(m);
                      setMemberTierCode(m.tier_code);
                      setMemberStatus(m.status);
                      setMemberExpiresAt(m.expires_at ? m.expires_at.slice(0, 10) : '');
                      setMemberRevokeReason('');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2.5 py-1 text-[11px] font-medium text-[#17243A] cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Manage
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRotateMemberQr(m.id, m.member_id)}
                    className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2.5 py-1 text-[11px] font-medium text-[#B88940] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" /> Rotate QR
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB: CONFIGURABLE TIERS */}
      {subTab === 'tiers' && (
        <div className="space-y-3 text-xs">
          {editingTier && (
            <form onSubmit={handleSaveTier} className="rounded-md border border-[#17243A]/35 bg-[#FFFFFF] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E8E3DA] pb-2">
                <span className="font-semibold text-[#17243A]">Configure Tier: {editingTier.name_en} ({editingTier.code})</span>
                <button type="button" onClick={() => setEditingTier(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="space-y-1">
                  <span className="font-medium">Name (EN)</span>
                  <input
                    value={editingTier.name_en}
                    onChange={(e) => setEditingTier({ ...editingTier, name_en: e.target.value })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Discount % (Explicit Checkout Rule)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={editingTier.discount_pct}
                    onChange={(e) => setEditingTier({ ...editingTier, discount_pct: Number(e.target.value || 0) })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Upgrade Mode</span>
                  <select
                    value={editingTier.upgrade_mode}
                    onChange={(e) => setEditingTier({ ...editingTier, upgrade_mode: e.target.value as MembershipTier['upgrade_mode'] })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                  >
                    <option value="manual_only">Manual Admin Assignment Only</option>
                    <option value="configured_threshold">Configured Spend Threshold</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Eligibility Rule</span>
                  <select
                    value={editingTier.eligibility_rule_type}
                    onChange={(e) =>
                      setEditingTier({
                        ...editingTier,
                        eligibility_rule_type: e.target.value as MembershipTier['eligibility_rule_type'],
                      })
                    }
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5"
                  >
                    <option value="default_on_register">Default on Registration</option>
                    <option value="manual_only">Manual Only</option>
                    <option value="min_spend_bdt">Minimum Spend (BDT)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Min Lifetime Spend (BDT)</span>
                  <input
                    type="number"
                    min={0}
                    value={editingTier.min_lifetime_spend_bdt}
                    onChange={(e) => setEditingTier({ ...editingTier, min_lifetime_spend_bdt: Number(e.target.value || 0) })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Validity Days (blank = no expiry)</span>
                  <input
                    type="number"
                    min={1}
                    value={editingTier.validity_days ?? ''}
                    onChange={(e) =>
                      setEditingTier({
                        ...editingTier,
                        validity_days: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Card Background Hex</span>
                  <input
                    value={editingTier.card_bg_hex}
                    onChange={(e) => setEditingTier({ ...editingTier, card_bg_hex: e.target.value })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Card Accent Gold Hex</span>
                  <input
                    value={editingTier.card_accent_hex}
                    onChange={(e) => setEditingTier({ ...editingTier, card_accent_hex: e.target.value })}
                    className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1.5 font-mono-tabular"
                  />
                </label>
                <label className="flex items-center gap-2 pt-5 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingTier.physical_card_eligible === 1}
                    onChange={(e) => setEditingTier({ ...editingTier, physical_card_eligible: e.target.checked ? 1 : 0 })}
                    className="h-4 w-4 accent-[#17243A]"
                  />
                  <span>Eligible for Physical/NFC Card</span>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium">Benefits (one line per benefit)</span>
                <textarea
                  rows={3}
                  value={tierBenefitsText}
                  onChange={(e) => setTierBenefitsText(e.target.value)}
                  className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] p-2"
                />
              </label>
              <div className="flex justify-end">
                <button type="submit" className="rounded bg-[#17243A] px-4 py-1.5 font-semibold text-[#F7F5F0] cursor-pointer">
                  Save Tier Rules
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tiers.map((t) => (
              <div key={t.id} className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-4 w-4 rounded border border-black/15"
                      style={{ backgroundColor: t.card_bg_hex }}
                    />
                    <span className="font-semibold text-[#17243A]">{t.name_en}</span>
                    <span className="font-mono-tabular text-[10px] text-[#B88940]">{t.code}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTier(t);
                      setTierBenefitsText((t.benefits || []).join('\n'));
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2 py-1 text-[11px] font-medium text-[#17243A] cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Configure
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 font-mono-tabular text-[11px] text-[#66615A]">
                  <span>Discount: {t.discount_pct}%</span>
                  <span>· Mode: {t.upgrade_mode}</span>
                  <span>· Rule: {t.eligibility_rule_type}</span>
                  {t.min_lifetime_spend_bdt > 0 && <span>· Min BDT {t.min_lifetime_spend_bdt.toLocaleString()}</span>}
                </div>
                <ul className="text-[11px] text-[#66615A] list-disc pl-4 space-y-0.5">
                  {(t.benefits || []).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB: PHYSICAL & NFC SMART CARDS */}
      {subTab === 'physical' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-md border border-[#D6C19A] bg-[#FFFFFF] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-[#17243A]">
                Physical &amp; NFC Smart Card Provisioning Registry (Future Capability · Architecture Ready)
              </div>
              <p className="text-[11px] text-[#66615A]">
                Supports PVC, Brushed Metal, and NTAG/DESFire NFC Smart Cards carrying opaque verification tokens linked to the member account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleTogglePhysicalOrdering(!overview?.physicalCardOrderingEnabled)}
              className="rounded bg-[#17243A] px-3 py-1.5 text-[11px] font-semibold text-[#F7F5F0] cursor-pointer"
            >
              {overview?.physicalCardOrderingEnabled ? 'Pause Member Requests' : 'Enable Pre-Requests'}
            </button>
          </div>

          {physicalCards.length === 0 ? (
            <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-6 text-center text-[#66615A]">
              No physical or NFC smart card requests queued yet.
            </div>
          ) : (
            <div className="space-y-2">
              {physicalCards.map((pc) => (
                <div key={pc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
                  <div>
                    <div className="font-semibold text-[#17243A]">
                      {pc.member_id} · {pc.display_name} ({pc.tier_name_en})
                    </div>
                    <div className="font-mono-tabular text-[11px] text-[#66615A]">
                      {pc.card_material.toUpperCase()} · •••• {pc.card_last4} · Status:{' '}
                      <strong className="text-[#17243A] uppercase">{pc.card_status}</strong>
                    </div>
                    {pc.shipping_address && <div className="text-[11px] text-[#66615A]">Ship: {pc.shipping_address}</div>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={pc.card_status}
                      onChange={(e) =>
                        void handleUpdatePhysicalCard(
                          pc.id,
                          e.target.value as PhysicalSmartCard['card_status'],
                          pc.courier_tracking || ''
                        )
                      }
                      className="rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2 py-1 text-[11px]"
                    >
                      <option value="requested">Requested</option>
                      <option value="in_production">In Production</option>
                      <option value="dispatched">Dispatched</option>
                      <option value="active">Active</option>
                      <option value="deactivated">Deactivated</option>
                      <option value="lost_replaced">Lost / Replaced</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
