import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Play,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { DownloadedVoiceRecord } from '../services/vaultStore';
import type { PlaybackState, ScreenId } from '../types/migworad';
import {
  getExamIcon,
  getExamIconTint,
  getInstructionIcon,
} from '../utils/examCode';

interface DownloadsScreenProps {
  voices: DownloadedVoiceRecord[];
  playback: PlaybackState;
  onPlayVoice: (record: DownloadedVoiceRecord) => void;
  onRemoveVoice: (voiceKey: string) => void;
  onRemoveLanguage: (languageId: string) => void;
  onNavigate: (screen: ScreenId) => void;
}

export function DownloadsScreen({
  voices,
  playback,
  onPlayVoice,
  onRemoveVoice,
  onRemoveLanguage,
  onNavigate,
}: DownloadsScreenProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return voices;
    return voices.filter(
      (v) =>
        v.languageName.toLowerCase().includes(q) ||
        v.examName.toLowerCase().includes(q) ||
        v.title.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        v.voice.toLowerCase().includes(q)
    );
  }, [voices, query]);

  // Group by language -> exam
  const grouped = useMemo(() => {
    const langMap = new Map<
      string,
      {
        languageId: string;
        languageName: string;
        exams: Map<
          string,
          { examId: string; examName: string; items: DownloadedVoiceRecord[] }
        >;
      }
    >();

    filtered.forEach((v) => {
      if (!langMap.has(v.languageId)) {
        langMap.set(v.languageId, {
          languageId: v.languageId,
          languageName: v.languageName,
          exams: new Map(),
        });
      }
      const lGroup = langMap.get(v.languageId)!;
      if (!lGroup.exams.has(v.examId)) {
        lGroup.exams.set(v.examId, {
          examId: v.examId,
          examName: v.examName,
          items: [],
        });
      }
      lGroup.exams.get(v.examId)!.items.push(v);
    });

    return Array.from(langMap.values()).map((l) => ({
      languageId: l.languageId,
      languageName: l.languageName,
      exams: Array.from(l.exams.values()).map((e) => ({
        ...e,
        items: e.items.sort((a, b) => a.code.localeCompare(b.code)),
      })),
    }));
  }, [filtered]);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100 pb-12">
      <header className="sticky top-0 z-30 bg-[#0B0F14]/95 backdrop-blur-md border-b border-[#1E2733] pt-safe">
        <div className="mx-auto max-w-5xl h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="min-h-[40px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <h1 className="text-lg font-bold text-slate-100">Downloads</h1>
          </div>

          <span className="font-mono text-xs tabular-nums text-emerald-300 inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {voices.length} saved
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-5 space-y-5">
        {voices.length > 0 && (
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved voices"
              className="w-full min-h-[44px] rounded-xl border border-[#232E3D] bg-[#131922] pl-9 pr-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {grouped.length === 0 ? (
          <div className="migwo-card rounded-2xl p-12 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-slate-600 mb-3" />
            <p className="text-base font-semibold text-slate-200">
              {voices.length === 0 ? 'No saved voices yet' : 'No matching voices'}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="mt-5 min-h-[44px] px-5 rounded-xl bg-teal-600 text-sm font-semibold text-white hover:bg-teal-500"
            >
              Browse Languages
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {grouped.map((langGroup) => (
              <section
                key={langGroup.languageId}
                className="migwo-card rounded-2xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-white">
                    {langGroup.languageName}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onRemoveLanguage(langGroup.languageId)}
                    className="min-h-[36px] px-3 rounded-lg border border-white/10 bg-black/25 text-xs font-semibold text-red-300 inline-flex items-center gap-1.5 hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Language
                  </button>
                </div>

                <div className="divide-y divide-white/8">
                  {langGroup.exams.map((examGroup) => {
                    const ExamIcon = getExamIcon(examGroup.examId, examGroup.examName);
                    const iconTint = getExamIconTint(examGroup.examId, examGroup.examName);
                    return (
                      <div key={examGroup.examId} className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center ${iconTint}`}
                          >
                            <ExamIcon className="h-3.5 w-3.5" />
                          </span>
                          <h3 className="text-sm font-bold text-slate-200">
                            {examGroup.examName}
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {examGroup.items.map((item) => {
                            const ItemIcon = getInstructionIcon(
                              item.instructionId,
                              item.title,
                              item.examId,
                              item.examName
                            );
                            const isPlaying =
                              playback.instructionId === item.instructionId &&
                              playback.languageId === item.languageId &&
                              playback.voice === item.voice &&
                              (playback.phase === 'playing' ||
                                playback.phase === 'chime');

                            return (
                              <div
                                key={item.key}
                                className={`rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2.5 transition-colors ${
                                  isPlaying
                                    ? 'border-teal-400/70 bg-teal-950/45'
                                    : 'border-white/10 bg-[#0B0F14]/70 hover:border-teal-500/35'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 ${iconTint}`}
                                  >
                                    <ItemIcon className="h-4 w-4" />
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                                      <span className="font-mono font-semibold text-teal-300 tabular-nums">
                                        {item.code}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="capitalize">{item.voice}</span>
                                    </div>
                                    <div className="text-sm font-semibold text-slate-100 truncate mt-0.5">
                                      {item.title}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onPlayVoice(item)}
                                    aria-label={`Play ${item.title}`}
                                    className="min-h-[36px] min-w-[36px] rounded-lg bg-teal-600 text-white flex items-center justify-center hover:bg-teal-500"
                                  >
                                    {isPlaying ? (
                                      <Volume2 className="h-4 w-4" />
                                    ) : (
                                      <Play className="h-3.5 w-3.5 fill-current" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveVoice(item.key)}
                                    aria-label={`Remove ${item.title}`}
                                    className="min-h-[36px] min-w-[36px] rounded-lg border border-white/10 bg-[#131922] text-slate-400 hover:text-red-300 hover:bg-red-950/40 flex items-center justify-center"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
