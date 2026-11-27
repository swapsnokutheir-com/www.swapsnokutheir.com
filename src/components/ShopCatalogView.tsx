import { useEffect, useState } from 'react';
import { Filter, GitCompareArrows, Heart, RotateCcw, Search, SlidersHorizontal, Star, UserCheck, X } from 'lucide-react';
import type { LeadershipProfile, Product, StoreCategory } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { useFirebase } from '../contexts/FirebaseContext';
import { BRAND_ORIGIN, trimSeoDescription, updatePageMeta } from '../lib/router';
import { OptimizedImage } from './OptimizedImage';

interface ShopCatalogViewProps {
  lang: Lang;
  categories: StoreCategory[];
  leadershipCards?: LeadershipProfile[];
  initialCategorySlug?: string;
  initialSearch?: string;
  initialFilter?: string;
  compareProducts: Product[];
  onToggleCompare: (product: Product) => void;
  onOpenCompareModal: () => void;
  onNavigateProduct: (slug: string) => void;
  onNavigateCategory: (slug: string) => void;
  onNavigateUrl?: (url: string) => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
}

const SIZE_OPTIONS = ['S', 'M', 'L', 'XL', 'XXL', '30', '32', '34', '36', '40', '41', '42', '43', 'One Size'];
const COLOR_OPTIONS = ['Black', 'Navy', 'Ivory', 'Olive', 'Charcoal', 'Khaki', 'Forest', 'Brown'];

export function ShopCatalogView({
  lang,
  categories,
  leadershipCards = [],
  initialCategorySlug = '',
  initialSearch = '',
  initialFilter = '',
  compareProducts,
  onToggleCompare,
  onOpenCompareModal,
  onNavigateProduct,
  onNavigateCategory,
  onNavigateUrl,
  onAddToBag,
}: ShopCatalogViewProps) {
  const { wishlistIds, toggleWishlist } = useFirebase();

  const [categorySlug, setCategorySlug] = useState(initialCategorySlug);
  const [search, setSearch] = useState(initialSearch);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountOnly, setDiscountOnly] = useState(initialFilter === 'discount');
  const [newArrivalsOnly, setNewArrivalsOnly] = useState(initialFilter === 'new');
  const [sortBy, setSortBy] = useState(initialFilter === 'bestsellers' ? 'popular' : 'featured');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setCategorySlug(initialCategorySlug);
    setPage(1);
  }, [initialCategorySlug]);

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    if (initialFilter === 'discount') {
      setDiscountOnly(true);
      setNewArrivalsOnly(false);
    } else if (initialFilter === 'new') {
      setNewArrivalsOnly(true);
      setDiscountOnly(false);
    } else if (initialFilter === 'bestsellers') {
      setSortBy('popular');
    }
  }, [initialFilter]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('limit', '12');
    params.set('page', String(page));
    params.set('sort', sortBy);
    if (categorySlug && categorySlug !== 'all') params.set('categorySlug', categorySlug);
    if (search.trim()) params.set('search', search.trim());
    if (minPrice.trim()) params.set('minPrice', minPrice.trim());
    if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
    if (selectedSize) params.set('size', selectedSize);
    if (selectedColor) params.set('color', selectedColor);
    if (inStockOnly) params.set('inStock', '1');
    if (discountOnly) params.set('discountOnly', '1');
    if (newArrivalsOnly) params.set('newArrivals', '1');

    fetch(`/api/v1/products?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(Array.isArray(d.items) ? d.items : []);
        setTotal(Number(d.pagination?.total || 0));
        setTotalPages(Number(d.pagination?.totalPages || 1));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [categorySlug, search, minPrice, maxPrice, selectedSize, selectedColor, inStockOnly, discountOnly, newArrivalsOnly, sortBy, page]);

  const activeCategoryObj = categories.find((c) => c.slug === categorySlug);

  useEffect(() => {
    if (loading) return;
    const isCategoryRoute = Boolean(categorySlug && categorySlug !== 'all' && activeCategoryObj);
    const catNameEn = activeCategoryObj?.name_en || (categorySlug === 'all' ? 'All Collections' : 'Export Apparel & Luxury Catalog');
    const catNameBn = activeCategoryObj?.name_bn || 'এক্সপোর্ট ও প্রিমিয়াম কালেকশন';
    const rawDesc = isCategoryRoute
      ? (lang === 'bn'
          ? activeCategoryObj?.description_bn || activeCategoryObj?.description_en
          : activeCategoryObj?.description_en || activeCategoryObj?.description_bn) || ''
      : lang === 'bn'
      ? 'রেডবাড ইন্টারন্যাশনালের AQL 2.5 যাচাইকৃত এক্সপোর্ট গার্মেন্টস, পাঞ্জাবি, টেইলারিং ও লাইফস্টাইল পণ্য — সারাদেশে ক্যাশ অন ডেলিভারি।'
      : 'Browse verified post-shipment export garments, tailoring, knitwear, Panjabi & leather footwear across Bangladesh.';

    const canonicalPath =
      categorySlug && categorySlug !== ''
        ? `/category/${encodeURIComponent(categorySlug)}`
        : '/shop';
    const title = isCategoryRoute
      ? `${catNameEn} (${catNameBn}) — SWAPNO KUTHEIR | স্বপ্ন কুঠির`
      : 'Shop Verified Export Menswear & Luxury Craft — SWAPNO KUTHEIR | স্বপ্ন কুঠির';
    const description = trimSeoDescription(
      `${rawDesc}${total > 0 ? ` (${total} curated pieces available)` : ''}`
    );

    updatePageMeta({
      title,
      description,
      canonicalPath,
      ogImage: activeCategoryObj ? resolveProductMedia(activeCategoryObj.media_key) : undefined,
      keywords: `${catNameEn}, ${catNameBn}, Swapno Kutheir, স্বপ্ন কুঠির, export quality Bangladesh`,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'CollectionPage',
            name: `${catNameEn} · ${catNameBn}`,
            description,
            url: `${BRAND_ORIGIN}${canonicalPath}`,
            numberOfItems: total,
            isPartOf: { '@id': `${BRAND_ORIGIN}/#website` },
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: items.length,
              itemListElement: items.slice(0, 12).map((item, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: item.name,
                url: `${BRAND_ORIGIN}/product/${encodeURIComponent(item.slug)}`,
              })),
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${BRAND_ORIGIN}/` },
              { '@type': 'ListItem', position: 2, name: 'Shop', item: `${BRAND_ORIGIN}/shop` },
              ...(isCategoryRoute
                ? [
                    {
                      '@type': 'ListItem',
                      position: 3,
                      name: catNameEn,
                      item: `${BRAND_ORIGIN}${canonicalPath}`,
                    },
                  ]
                : []),
            ],
          },
        ],
      },
    });
  }, [loading, categorySlug, activeCategoryObj, items, total, lang]);

  const resetAllFilters = () => {
    setSearch('');
    setMinPrice('');
    setMaxPrice('');
    setSelectedSize('');
    setSelectedColor('');
    setInStockOnly(false);
    setDiscountOnly(false);
    setNewArrivalsOnly(false);
    setSortBy('featured');
    setPage(1);
    onNavigateCategory('all');
  };

  const filterSidebarContent = (
    <div className="space-y-5 text-xs">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#F5F0E7]">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#D6C19A]" />
          {lang === 'bn' ? 'ফিল্টারসমূহ' : 'Refine Collection'}
        </span>
        <button
          type="button"
          onClick={resetAllFilters}
          className="inline-flex items-center gap-1 text-[11px] text-[#C8B69E] hover:text-[#F5F0E7] cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          {lang === 'bn' ? 'রিসেট' : 'Reset'}
        </button>
      </div>

      {/* Price Range */}
      <div className="space-y-2">
        <span className="block font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'মূল্য পরিসীমা (BDT)' : 'Price Range (BDT)'}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            placeholder={lang === 'bn' ? 'সর্বনিম্ন' : 'Min'}
            className="w-full rounded border border-white/15 bg-[#0B0C0F] px-2.5 py-1.5 font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            placeholder={lang === 'bn' ? 'সর্বোচ্চ' : 'Max'}
            className="w-full rounded border border-white/15 bg-[#0B0C0F] px-2.5 py-1.5 font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {[
            { label: '< 2,500', min: '', max: '2500' },
            { label: '2,500–6,000', min: '2500', max: '6000' },
            { label: '6,000+', min: '6000', max: '' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMinPrice(preset.min);
                setMaxPrice(preset.max);
                setPage(1);
              }}
              className={`rounded border px-2 py-1 font-mono-tabular text-[11px] cursor-pointer transition-colors ${
                minPrice === preset.min && maxPrice === preset.max
                  ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                  : 'border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sizes */}
      <div className="space-y-2 border-t border-white/10 pt-4">
        <span className="block font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'সাইজ' : 'Size'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {SIZE_OPTIONS.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => {
                setSelectedSize((prev) => (prev === sz ? '' : sz));
                setPage(1);
              }}
              className={`rounded border px-2 py-1 font-mono-tabular text-[11px] transition-colors cursor-pointer ${
                selectedSize === sz
                  ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                  : 'border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
              }`}
            >
              {sz}
            </button>
          ))}
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-2 border-t border-white/10 pt-4">
        <span className="block font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'রঙ' : 'Color Shade'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {COLOR_OPTIONS.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => {
                setSelectedColor((prev) => (prev === col ? '' : col));
                setPage(1);
              }}
              className={`rounded border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                selectedColor === col
                  ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                  : 'border-white/15 bg-[#0B0C0F] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
              }`}
            >
              {col}
            </button>
          ))}
        </div>
      </div>

      {/* Availability & Campaign Flags */}
      <div className="space-y-2.5 border-t border-white/10 pt-4">
        <span className="block font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'স্টক ও অফার' : 'Availability & Highlights'}
        </span>
        <label className="flex items-center gap-2 cursor-pointer text-[#C8B69E] hover:text-[#F5F0E7]">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#D6C19A]"
          />
          <span>{lang === 'bn' ? 'শুধুমাত্র স্টকে আছে' : 'In Stock Only'}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-[#C8B69E] hover:text-[#F5F0E7]">
          <input
            type="checkbox"
            checked={discountOnly}
            onChange={(e) => {
              setDiscountOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#D6C19A]"
          />
          <span>{lang === 'bn' ? 'ডিসকাউন্ট ও বিশেষ ছাড়' : 'On Sale / Discounted'}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-[#C8B69E] hover:text-[#F5F0E7]">
          <input
            type="checkbox"
            checked={newArrivalsOnly}
            onChange={(e) => {
              setNewArrivalsOnly(e.target.checked);
              setPage(1);
            }}
            className="accent-[#D6C19A]"
          />
          <span>{lang === 'bn' ? 'নতুন কালেকশন (New Arrivals)' : 'New Arrivals'}</span>
        </label>
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header & Search / Sort Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#D6C19A]">
            {lang === 'bn' ? 'স্বপ্নকুঠির ক্যাটালগ' : 'Swapno Kutheir Catalogue'}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
            {activeCategoryObj
              ? lang === 'bn'
                ? activeCategoryObj.name_bn
                : activeCategoryObj.name_en
              : lang === 'bn'
              ? 'সকল এক্সপোর্ট কালেকশন'
              : 'All Export-Grade Collections'}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#C8B69E]">
            {activeCategoryObj
              ? lang === 'bn'
                ? activeCategoryObj.description_bn
                : activeCategoryObj.description_en
              : lang === 'bn'
              ? `রেডবাড ইন্টারন্যাশনালের পোস্ট-শিপমেন্ট অরিজিনাল এক্সপোর্ট সারপ্লাস (ব্র্যান্ড-সুরক্ষিত) ও ঐতিহ্যবাহী পোশাক — মোট ${total}টি আইটেম`
              : `Redbud International verified post-shipment export surplus & heritage garments — ${total} item(s) matched`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:flex-none sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8E867B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={lang === 'bn' ? 'নাম, ফেব্রিক বা SKU...' : 'Filter by keyword, GSM...'}
              className="w-full rounded-md border border-white/15 bg-[#131418] pl-9 pr-3 py-2 text-xs text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            aria-label={lang === 'bn' ? 'সাজানোর ধরন' : 'Sort products'}
            className="rounded-md border border-white/15 bg-[#131418] px-3 py-2 text-xs text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
          >
            <option value="featured">{lang === 'bn' ? 'ফিচার্ড প্রথম' : 'Featured'}</option>
            <option value="newest">{lang === 'bn' ? 'নতুন কালেকশন' : 'Newest Arrivals'}</option>
            <option value="popular">{lang === 'bn' ? 'সর্বাধিক বিক্রিত' : 'Best Selling'}</option>
            <option value="price_asc">{lang === 'bn' ? 'কম থেকে বেশি দাম' : 'Price: Low to High'}</option>
            <option value="price_desc">{lang === 'bn' ? 'বেশি থেকে কম দাম' : 'Price: High to Low'}</option>
            <option value="rating">{lang === 'bn' ? 'সর্বোচ্চ রেটিং' : 'Top Rated'}</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#131418] px-3 py-2 text-xs font-medium text-[#F5F0E7]"
          >
            <Filter className="h-3.5 w-3.5 text-[#D6C19A]" />
            <span>{lang === 'bn' ? 'ফিল্টার' : 'Filters'}</span>
          </button>
        </div>
      </div>

      {/* Category Navigation Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onNavigateCategory('all');
            setPage(1);
          }}
          className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            !categorySlug || categorySlug === 'all'
              ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
              : 'border-white/15 bg-[#131418] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
          }`}
        >
          {lang === 'bn' ? 'সবগুলো' : 'All'}
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => {
              onNavigateCategory(cat.slug);
              setPage(1);
            }}
            className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              categorySlug === cat.slug
                ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                : 'border-white/15 bg-[#131418] text-[#C8B69E] hover:border-[#D6C19A]/50 hover:text-[#F5F0E7]'
            }`}
          >
            {lang === 'bn' ? cat.name_bn : cat.name_en}
          </button>
        ))}
      </div>

      {/* Compare Tray */}
      {compareProducts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D6C19A]/45 bg-[#131418] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-[#D6C19A]" />
            <span className="font-medium text-[#F5F0E7]">
              {lang === 'bn' ? `তুলনা (${compareProducts.length}/৩):` : `Compare (${compareProducts.length}/3):`}
            </span>
            {compareProducts.map((cp) => (
              <span
                key={cp.id}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#1A1C22] px-2 py-0.5 text-[#F5F0E7]"
              >
                <span className="max-w-[120px] truncate">{lang === 'bn' ? cp.name_bn : cp.name}</span>
                <button type="button" onClick={() => onToggleCompare(cp)} className="text-[#C8B69E] hover:text-[#F5F0E7] cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenCompareModal}
            disabled={compareProducts.length < 2}
            className="rounded bg-[#D6C19A] px-3 py-1.5 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {lang === 'bn' ? 'তুলনা দেখুন' : 'Compare Now'}
          </button>
        </div>
      )}

      {/* Main Split: Facet Sidebar + Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside
          className={`lg:col-span-3 rounded-lg border border-white/10 bg-[#131418] p-5 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          {filterSidebarContent}
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {(() => {
            const q = search.trim().toLowerCase();
            if (q.length < 2 || !onNavigateUrl) return null;
            const profiles =
              leadershipCards.length > 0
                ? leadershipCards
                : [
                    {
                      id: 'ldr_chairman',
                      slug: 'chairman' as const,
                      name: 'Sumon Hossain',
                      designation: 'Chairman',
                      direct_phone: '',
                      whatsapp_number: '',
                      email: '',
                      website_url: 'https://swapsnokutheir.com',
                      office_address: '',
                      bio_en: 'Founder & Chairman — Swapno Kutheir',
                      bio_bn: 'প্রতিষ্ঠাতা ও চেয়ারম্যান — স্বপ্ন কুঠির',
                      photo_data_url: null,
                      social_links_json: '{}',
                      active: 1,
                    },
                    {
                      id: 'ldr_md',
                      slug: 'managing-director' as const,
                      name: 'Emon Sheikh',
                      designation: 'Managing Director',
                      direct_phone: '',
                      whatsapp_number: '',
                      email: '',
                      website_url: 'https://swapsnokutheir.com',
                      office_address: '',
                      bio_en: 'Managing Director — Swapno Kutheir',
                      bio_bn: 'ম্যানেজিং ডিরেক্টর — স্বপ্ন কুঠির',
                      photo_data_url: null,
                      social_links_json: '{}',
                      active: 1,
                    },
                  ];
            const matches = profiles.filter((ldr) => {
              const keys =
                ldr.slug === 'chairman'
                  ? 'chairman founder sumon visiting card চেয়ারম্যান প্রতিষ্ঠাতা সুমন ভিজিটিং কার্ড'
                  : 'managing director md emon visiting card ম্যানেজিং ডিরেক্টর ইমন ভিজিটিং কার্ড';
              return `${ldr.name} ${ldr.designation} ${keys}`.toLowerCase().includes(q);
            });
            if (matches.length === 0) return null;
            return (
              <div className="rounded-xl border border-[#D6C19A]/45 bg-gradient-to-br from-[#17243A] to-[#0F1A2C] p-5 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D6C19A]">
                  {lang === 'bn'
                    ? 'অফিসিয়াল লিডারশিপ প্রোফাইল ও ডিজিটাল ভিজিটিং কার্ড'
                    : 'OFFICIAL LEADERSHIP PROFILE & DIGITAL VISITING CARD'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {matches.map((ldr) => (
                    <div
                      key={ldr.slug}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/12 bg-[#0F1A2C]/90 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#D6C19A]">
                          {ldr.designation}
                        </div>
                        <div className="truncate text-sm font-semibold text-[#F7F5F0]">{ldr.name}</div>
                        <div className="text-[11px] text-[#B8AA96]">
                          {lang === 'bn' ? 'স্বপ্ন কুঠির অফিশিয়াল ভিজিটিং কার্ড' : 'Official Visiting Card'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateUrl(`/${ldr.slug}`)}
                        className="inline-flex items-center gap-1.5 rounded bg-[#D6C19A] px-3 py-2 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        {lang === 'bn' ? 'ভিজিটিং কার্ড' : 'Open Card'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-[400px] rounded-lg border border-white/10 bg-[#131418]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#131418] p-10 text-center space-y-3">
              <p className="text-sm text-[#C8B69E]">
                {lang === 'bn'
                  ? 'এই ফিল্টার অনুযায়ী কোনো পোশাক পাওয়া যায়নি।'
                  : 'No garments match the current filter selection.'}
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
              >
                {lang === 'bn' ? 'সব ফিল্টার রিসেট করুন' : 'Reset All Filters'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {items.map((product) => {
                const sizes = JSON.parse(product.sizes_json || '["M"]') as string[];
                const colors = JSON.parse(product.colors_json || '["Black"]') as string[];
                const wished = wishlistIds.has(product.id);
                const compared = compareProducts.some((c) => c.id === product.id);
                const avgRating = Number(product.avg_rating || 0);
                const revCount = Number(product.review_count || 0);

                return (
                  <article
                    key={product.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-lg border border-white/10 bg-[#131418] transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#D6C19A]/45"
                  >
                    <div>
                      <OptimizedImage
                        src={resolveProductMedia(product.media_key)}
                        alt={lang === 'bn' ? product.name_bn : product.name}
                        aspectRatio="4/3"
                        onClick={() => onNavigateProduct(product.slug)}
                        containerClassName="cursor-pointer"
                        className="transition-transform duration-300 group-hover:scale-105"
                      >
                        {product.discount_pct > 0 && (
                          <span className="absolute top-3 left-3 z-10 rounded bg-[#0A0B0D]/90 border border-[#D6C19A]/40 px-2 py-0.5 text-[11px] font-semibold font-mono-tabular text-[#D6C19A] shadow-md">
                            -{product.discount_pct}%
                          </span>
                        )}
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleCompare(product);
                            }}
                            aria-label="Compare product"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded border transition-colors cursor-pointer shadow-md ${
                              compared
                                ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D]'
                                : 'border-white/20 bg-[#0A0B0D]/80 text-[#F5F0E7] hover:border-[#D6C19A]'
                            }`}
                          >
                            <GitCompareArrows className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleWishlist(product);
                            }}
                            aria-label="Wishlist"
                            className={`inline-flex h-8 w-8 items-center justify-center rounded border transition-colors cursor-pointer shadow-md ${
                              wished
                                ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D]'
                                : 'border-white/20 bg-[#0A0B0D]/80 text-[#F5F0E7] hover:border-[#D6C19A]'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${wished ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </OptimizedImage>

                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#C8B69E]">
                          <span className="uppercase tracking-wider truncate">{product.category}</span>
                          {avgRating > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#D6C19A] font-mono-tabular shrink-0 font-medium">
                              <Star className="h-3 w-3 fill-[#D6C19A] text-[#D6C19A]" />
                              {avgRating} ({revCount})
                            </span>
                          )}
                        </div>

                        <h2
                          onClick={() => onNavigateProduct(product.slug)}
                          className="font-display text-lg font-medium text-[#F5F0E7] leading-snug cursor-pointer hover:text-[#D6C19A] transition-colors line-clamp-2"
                        >
                          {lang === 'bn' ? product.name_bn : product.name}
                        </h2>

                        <p className="text-xs text-[#C8B69E] line-clamp-1">{product.fabric}</p>
                      </div>
                    </div>

                    <div className="border-t border-white/10 px-4 py-3 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-tabular text-base font-semibold text-[#F5F0E7]">
                          ৳{product.price_bdt.toLocaleString()}
                        </span>
                        {product.compare_at_bdt && product.compare_at_bdt > product.price_bdt && (
                          <span className="ml-2 font-mono-tabular text-xs text-[#8E867B] line-through">
                            ৳{product.compare_at_bdt.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={product.stock_qty <= 0}
                        onClick={() => onAddToBag(product, sizes[0] || 'M', colors[0] || 'Obsidian')}
                        className="rounded bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {product.stock_qty > 0
                          ? lang === 'bn'
                            ? 'ব্যাগে যোগ'
                            : 'Add to Bag'
                          : lang === 'bn'
                          ? 'স্টক শেষ'
                          : 'Sold Out'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs text-[#F5F0E7] disabled:opacity-40 cursor-pointer hover:border-[#D6C19A]"
              >
                {lang === 'bn' ? 'পূর্ববর্তী' : 'Previous'}
              </button>
              <span className="text-xs font-mono-tabular text-[#C8B69E]">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-white/15 bg-[#131418] px-3 py-1.5 text-xs text-[#F5F0E7] disabled:opacity-40 cursor-pointer hover:border-[#D6C19A]"
              >
                {lang === 'bn' ? 'পরবর্তী' : 'Next'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
