const { Schema, model, models } = require('mongoose');

const VerificationSessionSchema = new Schema(
  {
    guildId:    { type: String,  required: true, index: true },
    userId:     { type: String,  required: true, index: true },
    code:       { type: String,  required: true },
    sensitive:  { type: Boolean, default: false },
    expiresAt:  { type: Date,    required: true, index: true },
    attempts:   { type: Number,  default: 0 },
    verified:   { type: Boolean, default: false },
    verifiedAt: { type: Date,    default: null },
  },
  { timestamps: true }
);

VerificationSessionSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.VerificationSession ?? model('VerificationSession', VerificationSessionSchema);
