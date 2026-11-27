import { useCallback, useEffect, useState } from 'react';
import type { ThemePreference } from '../shared/types';

export const THEME_PREF_STORAGE_KEY = 'hcn_theme_pref_v1';

export const THEME_CYCLE_ORDER: ThemePreference[] = ['light', 'dark', 'system'];

export function normalizeThemePreference(raw: unknown): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') {
    return raw;
  }
  return 'system';
}

export function getNextThemePreference(current: ThemePreference): ThemePreference {
  const normalized = normalizeThemePreference(current);
  const idx = THEME_CYCLE_ORDER.indexOf(normalized);
  return THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
}

export function themePreferenceLabel(preference: ThemePreference): string {
  const normalized = normalizeThemePreference(preference);
  if (normalized === 'light') return 'Sáng';
  if (normalized === 'dark') return 'Tối';
  return 'Theo thiết bị';
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): 'light' | 'dark' {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    return normalizeThemePreference(window.localStorage.getItem(THEME_PREF_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyDocumentTheme(preference: ThemePreference): 'light' | 'dark' {
  const effective = resolveEffectiveTheme(preference, getSystemPrefersDark());
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (effective === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', effective === 'dark' ? '#1e1f20' : '#f6f4ef');
    }
  }
  return effective;
}

export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredThemePreference());
  const [effectiveTheme, setEffectiveTheme] = useState<'light' | 'dark'>(() =>
    resolveEffectiveTheme(readStoredThemePreference(), getSystemPrefersDark())
  );

  const updatePreference = useCallback((next: ThemePreference) => {
    const normalized = normalizeThemePreference(next);
    setPreferenceState(normalized);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(THEME_PREF_STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage errors
    }
    setEffectiveTheme(applyDocumentTheme(normalized));
  }, []);

  useEffect(() => {
    setEffectiveTheme(applyDocumentTheme(preference));
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (preference === 'system') {
        setEffectiveTheme(applyDocumentTheme('system'));
      }
    };
    media.addEventListener('change', handleMediaChange);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_PREF_STORAGE_KEY) {
        const synced = normalizeThemePreference(event.newValue);
        setPreferenceState(synced);
        setEffectiveTheme(applyDocumentTheme(synced));
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      media.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [preference]);

  return {
    preference,
    effectiveTheme,
    setPreference: updatePreference,
  };
}
