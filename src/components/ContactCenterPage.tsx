import { useEffect, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Globe,
  Headphones,
  Mail,
  MapPin,
  MessageCircle,
  Send,
  UserCheck,
} from 'lucide-react';
import type { Lang } from '../data/i18n';
import type { LeadershipProfile, PublicSocialLink } from '../types/commerce';

interface ContactCenterPageProps {
  lang: Lang;
  seoSettings: Record<string, string>;
  socialLinks: PublicSocialLink[];
  leadershipCards: LeadershipProfile[];
  mapsApiKey?: string;
  onNavigateUrl: (url: string) => void;
  onOpenLiza: () => void;
}

const DEFAULT_OFFICE_ADDRESS = 'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.';
const DEFAULT_LAT = 23.607;
const DEFAULT_LNG = 89.8429;

function MapLoadStatusGuard({ onFailure }: { onFailure: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { reason: status } }));
      onFailure();
    }
  }, [status, onFailure]);
  return null;
}

function OfficeLocationMap({
  apiKey,
  lat,
  lng,
  address,
}: {
  apiKey: string;
  lat: number;
  lng: number;
  address: string;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const position = { lat, lng };
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh`
  )}`;

  if (!apiKey || loadFailed) {
    return (
      <div className="flex h-[340px] flex-col justify-between rounded-xl border border-white/15 bg-gradient-to-br from-[#17243A] to-[#0F1A2C] p-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#D6C19A]">
            <MapPin className="h-4 w-4" />
            <span>OFFICIAL CORPORATE OFFICE</span>
          </div>
          <h3 className="font-display text-2xl font-semibold text-[#F7F5F0]">
            স্বপ্ন কুঠির (Swapno Kutheir)
          </h3>
          <p className="text-sm text-[#B8AA96] max-w-md">{address}</p>
          <p className="text-xs font-mono-tabular text-[#D6C19A]">
            Coordinates: {lat.toFixed(4)}° N, {lng.toFixed(4)}° E
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open in Google Maps
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="h-[360px] w-full overflow-hidden rounded-xl border border-white/15 bg-[#0B0C0F]">
        <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="BD">
          <MapLoadStatusGuard onFailure={() => setLoadFailed(true)} />
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={position}
            defaultZoom={15}
            gestureHandling="cooperative"
            className="h-full w-full"
          >
            <AdvancedMarker
              ref={markerRef}
              position={position}
              onClick={() => setInfoOpen((prev) => !prev)}
              title="স্বপ্ন কুঠির (Swapno Kutheir)"
            />
            {infoOpen && marker && (
              <InfoWindow anchor={marker} onCloseClick={() => setInfoOpen(false)}>
                <div className="text-xs text-[#20201E] max-w-[230px] space-y-1">
                  <div className="font-bold text-sm text-[#17243A]">স্বপ্ন কুঠির (Swapno Kutheir)</div>
                  <div>{address}</div>
                  <div className="font-semibold">Helpline: +8809658182256</div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      </div>
      <div className="flex items-center justify-between text-[11px] text-[#C8B69E]">
        <span>{address}</span>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-[#D6C19A] hover:underline"
        >
          Directions <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

export function ContactCenterPage({
  lang,
  seoSettings,
  socialLinks,
  leadershipCards,
  mapsApiKey = '',
  onNavigateUrl,
  onOpenLiza,
}: ContactCenterPageProps) {
  const resolvedMapsKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || mapsApiKey || '';
  const officeAddress = seoSettings.office_address || seoSettings.flagship_address || DEFAULT_OFFICE_ADDRESS;
  const whatsappNumber = seoSettings.whatsapp_number || '+8801994717672';
  const helpline = seoSettings.support_phone || '+8809658182256';
  const officialEmail = seoSettings.support_email || 'info@swapsnokutheir.com';
  const officialWebsite = seoSettings.official_website || 'https://swapsnokutheir.com';
  const lat = Number(seoSettings.office_lat) || DEFAULT_LAT;
  const lng = Number(seoSettings.office_lng) || DEFAULT_LNG;

  const [formTab, setFormTab] = useState<'customer' | 'business'>('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [ldrQuery, setLdrQuery] = useState('');

  useEffect(() => {
    setSubmittedId('');
    setErrorMsg('');
  }, [formTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmittedId('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inquiryType: formTab,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          companyName: formTab === 'business' ? companyName.trim() || undefined : undefined,
          subject: subject.trim() || (formTab === 'business' ? 'Corporate / B2B Inquiry' : 'Customer Support Inquiry'),
          message: message.trim(),
          sourceChannel: 'contact_page',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not submit inquiry.');
        return;
      }
      setSubmittedId(data.inquiry?.id || 'submitted');
      setName('');
      setPhone('');
      setEmail('');
      setCompanyName('');
      setSubject('');
      setMessage('');
    } catch {
      setErrorMsg('Network error submitting your inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const waUrl = `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '')}`;

  const fallbackLeadership: LeadershipProfile[] =
    leadershipCards.length > 0
      ? leadershipCards
      : [
          {
            id: 'ldr_chairman',
            slug: 'chairman',
            name: 'Sumon Hossain',
            designation: 'Chairman',
            direct_phone: '',
            whatsapp_number: '',
            email: 'sumon@swapsnokutheir.com',
            website_url: officialWebsite,
            office_address: officeAddress,
            bio_en: '',
            bio_bn: '',
            photo_data_url: null,
            social_links_json: '{}',
            active: 1,
          },
          {
            id: 'ldr_md',
            slug: 'managing-director',
            name: 'Emon Sheikh',
            designation: 'Managing Director',
            direct_phone: '',
            whatsapp_number: '',
            email: 'emon@swapsnokutheir.com',
            website_url: officialWebsite,
            office_address: officeAddress,
            bio_en: '',
            bio_bn: '',
            photo_data_url: null,
            social_links_json: '{}',
            active: 1,
          },
        ];

  const filteredLeadership = fallbackLeadership.filter((ldr) => {
    const q = ldrQuery.trim().toLowerCase();
    if (!q) return true;
    const isChair = ldr.slug === 'chairman';
    const haystack = [
      ldr.name,
      ldr.designation,
      ldr.slug,
      isChair ? 'chairman founder চেয়ারম্যান প্রতিষ্ঠাতা ভিজিটিং কার্ড visiting card' : 'managing director md ম্যানেজিং ডিরেক্টর ভিজিটিং কার্ড visiting card',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8 space-y-10 text-[#F5F0E7]">
      <div className="border-b border-white/10 pb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D6C19A]">
            SWAPNO KUTHEIR · স্বপ্ন কুঠির CORPORATE DESK
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অফিসিয়াল যোগাযোগ ও কর্পোরেট সেন্টার' : 'Official Contact & Corporate Desk'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#C8B69E]">
            {lang === 'bn'
              ? 'সকল পাবলিক যোগাযোগের জন্য অফিশিয়াল হেল্পলাইন ও হোয়াটসঅ্যাপ চালু রয়েছে। প্রতিষ্ঠাতা, চেয়ারম্যান বা ম্যানেজিং ডিরেক্টরের ব্যক্তিগত ও সরাসরি তথ্য শুধুমাত্র তাঁদের অফিশিয়াল ডিজিটাল ভিজিটিং কার্ডে সংরক্ষিত।'
              : 'All public inquiries route through our Official Helpline & WhatsApp Desk. Direct executive contact details are reserved exclusively inside their Official Digital Visiting Cards.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLiza}
          className="inline-flex items-center gap-2 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer whitespace-nowrap shrink-0"
        >
          <MessageCircle className="h-4 w-4 text-[#0A0B0D]" />
          {lang === 'bn' ? 'LISA AI-এর সাথে কথা বলুন' : 'Talk with LISA AI'}
        </button>
      </div>

      {/* Official Company Contacts Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-2">
          <MapPin className="h-5 w-5 text-[#D6C19A]" />
          <h2 className="text-sm font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অফিস ঠিকানা' : 'Office Address'}
          </h2>
          <p className="text-[#C8B69E] leading-relaxed">{officeAddress}</p>
        </div>

        <a
          href={`tel:${helpline}`}
          className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-2 hover:border-[#D6C19A] transition-colors"
        >
          <Headphones className="h-5 w-5 text-[#D6C19A]" />
          <h2 className="text-sm font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অফিসিয়াল কাস্টমার হেল্পলাইন' : 'Official Company Helpline'}
          </h2>
          <p className="font-mono-tabular text-sm font-semibold text-[#D6C19A]">{helpline}</p>
          <span className="text-[#C8B69E]">{lang === 'bn' ? 'কল করতে ক্লিক করুন' : 'Tap to call support'}</span>
        </a>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-2 hover:border-[#4CC38A] transition-colors"
        >
          <MessageCircle className="h-5 w-5 text-[#4CC38A]" />
          <h2 className="text-sm font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অফিসিয়াল হোয়াটসঅ্যাপ' : 'Official Office WhatsApp'}
          </h2>
          <p className="font-mono-tabular text-sm font-semibold text-[#4CC38A]">{whatsappNumber}</p>
          <span className="text-[#C8B69E]">{lang === 'bn' ? 'সরাসরি চ্যাট করুন' : 'Chat on WhatsApp'}</span>
        </a>

        <a
          href={`mailto:${officialEmail}`}
          className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-2 hover:border-[#D6C19A] transition-colors"
        >
          <Mail className="h-5 w-5 text-[#D6C19A]" />
          <h2 className="text-sm font-semibold text-[#F5F0E7]">
            {lang === 'bn' ? 'অফিসিয়াল ইমেইল ও ওয়েবসাইট' : 'Official Email & Web'}
          </h2>
          <p className="font-mono-tabular text-sm font-semibold text-[#D6C19A] truncate">{officialEmail}</p>
          <span className="inline-flex items-center gap-1 text-[#C8B69E]">
            <Globe className="h-3 w-3" /> {officialWebsite}
          </span>
        </a>
      </div>

      {/* Leadership Cards + Map + Dual Inquiry Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#131418] p-4 sm:p-5 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
              {lang === 'bn' ? 'অফিস লোকেশন ম্যাপ' : 'OFFICE LOCATION · FARIDPUR NEW MARKET'}
            </h2>
            <OfficeLocationMap
              apiKey={resolvedMapsKey}
              lat={lat}
              lng={lng}
              address={officeAddress}
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D6C19A]">
                {lang === 'bn' ? 'প্রতিষ্ঠাতা, চেয়ারম্যান ও ম্যানেজিং ডিরেক্টর (ভিজিটিং কার্ড)' : 'FOUNDER, CHAIRMAN & MANAGING DIRECTOR CARDS'}
              </h2>
            </div>

            <input
              type="search"
              value={ldrQuery}
              onChange={(e) => setLdrQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'চেয়ারম্যান, ম্যানেজিং ডিরেক্টর বা নাম লিখে খুঁজুন...'
                  : 'Search Chairman, Managing Director, Founder...'
              }
              className="w-full rounded-md border border-white/15 bg-[#0B0C0F] px-3 py-2 text-xs text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredLeadership.map((ldr) => (
                <div
                  key={ldr.slug}
                  className="rounded-lg border border-white/10 bg-[#0B0C0F] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    {ldr.photo_data_url ? (
                      <img
                        src={ldr.photo_data_url}
                        alt={ldr.name}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-lg object-cover border border-[#D6C19A] shrink-0"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#D6C19A]/50 bg-[#131418] text-sm font-bold text-[#D6C19A] shrink-0">
                        {ldr.name
                          .split(/\s+/)
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#D6C19A]">
                        {ldr.designation}
                      </div>
                      <div className="truncate text-sm font-semibold text-[#F5F0E7]">{ldr.name}</div>
                      <div className="text-[11px] text-[#C8B69E]">
                        {lang === 'bn' ? 'সরাসরি তথ্য কার্ডের ভেতরে সংরক্ষিত' : 'Direct details inside Visiting Card'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateUrl(`/${ldr.slug}`)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#D6C19A] py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] cursor-pointer whitespace-nowrap"
                  >
                    <UserCheck className="h-3.5 w-3.5 text-[#0A0B0D]" />
                    {lang === 'bn' ? 'ভিজিটিং কার্ড দেখুন' : 'Open Visiting Card'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {socialLinks.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#131418] p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8E867B]">
                {lang === 'bn' ? 'সকল সোশ্যাল ও কমিউনিকেশন চ্যানেল' : 'ACTIVE SOCIAL & MESSAGING CHANNELS'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {socialLinks
                  .filter((c) => c.page_url && c.platform !== 'voice')
                  .map((c) => (
                    <a
                      key={c.id}
                      href={c.page_url}
                      target={c.page_url.startsWith('http') ? '_blank' : undefined}
                      rel={c.page_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#0B0C0F] px-3 py-1.5 text-xs text-[#F5F0E7] hover:border-[#D6C19A] capitalize"
                    >
                      <span>{c.display_name}</span>
                      <ExternalLink className="h-3 w-3 text-[#C8B69E]" />
                    </a>
                  ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#131418] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-[#F5F0E7]">
              {lang === 'bn' ? 'ইনকোয়ারি পাঠান' : 'Send an Official Inquiry'}
            </h2>
            <div className="inline-flex rounded-md border border-white/15 bg-[#0B0C0F] p-1 text-xs">
              <button
                type="button"
                onClick={() => setFormTab('customer')}
                className={`rounded px-3 py-1.5 font-medium cursor-pointer ${
                  formTab === 'customer' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                }`}
              >
                {lang === 'bn' ? 'কাস্টমার সহায়তা' : 'Customer Inquiry'}
              </button>
              <button
                type="button"
                onClick={() => setFormTab('business')}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium cursor-pointer ${
                  formTab === 'business' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'বিজনেস / কর্পোরেট' : 'Business / B2B'}
              </button>
            </div>
          </div>

          <p className="text-xs text-[#C8B69E]">
            {formTab === 'business'
              ? lang === 'bn'
                ? 'কর্পোরেট বাল্ক অর্ডার, এক্সপোর্ট-গ্রেড সরবরাহ বা পার্টনারশিপের জন্য সরাসরি মেসেজ পাঠান।'
                : 'Submit corporate bulk supply, export-grade distribution, or partnership requests directly to leadership & operations.'
              : lang === 'bn'
              ? 'যেকোনো অর্ডার, সাইজ পরামর্শ, ডেলিভারি বা রিটার্ন সহায়তার জন্য লিখুন।'
              : 'Ask about product sizing, order tracking, Cash on Delivery, or 7-day size exchanges.'}
          </p>

          {submittedId && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#4CC38A]/45 bg-[#4CC38A]/10 p-3.5 text-xs text-[#F5F0E7]">
              <CheckCircle2 className="h-4 w-4 text-[#4CC38A] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#4CC38A]">
                  {lang === 'bn' ? 'আপনার বার্তা গ্রহণ করা হয়েছে!' : 'Inquiry received by Swapno Kutheir Desk!'}
                </div>
                <div className="text-[11px] font-mono-tabular text-[#C8B69E]">Reference ID: {submittedId}</div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-[#E0736D]/50 bg-[#E0736D]/10 p-3 text-xs text-[#E0736D]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-[#C8B69E]">
                  {lang === 'bn' ? 'আপনার নাম *' : 'Full Name *'}
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Tariq Hasan"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block mb-1 text-[#C8B69E]">
                  {lang === 'bn' ? 'মোবাইল / হোয়াটসঅ্যাপ নম্বর *' : 'Phone / WhatsApp *'}
                </label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+8801XXXXXXXXX"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 text-[#C8B69E]">
                  {lang === 'bn' ? 'ইমেইল (ঐচ্ছিক)' : 'Email (Optional)'}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
              </div>
              {formTab === 'business' ? (
                <div>
                  <label className="block mb-1 text-[#C8B69E]">
                    {lang === 'bn' ? 'প্রতিষ্ঠানের নাম' : 'Company / Organization'}
                  </label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Organization Name"
                    className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block mb-1 text-[#C8B69E]">
                    {lang === 'bn' ? 'বিষয় *' : 'Subject *'}
                  </label>
                  <input
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Size check / Order help"
                    className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {formTab === 'business' && (
              <div>
                <label className="block mb-1 text-[#C8B69E]">
                  {lang === 'bn' ? 'ব্যবসায়িক বিষয় *' : 'Business Subject *'}
                </label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Bulk corporate supply / Wholesale partnership"
                  className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block mb-1 text-[#C8B69E]">
                {lang === 'bn' ? 'বিস্তারিত বার্তা *' : 'Message *'}
              </label>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  formTab === 'business'
                    ? 'Share estimated quantity, product categories, and delivery timeline...'
                    : 'Tell us how Swapno Kutheir support team can assist you...'
                }
                className="w-full rounded border border-white/15 bg-[#0B0C0F] px-3 py-2.5 text-sm text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6C19A] px-5 py-3 text-sm font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4 text-[#0A0B0D]" />
              {submitting
                ? lang === 'bn'
                  ? 'পাঠানো হচ্ছে...'
                  : 'Submitting...'
                : formTab === 'business'
                ? lang === 'bn'
                  ? 'বিজনেস ইনকোয়ারি পাঠান'
                  : 'Submit Business Inquiry'
                : lang === 'bn'
                ? 'কাস্টমার ইনকোয়ারি পাঠান'
                : 'Submit Customer Inquiry'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
