import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ThemeProvider, useTheme, THEME_STORAGE_KEY } from '../useTheme';

function ThemeHarness() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <button
        type="button"
        aria-label="Switch between light and dark theme"
        aria-pressed={theme === 'dark'}
        onClick={toggleTheme}
      >
        Toggle
      </button>
    </div>
  );
}

describe('useTheme + ThemeProvider', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    cleanup();
    storageMap.clear();
    vi.mocked(window.localStorage.getItem).mockImplementation((key: string) => storageMap.get(key) ?? null);
    vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
      storageMap.set(key, String(value));
    });
    vi.mocked(window.localStorage.removeItem).mockImplementation((key: string) => {
      storageMap.delete(key);
    });
    vi.mocked(window.localStorage.clear).mockImplementation(() => {
      storageMap.clear();
    });
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    vi.mocked(window.localStorage.getItem).mockReset();
    vi.mocked(window.localStorage.setItem).mockReset();
    vi.mocked(window.localStorage.removeItem).mockReset();
    vi.mocked(window.localStorage.clear).mockReset();
  });

  it('defaults to light theme and toggles smoothly with DOM & localStorage sync', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const btn = screen.getByRole('button', { name: /Switch between light and dark theme/i });
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(btn);

    expect(screen.getByTestId('current-theme').textContent).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('restores saved dark theme from localStorage on mount', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
