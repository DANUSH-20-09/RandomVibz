import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';

/**
 * Coordinates outgoing TYPING_START / TYPING_STOP frames with a 2-second idle debounce
 * and exposes incoming partner typing state for real-time chat views.
 */
export function useTypingIndicator(
  wsRef: MutableRefObject<WebSocket | null>,
  sessionIdRef: MutableRefObject<string | null>
) {
  const [partnerTyping, setPartnerTyping] = useState(false);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentTypingRef = useRef(false);

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (stopTimerRef.current) {
        clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
      const sid = sessionIdRef.current;
      if (!sid || wsRef.current?.readyState !== WebSocket.OPEN) {
        sentTypingRef.current = false;
        return;
      }
      if (isTyping && !sentTypingRef.current) {
        wsRef.current.send(JSON.stringify({ type: 'TYPING_START', sessionId: sid }));
        sentTypingRef.current = true;
      } else if (!isTyping && sentTypingRef.current) {
        wsRef.current.send(JSON.stringify({ type: 'TYPING_STOP', sessionId: sid }));
        sentTypingRef.current = false;
      }
    },
    [sessionIdRef, wsRef]
  );

  const notifyInputChange = useCallback(
    (value: string) => {
      if (!value.trim()) {
        sendTyping(false);
        return;
      }
      sendTyping(true);
      stopTimerRef.current = setTimeout(() => {
        sendTyping(false);
      }, 2000);
    },
    [sendTyping]
  );

  const resetTyping = useCallback(() => {
    sendTyping(false);
    setPartnerTyping(false);
  }, [sendTyping]);

  useEffect(() => {
    return () => {
      if (stopTimerRef.current) {
        clearTimeout(stopTimerRef.current);
      }
    };
  }, []);

  return {
    partnerTyping,
    setPartnerTyping,
    sendTyping,
    notifyInputChange,
    resetTyping,
  };
}
