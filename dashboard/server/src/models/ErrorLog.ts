import { Schema, model, models } from 'mongoose';

const ErrorLogSchema = new Schema(
  {
    source: { type: String, required: true, index: true },
    message: { type: String, required: true },
    stack: { type: String, default: '' },
    guildId: { type: String, default: null },
    userId: { type: String, default: null },
    commandName: { type: String, default: null },
  },
  { timestamps: true }
);

export const ErrorLog = models.ErrorLog ?? model('ErrorLog', ErrorLogSchema);
