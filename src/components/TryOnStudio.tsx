import { useEffect, useState } from 'react';
import { Upload, Sparkles, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { Product, TryOnPreview } from '../types/commerce';
import { COPY, type Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';

interface TryOnStudioProps {
  lang: Lang;
  products: Product[];
  initialProduct?: Product | null;
}

function getTryOnSessionKey(): string {
  const existing = localStorage.getItem('sk_tryon_session');
  if (existing) return existing;
  const created = `try_sess_${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem('sk_tryon_session', created);
  return created;
}

async function normalizePortraitFile(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxEdge = 1280;
        let { width, height } = img;
        if (width > maxEdge || height > maxEdge) {
          const ratio = Math.min(maxEdge / width, maxEdge / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Browser canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const targetMime: 'image/jpeg' | 'image/png' | 'image/webp' =
          file.type === 'image/png' && file.size < 1_800_000
            ? 'image/png'
            : file.type === 'image/webp' && file.size < 1_800_000
            ? 'image/webp'
            : 'image/jpeg';
        const dataUrl = canvas.toDataURL(targetMime, 0.9);
        const commaIdx = dataUrl.indexOf(',');
        URL.revokeObjectURL(objectUrl);
        resolve({
          dataUrl,
          base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '',
          mimeType: allowed.includes(targetMime) ? targetMime : 'image/jpeg',
        });
      } catch (e) {
        URL.revokeObjectURL(objectUrl);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode this image file. Please choose a clear JPEG, PNG, or WebP portrait.'));
    };
    img.src = objectUrl;
  });
}

export function TryOnStudio({ lang, products, initialProduct }: TryOnStudioProps) {
  const t = COPY[lang].tryOn;
  const [selectedId, setSelectedId] = useState<string>(initialProduct?.id || products[0]?.id || '');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [viewAngle, setViewAngle] = useState<'front' | 'side'>('front');
  const [consentGranted, setConsentGranted] = useState(false);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [paidKeyRequired, setPaidKeyRequired] = useState(false);
  const [savedPreviews, setSavedPreviews] = useState<TryOnPreview[]>([]);
  const [latestGenerated, setLatestGenerated] = useState<{
    id: string;
    imageDataUrl: string;
    garmentName: string;
    colorVariant: string;
    viewAngle: string;
    modelNotes?: string;
    disclaimer: string;
  } | null>(null);
  const [fitAssessment, setFitAssessment] = useState<{
    garmentName: string;
    colorVariant: string;
    recommendedSize: string;
    shoulderAndDrapeNotes: string;
    colorHarmonyNotes: string;
    stylingTip: string;
  } | null>(null);
  const [analyzingFit, setAnalyzingFit] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const selectedProduct = products.find((p) => p.id === selectedId) || products[0];

  useEffect(() => {
    if (initialProduct?.id) {
      setSelectedId(initialProduct.id);
    } else if (!selectedId && products[0]?.id) {
      setSelectedId(products[0].id);
    }
  }, [initialProduct, products, selectedId]);

  useEffect(() => {
    if (selectedProduct) {
      const colors = JSON.parse(selectedProduct.colors_json || '["Obsidian"]') as string[];
      setSelectedColor(colors[0] || 'Obsidian');
    }
  }, [selectedProduct?.id]);

  const loadHistory = async () => {
    const res = await fetch('/api/v1/try-on/history', {
      headers: { 'x-tryon-session': getTryOnSessionKey() },
    });
    if (res.ok) {
      const data = await res.json();
      setSavedPreviews(data.previews || []);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setPaidKeyRequired(false);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid portrait photograph (JPEG, PNG, or WebP).');
      return;
    }
    try {
      const normalized = await normalizePortraitFile(file);
      if (!normalized.base64 || normalized.base64.length < 100) {
        setError('Uploaded portrait is empty or unreadable.');
        return;
      }
      setImageMimeType(normalized.mimeType);
      setUploadedPreviewUrl(normalized.dataUrl);
      setImageBase64(normalized.base64);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare portrait image.');
    }
  };

  const runFitCheck = async () => {
    if (!consentGranted || !imageBase64 || !selectedProduct) return;
    setAnalyzingFit(true);
    try {
      const fitRes = await fetch('/api/v1/try-on/fit-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: selectedProduct.id,
          colorVariant: selectedColor || 'Obsidian',
          viewAngle,
          consentGranted: true,
          imageBase64,
          imageMimeType,
        }),
      });
      const fitData = await fitRes.json();
      if (fitRes.ok) {
        setFitAssessment(fitData);
      }
    } catch {
      // ignore non-fatal
    } finally {
      setAnalyzingFit(false);
    }
  };

  const handleGenerate = async () => {
    setError('');
    setPaidKeyRequired(false);
    if (!consentGranted) {
      setError('Explicit privacy consent is required before sending your portrait to the Virtual Fitting service.');
      return;
    }
    if (!imageBase64 || !selectedProduct) {
      setError('Upload a clear portrait photo and select a garment first.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/v1/try-on', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tryon-session': getTryOnSessionKey(),
        },
        body: JSON.stringify({
          productId: selectedProduct.id,
          colorVariant: selectedColor || 'Obsidian',
          viewAngle,
          consentGranted: true,
          imageBase64,
          imageMimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'PAID_KEY_REQUIRED') {
          setPaidKeyRequired(true);
          setError('');
          void runFitCheck();
        } else {
          setError(data.error || 'Virtual Try-On could not complete.');
        }
        return;
      }
      setLatestGenerated({
        id: data.id,
        imageDataUrl: data.imageDataUrl,
        garmentName: data.garmentName,
        colorVariant: data.colorVariant,
        viewAngle: data.viewAngle,
        modelNotes: data.modelNotes,
        disclaimer: data.disclaimer,
      });
      await loadHistory();
    } catch {
      setError('Network error communicating with Virtual Try-On service.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePreview = async (id: string) => {
    const res = await fetch(`/api/v1/try-on/${id}`, {
      method: 'DELETE',
      headers: { 'x-tryon-session': getTryOnSessionKey() },
    });
    if (res.ok) {
      setSavedPreviews((prev) => prev.filter((p) => p.id !== id));
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      if (latestGenerated?.id === id) setLatestGenerated(null);
    }
  };

  const handleClearLocalUpload = () => {
    setUploadedPreviewUrl('');
    setImageBase64('');
    setConsentGranted(false);
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev.slice(-1), id]
    );
  };

  const colors = selectedProduct ? (JSON.parse(selectedProduct.colors_json || '[]') as string[]) : [];

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8 text-[#F5F0E7]">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">Swapno Kutheir · স্বপ্ন কুঠির Atelier</p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">{t.heading}</h1>
        <p className="mt-2 max-w-2xl text-sm text-[#C8B69E]">{t.subheading}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6 rounded-lg border border-white/10 bg-[#131418] p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#F5F0E7]">
                1. Your Reference Portrait
              </label>
              {uploadedPreviewUrl && (
                <button
                  type="button"
                  onClick={handleClearLocalUpload}
                  className="text-xs font-medium text-[#E0736D] hover:underline cursor-pointer"
                >
                  Remove Upload
                </button>
              )}
            </div>

            {!uploadedPreviewUrl ? (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#D6C19A]/50 bg-[#0B0C0F] px-4 py-8 text-center hover:border-[#D6C19A] transition-colors">
                <Upload className="h-6 w-6 text-[#D6C19A]" />
                <span className="mt-2 text-sm font-medium text-[#F5F0E7]">Upload Portrait (JPEG / PNG / WebP)</span>
                <span className="mt-1 text-xs text-[#C8B69E]">Auto-optimized · Front-facing upper or full body</span>
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
            ) : (
              <div className="relative aspect-[3/4] max-h-64 w-full overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                <img src={uploadedPreviewUrl} alt="Uploaded portrait reference" className="h-full w-full object-contain" />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#F5F0E7]">
              2. Select Garment
            </label>
            <select
              value={selectedProduct?.id || selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — BDT {p.price_bdt.toLocaleString()}
                </option>
              ))}
            </select>

            {selectedProduct && (
              <div className="flex items-center gap-3 rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                <img
                  src={resolveProductMedia(selectedProduct.media_key)}
                  alt={selectedProduct.name}
                  className="h-14 w-14 rounded object-cover border border-white/10"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#F5F0E7]">{selectedProduct.name}</div>
                  <div className="text-xs text-[#8E867B] font-mono-tabular">{selectedProduct.sku}</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-xs text-[#C8B69E] mb-1.5">Colorway</span>
                <select
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
                >
                  {colors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="block text-xs text-[#C8B69E] mb-1.5">Camera Perspective</span>
                <div className="grid grid-cols-2 gap-1 rounded-md bg-[#0B0C0F] p-1 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setViewAngle('front')}
                    className={`rounded py-1.5 text-xs font-medium cursor-pointer ${
                      viewAngle === 'front' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                    }`}
                  >
                    Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewAngle('side')}
                    className={`rounded py-1.5 text-xs font-medium cursor-pointer ${
                      viewAngle === 'side' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                    }`}
                  >
                    Side / 3⁄4
                  </button>
                </div>
              </div>
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-md border border-white/10 bg-[#0B0C0F] p-3.5 text-xs text-[#C8B69E] cursor-pointer">
            <input
              type="checkbox"
              checked={consentGranted}
              onChange={(e) => setConsentGranted(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#D6C19A]"
            />
            <span>{t.consentLabel}</span>
          </label>

          {paidKeyRequired && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#E5A952]/50 bg-[#E5A952]/10 p-3.5 text-xs text-[#F5F0E7] leading-relaxed">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5A952] mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold text-[#F5F0E7]">
                  {lang === 'bn'
                    ? 'ইমেজ সিন্থেসিস মডেল (gemini-3.1-flash-lite-image) বিলিং-সক্রিয় কী প্রয়োজন'
                    : 'Image Synthesis Requires Billing-Enabled Gemini API Key'}
                </div>
                <p className="text-[#C8B69E]">
                  {lang === 'bn'
                    ? 'ভার্চুয়াল ট্রাই-অন ফটো জেনারেট করতে Settings > Secrets-এ একটি billing-enabled GEMINI_API_KEY যুক্ত করুন। তবে আপনার জন্য নিচে স্বয়ংক্রিয়ভাবে পোর্ট্রেট ও সাইজ ফিট বিশ্লেষণ (gemini-4-hydrogen) চালু করা হয়েছে।'
                    : 'Configure a billing-enabled GEMINI_API_KEY under Settings > Secrets for live garment-on-portrait rendering. Meanwhile, your Atelier Portrait & Size Fit Assessment (gemini-4-hydrogen) runs automatically.'}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-[#E0736D]/50 bg-[#E0736D]/10 p-3 text-xs text-[#E0736D] leading-relaxed">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading || analyzingFit}
            onClick={handleGenerate}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#D6C19A] px-5 py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[#0A0B0D]" />
            {loading ? 'Composing Fitting Preview...' : analyzingFit ? 'Running Tailor Fit Check...' : t.generateBtn}
          </button>

          <button
            type="button"
            disabled={analyzingFit || !consentGranted || !imageBase64}
            onClick={() => void runFitCheck()}
            className="flex w-full items-center justify-center rounded-md border border-white/15 bg-[#0B0C0F] px-4 py-2.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] disabled:opacity-40 transition-colors cursor-pointer"
          >
            {analyzingFit ? 'Analyzing Portrait & Drape...' : 'Portrait Tailoring & Size Fit Assessment'}
          </button>

          <p className="text-[11px] leading-relaxed text-[#8E867B]">{t.disclaimer}</p>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {fitAssessment && selectedProduct && (
            <div className="rounded-lg border border-[#D6C19A]/45 bg-[#131418] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs">
                <div>
                  <span className="font-semibold text-[#F5F0E7]">Atelier Portrait × Garment Fit Assessment</span>
                  <span className="ml-2 text-[#C8B69E]">({fitAssessment.garmentName} · {fitAssessment.colorVariant})</span>
                </div>
                <span className="font-mono-tabular text-[#D6C19A] font-semibold">
                  Recommended Size: {fitAssessment.recommendedSize}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {uploadedPreviewUrl && (
                  <div className="aspect-[3/4] overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                    <img src={uploadedPreviewUrl} alt="Customer portrait" className="h-full w-full object-cover" />
                  </div>
                )}
                <div className="aspect-[3/4] overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                  <img
                    src={resolveProductMedia(selectedProduct.media_key)}
                    alt={selectedProduct.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              <div className="space-y-2 text-xs text-[#C8B69E] leading-relaxed">
                <p><strong className="text-[#F5F0E7]">Shoulder &amp; Drape:</strong> {fitAssessment.shoulderAndDrapeNotes}</p>
                <p><strong className="text-[#F5F0E7]">Tone &amp; Colorway:</strong> {fitAssessment.colorHarmonyNotes}</p>
                <p><strong className="text-[#D6C19A]">Stylist Note:</strong> {fitAssessment.stylingTip}</p>
              </div>
            </div>
          )}

          {latestGenerated && (
            <div className="rounded-lg border border-[#D6C19A]/45 bg-[#131418] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F5F0E7]">{latestGenerated.garmentName}</span>
                <span className="font-mono-tabular text-[#D6C19A]">
                  {latestGenerated.colorVariant} · {latestGenerated.viewAngle}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                {uploadedPreviewUrl && (
                  <div className="aspect-[3/4] overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                    <img src={uploadedPreviewUrl} alt="Original portrait" className="h-full w-full object-cover" />
                  </div>
                )}
                <div className="aspect-[3/4] overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                  <img
                    src={latestGenerated.imageDataUrl}
                    alt={`${latestGenerated.garmentName} fitting preview`}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              {latestGenerated.modelNotes && (
                <p className="text-xs text-[#C8B69E]">{latestGenerated.modelNotes}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#F5F0E7]">
              Fitting Gallery ({savedPreviews.length})
            </h2>
            <span className="text-xs text-[#8E867B]">Select up to 2 looks to compare side-by-side</span>
          </div>

          {compareIds.length === 2 && (
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#D6C19A]/45 bg-[#131418] p-4">
              {compareIds.map((cid) => {
                const item = savedPreviews.find((p) => p.id === cid);
                if (!item) return null;
                return (
                  <div key={cid} className="space-y-2">
                    <img
                      src={item.result_image_data}
                      alt={item.garment_name}
                      className="aspect-[3/4] w-full rounded-md object-cover bg-[#0B0C0F] border border-white/10"
                    />
                    <div className="text-xs font-medium text-[#F5F0E7]">{item.garment_name}</div>
                    <div className="text-[11px] text-[#C8B69E]">{item.color_variant} · {item.view_angle}</div>
                  </div>
                );
              })}
            </div>
          )}

          {savedPreviews.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#131418] p-10 text-center">
              <p className="text-sm font-medium text-[#F5F0E7]">Your private fitting room gallery is ready.</p>
              <p className="mt-1 text-xs text-[#C8B69E]">
                Upload a clear upper-body portrait, select your garment &amp; colorway, and generate a natural drape preview.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {savedPreviews.map((prev) => {
                const isCompared = compareIds.includes(prev.id);
                return (
                  <div key={prev.id} className="rounded-lg border border-white/10 bg-[#131418] overflow-hidden">
                    <div className="aspect-[3/4] bg-[#0B0C0F]">
                      <img
                        src={prev.result_image_data}
                        alt={prev.garment_name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[#F5F0E7]">{prev.garment_name}</div>
                          <div className="text-xs text-[#C8B69E]">
                            {prev.color_variant} · {prev.view_angle} view
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-tabular text-[#D6C19A]">Studio Look</span>
                      </div>
                      <p className="text-[11px] text-[#8E867B]">{prev.disclaimer}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => toggleCompare(prev.id)}
                          className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                            isCompared ? 'text-[#D6C19A] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isCompared ? 'Comparing' : 'Compare'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreview(prev.id)}
                          className="inline-flex items-center gap-1 text-xs text-[#E0736D] hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {t.deleteBtn}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
