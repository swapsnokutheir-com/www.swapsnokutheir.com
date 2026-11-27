import { useEffect, useState, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  Ruler,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  Truck,
  Zap,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import type { LookBundle, PriceHistoryPoint, PriceHistorySummary, Product, ProductReview } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { useFirebase } from '../contexts/FirebaseContext';
import { BRAND_ORIGIN, trimSeoDescription, updatePageMeta } from '../lib/router';
import { SizeGuideModal } from './SizeGuideModal';
import { OptimizedImage } from './OptimizedImage';

interface ProductDetailViewProps {
  slug: string;
  lang: Lang;
  onBack: () => void;
  onNavigateProduct: (slug: string) => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
  onBuyNow: (product: Product, size: string, color: string) => void;
  onOpenTryOn: (product: Product) => void;
  onAddLookBundle: (look: LookBundle) => void;
  onProductInspected?: (product: Product) => void;
}

export function ProductDetailView({
  slug,
  lang,
  onBack,
  onNavigateProduct,
  onAddToBag,
  onBuyNow,
  onOpenTryOn,
  onAddLookBundle,
  onProductInspected,
}: ProductDetailViewProps) {
  const { wishlistIds, toggleWishlist } = useFirebase();
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [looks, setLooks] = useState<LookBundle[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryPoint[]>([]);
  const [priceSummary, setPriceSummary] = useState<PriceHistorySummary | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [frequentlyBought, setFrequentlyBought] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  // Advanced Pinch-to-Zoom & Fabric Texture Inspection State
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPinching, setIsPinching] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [fullscreenInspectorOpen, setFullscreenInspectorOpen] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinchStartDistRef = useRef<number>(0);
  const pinchStartScaleRef = useRef<number>(1);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTouchTimeRef = useRef<number>(0);

  const resetZoom = useCallback(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoomScale((s) => Math.min(Number((s + 0.5).toFixed(2)), 3.5));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomScale((s) => {
      const next = Math.max(Number((s - 0.5).toFixed(2)), 1);
      if (next === 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const handleDoubleClick = useCallback(() => {
    if (zoomScale > 1.2) {
      resetZoom();
    } else {
      setZoomScale(2.5);
    }
  }, [zoomScale, resetZoom]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchStartDistRef.current = dist;
      pinchStartScaleRef.current = zoomScale;
      setIsPinching(true);
      setIsDragging(false);
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTouchTimeRef.current < 300) {
        if (zoomScale > 1.2) {
          resetZoom();
        } else {
          setZoomScale(2.5);
        }
      }
      lastTouchTimeRef.current = now;

      if (zoomScale > 1.05) {
        setIsDragging(true);
        dragStartRef.current = {
          x: e.touches[0].clientX - panOffset.x,
          y: e.touches[0].clientY - panOffset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isPinching && e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      if (pinchStartDistRef.current > 0) {
        const factor = dist / pinchStartDistRef.current;
        const targetScale = Math.min(
          Math.max(Number((pinchStartScaleRef.current * factor).toFixed(2)), 1),
          3.5
        );
        setZoomScale(targetScale);
      }
    } else if (isDragging && e.touches.length === 1 && zoomScale > 1.05) {
      const maxPan = (zoomScale - 1) * 160;
      const rawX = e.touches[0].clientX - dragStartRef.current.x;
      const rawY = e.touches[0].clientY - dragStartRef.current.y;
      setPanOffset({
        x: Math.min(Math.max(rawX, -maxPan), maxPan),
        y: Math.min(Math.max(rawY, -maxPan), maxPan),
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      setIsPinching(false);
    }
    if (e.touches.length === 0) {
      setIsDragging(false);
      if (zoomScale < 1.05) {
        resetZoom();
      }
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (zoomScale > 1 || e.ctrlKey || e.metaKey) {
      const delta = e.deltaY * -0.002;
      setZoomScale((s) => {
        const next = Math.min(Math.max(Number((s + delta).toFixed(2)), 1), 3.5);
        if (next === 1) setPanOffset({ x: 0, y: 0 });
        return next;
      });
    }
  };

  const [mouseDragging, setMouseDragging] = useState(false);
  const mouseStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomScale > 1.05) {
      setMouseDragging(true);
      mouseStartRef.current = {
        x: e.clientX - panOffset.x,
        y: e.clientY - panOffset.y,
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (mouseDragging && zoomScale > 1.05) {
      const maxPan = (zoomScale - 1) * 160;
      const rawX = e.clientX - mouseStartRef.current.x;
      const rawY = e.clientY - mouseStartRef.current.y;
      setPanOffset({
        x: Math.min(Math.max(rawX, -maxPan), maxPan),
        y: Math.min(Math.max(rawY, -maxPan), maxPan),
      });
    }
  };

  const handleMouseUp = () => {
    setMouseDragging(false);
  };

  const [activeMediaKey, setActiveMediaKey] = useState<string>('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'specs' | 'size' | 'price' | 'reviews'>('specs');

  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revMsg, setRevMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/v1/products/${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('Not found');
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        const p = data.product as Product;
        setProduct(p);
        setReviews(data.reviews || []);
        setLooks(data.matchingLooks || []);
        setPriceHistory(data.priceHistory || []);
        setPriceSummary(data.priceSummary || null);
        setRelatedProducts(data.relatedProducts || []);
        setFrequentlyBought(data.frequentlyBoughtTogether || []);
        const sizes = JSON.parse(p.sizes_json || '["M"]') as string[];
        const colors = JSON.parse(p.colors_json || '["Obsidian"]') as string[];
        const imgs = JSON.parse(p.images_json || '[]') as string[];
        setSelectedSize(sizes[0] || 'M');
        setSelectedColor(colors[0] || 'Obsidian');
        setActiveMediaKey(imgs[0] || p.media_key);
        resetZoom();
        onProductInspected?.(p);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, onProductInspected]);

  useEffect(() => {
    if (!product) return;
    const canonicalPath = `/product/${encodeURIComponent(product.slug)}`;
    const canonicalUrl = `${BRAND_ORIGIN}${canonicalPath}`;
    const imageUrl = resolveProductMedia(product.media_key);
    const localizedDesc =
      lang === 'bn'
        ? product.description_bn || product.description
        : product.description || product.description_bn;
    const seoDesc = trimSeoDescription(
      `৳${product.price_bdt.toLocaleString()} BDT · ${product.fabric ? `${product.fabric} · ` : ''}${localizedDesc}`
    );
    const seoTitle = `${product.name}${product.name_bn ? ` · ${product.name_bn}` : ''} — ৳${product.price_bdt.toLocaleString()} | SWAPNO KUTHEIR`;

    const reviewCount = reviews.length || Number(product.review_count || 0);
    const avgRating =
      reviews.length > 0
        ? Number((reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1))
        : product.avg_rating
        ? Number(Number(product.avg_rating).toFixed(1))
        : null;

    const productSchema: Record<string, unknown> = {
      '@type': 'Product',
      name: product.name,
      alternateName: product.name_bn || undefined,
      sku: product.sku,
      image: imageUrl,
      description: seoDesc,
      category: product.category,
      material: product.fabric || undefined,
      brand: {
        '@type': 'Brand',
        name: product.brand_name || 'Swapno Kutheir | স্বপ্ন কুঠির',
      },
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        priceCurrency: 'BDT',
        price: product.price_bdt,
        availability: product.stock_qty > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': `${BRAND_ORIGIN}/#organization` },
      },
    };

    if (reviewCount > 0 && avgRating) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount,
      };
    }

    updatePageMeta({
      title: seoTitle,
      description: seoDesc,
      canonicalPath,
      ogType: 'product',
      ogImage: imageUrl,
      keywords: `${product.name}, ${product.name_bn}, ${product.category}, ${product.fabric}, ${product.sku}, Swapno Kutheir, স্বপ্ন কুঠির`,
      productMeta: {
        priceBdt: product.price_bdt,
        availability: product.stock_qty > 0 ? 'in stock' : 'out of stock',
        brand: product.brand_name || 'Swapno Kutheir',
        category: product.category,
      },
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          productSchema,
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${BRAND_ORIGIN}/` },
              { '@type': 'ListItem', position: 2, name: 'Shop', item: `${BRAND_ORIGIN}/shop` },
              { '@type': 'ListItem', position: 3, name: product.name, item: canonicalUrl },
            ],
          },
        ],
      },
    });
  }, [product, reviews, lang]);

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
      setRevMsg(data.error || 'Could not submit review.');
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

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-[520px] rounded-lg border border-white/10 bg-[#131418]" />
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl text-[#F5F0E7]">
          {lang === 'bn' ? 'পোশাকটি পাওয়া যায়নি' : 'Garment Not Found'}
        </h1>
        <button
          type="button"
          onClick={onBack}
          className="rounded-md bg-[#D6C19A] px-5 py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
        >
          {lang === 'bn' ? 'ক্যাটালগে ফিরুন' : 'Back to Catalogue'}
        </button>
      </div>
    );
  }

  const sizes = JSON.parse(product.sizes_json || '["M"]') as string[];
  const colors = JSON.parse(product.colors_json || '["Obsidian"]') as string[];
  const galleryKeys = Array.from(
    new Set([product.media_key, ...(JSON.parse(product.images_json || '[]') as string[])].filter(Boolean))
  );
  const sizeChart = JSON.parse(product.size_chart_json || '{"unit":"inches","rows":[]}') as {
    unit: string;
    rows: Array<Record<string, string>>;
  };
  const wished = wishlistIds.has(product.id);
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : '4.9';

  return (
    <article className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8 space-y-12">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[#C8B69E] hover:text-[#F5F0E7] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'bn' ? 'ক্যাটালগে ফিরুন' : 'Back to Shop'}</span>
        </button>
        <div className="flex items-center gap-2 font-mono-tabular text-[#C8B69E]">
          <span>{product.category}</span>
          <span>/</span>
          <span className="text-[#D6C19A] font-semibold">{product.sku}</span>
        </div>
      </div>

      {/* Top PDP Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Pinch-to-Zoom Fabric Inspector Frame & Thumbnails */}
        <div className="lg:col-span-6 space-y-3">
          {/* Main Interactive Zoomable Container */}
          <div
            ref={containerRef}
            tabIndex={0}
            role="region"
            aria-label={lang === 'bn' ? 'ফ্যাব্রিক জুম ফ্রেম' : 'Fabric texture zoom inspector'}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDoubleClick={handleDoubleClick}
            className={`relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/15 bg-[#0A0B0D] select-none ${
              zoomScale > 1.05 ? (mouseDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
          >
            {/* Top Fabric Spec & Macro Badge */}
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D6C19A]/40 bg-[#0A0B0D]/85 backdrop-blur px-3 py-1 text-xs font-mono-tabular font-medium text-[#D6C19A] shadow-md">
                <Sparkles className="h-3 w-3" />
                <span className="truncate max-w-[200px] sm:max-w-xs">{product.fabric || 'Export Luxury Weave'}</span>
              </div>

              {product.discount_pct > 0 && (
                <span className="rounded bg-[#0A0B0D]/90 border border-[#D6C19A]/40 px-2.5 py-1 text-xs font-semibold font-mono-tabular text-[#D6C19A] shadow-md">
                  -{product.discount_pct}% OFF
                </span>
              )}
            </div>

            {/* Scaled & Panned High-Resolution Image */}
            <div
              className="h-full w-full flex items-center justify-center overflow-hidden"
              style={{
                touchAction: zoomScale > 1.05 ? 'none' : 'pan-y',
              }}
            >
              <img
                src={resolveProductMedia(activeMediaKey || product.media_key)}
                alt={lang === 'bn' ? product.name_bn : product.name}
                referrerPolicy="no-referrer"
                draggable={false}
                style={{
                  transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                  transformOrigin: 'center center',
                  transition: isPinching || isDragging || mouseDragging ? 'none' : 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)',
                }}
                className="h-full w-full object-cover select-none pointer-events-none will-change-transform"
              />
            </div>

            {/* Bottom Interactive Fabric Zoom Controller Bar */}
            <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
              {/* Left: Gesture hint / current zoom level */}
              <div className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-[#0A0B0D]/90 backdrop-blur px-3 py-1.5 text-[11px] font-mono-tabular text-[#F5F0E7] shadow-md">
                <ZoomIn className="h-3.5 w-3.5 text-[#D6C19A]" />
                <span className="text-[#D6C19A] font-bold">{zoomScale.toFixed(1)}x</span>
                <span className="hidden sm:inline text-[#B8AA96]">
                  {zoomScale > 1.05
                    ? lang === 'bn'
                      ? 'টেনে ঘুরিয়ে দেখুন'
                      : 'Drag to inspect weave'
                    : lang === 'bn'
                    ? 'পিঞ্চ বা ডাবল ট্যাপে জুম'
                    : 'Pinch or double-tap to zoom'}
                </span>
              </div>

              {/* Right: Quick Zoom Buttons (+ / - / Reset / Fullscreen) */}
              <div className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#0A0B0D]/90 backdrop-blur p-1 shadow-md">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoomScale <= 1.05}
                  aria-label={lang === 'bn' ? 'জুম কমান' : 'Zoom out'}
                  className="rounded p-1.5 text-[#F5F0E7] hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoomScale >= 3.5}
                  aria-label={lang === 'bn' ? 'জুম বাড়ান' : 'Zoom in'}
                  className="rounded p-1.5 text-[#F5F0E7] hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>

                {zoomScale > 1.05 && (
                  <button
                    type="button"
                    onClick={resetZoom}
                    aria-label={lang === 'bn' ? 'রিসেট' : 'Reset zoom'}
                    className="inline-flex items-center gap-1 rounded bg-[#D6C19A]/20 px-2 py-1 text-[10px] font-mono-tabular font-bold text-[#D6C19A] hover:bg-[#D6C19A]/30 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>1.0x</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setFullscreenInspectorOpen(true)}
                  aria-label={lang === 'bn' ? 'ফুলস্ক্রিন টেক্সচার মোড' : 'Fullscreen texture mode'}
                  className="rounded p-1.5 text-[#D6C19A] hover:bg-[#D6C19A]/10 transition-colors cursor-pointer"
                  title="Fullscreen Fabric Inspector"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {galleryKeys.length > 1 && (
            <div className="grid grid-cols-4 gap-2.5">
              {galleryKeys.slice(0, 4).map((mKey, i) => (
                <button
                  key={`${mKey}-${i}`}
                  type="button"
                  onClick={() => setActiveMediaKey(mKey)}
                  className={`aspect-[4/3] overflow-hidden rounded border transition-colors cursor-pointer bg-[#0B0C0F] ${
                    activeMediaKey === mKey
                      ? 'border-[#D6C19A] ring-1 ring-[#D6C19A]'
                      : 'border-white/10 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={resolveProductMedia(mKey)}
                    alt={`${product.name} view ${i + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Buying Decisions */}
        <div className="lg:col-span-6 space-y-5 rounded-lg border border-white/10 bg-[#131418] p-6 sm:p-8">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="uppercase tracking-[0.16em] text-[#D6C19A] font-medium">
                {product.brand_name || 'Swapno Kutheir Atelier'} · {product.category}
              </span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-[#F5F0E7] font-medium">
                <Star className="h-3.5 w-3.5 fill-[#D6C19A] text-[#D6C19A]" />
                {avgRating} ({reviews.length} {lang === 'bn' ? 'রিভিউ' : 'reviews'})
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7] leading-tight">
              {lang === 'bn' ? product.name_bn : product.name}
            </h1>
            <p className="text-sm text-[#C8B69E] leading-relaxed">
              {lang === 'bn' ? product.description_bn : product.description}
            </p>
          </div>

          {/* Price & Stock */}
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-y border-white/10 py-4">
            <div className="flex items-baseline gap-3">
              <span className="font-mono-tabular text-3xl font-semibold text-[#F5F0E7]">
                BDT {product.price_bdt.toLocaleString()}
              </span>
              {product.compare_at_bdt && product.compare_at_bdt > product.price_bdt && (
                <span className="font-mono-tabular text-base text-[#8E867B] line-through">
                  BDT {product.compare_at_bdt.toLocaleString()}
                </span>
              )}
            </div>
            <span
              className={`rounded border px-2.5 py-1 text-xs font-mono-tabular font-medium ${
                product.stock_qty > 5
                  ? 'border-[#4CC38A]/35 bg-[#4CC38A]/10 text-[#4CC38A]'
                  : product.stock_qty > 0
                  ? 'border-[#E5A952]/45 bg-[#E5A952]/10 text-[#E5A952]'
                  : 'border-[#E0736D]/40 bg-[#E0736D]/10 text-[#E0736D]'
              }`}
            >
              {product.stock_qty > 0
                ? `${product.stock_qty} ${lang === 'bn' ? 'পিস স্টকে আছে' : 'units ready'}`
                : lang === 'bn'
                ? 'স্টক শেষ'
                : 'Sold Out'}
            </span>
          </div>

          {/* Color Selector */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#C8B69E]">
              {lang === 'bn' ? 'রঙ নির্বাচন:' : 'Colorway:'}{' '}
              <strong className="text-[#F5F0E7]">{selectedColor}</strong>
            </span>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedColor(c)}
                  className={`rounded border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                    selectedColor === c
                      ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                      : 'border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#C8B69E]">
                {lang === 'bn' ? 'সাইজ:' : 'Size:'}{' '}
                <strong className="text-[#F5F0E7] font-mono-tabular">{selectedSize}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#D6C19A] hover:underline cursor-pointer"
              >
                <Ruler className="h-3.5 w-3.5 text-[#D6C19A]" />
                <span>{lang === 'bn' ? 'ইন্টারেক্টিভ সাইজ গাইড' : 'Interactive Size Guide'}</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSize(s)}
                  className={`min-w-[44px] rounded border px-3 py-2 text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                    selectedSize === s
                      ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D]'
                      : 'border-white/15 bg-[#0B0C0F] text-[#F5F0E7] hover:border-[#D6C19A]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Actions: Add to Bag + Buy Now + Try-On + Wishlist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={product.stock_qty <= 0}
              onClick={() => onAddToBag(product, selectedSize, selectedColor)}
              className="rounded-md border border-[#D6C19A]/55 bg-[#1A1C22] px-5 py-3 text-sm font-semibold text-[#F5F0E7] hover:border-[#D6C19A] disabled:opacity-40 transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'শপিং ব্যাগে যোগ করুন' : 'Add to Shopping Bag'}
            </button>
            <button
              type="button"
              disabled={product.stock_qty <= 0}
              onClick={() => onBuyNow(product, selectedSize, selectedColor)}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#D6C19A] px-5 py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Zap className="h-4 w-4" />
              <span>{lang === 'bn' ? 'এখনই অর্ডার করুন' : 'Buy Now'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onOpenTryOn(product)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-4 py-2.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D6C19A]" />
              <span>{lang === 'bn' ? 'AI ভার্চুয়াল ট্রাই-অন' : 'Open AI Virtual Try-On'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleWishlist(product)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-4 py-2.5 text-xs font-medium cursor-pointer ${
                wished
                  ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                  : 'border-white/15 bg-[#0B0C0F] text-[#F5F0E7] hover:border-[#D6C19A]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${wished ? 'fill-current' : ''}`} />
              <span>{wished ? (lang === 'bn' ? 'সেভ করা হয়েছে' : 'Saved') : lang === 'bn' ? 'উইশলিস্ট' : 'Wishlist'}</span>
            </button>
          </div>

          {/* Trust & Delivery Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs text-[#C8B69E]">
            <div className="flex items-start gap-2">
              <Truck className="h-4 w-4 text-[#D6C19A] shrink-0 mt-0.5" />
              <span>{product.delivery_info}</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-[#4CC38A] shrink-0 mt-0.5" />
              <span>
                {lang === 'bn'
                  ? 'অরিজিনাল এক্সপোর্ট কোয়ালিটি ও ৭ দিনের সহজ রিটার্ন'
                  : 'Verified Export Quality · 7-Day Easy Returns'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Tabs */}
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 space-y-6">
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs font-medium">
          {[
            { id: 'specs', label: lang === 'bn' ? 'ফেব্রিক ও যত্ন' : 'Fabric & Care' },
            { id: 'size', label: lang === 'bn' ? 'সাইজ চার্ট' : 'Size Chart' },
            { id: 'price', label: lang === 'bn' ? 'মূল্য ইতিহাস' : 'Price Transparency' },
            { id: 'reviews', label: `${lang === 'bn' ? 'রিভিউ' : 'Reviews'} (${reviews.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`rounded px-3.5 py-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                  : 'text-[#C8B69E] hover:text-[#F5F0E7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'specs' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div className="space-y-2">
              <span className="block text-xs uppercase tracking-wider text-[#D6C19A] font-semibold">
                {lang === 'bn' ? 'ফেব্রিক ও ম্যাটেরিয়াল' : 'Textile Specification'}
              </span>
              <p className="text-[#F5F0E7]">{product.fabric}</p>
            </div>
            <div className="space-y-2">
              <span className="block text-xs uppercase tracking-wider text-[#D6C19A] font-semibold">
                {lang === 'bn' ? 'যত্ন ও ধোয়ার নির্দেশনা' : 'Care Instructions'}
              </span>
              <p className="text-[#C8B69E]">{product.care_instructions}</p>
            </div>
          </div>
        )}

        {activeTab === 'size' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono-tabular">
              <thead>
                <tr className="border-b border-white/15 text-[#D6C19A] uppercase">
                  {sizeChart.rows[0] &&
                    Object.keys(sizeChart.rows[0]).map((col) => (
                      <th key={col} className="py-2 pr-4">
                        {col}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {sizeChart.rows.map((row, idx) => (
                  <tr key={idx} className="border-b border-white/10 text-[#F5F0E7]">
                    {Object.values(row).map((val, cIdx) => (
                      <td key={cIdx} className="py-2.5 pr-4">
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'price' && priceSummary && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F0E7]">
                <TrendingDown className="h-4 w-4 text-[#D6C19A]" />
                {lang === 'bn' ? '৬ মাসের যাচাইকৃত মূল্য তালিকা' : 'Verified 6-Month Atelier Price Ledger'}
              </span>
              <span className="font-mono-tabular text-[#D6C19A] font-semibold">
                Low: ৳{priceSummary.lowestBdt.toLocaleString()} · High: ৳{priceSummary.highestBdt.toLocaleString()} · Avg: ৳{priceSummary.averageBdt.toLocaleString()}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {priceHistory.map((pt) => (
                <div key={pt.id} className="rounded border border-white/10 bg-[#0B0C0F] p-3 space-y-1">
                  <div className="font-mono-tabular text-[#D6C19A] font-semibold">
                    BDT {pt.price_bdt.toLocaleString()}
                  </div>
                  <div className="text-[#F5F0E7]">{lang === 'bn' ? pt.note_bn : pt.note}</div>
                  <div className="text-[10px] text-[#8E867B] font-mono-tabular">{pt.recorded_at.slice(0, 10)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              {reviews.length === 0 ? (
                <p className="text-xs text-[#C8B69E]">
                  {lang === 'bn' ? 'এখনো কোনো রিভিউ নেই।' : 'No verified reviews yet. Be the first to review this lot.'}
                </p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="rounded border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#F5F0E7]">{r.user_name}</span>
                      <span className="font-mono-tabular text-[#D6C19A]">{'★'.repeat(r.rating)}</span>
                    </div>
                    <p className="text-[#C8B69E] leading-relaxed">{r.comment}</p>
                    {r.verified_purchase === 1 && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#4CC38A]">
                        <Check className="h-3 w-3" /> Verified Buyer
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitReview} className="lg:col-span-5 rounded border border-white/10 bg-[#0B0C0F] p-4 space-y-3 text-xs">
              <h3 className="font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'আপনার মতামত লিখুন' : 'Write a Customer Review'}
              </h3>
              <input
                required
                value={revName}
                onChange={(e) => setRevName(e.target.value)}
                placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
              <select
                value={revRating}
                onChange={(e) => setRevRating(Number(e.target.value))}
                className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
              >
                <option value={5}>5 Stars — Excellent</option>
                <option value={4}>4 Stars — Very Good</option>
                <option value={3}>3 Stars — Good</option>
                <option value={2}>2 Stars — Fair</option>
                <option value={1}>1 Star — Poor</option>
              </select>
              <textarea
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder={lang === 'bn' ? 'কাপড়ের মান ও সাইজ সম্পর্কে লিখুন...' : 'Share thoughts on fabric GSM, fit & tailoring...'}
                className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
              {revMsg && <p className="text-[#4CC38A] font-medium">{revMsg}</p>}
              <button
                type="submit"
                className="w-full rounded bg-[#D6C19A] py-2 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
              >
                {lang === 'bn' ? 'রিভিউ জমা দিন' : 'Submit Review'}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Matching Looks / Bundle */}
      {looks.length > 0 && (
        <div className="rounded-lg border border-[#D6C19A]/45 bg-[#131418] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-[#D6C19A] font-semibold">
              {lang === 'bn' ? 'কমপ্লিট লুক বান্ডেল' : 'Complete Look Bundle'}
            </span>
            <h3 className="font-display text-xl text-[#F5F0E7]">
              {lang === 'bn' ? looks[0].title_bn : looks[0].title}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onAddLookBundle(looks[0])}
            className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn'
              ? `সম্পূর্ণ লুক যোগ করুন (${looks[0].bundle_discount_pct}% সাশ্রয়)`
              : `Add Full Bundle (Save ${looks[0].bundle_discount_pct}%)`}
          </button>
        </div>
      )}

      {/* Frequently Bought Together */}
      {frequentlyBought.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-medium text-[#F5F0E7]">
            {lang === 'bn' ? 'একসাথে মানানসই আইটেম' : 'Frequently Bought Together'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {frequentlyBought.map((item) => {
              const sz = (JSON.parse(item.sizes_json || '["M"]') as string[])[0] || 'M';
              const cl = (JSON.parse(item.colors_json || '["Black"]') as string[])[0] || 'Black';
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#131418] p-3"
                >
                  <img
                    src={resolveProductMedia(item.media_key)}
                    alt={item.name}
                    onClick={() => onNavigateProduct(item.slug)}
                    className="h-20 w-16 rounded object-cover shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => onNavigateProduct(item.slug)}
                      className="text-left text-xs font-semibold text-[#F5F0E7] hover:text-[#D6C19A] line-clamp-1 cursor-pointer"
                    >
                      {lang === 'bn' ? item.name_bn : item.name}
                    </button>
                    <div className="text-xs font-mono-tabular text-[#D6C19A] font-medium">
                      ৳{item.price_bdt.toLocaleString()}
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToBag(item, sz, cl)}
                      className="rounded border border-white/15 bg-[#1A1C22] px-2.5 py-1 text-[11px] font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                    >
                      + {lang === 'bn' ? 'যোগ করুন' : 'Add Pair'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-medium text-[#F5F0E7]">
            {lang === 'bn' ? 'সম্পর্কিত কালেকশন' : 'Related Export Pieces'}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {relatedProducts.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onNavigateProduct(rel.slug)}
                className="group overflow-hidden rounded-lg border border-white/10 bg-[#131418] text-left hover:border-[#D6C19A]/60 cursor-pointer"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#0B0C0F]">
                  <img
                    src={resolveProductMedia(rel.media_key)}
                    alt={lang === 'bn' ? rel.name_bn : rel.name}
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3 space-y-1">
                  <div className="text-xs font-medium text-[#F5F0E7] line-clamp-1">
                    {lang === 'bn' ? rel.name_bn : rel.name}
                  </div>
                  <div className="text-xs font-mono-tabular text-[#D6C19A] font-medium">
                    ৳{rel.price_bdt.toLocaleString()}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {sizeGuideOpen && (
        <SizeGuideModal
          open={sizeGuideOpen}
          lang={lang}
          initialCategory={product.category}
          department={product.department}
          productName={lang === 'bn' ? product.name_bn : product.name}
          availableSizes={sizes}
          selectedSize={selectedSize}
          productSizeChart={sizeChart}
          onSelectSize={(s) => {
            setSelectedSize(s);
            setSizeGuideOpen(false);
          }}
          onClose={() => setSizeGuideOpen(false)}
        />
      )}

      {/* Fullscreen High-Resolution Fabric Texture Inspector Modal */}
      {fullscreenInspectorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'ফুলস্ক্রিন ফ্যাব্রিক পরিদর্শক' : 'Fullscreen Fabric Inspector'}
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col animate-in fade-in duration-200"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#0A0B0D]/80">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#D6C19A]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'ম্যাক্রো ফ্যাব্রিক টেক্সচার পরীক্ষা' : 'Macro Fabric Weave & GSM Inspection'}</span>
                <span>•</span>
                <span className="text-[#F5F0E7] font-semibold">{product.fabric || 'Export Spec'}</span>
              </div>
              <h3 className="text-base font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? product.name_bn : product.name} ({product.sku})
              </h3>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-mono-tabular text-[#F5F0E7]">
                <ZoomIn className="h-3.5 w-3.5 text-[#D6C19A]" />
                <span>{zoomScale.toFixed(1)}x</span>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenInspectorOpen(false)}
                className="rounded-full border border-white/15 bg-white/10 p-2 text-[#F5F0E7] hover:bg-white/20 transition-colors cursor-pointer"
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Fullscreen Interactive Zoom Container */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Fullscreen fabric texture inspector view"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onDoubleClick={handleDoubleClick}
            className={`flex-1 relative overflow-hidden flex items-center justify-center select-none ${
              zoomScale > 1.05 ? (mouseDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
            }`}
          >
            <img
              src={resolveProductMedia(activeMediaKey || product.media_key)}
              alt={product.name}
              referrerPolicy="no-referrer"
              draggable={false}
              style={{
                transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                transformOrigin: 'center center',
                transition: isPinching || isDragging || mouseDragging ? 'none' : 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)',
              }}
              className="max-h-[82vh] max-w-[90vw] object-contain select-none pointer-events-none will-change-transform"
            />
          </div>

          {/* Modal Footer Controls */}
          <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-[#0A0B0D]/80">
            <span className="text-xs text-[#B8AA96]">
              {lang === 'bn'
                ? 'দুই আঙুলে পিঞ্চ বা ডাবল ক্লিক করে কাপড় জুম ও ড্র্যাগ করুন'
                : 'Pinch with 2 fingers or drag to inspect high-density yarn weave'}
            </span>

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 p-1.5">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomScale <= 1.05}
                className="rounded p-2 text-[#F5F0E7] hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <span className="font-mono-tabular text-xs font-bold text-[#D6C19A] px-2">
                {zoomScale.toFixed(1)}x
              </span>

              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomScale >= 3.5}
                className="rounded p-2 text-[#F5F0E7] hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              {zoomScale > 1.05 && (
                <button
                  type="button"
                  onClick={resetZoom}
                  className="rounded bg-[#D6C19A]/20 px-3 py-1.5 text-xs font-mono-tabular font-bold text-[#D6C19A] hover:bg-[#D6C19A]/30 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 inline mr-1" />
                  1.0x
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
