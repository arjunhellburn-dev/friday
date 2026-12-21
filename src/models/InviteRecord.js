const { Schema, model, models } = require('mongoose');

const InviteStatsSchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    userId:  { type: String, required: true, index: true },
    regular: { type: Number, default: 0 },
    left:    { type: Number, default: 0 },
    fake:    { type: Number, default: 0 },
    bonus:   { type: Number, default: 0 },
  },
  { timestamps: true }
);

InviteStatsSchema.index({ guildId: 1, userId: 1 }, { unique: true });

const InviteAttributionSchema = new Schema(
  {
    guildId:    { type: String, required: true, index: true },
    memberId:   { type: String, required: true },
    inviterId:  { type: String, default: null },
    inviteCode: { type: String, default: null },
    isFake:     { type: Boolean, default: false },
    leftServer: { type: Boolean, default: false },
  },
  { timestamps: true }
);

InviteAttributionSchema.index({ guildId: 1, memberId: 1 }, { unique: true });

const InviteStats = models.InviteStats ?? model('InviteStats', InviteStatsSchema);
const InviteAttribution = models.InviteAttribution ?? model('InviteAttribution', InviteAttributionSchema);

module.exports = { InviteStats, InviteAttribution };
