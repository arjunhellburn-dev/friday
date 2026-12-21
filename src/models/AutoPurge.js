const { Schema, model, models } = require('mongoose');

const AutoPurgeSchema = new Schema(
  {
    guildId:    { type: String,  required: true, index: true },
    channelId:  { type: String,  required: true, unique: true, index: true },
    intervalMs: { type: Number,  required: true },
    lastRunAt:  { type: Date,    default: Date.now },
    enabled:    { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

module.exports = models.AutoPurge ?? model('AutoPurge', AutoPurgeSchema);
