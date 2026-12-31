export type ScreenId =
  | 'splash'
  | 'home'
  | 'downloads'
  | 'nsl'
  | 'visual-cue'
  | 'audio-check'
  | 'admin';

export type VoiceGender = 'male' | 'female';
export type VisualCueType = 'in' | 'out_wait' | 'hold' | 'relax';

export interface InstructionItem {
  id: string;
  title: string;
  spokenText: string;
  visualCue?: VisualCueType;
  maleMediaId: string | null;
  femaleMediaId: string | null;
}

export interface ExamItem {
  id: string;
  name: string;
  instructions: InstructionItem[];
}

export interface LanguagePack {
  id: string;
  name: string;
  enabled: boolean;
  isDefault?: boolean;
  updatedAt: string;
  exams: ExamItem[];
}

export interface NSLItem {
  id: string;
  title: string;
  examKey: string;
  imageUrl: string;
  videoMediaId: string | null;
  updatedAt: string;
}

export interface AdminManagedSettings {
  attentionChime: boolean;
  keepScreenAwake: boolean;
  allowVoiceFallback: boolean;
  highContrastVisuals: boolean;
}

export interface MigwoRadCatalog {
  version: number;
  updatedAt: string;
  languages: LanguagePack[];
  nslItems: NSLItem[];
  settings: AdminManagedSettings;
}

export type PlaybackPhase = 'idle' | 'chime' | 'playing' | 'stopped' | 'error';

export interface PlaybackState {
  phase: PlaybackPhase;
  instructionId: string | null;
  languageId: string | null;
  examId: string | null;
  voice: VoiceGender;
  lastInstruction: {
    languageId: string;
    examId: string;
    instructionId: string;
    title: string;
    spokenText: string;
    maleMediaId: string | null;
    femaleMediaId: string | null;
  } | null;
}

export type DetectedRouteType = 'bluetooth' | 'usb' | 'wired' | 'speaker' | 'unknown';

export interface HardwareReport {
  supported: boolean;
  permissionLimited: boolean;
  activeRoute: DetectedRouteType;
  activeLabel: string;
  bluetoothWarning: boolean;
}
