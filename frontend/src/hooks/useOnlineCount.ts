import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ServerMessage } from '@randomvibz/shared';
import { getPresenceClientId } from '../utils/presence';

interface OnlineMetricsPayload {
  onlineUsers: number;
}

const ONLINE_QUERY_KEY = ['metrics', 'online'] as const;

/**
 * Subscribes to live online user counts via a lightweight WebSocket presence channel
 * backed by an immediate initial HTTP read so the counter updates within milliseconds
 * of opening any page without waiting for a polling interval.
 */
export function useOnlineCount(): number {
  const queryClient = useQueryClient();
  const [liveCount, setLiveCount] = useState<number | null>(null);

  const { data } = useQuery<OnlineMetricsPayload>({
    queryKey: ONLINE_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch('/api/metrics/online');
      if (!res.ok) return { onlineUsers: 0 };
      const json = await res.json();
      return json?.data ?? { onlineUsers: 0 };
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let reconnectAttempt = 0;

    const connect = () => {
      if (cancelled) return;

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const clientId = encodeURIComponent(getPresenceClientId());
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws/presence?clientId=${clientId}`);
        socket = ws;

        ws.addEventListener('open', () => {
          reconnectAttempt = 0;
          if (!cancelled && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'REQUEST_ONLINE_COUNT' }));
          }
        });

        ws.addEventListener('message', (event) => {
          if (cancelled) return;
          try {
            const msg = JSON.parse(event.data as string) as ServerMessage;
            if (msg.type === 'ONLINE_COUNT' && typeof msg.count === 'number') {
              setLiveCount(msg.count);
              queryClient.setQueryData<OnlineMetricsPayload>(ONLINE_QUERY_KEY, {
                onlineUsers: msg.count,
              });
            }
          } catch {
            // Ignore malformed presence frame
          }
        });

        ws.addEventListener('close', () => {
          if (socket === ws) {
            socket = null;
          }
          if (cancelled) return;
          const delay = Math.min(1500 * Math.pow(2, reconnectAttempt), 5000);
          reconnectAttempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        });

        ws.addEventListener('error', () => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.close();
          }
        });
      } catch {
        // Silent fallback to HTTP query if WebSocket constructor is blocked in test environments
      }
    };

    // Defer 0ms so React StrictMode's throwaway mount clears before opening an extra socket
    const initTimer = window.setTimeout(connect, 0);

    const handleNetworkOnline = () => {
      void queryClient.invalidateQueries({ queryKey: ONLINE_QUERY_KEY });
      if (!socket || socket.readyState === WebSocket.CLOSED) {
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        connect();
      }
    };

    window.addEventListener('online', handleNetworkOnline);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      window.removeEventListener('online', handleNetworkOnline);
      if (socket) {
        const closingSocket = socket;
        socket = null;
        if (closingSocket.readyState === WebSocket.CONNECTING) {
          closingSocket.addEventListener('open', () => closingSocket.close(1000, 'Unmount'), {
            once: true,
          });
        } else if (closingSocket.readyState === WebSocket.OPEN) {
          closingSocket.close(1000, 'Unmount');
        }
      }
    };
  }, [queryClient]);

  return liveCount ?? data?.onlineUsers ?? 0;
}
