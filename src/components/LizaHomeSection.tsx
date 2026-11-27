import { useState, type FormEvent } from 'react';
import { Mic, Search, Send, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { LizaVoiceOrb } from './LizaVoiceOrb';
import type { Lang } from '../data/i18n';

interface LizaHomeSectionProps {
  lang: Lang;
  onStartVoiceSession: () => void;
  onOpenTextChat: (initialPrompt?: string) => void;
}

export function LizaHomeSection({
  lang,
  onStartVoiceSession,
  onOpenTextChat,
}: LizaHomeSectionProps) {
  const [quickInput, setQuickInput] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = quickInput.trim();
    if (!q) {
      onOpenTextChat();
      return;
    }
    setQuickInput('');
    onOpenTextChat(q);
  };

  const quickPrompts =
    lang === 'bn'
      ? [
          {
            icon: Search,
            title: 'পোশাক খুঁজুন',
            sample: '৬০০০ টাকার মধ্যে ব্ল্যাক পাঞ্জাবি দেখাও',
          },
          {
            icon: Sparkles,
            title: 'সাইজ ও ফিট পরামর্শ',
            sample: 'আমার উচ্চতা ৫ ফুট ৯ ইঞ্চি, ওজন ৭৪ কেজি — কোন সাইজ ঠিক হবে?',
          },
          {
            icon: Truck,
            title: 'ডেলিভারি ও রিটার্ন তথ্য',
            sample: 'ঢাকার ভেতরে ও বাইরে ডেলিভারি চার্জ ও সময় কত?',
          },
        ]
      : [
          {
            icon: Search,
            title: 'Smart Product Search',
            sample: 'Show me black Panjabis under 6500 BDT',
          },
          {
            icon: Sparkles,
            title: 'Size & Fit Advice',
            sample: 'Which size fits 5 ft 9 in and 74 kg for Supima Polo?',
          },
          {
            icon: Truck,
            title: 'Delivery & Order Help',
            sample: 'How fast is Dhaka Metro delivery and Cash on Delivery?',
          },
        ];

  return (
    <section
      aria-label={lang === 'bn' ? 'লিজা এআই শপিং কনসিয়ার্জ' : 'LIZA AI Shopping Assistant'}
      className="border-y border-white/10 bg-[#0A0B0D]"
    >
      <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="sk-navy-surface rounded-lg border border-[#D6C19A]/35 p-5 sm:p-8 shadow-lg">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Animated AI Orb + Identity + Primary Voice CTA */}
            <div className="lg:col-span-7 flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <button
                type="button"
                onClick={onStartVoiceSession}
                aria-label={lang === 'bn' ? 'LIZA ভয়েস সেশন শুরু করুন' : 'Start LIZA voice session'}
                className="shrink-0 flex flex-col items-center justify-center rounded-lg border border-[#D6C19A]/40 bg-[#0F1A2C] p-3 hover:border-[#D6C19A] transition-colors cursor-pointer"
              >
                <LizaVoiceOrb state="idle" size={96} />
                <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D6C19A]">
                  LIZA VOICE AI
                </span>
              </button>

              <div className="space-y-3 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#B8AA96]">
                  <span className="uppercase tracking-[0.16em] text-[#D6C19A]">
                    {lang === 'bn' ? 'বাংলা ও ইংরেজি শপিং অ্যাসিস্ট্যান্ট' : 'BILINGUAL AI CONCIERGE'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#D6C19A]" />
                    {lang === 'bn' ? 'লাইভ ক্যাটালগ ও অর্ডার সুরক্ষা' : 'Live Catalogue & Privacy Guard'}
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-medium text-[#F7F5F0] leading-snug">
                  {lang === 'bn'
                    ? '“আসসালামু আলাইকুম! আমি LIZA, স্বপ্নকুঠিরের এআই শপিং অ্যাসিস্ট্যান্ট। পোশাক খুঁজতে, সাইজ বুঝতে বা অর্ডার করতে আমি আপনাকে সাহায্য করতে পারি।”'
                    : '“Assalamu Alaikum! I am LIZA, Swapno Kutheir’s AI Shopping Assistant. I can help you find garments, understand sizing, or place an order.”'}
                </h2>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onStartVoiceSession}
                    className="inline-flex items-center gap-2 rounded-md bg-[#D6C19A] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#17243A] hover:bg-[#F7F5F0] transition-colors cursor-pointer"
                  >
                    <Mic className="h-4 w-4" />
                    <span>
                      {lang === 'bn'
                        ? 'LIZA-র সাথে কথা বলুন / Talk to LIZA'
                        : 'Talk to LIZA / LIZA-র সাথে কথা বলুন'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTextChat()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-[#0F1A2C] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#F7F5F0] hover:border-[#D6C19A] transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'চ্যাট খুলুন' : 'Open Chat'}
                  </button>
                </div>
              </div>
            </div>

            {/* Instant Question Composer + 3 Capability Prompt Cards */}
            <div className="lg:col-span-5 space-y-3">
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'লিজাকে প্রশ্ন করুন (যেমন: মেরিনো জ্যাকেটের দাম কত?)'
                      : 'Ask LIZA anything (e.g. "Suggest a navy blazer in XL")...'
                  }
                  className="flex-1 rounded-md border border-white/20 bg-[#0F1A2C] px-3.5 py-2.5 text-xs sm:text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]/80 focus:border-[#D6C19A] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={lang === 'bn' ? 'লিজাকে পাঠান' : 'Send question to LIZA'}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#D6C19A] text-[#17243A] hover:bg-[#F7F5F0] transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                {quickPrompts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => onOpenTextChat(item.sample)}
                      className="flex items-center justify-between gap-2 rounded border border-white/15 bg-[#0F1A2C] px-3 py-2 text-left hover:border-[#D6C19A]/70 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <Icon className="h-3.5 w-3.5 text-[#D6C19A] shrink-0" />
                        <span className="text-xs font-medium text-[#F7F5F0] truncate">{item.title}</span>
                      </span>
                      <span className="text-[10px] text-[#B8AA96] shrink-0">
                        {lang === 'bn' ? 'জিজ্ঞাসা করুন →' : 'Ask →'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
