import { useMemo, useState } from 'react';
import {
  Bluetooth,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Headphones,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  Speaker,
  Square,
  Trash2,
  Usb,
  Volume2,
  X,
} from 'lucide-react';
import { MIGWORAD_LOGO_URL } from '../data/defaultCatalog';
import {
  buildVoiceKey,
  type DownloadedPackMeta,
  type DownloadedVoiceRecord,
} from '../services/vaultStore';
import type {
  HardwareReport,
  InstructionItem,
  LanguagePack,
  PlaybackState,
  ScreenId,
  VoiceGender,
} from '../types/migworad';
import {
  formatShortCode,
  getExamIcon,
  getExamIconTint,
} from '../utils/examCode';

interface HomeScreenProps {
  languages: LanguagePack[];
  selectedLanguageId: string;
  onSelectLanguage: (id: string) => void;
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  voice: VoiceGender;
  onChangeVoice: (voice: VoiceGender) => void;
  downloadedPacks: Record<string, DownloadedPackMeta>;
  downloadedVoices: Record<string, DownloadedVoiceRecord>;
  downloadingLangId: string | null;
  downloadProgress: number;
  downloadingVoiceKey: string | null;
  onDownloadLanguage: (lang: LanguagePack) => void;
  onRemoveDownload: (langId: string) => void;
  onDownloadCardVoice: (params: {
    language: LanguagePack;
    examId: string;
    examName: string;
    code: string;
    instruction: InstructionItem;
  }) => void;
  hardwareReport: HardwareReport | null;
  playback: PlaybackState;
  onPlayInstruction: (instruction: InstructionItem) => void;
  onRepeat: () => void;
  onStop: () => void;
  onNavigate: (screen: ScreenId) => void;
}

export function HomeScreen({
  languages,
  selectedLanguageId,
  onSelectLanguage,
  selectedExamId,
  onSelectExam,
  voice,
  onChangeVoice,
  downloadedPacks,
  downloadedVoices,
  downloadingLangId,
  downloadProgress,
  downloadingVoiceKey,
  onDownloadLanguage,
  onRemoveDownload,
  onDownloadCardVoice,
  hardwareReport,
  playback,
  onPlayInstruction,
  onRepeat,
  onStop,
  onNavigate,
}: HomeScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  const filteredLanguages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter((l) => l.name.toLowerCase().includes(q));
  }, [languages, searchQuery]);

  const activeLanguage =
    languages.find((l) => l.id === selectedLanguageId) ?? languages[0];
  const exams = activeLanguage?.exams ?? [];
  const activeExam = exams.find((e) => e.id === selectedExamId) ?? exams[0];
  const instructions = activeExam?.instructions ?? [];

  const isDownloaded = Boolean(
    activeLanguage && downloadedPacks[activeLanguage.id]
  );
  const isDownloading = Boolean(
    activeLanguage && downloadingLangId === activeLanguage.id
  );
  const savedVoiceCount = Object.keys(downloadedVoices).length;

  const route = hardwareReport?.activeRoute ?? 'speaker';
  const RouteIcon =
    route === 'bluetooth'
      ? Bluetooth
      : route === 'wired'
        ? Headphones
        : route === 'usb'
          ? Usb
          : Speaker;

  const isPlaying = playback.phase === 'playing' || playback.phase === 'chime';

  const ExamIcon = activeExam
    ? getExamIcon(activeExam.id, activeExam.name)
    : ShieldIconFallback;
  const iconTint = activeExam
    ? getExamIconTint(activeExam.id, activeExam.name)
    : 'text-teal-300 bg-teal-500/12 border-teal-400/25';

  return (
    <div className="min-h-screen bg-[#0B0F14] text-slate-100 flex flex-col">
      {/* BAR 1: Top Header — Aux/Bluetooth Status + NSL + Downloads + Admin */}
      <header className="sticky top-0 z-30 bg-[#0B0F14]/95 backdrop-blur-md border-b border-[#1E2733] pt-safe">
        <div className="mx-auto max-w-6xl h-14 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img
              src={MIGWORAD_LOGO_URL}
              alt="MigwoRad"
              className="h-7 w-auto object-contain shrink-0 rounded-sm bg-black"
            />
            <button
              type="button"
              onClick={() => onNavigate('audio-check')}
              className={`min-h-[38px] px-2.5 sm:px-3 rounded-lg border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                route === 'bluetooth'
                  ? 'bg-sky-950/50 border-sky-700/70 text-sky-200 hover:bg-sky-900/50'
                  : route === 'wired' || route === 'usb'
                    ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-200 hover:bg-emerald-900/50'
                    : 'bg-[#131922] border-[#232E3D] text-slate-200 hover:bg-[#1A222E]'
              }`}
            >
              <RouteIcon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline truncate">
                {hardwareReport?.activeLabel ?? 'Speaker Ready'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('downloads')}
              className="min-h-[38px] px-2.5 sm:px-3 rounded-lg bg-[#131922] border border-[#232E3D] text-xs sm:text-sm font-semibold text-slate-100 hover:bg-[#1A222E] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              aria-label="Downloads"
            >
              <Download className="h-4 w-4 text-teal-400 shrink-0" />
              <span className="hidden sm:inline">Downloads</span>
              {savedVoiceCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-emerald-300">
                  {savedVoiceCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('nsl')}
              className="min-h-[38px] px-2.5 sm:px-3.5 rounded-lg bg-[#131922] border border-[#232E3D] text-xs sm:text-sm font-semibold text-slate-100 hover:bg-[#1A222E] whitespace-nowrap transition-colors"
            >
              Sign Language
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              aria-label="Admin"
              title="Admin"
              className="min-h-[38px] min-w-[38px] rounded-lg bg-[#131922] border border-[#232E3D] text-slate-400 hover:text-slate-100 hover:bg-[#1A222E] flex items-center justify-center transition-colors"
            >
              <Lock className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* BAR 2: Demarcated Language Selector + Search + Male/Female + Download */}
      <section
        aria-label="Language and voice"
        className="bg-[#0F141B] border-b border-[#1E2733]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5 justify-between">
            <div className="relative flex-1 min-w-[180px] max-w-sm">
              <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search language"
                aria-label="Search language"
                className="w-full min-h-[42px] rounded-lg border border-[#232E3D] bg-[#0B0F14] pl-9 pr-8 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Male / Female Voice Switch */}
              <div
                role="group"
                aria-label="Voice"
                className="flex items-center rounded-lg border border-[#232E3D] bg-[#0B0F14] p-0.5"
              >
                {(['female', 'male'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onChangeVoice(g)}
                    className={`min-h-[36px] px-3 rounded-md text-xs sm:text-sm font-semibold capitalize transition-colors whitespace-nowrap ${
                      voice === g
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>

              {/* Whole-Language Download Button */}
              {activeLanguage && (
                <div className="flex items-center gap-1">
                  {isDownloading ? (
                    <button
                      type="button"
                      disabled
                      className="min-h-[40px] px-3 rounded-lg border border-teal-700/70 bg-teal-950/40 text-xs font-semibold text-teal-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {downloadProgress}%
                    </button>
                  ) : isDownloaded ? (
                    <div className="flex items-center gap-1">
                      <span className="min-h-[40px] px-3 rounded-lg border border-emerald-800/70 bg-emerald-950/40 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Check className="h-3.5 w-3.5" />
                        Saved
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveDownload(activeLanguage.id)}
                        aria-label="Remove downloaded language"
                        title="Remove saved copy"
                        className="min-h-[40px] min-w-[36px] rounded-lg border border-[#232E3D] bg-[#0B0F14] text-slate-400 hover:text-red-300 flex items-center justify-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDownloadLanguage(activeLanguage)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-xs font-semibold text-slate-200 hover:bg-[#1A222E] inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5 text-teal-400" />
                      Download All
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Language Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {filteredLanguages.length === 0 ? (
              <span className="text-sm text-slate-500 py-1.5">
                No language found
              </span>
            ) : (
              filteredLanguages.map((lang) => {
                const active = lang.id === activeLanguage?.id;
                const langSaved = Boolean(downloadedPacks[lang.id]);
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setActiveCardId(null);
                      onSelectLanguage(lang.id);
                    }}
                    className={`min-h-[42px] px-4 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-teal-600 border-teal-500 text-white'
                        : 'bg-[#131922] border-[#232E3D] text-slate-300 hover:bg-[#1A222E] hover:text-slate-100'
                    }`}
                  >
                    <span>{lang.name}</span>
                    {langSaved && (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          active ? 'text-white' : 'text-emerald-400'
                        }`}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* BAR 3: Examination Selector */}
      <section
        aria-label="Examination"
        className="bg-[#0B0F14] border-b border-[#1E2733]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
          {exams.length === 0 ? (
            <span className="text-sm text-slate-500 py-2">No examinations</span>
          ) : (
            exams.map((exam) => {
              const active = exam.id === activeExam?.id;
              const TabIcon = getExamIcon(exam.id, exam.name);
              return (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => {
                    setActiveCardId(null);
                    onSelectExam(exam.id);
                  }}
                  className={`min-h-[44px] px-4 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-[#1C2634] text-teal-300 border border-[#334155]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#131922] border border-transparent'
                  }`}
                >
                  <TabIcon className="h-4 w-4 shrink-0" />
                  <span>{exam.name}</span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* MAIN ACTION GRID: Beautified Cards with Short Code + Small Icon + Per-Card Download */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 pb-28">
        {instructions.length === 0 || !activeLanguage || !activeExam ? (
          <div className="migwo-card rounded-2xl p-10 text-center text-slate-400 text-base">
            No instructions yet
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {instructions.map((item, idx) => {
              const code = formatShortCode(activeExam.id, activeExam.name, idx);
              const voiceKey = buildVoiceKey(
                activeLanguage.id,
                activeExam.id,
                item.id,
                voice
              );
              const isCardDownloaded = Boolean(downloadedVoices[voiceKey]);
              const isCardDownloading = downloadingVoiceKey === voiceKey;
              const isSelected = activeCardId === item.id;
              const isItemPlaying =
                playback.instructionId === item.id &&
                playback.languageId === activeLanguage.id &&
                isPlaying;

              const cardStateClass = isItemPlaying
                ? 'migwo-card-playing'
                : isSelected
                  ? 'migwo-card-selected'
                  : 'migwo-card';

              return (
                <div
                  key={item.id}
                  className={`${cardStateClass} rounded-2xl overflow-hidden flex flex-col`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCardId(item.id);
                      onPlayInstruction(item);
                    }}
                    className="flex-1 w-full min-h-[126px] sm:min-h-[140px] p-4 sm:p-5 flex flex-col justify-between text-left active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-2xl"
                  >
                    {/* Top row: Exam Icon + Short Code + Downloaded Indicator */}
                    <div className="w-full flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center shrink-0 ${iconTint}`}
                        >
                          <ExamIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-300 tracking-wide">
                          {code}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isItemPlaying && (
                          <Volume2 className="h-4 w-4 text-teal-300" />
                        )}
                        {isCardDownloaded && (
                          <span
                            title="Downloaded"
                            aria-label="Downloaded"
                            className="inline-flex items-center justify-center text-emerald-400"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Main Instruction Header Only */}
                    <div className="mt-4 pr-1">
                      <span className="text-base sm:text-lg font-bold text-slate-50 leading-snug block">
                        {item.title}
                      </span>
                    </div>
                  </button>

                  {/* Contextual Per-Card Download Row when card is tapped */}
                  {(isSelected || isCardDownloading) && !isCardDownloaded && (
                    <div className="px-4 pb-3.5 pt-1 flex items-center justify-end">
                      <button
                        type="button"
                        disabled={isCardDownloading}
                        onClick={() =>
                          onDownloadCardVoice({
                            language: activeLanguage,
                            examId: activeExam.id,
                            examName: activeExam.name,
                            code,
                            instruction: item,
                          })
                        }
                        className="min-h-[34px] px-3 rounded-lg border border-teal-400/40 bg-teal-500/15 text-xs font-semibold text-teal-200 inline-flex items-center gap-1.5 hover:bg-teal-500/25 disabled:opacity-75 transition-colors"
                      >
                        {isCardDownloading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <Download className="h-3.5 w-3.5" />
                            <span>Download {voice}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {isSelected && isCardDownloaded && (
                    <div className="px-4 pb-3 pt-0.5 flex items-center justify-end">
                      <span className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" />
                        Saved on device
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Bottom Minimal Controls */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-[#0B0F14]/95 backdrop-blur-md border-t border-[#1E2733] pb-safe">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-2.5 grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            disabled={!playback.lastInstruction}
            onClick={onRepeat}
            className="min-h-[52px] rounded-xl border border-[#2A3749] bg-[#131922] text-sm font-semibold text-slate-100 flex items-center justify-center gap-2 hover:bg-[#1A222E] active:scale-[0.98] disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4 text-teal-400" />
            <span>Repeat</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('visual-cue')}
            className="min-h-[52px] rounded-xl border border-[#2A3749] bg-[#131922] text-sm font-semibold text-slate-100 flex items-center justify-center gap-2 hover:bg-[#1A222E] active:scale-[0.98]"
          >
            <Eye className="h-4 w-4 text-slate-300" />
            <span>Visual</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            className="min-h-[52px] rounded-xl bg-red-600 text-sm font-bold text-white flex items-center justify-center gap-2 hover:bg-red-500 active:scale-[0.98]"
          >
            <Square className="h-4 w-4 fill-current" />
            <span>Stop</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ShieldIconFallback(props: { className?: string }) {
  return <CheckCircle2 className={props.className} />;
}
