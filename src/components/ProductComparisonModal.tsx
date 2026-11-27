import { X, Check, ArrowRight, ShieldCheck } from 'lucide-react';
import type { Product } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { OptimizedImage } from './OptimizedImage';

interface ProductComparisonModalProps {
  open: boolean;
  products: Product[];
  lang: Lang;
  onClose: () => void;
  onAddToCart: (product: Product, size: string, color: string) => void;
}

export function ProductComparisonModal({
  open,
  products,
  lang,
  onClose,
  onAddToCart,
}: ProductComparisonModalProps) {
  if (!open || products.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/80 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className="relative w-full max-w-5xl rounded-2xl border border-[#D8C29A]/40 bg-[#0B1422] p-6 sm:p-8 text-[#F7F4ED] shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Product Comparison"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8C29A]">
              SWAPNO KUTHEIR · SIDE-BY-SIDE ATELIER COMPARISON
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#F7F4ED]">
              {lang === 'bn' ? 'গার্মেন্টস তুলনা' : 'Garment Comparison Matrix'} ({products.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-[#17191C] text-[#D8C29A] hover:text-[#F7F4ED] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Comparison Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((prod) => {
            let sizes: string[] = ['M', 'L', 'XL'];
            let colors: string[] = ['Obsidian Black'];
            try {
              sizes = JSON.parse(prod.sizes_json || '["M","L","XL"]');
            } catch {
              sizes = ['M', 'L', 'XL'];
            }
            try {
              colors = JSON.parse(prod.colors_json || '["Obsidian Black"]');
            } catch {
              colors = ['Obsidian Black'];
            }
            const defaultSize = sizes[0] || 'M';
            const defaultColor = colors[0] || 'Obsidian Black';

            return (
              <div
                key={prod.id}
                className="flex flex-col justify-between rounded-xl border border-white/15 bg-[#17191C] p-4 space-y-4 shadow-lg"
              >
                <div className="space-y-3">
                  <OptimizedImage
                    src={resolveProductMedia(prod.media_key)}
                    alt={prod.name}
                    aspectRatio="4/3"
                    containerClassName="rounded-lg border border-white/10"
                    className="object-cover object-center"
                  >
                    <div className="absolute top-2 left-2 z-10 rounded bg-[#0B1422]/80 px-2 py-0.5 font-mono-tabular text-[10px] uppercase text-[#D8C29A] backdrop-blur-xs">
                      {prod.category}
                    </div>
                  </OptimizedImage>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F7F4ED]">
                      {lang === 'bn' ? prod.name_bn || prod.name : prod.name}
                    </h3>
                    <div className="font-mono-tabular text-base font-bold text-[#D8C29A] mt-1">
                      BDT {Number(prod.price_bdt).toLocaleString()}
                      {prod.compare_at_bdt && prod.compare_at_bdt > prod.price_bdt && (
                        <span className="ml-2 font-normal text-xs text-[#9B7950] line-through">
                          BDT {Number(prod.compare_at_bdt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#9B7950]">Department</span>
                      <span className="font-medium uppercase text-[#F7F4ED]">{prod.department}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9B7950]">Fabric</span>
                      <span className="font-medium text-[#F7F4ED] text-right max-w-[180px] truncate">
                        {prod.fabric || 'Export Quality Spec'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9B7950]">Available Sizes</span>
                      <span className="font-mono-tabular text-[#D8C29A]">{sizes.join(', ')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9B7950]">Colorways</span>
                      <span className="font-mono-tabular text-[#F7F4ED] truncate max-w-[170px]">
                        {colors.join(', ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#9B7950]">Stock Status</span>
                      <span className="text-[#4CC38A] font-medium">
                        {prod.stock_qty > 0 ? `${prod.stock_qty} in stock` : 'AQL Inspected'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[#F7F4ED]/80 line-clamp-3">
                    {lang === 'bn' ? prod.description_bn || prod.description : prod.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCart(prod, defaultSize, defaultColor);
                      onClose();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D8C29A] py-2.5 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] transition-colors cursor-pointer"
                  >
                    <span>{lang === 'bn' ? 'ব্যাগে যোগ করুন' : 'Move to Bag'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
