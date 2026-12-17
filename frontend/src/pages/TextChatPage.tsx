import { useState, useEffect, useRef, useCallback, FormEvent } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  FastForward,
  PhoneOff,
  Flag,
  MessageSquare,
  Crown,
  Loader2,
  Shield,
} from 'lucide-react';
import { ServerMessage, TextMessage, UserProfile } from '@randomvibz/shared';
import { useAuth } from '../hooks/useAuth';
import { createAuthenticatedWebSocket } from '../utils/wsClient';
import { SafetyActionModal } from '../components/SafetyActionModal';
import { GlassCard, GlassBadge, GlassButton, PageTransition } from '../components/ui';

type ChatStatus = 'idle' | 'searching' | 'connected' | 'reconnecting' | 'ended';

interface ActiveTextSession {
  id: string;
  partner: UserProfile & { displayName?: string | null; premiumBadge?: boolean };
  messages: TextMessage[];
}

export function TextChatPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [status, setStatus] = useState<ChatStatus>(() =>
    searchParams.get('autostart') === '1' ? 'searching' : 'idle'
  );
  const [session, setSession] = useState<ActiveTextSession | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [error, setError] = useState('');
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);

  const [language, setLanguage] = useState(searchParams.get('lang') || user?.language || 'en');
  const [country, setCountry] = useState(searchParams.get('country') || '');
  const girlsOnly = searchParams.get('girlsOnly') === '1';

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const wantsQueueRef = useRef(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages]);

  const sendWs = useCallback((payload: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const handleServerMessage = useCallback((msg: ServerMessage) => {
    switch (msg.type) {
      case 'QUEUE_JOINED':
        if (msg.queueType === 'text') {
          setStatus('searching');
          setSession(null);
        }
        break;

      case 'MATCH_FOUND':
        if (msg.isVideo) return;
        wantsQueueRef.current = false;
        setSession({
          id: msg.sessionId,
          partner: {
            id: msg.partner.id,
            username: msg.partner.username,
            displayName: msg.partner.displayName,
            avatarUrl: msg.partner.avatarUrl,
            country: msg.partner.country,
            language: msg.partner.language,
            premiumBadge: msg.partner.premiumBadge,
            status: 'ONLINE',
          },
          messages: [],
        });
        setStatus('connected');
        setError('');
        break;

      case 'TEXT_MESSAGE':
        setSession((prev) =>
          prev && prev.id === msg.sessionId
            ? {
                ...prev,
                messages: [...prev.messages, { ...msg.message, sessionId: msg.sessionId }],
              }
            : prev
        );
        break;

      case 'PARTNER_DISCONNECTED':
        setStatus('ended');
        break;

      case 'SESSION_ENDED':
        setSession(null);
        setStatus('idle');
        break;

      case 'USER_BLOCKED':
        setSession(null);
        setSafetyModalOpen(false);
        setStatus('idle');
        break;

      case 'ERROR':
        setError(msg.message);
        if (msg.code === 'GIRLS_ONLY_NOT_ELIGIBLE') {
          wantsQueueRef.current = false;
          setStatus('idle');
        }
        break;
    }
  }, []);

  const connectAndJoin = useCallback(async () => {
    wantsQueueRef.current = true;

    const prefs = {
      language: language || undefined,
      country: country || undefined,
      girlsOnly: girlsOnly || undefined,
    };

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'JOIN_TEXT_QUEUE', preferences: prefs }));
      return;
    }

    try {
      const ws = await createAuthenticatedWebSocket();
      if (!mountedRef.current) {
        ws.close();
        return;
      }

      wsRef.current = ws;
      setError('');
      setStatus('searching');

      ws.onopen = () => {
        if (wantsQueueRef.current) {
          ws.send(JSON.stringify({ type: 'JOIN_TEXT_QUEUE', preferences: prefs }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ServerMessage;
          handleServerMessage(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setStatus((prev) => (prev === 'connected' ? 'reconnecting' : prev));
      };

      ws.onerror = () => {
        setError('WebSocket connection interrupted.');
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start chat connection.');
      setStatus('idle');
    }
  }, [country, girlsOnly, handleServerMessage, language]);

  useEffect(() => {
    mountedRef.current = true;
    const autostart = searchParams.get('autostart') === '1';
    const initTimer = autostart ? setTimeout(() => void connectAndJoin(), 0) : null;

    return () => {
      if (initTimer) clearTimeout(initTimer);
      mountedRef.current = false;
      const ws = wsRef.current;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
        }
        ws.close();
      }
      wsRef.current = null;
    };
    // Intentionally run once on mount/unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    const text = messageInput.trim();
    if (!text || !session || status !== 'connected') return;

    sendWs({
      type: 'TEXT_MESSAGE',
      sessionId: session.id,
      content: text,
    });
    setMessageInput('');
  };

  const handleNext = () => {
    setError('');
    setSession(null);
    setStatus('searching');
    wantsQueueRef.current = true;
    if (session?.id && wsRef.current?.readyState === WebSocket.OPEN) {
      sendWs({ type: 'NEXT_USER', sessionId: session.id });
    } else {
      void connectAndJoin();
    }
  };

  const handleEndChat = () => {
    wantsQueueRef.current = false;
    if (session?.id) {
      sendWs({ type: 'END_SESSION', sessionId: session.id });
    } else {
      sendWs({ type: 'LEAVE_QUEUE' });
    }
    setSession(null);
    setStatus('idle');
  };

  const handleBlockPartner = () => {
    if (!session) return;
    sendWs({ type: 'BLOCK_USER', targetId: session.partner.id });
    setSafetyModalOpen(false);
    setSession(null);
    setStatus('idle');
  };

  return (
    <PageTransition className="max-w-4xl mx-auto">
      <GlassCard variant="elevated" padding="none" className="overflow-hidden flex flex-col min-h-[74vh]">
        {/* Header Bar */}
        <div className="px-5 py-4 border-b border-border bg-white/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cream border border-border flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-accent-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-base sm:text-lg text-ink">
                  {session ? session.partner.displayName || session.partner.username : 'Random Text Chat'}
                </h1>
                {session?.partner.premiumBadge && (
                  <GlassBadge tone="accent">
                    <Crown className="w-3 h-3" /> Plus
                  </GlassBadge>
                )}
              </div>
              <p className="text-xs text-ink-secondary">
                {session
                  ? `@${session.partner.username} · ${session.partner.language.toUpperCase()}${session.partner.country ? ` · ${session.partner.country}` : ''}`
                  : 'One-to-one isolated real-time messaging'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GlassBadge
              tone={
                status === 'connected'
                  ? 'success'
                  : status === 'searching' || status === 'reconnecting'
                  ? 'accent'
                  : status === 'ended'
                  ? 'warning'
                  : 'neutral'
              }
              dot
              pulseDot={status === 'searching' || status === 'connected'}
            >
              {status === 'idle' && 'Ready'}
              {status === 'searching' && 'Searching…'}
              {status === 'connected' && 'Connected'}
              {status === 'reconnecting' && 'Reconnecting'}
              {status === 'ended' && 'Partner Left'}
            </GlassBadge>

            {session && (
              <>
                <GlassButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setSafetyModalOpen(true)}
                  leftIcon={<Flag className="w-3.5 h-3.5 text-red-600" />}
                >
                  Report
                </GlassButton>
                <GlassButton
                  variant="primary"
                  size="sm"
                  onClick={handleNext}
                  leftIcon={<FastForward className="w-3.5 h-3.5" />}
                >
                  Next
                </GlassButton>
                <GlassButton
                  variant="danger"
                  size="sm"
                  onClick={handleEndChat}
                  leftIcon={<PhoneOff className="w-3.5 h-3.5" />}
                >
                  End
                </GlassButton>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Body */}
        {status === 'idle' && !session && (
          <div className="flex-1 p-6 sm:p-10 flex flex-col items-center justify-center text-center space-y-6">
            <div className="max-w-md w-full space-y-4">
              <h2 className="font-display text-2xl font-bold text-ink">Ready to match for Text Chat</h2>
              <p className="text-sm text-ink-secondary">
                No file uploads or automated bots. Every session connects two live RandomVibz members.
              </p>

              <div className="grid grid-cols-2 gap-3 text-left">
                <div>
                  <label htmlFor="text-lang" className="label">Language</label>
                  <select
                    id="text-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="input py-2.5 text-sm"
                  >
                    <option value="">Global</option>
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                    <option value="ta">Tamil</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="text-country" className="label">Region</label>
                  <select
                    id="text-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="input py-2.5 text-sm"
                  >
                    <option value="">Global (Any)</option>
                    <option value="IN">India</option>
                    <option value="US">United States</option>
                    <option value="GB">UK</option>
                    <option value="CA">Canada</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <GlassButton variant="primary" size="lg" onClick={connectAndJoin}>
                  Find Text Match
                </GlassButton>
                <Link to="/match" className="btn-secondary px-5 py-3 text-sm">
                  Switch Mode
                </Link>
              </div>
            </div>
          </div>
        )}

        {status === 'searching' && (
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center space-y-5">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-accent-200 animate-ping opacity-50" />
              <div className="w-16 h-16 rounded-3xl bg-white border border-border shadow-glass flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-accent-600 animate-spin" />
              </div>
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-ink">
                Finding a live text partner…
              </h2>
              <p className="text-xs text-ink-secondary">
                Waiting in isolated Text Queue ({language ? language.toUpperCase() : 'Global'}).
              </p>
            </div>
            <GlassButton variant="secondary" onClick={handleEndChat}>
              Cancel Search
            </GlassButton>
          </div>
        )}

        {session && (
          <>
            {/* Message Thread */}
            <div className="flex-1 p-5 space-y-3 overflow-y-auto bg-cement-50/50 flex flex-col">
              <div className="mx-auto my-2 px-3.5 py-1.5 rounded-full bg-cream border border-border text-[11px] text-ink-secondary inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-accent-600" />
                <span>Connected to {session.partner.displayName || session.partner.username}. Keep chats respectful.</span>
              </div>

              {session.messages.map((msg) => {
                const isOwn = msg.senderId === user?.id;
                return (
                  <div key={msg.id} className={isOwn ? 'chat-message-own' : 'chat-message-other'}>
                    <p className="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
                    <p
                      className={`mt-1 text-[10px] ${
                        isOwn ? 'text-white/80 text-right' : 'text-ink-secondary'
                      }`}
                    >
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                );
              })}

              {status === 'ended' && (
                <div className="mx-auto my-4 p-4 rounded-2xl glass text-center space-y-3 max-w-sm">
                  <p className="text-sm font-semibold text-ink">Your partner left the chat.</p>
                  <GlassButton variant="primary" size="sm" onClick={handleNext}>
                    Find Next Person
                  </GlassButton>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-4 border-t border-border bg-white/85 flex items-center gap-3"
            >
              <input
                type="text"
                maxLength={5000}
                disabled={status !== 'connected'}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={
                  status === 'connected'
                    ? 'Write a message…'
                    : 'Conversation ended — click Next to continue'
                }
                className="input py-2.5 flex-1"
              />
              <GlassButton
                type="submit"
                variant="primary"
                disabled={status !== 'connected' || !messageInput.trim()}
                rightIcon={<Send className="w-4 h-4" />}
              >
                Send
              </GlassButton>
            </form>
          </>
        )}
      </GlassCard>

      {session && (
        <SafetyActionModal
          isOpen={safetyModalOpen}
          targetId={session.partner.id}
          targetName={session.partner.displayName || session.partner.username}
          onClose={() => setSafetyModalOpen(false)}
          onBlocked={handleBlockPartner}
        />
      )}
    </PageTransition>
  );
}
