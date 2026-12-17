import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { useOnlineCount } from '../useOnlineCount';

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];

  url: string;
  readyState = MockWebSocket.CONNECTING;
  sent: string[] = [];
  close = vi.fn(() => {
    this.readyState = MockWebSocket.CLOSED;
  });
  private listeners = new Map<string, Set<(ev: unknown) => void>>();

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  addEventListener(type: string, fn: (ev: unknown) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(fn);
  }

  send(data: string) {
    this.sent.push(data);
  }

  emitOpen() {
    this.readyState = MockWebSocket.OPEN;
    for (const fn of this.listeners.get('open') ?? []) {
      fn({});
    }
  }

  emitMessage(payload: unknown) {
    const ev = { data: JSON.stringify(payload) };
    for (const fn of this.listeners.get('message') ?? []) {
      fn(ev);
    }
  }
}

describe('useOnlineCount', () => {
  const originalFetch = global.fetch;
  const originalWebSocket = global.WebSocket;

  beforeEach(() => {
    MockWebSocket.instances = [];
    global.WebSocket = MockWebSocket as unknown as typeof WebSocket;
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { onlineUsers: 1 } }),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    global.WebSocket = originalWebSocket;
    vi.restoreAllMocks();
  });

  it('fetches initial count and updates immediately from /ws/presence stream', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result, unmount } = renderHook(() => useOnlineCount(), { wrapper });

    await waitFor(() => expect(result.current).toBe(1));
    await waitFor(() => expect(MockWebSocket.instances.length).toBe(1));

    const ws = MockWebSocket.instances[0];
    expect(ws.url).toContain('/ws/presence?clientId=');

    act(() => {
      ws.emitOpen();
    });
    expect(ws.sent).toContain(JSON.stringify({ type: 'REQUEST_ONLINE_COUNT' }));

    act(() => {
      ws.emitMessage({ type: 'ONLINE_COUNT', count: 4 });
    });
    expect(result.current).toBe(4);

    unmount();
    expect(ws.close).toHaveBeenCalled();
  });
});
