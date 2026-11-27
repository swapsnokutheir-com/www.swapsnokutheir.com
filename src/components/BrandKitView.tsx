import { useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Palette, Type } from 'lucide-react';
import { BrandMark, SkMonogramSvg } from './BrandMark';
import {
  BRAND_KIT,
  downloadPngFromSvg,
  downloadSvgFile,
  generatePrimaryLogoSvgString,
  generateSecondaryLogoSvgString,
  generateSkMonogramSvgString,
} from '../data/brandKit';
import type { Lang } from '../data/i18n';

interface BrandKitViewProps {
  lang: Lang;
  onNavigateUrl: (url: string) => void;
}

export function BrandKitView({ lang, onNavigateUrl }: BrandKitViewProps) {
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const copyHex = (hex: string) => {
    navigator.clipboard?.writeText(hex).catch(() => {});
    setCopiedHex(hex);
    window.setTimeout(() => setCopiedHex((curr) => (curr === hex ? null : curr)), 1800);
  };

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-8 text-[#F5F0E7]">
      {/* Header */}
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <button
              type="button"
              onClick={() => onNavigateUrl('/')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6C19A] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {lang === 'bn' ? 'স্টোরফ্রন্টে ফিরে যান' : 'Back to Storefront'}
            </button>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#8E867B]">
              {lang === 'bn'
                ? 'অফিশিয়াল ব্র্যান্ড আইডেন্টিটি ও স্টাইল গাইড'
                : 'INTERNATIONAL LUXURY BRAND IDENTITY'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
              {lang === 'bn'
                ? 'স্বপ্নকুঠির — SK মনোগ্রাম ও ব্র্যান্ড সিস্টেম'
                : 'SWAPNO KUTHEIR — Minimalist SK Brand System'}
            </h1>
            <p className="text-xs sm:text-sm text-[#C8B69E] leading-relaxed">
              {lang === 'bn'
                ? 'অবসিডিয়ান ডার্ক (#0A0B0D), সফট শ্যাম্পেইন (#D6C19A), প্রিমিয়াম নেভি (#17243A) এবং ওয়ার্ম আইভরি (#F7F5F0) প্যালেটের উপর নির্মিত স্কেলেবল SVG মনোগ্রাম ও কর্পোরেট লোগো সিস্টেম।'
                : 'Built on Obsidian Dark, Soft Champagne, Premium Navy, and Warm Ivory with scalable SK monogram geometry across primary, secondary, favicon, light, and dark surfaces.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadSvgFile(
                  'swapno-kutheir-primary-dark.svg',
                  generatePrimaryLogoSvgString('dark')
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#0A0B0D]" />
              {lang === 'bn' ? 'প্রাইমারি লোগো SVG' : 'Primary Logo SVG'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadPngFromSvg(
                  'swapno-kutheir-sk-monogram.png',
                  generateSkMonogramSvgString('dark'),
                  1024,
                  1024
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D6C19A]/45 bg-[#0B0C0F] px-4 py-2.5 text-xs font-semibold text-[#F5F0E7] hover:border-[#D6C19A] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
              {lang === 'bn' ? 'SK মনোগ্রাম PNG' : 'SK Monogram PNG'}
            </button>
          </div>
        </div>
      </div>

      {/* Full Logo System Matrix: Primary, Secondary, Monogram, Favicon, Light, Dark */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* 1. Primary Horizontal Logo (Light Ivory Surface) */}
        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E867B]">
              01 · Primary Light Lockup
            </p>
            <p className="text-xs text-[#C8B69E] mt-0.5">Warm Ivory (#F7F5F0) Light-Background Demo</p>
          </div>
          <div className="rounded-md border border-[#E8E3DA] bg-[#F7F5F0] p-6 flex items-center justify-center">
            <BrandMark variant="light" className="h-11 w-11" />
          </div>
          <button
            type="button"
            onClick={() =>
              downloadSvgFile('swapno-kutheir-primary-light.svg', generatePrimaryLogoSvgString('light'))
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
            Download Light Primary SVG
          </button>
        </div>

        {/* 2. Primary Dark Background Logo (Premium Navy) */}
        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E867B]">
              02 · Primary Navy Lockup
            </p>
            <p className="text-xs text-[#C8B69E] mt-0.5">Premium Navy (#17243A) AI &amp; Header Bar</p>
          </div>
          <div className="rounded-md border border-white/10 bg-[#17243A] p-6 flex items-center justify-center">
            <BrandMark variant="dark" className="h-11 w-11" />
          </div>
          <button
            type="button"
            onClick={() =>
              downloadSvgFile('swapno-kutheir-primary-navy.svg', generatePrimaryLogoSvgString('dark'))
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
            Download Navy Primary SVG
          </button>
        </div>

        {/* 3. Secondary Stacked Badge Logo */}
        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E867B]">
              03 · Secondary Stacked Seal
            </p>
            <p className="text-xs text-[#C8B69E] mt-0.5">Woven Labels, Boxes &amp; Social Avatar</p>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-5 flex flex-col items-center justify-center text-center">
            <SkMonogramSvg className="h-14 w-14" variant="navy" />
            <span className="mt-2.5 font-display text-sm font-semibold tracking-[0.18em] text-[#F5F0E7]">
              SWAPNO KUTHEIR
            </span>
            <span className="text-[11px] text-[#D6C19A]">স্বপ্নকুঠির · EST. DHAKA</span>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadSvgFile('swapno-kutheir-secondary-stacked.svg', generateSecondaryLogoSvgString('light'))
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
            Download Secondary SVG
          </button>
        </div>

        {/* 4. Monogram Icon (Dark Navy & Light Ivory Pair) */}
        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E867B]">
              04 · SK Monogram Mark
            </p>
            <p className="text-xs text-[#C8B69E] mt-0.5">Compact geometric emblem (Navy / Light)</p>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-6 flex items-center justify-center gap-6">
            <SkMonogramSvg className="h-16 w-16" variant="navy" />
            <SkMonogramSvg className="h-16 w-16" variant="light" />
          </div>
          <button
            type="button"
            onClick={() =>
              downloadSvgFile('swapno-kutheir-monogram.svg', generateSkMonogramSvgString('dark'))
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
            Download Monogram SVG
          </button>
        </div>

        {/* 5. Favicon Legibility Test (16px / 32px / 48px) */}
        <div className="rounded-lg border border-white/10 bg-[#131418] p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8E867B]">
              05 · Favicon Legibility Scale
            </p>
            <p className="text-xs text-[#C8B69E] mt-0.5">Verified clarity at 16px, 32px &amp; 48px</p>
          </div>
          <div className="rounded-md border border-white/10 bg-[#0B0C0F] p-6 flex items-end justify-center gap-6">
            <div className="flex flex-col items-center gap-1.5">
              <SkMonogramSvg className="h-4 w-4" variant="navy" />
              <span className="font-mono-tabular text-[10px] text-[#C8B69E]">16px</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <SkMonogramSvg className="h-8 w-8" variant="navy" />
              <span className="font-mono-tabular text-[10px] text-[#C8B69E]">32px</span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <SkMonogramSvg className="h-12 w-12" variant="navy" />
              <span className="font-mono-tabular text-[10px] text-[#C8B69E]">48px</span>
            </div>
          </div>
          <a
            href="/favicon.svg"
            download="favicon.svg"
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A]"
          >
            <Download className="h-3.5 w-3.5 text-[#D6C19A]" />
            Download Active /favicon.svg
          </a>
        </div>

        {/* 6. Brand Tagline & Identity Summary */}
        <div className="rounded-lg border border-[#D6C19A]/35 bg-[#17243A] p-6 text-[#F5F0E7] flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#D6C19A]">
              Atelier Voice
            </p>
            <h2 className="font-display text-2xl font-semibold text-[#F5F0E7]">
              SWAPNO KUTHEIR
            </h2>
            <p className="text-sm text-[#D6C19A] font-medium">
              {BRAND_KIT.taglineBn}
            </p>
            <p className="text-xs text-[#C8B69E] leading-relaxed">
              {BRAND_KIT.taglineEn}
            </p>
          </div>
          <div className="border-t border-white/15 pt-4 text-[11px] font-mono-tabular text-[#C8B69E]">
            {BRAND_KIT.domain} · Faridpur &amp; Dhaka Atelier
          </div>
        </div>
      </div>

      {/* Color Palette Swatches */}
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-white/10 pb-3 text-xs font-semibold uppercase tracking-wider text-[#F5F0E7]">
          <Palette className="h-4 w-4 text-[#D6C19A]" />
          <span>
            {lang === 'bn'
              ? 'লাক্সারি কালার প্যালেট সিস্টেম'
              : 'Luxury Layered Color Palette System'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BRAND_KIT.swatches.map((swatch) => {
            const isCopied = copiedHex === swatch.hex;
            return (
              <button
                key={swatch.id}
                type="button"
                onClick={() => copyHex(swatch.hex)}
                className="flex items-center gap-4 rounded-md border border-white/10 bg-[#0B0C0F] p-3.5 text-left hover:border-[#D6C19A] transition-colors cursor-pointer"
              >
                <span
                  className="h-12 w-12 rounded-md border border-white/15 shrink-0"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#F5F0E7] truncate">
                    {lang === 'bn' ? swatch.nameBn : swatch.nameEn}
                  </div>
                  <div className="text-[11px] text-[#C8B69E] truncate">
                    {lang === 'bn' ? swatch.roleBn : swatch.roleEn}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono-tabular text-[11px] text-[#D6C19A]">
                    <span>{swatch.hex}</span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#8E867B]">
                      {isCopied ? <Check className="h-3 w-3 text-[#4CC38A]" /> : <Copy className="h-3 w-3" />}
                      {isCopied ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : 'Copy'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Typography System */}
      <div className="rounded-lg border border-white/10 bg-[#131418] p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-white/10 pb-3 text-xs font-semibold uppercase tracking-wider text-[#F5F0E7]">
          <Type className="h-4 w-4 text-[#D6C19A]" />
          <span>{lang === 'bn' ? 'টাইপোগ্রাফি ও ফন্ট সিস্টেম' : 'Typography & Bilingual Type System'}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BRAND_KIT.typography.map((typ) => (
            <div key={typ.family} className="rounded-md border border-white/10 bg-[#0B0C0F] p-4 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-[#8E867B]">
                {lang === 'bn' ? typ.roleBn : typ.roleEn}
              </div>
              <div className="font-display text-lg font-semibold text-[#F5F0E7]">{typ.family}</div>
              <div className="font-mono-tabular text-xs text-[#C8B69E]">Weights: {typ.weights}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
