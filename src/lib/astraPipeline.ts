import { useEffect, useState } from 'react';
import type { Product } from '../types/commerce';

export const ASTRA_PIPELINE_PROJECT = 'swapnokuti.com';
export const ASTRA_PIPELINE_ORIGIN = 'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app';
export const ASTRA_PIPELINE_ALLOWED_ORIGINS = [
  ASTRA_PIPELINE_ORIGIN,
  'https://ais-dev-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app',
  'https://swapsnokutheir.com',
  'https://www.swapsnokutheir.com',
];
export const ASTRA_PIPELINE_WIDGET_URL = `${ASTRA_PIPELINE_ORIGIN}/api/external/swapnokuti/widget.js`;

export type AstraWidgetStatus = 'loading' | 'loaded' | 'error';

export interface AstraWidgetTelemetry {
  status: AstraWidgetStatus;
  src: string;
  project: string;
  updatedAt: string;
  errorReason?: string;
}

export interface SwapnoKutheirBridgeActions {
  openProduct: (slug: string) => void;
  openLiza: () => void;
  openTryOn: (slug?: string) => void;
  openCompare: () => void;
  navigate: (view: 'storefront' | 'tryon' | 'admin' | 'track') => void;
}

interface SwapnoKutheirPublicContext {
  project: string;
  brand: string;
  brandBn: string;
  domain: string;
  apiBase: string;
  pipelineContextEndpoint: string;
  widgetStatus: () => AstraWidgetTelemetry;
  getCatalogSummary: () => Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    priceBdt: number;
    stockQty: number;
  }>;
  actions: SwapnoKutheirBridgeActions;
}

declare global {
  interface Window {
    __astraWidgetTelemetry?: AstraWidgetTelemetry;
    SwapnoKutheir?: SwapnoKutheirPublicContext;
  }
}

const STATUS_EVENT = 'astra-widget-status-change';

export function getAstraWidgetTelemetry(): AstraWidgetTelemetry {
  if (typeof window !== 'undefined' && window.__astraWidgetTelemetry) {
    return window.__astraWidgetTelemetry;
  }
  return {
    status: 'loading',
    src: ASTRA_PIPELINE_WIDGET_URL,
    project: ASTRA_PIPELINE_PROJECT,
    updatedAt: new Date().toISOString(),
  };
}

export function reloadAstraPipelineScript(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('astra-studio-widget');
  if (existing) {
    existing.remove();
  }
  const nextStatus: AstraWidgetTelemetry = {
    status: 'loading',
    src: ASTRA_PIPELINE_WIDGET_URL,
    project: ASTRA_PIPELINE_PROJECT,
    updatedAt: new Date().toISOString(),
  };
  window.__astraWidgetTelemetry = nextStatus;
  window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: nextStatus }));

  const script = document.createElement('script');
  script.id = 'astra-studio-widget';
  script.src = ASTRA_PIPELINE_WIDGET_URL;
  script.setAttribute('data-project', ASTRA_PIPELINE_PROJECT);
  script.async = true;
  script.addEventListener('load', () => {
    const loaded: AstraWidgetTelemetry = {
      status: 'loaded',
      src: ASTRA_PIPELINE_WIDGET_URL,
      project: ASTRA_PIPELINE_PROJECT,
      updatedAt: new Date().toISOString(),
    };
    window.__astraWidgetTelemetry = loaded;
    window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: loaded }));
  });
  script.addEventListener('error', () => {
    const errored: AstraWidgetTelemetry = {
      status: 'error',
      src: ASTRA_PIPELINE_WIDGET_URL,
      project: ASTRA_PIPELINE_PROJECT,
      updatedAt: new Date().toISOString(),
      errorReason: 'Cross-origin script unreachable or gated by AI Studio session cookie',
    };
    window.__astraWidgetTelemetry = errored;
    window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: errored }));
  });
  document.body.appendChild(script);
}

export function dispatchStorefrontPipelineEvent(eventName: string, detail: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(`swapnokuti:${eventName}`, {
      detail: {
        project: ASTRA_PIPELINE_PROJECT,
        timestamp: new Date().toISOString(),
        ...detail,
      },
    })
  );
}

export function useAstraPipelineBridge(
  products: Product[],
  actions: SwapnoKutheirBridgeActions
): AstraWidgetTelemetry {
  const [telemetry, setTelemetry] = useState<AstraWidgetTelemetry>(() => getAstraWidgetTelemetry());

  useEffect(() => {
    setTelemetry(getAstraWidgetTelemetry());

    const onStatusChange = (ev: Event) => {
      const custom = ev as CustomEvent<AstraWidgetTelemetry>;
      if (custom.detail) {
        setTelemetry(custom.detail);
      } else {
        setTelemetry(getAstraWidgetTelemetry());
      }
    };

    const onVerifiedMessage = (event: MessageEvent) => {
      // Strictly validate origin before processing external Astra Studio postMessage commands
      if (
        !ASTRA_PIPELINE_ALLOWED_ORIGINS.includes(event.origin) &&
        event.origin !== window.location.origin
      ) {
        return;
      }
      const data = event.data as { type?: unknown; slug?: unknown; view?: unknown } | null;
      if (!data || typeof data.type !== 'string') return;

      switch (data.type) {
        case 'swapnokuti:open-product':
          if (typeof data.slug === 'string' && /^[a-z0-9-]+$/i.test(data.slug)) {
            actions.openProduct(data.slug);
          }
          break;
        case 'swapnokuti:open-liza':
          actions.openLiza();
          break;
        case 'swapnokuti:open-tryon':
          actions.openTryOn(typeof data.slug === 'string' ? data.slug : undefined);
          break;
        case 'swapnokuti:open-compare':
          actions.openCompare();
          break;
        case 'swapnokuti:navigate':
          if (data.view === 'storefront' || data.view === 'tryon' || data.view === 'admin' || data.view === 'track') {
            actions.navigate(data.view);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener(STATUS_EVENT, onStatusChange);
    window.addEventListener('message', onVerifiedMessage);

    return () => {
      window.removeEventListener(STATUS_EVENT, onStatusChange);
      window.removeEventListener('message', onVerifiedMessage);
    };
  }, [actions]);

  useEffect(() => {
    // Expose safe read-only storefront metadata + navigation callbacks for widget.js
    const publicContext: SwapnoKutheirPublicContext = {
      project: ASTRA_PIPELINE_PROJECT,
      brand: 'Swapno Kutheir',
      brandBn: 'স্বপ্নকুঠির',
      domain: 'swapsnokutheir.com',
      apiBase: '/api/v1',
      pipelineContextEndpoint: '/api/v1/storefront/pipeline-context',
      widgetStatus: getAstraWidgetTelemetry,
      getCatalogSummary: () =>
        products.slice(0, 24).map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          category: p.category,
          priceBdt: p.price_bdt,
          stockQty: p.stock_qty,
        })),
      actions,
    };

    window.SwapnoKutheir = publicContext;
    window.dispatchEvent(
      new CustomEvent('swapnokuti:bridge-ready', {
        detail: {
          project: ASTRA_PIPELINE_PROJECT,
          brand: 'Swapno Kutheir',
          catalogCount: products.length,
        },
      })
    );
  }, [products, actions]);

  return telemetry;
}
