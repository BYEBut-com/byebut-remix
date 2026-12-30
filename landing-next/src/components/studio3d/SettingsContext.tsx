'use client';

import React, { createContext, useContext } from 'react';
import { useSettings } from './hooks/useSettings';
import { Settings } from './types/settings';

interface SettingsContextType {
  settings: Settings;
  updateSection: <K extends keyof Settings>(section: K, newSection: Partial<Settings[K]>) => void;
  resetSection: <K extends keyof Settings>(section: K) => void;
  resetAll: () => void;
  exportSettings: () => string;
  importSettings: (jsonString: string) => { success: boolean; error?: string };
  downloadSettings: () => void;
  uploadSettings: (file: File) => Promise<{ success: boolean; error?: string }>;
  clearSettings: () => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const settingsHook = useSettings();

  return (
    <SettingsContext.Provider value={settingsHook}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettingsContext() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettingsContext must be used within SettingsProvider');
  }
  return context;
}
