import type { Lang } from './i18n';

export type SizeUnit = 'in' | 'cm';

export type SizeGuideCategoryId =
  | 'tops'
  | 'outerwear'
  | 'traditional'
  | 'bottoms'
  | 'footwear'
  | 'accessories'
  | 'women'
  | 'kids';

export interface SizeGuideColumn {
  key: string;
  labelEn: string;
  labelBn: string;
  kind: 'size' | 'equiv' | 'measure_in' | 'measure_cm';
}

export interface SizeGuideRow {
  size: string;
  /** Numeric anchor in base measurement (inches for apparel/belts, cm for footwear/kids height) used by the fit finder */
  fitAnchor: number;
  values: Record<string, string>;
}

export interface MeasuringStep {
  step: string;
  titleEn: string;
  titleBn: string;
  detailEn: string;
  detailBn: string;
}

export interface SizeGuideProfile {
  id: SizeGuideCategoryId;
  labelEn: string;
  labelBn: string;
  categoriesEn: string;
  categoriesBn: string;
  fitNotesEn: string;
  fitNotesBn: string;
  fitFinder: {
    labelEn: string;
    labelBn: string;
    unitKind: 'in_base' | 'cm_base';
    minIn: number;
    maxIn: number;
    placeholderIn: string;
    placeholderCm: string;
  };
  columns: SizeGuideColumn[];
  rows: SizeGuideRow[];
  howToMeasure: MeasuringStep[];
}

export function roundToOneDecimal(num: number): number {
  return Math.round(num * 10) / 10;
}

export function inchesToCm(inches: number): number {
  return roundToOneDecimal(inches * 2.54);
}

export function cmToInches(cm: number): number {
  return roundToOneDecimal(cm / 2.54);
}

/**
 * Formats a stored measurement value (single number or range like "38-40" or "150-160")
 * from its storage unit ('in' or 'cm') into the requested display unit.
 */
export function formatMeasurementValue(
  raw: string | undefined,
  sourceUnit: SizeUnit,
  targetUnit: SizeUnit
): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';

  const convertNum = (n: number): string => {
    if (Number.isNaN(n)) return trimmed;
    if (sourceUnit === targetUnit) {
      return Number.isInteger(n) ? String(n) : String(roundToOneDecimal(n));
    }
    const converted = sourceUnit === 'in' ? inchesToCm(n) : cmToInches(n);
    return converted.toFixed(1).replace(/\.0$/, '');
  };

  // Handle ranges like "104-110" or "38–40"
  const rangeMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    return `${convertNum(start)}–${convertNum(end)}`;
  }

  const numeric = Number(trimmed);
  if (!Number.isNaN(numeric)) {
    return convertNum(numeric);
  }

  return trimmed;
}

export function resolveSizeGuideCategory(
  category?: string,
  department?: 'men' | 'women' | 'kids'
): SizeGuideCategoryId {
  const cat = (category || '').toLowerCase();

  if (department === 'kids' || cat.includes('junior') || cat.includes('kid')) {
    return 'kids';
  }
  if (department === 'women' || cat.includes('signature') || cat.includes('women')) {
    return 'women';
  }
  if (cat.includes('shoe') || cat.includes('footwear') || cat.includes('boot') || cat.includes('lifestyle')) {
    return 'footwear';
  }
  if (cat.includes('accessor') || cat.includes('belt')) {
    return 'accessories';
  }
  if (cat.includes('trouser') || cat.includes('chino') || cat.includes('jean') || cat.includes('pant')) {
    return 'bottoms';
  }
  if (cat.includes('traditional') || cat.includes('panjabi') || cat.includes('kurta')) {
    return 'traditional';
  }
  if (cat.includes('jacket') || cat.includes('hoodie') || cat.includes('sweater') || cat.includes('cardigan')) {
    return 'outerwear';
  }
  return 'tops';
}

export const SIZE_GUIDE_PROFILES: Record<SizeGuideCategoryId, SizeGuideProfile> = {
  tops: {
    id: 'tops',
    labelEn: 'Shirts, Polos & Tees',
    labelBn: 'শার্ট, পোলো ও টি-শার্ট',
    categoriesEn: "Men's T-shirts · Polo shirts · Shirts",
    categoriesBn: 'টি-শার্ট · পোলো শার্ট · ড্রেস ও ক্যাজুয়াল শার্ট',
    fitNotesEn:
      'Cut on an international European/US export block. Garment measurements reflect flat cloth chest width × 2; allow 2–3 in ease over bare body chest.',
    fitNotesBn:
      'আন্তর্জাতিক ইউরোপীয় ও ইউএস এক্সপোর্ট মাপ অনুযায়ী তৈরি। সঠিক ফিটের জন্য শরীরের বুকের মাপের চেয়ে ২–৩ ইঞ্চি বাড়তি কাপড়ের মাপ বেছে নিন।',
    fitFinder: {
      labelEn: 'Your Chest Measurement',
      labelBn: 'আপনার বুকের মাপ',
      unitKind: 'in_base',
      minIn: 34,
      maxIn: 52,
      placeholderIn: 'e.g. 40',
      placeholderCm: 'e.g. 102',
    },
    columns: [
      { key: 'size', labelEn: 'Size', labelBn: 'সাইজ', kind: 'size' },
      { key: 'intl', labelEn: 'US / EU / UK', labelBn: 'আন্তর্জাতিক', kind: 'equiv' },
      { key: 'chest', labelEn: 'Chest', labelBn: 'বুক', kind: 'measure_in' },
      { key: 'shoulder', labelEn: 'Shoulder', labelBn: 'কাঁধ', kind: 'measure_in' },
      { key: 'length', labelEn: 'Length', labelBn: 'দৈর্ঘ্য', kind: 'measure_in' },
      { key: 'collar', labelEn: 'Collar', labelBn: 'কলার', kind: 'measure_in' },
    ],
    rows: [
      { size: 'S', fitAnchor: 38, values: { size: 'S', intl: 'US 36 · EU 46', chest: '38', shoulder: '17', length: '27', collar: '15' } },
      { size: 'M', fitAnchor: 40, values: { size: 'M', intl: 'US 38 · EU 48', chest: '40', shoulder: '17.8', length: '28', collar: '15.5' } },
      { size: 'L', fitAnchor: 42, values: { size: 'L', intl: 'US 40 · EU 50', chest: '42', shoulder: '18.5', length: '29', collar: '16' } },
      { size: 'XL', fitAnchor: 45, values: { size: 'XL', intl: 'US 42 · EU 52', chest: '45', shoulder: '19.3', length: '30', collar: '16.5' } },
      { size: 'XXL', fitAnchor: 48, values: { size: 'XXL', intl: 'US 44 · EU 54', chest: '48', shoulder: '20.2', length: '31', collar: '17.2' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Chest Circumference',
        titleBn: 'বুকের মাপ',
        detailEn: 'Wrap the tape horizontally across the fullest part of your chest under the arms, keeping it level.',
        detailBn: 'বগলের নিচ দিয়ে ফিতাটি বুকের সবচেয়ে প্রশস্ত অংশের চারপাশে সমান্তরালভাবে ঘুরিয়ে মাপ নিন।',
      },
      {
        step: '02',
        titleEn: 'Shoulder Seam to Seam',
        titleBn: 'কাঁধের মাপ',
        detailEn: 'Measure straight across the upper back from one shoulder bone edge to the other.',
        detailBn: 'পিছন দিক থেকে এক কাঁধের হাড়ের প্রান্ত থেকে অন্য কাঁধের প্রান্ত পর্যন্ত সোজাভাবে মাপুন।',
      },
      {
        step: '03',
        titleEn: 'Back Length',
        titleBn: 'শার্টের দৈর্ঘ্য',
        detailEn: 'Measure from the base of the collar at the center back down to your desired hem point.',
        detailBn: 'পিছনের কলারের গোড়া থেকে নিচের হেম পর্যন্ত সোজা লম্বা মাপ নিন।',
      },
    ],
  },

  outerwear: {
    id: 'outerwear',
    labelEn: 'Jackets, Hoodies & Knitwear',
    labelBn: 'জ্যাকেট, হুডি ও নিটওয়্যার',
    categoriesEn: 'Jackets · Hoodies · Sweaters · Cardigans',
    categoriesBn: 'জ্যাকেট · হুডি · সোয়েটার · কার্ডিগান',
    fitNotesEn:
      'Patterned with subtle layering ease so knitwear and overshirts sit cleanly over shirts or heavyweight tees without pulling.',
    fitNotesBn:
      'ভেতরে শার্ট বা টি-শার্ট পরেও যেন আরামদায়ক ফিট থাকে, সেভাবে বাড়তি লেয়ারিং স্পেস রেখে প্যাটার্ন করা।',
    fitFinder: {
      labelEn: 'Your Chest Measurement',
      labelBn: 'আপনার বুকের মাপ',
      unitKind: 'in_base',
      minIn: 34,
      maxIn: 52,
      placeholderIn: 'e.g. 42',
      placeholderCm: 'e.g. 107',
    },
    columns: [
      { key: 'size', labelEn: 'Size', labelBn: 'সাইজ', kind: 'size' },
      { key: 'intl', labelEn: 'US / EU / UK', labelBn: 'আন্তর্জাতিক', kind: 'equiv' },
      { key: 'chest', labelEn: 'Garment Chest', labelBn: 'বুক', kind: 'measure_in' },
      { key: 'shoulder', labelEn: 'Shoulder', labelBn: 'কাঁধ', kind: 'measure_in' },
      { key: 'sleeve', labelEn: 'Sleeve', labelBn: 'হাতা', kind: 'measure_in' },
      { key: 'length', labelEn: 'Length', labelBn: 'দৈর্ঘ্য', kind: 'measure_in' },
    ],
    rows: [
      { size: 'S', fitAnchor: 40, values: { size: 'S', intl: 'US 36 · EU 46', chest: '40', shoulder: '17.5', sleeve: '24.5', length: '26.5' } },
      { size: 'M', fitAnchor: 42, values: { size: 'M', intl: 'US 38 · EU 48', chest: '42', shoulder: '18.2', sleeve: '25.2', length: '27.5' } },
      { size: 'L', fitAnchor: 44, values: { size: 'L', intl: 'US 40 · EU 50', chest: '44', shoulder: '19', sleeve: '25.8', length: '28.5' } },
      { size: 'XL', fitAnchor: 47, values: { size: 'XL', intl: 'US 42 · EU 52', chest: '47', shoulder: '19.8', sleeve: '26.4', length: '29.5' } },
      { size: 'XXL', fitAnchor: 50, values: { size: 'XXL', intl: 'US 44 · EU 54', chest: '50', shoulder: '20.5', sleeve: '27', length: '30.5' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Measure Over a Base Shirt',
        titleBn: 'শার্টের ওপর মাপ নিন',
        detailEn: 'Take your chest measurement while wearing a light shirt to reflect true winter layering.',
        detailBn: 'হালকা শার্ট বা টি-শার্ট পরা অবস্থায় বুকের মাপ নিন যাতে লেয়ারিং ফিট ঠিক থাকে।',
      },
      {
        step: '02',
        titleEn: 'Sleeve Length',
        titleBn: 'হাতার দৈর্ঘ্য',
        detailEn: 'Measure from the shoulder seam along the slightly bent arm down to the wrist bone.',
        detailBn: 'কাঁধের সেলাই থেকে হাত সামান্য বাঁকা করে কব্জির হাড় পর্যন্ত মাপুন।',
      },
      {
        step: '03',
        titleEn: 'Knitwear Fit Tip',
        titleBn: 'নিটওয়্যার টিপস',
        detailEn: 'Between two sizes? Size up for hoodies and wool overshirts; stay true to size for fine merino.',
        detailBn: 'দুটি সাইজের মাঝে থাকলে হুডি ও জ্যাকেটের জন্য বড় সাইজ, মেরিনো সোয়েটারের জন্য নিয়মিত সাইজ নিন।',
      },
    ],
  },

  traditional: {
    id: 'traditional',
    labelEn: 'Traditional Panjabi & Kurta',
    labelBn: 'পাঞ্জাবি ও ঐতিহ্যবাহী পোশাক',
    categoriesEn: 'Traditional wear · Panjabi · Festive Kurtas',
    categoriesBn: 'নবাব পাঞ্জাবি · জাকার্ড ও মসলিন কুর্তা',
    fitNotesEn:
      'Tailored Dhaka heritage drape with breathable torso ease. Numeric Panjabi collar tags (38–46) correspond directly to S–XXL.',
    fitNotesBn:
      'ঐতিহ্যবাহী ঢাকাই পাঞ্জাবির আরামদায়ক কাট। প্রচলিত পাঞ্জাবি ট্যাগ (৩৮–৪৬) সরাসরি S–XXL সাইজের সমতুল্য।',
    fitFinder: {
      labelEn: 'Your Bare Chest Measurement',
      labelBn: 'আপনার বুকের মাপ',
      unitKind: 'in_base',
      minIn: 34,
      maxIn: 50,
      placeholderIn: 'e.g. 40',
      placeholderCm: 'e.g. 102',
    },
    columns: [
      { key: 'size', labelEn: 'Size', labelBn: 'সাইজ', kind: 'size' },
      { key: 'panjabiTag', labelEn: 'Panjabi Tag', labelBn: 'পাঞ্জাবি ট্যাগ', kind: 'equiv' },
      { key: 'chest', labelEn: 'Garment Chest', labelBn: 'বুক', kind: 'measure_in' },
      { key: 'shoulder', labelEn: 'Shoulder', labelBn: 'কাঁধ', kind: 'measure_in' },
      { key: 'length', labelEn: 'Kurta Length', labelBn: 'লম্বা', kind: 'measure_in' },
      { key: 'sleeve', labelEn: 'Sleeve', labelBn: 'হাতা', kind: 'measure_in' },
    ],
    rows: [
      { size: 'S', fitAnchor: 38, values: { size: 'S', panjabiTag: '38', chest: '40', shoulder: '17.2', length: '39.5', sleeve: '24' } },
      { size: 'M', fitAnchor: 40, values: { size: 'M', panjabiTag: '40', chest: '42', shoulder: '18', length: '41', sleeve: '24.5' } },
      { size: 'L', fitAnchor: 42, values: { size: 'L', panjabiTag: '42', chest: '44', shoulder: '18.8', length: '42.5', sleeve: '25.2' } },
      { size: 'XL', fitAnchor: 44, values: { size: 'XL', panjabiTag: '44', chest: '47', shoulder: '19.5', length: '44', sleeve: '25.8' } },
      { size: 'XXL', fitAnchor: 46, values: { size: 'XXL', panjabiTag: '46', chest: '50', shoulder: '20.4', length: '45', sleeve: '26.5' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Panjabi Chest Allowance',
        titleBn: 'পাঞ্জাবির ঢিলেঢালা ফিট',
        detailEn: 'A silk-cotton Panjabi drapes best with 3–4 inches of garment ease over your bare chest.',
        detailBn: 'সিল্ক-কটন বা জামদানি পাঞ্জাবি শরীরের মাপের চেয়ে ৩–৪ ইঞ্চি বাড়তি রাখলে সবচেয়ে সুন্দর ড্র্যাপ দেয়।',
      },
      {
        step: '02',
        titleEn: 'Kurta Knee-Line Length',
        titleBn: 'পাঞ্জাবির দৈর্ঘ্য',
        detailEn: 'Measure from shoulder neck point down to just above the knee cap (typically 41–44 in).',
        detailBn: 'ঘাড় ও কাঁধের সংযোগস্থল থেকে হাঁটুর সামান্য ওপর পর্যন্ত লম্বা মাপ নিন।',
      },
      {
        step: '03',
        titleEn: 'Mandarin Collar Comfort',
        titleBn: 'ব্যান্ড কলার আরাম',
        detailEn: 'Ensure two fingers fit comfortably inside the closed collar band.',
        detailBn: 'গলার বোতাম লাগানোর পর কলারে যেন অনায়াসে দুটি আঙুল ঢোকে তা নিশ্চিত করুন।',
      },
    ],
  },

  bottoms: {
    id: 'bottoms',
    labelEn: 'Trousers, Chinos & Jeans',
    labelBn: 'ট্রাউজার, চিনো ও ডেনিম',
    categoriesEn: 'Trousers · Chinos · Raw Selvedge Jeans',
    categoriesBn: 'টেইলার্ড ট্রাউজার · চিনো · সেলভেজ ডেনিম',
    fitNotesEn:
      'True-to-tag mid-rise tailoring. Measure an existing favorite pair flat or wrap tape around your natural trouser waistband.',
    fitNotesBn:
      'সঠিক ওয়েস্ট মাপ অনুযায়ী মিড-রাইজ টেইলরিং। আপনার পছন্দের প্যান্টের কোমর বা শরীরের কোমরের মাপ মিলিয়ে নিন।',
    fitFinder: {
      labelEn: 'Your Natural Waist',
      labelBn: 'আপনার কোমরের মাপ',
      unitKind: 'in_base',
      minIn: 28,
      maxIn: 40,
      placeholderIn: 'e.g. 32',
      placeholderCm: 'e.g. 81',
    },
    columns: [
      { key: 'size', labelEn: 'Waist Tag', labelBn: 'সাইজ', kind: 'size' },
      { key: 'eu', labelEn: 'EU / IT Equiv', labelBn: 'ইইউ সাইজ', kind: 'equiv' },
      { key: 'waist', labelEn: 'Waistband', labelBn: 'কোমর', kind: 'measure_in' },
      { key: 'inseam', labelEn: 'Inseam', labelBn: 'ইনসিম', kind: 'measure_in' },
      { key: 'thigh', labelEn: 'Upper Thigh', labelBn: 'থাই', kind: 'measure_in' },
      { key: 'hem', labelEn: 'Leg Opening', labelBn: 'মুহুরি', kind: 'measure_in' },
    ],
    rows: [
      { size: '30', fitAnchor: 30, values: { size: '30', eu: 'EU 46 · S', waist: '30', inseam: '30.5', thigh: '23', hem: '14.2' } },
      { size: '32', fitAnchor: 32, values: { size: '32', eu: 'EU 48 · M', waist: '32', inseam: '31', thigh: '24', hem: '14.8' } },
      { size: '34', fitAnchor: 34, values: { size: '34', eu: 'EU 50 · L', waist: '34', inseam: '31.5', thigh: '25', hem: '15.4' } },
      { size: '36', fitAnchor: 36, values: { size: '36', eu: 'EU 52 · XL', waist: '36', inseam: '32', thigh: '26', hem: '16' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Waistband Alignment',
        titleBn: 'কোমরের মাপ',
        detailEn: 'Measure around your waist just below the navel where dress trousers or chinos normally rest.',
        detailBn: 'নাভির সামান্য নিচে যেখানে সাধারণত প্যান্ট বা ট্রাউজার পরেন, সেখানে ফিতা দিয়ে মাপ নিন।',
      },
      {
        step: '02',
        titleEn: 'Inseam Length',
        titleBn: 'ইনসিম বা ভেতরের লম্বা',
        detailEn: 'Measure along the inner leg seam from the crotch intersection straight down to your ankle bone.',
        detailBn: 'ভেতরের সেলাই বরাবর ক্রচ থেকে গোড়ালির হাড় পর্যন্ত মাপুন।',
      },
      {
        step: '03',
        titleEn: 'Thigh & Break',
        titleBn: 'থাই ও ফিট টিপস',
        detailEn: 'Measure 1 inch below the crotch; raw selvedge denim softens and relaxes ~0.5 in after 5 wears.',
        detailBn: 'র ডেনিম কয়েকবার পরার পর কোমরে প্রায় ০.৫ ইঞ্চি আরামদায়কভাবে স্ট্রেচ হয়।',
      },
    ],
  },

  footwear: {
    id: 'footwear',
    labelEn: 'Footwear & Boots',
    labelBn: 'জুতা ও লেদার বুট',
    categoriesEn: 'Shoes and lifestyle products · Chelsea Boots',
    categoriesBn: 'চেলসি বুট · ফরমাল ও লাইফস্টাইল জুতা',
    fitNotesEn:
      'Goodyear-welted calfskin lasts follow standard European sizing. Stand evenly on paper with everyday socks when measuring foot length.',
    fitNotesBn:
      'আন্তর্জাতিক ইউরোপিয়ান লাস্ট অনুযায়ী তৈরি। স্বাভাবিক মোজা পরে সমতল মেঝেতে দাঁড়িয়ে পায়ের মাপ নিন।',
    fitFinder: {
      labelEn: 'Your Heel-to-Toe Length',
      labelBn: 'পায়ের গোড়ালি থেকে আঙুলের দৈর্ঘ্য',
      unitKind: 'cm_base',
      minIn: 9.2,
      maxIn: 11.8,
      placeholderIn: 'e.g. 10.5',
      placeholderCm: 'e.g. 26.7',
    },
    columns: [
      { key: 'size', labelEn: 'Store Size', labelBn: 'সাইজ', kind: 'size' },
      { key: 'eu', labelEn: 'EU', labelBn: 'ইইউ', kind: 'equiv' },
      { key: 'uk', labelEn: 'UK', labelBn: 'ইউকে', kind: 'equiv' },
      { key: 'us', labelEn: 'US Men', labelBn: 'ইউএস', kind: 'equiv' },
      { key: 'foot_cm', labelEn: 'Foot Length', labelBn: 'পায়ের দৈর্ঘ্য', kind: 'measure_cm' },
    ],
    rows: [
      { size: '40 (UK 6)', fitAnchor: 25.4, values: { size: '40 (UK 6)', eu: '40', uk: '6', us: '7', foot_cm: '25.4' } },
      { size: '41 (UK 7)', fitAnchor: 26.0, values: { size: '41 (UK 7)', eu: '41', uk: '7', us: '8', foot_cm: '26.0' } },
      { size: '42 (UK 8)', fitAnchor: 26.7, values: { size: '42 (UK 8)', eu: '42', uk: '8', us: '9', foot_cm: '26.7' } },
      { size: '43 (UK 9)', fitAnchor: 27.3, values: { size: '43 (UK 9)', eu: '43', uk: '9', us: '10', foot_cm: '27.3' } },
      { size: '44 (UK 10)', fitAnchor: 28.0, values: { size: '44 (UK 10)', eu: '44', uk: '10', us: '11', foot_cm: '28.0' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Stand Against a Wall',
        titleBn: 'দেয়ালে গোড়ালি রেখে মাপ',
        detailEn: 'Place your heel lightly against a flat wall on a sheet of paper and mark the tip of your longest toe.',
        detailBn: 'সাদা কাগজের ওপর দাঁড়িয়ে গোড়ালি দেয়ালের সাথে লাগান এবং সবচেয়ে লম্বা আঙুলের মাথায় দাগ দিন।',
      },
      {
        step: '02',
        titleEn: 'Measure Both Feet',
        titleBn: 'উভয় পায়ের মাপ নিন',
        detailEn: 'Measure in the afternoon when feet are warmest, and always size to your slightly longer foot.',
        detailBn: 'বিকালের দিকে উভয় পায়ের মাপ নিন এবং যে পা সামান্য বড় সেই অনুযায়ী সাইজ বাছাই করুন।',
      },
      {
        step: '03',
        titleEn: 'Width & Break-In',
        titleBn: 'প্রস্থ ও লেদার ব্রেক-ইন',
        detailEn: 'Full-grain calfskin molds ~3–4mm laterally after wear; wide insteps should go up half/one EU size.',
        detailBn: 'ফুল-গ্রেইন কাফস্কিন কয়েকদিন পরার পর পায়ের শেপ নিয়ে নেয়; চওড়া পা হলে এক সাইজ বড় নিন।',
      },
    ],
  },

  accessories: {
    id: 'accessories',
    labelEn: 'Belts & Leather Accessories',
    labelBn: 'বেল্ট ও লেদার অ্যাক্সেসরিজ',
    categoriesEn: "Men's accessories · Full-Grain Bridle Belts",
    categoriesBn: 'লেদার বেল্ট · কার্ডহোল্ডার সেট',
    fitNotesEn:
      'Select a belt size 2 inches larger than your trouser waist tag so the pin fastens cleanly at the center (3rd) hole.',
    fitNotesBn:
      'আপনার প্যান্টের ওয়েস্ট সাইজের চেয়ে ২ ইঞ্চি বড় বেল্ট সাইজ বেছে নিন, যাতে মাঝের (৩য়) ছিদ্রে বেল্ট ঠিকমতো আটকে যায়।',
    fitFinder: {
      labelEn: 'Your Trouser Waist Size',
      labelBn: 'আপনার প্যান্টের কোমরের মাপ',
      unitKind: 'in_base',
      minIn: 28,
      maxIn: 40,
      placeholderIn: 'e.g. 32',
      placeholderCm: 'e.g. 81',
    },
    columns: [
      { key: 'size', labelEn: 'Belt Tag', labelBn: 'বেল্ট সাইজ', kind: 'size' },
      { key: 'eu', labelEn: 'EU (cm)', labelBn: 'ইইউ (সেমি)', kind: 'equiv' },
      { key: 'pantWaist', labelEn: 'Fits Pant Waist', labelBn: 'প্যান্টের মাপ', kind: 'measure_in' },
      { key: 'centerHole', labelEn: 'Buckle to 3rd Hole', labelBn: 'বাকল–মাঝের ছিদ্র', kind: 'measure_in' },
      { key: 'width', labelEn: 'Strap Width', labelBn: 'চওড়া', kind: 'measure_in' },
    ],
    rows: [
      { size: '32', fitAnchor: 30, values: { size: '32', eu: '80 cm', pantWaist: '30', centerHole: '32', width: '1.35' } },
      { size: '34', fitAnchor: 32, values: { size: '34', eu: '85 cm', pantWaist: '32', centerHole: '34', width: '1.35' } },
      { size: '36', fitAnchor: 34, values: { size: '36', eu: '90 cm', pantWaist: '34', centerHole: '36', width: '1.35' } },
      { size: '38', fitAnchor: 36, values: { size: '38', eu: '95 cm', pantWaist: '36', centerHole: '38', width: '1.35' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'The +2 Inch Rule',
        titleBn: 'প্যান্টের চেয়ে +২ ইঞ্চি',
        detailEn: 'If you wear Size 32 trousers or chinos, choose a Size 34 belt for balanced tail length.',
        detailBn: 'আপনি যদি ৩২ সাইজের প্যান্ট পরেন, তবে ৩৪ সাইজের বেল্ট আপনার জন্য উপযুক্ত হবে।',
      },
      {
        step: '02',
        titleEn: 'Check Your Current Belt',
        titleBn: 'পুরনো বেল্ট মেপে দেখুন',
        detailEn: 'Measure from the inside edge of the buckle frame to the hole you currently use most often.',
        detailBn: 'আপনার ব্যবহৃত বেল্টের বাকলের ভেতরের প্রান্ত থেকে যে ছিদ্রটি নিয়মিত ব্যবহার করেন সে পর্যন্ত মাপুন।',
      },
      {
        step: '03',
        titleEn: '5-Hole Adjustment Range',
        titleBn: '৫ ছিদ্রের অ্যাডজাস্টমেন্ট',
        detailEn: 'Five 1-inch spaced holes provide ±2 inches of fit flexibility around the center hole.',
        detailBn: 'মাঝের ছিদ্রের দুই পাশে মোট ৫টি ছিদ্র থাকায় ±২ ইঞ্চি পর্যন্ত অ্যাডজাস্ট করা যায়।',
      },
    ],
  },

  women: {
    id: 'women',
    labelEn: "Women's Signature Editions",
    labelBn: 'উইমেনস সিগনেচার এডিশন',
    categoriesEn: 'Signature Editions · Muslin & Artisanal Ensembles',
    categoriesBn: 'ঢাকাই মসলিন ও অ্যাটেলিয়ার কালেকশন',
    fitNotesEn:
      'Fluid artisanal cuts designed for graceful drape without clinging. Check bust and hip ease carefully for woven muslin silhouettes.',
    fitNotesBn:
      'ঢাকাই মসলিন ও হ্যান্ডলুম সিল্কের সাবলীল ফিটিংয়ের জন্য তৈরি। বুক ও কোমরের আরামদায়ক মাপ মিলিয়ে বেছে নিন।',
    fitFinder: {
      labelEn: 'Your Bust / Chest Measurement',
      labelBn: 'আপনার বুকের মাপ',
      unitKind: 'in_base',
      minIn: 31,
      maxIn: 44,
      placeholderIn: 'e.g. 36',
      placeholderCm: 'e.g. 91',
    },
    columns: [
      { key: 'size', labelEn: 'Size', labelBn: 'সাইজ', kind: 'size' },
      { key: 'intl', labelEn: 'UK / EU / US', labelBn: 'আন্তর্জাতিক', kind: 'equiv' },
      { key: 'bust', labelEn: 'Bust', labelBn: 'বুক', kind: 'measure_in' },
      { key: 'waist', labelEn: 'Waist', labelBn: 'কোমর', kind: 'measure_in' },
      { key: 'hip', labelEn: 'Hip', labelBn: 'হিপ', kind: 'measure_in' },
      { key: 'length', labelEn: 'Length', labelBn: 'দৈর্ঘ্য', kind: 'measure_in' },
    ],
    rows: [
      { size: 'S', fitAnchor: 34, values: { size: 'S', intl: 'UK 8 · EU 36 · US 4', bust: '34', waist: '28', hip: '37', length: '42' } },
      { size: 'M', fitAnchor: 36, values: { size: 'M', intl: 'UK 10 · EU 38 · US 6', bust: '36', waist: '30', hip: '39', length: '43' } },
      { size: 'L', fitAnchor: 38.5, values: { size: 'L', intl: 'UK 12 · EU 40 · US 8', bust: '38.5', waist: '32.5', hip: '41.5', length: '44' } },
      { size: 'XL', fitAnchor: 41, values: { size: 'XL', intl: 'UK 14 · EU 42 · US 10', bust: '41', waist: '35', hip: '44', length: '44.5' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Bust & Underarm',
        titleBn: 'বুকের মাপ',
        detailEn: 'Measure across the fullest line of your bust keeping the measuring tape parallel to the floor.',
        detailBn: 'মেঝের সাথে সমান্তরাল রেখে বুকের সবচেয়ে উঁচু অংশ বরাবর ফিতা ঘুরিয়ে মাপ নিন।',
      },
      {
        step: '02',
        titleEn: 'Natural Waist',
        titleBn: 'কোমরের মাপ',
        detailEn: 'Find the narrowest crease of your torso just above the belly button without pulling too tight.',
        detailBn: 'নাভির সামান্য ওপরে কোমরের সরু অংশে স্বাভাবিক অবস্থায় মাপ নিন।',
      },
      {
        step: '03',
        titleEn: 'Fullest Hip',
        titleBn: 'হিপের মাপ',
        detailEn: 'Stand with heels together and measure around the fullest circumference of your hips.',
        detailBn: 'পায়ের গোড়ালি একসাথে রেখে হিপের সবচেয়ে প্রশস্ত অংশ ঘুরিয়ে মাপুন।',
      },
    ],
  },

  kids: {
    id: 'kids',
    labelEn: "Kids' Junior Heritage",
    labelBn: 'কিডস জুনিয়র হেরিটেজ',
    categoriesEn: 'Junior Heritage · Festive Panjabi Sets',
    categoriesBn: 'জুনিয়র কটন পাঞ্জাবি ও পায়জামা সেট',
    fitNotesEn:
      'Age labels are guides—height and chest offer the truest fit. If a child is tall for their age, choose the next age bracket up.',
    fitNotesBn:
      'বয়সের পাশাপাশি শিশুর উচ্চতা ও বুকের মাপ মিলিয়ে সাইজ নেওয়াই সবচেয়ে ভালো। উচ্চতা বেশি হলে পরবর্তী বয়স-সাইজ নিন।',
    fitFinder: {
      labelEn: "Child's Garment Chest",
      labelBn: 'শিশুর বুকের মাপ',
      unitKind: 'in_base',
      minIn: 21,
      maxIn: 33,
      placeholderIn: 'e.g. 26',
      placeholderCm: 'e.g. 66',
    },
    columns: [
      { key: 'size', labelEn: 'Age Size', labelBn: 'সাইজ (বয়স)', kind: 'size' },
      { key: 'height', labelEn: 'Child Height', labelBn: 'উচ্চতা', kind: 'measure_cm' },
      { key: 'chest', labelEn: 'Garment Chest', labelBn: 'বুক', kind: 'measure_in' },
      { key: 'length', labelEn: 'Top Length', labelBn: 'পাঞ্জাবির লম্বা', kind: 'measure_in' },
      { key: 'pyjama', labelEn: 'Pyjama Length', labelBn: 'পায়জামা লম্বা', kind: 'measure_in' },
    ],
    rows: [
      { size: '4-5Y', fitAnchor: 24, values: { size: '4-5Y', height: '104-110', chest: '24', length: '21', pyjama: '24' } },
      { size: '6-7Y', fitAnchor: 26, values: { size: '6-7Y', height: '116-122', chest: '26', length: '23.5', pyjama: '27' } },
      { size: '8-9Y', fitAnchor: 28, values: { size: '8-9Y', height: '128-134', chest: '28', length: '26', pyjama: '30' } },
      { size: '10-12Y', fitAnchor: 31, values: { size: '10-12Y', height: '140-152', chest: '31', length: '29', pyjama: '34' } },
    ],
    howToMeasure: [
      {
        step: '01',
        titleEn: 'Barefoot Height',
        titleBn: 'শিশুর উচ্চতা',
        detailEn: 'Stand barefoot against a wall and measure straight from the floor to the crown of the head.',
        detailBn: 'জুতা ছাড়া দেয়ালের পাশে সোজা দাঁড় করিয়ে পায়ের পাতা থেকে মাথার তালু পর্যন্ত উচ্চতা মাপুন।',
      },
      {
        step: '02',
        titleEn: 'Growth Room',
        titleBn: 'আরাম ও বেড়ে ওঠার স্পেস',
        detailEn: 'Combed organic cotton sets include ~1.5 inches of festive comfort ease.',
        detailBn: 'উৎসবের সময় সারাদিন খেলাধুলা ও আরামের জন্য কটন সেটে স্বাভাবিক ঢিলেঢালা ফিট রাখা হয়েছে।',
      },
      {
        step: '03',
        titleEn: 'Elasticated Pyjama Waist',
        titleBn: 'ইলাস্টিক কোমর',
        detailEn: 'Soft-stretch ribbed waistbands adjust smoothly across 2–3 inches for active movement.',
        detailBn: 'নরম ইলাস্টিক ওয়েস্টব্যান্ড থাকায় ২–৩ ইঞ্চি পর্যন্ত সহজেই অ্যাডজাস্ট হয়ে যায়।',
      },
    ],
  },
};

export const SIZE_GUIDE_ORDER: SizeGuideCategoryId[] = [
  'tops',
  'outerwear',
  'traditional',
  'bottoms',
  'footwear',
  'accessories',
  'women',
  'kids',
];

/**
 * Merges live product DB `size_chart_json` rows onto the category template when
 * the viewed profile matches the active product's category AND the DB chart keys
 * align cleanly with that category's genuine garment structure.
 */
export function buildMergedProfileRows(
  profile: SizeGuideProfile,
  isCurrentProductProfile: boolean,
  productSizeChart?: { unit: string; rows: Array<Record<string, string>> }
): SizeGuideRow[] {
  if (
    !isCurrentProductProfile ||
    !productSizeChart ||
    !Array.isArray(productSizeChart.rows) ||
    productSizeChart.rows.length === 0 ||
    profile.id === 'accessories' ||
    profile.id === 'kids'
  ) {
    return profile.rows;
  }

  const templateMap = new Map<string, SizeGuideRow>();
  for (const r of profile.rows) {
    templateMap.set(r.size.toLowerCase(), r);
  }

  return productSizeChart.rows.map((dbRow) => {
    const sizeLabel = String(dbRow.size || Object.values(dbRow)[0] || '').trim();
    const matchedTemplate = templateMap.get(sizeLabel.toLowerCase());
    const mergedValues: Record<string, string> = {
      ...(matchedTemplate ? matchedTemplate.values : {}),
    };

    for (const [k, v] of Object.entries(dbRow)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        mergedValues[k] = String(v).trim();
      }
    }
    mergedValues.size = sizeLabel;

    let anchor = matchedTemplate?.fitAnchor;
    if (anchor === undefined) {
      const candidate =
        Number(mergedValues.chest) ||
        Number(mergedValues.bust) ||
        Number(mergedValues.waist) ||
        Number(mergedValues.foot_cm) ||
        Number(sizeLabel) ||
        0;
      anchor = candidate;
    }

    return {
      size: sizeLabel,
      fitAnchor: anchor,
      values: mergedValues,
    };
  });
}

export interface FitMatchResult {
  recommendedSize: string;
  exactDeltaTextEn: string;
  exactDeltaTextBn: string;
}

export function findRecommendedSize(
  profile: SizeGuideProfile,
  rows: SizeGuideRow[],
  inputValue: number,
  inputUnit: SizeUnit
): FitMatchResult | null {
  if (!Number.isFinite(inputValue) || inputValue <= 0 || rows.length === 0) {
    return null;
  }

  const normalizedTarget =
    profile.fitFinder.unitKind === 'cm_base'
      ? inputUnit === 'in'
        ? inchesToCm(inputValue)
        : inputValue
      : inputUnit === 'cm'
        ? cmToInches(inputValue)
        : inputValue;

  let bestRow = rows[0];
  let smallestDiff = Math.abs(rows[0].fitAnchor - normalizedTarget);

  for (const row of rows) {
    const diff = Math.abs(row.fitAnchor - normalizedTarget);
    if (diff < smallestDiff) {
      smallestDiff = diff;
      bestRow = row;
    }
  }

  const signedDiff = roundToOneDecimal(bestRow.fitAnchor - normalizedTarget);
  const unitLabel = profile.fitFinder.unitKind === 'cm_base' ? 'cm' : 'in';

  let exactDeltaTextEn = `Exact match at ${bestRow.fitAnchor} ${unitLabel}`;
  let exactDeltaTextBn = `${bestRow.fitAnchor} ${unitLabel} এর সাথে নিখুঁত ম্যাচ`;

  if (signedDiff > 0.2) {
    exactDeltaTextEn = `Provides +${signedDiff} ${unitLabel} room at spec`;
    exactDeltaTextBn = `মাপের তুলনায় +${signedDiff} ${unitLabel} বাড়তি আরাম`;
  } else if (signedDiff < -0.2) {
    exactDeltaTextEn = `${Math.abs(signedDiff)} ${unitLabel} snugger than input (consider sizing up if between)`;
    exactDeltaTextBn = `ইনপুটের চেয়ে ${Math.abs(signedDiff)} ${unitLabel} টাইট (প্রয়োজনে পরের সাইজ নিন)`;
  }

  return {
    recommendedSize: bestRow.size,
    exactDeltaTextEn,
    exactDeltaTextBn,
  };
}

export function getCellDisplayValue(
  col: SizeGuideColumn,
  row: SizeGuideRow,
  unit: SizeUnit
): string {
  const raw = row.values[col.key];
  if (col.kind === 'measure_in') {
    return formatMeasurementValue(raw, 'in', unit);
  }
  if (col.kind === 'measure_cm') {
    return formatMeasurementValue(raw, 'cm', unit);
  }
  return raw || '—';
}

export function getColumnUnitSuffix(col: SizeGuideColumn, unit: SizeUnit, lang: Lang): string {
  if (col.kind === 'measure_in' || col.kind === 'measure_cm') {
    if (lang === 'bn') return unit === 'in' ? 'ইঞ্চি' : 'সেমি';
    return unit;
  }
  return '';
}

export type FitPreference = 'slim' | 'regular' | 'relaxed';

export interface BodyMeasurementProfileInput {
  heightCm?: number;
  weightKg?: number;
  primaryMeasure?: number;
  measureUnit: SizeUnit;
  fitPreference: FitPreference;
}

export interface PersonalizedFitRecommendation {
  recommendedSize: string;
  fitScorePct: number;
  estimatedBodyAnchor: number;
  summaryEn: string;
  summaryBn: string;
  noteEn: string;
  noteBn: string;
}

/**
 * Estimates the ideal size from combined height, weight, direct chest/waist/foot
 * measurement, and fit preference ('slim' | 'regular' | 'relaxed').
 */
export function recommendFitFromBodyProfile(
  profile: SizeGuideProfile,
  rows: SizeGuideRow[],
  input: BodyMeasurementProfileInput
): PersonalizedFitRecommendation | null {
  if (rows.length === 0) return null;

  const hasDirect = Boolean(input.primaryMeasure && Number.isFinite(input.primaryMeasure) && input.primaryMeasure > 0);
  const hasHw = Boolean(
    input.heightCm &&
      Number.isFinite(input.heightCm) &&
      input.heightCm > 60 &&
      input.weightKg &&
      Number.isFinite(input.weightKg) &&
      input.weightKg > 12
  );

  if (!hasDirect && !hasHw) return null;

  let estimatedAnchorIn = 40;
  let estimatedFootCm = 26.7;

  if (hasHw) {
    const h = Number(input.heightCm);
    const w = Number(input.weightKg);
    if (profile.id === 'footwear') {
      // Foot length correlates primarily with stature
      estimatedFootCm = roundToOneDecimal(h * 0.152);
    } else if (profile.id === 'kids') {
      estimatedAnchorIn = roundToOneDecimal(15 + (h - 90) * 0.25 + (w - 15) * 0.15);
    } else if (profile.id === 'bottoms' || profile.id === 'accessories') {
      // Natural waist estimate in inches
      estimatedAnchorIn = roundToOneDecimal(24 + w * 0.19 - (h - 165) * 0.08);
    } else if (profile.id === 'women') {
      estimatedAnchorIn = roundToOneDecimal(29.5 + w * 0.16 - (h - 158) * 0.06);
    } else {
      // Tops / outerwear / traditional: bare chest -> garment block ease
      estimatedAnchorIn = roundToOneDecimal(31.5 + w * 0.15 - (h - 170) * 0.05 + 2.5);
    }
  }

  let targetAnchor = profile.fitFinder.unitKind === 'cm_base' ? estimatedFootCm : estimatedAnchorIn;

  if (hasDirect) {
    const directVal = Number(input.primaryMeasure);
    const convertedDirect =
      profile.fitFinder.unitKind === 'cm_base'
        ? input.measureUnit === 'in'
          ? inchesToCm(directVal)
          : directVal
        : input.measureUnit === 'cm'
          ? cmToInches(directVal)
          : directVal;

    // Blend direct tape measurement heavily (80%) with height/weight frame heuristic (20%) when both given
    targetAnchor = hasHw ? roundToOneDecimal(convertedDirect * 0.82 + targetAnchor * 0.18) : convertedDirect;
  }

  // Apply fit preference allowance
  const prefDelta =
    profile.fitFinder.unitKind === 'cm_base'
      ? input.fitPreference === 'slim'
        ? -0.2
        : input.fitPreference === 'relaxed'
          ? 0.4
          : 0
      : input.fitPreference === 'slim'
        ? -0.8
        : input.fitPreference === 'relaxed'
          ? 1.2
          : 0;

  const adjustedTarget = roundToOneDecimal(targetAnchor + prefDelta);

  let bestRow = rows[0];
  let bestDiff = Math.abs(rows[0].fitAnchor - adjustedTarget);
  for (const r of rows) {
    const d = Math.abs(r.fitAnchor - adjustedTarget);
    if (d < bestDiff) {
      bestDiff = d;
      bestRow = r;
    }
  }

  const fitScorePct = Math.max(76, Math.min(99, Math.round(99 - bestDiff * 4.2)));
  const prefLabelEn =
    input.fitPreference === 'slim' ? 'Tailored Slim Fit' : input.fitPreference === 'relaxed' ? 'Relaxed Ease' : 'Classic Regular Fit';
  const prefLabelBn =
    input.fitPreference === 'slim' ? 'স্লিম ফিট' : input.fitPreference === 'relaxed' ? 'রিল্যাক্সড ফিট' : 'রেগুলার ফিট';

  return {
    recommendedSize: bestRow.size,
    fitScorePct,
    estimatedBodyAnchor: adjustedTarget,
    summaryEn: `${bestRow.size} · ${fitScorePct}% Match (${prefLabelEn})`,
    summaryBn: `${bestRow.size} · ${fitScorePct}% ম্যাচ (${prefLabelBn})`,
    noteEn: hasDirect
      ? `Calibrated from your ${input.primaryMeasure} ${input.measureUnit} measurement${hasHw ? ` and ${input.heightCm} cm / ${input.weightKg} kg frame` : ''}.`
      : `Estimated from ${input.heightCm} cm height & ${input.weightKg} kg frame with ${prefLabelEn.toLowerCase()}.`,
    noteBn: hasDirect
      ? `আপনার ${input.primaryMeasure} ${input.measureUnit} মাপ${hasHw ? ` এবং ${input.heightCm} সেমি / ${input.weightKg} কেজি` : ''} অনুযায়ী নির্ধারিত।`
      : `${input.heightCm} সেমি উচ্চতা ও ${input.weightKg} কেজি ওজন অনুযায়ী ${prefLabelBn}।`,
  };
}

