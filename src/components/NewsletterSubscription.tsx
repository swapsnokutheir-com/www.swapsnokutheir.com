import { useState } from 'react';
import { CheckCircle2, Mail, ArrowRight } from 'lucide-react';
import type { Lang } from '../data/i18n';

interface NewsletterSubscriptionProps {
  lang: Lang;
}

const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function NewsletterSubscription({ lang }: NewsletterSubscriptionProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [subscribedEmail, setSubscribedEmail] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();

    if (!trimmed) {
      setError(
        lang === 'bn'
          ? 'আপনার ইমেইল ঠিকানা লিখুন।'
          : 'Please enter your email address.'
      );
      return;
    }

    if (!EMAIL_PATTERN.test(trimmed)) {
      setError(
        lang === 'bn'
          ? 'সঠিক ইমেইল ঠিকানা দিন (যেমন: name@domain.com)।'
          : 'Please enter a valid email address (e.g. name@domain.com).'
      );
      return;
    }

    setError('');
    setSubscribedEmail(trimmed);
    setEmail('');
  };

  return (
    <div className="rounded-lg border border-white/15 bg-[#0F1A2C] p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5 max-w-xl">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#D6C19A]">
            <Mail className="h-3.5 w-3.5" />
            <span>
              {lang === 'bn'
                ? 'এক্সপোর্ট সারপ্লাস ড্রপ অ্যালার্ট'
                : 'Export & Collection Dispatch Alerts'}
            </span>
          </div>
          <h3 className="font-display text-2xl font-semibold text-[#F7F5F0]">
            {lang === 'bn'
              ? 'শিপমেন্টের পর নতুন অরিজিনাল এক্সপোর্ট লটের খবর সবার আগে পান'
              : 'Be first to know when post-shipment export lots land'}
          </h3>
          <p className="text-xs leading-relaxed text-[#B8AA96]">
            {lang === 'bn'
              ? 'বিদেশি বায়ারদের শিপমেন্ট শেষ হওয়ার পর সীমিত যে অরিজিনাল পিসগুলো থাকে, তার প্রাইভেট আপডেট ও নতুন কালেকশন ইমেইলে পান।'
              : 'Receive quiet notifications whenever verified overseas export overruns and flagship seasonal batches are released locally.'}
          </p>
        </div>

        <div className="w-full lg:max-w-md shrink-0">
          {subscribedEmail ? (
            <div
              role="status"
              className="rounded-md border border-[#D6C19A]/40 bg-[#17243A] p-3.5 text-xs space-y-2"
            >
              <div className="flex items-start gap-2 text-[#D6C19A]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="text-[#F7F5F0] leading-relaxed">
                  {lang === 'bn'
                    ? `ধন্যবাদ! ${subscribedEmail} ইমেইলে পরবর্তী এক্সপোর্ট লট আপডেট পাঠানো হবে।`
                    : `Subscribed — post-shipment release updates will be sent to ${subscribedEmail}.`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSubscribedEmail('')}
                className="text-[11px] text-[#D6C19A] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'আরেকটি ইমেইল যোগ করুন' : 'Subscribe another email'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="sk-newsletter-email" className="sr-only">
                  Email address
                </label>
                <input
                  id="sk-newsletter-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={
                    lang === 'bn'
                      ? 'আপনার ইমেইল লিখুন (you@example.com)'
                      : 'Enter your email (you@example.com)'
                  }
                  aria-invalid={Boolean(error)}
                  className={`flex-1 rounded-md border bg-[#17243A] px-3.5 py-2.5 text-sm text-[#F7F5F0] placeholder:text-[#B8AA96]/70 focus:outline-none ${
                    error
                      ? 'border-[#C75B55] focus:border-[#D6C19A]'
                      : 'border-white/20 focus:border-[#D6C19A]'
                  }`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#D6C19A] px-5 py-2.5 text-xs font-semibold text-[#17243A] hover:bg-[#F7F5F0] transition-colors cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'সাবস্ক্রাইব' : 'Subscribe'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {error && (
                <p role="alert" className="text-xs text-[#D6C19A]">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
