import { useState } from 'react';
import { ChevronDown, ShieldCheck, Truck } from 'lucide-react';
import type { Lang } from '../data/i18n';
import type { LeadershipProfile, PublicSocialLink } from '../types/commerce';
import { ContactCenterPage } from './ContactCenterPage';

export type PolicyPageKind =
  | 'about'
  | 'contact'
  | 'faq'
  | 'shipping-policy'
  | 'returns-refund'
  | 'privacy-policy'
  | 'terms';

interface PolicyPagesProps {
  kind: PolicyPageKind;
  lang: Lang;
  seoSettings?: Record<string, string>;
  socialLinks?: PublicSocialLink[];
  leadershipCards?: LeadershipProfile[];
  mapsApiKey?: string;
  onNavigateUrl: (url: string) => void;
  onOpenLiza: () => void;
}

export function PolicyPages({
  kind,
  lang,
  seoSettings = {},
  socialLinks = [],
  leadershipCards = [],
  mapsApiKey = '',
  onNavigateUrl,
  onOpenLiza,
}: PolicyPagesProps) {
  const [openFaq, setOpenFaq] = useState<number>(0);

  if (kind === 'about') {
    const hqAddress =
      seoSettings.office_address ||
      seoSettings.flagship_address ||
      'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh';
    const supportPhone = seoSettings.support_phone || '+8809658182256';
    const supportEmail = seoSettings.support_email || 'info@swapsnokutheir.com';

    return (
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-8 text-[#F5F0E7]">
        <div className="space-y-2 border-b border-white/10 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            INSTITUTIONAL PROFILE · SWAPNO KUTHEIR | স্বপ্ন কুঠির
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
            {lang === 'bn'
              ? 'স্বপ্ন কুঠির ও রেডবাড ইন্টারন্যাশনাল — বাংলাদেশের এক্সপোর্ট গার্মেন্টস ও প্রিমিয়াম রিটেইল প্রতিষ্ঠান'
              : 'Swapno Kutheir & Redbud International — Export Garment Institution & Luxury Commerce'}
          </h1>
          <p className="text-sm text-[#C8B69E] max-w-3xl leading-relaxed">
            {lang === 'bn'
              ? 'ফরিদপুর প্রধান কার্যালয় থেকে পরিচালিত স্বপ্ন কুঠির (swapsnokutheir.com) বিশ্বমানের রপ্তানি-পরবর্তী বায়ার-স্পেক গার্মেন্টস, নিজস্ব অ্যাটেলিয়ার সংগ্রহ এবং এআই-চালিত আধুনিক রিটেইল সেবা সারাদেশের ৬৪ জেলায় পৌঁছে দেয়।'
              : 'Headquartered in Faridpur, Dhaka Division, Swapno Kutheir (swapsnokutheir.com) operates alongside Redbud International Export House to deliver AQL 2.5 verified post-shipment apparel, heritage Bengali craftsmanship, and nationwide 64-district Cash on Delivery.'}
          </p>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 sm:p-8 space-y-4 text-sm leading-relaxed text-[#C8B69E]">
          <p>
            {lang === 'bn'
              ? 'বাংলাদেশ বিশ্বমানের পোশাক ও লাইফস্টাইল পণ্য রপ্তানিতে অন্যতম শীর্ষ দেশ হলেও ইউরোপীয় ও আন্তর্জাতিক ব্র্যান্ডের স্পেসিফিকেশনে তৈরি পণ্য দেশের বাজারে সহজলভ্য নয়। স্বপ্ন কুঠির শিপমেন্ট-পরবর্তী যাচাইকৃত অরিজিনাল এক্সপোর্ট সারপ্লাস লট ও হাতে তৈরি ঐতিহ্যবাহী পোশাক সরাসরি আপনার হাতে পৌঁছে দেয়।'
              : 'Bangladesh produces tailoring and lifestyle goods for the world’s leading houses, yet buyer-spec lots rarely enter local retail. Swapno Kutheir inspects export-grade craftsmanship alongside heritage artisan collections—delivering verifiable quality and factory-direct pricing across all 64 districts and global markets.'}
          </p>
          <p>
            {lang === 'bn'
              ? 'প্রতিটি পিস আমাদের AQL 2.5 কোয়ালিটি চেক, GSM মেজারমেন্ট ভেরিফিকেশন এবং নিরাপদ প্যাকেজিংয়ের মাধ্যমে ডিসপ্যাচ করা হয়। LISA দ্বিভাষিক কনসিয়ার্জ ও ভার্চুয়াল ট্রাই-অন প্রযুক্তির মাধ্যমে কেনাকাটা আরও নির্ভুল ও স্বচ্ছ হয়েছে।'
              : 'Every release undergoes AQL 2.5 specification inspection and GSM fabric verification, accompanied by transparent 6-month price tracking, LIZA bilingual sizing guidance, and privacy-respecting AI Virtual Try-On.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-[#131418] p-5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
              {lang === 'bn' ? 'প্রতিষ্ঠানের কাজ ও বিভাগসমূহ' : 'Core Operations & Capabilities'}
            </p>
            <ul className="space-y-1.5 text-xs text-[#C8B69E]">
              <li>• {lang === 'bn' ? 'রপ্তানি-পরবর্তী যাচাইকৃত গার্মেন্টস রিলিজ' : 'Post-Shipment AQL 2.5 Verified Export Releases'}</li>
              <li>• {lang === 'bn' ? 'এক্সিকিউটিভ মেনসওয়্যার, পাঞ্জাবি ও ফুটওয়্যার' : 'Executive Menswear, Heritage Panjabi & Footwear'}</li>
              <li>• {lang === 'bn' ? '৬৪ জেলায় ক্যাশ অন ডেলিভারি লজিস্টিকস' : 'Nationwide 64-District Cash on Delivery Logistics'}</li>
              <li>• {lang === 'bn' ? 'মাল্টি-ভেন্ডর সেলার ও অ্যাফিলিয়েট ইকোসিস্টেম' : 'Verified Multi-Vendor Artisan Marketplace'}</li>
            </ul>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#131418] p-5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
              {lang === 'bn' ? 'নির্বাহী নেতৃত্ব' : 'Executive Leadership'}
            </p>
            <div className="space-y-2 text-xs text-[#C8B69E]">
              <div>
                <p className="font-semibold text-[#F5F0E7]">Sumon Hossain</p>
                <p>{lang === 'bn' ? 'চেয়ারম্যান · স্বপ্ন কুঠির ও রেডবাড ইন্টারন্যাশনাল' : 'Chairman · Swapno Kutheir & Redbud International'}</p>
                <button
                  type="button"
                  onClick={() => onNavigateUrl('/chairman')}
                  className="mt-1 text-[#D6C19A] underline underline-offset-4 hover:text-[#F5F0E7] cursor-pointer"
                >
                  {lang === 'bn' ? 'চেয়ারম্যান প্রোফাইল দেখুন →' : 'View Chairman Profile →'}
                </button>
              </div>
              <div className="pt-2 border-t border-white/10">
                <p className="font-semibold text-[#F5F0E7]">Emon Sheikh</p>
                <p>{lang === 'bn' ? 'ম্যানেজিং ডিরেক্টর · স্বপ্ন কুঠির' : 'Managing Director · Swapno Kutheir'}</p>
                <button
                  type="button"
                  onClick={() => onNavigateUrl('/managing-director')}
                  className="mt-1 text-[#D6C19A] underline underline-offset-4 hover:text-[#F5F0E7] cursor-pointer"
                >
                  {lang === 'bn' ? 'ম্যানেজিং ডিরেক্টর প্রোফাইল দেখুন →' : 'View Managing Director Profile →'}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#131418] p-5 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
              {lang === 'bn' ? 'প্রধান কার্যালয় ও যোগাযোগ' : 'Corporate HQ & Verification'}
            </p>
            <p className="text-xs text-[#C8B69E] leading-relaxed">{hqAddress}</p>
            <p className="text-xs text-[#F5F0E7]">Helpline: {supportPhone}</p>
            <p className="text-xs text-[#F5F0E7]">Email: {supportEmail}</p>
            <p className="text-xs text-[#D6C19A]">Web: https://swapsnokutheir.com</p>
            <button
              type="button"
              onClick={() => onNavigateUrl('/contact')}
              className="mt-2 inline-block rounded border border-[#D6C19A]/40 px-3 py-1.5 text-xs font-medium text-[#D6C19A] hover:bg-[#D6C19A] hover:text-[#0A0B0D] transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'অফিস লোকেশন ও যোগাযোগ' : 'Contact & Office Map'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (kind === 'contact') {
    return (
      <ContactCenterPage
        lang={lang}
        seoSettings={seoSettings}
        socialLinks={socialLinks}
        leadershipCards={leadershipCards}
        mapsApiKey={mapsApiKey}
        onNavigateUrl={onNavigateUrl}
        onOpenLiza={onOpenLiza}
      />
    );
  }

  if (kind === 'faq') {
    const faqs =
      lang === 'bn'
        ? [
            {
              q: 'পোশাক ও পণ্যগুলো কি আসলেই অরিজিনাল এক্সপোর্ট কোয়ালিটির?',
              a: 'হ্যাঁ। আমাদের মূল কালেকশন বাংলাদেশি রপ্তানিকারক ফ্যাক্টরির শিপমেন্ট-পরবর্তী যাচাইকৃত সারপ্লাস লট এবং নিজস্ব অ্যাটেলিয়ার কালেকশন। প্রতিটি পণ্যের GSM ও বিস্তারিত স্পেসিফিকেশন পণ্যের পেজে উল্লেখ থাকে।',
            },
            {
              q: 'ডেলিভারি চার্জ ও সময় কত লাগে?',
              a: 'ঢাকা মেট্রোতে ২৪–৪৮ ঘণ্টা (চার্জ ৳৮০) এবং সারাদেশে ২–৪ কর্মদিবস (চার্জ ৳১৫০)। ৳৫,০০০ বা তার বেশি অর্ডারে ডেলিভারি সম্পূর্ণ ফ্রি।',
            },
            {
              q: 'ক্যাশ অন ডেলিভারি (COD) কি সারা বাংলাদেশে পাওয়া যায়?',
              a: 'হ্যাঁ, সারাদেশে ক্যাশ অন ডেলিভারি চালু রয়েছে। bKash, Nagad এবং SSLCommerz মার্চেন্ট গেটওয়ে ক্রেডেনশিয়াল সংযুক্ত হলে ডিজিটাল পেমেন্টও সরাসরি সক্রিয় হবে।',
            },
            {
              q: 'ভার্চুয়াল ট্রাই-অন ছবি কি গোপন থাকে?',
              a: 'সম্পূর্ণ গোপন। কেবল আপনার স্পষ্ট সম্মতির পরই প্রিভিউ তৈরি হয় এবং যেকোনো সময় এক ক্লিকে আপনার ছবি ও প্রিভিউ সার্ভার থেকে মুছে ফেলতে পারবেন।',
            },
          ]
        : [
            {
              q: 'Are your garments genuine post-shipment export lots?',
              a: 'Yes. Every lot is inspected in Bangladesh for authentic buyer-spec GSM weight, construction, and finish—alongside our flagship artisan collections.',
            },
            {
              q: 'How much is shipping and how fast do you deliver?',
              a: 'Dhaka Metro orders arrive within 24–48 hours (BDT 80). Nationwide delivery takes 2–4 business days (BDT 150). Orders BDT 5,000+ qualify for free delivery.',
            },
            {
              q: 'What payment methods are active?',
              a: 'Cash on Delivery (COD) is active nationwide across all 64 districts. bKash, Nagad, and SSLCommerz activate when merchant gateway keys are provisioned.',
            },
            {
              q: 'How is my privacy protected in AI Try-On & Order Tracking?',
              a: 'Try-On requires explicit opt-in consent and offers instant 1-click deletion. Public order lookup masks personal names unless phone verification or account ownership matches.',
            },
          ];

    return (
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6 text-[#F5F0E7]">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">FAQ</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
          {lang === 'bn' ? 'সচরাচর জিজ্ঞাসিত প্রশ্নোত্তর' : 'Frequently Asked Questions'}
        </h1>
        <div className="space-y-3">
          {faqs.map((f, idx) => (
            <div key={idx} className="rounded-lg border border-white/10 bg-[#131418] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq((prev) => (prev === idx ? -1 : idx))}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-[#F5F0E7] hover:bg-[#1A1C22]/60 transition-colors cursor-pointer"
              >
                <span>{f.q}</span>
                <ChevronDown
                  className={`h-4 w-4 text-[#D6C19A] transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                />
              </button>
              {openFaq === idx && (
                <div className="border-t border-white/10 bg-[#0B0C0F]/80 px-5 py-4 text-sm text-[#C8B69E] leading-relaxed">
                  {f.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }

  const contentMap: Record<
    Exclude<PolicyPageKind, 'about' | 'contact' | 'faq'>,
    { titleEn: string; titleBn: string; pointsEn: string[]; pointsBn: string[] }
  > = {
    'shipping-policy': {
      titleEn: 'Shipping & Nationwide Delivery Policy',
      titleBn: 'ডেলিভারি ও শিপিং নীতিমালা',
      pointsEn: [
        'Dhaka Metro Delivery: 24–48 hours at a flat rate of BDT 80.',
        'Nationwide (All 64 Districts): 2–4 business days via verified courier partners at BDT 150.',
        'Complimentary Free Delivery: Automatically applied to all orders of BDT 5,000 or more.',
        'Real-Time Tracking: Every order receives a SK-2026-XXXX tracking code upon confirmation.',
      ],
      pointsBn: [
        'ঢাকা মেট্রো ডেলিভারি: ২৪–৪৮ ঘণ্টার মধ্যে (ডেলিভারি চার্জ ৳৮০)।',
        'সারাদেশ (৬৪ জেলা): ২–৪ কর্মদিবসের মধ্যে (ডেলিভারি চার্জ ৳১৫০)।',
        'ফ্রি ডেলিভারি: ৳৫,০০০ বা তদূর্ধ্ব অর্ডারে কোনো ডেলিভারি চার্জ নেই।',
        'অর্ডার ট্র্যাকিং: প্রতিটি অর্ডারে SK-2026-XXXX ট্র্যাকিং আইডি প্রদান করা হয়।',
      ],
    },
    'returns-refund': {
      titleEn: '7-Day Returns, Exchange & Refund Policy',
      titleBn: '৭ দিনের সহজ রিটার্ন ও এক্সচেঞ্জ নীতিমালা',
      pointsEn: [
        'Eligibility: Unused, unwashed garments with original export tags and packaging intact within 7 days of receipt.',
        'Instant Size Exchange: If sizing feels off, request an immediate size swap via Order Tracking or LISA Concierge.',
        'Defective or Wrong Item: Zero return shipping charge—we arrange pickup and replacement or full refund.',
      ],
      pointsBn: [
        'শর্তাবলি: ডেলিভারি পাওয়ার ৭ দিনের মধ্যে অব্যবহৃত ও ট্যাগ অক্ষত অবস্থায় রিটার্ন বা সাইজ পরিবর্তন করা যাবে।',
        'সহজ সাইজ এক্সচেঞ্জ: সাইজে সমস্যা হলে অর্ডার ট্র্যাকিং বা লিসার মাধ্যমে দ্রুত এক্সচেঞ্জ অনুরোধ করুন।',
        'ত্রুটিপূর্ণ পণ্য: কোনো অতিরিক্ত চার্জ ছাড়াই পরিবর্তন বা সম্পূর্ণ রিফান্ড প্রদান করা হবে।',
      ],
    },
    'privacy-policy': {
      titleEn: 'Privacy, Security & AI Consent Policy',
      titleBn: 'গোপনীয়তা ও তথ্য সুরক্ষা নীতিমালা',
      pointsEn: [
        'Order Privacy: Customer phone numbers and full shipping addresses are never exposed in unauthenticated tracking lookups.',
        'AI Virtual Try-On Privacy: Portraits are processed only after explicit opt-in consent and can be permanently purged with one click.',
        'Zero Third-Party Ad Tracking: Your measurement profile and saved wardrobe remain strictly private.',
      ],
      pointsBn: [
        'অর্ডার গোপনীয়তা: ফোন নম্বর যাচাই ছাড়া কোনো গ্রাহকের পূর্ণ নাম বা ঠিকানা পাবলিক ট্র্যাকিংয়ে প্রদর্শিত হয় না।',
        'এআই ট্রাই-অন সুরক্ষা: কেবল আপনার সম্মতিতে প্রিভিউ তৈরি হয় এবং আপনি চাইলে যেকোনো সময় তা মুছে ফেলতে পারেন।',
      ],
    },
    terms: {
      titleEn: 'Terms of Service & Marketplace Governance',
      titleBn: 'ব্যবহারের শর্তাবলি ও মার্কেটপ্লেস নীতিমালা',
      pointsEn: [
        'All prices are listed transparently in Bangladeshi Taka (BDT) and computed server-side at checkout.',
        'Multi-vendor merchants must hold verified trade licenses before listing active inventory.',
        'Affiliate attribution is strictly single-level (sale-based 6% commission, no multi-level recruitment tiers).',
      ],
      pointsBn: [
        'সকল মূল্য বাংলাদেশি টাকায় (BDT) স্বচ্ছভাবে নির্ধারিত এবং চেকআউটে সার্ভার থেকে যাচাইকৃত।',
        'মাল্টি-ভেন্ডর সেলারদের পণ্য প্রকাশের আগে ট্রেড লাইসেন্স যাচাই বাধ্যতামূলক।',
        'অ্যাফিলিয়েট প্রোগ্রাম সম্পূর্ণ সিঙ্গেল-লেভেল বিক্রয়-ভিত্তিক কমিশন নীতিতে পরিচালিত।',
      ],
    },
  };

  const doc = contentMap[kind];
  const points = lang === 'bn' ? doc.pointsBn : doc.pointsEn;

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6 text-[#F5F0E7]">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
        {kind === 'shipping-policy' ? <Truck className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
        <span>SWAPNO KUTHEIR · POLICY</span>
      </div>
      <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
        {lang === 'bn' ? doc.titleBn : doc.titleEn}
      </h1>
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 sm:p-8 space-y-3">
        {points.map((pt, i) => (
          <div key={i} className="flex items-start gap-3 text-sm text-[#C8B69E] leading-relaxed">
            <span className="font-mono-tabular text-xs font-semibold text-[#D6C19A] mt-0.5 shrink-0">
              {String(i + 1).padStart(2, '0')}.
            </span>
            <span>{pt}</span>
          </div>
        ))}
        <div className="pt-4 border-t border-white/10 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigateUrl('/shop')}
            className="rounded bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer"
          >
            {lang === 'bn' ? 'কালেকশন দেখুন' : 'Explore Collection'}
          </button>
          <button
            type="button"
            onClick={onOpenLiza}
            className="rounded border border-white/15 bg-[#0B0C0F] px-4 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            {lang === 'bn' ? 'লিজাকে জিজ্ঞাসা করুন' : 'Ask LISA Concierge'}
          </button>
        </div>
      </div>
    </section>
  );
}
