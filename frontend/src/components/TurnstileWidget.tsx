import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      size?: 'normal' | 'compact' | 'flexible';
      appearance?: 'always' | 'execute' | 'interaction-only';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptLoaderPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptLoaderPromise) return scriptLoaderPromise;

  scriptLoaderPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-rv-turnstile="true"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed loading Turnstile script')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.rvTurnstile = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoaderPromise = null;
      reject(new Error('Unable to load Cloudflare Turnstile check'));
    };
    document.head.appendChild(script);
  });

  return scriptLoaderPromise;
}

export interface TurnstileWidgetProps {
  onToken: (token: string | null) => void;
  appearance?: 'always' | 'interaction-only';
  size?: 'normal' | 'compact' | 'flexible';
  resetKey?: number | string;
  className?: string;
}

/**
 * Theme-matched Cloudflare Turnstile human verification widget.
 * Supports invisible/interaction-only mode for guest chats and explicit mode for Mail ID / Plus checkout.
 */
export function TurnstileWidget({
  onToken,
  appearance = 'interaction-only',
  size = 'flexible',
  resetKey = 0,
  className = '',
}: TurnstileWidgetProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  const siteKey = (
    import.meta.env.VITE_CLOUDFLARE_TURNSTILE_SITE_KEY as string | undefined
  )?.trim();

  const [widgetError, setWidgetError] = useState<string | null>(null);

  useEffect(() => {
    if (!siteKey) {
      if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
        onTokenRef.current('dev-turnstile-token');
      } else {
        onTokenRef.current(null);
      }
      return;
    }

    let cancelled = false;
    onTokenRef.current(null);

    void loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        setWidgetError(null);
        if (widgetIdRef.current) {
          try {
            window.turnstile.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: theme === 'dark' ? 'dark' : 'light',
          appearance,
          size,
          callback: (token: string) => {
            setWidgetError(null);
            onTokenRef.current(token);
          },
          'expired-callback': () => {
            onTokenRef.current(null);
          },
          'error-callback': () => {
            setWidgetError('Human verification challenge could not complete. Retry below.');
            onTokenRef.current(null);
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setWidgetError('Could not load human verification widget. Check network blockers.');
          onTokenRef.current(null);
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [appearance, resetKey, siteKey, size, theme]);

  if (!siteKey) {
    if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
      return null;
    }
    return (
      <div
        className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-500/35 text-[11px] text-amber-800 dark:text-amber-200 ${className}`}
      >
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>Cloudflare Turnstile site key missing (`VITE_CLOUDFLARE_TURNSTILE_SITE_KEY`).</span>
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center gap-1 ${className}`}>
      <div ref={containerRef} className="min-h-[2px]" />
      {widgetError && (
        <p className="text-[11px] text-rose-600 dark:text-rose-400 text-center">{widgetError}</p>
      )}
    </div>
  );
}
