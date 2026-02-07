'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import type { MessageListItem } from '@mailer-lite/shared';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001';

interface WebSocketMessage {
  type: string;
  payload?: unknown;
}

interface UseWebSocketOptions {
  onNewMessage?: (mailboxId: string, message: MessageListItem) => void;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const subscribedMailboxes = useRef<Set<string>>(new Set());
  const reconnectTimeout = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    const token = api.getAccessToken();
    if (!token) return;

    const ws = new WebSocket(`${WS_URL}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      // Authenticate
      ws.send(JSON.stringify({ type: 'auth', token }));
    };

    ws.onmessage = (event) => {
      try {
        const message: WebSocketMessage = JSON.parse(event.data);

        switch (message.type) {
          case 'authenticated':
            setIsAuthenticated(true);
            // Re-subscribe to previously subscribed mailboxes
            for (const mailboxId of subscribedMailboxes.current) {
              ws.send(JSON.stringify({ type: 'subscribe', mailboxId }));
            }
            break;

          case 'message:new':
            const payload = message.payload as { mailboxId: string; message: MessageListItem };
            options.onNewMessage?.(payload.mailboxId, payload.message);
            break;

          case 'error':
            console.error('WebSocket error:', message.payload);
            break;
        }
      } catch (err) {
        console.error('Failed to parse WebSocket message:', err);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      setIsAuthenticated(false);
      wsRef.current = null;

      // Reconnect after 3 seconds
      reconnectTimeout.current = setTimeout(() => {
        connect();
      }, 3000);
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }, [options.onNewMessage]);

  const disconnect = useCallback(() => {
    if (reconnectTimeout.current) {
      clearTimeout(reconnectTimeout.current);
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const subscribe = useCallback((mailboxId: string) => {
    subscribedMailboxes.current.add(mailboxId);
    if (wsRef.current && isAuthenticated) {
      wsRef.current.send(JSON.stringify({ type: 'subscribe', mailboxId }));
    }
  }, [isAuthenticated]);

  const unsubscribe = useCallback((mailboxId: string) => {
    subscribedMailboxes.current.delete(mailboxId);
    if (wsRef.current && isAuthenticated) {
      wsRef.current.send(JSON.stringify({ type: 'unsubscribe', mailboxId }));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    connect();
    return () => disconnect();
  }, [connect, disconnect]);

  return {
    isConnected,
    isAuthenticated,
    subscribe,
    unsubscribe,
    reconnect: connect,
  };
}
