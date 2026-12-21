// ─────────────────────────────────────────────────────────────
//  src/services/database.js  —  MongoDB Connection
//
//  Mongoose provides a thin abstraction over the MongoDB Node
//  driver.  We export a single async function rather than
//  calling mongoose.connect() inline in index.js so that:
//    • The connection logic is testable in isolation.
//    • We can cleanly log success/failure with context.
//    • Retry logic or connection pooling can be added here
//      without touching any other file.
// ─────────────────────────────────────────────────────────────

const mongoose = require('mongoose');
const chalk    = require('chalk');
const fs       = require('fs');
const path     = require('path');

let memoryServer = null;

/**
 * Opens and maintains a MongoDB connection for the lifetime of
 * the process. If MONGO_URI is not set, boots an embedded
 * self-hosted MongoDB instance persisted under ./data/db.
 */
async function connectDB() {
  mongoose.connection.on('connected',    () => console.log(chalk.green('  ✔  MongoDB connected')));
  mongoose.connection.on('disconnected', () => console.log(chalk.yellow('  ⚡  MongoDB disconnected — Mongoose will auto-retry')));
  mongoose.connection.on('error',  (err) => console.error(chalk.red('  ✖  MongoDB error:'), err));

  let uri = process.env.MONGO_URI;

  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const dbPath = path.join(__dirname, '..', '..', 'data', 'db');
    fs.mkdirSync(dbPath, { recursive: true });

    console.log(chalk.cyan(`  ↳  MONGO_URI not set — starting self-hosted local MongoDB in ${dbPath}`));
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });
    uri = memoryServer.getUri('friday');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
}

async function closeDB() {
  await mongoose.connection.close().catch(() => {});
  if (memoryServer) {
    await memoryServer.stop().catch(() => {});
    memoryServer = null;
  }
}

module.exports = connectDB;
module.exports.closeDB = closeDB;