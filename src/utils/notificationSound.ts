import { useCallback, useEffect, useState } from 'react';
import type { NotificationType } from '../shared/types';

export interface DeviceNotificationPrefs {
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  popupEnabled: boolean;
}

export type NotificationAlertTone = 'urgent' | 'cancelled' | 'info';

export const DEFAULT_DEVICE_NOTIFICATION_PREFS: DeviceNotificationPrefs = {
  soundEnabled: true,
  vibrateEnabled: true,
  popupEnabled: true,
};

const DEVICE_PREFS_STORAGE_KEY = 'hcn_notif_device_prefs_v1';
const DEVICE_PREFS_EVENT = 'hcn_device_notif_prefs_changed';

export function normalizeDeviceNotificationPrefs(raw: unknown): DeviceNotificationPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DEVICE_NOTIFICATION_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    soundEnabled:
      typeof obj.soundEnabled === 'boolean'
        ? obj.soundEnabled
        : DEFAULT_DEVICE_NOTIFICATION_PREFS.soundEnabled,
    vibrateEnabled:
      typeof obj.vibrateEnabled === 'boolean'
        ? obj.vibrateEnabled
        : DEFAULT_DEVICE_NOTIFICATION_PREFS.vibrateEnabled,
    popupEnabled:
      typeof obj.popupEnabled === 'boolean'
        ? obj.popupEnabled
        : DEFAULT_DEVICE_NOTIFICATION_PREFS.popupEnabled,
  };
}

export function getDeviceNotificationPrefs(): DeviceNotificationPrefs {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_DEVICE_NOTIFICATION_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(DEVICE_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DEVICE_NOTIFICATION_PREFS };
    return normalizeDeviceNotificationPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_DEVICE_NOTIFICATION_PREFS };
  }
}

export function setDeviceNotificationPrefs(
  partial: Partial<DeviceNotificationPrefs>
): DeviceNotificationPrefs {
  const current = getDeviceNotificationPrefs();
  const next = normalizeDeviceNotificationPrefs({ ...current, ...partial });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEVICE_PREFS_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent<DeviceNotificationPrefs>(DEVICE_PREFS_EVENT, { detail: next }));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
  return next;
}

export function useDeviceNotificationPrefs() {
  const [prefs, setPrefs] = useState<DeviceNotificationPrefs>(() => getDeviceNotificationPrefs());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<DeviceNotificationPrefs>).detail;
      if (detail) {
        setPrefs(normalizeDeviceNotificationPrefs(detail));
      } else {
        setPrefs(getDeviceNotificationPrefs());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === DEVICE_PREFS_STORAGE_KEY) {
        setPrefs(getDeviceNotificationPrefs());
      }
    };

    window.addEventListener(DEVICE_PREFS_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(DEVICE_PREFS_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updatePrefs = useCallback((partial: Partial<DeviceNotificationPrefs>) => {
    const updated = setDeviceNotificationPrefs(partial);
    setPrefs(updated);
    return updated;
  }, []);

  return { prefs, updatePrefs };
}

export function resolveNotificationTone(
  type?: NotificationType | string | null,
  requiresConfirmation?: boolean
): NotificationAlertTone {
  if (type === 'cancelled') return 'cancelled';
  if (requiresConfirmation || type === 'assigned' || type === 'confirmation_requested') {
    return 'urgent';
  }
  return 'info';
}

export function getVibrationPattern(tone: NotificationAlertTone): number[] {
  if (tone === 'urgent') return [220, 90, 220, 90, 160];
  if (tone === 'cancelled') return [260, 100, 260];
  return [140];
}

let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let unlockListenersInstalled = false;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function ensureAudioContext(): AudioContext | null {
  if (sharedAudioCtx && sharedAudioCtx.state !== 'closed') {
    return sharedAudioCtx;
  }
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export async function unlockNotificationAudio(): Promise<boolean> {
  const ctx = ensureAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!audioUnlocked) {
      // Play a tiny silent buffer inside the user gesture to unlock iOS/Android Web Audio
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      audioUnlocked = true;
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function installAudioUnlockListeners(): () => void {
  if (typeof window === 'undefined' || unlockListenersInstalled) {
    return () => {};
  }
  unlockListenersInstalled = true;

  const handleGesture = () => {
    void unlockNotificationAudio().then((ok) => {
      if (ok) {
        cleanup();
      }
    });
  };

  const cleanup = () => {
    window.removeEventListener('pointerdown', handleGesture, true);
    window.removeEventListener('touchstart', handleGesture, true);
    window.removeEventListener('keydown', handleGesture, true);
    unlockListenersInstalled = false;
  };

  window.addEventListener('pointerdown', handleGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', handleGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleGesture, { capture: true, passive: true });

  return cleanup;
}

interface ChimeNote {
  freq: number;
  offsetSec: number;
  durationSec: number;
  gain: number;
  wave: OscillatorType;
}

function getChimeNotes(tone: NotificationAlertTone): ChimeNote[] {
  if (tone === 'urgent') {
    return [
      { freq: 659.25, offsetSec: 0, durationSec: 0.16, gain: 0.2, wave: 'triangle' }, // E5
      { freq: 830.61, offsetSec: 0.14, durationSec: 0.16, gain: 0.22, wave: 'triangle' }, // G#5
      { freq: 987.77, offsetSec: 0.28, durationSec: 0.28, gain: 0.24, wave: 'sine' }, // B5
      { freq: 987.77, offsetSec: 0.6, durationSec: 0.26, gain: 0.18, wave: 'sine' }, // B5 echo
    ];
  }
  if (tone === 'cancelled') {
    return [
      { freq: 493.88, offsetSec: 0, durationSec: 0.2, gain: 0.2, wave: 'triangle' }, // B4
      { freq: 392.0, offsetSec: 0.2, durationSec: 0.3, gain: 0.22, wave: 'triangle' }, // G4
    ];
  }
  return [
    { freq: 523.25, offsetSec: 0, durationSec: 0.14, gain: 0.18, wave: 'sine' }, // C5
    { freq: 659.25, offsetSec: 0.13, durationSec: 0.24, gain: 0.2, wave: 'sine' }, // E5
  ];
}

export async function playNotificationChime(tone: NotificationAlertTone = 'info'): Promise<boolean> {
  const ctx = ensureAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const start = ctx.currentTime + 0.02;
    const notes = getChimeNotes(tone);

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const noteStart = start + note.offsetSec;
      const noteEnd = noteStart + note.durationSec;

      osc.type = note.wave;
      osc.frequency.setValueAtTime(note.freq, noteStart);

      gainNode.gain.setValueAtTime(0.0001, noteStart);
      gainNode.gain.exponentialRampToValueAtTime(note.gain, noteStart + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, noteEnd);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(noteStart);
      osc.stop(noteEnd + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}

export function triggerNotificationVibration(tone: NotificationAlertTone = 'info'): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate(getVibrationPattern(tone));
  } catch {
    return false;
  }
}

export async function triggerDeviceNotificationAlert(
  type?: NotificationType | string | null,
  requiresConfirmation?: boolean
): Promise<{ soundPlayed: boolean; vibrated: boolean }> {
  const prefs = getDeviceNotificationPrefs();
  const tone = resolveNotificationTone(type, requiresConfirmation);

  const vibrated = prefs.vibrateEnabled ? triggerNotificationVibration(tone) : false;
  const soundPlayed = prefs.soundEnabled ? await playNotificationChime(tone) : false;

  return { soundPlayed, vibrated };
}
