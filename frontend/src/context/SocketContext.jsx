import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { getAccessToken, refreshSession } from '../lib/api';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { status } = useAuth();
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (status !== 'authenticated') return undefined;
    const s = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      // Fresh token on every (re)connect attempt
      auth: (cb) => cb({ token: getAccessToken() }),
      transports: ['websocket', 'polling'],
    });
    s.on('connect_error', async (err) => {
      if (err.message === 'UNAUTHORIZED') { try { await refreshSession(); } catch { /* handled by api layer */ } }
    });
    setSocket(s);
    return () => { s.close(); setSocket(null); };
  }, [status]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}
export const useSocket = () => useContext(SocketContext);

// Subscribe to events for the lifetime of a component
export function useSocketEvent(event, handler, deps = []) {
  const socket = useSocket();
  useEffect(() => {
    if (!socket) return undefined;
    socket.on(event, handler);
    return () => socket.off(event, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, event, ...deps]);
}

// Join a workspace room (server checks membership), re-joining after reconnects
export function useWorkspaceRoom(workspaceId) {
  const socket = useSocket();
  useEffect(() => {
    if (!socket || !workspaceId) return undefined;
    const join = () => socket.emit('workspace:join', workspaceId);
    join();
    socket.on('connect', join);
    return () => { socket.off('connect', join); socket.emit('workspace:leave', workspaceId); };
  }, [socket, workspaceId]);
}
