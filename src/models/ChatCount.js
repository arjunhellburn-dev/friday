const { Schema, model, models } = require('mongoose');

const ChatCountSchema = new Schema(
  {
    guildId:       { type: String, required: true, index: true },
    userId:        { type: String, required: true, index: true },
    count:         { type: Number, default: 0, min: 0 },
    lastMessageAt: { type: Date,   default: Date.now },
  },
  { timestamps: true }
);

ChatCountSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.ChatCount ?? model('ChatCount', ChatCountSchema);
