import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  FastForward,
  PhoneOff,
  Flag,
  RefreshCw,
  Crown,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { ServerMessage, UserProfile } from '@randomvibz/shared';
import { createAuthenticatedWebSocket } from '../utils/wsClient';
import { SafetyActionModal } from '../components/SafetyActionModal';
import { GlassCard, GlassBadge, GlassButton, PageTransition } from '../components/ui';

type CallLifecycle =
  | 'idle'
  | 'searching'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

interface PartnerInfo extends UserProfile {
  displayName?: string | null;
  premiumBadge?: boolean;
}

const DEFAULT_ICE: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function VideoChatPage() {
  const [searchParams] = useSearchParams();

  const [lifecycle, setLifecycle] = useState<CallLifecycle>('idle');
  const [partner, setPartner] = useState<PartnerInfo | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [permissionState, setPermissionState] = useState<'pending' | 'granted' | 'denied'>('pending');
  const [error, setError] = useState('');
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);

  const [language, setLanguage] = useState(searchParams.get('lang') || 'en');
  const [country, setCountry] = useState(searchParams.get('country') || '');
  const girlsOnly = searchParams.get('girlsOnly') === '1';

  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [selectedCam, setSelectedCam] = useState('');
  const [selectedMic, setSelectedMic] = useState('');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_ICE);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const sessionIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const autoSearchOnWsOpenRef = useRef(false);

  // Sync ref for async signal callbacks
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  const stopPeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingIceRef.current = [];
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  }, []);

  // Load TURN credentials
  useEffect(() => {
    fetch('/api/webrtc/turn', { credentials: 'include' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && Array.isArray(json.data?.urls) && json.data.urls.length > 0) {
          const turnServers: RTCIceServer[] = json.data.urls.map((url: string) =>
            url.startsWith('turn:') || url.startsWith('turns:')
              ? { urls: url, username: json.data.username, credential: json.data.credential }
              : { urls: url }
          );
          iceConfigRef.current = { iceServers: turnServers };
        }
      })
      .catch(() => {});
  }, []);

  // Acquire Camera & Microphone cleanly
  const requestMedia = useCallback(async (camId?: string, micId?: string) => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera and microphone access requires HTTPS or a modern browser.');
      }

      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getTracks()) t.stop();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: camId
          ? { deviceId: { exact: camId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: micId
          ? {
              deviceId: { exact: micId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
      });

      if (!mountedRef.current) {
        for (const t of stream.getTracks()) t.stop();
        return null;
      }

      localStreamRef.current = stream;
      setError('');
      setPermissionState('granted');
      setCamEnabled(true);
      setMicEnabled(true);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      setCameras(devices.filter((d) => d.kind === 'videoinput'));
      setMics(devices.filter((d) => d.kind === 'audioinput'));

      return stream;
    } catch (err) {
      setPermissionState('denied');
      setError(
        err instanceof Error
          ? err.message
          : 'Camera or microphone permission denied. Please enable access in browser site settings.'
      );
      return null;
    }
  }, []);

  const sendSignal = useCallback(
    (
      targetSessionId: string,
      type: 'offer' | 'answer' | 'ice-candidate' | 'end',
      payload: unknown
    ) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'VIDEO_SIGNAL',
            sessionId: targetSessionId,
            signal: { type, payload },
          })
        );
      }
    },
    []
  );

  const setupPeerConnection = useCallback(
    (activeSessionId: string, isInitiator: boolean) => {
      stopPeerConnection();

      const pc = new RTCPeerConnection(iceConfigRef.current);
      pcRef.current = pc;

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(activeSessionId, 'ice-candidate', event.candidate.toJSON());
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          setLifecycle('connected');
        } else if (state === 'disconnected') {
          setLifecycle('reconnecting');
          try {
            pc.restartIce();
          } catch {
            // Browser may not support restartIce
          }
        } else if (state === 'failed') {
          setLifecycle('reconnecting');
          try {
            pc.restartIce();
          } catch {
            setLifecycle('disconnected');
          }
        } else if (state === 'closed') {
          setLifecycle('disconnected');
        }
      };

      if (isInitiator) {
        void (async () => {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendSignal(activeSessionId, 'offer', offer);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to create call offer.');
          }
        })();
      }

      return pc;
    },
    [sendSignal, stopPeerConnection]
  );

  const handleServerMessage = useCallback(
    async (msg: ServerMessage) => {
      if (msg.type === 'QUEUE_JOINED' && msg.queueType === 'video') {
        setLifecycle('searching');
        return;
      }

      if (msg.type === 'MATCH_FOUND' && msg.isVideo) {
        autoSearchOnWsOpenRef.current = false;
        setSessionId(msg.sessionId);
        sessionIdRef.current = msg.sessionId;
        setPartner({
          id: msg.partner.id,
          username: msg.partner.username,
          displayName: msg.partner.displayName,
          avatarUrl: msg.partner.avatarUrl,
          country: msg.partner.country,
          language: msg.partner.language,
          premiumBadge: msg.partner.premiumBadge,
          status: 'ONLINE',
        });
        setLifecycle('connecting');
        setupPeerConnection(msg.sessionId, Boolean(msg.isInitiator));
        return;
      }

      if (msg.type === 'VIDEO_SIGNAL') {
        if (msg.sessionId !== sessionIdRef.current) return;
        const pc = pcRef.current;
        if (!pc) return;

        if (msg.signal.type === 'offer') {
          const desc = msg.signal.payload as RTCSessionDescriptionInit;
          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          for (const ice of pendingIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(ice));
          }
          pendingIceRef.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal(msg.sessionId, 'answer', answer);
          return;
        }

        if (msg.signal.type === 'answer') {
          const desc = msg.signal.payload as RTCSessionDescriptionInit;
          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          for (const ice of pendingIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(ice));
          }
          pendingIceRef.current = [];
          setLifecycle('connected');
          return;
        }

        if (msg.signal.type === 'ice-candidate' && msg.signal.payload) {
          const candidate = msg.signal.payload as RTCIceCandidateInit;
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          } else {
            pendingIceRef.current.push(candidate);
          }
          return;
        }

        if (msg.signal.type === 'end') {
          stopPeerConnection();
          setPartner(null);
          setSessionId(null);
          setLifecycle('disconnected');
        }
        return;
      }

      if (msg.type === 'PARTNER_DISCONNECTED' || msg.type === 'SESSION_ENDED') {
        stopPeerConnection();
        setPartner(null);
        setSessionId(null);
        setLifecycle('disconnected');
        return;
      }

      if (msg.type === 'USER_BLOCKED') {
        stopPeerConnection();
        setSafetyModalOpen(false);
        setPartner(null);
        setSessionId(null);
        setLifecycle('idle');
        return;
      }

      if (msg.type === 'ERROR') {
        setError(msg.message);
        if (msg.code === 'GIRLS_ONLY_NOT_ELIGIBLE') {
          setLifecycle('idle');
        }
      }
    },
    [sendSignal, setupPeerConnection, stopPeerConnection]
  );

  const startSearching = useCallback(async () => {
    setError('');
    if (!localStreamRef.current) {
      const stream = await requestMedia(selectedCam || undefined, selectedMic || undefined);
      if (!stream) return;
    }

    const prefs = {
      language: language || undefined,
      country: country || undefined,
      girlsOnly: girlsOnly || undefined,
    };

    autoSearchOnWsOpenRef.current = true;
    setLifecycle('searching');

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'JOIN_VIDEO_QUEUE', preferences: prefs }));
      return;
    }

    try {
      const ws = await createAuthenticatedWebSocket();
      if (!mountedRef.current) {
        ws.close();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (autoSearchOnWsOpenRef.current) {
          ws.send(JSON.stringify({ type: 'JOIN_VIDEO_QUEUE', preferences: prefs }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ServerMessage;
          void handleServerMessage(parsed);
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setLifecycle((prev) => (prev === 'connected' ? 'reconnecting' : prev));
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect signaling server.');
      setLifecycle('idle');
    }
  }, [country, girlsOnly, handleServerMessage, language, requestMedia, selectedCam, selectedMic]);

  // Pre-call local preview + clean shutdown on unmount (never depend on session state)
  useEffect(() => {
    mountedRef.current = true;
    const autostart = searchParams.get('autostart') === '1';
    const initTimer = setTimeout(() => {
      void requestMedia().then((stream) => {
        if (stream && mountedRef.current && autostart) {
          void startSearching();
        }
      });
    }, 0);

    return () => {
      clearTimeout(initTimer);
      mountedRef.current = false;
      stopPeerConnection();
      stopLocalMedia();
      const ws = wsRef.current;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
        }
        ws.close();
      }
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = () => {
    const next = !micEnabled;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const next = !camEnabled;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const handleNext = () => {
    stopPeerConnection();
    const prevSession = sessionIdRef.current;
    setPartner(null);
    setSessionId(null);
    setLifecycle('searching');

    if (prevSession && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'NEXT_USER', sessionId: prevSession }));
    } else {
      void startSearching();
    }
  };

  const handleEndCall = () => {
    autoSearchOnWsOpenRef.current = false;
    stopPeerConnection();
    const prevSession = sessionIdRef.current;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      if (prevSession) {
        wsRef.current.send(JSON.stringify({ type: 'END_SESSION', sessionId: prevSession }));
      } else {
        wsRef.current.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
      }
    }
    setPartner(null);
    setSessionId(null);
    setLifecycle('idle');
  };

  const handleBlockPartner = () => {
    if (!partner) return;
    stopPeerConnection();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'BLOCK_USER', targetId: partner.id }));
    }
    setSafetyModalOpen(false);
    setPartner(null);
    setSessionId(null);
    setLifecycle('idle');
  };

  return (
    <PageTransition className="max-w-5xl mx-auto space-y-5">
      {/* Top Status & Partner Card */}
      <GlassCard variant="elevated" padding="sm" className="px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-2xl bg-accent-50 border border-accent-200 flex items-center justify-center">
              <Video className="w-4 h-4 text-accent-600" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-base text-ink">
                  {partner ? partner.displayName || partner.username : 'One-to-One Video Call'}
                </h1>
                {partner?.premiumBadge && (
                  <GlassBadge tone="accent">
                    <Crown className="w-3 h-3" /> Plus
                  </GlassBadge>
                )}
              </div>
              <p className="text-xs text-ink-secondary">
                {partner
                  ? `@${partner.username} · ${partner.language.toUpperCase()}${partner.country ? ` · ${partner.country}` : ''}`
                  : 'Camera preview and real WebRTC matching'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <GlassBadge
              tone={
                lifecycle === 'connected'
                  ? 'success'
                  : lifecycle === 'searching' || lifecycle === 'connecting' || lifecycle === 'reconnecting'
                  ? 'accent'
                  : lifecycle === 'disconnected'
                  ? 'warning'
                  : 'neutral'
              }
              dot
              pulseDot={lifecycle === 'connected' || lifecycle === 'searching' || lifecycle === 'connecting'}
            >
              {lifecycle === 'idle' && 'Camera Ready'}
              {lifecycle === 'searching' && 'Searching'}
              {lifecycle === 'connecting' && 'Connecting'}
              {lifecycle === 'connected' && 'Connected'}
              {lifecycle === 'reconnecting' && 'Reconnecting'}
              {lifecycle === 'disconnected' && 'Disconnected'}
            </GlassBadge>

            {partner && (
              <GlassButton
                variant="secondary"
                size="sm"
                onClick={() => setSafetyModalOpen(true)}
                leftIcon={<Flag className="w-3.5 h-3.5 text-red-600" />}
              >
                Report
              </GlassButton>
            )}
          </div>
        </div>
      </GlassCard>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          {permissionState === 'denied' && (
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => requestMedia(selectedCam || undefined, selectedMic || undefined)}
            >
              Retry Permissions
            </GlassButton>
          )}
        </div>
      )}

      {/* Video Stage — Strictly zero heavy 3D rendering during live video */}
      <div className="relative w-full aspect-[4/3] sm:aspect-video rounded-3xl overflow-hidden bg-[#18181B] border border-white/80 shadow-glass-lg">
        {/* Remote Stranger Video (Audio Unmuted) */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover"
        />

        {/* Overlay states when remote video isn't active yet */}
        {lifecycle !== 'connected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-cement/92 backdrop-blur-md">
            {lifecycle === 'searching' || lifecycle === 'connecting' || lifecycle === 'reconnecting' ? (
              <div className="space-y-4">
                <div className="mx-auto w-16 h-16 rounded-3xl bg-white border border-border shadow-glass flex items-center justify-center">
                  <Loader2 className="w-7 h-7 text-accent-600 animate-spin" />
                </div>
                <p className="font-display text-xl font-bold text-ink">
                  {lifecycle === 'searching' && 'Searching for a video partner…'}
                  {lifecycle === 'connecting' && 'Establishing encrypted WebRTC call…'}
                  {lifecycle === 'reconnecting' && 'Connection interrupted — attempting ICE recovery…'}
                </p>
                <p className="text-xs text-ink-secondary">
                  Queue: Video Chat ({language ? language.toUpperCase() : 'Global'})
                </p>
              </div>
            ) : (
              <div className="max-w-md w-full space-y-4">
                <h2 className="font-display text-2xl font-bold text-ink">
                  {lifecycle === 'disconnected' ? 'Call ended' : 'Preview & Start Video Calling'}
                </h2>
                <p className="text-xs sm:text-sm text-ink-secondary">
                  Verify your camera preview in the corner window, then click Start Matching. No screen sharing or file sharing is supported.
                </p>

                <div className="grid sm:grid-cols-2 gap-2.5 text-left">
                  <select
                    aria-label="Camera device"
                    value={selectedCam}
                    onChange={(e) => {
                      setSelectedCam(e.target.value);
                      void requestMedia(e.target.value, selectedMic || undefined);
                    }}
                    className="input py-2 text-xs"
                  >
                    <option value="">Default Camera</option>
                    {cameras.map((cam, idx) => (
                      <option key={cam.deviceId || idx} value={cam.deviceId}>
                        {cam.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Microphone device"
                    value={selectedMic}
                    onChange={(e) => {
                      setSelectedMic(e.target.value);
                      void requestMedia(selectedCam || undefined, e.target.value);
                    }}
                    className="input py-2 text-xs"
                  >
                    <option value="">Default Microphone</option>
                    {mics.map((mic, idx) => (
                      <option key={mic.deviceId || idx} value={mic.deviceId}>
                        {mic.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    aria-label="Preferred language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="input py-2 text-xs"
                  >
                    <option value="">Any Language</option>
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                    <option value="ta">Tamil</option>
                    <option value="es">Spanish</option>
                  </select>
                  <select
                    aria-label="Country preference"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="input py-2 text-xs"
                  >
                    <option value="">Global (Any Country)</option>
                    <option value="IN">India</option>
                    <option value="US">United States</option>
                    <option value="GB">UK</option>
                  </select>
                </div>

                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <GlassButton
                    variant="primary"
                    size="md"
                    disabled={permissionState !== 'granted'}
                    onClick={startSearching}
                  >
                    Find Video Partner
                  </GlassButton>
                  <Link to="/match" className="btn-secondary px-4 py-2.5 text-sm">
                    Mode Select
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Local Picture-in-Picture Camera Preview (Muted & Mirrored) */}
        <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 w-28 sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden bg-ink border-2 border-white/85 shadow-glass z-20">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover -scale-x-100"
          />
          {!camEnabled && (
            <div className="absolute inset-0 bg-ink/85 flex items-center justify-center text-white text-[11px] font-medium">
              Camera Off
            </div>
          )}
        </div>
      </div>

      {/* Responsive Touch-Friendly Call Controls */}
      <GlassCard variant="elevated" padding="sm">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <GlassButton
            variant={micEnabled ? 'secondary' : 'danger'}
            onClick={toggleMic}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
            leftIcon={micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          >
            {micEnabled ? 'Mute' : 'Unmute'}
          </GlassButton>

          <GlassButton
            variant={camEnabled ? 'secondary' : 'danger'}
            onClick={toggleCam}
            aria-label={camEnabled ? 'Turn camera off' : 'Turn camera on'}
            leftIcon={camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          >
            {camEnabled ? 'Camera On' : 'Camera Off'}
          </GlassButton>

          {(lifecycle === 'connected' || lifecycle === 'connecting' || lifecycle === 'disconnected') && (
            <GlassButton
              variant="primary"
              onClick={handleNext}
              leftIcon={<FastForward className="w-4 h-4" />}
            >
              Next
            </GlassButton>
          )}

          {lifecycle !== 'idle' && (
            <GlassButton
              variant="danger"
              onClick={handleEndCall}
              leftIcon={<PhoneOff className="w-4 h-4" />}
            >
              End Call
            </GlassButton>
          )}
        </div>
      </GlassCard>

      {partner && (
        <SafetyActionModal
          isOpen={safetyModalOpen}
          targetId={partner.id}
          targetName={partner.displayName || partner.username}
          onClose={() => setSafetyModalOpen(false)}
          onBlocked={handleBlockPartner}
        />
      )}
    </PageTransition>
  );
}
