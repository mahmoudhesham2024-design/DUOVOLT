import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/app/providers/AuthProvider';
import { supabase } from '@/lib/supabase';
import type { ColorMode, ThemeId, ThemeMeta } from '@/types/app';

const THEME_STORAGE_KEY = 'duovolt_theme_id';
const MODE_STORAGE_KEY = 'duovolt_color_mode';

export const THEME_CATALOG: readonly ThemeMeta[] = [
  {
    id: 'telemetry',
    nameKey: 'themes.telemetry.name',
    descriptionKey: 'themes.telemetry.description',
    previewBg: '#070A0F',
    previewSurface: '#0E131B',
    previewAccent: '#38BDF8',
  },
  {
    id: 'atelier',
    nameKey: 'themes.atelier.name',
    descriptionKey: 'themes.atelier.description',
    previewBg: '#F7F3EB',
    previewSurface: '#FDFAF5',
    previewAccent: '#7C1D36',
  },
  {
    id: 'neutral',
    nameKey: 'themes.neutral.name',
    descriptionKey: 'themes.neutral.description',
    previewBg: '#0F1115',
    previewSurface: '#171A20',
    previewAccent: '#10B981',
  },
] as const;

interface ThemeContextValue {
  themeId: ThemeId;
  colorMode: ColorMode;
  setThemeId: (id: ThemeId) => void;
  setColorMode: (mode: ColorMode) => void;
  toggleColorMode: () => void;
  themes: readonly ThemeMeta[];
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeId {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'telemetry' || stored === 'atelier' || stored === 'neutral') {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return 'neutral';
}

function readInitialMode(): ColorMode {
  try {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [themeId, setThemeIdState] = useState<ThemeId>(readInitialTheme);
  const [colorMode, setColorModeState] = useState<ColorMode>(readInitialMode);
  const hydratedUserIdRef = useRef<string | null>(null);

  // Apply to DOM and localStorage fast cache
  useEffect(() => {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.dataset.mode = colorMode;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
      window.localStorage.setItem(MODE_STORAGE_KEY, colorMode);
    } catch {
      // Ignore storage write errors
    }
  }, [themeId, colorMode]);

  // Hydrate per-user theme once per signed-in user ID (AUD-014 & AUD-033)
  useEffect(() => {
    if (!user || !supabase) {
      hydratedUserIdRef.current = null;
      return;
    }
    if (hydratedUserIdRef.current === user.id) return;

    let active = true;
    hydratedUserIdRef.current = user.id;

    void (async () => {
      const { data, error } = await supabase
        .from('user_themes')
        .select('theme_id, color_mode')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active || error || !data) return;
      if (
        data.theme_id === 'telemetry' ||
        data.theme_id === 'atelier' ||
        data.theme_id === 'neutral'
      ) {
        setThemeIdState(data.theme_id);
      }
      if (data.color_mode === 'light' || data.color_mode === 'dark') {
        setColorModeState(data.color_mode);
      }
    })();

    return () => {
      active = false;
    };
  }, [user]);

  // Explicitly await Supabase upsert so PostgrestFilterBuilder executes HTTP request (AUD-033)
  const persistRemote = useCallback(
    async (nextTheme: ThemeId, nextMode: ColorMode) => {
      if (!user || !supabase) return;
      const { error } = await supabase
        .from('user_themes')
        .upsert(
          { user_id: user.id, theme_id: nextTheme, color_mode: nextMode },
          { onConflict: 'user_id' }
        );
      if (error) {
        console.error('Failed to persist user theme:', error.message);
      }
    },
    [user]
  );

  const setThemeId = useCallback(
    (id: ThemeId) => {
      setThemeIdState(id);
      void persistRemote(id, colorMode);
    },
    [colorMode, persistRemote]
  );

  const setColorMode = useCallback(
    (mode: ColorMode) => {
      setColorModeState(mode);
      void persistRemote(themeId, mode);
    },
    [themeId, persistRemote]
  );

  const toggleColorMode = useCallback(() => {
    const next: ColorMode = colorMode === 'dark' ? 'light' : 'dark';
    setColorModeState(next);
    void persistRemote(themeId, next);
  }, [colorMode, themeId, persistRemote]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId,
      colorMode,
      setThemeId,
      setColorMode,
      toggleColorMode,
      themes: THEME_CATALOG,
    }),
    [themeId, colorMode, setThemeId, setColorMode, toggleColorMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
