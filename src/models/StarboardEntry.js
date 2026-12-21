const { Schema, model, models } = require('mongoose');

const StarboardEntrySchema = new Schema(
  {
    guildId:            { type: String, required: true, index: true },
    sourceChannelId:    { type: String, required: true },
    sourceMessageId:    { type: String, required: true, unique: true, index: true },
    starboardMessageId: { type: String, default: null },
    starCount:          { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = models.StarboardEntry ?? model('StarboardEntry', StarboardEntrySchema);
