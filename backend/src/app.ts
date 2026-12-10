import path from 'path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getAllowedOrigins } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import kitchenRoutes from './routes/kitchen.routes';
import publicRoutes from './routes/public.routes';
import restroRoutes from './routes/restro.routes';
import waiterRoutes from './routes/waiter.routes';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: getAllowedOrigins(),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve locally uploaded menu item images and payment QR images
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/restro', restroRoutes);
  app.use('/api/kitchen', kitchenRoutes);
  app.use('/api/waiter', waiterRoutes);
  app.use('/api/public', publicRoutes);

  app.use((_req, res) => {
    res.status(404).json({ message: 'API route not found' });
  });

  app.use(errorHandler);

  return app;
}
