import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Maximize2,
  Palette,
  Presentation,
  RotateCcw,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type { PitchDeckOutput, PitchSlide } from '../../shared/types';
import { exportPitchDeckPdf, exportPitchDeckPptx } from '../lib/exports';
import { StageEmptyState, StageHeader } from './StageHeader';

interface PitchDeckStudioViewProps {
  data?: PitchDeckOutput;
  startupName: string;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

type DeckThemeId = 'ivory' | 'marigold' | 'lotus' | 'pistachio';

interface DeckThemeStyle {
  id: DeckThemeId;
  label: string;
  swatch: string;
  canvas: string;
  accentText: string;
  bulletColor: string;
  metricBox: string;
  metricVal: string;
}

const DECK_THEMES: DeckThemeStyle[] = [
  {
    id: 'ivory',
    label: 'Jaipur Ivory',
    swatch: 'from-white via-amber-100 to-pink-100',
    canvas: 'bg-white text-stone-900 border-stone-200',
    accentText: 'text-pink-700',
    bulletColor: 'text-amber-600',
    metricBox: 'bg-[#FAF9F5] border-stone-200',
    metricVal: 'text-pink-700',
  },
  {
    id: 'marigold',
    label: 'Haldi Gold',
    swatch: 'from-yellow-50 via-amber-100 to-amber-300',
    canvas: 'bg-gradient-to-br from-[#FFFDF2] via-[#FEF9C3]/50 to-[#FEF3C7]/70 text-stone-900 border-amber-200',
    accentText: 'text-amber-800',
    bulletColor: 'text-pink-600',
    metricBox: 'bg-white/85 border-amber-200',
    metricVal: 'text-amber-800',
  },
  {
    id: 'lotus',
    label: 'Lotus Rose',
    swatch: 'from-white via-pink-50 to-pink-200',
    canvas: 'bg-gradient-to-br from-white via-[#FDF2F8] to-[#FCE7F3]/70 text-stone-900 border-pink-200',
    accentText: 'text-pink-700',
    bulletColor: 'text-green-700',
    metricBox: 'bg-white/90 border-pink-200',
    metricVal: 'text-pink-800',
  },
  {
    id: 'pistachio',
    label: 'Pistachio Sage',
    swatch: 'from-white via-green-50 to-green-200',
    canvas: 'bg-gradient-to-br from-white via-[#F0FDF4] to-[#DCFCE7]/60 text-stone-900 border-green-200',
    accentText: 'text-green-800',
    bulletColor: 'text-amber-600',
    metricBox: 'bg-white/90 border-green-200',
    metricVal: 'text-green-800',
  },
];

export function PitchDeckStudioView({
  data,
  startupName,
  isRunning,
  error,
  onRun,
}: PitchDeckStudioViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [themeId, setThemeId] = useState<DeckThemeId>('ivory');
  const [isEditing, setIsEditing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [editedSlides, setEditedSlides] = useState<Record<number, PitchSlide>>({});

  useEffect(() => {
    setSlideIndex(0);
    setEditedSlides({});
    setIsEditing(false);
  }, [data?.generatedAt]);

  const mergedDeck: PitchDeckOutput | undefined = useMemo(() => {
    if (!data) return undefined;
    return {
      ...data,
      slides: data.slides.map((s) => editedSlides[s.slideNumber] || s),
    };
  }, [data, editedSlides]);

  const slides = mergedDeck?.slides || [];
  const activeSlide = slides[slideIndex] || slides[0];
  const theme = DECK_THEMES.find((t) => t.id === themeId) || DECK_THEMES[0];

  const goToSlide = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= slides.length) return;
    setDirection(nextIdx >= slideIndex ? 1 : -1);
    setSlideIndex(nextIdx);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!slides.length || isEditing) return;
      if (e.key === 'ArrowRight') {
        setDirection(1);
        setSlideIndex((prev) => Math.min(slides.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setDirection(-1);
        setSlideIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slides.length, isEditing, isFullscreen]);

  const updateCurrentSlide = (patch: Partial<PitchSlide>) => {
    if (!activeSlide) return;
    setEditedSlides((prev) => ({
      ...prev,
      [activeSlide.slideNumber]: {
        ...activeSlide,
        ...patch,
      },
    }));
  };

  const handleExportPptx = async () => {
    if (!mergedDeck) return;
    setExportingPptx(true);
    try {
      await exportPitchDeckPptx(mergedDeck, startupName);
    } finally {
      setExportingPptx(false);
    }
  };

  const renderSlideCanvas = (fullscreenMode = false) => {
    if (!mergedDeck || !activeSlide) return null;

    return (
      <div
        className={`rounded-xl border overflow-hidden relative flex flex-col justify-between shadow-sm ${
          fullscreenMode ? 'min-h-[75vh] w-full max-w-6xl mx-auto' : 'min-h-[430px]'
        } ${theme.canvas}`}
      >
        <div className="indian-accent-strip shrink-0" />
        <div className="flex-1 flex flex-col justify-between p-6 sm:p-9">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={`${activeSlide.slideNumber}-${themeId}`}
              initial={{ opacity: 0, x: direction * 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -18 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-stone-500">
                    Slide {String(activeSlide.slideNumber).padStart(2, '0')} of {slides.length} ·{' '}
                    {startupName}
                  </span>
                  <span className={`font-semibold ${theme.accentText}`}>
                    {mergedDeck.fundingStage} · {mergedDeck.targetRaiseAmount}
                  </span>
                </div>

                {isEditing && !fullscreenMode ? (
                  <div className="mt-4 space-y-2.5">
                    <input
                      type="text"
                      value={activeSlide.title}
                      onChange={(e) => updateCurrentSlide({ title: e.target.value })}
                      aria-label="Slide title"
                      className="w-full px-3 py-2 text-xl sm:text-2xl font-bold rounded-lg border bg-white border-stone-300 text-stone-900 focus:outline-none focus:border-pink-600"
                    />
                    <input
                      type="text"
                      value={activeSlide.subtitle}
                      onChange={(e) => updateCurrentSlide({ subtitle: e.target.value })}
                      aria-label="Slide subtitle"
                      className="w-full px-3 py-1.5 text-sm rounded-lg border bg-white border-stone-300 text-stone-700 focus:outline-none focus:border-pink-600"
                    />
                    <input
                      type="text"
                      value={activeSlide.keyMessage}
                      onChange={(e) => updateCurrentSlide({ keyMessage: e.target.value })}
                      aria-label="Slide key message"
                      className="w-full px-3 py-1.5 text-sm font-semibold rounded-lg border bg-white border-stone-300 text-pink-700 focus:outline-none focus:border-pink-600"
                    />
                    <textarea
                      rows={4}
                      value={activeSlide.bullets.join('\n')}
                      onChange={(e) =>
                        updateCurrentSlide({
                          bullets: e.target.value
                            .split('\n')
                            .map((line) => line.trim())
                            .filter(Boolean),
                        })
                      }
                      aria-label="Slide bullet points (one per line)"
                      className="w-full px-3 py-2 text-sm rounded-lg border leading-relaxed bg-white border-stone-300 text-stone-800 focus:outline-none focus:border-pink-600"
                    />
                    <div className="text-[11px] text-stone-500">
                      One bullet per line · Changes automatically apply to PPTX and PDF exports.
                    </div>
                  </div>
                ) : (
                  <>
                    <h2
                      className={`mt-4 font-display font-bold tracking-tight text-stone-900 ${
                        fullscreenMode ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'
                      }`}
                    >
                      {activeSlide.title}
                    </h2>
                    <p
                      className={`mt-1.5 text-stone-600 ${
                        fullscreenMode ? 'text-lg' : 'text-sm sm:text-base'
                      }`}
                    >
                      {activeSlide.subtitle}
                    </p>

                    <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                      <div
                        className={activeSlide.metricHighlight ? 'md:col-span-8' : 'md:col-span-12'}
                      >
                        <p className={`text-sm sm:text-base font-semibold ${theme.accentText}`}>
                          {activeSlide.keyMessage}
                        </p>
                        <ul
                          className={`mt-3.5 space-y-2 leading-relaxed text-stone-700 ${
                            fullscreenMode ? 'text-base' : 'text-sm'
                          }`}
                        >
                          {activeSlide.bullets.map((bullet, bIdx) => (
                            <li key={bIdx} className="flex gap-2.5">
                              <span className={`font-bold ${theme.bulletColor}`}>•</span>
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {activeSlide.metricHighlight && (
                        <div className={`md:col-span-4 rounded-xl p-4 border ${theme.metricBox}`}>
                          <div className="text-xs text-stone-500">
                            {activeSlide.metricHighlight.label}
                          </div>
                          <div
                            className={`mt-1.5 text-2xl sm:text-3xl font-extrabold font-mono tabular-nums ${theme.metricVal}`}
                          >
                            {activeSlide.metricHighlight.value}
                          </div>
                          <div className="mt-2.5 pt-2 border-t border-stone-200 text-[11px] font-mono text-stone-500">
                            Basis: {activeSlide.metricHighlight.basis}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Slide Controls Footer */}
              <div className="mt-6 pt-3.5 border-t border-stone-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={slideIndex === 0}
                  onClick={() => goToSlide(slideIndex - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-35 whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>

                <span className="text-xs font-mono tabular-nums text-stone-500 hidden sm:inline">
                  Use ← / → keys to navigate
                </span>

                <button
                  type="button"
                  disabled={slideIndex === slides.length - 1}
                  onClick={() => goToSlide(slideIndex + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-35 whitespace-nowrap"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="pitch_deck"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
        extraActions={
          mergedDeck ? (
            <>
              <button
                type="button"
                disabled={exportingPptx}
                onClick={handleExportPptx}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-pink-800 bg-pink-50 border border-pink-200 rounded-lg hover:bg-pink-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Presentation className="w-3.5 h-3.5" />
                {exportingPptx ? 'Building PPTX...' : 'Export PPTX'}
              </button>
              <button
                type="button"
                onClick={() => exportPitchDeckPdf(mergedDeck, startupName)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-amber-700" />
                Export PDF
              </button>
            </>
          ) : null
        }
      />

      {!mergedDeck || !activeSlide ? (
        <StageEmptyState agentKey="pitch_deck" isRunning={isRunning} onRun={() => onRun()} />
      ) : (
        <div className="space-y-4">
          {/* Studio Theme & Editing Toolbar */}
          <div className="bg-white border border-stone-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 mr-1">
                <Palette className="w-3.5 h-3.5 text-pink-700" />
                Theme:
              </span>
              {DECK_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                    themeId === t.id
                      ? 'bg-pink-700 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200/70'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full bg-gradient-to-br ${t.swatch} border border-black/15`}
                  />
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {Object.keys(editedSlides).length > 0 && (
                <button
                  type="button"
                  onClick={() => setEditedSlides({})}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-stone-600 bg-stone-100 rounded-md hover:bg-stone-200 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Edits
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsEditing((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  isEditing
                    ? 'bg-green-700 text-white'
                    : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                }`}
              >
                {isEditing ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Done Editing
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Slide
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setIsFullscreen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-stone-900 rounded-md hover:bg-stone-800 whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Present
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Slide Navigation Rail */}
            <div className="lg:col-span-3 premium-card rounded-xl p-2.5 space-y-0.5 max-h-[580px] overflow-y-auto no-scrollbar">
              <div className="px-2.5 py-2 text-xs font-mono text-stone-500 border-b border-stone-100 mb-1">
                {slides.length} Slides · {mergedDeck.fundingStage}
              </div>
              {slides.map((slide, idx) => {
                const isActive = idx === slideIndex;
                const isModified = Boolean(editedSlides[slide.slideNumber]);
                return (
                  <button
                    key={slide.slideNumber}
                    type="button"
                    onClick={() => goToSlide(idx)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition-all flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-pink-50 text-pink-900 border border-pink-200 font-bold'
                        : 'text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isActive ? 'text-pink-700' : 'text-stone-400'
                        }`}
                      >
                        {String(slide.slideNumber).padStart(2, '0')}
                      </span>
                      <span className="text-xs font-semibold truncate">{slide.title}</span>
                    </span>
                    {isModified && (
                      <span className="text-[10px] font-mono text-amber-700">edited</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Main Presentation Canvas + Speaker Notes */}
            <div className="lg:col-span-9 space-y-4">
              {renderSlideCanvas(false)}

              {/* Editable Speaker Notes */}
              <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-mono text-green-700 font-semibold">
                  Presenter Coaching &amp; Speaker Notes
                </div>
                {isEditing ? (
                  <textarea
                    rows={3}
                    value={activeSlide.speakerNotes}
                    onChange={(e) => updateCurrentSlide({ speakerNotes: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:border-pink-600"
                  />
                ) : (
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {activeSlide.speakerNotes}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Animated Presentation Modal */}
      <AnimatePresence>
        {isFullscreen && mergedDeck && activeSlide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-stone-950/92 backdrop-blur-md p-4 sm:p-8 flex flex-col justify-center"
          >
            <div className="max-w-6xl w-full mx-auto flex items-center justify-between mb-4 text-white">
              <span className="text-xs font-mono text-amber-300">
                Presentation Mode · {startupName} · Slide {slideIndex + 1}/{slides.length}
              </span>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 border border-white/15 rounded-lg hover:bg-white/20"
              >
                <X className="w-4 h-4" />
                Exit Presentation
              </button>
            </div>
            {renderSlideCanvas(true)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
