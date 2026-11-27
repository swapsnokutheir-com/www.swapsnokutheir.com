import { useEffect, useMemo, useState } from 'react';
import { Check, Ruler, Sparkles, X } from 'lucide-react';
import type { Lang } from '../data/i18n';
import {
  SIZE_GUIDE_ORDER,
  SIZE_GUIDE_PROFILES,
  buildMergedProfileRows,
  findRecommendedSize,
  getCellDisplayValue,
  getColumnUnitSuffix,
  recommendFitFromBodyProfile,
  resolveSizeGuideCategory,
  type FitPreference,
  type SizeGuideCategoryId,
  type SizeUnit,
} from '../data/sizeGuides';

interface SizeGuideModalProps {
  open: boolean;
  lang: Lang;
  initialCategory?: string;
  department?: 'men' | 'women' | 'kids' | 'lifestyle';
  productName?: string;
  availableSizes?: string[];
  selectedSize?: string;
  productSizeChart?: { unit: string; rows: Array<Record<string, string>> };
  onSelectSize?: (size: string) => void;
  onClose: () => void;
}

export function SizeGuideModal({
  open,
  lang,
  initialCategory,
  department,
  productName,
  availableSizes = [],
  selectedSize,
  productSizeChart,
  onSelectSize,
  onClose,
}: SizeGuideModalProps) {
  const defaultProfileId = useMemo(
    () =>
      resolveSizeGuideCategory(
        initialCategory,
        department === 'lifestyle' ? 'men' : department
      ),
    [initialCategory, department]
  );

  const [activeCategoryId, setActiveCategoryId] = useState<SizeGuideCategoryId>(defaultProfileId);
  const [unit, setUnit] = useState<SizeUnit>('in');
  const [finderMode, setFinderMode] = useState<'profile' | 'quick'>('profile');
  const [fitInput, setFitInput] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [fitPreference, setFitPreference] = useState<FitPreference>('regular');

  useEffect(() => {
    if (!open) return;
    setActiveCategoryId(defaultProfileId);
    setUnit(defaultProfileId === 'footwear' ? 'cm' : 'in');
    setFitInput('');
    setHeightCm('');
    setWeightKg('');
    setFitPreference('regular');
  }, [open, defaultProfileId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  const profile = SIZE_GUIDE_PROFILES[activeCategoryId];
  const isCurrentProductProfile = activeCategoryId === defaultProfileId;

  const rows = useMemo(
    () => buildMergedProfileRows(profile, isCurrentProductProfile, productSizeChart),
    [profile, isCurrentProductProfile, productSizeChart]
  );

  const availableSizeSet = useMemo(
    () => new Set(availableSizes.map((s) => s.trim().toLowerCase())),
    [availableSizes]
  );

  const parsedFitNumber = Number(fitInput.trim());
  const quickMatch = useMemo(() => {
    if (!fitInput.trim() || Number.isNaN(parsedFitNumber) || parsedFitNumber <= 0) {
      return null;
    }
    return findRecommendedSize(profile, rows, parsedFitNumber, unit);
  }, [fitInput, parsedFitNumber, profile, rows, unit]);

  const bodyRecommendation = useMemo(() => {
    if (finderMode !== 'profile') return null;
    return recommendFitFromBodyProfile(profile, rows, {
      heightCm: heightCm.trim() ? Number(heightCm) : undefined,
      weightKg: weightKg.trim() ? Number(weightKg) : undefined,
      primaryMeasure: fitInput.trim() ? parsedFitNumber : undefined,
      measureUnit: unit,
      fitPreference,
    });
  }, [finderMode, profile, rows, heightCm, weightKg, fitInput, parsedFitNumber, unit, fitPreference]);

  const recommendedSize =
    finderMode === 'profile' ? bodyRecommendation?.recommendedSize : quickMatch?.recommendedSize;

  if (!open) return null;

  const handleCategoryChange = (nextId: SizeGuideCategoryId) => {
    setActiveCategoryId(nextId);
    setFitInput('');
    if (nextId === 'footwear' && unit === 'in') {
      setUnit('cm');
    } else if (nextId !== 'footwear' && activeCategoryId === 'footwear' && unit === 'cm') {
      setUnit('in');
    }
  };

  const canSelectRowSize = (size: string): boolean =>
    Boolean(onSelectSize) && isCurrentProductProfile && availableSizeSet.has(size.trim().toLowerCase());

  const handleRowSelect = (size: string) => {
    if (!canSelectRowSize(size)) return;
    onSelectSize?.(size);
  };

  const placeholderText = unit === 'in' ? profile.fitFinder.placeholderIn : profile.fitFinder.placeholderCm;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#050608]/80 p-3 sm:p-6 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-white/15 bg-[#131418] text-[#F5F0E7] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="size-guide-modal-title"
      >
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 bg-[#0B0C0F] px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#D6C19A] font-medium">
              <Ruler className="h-3.5 w-3.5 shrink-0 text-[#D6C19A]" />
              <span>{lang === 'bn' ? 'পার্সোনালাইজড সাইজ গাইড ও ফিট ফাইন্ডার' : 'Dynamic Fit Finder & Export Size Guide'}</span>
            </div>
            <h2
              id="size-guide-modal-title"
              className="mt-1 font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F5F0E7] truncate"
            >
              {lang === 'bn' ? profile.labelBn : profile.labelEn}
            </h2>
            <p className="mt-0.5 text-xs text-[#C8B69E] truncate">
              {productName && isCurrentProductProfile
                ? `${productName} · ${lang === 'bn' ? profile.categoriesBn : profile.categoriesEn}`
                : lang === 'bn'
                  ? profile.categoriesBn
                  : profile.categoriesEn}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A] cursor-pointer transition-colors"
            aria-label={lang === 'bn' ? 'সাইজ গাইড বন্ধ করুন' : 'Close size guide'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7 space-y-6">
          {/* Category & Unit Conversion Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-white/10 pb-5">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="size-guide-category-select"
                className="block text-[11px] font-medium uppercase tracking-wider text-[#C8B69E] mb-1.5"
              >
                {lang === 'bn' ? 'ক্যাটাগরি নির্বাচন করুন' : 'Garment Category'}
              </label>
              <select
                id="size-guide-category-select"
                value={activeCategoryId}
                onChange={(e) => handleCategoryChange(e.target.value as SizeGuideCategoryId)}
                className="w-full sm:max-w-sm min-h-[42px] rounded-md border border-white/15 bg-[#0B0C0F] px-3.5 py-2 text-sm text-[#F5F0E7] focus:border-[#D6C19A] focus:outline-none cursor-pointer"
              >
                {SIZE_GUIDE_ORDER.map((catId) => {
                  const p = SIZE_GUIDE_PROFILES[catId];
                  const isCurrent = catId === defaultProfileId;
                  const label = lang === 'bn' ? p.labelBn : p.labelEn;
                  return (
                    <option key={catId} value={catId}>
                      {isCurrent
                        ? `${label} (${lang === 'bn' ? 'বর্তমান পণ্য' : 'Current Garment'})`
                        : label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Unit Segmented Control */}
            <div className="shrink-0">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#C8B69E] mb-1.5">
                {lang === 'bn' ? 'পরিমাপের একক' : 'Measurement Unit'}
              </span>
              <div
                className="inline-flex rounded-md border border-white/15 bg-[#0B0C0F] p-1"
                role="group"
                aria-label="Measurement unit switcher"
              >
                <button
                  type="button"
                  onClick={() => setUnit('in')}
                  aria-pressed={unit === 'in'}
                  className={`min-h-[34px] rounded px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    unit === 'in'
                      ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                      : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                  }`}
                >
                  {lang === 'bn' ? 'ইঞ্চি (in)' : 'Inches (in)'}
                </button>
                <button
                  type="button"
                  onClick={() => setUnit('cm')}
                  aria-pressed={unit === 'cm'}
                  className={`min-h-[34px] rounded px-4 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    unit === 'cm'
                      ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                      : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                  }`}
                >
                  {lang === 'bn' ? 'সেন্টিমিটার (cm)' : 'Centimeters (cm)'}
                </button>
              </div>
            </div>
          </div>

          {/* Dynamic Body Measurements & Personalized Fit Calculator */}
          <div className="rounded-lg border border-white/10 bg-[#0B0C0F] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F0E7]">
                <Sparkles className="h-4 w-4 text-[#D6C19A]" />
                <span>
                  {lang === 'bn' ? 'ব্যক্তিগত ফিট ক্যালকুলেটর' : 'Personalized Body Fit Recommender'}
                </span>
              </div>
              <div className="inline-flex rounded border border-white/15 bg-[#131418] p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setFinderMode('profile')}
                  className={`rounded px-2.5 py-1 cursor-pointer ${
                    finderMode === 'profile' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E]'
                  }`}
                >
                  {lang === 'bn' ? 'বডি প্রোফাইল' : 'Full Body Profile'}
                </button>
                <button
                  type="button"
                  onClick={() => setFinderMode('quick')}
                  className={`rounded px-2.5 py-1 cursor-pointer ${
                    finderMode === 'quick' ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold' : 'text-[#C8B69E]'
                  }`}
                >
                  {lang === 'bn' ? 'সরাসরি মাপ' : 'Direct Measure'}
                </button>
              </div>
            </div>

            {finderMode === 'profile' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-[#C8B69E] mb-1">
                    {lang === 'bn' ? 'উচ্চতা (সেমি)' : 'Height (cm)'}
                  </label>
                  <input
                    type="number"
                    min={90}
                    max={220}
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="e.g. 175"
                    className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#C8B69E] mb-1">
                    {lang === 'bn' ? 'ওজন (কেজি)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="e.g. 74"
                    className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#C8B69E] mb-1">
                    {lang === 'bn' ? `${profile.fitFinder.labelBn} (ঐচ্ছিক)` : `${profile.fitFinder.labelEn} (${unit}, opt.)`}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={fitInput}
                    onChange={(e) => setFitInput(e.target.value)}
                    placeholder={placeholderText}
                    className="w-full rounded border border-white/15 bg-[#1A1C22] px-3 py-2 font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#C8B69E] mb-1">
                    {lang === 'bn' ? 'ফিটের পছন্দ' : 'Fit Preference'}
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded border border-white/15 bg-[#131418] p-0.5">
                    {(['slim', 'regular', 'relaxed'] as FitPreference[]).map((pref) => (
                      <button
                        key={pref}
                        type="button"
                        onClick={() => setFitPreference(pref)}
                        className={`rounded py-1.5 text-[11px] font-medium capitalize cursor-pointer ${
                          fitPreference === pref
                            ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                            : 'text-[#C8B69E] hover:text-[#F5F0E7]'
                        }`}
                      >
                        {pref}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
                <label htmlFor="size-guide-fit-input" className="font-medium text-[#F5F0E7] whitespace-nowrap">
                  {lang === 'bn' ? profile.fitFinder.labelBn : profile.fitFinder.labelEn}
                  <span className="ml-1 text-[#C8B69E] font-mono-tabular">({unit})</span>
                </label>
                <input
                  id="size-guide-fit-input"
                  type="number"
                  step="0.1"
                  min="1"
                  inputMode="decimal"
                  value={fitInput}
                  onChange={(e) => setFitInput(e.target.value)}
                  placeholder={placeholderText}
                  className="w-36 rounded-md border border-white/15 bg-[#1A1C22] px-3 py-2 text-sm font-mono-tabular text-[#F5F0E7] placeholder:text-[#8E867B] focus:border-[#D6C19A] focus:outline-none"
                />
              </div>
            )}

            {/* Personalized Result Strip */}
            {(bodyRecommendation || quickMatch) ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#4CC38A]/40 bg-[#131418] px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-[#4CC38A]">
                    {finderMode === 'profile' && bodyRecommendation
                      ? lang === 'bn'
                        ? bodyRecommendation.summaryBn
                        : bodyRecommendation.summaryEn
                      : `${lang === 'bn' ? 'প্রস্তাবিত সাইজ:' : 'Recommended Size:'} ${quickMatch?.recommendedSize}`}
                  </div>
                  <p className="text-[#C8B69E]">
                    {finderMode === 'profile' && bodyRecommendation
                      ? lang === 'bn'
                        ? bodyRecommendation.noteBn
                        : bodyRecommendation.noteEn
                      : lang === 'bn'
                        ? quickMatch?.exactDeltaTextBn
                        : quickMatch?.exactDeltaTextEn}
                  </p>
                </div>
                {recommendedSize && canSelectRowSize(recommendedSize) && (
                  <button
                    type="button"
                    onClick={() => {
                      handleRowSelect(recommendedSize);
                      onClose();
                    }}
                    className="rounded-md bg-[#D6C19A] px-4 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? `${recommendedSize} নির্বাচন করুন` : `Apply Size ${recommendedSize}`}
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#C8B69E]">
                {lang === 'bn'
                  ? 'আপনার উচ্চতা, ওজন অথবা সরাসরি মাপ লিখুন — নিচের চার্টে সেরা ফিট সাইজ হাইলাইট হবে।'
                  : 'Enter height & weight (or direct tape measure) to calculate your personalized fit score.'}
              </p>
            )}
          </div>

          <p className="text-xs leading-relaxed text-[#C8B69E]">
            {lang === 'bn' ? profile.fitNotesBn : profile.fitNotesEn}
          </p>

          {/* Desktop & Tablet Responsive Table */}
          <div className="hidden sm:block overflow-x-auto rounded-md border border-white/10 bg-[#0B0C0F]">
            <table className="w-full border-collapse text-left text-xs font-mono-tabular">
              <thead>
                <tr className="border-b border-white/15 bg-[#131418] text-[#C8B69E]">
                  {profile.columns.map((col, idx) => {
                    const suffix = getColumnUnitSuffix(col, unit, lang);
                    return (
                      <th
                        key={col.key}
                        className={`py-3 px-4 font-semibold uppercase tracking-wider whitespace-nowrap ${
                          idx === 0 ? 'sticky left-0 bg-[#131418] text-[#D6C19A]' : ''
                        }`}
                      >
                        {lang === 'bn' ? col.labelBn : col.labelEn}
                        {suffix ? <span className="ml-1 text-[10px] opacity-75">({suffix})</span> : null}
                      </th>
                    );
                  })}
                  {isCurrentProductProfile && onSelectSize && (
                    <th className="py-3 px-4 text-right font-semibold uppercase tracking-wider whitespace-nowrap">
                      {lang === 'bn' ? 'স্ট্যাটাস' : 'Selection'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {rows.map((row) => {
                  const isSelected =
                    isCurrentProductProfile &&
                    Boolean(selectedSize) &&
                    row.size.trim().toLowerCase() === selectedSize?.trim().toLowerCase();
                  const isRecommended = recommendedSize === row.size;
                  const selectable = canSelectRowSize(row.size);

                  return (
                    <tr
                      key={row.size}
                      onClick={() => handleRowSelect(row.size)}
                      className={`transition-colors ${
                        selectable ? 'cursor-pointer hover:bg-[#1A1C22]' : ''
                      } ${
                        isSelected
                          ? 'bg-[#D6C19A]/15'
                          : isRecommended
                            ? 'bg-[#4CC38A]/10'
                            : ''
                      }`}
                    >
                      {profile.columns.map((col, idx) => (
                        <td
                          key={col.key}
                          className={`py-3.5 px-4 whitespace-nowrap ${
                            idx === 0
                              ? 'sticky left-0 bg-[#0B0C0F] font-semibold text-[#D6C19A]'
                              : 'text-[#F5F0E7]'
                          }`}
                        >
                          {getCellDisplayValue(col, row, unit)}
                        </td>
                      ))}
                      {isCurrentProductProfile && onSelectSize && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 text-[#D6C19A] font-semibold">
                              <Check className="h-3.5 w-3.5 text-[#4CC38A]" />
                              {lang === 'bn' ? 'নির্বাচিত' : 'Selected'}
                            </span>
                          ) : selectable ? (
                            <span className={isRecommended ? 'text-[#4CC38A] font-semibold' : 'text-[#C8B69E] hover:text-[#F5F0E7]'}>
                              {isRecommended
                                ? lang === 'bn'
                                  ? 'সেরা ফিট · বেছে নিন'
                                  : 'Best Match · Select'
                                : lang === 'bn'
                                  ? 'বেছে নিন'
                                  : 'Select'}
                            </span>
                          ) : (
                            <span className="text-[#8E867B]">
                              {lang === 'bn' ? 'তালিকাভুক্ত নয়' : 'Reference'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Breakdown */}
          <div className="sm:hidden divide-y divide-white/10 rounded-md border border-white/10 bg-[#0B0C0F]">
            {rows.map((row) => {
              const isSelected =
                isCurrentProductProfile &&
                Boolean(selectedSize) &&
                row.size.trim().toLowerCase() === selectedSize?.trim().toLowerCase();
              const isRecommended = recommendedSize === row.size;
              const selectable = canSelectRowSize(row.size);

              return (
                <div
                  key={row.size}
                  className={`p-4 space-y-3 ${
                    isSelected
                      ? 'bg-[#D6C19A]/15'
                      : isRecommended
                        ? 'bg-[#4CC38A]/10'
                        : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-tabular text-base font-semibold text-[#D6C19A]">
                        {row.size}
                      </span>
                      {isRecommended && (
                        <span className="text-[11px] font-semibold text-[#4CC38A]">
                          {lang === 'bn' ? 'প্রস্তাবিত ফিট' : 'Best Match'}
                        </span>
                      )}
                    </div>
                    {selectable && (
                      <button
                        type="button"
                        onClick={() => handleRowSelect(row.size)}
                        className={`min-h-[36px] rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#D6C19A] text-[#0A0B0D] font-semibold'
                            : 'border border-white/15 bg-[#1A1C22] text-[#F5F0E7] hover:border-[#D6C19A]'
                        }`}
                      >
                        {isSelected
                          ? lang === 'bn'
                            ? 'নির্বাচিত'
                            : 'Selected'
                          : lang === 'bn'
                            ? 'নির্বাচন করুন'
                            : 'Select Size'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    {profile.columns.slice(1).map((col) => {
                      const suffix = getColumnUnitSuffix(col, unit, lang);
                      return (
                        <div key={col.key} className="flex items-baseline justify-between gap-2 border-b border-white/10 pb-1">
                          <span className="text-[#C8B69E]">
                            {lang === 'bn' ? col.labelBn : col.labelEn}
                          </span>
                          <span className="font-mono-tabular font-medium text-[#F5F0E7]">
                            {getCellDisplayValue(col, row, unit)}
                            {suffix ? ` ${suffix}` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* How to Measure Guide */}
          <div className="border-t border-white/10 pt-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D6C19A]">
              {lang === 'bn' ? 'সঠিকভাবে মাপ নেওয়ার নিয়ম' : 'How to Measure'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {profile.howToMeasure.map((step) => (
                <div key={step.step} className="space-y-1.5">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-tabular text-xs font-semibold text-[#D6C19A]">
                      {step.step}
                    </span>
                    <span className="text-sm font-semibold text-[#F5F0E7]">
                      {lang === 'bn' ? step.titleBn : step.titleEn}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#C8B69E]">
                    {lang === 'bn' ? step.detailBn : step.detailEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Action Strip */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-white/10 bg-[#0B0C0F] px-5 py-3.5 sm:px-7 text-xs">
          <span className="text-[#C8B69E]">
            {lang === 'bn'
              ? 'সকল পরিমাপ এক্সপোর্ট বায়ার-স্পেক অনুসারে ±০.৫ ইঞ্চি টলারেন্সের মধ্যে।'
              : 'All measurements follow export buyer-spec tolerances (±0.5 in / ±1.2 cm).'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-md bg-[#D6C19A] px-5 py-2 text-xs font-semibold text-[#0A0B0D] hover:bg-[#E4D2AF] whitespace-nowrap transition-colors cursor-pointer"
          >
            {isCurrentProductProfile && selectedSize
              ? lang === 'bn'
                ? `সম্পন্ন (সাইজ ${selectedSize})`
                : `Done · Size ${selectedSize}`
              : lang === 'bn'
                ? 'বন্ধ করুন'
                : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
