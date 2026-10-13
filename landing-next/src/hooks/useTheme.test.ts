import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTheme } from './useTheme';

describe('useTheme Hook', () => {
  beforeEach(() => {
    // Limpiar localStorage antes de cada test
    localStorage.clear();
    document.documentElement.classList.remove('theme-dark', 'theme-light');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('theme-dark', 'theme-light');
  });

  it('debería inicializar con tema dark por defecto', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
  });

  it('debería aplicar clase CSS al documento', () => {
    const { result } = renderHook(() => useTheme());
    expect(document.documentElement.classList.contains('theme-dark')).toBe(true);
  });

  it('debería persistir tema en localStorage', () => {
    const { result } = renderHook(() => useTheme());
    act(() => {
      result.current.toggleTheme();
    });
    expect(localStorage.getItem('ide-theme')).toBe('light');
  });

  it('debería cargar tema desde localStorage', () => {
    localStorage.setItem('ide-theme', 'light');
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
  });

  it('debería cambiar tema con toggleTheme', () => {
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    act(() => {
      result.current.toggleTheme();
    });
    expect(result.current.theme).toBe('light');
  });
});
