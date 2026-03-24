import app from './app.js';
import { logger } from './lib/logging.js';
import { prisma } from './lib/prisma.js';
import { initCronJobs, stopCronJobs } from './cron/index.js';
import type { Server } from 'http';

const PORT = process.env.PORT || 4000;

let server: Server;

async function main() {
  try {
    await prisma.$connect();
    logger.info('Connected to database');

    initCronJobs();

    server = app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

main();

async function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  stopCronJobs();
  if (server) {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
