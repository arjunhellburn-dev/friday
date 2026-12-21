const { Schema, model, models } = require('mongoose');

const EconomyProfileSchema = new Schema(
  {
    guildId:     { type: String, required: true, index: true },
    userId:      { type: String, required: true, index: true },
    wallet:      { type: Number, default: 500, min: 0 },
    bank:        { type: Number, default: 0,   min: 0 },
    dailyStreak: { type: Number, default: 0,   min: 0 },
    lastDailyAt: { type: Date,   default: null },
    totalWon:    { type: Number, default: 0,   min: 0 },
    totalLost:   { type: Number, default: 0,   min: 0 },
    gamesPlayed: { type: Number, default: 0,   min: 0 },
  },
  { timestamps: true }
);

EconomyProfileSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.EconomyProfile ?? model('EconomyProfile', EconomyProfileSchema);
