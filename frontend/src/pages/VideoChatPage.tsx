import { useState, useEffect, useRef, useCallback, FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  PhoneOff,
  SkipForward,
  Play,
  Square,
  Flag,
  Ban,
  Send,
  Globe,
  Zap,
  Sparkles,
  RefreshCw,
  Tag,
  X,
  SlidersHorizontal,
  Settings,
  ShieldAlert,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useOnlineCount } from '../hooks/useOnlineCount';
import { useWebRTC } from '../hooks/useWebRTC';
import { useFacePresence } from '../hooks/useFacePresence';
import { useTypingIndicator } from '../hooks/useTypingIndicator';
import { isVerifiedPlusActive } from '../utils/membership';
import { connectChatWebSocketWithGuestFallback } from '../utils/wsClient';
import { setStoredAccessToken } from '../utils/api';
import { SafetyActionModal } from '../components/SafetyActionModal';
import { TypingIndicator } from '../components/TypingIndicator';
import { BrandLogo, BrandMark } from '../components/BrandLogo';
import { ThemeTogglePill } from '../components/Navbar';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { IdleHockeyChatOverlay } from '../components/IdleHockeyChatOverlay';
import { PageTransition, cn } from '../components/ui';
import type { ClientMessage, ClientVisionState, ServerMessage } from '@randomvibz/shared';

type CallState =
  | 'idle'
  | 'connecting_ws'
  | 'queued'
  | 'connecting_peer'
  | 'connected'
  | 'reconnecting'
  | 'partner_disconnected';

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

interface ChatMsg {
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

export function VideoChatPage() {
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

  const [callState, setCallState] = useState<CallState>('idle');
  const callStateRef = useRef<CallState>('idle');
  const updateCallState = useCallback((next: CallState) => {
    callStateRef.current = next;
    setCallState(next);
  }, []);

  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  const [language, setLanguage] = useState<string>(initialLang);
  const [interests, setInterests] = useState<string[]>(initialInterests);
  const [tagDraft, setTagDraft] = useState('');
  const [girlsOnly, setGirlsOnly] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);
  const [mobilePipControlsOpen, setMobilePipControlsOpen] = useState(false);
  const onlineUsers = useOnlineCount();
  const isServerVerifiedPlus = isVerifiedPlusActive(user);

  const [wsError, setWsError] = useState<string | null>(null);
  const [isStartingGuest, setIsStartingGuest] = useState(false);
  const [isNextPending, setIsNextPending] = useState(false);
  const [queueReason, setQueueReason] = useState<'initial' | 'next' | 'partner_skipped' | 'partner_disconnected'>('initial');
  const [callEndedNotice, setCallEndedNotice] = useState(false);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [chatInputFocused, setChatInputFocused] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [guestAdultChecked, setGuestAdultChecked] = useState(Boolean(user?.isAdult));
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const turnstileTokenRef = useRef<string | null>(null);
  const [socketUserId, setSocketUserId] = useState<string | null>(null);
  const socketUserIdRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const nextPendingRef = useRef(false);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectedBannerSessionRef = useRef<string | null>(null);
  const hasActiveSessionRef = useRef(false);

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

  const clearNextPending = useCallback(() => {
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    nextPendingRef.current = false;
    setIsNextPending(false);
  }, []);

  const handleWebRtcConnected = useCallback(() => {
    updateCallState('connected');
    connectedBannerSessionRef.current = sessionIdRef.current ?? connectedBannerSessionRef.current;
  }, [updateCallState]);

  const handleWebRtcReconnecting = useCallback(() => {
    updateCallState('reconnecting');
  }, [updateCallState]);

  const shouldAttemptWebRtcReconnect = useCallback(() => {
    return callStateRef.current === 'connected' || callStateRef.current === 'reconnecting';
  }, []);

  const {
    localVideoRef,
    remoteVideoRef,
    localStreamRef,
    isMicOn,
    isCamOn,
    mediaReady,
    mediaError,
    connectionTimedOut,
    turnRelayConfigured,
    needsPlaybackUnlock,
    activeResolutionBadge,
    unlockRemotePlayback,
    videoDevices,
    audioDevices,
    selectedVideoId,
    selectedAudioId,
    refreshDevices,
    requestMedia,
    stopMediaTracks,
    cleanupPeerConnection,
    setupPeerConnection,
    retryPeerConnection,
    markMediaConnected,
    handleVideoSignal,
    toggleMic,
    toggleCam,
    selectVideoDevice,
    selectAudioDevice,
  } = useWebRTC({
    isPlusVerified: isServerVerifiedPlus,
    onConnectionConnected: handleWebRtcConnected,
    onConnectionReconnecting: handleWebRtcReconnecting,
    shouldAttemptReconnect: shouldAttemptWebRtcReconnect,
  });

  const {
    partnerTyping,
    setPartnerTyping,
    sendTyping: sendTypingSignal,
    notifyInputChange,
    resetTyping,
  } = useTypingIndicator(wsRef, sessionIdRef);
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const autoStartTriggeredRef = useRef(false);

  const languageRef = useRef(language);
  const interestsRef = useRef(interests);
  const girlsOnlyRef = useRef(girlsOnly);
  const lastEscAtRef = useRef(0);
  const visionRef = useRef<ClientVisionState>({
    faceVisible: false,
    estimatedGender: 'unknown',
    confidence: 0,
  });
  const lastVisionSentRef = useRef<string>('');
  const lastVisionSentAtRef = useRef<number>(0);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    interestsRef.current = interests;
  }, [interests]);
  useEffect(() => {
    girlsOnlyRef.current = girlsOnly;
  }, [girlsOnly]);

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

  const sendJoinVideoQueue = useCallback(
    (socket: WebSocket, prefsOverride?: ReturnType<typeof buildPreferences>) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const payload: ClientMessage = {
        type: 'JOIN_VIDEO_QUEUE',
        preferences: prefsOverride ?? buildPreferences(),
        vision: visionRef.current,
      };
      socket.send(JSON.stringify(payload));
    },
    [buildPreferences]
  );

  const syncLiveQueueIfSearching = useCallback(
    (nextLang?: string, nextInterests?: string[], nextGirls?: boolean) => {
      if (callStateRef.current === 'queued' && wsRef.current?.readyState === WebSocket.OPEN) {
        sendJoinVideoQueue(wsRef.current, buildPreferences(nextLang, nextInterests, nextGirls));
      }
    },
    [buildPreferences, sendJoinVideoQueue]
  );

  const connectAndQueue = useCallback(async () => {
    setWsError(null);
    setCallEndedNotice(false);
    setQueueReason('initial');
    clearNextPending();

    // Turnstile + 18+ guest session creation for first-time anonymous queue entry (no cookies needed)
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

    // Request camera + microphone preview if not already active
    if (!localStreamRef.current) {
      const stream = await requestMedia(selectedVideoId || undefined, selectedAudioId || undefined);
      if (!stream) return;
    }

    // Strict client-side face-presence check before joining live queue
    if (!visionRef.current.faceVisible) {
      setWsError("We can't see your face. Face the camera in good light, then press Start.");
      return;
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      cleanupPeerConnection();
      setPartner(null);
      sessionIdRef.current = null;
      setSessionId(null);
      updateCallState('queued');
      sendJoinVideoQueue(wsRef.current);
      return;
    }

    updateCallState('connecting_ws');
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
        updateCallState('queued');
        sendJoinVideoQueue(ws);
      };

      ws.onmessage = async (event) => {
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
              updateCallState('queued');
              break;

            case 'MATCH_FOUND': {
              clearNextPending();
              setCallEndedNotice(false);
              connectedBannerSessionRef.current = msg.sessionId;
              hasActiveSessionRef.current = true;
              sessionIdRef.current = msg.sessionId;
              setSessionId(msg.sessionId);
              setPartner(msg.partner);
              setMessages([]);
              resetTyping();
              updateCallState('connecting_peer');
              const locationSuffix = msg.partner.countryName
                ? ` · ${msg.partner.flag ? `${msg.partner.flag} ` : ''}${msg.partner.countryName}`
                : msg.partner.country
                  ? ` · ${msg.partner.flag ? `${msg.partner.flag} ` : ''}${msg.partner.country}`
                  : '';
              appendSystemMessage(`• You're now chatting with someone new${locationSuffix}`);
              await setupPeerConnection(msg.sessionId, Boolean(msg.isInitiator), ws);
              break;
            }

            case 'VIDEO_SIGNAL': {
              if (msg.sessionId !== sessionIdRef.current) return;
              await handleVideoSignal(msg.sessionId, msg.signal, ws);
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
              cleanupPeerConnection();
              sendTypingSignal(false);
              setPartnerTyping(false);
              setChatInputFocused(false);
              connectedBannerSessionRef.current = null;
              hasActiveSessionRef.current = false;
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              if (msg.requeued) {
                setMessages([]);
                setQueueReason(msg.reason === 'next' ? 'partner_skipped' : 'partner_disconnected');
                updateCallState('queued');
                appendSystemMessage('Stranger disconnected. Finding a new stranger...');
              } else {
                updateCallState('partner_disconnected');
                appendSystemMessage('Stranger disconnected. Press Start (Esc) for someone new.');
              }
              break;
            }

            case 'SESSION_ENDED': {
              clearNextPending();
              const hadSession = hasActiveSessionRef.current;
              hasActiveSessionRef.current = false;
              cleanupPeerConnection();
              sendTypingSignal(false);
              setPartnerTyping(false);
              setChatInputFocused(false);
              connectedBannerSessionRef.current = null;
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              if (callStateRef.current !== 'queued') {
                if (hadSession) {
                  setCallEndedNotice(true);
                  appendSystemMessage('Call ended — stranger left the call.');
                }
                updateCallState('idle');
              }
              break;
            }

            case 'USER_BLOCKED': {
              hasActiveSessionRef.current = false;
              cleanupPeerConnection();
              sendTypingSignal(false);
              setPartnerTyping(false);
              setChatInputFocused(false);
              sessionIdRef.current = null;
              setSessionId(null);
              setPartner(null);
              updateCallState('idle');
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
              } else if (msg.code === 'NO_FACE_VISIBLE') {
                appendSystemMessage(msg.message);
                if (callStateRef.current === 'queued') {
                  updateCallState('idle');
                }
              } else if (msg.code === 'SESSION_REPLACED' || msg.code === 'USER_TEMP_BANNED') {
                cleanupPeerConnection();
                updateCallState('idle');
              }
              break;
            }
          }
        } catch {
          // Ignore malformed non-JSON frame
        }
      };

      ws.onerror = () => {
        setWsError('Could not reach the real-time server. Check your connection and try again.');
        updateCallState('idle');
      };

      ws.onclose = () => {
        wsRef.current = null;
        clearNextPending();
        if (callStateRef.current !== 'idle' && callStateRef.current !== 'partner_disconnected') {
          cleanupPeerConnection();
          sessionIdRef.current = null;
          setSessionId(null);
          setPartner(null);
          updateCallState('idle');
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
      updateCallState('idle');
    }
  }, [
    appendSystemMessage,
    cleanupPeerConnection,
    clearNextPending,
    guestAdultChecked,
    handleVideoSignal,
    isAuthenticated,
    isMembershipSession,
    isPlusActive,
    localStreamRef,
    requestMedia,
    resetTyping,
    selectedAudioId,
    selectedVideoId,
    sendJoinVideoQueue,
    sendTypingSignal,
    setPartnerTyping,
    setupPeerConnection,
    startGuestSession,
    updateCallState,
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

    cleanupPeerConnection();
    resetTyping();
    hasActiveSessionRef.current = false;
    connectedBannerSessionRef.current = null;
    const curSession = sessionIdRef.current;
    sessionIdRef.current = null;
    setSessionId(null);
    setPartner(null);
    setMessages([]);
    setCallEndedNotice(false);
    setQueueReason('next');
    updateCallState('queued');
    appendSystemMessage('Finding a new stranger...');

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (curSession) {
        const nextPayload: ClientMessage = {
          type: 'NEXT_USER',
          sessionId: curSession,
          preferences: buildPreferences(),
          vision: visionRef.current,
        };
        wsRef.current.send(JSON.stringify(nextPayload));
      } else {
        sendJoinVideoQueue(wsRef.current);
      }
    } else {
      clearNextPending();
      void connectAndQueue();
    }
  }, [appendSystemMessage, buildPreferences, cleanupPeerConnection, clearNextPending, connectAndQueue, resetTyping, sendJoinVideoQueue, updateCallState]);

  const handleEndCall = useCallback(() => {
    clearNextPending();
    cleanupPeerConnection();
    stopMediaTracks();
    resetTyping();
    setChatInputFocused(false);
    hasActiveSessionRef.current = false;
    connectedBannerSessionRef.current = null;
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
    updateCallState('idle');
    appendSystemMessage('Call ended. Press Start (Esc) whenever you are ready to match again.');
  }, [appendSystemMessage, cleanupPeerConnection, clearNextPending, resetTyping, stopMediaTracks, updateCallState]);

  const pauseSessionForMissingFace = useCallback(() => {
    clearNextPending();
    cleanupPeerConnection();
    resetTyping();
    hasActiveSessionRef.current = false;
    connectedBannerSessionRef.current = null;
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
    updateCallState('idle');
    setWsError("Session paused: we couldn't see your face for over 10 seconds. Show your face in good light to restart.");
    appendSystemMessage("Session paused — we couldn't see your face for 10s. Adjust your camera to continue.");
  }, [appendSystemMessage, cleanupPeerConnection, clearNextPending, resetTyping, updateCallState]);

  const isInVideoSession =
    callState === 'connected' || callState === 'connecting_peer' || callState === 'reconnecting';

  const facePresence = useFacePresence({
    videoRef: localVideoRef,
    isCamOn,
    mediaReady,
    isInCall: isInVideoSession,
    faceMissingLimitMs: 10000,
    onFaceMissingTimeout: pauseSessionForMissingFace,
  });

  useEffect(() => {
    const nextVision: ClientVisionState = {
      faceVisible: facePresence.faceVisible,
      estimatedGender: facePresence.estimatedGender,
      confidence: facePresence.confidence,
    };
    visionRef.current = nextVision;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (callState !== 'queued' && !isInVideoSession) return;

    const serialized = `${nextVision.faceVisible}:${nextVision.estimatedGender}:${Math.round(nextVision.confidence * 20)}`;
    const now = Date.now();
    const stateFlipped = lastVisionSentRef.current !== serialized;
    if (stateFlipped || now - lastVisionSentAtRef.current >= 2500) {
      lastVisionSentRef.current = serialized;
      lastVisionSentAtRef.current = now;
      const visionPayload: ClientMessage = {
        type: 'UPDATE_VISION_STATE',
        faceVisible: nextVision.faceVisible,
        estimatedGender: nextVision.estimatedGender,
        confidence: nextVision.confidence,
      };
      ws.send(JSON.stringify(visionPayload));
    }
  }, [callState, facePresence.confidence, facePresence.estimatedGender, facePresence.faceVisible, isInVideoSession]);

  const handlePrimaryEscAction = useCallback(() => {
    const cur = callStateRef.current;
    if (cur === 'idle' || cur === 'partner_disconnected') {
      void connectAndQueue();
    } else if (cur === 'queued' || cur === 'connecting_ws') {
      handleEndCall();
    } else if (cur === 'connecting_peer' || cur === 'connected' || cur === 'reconnecting') {
      handleNext();
    }
  }, [connectAndQueue, handleEndCall, handleNext]);

  // Initial mount: initialize local preview cleanly after StrictMode settle
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshDevices();
      void requestMedia();
    }, 0);

    return () => {
      clearTimeout(timer);
    };
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autostart from Home hero only once live face-presence passes
  useEffect(() => {
    if (!wantsAutoStart || autoStartTriggeredRef.current) return;
    if (!mediaReady || !facePresence.faceVisible || callState !== 'idle') return;
    autoStartTriggeredRef.current = true;
    const timer = setTimeout(() => {
      void connectAndQueue();
    }, 0);
    return () => clearTimeout(timer);
  }, [callState, connectAndQueue, facePresence.faceVisible, mediaReady, wantsAutoStart]);

  // Unmount cleanup ONLY (`[]`) — releases camera, mic, peer connection, and socket immediately
  useEffect(() => {
    return () => {
      cleanupPeerConnection();
      stopMediaTracks();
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
  }, [cleanupPeerConnection, stopMediaTracks]);

  // Escape keyboard shortcut with debounce to prevent double-skip race conditions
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
      const now = Date.now();
      if (now - lastEscAtRef.current < 350) return;
      lastEscAtRef.current = now;
      handlePrimaryEscAction();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filterOpen, handlePrimaryEscAction, reportModalOpen]);

  const handleMessageInputChange = (nextValue: string) => {
    setMessageInput(nextValue);
    notifyInputChange(nextValue);
  };

  const handleSendText = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || !sessionId || wsRef.current?.readyState !== WebSocket.OPEN) return;

    sendTypingSignal(false);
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
    cleanupPeerConnection();
    sessionIdRef.current = null;
    setSessionId(null);
    setPartner(null);
    updateCallState('idle');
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
    switch (callState) {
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
      case 'connecting_peer':
        return connectionTimedOut
          ? 'Video connection timed out — tap Retry or Next'
          : 'Connecting... Partner found — establishing live WebRTC video...';
      case 'connected':
        return `Connected — Stranger connected (${partner?.displayName || partner?.username || 'Stranger'})`;
      case 'reconnecting':
        return connectionTimedOut
          ? 'Unable to reach stranger directly — tap Retry or Next'
          : 'Connection interrupted — reconnecting...';
      case 'partner_disconnected':
        return 'Stranger disconnected. Press Start (Esc) for someone new.';
      default:
        return callEndedNotice
          ? 'Call ended — click Start (Esc) to match again.'
          : 'Press Start (or Esc) to connect with someone new.';
    }
  })();

  const isInActiveOrSearching =
    callState === 'queued' ||
    callState === 'connecting_ws' ||
    callState === 'connecting_peer' ||
    callState === 'connected' ||
    callState === 'reconnecting';

  const currentLangLabel = LANGUAGE_OPTIONS.find((l) => l.code === language)?.label || 'Global Queue';

  return (
    <PageTransition className="flex-1 min-h-0 flex flex-col w-full max-w-[1440px] mx-auto px-2 sm:px-4 md:px-5 pb-1 md:pb-2 overflow-hidden">
      {/* MOBILE ONLY Compact Header Row */}
      <div className="flex md:hidden items-center justify-between px-1.5 pt-2 pb-1.5 shrink-0">
        <BrandLogo />
        <div className="flex items-center gap-2">
          <span
            title="Real active WebSocket connections"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cream/90 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{onlineUsers}</span>
          </span>
          <ThemeTogglePill compact />
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-2 md:grid md:grid-cols-[44%_1fr] md:gap-3">
        {/* VIDEO AREA: Single large mobile pane (with top-right PiP) -> Equal 50/50 split on Desktop */}
        <div className="relative shrink-0 h-[47dvh] min-h-[220px] max-h-[52dvh] md:max-h-none md:h-full md:grid md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] md:gap-3 min-h-0">
          {/* Remote Stranger Video Feed */}
          <div className="relative frosted-portal w-full h-full min-h-0 overflow-hidden flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              onLoadedMetadata={() => {
                void remoteVideoRef.current?.play().catch(() => {});
              }}
              onPlaying={() => {
                markMediaConnected();
                if (callStateRef.current === 'connecting_peer' || callStateRef.current === 'reconnecting') {
                  updateCallState('connected');
                }
              }}
              className={cn(
                'w-full h-full object-cover object-center transition-opacity duration-300',
                callState === 'connected' || callState === 'reconnecting' ? 'opacity-100' : 'opacity-0'
              )}
            />

            {/* Remote Waiting / Searching / Idle Overlay */}
            {callState !== 'connected' && (
              <div
                className={cn(
                  'absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-ink',
                  (callState === 'queued' || callState === 'connecting_ws' || (callState === 'connecting_peer' && !connectionTimedOut)) &&
                    'bg-slate-950/90 text-white'
                )}
              >
                {(callState === 'connecting_peer' || callState === 'reconnecting') && connectionTimedOut ? (
                  <div className="space-y-3 max-w-xs px-5 py-4 rounded-2xl bg-white/85 dark:bg-slate-900/90 backdrop-blur-md border border-white/90 dark:border-white/15 shadow-glass-sm">
                    <p className="text-sm font-bold text-ink">Video is taking longer than expected</p>
                    <p className="text-xs text-ink-secondary">
                      Cellular or strict firewall NATs can delay P2P video. Retry ICE or skip to a new partner.
                    </p>
                    {turnRelayConfigured === false && (
                      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        TURN relay configured: false (STUN only — add TURN_URLS on Render for 5G/CGNAT).
                      </p>
                    )}
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={retryPeerConnection}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-semibold shadow-accent-soft transition-all"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Retry Video
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 text-ink border border-white/90 dark:border-white/15 text-xs font-semibold shadow-glass-sm transition-all"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Next Partner
                      </button>
                    </div>
                  </div>
                ) : callState === 'queued' || callState === 'connecting_ws' || callState === 'connecting_peer' ? (
                  <div
                    role="status"
                    aria-label="Finding or connecting to stranger"
                    className="w-11 h-11 rounded-full border-[3px] border-white/25 border-t-white animate-spin"
                  />
                ) : callState === 'reconnecting' ? (
                  <div className="flex flex-col items-center gap-2 bg-white/85 dark:bg-slate-800/90 border border-white/90 dark:border-white/15 px-4 py-3 rounded-2xl backdrop-blur-md shadow-glass">
                    <div className="w-6 h-6 rounded-full border-2 border-accent-500/30 border-t-accent-500 animate-spin" />
                    <p className="text-xs font-semibold text-ink">Reconnecting video...</p>
                  </div>
                ) : callState === 'partner_disconnected' ? (
                  <div className="space-y-2 max-w-xs px-5 py-4 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <p className="text-sm font-bold text-ink">Stranger disconnected</p>
                    <p className="text-xs text-ink-secondary">Press Next or Start (Esc) to meet someone new.</p>
                  </div>
                ) : callEndedNotice ? (
                  <div className="space-y-1.5 max-w-xs px-5 py-4 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <p className="font-display text-base font-bold text-ink">Call ended</p>
                    <p className="text-xs text-ink-secondary">
                      Camera &amp; microphone stopped. Click <span className="font-semibold text-accent-600 dark:text-accent-400">Start (Esc)</span> whenever you want a new match.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-w-xs px-5 py-4 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <p className="font-display text-base font-bold text-ink">Stranger Camera</p>
                    <p className="text-xs text-ink-secondary">
                      Click <span className="font-semibold text-accent-600 dark:text-accent-400">Start (Esc)</span> to begin live random video chat.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* iOS Safari Play Gesture Unlock Fallback */}
            {callState === 'connected' && needsPlaybackUnlock && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={unlockRemotePlayback}
                  className="px-4 py-2.5 rounded-2xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-bold shadow-accent-soft"
                >
                  Tap to Enable Stranger Video &amp; Audio
                </button>
              </div>
            )}

            {/* Top-left Status & Partner Metadata Pill */}
            <div className="absolute top-3 left-3 right-3 pr-[116px] sm:pr-[128px] md:pr-0 flex flex-wrap items-center gap-1.5 z-10 pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md text-ink text-xs font-semibold border border-white/85 dark:border-white/15 shadow-glass-sm">
                <span
                  className={cn(
                    'w-2 h-2 rounded-full',
                    callState === 'connected'
                      ? 'bg-emerald-500'
                      : callState === 'reconnecting'
                        ? 'bg-amber-500 animate-pulse'
                        : callState === 'queued' || callState === 'connecting_peer'
                          ? 'bg-accent-500 animate-ping'
                          : 'bg-ink-muted'
                  )}
                />
                {callState === 'connected'
                  ? partner?.displayName || partner?.username || 'Stranger'
                  : callState === 'queued'
                    ? 'Searching'
                    : callState === 'connecting_peer'
                      ? 'Connecting'
                      : callState === 'reconnecting'
                        ? 'Reconnecting'
                        : 'Ready'}
              </span>

              {turnRelayConfigured !== null && (
                <span
                  title={
                    turnRelayConfigured
                      ? 'TURN relay servers are active alongside STUN'
                      : 'Only STUN servers detected — set TURN_URLS on Render for reliable 5G/Wi-Fi relay'
                  }
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full backdrop-blur-md text-[11px] font-semibold border shadow-glass-sm',
                    turnRelayConfigured
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/75 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                      : 'bg-amber-50/90 dark:bg-amber-950/75 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/35'
                  )}
                >
                  {turnRelayConfigured ? 'TURN Relay: On' : 'TURN: STUN Only'}
                </span>
              )}

              {partner?.premiumBadge && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-500 text-white text-[11px] font-semibold shadow-accent-soft">
                  <Sparkles className="w-3 h-3" /> Plus
                </span>
              )}

              {(partner?.countryName || partner?.country) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 text-ink text-[11px] font-medium shadow-glass-sm">
                  {partner.flag ? <span>{partner.flag}</span> : null}
                  <span>{partner.countryName || partner.country}</span>
                </span>
              )}
            </div>

            {/* Bottom-left subtle RandomVibz Watermark */}
            <div className="absolute bottom-3 left-3 z-10 pointer-events-none select-none flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-md border border-white/90 dark:border-white/15 shadow-glass-sm">
              <BrandMark className="w-4 h-4 shrink-0" />
              <span className="font-display font-bold text-xs tracking-tight text-ink">
                randomvibz<span className="text-ink-secondary font-normal">.com</span>
              </span>
            </div>

            {/* Mobile-Only Centered Face-Presence Pill inside main pane so it is never squeezed inside PiP */}
            {mediaReady && isCamOn && !facePresence.faceVisible && (!isInVideoSession || facePresence.blurLocalPreview) && (
              <div className="md:hidden pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 z-20 w-max max-w-[88%]">
                <div
                  role="status"
                  className={cn(
                    'px-4 py-2 rounded-2xl bg-slate-950/85 text-white backdrop-blur-md shadow-lg text-center border',
                    facePresence.blurLocalPreview ? 'border-rose-400/50' : 'border-white/15'
                  )}
                >
                  <p className="text-xs font-bold leading-snug">
                    {facePresence.blurLocalPreview
                      ? "We can't see your face — show your face to continue"
                      : facePresence.modelStatus === 'loading'
                        ? 'Checking camera...'
                        : "We can't see your face"}
                  </p>
                  {!facePresence.blurLocalPreview && (
                    <p className="text-[11px] text-white/80 mt-0.5 leading-snug">
                      {facePresence.modelStatus === 'loading'
                        ? 'Preparing local face check...'
                        : 'Face the camera in good light, then press Start.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Bottom-right Quick Report / Block Buttons */}
            {partner && (
              <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleBlockPartner}
                  title="Block User"
                  className="p-2 rounded-xl bg-white/85 dark:bg-slate-900/80 hover:bg-rose-500 text-ink hover:text-white backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm transition-colors"
                >
                  <Ban className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  title="Report Stranger"
                  className="p-2 rounded-xl bg-white/85 dark:bg-slate-900/80 hover:bg-amber-500 text-ink hover:text-white backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm transition-colors"
                >
                  <Flag className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Local Camera Preview: Top-Right PiP on Mobile (< md), Bottom 50% Card on Desktop (md+) */}
          <div
            onClick={() => {
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setMobilePipControlsOpen((prev) => !prev);
              }
            }}
            className="frosted-portal absolute top-2.5 right-2.5 z-20 w-[104px] sm:w-[116px] h-[142px] sm:h-[156px] rounded-2xl border-2 border-white/85 dark:border-white/25 shadow-glass-lg cursor-pointer md:static md:inset-auto md:w-full md:h-full md:min-h-0 md:rounded-[20px] md:border md:shadow-glass md:cursor-default overflow-hidden flex items-center justify-center"
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={cn(
                'w-full h-full object-cover object-center -scale-x-100 transition-all duration-300',
                mediaReady && isCamOn ? 'opacity-100' : 'opacity-0',
                facePresence.blurLocalPreview && 'blur-md'
              )}
            />

            {/* Desktop Pre-start & In-call Client-Side Face Presence Pill Overlay */}
            {mediaReady && isCamOn && !facePresence.faceVisible && (!isInVideoSession || facePresence.blurLocalPreview) && (
              <div className="hidden md:block pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-max max-w-[88%]">
                <div
                  role="status"
                  className={cn(
                    'px-4 py-2.5 rounded-2xl bg-slate-950/85 text-white backdrop-blur-md shadow-lg text-center border',
                    facePresence.blurLocalPreview ? 'border-rose-400/50' : 'border-white/15'
                  )}
                >
                  <p className="text-xs font-bold leading-snug">
                    {facePresence.blurLocalPreview
                      ? "We can't see your face — show your face to continue"
                      : facePresence.modelStatus === 'loading'
                        ? 'Checking camera...'
                        : "We can't see your face"}
                  </p>
                  {!facePresence.blurLocalPreview && (
                    <p className="text-[11px] text-white/80 mt-0.5 leading-snug">
                      {facePresence.modelStatus === 'loading'
                        ? 'Preparing local face check...'
                        : 'Face the camera in good light, then press Start.'}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Mobile PiP Tap Controls (Mic / Cam only — no Flip Camera) */}
            {(mobilePipControlsOpen || !isMicOn || !isCamOn) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex md:hidden absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 items-center gap-1"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleMic();
                  }}
                  aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
                  className={cn(
                    'p-1.5 rounded-lg backdrop-blur-md border shadow-xs transition-all',
                    isMicOn
                      ? 'bg-slate-950/75 text-white border-white/25'
                      : 'bg-rose-500 text-white border-rose-400'
                  )}
                >
                  {isMicOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCam();
                  }}
                  aria-label={isCamOn ? 'Turn off camera' : 'Turn on camera'}
                  className={cn(
                    'p-1.5 rounded-lg backdrop-blur-md border shadow-xs transition-all',
                    isCamOn
                      ? 'bg-slate-950/75 text-white border-white/25'
                      : 'bg-rose-500 text-white border-rose-400'
                  )}
                >
                  {isCamOn ? <VideoIcon className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            {/* Camera Off or Permission Prompt Fallback */}
            {(!mediaReady || !isCamOn) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-ink">
                {mediaError ? (
                  <div className="max-w-xs space-y-3 px-4 py-3 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <ShieldAlert className="w-8 h-8 text-accent-600 dark:text-accent-400 mx-auto" />
                    <p className="text-xs text-ink-secondary leading-relaxed">{mediaError}</p>
                    <button
                      type="button"
                      onClick={() => void requestMedia(selectedVideoId || undefined, selectedAudioId || undefined)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-xs font-semibold shadow-accent-soft transition-all"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Enable Camera &amp; Mic
                    </button>
                  </div>
                ) : !isCamOn ? (
                  <div className="space-y-1.5 px-4 py-3 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <VideoOff className="w-7 h-7 text-ink-secondary mx-auto" />
                    <p className="text-xs text-ink font-medium">Your camera is paused</p>
                  </div>
                ) : callEndedNotice ? (
                  <div className="space-y-2 px-4 py-3 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <VideoOff className="w-7 h-7 text-ink-secondary mx-auto" />
                    <p className="text-xs text-ink font-medium">Call ended — camera &amp; mic stopped</p>
                    <button
                      type="button"
                      onClick={() => void requestMedia(selectedVideoId || undefined, selectedAudioId || undefined)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 text-white text-[11px] font-semibold shadow-accent-soft transition-all"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Re-open Preview
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 px-4 py-3 rounded-2xl bg-white/75 dark:bg-slate-900/80 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-glass-sm">
                    <Loader2 className="w-6 h-6 text-accent-500 animate-spin mx-auto" />
                    <p className="text-xs text-ink-secondary">Initializing camera preview...</p>
                  </div>
                )}
              </div>
            )}

            {/* Desktop Compact Bottom-Right Frosted Controls (Mic, Camera, Device Settings) */}
            <div className="hidden md:flex absolute bottom-3 right-3 z-20 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMic}
                aria-label={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
                title={isMicOn ? 'Mute microphone' : 'Unmute microphone'}
                className={cn(
                  'p-2 rounded-xl backdrop-blur-md shadow-glass-sm border transition-all',
                  isMicOn
                    ? 'bg-white/90 dark:bg-slate-900/85 hover:bg-white dark:hover:bg-slate-800 text-ink border-white/90 dark:border-white/15'
                    : 'bg-rose-500 text-white border-rose-400'
                )}
              >
                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                aria-label={isCamOn ? 'Turn off camera' : 'Turn on camera'}
                title={isCamOn ? 'Turn off camera' : 'Turn on camera'}
                className={cn(
                  'p-2 rounded-xl backdrop-blur-md shadow-glass-sm border transition-all',
                  isCamOn
                    ? 'bg-white/90 dark:bg-slate-900/85 hover:bg-white dark:hover:bg-slate-800 text-ink border-white/90 dark:border-white/15'
                    : 'bg-rose-500 text-white border-rose-400'
                )}
              >
                {isCamOn ? <VideoIcon className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
              </button>
              {(videoDevices.length > 0 || audioDevices.length > 0) && (
                <button
                  type="button"
                  onClick={() => setDeviceMenuOpen((o) => !o)}
                  aria-label="Camera and microphone settings"
                  aria-expanded={deviceMenuOpen}
                  title="Audio & Video Devices"
                  className={cn(
                    'p-2 rounded-xl backdrop-blur-md shadow-glass-sm border transition-all',
                    deviceMenuOpen
                      ? 'bg-accent-500 text-white border-accent-400'
                      : 'bg-white/90 dark:bg-slate-900/85 hover:bg-white dark:hover:bg-slate-800 text-ink border-white/90 dark:border-white/15'
                  )}
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Collapsible Device Selector Popover (tucked in bottom-right, never covering face) */}
            {deviceMenuOpen && (videoDevices.length > 0 || audioDevices.length > 0) && (
              <div className="hidden md:block absolute bottom-14 right-3 z-30 w-60 max-w-[calc(100%-1.5rem)] p-3 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-white/90 dark:border-white/15 shadow-glass space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                      Devices
                    </span>
                    {activeResolutionBadge && (
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-md text-[10px] font-bold',
                          activeResolutionBadge === '4K Plus'
                            ? 'bg-accent-500/20 text-accent-600 dark:text-accent-300'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-ink-secondary'
                        )}
                      >
                        {activeResolutionBadge}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeviceMenuOpen(false)}
                    aria-label="Close device settings"
                    className="p-0.5 rounded-md text-ink-muted hover:text-ink"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {videoDevices.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-ink-secondary">Camera</span>
                    <select
                      aria-label="Camera device"
                      value={selectedVideoId}
                      onChange={(e) => {
                        selectVideoDevice(e.target.value);
                        setDeviceMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-surface-secondary dark:bg-slate-800 text-ink text-xs font-medium border border-border-subtle truncate focus:outline-none"
                    >
                      {videoDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {audioDevices.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-ink-secondary">Microphone</span>
                    <select
                      aria-label="Microphone device"
                      value={selectedAudioId}
                      onChange={(e) => {
                        selectAudioDevice(e.target.value);
                        setDeviceMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-surface-secondary dark:bg-slate-800 text-ink text-xs font-medium border border-border-subtle truncate focus:outline-none"
                    >
                      {audioDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (Desktop) / BOTTOM CHAT PANEL (Mobile) */}
        <div className="relative flex-1 min-h-0 frosted-portal flex flex-col overflow-hidden md:h-full">
          {/* Mobile Compact Status Header */}
          <div className="flex md:hidden items-center justify-between gap-2 px-3 py-2 border-b border-white/65 dark:border-white/10 bg-white/35 dark:bg-slate-900/35 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-accent-500 text-white text-[10px] font-extrabold shrink-0">
                18+
              </span>
              <p
                className={cn(
                  'text-xs font-semibold truncate',
                  wsError ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
                )}
              >
                {statusHeadline}
              </p>
            </div>
            {(partner?.countryName || partner?.country) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-800/80 text-[11px] font-medium text-ink shrink-0">
                {partner.flag ? <span>{partner.flag}</span> : null}
                <span>{partner.countryName || partner.country}</span>
              </span>
            )}
          </div>

          {/* Desktop Status + 18+ Safety Guidelines Header */}
          <div className="hidden md:block p-4 sm:p-5 border-b border-white/65 dark:border-white/10 bg-white/35 dark:bg-slate-900/35 space-y-2.5 shrink-0">
            <p
              className={cn(
                'text-sm sm:text-base font-display font-bold tracking-tight',
                wsError ? 'text-rose-600 dark:text-rose-400' : 'text-ink'
              )}
            >
              {statusHeadline}
            </p>

            {/* 18+ Community Rules Block */}
            <div className="space-y-1 text-xs sm:text-[13px] text-ink">
              <div className="flex items-center gap-2 font-bold text-accent-700 dark:text-accent-300">
                <span className="px-1.5 py-0.5 rounded-md bg-accent-500 text-white text-[11px] font-extrabold leading-none shadow-xs">
                  18+
                </span>
                <span>You must be 18 or older</span>
              </div>
              <p className="text-ink-secondary">No nudity, hate speech, or harassment</p>
              <p className="text-ink-secondary">Your camera must show you, live</p>
              <p className="text-ink-secondary">Live conversations are never recorded by RandomVibz</p>
              <p className="text-[11px] font-semibold text-ink pt-0.5">Violators will be banned</p>
            </div>

            {/* Legacy non-Plus session switch option */}
            {hasLegacyNonGuestSession && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-amber-50/90 dark:bg-amber-950/60 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200">
                <span>Old Mail session active ({user?.displayName || user?.username}). Free chat runs as anonymous guest.</span>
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
              <div className="pt-2 border-t border-white/80 dark:border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={guestAdultChecked}
                      onChange={(e) => setGuestAdultChecked(e.target.checked)}
                      className="rounded border-border-subtle text-accent-500 focus:ring-accent-500"
                    />
                    <span>
                      I confirm I am 18+ and accept the{' '}
                      <Link to="/terms" className="underline text-accent-600 dark:text-accent-300 font-semibold">
                        Terms
                      </Link>
                    </span>
                  </label>
                  {wsError && (
                    <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{wsError}</span>
                  )}
                </div>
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

            {wsError && isAuthenticated && user?.isAdult && (isPlusActive || isMembershipSession || user?.username?.startsWith('guest_')) && (
              <div className="flex items-center justify-between gap-2 text-xs text-rose-600 dark:text-rose-300 bg-rose-50/90 dark:bg-rose-950/75 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/35">
                <span>{wsError}</span>
                <button
                  type="button"
                  onClick={() => void connectAndQueue()}
                  className="font-semibold underline shrink-0"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Middle Live Side-by-Side Text Chat Feed */}
          <div ref={feedContainerRef} className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-transparent">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <p className="text-xs text-ink-secondary max-w-xs">
                  {callState === 'connected'
                    ? 'You are connected! Type a message below or chat live on camera.'
                    : 'Messages shared during your video call will appear right here.'}
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.isSystem || msg.senderId === 'system') {
                  return (
                    <div key={msg.id} className="text-center py-1">
                      <span className="inline-block px-3 py-1 rounded-full bg-cream/95 dark:bg-slate-800/80 border border-white/85 dark:border-white/15 shadow-glass-sm text-[11px] font-medium text-ink-secondary">
                        {msg.content}
                      </span>
                    </div>
                  );
                }
                const isMine = msg.senderId === (user?.id || socketUserId);
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'px-3.5 py-2 rounded-2xl text-sm leading-snug break-words shadow-glass-sm max-w-[88%]',
                      isMine
                        ? 'ml-auto bg-gradient-to-br from-accent-500 to-accent-600 text-white rounded-br-sm'
                        : 'mr-auto bg-cream/95 dark:bg-slate-800/85 border border-white/90 dark:border-white/15 text-ink rounded-bl-sm'
                    )}
                  >
                    <span
                      className={cn(
                        'font-bold mr-1.5 text-xs',
                        isMine ? 'text-white/90' : 'text-accent-600 dark:text-accent-400'
                      )}
                    >
                      {isMine ? 'You' : 'Stranger'}
                    </span>
                    <span>{msg.content}</span>
                    <span className={cn('ml-2 text-[10px]', isMine ? 'text-white/75' : 'text-ink-muted')}>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })
            )}
            {partnerTyping && (callState === 'connected' || callState === 'reconnecting') && <TypingIndicator />}
          </div>

          {/* Expandable Smart Match (Language + Interest Tags) Popover */}
          {filterOpen && (
            <div className="mx-3 mb-2 p-3.5 rounded-2xl bg-white/90 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/90 dark:border-white/15 shadow-glass-md space-y-3 z-20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-display font-bold text-ink flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent-500" />
                  Matching Preferences
                </span>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="text-ink-muted hover:text-ink p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-ink-secondary">Language</span>
                  <select
                    value={language}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-cream dark:bg-slate-800 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs text-ink focus:outline-none focus:ring-2 focus:ring-accent-500/30"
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
                      placeholder="e.g. telugu, music"
                      className="w-full px-2.5 py-1.5 rounded-xl bg-cream dark:bg-slate-800 border border-white/90 dark:border-white/15 shadow-glass-sm text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-500/30"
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-accent-100 dark:bg-accent-500/25 text-accent-700 dark:text-accent-200 text-[11px] font-semibold"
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

              {(isPlusActive || user?.isPremium) && (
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

          {/* Bottom Filter Pills + [ Start/Next/Stop (Esc) ] + Inline Chat Input */}
          <div className="p-2.5 sm:p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3 bg-white/45 dark:bg-slate-900/45 border-t border-white/65 dark:border-white/10 space-y-2 md:space-y-2.5 shrink-0">
            {/* Row 1: Smart Match / Language ▾ on left + ⚡ Get Plus on right */}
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
                <ChevronDown className="w-3 h-3 text-ink-muted" />
              </button>

              {!(isPlusActive || user?.isPremium) ? (
                <Link
                  to="/membership"
                  className="ml-auto md:ml-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-accent-500 to-accent-600 text-white text-xs font-bold shadow-accent-soft hover:from-accent-600 hover:to-accent-700 transition-all"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>Get Plus</span>
                </Link>
              ) : (
                <span className="ml-auto md:ml-0 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent-50 dark:bg-accent-500/20 border border-accent-200 dark:border-accent-400/30 text-accent-700 dark:text-accent-200 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" /> Plus Active
                </span>
              )}

              {isInActiveOrSearching && (
                <button
                  type="button"
                  onClick={handleEndCall}
                  className="hidden md:inline-flex ml-auto items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/75 hover:bg-rose-100 dark:hover:bg-rose-900/75 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-500/35 text-xs font-semibold transition-colors"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>End Call</span>
                </button>
              )}
            </div>

            {/* Row 2: Start / Skip + Mobile Square Stop + Live Text Chat Input Bar */}
            <form onSubmit={handleSendText} className="flex items-stretch gap-1.5 md:gap-2">
              <button
                type="button"
                disabled={
                  isStartingGuest ||
                  isNextPending ||
                  (!isInActiveOrSearching && mediaReady && !facePresence.faceVisible)
                }
                title={
                  !isInActiveOrSearching && mediaReady && !facePresence.faceVisible
                    ? "We can't see your face. Face the camera in good light, then press Start."
                    : undefined
                }
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    if (isInActiveOrSearching) {
                      handleNext();
                    } else {
                      void connectAndQueue();
                    }
                  } else {
                    handlePrimaryEscAction();
                  }
                }}
                className={cn(
                  'min-w-[72px] md:min-w-[96px] px-3 md:px-3.5 py-2 md:py-2.5 rounded-2xl flex flex-col items-center justify-center leading-tight font-display font-bold transition-all shrink-0 disabled:opacity-60',
                  callState === 'queued' || callState === 'connecting_ws'
                    ? 'bg-gradient-to-b from-accent-500 to-accent-600 md:bg-none md:bg-rose-500 md:hover:bg-rose-600 text-white shadow-accent-soft md:shadow-glass-sm'
                    : 'bg-gradient-to-b from-accent-500 to-accent-600 text-white shadow-accent-soft hover:from-accent-600 hover:to-accent-700'
                )}
              >
                {isStartingGuest ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 text-xs md:text-sm">
                      {callState === 'connecting_peer' ||
                      callState === 'connected' ||
                      callState === 'reconnecting' ? (
                        <>
                          <SkipForward className="w-3.5 h-3.5" />
                          <span className="md:hidden">Skip</span>
                          <span className="hidden md:inline">Next</span>
                        </>
                      ) : callState === 'queued' || callState === 'connecting_ws' ? (
                        <>
                          <Square className="w-3 h-3 fill-current hidden md:inline" />
                          <SkipForward className="w-3.5 h-3.5 md:hidden" />
                          <span className="md:hidden">Skip</span>
                          <span className="hidden md:inline">Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" /> Start
                        </>
                      )}
                    </span>
                    <span className="hidden md:inline text-[10px] font-normal opacity-85">Esc</span>
                  </>
                )}
              </button>

              {/* Mobile Compact Square Stop Button */}
              <button
                type="button"
                disabled={!isInActiveOrSearching}
                onClick={handleEndCall}
                aria-label="Stop call"
                title="Stop"
                className={cn(
                  'flex md:hidden w-11 rounded-2xl items-center justify-center shrink-0 border transition-all disabled:opacity-40',
                  isInActiveOrSearching
                    ? 'bg-rose-500 hover:bg-rose-600 text-white border-rose-400 shadow-glass-sm'
                    : 'bg-white/75 dark:bg-slate-800/80 text-ink-muted border-white/85 dark:border-white/15'
                )}
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>

              <div className="relative flex-1 flex items-center gap-1.5 px-3 md:px-3.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-white/90 dark:border-white/15 shadow-glass-sm focus-within:border-accent-400 focus-within:bg-white dark:focus-within:bg-slate-800 transition-all overflow-hidden">
                <input
                  ref={chatInputRef}
                  type="text"
                  value={messageInput}
                  onFocus={() => setChatInputFocused(true)}
                  onBlur={() => setChatInputFocused(false)}
                  onChange={(e) => handleMessageInputChange(e.target.value)}
                  disabled={callState !== 'connected'}
                  placeholder={
                    callState === 'connected'
                      ? 'Message...'
                      : 'Message...'
                  }
                  maxLength={2000}
                  className="w-full py-2 md:py-2.5 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed"
                />
                <button
                  type="submit"
                  disabled={callState !== 'connected' || !messageInput.trim()}
                  aria-label="Send message"
                  className="p-1.5 md:p-2 rounded-xl text-accent-600 hover:bg-accent-50 disabled:opacity-40 disabled:hover:bg-transparent transition-colors shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
                <IdleHockeyChatOverlay
                  eligible={!chatInputFocused && messageInput.length === 0}
                  activityTick={messages.length}
                  onDismissAndFocus={() => {
                    chatInputRef.current?.focus();
                  }}
                />
              </div>
            </form>
          </div>
        </div>
      </div>

      {partner && (
        <SafetyActionModal
          isOpen={reportModalOpen}
          targetId={partner.id}
          targetName={partner.displayName || partner.username}
          onClose={() => setReportModalOpen(false)}
          onBlocked={() => {
            cleanupPeerConnection();
            sessionIdRef.current = null;
            setSessionId(null);
            setPartner(null);
            updateCallState('idle');
            setReportModalOpen(false);
          }}
        />
      )}
    </PageTransition>
  );
}

export default VideoChatPage;
