import { Headphones, MessageCircle, MessageSquare, Package, Sparkles } from 'lucide-react';
import type { PublicSocialLink } from '../types/commerce';
import type { Lang } from '../data/i18n';

interface FloatingCommsBarProps {
  lang: Lang;
  seoSettings: Record<string, string>;
  socialLinks: PublicSocialLink[];
  lisaEnabled: boolean;
  lizaOpen: boolean;
  onOpenLiza: () => void;
  onOpenQuickTrack: () => void;
}

export function FloatingCommsBar({
  lang,
  seoSettings,
  socialLinks,
  lisaEnabled,
  lizaOpen,
  onOpenLiza,
  onOpenQuickTrack,
}: FloatingCommsBarProps) {
  if (lizaOpen) return null;

  const whatsappChannel = socialLinks.find((c) => c.platform === 'whatsapp');
  const messengerChannel = socialLinks.find((c) => c.platform === 'messenger');

  const whatsappNum = (seoSettings.whatsapp_number || '+8801994717672').replace(/[^0-9]/g, '');
  const whatsappUrl = whatsappChannel?.page_url || `https://wa.me/${whatsappNum}`;
  const messengerUrl = messengerChannel?.page_url || 'https://m.me/swapsnokutheir';
  const helpline = seoSettings.support_phone || '+8809658182256';

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-lg border border-white/15 bg-[#17243A]/95 px-2.5 py-2 shadow-xl backdrop-blur-md print:hidden"
      aria-label="Quick Communication & Tracking Bar"
    >
      <button
        type="button"
        onClick={onOpenQuickTrack}
        title={lang === 'bn' ? 'দ্রুত অর্ডার ট্র্যাকিং' : 'Quick Track Order'}
        className="inline-flex items-center gap-1.5 rounded-md bg-[#0F1A2C] border border-white/15 px-3 py-2 text-xs font-semibold text-[#F7F5F0] hover:border-[#D6C19A] transition-colors cursor-pointer"
      >
        <Package className="h-3.5 w-3.5 text-[#D6C19A]" />
        <span className="hidden sm:inline">{lang === 'bn' ? 'ট্র্যাক অর্ডার' : 'Quick Track Order'}</span>
      </button>

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={`WhatsApp: ${seoSettings.whatsapp_number || '+8801994717672'}`}
        className="flex h-9 w-9 items-center justify-center rounded-md bg-[#32856A]/20 text-[#86EFAC] border border-[#32856A]/45 hover:bg-[#32856A] hover:text-white transition-colors"
      >
        <MessageCircle className="h-4 w-4" />
      </a>

      <a
        href={messengerUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Facebook Messenger"
        className="hidden sm:flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-[#F7F5F0] border border-white/15 hover:border-[#D6C19A] transition-colors"
      >
        <MessageSquare className="h-4 w-4" />
      </a>

      <a
        href={`tel:${helpline}`}
        title={`Helpline: ${helpline}`}
        className="flex h-9 w-9 items-center justify-center rounded-md bg-white/10 text-[#D6C19A] border border-white/15 hover:bg-[#D6C19A] hover:text-[#17243A] transition-colors"
      >
        <Headphones className="h-4 w-4" />
      </a>

      <button
        type="button"
        onClick={onOpenLiza}
        className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-3.5 py-2 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] transition-colors cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>{lisaEnabled ? (lang === 'bn' ? 'LISA সহায়তা' : 'Ask LISA') : 'Support'}</span>
      </button>
    </div>
  );
}
