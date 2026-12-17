import { useState, useEffect, useRef, useCallback } from 'react';
import { ServerMessage, UserProfile } from '@randomvibz/shared';

interface VideoSession {
  id: string;
  partner: UserProfile;
  status: 'connecting' | 'connected' | 'ended';
  localStream?: MediaStream;
  remoteStream?: MediaStream;
  peerConnection?: RTCPeerConnection;
}

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    // TURN servers would be added here from backend
  ],
};

export function VideoChatPage() {
  const [session, setSession] = useState<VideoSession | null>(null);
  const [isInQueue, setIsInQueue] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [preferences, setPreferences] = useState({ country: '', language: 'en' });
  const [localVideoOn, setLocalVideoOn] = useState(true);
  const [localAudioOn, setLocalAudioOn] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [error, setError] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout>();
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const pendingIceCandidatesRef = useRef<(RTCIceCandidate | RTCIceCandidateInit)[]>([]);

  // Get TURN credentials from backend
  const [turnConfig, setTurnConfig] = useState<RTCConfiguration>(ICE_SERVERS);

  useEffect(() => {
    fetch('/api/webrtc/turn', { credentials: 'include' })
      .then(r => r.json())
      .then(data => {
        if (data.success && data.data.urls.length > 0) {
          setTurnConfig({
            iceServers: [
              ...ICE_SERVERS.iceServers,
              ...data.data.urls.map((url: string) => ({
                urls: url,
                username: data.data.username,
                credential: data.data.credential,
              })),
            ],
          });
        }
      })
      .catch(() => {});
  }, []);

  // WebSocket connection
  const connectWebSocket = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const token = document.cookie
      .split('; ')
      .find(row => row.startsWith('accessToken='))
      ?.split('=')[1];

    if (!token) return;

    const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws?token=${token}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionStatus('connected');
      if (isInQueue) {
        ws.send(JSON.stringify({
          type: 'JOIN_VIDEO_QUEUE',
          preferences,
        }));
      }
    };

    ws.onmessage = (event) => {
      try {
        const message: ServerMessage = JSON.parse(event.data);
        handleServerMessage(message);
      } catch (err) {
        console.error('Failed to parse message:', err);
      }
    };

    ws.onclose = () => {
      setConnectionStatus('disconnected');
      reconnectTimeoutRef.current = setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = () => {
      setConnectionStatus('disconnected');
    };
  }, [isInQueue, preferences]);

  // Type guard functions for ServerMessage
  const isQueueJoined = (msg: ServerMessage): msg is ServerMessage & { type: 'QUEUE_JOINED'; queueType: 'text' | 'video' } => msg.type === 'QUEUE_JOINED';
  const isMatchFound = (msg: ServerMessage): msg is ServerMessage & { type: 'MATCH_FOUND'; sessionId: string; partner: UserProfile; isVideo: boolean } => msg.type === 'MATCH_FOUND';
  const isVideoSignalOffer = (msg: ServerMessage): msg is ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'offer'; payload: RTCSessionDescriptionInit } } => msg.type === 'VIDEO_SIGNAL' && msg.signal.type === 'offer';
  const isVideoSignalAnswer = (msg: ServerMessage): msg is ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'answer'; payload: RTCSessionDescriptionInit } } => msg.type === 'VIDEO_SIGNAL' && msg.signal.type === 'answer';
  const isVideoSignalIceCandidate = (msg: ServerMessage): msg is ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'ice-candidate'; payload: RTCIceCandidateInit } } => msg.type === 'VIDEO_SIGNAL' && msg.signal.type === 'ice-candidate';
  const isVideoSignalEnd = (msg: ServerMessage): msg is ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'end'; payload: null } } => msg.type === 'VIDEO_SIGNAL' && msg.signal.type === 'end';
  const isPartnerDisconnected = (msg: ServerMessage): msg is ServerMessage & { type: 'PARTNER_DISCONNECTED'; sessionId: string } => msg.type === 'PARTNER_DISCONNECTED';
  const isSessionEnded = (msg: ServerMessage): msg is ServerMessage & { type: 'SESSION_ENDED'; sessionId: string } => msg.type === 'SESSION_ENDED';
  const isError = (msg: ServerMessage): msg is ServerMessage & { type: 'ERROR'; code: string; message: string } => msg.type === 'ERROR';

  const handleServerMessage = async (message: ServerMessage) => {
    if (isQueueJoined(message)) {
      setIsInQueue(true);
      return;
    }

    if (isMatchFound(message)) {
      if (!message.isVideo) return;
      await handleMatchFound(message);
      return;
    }

    if (isVideoSignalOffer(message)) {
      await handleVideoSignalOffer(message);
      return;
    }

    if (isVideoSignalAnswer(message)) {
      await handleVideoSignalAnswer(message);
      return;
    }

    if (isVideoSignalIceCandidate(message)) {
      await handleVideoSignalIceCandidate(message);
      return;
    }

    if (isVideoSignalEnd(message)) {
      handlePartnerDisconnected();
      return;
    }

    if (isPartnerDisconnected(message)) {
      handlePartnerDisconnected();
      return;
    }

    if (isSessionEnded(message)) {
      handleSessionEnded();
      return;
    }

    if (isError(message)) {
      setError(`${message.code}: ${message.message}`);
      return;
    }
  };

  const handleMatchFound = async (message: ServerMessage & { type: 'MATCH_FOUND'; sessionId: string; partner: UserProfile; isVideo: boolean }) => {
    setSession({
      id: message.sessionId,
      partner: message.partner,
      status: 'connecting',
    });
    setIsInQueue(false);
    setConnectionStatus('connecting');
    setError('');

    // Initialize WebRTC
    await initializePeerConnection(message.sessionId, true);
  };

  const initializePeerConnection = async (sessionId: string, isInitiator: boolean) => {
    const pc = new RTCPeerConnection(turnConfig);
    (session as any).peerConnection = pc;

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendSignal(sessionId, {
          type: 'ice-candidate',
          payload: event.candidate.toJSON(),
        });
      }
    };

    // Handle remote stream
    pc.ontrack = (event) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
      setSession(prev => prev ? { ...prev, remoteStream: event.streams[0], status: 'connected' } : null);
    };

    // Handle connection state
    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      if (pc.connectionState === 'connected') {
        setSession(prev => prev ? { ...prev, status: 'connected' } : null);
        startCallTimer();
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setConnectionStatus('disconnected');
      }
    };

    // Get local media
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      setSession(prev => prev ? { ...prev, localStream: stream } : null);

      if (isInitiator) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal(sessionId, {
          type: 'offer',
          payload: offer,
        });
      }
    } catch (err) {
      console.error('Failed to get media:', err);
      setError('Camera/microphone access denied. Please allow permissions.');
    }
  };

  const handleVideoSignalOffer = async (message: ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'offer'; payload: RTCSessionDescriptionInit } }) => {
    if (!session?.peerConnection) return;

    const pc = session.peerConnection;
    const signal = message.signal;

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal(message.sessionId, {
        type: 'answer',
        payload: answer,
      });
    } catch (err) {
      console.error('Signal handling error:', err);
    }
  };

  const handleVideoSignalAnswer = async (message: ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'answer'; payload: RTCSessionDescriptionInit } }) => {
    if (!session?.peerConnection) return;

    const pc = session.peerConnection;
    const signal = message.signal;

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
      // Process pending ICE candidates
      pendingIceCandidatesRef.current.forEach(candidate => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        pc.addIceCandidate(candidate as any);
      });
      pendingIceCandidatesRef.current = [];
    } catch (err) {
      console.error('Signal handling error:', err);
    }
  };

  const handleVideoSignalIceCandidate = async (message: ServerMessage & { type: 'VIDEO_SIGNAL'; sessionId: string; fromUserId: string; signal: { type: 'ice-candidate'; payload: RTCIceCandidateInit } }) => {
    if (!session?.peerConnection) return;

    const pc = session.peerConnection;
    const signal = message.signal;

    try {
      if (pc.remoteDescription) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await pc.addIceCandidate(signal.payload as any);
      } else {
        pendingIceCandidatesRef.current.push(signal.payload as RTCIceCandidateInit);
      }
    } catch (err) {
      console.error('Signal handling error:', err);
    }
  };

  const sendSignal = (sessionId: string, signal: { type: string; payload: any }) => {
    wsRef.current?.send(JSON.stringify({
      type: 'VIDEO_SIGNAL',
      sessionId,
      signal,
    }));
  };

  const joinQueue = () => {
    setIsInQueue(true);
    connectWebSocket();
  };

  const leaveQueue = () => {
    wsRef.current?.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
    setIsInQueue(false);
  };

  const handleNext = () => {
    if (!session) return;
    cleanupSession();
    wsRef.current?.send(JSON.stringify({
      type: 'NEXT_USER',
      sessionId: session.id,
    }));
  };

  const handleEnd = () => {
    if (!session) return;
    wsRef.current?.send(JSON.stringify({
      type: 'END_SESSION',
      sessionId: session.id,
    }));
    cleanupSession();
  };

  const handleReport = () => {
    if (!session) return;
    wsRef.current?.send(JSON.stringify({
      type: 'REPORT_USER',
      targetId: session.partner.id,
      reason: 'INAPPROPRIATE_BEHAVIOR',
    }));
  };

  const handleBlock = () => {
    if (!session) return;
    wsRef.current?.send(JSON.stringify({
      type: 'BLOCK_USER',
      targetId: session.partner.id,
    }));
  };

  const toggleVideo = () => {
    if (session?.localStream) {
      const videoTrack = session.localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setLocalVideoOn(videoTrack.enabled);
      }
    }
  };

  const toggleAudio = () => {
    if (session?.localStream) {
      const audioTrack = session.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setLocalAudioOn(audioTrack.enabled);
      }
    }
  };

  const startCallTimer = () => {
    if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
    setCallDuration(0);
    durationIntervalRef.current = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);
  };

  const stopCallTimer = () => {
    if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
  };

  const cleanupSession = () => {
    stopCallTimer();
    session?.localStream?.getTracks().forEach(track => track.stop());
    session?.peerConnection?.close();
    pendingIceCandidatesRef.current = [];
    setSession(null);
    setCallDuration(0);
  };

  const handlePartnerDisconnected = () => {
    setSession(prev => prev ? { ...prev, status: 'ended' } : null);
    stopCallTimer();
    // Auto-find next after 3 seconds
    setTimeout(() => {
      if (session) handleNext();
    }, 3000);
  };

  const handleSessionEnded = () => {
    cleanupSession();
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (durationIntervalRef.current) clearInterval(durationIntervalRef.current);
      wsRef.current?.close();
      session?.localStream?.getTracks().forEach(track => track.stop());
      session?.peerConnection?.close();
    };
  }, [session]);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-black">
      {/* Video Area */}
      <div className="flex-1 relative overflow-hidden">
        {/* Remote Video (Partner) */}
        <div className="absolute inset-0 video-container">
          <video
            ref={remoteVideoRef}
            className="video-element"
            autoPlay
            playsInline
            muted
            style={{ display: session?.remoteStream ? 'block' : 'none' }}
          />
          {!session?.remoteStream && (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              <div className="text-center text-white/50">
                <svg className="w-24 h-24 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                <p className="text-lg">{session?.partner?.username || 'Waiting for partner...'}</p>
                <p className="text-sm mt-1">{session?.status === 'connecting' ? 'Connecting...' : 'No video stream'}</p>
              </div>
            </div>
          )}
        </div>

        {/* Local Video (Self View) - Picture in Picture */}
        <div className="absolute bottom-4 right-4 w-48 h-36 md:w-64 md:h-48 rounded-xl overflow-hidden border-2 border-primary-500/30 bg-dark-500 z-10" style={{ display: session?.localStream ? 'block' : 'none' }}>
          <video
            ref={localVideoRef}
            className="video-element-mirror w-full h-full"
            autoPlay
            playsInline
            muted
          />
          <div className="absolute bottom-2 left-2 right-2 flex gap-1 justify-center">
            <button
              onClick={toggleVideo}
              className={`p-2 rounded-lg transition-colors ${
                localVideoOn ? 'bg-primary-600 text-white' : 'bg-red-600 text-white'
              }`}
              aria-label={localVideoOn ? 'Turn off camera' : 'Turn on camera'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {localVideoOn ? (
                  <>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </>
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                )}
              </svg>
            </button>
            <button
              onClick={toggleAudio}
              className={`p-2 rounded-lg transition-colors ${
                localAudioOn ? 'bg-primary-600 text-white' : 'bg-red-600 text-white'
              }`}
              aria-label={localAudioOn ? 'Mute microphone' : 'Unmute microphone'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {localAudioOn ? (
                  <>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6m0 0l3.5 3.5" />
                  </>
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h4m11 1a1 1 0 011 1v4a1 1 0 01-1 1h-4M12 19a7 7 0 007-7m-7 7l10-10" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Connection Status */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${
            connectionStatus === 'connected' ? 'bg-green-400' :
            connectionStatus === 'connecting' ? 'bg-yellow-400 animate-pulse' : 'bg-red-400'
          }`} />
          <span className="text-white/80 text-sm font-medium px-3 py-1 rounded-full bg-black/50 backdrop-blur">
            {connectionStatus}
          </span>
        </div>

        {/* Call Duration */}
        {session && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10">
            <span className="text-white/90 text-lg font-mono font-medium px-4 py-1 rounded-full bg-black/50 backdrop-blur">
              {formatDuration(callDuration)}
            </span>
          </div>
        )}

        {/* Partner Info */}
        {session && (
          <div className="absolute bottom-4 left-4 z-10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center">
              <span className="font-bold text-white text-sm">{session.partner.username?.[0]?.toUpperCase() || '?'}</span>
            </div>
            <div className="text-left">
              <p className="text-white font-medium">{session.partner.username}</p>
              <p className="text-white/60 text-xs flex items-center gap-1">
                {session.partner.country && (
                  <>
                    <span>{getCountryFlag(session.partner.country)}</span>
                    {session.partner.country}
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Error Toast */}
        {error && (
          <div className="absolute top-4 right-4 z-20 max-w-md animate-slide-down">
            <div className="bg-red-600/90 backdrop-blur text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3">
              <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
              <span className="text-sm">{error}</span>
              <button onClick={() => setError('')} className="ml-2 text-white/70 hover:text-white">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="card border-t border-dark-300 p-4 flex-shrink-0">
        {!session && !isInQueue && (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <select
              value={preferences.country}
              onChange={(e) => setPreferences(p => ({ ...p, country: e.target.value }))}
              className="input text-sm py-2 px-3 w-full sm:w-auto"
            >
              <option value="">Any Country</option>
              <option value="US">United States</option>
              <option value="GB">United Kingdom</option>
              <option value="CA">Canada</option>
              <option value="AU">Australia</option>
              <option value="DE">Germany</option>
              <option value="FR">France</option>
              <option value="JP">Japan</option>
              <option value="BR">Brazil</option>
              <option value="IN">India</option>
            </select>
            <select
              value={preferences.language}
              onChange={(e) => setPreferences(p => ({ ...p, language: e.target.value }))}
              className="input text-sm py-2 px-3 w-full sm:w-auto"
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="de">German</option>
              <option value="ja">Japanese</option>
              <option value="pt">Portuguese</option>
              <option value="ko">Korean</option>
              <option value="zh">Chinese</option>
            </select>
            <button onClick={joinQueue} className="btn bg-gradient-to-r from-pink-600 to-pink-500 text-white px-8 py-3 shadow-neon-pink hover:shadow-neon-purple">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Start Video Chat
            </button>
          </div>
        )}

        {isInQueue && !session && (
          <div className="flex items-center justify-center gap-4 text-primary-400">
            <svg className="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <span className="text-lg">Finding a match...</span>
            <button onClick={leaveQueue} className="btn-ghost">Cancel</button>
          </div>
        )}

        {session && (
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={toggleVideo}
              className={`p-3 rounded-xl transition-all ${
                localVideoOn ? 'bg-primary-600 text-white hover:bg-primary-500' : 'bg-red-600 text-white hover:bg-red-500'
              }`}
              aria-label={localVideoOn ? 'Turn off camera' : 'Turn on camera'}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {localVideoOn ? (
                  <>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </>
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                )}
              </svg>
            </button>

            <button
              onClick={toggleAudio}
              className={`p-3 rounded-xl transition-all ${
                localAudioOn ? 'bg-primary-600 text-white hover:bg-primary-500' : 'bg-red-600 text-white hover:bg-red-500'
              }`}
              aria-label={localAudioOn ? 'Mute microphone' : 'Unmute microphone'}
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {localAudioOn ? (
                  <>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6m0 0l3.5 3.5" />
                  </>
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h4m11 1a1 1 0 011 1v4a1 1 0 01-1 1h-4M12 19a7 7 0 007-7m-7 7l10-10" />
                )}
              </svg>
            </button>

            <button
              onClick={handleNext}
              className="btn-secondary px-6 py-3"
              title="Next User"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
              <span className="hidden sm:inline">Next</span>
            </button>

            <button
              onClick={handleEnd}
              className="btn-danger px-6 py-3"
              title="End Call"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span className="hidden sm:inline">End</span>
            </button>

            <div className="relative group">
              <button className="btn-ghost p-3 text-red-400 hover:text-red-300" title="More options">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                </svg>
              </button>
              <div className="absolute bottom-full right-0 mb-2 w-40 glass-strong rounded-xl py-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                <button onClick={handleReport} className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/10">Report User</button>
                <button onClick={handleBlock} className="w-full text-left px-4 py-2 text-sm text-orange-400 hover:bg-orange-500/10">Block User</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function getCountryFlag(countryCode: string): string {
  if (countryCode.length !== 2) return '🏳️';
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}