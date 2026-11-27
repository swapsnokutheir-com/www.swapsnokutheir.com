import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Eye,
  Film,
  Image as ImageIcon,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CinematicCampaign } from '../types/commerce';
import { HERO_FABRIC_VIDEO_SRC, resolveProductMedia } from '../data/media';

interface CampaignStudioModuleProps {
  onRefreshParent?: () => void;
}

interface CampaignDraft {
  id?: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  eyebrowEn: string;
  eyebrowBn: string;
  desktopVideoUrl: string;
  mobileVideoUrl: string;
  desktopPosterUrl: string;
  mobilePosterUrl: string;
  thumbnailUrl: string;
  ctaPrimaryLabelEn: string;
  ctaPrimaryLabelBn: string;
  ctaPrimaryUrl: string;
  ctaSecondaryLabelEn: string;
  ctaSecondaryLabelBn: string;
  ctaSecondaryUrl: string;
  ctaLizaLabelEn: string;
  ctaLizaLabelBn: string;
  linkedTargetType: 'all' | 'collection' | 'category' | 'product';
  linkedTargetSlug: string;
  startsAt: string;
  endsAt: string;
  sortOrder: number;
  enabled: boolean;
}

const EMPTY_DRAFT: CampaignDraft = {
  titleEn: '',
  titleBn: '',
  subtitleEn: '',
  subtitleBn: '',
  eyebrowEn: 'ATELIER CAMPAIGN FILM',
  eyebrowBn: 'ক্যাম্পেইন ফিল্ম',
  desktopVideoUrl: HERO_FABRIC_VIDEO_SRC,
  mobileVideoUrl: HERO_FABRIC_VIDEO_SRC,
  desktopPosterUrl: 'media:cinematic_hero_desktop',
  mobilePosterUrl: 'media:cinematic_hero_mobile',
  thumbnailUrl: 'media:cinematic_hero_desktop',
  ctaPrimaryLabelEn: 'Explore Collection',
  ctaPrimaryLabelBn: 'কালেকশন দেখুন',
  ctaPrimaryUrl: '/shop',
  ctaSecondaryLabelEn: 'Discover Our Story',
  ctaSecondaryLabelBn: 'আমাদের গল্প জানুন',
  ctaSecondaryUrl: '#brand-story',
  ctaLizaLabelEn: 'Ask LIZA',
  ctaLizaLabelBn: 'LIZA-কে জিজ্ঞাসা করুন',
  linkedTargetType: 'all',
  linkedTargetSlug: '',
  startsAt: '',
  endsAt: '',
  sortOrder: 1,
  enabled: true,
};

function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CampaignStudioModule({ onRefreshParent }: CampaignStudioModuleProps) {
  const [campaigns, setCampaigns] = useState<CinematicCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingRole, setUploadingRole] = useState<string>('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<CampaignDraft>(EMPTY_DRAFT);
  const [previewCampaign, setPreviewCampaign] = useState<CinematicCampaign | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/v1/admin/campaigns');
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to load campaign videos.');
        return;
      }
      setCampaigns(Array.isArray(data.campaigns) ? data.campaigns : []);
    } catch {
      setErrorMsg('Network error loading campaigns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const handleUploadMedia = async (
    mediaRole: 'desktop_video' | 'mobile_video' | 'desktop_poster' | 'mobile_poster' | 'thumbnail',
    file: File | null
  ) => {
    if (!file) return;
    setUploadingRole(mediaRole);
    setErrorMsg('');
    setNotice('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/v1/admin/campaigns/upload-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaRole, dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Media upload failed.');
        return;
      }

      setDraft((prev) => {
        if (mediaRole === 'desktop_video') return { ...prev, desktopVideoUrl: data.publicUrl };
        if (mediaRole === 'mobile_video') return { ...prev, mobileVideoUrl: data.publicUrl };
        if (mediaRole === 'desktop_poster') return { ...prev, desktopPosterUrl: data.publicUrl };
        if (mediaRole === 'mobile_poster') return { ...prev, mobilePosterUrl: data.publicUrl };
        return { ...prev, thumbnailUrl: data.publicUrl };
      });
      setNotice(`Uploaded ${mediaRole.replace('_', ' ')} (${Math.round(Number(data.sizeBytes || 0) / 1024)} KB) cleanly.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload media file.');
    } finally {
      setUploadingRole('');
    }
  };

  const openCreateForm = () => {
    setDraft({ ...EMPTY_DRAFT, sortOrder: campaigns.length + 1 });
    setFormOpen(true);
    setNotice('');
    setErrorMsg('');
  };

  const openEditForm = (c: CinematicCampaign) => {
    setDraft({
      id: c.id,
      titleEn: c.title_en,
      titleBn: c.title_bn,
      subtitleEn: c.subtitle_en,
      subtitleBn: c.subtitle_bn,
      eyebrowEn: c.eyebrow_en,
      eyebrowBn: c.eyebrow_bn,
      desktopVideoUrl: c.desktop_video_url || '',
      mobileVideoUrl: c.mobile_video_url || '',
      desktopPosterUrl: c.desktop_poster_url,
      mobilePosterUrl: c.mobile_poster_url,
      thumbnailUrl: c.thumbnail_url || '',
      ctaPrimaryLabelEn: c.cta_primary_label_en,
      ctaPrimaryLabelBn: c.cta_primary_label_bn,
      ctaPrimaryUrl: c.cta_primary_url,
      ctaSecondaryLabelEn: c.cta_secondary_label_en,
      ctaSecondaryLabelBn: c.cta_secondary_label_bn,
      ctaSecondaryUrl: c.cta_secondary_url,
      ctaLizaLabelEn: c.cta_liza_label_en,
      ctaLizaLabelBn: c.cta_liza_label_bn,
      linkedTargetType: c.linked_target_type,
      linkedTargetSlug: c.linked_target_slug || '',
      startsAt: toLocalInputValue(c.starts_at),
      endsAt: toLocalInputValue(c.ends_at),
      sortOrder: c.sort_order,
      enabled: c.enabled === 1,
    });
    setFormOpen(true);
    setNotice('');
    setErrorMsg('');
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        ...draft,
        desktopVideoUrl: draft.desktopVideoUrl.trim() || null,
        mobileVideoUrl: draft.mobileVideoUrl.trim() || null,
        thumbnailUrl: draft.thumbnailUrl.trim() || draft.desktopPosterUrl.trim(),
        linkedTargetSlug: draft.linkedTargetSlug.trim() || null,
        startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null,
        endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
      };
      const isEdit = Boolean(draft.id);
      const res = await fetch(
        isEdit ? `/api/v1/admin/campaigns/${encodeURIComponent(draft.id!)}` : '/api/v1/admin/campaigns',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not save campaign.');
        return;
      }
      setNotice(isEdit ? 'Campaign updated successfully.' : 'New cinematic campaign published.');
      setFormOpen(false);
      await loadCampaigns();
      onRefreshParent?.();
    } catch {
      setErrorMsg('Network error saving campaign.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (c: CinematicCampaign) => {
    try {
      const res = await fetch(`/api/v1/admin/campaigns/${encodeURIComponent(c.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: c.enabled !== 1 }),
      });
      if (res.ok) {
        await loadCampaigns();
        onRefreshParent?.();
      }
    } catch {
      // ignore
    }
  };

  const handleReorder = async (idx: number, direction: -1 | 1) => {
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= campaigns.length) return;
    const reordered = [...campaigns];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(swapIdx, 0, moved);
    setCampaigns(reordered);
    try {
      await fetch('/api/v1/admin/campaigns/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: reordered.map((c) => c.id) }),
      });
      await loadCampaigns();
      onRefreshParent?.();
    } catch {
      await loadCampaigns();
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/admin/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        setNotice('Campaign removed.');
        await loadCampaigns();
        onRefreshParent?.();
      }
    } catch {
      setErrorMsg('Failed to remove campaign.');
    }
  };

  const totals = campaigns.reduce(
    (acc, c) => ({
      impressions: acc.impressions + Number(c.impressions_count || 0),
      clicks: acc.clicks + Number(c.clicks_count || 0),
      conversions: acc.conversions + Number(c.conversions_count || 0),
      revenue: acc.revenue + Number(c.attributed_revenue_bdt || 0),
    }),
    { impressions: 0, clicks: 0, conversions: 0, revenue: 0 }
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#17243A] flex items-center gap-2">
            <Film className="h-4 w-4 text-[#B88940]" />
            <span>O. Cinematic Campaign Video Studio</span>
          </h3>
          <p className="text-xs text-[#66615A]">
            Upload desktop 16:9 &amp; mobile 9:16 videos, poster fallbacks, schedule windows, product attribution, and live metrics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCampaigns()}
            className="inline-flex items-center gap-1 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#17243A] hover:border-[#17243A] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#17243A] px-3.5 py-1.5 text-xs font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-[#D6C19A]" />
            New Campaign Film
          </button>
        </div>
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

      {/* Attribution Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
        <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
          <span className="font-sans text-[11px] text-[#66615A]">Total Impressions</span>
          <div className="mt-1 text-lg font-semibold text-[#17243A]">{totals.impressions.toLocaleString()}</div>
        </div>
        <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
          <span className="font-sans text-[11px] text-[#66615A]">Campaign Clicks</span>
          <div className="mt-1 text-lg font-semibold text-[#17243A]">{totals.clicks.toLocaleString()}</div>
        </div>
        <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
          <span className="font-sans text-[11px] text-[#66615A]">Attributed Orders</span>
          <div className="mt-1 text-lg font-semibold text-[#32856A]">{totals.conversions.toLocaleString()}</div>
        </div>
        <div className="rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3">
          <span className="font-sans text-[11px] text-[#66615A]">Attributed Revenue</span>
          <div className="mt-1 text-lg font-semibold text-[#B88940]">BDT {totals.revenue.toLocaleString()}</div>
        </div>
      </div>

      {/* Create / Edit Campaign Form */}
      {formOpen && (
        <form onSubmit={handleSaveCampaign} className="rounded-lg border border-[#17243A]/30 bg-[#FFFFFF] p-4 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-[#E8E3DA] pb-2.5">
            <h4 className="font-semibold text-[#17243A]">
              {draft.id ? `Edit Campaign (${draft.id})` : 'Create Cinematic Campaign'}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-[#66615A] hover:text-[#17243A] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Headline (English)</span>
              <input
                required
                value={draft.titleEn}
                onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
                placeholder="CRAFTED IN BANGLADESH. DESIGNED FOR THE WORLD."
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Headline (Bengali)</span>
              <input
                required
                value={draft.titleBn}
                onChange={(e) => setDraft({ ...draft, titleBn: e.target.value })}
                placeholder="বাংলাদেশে তৈরি। বিশ্বের জন্য ডিজাইনকৃত।"
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Subtitle (English)</span>
              <textarea
                rows={2}
                value={draft.subtitleEn}
                onChange={(e) => setDraft({ ...draft, subtitleEn: e.target.value })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] p-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Subtitle (Bengali)</span>
              <textarea
                rows={2}
                value={draft.subtitleBn}
                onChange={(e) => setDraft({ ...draft, subtitleBn: e.target.value })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] p-2"
              />
            </label>
          </div>

          {/* Media Uploads (Server-validated into /uploads/campaigns) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-3">
            {[
              { role: 'desktop_video' as const, label: 'Desktop Video (16:9 MP4/WebM)', accept: 'video/mp4,video/webm', field: 'desktopVideoUrl' as const },
              { role: 'mobile_video' as const, label: 'Mobile Portrait Video (9:16 MP4/WebM)', accept: 'video/mp4,video/webm', field: 'mobileVideoUrl' as const },
              { role: 'desktop_poster' as const, label: 'Desktop Poster Fallback (JPG/PNG/WebP)', accept: 'image/jpeg,image/png,image/webp', field: 'desktopPosterUrl' as const },
              { role: 'mobile_poster' as const, label: 'Mobile Poster Fallback (JPG/PNG/WebP)', accept: 'image/jpeg,image/png,image/webp', field: 'mobilePosterUrl' as const },
            ].map((m) => (
              <div key={m.role} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#17243A]">{m.label}</span>
                  <label className="inline-flex items-center gap-1 rounded border border-[#17243A]/30 bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#17243A] hover:border-[#17243A] cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>{uploadingRole === m.role ? 'Uploading...' : 'Upload File'}</span>
                    <input
                      type="file"
                      accept={m.accept}
                      className="hidden"
                      onChange={(e) => void handleUploadMedia(m.role, e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <input
                  value={draft[m.field]}
                  onChange={(e) => setDraft({ ...draft, [m.field]: e.target.value })}
                  className="w-full rounded border border-[#E8E3DA] bg-[#FFFFFF] px-2 py-1 font-mono-tabular text-[11px]"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Target Link Type</span>
              <select
                value={draft.linkedTargetType}
                onChange={(e) => setDraft({ ...draft, linkedTargetType: e.target.value as CampaignDraft['linkedTargetType'] })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5"
              >
                <option value="all">Full Collection (/shop)</option>
                <option value="collection">Collection</option>
                <option value="category">Category Slug</option>
                <option value="product">Product Slug</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Target Slug (optional)</span>
              <input
                value={draft.linkedTargetSlug}
                onChange={(e) => setDraft({ ...draft, linkedTargetSlug: e.target.value })}
                placeholder="e.g. panjabi or silk-panjabi"
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Primary CTA URL</span>
              <input
                value={draft.ctaPrimaryUrl}
                onChange={(e) => setDraft({ ...draft, ctaPrimaryUrl: e.target.value })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Schedule Starts At</span>
              <input
                type="datetime-local"
                value={draft.startsAt}
                onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[#17243A]">Schedule Ends At</span>
              <input
                type="datetime-local"
                value={draft.endsAt}
                onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })}
                className="w-full rounded border border-[#E8E3DA] bg-[#F7F5F0] px-2.5 py-1.5 font-mono-tabular"
              />
            </label>
            <label className="flex items-center gap-2 pt-5 font-semibold text-[#17243A] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                className="h-4 w-4 accent-[#17243A]"
              />
              <span>Enabled on Live Homepage</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E8E3DA]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded border border-[#E8E3DA] px-3 py-1.5 text-[#66615A] hover:text-[#17243A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-[#17243A] px-4 py-1.5 font-semibold text-[#F7F5F0] hover:bg-[#0F1A2C] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : draft.id ? 'Save Campaign Updates' : 'Publish Campaign'}
            </button>
          </div>
        </form>
      )}

      {/* Campaign List */}
      <div className="space-y-2.5">
        {campaigns.map((c, idx) => (
          <div
            key={c.id}
            className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-md border border-[#E8E3DA] bg-[#FFFFFF] p-3.5 text-xs"
          >
            <div className="flex items-start gap-3 min-w-0">
              <img
                src={resolveProductMedia(c.thumbnail_url || c.desktop_poster_url)}
                alt={c.title_en}
                className="h-16 w-24 rounded object-cover border border-[#E8E3DA] shrink-0 bg-[#0B1422]"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-[10px] rounded border border-[#E8E3DA] bg-[#F7F5F0] px-1.5 py-0.5 text-[#17243A]">
                    #{c.sort_order}
                  </span>
                  <span className="font-semibold text-[#17243A] truncate">{c.title_en}</span>
                  <span
                    className={`rounded px-2 py-0.5 font-mono-tabular text-[10px] uppercase font-semibold ${
                      c.enabled === 1 ? 'bg-[#32856A]/15 text-[#32856A]' : 'bg-[#E8E3DA] text-[#66615A]'
                    }`}
                  >
                    {c.enabled === 1 ? 'Live' : 'Disabled'}
                  </span>
                </div>
                <div className="text-[11px] text-[#66615A] truncate">{c.title_bn}</div>
                <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[10px] text-[#66615A]">
                  <span>Views: {c.impressions_count}</span>
                  <span>Clicks: {c.clicks_count}</span>
                  <span>Orders: {c.conversions_count}</span>
                  <span className="text-[#B88940]">Rev: BDT {Number(c.attributed_revenue_bdt || 0).toLocaleString()}</span>
                  {(c.starts_at || c.ends_at) && (
                    <span>
                      Window: {c.starts_at ? c.starts_at.slice(0, 10) : 'Always'} &rarr; {c.ends_at ? c.ends_at.slice(0, 10) : 'Ongoing'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleReorder(idx, -1)}
                disabled={idx === 0}
                title="Move Up"
                className="rounded border border-[#E8E3DA] p-1.5 text-[#17243A] disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleReorder(idx, 1)}
                disabled={idx === campaigns.length - 1}
                title="Move Down"
                className="rounded border border-[#E8E3DA] p-1.5 text-[#17243A] disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewCampaign(c);
                  setPreviewViewport('desktop');
                }}
                className="inline-flex items-center gap-1 rounded border border-[#E8E3DA] px-2.5 py-1 text-[11px] font-medium text-[#17243A] hover:border-[#17243A] cursor-pointer"
              >
                <Eye className="h-3 w-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => void handleToggleEnabled(c)}
                className="rounded border border-[#E8E3DA] px-2.5 py-1 text-[11px] font-medium text-[#17243A] hover:border-[#17243A] cursor-pointer"
              >
                {c.enabled === 1 ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                onClick={() => openEditForm(c)}
                className="inline-flex items-center gap-1 rounded border border-[#17243A]/30 px-2.5 py-1 text-[11px] font-medium text-[#17243A] cursor-pointer"
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(c.id)}
                className="inline-flex items-center gap-1 rounded border border-[#C75B55]/40 px-2 py-1 text-[11px] text-[#C75B55] hover:bg-[#C75B55]/10 cursor-pointer"
                aria-label="Delete campaign"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Live Desktop / Mobile Preview Modal */}
      {previewCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-3xl rounded-xl border border-[#D8C29A]/40 bg-[#0B1422] p-5 text-[#F7F4ED] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D8C29A]">
                <ImageIcon className="h-4 w-4" />
                <span>Campaign Preview · {previewCampaign.title_en}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('desktop')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                    previewViewport === 'desktop' ? 'bg-[#D8C29A] text-[#0B1422] font-semibold' : 'border border-white/20 text-[#F7F4ED]'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" /> Desktop 16:9
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('mobile')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] cursor-pointer ${
                    previewViewport === 'mobile' ? 'bg-[#D8C29A] text-[#0B1422] font-semibold' : 'border border-white/20 text-[#F7F4ED]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" /> Mobile 9:16
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCampaign(null)}
                  className="rounded border border-white/20 p-1 text-[#C8B69E] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex justify-center bg-[#17191C] rounded-lg p-3">
              <div
                className={`relative overflow-hidden rounded-lg border border-[#D8C29A]/30 bg-[#0B1422] ${
                  previewViewport === 'desktop' ? 'w-full aspect-video' : 'w-64 aspect-[9/16]'
                }`}
              >
                <video
                  key={`${previewCampaign.id}-${previewViewport}`}
                  src={
                    (previewViewport === 'mobile'
                      ? previewCampaign.mobile_video_url || previewCampaign.desktop_video_url
                      : previewCampaign.desktop_video_url || previewCampaign.mobile_video_url) || HERO_FABRIC_VIDEO_SRC
                  }
                  poster={resolveProductMedia(
                    previewViewport === 'mobile' ? previewCampaign.mobile_poster_url : previewCampaign.desktop_poster_url
                  )}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
