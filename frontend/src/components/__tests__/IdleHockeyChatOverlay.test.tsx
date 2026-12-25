import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { IdleHockeyChatOverlay } from '../IdleHockeyChatOverlay';

describe('IdleHockeyChatOverlay', () => {
  beforeEach(() => {
    cleanup();
  });

  it('shows visible frosted overlay when idle and fades to pointer-events-none when hidden', () => {
    const onDismiss = vi.fn();
    const { getByRole, rerender } = render(
      <IdleHockeyChatOverlay visible={true} onDismissAndFocus={onDismiss} />
    );

    const overlay = getByRole('button');
    expect(overlay.className).toContain('opacity-100');
    expect(overlay.className).toContain('pointer-events-auto');
    expect(overlay.getAttribute('aria-hidden')).toBe('false');

    rerender(<IdleHockeyChatOverlay visible={false} onDismissAndFocus={onDismiss} />);
    const hiddenOverlay = getByRole('button', { hidden: true });
    expect(hiddenOverlay.className).toContain('opacity-0');
    expect(hiddenOverlay.className).toContain('pointer-events-none');
    expect(hiddenOverlay.getAttribute('aria-hidden')).toBe('true');
  });

  it('calls onDismissAndFocus cleanly on click and Enter key', () => {
    const onDismiss = vi.fn();
    const { getByRole } = render(
      <IdleHockeyChatOverlay visible={true} onDismissAndFocus={onDismiss} />
    );

    const overlay = getByRole('button');
    fireEvent.click(overlay);
    fireEvent.keyDown(overlay, { key: 'Enter' });

    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});
