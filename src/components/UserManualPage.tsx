import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { Lang } from '../data/i18n';

interface UserManualPageProps {
  lang: Lang;
  onNavigateUrl: (url: string) => void;
}

interface ChecklistStep {
  id: string;
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  actionLabelBn?: string;
  actionLabelEn?: string;
  actionPath?: string;
}

const OWNER_STEPS: ChecklistStep[] = [
  {
    id: 'dns_ssl',
    titleBn: '১. Cloudflare DNS ও SSL Full (Strict) যাচাই',
    titleEn: '1. Verify Cloudflare DNS & Full (Strict) SSL',
    detailBn:
      'Cloudflare-এ @ এবং www রেকর্ড Vercel-এর দিকে সেট করে SSL মোড Full (strict) রাখুন যাতে swapsnokutheir.com ও www রিডাইরেক্ট নিরাপদে কাজ করে।',
    detailEn:
      'Point root (@) and www records to Vercel and set Cloudflare SSL/TLS to Full (strict) so swapsnokutheir.com redirects securely.',
  },
  {
    id: 'env_keys',
    titleBn: '২. Vercel Production Environment Secrets সেট করা',
    titleEn: '2. Configure Vercel Production Environment Secrets',
    detailBn:
      'Vercel Settings → Environment Variables অথবা GitHub Secrets-এ GEMINI_API_KEY, SESSION_SECRET, এবং পেমেন্ট/কুরিয়ার (SSLCommerz/bKash/Nagad/Pathao) কী যোগ করুন।',
    detailEn:
      'Add GEMINI_API_KEY, SESSION_SECRET, and optional SSLCommerz/bKash/Nagad/Pathao keys in Vercel or GitHub Secrets.',
  },
  {
    id: 'apk_signing',
    titleBn: '৩. Android APK কীস্টোর সাইনিং ও assetlinks.json আপডেট',
    titleEn: '3. Sign Android Release APK & Update assetlinks.json',
    detailBn:
      'keytool দিয়ে রিলিজ কীস্টোর তৈরি করে SHA-256 ফিঙ্গারপ্রিন্টটি public/.well-known/assetlinks.json-এ দিন এবং GitHub Secrets-এ ৪টি কী যুক্ত করে Android APK workflow চালান।',
    detailEn:
      'Generate your release keystore with keytool, paste its SHA-256 into public/.well-known/assetlinks.json, and add the 4 keystore GitHub Secrets.',
  },
  {
    id: 'search_console',
    titleBn: '৪. Google Search Console-এ Sitemap জমা',
    titleEn: '4. Submit sitemap.xml in Google Search Console',
    detailBn:
      'https://swapsnokutheir.com/sitemap.xml সাবমিট করুন যাতে Rich Snippet (Brand, MerchantReturnPolicy, FAQPage, Product) Google-এ দ্রুত ইনডেক্স হয়।',
    detailEn:
      'Submit https://swapsnokutheir.com/sitemap.xml so Brand, MerchantReturnPolicy, FAQPage, and Product rich snippets index promptly.',
    actionLabelBn: 'Sitemap দেখুন',
    actionLabelEn: 'View Sitemap',
    actionPath: '/sitemap.xml',
  },
  {
    id: 'admin_verify',
    titleBn: '৫. Admin Center ও QR স্ক্যানার লাইভ পরীক্ষা',
    titleEn: '5. Verify Admin Center & QR Scanner Live',
    detailBn:
      '/admin রুটে MFA দিয়ে প্রবেশ করুন এবং /track-order ও /verify-member পেজে QR স্ক্যানার পরীক্ষা করুন।',
    detailEn:
      'Sign in to /admin with MFA and test live camera / photo QR scanning on /track-order and /verify-member.',
    actionLabelBn: 'Admin Guidelines খুলুন',
    actionLabelEn: 'Open Admin Guidelines',
    actionPath: '/ADMIN_GUIDELINES.md',
  },
];

const CHECKLIST_STORAGE_KEY = 'sk_owner_manual_checklist_v1';

export function UserManualPage({ lang, onNavigateUrl }: UserManualPageProps) {
  const [tab, setTab] = useState<'owner' | 'customer' | 'qr_mobile' | 'admin'>('owner');
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(completedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [completedIds]);

  const toggleStep = (id: string) => {
    setCompletedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const completedCount = OWNER_STEPS.filter((s) => completedIds.includes(s.id)).length;

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6 text-[#F5F0E7]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => onNavigateUrl('/')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6C19A] hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'bn' ? 'স্টোরফ্রন্টে ফিরে যান' : 'Back to Storefront'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/USER_MANUAL.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A]/45 bg-[#191B21] px-3 py-1.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A]"
          >
            <FileText className="h-3.5 w-3.5 text-[#D6C19A]" />
            <span>USER_MANUAL.md</span>
            <ExternalLink className="h-3 w-3 opacity-75" />
          </a>
          <a
            href="/ADMIN_GUIDELINES.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#131418] px-3 py-1.5 text-xs font-medium text-[#C8B69E] hover:border-[#D6C19A] hover:text-[#F5F0E7]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#D6C19A]" />
            <span>ADMIN_GUIDELINES.md</span>
          </a>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
          SWAPNO KUTHEIR · SYSTEM HANDBOOK
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
          {lang === 'bn'
            ? 'ইউজার ম্যানুয়াল ও পরবর্তী সেটআপ গাইডলাইন'
            : 'Complete User Manual & Owner Setup Checklist'}
        </h1>
        <p className="max-w-3xl text-sm text-[#C8B69E] leading-relaxed">
          {lang === 'bn'
            ? 'ডোমেইন ও সাইনড APK সেটআপের জন্য আপনার করণীয় ধাপসমূহ এবং ক্রেতা-অ্যাডমিনদের জন্য অ্যাপস ব্যবহারের পূর্ণাঙ্গ নিয়মাবলি এখানে সাজানো রয়েছে।'
            : 'Follow the interactive owner launch steps below and explore the complete bilingual guide for QR scanning, mobile installation, storefront shopping, and Admin Center operations.'}
        </p>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-lg border border-white/10 bg-[#131418] p-1.5">
        {[
          { id: 'owner', icon: ShieldCheck, bn: 'আপনার করণীয় ধাপ', en: 'Owner Action Steps' },
          { id: 'qr_mobile', icon: QrCode, bn: 'QR স্ক্যানার ও মোবাইল অ্যাপ', en: 'QR & Mobile App' },
          { id: 'customer', icon: BookOpen, bn: 'ক্রেতা ব্যবহার বিধি', en: 'Customer Guide' },
          { id: 'admin', icon: Smartphone, bn: 'অ্যাডমিন ও পার্টনার', en: 'Admin & Partners' },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#D6C19A] text-[#0A0B0D]'
                  : 'text-[#C8B69E] hover:bg-white/5 hover:text-[#F5F0E7]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? item.bn : item.en}</span>
            </button>
          );
        })}
      </div>

      {tab === 'owner' && (
        <div className="rounded-xl border border-white/12 bg-[#131418] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'প্রোডাকশন চেকলিস্ট (আপনার ধাপসমূহ)' : 'Production Go-Live Checklist'}
              </h2>
              <p className="text-xs text-[#C8B69E]">
                {lang === 'bn'
                  ? 'প্রতিটি ধাপ সম্পন্ন করে টিক চিহ্ন দিয়ে অগ্রগতি ট্র্যাক করুন।'
                  : 'Check off each completed step to track your live launch readiness.'}
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#D6C19A]">
              {completedCount} / {OWNER_STEPS.length} {lang === 'bn' ? 'সম্পন্ন' : 'Completed'}
            </span>
          </div>

          <div className="space-y-3">
            {OWNER_STEPS.map((step) => {
              const checked = completedIds.includes(step.id);
              return (
                <div
                  key={step.id}
                  className={`rounded-lg border p-4 transition-colors ${
                    checked ? 'border-[#32856A]/50 bg-[#101C18]' : 'border-white/10 bg-[#0B0C0F]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleStep(step.id)}
                      aria-label={lang === 'bn' ? step.titleBn : step.titleEn}
                      className="mt-0.5 text-[#D6C19A] hover:scale-105 transition-transform cursor-pointer"
                    >
                      {checked ? (
                        <CheckCircle2 className="h-5 w-5 text-[#4CC38A]" />
                      ) : (
                        <Circle className="h-5 w-5 text-[#8E867B]" />
                      )}
                    </button>
                    <div className="flex-1 space-y-1.5">
                      <div className="text-sm font-semibold text-[#F5F0E7]">
                        {lang === 'bn' ? step.titleBn : step.titleEn}
                      </div>
                      <p className="text-xs leading-relaxed text-[#C8B69E]">
                        {lang === 'bn' ? step.detailBn : step.detailEn}
                      </p>
                      {step.actionPath && (
                        <div className="pt-1">
                          {step.actionPath.endsWith('.md') || step.actionPath.endsWith('.xml') ? (
                            <a
                              href={step.actionPath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#D6C19A] hover:underline"
                            >
                              <span>{lang === 'bn' ? step.actionLabelBn : step.actionLabelEn}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigateUrl(step.actionPath!)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#D6C19A] hover:underline cursor-pointer"
                            >
                              <span>{lang === 'bn' ? step.actionLabelBn : step.actionLabelEn}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'qr_mobile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/12 bg-[#131418] p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#D6C19A]">
              {lang === 'bn' ? 'QR স্ক্যানার ব্যবহারের নিয়ম' : 'How to Use the QR Code Scanner'}
            </h2>
            <ul className="space-y-2 text-xs leading-relaxed text-[#C8B69E]">
              <li>
                • <strong className="text-[#F5F0E7]">অর্ডার ট্র্যাকিং (/track-order):</strong>{' '}
                {lang === 'bn'
                  ? 'ডেলিভারি স্লিপের QR বা ফিজিক্যাল পোশাকের হ্যাংট্যাগ QR স্ক্যান করলেই অর্ডারের অবস্থান অথবা পণ্যের AQL 2.5 অথেন্টিসিটি তথ্য দেখাবে।'
                  : 'Scan an order slip QR or physical garment hangtag QR to jump straight to live shipment milestones or product verification.'}
              </li>
              <li>
                • <strong className="text-[#F5F0E7]">মেম্বার ও ট্যাগ যাচাই (/verify-member):</strong>{' '}
                {lang === 'bn'
                  ? 'ডিজিটাল মেম্বারশিপ কার্ড (skqr_...) বা পণ্যের SKU ট্যাগ ক্যামেরা দিয়ে স্ক্যান করুন; ক্যামেরা না থাকলে ছবি আপলোড করেও স্ক্যান করা যাবে।'
                  : 'Scan membership cards or garment SKU hangtags via live rear camera or photo upload fallback.'}
              </li>
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => onNavigateUrl('/track-order')}
                className="rounded-md bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
              >
                {lang === 'bn' ? 'Track Order খুলুন' : 'Open Track Order'}
              </button>
              <button
                type="button"
                onClick={() => onNavigateUrl('/verify-member')}
                className="rounded-md border border-white/15 bg-[#0B0C0F] px-3.5 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
              >
                {lang === 'bn' ? 'Member Verification খুলুন' : 'Open Member Verification'}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-white/12 bg-[#131418] p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#D6C19A]">
              {lang === 'bn' ? 'মোবাইল অ্যাপ (Android & iOS)' : 'Mobile App (Android & iOS)'}
            </h2>
            <ul className="space-y-2 text-xs leading-relaxed text-[#C8B69E]">
              <li>
                • <strong className="text-[#F5F0E7]">Android Chrome WebAPK:</strong>{' '}
                {lang === 'bn'
                  ? 'ফুটারের "মোবাইল অ্যাপ (Android / iOS)" বাটনে ক্লিক করে ১-ট্যাপে কোনো সিকিউরিটি ওয়ার্নিং ছাড়াই ইনস্টল করুন।'
                  : 'Install in 1 tap via Chrome WebAPK from the footer Mobile App button with zero Play Protect warnings.'}
              </li>
              <li>
                • <strong className="text-[#F5F0E7]">Direct Android .APK:</strong>{' '}
                {lang === 'bn'
                  ? 'সাইটের ইনস্টল মোডাল থেকে সরাসরি Capacitor রিলিজ .apk ডাউনলোড করা যাবে।'
                  : 'Download the signed Capacitor release .apk directly from the in-app installer modal.'}
              </li>
              <li>
                • <strong className="text-[#F5F0E7]">iPhone / iPad (iOS Safari):</strong>{' '}
                {lang === 'bn'
                  ? 'Safari ব্রাউজারে Share (↑) → Add to Home Screen চাপুন — App Store ছাড়াই ফুল-স্ক্রিন চলবে।'
                  : 'Open in iOS Safari → Share (↑) → Add to Home Screen for an App-Store-free standalone experience.'}
              </li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'customer' && (
        <div className="rounded-xl border border-white/12 bg-[#131418] p-6 space-y-4 text-xs leading-relaxed text-[#C8B69E]">
          <h2 className="text-base font-semibold text-[#D6C19A]">
            {lang === 'bn' ? 'স্টোরফ্রন্ট শপিং ও কাস্টমার ফিচারসমূহ' : 'Storefront Shopping & Concierge Guide'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
              <div className="font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? 'সার্চ, Pinch-to-Zoom ও ভার্চুয়াল ট্রাই-অন' : 'Live Search, Fabric Zoom & AI Try-On'}
              </div>
              <p>
                {lang === 'bn'
                  ? 'হেডারের সার্চ বারে টাইপ করলেই প্রোডাক্ট সাজেশন পাবেন। প্রোডাক্ট পেজে ছবি জুম করে কাপড়ের মান ও ৬ মাসের দামের গ্রাফ দেখতে পারবেন।'
                  : 'Type in the navbar for instant live product suggestions, pinch-to-zoom on garment textures, and test outfits in /try-on with instant photo deletion.'}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
              <div className="font-semibold text-[#F5F0E7]">
                {lang === 'bn' ? '৬৪ জেলায় COD, লয়্যালটি ও LIZA কনসিয়ার্জ' : 'Nationwide COD, Loyalty Wallet & LIZA AI'}
              </div>
              <p>
                {lang === 'bn'
                  ? '৫,০০০+ টাকা অর্ডারে ফ্রি ডেলিভারি। ভেরিফায়েড ফোন নম্বরে ৩% লয়্যালটি ক্যাশব্যাক এবং বাংলা-ইংরেজি LIZA অ্যাসিস্ট্যান্ট সাপোর্ট।'
                  : 'Free shipping over BDT 5,000, 3% loyalty cashback on verified phone accounts, and 24/7 bilingual support from LIZA Concierge.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'admin' && (
        <div className="rounded-xl border border-white/12 bg-[#131418] p-6 space-y-4 text-xs leading-relaxed text-[#C8B69E]">
          <h2 className="text-base font-semibold text-[#D6C19A]">
            {lang === 'bn' ? 'অ্যাডমিন কন্ট্রোল, সেলার ও অ্যাফিলিয়েট পোর্টাল' : 'Admin Center, Multi-Vendor Seller & Affiliate'}
          </h2>
          <p>
            {lang === 'bn'
              ? 'অর্ডার ম্যানেজমেন্ট, কুরিয়ার ট্র্যাকিং কোড যুক্ত করা, প্রোডাক্ট ও ক্যাম্পেইন আপলোড এবং SEO নিয়ন্ত্রণের পূর্ণাঙ্গ নির্দেশিকার জন্য ADMIN_GUIDELINES.md পড়ুন।'
              : 'Use AstraAdminCenter (/admin) with MFA authentication to manage orders, assign Pathao/Steadfast tracking codes, publish hero campaigns, and adjust SEO meta settings.'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigateUrl('/admin')}
              className="rounded-md bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
            >
              {lang === 'bn' ? 'Admin Center (/admin)' : 'Open Admin Center'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateUrl('/seller')}
              className="rounded-md border border-white/15 bg-[#0B0C0F] px-3.5 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              {lang === 'bn' ? 'Seller Portal (/seller)' : 'Open Seller Portal'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateUrl('/affiliate')}
              className="rounded-md border border-white/15 bg-[#0B0C0F] px-3.5 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              {lang === 'bn' ? 'Affiliate Portal (/affiliate)' : 'Open Affiliate Portal'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
