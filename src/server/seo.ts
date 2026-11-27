import { db } from './db.ts';

const BRAND_ORIGIN = 'https://swapsnokutheir.com';
const DEFAULT_OG_IMAGE = `${BRAND_ORIGIN}/pwa-512x512.png`;

export interface ResolvedRouteSeo {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  ogType: 'website' | 'product' | 'article' | 'profile';
  ogImage: string;
  robots: string;
  productPriceBdt?: number;
  productAvailability?: 'in stock' | 'out of stock';
  schemaJson: Record<string, unknown> | null;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function trimDesc(text: string, maxLen = 158): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const cut = normalized.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function safeResolveSeoImage(mediaKey?: string | null): string {
  if (!mediaKey) return DEFAULT_OG_IMAGE;
  const trimmed = mediaKey.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
    return `${BRAND_ORIGIN}${trimmed}`;
  }
  return DEFAULT_OG_IMAGE;
}

export function resolveRouteSeoPayload(pathnameRaw: string): ResolvedRouteSeo {
  const pathname = pathnameRaw.split('?')[0].replace(/\/+$/, '') || '/';
  const settingsRows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{
    key: string;
    value: string;
  }>;
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));

  const defaultTitle =
    settings.seo_title ||
    settings.meta_title_en ||
    'SWAPNO KUTHEIR | স্বপ্ন কুঠির — Official Export Luxury Apparel & Lifestyle Store';
  const defaultDesc =
    settings.seo_description ||
    settings.meta_description_en ||
    'Swapno Kutheir (স্বপ্ন কুঠির · swapsnokutheir.com) — Post-shipment AQL 2.5 verified export apparel, executive menswear, footwear, LIZA Concierge & 64-district COD.';
  const defaultKeywords =
    settings.seo_keywords ||
    'Swapno Kutheir, স্বপ্ন কুঠির, swapsnokutheir.com, Redbud International, export garments Bangladesh, luxury menswear';

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return {
      title:
        pathname === '/admin/pipeline-test'
          ? 'Astra Pipeline Diagnostic — SWAPNO KUTHEIR'
          : 'Astra Control Center — SWAPNO KUTHEIR',
      description: 'Internal executive command center for Swapno Kutheir & Astra Intelligence Studio.',
      keywords: defaultKeywords,
      canonicalUrl: `${BRAND_ORIGIN}${pathname}`,
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      robots: 'noindex, nofollow',
      schemaJson: null,
    };
  }

  if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.slice('/product/'.length));
    const product = db
      .prepare(`SELECT * FROM products WHERE slug = ? AND status = 'active'`)
      .get(slug) as
      | {
          id: string;
          sku: string;
          name: string;
          name_bn: string;
          slug: string;
          category: string;
          department: string;
          description: string;
          description_bn: string;
          fabric: string;
          price_bdt: number;
          stock_qty: number;
          media_key: string;
          brand_name: string | null;
        }
      | undefined;

    if (product) {
      const stats = db
        .prepare(`SELECT COUNT(*) as cnt, AVG(rating) as avg_rating FROM product_reviews WHERE product_id = ?`)
        .get(product.id) as { cnt: number; avg_rating: number | null };
      const canonicalUrl = `${BRAND_ORIGIN}/product/${encodeURIComponent(product.slug)}`;
      const ogImage = safeResolveSeoImage(product.media_key);
      const description = trimDesc(
        `৳${product.price_bdt.toLocaleString()} BDT · ${product.fabric ? `${product.fabric} · ` : ''}${product.description} — Swapno Kutheir verified export release.`
      );
      const title = `${product.name}${product.name_bn ? ` · ${product.name_bn}` : ''} — ৳${product.price_bdt.toLocaleString()} | SWAPNO KUTHEIR`;

      const productNode: Record<string, unknown> = {
        '@type': 'Product',
        name: product.name,
        alternateName: product.name_bn || undefined,
        sku: product.sku,
        image: ogImage,
        description,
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

      if (stats && stats.cnt > 0 && stats.avg_rating) {
        productNode.aggregateRating = {
          '@type': 'AggregateRating',
          ratingValue: Number(stats.avg_rating.toFixed(1)),
          reviewCount: stats.cnt,
        };
      }

      return {
        title,
        description,
        keywords: `${product.name}, ${product.name_bn}, ${product.category}, ${product.fabric}, ${defaultKeywords}`,
        canonicalUrl,
        ogType: 'product',
        ogImage,
        robots: 'index, follow',
        productPriceBdt: product.price_bdt,
        productAvailability: product.stock_qty > 0 ? 'in stock' : 'out of stock',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            productNode,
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
      };
    }
  }

  if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.slice('/category/'.length));
    if (slug === 'all') {
      const canonicalUrl = `${BRAND_ORIGIN}/category/all`;
      return {
        title: 'All Luxury & Export Collections — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
        description: trimDesc(
          'Browse every verified post-shipment export garment, tailoring piece, footwear & accessory crafted by Swapno Kutheir & Redbud International.'
        ),
        keywords: `All Collections, ${defaultKeywords}`,
        canonicalUrl,
        ogType: 'website',
        ogImage: DEFAULT_OG_IMAGE,
        robots: 'index, follow',
        schemaJson: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'All Luxury & Export Collections',
          url: canonicalUrl,
          isPartOf: { '@id': `${BRAND_ORIGIN}/#website` },
        },
      };
    }

    const cat = db
      .prepare(`SELECT * FROM categories WHERE slug = ? AND active = 1`)
      .get(slug) as
      | {
          slug: string;
          name_en: string;
          name_bn: string;
          description_en: string;
          description_bn: string;
          media_key: string;
        }
      | undefined;

    if (cat) {
      const canonicalUrl = `${BRAND_ORIGIN}/category/${encodeURIComponent(cat.slug)}`;
      const catDesc = trimDesc(
        `${cat.description_en || cat.description_bn || cat.name_en} · Verified export apparel & 64-district Cash on Delivery by Swapno Kutheir.`
      );
      return {
        title: `${cat.name_en} (${cat.name_bn}) — SWAPNO KUTHEIR | স্বপ্ন কুঠির`,
        description: catDesc,
        keywords: `${cat.name_en}, ${cat.name_bn}, ${defaultKeywords}`,
        canonicalUrl,
        ogType: 'website',
        ogImage: safeResolveSeoImage(cat.media_key),
        robots: 'index, follow',
        schemaJson: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              name: `${cat.name_en} (${cat.name_bn})`,
              description: catDesc,
              url: canonicalUrl,
              isPartOf: { '@id': `${BRAND_ORIGIN}/#website` },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${BRAND_ORIGIN}/` },
                { '@type': 'ListItem', position: 2, name: 'Shop', item: `${BRAND_ORIGIN}/shop` },
                { '@type': 'ListItem', position: 3, name: cat.name_en, item: canonicalUrl },
              ],
            },
          ],
        },
      };
    }
  }

  if (pathname === '/about') {
    const canonicalUrl = `${BRAND_ORIGIN}/about`;
    return {
      title: 'About Swapno Kutheir | স্বপ্ন কুঠির & Redbud International Heritage',
      description: trimDesc(
        'Corporate profile of Swapno Kutheir (স্বপ্ন কুঠির) & Redbud International Export House — Faridpur HQ, AQL 2.5 verified garment releases, executive leadership & 64-district service.'
      ),
      keywords: `About Swapno Kutheir, Redbud International, Sumon Hossain, Emon Sheikh, ${defaultKeywords}`,
      canonicalUrl,
      ogType: 'website',
      ogImage: DEFAULT_OG_IMAGE,
      robots: 'index, follow',
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: 'About Swapno Kutheir | স্বপ্ন কুঠির',
        url: canonicalUrl,
        mainEntity: { '@id': `${BRAND_ORIGIN}/#organization` },
      },
    };
  }

  if (pathname === '/chairman' || pathname === '/managing-director') {
    const isChairman = pathname === '/chairman';
    const canonicalUrl = `${BRAND_ORIGIN}${pathname}`;
    return {
      title: isChairman
        ? 'Sumon Hossain · Chairman — SWAPNO KUTHEIR | স্বপ্ন কুঠির'
        : 'Emon Sheikh · Managing Director — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      description: trimDesc(
        isChairman
          ? 'Official executive profile and verified business credentials of Sumon Hossain, Chairman of Swapno Kutheir & Redbud International.'
          : 'Official executive profile and verified business credentials of Emon Sheikh, Managing Director of Swapno Kutheir.'
      ),
      keywords: `${isChairman ? 'Sumon Hossain, Chairman' : 'Emon Sheikh, Managing Director'}, ${defaultKeywords}`,
      canonicalUrl,
      ogType: 'profile',
      ogImage: DEFAULT_OG_IMAGE,
      robots: 'index, follow',
      schemaJson: {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        url: canonicalUrl,
        mainEntity: {
          '@type': 'Person',
          name: isChairman ? 'Sumon Hossain' : 'Emon Sheikh',
          jobTitle: isChairman ? 'Chairman' : 'Managing Director',
          worksFor: { '@id': `${BRAND_ORIGIN}/#organization` },
        },
      },
    };
  }

  const routeMetaMap: Record<string, { title: string; desc: string }> = {
    '/shop': {
      title: 'Shop Verified Export Menswear & Heritage Craft — SWAPNO KUTHEIR',
      desc: 'Explore verified post-shipment export Supima tees, executive shirts, Merino knitwear, Panjabi & leather footwear across Bangladesh.',
    },
    '/try-on': {
      title: 'AI Virtual Try-On Studio — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      desc: 'Preview Swapno Kutheir luxury garments with privacy-first AI Virtual Try-On and instant one-click portrait deletion.',
    },
    '/contact': {
      title: 'Contact & Corporate Office HQ — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      desc: 'Connect with Swapno Kutheir HQ in Faridpur, customer helpline +8809658182256, WhatsApp Concierge & verified leadership desk.',
    },
    '/user-manual': {
      title: 'User Manual & Setup Checklist — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      desc: 'Complete bilingual Swapno Kutheir User Manual, QR Code Scanner guide, Mobile App installation, and Owner Go-Live Checklist.',
    },
    '/verify-member': {
      title: 'Membership & Product Tag QR Verification — SWAPNO KUTHEIR',
      desc: 'Scan digital membership cards or physical AQL 2.5 export garment QR tags for instant authenticity verification.',
    },
    '/faq': {
      title: 'Frequently Asked Questions (FAQ) — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      desc: 'Answers about AQL 2.5 export surplus authentication, 64-district Cash on Delivery, sizing, loyalty rewards & returns.',
    },
    '/shipping-policy': {
      title: 'Shipping & 64-District Delivery Policy — SWAPNO KUTHEIR',
      desc: 'Dhaka Metro BDT 80, nationwide 64-district BDT 150, and free shipping on orders over BDT 5,000.',
    },
    '/returns-refund': {
      title: 'Returns, Exchange & Refund Policy — SWAPNO KUTHEIR',
      desc: 'Hassle-free 7-day garment size exchange and AQL defect return policy across Bangladesh.',
    },
    '/privacy-policy': {
      title: 'Privacy Policy & Try-On Data Protection — SWAPNO KUTHEIR',
      desc: 'How Swapno Kutheir protects shopper data, Zero-PII QR verification, and one-click Virtual Try-On photo deletion.',
    },
    '/terms': {
      title: 'Terms & Conditions — SWAPNO KUTHEIR | স্বপ্ন কুঠির',
      desc: 'Official terms of service, affiliate attribution, warranty, and checkout terms for swapsnokutheir.com.',
    },
  };

  const routeOverride = routeMetaMap[pathname];
  const finalTitle = routeOverride ? routeOverride.title : defaultTitle;
  const finalDesc = routeOverride ? trimDesc(routeOverride.desc) : trimDesc(defaultDesc);
  const canonicalUrl = `${BRAND_ORIGIN}${pathname === '/' ? '/' : pathname}`;

  return {
    title: finalTitle,
    description: finalDesc,
    keywords: defaultKeywords,
    canonicalUrl,
    ogType: 'website',
    ogImage: DEFAULT_OG_IMAGE,
    robots: 'index, follow',
    schemaJson: null,
  };
}

export function injectDynamicSeoHtml(html: string, pathnameRaw: string): string {
  const seo = resolveRouteSeoPayload(pathnameRaw);
  let out = html;

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(seo.title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtmlAttr(seo.description)}" />`
  );
  out = out.replace(
    /<meta\s+name="keywords"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta name="keywords" content="${escapeHtmlAttr(seo.keywords)}" />`
  );
  out = out.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${escapeHtmlAttr(seo.robots)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${escapeHtmlAttr(seo.ogType)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(seo.canonicalUrl)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`
  );

  const extraHeadParts: string[] = [];
  if (seo.ogType === 'product' && seo.productPriceBdt !== undefined) {
    extraHeadParts.push(
      `<meta property="product:price:amount" content="${seo.productPriceBdt}" />`,
      `<meta property="product:price:currency" content="BDT" />`,
      `<meta property="product:availability" content="${seo.productAvailability || 'in stock'}" />`
    );
  }
  if (seo.schemaJson) {
    const safeJson = JSON.stringify(seo.schemaJson).replace(/</g, '\\u003c');
    extraHeadParts.push(`<script type="application/ld+json" id="sk-route-schema">${safeJson}</script>`);
  }
  if (extraHeadParts.length > 0) {
    out = out.replace('</head>', `    ${extraHeadParts.join('\n    ')}\n  </head>`);
  }

  return out;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toIsoDate(raw?: string | null): string {
  if (raw) {
    const parsed = new Date(raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
  imageUrl?: string;
  imageTitle?: string;
}

export function generateSitemapXml(originOverride?: string): string {
  const base = (originOverride || BRAND_ORIGIN).replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);

  const coreAndInfoRoutes: SitemapEntry[] = [
    { path: '/', lastmod: today, changefreq: 'daily', priority: '1.0' },
    { path: '/shop', lastmod: today, changefreq: 'daily', priority: '0.9' },
    { path: '/category/all', lastmod: today, changefreq: 'daily', priority: '0.9' },
    { path: '/try-on', lastmod: today, changefreq: 'weekly', priority: '0.8' },
    { path: '/track-order', lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { path: '/verify-member', lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { path: '/user-manual', lastmod: today, changefreq: 'weekly', priority: '0.7' },
    { path: '/about', lastmod: today, changefreq: 'monthly', priority: '0.8' },
    { path: '/contact', lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { path: '/chairman', lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { path: '/managing-director', lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { path: '/seller', lastmod: today, changefreq: 'monthly', priority: '0.6' },
    { path: '/affiliate', lastmod: today, changefreq: 'monthly', priority: '0.6' },
    { path: '/brand-kit', lastmod: today, changefreq: 'monthly', priority: '0.5' },
  ];

  const policyRoutes: SitemapEntry[] = [
    { path: '/faq', lastmod: today, changefreq: 'monthly', priority: '0.6' },
    { path: '/shipping-policy', lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { path: '/returns-refund', lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { path: '/privacy-policy', lastmod: today, changefreq: 'monthly', priority: '0.5' },
    { path: '/terms', lastmod: today, changefreq: 'monthly', priority: '0.5' },
  ];

  const categories = db
    .prepare(
      `SELECT slug, name_en, media_key, created_at FROM categories WHERE active = 1 ORDER BY sort_order ASC`
    )
    .all() as Array<{ slug: string; name_en: string; media_key: string | null; created_at: string | null }>;

  const categoryRoutes: SitemapEntry[] = categories.map((cat) => {
    const img = safeResolveSeoImage(cat.media_key);
    return {
      path: `/category/${encodeURIComponent(cat.slug)}`,
      lastmod: toIsoDate(cat.created_at),
      changefreq: 'weekly',
      priority: '0.85',
      imageUrl: img !== DEFAULT_OG_IMAGE ? img : undefined,
      imageTitle: cat.name_en,
    };
  });

  const products = db
    .prepare(
      `SELECT slug, name, media_key, created_at FROM products WHERE status = 'active' ORDER BY featured DESC, created_at DESC`
    )
    .all() as Array<{ slug: string; name: string; media_key: string | null; created_at: string | null }>;

  const productRoutes: SitemapEntry[] = products.map((prod) => {
    const img = safeResolveSeoImage(prod.media_key);
    return {
      path: `/product/${encodeURIComponent(prod.slug)}`,
      lastmod: toIsoDate(prod.created_at),
      changefreq: 'daily',
      priority: '0.9',
      imageUrl: img,
      imageTitle: prod.name,
    };
  });

  const seenPaths = new Set<string>();
  const allEntries = [...coreAndInfoRoutes, ...categoryRoutes, ...productRoutes, ...policyRoutes].filter((entry) => {
    if (seenPaths.has(entry.path)) return false;
    seenPaths.add(entry.path);
    return true;
  });

  const urlBlocks = allEntries.map((entry) => {
    const loc = `${base}${entry.path}`;
    const lines = [
      `  <url>`,
      `    <loc>${escapeXml(loc)}</loc>`,
      entry.lastmod ? `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : null,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      entry.imageUrl
        ? `    <image:image>\n      <image:loc>${escapeXml(entry.imageUrl)}</image:loc>${
            entry.imageTitle ? `\n      <image:title>${escapeXml(entry.imageTitle)}</image:title>` : ''
          }\n    </image:image>`
        : null,
      `  </url>`,
    ].filter(Boolean);
    return lines.join('\n');
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">`,
    ...urlBlocks,
    `</urlset>`,
  ].join('\n');
}
