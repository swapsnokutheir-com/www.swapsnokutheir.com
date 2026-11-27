import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Clock,
  Heart,
  Layers,
  Megaphone,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { Navbar } from './components/Navbar';
import { PromoBanner } from './components/PromoBanner';
import { OptimizedImage } from './components/OptimizedImage';
import { CinematicHero } from './components/CinematicHero';
import { LizaHomeSection } from './components/LizaHomeSection';
import { ShopCatalogView } from './components/ShopCatalogView';
import { ProductDetailView } from './components/ProductDetailView';
import { CartCheckoutView } from './components/CartCheckoutView';
import { SellerDashboardPage } from './components/SellerDashboardPage';
import { AffiliateDashboardPage } from './components/AffiliateDashboardPage';
import { PolicyPages, type PolicyPageKind } from './components/PolicyPages';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProductCompareModal } from './components/ProductCompareModal';
import { TryOnStudio } from './components/TryOnStudio';
import { LizaConcierge } from './components/LizaConcierge';
import { CartDrawer } from './components/CartDrawer';
import { WishlistDrawer } from './components/WishlistDrawer';
import { ProductComparisonModal } from './components/ProductComparisonModal';
import { AccountPartnerModal } from './components/AccountPartnerModal';
import { AstraAdminCenter } from './components/AstraAdminCenter';
import { PipelineDiagnosticPage } from './components/PipelineDiagnosticPage';
import { OrderTracking } from './components/OrderTracking';
import { NewsletterSubscription } from './components/NewsletterSubscription';
import { ExitIntentNewsletterModal } from './components/ExitIntentNewsletterModal';
import { WishlistToast } from './components/WishlistToast';
import { BrandMark } from './components/BrandMark';
import { HomeGlassWatermark } from './components/HomeGlassWatermark';
import { BrandKitView } from './components/BrandKitView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LoyaltyPointsWidget } from './components/LoyaltyPointsWidget';
import { FloatingCommsBar } from './components/FloatingCommsBar';
import { QuickTrackModal } from './components/QuickTrackModal';
import { DigitalBusinessCardPage } from './components/DigitalBusinessCardPage';
import { EarnPointsAnimation } from './components/EarnPointsAnimation';
import { CustomerMembershipDashboard } from './components/CustomerMembershipDashboard';
import { MemberVerificationPage } from './components/MemberVerificationPage';
import { UserManualPage } from './components/UserManualPage';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { useFirebase } from './contexts/FirebaseContext';
import { COPY, type Lang } from './data/i18n';
import { resolveProductMedia } from './data/media';
import { dispatchStorefrontPipelineEvent, useAstraPipelineBridge } from './lib/astraPipeline';
import {
  BRAND_ORIGIN,
  navigateTo,
  trimSeoDescription,
  updatePageMeta,
  useRoute,
} from './lib/router';
import type {
  CartItem,
  CinematicCampaign,
  LeadershipProfile,
  LisaPublicConfig,
  LookBundle,
  Product,
  PublicSocialLink,
  SiteAnnouncement,
  StoreCategory,
  UserProfile,
} from './types/commerce';

interface StorefrontCampaign {
  id: string;
  channel: string;
  product_id: string | null;
  lang: string;
  title: string;
  caption: string;
  hashtags: string;
  cta: string;
  visual_brief: string;
  media_key?: string | null;
  media_data_url?: string | null;
  status: string;
  created_at: string;
  product_slug?: string | null;
  product_name?: string | null;
  product_price_bdt?: number | null;
  product_media_key?: string | null;
  product_stock_qty?: number | null;
}

const POLICY_ROUTES: PolicyPageKind[] = [
  'about',
  'contact',
  'faq',
  'shipping-policy',
  'returns-refund',
  'privacy-policy',
  'terms',
];

export default function App() {
  const route = useRoute();

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const stored = localStorage.getItem('sk_lang');
      if (stored === 'en' || stored === 'bn') return stored;
    } catch {
      // ignore storage access issue
    }
    return 'bn';
  });

  const handleToggleLang = useCallback((nextLang: Lang) => {
    setLang(nextLang);
    try {
      localStorage.setItem('sk_lang', nextLang);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // Dynamic Storefront CMS state
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [cinematicCampaigns, setCinematicCampaigns] = useState<CinematicCampaign[]>([]);
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [seoSettings, setSeoSettings] = useState<Record<string, string>>({});
  const [socialLinks, setSocialLinks] = useState<PublicSocialLink[]>([]);
  const [leadershipCards, setLeadershipCards] = useState<LeadershipProfile[]>([]);
  const [lisaConfig, setLisaConfig] = useState<LisaPublicConfig | undefined>(undefined);
  const [mapsApiKey, setMapsApiKey] = useState<string>('');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const [paymentGateways, setPaymentGateways] = useState<{
    cod: string;
    sslcommerz: string;
    bkash: string;
    nagad: string;
  }>({ cod: 'active', sslcommerz: 'requires_credentials', bkash: 'requires_credentials', nagad: 'requires_credentials' });

  // Catalogue, Looks & Social Drops
  const [allMenProducts, setAllMenProducts] = useState<Product[]>([]);
  const [looks, setLooks] = useState<LookBundle[]>([]);
  const [campaigns, setCampaigns] = useState<StorefrontCampaign[]>([]);
  const [campaignFilter, setCampaignFilter] = useState<string>('all');
  const [loadingFeatured, setLoadingFeatured] = useState<boolean>(true);

  // Overlays & Modals
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [compareItems, setCompareItems] = useState<Product[]>([]);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [compareNotice, setCompareNotice] = useState<string>('');
  const [tryOnInitialProduct, setTryOnInitialProduct] = useState<Product | null>(null);
  const [lizaOpen, setLizaOpen] = useState<boolean>(false);
  const [lizaInitialPrompt, setLizaInitialPrompt] = useState<string | null>(null);
  const [lizaAutoVoice, setLizaAutoVoice] = useState<boolean>(false);
  const [bagOpen, setBagOpen] = useState<boolean>(false);
  const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState<boolean>(false);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);
  const [compareProducts, setCompareProducts] = useState<Product[]>([]);
  const [accountOpen, setAccountOpen] = useState<boolean>(false);
  const [quickTrackOpen, setQuickTrackOpen] = useState<boolean>(false);
  const [accountTab, setAccountTab] = useState<'account' | 'wishlist'>('account');

  const [bag, setBag] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('sk_bag');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>(() => {
    try {
      const saved = sessionStorage.getItem('sk_recently_viewed');
      return saved ? (JSON.parse(saved) as Product[]) : [];
    } catch {
      return [];
    }
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pointsToast, setPointsToast] = useState<{
    eventId: number;
    itemName: string;
    earnedPoints: number;
    previousBalance: number;
    bagProjectedPoints: number;
    earnRatePct: number;
    isGuest: boolean;
  } | null>(null);
  const [refCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return params.get('ref')?.toUpperCase() || '';
  });

  const { firebaseUser, wishlist, wishlistIds, toggleWishlist, removeWishlistItem, clearWishlist } = useFirebase();
  const t = COPY[lang];

  // Handle legacy hash deep-links gracefully (#astra -> /admin, #track -> /track-order)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash === '#astra') {
      navigateTo('/admin', { replace: true });
    } else if (window.location.hash === '#track') {
      navigateTo('/track-order', { replace: true });
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('sk_bag', JSON.stringify(bag));
  }, [bag]);

  useEffect(() => {
    try {
      sessionStorage.setItem('sk_recently_viewed', JSON.stringify(recentlyViewed));
    } catch {
      // ignore storage quota issues
    }
  }, [recentlyViewed]);

  const recordRecentlyViewed = useCallback((prod: Product) => {
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((item) => item.id !== prod.id);
      return [prod, ...filtered].slice(0, 6);
    });
  }, []);

  const loadHomeConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/storefront/home-config');
      if (!res.ok) return;
      const data = await res.json();
      setAnnouncement(data.announcement || null);
      setCinematicCampaigns(Array.isArray(data.cinematicCampaigns) ? data.cinematicCampaigns : []);
      setCategories(Array.isArray(data.categories) ? data.categories : []);
      if (data.seoSettings) {
        setSeoSettings(data.seoSettings);
      }
      if (Array.isArray(data.socialLinks)) {
        setSocialLinks(data.socialLinks);
      }
      if (Array.isArray(data.leadershipCards)) {
        setLeadershipCards(data.leadershipCards);
      }
      if (data.lisaConfig) {
        setLisaConfig(data.lisaConfig);
      }
      if (typeof data.mapsApiKey === 'string') {
        setMapsApiKey(data.mapsApiKey);
      }
      if (data.paymentGateways) {
        setPaymentGateways(data.paymentGateways);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const loadFeaturedCatalogue = useCallback(async () => {
    setLoadingFeatured(true);
    try {
      const res = await fetch('/api/v1/products?limit=24&sort=featured');
      if (res.ok) {
        const d = await res.json();
        setAllMenProducts(d.items || []);
      }
    } catch {
      // ignore
    } finally {
      setLoadingFeatured(false);
    }
  }, []);

  const loadCampaigns = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/storefront/campaigns');
      if (!res.ok) return;
      const data = await res.json();
      setCampaigns(data.campaigns || []);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    fetch('/api/v1/auth/me')
      .then((r) => r.json())
      .then((d) => setUser(d.user || null))
      .catch(() => {});

    fetch('/api/v1/looks')
      .then((r) => r.json())
      .then((d) => setLooks(d.looks || []))
      .catch(() => {});

    void loadHomeConfig();
    void loadFeaturedCatalogue();
    void loadCampaigns();
  }, [loadHomeConfig, loadFeaturedCatalogue, loadCampaigns]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Dynamic Route Document Title, Meta Description & Structured Data
  useEffect(() => {
    const baseTitle =
      seoSettings.seo_title ||
      seoSettings.meta_title_en ||
      'SWAPNO KUTHEIR | স্বপ্ন কুঠির — Official Export Luxury Apparel & Lifestyle Store';
    const baseDesc = trimSeoDescription(
      seoSettings.seo_description ||
        seoSettings.meta_description_en ||
        'Swapno Kutheir (স্বপ্ন কুঠির · swapsnokutheir.com) — Post-shipment AQL 2.5 verified export apparel, executive menswear, footwear, LIZA Concierge & 64-district COD.'
    );
    const baseKeywords =
      seoSettings.seo_keywords ||
      'Swapno Kutheir, স্বপ্ন কুঠির, swapsnokutheir.com, Redbud International, export garments Bangladesh, luxury menswear Dhaka';

    // Product detail view injects full Schema.org Product & OG metadata once the product loads;
    // still provide an immediate slug-based title/canonical before fetch resolves.
    if (route.name === 'category') {
      const slug = route.params.slug || '';
      const matchedCat = categories.find((c) => c.slug === slug);
      if (slug === 'all' || !matchedCat) {
        const allTitle =
          lang === 'bn'
            ? 'সকল এক্সপোর্ট ও প্রিমিয়াম কালেকশন — SWAPNO KUTHEIR | স্বপ্ন কুঠির'
            : 'All Luxury & Export Collections — SWAPNO KUTHEIR | স্বপ্ন কুঠির';
        const allDesc = trimSeoDescription(
          lang === 'bn'
            ? 'স্বপ্ন কুঠিরের শিপমেন্ট-পরবর্তী যাচাইকৃত এক্সপোর্ট গার্মেন্টস, পাঞ্জাবি, টেইলারিং এবং ফুটওয়্যার কালেকশন দেখুন — সারাদেশে ক্যাশ অন ডেলিভারি।'
            : 'Browse every verified post-shipment export garment, tailoring piece, footwear & accessory crafted by Swapno Kutheir & Redbud International.'
        );
        updatePageMeta({
          title: allTitle,
          description: allDesc,
          canonicalPath: route.pathname,
          keywords: `${slug}, ${baseKeywords}`,
          schemaJson: {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: allTitle,
            description: allDesc,
            url: `${BRAND_ORIGIN}${route.pathname}`,
            isPartOf: { '@id': `${BRAND_ORIGIN}/#website` },
          },
        });
        return;
      }

      const catPrimaryDesc =
        lang === 'bn'
          ? matchedCat.description_bn || matchedCat.description_en
          : matchedCat.description_en || matchedCat.description_bn;
      const catTitle = `${matchedCat.name_en} (${matchedCat.name_bn}) — SWAPNO KUTHEIR | স্বপ্ন কুঠির`;
      const catDesc = trimSeoDescription(
        `${catPrimaryDesc} · ${
          lang === 'bn'
            ? 'যাচাইকৃত এক্সপোর্ট কোয়ালিটি ও ৬৪ জেলায় ক্যাশ অন ডেলিভারি।'
            : 'Verified AQL 2.5 export apparel & 64-district Cash on Delivery by Swapno Kutheir.'
        }`
      );
      const catImage = resolveProductMedia(matchedCat.media_key);
      const canonicalUrl = `${BRAND_ORIGIN}/category/${encodeURIComponent(matchedCat.slug)}`;

      updatePageMeta({
        title: catTitle,
        description: catDesc,
        canonicalPath: `/category/${encodeURIComponent(matchedCat.slug)}`,
        ogImage: catImage,
        keywords: `${matchedCat.name_en}, ${matchedCat.name_bn}, ${baseKeywords}`,
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              name: `${matchedCat.name_en} (${matchedCat.name_bn})`,
              description: catDesc,
              url: canonicalUrl,
              image: catImage,
              isPartOf: { '@id': `${BRAND_ORIGIN}/#website` },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${BRAND_ORIGIN}/` },
                { '@type': 'ListItem', position: 2, name: 'Shop', item: `${BRAND_ORIGIN}/shop` },
                { '@type': 'ListItem', position: 3, name: matchedCat.name_en, item: canonicalUrl },
              ],
            },
          ],
        },
      });
      return;
    }

    if (route.name === 'about') {
      const aboutTitle = 'About Swapno Kutheir | স্বপ্ন কুঠির — Institutional Profile & Redbud International';
      const aboutDesc = trimSeoDescription(
        'Corporate profile of Swapno Kutheir (স্বপ্ন কুঠির) & Redbud International Export House — Faridpur HQ, AQL 2.5 inspection, leadership & 64-district service.'
      );
      updatePageMeta({
        title: aboutTitle,
        description: aboutDesc,
        canonicalPath: '/about',
        keywords: `About Swapno Kutheir, Redbud International, Sumon Hossain, Emon Sheikh, ${baseKeywords}`,
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: aboutTitle,
          description: aboutDesc,
          url: `${BRAND_ORIGIN}/about`,
          mainEntity: { '@id': `${BRAND_ORIGIN}/#organization` },
        },
      });
      return;
    }

    if (route.name === 'chairman' || route.name === 'managing-director') {
      const isChairman = route.name === 'chairman';
      const personName = isChairman ? 'Sumon Hossain' : 'Emon Sheikh';
      const roleTitle = isChairman ? 'Chairman' : 'Managing Director';
      const profTitle = `${personName} · ${roleTitle} — SWAPNO KUTHEIR | স্বপ্ন কুঠির`;
      const profDesc = trimSeoDescription(
        `Official executive profile and verified business credentials of ${personName}, ${roleTitle} of Swapno Kutheir (স্বপ্ন কুঠির) & Redbud International.`
      );
      updatePageMeta({
        title: profTitle,
        description: profDesc,
        canonicalPath: route.pathname,
        ogType: 'profile',
        keywords: `${personName}, ${roleTitle}, ${baseKeywords}`,
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: `${BRAND_ORIGIN}${route.pathname}`,
          mainEntity: {
            '@type': 'Person',
            name: personName,
            jobTitle: roleTitle,
            worksFor: { '@id': `${BRAND_ORIGIN}/#organization` },
          },
        },
      });
      return;
    }

    const titleByRoute: Record<string, string> = {
      home: baseTitle,
      shop: 'Shop Verified Export Menswear & Luxury Craft — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      product: `${(route.params.slug || 'Garment').replace(/-/g, ' ')} — SWAPNO KUTHEIR | স্বপ্ন কুঠির`,
      tryon: 'AI Virtual Try-On Studio — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      cart: 'Shopping Bag — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      checkout: 'Secure Checkout — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      'order-success': 'Order Confirmed — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      'track-order': 'Track Order & Courier — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      account: 'Account & Wishlist — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      seller: 'Seller Marketplace Portal — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      affiliate: 'Affiliate Partner Portal — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      contact: 'Contact & Corporate Office HQ — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      faq: 'Frequently Asked Questions — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      'shipping-policy': 'Shipping & Nationwide Delivery Policy — SWAPNO KUTHEIR',
      'returns-refund': '7-Day Returns & Exchange Policy — SWAPNO KUTHEIR',
      'privacy-policy': 'Privacy & AI Security Policy — SWAPNO KUTHEIR',
      terms: 'Terms & Marketplace Governance — SWAPNO KUTHEIR',
      'brand-kit': 'Official Brand Kit & Identity Guidelines — SWAPNO KUTHEIR',
      'verify-member': 'Digital Membership QR Verification — SWAPNO KUTHEIR',
      'user-manual': 'User Manual & Setup Checklist — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      'admin-pipeline-test': 'Astra Pipeline Diagnostic — SWAPNO KUTHEIR',
      admin: 'Astra Control Center — SWAPNO KUTHEIR',
    };

    const descByRoute: Record<string, string> = {
      shop: 'Explore verified post-shipment export Supima tees, executive shirts, Merino knitwear, Panjabi & leather footwear across all 64 districts.',
      tryon: 'Preview Swapno Kutheir luxury garments with privacy-first AI Virtual Try-On and instant one-click portrait deletion.',
      contact: 'Connect with Swapno Kutheir HQ in Faridpur, helpline +8809658182256, WhatsApp Concierge & corporate desk.',
      faq: 'Answers about Swapno Kutheir export-grade garment inspection, 64-district Cash on Delivery, 7-day size exchanges & AI privacy.',
      'user-manual': 'Bilingual Swapno Kutheir User Manual, QR scanner guide, Mobile App install & Owner Launch Checklist.',
    };

    const isPrivateAdmin = route.name === 'admin' || route.name === 'admin-pipeline-test';

    updatePageMeta({
      title: titleByRoute[route.name] || baseTitle,
      description: trimSeoDescription(descByRoute[route.name] || baseDesc),
      canonicalPath: route.pathname,
      keywords: baseKeywords,
      robots: isPrivateAdmin ? 'noindex, nofollow' : 'index, follow',
      schemaJson: null,
    });
  }, [route.name, route.pathname, route.params.slug, seoSettings, categories, lang]);

  const triggerBagPointsFeedback = useCallback(
    (itemLabel: string, addedValueBdt: number) => {
      const rate = user?.phone_verified === 1 ? 0.03 : 0.02;
      const earnRatePct = user?.phone_verified === 1 ? 3 : 2;
      const currentSubtotal = bag.reduce((sum, i) => sum + i.product.price_bdt * i.qty, 0);
      const earnedPoints = Math.max(1, Math.round(addedValueBdt * rate));
      const bagProjectedPoints = Math.max(
        earnedPoints,
        Math.round((currentSubtotal + addedValueBdt) * rate)
      );
      setPointsToast({
        eventId: Date.now(),
        itemName: itemLabel,
        earnedPoints,
        previousBalance: Number(user?.credit_balance_bdt || 0),
        bagProjectedPoints,
        earnRatePct,
        isGuest: !user,
      });
    },
    [bag, user]
  );

  const addToBag = useCallback(
    (product: Product, size: string, color: string) => {
      setBag((prev) => {
        const idx = prev.findIndex(
          (i) => i.product.id === product.id && i.size === size && i.color === color
        );
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
          return next;
        }
        return [...prev, { product, size, color, qty: 1 }];
      });
      triggerBagPointsFeedback(
        lang === 'bn' ? product.name_bn : product.name,
        Number(product.price_bdt || 0)
      );
      setBagOpen(true);
    },
    [lang, triggerBagPointsFeedback]
  );

  const buyNow = useCallback((product: Product, size: string, color: string) => {
    setBag((prev) => {
      const idx = prev.findIndex(
        (i) => i.product.id === product.id && i.size === size && i.color === color
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, size, color, qty: 1 }];
    });
    setBagOpen(false);
    navigateTo('/checkout');
  }, []);

  const addLookBundle = useCallback(
    (look: LookBundle) => {
      setBag((prev) => {
        const next = [...prev];
        for (const prod of look.products) {
          const sizes = JSON.parse(prod.sizes_json || '["M"]') as string[];
          const colors = JSON.parse(prod.colors_json || '["Obsidian"]') as string[];
          const defaultSize = sizes[0] || 'M';
          const defaultColor = colors[0] || 'Obsidian';
          const idx = next.findIndex(
            (i) => i.product.id === prod.id && i.size === defaultSize && i.color === defaultColor
          );
          if (idx >= 0) {
            next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
          } else {
            next.push({ product: prod, size: defaultSize, color: defaultColor, qty: 1 });
          }
        }
        return next;
      });
      triggerBagPointsFeedback(
        lang === 'bn' ? look.title_bn : look.title,
        Number(look.bundleTotalBdt || 0)
      );
      setBagOpen(true);
    },
    [lang, triggerBagPointsFeedback]
  );

  const updateBagQty = useCallback((idx: number, delta: number) => {
    setBag((prev) => {
      const next = [...prev];
      const updated = next[idx].qty + delta;
      if (updated <= 0) next.splice(idx, 1);
      else next[idx] = { ...next[idx], qty: updated };
      return next;
    });
  }, []);

  const bagCount = bag.reduce((s, i) => s + i.qty, 0);
  const isPrivilegedUser = Boolean(
    user &&
      ['owner', 'managing_director', 'admin', 'manager', 'sales_manager', 'content_manager', 'support'].includes(
        user.role
      )
  );

  const toggleCompareProduct = useCallback(
    (prod: Product) => {
      setCompareNotice('');
      setCompareItems((prev) => {
        if (prev.some((item) => item.id === prod.id)) {
          return prev.filter((item) => item.id !== prod.id);
        }
        if (prev.length >= 4) {
          setCompareNotice(
            lang === 'bn'
              ? 'সর্বোচ্চ ৪টি পোশাক একসাথে তুলনা করা যাবে।'
              : 'You can compare up to 4 garments side-by-side at once.'
          );
          return prev;
        }
        return [...prev, prod];
      });
    },
    [lang]
  );

  const openLizaVoice = useCallback(() => {
    setLizaInitialPrompt(null);
    setLizaAutoVoice(true);
    setLizaOpen(true);
  }, []);

  const openLizaChat = useCallback((promptText?: string) => {
    setLizaAutoVoice(false);
    setLizaInitialPrompt(promptText || null);
    setLizaOpen(true);
  }, []);

  const featuredDropCampaign =
    campaigns.find((c) => c.channel === 'storefront_ad') || campaigns[0];

  const pipelineActions = useMemo(
    () => ({
      openProduct: (slug: string) => {
        navigateTo(`/product/${encodeURIComponent(slug)}`);
      },
      openLiza: () => setLizaOpen(true),
      openTryOn: (slug?: string) => {
        if (slug) {
          const match = allMenProducts.find((p) => p.slug === slug) || null;
          setTryOnInitialProduct(match);
        }
        navigateTo('/try-on');
      },
      openCompare: () => setCompareOpen(true),
      navigate: (nextView: 'storefront' | 'tryon' | 'admin' | 'track') => {
        const map = {
          storefront: '/',
          tryon: '/try-on',
          admin: '/admin',
          track: '/track-order',
        } as const;
        navigateTo(map[nextView]);
      },
    }),
    [allMenProducts]
  );

  useAstraPipelineBridge(allMenProducts, pipelineActions);

  useEffect(() => {
    const activeSlug = route.name === 'product' ? route.params.slug : selectedSlug;
    if (activeSlug) {
      dispatchStorefrontPipelineEvent('product-viewed', { slug: activeSlug });
    }
  }, [route.name, route.params.slug, selectedSlug]);

  const homeFeaturedProducts = useMemo(() => {
    const featured = allMenProducts.filter((p) => p.featured === 1);
    return (featured.length >= 6 ? featured : allMenProducts).slice(0, 6);
  }, [allMenProducts]);

  const isPolicyRoute = POLICY_ROUTES.includes(route.name as PolicyPageKind);

  return (
    <div id="top" className="relative min-h-screen ambient-charcoal-glow text-[#F5F0E7] flex flex-col">
      {/* Full-Website Floating Satin-Twill & Gold SK Hanger Watermark */}
      {route.name !== 'admin' && route.name !== 'admin-pipeline-test' && <HomeGlassWatermark />}

      <PromoBanner
        lang={lang}
        announcement={announcement}
        featuredTitle={featuredDropCampaign?.title}
        featuredSlug={featuredDropCampaign?.product_slug}
        onExploreDrop={(slugOrUrl) => {
          if (slugOrUrl && slugOrUrl.startsWith('/')) {
            navigateTo(slugOrUrl);
          } else if (slugOrUrl) {
            navigateTo(`/product/${encodeURIComponent(slugOrUrl)}`);
          } else {
            navigateTo('/shop');
          }
        }}
      />

      <Navbar
        lang={lang}
        onToggleLang={handleToggleLang}
        bagCount={bagCount}
        wishlistCount={wishlist.length}
        isPrivilegedUser={isPrivilegedUser}
        userName={user?.name || firebaseUser?.displayName || null}
        currentPath={route.pathname}
        onNavigateUrl={(url) => navigateTo(url)}
        onOpenLiza={() => openLizaChat()}
        onOpenBag={() => setBagOpen(true)}
        onOpenAccount={() => {
          setAccountTab('account');
          setAccountOpen(true);
        }}
        onOpenWishlist={() => setWishlistDrawerOpen(true)}
      />

      {gmpQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <main className="relative z-10 flex-1">
        {/* ============================================================= */}
        {/* ROUTE: HOMEPAGE (/)                                           */}
        {/* ============================================================= */}
        {route.name === 'home' && (
          <>
            {/* 1. Full-Width Cinematic Campaign Hero (Desktop 16:9 / Mobile 9:16 Video + Poster Fallback) */}
            <CinematicHero
              lang={lang}
              campaigns={cinematicCampaigns}
              onNavigateUrl={(url) => navigateTo(url)}
              onDiscoverStory={() => {
                document.getElementById('brand-story')?.scrollIntoView({ behavior: 'smooth' });
              }}
              onAskLiza={() => openLizaChat()}
            />

            {/* 2. LIZA Visible Homepage Concierge Banner */}
            <LizaHomeSection
              lang={lang}
              onStartVoiceSession={openLizaVoice}
              onOpenTextChat={(promptText) => openLizaChat(promptText)}
            />

            {/* 3 & 4. Unified Dark Luxury Shopping Surface — Department & Featured Catalogue */}
            <div className="border-y border-white/10 bg-gradient-to-b from-[#0B1422] via-[#0E1726] to-[#0B1422]">
              {/* 3. Curated Category Showcase Cards */}
              {categories.length > 0 && (
                <section
                  aria-label={lang === 'bn' ? 'বিভাগসমূহ' : 'Shop by Category'}
                  className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8"
                >
                  <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8C29A]">
                        {lang === 'bn' ? 'মেনস ও লাইফস্টাইল কালেকশন' : 'CURATED DEPARTMENTS'}
                      </p>
                      <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#F7F4ED]">
                        {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী ব্রাউজ করুন' : 'Shop by Category'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('/shop')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D8C29A] hover:text-[#F7F4ED] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব কালেকশন দেখুন' : 'View Full Catalogue'}
                      <ArrowRight className="h-3.5 w-3.5 text-[#D8C29A]" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                    {categories.slice(0, 10).map((cat) => (
                      <a
                        key={cat.id}
                        href={`/category/${encodeURIComponent(cat.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateTo(`/category/${encodeURIComponent(cat.slug)}`);
                        }}
                        className="group relative flex flex-col justify-end overflow-hidden rounded-xl border border-white/10 bg-[#0B1422] aspect-[4/3] hover:border-[#D8C29A]/60 transition-all duration-300 shadow-lg hover:shadow-2xl"
                      >
                        <OptimizedImage
                          src={resolveProductMedia(cat.media_key)}
                          alt={lang === 'bn' ? cat.name_bn : cat.name_en}
                          aspectRatio="4/3"
                          containerClassName="absolute inset-0 h-full w-full"
                          className="opacity-90 transition-transform duration-500 group-hover:scale-105 group-hover:opacity-100"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0B1422]/95 via-[#0B1422]/60 to-transparent pointer-events-none" />
                        <div className="relative z-10 p-3.5">
                          <div className="text-xs sm:text-sm font-semibold text-[#F7F4ED] group-hover:text-[#D8C29A] transition-colors">
                            {lang === 'bn' ? cat.name_bn : cat.name_en}
                          </div>
                          <div className="text-[11px] text-[#C8B69E] line-clamp-1">
                            {lang === 'bn' ? cat.description_bn : cat.description_en}
                          </div>
                        </div>
                      </a>
                    ))}
                  </div>
                </section>
              )}

              {/* 4. Trending Export Drops (Featured Product Grid on Unified Dark Luxury Canvas) */}
              <section
                id="catalogue"
                className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 border-t border-white/10"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8C29A]">
                      {lang === 'bn' ? 'নির্বাচিত অরিজিনাল এক্সপোর্ট পিস' : 'FEATURED ATELIER DROPS'}
                    </p>
                    <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F7F4ED]">
                      {t.catalogue.heading}
                    </h2>
                    <p className="mt-1 text-sm text-[#C8B69E]">{t.catalogue.subheading}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigateTo('/shop?filter=new')}
                      className="rounded-md border border-white/15 bg-[#17191C] px-3.5 py-2 text-xs font-medium text-[#F7F4ED] hover:border-[#D8C29A] hover:text-[#D8C29A] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'নতুন কালেকশন' : 'New Arrivals'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/shop?filter=discount')}
                      className="rounded-md border border-[#D8C29A]/40 bg-[#172A43] px-3.5 py-2 text-xs font-semibold text-[#D8C29A] hover:bg-[#D8C29A] hover:text-[#0B1422] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'বিশেষ ছাড়' : 'Special Offers'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/shop')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#D8C29A] px-4 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] transition-colors cursor-pointer shadow-md"
                    >
                      {lang === 'bn' ? 'সকল পণ্য দেখুন' : 'Shop All Products'}
                      <ArrowRight className="h-3.5 w-3.5 text-[#0B1422]" />
                    </button>
                  </div>
                </div>

                {compareItems.length > 0 && (
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D8C29A] bg-[#0B1422] px-4 py-3 text-xs text-[#F7F4ED] shadow-lg">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#F7F4ED] whitespace-nowrap">
                        <ArrowLeftRight className="h-3.5 w-3.5 text-[#D8C29A]" />
                        {lang === 'bn'
                          ? `তুলনার তালিকা (${compareItems.length}/4)`
                          : `Compare Selection (${compareItems.length}/4)`}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {compareItems.map((item) => (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#172A43] px-2.5 py-1 text-[#F7F4ED]"
                          >
                            <span className="max-w-[150px] truncate">
                              {lang === 'bn' ? item.name_bn : item.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCompareItems((prev) => prev.filter((p) => p.id !== item.id))
                              }
                              aria-label={`Remove ${item.name}`}
                              className="text-[#C8B69E] hover:text-[#F7F4ED]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {compareNotice && (
                        <span className="text-[11px] font-medium text-[#D8C29A]">{compareNotice}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCompareItems([]);
                          setCompareNotice('');
                        }}
                        className="rounded border border-white/15 px-3 py-1.5 text-xs text-[#C8B69E] hover:text-[#F7F4ED] cursor-pointer"
                      >
                        {lang === 'bn' ? 'মুছুন' : 'Clear'}
                      </button>
                      <button
                        type="button"
                        disabled={compareItems.length < 2}
                        onClick={() => setCompareOpen(true)}
                        className="rounded bg-[#D8C29A] px-3.5 py-1.5 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] disabled:opacity-40 cursor-pointer"
                      >
                        {lang === 'bn'
                          ? `তুলনা দেখুন (${compareItems.length})`
                          : `Compare Now (${compareItems.length})`}
                      </button>
                    </div>
                  </div>
                )}

                {loadingFeatured ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-[420px] rounded-xl border border-white/10 bg-[#131418] animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {homeFeaturedProducts.map((prod) => {
                      const stockLabel =
                        prod.stock_qty <= 0
                          ? t.catalogue.outOfStock
                          : prod.stock_qty <= 10
                          ? t.catalogue.lowStock
                          : t.catalogue.inStock;
                      const sizes = JSON.parse(prod.sizes_json || '["M"]') as string[];
                      const colors = JSON.parse(prod.colors_json || '["Charcoal"]') as string[];
                      return (
                        <article
                          key={prod.id}
                          className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#131418] transition-all duration-300 hover:-translate-y-1 hover:border-[#D8C29A]/60 shadow-lg hover:shadow-2xl"
                        >
                          <OptimizedImage
                            src={resolveProductMedia(prod.media_key)}
                            alt={prod.name}
                            aspectRatio="4/3"
                            onClick={() => navigateTo(`/product/${encodeURIComponent(prod.slug)}`)}
                            containerClassName="cursor-pointer"
                            className="transition-transform duration-500 group-hover:scale-105"
                          >
                            {prod.discount_pct > 0 && (
                              <span className="absolute top-3 left-3 rounded-sm bg-[#0B1422]/95 border border-[#D8C29A]/70 px-2.5 py-0.5 text-[10px] font-semibold font-mono-tabular text-[#D8C29A] shadow-md z-10">
                                -{prod.discount_pct}% OFF
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleWishlist(prod);
                              }}
                              aria-label={wishlistIds.has(prod.id) ? 'Remove from wishlist' : 'Save to wishlist'}
                              className="absolute top-3 right-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded border border-white/20 bg-[#0B1422]/85 text-[#F7F4ED] hover:border-[#D8C29A] transition-colors cursor-pointer shadow-md"
                            >
                              <Heart
                                className={`h-4 w-4 ${
                                  wishlistIds.has(prod.id) ? 'fill-[#E0736D] text-[#E0736D]' : 'text-[#F7F4ED]'
                                }`}
                              />
                            </button>
                          </OptimizedImage>

                          <div className="flex flex-1 flex-col justify-between p-5 space-y-4 bg-[#131418]">
                            <div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold uppercase tracking-wider text-[#D8C29A]">
                                  {prod.category}
                                </span>
                                <span
                                  className={`font-mono-tabular font-semibold ${
                                    prod.stock_qty <= 0
                                      ? 'text-[#E0736D]'
                                      : prod.stock_qty <= 10
                                      ? 'text-[#E5A952]'
                                      : 'text-[#4CC38A]'
                                  }`}
                                >
                                  {stockLabel}
                                </span>
                              </div>
                              <h3
                                onClick={() => navigateTo(`/product/${encodeURIComponent(prod.slug)}`)}
                                className="mt-1.5 text-base font-semibold text-[#F7F4ED] cursor-pointer group-hover:text-[#D8C29A] transition-colors leading-snug"
                              >
                                {lang === 'bn' ? prod.name_bn : prod.name}
                              </h3>
                              <p className="mt-1.5 line-clamp-2 text-xs text-[#C8B69E] leading-relaxed">{prod.fabric}</p>
                              {Number(prod.review_count || 0) > 0 && (
                                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#D8C29A] font-mono-tabular font-semibold">
                                  <Star className="h-3 w-3 fill-[#D8C29A] text-[#D8C29A]" />
                                  <span>{Number(prod.avg_rating || 5).toFixed(1)}</span>
                                  <span className="text-[#8E867B]">({prod.review_count})</span>
                                </div>
                              )}
                            </div>

                            <div className="space-y-3 border-t border-white/10 pt-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-mono-tabular">
                                  <span className="text-sm sm:text-base font-bold text-[#F7F4ED]">
                                    BDT {prod.price_bdt.toLocaleString()}
                                  </span>
                                  {prod.compare_at_bdt && (
                                    <span className="ml-2 text-xs text-[#8E867B] line-through">
                                      {prod.compare_at_bdt.toLocaleString()}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleCompareProduct(prod)}
                                  aria-pressed={compareItems.some((c) => c.id === prod.id)}
                                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                    compareItems.some((c) => c.id === prod.id)
                                      ? 'border-[#D8C29A] bg-[#D8C29A] text-[#0B1422] font-semibold'
                                      : 'border-white/15 bg-[#172A43] text-[#D8C29A] hover:border-[#D8C29A]'
                                  }`}
                                >
                                  {compareItems.some((c) => c.id === prod.id) ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <ArrowLeftRight className="h-3 w-3" />
                                  )}
                                  {lang === 'bn' ? 'তুলনা' : 'Compare'}
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    addToBag(prod, sizes[0] || 'M', colors[0] || 'Black')
                                  }
                                  disabled={prod.stock_qty <= 0}
                                  className="rounded bg-[#D8C29A] px-3 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] disabled:opacity-40 transition-colors cursor-pointer shadow-sm text-center"
                                >
                                  {lang === 'bn' ? 'ব্যাগে যোগ করুন' : 'Add to Bag'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigateTo(`/product/${encodeURIComponent(prod.slug)}`)}
                                  className="rounded border border-white/20 bg-[#17191C] px-3 py-2 text-xs font-medium text-[#F7F4ED] hover:border-[#D8C29A] hover:text-[#D8C29A] transition-colors cursor-pointer text-center"
                                >
                                  {t.catalogue.viewDetails}
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* 5. Discover Our Story & Trust Guarantee (#brand-story Midnight/Royal Navy Atelier Section) */}
            <section id="brand-story" className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8">
              <div className="rounded-lg border border-[#D8C29A]/35 bg-[#172A43]/65 p-6 sm:p-8 space-y-6 shadow-xl">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'bn'
                          ? 'রেডবাড ইন্টারন্যাশনাল এক্সপোর্ট হাউস · বিশ্বমানের রপ্তানিমান'
                          : 'REDBUD INTERNATIONAL EXPORT HOUSE · POST-SHIPMENT VERIFIED RELEASES'}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F0E7]">
                      {lang === 'bn'
                        ? 'আমরা বিশ্বমানের এক্সপোর্ট কোয়ালিটিতে বিশ্বাসী — বিশ্বাসে আমাদের আস্থা, আপনাদের সহযোগিতায় আমাদের সাফল্য'
                        : 'World-Class Export Quality You Can Trust — Trust is Our Foundation, Your Partnership is Our Success'}
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed text-[#C8B69E]">
                      {lang === 'bn'
                        ? 'আমাদের রেডবাড ইন্টারন্যাশনাল বিশ্বব্যাপী আন্তর্জাতিক ব্র্যান্ডের জন্য প্রিমিয়াম গার্মেন্টস রপ্তানি করে। বায়ার শিপমেন্ট সম্পন্ন হওয়ার পর ব্র্যান্ডের নাম প্রকাশ না করেই কোয়ালিটি চেক-উত্তীর্ণ অতিরিক্ত পিসগুলো সরাসরি আপনাদের কাছে পৌঁছে দেওয়া হয়।'
                        : 'Redbud International manufactures and exports luxury apparel for global buyers worldwide. Once overseas shipments clear AQL 2.5 inspection, limited first-grade excess pieces are released directly in Bangladesh while honoring strict international brand-protection rules.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigateTo('/about')}
                      className="rounded-md border border-[#D6C19A]/45 bg-[#D6C19A]/15 px-4 py-2 text-xs font-medium text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0A0B0D] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'প্রতিষ্ঠান ও প্রোফাইল' : 'Corporate Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/shop')}
                      className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'এক্সপোর্ট লট দেখুন' : 'Explore Export Lots'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/try-on')}
                      className="rounded-md border border-white/15 bg-[#1A1C22] px-4 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'এআই ট্রাই-অন স্টুডিও' : 'AI Virtual Try-On'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('/brand-kit')}
                      className="rounded-md border border-white/15 bg-[#1A1C22] px-4 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'ব্র্যান্ড কিট ও হ্যাঙ্গার লোগো' : 'Brand Kit'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
                    <Truck className="h-4 w-4 text-[#D6C19A]" />
                    <h3 className="text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? 'দ্রুত সারাদেশে ডেলিভারি' : 'Fast Nationwide Delivery'}
                    </h3>
                    <p className="text-xs text-[#C8B69E]">
                      {lang === 'bn'
                        ? 'ঢাকায় ২৪–৪৮ ঘণ্টা, সারাদেশে ৬৪ জেলায় ক্যাশ অন ডেলিভারি (৫০০০+ টাকায় ফ্রি)।'
                        : '24–48h inside Dhaka and 2–4 days nationwide with free shipping over BDT 5,000.'}
                    </p>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
                    <Layers className="h-4 w-4 text-[#D6C19A]" />
                    <h3 className="text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? 'রপ্তানিমানের অরিজিনাল ফেব্রিক' : 'Verified Mill GSM & Stitch'}
                    </h3>
                    <p className="text-xs text-[#C8B69E]">
                      {lang === 'bn'
                        ? '২৬০ জিএসএম সুপিমা কটন, ইতালিয়ান মেরিনো ও ঢাকাই জামদানি সিল্কের নিখুঁত ফিনিশ।'
                        : 'AQL 2.5 stitch inspection, combed long-staple cotton, and transparent pricing.'}
                    </p>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
                    <RefreshCw className="h-4 w-4 text-[#D6C19A]" />
                    <h3 className="text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? '৭ দিনের সহজ রিটার্ন' : '7-Day Easy Size Exchange'}
                    </h3>
                    <p className="text-xs text-[#C8B69E]">
                      {lang === 'bn'
                        ? 'সাইজ বা ফিট সমস্যা হলে ৭ দিনের মধ্যে ঝামেলাহীন এক্সচেঞ্জ ও রিফান্ড গ্যারান্টি।'
                        : 'Hassle-free 7-day size exchange or full refund for unworn tagged pieces.'}
                    </p>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
                    <Package className="h-4 w-4 text-[#D6C19A]" />
                    <h3 className="text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? 'মাল্টি-ভেন্ডর মার্কেটপ্লেস' : 'Seller & Partner Ecosystem'}
                    </h3>
                    <p className="text-xs text-[#C8B69E]">
                      {lang === 'bn'
                        ? 'যাচাইকৃত গার্মেন্টস ভেন্ডর ও ৬% অ্যাফিলিয়েট প্রোগ্রামে যুক্ত হওয়ার সুযোগ।'
                        : 'Verified boutique artisans onboard on /seller and earn 6% via /affiliate.'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 6. Complete the Look Bundles */}
            <section
              id="complete-look"
              className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 border-t border-white/10"
            >
              <div className="mb-8">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
                  {t.looks.heading}
                </h2>
                <p className="mt-1 text-sm text-[#C8B69E]">{t.looks.subheading}</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
                {looks.map((look) => (
                  <article
                    key={look.id}
                    className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#131418] overflow-hidden shadow-lg"
                  >
                    <div className="aspect-[16/10] bg-[#1A1C22] overflow-hidden">
                      <img
                        src={resolveProductMedia(look.media_key)}
                        alt={look.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div>
                        <div className="flex items-center justify-between text-xs font-semibold text-[#D6C19A] font-mono-tabular">
                          <span>{look.products.length} Pieces</span>
                          <span>
                            -{look.bundle_discount_pct}% {t.looks.bundleSave}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-2xl font-semibold text-[#F5F0E7]">
                          {lang === 'bn' ? look.title_bn : look.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#C8B69E]">{look.subtitle}</p>
                        <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-[#C8B69E]">
                          {look.products.map((p) => (
                            <li key={p.id} className="flex justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => navigateTo(`/product/${encodeURIComponent(p.slug)}`)}
                                className="truncate text-left text-[#F5F0E7] hover:text-[#D6C19A] underline-offset-2 hover:underline cursor-pointer"
                              >
                                {lang === 'bn' ? p.name_bn : p.name}
                              </button>
                              <span className="font-mono-tabular shrink-0 text-[#D6C19A]">
                                BDT {p.price_bdt.toLocaleString()}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-3">
                        <div className="font-mono-tabular">
                          <span className="text-base font-semibold text-[#F5F0E7]">
                            BDT {look.bundleTotalBdt.toLocaleString()}
                          </span>
                          <span className="ml-2 text-xs text-[#8E867B] line-through">
                            {look.rawTotalBdt.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => addLookBundle(look)}
                          className="rounded-md bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {t.looks.addBundle}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* 7. Export Lot Content Showcase & Ad Campaigns */}
            <section
              id="export-campaigns"
              className="mx-auto max-w-[1360px] px-4 py-12 sm:px-6 lg:px-8 border-t border-white/10 space-y-6"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'এক্সপোর্ট সারপ্লাস কন্টেন্ট ও বিজ্ঞাপন হাব'
                        : 'CONTENT SHOWCASE & SPONSORED EXPORT DROPS'}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
                    {lang === 'bn'
                      ? 'চলমান বিজ্ঞাপন ও অরিজিনাল লট কন্টেন্ট'
                      : 'Active Ad Campaigns & Export Lot Lookbook'}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'all', label: lang === 'bn' ? 'সবগুলো' : 'All Drops' },
                    { id: 'storefront_ad', label: lang === 'bn' ? 'স্টোরফ্রন্ট অ্যাড' : 'Storefront Ads' },
                    { id: 'instagram', label: 'Instagram' },
                    { id: 'facebook', label: 'Facebook' },
                    { id: 'whatsapp', label: 'WhatsApp' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCampaignFilter(tab.id)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        campaignFilter === tab.id
                          ? 'border-[#D6C19A] bg-[#D6C19A] text-[#0A0B0D]'
                          : 'border-white/15 bg-[#131418] text-[#C8B69E] hover:border-[#D6C19A] hover:text-[#F5F0E7]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                  {isPrivilegedUser && (
                    <button
                      type="button"
                      onClick={() => navigateTo('/admin')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A]/45 bg-[#D6C19A]/15 px-3 py-1.5 text-xs font-semibold text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0A0B0D] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {lang === 'bn' ? 'কন্টেন্ট / বিজ্ঞাপন আপলোড' : 'Manage CMS & Ads'}
                    </button>
                  )}
                </div>
              </div>

              {(() => {
                const visibleCampaigns = campaigns.filter(
                  (c) => campaignFilter === 'all' || c.channel.toLowerCase() === campaignFilter
                );
                if (visibleCampaigns.length === 0) {
                  return (
                    <div className="rounded-lg border border-white/10 bg-[#131418] p-8 text-center text-xs text-[#C8B69E]">
                      {lang === 'bn'
                        ? 'এই চ্যানেলে বর্তমানে কোনো প্রকাশিত বিজ্ঞাপন বা কন্টেন্ট নেই।'
                        : 'No published campaigns in this channel yet.'}
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {visibleCampaigns.map((camp) => {
                      const imgSrc =
                        camp.media_data_url ||
                        resolveProductMedia(camp.media_key || camp.product_media_key || undefined);
                      const channelLabel =
                        camp.channel === 'storefront_ad'
                          ? 'Featured Storefront Ad'
                          : camp.channel.toUpperCase();
                      return (
                        <article
                          key={camp.id}
                          className="flex flex-col justify-between overflow-hidden rounded-lg border border-white/10 bg-[#131418] shadow-lg"
                        >
                          <div>
                            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1A1C22]">
                              <img
                                src={imgSrc}
                                alt={camp.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover opacity-100"
                              />
                              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0A0B0D]/85 to-transparent" />
                              <div className="absolute top-3 left-3 flex items-center gap-2">
                                <span className="rounded border border-[#D6C19A]/60 bg-[#0A0B0D]/90 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#D6C19A]">
                                  {channelLabel}
                                </span>
                                {camp.product_stock_qty !== null &&
                                  camp.product_stock_qty !== undefined && (
                                    <span className="rounded border border-white/20 bg-[#0A0B0D]/85 px-2 py-0.5 text-[10px] font-mono-tabular text-[#F5F0E7]">
                                      {camp.product_stock_qty} pcs left
                                    </span>
                                  )}
                              </div>
                            </div>

                            <div className="p-5 space-y-3">
                              <h3 className="font-display text-xl font-semibold text-[#F5F0E7] leading-snug">
                                {camp.title}
                              </h3>
                              <p className="text-xs leading-relaxed text-[#C8B69E]">{camp.caption}</p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
                            <div className="font-mono-tabular text-xs">
                              {camp.product_price_bdt ? (
                                <span className="font-semibold text-[#F5F0E7]">
                                  BDT {camp.product_price_bdt.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-[#C8B69E]">{camp.cta || 'Limited Drop'}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              {camp.product_slug && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateTo(`/product/${encodeURIComponent(camp.product_slug || '')}`)
                                  }
                                  className="rounded border border-white/15 bg-[#1A1C22] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer"
                                >
                                  {lang === 'bn' ? 'পোশাক দেখুন' : 'Inspect'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const match =
                                    allMenProducts.find(
                                      (p) => p.id === camp.product_id || p.slug === camp.product_slug
                                    ) || null;
                                  setTryOnInitialProduct(match);
                                  navigateTo('/try-on');
                                }}
                                className="inline-flex items-center gap-1 rounded bg-[#D6C19A] px-3 py-1.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer"
                              >
                                <Sparkles className="h-3 w-3" />
                                {lang === 'bn' ? 'ট্রাই-অন' : 'Try-On'}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </>
        )}

        {/* ============================================================= */}
        {/* ROUTE: /shop OR /category/:slug                               */}
        {/* ============================================================= */}
        {(route.name === 'shop' || route.name === 'category') && (
          <ShopCatalogView
            lang={lang}
            categories={categories}
            leadershipCards={leadershipCards}
            initialCategorySlug={route.name === 'category' ? route.params.slug || '' : ''}
            initialSearch={route.query.get('search') || ''}
            initialFilter={route.query.get('filter') || ''}
            compareProducts={compareItems}
            onToggleCompare={toggleCompareProduct}
            onOpenCompareModal={() => setCompareOpen(true)}
            onNavigateProduct={(slug) => navigateTo(`/product/${encodeURIComponent(slug)}`)}
            onNavigateCategory={(slug) =>
              navigateTo(slug ? `/category/${encodeURIComponent(slug)}` : '/shop')
            }
            onNavigateUrl={(url) => navigateTo(url)}
            onAddToBag={addToBag}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /product/:slug                                         */}
        {/* ============================================================= */}
        {route.name === 'product' && (
          <ProductDetailView
            slug={route.params.slug || ''}
            lang={lang}
            onBack={() => navigateTo('/shop')}
            onNavigateProduct={(slug) => navigateTo(`/product/${encodeURIComponent(slug)}`)}
            onAddToBag={addToBag}
            onBuyNow={buyNow}
            onOpenTryOn={(prod) => {
              setTryOnInitialProduct(prod);
              navigateTo('/try-on');
            }}
            onAddLookBundle={addLookBundle}
            onProductInspected={recordRecentlyViewed}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /try-on                                                */}
        {/* ============================================================= */}
        {route.name === 'tryon' && (
          <TryOnStudio
            lang={lang}
            products={allMenProducts}
            initialProduct={tryOnInitialProduct}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /cart, /checkout, /order-success/:orderNumber          */}
        {/* ============================================================= */}
        {(route.name === 'cart' ||
          route.name === 'checkout' ||
          route.name === 'order-success') && (
          <CartCheckoutView
            mode={route.name === 'order-success' ? 'success' : route.name}
            orderNumberSuccess={route.params.orderNumber}
            lang={lang}
            items={bag}
            user={user}
            seoSettings={seoSettings}
            lisaConfig={lisaConfig}
            paymentGateways={paymentGateways}
            initialAffiliateCode={refCode}
            onUpdateQty={updateBagQty}
            onClearBag={() => setBag([])}
            onNavigateUrl={(url) => navigateTo(url)}
            onRefreshUser={() => {
              fetch('/api/v1/auth/me')
                .then((r) => (r.ok ? r.json() : { user: null }))
                .then((d) => setUser(d.user || null))
                .catch(() => {});
            }}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /track-order                                           */}
        {/* ============================================================= */}
        {route.name === 'track-order' && (
          <OrderTracking
            user={user}
            lang={lang}
            initialOrderNumber={route.query.get('order') || ''}
            onBackToStorefront={() => navigateTo('/')}
            onOpenLiza={() => openLizaChat()}
            onNavigateUrl={(url) => navigateTo(url)}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /account                                               */}
        {/* ============================================================= */}
        {route.name === 'account' && (
          <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
                  SWAPNO KUTHEIR · {lang === 'bn' ? 'অ্যাকাউন্ট, ক্রেডিট ও উইশলিস্ট' : 'Account, Loyalty Credits & Wishlist'}
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold text-[#F5F0E7]">
                  {user
                    ? `${user.name} (${user.role.toUpperCase()})`
                    : firebaseUser?.displayName || (lang === 'bn' ? 'আপনার অ্যাকাউন্ট' : 'Member Workspace')}
                </h1>
                {user && (
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
                    <span className="rounded border border-[#D6C19A]/45 bg-[#131418] px-2.5 py-1 text-[#D6C19A] font-semibold">
                      ID: {user.id}
                    </span>
                    <span className="rounded border border-white/15 bg-[#131418] px-2.5 py-1 text-[#F5F0E7]">
                      Credit: BDT {Number(user.credit_balance_bdt || 0).toLocaleString()}
                    </span>
                    <span
                      className={`rounded border px-2.5 py-1 ${
                        user.phone_verified === 1
                          ? 'border-[#32856A]/50 bg-[#32856A]/15 text-[#4CC38A]'
                          : 'border-white/15 bg-[#131418] text-[#C8B69E]'
                      }`}
                    >
                      {user.phone_verified === 1 ? 'Phone Verified ✓' : 'Phone Verification Optional'}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAccountTab('account');
                    setAccountOpen(true);
                  }}
                  className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
                >
                  {user ? (lang === 'bn' ? 'ওয়ালেট, OTP ও সেটিংস' : 'Wallet, OTP & Settings') : (lang === 'bn' ? 'সাইন ইন / রেজিস্টার' : 'Sign In / Register')}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/track-order')}
                  className="rounded-md border border-white/15 bg-[#131418] px-4 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
                >
                  {lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Orders'}
                </button>
                <PWAInstallButton lang={lang} compact />
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#131418] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F5F0E7]">
                  {lang === 'bn' ? `সংরক্ষিত উইশলিস্ট (${wishlist.length})` : `Saved Wishlist (${wishlist.length})`}
                </h2>
                <button
                  type="button"
                  onClick={() => navigateTo('/shop')}
                  className="text-xs font-medium text-[#D6C19A] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'আরও পোশাক দেখুন →' : 'Browse Shop →'}
                </button>
              </div>
              {wishlist.length === 0 ? (
                <p className="text-xs text-[#C8B69E]">
                  {lang === 'bn'
                    ? 'আপনার উইশলিস্টে কোনো পোশাক সংরক্ষিত নেই।'
                    : 'No saved garments in your wishlist yet.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {wishlist.map((w) => (
                    <div
                      key={w.productId}
                      className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-[#0B0C0F] p-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveProductMedia(w.mediaKey)}
                          alt={w.name}
                          className="h-14 w-12 rounded object-cover shrink-0 border border-white/10"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#F5F0E7]">{w.name}</div>
                          <div className="font-mono-tabular font-semibold text-[#D6C19A]">
                            BDT {Number(w.priceBdt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo(`/product/${encodeURIComponent(w.slug)}`)}
                        className="rounded border border-white/15 bg-[#1A1C22] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] shrink-0 cursor-pointer"
                      >
                        {lang === 'bn' ? 'দেখুন' : 'View'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Automatic Digital Membership Card & Future NFC Readiness */}
            <CustomerMembershipDashboard
              user={user}
              lang={lang}
              onOpenAuth={() => {
                setAccountTab('account');
                setAccountOpen(true);
              }}
            />

            <LoyaltyPointsWidget
              user={user}
              lang={lang}
              onRefreshUser={() => {
                fetch('/api/v1/auth/me')
                  .then((r) => (r.ok ? r.json() : { user: null }))
                  .then((d) => setUser(d.user || null))
                  .catch(() => {});
              }}
            />
          </section>
        )}

        {/* ============================================================= */}
        {/* ROUTE: /verify-member (QR Membership Verification Authority)  */}
        {/* ============================================================= */}
        {route.name === 'verify-member' && (
          <MemberVerificationPage
            initialToken={route.query.get('token') || ''}
            lang={lang}
            onNavigateUrl={(url) => navigateTo(url)}
          />
        )}

        {route.name === 'user-manual' && (
          <UserManualPage
            lang={lang}
            onNavigateUrl={(url) => navigateTo(url)}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /seller & /affiliate                                   */}
        {/* ============================================================= */}
        {route.name === 'seller' && (
          <SellerDashboardPage
            lang={lang}
            user={user}
            onOpenAccount={() => {
              setAccountTab('account');
              setAccountOpen(true);
            }}
            onRefreshCatalogue={() => {
              void loadFeaturedCatalogue();
            }}
          />
        )}

        {route.name === 'affiliate' && (
          <AffiliateDashboardPage
            lang={lang}
            user={user}
            onOpenAccount={() => {
              setAccountTab('account');
              setAccountOpen(true);
            }}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: POLICY, CONTACT & LEADERSHIP DIGITAL CARDS             */}
        {/* ============================================================= */}
        {isPolicyRoute && (
          <PolicyPages
            kind={route.name as PolicyPageKind}
            lang={lang}
            seoSettings={seoSettings}
            socialLinks={socialLinks}
            leadershipCards={leadershipCards}
            mapsApiKey={mapsApiKey}
            onNavigateUrl={(url) => navigateTo(url)}
            onOpenLiza={() => openLizaChat()}
          />
        )}

        {(route.name === 'chairman' || route.name === 'managing-director') && (
          <DigitalBusinessCardPage
            slug={route.name}
            lang={lang}
            initialProfile={leadershipCards.find((c) => c.slug === route.name) || null}
            socialLinks={socialLinks}
            onNavigateUrl={(url) => navigateTo(url)}
            onOpenLiza={() => openLizaChat()}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /brand-kit                                             */}
        {/* ============================================================= */}
        {route.name === 'brand-kit' && (
          <BrandKitView
            lang={lang}
            onNavigateUrl={(url) => navigateTo(url)}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /admin/pipeline-test                                   */}
        {/* ============================================================= */}
        {route.name === 'admin-pipeline-test' && (
          <PipelineDiagnosticPage
            user={user}
            onOpenAccountModal={() => {
              setAccountTab('account');
              setAccountOpen(true);
            }}
            onNavigateUrl={(url) => navigateTo(url)}
          />
        )}

        {/* ============================================================= */}
        {/* ROUTE: /admin                                                 */}
        {/* ============================================================= */}
        {route.name === 'admin' && (
          <AstraAdminCenter
            user={user}
            storefrontProducts={allMenProducts}
            onOpenAccountModal={() => {
              setAccountTab('account');
              setAccountOpen(true);
            }}
            onCatalogueChanged={() => {
              void loadHomeConfig();
              void loadFeaturedCatalogue();
              void loadCampaigns();
            }}
          />
        )}
      </main>

      {/* ================================================================= */}
      {/* EDITORIAL MULTI-COLUMN NAVY FOOTER                                */}
      {/* ================================================================= */}
      <footer className="relative z-10 border-t border-white/15 bg-[#17243A] text-[#F7F5F0] pt-10 pb-8">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
          <NewsletterSubscription lang={lang} />

          {/* Recently Viewed Session Strip */}
          {recentlyViewed.length > 0 && (
            <section aria-label="Recently Viewed Products" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#D6C19A]" />
                  <h2 className="font-display text-lg font-semibold text-[#F7F5F0]">
                    {lang === 'bn' ? 'সম্প্রতি দেখা পোশাক' : 'Recently Viewed'} ({recentlyViewed.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRecentlyViewed([])}
                  className="text-xs text-[#B8AA96] hover:text-[#F7F5F0] underline-offset-2 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'তালিকা মুছুন' : 'Clear history'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {recentlyViewed.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(`/product/${encodeURIComponent(item.slug)}`)}
                    className="group flex flex-col overflow-hidden rounded-md border border-white/15 bg-[#0F1A2C] text-left hover:border-[#D6C19A] transition-colors cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#17243A]">
                      <img
                        src={resolveProductMedia(item.media_key)}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <div className="truncate text-xs font-medium text-[#F7F5F0] group-hover:text-[#D6C19A]">
                        {lang === 'bn' ? item.name_bn : item.name}
                      </div>
                      <div className="text-xs font-mono-tabular font-semibold text-[#D6C19A]">
                        BDT {item.price_bdt.toLocaleString()}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 4-Column Multi-Page Editorial Navigation & Corporate Leadership Footer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-white/15 pt-8 text-xs">
            <div className="space-y-3">
              <BrandMark variant="dark" className="h-7 w-7" />
              <p className="text-[#B8AA96] leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার স্টাইল, আপনার পরিচয় — রপ্তানিমানের মেনসওয়্যার ও ঐতিহ্যবাহী পোশাকের বিশ্বস্ত অনলাইন ঠিকানা।'
                  : 'Discover Your Style. Experience Smarter Shopping — Global export-grade apparel, heritage craft & LIZA bilingual AI shopping.'}
              </p>
              <div className="font-mono-tabular text-[11px] text-[#D6C19A] space-y-1">
                <div>
                  {seoSettings.office_address || 'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.'}
                </div>
                <div>
                  Helpline: {seoSettings.support_phone || '+8809658182256'} · WhatsApp: {seoSettings.whatsapp_number || '+8801994717672'}
                </div>
                <div>
                  Email: {seoSettings.support_email || 'info@swapsnokutheir.com'}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold uppercase tracking-wider text-[#F7F5F0]">
                {lang === 'bn' ? 'কালেকশন ও শপ' : 'Shop Collections'}
              </div>
              <ul className="space-y-1.5 text-[#B8AA96]">
                <li>
                  <button type="button" onClick={() => navigateTo('/shop')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'সকল পণ্য' : 'All Products'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/category/panjabi')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'পাঞ্জাবি ও ঐতিহ্যবাহী' : 'Panjabi & Heritage'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/category/shirts')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'এক্সপোর্ট শার্টস' : 'Export Shirts'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/category/polo-shirts')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'সুপিমা পোলো ও টি-শার্ট' : 'Supima Polos & Tees'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/try-on')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'এআই ভার্চুয়াল ট্রাই-অন' : 'AI Virtual Try-On Studio'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold uppercase tracking-wider text-[#F7F5F0]">
                {lang === 'bn' ? 'কাস্টমার কেয়ার ও নীতিমালা' : 'Customer Care & Policies'}
              </div>
              <ul className="space-y-1.5 text-[#B8AA96]">
                <li>
                  <button type="button" onClick={() => navigateTo('/track-order')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'অর্ডার ট্র্যাক ও QR স্ক্যান' : 'Track Order & QR Scan'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/verify-member')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'মেম্বার ও ট্যাগ QR যাচাই' : 'Verify Member & Tag QR'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/user-manual')} className="text-[#D6C19A] hover:underline cursor-pointer">
                    {lang === 'bn' ? 'ইউজার ম্যানুয়াল ও সেটআপ গাইড' : 'User Manual & Setup Guide'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/shipping-policy')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'ডেলিভারি নীতিমালা' : 'Shipping Policy'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/returns-refund')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'রিটার্ন ও রিফান্ড' : 'Returns & Refund'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/faq')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'সচরাচর জিজ্ঞাসা (FAQ)' : 'FAQ & Size Help'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/privacy-policy')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/terms')} className="hover:text-[#D6C19A] cursor-pointer">
                    {lang === 'bn' ? 'শর্তাবলী' : 'Terms & Conditions'}
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold uppercase tracking-wider text-[#F7F5F0]">
                {lang === 'bn' ? 'যোগাযোগ, প্রতিষ্ঠান ও নেতৃত্ব' : 'Leadership, Contact & Company'}
              </div>
              <ul className="space-y-1.5 text-[#B8AA96]">
                <li>
                  <button type="button" onClick={() => navigateTo('/chairman')} className="text-[#D6C19A] hover:underline cursor-pointer text-left">
                    {lang === 'bn'
                      ? 'প্রতিষ্ঠাতা ও চেয়ারম্যান সম্পর্কে · ভিজিটিং কার্ড'
                      : 'About Founder & Chairman · Visiting Card'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/managing-director')} className="text-[#D6C19A] hover:underline cursor-pointer text-left">
                    {lang === 'bn'
                      ? 'ম্যানেজিং ডিরেক্টরের সাথে যোগাযোগ · ভিজিটিং কার্ড'
                      : 'Contact Managing Director · Visiting Card'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      navigateTo('/');
                      setTimeout(() => {
                        document.getElementById('brand-story')?.scrollIntoView({ behavior: 'smooth' });
                      }, 80);
                    }}
                    className="hover:text-[#D6C19A] cursor-pointer text-left"
                  >
                    {lang === 'bn' ? 'আমাদের সম্পর্কে ও এক্সপোর্ট মান' : 'About Us & Export Quality'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/contact')} className="hover:text-[#D6C19A] cursor-pointer text-left">
                    {lang === 'bn' ? 'যোগাযোগ করুন (অফিসিয়াল ডেস্ক)' : 'Contact Us (Official Desk)'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/seller')} className="hover:text-[#D6C19A] cursor-pointer text-left">
                    {lang === 'bn' ? 'সেলার পোর্টাল (ভেন্ডর হন)' : 'Seller Portal (Multi-Vendor)'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/affiliate')} className="hover:text-[#D6C19A] cursor-pointer text-left">
                    {lang === 'bn' ? 'অ্যাফিলিয়েট প্রোগ্রাম (৬% কমিশন)' : 'Affiliate Program (6% Commission)'}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigateTo('/brand-kit')} className="hover:text-[#D6C19A] cursor-pointer text-left">
                    {lang === 'bn' ? 'অফিশিয়াল ব্র্যান্ড কিট ও লোগো' : 'Official Brand Kit & Logo'}
                  </button>
                </li>
              </ul>
              <div className="pt-2 space-y-2 text-[11px] font-mono-tabular text-[#B8AA96]">
                <div>
                  Pay: COD (Active) · bKash / Nagad / SSLCommerz
                  <br />
                  Courier: Pathao · Steadfast · RedX
                </div>
                <div className="pt-1">
                  <PWAInstallButton lang={lang} compact />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-[#B8AA96]">
            <span>SWAPNO KUTHEIR | স্বপ্ন কুঠির · Luxury Global Commerce</span>
            <span>swapsnokutheir.com · Faridpur &amp; Dhaka · 64 Districts</span>
            <span>© 2026 Swapno Kutheir · All Rights Reserved</span>
          </div>
        </div>
      </footer>

      {/* Global Overlays, Modals & Voice Concierge */}
      <ProductDetailModal
        productSlug={selectedSlug}
        lang={lang}
        onClose={() => setSelectedSlug(null)}
        onAddToBag={addToBag}
        onOpenTryOn={(prod) => {
          setTryOnInitialProduct(prod);
          navigateTo('/try-on');
        }}
        onAddLookBundle={addLookBundle}
        onProductInspected={recordRecentlyViewed}
      />

      <ProductCompareModal
        open={compareOpen}
        lang={lang}
        products={compareItems}
        onClose={() => setCompareOpen(false)}
        onRemoveProduct={(id) =>
          setCompareItems((prev) => prev.filter((item) => item.id !== id))
        }
        onClearAll={() => {
          setCompareItems([]);
          setCompareNotice('');
          setCompareOpen(false);
        }}
        onInspectProduct={(slug) => navigateTo(`/product/${encodeURIComponent(slug)}`)}
        onAddToBag={addToBag}
        onOpenTryOn={(prod) => {
          setTryOnInitialProduct(prod);
          navigateTo('/try-on');
        }}
      />

      <LizaConcierge
        open={lizaOpen}
        lang={lang}
        lisaConfig={lisaConfig}
        seoSettings={seoSettings}
        initialPrompt={lizaInitialPrompt}
        autoStartVoice={lizaAutoVoice}
        onConsumedInitialTrigger={() => {
          setLizaInitialPrompt(null);
          setLizaAutoVoice(false);
        }}
        onClose={() => setLizaOpen(false)}
        onOpenProductSlug={(slug) => navigateTo(`/product/${encodeURIComponent(slug)}`)}
      />

      <CartDrawer
        open={bagOpen}
        lang={lang}
        items={bag}
        user={user}
        paymentGateways={paymentGateways}
        initialAffiliateCode={refCode}
        onClose={() => setBagOpen(false)}
        onUpdateQty={updateBagQty}
        onClearBag={() => setBag([])}
        onTrackOrder={(orderNum) => {
          navigateTo(`/track-order?order=${encodeURIComponent(orderNum)}`);
        }}
        onOpenFullCheckout={() => navigateTo('/checkout')}
        onRefreshUser={() => {
          fetch('/api/v1/auth/me')
            .then((r) => (r.ok ? r.json() : { user: null }))
            .then((d) => setUser(d.user || null))
            .catch(() => {});
        }}
      />

      <AccountPartnerModal
        open={accountOpen}
        user={user}
        initialTab={accountTab}
        products={allMenProducts}
        onInspectProductSlug={(slug) => {
          setAccountOpen(false);
          navigateTo(`/product/${encodeURIComponent(slug)}`);
        }}
        onClose={() => setAccountOpen(false)}
        onAuthChange={setUser}
        onOpenAstraAdmin={() => navigateTo('/admin')}
        onOpenOrderTracking={(orderNum) => {
          navigateTo(orderNum ? `/track-order?order=${encodeURIComponent(orderNum)}` : '/track-order');
        }}
        onAddToCart={addToBag}
        onOpenCompare={(prods) => {
          setCompareProducts(prods);
          setCompareModalOpen(true);
        }}
      />

      <WishlistDrawer
        open={wishlistDrawerOpen}
        lang={lang}
        wishlist={wishlist}
        allProducts={allMenProducts}
        onClose={() => setWishlistDrawerOpen(false)}
        onRemoveItem={removeWishlistItem}
        onClearWishlist={clearWishlist}
        onAddToCart={addToBag}
        onOpenCompare={(prods) => {
          setCompareProducts(prods);
          setCompareModalOpen(true);
        }}
        onNavigateToAccount={() => {
          setWishlistDrawerOpen(false);
          setAccountTab('wishlist');
          setAccountOpen(true);
        }}
      />

      <ProductComparisonModal
        open={compareModalOpen}
        products={compareProducts}
        lang={lang}
        onClose={() => setCompareModalOpen(false)}
        onAddToCart={addToBag}
      />

      <WishlistToast
        lang={lang}
        onViewWishlist={() => navigateTo('/account')}
      />

      {pointsToast && (
        <EarnPointsAnimation
          variant="toast"
          lang={lang}
          eventId={pointsToast.eventId}
          itemName={pointsToast.itemName}
          earnedPoints={pointsToast.earnedPoints}
          previousBalance={pointsToast.previousBalance}
          bagProjectedPoints={pointsToast.bagProjectedPoints}
          earnRatePct={pointsToast.earnRatePct}
          isGuest={pointsToast.isGuest}
          onDismiss={() => setPointsToast(null)}
          onOpenWallet={() => navigateTo('/account')}
        />
      )}

      {/* Exit-Intent Newsletter Subscription Modal for Homepage */}
      <ExitIntentNewsletterModal
        lang={lang}
        isHomePage={route.name === 'home'}
        onNavigateUrl={(url) => navigateTo(url)}
      />

      <FloatingCommsBar
        lang={lang}
        seoSettings={seoSettings}
        socialLinks={socialLinks}
        lisaEnabled={lisaConfig?.enabled ?? true}
        lizaOpen={lizaOpen}
        onOpenLiza={() => openLizaChat()}
        onOpenQuickTrack={() => setQuickTrackOpen(true)}
      />

      <QuickTrackModal
        open={quickTrackOpen}
        lang={lang}
        onClose={() => setQuickTrackOpen(false)}
        onOpenFullTracking={(orderNum) => {
          navigateTo(`/track-order?order=${encodeURIComponent(orderNum)}`);
        }}
      />

      <SpeedInsights />
    </div>
  );
}
