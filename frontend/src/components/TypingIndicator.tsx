/**
 * Subtle frosted pill shown inside Video and Text chat feeds while the stranger is typing.
 */
export function TypingIndicator() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mr-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream/90 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-xs text-ink-secondary"
    >
      <span>Stranger is typing</span>
      <span className="inline-flex gap-0.5" aria-hidden="true">
        <span className="w-1 h-1 rounded-full bg-accent-500 animate-bounce [animation-delay:-0.2s]" />
        <span className="w-1 h-1 rounded-full bg-accent-500 animate-bounce [animation-delay:-0.1s]" />
        <span className="w-1 h-1 rounded-full bg-accent-500 animate-bounce" />
      </span>
    </div>
  );
}
