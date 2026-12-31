import { useEffect } from 'react';
import { MIGWORAD_LOGO_URL } from '../data/defaultCatalog';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(onComplete, 3150);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <main className="min-h-screen bg-black flex flex-col items-center justify-center p-8 select-none overflow-hidden">
      <div className="flex flex-col items-center">
        {/* Animated Logo with subtle halo */}
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute h-44 w-44 sm:h-52 sm:w-52 rounded-full bg-teal-500/20 blur-3xl animate-logo-halo"
          />
          <img
            src={MIGWORAD_LOGO_URL}
            alt="MigwoRad"
            className="relative w-36 sm:w-44 h-auto object-contain animate-logo-enter"
          />
        </div>

        {/* Animated Wordmark Entrance */}
        <h1 className="mt-6 text-3xl sm:text-4xl font-extrabold text-white tracking-tight animate-wordmark-enter">
          MigwoRad
        </h1>

        {/* Clean Spinner */}
        <div
          role="status"
          aria-label="Loading"
          className="mt-9 h-7 w-7 rounded-full border-2 border-zinc-800 border-t-teal-400 animate-spin"
        />
      </div>
    </main>
  );
}
