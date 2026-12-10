import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string) || 'http://localhost:5000';

export function createStaffSocket(restaurantId: string): Socket {
  const socket = io(SOCKET_URL, {
    auth: { token: getAccessToken() },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    socket.emit('join:restaurant', restaurantId);
  });

  return socket;
}

export function createCustomerSessionSocket(sessionId: string): Socket {
  const socket = io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    socket.emit('join:session', sessionId);
  });

  return socket;
}

export function createPublicMenuSocket(restaurantId: string): Socket {
  const socket = io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    socket.emit('join:public-menu', restaurantId);
  });

  return socket;
}
