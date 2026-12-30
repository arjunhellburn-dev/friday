const mongoose = require('mongoose');

const MemberLevelSchema = new mongoose.Schema(
  {
    guildId:       { type: String, required: true, index: true },
    userId:        { type: String, required: true, index: true },
    xp:            { type: Number, default: 0 },
    level:         { type: Number, default: 0 },
    totalMessages: { type: Number, default: 0 },
    lastXpAt:      { type: Date,   default: null },
  },
  { timestamps: true }
);

MemberLevelSchema.index({ guildId: 1, userId: 1 }, { unique: true });
MemberLevelSchema.index({ guildId: 1, level: -1, xp: -1 });

module.exports = mongoose.model('MemberLevel', MemberLevelSchema);
