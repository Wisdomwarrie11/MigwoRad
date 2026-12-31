import {
  ArrowLeft,
  Bluetooth,
  CheckCircle2,
  Headphones,
  RefreshCw,
  Speaker,
  Usb,
  Volume2,
} from 'lucide-react';
import type { HardwareReport, PlaybackState, ScreenId } from '../types/migworad';

interface AudioCheckScreenProps {
  report: HardwareReport | null;
  isScanning: boolean;
  onRefresh: () => void;
  playback: PlaybackState;
  onTestAudio: () => void;
  onNavigate: (screen: ScreenId) => void;
}

export function AudioCheckScreen({
  report,
  isScanning,
  onRefresh,
  playback,
  onTestAudio,
  onNavigate,
}: AudioCheckScreenProps) {
  const route = report?.activeRoute ?? 'speaker';
  const RouteIcon =
    route === 'bluetooth'
      ? Bluetooth
      : route === 'wired'
        ? Headphones
        : route === 'usb'
          ? Usb
          : Speaker;

  return (
    <main className="min-h-screen bg-[#0B0F14] text-slate-100 px-4 sm:px-6 py-4">
      <div className="mx-auto max-w-xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#1E2733]">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="min-h-[42px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isScanning}
            className="min-h-[42px] px-3 rounded-lg border border-[#232E3D] bg-[#131922] text-sm font-medium text-slate-200 inline-flex items-center gap-1.5 hover:bg-[#1A222E] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isScanning ? 'animate-spin' : ''}`} />
            Check
          </button>
        </div>

        <div className="mt-8 rounded-2xl border border-[#232E3D] bg-[#131922] p-8 text-center">
          <div className="mx-auto h-16 w-16 rounded-2xl border border-[#232E3D] bg-[#0B0F14] flex items-center justify-center">
            <RouteIcon
              className={`h-8 w-8 ${
                route === 'bluetooth'
                  ? 'text-sky-400'
                  : route === 'wired' || route === 'usb'
                    ? 'text-emerald-400'
                    : 'text-teal-400'
              }`}
            />
          </div>

          <h1 className="mt-5 text-2xl font-bold text-slate-100">
            {report?.activeLabel ?? 'Speaker Ready'}
          </h1>

          {report?.bluetoothWarning && (
            <p className="mt-3 text-sm text-amber-300">
              Bluetooth can delay sound slightly.
            </p>
          )}

          <div className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={onTestAudio}
              className="w-full min-h-[52px] rounded-xl bg-teal-600 text-base font-semibold text-white inline-flex items-center justify-center gap-2 hover:bg-teal-500"
            >
              <Volume2 className="h-5 w-5" />
              {playback.phase === 'playing' ? 'Playing...' : 'Test Sound'}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="w-full min-h-[52px] rounded-xl border border-[#232E3D] bg-[#0B0F14] text-base font-semibold text-slate-100 inline-flex items-center justify-center gap-2 hover:bg-[#1A222E]"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              Done
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
