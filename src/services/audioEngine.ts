import type {
  InstructionItem,
  PlaybackState,
  VoiceGender,
} from '../types/migworad';
import { getPrivateAudioBuffer } from './vaultStore';

type PlaybackListener = (state: PlaybackState) => void;

export interface PlayOptions {
  languageId: string;
  examId: string;
  instruction: InstructionItem;
  voice: VoiceGender;
  attentionChime: boolean;
  allowVoiceFallback: boolean;
}

class MigwoRadAudioEngine {
  private ctx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeTimeout: number | null = null;
  private runToken = 0;
  private listeners = new Set<PlaybackListener>();

  private state: PlaybackState = {
    phase: 'idle',
    instructionId: null,
    languageId: null,
    examId: null,
    voice: 'female',
    lastInstruction: null,
  };

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): PlaybackState {
    return this.state;
  }

  private emit(patch: Partial<PlaybackState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  warmUp(): void {
    this.ensureContext();
  }

  stopAll(markStopped = true): void {
    this.runToken += 1;

    if (this.activeTimeout !== null) {
      window.clearTimeout(this.activeTimeout);
      this.activeTimeout = null;
    }

    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.activeSource = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }

    if (markStopped) {
      this.emit({ phase: 'stopped' });
    }
  }

  private async playChime(token: number): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return true;
    const now = ctx.currentTime;
    [
      { freq: 523.25, start: 0, dur: 0.1 },
      { freq: 659.25, start: 0.08, dur: 0.14 },
    ].forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });

    await new Promise<void>((resolve) => {
      this.activeTimeout = window.setTimeout(resolve, 180);
    });
    return this.runToken === token;
  }

  /**
   * Strongly prioritizes African English voices (Nigeria, South Africa, Kenya, Ghana, East Africa)
   * when installed on the user's device, matched to the requested Male / Female gender.
   */
  private pickVoice(gender: VoiceGender): {
    voice: SpeechSynthesisVoice | null;
    isAfrican: boolean;
  } {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return { voice: null, isAfrican: false };
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return { voice: null, isAfrican: false };

    const africanLocaleRe = /^en-(ng|za|ke|gh|tz|ug|zw|cm|rw)/i;
    const africanNameRe =
      /\b(nigeria|nigerian|africa|african|south africa|kenya|ghana|tessa|abeo|ezinne|luke|leah|ayanda|lindiwe|asante|kofi|ama|sade|chinedu|tunde|zuri|amara|asili|wambui)\b/i;

    const maleHints =
      /\b(male|abeo|chinedu|tunde|kofi|luke|david|mark|daniel|george|james|richard|guy|eric|andrew|brian|christopher|alex|oliver|ryan|thomas|arthur|benjamin|paul|peter|fred|aaron|nathan|gordon)\b/i;
    const femaleHints =
      /\b(female|ezinne|tessa|ayanda|lindiwe|leah|sade|amara|ama|zuri|zira|hazel|susan|samantha|karen|moira|victoria|kate|emma|ava|aria|jenny|michelle|sarah|serena|martha|allison|fiona|stephanie|clara|anna|linda|sonia|libby)\b/i;

    const genderRe = gender === 'male' ? maleHints : femaleHints;

    const africanPool = voices.filter(
      (v) => africanLocaleRe.test(v.lang) || africanNameRe.test(v.name)
    );

    // 1. African voice matching requested gender
    const africanGenderMatch = africanPool.find((v) => genderRe.test(v.name));
    if (africanGenderMatch) return { voice: africanGenderMatch, isAfrican: true };

    // 2. Any Nigerian / African English voice (pitch adjusted to match gender)
    const nigeriaFirst = africanPool.find((v) => /^en-ng/i.test(v.lang));
    if (nigeriaFirst) return { voice: nigeriaFirst, isAfrican: true };
    if (africanPool.length > 0) return { voice: africanPool[0], isAfrican: true };

    // 3. Fallback to English voice matching gender with warm measured cadence
    const englishPool = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = englishPool.length ? englishPool : voices;
    const ukOrNeutral = pool.find(
      (v) => /^en-(gb|ie|au)/i.test(v.lang) && genderRe.test(v.name)
    );
    if (ukOrNeutral) return { voice: ukOrNeutral, isAfrican: false };

    const genderMatch = pool.find((v) => genderRe.test(v.name));
    if (genderMatch) return { voice: genderMatch, isAfrican: false };

    return { voice: pool[0] ?? null, isAfrican: false };
  }

  private async playDecodedBuffer(
    bytes: ArrayBuffer,
    token: number
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      const decoded = await ctx.decodeAudioData(bytes.slice(0));
      if (this.runToken !== token) return true;
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.connect(ctx.destination);
      this.activeSource = source;
      source.onended = () => {
        if (this.runToken !== token) return;
        this.activeSource = null;
        this.emit({ phase: 'idle' });
      };
      this.emit({ phase: 'playing' });
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  async playInstruction(options: PlayOptions): Promise<void> {
    this.stopAll(false);
    const token = this.runToken;
    const {
      languageId,
      examId,
      instruction,
      voice,
      attentionChime,
      allowVoiceFallback,
    } = options;

    this.emit({
      phase: attentionChime ? 'chime' : 'playing',
      instructionId: instruction.id,
      languageId,
      examId,
      voice,
      lastInstruction: {
        languageId,
        examId,
        instructionId: instruction.id,
        title: instruction.title,
        spokenText: instruction.spokenText,
        maleMediaId: instruction.maleMediaId,
        femaleMediaId: instruction.femaleMediaId,
      },
    });

    if (attentionChime) {
      const ok = await this.playChime(token);
      if (!ok) return;
    }

    const preferredMediaId =
      voice === 'male'
        ? instruction.maleMediaId ?? instruction.femaleMediaId
        : instruction.femaleMediaId ?? instruction.maleMediaId;

    if (preferredMediaId) {
      const localBytes = await getPrivateAudioBuffer(preferredMediaId);
      if (this.runToken !== token) return;
      if (localBytes) {
        const played = await this.playDecodedBuffer(localBytes, token);
        if (played) return;
      }

      try {
        const resp = await fetch(`/api/media/${encodeURIComponent(preferredMediaId)}`);
        if (resp.ok) {
          const remoteBytes = await resp.arrayBuffer();
          if (this.runToken !== token) return;
          const played = await this.playDecodedBuffer(remoteBytes, token);
          if (played) return;
        }
      } catch {
        // Offline & not yet downloaded
      }
    }

    if (
      allowVoiceFallback &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      const utter = new SpeechSynthesisUtterance(
        instruction.spokenText || instruction.title
      );
      const { voice: selectedVoice, isAfrican } = this.pickVoice(voice);
      if (selectedVoice) utter.voice = selectedVoice;
      utter.lang = isAfrican ? selectedVoice!.lang : 'en-NG';
      utter.rate = 0.91;
      utter.pitch = voice === 'male' ? 0.84 : 1.06;

      utter.onstart = () => {
        if (this.runToken !== token) return;
        this.emit({ phase: 'playing' });
      };
      utter.onend = () => {
        if (this.runToken !== token) return;
        this.emit({ phase: 'idle' });
      };
      utter.onerror = () => {
        if (this.runToken !== token) return;
        this.emit({ phase: 'error' });
      };

      window.speechSynthesis.speak(utter);
      this.activeTimeout = window.setTimeout(() => {
        if (this.runToken === token && this.state.phase === 'chime') {
          this.emit({ phase: 'idle' });
        }
      }, 600);
      return;
    }

    this.emit({ phase: 'error' });
  }

  async playTestChime(): Promise<void> {
    this.stopAll(false);
    const token = this.runToken;
    this.emit({ phase: 'playing' });
    const ctx = this.ensureContext();
    if (ctx) {
      const now = ctx.currentTime;
      [440, 554.37, 659.25].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.28);
      });
    }
    await new Promise<void>((resolve) => {
      this.activeTimeout = window.setTimeout(resolve, 460);
    });
    if (this.runToken !== token) return;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance('Audio connected and working.');
      const { voice: v, isAfrican } = this.pickVoice(this.state.voice);
      if (v) utter.voice = v;
      utter.lang = isAfrican ? v!.lang : 'en-NG';
      utter.rate = 0.91;
      utter.pitch = this.state.voice === 'male' ? 0.84 : 1.06;
      utter.onend = () => {
        if (this.runToken === token) this.emit({ phase: 'idle' });
      };
      utter.onerror = () => {
        if (this.runToken === token) this.emit({ phase: 'idle' });
      };
      window.speechSynthesis.speak(utter);
    } else {
      this.emit({ phase: 'idle' });
    }
  }

  repeatLast(
    attentionChime: boolean,
    allowVoiceFallback: boolean,
    voice: VoiceGender
  ): void {
    const last = this.state.lastInstruction;
    if (!last) return;
    void this.playInstruction({
      languageId: last.languageId,
      examId: last.examId,
      instruction: {
        id: last.instructionId,
        title: last.title,
        spokenText: last.spokenText,
        maleMediaId: last.maleMediaId,
        femaleMediaId: last.femaleMediaId,
      },
      voice,
      attentionChime,
      allowVoiceFallback,
    });
  }
}

export const audioEngine = new MigwoRadAudioEngine();
