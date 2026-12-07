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
import en from '@/locales/en.json';
import ar from '@/locales/ar.json';
import type { Direction, Language } from '@/types/app';

type TranslationDictionary = typeof en;

const DICTIONARIES: Record<Language, TranslationDictionary> = { en, ar };
const STORAGE_KEY = 'duovolt_language';

function getNestedValue(obj: Record<string, unknown>, keyPath: string): string {
  const parts = keyPath.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return keyPath;
    }
  }
  return typeof current === 'string' ? current : keyPath;
}

interface I18nContextValue {
  language: Language;
  direction: Direction;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: string) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatDate: (date: Date | string, options?: Intl.DateTimeFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [language, setLanguageState] = useState<Language>(readInitialLanguage);
  const hydratedUserIdRef = useRef<string | null>(null);
  const direction: Direction = language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage write errors
    }
  }, [language, direction]);

  // Hydrate per-user language once per signed-in user ID (AUD-014 & AUD-033)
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
        .from('user_preferences')
        .select('language')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!active || error || !data) return;
      if (data.language === 'en' || data.language === 'ar') {
        setLanguageState(data.language);
      }
    })();

    return () => {
      active = false;
    };
  }, [user]);

  // Explicitly await Supabase upsert so PostgrestFilterBuilder executes HTTP request (AUD-033)
  const persistRemote = useCallback(
    async (nextLang: Language) => {
      if (!user || !supabase) return;
      const { error } = await supabase
        .from('user_preferences')
        .upsert({ user_id: user.id, language: nextLang }, { onConflict: 'user_id' });
      if (error) {
        console.error('Failed to persist user language:', error.message);
      }
    },
    [user]
  );

  const setLanguage = useCallback(
    (next: Language) => {
      setLanguageState(next);
      void persistRemote(next);
    },
    [persistRemote]
  );

  const toggleLanguage = useCallback(() => {
    const next: Language = language === 'en' ? 'ar' : 'en';
    setLanguageState(next);
    void persistRemote(next);
  }, [language, persistRemote]);

  const value = useMemo<I18nContextValue>(() => {
    const dict = DICTIONARIES[language] as unknown as Record<string, unknown>;
    const localeTag = language === 'ar' ? 'ar-EG' : 'en-US';

    return {
      language,
      direction,
      setLanguage,
      toggleLanguage,
      t: (key) => getNestedValue(dict, key),
      formatNumber: (num, options) => new Intl.NumberFormat(localeTag, options).format(num),
      formatDate: (date, options) => {
        const parsed = typeof date === 'string' ? new Date(date) : date;
        return new Intl.DateTimeFormat(localeTag, options).format(parsed);
      },
    };
  }, [language, direction, setLanguage, toggleLanguage]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
