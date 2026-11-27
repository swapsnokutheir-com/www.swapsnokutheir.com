import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { Lang } from '../data/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface MobileAppDistInfo {
  packageId: string;
  directApkUrl: string;
  hostedLocally: boolean;
  githubReleaseApkUrl: string;
  workflowUrl: string;
  assetLinksConfigured: boolean;
}

const DEFAULT_APK_URL =
  'https://github.com/swapnokutheir-code/astra_aistudio_oioline/releases/latest/download/swapnokutheir-release.apk';

export function PWAInstallButton({
  lang = 'bn',
  compact = false,
}: {
  lang?: Lang;
  compact?: boolean;
}) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [platform, setPlatform] = useState<'android' | 'ios' | 'desktop'>('desktop');
  const [distInfo, setDistInfo] = useState<MobileAppDistInfo | null>(null);

  useEffect(() => {
    const checkStandalone = () => {
      const mql = window.matchMedia?.('(display-mode: standalone)');
      const navStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      setIsInstalled(Boolean(mql?.matches || navStandalone));
    };
    checkStandalone();

    const ua = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) {
      setPlatform('ios');
    } else if (/android/.test(ua)) {
      setPlatform('android');
    } else {
      setPlatform('desktop');
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen || distInfo) return;
    let cancelled = false;
    fetch('/api/v1/storefront/mobile-app')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.directApkUrl === 'string') {
          setDistInfo(data as MobileAppDistInfo);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modalOpen, distInfo]);

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-[#D8C6A5]/35 bg-[#1B1B1E] px-3 py-1.5 text-[11px] font-medium text-[#D8C6A5]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {lang === 'bn' ? 'অ্যাপ ইনস্টলড' : 'App Installed'}
      </span>
    );
  }

  const handleInstantPwaInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
      setModalOpen(false);
    }
    setDeferredPrompt(null);
  };

  const apkUrl = distInfo?.directApkUrl || DEFAULT_APK_URL;

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-md border border-[#D8C6A5]/45 bg-[#1B1B1E] text-xs font-medium text-[#F5F0E7] hover:border-[#D8C6A5] hover:bg-[#26262B] transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'min-h-[36px] px-3 py-1.5' : 'min-h-[40px] px-4 py-2'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 text-[#D8C6A5]" />
        <span>
          {lang === 'bn' ? 'মোবাইল অ্যাপ (Android / iOS)' : 'Mobile App (Android & iOS)'}
        </span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'Swapno Kutheir মোবাইল অ্যাপ ইনস্টল' : 'Install Swapno Kutheir Mobile App'}
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#D6C19A]/30 bg-[#111216] p-5 sm:p-6 text-[#F5F0E7] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>{lang === 'bn' ? 'প্লে-স্টোর ছাড়াই ডাইরেক্ট ইনস্টল' : 'Direct Install Without Store'}</span>
                </div>
                <h3 className="mt-1 font-serif text-lg font-semibold text-[#F5F0E7]">
                  {lang === 'bn'
                    ? 'SWAPNO KUTHEIR · মোবাইল অ্যাপ (Android ও iOS)'
                    : 'SWAPNO KUTHEIR · Mobile App (Android & iOS)'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
                className="rounded-md border border-white/10 p-1.5 text-[#C8B69E] hover:border-[#D6C19A] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Option 1: Zero-Security-Warning Chrome WebAPK / Desktop Install */}
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/20 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-300">
                  {lang === 'bn'
                    ? '১. জিরো-ওয়ার্নিং ওয়ান-ট্যাপ ইনস্টল (Android Chrome / Desktop)'
                    : '1. Zero-Warning 1-Tap Install (Android Chrome / Desktop)'}
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                  {lang === 'bn' ? 'নিরাপদ WebAPK' : 'Verified WebAPK'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#D8CBB8]">
                {lang === 'bn'
                  ? 'Google Chrome WebAPK প্রযুক্তি ব্যবহার করলে কোনো "Unknown Sources" বা Play Protect সিকিউরিটি ওয়ার্নিং ছাড়াই সরাসরি আপনার ফোনে ফুল-স্ক্রিন অ্যাপ হিসেবে ইনস্টল হবে।'
                  : 'Chrome WebAPK mints a verified full-screen Android home-screen app directly from swapsnokutheir.com with zero Play Protect or Unknown Sources warnings.'}
              </p>
              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={() => void handleInstantPwaInstall()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>
                    {lang === 'bn' ? 'এখনই সরাসরি ইনস্টল করুন (১-ট্যাপ)' : 'Install App Now (1-Tap)'}
                  </span>
                </button>
              ) : (
                <p className="rounded border border-white/10 bg-[#0A0B0D]/70 px-3 py-2 text-[11px] text-[#C8B69E]">
                  {platform === 'android'
                    ? lang === 'bn'
                      ? 'Android Chrome-এ swapsnokutheir.com খুলে ডান পাশের মেনু (⋮) → "Install app / Add to Home screen" ট্যাপ করুন।'
                      : 'In Android Chrome, open swapsnokutheir.com → tap menu (⋮) → "Install app / Add to Home screen".'
                    : lang === 'bn'
                      ? 'Chrome বা Edge ব্রাউজার অ্যাড্রেস বারের Install আইকনে ক্লিক করে ১-ট্যাপে ইনস্টল করতে পারবেন।'
                      : 'Open swapsnokutheir.com in Chrome or Edge on Android/Desktop to trigger the native 1-tap WebAPK install.'}
                </p>
              )}
            </div>

            {/* Option 2: Direct Android APK Package */}
            <div className="rounded-lg border border-[#D6C19A]/25 bg-[#17181E] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#D6C19A]">
                  {lang === 'bn'
                    ? '২. ডাইরেক্ট Android APK ডাউনলোড (Play Store ছাড়াই)'
                    : '2. Direct Android .APK Download (No Play Store)'}
                </span>
                <span className="font-mono text-[10px] text-[#B8AA96]">
                  {distInfo?.packageId || 'com.swapsnokutheir.app'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#C8B69E]">
                {lang === 'bn'
                  ? 'সরাসরি Android ফোনে `.apk` ফাইল ডাউনলোড করে ইনস্টল করুন। (Play Protect সতর্কতা এড়াতে রিলিজ কীস্টোর সাইনিং ও assetlinks.json কনফিগার করা হয়েছে)।'
                  : 'Download the standalone Capacitor Android package directly. Release keystore signing & Digital Asset Links keep Android verification clean.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 min-w-[200px] items-center justify-center gap-2 rounded-md border border-[#D6C19A] bg-[#D6C19A]/15 px-3.5 py-2 text-xs font-semibold text-[#F5F0E7] hover:bg-[#D6C19A] hover:text-[#0A0B0D] transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'Android .APK ডাউনলোড করুন' : 'Download Android .APK'}</span>
                  <ExternalLink className="h-3 w-3 opacity-75" />
                </a>
              </div>
            </div>

            {/* Option 3: iPhone & iPad (iOS Safari) */}
            <div
              className={`rounded-lg border p-4 space-y-2 ${
                platform === 'ios'
                  ? 'border-[#D6C19A]/50 bg-[#1B1A16]'
                  : 'border-white/10 bg-[#15161B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F5F0E7] flex items-center gap-1.5">
                  <Share className="h-3.5 w-3.5 text-[#D6C19A]" />
                  {lang === 'bn'
                    ? '৩. iPhone ও iPad (iOS Safari — App Store ছাড়াই)'
                    : '3. iPhone & iPad (iOS Safari — No App Store)'}
                </span>
                <span className="text-[10px] text-[#C8B69E]">iOS Native PWA</span>
              </div>
              <p className="text-xs leading-relaxed text-[#C8B69E]">
                {lang === 'bn'
                  ? 'Apple iOS-এ `.apk` ফাইল সমর্থিত নয়। Safari ব্রাউজারে swapsnokutheir.com খুলে নিচের Share আইকনে (↑) ট্যাপ করে "Add to Home Screen" চাপলেই কোনো App Store বা সিকিউরিটি ওয়ার্নিং ছাড়াই সরাসরি অ্যাপ হিসেবে চলবে।'
                  : 'Apple iOS does not run .apk files. Open swapsnokutheir.com in Safari, tap Share (↑), then tap "Add to Home Screen" for a full-screen App-Store-free experience with zero warnings.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
