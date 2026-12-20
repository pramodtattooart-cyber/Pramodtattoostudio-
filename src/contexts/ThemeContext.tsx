'use client';

import React, { createContext, useContext, useEffect, useCallback } from 'react';

export type ThemeMode = 'day' | 'night';

interface ThemeContextValue {
  theme: ThemeMode;
  isNight: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'jobconnect-theme-mode';

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'day',
  isNight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function enforceLightDomTheme() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('dark');
  root.style.colorScheme = 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    enforceLightDomTheme();
    try {
      localStorage.setItem(STORAGE_KEY, 'day');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setTheme = useCallback((_mode: ThemeMode) => {
    enforceLightDomTheme();
    try {
      localStorage.setItem(STORAGE_KEY, 'day');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    enforceLightDomTheme();
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: 'day',
        isNight: false,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeMode() {
  return useContext(ThemeContext);
}
