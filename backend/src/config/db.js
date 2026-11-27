'use strict';

const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

/**
 * Establishes the Mongoose connection to MongoDB.
 * @param {string} [uri]
 */
async function connectDB(uri = env.MONGO_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });

  logger.info({ host: conn.connection.host, db: conn.connection.name }, 'MongoDB connected');
  return conn.connection;
}

/**
 * Gracefully closes the active Mongoose connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
}

module.exports = {
  connectDB,
  disconnectDB,
};
