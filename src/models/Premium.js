const { Schema, model, models } = require('mongoose');

const PremiumSchema = new Schema(
  {
    targetId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ['guild', 'user'],
      default: 'guild',
    },
    tier: {
      type: String,
      enum: ['basic', 'pro', 'lifetime'],
      default: 'pro',
    },
    grantedBy: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null, // null = lifetime
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    notes: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = models.Premium ?? model('Premium', PremiumSchema);
