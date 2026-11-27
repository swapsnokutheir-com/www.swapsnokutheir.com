import { useMemo, useState } from 'react';
import { X, ShoppingBag, Sparkles, Check, ArrowLeftRight, Eye } from 'lucide-react';
import type { Product } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';

interface ProductCompareModalProps {
  open: boolean;
  lang: Lang;
  products: Product[];
  onClose: () => void;
  onRemoveProduct: (productId: string) => void;
  onClearAll: () => void;
  onInspectProduct: (slug: string) => void;
  onAddToBag: (product: Product, size: string, color: string) => void;
  onOpenTryOn: (product: Product) => void;
}

function parseList(jsonStr: string | undefined, fallback: string[]): string[] {
  if (!jsonStr) return fallback;
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export function ProductCompareModal({
  open,
  lang,
  products,
  onClose,
  onRemoveProduct,
  onClearAll,
  onInspectProduct,
  onAddToBag,
  onOpenTryOn,
}: ProductCompareModalProps) {
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const lowestPrice = useMemo(() => {
    if (products.length === 0) return null;
    return Math.min(...products.map((p) => Number(p.price_bdt) || 0));
  }, [products]);

  const rows = useMemo(() => {
    const specs: Array<{
      id: string;
      label: string;
      values: string[];
      render: (prod: Product) => React.ReactNode;
    }> = [
      {
        id: 'price',
        label: lang === 'bn' ? 'মূল্য (BDT)' : 'Price (BDT)',
        values: products.map((p) => String(p.price_bdt)),
        render: (prod) => {
          const isLowest = lowestPrice !== null && products.length > 1 && prod.price_bdt === lowestPrice;
          return (
            <div className="space-y-1 font-mono-tabular">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-base font-semibold text-[#F5F0E7]">
                  BDT {prod.price_bdt.toLocaleString()}
                </span>
                {prod.compare_at_bdt && (
                  <span className="text-xs text-[#8E867B] line-through">
                    {prod.compare_at_bdt.toLocaleString()}
                  </span>
                )}
              </div>
              {prod.discount_pct > 0 && (
                <div className="text-[11px] text-[#D6C19A] font-semibold">-{prod.discount_pct}% Off</div>
              )}
              {isLowest && (
                <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4CC38A]">
                  <Check className="h-3 w-3" />
                  <span>{lang === 'bn' ? 'সর্বনিম্ন মূল্য' : 'Best Value'}</span>
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'fabric',
        label: lang === 'bn' ? 'ফেব্রিক ও উপাদান' : 'Fabric & Mill Spec',
        values: products.map((p) => p.fabric),
        render: (prod) => (
          <p className="text-xs leading-relaxed text-[#F5F0E7]">{prod.fabric}</p>
        ),
      },
      {
        id: 'category',
        label: lang === 'bn' ? 'বিভাগ ও ক্যাটাগরি' : 'Department & Category',
        values: products.map((p) => `${p.department} · ${p.category}`),
        render: (prod) => (
          <span className="text-xs text-[#C8B69E] capitalize">
            {prod.department} / <span className="text-[#F5F0E7] font-medium">{prod.category}</span>
          </span>
        ),
      },
      {
        id: 'sizes',
        label: lang === 'bn' ? 'উপলব্ধ সাইজ' : 'Available Sizes',
        values: products.map((p) => parseList(p.sizes_json, ['M']).join(', ')),
        render: (prod) => (
          <span className="text-xs font-mono-tabular text-[#F5F0E7]">
            {parseList(prod.sizes_json, ['M']).join(' · ')}
          </span>
        ),
      },
      {
        id: 'colors',
        label: lang === 'bn' ? 'রংসমূহ' : 'Colorways',
        values: products.map((p) => parseList(p.colors_json, ['Obsidian']).join(', ')),
        render: (prod) => (
          <span className="text-xs text-[#F5F0E7]">
            {parseList(prod.colors_json, ['Obsidian']).join(' · ')}
          </span>
        ),
      },
      {
        id: 'care',
        label: lang === 'bn' ? 'যত্ন ও ধৌত নির্দেশনা' : 'Care Instructions',
        values: products.map((p) => p.care_instructions),
        render: (prod) => (
          <p className="text-xs leading-relaxed text-[#C8B69E]">{prod.care_instructions}</p>
        ),
      },
      {
        id: 'stock',
        label: lang === 'bn' ? 'স্টক ও SKU' : 'Lot Stock & SKU',
        values: products.map((p) => `${p.stock_qty > 0 ? p.stock_qty : 0} units`),
        render: (prod) => (
          <div className="space-y-1 font-mono-tabular text-xs">
            <div className={prod.stock_qty > 0 ? 'text-[#4CC38A] font-medium' : 'text-[#E0736D] font-medium'}>
              {prod.stock_qty > 0
                ? `${prod.stock_qty} ${lang === 'bn' ? 'পিস বাকি' : 'pcs ready'}`
                : lang === 'bn'
                ? 'স্টক শেষ'
                : 'Sold Out'}
            </div>
            <div className="text-[11px] text-[#8E867B]">{prod.sku}</div>
          </div>
        ),
      },
      {
        id: 'delivery',
        label: lang === 'bn' ? 'ডেলিভারি তথ্য' : 'Delivery & Dispatch',
        values: products.map((p) => p.delivery_info),
        render: (prod) => (
          <p className="text-xs leading-relaxed text-[#C8B69E]">{prod.delivery_info}</p>
        ),
      },
      {
        id: 'summary',
        label: lang === 'bn' ? 'বৈশিষ্ট্য সারসংক্ষেপ' : 'Tailoring & Features',
        values: products.map((p) => (lang === 'bn' ? p.description_bn : p.description)),
        render: (prod) => (
          <p className="text-xs leading-relaxed text-[#C8B69E]">
            {lang === 'bn' ? prod.description_bn : prod.description}
          </p>
        ),
      },
    ];

    if (!differencesOnly || products.length < 2) return specs;
    return specs.filter((row) => {
      if (row.id === 'price' || row.id === 'fabric') return true;
      return new Set(row.values).size > 1;
    });
  }, [products, differencesOnly, lowestPrice, lang]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/80 p-3 sm:p-6 backdrop-blur-sm">
      <div
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-white/15 bg-[#131418] text-[#F5F0E7] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'bn' ? 'পোশাকের তুলনা' : 'Garment Specification Comparison'}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-[#0B0C0F] px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="h-4 w-4 text-[#D6C19A]" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'পোশাক ও ফেব্রিক তুলনা' : 'Side-by-Side Garment Comparison'}
              </h2>
              <p className="text-xs text-[#C8B69E]">
                {lang === 'bn'
                  ? `নির্বাচিত ${products.length}টি এক্সপোর্ট-গ্রেড পোশাকের ফেব্রিক, মূল্য ও বৈশিষ্ট্য`
                  : `Comparing fabric weave, pricing, sizing, and lot specs across ${products.length} selected garments`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {products.length >= 2 && (
              <label className="inline-flex items-center gap-2 text-xs text-[#F5F0E7] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={differencesOnly}
                  onChange={(e) => setDifferencesOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 accent-[#D6C19A]"
                />
                <span>{lang === 'bn' ? 'শুধু পার্থক্য দেখান' : 'Show differences only'}</span>
              </label>
            )}
            {products.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded border border-white/15 bg-[#1A1C22] px-3 py-1.5 text-xs text-[#C8B69E] hover:border-[#E0736D] hover:text-[#E0736D] transition-colors whitespace-nowrap cursor-pointer"
              >
                {lang === 'bn' ? 'সব মুছুন' : 'Clear Selection'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
              aria-label="Close comparison modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Comparison Matrix */}
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          {products.length === 0 ? (
            <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-10 text-center space-y-3">
              <p className="text-sm text-[#C8B69E]">
                {lang === 'bn'
                  ? 'তুলনা করার জন্য ক্যাটালগ থেকে কমপক্ষে ২টি পোশাক নির্বাচন করুন।'
                  : 'Select at least 2 garments from the catalogue to compare side by side.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
              >
                {lang === 'bn' ? 'ক্যাটালগে ফিরুন' : 'Return to Catalogue'}
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/15 align-top">
                  <th className="w-44 min-w-[160px] bg-[#131418] py-3 pr-4 text-xs font-semibold uppercase tracking-wider text-[#D6C19A] sticky left-0 z-10">
                    {lang === 'bn' ? 'স্পেসিফিকেশন' : 'Specification'}
                  </th>
                  {products.map((prod) => (
                    <th key={prod.id} className="min-w-[210px] px-3 pb-4 font-normal align-top">
                      <div className="space-y-3">
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-white/10 bg-[#0B0C0F]">
                          <img
                            src={resolveProductMedia(prod.media_key)}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => onRemoveProduct(prod.id)}
                            aria-label={`Remove ${prod.name} from comparison`}
                            className="absolute top-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded border border-white/20 bg-[#0A0B0D]/85 text-[#F5F0E7] hover:border-[#E0736D] hover:text-[#E0736D] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="text-[11px] uppercase tracking-wider text-[#C8B69E]">
                            {prod.category}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectProduct(prod.slug);
                            }}
                            className="mt-1 text-left font-display text-lg font-semibold text-[#F5F0E7] hover:text-[#D6C19A] transition-colors cursor-pointer"
                          >
                            {lang === 'bn' ? prod.name_bn : prod.name}
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-white/10 align-top">
                    <td className="bg-[#131418] py-4 pr-4 text-xs font-semibold text-[#D6C19A] sticky left-0 z-10">
                      {row.label}
                    </td>
                    {products.map((prod) => (
                      <td key={`${row.id}-${prod.id}`} className="px-3 py-4">
                        {row.render(prod)}
                      </td>
                    ))}
                  </tr>
                ))}

                {/* Actions Row */}
                <tr className="align-top">
                  <td className="bg-[#131418] pt-5 pr-4 text-xs font-semibold text-[#D6C19A] sticky left-0 z-10">
                    {lang === 'bn' ? 'অ্যাকশন' : 'Actions'}
                  </td>
                  {products.map((prod) => {
                    const defaultSize = parseList(prod.sizes_json, ['M'])[0];
                    const defaultColor = parseList(prod.colors_json, ['Obsidian'])[0];
                    return (
                      <td key={`actions-${prod.id}`} className="px-3 pt-5">
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            disabled={prod.stock_qty <= 0}
                            onClick={() => {
                              onAddToBag(prod, defaultSize, defaultColor);
                              onClose();
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#D6C19A] px-3 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            {prod.stock_qty > 0
                              ? lang === 'bn'
                                ? `ব্যাগে যোগ (${defaultSize})`
                                : `Add to Bag (${defaultSize})`
                              : lang === 'bn'
                              ? 'স্টক শেষ'
                              : 'Sold Out'}
                          </button>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onInspectProduct(prod.slug);
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-white/15 bg-[#1A1C22] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F0E7] hover:border-[#D6C19A] whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              {lang === 'bn' ? 'বিস্তারিত' : 'Details'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenTryOn(prod);
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-white/15 bg-[#0B0C0F] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F0E7] hover:border-[#D6C19A] whitespace-nowrap cursor-pointer"
                            >
                              <Sparkles className="h-3 w-3 text-[#D6C19A]" />
                              Try-On
                            </button>
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
