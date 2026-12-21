const { Schema, model, models } = require('mongoose');

const ErrorLogSchema = new Schema(
  {
    source: {
      type: String,
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: true,
    },
    stack: {
      type: String,
      default: '',
    },
    guildId: {
      type: String,
      default: null,
    },
    userId: {
      type: String,
      default: null,
    },
    commandName: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// Automatically expire error logs after 14 days so collection stays bounded.
ErrorLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 14 * 24 * 60 * 60 });

module.exports = models.ErrorLog ?? model('ErrorLog', ErrorLogSchema);
