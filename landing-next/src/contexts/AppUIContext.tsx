import { createContext, useContext, ReactNode, useState } from 'react';

interface AppUIContextType {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

export const AppUIContext = createContext<AppUIContextType | undefined>(undefined);

export function AppUIProvider({ children }: { children: ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');

  return (
    <AppUIContext.Provider value={{ sidebarOpen, setSidebarOpen, theme, setTheme }}>
      {children}
    </AppUIContext.Provider>
  );
}

export function useAppUI() {
  const context = useContext(AppUIContext);
  if (context === undefined) {
    throw new Error('useAppUI must be used within an AppUIProvider');
  }
  return context;
}
