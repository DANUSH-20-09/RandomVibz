import { useState, useEffect, useRef, useCallback, FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Send,
  Play,
  SkipForward,
  Square,
  PhoneOff,
  Flag,
  Ban,
  Globe,
  Tag,
  X,
  Zap,
  Sparkles,
  SlidersHorizontal,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTypingIndicator } from '../hooks/useTypingIndicator';
import { connectChatWebSocketWithGuestFallback } from '../utils/wsClient';
import { setStoredAccessToken } from '../utils/api';
import { SafetyActionModal } from '../components/SafetyActionModal';
import { TypingIndicator } from '../components/TypingIndicator';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { IdleHockeyChatOverlay } from '../components/IdleHockeyChatOverlay';
import { PageTransition, cn } from '../components/ui';
import type { ServerMessage } from '@randomvibz/shared';

type ChatState = 'idle' | 'connecting_ws' | 'queued' | 'connected' | 'partner_disconnected';

interface PartnerInfo {
  id: string;
  username: string;
  displayName?: string | null;
  country: string | null;
  countryName?: string | null;
  flag?: string | null;
  language: string;
  premiumBadge?: boolean;
}

interface TextMessageItem {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
  isSystem?: boolean;
}

const LANGUAGE_OPTIONS = [
  { code: '', label: 'Global Queue (Any)' },
  { code: 'en', label: 'English' },
  { code: 'te', label: 'Telugu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'bn', label: 'Bengali' },
  { code: 'mr', label: 'Marathi' },
  { code: 'ur', label: 'Urdu' },
  { code: 'es', label: 'Spanish' },
];

export function TextChatPage() {
  const {
    user,
    isAuthenticated,
    isPlusActive,
    isMembershipSession,
    hasLegacyNonGuestSession,
    startGuestSession,
    switchToAnonymousGuest,
  } = useAuth();
  const [searchParams] = useSearchParams();

  const initialLang = searchParams.get('lang') ?? user?.language ?? '';
  const initialInterests = (searchParams.get('interests') || '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 10);
  const wantsAutoStart = searchParams.get('autostart') === '1';

  const [chatState, setChatState] = useState<ChatState>('idle');
  const chatStateRef = useRef<ChatState>('idle');
  const updateChatState = useCallback((next: ChatState) => {
    chatStateRef.current = next;
    setChatState(next);
  }, []);

  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  const [language, setLanguage] = useState<string>(initialLang);
  const [interests, setInterests] = useState<string[]>(initialInterests);
  const [tagDraft, setTagDraft] = useState('');
  const [girlsOnly, setGirlsOnly] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  const [messages, setMessages] = useState<TextMessageItem[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const [hockeyDismissed, setHockeyDismissed] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [isStartingGuest, setIsStartingGuest] = useState(false);
  const [isNextPending, setIsNextPending] = useState(false);
  const [queueReason, setQueueReason] = useState<'initial' | 'next' | 'partner_skipped' | 'partner_disconnected'>('initial');
  const [callEndedNotice, setCallEndedNotice] = useState(false);
  const [guestAdultChecked, setGuestAdultChecked] = useState(Boolean(user?.isAdult));
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const turnstileTokenRef = useRef<string | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [socketUserId, setSocketUserId] = useState<string | null>(null);
  const socketUserIdRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const nextPendingRef = useRef(false);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasActiveSessionRef = useRef(false);
  const {
    partnerTyping,
    setPartnerTyping,
    sendTyping,
    notifyInputChange,
    resetTyping,
  } = useTypingIndicator(wsRef, sessionIdRef);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const autoStartTriggeredRef = useRef(false);

  const languageRef = useRef(language);
  const interestsRef = useRef(interests);
  const girlsOnlyRef = useRef(girlsOnly);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    interestsRef.current = interests;
  }, [interests]);
  useEffect(() => {
    girlsOnlyRef.current = girlsOnly;
  }, [girlsOnly]);

  const appendSystemMessage = useCallback((text: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: 'system',
        content: text,
        createdAt: new Date().toISOString(),
        isSystem: true,
      },
    ]);
  }, []);

  useEffect(() => {
    if (feedContainerRef.current && (messages.length > 0 || partnerTyping)) {
      feedContainerRef.current.scrollTop = feedContainerRef.current.scrollHeight;
    }
  }, [messages, partnerTyping]);

  const buildPreferences = useCallback(
    (langOverride?: string, interestsOverride?: string[], girlsOnlyOverride?: boolean) => {
      const lang = langOverride !== undefined ? langOverride : languageRef.current;
      const tags = interestsOverride !== undefined ? interestsOverride : interestsRef.current;
      const girls = girlsOnlyOverride !== undefined ? girlsOnlyOverride : girlsOnlyRef.current;
      return {
        ...(lang ? { language: lang } : {}),
        ...(tags.length > 0 ? { interests: tags } : {}),
        ...(girls ? { girlsOnly: true } : {}),
      };
    },
    []
  );

  const sendJoinTextQueue = useCallback(
    (socket: WebSocket, prefsOverride?: ReturnType<typeof buildPreferences>) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(
        JSON.stringify({
          type: 'JOIN_TEXT_QUEUE',
          preferences: prefsOverride ?? buildPreferences(),
        })
      );
    },
    [buildPreferences]
  );

  const syncLiveQueueIfSearching = useCallback(
    (nextLang?: string, nextInterests?: string[], nextGirls?: boolean) => {
      if (chatStateRef.current === 'queued' && wsRef.current?.readyState === WebSocket.OPEN) {
        sendJoinTextQueue(wsRef.current, buildPreferences(nextLang, nextInterests, nextGirls));
      }
    },
    [buildPreferences, sendJoinTextQueue]
  );

  const clearNextPending = useCallback(() => {
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    nextPendingRef.current = false;
    setIsNextPending(false);
  }, []);

  const connectAndQueue = useCallback(async () => {
    setWsError(null);
    setCallEndedNotice(false);
    setQueueReason('initial');
    clearNextPending();

    const shouldVerifyAsGuest =
      !isAuthenticated ||
      !user?.isAdult ||
      (!user?.username?.startsWith('guest_') && !isPlusActive && !isMembershipSession);
    let preloadedWsToken: string | undefined;
    if (shouldVerifyAsGuest) {
      if (!guestAdultChecked && !wantsAutoStart) {
        setWsError('Please confirm you are 18+ before starting.');
        return;
      }
      setIsStartingGuest(true);
      try {
        const guestSession = await startGuestSession({
          confirmAdult: true,
          acceptTerms: true,
          language: languageRef.current || 'en',
          turnstileToken: turnstileTokenRef.current || undefined,
        });
        preloadedWsToken = guestSession.wsToken;
      } catch (err) {
        const code = (err as Error & { code?: string })?.code;
        if (
          code === 'TURNSTILE_REQUIRED' ||
          code === 'TURNSTILE_FAILED' ||
          code === 'TURNSTILE_NOT_CONFIGURED' ||
          code === 'RATE_LIMIT_EXCEEDED'
        ) {
          setIsStartingGuest(false);
          setTurnstileResetKey((k) => k + 1);
          setWsError(err instanceof Error ? err.message : 'Please complete the human check first.');
          return;
        }
        // Fallback smoothly if endpoint is transiently waking
      }
      setIsStartingGuest(false);
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      sessionIdRef.current = null;
      setSessionId(null);
      setPartner(null);
      setMessages([]);
      updateChatState('queued');
      sendJoinTextQueue(wsRef.current);
      return;
    }

    updateChatState('connecting_ws');
    try {
      const ws = await connectChatWebSocketWithGuestFallback({
        preloadedWsToken,
        canUseGuestFallback:
          !user?.email || user.username.startsWith('guest_') || (!isPlusActive && !isMembershipSession),
        language: languageRef.current || 'en',
        createGuestSession: () =>
          startGuestSession({
            confirmAdult: true,
            acceptTerms: true,
            language: languageRef.current || 'en',
            turnstileToken: turnstileTokenRef.current || undefined,
          }),
      });
      wsRef.current = ws;

      ws.onopen = () => {
        setWsError(null);
        updateChatState('queued');
        sendJoinTextQueue(ws);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerMessage;
          switch (msg.type) {
            case 'HEARTBEAT_ACK':
              if (msg.selfUserId) {
                socketUserIdRef.current = msg.selfUserId;
                setSocketUserId(msg.selfUserId);
              }
              if (msg.guestToken) {
                setStoredAccessToken(msg.guestToken);
              }
              break;

            case 'QUEUE_JOINED':
              clearNextPending();
              if (msg.reason) {
                setQueueReason(msg.reason);
              }
              updateChatState('queued');
              break;

            case 'MATCH_FOUND': {
              clearNextPending();
              setCallEndedNotice(false);
              setHockeyDismissed(false);
              hasActiveSessionRef.current = true;
              sessionIdRef.current = msg.sessionId;
              setSessionId(msg.sessionId);
              setPartner(msg.partner);
              setMessages([]);
              resetTyping();
              updateChatState('connected');
              const locationLabel = msg.partner.countryName
                ? ` · ${msg.partner.flag ? `${msg.partner.flag} ` : ''}${msg.partner.countryName}`
                : msg.partner.country
                  ? ` · ${msg.partner.flag ? `${msg.partner.flag} ` : ''}${msg.partner.country}`
                  : '';
              appendSystemMessage(`• You're now chatting with someone new${locationLabel}`);
              break;
            }

            case 'TEXT_MESSAGE': {
              if (msg.sessionId !== sessionIdRef.current) return;
              const ownId = user?.id || socketUserIdRef.current;
              if (!ownId || msg.message.senderId !== ownId) {
                setPartnerTyping(false);
              }
              setMessages((prev) => {
                if (prev.some((m) => m.id === msg.message.id)) return prev;
                return [...prev, msg.message];
              });
              break;
            }

            case 'PARTNER_TYPING': {
              if (msg.sessionId !== sessionIdRef.current) return;
              setPartnerTyping(Boolean(msg.isTyping));
              break;
            }

            case 'PARTNER_DISCONNECTED': {
              clearNextPending();
              resetTyping();
              setChatInputFocused(false);
              setHockeyDismissed(false);
              hasActiveSessionRef.current = false;
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              if (msg.requeued) {
                setMessages([]);
                setQueueReason(msg.reason === 'next' ? 'partner_skipped' : 'partner_disconnected');
                updateChatState('queued');
                appendSystemMessage('Stranger disconnected. Finding a new stranger...');
              } else {
                updateChatState('partner_disconnected');
                appendSystemMessage('Stranger disconnected. Press Start (Esc) for someone new.');
              }
              break;
            }

            case 'SESSION_ENDED': {
              clearNextPending();
              const hadSession = hasActiveSessionRef.current;
              hasActiveSessionRef.current = false;
              resetTyping();
              setChatInputFocused(false);
              setHockeyDismissed(false);
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              if (chatStateRef.current !== 'queued') {
                if (hadSession) {
                  setCallEndedNotice(true);
                  appendSystemMessage('Chat ended — stranger left the chat.');
                }
                updateChatState('idle');
              }
              break;
            }

            case 'USER_BLOCKED': {
              hasActiveSessionRef.current = false;
              resetTyping();
              setChatInputFocused(false);
              setHockeyDismissed(false);
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              updateChatState('idle');
              appendSystemMessage('User blocked. They will never be matched with you again.');
              break;
            }

            case 'ERROR': {
              if (msg.code === 'UNAUTHORIZED' || /authentication required/i.test(msg.message)) {
                void startGuestSession({
                  confirmAdult: true,
                  acceptTerms: true,
                  language: languageRef.current || 'en',
                }).catch(() => {});
                break;
              }
              if (
                msg.code === 'INVALID_MESSAGE' ||
                msg.code === 'RATE_LIMITED' ||
                msg.code === 'INVALID_VISION_TOGGLE' ||
                /invalid message payload/i.test(msg.message)
              ) {
                console.warn('[RandomVibz WS]', msg.code, msg.message);
                break;
              }
              setWsError(msg.message);
              if (msg.code === 'CHAT_MODERATION_WARNING') {
                appendSystemMessage(msg.message);
              } else if (msg.code === 'SESSION_REPLACED' || msg.code === 'USER_TEMP_BANNED') {
                updateChatState('idle');
              }
              break;
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setWsError('Could not connect to the real-time chat server.');
        updateChatState('idle');
      };

      ws.onclose = () => {
        wsRef.current = null;
        clearNextPending();
        if (chatStateRef.current !== 'idle' && chatStateRef.current !== 'partner_disconnected') {
          sessionIdRef.current = null;
          setSessionId(null);
          setPartner(null);
          updateChatState('idle');
        }
      };
    } catch (err) {
      clearNextPending();
      const rawMessage = err instanceof Error ? err.message : '';
      setWsError(
        /authentication required/i.test(rawMessage)
          ? 'Could not reach the real-time server cleanly. Tap Start to retry.'
          : rawMessage || 'Unable to establish WebSocket connection.'
      );
      updateChatState('idle');
    }
  }, [
    appendSystemMessage,
    clearNextPending,
    guestAdultChecked,
    isAuthenticated,
    isMembershipSession,
    isPlusActive,
    resetTyping,
    sendJoinTextQueue,
    setPartnerTyping,
    startGuestSession,
    updateChatState,
    user,
    wantsAutoStart,
  ]);

  const handleNext = useCallback(() => {
    if (nextPendingRef.current) return;
    nextPendingRef.current = true;
    setIsNextPending(true);
    nextTimerRef.current = setTimeout(() => {
      nextPendingRef.current = false;
      setIsNextPending(false);
      nextTimerRef.current = null;
    }, 1200);

    resetTyping();
    hasActiveSessionRef.current = false;
    const curSession = sessionIdRef.current;
    sessionIdRef.current = null;
    setSessionId(null);
    setPartner(null);
    setMessages([]);
    setCallEndedNotice(false);
    setQueueReason('next');
    updateChatState('queued');
    appendSystemMessage('Finding a new stranger...');

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (curSession) {
        wsRef.current.send(
          JSON.stringify({
            type: 'NEXT_USER',
            sessionId: curSession,
            preferences: buildPreferences(),
          })
        );
      } else {
        sendJoinTextQueue(wsRef.current);
      }
    } else {
      clearNextPending();
      void connectAndQueue();
    }
  }, [appendSystemMessage, buildPreferences, clearNextPending, connectAndQueue, resetTyping, sendJoinTextQueue, updateChatState]);

  const handleEndChat = useCallback(() => {
    clearNextPending();
    resetTyping();
    setChatInputFocused(false);
    setHockeyDismissed(false);
    hasActiveSessionRef.current = false;
    const curSession = sessionIdRef.current;
    sessionIdRef.current = null;
    setSessionId(null);
    setPartner(null);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (curSession) {
        wsRef.current.send(JSON.stringify({ type: 'END_SESSION', sessionId: curSession }));
      } else {
        wsRef.current.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
      }
    }
    setCallEndedNotice(true);
    updateChatState('idle');
    appendSystemMessage('Call ended. Press Start (Esc) whenever you are ready to match again.');
  }, [appendSystemMessage, clearNextPending, resetTyping, updateChatState]);

  const handlePrimaryEscAction = useCallback(() => {
    const cur = chatStateRef.current;
    if (cur === 'idle' || cur === 'partner_disconnected') {
      void connectAndQueue();
    } else if (cur === 'queued' || cur === 'connecting_ws') {
      handleEndChat();
    } else if (cur === 'connected') {
      handleNext();
    }
  }, [connectAndQueue, handleEndChat, handleNext]);

  // Mount autostart handler wrapped cleanly in setTimeout to obey StrictMode & ESLint hook rules
  useEffect(() => {
    const timer = setTimeout(() => {
      if (wantsAutoStart && !autoStartTriggeredRef.current) {
        autoStartTriggeredRef.current = true;
        void connectAndQueue();
      }
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Unmount socket teardown ONLY (`[]`)
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          if (sessionIdRef.current) {
            wsRef.current.send(JSON.stringify({ type: 'END_SESSION', sessionId: sessionIdRef.current }));
          } else {
            wsRef.current.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
          }
        }
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (reportModalOpen) {
        setReportModalOpen(false);
        return;
      }
      if (filterOpen) {
        setFilterOpen(false);
        return;
      }
      e.preventDefault();
      handlePrimaryEscAction();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filterOpen, handlePrimaryEscAction, reportModalOpen]);

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || !sessionId || wsRef.current?.readyState !== WebSocket.OPEN) return;

    sendTyping(false);
    wsRef.current.send(
      JSON.stringify({
        type: 'TEXT_MESSAGE',
        sessionId,
        content: trimmed,
      })
    );
    setMessageInput('');
  };

  const handleBlockPartner = () => {
    if (!partner || wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'BLOCK_USER', targetId: partner.id }));
    sessionIdRef.current = null;
    setSessionId(null);
    setPartner(null);
    updateChatState('idle');
  };

  const handleLanguageChange = (nextLang: string) => {
    languageRef.current = nextLang;
    setLanguage(nextLang);
    syncLiveQueueIfSearching(nextLang, undefined, undefined);
  };

  const addInterest = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_ -]/g, '');
    if (!clean) return;
    setInterests((prev) => {
      if (prev.includes(clean) || prev.length >= 10) return prev;
      const updated = [...prev, clean];
      interestsRef.current = updated;
      syncLiveQueueIfSearching(undefined, updated, undefined);
      return updated;
    });
  };

  const removeInterest = (tag: string) => {
    setInterests((prev) => {
      const updated = prev.filter((t) => t !== tag);
      interestsRef.current = updated;
      syncLiveQueueIfSearching(undefined, updated, undefined);
      return updated;
    });
  };

  const handleGirlsOnlyChange = (nextVal: boolean) => {
    girlsOnlyRef.current = nextVal;
    setGirlsOnly(nextVal);
    syncLiveQueueIfSearching(undefined, undefined, nextVal);
  };

  const handleTagKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addInterest(tagDraft);
      setTagDraft('');
    }
  };

  const statusHeadline = (() => {
    if (wsError) return wsError;
    switch (chatState) {
      case 'connecting_ws':
        return 'Connecting...';
      case 'queued':
        if (queueReason === 'partner_skipped' || queueReason === 'partner_disconnected') {
          return 'Stranger disconnected — Finding a new stranger...';
        }
        if (queueReason === 'next') {
          return 'Finding a new stranger...';
        }
        return language
          ? `Finding a ${LANGUAGE_OPTIONS.find((l) => l.code === language)?.label || language} stranger...`
          : 'Finding a new stranger...';
      case 'connected':
        return `Connected — Stranger connected (${partner?.displayName || partner?.username || 'Stranger'})`;
      case 'partner_disconnected':
        return 'Stranger disconnected. Press Start (Esc) for someone new.';
      default:
        return callEndedNotice
          ? 'Call ended — press Start (Esc) to match again.'
          : 'Press Start (or Esc) to begin a private one-to-one text chat.';
    }
  })();

  const currentLangLabel = LANGUAGE_OPTIONS.find((l) => l.code === language)?.label || 'Global Queue';

  return (
    <PageTransition className="flex-1 min-h-0 flex flex-col w-full max-w-5xl mx-auto px-3 sm:px-6 pb-2">
      <div className="flex-1 min-h-0 frosted-chat-portal flex flex-col overflow-hidden">
        {/* Header Bar: Connection Status, Rules, Safety Actions */}
        <div className="p-4 sm:p-5 border-b border-white/65 dark:border-white/10 bg-white/35 dark:bg-slate-900/35 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-accent-600 dark:text-accent-400" />
              <span
                className={cn(
                  'font-display font-bold text-sm sm:text-base',
                  wsError ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
                )}
              >
                {statusHeadline}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="px-1.5 py-0.5 rounded bg-accent-600 text-white text-[10px] font-extrabold">
                18+
              </span>
              <span>Text-only session &bull; No file uploads &bull; No nudity or harassment</span>
              {(partner?.countryName || partner?.country) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/70 dark:bg-slate-800/80 text-ink border border-white/70 dark:border-white/15 text-[11px] font-medium">
                  {partner.flag ? <span>{partner.flag}</span> : null}
                  <span>{partner.countryName || partner.country}</span>
                </span>
              )}
              {partner?.premiumBadge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 text-[11px] font-semibold">
                  <Sparkles className="w-3 h-3" /> Plus Member
                </span>
              )}
            </div>
          </div>

          {partner && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBlockPartner}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/75 hover:bg-rose-100 dark:hover:bg-rose-900/75 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold transition-colors"
              >
                <Ban className="w-3.5 h-3.5" /> Block
              </button>
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/75 hover:bg-amber-100 dark:hover:bg-amber-900/75 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/35 text-xs font-semibold transition-colors"
              >
                <Flag className="w-3.5 h-3.5" /> Report
              </button>
            </div>
          )}
        </div>

        {/* Legacy non-Plus session switch option */}
        {hasLegacyNonGuestSession && (
          <div className="px-4 py-2 bg-amber-50/90 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shrink-0">
            <span>Old Mail session active ({user?.displayName || user?.username}). Free chat uses anonymous guest verification.</span>
            <button
              type="button"
              onClick={() => void switchToAnonymousGuest()}
              className="font-semibold underline shrink-0"
            >
              Log out / Switch to Anonymous Guest
            </button>
          </div>
        )}

        {/* Direct-Entry Inline 18+ + Cloudflare Turnstile Gate when running Turnstile-only guest flow */}
        {(!isAuthenticated ||
          !user?.isAdult ||
          (!user?.username?.startsWith('guest_') && !isPlusActive && !isMembershipSession)) && (
          <div className="px-4 py-2.5 bg-white/40 dark:bg-slate-900/40 border-b border-white/65 dark:border-white/10 space-y-2 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={guestAdultChecked}
                onChange={(e) => setGuestAdultChecked(e.target.checked)}
                className="rounded border-border-subtle text-accent-500 focus:ring-accent-500"
              />
              <span>
                I confirm I am 18 or older and accept the{' '}
                <Link to="/terms" className="underline text-accent-600 dark:text-accent-300 font-semibold">
                  Terms &amp; Guidelines
                </Link>
              </span>
            </label>
            <TurnstileWidget
              appearance="always"
              size="compact"
              resetKey={turnstileResetKey}
              onToken={(tok) => {
                turnstileTokenRef.current = tok;
              }}
            />
          </div>
        )}

        {/* Messages Feed */}
        <div ref={feedContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-transparent">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2">
              {chatState === 'queued' || chatState === 'connecting_ws' ? (
                <>
                  <Loader2 className="w-7 h-7 text-accent-600 dark:text-accent-400 animate-spin" />
                  <p className="text-sm font-medium text-ink">{statusHeadline}</p>
                  {interests.length > 0 && (
                    <p className="text-xs text-ink-secondary">
                      Matching interests: {interests.join(', ')}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="font-display font-semibold text-ink">
                    Ready for real-time text chat
                  </p>
                  <p className="text-xs text-ink-secondary max-w-sm">
                    Press <span className="font-semibold text-ink">Start (Esc)</span> below to get paired randomly, or switch to{' '}
                    <Link to="/chat/video" className="text-accent-700 dark:text-accent-300 underline font-medium">
                      Video Chat
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.isSystem || msg.senderId === 'system') {
                return (
                  <div key={msg.id} className="text-center py-1">
                    <span className="inline-block px-3 py-1 rounded-full bg-cream/95 dark:bg-slate-800/80 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs font-medium text-ink-secondary">
                      {msg.content}
                    </span>
                  </div>
                );
              }
              const isMine = msg.senderId === (user?.id || socketUserId);
              return (
                <div
                  key={msg.id}
                  className={cn('flex flex-col max-w-[82%]', isMine ? 'ml-auto items-end' : 'mr-auto items-start')}
                >
                  <div
                    className={cn(
                      'px-3.5 py-2.5 rounded-2xl text-sm shadow-glass-sm',
                      isMine
                        ? 'bg-gradient-to-br from-accent-500 to-accent-600 text-white rounded-br-sm'
                        : 'bg-cream/95 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 text-ink rounded-bl-sm'
                    )}
                  >
                    {msg.content}
                  </div>
                  <span className="mt-1 px-1 text-[10px] text-ink-muted">
                    {isMine ? 'You' : 'Stranger'} &bull;{' '}
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              );
            })
          )}
          {partnerTyping && chatState === 'connected' && <TypingIndicator />}
        </div>

        {/* Expandable Language & Interests Popover */}
        {filterOpen && (
          <div className="mx-3 mb-2 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/90 dark:border-white/15 shadow-glass-md space-y-3 z-20">
            <div className="flex items-center justify-between">
              <span className="text-xs font-display font-bold text-ink flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-accent-500" />
                Text Match Filters
              </span>
              <button type="button" onClick={() => setFilterOpen(false)} className="text-ink-muted hover:text-ink p-0.5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-ink-secondary">Language</span>
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-cream dark:bg-slate-800 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs text-ink"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code || 'any'} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-ink-secondary">Add Interest Tag</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    placeholder="e.g. telugu, movies"
                    className="w-full px-2.5 py-1.5 rounded-xl bg-cream dark:bg-slate-800 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs text-ink placeholder:text-ink-muted"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      addInterest(tagDraft);
                      setTagDraft('');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-semibold shadow-accent-soft shrink-0"
                  >
                    Add
                  </button>
                </div>
              </label>
            </div>

            {interests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {interests.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 text-[11px] font-semibold"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => removeInterest(tag)}
                      aria-label={`Remove ${tag}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {user?.isPremium && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={girlsOnly}
                  onChange={(e) => handleGirlsOnlyChange(e.target.checked)}
                  className="rounded border-border-subtle text-accent-500 focus:ring-accent-500"
                />
                <span>Girls-only matching preference (Plus)</span>
              </label>
            )}
          </div>
        )}

        {/* Bottom Filter Pills + Start/Next/Stop (Esc) + Message Composer */}
        <div className="p-3 sm:p-4 bg-white/45 dark:bg-slate-900/45 border-t border-white/65 dark:border-white/10 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-800 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs font-semibold text-ink transition-all"
            >
              <Globe className="w-3.5 h-3.5 text-accent-500 dark:text-accent-400" />
              <span>{currentLangLabel}</span>
              {interests.length > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 text-[10px]">
                  <Tag className="w-2.5 h-2.5" /> {interests.length}
                </span>
              )}
            </button>

            {!user?.isPremium && (
              <Link
                to="/membership"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 text-white text-xs font-bold shadow-accent-soft hover:from-accent-600 hover:to-accent-700 transition-all"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>Get Plus</span>
              </Link>
            )}

            {(chatState === 'queued' || chatState === 'connecting_ws' || chatState === 'connected') && (
              <button
                type="button"
                onClick={handleEndChat}
                className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/75 hover:bg-rose-100 dark:hover:bg-rose-900/75 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold transition-colors"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End Chat</span>
              </button>
            )}
          </div>

          <form onSubmit={handleSendMessage} className="flex items-stretch gap-2">
            <button
              type="button"
              disabled={isStartingGuest || isNextPending}
              onClick={handlePrimaryEscAction}
              className={cn(
                'min-w-[88px] sm:min-w-[100px] px-3.5 py-2.5 rounded-2xl flex flex-col items-center justify-center leading-tight font-display font-bold transition-all shrink-0 disabled:opacity-60',
                chatState === 'queued' || chatState === 'connecting_ws'
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-glass-sm'
                  : 'bg-gradient-to-b from-accent-500 to-accent-600 text-white shadow-accent-soft hover:from-accent-600 hover:to-accent-700'
              )}
            >
              {isStartingGuest ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 text-sm">
                    {chatState === 'connected' ? (
                      <>
                        <SkipForward className="w-3.5 h-3.5" /> Next
                      </>
                    ) : chatState === 'queued' || chatState === 'connecting_ws' ? (
                      <>
                        <Square className="w-3 h-3 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" /> Start
                      </>
                    )}
                  </span>
                  <span className="text-[10px] font-normal opacity-85">Esc</span>
                </>
              )}
            </button>

            <div className="relative flex-1 flex items-center gap-1.5 px-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-white/90 dark:border-white/15 shadow-glass-sm focus-within:border-accent-400 focus-within:bg-white dark:focus-within:bg-slate-800 transition-all overflow-hidden">
              <input
                ref={chatInputRef}
                type="text"
                value={messageInput}
                onFocus={() => setChatInputFocused(true)}
                onBlur={() => setChatInputFocused(false)}
                onChange={(e) => {
                  const next = e.target.value;
                  setMessageInput(next);
                  notifyInputChange(next);
                }}
                disabled={chatState !== 'connected'}
                placeholder={
                  chatState === 'connected'
                    ? 'Type your message...'
                    : 'Press Start to match with a stranger...'
                }
                maxLength={5000}
                className="w-full py-2.5 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={chatState !== 'connected' || !messageInput.trim()}
                aria-label="Send message"
                className="p-2 rounded-lg text-accent-600 hover:bg-accent-50 disabled:opacity-40 disabled:hover:bg-transparent transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
              <IdleHockeyChatOverlay
                visible={
                  chatState !== 'connected' &&
                  !chatInputFocused &&
                  messageInput.length === 0 &&
                  !hockeyDismissed
                }
                onDismissAndFocus={() => {
                  setHockeyDismissed(true);
                  if (chatState === 'connected') {
                    chatInputRef.current?.focus();
                  }
                }}
              />
            </div>
          </form>
        </div>
      </div>

      {partner && (
        <SafetyActionModal
          isOpen={reportModalOpen}
          targetId={partner.id}
          targetName={partner.displayName || partner.username}
          onClose={() => setReportModalOpen(false)}
          onBlocked={() => {
            sessionIdRef.current = null;
            setSessionId(null);
            setPartner(null);
            updateChatState('idle');
            setReportModalOpen(false);
          }}
        />
      )}
    </PageTransition>
  );
}

export default TextChatPage;
