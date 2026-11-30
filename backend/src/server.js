'use strict';

const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const ipfsService = require('./services/ipfs.service');
const app = require('./app');
const logger = require('./utils/logger');

let server;

async function startServer() {
  try {
    await connectDB();

    ipfsService
      .checkIpfsHealth()
      .then((info) => logger.info({ ipfsVersion: info?.Version }, 'IPFS Kubo node reachable'))
      .catch((err) =>
        logger.warn({ err }, 'IPFS node is not reachable at startup; document uploads will wait')
      );

    server = app.listen(env.PORT, () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, 'DigiLocker backend listening');
    });
  } catch (err) {
    logger.fatal({ err }, 'Failed to start backend server');
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down gracefully...');
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startServer();
}

module.exports = { startServer, shutdown };
