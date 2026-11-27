import { useEffect, useState } from 'react';

export type RouteName =
  | 'home'
  | 'shop'
  | 'category'
  | 'product'
  | 'tryon'
  | 'cart'
  | 'checkout'
  | 'order-success'
  | 'track-order'
  | 'account'
  | 'seller'
  | 'affiliate'
  | 'about'
  | 'contact'
  | 'chairman'
  | 'managing-director'
  | 'faq'
  | 'shipping-policy'
  | 'returns-refund'
  | 'privacy-policy'
  | 'terms'
  | 'brand-kit'
  | 'verify-member'
  | 'user-manual'
  | 'admin-pipeline-test'
  | 'admin';

export interface ParsedRoute {
  name: RouteName;
  pathname: string;
  search: string;
  params: Record<string, string>;
  query: URLSearchParams;
}

export function parseRoute(pathnameRaw?: string, searchRaw?: string): ParsedRoute {
  const pathname = (pathnameRaw ?? (typeof window !== 'undefined' ? window.location.pathname : '/')).replace(/\/+$/, '') || '/';
  const search = searchRaw ?? (typeof window !== 'undefined' ? window.location.search : '');
  const query = new URLSearchParams(search);

  if (pathname === '/' || pathname === '') {
    return { name: 'home', pathname: '/', search, params: {}, query };
  }
  if (pathname === '/shop') {
    return { name: 'shop', pathname, search, params: {}, query };
  }
  if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.slice('/category/'.length));
    return { name: 'category', pathname, search, params: { slug }, query };
  }
  if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.slice('/product/'.length));
    return { name: 'product', pathname, search, params: { slug }, query };
  }
  if (pathname === '/try-on') {
    return { name: 'tryon', pathname, search, params: {}, query };
  }
  if (pathname === '/cart') {
    return { name: 'cart', pathname, search, params: {}, query };
  }
  if (pathname === '/checkout') {
    return { name: 'checkout', pathname, search, params: {}, query };
  }
  if (pathname.startsWith('/order-success/')) {
    const orderNumber = decodeURIComponent(pathname.slice('/order-success/'.length));
    return { name: 'order-success', pathname, search, params: { orderNumber }, query };
  }
  if (pathname === '/track-order') {
    return { name: 'track-order', pathname, search, params: {}, query };
  }
  if (pathname === '/account') {
    return { name: 'account', pathname, search, params: {}, query };
  }
  if (pathname === '/seller') {
    return { name: 'seller', pathname, search, params: {}, query };
  }
  if (pathname === '/affiliate') {
    return { name: 'affiliate', pathname, search, params: {}, query };
  }
  if (pathname === '/about') {
    return { name: 'about', pathname, search, params: {}, query };
  }
  if (pathname === '/contact') {
    return { name: 'contact', pathname, search, params: {}, query };
  }
  if (pathname === '/chairman') {
    return { name: 'chairman', pathname, search, params: { slug: 'chairman' }, query };
  }
  if (pathname === '/managing-director') {
    return { name: 'managing-director', pathname, search, params: { slug: 'managing-director' }, query };
  }
  if (pathname === '/faq') {
    return { name: 'faq', pathname, search, params: {}, query };
  }
  if (pathname === '/shipping-policy') {
    return { name: 'shipping-policy', pathname, search, params: {}, query };
  }
  if (pathname === '/returns-refund') {
    return { name: 'returns-refund', pathname, search, params: {}, query };
  }
  if (pathname === '/privacy-policy') {
    return { name: 'privacy-policy', pathname, search, params: {}, query };
  }
  if (pathname === '/terms') {
    return { name: 'terms', pathname, search, params: {}, query };
  }
  if (pathname === '/brand-kit') {
    return { name: 'brand-kit', pathname, search, params: {}, query };
  }
  if (pathname === '/verify-member') {
    return { name: 'verify-member', pathname, search, params: {}, query };
  }
  if (pathname === '/user-manual') {
    return { name: 'user-manual', pathname, search, params: {}, query };
  }
  if (pathname === '/admin/pipeline-test') {
    return { name: 'admin-pipeline-test', pathname, search, params: {}, query };
  }
  if (pathname === '/admin') {
    return { name: 'admin', pathname, search, params: {}, query };
  }

  return { name: 'home', pathname: '/', search, params: {}, query };
}

export function navigateTo(url: string, options?: { replace?: boolean; scrollTop?: boolean }): void {
  if (typeof window === 'undefined') return;
  const target = url.startsWith('/') ? url : `/${url}`;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== target) {
    if (options?.replace) {
      window.history.replaceState(null, '', target);
    } else {
      window.history.pushState(null, '', target);
    }
    window.dispatchEvent(new Event('sk:routechange'));
  }
  if (options?.scrollTop !== false) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

export function useRoute(): ParsedRoute {
  const [route, setRoute] = useState<ParsedRoute>(() => parseRoute());

  useEffect(() => {
    const sync = () => setRoute(parseRoute());
    window.addEventListener('popstate', sync);
    window.addEventListener('sk:routechange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('sk:routechange', sync);
    };
  }, []);

  return route;
}

export const BRAND_ORIGIN = 'https://swapsnokutheir.com';
export const DEFAULT_OG_IMAGE = `${BRAND_ORIGIN}/pwa-512x512.png`;

export function trimSeoDescription(text: string, maxLen = 158): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function toAbsoluteSeoUrl(assetOrPath?: string | null): string {
  if (!assetOrPath) return DEFAULT_OG_IMAGE;
  const trimmed = assetOrPath.trim();
  if (!trimmed || trimmed.startsWith('data:')) return DEFAULT_OG_IMAGE;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${BRAND_ORIGIN}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export interface PageMetaInput {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'product' | 'article' | 'profile';
  ogImage?: string;
  keywords?: string;
  robots?: string;
  productMeta?: {
    priceBdt?: number;
    availability?: 'in stock' | 'out of stock';
    brand?: string;
    category?: string;
  };
  schemaJson?: Record<string, unknown> | null;
}

export function updatePageMeta(meta: PageMetaInput): void {
  if (typeof document === 'undefined') return;
  document.title = meta.title;

  const upsertMeta = (attrName: 'name' | 'property', attrValue: string, content: string | null) => {
    const selector = `meta[${attrName}="${attrValue}"]`;
    const existing = document.querySelector(selector);
    if (!content) {
      if (existing) existing.remove();
      return;
    }
    const el = existing || document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    el.setAttribute('content', content);
    if (!existing) document.head.appendChild(el);
  };

  const canonicalPath = meta.canonicalPath || window.location.pathname || '/';
  const canonicalUrl = `${BRAND_ORIGIN}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
  const ogImageUrl = toAbsoluteSeoUrl(meta.ogImage);
  const ogType = meta.ogType || 'website';

  upsertMeta('name', 'description', meta.description);
  upsertMeta('name', 'keywords', meta.keywords || null);
  upsertMeta('name', 'robots', meta.robots || 'index, follow');

  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:title', meta.title);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', ogImageUrl);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', meta.title);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'twitter:image', ogImageUrl);

  if (ogType === 'product' && meta.productMeta) {
    upsertMeta(
      'property',
      'product:price:amount',
      meta.productMeta.priceBdt !== undefined ? String(meta.productMeta.priceBdt) : null
    );
    upsertMeta('property', 'product:price:currency', 'BDT');
    upsertMeta('property', 'product:availability', meta.productMeta.availability || null);
    upsertMeta('property', 'product:brand', meta.productMeta.brand || 'Swapno Kutheir');
    upsertMeta('property', 'product:category', meta.productMeta.category || null);
  } else {
    upsertMeta('property', 'product:price:amount', null);
    upsertMeta('property', 'product:price:currency', null);
    upsertMeta('property', 'product:availability', null);
    upsertMeta('property', 'product:brand', null);
    upsertMeta('property', 'product:category', null);
  }

  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', canonicalUrl);

  const existingSchema = document.getElementById('sk-route-schema');
  if (meta.schemaJson) {
    const script = existingSchema || document.createElement('script');
    script.id = 'sk-route-schema';
    script.setAttribute('type', 'application/ld+json');
    script.textContent = JSON.stringify(meta.schemaJson);
    if (!existingSchema) document.head.appendChild(script);
  } else if (existingSchema) {
    existingSchema.remove();
  }
}
