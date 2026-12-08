import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ThemeId } from '../types/synclife';
import { isValidTheme } from '../utils/householdLogic';

const STORAGE_KEY = 'synclife-theme';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  bgHex: string;
  cardHex: string;
  accentHex: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'apple-dark',
    name: 'Apple Dark (Obsidian)',
    description: 'Głęboka czerń, czyste karty i subtelne akcenty modułów',
    bgHex: '#0A0A0C',
    cardHex: '#141418',
    accentHex: '#60A5FA',
  },
  {
    id: 'violet-dark',
    name: 'Fioletowo-ciemny',
    description: 'Nocny fiolet z delikatnym akcentem śliwki',
    bgHex: '#0E0A1A',
    cardHex: '#1A132B',
    accentHex: '#A855F7',
  },
  {
    id: 'emerald-dark',
    name: 'Zielono-ciemny',
    description: 'Spokojny szmaragd i miękkie, ciemne powierzchnie',
    bgHex: '#08130E',
    cardHex: '#11221A',
    accentHex: '#10B981',
  },
];

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  themes: ThemeOption[];
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'apple-dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isValidTheme(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return 'apple-dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const activeOption = THEME_OPTIONS.find((item) => item.id === theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && activeOption) {
      metaTheme.setAttribute('content', activeOption.bgHex);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = (next: ThemeId) => {
    setThemeState(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, themes: THEME_OPTIONS }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme musi być używany wewnątrz ThemeProvider');
  }
  return ctx;
}
