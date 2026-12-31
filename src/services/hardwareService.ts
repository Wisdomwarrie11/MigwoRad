import type { DetectedRouteType, HardwareReport } from '../types/migworad';

function classifyLabel(label: string): DetectedRouteType {
  const lower = label.toLowerCase();
  if (!lower) return 'unknown';
  if (
    /bluetooth|airpods|galaxy buds|buds|wireless|wh-\d|wf-\d|jbl|bose|beats|hands-free|a2dp/.test(
      lower
    )
  ) {
    return 'bluetooth';
  }
  if (/usb|dac|dongle|type-c/.test(lower)) {
    return 'usb';
  }
  if (/wired|headphone|headset|aux|3\.5|jack|line out/.test(lower)) {
    return 'wired';
  }
  if (/speaker|built-in|internal|default/.test(lower)) {
    return 'speaker';
  }
  return 'unknown';
}

export async function inspectAudioHardware(): Promise<HardwareReport> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return {
      supported: false,
      permissionLimited: true,
      activeRoute: 'speaker',
      activeLabel: 'Speaker',
      bluetoothWarning: false,
    };
  }

  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    const outputs = all.filter((d) => d.kind === 'audiooutput');
    const hasLabels = outputs.some((d) => d.label.trim().length > 0);
    if (!outputs.length || !hasLabels) {
      return {
        supported: true,
        permissionLimited: true,
        activeRoute: 'speaker',
        activeLabel: 'Speaker',
        bluetoothWarning: false,
      };
    }

    const primary = outputs.find((d) => d.deviceId === 'default') ?? outputs[0];
    const type = classifyLabel(primary.label);
    const hasBt = outputs.some((d) => classifyLabel(d.label) === 'bluetooth');

    const friendly =
      type === 'bluetooth'
        ? 'Bluetooth Connected'
        : type === 'wired'
          ? 'Aux Connected'
          : type === 'usb'
            ? 'USB Audio Connected'
            : 'Speaker Ready';

    return {
      supported: true,
      permissionLimited: false,
      activeRoute: type,
      activeLabel: friendly,
      bluetoothWarning: hasBt,
    };
  } catch {
    return {
      supported: true,
      permissionLimited: true,
      activeRoute: 'speaker',
      activeLabel: 'Speaker',
      bluetoothWarning: false,
    };
  }
}

export class WakeLockController {
  private sentinel: WakeLockSentinel | null = null;

  async acquire(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
      this.sentinel.addEventListener('release', () => {
        this.sentinel = null;
      });
      return true;
    } catch {
      return false;
    }
  }

  async release(): Promise<void> {
    if (!this.sentinel) return;
    try {
      await this.sentinel.release();
    } catch {
      // Ignore
    }
    this.sentinel = null;
  }
}

export const wakeLockController = new WakeLockController();
