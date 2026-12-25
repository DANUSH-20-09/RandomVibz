import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import { IdleHockeyChatOverlay } from '../IdleHockeyChatOverlay';

describe('IdleHockeyChatOverlay (5.5s slow-freeze & instant wake)', () => {
  beforeEach(() => {
    cleanup();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays hidden initially and slowly freezes in only after 5.5s of inactivity', () => {
    const onDismiss = vi.fn();
    const { getByRole, rerender } = render(
      <IdleHockeyChatOverlay eligible={true} activityTick={0} onDismissAndFocus={onDismiss} />
    );

    const hiddenAtStart = getByRole('button', { hidden: true });
    expect(hiddenAtStart.className).toContain('opacity-0');
    expect(hiddenAtStart.className).toContain('pointer-events-none');
    expect(hiddenAtStart.className).toContain('backdrop-blur-[5px]');

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(getByRole('button', { hidden: true }).className).toContain('opacity-0');

    act(() => {
      vi.advanceTimersByTime(600);
    });
    const visibleOverlay = getByRole('button');
    expect(visibleOverlay.className).toContain('opacity-100');
    expect(visibleOverlay.className).toContain('duration-[2000ms]');
    expect(visibleOverlay.className).toContain('pointer-events-auto');

    // Waking via eligible={false} fades out cleanly over 200ms
    rerender(
      <IdleHockeyChatOverlay eligible={false} activityTick={0} onDismissAndFocus={onDismiss} />
    );
    const wokenOverlay = getByRole('button', { hidden: true });
    expect(wokenOverlay.className).toContain('opacity-0');
    expect(wokenOverlay.className).toContain('duration-200');
  });

  it('resets 5.5s timer on activityTick / keydown and wakes on click', () => {
    const onDismiss = vi.fn();
    const { getByRole, rerender } = render(
      <IdleHockeyChatOverlay eligible={true} activityTick={0} onDismissAndFocus={onDismiss} />
    );

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(getByRole('button', { hidden: true }).className).toContain('opacity-0');

    // New message / activity resets countdown back to 5.5s
    rerender(
      <IdleHockeyChatOverlay eligible={true} activityTick={1} onDismissAndFocus={onDismiss} />
    );

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(getByRole('button', { hidden: true }).className).toContain('opacity-0');

    act(() => {
      vi.advanceTimersByTime(1600);
    });
    const shown = getByRole('button');
    expect(shown.className).toContain('opacity-100');

    fireEvent.click(shown);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(getByRole('button', { hidden: true }).className).toContain('opacity-0');
  });
});
