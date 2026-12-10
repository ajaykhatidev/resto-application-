import { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { getAllowedOrigins } from '../config/env';
import { verifyAccessToken } from '../utils/jwt';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (token) {
      try {
        const user = verifyAccessToken(token);
        if (user.restaurantId) {
          socket.join(`restaurant:${user.restaurantId}`);
        }
      } catch {
        // Ignore invalid tokens; client can still join public session rooms
      }
    }

    socket.on('join:session', (sessionId: string) => {
      if (typeof sessionId === 'string' && sessionId.length > 0) {
        socket.join(`session:${sessionId}`);
      }
    });

    socket.on('join:public-menu', (restaurantId: string) => {
      if (typeof restaurantId === 'string' && restaurantId.length > 0) {
        socket.join(`public-menu:${restaurantId}`);
      }
    });

    socket.on('join:restaurant', (restaurantId: string) => {
      if (typeof restaurantId === 'string' && restaurantId.length > 0 && token) {
        try {
          const user = verifyAccessToken(token);
          if (user.restaurantId === restaurantId) {
            socket.join(`restaurant:${restaurantId}`);
          }
        } catch {
          // Ignore unauthorized room join
        }
      }
    });
  });

  return io;
}

export function emitRestaurantEvent(restaurantId: string, event: string, payload: unknown) {
  if (!io) return;
  io.to(`restaurant:${restaurantId}`).emit(event, payload);
}

export function emitSessionEvent(sessionId: string, event: string, payload: unknown) {
  if (!io) return;
  io.to(`session:${sessionId}`).emit(event, payload);
}

export function emitPublicMenuEvent(restaurantId: string, payload: unknown) {
  if (!io) return;
  io.to(`public-menu:${restaurantId}`).emit('menu:updated', payload);
}
