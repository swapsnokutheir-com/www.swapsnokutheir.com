export type ParsedQrLookup =
  | { kind: 'membership'; token: string; raw: string }
  | { kind: 'order'; orderNumber: string; raw: string }
  | { kind: 'product'; slug?: string; query: string; raw: string }
  | { kind: 'unknown'; value: string; raw: string };

const SAFE_TOKEN_RE = /^[A-Za-z0-9_-]{4,120}$/;
const ORDER_NUMBER_RE = /^SK-\d{4}-\d{3,8}$/i;
const SKU_RE = /^SK-[A-Z0-9]{1,8}(?:-[A-Z0-9]{1,12})+$/i;

function safeUrlParse(input: string): URL | null {
  try {
    return new URL(input);
  } catch {
    if (input.startsWith('/')) {
      try {
        return new URL(`https://swapsnokutheir.com${input}`);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function parseScannedQrPayload(rawInput: string): ParsedQrLookup {
  const raw = rawInput.trim();
  if (!raw) {
    return { kind: 'unknown', value: '', raw: rawInput };
  }

  // 1. Structured URL payloads (swapsnokutheir.com or relative deep links)
  const parsedUrl = safeUrlParse(raw);
  if (parsedUrl) {
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    const tokenParam = parsedUrl.searchParams.get('token')?.trim();
    if ((pathname === '/verify-member' || tokenParam?.startsWith('skqr_')) && tokenParam && SAFE_TOKEN_RE.test(tokenParam)) {
      return { kind: 'membership', token: tokenParam, raw };
    }

    const orderParam = parsedUrl.searchParams.get('order')?.trim();
    if (pathname === '/track-order' && orderParam && SAFE_TOKEN_RE.test(orderParam)) {
      return { kind: 'order', orderNumber: orderParam.toUpperCase(), raw };
    }

    if (pathname.startsWith('/product/')) {
      const slug = decodeURIComponent(pathname.slice('/product/'.length)).trim();
      if (slug && SAFE_TOKEN_RE.test(slug)) {
        return { kind: 'product', slug, query: slug, raw };
      }
    }

    const skuParam = parsedUrl.searchParams.get('sku')?.trim();
    if (skuParam && SAFE_TOKEN_RE.test(skuParam)) {
      return { kind: 'product', query: skuParam.toUpperCase(), raw };
    }
  }

  // 2. Bare Membership verification tokens (skqr_...) or Member IDs (SKM-...)
  if (/^skqr_[A-Za-z0-9_-]{6,100}$/i.test(raw) || /^SKM-[A-Z0-9-]+$/i.test(raw)) {
    return { kind: 'membership', token: raw, raw };
  }

  // 3. Bare Order ID (SK-2026-1001)
  if (ORDER_NUMBER_RE.test(raw)) {
    return { kind: 'order', orderNumber: raw.toUpperCase(), raw };
  }

  // 4. Bare SKU or internal product ID (SK-M-TEE-001 / prd_m_tee_01)
  if (SKU_RE.test(raw) || /^prd_[a-z0-9_]+$/i.test(raw)) {
    return { kind: 'product', query: raw, raw };
  }

  // 5. Try to match slug-like product identifier if user pasted a slug directly
  if (/^[a-z0-9]+(?:-[a-z0-9]+){1,10}$/.test(raw)) {
    return { kind: 'product', slug: raw, query: raw, raw };
  }

  return { kind: 'unknown', value: raw, raw };
}
