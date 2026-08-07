/**
 * ThemeContext Tests
 * 
 * Tests for dark/light mode theme management
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '../ThemeContext';
import { useTheme } from '../../hooks/useTheme';

/**
 * Test component to consume theme context
 */
function TestComponent() {
  const { theme, setTheme, toggleTheme } = useTheme();

  return (
    <div>
      <p data-testid="theme-display">{theme}</p>
      <button onClick={() => setTheme('dark')} data-testid="set-dark">
        Set Dark
      </button>
      <button onClick={() => setTheme('light')} data-testid="set-light">
        Set Light
      </button>
      <button onClick={toggleTheme} data-testid="toggle-theme">
        Toggle Theme
      </button>
    </div>
  );
}

describe('ThemeContext', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // Clear document classes
    document.documentElement.classList.remove('dark', 'light');
    
    // Mock window.matchMedia for all tests
    const mockMatchMedia = vi.fn().mockReturnValue({
      matches: false,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
    window.matchMedia = mockMatchMedia;
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark', 'light');
  });

  it('provides default theme from system preference', () => {
    // Mock system preference for dark mode
    const mockMatchMedia = vi.fn().mockReturnValue({
      matches: true,
      media: '(prefers-color-scheme: dark)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
    window.matchMedia = mockMatchMedia;

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-display')).toHaveTextContent('dark');
  });

  it('restores theme from localStorage', () => {
    localStorage.setItem('byebut_latam_theme', 'light');

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-display')).toHaveTextContent('light');
  });

  it('sets theme to dark', () => {
    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    const setDarkButton = screen.getByTestId('set-dark');
    fireEvent.click(setDarkButton);

    expect(screen.getByTestId('theme-display')).toHaveTextContent('dark');
    expect(localStorage.getItem('byebut_latam_theme')).toBe('dark');
  });

  it('sets theme to light', () => {
    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    const setLightButton = screen.getByTestId('set-light');
    fireEvent.click(setLightButton);

    expect(screen.getByTestId('theme-display')).toHaveTextContent('light');
    expect(localStorage.getItem('byebut_latam_theme')).toBe('light');
  });

  it('toggles theme between light and dark', () => {
    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    const toggleButton = screen.getByTestId('toggle-theme');

    // Initial state should be light (mock returns matches: false)
    expect(screen.getByTestId('theme-display')).toHaveTextContent('light');

    // First toggle should switch to dark
    fireEvent.click(toggleButton);
    expect(screen.getByTestId('theme-display')).toHaveTextContent('dark');

    // Second toggle should switch back to light
    fireEvent.click(toggleButton);
    expect(screen.getByTestId('theme-display')).toHaveTextContent('light');
  });

  it('applies dark class to document root', () => {
    localStorage.setItem('byebut_latam_theme', 'dark');

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('applies light class to document root', () => {
    localStorage.setItem('byebut_latam_theme', 'light');

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains('light')).toBe(true);
  });

  it('persists theme changes to localStorage', () => {
    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>
    );

    const setDarkButton = screen.getByTestId('set-dark');
    fireEvent.click(setDarkButton);

    expect(localStorage.getItem('byebut_latam_theme')).toBe('dark');

    const setLightButton = screen.getByTestId('set-light');
    fireEvent.click(setLightButton);

    expect(localStorage.getItem('byebut_latam_theme')).toBe('light');
  });

  it('throws error when useTheme is used outside provider', () => {
    // Suppress console.error for this test
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      render(<TestComponent />);
    }).toThrow('useTheme must be used within a <ThemeProvider>');

    spy.mockRestore();
  });
});
