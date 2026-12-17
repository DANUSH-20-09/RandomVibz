import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  RV_COLORS,
  GlassCard,
  GlassButton,
  GlassBadge,
  PageTransition,
  LoadingView,
  ErrorView,
  ErrorBoundary,
  LazyAmbientGlassScene,
  ScenicMeadowBackground,
} from '../index';

describe('RandomVibz Light 3D Glass UI System', () => {
  afterEach(() => {
    cleanup();
  });

  it('exports the mandatory cement, cream, white, and accent palette tokens', () => {
    expect(RV_COLORS.background).toBe('#E5E5E3');
    expect(RV_COLORS.cream).toBe('#F8F7F3');
    expect(RV_COLORS.surface).toBe('#FFFFFF');
    expect(RV_COLORS.surfaceSecondary).toBe('#F8F7F3');
    expect(RV_COLORS.textPrimary).toBe('#292929');
    expect(RV_COLORS.textSecondary).toBe('#6B6B68');
    expect(RV_COLORS.accent).toBe('#8B79D9');
    expect(RV_COLORS.border).toBe('rgba(255, 255, 255, 0.72)');
  });

  it('renders GlassCard variants cleanly', () => {
    const { container } = render(
      <GlassCard variant="cream" interactive data-testid="glass-card">
        Hello Glass
      </GlassCard>
    );
    const card = screen.getByTestId('glass-card');
    expect(card.textContent).toBe('Hello Glass');
    expect(card.className).toContain('glass-cream');
    expect(container.firstChild).toBeTruthy();
  });

  it('renders GlassButton with loading state and click handling', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <GlassButton variant="primary" onClick={onClick}>
        Start Chatting
      </GlassButton>
    );
    const btn = screen.getByRole('button', { name: /Start Chatting/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <GlassButton variant="primary" isLoading onClick={onClick}>
        Start Chatting
      </GlassButton>
    );
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
  });

  it('renders GlassBadge with status dot and accessible text', () => {
    render(
      <GlassBadge tone="success" dot pulseDot>
        Connected
      </GlassBadge>
    );
    expect(screen.getByText('Connected')).toBeTruthy();
  });

  it('renders LoadingView and ErrorView with retry action', () => {
    const onRetry = vi.fn();
    render(<LoadingView label="Finding match" sublabel="Global queue" />);
    expect(screen.getByRole('status').textContent).toContain('Finding match');

    render(<ErrorView title="Connection dropped" onRetry={onRetry} />);
    const retryBtn = screen.getByRole('button', { name: /Try again/i });
    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('catches child render errors inside ErrorBoundary cleanly', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Bomb(): never {
      throw new Error('Render crash');
    }

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert').textContent).toContain('Render crash');
    consoleSpy.mockRestore();
  });

  it('renders PageTransition and LazyAmbientGlassScene fallback safely on jsdom', async () => {
    Object.defineProperty(window, 'innerWidth', { writable: true, value: 390 });
    render(
      <PageTransition>
        <LazyAmbientGlassScene variant="hero" />
        <span>Landing Hero</span>
      </PageTransition>
    );
    expect(screen.getByText('Landing Hero')).toBeTruthy();
    expect(screen.getByTestId('ambient-glass-fallback')).toBeTruthy();
  });

  it('renders ScenicMeadowBackground canvas non-interactively without throwing in jsdom', () => {
    const { container } = render(<ScenicMeadowBackground />);
    const canvas = container.querySelector('canvas');
    expect(canvas).toBeTruthy();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.className).toContain('pointer-events-none');
  });
});
