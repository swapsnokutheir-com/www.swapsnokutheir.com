import { useEffect, useRef, useState } from 'react';
import { X, Star, Ruler, Sparkles, ShieldCheck, Truck, Heart, TrendingDown, TrendingUp } from 'lucide-react';
import type { LookBundle, PriceHistoryPoint, PriceHistorySummary, Product, ProductReview } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { useFirebase } from '../contexts/FirebaseContext';
import { SizeGuideModal } from './SizeGuideModal';

interface ProductDetailModalProps {
  productSlug: string | null;
  lang: Lang;
  onClose: () => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
  onOpenTryOn: (product: Product) => void;
  onAddLookBundle: (look: LookBundle) => void;
  onProductInspected?: (product: Product) => void;
}

export function ProductDetailModal({
  productSlug,
  lang,
  onClose,
  onAddToBag,
  onOpenTryOn,
  onAddLookBundle,
  onProductInspected,
}: ProductDetailModalProps) {
  const { wishlistIds, toggleWishlist } = useFirebase();
  const onInspectedRef = useRef(onProductInspected);
  onInspectedRef.current = onProductInspected;
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [looks, setLooks] = useState<LookBundle[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryPoint[]>([]);
  const [priceSummary, setPriceSummary] = useState<PriceHistorySummary | null>(null);
  const [hoveredPriceIdx, setHoveredPriceIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [activeTab, setActiveTab] = useState<'details' | 'sizeChart' | 'reviews'>('details');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  useEffect(() => {
    if (!productSlug) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/v1/products/${encodeURIComponent(productSlug)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const p = data.product as Product | undefined;
        if (!p) return;
        setProduct(p);
        setReviews(data.reviews || []);
        setLooks(data.matchingLooks || []);
        setPriceHistory(Array.isArray(data.priceHistory) ? data.priceHistory : []);
        setPriceSummary(data.priceSummary || null);
        setHoveredPriceIdx(null);
        const sizes = JSON.parse(p.sizes_json || '["M"]') as string[];
        const colors = JSON.parse(p.colors_json || '["Obsidian"]') as string[];
        setSelectedSize(sizes[0] || 'M');
        setSelectedColor(colors[0] || 'Obsidian');
        setActiveTab('details');
        setSizeGuideOpen(false);
        onInspectedRef.current?.(p);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productSlug]);

  if (!productSlug) return null;

  const sizes = product ? (JSON.parse(product.sizes_json) as string[]) : [];
  const colors = product ? (JSON.parse(product.colors_json) as string[]) : [];
  const sizeChart = product
    ? (JSON.parse(product.size_chart_json) as { unit: string; rows: Array<Record<string, string>> })
    : { unit: 'inches', rows: [] };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setRevMsg('');
    const res = await fetch(`/api/v1/products/${product.id}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userName: revName, rating: revRating, comment: revComment }),
    });
    const data = await res.json();
    if (!res.ok) {
      setRevMsg(data.error || 'Could not post review.');
      return;
    }
    setReviews((prev) => [
      {
        id: data.id,
        user_name: revName,
        rating: revRating,
        comment: revComment,
        verified_purchase: data.verified ? 1 : 0,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setRevName('');
    setRevComment('');
    setRevMsg(lang === 'bn' ? 'আপনার রিভিউ যুক্ত হয়েছে।' : 'Review published.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/80 p-3 sm:p-6 backdrop-blur-sm">
      <div
        className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-lg border border-white/15 bg-[#131418] text-[#F5F0E7] shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          onClick={onClose}
          className="sticky top-4 float-right mr-4 mt-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          aria-label="Close product details"
        >
          <X className="h-5 w-5" />
        </button>

        {loading || !product ? (
          <div className="p-12 text-center text-sm text-[#C8B69E]">Loading garment specifications...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-5 sm:p-8">
            {/* Left Gallery & Price Trajectory */}
            <div className="lg:col-span-6 space-y-4">
              <div className="aspect-[4/3] overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                <img
                  src={resolveProductMedia(product.media_key)}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs text-[#C8B69E]">
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                  <span className="block text-[11px] uppercase tracking-wider text-[#D6C19A] font-semibold">SKU Code</span>
                  <span className="font-mono-tabular text-[#F5F0E7]">{product.sku}</span>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-3">
                  <span className="block text-[11px] uppercase tracking-wider text-[#D6C19A] font-semibold">Stock Status</span>
                  <span className="font-mono-tabular text-[#F5F0E7]">
                    {product.stock_qty > 0 ? `${product.stock_qty} units ready` : 'Out of Stock'}
                  </span>
                </div>
              </div>

              {/* Historical Price Movement */}
              {priceHistory.length > 0 && priceSummary && (() => {
                const svgW = 340;
                const svgH = 82;
                const padX = 14;
                const padY = 12;
                const plotW = svgW - padX * 2;
                const plotH = svgH - padY * 2;

                const minP = Math.min(...priceHistory.map((pt) => pt.price_bdt));
                const maxP = Math.max(...priceHistory.map((pt) => pt.price_bdt));
                const span = Math.max(100, maxP - minP);

                const coords = priceHistory.map((pt, i) => {
                  const x =
                    priceHistory.length === 1
                      ? padX + plotW / 2
                      : padX + (i / (priceHistory.length - 1)) * plotW;
                  const y = padY + (1 - (pt.price_bdt - minP) / span) * plotH;
                  return { x, y, pt };
                });

                const linePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
                const areaPath =
                  coords.length > 1
                    ? `M ${coords[0].x.toFixed(1)},${(svgH - padY + 4).toFixed(1)} ` +
                      coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
                      ` L ${coords[coords.length - 1].x.toFixed(1)},${(svgH - padY + 4).toFixed(1)} Z`
                    : '';

                const activeIdx =
                  hoveredPriceIdx !== null && hoveredPriceIdx < coords.length
                    ? hoveredPriceIdx
                    : coords.length - 1;
                const activePoint = coords[activeIdx];
                const isPriceDown = priceSummary.changePctFromLaunch <= 0;

                return (
                  <div
                    className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-3"
                    aria-label={lang === 'bn' ? 'মূল্য পরিবর্তনের ইতিহাস' : 'Historical price movement'}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F0E7]">
                        {isPriceDown ? (
                          <TrendingDown className="h-4 w-4 text-[#D6C19A]" />
                        ) : (
                          <TrendingUp className="h-4 w-4 text-[#D6C19A]" />
                        )}
                        <span>
                          {lang === 'bn' ? 'মূল্য পরিবর্তনের ইতিহাস (৬ মাস)' : 'Historical Price Movement'}
                        </span>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-mono-tabular uppercase tracking-wider font-semibold ${
                          priceSummary.isAtPeriodLow
                            ? 'border-[#4CC38A]/35 bg-[#4CC38A]/10 text-[#4CC38A]'
                            : 'border-white/15 bg-[#1A1C22] text-[#D6C19A]'
                        }`}
                      >
                        {priceSummary.isAtPeriodLow
                          ? lang === 'bn'
                            ? '৬ মাসে সর্বনিম্ন'
                            : '6M Lowest Price'
                          : `${priceSummary.changePctFromLaunch > 0 ? '+' : ''}${priceSummary.changePctFromLaunch}% vs Launch`}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <div className="truncate text-[#C8B69E]">
                        <span className="text-[#F5F0E7] font-medium">
                          {new Date(activePoint.pt.recorded_at).toLocaleDateString(
                            lang === 'bn' ? 'bn-BD' : 'en-US',
                            { month: 'short', year: 'numeric' }
                          )}
                        </span>
                        <span className="mx-1.5 text-[#8E867B]">·</span>
                        <span>{lang === 'bn' ? activePoint.pt.note_bn : activePoint.pt.note}</span>
                      </div>
                      <span className="shrink-0 font-mono-tabular font-semibold text-[#D6C19A]">
                        BDT {activePoint.pt.price_bdt.toLocaleString()}
                      </span>
                    </div>

                    <div className="relative">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="w-full h-22 overflow-visible"
                        role="img"
                        aria-label="Garment historical price chart"
                      >
                        <defs>
                          <linearGradient id={`priceFill_${product.id}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#D6C19A" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="#D6C19A" stopOpacity="0.02" />
                          </linearGradient>
                        </defs>
                        <line
                          x1={padX}
                          y1={padY}
                          x2={svgW - padX}
                          y2={padY}
                          stroke="rgba(255,255,255,0.12)"
                          strokeDasharray="3 3"
                        />
                        <line
                          x1={padX}
                          y1={svgH - padY}
                          x2={svgW - padX}
                          y2={svgH - padY}
                          stroke="rgba(255,255,255,0.12)"
                          strokeDasharray="3 3"
                        />
                        {areaPath && <path d={areaPath} fill={`url(#priceFill_${product.id})`} />}
                        {coords.length > 1 && (
                          <polyline
                            fill="none"
                            stroke="#D6C19A"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={linePoints}
                          />
                        )}
                        {coords.map((c, idx) => {
                          const isSelected = idx === activeIdx;
                          return (
                            <g key={c.pt.id}>
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r={isSelected ? 4.5 : 3}
                                fill={isSelected ? '#D6C19A' : '#131418'}
                                stroke="#D6C19A"
                                strokeWidth={isSelected ? 2.2 : 1.75}
                              />
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r={11}
                                fill="transparent"
                                className="cursor-pointer"
                                tabIndex={0}
                                aria-label={`${new Date(c.pt.recorded_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                })}: BDT ${c.pt.price_bdt.toLocaleString()}`}
                                onMouseEnter={() => setHoveredPriceIdx(idx)}
                                onFocus={() => setHoveredPriceIdx(idx)}
                                onClick={() => setHoveredPriceIdx(idx)}
                              />
                            </g>
                          );
                        })}
                      </svg>
                      <div className="mt-1 flex justify-between px-1 text-[10px] font-mono-tabular text-[#8E867B]">
                        {coords.map((c, idx) => (
                          <button
                            key={c.pt.id}
                            type="button"
                            onClick={() => setHoveredPriceIdx(idx)}
                            onMouseEnter={() => setHoveredPriceIdx(idx)}
                            className={`transition-colors cursor-pointer ${
                              idx === activeIdx ? 'text-[#D6C19A] font-semibold' : 'hover:text-[#F5F0E7]'
                            }`}
                          >
                            {new Date(c.pt.recorded_at).toLocaleDateString(
                              lang === 'bn' ? 'bn-BD' : 'en-US',
                              { month: 'short' }
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-2.5 text-[11px] font-mono-tabular">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#C8B69E]">
                          {lang === 'bn' ? 'সর্বনিম্ন' : '6M Low'}
                        </span>
                        <span className="text-[#F5F0E7] font-semibold">
                          BDT {priceSummary.lowestBdt.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#C8B69E]">
                          {lang === 'bn' ? 'গড় মূল্য' : '6M Avg'}
                        </span>
                        <span className="text-[#F5F0E7] font-semibold">
                          BDT {priceSummary.averageBdt.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#C8B69E]">
                          {lang === 'bn' ? 'সর্বোচ্চ' : '6M Peak'}
                        </span>
                        <span className="text-[#C8B69E] font-medium">
                          BDT {priceSummary.highestBdt.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] leading-snug text-[#C8B69E] border-t border-white/10 pt-2">
                      {lang === 'bn'
                        ? `সর্বোচ্চ রিলিজ মূল্যের তুলনায় বর্তমান সঞ্চয় BDT ${priceSummary.savingsVsPeakBdt.toLocaleString()} — প্রতিটি লটের দাম যাচাইকৃত।`
                        : `Verified export-lot ledger: save BDT ${priceSummary.savingsVsPeakBdt.toLocaleString()} vs 6-month peak without artificial markups.`}
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Right Contiguous Purchase Module */}
            <div className="lg:col-span-6 space-y-5">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#C8B69E]">
                  <span className="uppercase tracking-wider text-[#D6C19A] font-medium">{product.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{product.vendor_name || 'Swapno Kutheir Atelier'}</span>
                </div>
                <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#F5F0E7]">
                  {lang === 'bn' ? product.name_bn : product.name}
                </h2>
                <div className="mt-3 flex items-baseline gap-3 font-mono-tabular">
                  <span className="text-2xl font-semibold text-[#D6C19A]">BDT {product.price_bdt.toLocaleString()}</span>
                  {product.compare_at_bdt && (
                    <span className="text-sm text-[#8E867B] line-through">
                      BDT {product.compare_at_bdt.toLocaleString()}
                    </span>
                  )}
                  {product.discount_pct > 0 && (
                    <span className="text-xs text-[#4CC38A] font-semibold">-{product.discount_pct}%</span>
                  )}
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#C8B69E]">
                {lang === 'bn' ? product.description_bn : product.description}
              </p>

              {/* Color Selector */}
              <div>
                <span className="block text-xs font-medium text-[#C8B69E] mb-2">
                  Color: <strong className="text-[#F5F0E7]">{selectedColor}</strong>
                </span>
                <div className="flex flex-wrap gap-2">
                  {colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSelectedColor(c)}
                      className={`px-3 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        selectedColor === c
                          ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                          : 'border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Size Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#C8B69E]">
                    Size: <strong className="text-[#F5F0E7]">{selectedSize}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6C19A] hover:underline transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Ruler className="h-3.5 w-3.5 text-[#D6C19A]" />
                    <span>{lang === 'bn' ? 'সাইজ গাইড ও কনভার্টার' : 'Size Guide'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedSize(s)}
                      className={`min-w-[44px] px-3 py-2 text-xs font-mono-tabular rounded-md border transition-colors cursor-pointer ${
                        selectedSize === s
                          ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                          : 'border-white/15 bg-[#0B0C0F] text-[#F5F0E7] hover:border-[#D6C19A]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  disabled={product.stock_qty <= 0}
                  onClick={() => {
                    onAddToBag(product, selectedSize, selectedColor);
                    onClose();
                  }}
                  className="flex-1 rounded-md bg-[#D6C19A] px-5 py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {product.stock_qty > 0
                    ? lang === 'bn'
                      ? 'ব্যাগে যোগ করুন'
                      : 'Add to Bag'
                    : 'Sold Out'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTryOn(product);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-[#1A1C22] px-4 py-3 text-sm font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-[#D6C19A]" />
                  Try On Studio
                </button>
                <button
                  type="button"
                  onClick={() => void toggleWishlist(product, selectedSize, selectedColor)}
                  aria-label="Save garment to cloud wishlist"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-[#0B0C0F] px-4 py-3 text-sm font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                >
                  <Heart
                    className={`h-4 w-4 ${
                      wishlistIds.has(product.id) ? 'fill-[#D6C19A] text-[#D6C19A]' : 'text-[#C8B69E]'
                    }`}
                  />
                  <span>{wishlistIds.has(product.id) ? 'Saved' : 'Wishlist'}</span>
                </button>
              </div>

              {/* Detail Tabs */}
              <div className="border-t border-white/10 pt-4">
                <div className="flex gap-4 border-b border-white/10 pb-2 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setActiveTab('details')}
                    className={`pb-1 transition-colors cursor-pointer ${
                      activeTab === 'details' ? 'text-[#D6C19A] font-semibold border-b-2 border-[#D6C19A]' : 'text-[#C8B69E]'
                    }`}
                  >
                    Fabric, Care & Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('sizeChart')}
                    className={`pb-1 transition-colors cursor-pointer ${
                      activeTab === 'sizeChart' ? 'text-[#D6C19A] font-semibold border-b-2 border-[#D6C19A]' : 'text-[#C8B69E]'
                    }`}
                  >
                    Size Chart ({sizeChart.unit})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reviews')}
                    className={`pb-1 transition-colors cursor-pointer ${
                      activeTab === 'reviews' ? 'text-[#D6C19A] font-semibold border-b-2 border-[#D6C19A]' : 'text-[#C8B69E]'
                    }`}
                  >
                    Reviews ({reviews.length})
                  </button>
                </div>

                {activeTab === 'details' && (
                  <div className="mt-4 space-y-3 text-xs text-[#C8B69E]">
                    <div>
                      <span className="block font-semibold text-[#F5F0E7]">Fabric & Construction</span>
                      <p>{product.fabric}</p>
                    </div>
                    <div>
                      <span className="block font-semibold text-[#F5F0E7]">Care Instructions</span>
                      <p>{product.care_instructions}</p>
                    </div>
                    <div className="flex items-start gap-2 pt-1">
                      <Truck className="h-4 w-4 shrink-0 text-[#D6C19A] mt-0.5" />
                      <p>{product.delivery_info}</p>
                    </div>
                  </div>
                )}

                {activeTab === 'sizeChart' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#C8B69E]">
                        {lang === 'bn'
                          ? 'ইঞ্চি থেকে সেন্টিমিটার ও আন্তর্জাতিক মাপ দেখতে ফুল গাইড খুলুন।'
                          : 'Switch units (in / cm) & check international equivalents in the full guide.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSizeGuideOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#1A1C22] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Ruler className="h-3.5 w-3.5 text-[#D6C19A]" />
                        <span>{lang === 'bn' ? 'ইউনিট কনভার্টার খুলুন' : 'Open Size Guide'}</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs font-mono-tabular">
                        <thead>
                          <tr className="border-b border-white/15 text-[#C8B69E]">
                            {sizeChart.rows[0] &&
                              Object.keys(sizeChart.rows[0]).map((col) => (
                                <th key={col} className="py-2 pr-4 uppercase">
                                  {col}
                                </th>
                              ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sizeChart.rows.map((row, idx) => (
                            <tr key={idx} className="border-b border-white/10">
                              {Object.values(row).map((val, cidx) => (
                                <td key={cidx} className="py-2 pr-4 text-[#F5F0E7]">
                                  {val}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'reviews' && (
                  <div className="mt-4 space-y-4">
                    {reviews.length === 0 ? (
                      <p className="text-xs text-[#C8B69E]">No customer reviews yet for this SKU.</p>
                    ) : (
                      <div className="space-y-3 max-h-44 overflow-y-auto pr-1">
                        {reviews.map((rev) => (
                          <div key={rev.id} className="rounded-md border border-white/10 bg-[#0B0C0F] p-3 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#F5F0E7]">{rev.user_name}</span>
                              <span className="inline-flex items-center gap-1 text-[#D6C19A] font-mono-tabular">
                                <Star className="h-3 w-3 fill-[#D6C19A] text-[#D6C19A]" /> {rev.rating}/5
                              </span>
                            </div>
                            <p className="mt-1 text-[#C8B69E]">{rev.comment}</p>
                            {rev.verified_purchase === 1 && (
                              <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#4CC38A]">
                                <ShieldCheck className="h-3 w-3" /> Verified Customer
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={submitReview} className="space-y-2 border-t border-white/10 pt-3">
                      <span className="block text-xs font-semibold text-[#F5F0E7]">Leave a Review</span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          required
                          value={revName}
                          onChange={(e) => setRevName(e.target.value)}
                          placeholder="Your name"
                          className="sm:col-span-2 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                        />
                        <select
                          value={revRating}
                          onChange={(e) => setRevRating(Number(e.target.value))}
                          className="rounded-md border border-white/15 bg-[#0B0C0F] px-2 py-2 text-xs text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
                        >
                          <option value={5}>5 Stars</option>
                          <option value={4}>4 Stars</option>
                          <option value={3}>3 Stars</option>
                          <option value={2}>2 Stars</option>
                          <option value={1}>1 Star</option>
                        </select>
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={revComment}
                        onChange={(e) => setRevComment(e.target.value)}
                        placeholder="Share fabric weight, fit, or tailoring feedback..."
                        className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                      />
                      <div className="flex items-center justify-between">
                        <button
                          type="submit"
                          className="rounded-md bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                        >
                          Submit Review
                        </button>
                        {revMsg && <span className="text-xs text-[#4CC38A] font-medium">{revMsg}</span>}
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Matching Complete the Look */}
              {looks.length > 0 && (
                <div className="border-t border-white/10 pt-4">
                  <span className="block text-xs uppercase tracking-wider text-[#D6C19A] font-semibold mb-2">
                    Complete the Look Match
                  </span>
                  {looks.slice(0, 1).map((look) => (
                    <div
                      key={look.id}
                      className="flex items-center justify-between gap-4 rounded-md border border-white/10 bg-[#0B0C0F] p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#F5F0E7]">{look.title}</div>
                        <div className="truncate text-xs text-[#C8B69E]">{look.subtitle}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onAddLookBundle(look);
                          onClose();
                        }}
                        className="whitespace-nowrap shrink-0 rounded-md bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] transition-colors cursor-pointer"
                      >
                        Add Look (-{look.bundle_discount_pct}%)
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {product && (
        <SizeGuideModal
          open={sizeGuideOpen}
          lang={lang}
          initialCategory={product.category}
          department={product.department}
          productName={lang === 'bn' ? product.name_bn : product.name}
          availableSizes={sizes}
          selectedSize={selectedSize}
          productSizeChart={sizeChart}
          onSelectSize={(size) => setSelectedSize(size)}
          onClose={() => setSizeGuideOpen(false)}
        />
      )}
    </div>
  );
}
