const { Schema, model, models } = require('mongoose');

const BirthdaySchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    userId:  { type: String, required: true, index: true },
    month:   { type: Number, required: true, min: 1, max: 12 },
    day:     { type: Number, required: true, min: 1, max: 31 },
    year:    { type: Number, default: null },
  },
  { timestamps: true }
);

BirthdaySchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.Birthday ?? model('Birthday', BirthdaySchema);
