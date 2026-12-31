import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hand,
  Lock,
  Unlock,
} from 'lucide-react';
import { wakeLockController } from '../services/hardwareService';
import { visualMirrorChannel } from '../services/mirrorChannel';
import type { ScreenId, VisualCueType } from '../types/migworad';

interface VisualCueScreenProps {
  highContrast: boolean;
  patientMirrorOnly?: boolean;
  onExit: (target: ScreenId) => void;
}

type CueContext = 'chest' | 'abdomen' | 'general';

function buildCues(context: CueContext) {
  return [
    {
      id: 'in' as VisualCueType,
      label: 'BREATHE IN',
      bg: 'bg-emerald-600',
      text: 'text-white',
      Icon: ArrowDownToLine,
    },
    {
      id: 'out_wait' as VisualCueType,
      label: context === 'general' ? 'WAIT' : 'BREATHE OUT',
      bg: 'bg-amber-500',
      text: 'text-slate-950',
      Icon: context === 'general' ? Clock : ArrowUpFromLine,
    },
    {
      id: 'hold' as VisualCueType,
      label: 'HOLD STILL',
      bg: 'bg-red-600',
      text: 'text-white',
      Icon: Hand,
    },
    {
      id: 'relax' as VisualCueType,
      label: 'RELAX',
      bg: 'bg-blue-600',
      text: 'text-white',
      Icon: CheckCircle2,
    },
  ];
}

export function VisualCueScreen({
  highContrast,
  patientMirrorOnly = false,
  onExit,
}: VisualCueScreenProps) {
  const [context, setContext] = useState<CueContext>('chest');
  const [activeCue, setActiveCue] = useState<VisualCueType | null>(null);
  const [locked, setLocked] = useState(patientMirrorOnly);
  const [mirror, setMirror] = useState(patientMirrorOnly);

  const cues = buildCues(context);
  const current = cues.find((c) => c.id === activeCue) ?? null;

  useEffect(() => {
    void wakeLockController.acquire();
    return () => {
      void wakeLockController.release();
    };
  }, []);

  useEffect(() => {
    if (!mirror && !patientMirrorOnly) return;
    return visualMirrorChannel.subscribe((msg) => {
      if (msg.type === 'CUE_CLEAR') {
        setActiveCue(null);
      } else if (msg.type === 'CUE_UPDATE') {
        setActiveCue(msg.cue);
      }
    });
  }, [mirror, patientMirrorOnly]);

  const handleSelect = (cue: VisualCueType | null) => {
    setActiveCue(cue);
    if (mirror && !patientMirrorOnly) {
      const ctxMap = context === 'chest' ? 'cxr' : context === 'abdomen' ? 'abd' : 'uni';
      visualMirrorChannel.broadcastCue(cue, ctxMap, highContrast);
    }
  };

  if (locked) {
    const ActiveIcon = current?.Icon;
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 ${
          current ? `${current.bg} ${current.text}` : 'bg-black text-slate-200'
        }`}
      >
        {!patientMirrorOnly && (
          <button
            type="button"
            onClick={() => setLocked(false)}
            className="absolute top-4 right-4 min-h-[44px] px-3 rounded-lg bg-black/35 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Unlock className="h-4 w-4" />
            Controls
          </button>
        )}

        {current && ActiveIcon ? (
          <div className="text-center">
            <ActiveIcon className="mx-auto h-32 w-32 sm:h-44 sm:w-44 stroke-[2.3]" />
            <h1 className="mt-6 text-5xl sm:text-7xl lg:text-8xl font-extrabold tracking-tight">
              {current.label}
            </h1>
          </div>
        ) : (
          <p className="text-2xl sm:text-4xl font-bold">Ready</p>
        )}
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100 px-4 sm:px-6 py-4 flex flex-col">
      <div className="mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1E2733]">
        <button
          type="button"
          onClick={() => onExit('home')}
          className="min-h-[42px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-[#131922] border border-[#1E2733] p-0.5">
            {(['chest', 'abdomen', 'general'] as const).map((ctx) => (
              <button
                key={ctx}
                type="button"
                onClick={() => setContext(ctx)}
                className={`min-h-[38px] px-3 rounded-md text-xs font-semibold capitalize ${
                  context === ctx
                    ? 'bg-[#1E2938] text-teal-300'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {ctx}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMirror((v) => !v)}
            className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold ${
              mirror
                ? 'border-teal-500 bg-teal-950/40 text-teal-200'
                : 'border-[#232E3D] bg-[#131922] text-slate-300'
            }`}
          >
            {mirror ? 'Mirror On' : 'Mirror'}
          </button>

          {mirror && (
            <a
              href="?view=patient"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3 rounded-lg border border-teal-500/60 bg-[#131922] text-xs font-semibold text-teal-300 inline-flex items-center gap-1"
            >
              Patient Screen
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <button
            type="button"
            onClick={() => setLocked(true)}
            className="min-h-[40px] px-3.5 rounded-lg bg-teal-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:bg-teal-500"
          >
            <Lock className="h-4 w-4" />
            Full Screen
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl flex-1 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {cues.map((cue) => {
          const active = activeCue === cue.id;
          const CueIcon = cue.Icon;
          return (
            <button
              key={cue.id}
              type="button"
              onClick={() => handleSelect(active ? null : cue.id)}
              className={`min-h-[180px] sm:min-h-[220px] rounded-2xl border-2 p-6 flex flex-col items-center justify-center gap-4 transition-transform active:scale-[0.98] ${
                cue.bg
              } ${cue.text} ${
                active ? 'border-white ring-4 ring-white/40' : 'border-transparent'
              }`}
            >
              <CueIcon className="h-16 w-16 sm:h-20 sm:w-20 stroke-[2.2]" />
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                {cue.label}
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}
