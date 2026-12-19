import { createContext, useContext, useEffect, useMemo } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);
export function SocketProvider({ children }) {
  const { user } = useAuth();
  const token = user && localStorage.getItem('token');
  const socket = useMemo(
    () =>
      token
        ? io(import.meta.env.VITE_SERVER_URL || 'http://localhost:8000', {
            autoConnect: false,
            auth: { token },
          })
        : null,
    [token],
  );
  const value = useMemo(() => ({ current: socket }), [socket]);
  useEffect(() => {
    socket?.connect();
    return () => {
      socket?.disconnect();
    };
  }, [socket]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
export const useSocket = () => useContext(SocketContext);
