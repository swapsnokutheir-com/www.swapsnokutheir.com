import { useState } from 'react';
import { Camera, Search, X, Package, ExternalLink } from 'lucide-react';
import { OrderStepper } from './OrderStepper';
import { QrScannerOverlay } from './QrScannerOverlay';
import { parseScannedQrPayload } from '../lib/qrPayload';
import type { Lang } from '../data/i18n';

interface QuickTrackModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  onOpenFullTracking: (orderNumber: string) => void;
}

export function QuickTrackModal({ open, lang, onClose, onOpenFullTracking }: QuickTrackModalProps) {
  const [orderId, setOrderId] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [orderData, setOrderData] = useState<Record<string, unknown> | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  if (!open) return null;

  const lookupOrder = async (targetOrderNumber: string) => {
    const clean = targetOrderNumber.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    setOrderData(null);
    try {
      const pClean = phone.replace(/\D/g, '');
      const qs = pClean.length >= 4 ? `?phone=${encodeURIComponent(pClean)}` : '';
      const res = await fetch(`/api/v1/orders/track/${encodeURIComponent(clean)}${qs}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || (lang === 'bn' ? 'অর্ডার পাওয়া যায়নি।' : 'Order not found.'));
        return;
      }
      setOrderData(data.order);
    } catch {
      setErrorMsg(lang === 'bn' ? 'নেটওয়ার্ক ত্রুটি।' : 'Network error fetching shipment status.');
    } finally {
      setLoading(false);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupOrder(orderId);
  };

  const handleQrDetected = (rawText: string) => {
    const parsed = parseScannedQrPayload(rawText);
    if (parsed.kind === 'order') {
      setOrderId(parsed.orderNumber);
      void lookupOrder(parsed.orderNumber);
      return;
    }
    if (parsed.kind === 'membership') {
      onClose();
      window.history.pushState(null, '', `/verify-member?token=${encodeURIComponent(parsed.token)}`);
      window.dispatchEvent(new Event('sk:routechange'));
      return;
    }
    if (parsed.kind === 'product') {
      onClose();
      const target = parsed.slug
        ? `/product/${encodeURIComponent(parsed.slug)}`
        : `/verify-member?token=${encodeURIComponent(parsed.query)}`;
      window.history.pushState(null, '', target);
      window.dispatchEvent(new Event('sk:routechange'));
      return;
    }
    setOrderId(rawText);
    void lookupOrder(rawText);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050608]/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-track-title"
    >
      <div className="relative w-full max-w-lg rounded-xl border border-white/15 bg-[#131418] p-6 shadow-2xl space-y-5 text-[#F5F0E7]">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-[#D6C19A]" />
            <h3 id="quick-track-title" className="font-display text-xl font-semibold text-[#F5F0E7]">
              {lang === 'bn' ? 'দ্রুত অর্ডার ট্র্যাকিং' : 'Quick Track Order'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded border border-[#D6C19A]/40 bg-[#1B1D24] px-2.5 py-1.5 text-xs font-medium text-[#D6C19A] hover:border-[#D6C19A] cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'QR স্ক্যান' : 'Scan QR'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded p-1.5 text-[#C8B69E] hover:bg-white/10 hover:text-[#F5F0E7] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleTrack} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E867B]" />
              <input
                required
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="Order ID (SK-2026-...)"
                className="w-full rounded-md border border-white/15 bg-[#0B0C0F] pl-9 pr-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
            </div>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Last 4+ phone digits"
              className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-[#D6C19A] py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 cursor-pointer transition-colors"
          >
            {loading ? (lang === 'bn' ? 'খুঁজছে...' : 'Tracking Shipment...') : lang === 'bn' ? 'স্ট্যাটাস দেখুন' : 'Check Real-Time Status'}
          </button>
        </form>

        {errorMsg && (
          <div className="rounded border border-[#E0736D]/50 bg-[#E0736D]/10 p-3 text-xs text-[#E0736D]">
            {errorMsg}
          </div>
        )}

        {orderData && (
          <div className="space-y-4 rounded-lg border border-white/10 bg-[#0B0C0F] p-4 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-mono-tabular font-semibold text-[#D6C19A]">
                {String(orderData.order_number)}
              </span>
              <span className="bg-[#1A1C22] px-2 py-0.5 uppercase font-mono-tabular text-[10px] font-semibold text-[#D6C19A] border border-white/15">
                {String(orderData.order_status)}
              </span>
            </div>

            <OrderStepper
              status={String(orderData.order_status)}
              createdAt={String(orderData.created_at || '')}
            />

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px] font-mono-tabular text-[#C8B69E]">
              <div>
                District: <span className="text-[#F5F0E7] font-medium">{String(orderData.district)}</span>
              </div>
              <div>
                Total: <span className="text-[#D6C19A] font-semibold">BDT {Number(orderData.total_bdt).toLocaleString()}</span>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullTracking(String(orderData.order_number));
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D6C19A] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'পূর্ণাঙ্গ ট্র্যাকিং ও ইনভয়েস দেখুন' : 'View Full Tracking & Invoice'}
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <QrScannerOverlay
        open={scannerOpen}
        lang={lang}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
