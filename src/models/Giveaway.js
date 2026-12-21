const { Schema, model, models } = require('mongoose');

const GiveawaySchema = new Schema(
  {
    guildId:     { type: String, required: true, index: true },
    channelId:   { type: String, required: true },
    messageId:   { type: String, required: true, unique: true, index: true },
    hostId:      { type: String, required: true },
    prize:       { type: String, required: true },
    winnerCount: { type: Number, default: 1 },
    entries:     { type: [String], default: [] },
    winners:     { type: [String], default: [] },
    endsAt:      { type: Date,   required: true, index: true },
    ended:       { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = models.Giveaway ?? model('Giveaway', GiveawaySchema);
