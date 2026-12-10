import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { startPaymentTimerWorker, stopPaymentTimerWorker } from './services/paymentTimer.service';
import { initSocketServer } from './services/socket.service';

const app = createApp();
const server = http.createServer(app);

initSocketServer(server);
startPaymentTimerWorker();

server.listen(env.PORT, () => {
  console.log(`Restro backend listening on http://localhost:${env.PORT}`);
});

function shutdown() {
  stopPaymentTimerWorker();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
