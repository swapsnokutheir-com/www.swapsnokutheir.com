import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, QrCode, RefreshCw, X } from 'lucide-react';
import type { Lang } from '../data/i18n';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface QrScannerOverlayProps {
  open: boolean;
  lang?: Lang;
  titleEn?: string;
  titleBn?: string;
  subtitleEn?: string;
  subtitleBn?: string;
  onClose: () => void;
  onDetected: (rawText: string) => void;
}

export function QrScannerOverlay({
  open,
  lang = 'bn',
  titleEn = 'Scan Garment Tag or Membership QR',
  titleBn = 'পোশাকের ট্যাগ বা মেম্বারশিপ QR স্ক্যান করুন',
  subtitleEn = 'Point your camera at a Swapno Kutheir hangtag QR, courier order slip, or digital membership card — or upload a photo.',
  subtitleBn = 'স্বপ্নকুঠিরের পোশাকের হ্যাংট্যাগ QR, কুরিয়ার অর্ডার স্লিপ বা মেম্বারশিপ কার্ড ক্যামেরার সামনে ধরুন অথবা ছবি আপলোড করুন।',
  onClose,
  onDetected,
}: QrScannerOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const detectedOnceRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [errorMsg, setErrorMsg] = useState('');

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedValue = useCallback(
    (rawValue: string) => {
      const cleaned = rawValue.trim();
      if (!cleaned || detectedOnceRef.current) return;
      detectedOnceRef.current = true;
      stopCamera();
      onDetected(cleaned);
      onClose();
    },
    [onClose, onDetected, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    detectedOnceRef.current = false;
    setErrorMsg('');
    setCameraStatus('starting');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('unavailable');
      setErrorMsg(
        lang === 'bn'
          ? 'এই ব্রাউজারে লাইভ ক্যামেরা সমর্থিত নয়। নিচে ছবি আপলোড করে QR স্ক্যান করুন।'
          : 'Live camera is unavailable in this browser. Upload a QR photo below instead.'
      );
      return;
    }

    let cancelled = false;
    let detector: BarcodeDetectorLike | null = null;
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike })
      .BarcodeDetector;
    if (typeof BarcodeDetectorCtor === 'function') {
      try {
        detector = new BarcodeDetectorCtor({ formats: ['qr_code', 'code_128', 'ean_13'] });
      } catch {
        detector = null;
      }
    }

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('active');

        scanTimerRef.current = window.setInterval(async () => {
          if (cancelled || detectedOnceRef.current) return;
          const video = videoRef.current;
          if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

          if (detector) {
            try {
              const found = await detector.detect(video);
              const first = found.find((b) => Boolean(b.rawValue));
              if (first?.rawValue) {
                handleDecodedValue(first.rawValue);
                return;
              }
            } catch {
              // Fall back cleanly to jsQR frame sampling
            }
          }

          const canvas = canvasRef.current;
          if (!canvas) return;
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
          if (qr?.data) {
            handleDecodedValue(qr.data);
          }
        }, 160);
      } catch {
        if (cancelled) return;
        setCameraStatus('unavailable');
        setErrorMsg(
          lang === 'bn'
            ? 'ক্যামেরা পারমিশন পাওয়া যায়নি বা ডিভাইসে ক্যামেরা চালু হয়নি। ছবি আপলোড করে স্ক্যান করতে পারেন।'
            : 'Camera access was declined or unavailable. Upload an image of the QR code below.'
        );
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, lang, handleDecodedValue, stopCamera]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopCamera]);

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');

    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = canvasRef.current || document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        bitmap.close();
        return;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      const imgData = ctx.getImageData(0, 0, w, h);
      const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (qr?.data) {
        handleDecodedValue(qr.data);
        return;
      }
      setErrorMsg(
        lang === 'bn'
          ? 'ছবিতে কোনো স্পষ্ট QR কোড পাওয়া যায়নি। আরও পরিষ্কার ছবি দিন।'
          : 'No readable QR code found in this photo. Please try a clearer image.'
      );
    } catch {
      setErrorMsg(
        lang === 'bn'
          ? 'ছবিটি পড়া যায়নি। অনুগ্রহ করে JPG বা PNG ছবি দিন।'
          : 'Unable to read this image file. Please try a standard JPG or PNG photo.'
      );
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sk-qr-scanner-title"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#D6C19A]/35 bg-[#111216] p-5 text-[#F5F0E7] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#D6C19A]">
              <QrCode className="h-3.5 w-3.5" />
              <span>SWAPNO KUTHEIR · QR SCANNER</span>
            </div>
            <h3 id="sk-qr-scanner-title" className="mt-1 font-display text-xl font-semibold text-[#F5F0E7]">
              {lang === 'bn' ? titleBn : titleEn}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#C8B69E]">
              {lang === 'bn' ? subtitleBn : subtitleEn}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="rounded-md border border-white/15 p-2 text-[#C8B69E] hover:border-[#D6C19A] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/15 bg-[#07080B]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-20'}`}
          />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* Corner Framing Reticle */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
            <div className="relative h-44 w-44">
              <span className="absolute left-0 top-0 h-6 w-6 border-l-2 border-t-2 border-[#D6C19A]" />
              <span className="absolute right-0 top-0 h-6 w-6 border-r-2 border-t-2 border-[#D6C19A]" />
              <span className="absolute bottom-0 left-0 h-6 w-6 border-b-2 border-l-2 border-[#D6C19A]" />
              <span className="absolute bottom-0 right-0 h-6 w-6 border-b-2 border-r-2 border-[#D6C19A]" />
            </div>
          </div>

          {cameraStatus === 'starting' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-xs text-[#C8B69E]">
              <Camera className="h-6 w-6 text-[#D6C19A]" />
              <span>{lang === 'bn' ? 'ক্যামেরা চালু হচ্ছে...' : 'Starting camera...'}</span>
            </div>
          )}

          {cameraStatus === 'unavailable' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0A0B0D]/90 px-6 text-center text-xs text-[#C8B69E]">
              <Camera className="h-6 w-6 text-[#9B7950]" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {errorMsg && cameraStatus === 'active' && (
          <div className="rounded-md border border-[#E0736D]/45 bg-[#E0736D]/10 px-3 py-2 text-xs text-[#E0736D]">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <label className="inline-flex flex-1 min-w-[170px] items-center justify-center gap-2 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E5D3B0] transition-colors cursor-pointer">
            <ImageUp className="h-4 w-4" />
            <span>{lang === 'bn' ? 'ছবি থেকে QR স্ক্যান' : 'Scan QR from Photo'}</span>
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={handleImageFile} />
          </label>

          {cameraStatus === 'active' && (
            <button
              type="button"
              onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#191B21] px-3.5 py-2.5 text-xs font-medium text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#D6C19A]" />
              <span>{lang === 'bn' ? 'ক্যামেরা ঘোরান' : 'Flip Camera'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
