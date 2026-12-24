import { useCallback, useEffect, useRef, useState } from 'react';
import type { RtcIceCandidatePayload, RtcSessionDescriptionPayload } from '@randomvibz/shared';
import { apiFetch } from '../utils/api';

const DEFAULT_STUN_SERVERS: string[] = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

const ICE_STALL_RESTART_MS = 4500;
const CONNECTION_TIMEOUT_MS = 12000;

export interface TurnEnvConfig {
  turnUrls?: string;
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

interface BufferedSignal {
  sessionId: string;
  signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload?: unknown };
}

/**
 * Builds fallback ICE servers combining Google free STUN servers and optional
 * client-configured TURN credentials from VITE_TURN_URLS / VITE_TURN_* env vars.
 */
export function buildFallbackIceServers(envConfig?: TurnEnvConfig): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: DEFAULT_STUN_SERVERS }];
  const rawTurnUrls = (
    envConfig?.turnUrls ??
    envConfig?.turnUrl ??
    (import.meta.env.VITE_TURN_URLS as string | undefined) ??
    (import.meta.env.VITE_TURN_URL as string | undefined)
  )?.trim();
  const username = (
    envConfig?.turnUsername ?? (import.meta.env.VITE_TURN_USERNAME as string | undefined)
  )?.trim();
  const credential = (
    envConfig?.turnCredential ?? (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)
  )?.trim();

  if (rawTurnUrls) {
    const parsedUrls = rawTurnUrls
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (parsedUrls.length > 0) {
      servers.push({
        urls: parsedUrls.length === 1 ? parsedUrls[0] : parsedUrls,
        ...(username ? { username } : {}),
        ...(credential ? { credential } : {}),
      });
    }
  }
  return servers;
}

/**
 * Translates browser getUserMedia DOMExceptions into actionable user instructions.
 */
export function formatMediaPermissionError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Camera or microphone permission was denied. Enable permissions in your browser address bar and tap Retry.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'No camera or microphone was detected on this device. Connect a device and tap Retry.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Your camera or microphone is in use by another application. Close the other app and tap Retry.';
    }
  }
  return 'Unable to access your camera or microphone. Check device permissions and tap Retry.';
}

/**
 * Orders H.264 and VP8 codecs first when supported by RTCRtpTransceiver so iOS Safari
 * negotiates smoothly with desktop/Android without breaking default fallback codecs.
 */
function preferCompatibleVideoCodecs(pc: RTCPeerConnection) {
  try {
    if (typeof RTCRtpSender === 'undefined' || typeof RTCRtpSender.getCapabilities !== 'function') {
      return;
    }
    const videoCaps = RTCRtpSender.getCapabilities('video');
    if (!videoCaps?.codecs?.length) return;

    const h264: typeof videoCaps.codecs = [];
    const vp8: typeof videoCaps.codecs = [];
    const rest: typeof videoCaps.codecs = [];

    for (const codec of videoCaps.codecs) {
      const mime = codec.mimeType.toLowerCase();
      if (mime === 'video/h264') {
        h264.push(codec);
      } else if (mime === 'video/vp8') {
        vp8.push(codec);
      } else {
        rest.push(codec);
      }
    }

    const isAppleWebKit =
      typeof navigator !== 'undefined' &&
      /iPad|iPhone|iPod/.test(navigator.userAgent);
    const ordered = isAppleWebKit ? [...h264, ...vp8, ...rest] : [...vp8, ...h264, ...rest];
    for (const transceiver of pc.getTransceivers()) {
      if (
        (transceiver.sender?.track?.kind === 'video' || transceiver.receiver?.track?.kind === 'video') &&
        typeof transceiver.setCodecPreferences === 'function'
      ) {
        transceiver.setCodecPreferences(ordered);
      }
    }
  } catch {
    // Keep default SDP codec negotiation intact on browsers without setCodecPreferences support
  }
}

export interface UseWebRTCOptions {
  onConnectionConnected?: () => void;
  onConnectionReconnecting?: () => void;
  onConnectionTimedOut?: () => void;
  shouldAttemptReconnect?: () => boolean;
}

export function useWebRTC(options: UseWebRTCOptions = {}) {
  const {
    onConnectionConnected,
    onConnectionReconnecting,
    onConnectionTimedOut,
    shouldAttemptReconnect,
  } = options;

  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);
  const [mediaReady, setMediaReady] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [connectionTimedOut, setConnectionTimedOut] = useState(false);
  const [turnRelayConfigured, setTurnRelayConfigured] = useState<boolean | null>(null);
  const [needsPlaybackUnlock, setNeedsPlaybackUnlock] = useState(false);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isInitiatorRef = useRef<boolean>(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const applyingRemoteDescRef = useRef<boolean>(false);
  const pendingSignalsRef = useRef<BufferedSignal[]>([]);
  const cachedIceServersRef = useRef<RTCIceServer[] | null>(null);
  const iceFetchPromiseRef = useRef<Promise<RTCIceServer[]> | null>(null);
  const iceStallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectionTimeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearRecoveryTimers = useCallback(() => {
    if (iceStallTimerRef.current) {
      clearTimeout(iceStallTimerRef.current);
      iceStallTimerRef.current = null;
    }
    if (connectionTimeoutTimerRef.current) {
      clearTimeout(connectionTimeoutTimerRef.current);
      connectionTimeoutTimerRef.current = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      const auds = devices.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      if (vids.length > 0 && !selectedVideoId) {
        setSelectedVideoId(vids[0].deviceId);
      }
      if (auds.length > 0 && !selectedAudioId) {
        setSelectedAudioId(auds[0].deviceId);
      }
    } catch {
      // Ignore enumerate failure on restricted environments
    }
  }, [selectedAudioId, selectedVideoId]);

  const stopMediaTracks = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setMediaReady(false);
  }, []);

  const requestMedia = useCallback(
    async (videoId?: string, audioId?: string): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Camera and microphone access requires HTTPS or a modern browser.');
        return null;
      }

      setMediaError(null);
      try {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoId
            ? { deviceId: { exact: videoId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: {
            ...(audioId ? { deviceId: { exact: audioId } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.muted = true;
          localVideoRef.current.playsInline = true;
          localVideoRef.current.autoplay = true;
          localVideoRef.current.srcObject = stream;
          void localVideoRef.current.play().catch(() => {});
        }

        stream.getAudioTracks().forEach((t) => {
          t.enabled = isMicOn;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = isCamOn;
        });

        if (pcRef.current) {
          const senders = pcRef.current.getSenders();
          const newVideoTrack = stream.getVideoTracks()[0];
          const newAudioTrack = stream.getAudioTracks()[0];
          if (newVideoTrack) {
            const videoSender = senders.find((s) => s.track?.kind === 'video');
            if (videoSender) await videoSender.replaceTrack(newVideoTrack);
          }
          if (newAudioTrack) {
            const audioSender = senders.find((s) => s.track?.kind === 'audio');
            if (audioSender) await audioSender.replaceTrack(newAudioTrack);
          }
        }

        setMediaReady(true);
        void refreshDevices();
        return stream;
      } catch (err) {
        setMediaError(formatMediaPermissionError(err));
        setMediaReady(false);
        return null;
      }
    },
    [isCamOn, isMicOn, refreshDevices]
  );

  const cleanupPeerConnection = useCallback(() => {
    clearRecoveryTimers();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    wsRef.current = null;
    isInitiatorRef.current = false;
    activeSessionIdRef.current = null;
    applyingRemoteDescRef.current = false;
    pendingIceRef.current = [];
    pendingSignalsRef.current = [];
    setConnectionTimedOut(false);
    setNeedsPlaybackUnlock(false);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.pause();
      remoteVideoRef.current.srcObject = null;
    }
  }, [clearRecoveryTimers]);

  const checkHasTurnUrl = (servers: RTCIceServer[]): boolean =>
    servers.some((srv) => {
      const list = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
      return list.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
    });

  const fetchIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    if (cachedIceServersRef.current) {
      return cachedIceServersRef.current;
    }
    if (iceFetchPromiseRef.current) {
      return iceFetchPromiseRef.current;
    }

    const fallbackServers = buildFallbackIceServers();
    const requestPromise = (async () => {
      try {
        const res = await apiFetch('/api/ice-servers', {
          signal: AbortSignal.timeout(1500),
        });
        const data = await res.json();
        if (data?.success && Array.isArray(data?.data?.iceServers) && data.data.iceServers.length > 0) {
          const serverList = data.data.iceServers as RTCIceServer[];
          const backendHasTurn =
            typeof data.data.relayConfigured === 'boolean'
              ? data.data.relayConfigured
              : checkHasTurnUrl(serverList);
          const resolved =
            backendHasTurn || fallbackServers.length === 1
              ? serverList
              : [...serverList, ...fallbackServers.slice(1)];
          const relayActive = checkHasTurnUrl(resolved);
          setTurnRelayConfigured(relayActive);
          console.info(`[RandomVibz WebRTC] ICE configuration loaded (relay configured: ${relayActive})`);
          cachedIceServersRef.current = resolved;
          return resolved;
        }
        if (data?.success && data?.data?.urls) {
          const backendServer: RTCIceServer = {
            urls: data.data.urls,
            ...(data.data.username ? { username: data.data.username } : {}),
            ...(data.data.credential ? { credential: data.data.credential } : {}),
          };
          const urlList = Array.isArray(data.data.urls)
            ? (data.data.urls as string[])
            : [String(data.data.urls)];
          const backendHasTurn = urlList.some((u) => u.startsWith('turn:') || u.startsWith('turns:'));
          const resolved =
            backendHasTurn || fallbackServers.length === 1
              ? [backendServer]
              : [backendServer, ...fallbackServers.slice(1)];
          const relayActive = checkHasTurnUrl(resolved);
          setTurnRelayConfigured(relayActive);
          console.info(`[RandomVibz WebRTC] ICE configuration loaded (relay configured: ${relayActive})`);
          cachedIceServersRef.current = resolved;
          return resolved;
        }
      } catch {
        // Fallback immediately to Google STUN + optional VITE_TURN_URLS if endpoint timed out
      } finally {
        iceFetchPromiseRef.current = null;
      }
      const fallbackHasTurn = checkHasTurnUrl(fallbackServers);
      setTurnRelayConfigured(fallbackHasTurn);
      console.info(
        `[RandomVibz WebRTC] Using fallback ICE configuration (relay configured: ${fallbackHasTurn})`
      );
      return fallbackServers;
    })();

    iceFetchPromiseRef.current = requestPromise;
    return requestPromise;
  }, []);

  // Pre-warm ICE/TURN credentials on mount so MATCH_FOUND creates RTCPeerConnection immediately
  useEffect(() => {
    void fetchIceServers();
  }, [fetchIceServers]);

  const sendIceRestartOfferIfInitiator = useCallback(
    async (pc: RTCPeerConnection, activeSessionId: string) => {
      try {
        pc.restartIce();
        if (isInitiatorRef.current && pc.signalingState === 'stable') {
          const restartOffer = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(restartOffer);
          const ws = wsRef.current;
          if (ws?.readyState === WebSocket.OPEN && activeSessionIdRef.current === activeSessionId) {
            ws.send(
              JSON.stringify({
                type: 'VIDEO_SIGNAL',
                sessionId: activeSessionId,
                signal: { type: 'offer', payload: restartOffer },
              })
            );
          }
        }
      } catch {
        // Ignore if peer connection closed or renegotiation is in progress
      }
    },
    []
  );

  const scheduleRecoveryTimers = useCallback(
    (pc: RTCPeerConnection, activeSessionId: string) => {
      clearRecoveryTimers();

      iceStallTimerRef.current = setTimeout(() => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        const ice = pc.iceConnectionState;
        const conn = pc.connectionState;
        if (ice !== 'connected' && ice !== 'completed' && conn !== 'connected') {
          console.debug('[RandomVibz WebRTC] ICE stalled, restarting ICE', {
            sessionId: activeSessionId,
            iceConnectionState: ice,
            connectionState: conn,
          });
          if (!shouldAttemptReconnect || shouldAttemptReconnect()) {
            onConnectionReconnecting?.();
          }
          void sendIceRestartOfferIfInitiator(pc, activeSessionId);
        }
      }, ICE_STALL_RESTART_MS);

      connectionTimeoutTimerRef.current = setTimeout(() => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        const ice = pc.iceConnectionState;
        const conn = pc.connectionState;
        if (ice !== 'connected' && ice !== 'completed' && conn !== 'connected') {
          console.debug('[RandomVibz WebRTC] Connection timed out after 12s', {
            sessionId: activeSessionId,
            iceConnectionState: ice,
            connectionState: conn,
          });
          setConnectionTimedOut(true);
          onConnectionTimedOut?.();
        }
      }, CONNECTION_TIMEOUT_MS);
    },
    [clearRecoveryTimers, onConnectionReconnecting, onConnectionTimedOut, sendIceRestartOfferIfInitiator, shouldAttemptReconnect]
  );

  const markMediaConnected = useCallback(() => {
    clearRecoveryTimers();
    setConnectionTimedOut(false);
    onConnectionConnected?.();
    if (remoteVideoRef.current && remoteVideoRef.current.paused) {
      void remoteVideoRef.current.play().catch(() => {});
    }
  }, [clearRecoveryTimers, onConnectionConnected]);

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.splice(0);
    for (const ice of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
    }
  }, []);

  const applySignalToPeer = useCallback(
    async (
      pc: RTCPeerConnection,
      activeSessionId: string,
      signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload?: unknown },
      ws: WebSocket | null
    ) => {
      const isStillCurrent = () =>
        pcRef.current === pc && activeSessionIdRef.current === activeSessionId;

      if (!isStillCurrent()) return;

      if (signal.type === 'offer') {
        applyingRemoteDescRef.current = true;
        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription(signal.payload as RtcSessionDescriptionPayload)
          );
        } finally {
          applyingRemoteDescRef.current = false;
        }
        if (!isStillCurrent()) return;
        await flushPendingIce(pc);
        if (!isStillCurrent()) return;

        const answer = await pc.createAnswer();
        if (!isStillCurrent()) return;
        await pc.setLocalDescription(answer);
        if (!isStillCurrent()) return;

        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'VIDEO_SIGNAL',
              sessionId: activeSessionId,
              signal: { type: 'answer', payload: answer },
            })
          );
        }
      } else if (signal.type === 'answer') {
        applyingRemoteDescRef.current = true;
        try {
          await pc.setRemoteDescription(
            new RTCSessionDescription(signal.payload as RtcSessionDescriptionPayload)
          );
        } finally {
          applyingRemoteDescRef.current = false;
        }
        if (!isStillCurrent()) return;
        await flushPendingIce(pc);
      } else if (signal.type === 'ice-candidate' && signal.payload) {
        const candidate = signal.payload as RtcIceCandidatePayload;
        if (pc.remoteDescription && !applyingRemoteDescRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        } else {
          pendingIceRef.current.push(candidate as RTCIceCandidateInit);
        }
      }
    },
    [flushPendingIce]
  );

  const setupPeerConnection = useCallback(
    async (activeSessionId: string, isInitiator: boolean, ws: WebSocket | null) => {
      cleanupPeerConnection();
      activeSessionIdRef.current = activeSessionId;
      wsRef.current = ws;
      isInitiatorRef.current = isInitiator;
      setConnectionTimedOut(false);

      const iceServers = cachedIceServersRef.current ?? (await fetchIceServers());
      if (activeSessionIdRef.current !== activeSessionId) return;

      const pc = new RTCPeerConnection({
        iceServers,
        iceCandidatePoolSize: 10,
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
      });

      // Reuse already-captured live MediaStream immediately (never re-call getUserMedia on match)
      let stream =
        localStreamRef.current &&
        localStreamRef.current.getTracks().some((t) => t.readyState === 'live')
          ? localStreamRef.current
          : null;

      if (!stream) {
        stream = await requestMedia(selectedVideoId || undefined, selectedAudioId || undefined);
      }
      if (activeSessionIdRef.current !== activeSessionId) {
        pc.close();
        return;
      }

      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream!);
        });
      } else {
        // Allow receive-only playback if the caller's camera/mic is temporarily unavailable
        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }

      preferCompatibleVideoCodecs(pc);

      // Expose pcRef only after transceivers/tracks are ready so buffered offers reply cleanly
      pcRef.current = pc;

      pc.ontrack = (event) => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        const incomingStream = event.streams?.[0] ?? remoteStreamRef.current ?? new MediaStream();
        if (!event.streams?.[0]) {
          incomingStream.addTrack(event.track);
        }
        remoteStreamRef.current = incomingStream;

        const remoteEl = remoteVideoRef.current;
        if (remoteEl) {
          remoteEl.playsInline = true;
          remoteEl.autoplay = true;
          if (remoteEl.srcObject !== incomingStream) {
            remoteEl.srcObject = incomingStream;
          }
          void remoteEl
            .play()
            .then(() => setNeedsPlaybackUnlock(false))
            .catch((err) => {
              if (err instanceof DOMException && err.name === 'NotAllowedError') {
                setNeedsPlaybackUnlock(true);
              }
            });
        }
      };

      // Instant Trickle ICE — never wait for iceGatheringState === 'complete'
      pc.onicecandidate = (event) => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        if (event.candidate && ws?.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'VIDEO_SIGNAL',
              sessionId: activeSessionId,
              signal: {
                type: 'ice-candidate',
                payload: event.candidate.toJSON(),
              },
            })
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        const state = pc.connectionState;
        console.debug('[RandomVibz WebRTC] connectionState', {
          sessionId: activeSessionId,
          connectionState: state,
          iceConnectionState: pc.iceConnectionState,
        });

        if (state === 'connected') {
          markMediaConnected();
        } else if (state === 'disconnected' || state === 'failed') {
          if (!shouldAttemptReconnect || shouldAttemptReconnect()) {
            onConnectionReconnecting?.();
          }
          if (state === 'failed') {
            void sendIceRestartOfferIfInitiator(pc, activeSessionId);
          } else {
            scheduleRecoveryTimers(pc, activeSessionId);
          }
        }
      };

      // Crucial for iOS Safari WebKit where iceConnectionState transitions earlier than connectionState
      pc.oniceconnectionstatechange = () => {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        const iceState = pc.iceConnectionState;
        console.debug('[RandomVibz WebRTC] iceConnectionState', {
          sessionId: activeSessionId,
          iceConnectionState: iceState,
          connectionState: pc.connectionState,
        });

        if (iceState === 'connected' || iceState === 'completed') {
          markMediaConnected();
        } else if (iceState === 'failed') {
          if (!shouldAttemptReconnect || shouldAttemptReconnect()) {
            onConnectionReconnecting?.();
          }
          void sendIceRestartOfferIfInitiator(pc, activeSessionId);
        }
      };

      scheduleRecoveryTimers(pc, activeSessionId);

      // Replay any early offer/ICE candidates received while ICE servers were resolving
      const bufferedForSession = pendingSignalsRef.current.filter(
        (item) => item.sessionId === activeSessionId
      );
      pendingSignalsRef.current = [];
      for (const item of bufferedForSession) {
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        await applySignalToPeer(pc, activeSessionId, item.signal, ws);
      }

      if (isInitiator && pcRef.current === pc && activeSessionIdRef.current === activeSessionId) {
        const offer = await pc.createOffer();
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        await pc.setLocalDescription(offer);
        if (pcRef.current !== pc || activeSessionIdRef.current !== activeSessionId) return;
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'VIDEO_SIGNAL',
              sessionId: activeSessionId,
              signal: {
                type: 'offer',
                payload: offer,
              },
            })
          );
        }
      }
    },
    [
      applySignalToPeer,
      cleanupPeerConnection,
      fetchIceServers,
      markMediaConnected,
      onConnectionReconnecting,
      requestMedia,
      scheduleRecoveryTimers,
      selectedAudioId,
      selectedVideoId,
      sendIceRestartOfferIfInitiator,
      shouldAttemptReconnect,
    ]
  );

  const unlockRemotePlayback = useCallback(() => {
    const remoteEl = remoteVideoRef.current;
    if (!remoteEl) return;
    void remoteEl
      .play()
      .then(() => setNeedsPlaybackUnlock(false))
      .catch(() => {});
  }, []);

  const retryPeerConnection = useCallback(() => {
    const pc = pcRef.current;
    const session = activeSessionIdRef.current;
    if (!pc || !session) return;
    setConnectionTimedOut(false);
    setNeedsPlaybackUnlock(false);
    onConnectionReconnecting?.();
    scheduleRecoveryTimers(pc, session);
    void sendIceRestartOfferIfInitiator(pc, session);
  }, [onConnectionReconnecting, scheduleRecoveryTimers, sendIceRestartOfferIfInitiator]);

  const handleVideoSignal = useCallback(
    async (
      activeSessionId: string,
      signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload?: unknown },
      ws: WebSocket | null
    ) => {
      const pc = pcRef.current;
      if (!pc || activeSessionIdRef.current !== activeSessionId) {
        if (pendingSignalsRef.current.length < 40) {
          pendingSignalsRef.current.push({ sessionId: activeSessionId, signal });
        }
        return;
      }

      await applySignalToPeer(pc, activeSessionId, signal, ws);
    },
    [applySignalToPeer]
  );

  const toggleMic = useCallback(() => {
    setIsMicOn((prev) => {
      const next = !prev;
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
      return next;
    });
  }, []);

  const toggleCam = useCallback(() => {
    setIsCamOn((prev) => {
      const next = !prev;
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      return next;
    });
  }, []);

  const flipCamera = useCallback(() => {
    if (videoDevices.length < 2) {
      void requestMedia(selectedVideoId || undefined, selectedAudioId || undefined);
      return;
    }
    const idx = videoDevices.findIndex((d) => d.deviceId === selectedVideoId);
    const nextDev = videoDevices[(idx + 1) % videoDevices.length];
    if (nextDev) {
      setSelectedVideoId(nextDev.deviceId);
      void requestMedia(nextDev.deviceId, selectedAudioId || undefined);
    }
  }, [requestMedia, selectedAudioId, selectedVideoId, videoDevices]);

  const selectVideoDevice = useCallback(
    (deviceId: string) => {
      setSelectedVideoId(deviceId);
      void requestMedia(deviceId, selectedAudioId || undefined);
    },
    [requestMedia, selectedAudioId]
  );

  const selectAudioDevice = useCallback(
    (deviceId: string) => {
      setSelectedAudioId(deviceId);
      void requestMedia(selectedVideoId || undefined, deviceId);
    },
    [requestMedia, selectedVideoId]
  );

  return {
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
    flipCamera,
    selectVideoDevice,
    selectAudioDevice,
  };
}
