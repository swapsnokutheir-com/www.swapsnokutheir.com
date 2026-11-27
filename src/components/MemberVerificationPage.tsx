import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ExternalLink,
  PackageCheck,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { MembershipVerificationResult } from '../types/commerce';
import type { Lang } from '../data/i18n';
import { SkMonogramSvg } from './BrandMark';
import { QrScannerOverlay } from './QrScannerOverlay';
import { parseScannedQrPayload } from '../lib/qrPayload';

interface MemberVerificationPageProps {
  initialToken: string;
  lang: Lang;
  onNavigateUrl: (url: string) => void;
}

interface ScannedProductRecord {
  id: string;
  sku: string;
  slug: string;
  name: string;
  name_bn?: string;
  category: string;
  fabric?: string;
  price_bdt: number;
  stock_qty: number;
}

export function MemberVerificationPage({
  initialToken,
  lang,
  onNavigateUrl,
}: MemberVerificationPageProps) {
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MembershipVerificationResult | null>(null);
  const [scannedProduct, setScannedProduct] = useState<ScannedProductRecord | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const lookupProductTag = useCallback(async (slugOrSku: string) => {
    const clean = slugOrSku.trim();
    if (!clean) return;
    setLoading(true);
    setResult(null);
    setScannedProduct(null);
    try {
      const directRes = await fetch(`/api/v1/products/${encodeURIComponent(clean)}`);
      if (directRes.ok) {
        const directBody = await directRes.json();
        if (directBody?.product) {
          setScannedProduct(directBody.product as ScannedProductRecord);
          return;
        }
      }
      const searchRes = await fetch(`/api/v1/products?search=${encodeURIComponent(clean)}&limit=1`);
      const searchBody = await searchRes.json();
      if (searchRes.ok && Array.isArray(searchBody?.items) && searchBody.items.length > 0) {
        setScannedProduct(searchBody.items[0] as ScannedProductRecord);
        return;
      }
      setResult({
        valid: false,
        outcome: 'invalid',
        verifiedAt: new Date().toISOString(),
        message:
          lang === 'bn'
            ? `স্ক্যান করা কোড "${clean}"-এর জন্য কোনো ভেরিফায়েড মেম্বার বা এক্সপোর্ট গার্মেন্ট ট্যাগ পাওয়া যায়নি।`
            : `No verified member token or authentic garment tag matched "${clean}".`,
      });
    } catch {
      setResult({
        valid: false,
        outcome: 'invalid',
        verifiedAt: new Date().toISOString(),
        message: 'Network error communicating with SWAPNO KUTHEIR verification authority.',
      });
    } finally {
      setLoading(false);
    }
  }, [lang]);

  const runVerification = useCallback(async (tokenToCheck: string) => {
    const clean = tokenToCheck.trim();
    if (!clean) return;
    setLoading(true);
    setScannedProduct(null);
    try {
      const res = await fetch(`/api/v1/membership/verify?token=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as MembershipVerificationResult;
      setResult(data);
    } catch {
      setResult({
        valid: false,
        outcome: 'invalid',
        verifiedAt: new Date().toISOString(),
        message: 'Network error communicating with SWAPNO KUTHEIR verification authority.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken) {
      setTokenInput(initialToken);
      const parsed = parseScannedQrPayload(initialToken);
      if (parsed.kind === 'product') {
        void lookupProductTag(parsed.slug || parsed.query);
      } else {
        void runVerification(parsed.kind === 'membership' ? parsed.token : initialToken);
      }
    }
  }, [initialToken, lookupProductTag, runVerification]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseScannedQrPayload(tokenInput);
    if (parsed.kind === 'order') {
      onNavigateUrl(`/track-order?order=${encodeURIComponent(parsed.orderNumber)}`);
      return;
    }
    if (parsed.kind === 'product') {
      void lookupProductTag(parsed.slug || parsed.query);
      return;
    }
    void runVerification(parsed.kind === 'membership' ? parsed.token : tokenInput);
  };

  const handleQrDetected = useCallback(
    (rawText: string) => {
      const parsed = parseScannedQrPayload(rawText);
      if (parsed.kind === 'membership') {
        setTokenInput(parsed.token);
        void runVerification(parsed.token);
        return;
      }
      if (parsed.kind === 'product') {
        setTokenInput(parsed.slug || parsed.query);
        void lookupProductTag(parsed.slug || parsed.query);
        return;
      }
      if (parsed.kind === 'order') {
        onNavigateUrl(`/track-order?order=${encodeURIComponent(parsed.orderNumber)}`);
        return;
      }
      setTokenInput(rawText);
      void runVerification(rawText);
    },
    [lookupProductTag, onNavigateUrl, runVerification]
  );

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 space-y-6">
      <button
        type="button"
        onClick={() => onNavigateUrl('/')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D8C29A] hover:underline cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{lang === 'bn' ? 'স্টোরফ্রন্টে ফিরে যান' : 'Back to Storefront'}</span>
      </button>

      <div className="rounded-2xl border border-[#D8C29A]/35 bg-[#0B1422] p-6 sm:p-8 text-[#F7F4ED] space-y-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <SkMonogramSvg className="h-11 w-11 shrink-0" variant="navy" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D8C29A]">
                SWAPNO KUTHEIR · AUTHENTICITY AUTHORITY
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F4ED]">
                {lang === 'bn' ? 'মেম্বারশিপ ও ট্যাগ QR ভেরিফিকেশন' : 'Membership & Product Tag Verification'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#D8C29A]/50 bg-[#172A43] px-3.5 py-2 text-xs font-semibold text-[#F7F4ED] hover:border-[#D8C29A] hover:bg-[#1E3554] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="h-4 w-4 text-[#D8C29A]" />
            <span>{lang === 'bn' ? 'QR স্ক্যান করুন' : 'Scan QR Code'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <QrCode className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9B7950]" />
            <input
              required
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'টোকেন (skqr_...) অথবা পণ্যের SKU (SK-M-TEE-001) লিখুন বা স্ক্যান করুন'
                  : 'Paste token (skqr_...) or product SKU (SK-M-TEE-001)'
              }
              className="w-full rounded-md border border-white/15 bg-[#17191C] pl-9 pr-3 py-2.5 text-xs font-mono-tabular text-[#F7F4ED] placeholder:text-[#9B7950] focus:border-[#D8C29A] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#D8C29A] px-4 py-2.5 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{loading ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Verifying...') : lang === 'bn' ? 'ভেরিফাই করুন' : 'Verify Token'}</span>
          </button>
        </form>

        {scannedProduct && (
          <div className="rounded-xl border border-[#32856A]/60 bg-[#172A43]/60 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <PackageCheck className="h-6 w-6 text-[#4CC38A] shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-[#F7F4ED]">
                    {lang === 'bn'
                      ? 'যাচাইকৃত রেডবাড / স্বপ্নকুঠির এক্সপোর্ট গার্মেন্ট'
                      : 'Verified Official Export Garment Tag'}
                  </div>
                  <div className="text-xs text-[#C8B69E]">
                    {scannedProduct.name} {scannedProduct.name_bn ? `· ${scannedProduct.name_bn}` : ''}
                  </div>
                </div>
              </div>
              <span className="font-mono-tabular text-[11px] font-semibold uppercase text-[#4CC38A]">
                AQL 2.5 VERIFIED
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-white/10 pt-4 text-xs">
              <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                <div className="text-[10px] uppercase text-[#9B7950]">Official SKU</div>
                <div className="mt-1 font-mono-tabular font-semibold text-[#D8C29A]">{scannedProduct.sku}</div>
              </div>
              <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                <div className="text-[10px] uppercase text-[#9B7950]">Official Retail</div>
                <div className="mt-1 font-mono-tabular font-semibold text-[#F7F4ED]">
                  BDT {Number(scannedProduct.price_bdt).toLocaleString()}
                </div>
              </div>
              <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                <div className="text-[10px] uppercase text-[#9B7950]">Fabric &amp; Category</div>
                <div className="mt-1 text-[#F7F4ED]">{scannedProduct.fabric || scannedProduct.category}</div>
              </div>
            </div>

            <div className="flex justify-end border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => onNavigateUrl(`/product/${encodeURIComponent(scannedProduct.slug)}`)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#D8C29A] px-3.5 py-2 text-xs font-semibold text-[#0B1422] hover:bg-[#E7D5B3] cursor-pointer"
              >
                <span>{lang === 'bn' ? 'প্রোডাক্ট পেজ দেখুন' : 'View Official Garment Page'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {result && (
          <div
            className={`rounded-xl border p-5 space-y-4 ${
              result.valid
                ? 'border-[#32856A]/60 bg-[#172A43]/60'
                : 'border-[#E0736D]/60 bg-[#17191C]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {result.valid ? (
                  <CheckCircle2 className="h-6 w-6 text-[#4CC38A] shrink-0" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-[#E0736D] shrink-0" />
                )}
                <div>
                  <div className="text-sm font-semibold text-[#F7F4ED]">
                    {result.valid ? 'Verified Official Member' : `Verification ${result.outcome.toUpperCase()}`}
                  </div>
                  <div className="text-xs text-[#C8B69E]">{result.message}</div>
                </div>
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-semibold uppercase ${
                  result.valid ? 'text-[#4CC38A]' : 'text-[#E0736D]'
                }`}
              >
                {result.outcome}
              </span>
            </div>

            {result.member && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs">
                <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                  <div className="text-[10px] uppercase text-[#9B7950]">Member Display Name</div>
                  <div className="mt-1 font-display text-lg font-semibold text-[#F7F4ED]">
                    {result.member.displayName}
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                  <div className="text-[10px] uppercase text-[#9B7950]">Member ID</div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-[#D8C29A]">
                    {result.member.memberId}
                  </div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                  <div className="text-[10px] uppercase text-[#9B7950]">Membership Tier</div>
                  <div className="mt-1 font-semibold text-[#F7F4ED]">{result.member.tierNameEn}</div>
                </div>
                <div className="rounded-md border border-white/10 bg-[#0B1422] p-3">
                  <div className="text-[10px] uppercase text-[#9B7950]">Member Since</div>
                  <div className="mt-1 font-mono-tabular text-[#F7F4ED]">
                    {new Date(result.member.memberSince).toISOString().slice(0, 10)}
                  </div>
                </div>
              </div>
            )}

            {result.valid && result.member && result.member.benefits.length > 0 && (
              <div className="space-y-1.5 border-t border-white/10 pt-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#D8C29A]">
                  Verified Tier Privileges
                </div>
                <ul className="space-y-1 text-xs text-[#F7F4ED]/90">
                  {result.member.benefits.map((b, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#4CC38A] shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-white/10 pt-3 text-[11px] font-mono-tabular text-[#9B7950] flex flex-wrap justify-between gap-2">
              <span>Zero-PII Server Verification</span>
              <span>Checked: {new Date(result.verifiedAt).toLocaleString()}</span>
            </div>
          </div>
        )}
      </div>

      <QrScannerOverlay
        open={scannerOpen}
        lang={lang}
        titleEn="Scan Membership or Garment QR"
        titleBn="মেম্বারশিপ বা পোশাকের QR কোড স্ক্যান করুন"
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </section>
  );
}
