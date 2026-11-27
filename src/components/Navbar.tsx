import { useState, type FormEvent } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { COPY, type Lang } from '../data/i18n';

interface NavbarProps {
  lang: Lang;
  onToggleLang: (lang: Lang) => void;
  bagCount: number;
  wishlistCount: number;
  isPrivilegedUser?: boolean;
  userName?: string | null;
  currentPath: string;
  onNavigateUrl: (url: string) => void;
  onOpenLiza: () => void;
  onOpenBag: () => void;
  onOpenAccount: () => void;
  onOpenWishlist?: () => void;
}

export function Navbar({
  lang,
  onToggleLang,
  bagCount,
  wishlistCount,
  isPrivilegedUser = false,
  userName,
  currentPath,
  onNavigateUrl,
  onOpenLiza,
  onOpenBag,
  onOpenAccount,
  onOpenWishlist,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const t = COPY[lang].nav;

  const leadershipMatches = (() => {
    const q = searchTerm.trim().toLowerCase();
    if (q.length < 2) return [];
    const profiles = [
      {
        slug: '/chairman',
        title: lang === 'bn' ? 'প্রতিষ্ঠাতা ও চেয়ারম্যান — Sumon Hossain' : 'Founder & Chairman — Sumon Hossain',
        subtitle: lang === 'bn' ? 'অফিসিয়াল ভিজিটিং কার্ড দেখুন' : 'Open Official Visiting Card',
        keywords: 'chairman founder sumon visiting card চেয়ারম্যান প্রতিষ্ঠাতা ভিজিটিং কার্ড সুমন',
      },
      {
        slug: '/managing-director',
        title: lang === 'bn' ? 'ম্যানেজিং ডিরেক্টর — Emon Sheikh' : 'Managing Director — Emon Sheikh',
        subtitle: lang === 'bn' ? 'অফিসিয়াল ভিজিটিং কার্ড দেখুন' : 'Open Official Visiting Card',
        keywords: 'managing director md emon visiting card ম্যানেজিং ডিরেক্টর ভিজিটিং কার্ড ইমন',
      },
    ];
    return profiles.filter((p) => p.keywords.includes(q));
  })();

  const handleNav = (action: () => void) => {
    setMobileMenuOpen(false);
    action();
  };

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    setMobileMenuOpen(false);
    onNavigateUrl(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
  };

  const navLinkClass = (pathPrefix: string) =>
    `whitespace-nowrap shrink-0 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
      currentPath === pathPrefix || (pathPrefix !== '/' && currentPath.startsWith(pathPrefix))
        ? 'text-[#D6C19A] underline decoration-[#D6C19A]/70 underline-offset-4'
        : 'text-[#B8AA96] hover:text-[#F7F5F0]'
    }`;

  return (
    <header className="relative z-40 border-b border-white/15 bg-[#17243A] text-[#F7F5F0]">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 lg:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Crest & Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav(() => onNavigateUrl('/'));
          }}
          className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6C19A] rounded"
          aria-label="Swapno Kutheir Home"
        >
          <BrandMark variant="dark" className="h-8 w-8" />
        </a>

        {/* Zone 2: Desktop Search + Clean Nav Links */}
        <div className="hidden lg:flex flex-1 items-center justify-center gap-6 min-w-0">
          <form onSubmit={submitSearch} className="relative w-56 xl:w-68 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B8AA96]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                lang === 'bn' ? 'পোশাক বা চেয়ারম্যান কার্ড খুঁজুন...' : 'Search shirts, Chairman, GSM...'
              }
              className="w-full rounded-md border border-white/15 bg-[#0F1A2C] pl-9 pr-3 py-1.5 text-xs text-[#F7F5F0] placeholder:text-[#B8AA96]/80 focus:border-[#D6C19A] focus:outline-none"
            />
            {leadershipMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-md border border-[#D6C19A]/50 bg-[#0F1A2C] p-1.5 shadow-xl space-y-1">
                {leadershipMatches.map((m) => (
                  <button
                    key={m.slug}
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      handleNav(() => onNavigateUrl(m.slug));
                    }}
                    className="w-full rounded px-2.5 py-2 text-left hover:bg-[#17243A] transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-[#D6C19A] truncate">{m.title}</div>
                    <div className="text-[10px] text-[#F7F5F0]">{m.subtitle} →</div>
                  </button>
                ))}
              </div>
            )}
          </form>

          <nav className="flex items-center gap-5" aria-label="Primary">
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/shop'))}
              className={navLinkClass('/shop')}
            >
              {t.catalogue}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/category/panjabi'))}
              className={navLinkClass('/category/panjabi')}
            >
              {lang === 'bn' ? 'পাঞ্জাবি' : 'Panjabi'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/try-on'))}
              className={navLinkClass('/try-on')}
            >
              {t.tryOn}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/brand-kit'))}
              className={navLinkClass('/brand-kit')}
            >
              {lang === 'bn' ? 'ব্র্যান্ড কিট' : 'Brand Kit'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(onOpenLiza)}
              className="whitespace-nowrap shrink-0 text-xs sm:text-sm font-medium text-[#D6C19A] hover:text-[#F7F5F0] transition-colors cursor-pointer"
            >
              {t.liza}
            </button>
            {isPrivilegedUser && (
              <button
                type="button"
                onClick={() => handleNav(() => onNavigateUrl('/admin'))}
                className={navLinkClass('/admin')}
              >
                {t.admin}
              </button>
            )}
          </nav>
        </div>

        {/* Zone 3: Language Switcher, Wishlist, Account, Bag, Mobile Trigger */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Language Switcher (বাংলা / EN) */}
          <div className="inline-flex rounded border border-white/15 bg-[#0F1A2C] p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => onToggleLang('bn')}
              className={`rounded-sm px-2 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                lang === 'bn' ? 'bg-[#1F304D] text-[#F7F5F0] font-semibold' : 'text-[#B8AA96] hover:text-[#F7F5F0]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`rounded-sm px-2 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                lang === 'en' ? 'bg-[#D6C19A] text-[#17243A] font-semibold' : 'text-[#B8AA96] hover:text-[#F7F5F0]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleNav(() => {
              if (onOpenWishlist) onOpenWishlist();
              else onNavigateUrl('/account');
            })}
            aria-label={lang === 'bn' ? 'উইশলিস্ট' : 'Wishlist'}
            className="relative hidden sm:inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#0F1A2C] text-[#F7F5F0] hover:border-[#D6C19A] hover:text-[#D6C19A] transition-colors cursor-pointer"
          >
            <Heart className="h-4 w-4" />
            {wishlistCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-sm bg-[#D6C19A] px-1 text-[10px] font-bold text-[#17243A] font-mono-tabular">
                {wishlistCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNav(onOpenAccount)}
            aria-label={userName ? `${userName} Account` : lang === 'bn' ? 'অ্যাকাউন্ট' : 'Account'}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded border border-white/15 bg-[#0F1A2C] px-2.5 text-xs text-[#F7F5F0] hover:border-[#D6C19A] transition-colors cursor-pointer whitespace-nowrap"
          >
            <User className="h-3.5 w-3.5 text-[#D6C19A]" />
            <span className="hidden xl:inline max-w-[90px] truncate">
              {userName || (lang === 'bn' ? 'লগইন' : 'Account')}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#D6C19A] px-3 sm:px-3.5 py-2 text-xs font-semibold tracking-wide text-[#17243A] hover:bg-[#E4D3B2] transition-colors cursor-pointer font-mono-tabular"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">{t.bag}</span>
            <span>({bagCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#0F1A2C] text-[#F7F5F0] hover:border-[#D6C19A] cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-white/15 bg-[#17243A] px-4 py-4 space-y-3">
          <form onSubmit={submitSearch} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#B8AA96]" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                lang === 'bn' ? 'পোশাক বা চেয়ারম্যান কার্ড খুঁজুন...' : 'Search shirts, Chairman, GSM...'
              }
              className="w-full rounded-md border border-white/15 bg-[#0F1A2C] pl-9 pr-3 py-2.5 text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]"
            />
            {leadershipMatches.length > 0 && (
              <div className="mt-2 rounded-md border border-[#D6C19A]/45 bg-[#0F1A2C] p-1.5 space-y-1">
                {leadershipMatches.map((m) => (
                  <button
                    key={m.slug}
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      handleNav(() => onNavigateUrl(m.slug));
                    }}
                    className="w-full rounded px-2.5 py-2 text-left hover:bg-[#17243A] cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#D6C19A]">{m.title}</div>
                    <div className="text-[11px] text-[#F7F5F0]">{m.subtitle} →</div>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="grid grid-cols-2 gap-1.5 text-sm">
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/shop'))}
              className="text-left px-3 py-2.5 font-medium text-[#F7F5F0] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {t.catalogue}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/category/panjabi'))}
              className="text-left px-3 py-2.5 font-medium text-[#F7F5F0] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {lang === 'bn' ? 'পাঞ্জাবি ও ঐতিহ্যবাহী' : 'Panjabi & Heritage'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/try-on'))}
              className="text-left px-3 py-2.5 font-medium text-[#F7F5F0] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {t.tryOn}
            </button>
            <button
              type="button"
              onClick={() => handleNav(onOpenLiza)}
              className="text-left px-3 py-2.5 font-medium text-[#D6C19A] rounded border border-[#D6C19A]/35 bg-[#0F1A2C]"
            >
              {t.liza}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/brand-kit'))}
              className="text-left px-3 py-2.5 font-medium text-[#B8AA96] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {lang === 'bn' ? 'ব্র্যান্ড কিট ও লোগো' : 'Brand Kit & Logo'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/track-order'))}
              className="text-left px-3 py-2.5 font-medium text-[#F7F5F0] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {lang === 'bn' ? 'অর্ডার ট্র্যাক করুন' : 'Track Order'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/account'))}
              className="text-left px-3 py-2.5 font-medium text-[#F7F5F0] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {lang === 'bn' ? 'অ্যাকাউন্ট ও উইশলিস্ট' : 'Account & Wishlist'}
            </button>
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/seller'))}
              className="text-left px-3 py-2.5 font-medium text-[#B8AA96] rounded border border-white/15 bg-[#0F1A2C]"
            >
              {lang === 'bn' ? 'সেলার পোর্টাল' : 'Seller Portal'}
            </button>
          </div>

          {isPrivilegedUser && (
            <button
              type="button"
              onClick={() => handleNav(() => onNavigateUrl('/admin'))}
              className="block w-full text-left px-3 py-2.5 text-sm font-semibold text-[#D6C19A] rounded border border-[#D6C19A]/35 bg-[#0F1A2C]"
            >
              {t.admin}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
