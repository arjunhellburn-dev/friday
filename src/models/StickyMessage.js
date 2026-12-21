const { Schema, model, models } = require('mongoose');

const StickyMessageSchema = new Schema(
  {
    guildId:       { type: String,  required: true, index: true },
    channelId:     { type: String,  required: true, unique: true, index: true },
    title:         { type: String,  default: '📌 Sticky Note' },
    content:       { type: String,  required: true },
    lastMessageId: { type: String,  default: null },
    enabled:       { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = models.StickyMessage ?? model('StickyMessage', StickyMessageSchema);
