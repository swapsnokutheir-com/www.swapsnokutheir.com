import { useState } from 'react';
import { X, Heart, Trash2, ArrowRight, CheckSquare, Square, ShoppingBag, AlertCircle } from 'lucide-react';
import type { WishlistRecord } from '../contexts/FirebaseContext';
import type { Product, CartItem } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { resolveProductMedia } from '../data/media';
import { OptimizedImage } from './OptimizedImage';

interface WishlistDrawerProps {
  open: boolean;
  lang: Lang;
  wishlist: WishlistRecord[];
  allProducts?: Product[];
  onClose: () => void;
  onRemoveItem: (productId: string) => Promise<void>;
  onClearWishlist: () => Promise<void>;
  onAddToCart: (product: Product, size: string, color: string) => void;
  onOpenCompare: (products: Product[]) => void;
  onNavigateToAccount: () => void;
}

export function WishlistDrawer({
  open,
  lang,
  wishlist,
  allProducts = [],
  onClose,
  onRemoveItem,
  onClearWishlist,
  onAddToCart,
  onOpenCompare,
  onNavigateToAccount,
}: WishlistDrawerProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [clearConfirm, setClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);

  if (!open) return null;

  const toggleSelect = (productId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedIds.size === wishlist.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(wishlist.map((w) => w.productId)));
    }
  };

  const findProduct = (wishItem: WishlistRecord): Product => {
    const found = allProducts.find((p) => p.id === wishItem.productId || p.slug === wishItem.slug);
    if (found) return found;
    // Construct fallback Product object if not found in catalog cache
    return {
      id: wishItem.productId,
      sku: `SK-${wishItem.productId.slice(0, 6)}`,
      vendor_id: null,
      brand_name: 'SWAPNO KUTHEIR',
      department: 'men',
      category: wishItem.category || 'Clothing',
      name: wishItem.name,
      name_bn: wishItem.nameBn || wishItem.name,
      slug: wishItem.slug,
      description: 'Export-grade artisan tailoring specification.',
      description_bn: 'উন্নতমানের এক্সপোর্ট গ্রেড পোশাক।',
      fabric: 'Supima Cotton & Handloom Blend',
      care_instructions: 'Dry clean recommended.',
      price_bdt: Number(wishItem.priceBdt || 1500),
      compare_at_bdt: null,
      discount_pct: 0,
      sizes_json: JSON.stringify([wishItem.selectedSize || 'M']),
      colors_json: JSON.stringify([wishItem.selectedColor || 'Obsidian Black']),
      stock_qty: 25,
      media_key: wishItem.mediaKey || 'shirts_tailoring',
      images_json: '[]',
      video_url: null,
      size_chart_json: '[]',
      delivery_info: 'Standard express delivery',
      featured: 0,
      sales_count: 0,
      status: 'active',
    } as Product;
  };

  const handleQuickAddAll = () => {
    for (const item of wishlist) {
      const prod = findProduct(item);
      onAddToCart(prod, item.selectedSize || 'M', item.selectedColor || 'Obsidian Black');
    }
  };

  const handleCompareSelected = () => {
    const productsToCompare = wishlist
      .filter((w) => selectedIds.has(w.productId))
      .map((w) => findProduct(w));
    if (productsToCompare.length >= 2) {
      onOpenCompare(productsToCompare);
    }
  };

  const handleClearAllConfirmed = async () => {
    setClearing(true);
    try {
      await onClearWishlist();
      setSelectedIds(new Set());
      setClearConfirm(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#050608]/80 backdrop-blur-xs">
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-[#D8C29A]/30 bg-[#0B1422] text-[#F7F4ED] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Wishlist Drawer"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#17191C] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Heart className="h-5 w-5 text-[#D8C29A] fill-[#D8C29A]/20" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F7F4ED]">
                {lang === 'bn' ? `উইশলিস্ট (${wishlist.length})` : `Saved Wishlist (${wishlist.length})`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToAccount();
                }}
                className="text-[11px] font-medium text-[#D8C29A] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'অ্যাকাউন্ট উইশলিস্ট ম্যানেজমেন্ট →' : 'Open Account Wishlist Dashboard →'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wishlist drawer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#172A43] text-[#D8C29A] hover:text-[#F7F4ED] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {wishlist.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <Heart className="mx-auto h-10 w-10 text-[#D8C29A]/40" />
              <p className="text-sm font-medium text-[#F7F4ED]">
                {lang === 'bn' ? 'আপনার উইশলিস্ট খালি।' : 'Your wishlist is currently empty.'}
              </p>
              <p className="text-xs text-[#9B7950] max-w-xs mx-auto">
                Tap the heart icon on any product card or detail view to save garments for future sessions.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 rounded-md bg-[#D8C29A] px-5 py-2.5 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] cursor-pointer"
              >
                {lang === 'bn' ? 'কালেকশন ব্রাউজ করুন' : 'Browse Collection'}
              </button>
            </div>
          ) : (
            <>
              {/* Batch Actions Toolbar */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3 text-xs">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="inline-flex items-center gap-1.5 text-[#D8C29A] hover:underline cursor-pointer"
                >
                  {selectedIds.size === wishlist.length ? (
                    <CheckSquare className="h-4 w-4" />
                  ) : (
                    <Square className="h-4 w-4 text-[#9B7950]" />
                  )}
                  <span>{selectedIds.size === wishlist.length ? 'Deselect All' : 'Select All'}</span>
                </button>

                <div className="flex items-center gap-3">
                  {selectedIds.size >= 2 && (
                    <button
                      type="button"
                      onClick={handleCompareSelected}
                      className="rounded border border-[#D8C29A]/40 bg-[#172A43] px-2.5 py-1 text-xs font-medium text-[#D8C29A] hover:border-[#D8C29A] cursor-pointer"
                    >
                      Compare ({selectedIds.size})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setClearConfirm(true)}
                    className="text-xs text-[#E0736D] hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Clear All Confirmation Dialog */}
              {clearConfirm && (
                <div className="rounded-lg border border-[#E0736D]/50 bg-[#17191C] p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-5 w-5 text-[#E0736D] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold text-[#F7F4ED]">
                        Clear all {wishlist.length} saved wishlist items?
                      </div>
                      <div className="text-[11px] text-[#9B7950]">
                        This will remove all items from your cloud synchronized wishlist.
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setClearConfirm(false)}
                      className="rounded border border-white/15 px-3 py-1 text-xs text-[#F7F4ED] hover:bg-white/5 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={clearing}
                      onClick={() => void handleClearAllConfirmed()}
                      className="rounded bg-[#E0736D] px-3 py-1 text-xs font-semibold text-white hover:bg-[#D0625D] disabled:opacity-50 cursor-pointer"
                    >
                      {clearing ? 'Clearing...' : 'Confirm Clear All'}
                    </button>
                  </div>
                </div>
              )}

              {/* Wishlist Items List */}
              <div className="space-y-3">
                {wishlist.map((item) => {
                  const isSelected = selectedIds.has(item.productId);
                  const prod = findProduct(item);

                  return (
                    <div
                      key={item.productId}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                        isSelected ? 'border-[#D8C29A] bg-[#172A43]/40' : 'border-white/10 bg-[#17191C]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleSelect(item.productId)}
                          className="text-[#D8C29A] shrink-0 cursor-pointer"
                          aria-label={isSelected ? 'Deselect item' : 'Select item'}
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4" />
                          ) : (
                            <Square className="h-4 w-4 text-[#9B7950]" />
                          )}
                        </button>
                        <OptimizedImage
                          src={resolveProductMedia(item.mediaKey)}
                          alt={item.name}
                          aspectRatio="1/1"
                          containerClassName="h-16 w-16 rounded-lg border border-white/10 shrink-0"
                          className="object-cover"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="truncate text-xs font-semibold text-[#F7F4ED]">{item.name}</div>
                          <div className="text-[11px] text-[#9B7950]">
                            {item.category} · {item.selectedColor} · Size {item.selectedSize}
                          </div>
                          <div className="font-mono-tabular text-xs font-bold text-[#D8C29A]">
                            BDT {Number(item.priceBdt).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onAddToCart(prod, item.selectedSize || 'M', item.selectedColor || 'Obsidian Black')}
                          className="inline-flex items-center gap-1 rounded bg-[#D8C29A] px-3 py-1.5 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] transition-colors cursor-pointer"
                          title="Move or Add to Bag"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Add</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveItem(item.productId)}
                          aria-label={`Remove ${item.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-[#0B1422] text-[#9B7950] hover:border-[#E0736D] hover:text-[#E0736D] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {wishlist.length > 0 && (
          <div className="border-t border-white/10 bg-[#17191C] p-5 space-y-3">
            <button
              type="button"
              onClick={handleQuickAddAll}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D8C29A] py-3 text-xs sm:text-sm font-semibold text-[#0B1422] hover:bg-[#E7D5B3] transition-colors cursor-pointer shadow-md"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{lang === 'bn' ? 'সব আইটেম একসাথে ব্যাগে নিন (Quick Add All)' : 'Quick Add All to Cart'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <div className="text-center text-[11px] text-[#9B7950]">
              All items are saved securely in your Cloud Firestore wishlist.
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
