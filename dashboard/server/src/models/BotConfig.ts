import { Schema, model, models } from 'mongoose';

const BotConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    maintenance: {
      enabled: { type: Boolean, default: false },
      reason: {
        type: String,
        default: 'F.R.I.D.A.Y is currently undergoing scheduled maintenance. Please try again later.',
      },
      updatedBy: { type: String, default: null },
      updatedAt: { type: Date, default: null },
    },
    developerIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

export const BotConfig = models.BotConfig ?? model('BotConfig', BotConfigSchema);
