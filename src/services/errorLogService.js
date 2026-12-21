const ErrorLog = require('../models/ErrorLog');
const mongoose = require('mongoose');

// Keep a fast in-memory ring buffer so /errorlogs works even if DB is lagging.
const MAX_BUFFER = 50;
const recentBuffer = [];

/**
 * Records an error to both the in-memory ring buffer and MongoDB (best-effort).
 */
async function captureError(source, error, context = {}) {
  const message = error?.message ? String(error.message) : String(error);
  const stack = error?.stack ? String(error.stack).slice(0, 3500) : '';

  const entry = {
    source,
    message: message.slice(0, 1000),
    stack,
    guildId: context.guildId ?? null,
    userId: context.userId ?? null,
    commandName: context.commandName ?? null,
    createdAt: new Date(),
  };

  recentBuffer.unshift(entry);
  if (recentBuffer.length > MAX_BUFFER) {
    recentBuffer.pop();
  }

  if (mongoose.connection.readyState === 1) {
    await ErrorLog.create(entry).catch(() => {});
  }
}

/**
 * Returns recent error logs from MongoDB (falling back to in-memory buffer).
 */
async function getRecentErrors(limit = 10) {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  if (mongoose.connection.readyState === 1) {
    try {
      const docs = await ErrorLog.find().sort({ createdAt: -1 }).limit(safeLimit).lean();
      if (docs.length > 0) return docs;
    } catch {
      // fall through to buffer
    }
  }
  return recentBuffer.slice(0, safeLimit);
}

/**
 * Clears all stored error logs from MongoDB and memory.
 */
async function clearErrors() {
  recentBuffer.length = 0;
  if (mongoose.connection.readyState === 1) {
    const res = await ErrorLog.deleteMany({});
    return res.deletedCount ?? 0;
  }
  return 0;
}

module.exports = {
  captureError,
  getRecentErrors,
  clearErrors,
};
