import { useEffect, useState } from 'react';
import { PackagePlus, RefreshCw, ShieldCheck, Store } from 'lucide-react';
import type { Product, UserProfile } from '../types/commerce';
import { MENS_CATEGORIES, type Lang } from '../data/i18n';

interface SellerDashboardPageProps {
  lang: Lang;
  user: UserProfile | null;
  onOpenAccount: () => void;
  onRefreshCatalogue: () => void;
}

interface VendorProfile {
  id: string;
  business_name: string;
  trade_license: string;
  contact_phone: string;
  district: string;
  status: string;
  selling_active: number;
  settlement_balance_bdt: number;
}

interface VendorOrder {
  order_number: string;
  district: string;
  order_status: string;
  payment_status: string;
  vendorSubtotalBdt: number;
  created_at: string;
  items: Array<{ sku?: string; name?: string; size?: string; color?: string; qty?: number }>;
}

export function SellerDashboardPage({
  lang,
  user,
  onOpenAccount,
  onRefreshCatalogue,
}: SellerDashboardPageProps) {
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [vendorProducts, setVendorProducts] = useState<Product[]>([]);
  const [vendorOrders, setVendorOrders] = useState<VendorOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [tradeLicense, setTradeLicense] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [district, setDistrict] = useState('Dhaka');

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [category, setCategory] = useState('Shirts');
  const [fabric, setFabric] = useState('100% Export Combed Cotton');
  const [priceBdt, setPriceBdt] = useState('2450');
  const [stockQty, setStockQty] = useState('15');
  const [description, setDescription] = useState('');

  const loadVendorData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [meRes, ordRes] = await Promise.all([
        fetch('/api/v1/vendors/me'),
        fetch('/api/v1/vendors/orders'),
      ]);
      if (meRes.ok) {
        const d = await meRes.json();
        setVendor(d.vendor || null);
        setVendorProducts(d.products || []);
      }
      if (ordRes.ok) {
        const o = await ordRes.json();
        setVendorOrders(o.orders || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadVendorData();
  }, [user]);

  const applyVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/v1/vendors/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessName, tradeLicense, contactPhone, district }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Application failed.');
      return;
    }
    setMsg(d.message || 'Seller application submitted.');
    void loadVendorData();
  };

  const publishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/v1/vendors/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku,
        name,
        nameBn: nameBn || name,
        category,
        fabric,
        priceBdt: Number(priceBdt),
        stockQty: Number(stockQty),
        description,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || 'Could not publish product.');
      return;
    }
    setMsg(`Published ${d.sku} live.`);
    setSku('');
    setName('');
    setNameBn('');
    setDescription('');
    void loadVendorData();
    onRefreshCatalogue();
  };

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-6 text-[#F5F0E7]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            {lang === 'bn' ? 'স্বপ্নকুঠির ভেন্ডর ইকোসিস্টেম' : 'SWAPNO KUTHEIR MARKETPLACE'}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'ভেরিফায়েড সেলার পোর্টাল' : 'Verified Seller Portal'}
          </h1>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => void loadVendorData()}
            className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#131418] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        )}
      </div>

      {!user ? (
        <div className="rounded-lg border border-white/10 bg-[#131418] p-8 text-center space-y-4">
          <Store className="mx-auto h-10 w-10 text-[#D6C19A]" />
          <h2 className="text-lg font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'সেলার পোর্টাল ব্যবহার করতে সাইন ইন করুন' : 'Sign in to access Seller Portal'}
          </h2>
          <p className="mx-auto max-w-md text-xs text-[#C8B69E]">
            {lang === 'bn'
              ? 'বাংলাদেশ জুড়ে ট্রেড-লাইসেন্স যাচাইকৃত ফ্যাক্টরি ও বুটিক পার্টনারদের জন্য মাল্টি-ভেন্ডর ড্যাশবোর্ড।'
              : 'Trade-license verified Bangladeshi ateliers and merchants can list products and manage order fulfillment.'}
          </p>
          <button
            type="button"
            onClick={onOpenAccount}
            className="rounded-md bg-[#D6C19A] px-5 py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn' ? 'সাইন ইন / রেজিস্টার' : 'Sign In / Register'}
          </button>
        </div>
      ) : !vendor ? (
        <form onSubmit={applyVendor} className="mx-auto max-w-xl rounded-lg border border-white/10 bg-[#131418] p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'ভেন্ডর হিসেবে আবেদন করুন' : 'Apply as a Verified Merchant'}
          </h2>
          <input
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder={lang === 'bn' ? 'ব্যবসা / ফ্যাক্টরির নাম' : 'Business / Atelier Name'}
            className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
          <input
            required
            value={tradeLicense}
            onChange={(e) => setTradeLicense(e.target.value)}
            placeholder={lang === 'bn' ? 'ট্রেড লাইসেন্স নম্বর' : 'Trade License / BIN Number'}
            className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+8801..."
              className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />
            <input
              required
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="District"
              className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />
          </div>
          {msg && <p className="text-xs text-[#D6C19A]">{msg}</p>}
          <button
            type="submit"
            className="w-full rounded-md bg-[#D6C19A] py-2.5 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn' ? 'আবেদন জমা দিন' : 'Submit Verification Application'}
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Business</span>
              <div className="mt-1 font-semibold text-[#F5F0E7]">{vendor.business_name}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Approval Status</span>
              <div className="mt-1 font-mono-tabular uppercase font-semibold text-[#F5F0E7]">
                {vendor.status} · {vendor.selling_active === 1 ? 'Active' : 'Locked'}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Listed SKUs</span>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#F5F0E7]">{vendorProducts.length}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#131418] p-4">
              <span className="text-[11px] uppercase text-[#8E867B]">Settlement Balance</span>
              <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#D6C19A]">
                BDT {vendor.settlement_balance_bdt.toLocaleString()}
              </div>
            </div>
          </div>

          {vendor.status === 'approved' && vendor.selling_active === 1 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={publishProduct} className="lg:col-span-5 rounded-lg border border-white/10 bg-[#131418] p-5 space-y-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#D6C19A] uppercase tracking-wider">
                  <PackagePlus className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'নতুন পণ্য যুক্ত করুন' : 'Publish Seller Product'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="SKU (e.g. VND-OXF-01)"
                    className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none"
                  >
                    {MENS_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Product Title (EN)"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                <input
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  placeholder="পণ্যের নাম (বাংলায়)"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                <input
                  required
                  value={fabric}
                  onChange={(e) => setFabric(e.target.value)}
                  placeholder="Material / Fabric Specification"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    type="number"
                    min={100}
                    value={priceBdt}
                    onChange={(e) => setPriceBdt(e.target.value)}
                    placeholder="Price BDT"
                    className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    placeholder="Stock Qty"
                    className="rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Construction & product specifications..."
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2 text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
                {msg && <p className="text-[#4CC38A] font-medium">{msg}</p>}
                <button
                  type="submit"
                  className="w-full rounded bg-[#D6C19A] py-2.5 font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
                >
                  {lang === 'bn' ? 'পণ্য লাইভ করুন' : 'Publish to Marketplace'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-5">
                <div className="rounded-lg border border-white/10 bg-[#131418] p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#F5F0E7]">
                    {lang === 'bn' ? 'আপনার তালিকাভুক্ত পণ্য' : 'Your Listed Products'}
                  </h3>
                  {vendorProducts.length === 0 ? (
                    <p className="text-xs text-[#C8B69E]">No listings published yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {vendorProducts.map((vp) => (
                        <div key={vp.id} className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0B0C0F] p-3">
                          <div>
                            <div className="font-semibold text-[#F5F0E7]">{vp.name}</div>
                            <div className="text-[#C8B69E] font-mono-tabular">
                              {vp.sku} · ৳{vp.price_bdt.toLocaleString()} · Stock: {vp.stock_qty}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono-tabular uppercase font-semibold text-[#D6C19A]">
                            {vp.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-white/10 bg-[#131418] p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#F5F0E7]">
                    {lang === 'bn' ? 'সেলার অর্ডারসমূহ' : 'Orders Containing Your Listings'}
                  </h3>
                  {vendorOrders.length === 0 ? (
                    <p className="text-xs text-[#C8B69E]">No orders received for your store yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs font-mono-tabular">
                      {vendorOrders.map((vo) => (
                        <div key={vo.order_number} className="rounded border border-white/10 bg-[#0B0C0F] p-3 space-y-1">
                          <div className="flex justify-between">
                            <span className="font-semibold text-[#F5F0E7]">{vo.order_number}</span>
                            <span className="uppercase text-[#4CC38A]">{vo.order_status}</span>
                          </div>
                          <div className="text-[#C8B69E]">
                            {vo.district} · Subtotal: BDT {vo.vendorSubtotalBdt.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#D6C19A]/40 bg-[#131418] p-6 flex items-start gap-3 text-xs text-[#C8B69E]">
              <ShieldCheck className="h-5 w-5 text-[#D6C19A] shrink-0" />
              <p>
                {lang === 'bn'
                  ? 'আপনার ভেন্ডর অ্যাকাউন্টটি অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে। অনুমোদিত হওয়ার পর এখান থেকে সরাসরি পণ্য আপলোড ও অর্ডার পরিচালনা করতে পারবেন।'
                  : 'Your trade license and merchant verification are pending Owner review. Selling unlocks once approved.'}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
