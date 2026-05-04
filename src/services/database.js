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

/**
 * Opens and maintains a MongoDB connection for the lifetime of
 * the process.  Mongoose automatically handles reconnection on
 * transient failures, so we only need to call this once.
 */
async function connectDB() {
  // Mongoose emits detailed connection lifecycle events.
  // Wiring them up here means we get visibility in the console
  // whenever the connection state changes (useful in production).
  mongoose.connection.on('connected',    () => console.log(chalk.green('  ✔  MongoDB connected')));
  mongoose.connection.on('disconnected', () => console.log(chalk.yellow('  ⚡  MongoDB disconnected — Mongoose will auto-retry')));
  mongoose.connection.on('error',  (err) => console.error(chalk.red('  ✖  MongoDB error:'), err));

  await mongoose.connect(process.env.MONGO_URI, {
    // These options silence two deprecation warnings from the
    // MongoDB Node driver and are recommended for all new projects.
    serverSelectionTimeoutMS: 5000,  // fail fast if DB is unreachable on startup
    socketTimeoutMS: 45000,          // close sockets idle longer than 45 s
  });
}

module.exports = connectDB;