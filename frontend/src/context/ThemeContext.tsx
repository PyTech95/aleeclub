import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setThemeMode, ThemeMode } from '../theme';

const KEY = 'theme_mode';
export const DEFAULT_MODE: ThemeMode = 'light';

type Ctx = { mode: ThemeMode; ready: boolean; version: number; setMode: (m: ThemeMode) => void; toggle: () => void };
const ThemeCtx = createContext<Ctx>({ mode: DEFAULT_MODE, ready: false, version: 0, setMode: () => {}, toggle: () => {} });

// Apply the default right away so the very first paint already uses it.
setThemeMode(DEFAULT_MODE);

/** Light / dark theme chosen by the user (saved on the device). Light is the default. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(DEFAULT_MODE);
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then((saved) => {
        const m: ThemeMode = saved === 'dark' || saved === 'light' ? saved : DEFAULT_MODE;
        setThemeMode(m); // also rebuilds style sheets created before this point
        setModeState(m);
        setReady(true);
      });
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setThemeMode(m);
    setModeState(m);
    setVersion((v) => v + 1); // re-render every screen with the new colours
    AsyncStorage.setItem(KEY, m).catch(() => {});
  }, []);

  const toggle = useCallback(() => setMode(mode === 'dark' ? 'light' : 'dark'), [mode, setMode]);

  return <ThemeCtx.Provider value={{ mode, ready, version, setMode, toggle }}>{children}</ThemeCtx.Provider>;
}

export function useThemeMode() {
  return useContext(ThemeCtx);
}
