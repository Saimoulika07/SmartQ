import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth.js';
import { getAccessToken } from '../services/apiClient.js';
import { API_BASE_URL } from '../utils/constants.js';

export const SocketContext = createContext(null);

const getSocketOrigin = () => API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '');

export function SocketProvider({ children }) {
  const { user, isAuthenticated, restoreSession } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const seenEventIdsRef = useRef(new Set());

  const dismissNotification = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      setNotifications([]);
      return;
    }

    const token = getAccessToken();
    if (!token) {
      return;
    }

    const socket = io(getSocketOrigin(), {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      auth: (cb) => {
        cb({ token: getAccessToken() || '' });
      },
    });

    socketRef.current = socket;

    const handleConnect = () => {
      setConnected(true);
    };

    const handleReconnect = () => {
      setConnected(true);
      setReconnectCount((c) => c + 1);
    };

    const handleDisconnect = () => {
      setConnected(false);
    };

    const handleConnectError = async (err) => {
      setConnected(false);
      if (err?.message === 'INVALID_TOKEN' || err?.message === 'UNAUTHORIZED') {
        try {
          const freshToken = await restoreSession();
          if (freshToken && socketRef.current) {
            socketRef.current.connect();
          }
        } catch {
          // Existing AuthContext handles logout on failed refresh.
        }
      }
    };

    const handleNotification = (payload) => {
      if (!payload) return;
      const id = payload.eventId || `${Date.now()}-${Math.random()}`;
      if (seenEventIdsRef.current.has(id)) return;
      seenEventIdsRef.current.add(id);
      if (seenEventIdsRef.current.size > 200) {
        seenEventIdsRef.current.clear();
      }
      setNotifications((prev) => [{ id, ...payload }, ...prev].slice(0, 5));
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.io.on('reconnect', handleReconnect);
    socket.on('notification:new', handleNotification);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.io.off('reconnect', handleReconnect);
      socket.off('notification:new', handleNotification);
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [isAuthenticated, user?._id, user?.role, restoreSession]);

  const subscribe = useCallback((eventName, handler) => {
    const socket = socketRef.current;
    if (!socket || typeof handler !== 'function') return () => {};
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, []);

  const value = useMemo(
    () => ({
      connected,
      reconnectCount,
      notifications,
      dismissNotification,
      subscribe,
    }),
    [connected, reconnectCount, notifications, dismissNotification, subscribe]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  return (
    ctx || {
      connected: false,
      reconnectCount: 0,
      notifications: [],
      dismissNotification: () => {},
      subscribe: () => () => {},
    }
  );
}

/**
 * Subscribes to a Socket.IO event with deduplication on eventId and automatic cleanup.
 */
export function useSocketEvent(eventName, handler) {
  const { subscribe, connected } = useSocket();
  const handlerRef = useRef(handler);
  const seenRef = useRef(new Set());

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!connected || !eventName) return undefined;
    return subscribe(eventName, (payload) => {
      if (payload?.eventId) {
        if (seenRef.current.has(payload.eventId)) return;
        seenRef.current.add(payload.eventId);
        if (seenRef.current.size > 300) seenRef.current.clear();
      }
      handlerRef.current?.(payload);
    });
  }, [connected, eventName, subscribe]);
}
