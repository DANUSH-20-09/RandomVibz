import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { apiUrl } from '../utils/api';

interface GoogleAccountsId {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
  }) => void;
  renderButton: (
    element: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      shape?: 'rectangular' | 'pill';
      text?: 'signin_with' | 'signup_with' | 'continue_with';
      width?: number;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode?: 'signin' | 'signup';
  hideWhenUnconfigured?: boolean;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

export function GoogleSignInButton({
  mode = 'signin',
  hideWhenUnconfigured = false,
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const { googleLogin } = useAuth();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [configState, setConfigState] = useState<{
    loading: boolean;
    configured: boolean;
    clientId: string | null;
    error: string | null;
  }>({ loading: true, configured: false, clientId: null, error: null });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/api/auth/config'), { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setConfigState({
          loading: false,
          configured: Boolean(data?.data?.googleConfigured && data?.data?.googleClientId),
          clientId: data?.data?.googleClientId ?? null,
          error: null,
        });
      })
      .catch(() => {
        if (!active) return;
        setConfigState({
          loading: false,
          configured: false,
          clientId: null,
          error: 'Unable to check Google OAuth configuration from server.',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!configState.configured || !configState.clientId || !containerRef.current) return;

    const initButton = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !containerRef.current || !configState.clientId) return;

      containerRef.current.innerHTML = '';
      gsi.initialize({
        client_id: configState.clientId,
        callback: async (response) => {
          if (!response.credential) {
            onError?.('Google did not return a credential token.');
            return;
          }
          setSubmitting(true);
          try {
            await googleLogin(response.credential);
            onSuccess?.();
          } catch (err) {
            onError?.(err instanceof Error ? err.message : 'Google authentication failed.');
          } finally {
            setSubmitting(false);
          }
        },
      });

      gsi.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        width: 320,
      });
    };

    if (window.google?.accounts?.id) {
      initButton();
      return;
    }

    const scriptId = 'google-identity-services';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    script.addEventListener('load', initButton);
    return () => {
      script?.removeEventListener('load', initButton);
    };
  }, [configState.configured, configState.clientId, googleLogin, mode, onError, onSuccess]);

  if (configState.loading || submitting) {
    if (hideWhenUnconfigured && configState.loading) {
      return null;
    }
    return (
      <div className="flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl bg-surface-secondary dark:bg-slate-800/80 border border-border text-sm text-ink-secondary">
        <Loader2 className="w-4 h-4 animate-spin text-accent-600 dark:text-accent-400" />
        <span>{submitting ? 'Signing in with Google…' : 'Loading Google Sign-In…'}</span>
      </div>
    );
  }

  if (!configState.configured) {
    if (hideWhenUnconfigured) {
      return null;
    }
    return (
      <div className="rounded-2xl bg-cream dark:bg-slate-800/80 border border-border p-4 text-left space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldAlert className="w-4 h-4 text-accent-600 dark:text-accent-400 shrink-0" />
          <span>Google OAuth Client ID Required</span>
        </div>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {configState.error ||
            'Google-only authentication is enforced. Configure a valid GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the backend environment to enable live Continue with Google sign-in.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={containerRef} className="min-h-[44px] flex items-center justify-center" />
    </div>
  );
}
