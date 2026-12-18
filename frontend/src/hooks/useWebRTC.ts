import { useCallback, useRef, useState } from 'react';
import type { RtcIceCandidatePayload, RtcSessionDescriptionPayload } from '@randomvibz/shared';
import { apiUrl } from '../utils/api';

const DEFAULT_STUN_SERVERS: string[] = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
];

export interface TurnEnvConfig {
  turnUrl?: string;
  turnUsername?: string;
  turnCredential?: string;
}

/**
 * Builds fallback ICE servers combining Google free STUN servers and optional
 * client-configured TURN credentials from VITE_TURN_* environment variables.
 */
export function buildFallbackIceServers(envConfig?: TurnEnvConfig): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: DEFAULT_STUN_SERVERS }];
  const turnUrl = (envConfig?.turnUrl ?? (import.meta.env.VITE_TURN_URL as string | undefined))?.trim();
  const username = (
    envConfig?.turnUsername ?? (import.meta.env.VITE_TURN_USERNAME as string | undefined)
  )?.trim();
  const credential = (
    envConfig?.turnCredential ?? (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)
  )?.trim();

  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      ...(username ? { username } : {}),
      ...(credential ? { credential } : {}),
    });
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

export interface UseWebRTCOptions {
  onConnectionConnected?: () => void;
  onConnectionReconnecting?: () => void;
  shouldAttemptReconnect?: () => boolean;
}

export function useWebRTC(options: UseWebRTCOptions = {}) {
  const { onConnectionConnected, onConnectionReconnecting, shouldAttemptReconnect } = options;

  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);
  const [mediaReady, setMediaReady] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        // Release previous hardware stream before opening new camera/microphone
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
          localVideoRef.current.srcObject = stream;
        }

        // Preserve mute/cam toggles across device switches
        stream.getAudioTracks().forEach((t) => {
          t.enabled = isMicOn;
        });
        stream.getVideoTracks().forEach((t) => {
          t.enabled = isCamOn;
        });

        // Replace live tracks on active peer connection without tearing down call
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
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingIceRef.current = [];
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const fetchIceServers = useCallback(async (): Promise<RTCIceServer[]> => {
    const fallbackServers = buildFallbackIceServers();
    try {
      const res = await fetch(apiUrl('/api/webrtc/turn'), { credentials: 'include' });
      const data = await res.json();
      if (data?.success && data?.data?.urls) {
        const backendServer: RTCIceServer = {
          urls: data.data.urls,
          ...(data.data.username ? { username: data.data.username } : {}),
          ...(data.data.credential ? { credential: data.data.credential } : {}),
        };
        const hasTurnUrl = Array.isArray(data.data.urls)
          ? data.data.urls.some((u: string) => u.startsWith('turn:') || u.startsWith('turns:'))
          : String(data.data.urls).startsWith('turn:') || String(data.data.urls).startsWith('turns:');
        if (hasTurnUrl || fallbackServers.length === 1) {
          return [backendServer];
        }
        return [backendServer, ...fallbackServers.slice(1)];
      }
    } catch {
      // Fallback to public STUN + optional VITE_TURN_* if backend TURN endpoint unreachable
    }
    return fallbackServers;
  }, []);

  const setupPeerConnection = useCallback(
    async (activeSessionId: string, isInitiator: boolean, ws: WebSocket | null) => {
      cleanupPeerConnection();
      const iceServers = await fetchIceServers();
      const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 6 });
      pcRef.current = pc;

      let stream = localStreamRef.current;
      if (!stream) {
        stream = await requestMedia(selectedVideoId || undefined, selectedAudioId || undefined);
      }
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream!);
        });
      }

      pc.ontrack = (event) => {
        const remoteStream = event.streams[0];
        if (remoteStream && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
      };

      pc.onicecandidate = (event) => {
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
        const state = pc.connectionState;
        if (state === 'connected') {
          onConnectionConnected?.();
          if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
        } else if (state === 'disconnected') {
          if (!shouldAttemptReconnect || shouldAttemptReconnect()) {
            onConnectionReconnecting?.();
            reconnectTimerRef.current = setTimeout(() => {
              if (pcRef.current && pcRef.current.connectionState === 'disconnected') {
                try {
                  pcRef.current.restartIce();
                } catch {
                  // Ignore if peer closed during restart
                }
              }
            }, 3000);
          }
        } else if (state === 'failed') {
          if (!shouldAttemptReconnect || shouldAttemptReconnect()) {
            onConnectionReconnecting?.();
            try {
              pcRef.current?.restartIce();
            } catch {
              // Ignore
            }
          }
        }
      };

      if (isInitiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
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
      cleanupPeerConnection,
      fetchIceServers,
      onConnectionConnected,
      onConnectionReconnecting,
      requestMedia,
      selectedAudioId,
      selectedVideoId,
      shouldAttemptReconnect,
    ]
  );

  const handleVideoSignal = useCallback(
    async (
      activeSessionId: string,
      signal: { type: 'offer' | 'answer' | 'ice-candidate' | 'end'; payload?: unknown },
      ws: WebSocket | null
    ) => {
      const pc = pcRef.current;
      if (!pc) return;

      if (signal.type === 'offer') {
        await pc.setRemoteDescription(
          new RTCSessionDescription(signal.payload as RtcSessionDescriptionPayload)
        );
        for (const ice of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(ice));
        }
        pendingIceRef.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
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
        await pc.setRemoteDescription(
          new RTCSessionDescription(signal.payload as RtcSessionDescriptionPayload)
        );
        for (const ice of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(ice));
        }
        pendingIceRef.current = [];
      } else if (signal.type === 'ice-candidate' && signal.payload) {
        const candidate = signal.payload as RtcIceCandidatePayload;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          pendingIceRef.current.push(candidate as RTCIceCandidateInit);
        }
      }
    },
    []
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
    videoDevices,
    audioDevices,
    selectedVideoId,
    selectedAudioId,
    refreshDevices,
    requestMedia,
    stopMediaTracks,
    cleanupPeerConnection,
    setupPeerConnection,
    handleVideoSignal,
    toggleMic,
    toggleCam,
    flipCamera,
    selectVideoDevice,
    selectAudioDevice,
  };
}
