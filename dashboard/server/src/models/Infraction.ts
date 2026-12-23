import { Schema, model, models } from 'mongoose';

const InfractionSchema = new Schema(
  {
    caseId: { type: Number, required: true },
    guildId: { type: String, required: true, index: true },
    targetId: { type: String, required: true, index: true },
    targetTag: { type: String, required: true },
    moderatorId: { type: String, required: true },
    moderatorTag: { type: String, required: true },
    type: {
      type: String,
      required: true,
      enum: ['BAN', 'TEMPBAN', 'KICK', 'MUTE', 'UNMUTE', 'UNBAN', 'WARN'],
    },
    reason: { type: String, default: 'No reason provided.' },
    duration: { type: Number, default: null },
    expiresAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

InfractionSchema.index({ guildId: 1, targetId: 1 });
InfractionSchema.index({ guildId: 1, caseId: 1 }, { unique: true });

export const Infraction = models.Infraction ?? model('Infraction', InfractionSchema);
