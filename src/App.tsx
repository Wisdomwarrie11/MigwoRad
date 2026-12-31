import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_CATALOG } from './data/defaultCatalog';
import { AdminScreen } from './screens/AdminScreen';
import { AudioCheckScreen } from './screens/AudioCheckScreen';
import { DownloadsScreen } from './screens/DownloadsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { NSLScreen } from './screens/NSLScreen';
import { SplashScreen } from './screens/SplashScreen';
import { VisualCueScreen } from './screens/VisualCueScreen';
import { audioEngine } from './services/audioEngine';
import {
  inspectAudioHardware,
  wakeLockController,
} from './services/hardwareService';
import {
  type DownloadedPackMeta,
  type DownloadedVoiceRecord,
  downloadLanguagePack,
  downloadSingleVoice,
  listDownloadedPacks,
  listDownloadedVoices,
  loadCachedCatalog,
  removeDownloadedPack,
  removeDownloadedVoice,
  saveCachedCatalog,
} from './services/vaultStore';
import type {
  HardwareReport,
  InstructionItem,
  LanguagePack,
  MigwoRadCatalog,
  PlaybackState,
  ScreenId,
  VoiceGender,
} from './types/migworad';

const VOICE_KEY = 'migworad_voice_v3';
const LANG_KEY = 'migworad_lang_v3';

export default function App() {
  const isPatientMirrorWindow =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('view') === 'patient';

  const [screen, setScreen] = useState<ScreenId>(
    isPatientMirrorWindow ? 'visual-cue' : 'splash'
  );
  const [catalog, setCatalog] = useState<MigwoRadCatalog>(
    () => loadCachedCatalog() ?? DEFAULT_CATALOG
  );
  const [selectedLanguageId, setSelectedLanguageId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(LANG_KEY) || 'en';
    } catch {
      return 'en';
    }
  });
  const [selectedExamId, setSelectedExamId] = useState<string>('uni');
  const [voice, setVoice] = useState<VoiceGender>(() => {
    try {
      return window.localStorage.getItem(VOICE_KEY) === 'male' ? 'male' : 'female';
    } catch {
      return 'female';
    }
  });

  // In-memory only admin session token
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [downloadedPacks, setDownloadedPacks] = useState<
    Record<string, DownloadedPackMeta>
  >({});
  const [downloadedVoices, setDownloadedVoices] = useState<
    Record<string, DownloadedVoiceRecord>
  >({});
  const [downloadingLangId, setDownloadingLangId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadingVoiceKey, setDownloadingVoiceKey] = useState<string | null>(
    null
  );

  const [hardwareReport, setHardwareReport] = useState<HardwareReport | null>(null);
  const [isScanningHardware, setIsScanningHardware] = useState(false);
  const [playback, setPlayback] = useState<PlaybackState>(() =>
    audioEngine.getState()
  );

  const availableLanguages = useMemo<LanguagePack[]>(() => {
    const map = new Map<string, LanguagePack>();
    catalog.languages.forEach((l) => map.set(l.id, l));
    Object.values(downloadedPacks).forEach((d) => {
      if (!map.has(d.languageId)) {
        map.set(d.languageId, d.pack);
      }
    });
    return Array.from(map.values());
  }, [catalog.languages, downloadedPacks]);

  const refreshCatalog = useCallback(async () => {
    try {
      const resp = await fetch('/api/catalog');
      if (resp.ok) {
        const data = (await resp.json()) as MigwoRadCatalog;
        setCatalog(data);
        saveCachedCatalog(data);
      }
    } catch {
      // Offline — use cached catalog & downloaded packs
    }
  }, []);

  const refreshHardware = useCallback(async () => {
    setIsScanningHardware(true);
    const report = await inspectAudioHardware();
    setHardwareReport(report);
    setIsScanningHardware(false);
  }, []);

  const refreshDownloads = useCallback(async () => {
    const [packs, voices] = await Promise.all([
      listDownloadedPacks(),
      listDownloadedVoices(),
    ]);
    setDownloadedPacks(packs);
    setDownloadedVoices(voices);
  }, []);

  useEffect(() => {
    const unsub = audioEngine.subscribe(setPlayback);
    void refreshCatalog();
    void refreshDownloads();
    void refreshHardware();
    return unsub;
  }, [refreshCatalog, refreshDownloads, refreshHardware]);

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !('addEventListener' in navigator.mediaDevices)
    ) {
      return;
    }
    const handler = () => void refreshHardware();
    navigator.mediaDevices.addEventListener('devicechange', handler);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handler);
    };
  }, [refreshHardware]);

  useEffect(() => {
    if (catalog.settings.keepScreenAwake) {
      void wakeLockController.acquire();
    } else if (screen !== 'visual-cue') {
      void wakeLockController.release();
    }
  }, [catalog.settings.keepScreenAwake, screen]);

  useEffect(() => {
    if (availableLanguages.length === 0) return;
    const lang =
      availableLanguages.find((l) => l.id === selectedLanguageId) ??
      availableLanguages[0];
    if (lang.id !== selectedLanguageId) {
      setSelectedLanguageId(lang.id);
    }
    if (lang.exams.length > 0 && !lang.exams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(lang.exams[0].id);
    }
  }, [availableLanguages, selectedLanguageId, selectedExamId]);

  const handleSelectLanguage = (id: string) => {
    setSelectedLanguageId(id);
    try {
      window.localStorage.setItem(LANG_KEY, id);
    } catch {
      // Ignore
    }
    const lang = availableLanguages.find((l) => l.id === id);
    if (lang?.exams[0]) {
      setSelectedExamId(lang.exams[0].id);
    }
  };

  const handleChangeVoice = (next: VoiceGender) => {
    setVoice(next);
    try {
      window.localStorage.setItem(VOICE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const handlePlayInstruction = (instruction: InstructionItem) => {
    audioEngine.warmUp();
    void audioEngine.playInstruction({
      languageId: selectedLanguageId,
      examId: selectedExamId,
      instruction,
      voice,
      attentionChime: catalog.settings.attentionChime,
      allowVoiceFallback: catalog.settings.allowVoiceFallback,
    });
  };

  const handlePlayDownloadedVoice = (record: DownloadedVoiceRecord) => {
    audioEngine.warmUp();
    void audioEngine.playInstruction({
      languageId: record.languageId,
      examId: record.examId,
      instruction: {
        id: record.instructionId,
        title: record.title,
        spokenText: record.spokenText,
        maleMediaId: record.voice === 'male' ? record.mediaId : null,
        femaleMediaId: record.voice === 'female' ? record.mediaId : null,
      },
      voice: record.voice,
      attentionChime: catalog.settings.attentionChime,
      allowVoiceFallback: catalog.settings.allowVoiceFallback,
    });
  };

  const handleRepeat = () => {
    audioEngine.warmUp();
    audioEngine.repeatLast(
      catalog.settings.attentionChime,
      catalog.settings.allowVoiceFallback,
      voice
    );
  };

  const handleStop = () => {
    audioEngine.stopAll(true);
  };

  const handleDownloadLanguage = async (lang: LanguagePack) => {
    setDownloadingLangId(lang.id);
    setDownloadProgress(0);
    try {
      const { pack, voices } = await downloadLanguagePack(lang, (pct) =>
        setDownloadProgress(pct)
      );
      setDownloadedPacks((prev) => ({ ...prev, [lang.id]: pack }));
      setDownloadedVoices((prev) => {
        const next = { ...prev };
        voices.forEach((v) => {
          next[v.key] = v;
        });
        return next;
      });
    } catch {
      // Leave undownloaded on failure
    } finally {
      setDownloadingLangId(null);
      setDownloadProgress(0);
    }
  };

  const handleDownloadCardVoice = async (params: {
    language: LanguagePack;
    examId: string;
    examName: string;
    code: string;
    instruction: InstructionItem;
  }) => {
    const key = `${params.language.id}:${params.examId}:${params.instruction.id}:${voice}`;
    setDownloadingVoiceKey(key);
    try {
      const record = await downloadSingleVoice({
        languageId: params.language.id,
        languageName: params.language.name,
        examId: params.examId,
        examName: params.examName,
        code: params.code,
        instruction: params.instruction,
        voice,
      });
      setDownloadedVoices((prev) => ({ ...prev, [record.key]: record }));
    } catch {
      // Ignore error
    } finally {
      setDownloadingVoiceKey(null);
    }
  };

  const handleRemoveVoice = async (voiceKey: string) => {
    await removeDownloadedVoice(voiceKey);
    setDownloadedVoices((prev) => {
      const next = { ...prev };
      delete next[voiceKey];
      return next;
    });
  };

  const handleRemoveDownload = async (langId: string) => {
    await removeDownloadedPack(langId);
    setDownloadedPacks((prev) => {
      const next = { ...prev };
      delete next[langId];
      return next;
    });
    setDownloadedVoices((prev) => {
      const next: Record<string, DownloadedVoiceRecord> = {};
      Object.values(prev).forEach((v) => {
        if (v.languageId !== langId) next[v.key] = v;
      });
      return next;
    });
  };

  if (screen === 'splash') {
    return <SplashScreen onComplete={() => setScreen('home')} />;
  }

  if (screen === 'downloads') {
    return (
      <DownloadsScreen
        voices={Object.values(downloadedVoices)}
        playback={playback}
        onPlayVoice={handlePlayDownloadedVoice}
        onRemoveVoice={(key) => void handleRemoveVoice(key)}
        onRemoveLanguage={(langId) => void handleRemoveDownload(langId)}
        onNavigate={setScreen}
      />
    );
  }

  if (screen === 'visual-cue') {
    return (
      <VisualCueScreen
        highContrast={catalog.settings.highContrastVisuals}
        patientMirrorOnly={isPatientMirrorWindow}
        onExit={(target) => setScreen(target)}
      />
    );
  }

  if (screen === 'nsl') {
    return (
      <NSLScreen
        items={catalog.nslItems}
        onNavigate={setScreen}
        onOpenVisualCue={() => setScreen('visual-cue')}
      />
    );
  }

  if (screen === 'audio-check') {
    return (
      <AudioCheckScreen
        report={hardwareReport}
        isScanning={isScanningHardware}
        onRefresh={() => void refreshHardware()}
        playback={playback}
        onTestAudio={() => {
          audioEngine.warmUp();
          void audioEngine.playTestChime();
        }}
        onNavigate={setScreen}
      />
    );
  }

  if (screen === 'admin') {
    return (
      <AdminScreen
        adminToken={adminToken}
        onSetAdminToken={setAdminToken}
        onCatalogUpdated={(next) => {
          setCatalog(next);
          saveCachedCatalog(next);
        }}
        onNavigate={setScreen}
      />
    );
  }

  return (
    <HomeScreen
      languages={availableLanguages}
      selectedLanguageId={selectedLanguageId}
      onSelectLanguage={handleSelectLanguage}
      selectedExamId={selectedExamId}
      onSelectExam={setSelectedExamId}
      voice={voice}
      onChangeVoice={handleChangeVoice}
      downloadedPacks={downloadedPacks}
      downloadedVoices={downloadedVoices}
      downloadingLangId={downloadingLangId}
      downloadProgress={downloadProgress}
      downloadingVoiceKey={downloadingVoiceKey}
      onDownloadLanguage={(lang) => void handleDownloadLanguage(lang)}
      onRemoveDownload={(langId) => void handleRemoveDownload(langId)}
      onDownloadCardVoice={(params) => void handleDownloadCardVoice(params)}
      hardwareReport={hardwareReport}
      playback={playback}
      onPlayInstruction={handlePlayInstruction}
      onRepeat={handleRepeat}
      onStop={handleStop}
      onNavigate={setScreen}
    />
  );
}
