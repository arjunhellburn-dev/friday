const { Schema, model, models } = require('mongoose');

const BotConfigSchema = new Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    maintenance: {
      enabled: { type: Boolean, default: false },
      reason: { type: String, default: 'F.R.I.D.A.Y is currently undergoing scheduled maintenance. Please try again later.' },
      updatedBy: { type: String, default: null },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

BotConfigSchema.statics.getGlobal = async function () {
  return this.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true }
  );
};

module.exports = models.BotConfig ?? model('BotConfig', BotConfigSchema);
