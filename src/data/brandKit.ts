export interface BrandSwatch {
  id: string;
  nameEn: string;
  nameBn: string;
  roleEn: string;
  roleBn: string;
  hex: string;
  rgb: string;
}

export const BRAND_KIT = {
  brandEn: 'SWAPNO KUTHEIR',
  brandBn: 'স্বপ্নকুঠির',
  monogram: 'SK',
  domain: 'swapsnokutheir.com',
  taglineBn: 'আপনার স্টাইল, আপনার পরিচয়।',
  taglineEn: 'Discover Your Style. Global Craft, Tailored Commerce.',
  swatches: [
    {
      id: 'warm-ivory',
      nameEn: 'Warm Ivory',
      nameBn: 'ওয়ার্ম আইভরি',
      roleEn: 'Main Storefront Background (60%)',
      roleBn: 'মূল ওয়েবসাইট ব্যাকগ্রাউন্ড',
      hex: '#F7F5F0',
      rgb: 'rgb(247, 245, 240)',
    },
    {
      id: 'pure-white',
      nameEn: 'Pure White',
      nameBn: 'পিওর হোয়াইট',
      roleEn: 'Product Cards & Light Admin Workspace',
      roleBn: 'প্রোডাক্ট কার্ড ও অ্যাডমিন ওয়ার্কস্পেস',
      hex: '#FFFFFF',
      rgb: 'rgb(255, 255, 255)',
    },
    {
      id: 'soft-champagne',
      nameEn: 'Soft Champagne',
      nameBn: 'সফট শ্যাম্পেইন',
      roleEn: 'Luxury Accents & Featured Highlights',
      roleBn: 'প্রিমিয়াম হাইলাইট ও অ্যাকসেন্ট',
      hex: '#D6C19A',
      rgb: 'rgb(214, 193, 154)',
    },
    {
      id: 'premium-navy',
      nameEn: 'Premium Navy',
      nameBn: 'প্রিমিয়াম নেভি',
      roleEn: 'Navigation Chrome & AI Concierge Surfaces',
      roleBn: 'নেভিগেশন ও এআই কনসিয়ার্জ সারফেস',
      hex: '#17243A',
      rgb: 'rgb(23, 36, 58)',
    },
    {
      id: 'deep-charcoal',
      nameEn: 'Deep Charcoal',
      nameBn: 'ডিপ চারকোল',
      roleEn: 'Primary Editorial Typography',
      roleBn: 'মূল টাইপোগ্রাফি',
      hex: '#20201E',
      rgb: 'rgb(32, 32, 30)',
    },
    {
      id: 'muted-taupe',
      nameEn: 'Muted Taupe',
      nameBn: 'মিউটেড টাউপ',
      roleEn: 'Secondary Captions & Quiet Separators',
      roleBn: 'সহায়ক ক্যাপশন ও বিভাজক',
      hex: '#B8AA96',
      rgb: 'rgb(184, 170, 150)',
    },
    {
      id: 'soft-border',
      nameEn: 'Soft Linen Border',
      nameBn: 'সফট লিনেন বর্ডার',
      roleEn: 'Hairline Dividers & Card Framing',
      roleBn: 'কার্ড ও সারফেস বর্ডার',
      hex: '#E8E3DA',
      rgb: 'rgb(232, 227, 218)',
    },
    {
      id: 'status-success',
      nameEn: 'Heritage Jade Success',
      nameBn: 'সাকসেস গ্রিন',
      roleEn: 'Verified Orders & Nominal Health',
      roleBn: 'সফল ডেলিভারি ও স্ট্যাটাস',
      hex: '#32856A',
      rgb: 'rgb(50, 133, 106)',
    },
    {
      id: 'status-warning',
      nameEn: 'Amber Alert',
      nameBn: 'ওয়ার্ম অ্যাম্বার',
      roleEn: 'Pending Verification & Low Stock',
      roleBn: 'সতর্কতা ও পেন্ডিং স্টেট',
      hex: '#D99A45',
      rgb: 'rgb(217, 154, 69)',
    },
  ] as BrandSwatch[],
  typography: [
    {
      roleEn: 'Display & Editorial Serif',
      roleBn: 'হেডলাইন ও এডিটোরিয়াল ফন্ট',
      family: 'Cormorant Garamond + Hind Siliguri',
      weights: '500 · 600 · 700',
    },
    {
      roleEn: 'Global Commerce Sans UI',
      roleBn: 'বাংলা ও ইংরেজি মূল ফন্ট',
      family: 'Plus Jakarta Sans + Hind Siliguri',
      weights: '400 · 500 · 600',
    },
    {
      roleEn: 'Prices, SKUs & Measurements',
      roleBn: 'দাম ও পণ্যের স্পেসিফিকেশন',
      family: 'DM Mono (Tabular Numerals)',
      weights: '400 · 700',
    },
  ],
};

export function generateSkMonogramSvgString(theme: 'dark' | 'light' = 'dark'): string {
  const isLight = theme === 'light';
  const bg = isLight ? '#F7F5F0' : '#17243A';
  const primary = isLight ? '#17243A' : '#F7F5F0';
  const accent = isLight ? '#B88940' : '#D6C19A';
  const border = '#D6C19A';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect x="4" y="4" width="120" height="120" rx="24" fill="${bg}" stroke="${border}" stroke-width="2.5"/>
  <rect x="12" y="12" width="104" height="104" rx="18" stroke="${border}" stroke-opacity="0.28" stroke-width="1.5"/>
  <path d="M57 45C57 39.2 50.4 36 43.2 36C34.8 36 29 41 29 48.4C29 56.4 35.6 60 44.4 62.8C53.4 65.6 58.4 69.2 58.4 77.2C58.4 85.4 51.6 91.2 42 91.2C33.6 91.2 27.6 87.2 26.6 80.8" stroke="${primary}" stroke-width="6.4" stroke-linecap="round"/>
  <path d="M71 36V91.2M71 64.8L98.4 36M81.2 54.2L100.4 91.2" stroke="${accent}" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

export function generatePrimaryLogoSvgString(theme: 'dark' | 'light' = 'dark'): string {
  const isLight = theme === 'light';
  const canvasBg = isLight ? '#F7F5F0' : '#17243A';
  const tileBg = isLight ? '#17243A' : '#17243A';
  const titleColor = isLight ? '#20201E' : '#F7F5F0';
  const subColor = isLight ? '#66615A' : '#D6C19A';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160" fill="none">
  <rect width="640" height="160" rx="16" fill="${canvasBg}"/>
  <rect x="8" y="8" width="624" height="144" rx="12" stroke="#D6C19A" stroke-opacity="0.45" stroke-width="1.5"/>
  <g transform="translate(30, 22) scale(0.9)">
    <rect x="4" y="4" width="120" height="120" rx="24" fill="${tileBg}" stroke="#D6C19A" stroke-width="2.5"/>
    <path d="M57 45C57 39.2 50.4 36 43.2 36C34.8 36 29 41 29 48.4C29 56.4 35.6 60 44.4 62.8C53.4 65.6 58.4 69.2 58.4 77.2C58.4 85.4 51.6 91.2 42 91.2C33.6 91.2 27.6 87.2 26.6 80.8" stroke="#F7F5F0" stroke-width="6.4" stroke-linecap="round"/>
    <path d="M71 36V91.2M71 64.8L98.4 36M81.2 54.2L100.4 91.2" stroke="#D6C19A" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="168" y="74" fill="${titleColor}" font-family="Cormorant Garamond, Georgia, serif" font-size="38" font-weight="600" letter-spacing="5">SWAPNO KUTHEIR</text>
  <text x="170" y="106" fill="${subColor}" font-family="Hind Siliguri, sans-serif" font-size="22" font-weight="600" letter-spacing="1.5">স্বপ্নকুঠির · GLOBAL LUXURY ATELIER</text>
  <text x="170" y="128" fill="#B8AA96" font-family="Plus Jakarta Sans, sans-serif" font-size="11" letter-spacing="2.4">SWAPSNO KUTHEIR · INTERNATIONAL MARKETPLACE ARCHITECTURE</text>
</svg>`;
}

export function generateSecondaryLogoSvgString(theme: 'dark' | 'light' = 'light'): string {
  const isLight = theme === 'light';
  const canvasBg = isLight ? '#F7F5F0' : '#17243A';
  const wordmark = isLight ? '#17243A' : '#F7F5F0';
  const bnColor = isLight ? '#66615A' : '#D6C19A';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" fill="none">
  <rect width="320" height="320" rx="20" fill="${canvasBg}"/>
  <rect x="12" y="12" width="296" height="296" rx="14" stroke="#D6C19A" stroke-opacity="0.45" stroke-width="1.5"/>
  <g transform="translate(96, 44)">
    <rect x="4" y="4" width="120" height="120" rx="24" fill="#17243A" stroke="#D6C19A" stroke-width="2.5"/>
    <path d="M57 45C57 39.2 50.4 36 43.2 36C34.8 36 29 41 29 48.4C29 56.4 35.6 60 44.4 62.8C53.4 65.6 58.4 69.2 58.4 77.2C58.4 85.4 51.6 91.2 42 91.2C33.6 91.2 27.6 87.2 26.6 80.8" stroke="#F7F5F0" stroke-width="6.4" stroke-linecap="round"/>
    <path d="M71 36V91.2M71 64.8L98.4 36M81.2 54.2L100.4 91.2" stroke="#D6C19A" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <text x="160" y="218" text-anchor="middle" fill="${wordmark}" font-family="Cormorant Garamond, Georgia, serif" font-size="24" font-weight="600" letter-spacing="4">SWAPNO KUTHEIR</text>
  <text x="160" y="250" text-anchor="middle" fill="${bnColor}" font-family="Hind Siliguri, sans-serif" font-size="20" font-weight="600">স্বপ্নকুঠির</text>
  <text x="160" y="276" text-anchor="middle" fill="#B8AA96" font-family="Plus Jakarta Sans, sans-serif" font-size="10" letter-spacing="2.6">EST. DHAKA · INTERNATIONAL</text>
</svg>`;
}

/** Backwards-compatible exports */
export function generateHangerCrestSvgString(mode: 'multicolor' | 'glass' = 'multicolor'): string {
  return generateSkMonogramSvgString(mode === 'glass' ? 'light' : 'dark');
}

export function generateFullHorizontalLogoSvgString(): string {
  return generatePrimaryLogoSvgString('dark');
}

export function downloadSvgFile(filename: string, svgString: string): void {
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadPngFromSvg(
  filename: string,
  svgString: string,
  width = 1024,
  height = 1024
): void {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(svgUrl);
  };
  img.src = svgUrl;
}
