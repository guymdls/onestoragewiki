import { THEME_STORAGE_KEY } from '../config/app';

export type ThemeMode = 'light' | 'dark';

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(): ThemeMode | null {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function persistTheme(theme: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* storage unavailable (private mode / disabled) — ignore */
  }
}

export function readHashTheme(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const match = /(?:^#|[#&?])theme=(light|dark)(?:$|[&#])/.exec(window.location.hash);
    return match && isThemeMode(match[1]) ? match[1] : null;
  } catch {
    return null;
  }
}

export function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Resolve initial theme with strict priority:
 * 1) `#theme=light|dark` in the URL hash (shared links)
 * 2) Explicit user choice stored in `localStorage`
 * 3) Clean Light Studio default (`'light'`)
 */
export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  return readHashTheme() ?? readStoredTheme() ?? 'light';
}

export function applyDocumentTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', theme === 'dark' ? '#0b1120' : '#f4f6f9');
  }
}

/**
 * Intentionally a no-op so OS dark-mode changes never override the Light Studio default.
 * Users switch to Blueprint Dark explicitly via the Sun/Moon toggle.
 */
export function watchSystemTheme(_onChange: (theme: ThemeMode) => void): () => void {
  return () => {};
}
