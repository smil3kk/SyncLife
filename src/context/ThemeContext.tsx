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
    name: 'Obsidian Dark',
    description: 'Głęboki obsydian, grafitowe karty i subtelny akcent indygo',
    bgHex: '#09090B',
    cardHex: '#121217',
    accentHex: '#6366F1',
  },
  {
    id: 'violet-dark',
    name: 'Obsidian Violet',
    description: 'Ciemny obsydian z wyciszonym akcentem fioletu',
    bgHex: '#0A0810',
    cardHex: '#14101E',
    accentHex: '#8B5CF6',
  },
  {
    id: 'emerald-dark',
    name: 'Obsidian Emerald',
    description: 'Głęboki grafit z harmonijnym akcentem szmaragdu',
    bgHex: '#070C0A',
    cardHex: '#101915',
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
