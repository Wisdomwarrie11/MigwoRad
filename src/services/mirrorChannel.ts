import type { VisualCueType } from '../types/migworad';

const CHANNEL_NAME = 'migworad_visual_mirror_v2';
const STORAGE_KEY = 'migworad_mirror_event_v2';

export interface MirrorCueMessage {
  type: 'CUE_UPDATE' | 'CUE_CLEAR';
  cue: VisualCueType | null;
  context: 'cxr' | 'abd' | 'uni';
  highBrightness: boolean;
  timestamp: number;
}

type MirrorListener = (msg: MirrorCueMessage) => void;

class VisualMirrorChannel {
  private channel: BroadcastChannel | null = null;
  private listeners = new Set<MirrorListener>();

  constructor() {
    if (typeof window === 'undefined') return;

    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        const data = event.data as MirrorCueMessage;
        if (data && data.type) {
          this.notify(data);
        }
      };
    }

    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const data = JSON.parse(event.newValue) as MirrorCueMessage;
          if (data && data.type) {
            this.notify(data);
          }
        } catch {
          // Ignore malformed event
        }
      }
    });
  }

  private notify(msg: MirrorCueMessage) {
    this.listeners.forEach((fn) => fn(msg));
  }

  subscribe(listener: MirrorListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  broadcastCue(
    cue: VisualCueType | null,
    context: 'cxr' | 'abd' | 'uni',
    highBrightness: boolean
  ): void {
    const msg: MirrorCueMessage = {
      type: cue ? 'CUE_UPDATE' : 'CUE_CLEAR',
      cue,
      context,
      highBrightness,
      timestamp: Date.now(),
    };
    try {
      this.channel?.postMessage(msg);
    } catch {
      // Ignore
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(msg));
    } catch {
      // Ignore
    }
  }
}

export const visualMirrorChannel = new VisualMirrorChannel();
