import {
  createContext,
  use,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { DEFAULT_THEME } from './config';

export type ThemeMode = 'light' | 'dark';

// The old "theme" key also recorded automatic defaults, not just user choices.
const STORAGE_KEY = 'themePreference';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function getSystemTheme(): ThemeMode {
  return systemDark.matches ? 'dark' : 'light';
}

function subscribeToSystemTheme(notify: () => void) {
  systemDark.addEventListener('change', notify);
  return () => systemDark.removeEventListener('change', notify);
}

function readPreference(): ThemeMode | 'system' {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage may be disabled.
  }
  return DEFAULT_THEME;
}

function savePreference(preference: ThemeMode | 'system') {
  try {
    if (preference === DEFAULT_THEME) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // The selection still applies for the current page.
  }
}

function applyTheme(theme: ThemeMode) {
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
}

type ThemeContextValue = {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  dark: boolean;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState(readPreference);
  const systemTheme = useSyncExternalStore(
    subscribeToSystemTheme,
    getSystemTheme
  );
  const theme = preference === 'system' ? systemTheme : preference;

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const value = useMemo<ThemeContextValue>(() => {
    function setTheme(next: ThemeMode) {
      const choice =
        DEFAULT_THEME === 'system' && next === getSystemTheme()
          ? 'system'
          : next;
      setPreference(choice);
      savePreference(choice);
    }
    return {
      theme,
      setTheme,
      dark: theme === 'dark',
      toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    };
  }, [theme]);

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme() {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
