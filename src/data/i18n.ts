export type Lang = 'en' | 'bn';

export const MENS_CATEGORIES = [
  'All',
  "Men's T-shirts",
  'Polo shirts',
  'Shirts',
  'Trousers',
  'Chinos',
  'Jeans',
  'Jackets',
  'Hoodies',
  'Sweaters',
  'Cardigans',
  'Traditional wear',
  "Men's accessories",
  'Shoes and lifestyle products',
] as const;

export const COPY: Record<
  Lang,
  {
    nav: {
      catalogue: string;
      looks: string;
      tryOn: string;
      liza: string;
      admin: string;
      bag: string;
    };
    hero: {
      kicker: string;
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
    };
    catalogue: {
      heading: string;
      subheading: string;
      searchPlaceholder: string;
      deptMen: string;
      deptWomen: string;
      deptKids: string;
      expandNotice: string;
      inStock: string;
      lowStock: string;
      outOfStock: string;
      viewDetails: string;
    };
    looks: {
      heading: string;
      subheading: string;
      bundleSave: string;
      addBundle: string;
    };
    tryOn: {
      heading: string;
      subheading: string;
      consentLabel: string;
      disclaimer: string;
      generateBtn: string;
      deleteBtn: string;
    };
    liza: {
      title: string;
      subtitle: string;
      placeholder: string;
      micConsentPrompt: string;
      telephonyNote: string;
    };
  }
> = {
  en: {
    nav: {
      catalogue: 'Catalogue',
      looks: 'Complete Look',
      tryOn: 'Try-On',
      liza: 'LIZA',
      admin: 'Astra Center',
      bag: 'Bag',
    },
    hero: {
      kicker: 'Original Export-Grade RMG · Post-Shipment Surplus Releases',
      title: 'Buyer-spec export garments, released directly after overseas shipment.',
      subtitle:
        'Garments manufactured in Bangladesh for European & global fashion houses rarely reach local retail. When international containers dispatch, we inspect and offer the genuine post-shipment excess—bringing original export tailoring, GSM fabric quality, and factory-direct value straight to you.',
      primaryCta: 'Explore Export Surplus Collection',
      secondaryCta: 'Open Virtual Try-On',
    },
    catalogue: {
      heading: 'Original Export-Grade Menswear',
      subheading: 'Verified post-shipment surplus & atelier batches—Supima cotton, merino wool, linen, and heritage craft rarely found locally.',
      searchPlaceholder: 'Search SKU, fabric, or garment...',
      deptMen: 'Men',
      deptWomen: 'Women (Expandable)',
      deptKids: 'Kids (Expandable)',
      expandNotice: 'Women’s and Kids’ export surplus lots are expanding while Men’s international buyer-spec tailoring leads our drop.',
      inStock: 'In Stock',
      lowStock: 'Low Lot Stock',
      outOfStock: 'Lot Sold Out',
      viewDetails: 'View Garment',
    },
    looks: {
      heading: 'Complete the Export Look',
      subheading: 'Paired overseas export surplus ensembles with curated bundle pricing.',
      bundleSave: 'Bundle Savings',
      addBundle: 'Add Complete Look',
    },
    tryOn: {
      heading: 'AI Virtual Try-On Studio',
      subheading: 'Preview Swapno Kutheir (স্বপ্নকুঠির) garments on your own portrait with explicit privacy control.',
      consentLabel: 'I explicitly consent to processing my uploaded portrait solely for generating this Virtual Try-On preview, and understand I can delete it at any time.',
      disclaimer: 'AI-generated visual preview only. Real-world drape, weave texture, and fit depend on body measurements and size chart selection.',
      generateBtn: 'Generate AI Try-On Preview',
      deleteBtn: 'Delete Preview & Data',
    },
    liza: {
      title: 'LIZA Shopping & Voice Concierge',
      subtitle: 'Bilingual English & বাংলা fashion, sizing, and order assistant',
      placeholder: 'Ask LIZA in English or বাংলা (e.g. "Suggest a black Panjabi under 6500")...',
      micConsentPrompt: 'Grant microphone permission for voice input. Audio is transcribed securely on the server.',
      telephonyNote: 'Direct browser voice is active when Gemini key is set. Carrier PSTN phone calling awaits SIP/Twilio credentials.',
    },
  },
  bn: {
    nav: {
      catalogue: 'ক্যাটালগ',
      looks: 'কমপ্লিট লুক',
      tryOn: 'ট্রাই-অন',
      liza: 'লিজা',
      admin: 'অ্যাস্ট্রা সেন্টার',
      bag: 'ব্যাগ',
    },
    hero: {
      kicker: 'অরিজিনাল এক্সপোর্ট কোয়ালিটি · পোস্ট-শিপমেন্ট সারপ্লাস',
      title: 'বিদেশি বায়ারদের অরিজিনাল এক্সপোর্ট গার্মেন্টস, শিপমেন্টের পর সরাসরি আপনার হাতে।',
      subtitle:
        'বাংলাদেশ থেকে বিদেশে রপ্তানি হওয়া প্রিমিয়াম রেডিমেড গার্মেন্টস দেশের সাধারণ বাজারে খুব কমই পাওয়া যায়। শিপমেন্ট সম্পন্ন হওয়ার পর অল্প যে অরিজিনাল এক্সট্রা বা সারপ্লাস পিস থাকে, আমরা সেগুলোই যাচাই করে সরাসরি আপনাদের কাছে পৌঁছে দিই।',
      primaryCta: 'এক্সপোর্ট সারপ্লাস দেখুন',
      secondaryCta: 'ভার্চুয়াল ট্রাই-অন',
    },
    catalogue: {
      heading: 'অরিজিনাল এক্সপোর্ট-গ্রেড মেনস কালেকশন',
      subheading: 'বিদেশি বায়ারদের স্পেক অনুযায়ী তৈরি ও শিপমেন্ট-পরবর্তী যাচাইকৃত সীমিত সারপ্লাস লট—সুপিমা কটন, মেরিনো উল, লিনেন ও ঐতিহ্যবাহী পাঞ্জাবি।',
      searchPlaceholder: 'নাম, ফেব্রিক বা SKU দিয়ে খুঁজুন...',
      deptMen: 'পুরুষ',
      deptWomen: 'নারী (সম্প্রসারণযোগ্য)',
      deptKids: 'শিশু (সম্প্রসারণযোগ্য)',
      expandNotice: 'বর্তমানে পুরুষদের অরিজিনাল এক্সপোর্ট সারপ্লাস আমাদের মূল ফোকাস; পাশাপাশি উইমেন ও কিডস লট পর্যায়ক্রমে যুক্ত হচ্ছে।',
      inStock: 'স্টকে আছে',
      lowStock: 'সীমিত লট',
      outOfStock: 'লট শেষ',
      viewDetails: 'বিস্তারিত দেখুন',
    },
    looks: {
      heading: 'কমপ্লিট দ্য এক্সপোর্ট লুক',
      subheading: 'ম্যাচিং এক্সপোর্ট কোয়ালিটি আউটফিট বান্ডেল এবং বিশেষ ছাড়।',
      bundleSave: 'বান্ডেল ছাড়',
      addBundle: 'সম্পূর্ণ লুক ব্যাগে যোগ করুন',
    },
    tryOn: {
      heading: 'এআই ভার্চুয়াল ট্রাই-অন স্টুডিও',
      subheading: 'আপনার ছবিতে পোশাকের প্রিভিউ দেখুন সম্পূর্ণ গোপনীয়তা নিয়ন্ত্রণসহ।',
      consentLabel: 'আমি কেবল এই ভার্চুয়াল ট্রাই-অন প্রিভিউ তৈরির জন্য আমার ছবি ব্যবহারের সম্মতি দিচ্ছি এবং যেকোনো সময় এটি মুছে ফেলতে পারব।',
      disclaimer: 'এটি শুধুমাত্র এআই-জেনারেটেড ভিজ্যুয়াল প্রিভিউ। বাস্তব ফিট ও কাপড়ের মাপের জন্য সাইজ চার্ট দেখুন।',
      generateBtn: 'এআই ট্রাই-অন তৈরি করুন',
      deleteBtn: 'প্রিভিউ ও ডেটা মুছুন',
    },
    liza: {
      title: 'লিজা ভয়েস ও শপিং কনসিয়ার্জ',
      subtitle: 'বাংলা ও ইংরেজিতে ফ্যাশন, সাইজ ও অর্ডার সহায়তা',
      placeholder: 'বাংলা বা ইংরেজিতে জিজ্ঞাসা করুন (যেমন: "৬০০০ টাকার মধ্যে ব্ল্যাক পাঞ্জাবি দেখাও")...',
      micConsentPrompt: 'ভয়েস ইনপুটের জন্য মাইক্রোফোন ব্যবহারের অনুমতি দিন।',
      telephonyNote: 'ব্রাউজার ভয়েস সক্রিয়। সরাসরি ফোন কল ইন্টিগ্রেশনের জন্য টেলিকম ক্রেডেনশিয়াল প্রয়োজন।',
    },
  },
};
