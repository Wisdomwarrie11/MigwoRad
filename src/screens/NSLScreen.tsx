import { useRef, useState } from 'react';
import { ArrowLeft, Eye, Pause, Play, RotateCcw } from 'lucide-react';
import type { NSLItem, ScreenId } from '../types/migworad';

interface NSLScreenProps {
  items: NSLItem[];
  onNavigate: (screen: ScreenId) => void;
  onOpenVisualCue: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25];

export function NSLScreen({
  items,
  onNavigate,
  onOpenVisualCue,
}: NSLScreenProps) {
  const [selectedId, setSelectedId] = useState(items[0]?.id ?? '');
  const [speed, setSpeed] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const selected = items.find((i) => i.id === selectedId) ?? items[0];
  const videoSrc = selected?.videoMediaId
    ? `/api/media/${selected.videoMediaId}`
    : null;

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const replay = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  };

  const applySpeed = (next: number) => {
    setSpeed(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100 px-4 sm:px-6 py-4 pb-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1E2733]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="min-h-[42px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <h1 className="text-xl font-bold text-slate-100">
              Sign Language
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenVisualCue}
            className="min-h-[44px] px-4 rounded-xl bg-teal-600 text-sm font-semibold text-white inline-flex items-center gap-2 hover:bg-teal-500 whitespace-nowrap"
          >
            <Eye className="h-4 w-4" />
            Visual Cues
          </button>
        </div>

        {!selected ? (
          <div className="mt-8 rounded-2xl border border-[#1E2733] bg-[#131922] p-10 text-center text-slate-400">
            No items
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Gallery Selector Cards with Signing Photos */}
            <section className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              {items.map((item) => {
                const active = item.id === selected.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setIsPlaying(false);
                    }}
                    className={`overflow-hidden rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                      active
                        ? 'border-teal-400 bg-teal-950/30'
                        : 'border-[#232E3D] bg-[#131922] hover:bg-[#18212D]'
                    }`}
                  >
                    <div className="aspect-video bg-zinc-900 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="px-3.5 py-3 text-base font-bold text-slate-100">
                      {item.title}
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Primary Signing Display */}
            <section className="lg:col-span-8 rounded-2xl border border-[#232E3D] bg-[#131922] overflow-hidden">
              <div className="aspect-video bg-black relative">
                {videoSrc ? (
                  <video
                    ref={videoRef}
                    src={videoSrc}
                    poster={selected.imageUrl}
                    playsInline
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <img
                    src={selected.imageUrl}
                    alt={selected.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center"
                  />
                )}
              </div>

              <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-100">
                  {selected.title}
                </h2>

                {videoSrc && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="min-h-[42px] px-4 rounded-lg bg-teal-600 text-sm font-semibold text-white inline-flex items-center gap-1.5 hover:bg-teal-500"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-4 w-4" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" />
                          Play
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={replay}
                      className="min-h-[42px] px-3 rounded-lg border border-[#232E3D] bg-[#0B0F14] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <div className="flex items-center gap-1">
                      {SPEEDS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => applySpeed(spd)}
                          className={`min-h-[38px] min-w-[44px] rounded-lg border text-xs font-semibold ${
                            speed === spd
                              ? 'border-teal-500 bg-teal-950/50 text-teal-200'
                              : 'border-[#232E3D] bg-[#0B0F14] text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          {spd}×
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
