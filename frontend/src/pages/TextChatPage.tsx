import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { ServerMessage, TextMessage, UserProfile } from '@randomvibz/shared';

interface ChatSession {
  id: string;
  partner: UserProfile;
  messages: TextMessage[];
  status: 'connecting' | 'active' | 'ended';
}

export function TextChatPage() {
  const { user } = useAuth();
  const [session, setSession] = useState<ChatSession | null>(null);
  const [isInQueue, setIsInQueue] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [preferences, setPreferences] = useState({ country: '', language: 'en' });
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  // Scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [session?.messages, scrollToBottom]);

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
          type: 'JOIN_TEXT_QUEUE',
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
      // Reconnect after 3 seconds
      reconnectTimeoutRef.current = setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = () => {
      setConnectionStatus('disconnected');
    };
  }, [isInQueue, preferences]);

  const handleServerMessage = (message: ServerMessage) => {
    switch (message.type) {
      case 'QUEUE_JOINED':
        setIsInQueue(true);
        break;

      case 'MATCH_FOUND':
        if (message.isVideo) return; // Wrong queue
        setSession({
          id: message.sessionId,
          partner: { ...message.partner, status: 'ONLINE' as const },
          messages: [],
          status: 'active',
        });
        setIsInQueue(false);
        break;

      case 'TEXT_MESSAGE':
        setSession(prev => prev ? {
          ...prev,
          messages: [...prev.messages, { ...message.message, sessionId: message.sessionId }],
        } : null);
        break;

      case 'PARTNER_DISCONNECTED':
        setSession(prev => prev ? { ...prev, status: 'ended' } : null);
        break;

      case 'SESSION_ENDED':
        setSession(null);
        break;

      case 'ERROR':
        console.error('Server error:', message.code, message.message);
        break;
    }
  };

  const joinQueue = () => {
    setIsInQueue(true);
    connectWebSocket();
  };

  const leaveQueue = () => {
    wsRef.current?.send(JSON.stringify({ type: 'LEAVE_QUEUE' }));
    setIsInQueue(false);
  };

  const sendMessage = () => {
    if (!messageInput.trim() || !session) return;

    wsRef.current?.send(JSON.stringify({
      type: 'TEXT_MESSAGE',
      sessionId: session.id,
      content: messageInput.trim(),
    }));

    setMessageInput('');
  };

  const handleNext = () => {
    if (!session) return;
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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      wsRef.current?.close();
    };
  }, []);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Chat Header */}
      <div className="card border-b border-dark-300 px-4 py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              {session?.partner?.avatarUrl ? (
                <img src={session.partner.avatarUrl} alt={session.partner.username} className="w-10 h-10 rounded-full" />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-pink-500 flex items-center justify-center">
                  <span className="font-bold text-white">{session?.partner?.username?.[0]?.toUpperCase() || '?'}</span>
                </div>
              )}
              <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-dark-500 ${
                session?.status === 'active' ? 'bg-green-400' : 'bg-dark-200'
              }`} />
            </div>
            <div>
              <h2 className="font-semibold">{session?.partner?.username || 'Random Chat'}</h2>
              <div className="flex items-center gap-2 text-xs text-dark-100">
                <span className={`flex items-center gap-1 ${
                  connectionStatus === 'connected' ? 'text-green-400' :
                  connectionStatus === 'connecting' ? 'text-yellow-400' : 'text-red-400'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                  {connectionStatus}
                </span>
                {session?.partner?.country && (
                  <span className="flex items-center gap-1">
                    <span>{getCountryFlag(session.partner.country)}</span>
                    {session.partner.country}
                  </span>
                )}
              </div>
            </div>
          </div>

          {!session && !isInQueue && (
            <div className="flex gap-3">
              <select
                value={preferences.country}
                onChange={(e) => setPreferences(p => ({ ...p, country: e.target.value }))}
                className="input text-sm py-2 px-3 w-auto"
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
                className="input text-sm py-2 px-3 w-auto"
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
              <button onClick={joinQueue} className="btn-primary">
                Start Chat
              </button>
            </div>
          )}

          {isInQueue && !session && (
            <div className="flex items-center gap-3 text-primary-400">
              <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Finding a match...</span>
              <button onClick={leaveQueue} className="btn-ghost text-sm">Cancel</button>
            </div>
          )}

          {session && (
            <div className="flex gap-2">
              <button onClick={handleNext} className="btn-secondary text-sm" title="Next User">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                </svg>
                Next
              </button>
              <button onClick={handleEnd} className="btn-danger text-sm" title="End Chat">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                End
              </button>
              <div className="relative group">
                <button className="btn-ghost text-sm text-red-400 hover:text-red-300" title="More options">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                  </svg>
                </button>
                <div className="absolute right-0 top-full mt-2 w-40 glass-strong rounded-xl py-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                  <button onClick={handleReport} className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-red-500/10">Report User</button>
                  <button onClick={handleBlock} className="w-full text-left px-4 py-2 text-sm text-orange-400 hover:bg-orange-500/10">Block User</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite">
        {!session && !isInQueue && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <svg className="w-24 h-24 text-dark-200 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
            <h3 className="font-display text-xl font-bold mb-2">No active chat</h3>
            <p className="text-dark-100 mb-6">Click "Start Chat" to connect with a random person</p>
          </div>
        )}

        {session && session.messages.length === 0 && (
          <div className="text-center text-dark-100 py-8">
            <p>Connected with <strong>{session.partner.username}</strong></p>
            <p className="text-sm text-dark-200 mt-1">Say hello!</p>
          </div>
        )}

        {session && session.messages.map((msg) => (
          <div
            key={msg.id}
            className={`chat-message ${msg.senderId === user?.id ? 'chat-message-own' : 'chat-message-other'}`}
          >
            <div className="text-sm text-dark-200 mb-1">
              {msg.senderId === user?.id ? 'You' : session.partner.username}
              <span className="ml-2 text-xs">{new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <p className="whitespace-pre-wrap">{msg.content}</p>
          </div>
        ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input */}
      {session && (
        <div className="card border-t border-dark-300 p-4 flex-shrink-0">
          <div className="flex gap-3">
            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
              className="input flex-1"
              placeholder="Type a message..."
              maxLength={5000}
              autoFocus
            />
            <button
              onClick={sendMessage}
              disabled={!messageInput.trim()}
              className="btn-primary px-6"
              aria-label="Send message"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function getCountryFlag(countryCode: string): string {
  if (countryCode.length !== 2) return '🏳️';
  const codePoints = countryCode.toUpperCase().split('').map(char => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}