const mongoose = require('mongoose');

const AutoResponderSchema = new mongoose.Schema(
  {
    guildId:         { type: String, required: true, index: true },
    trigger:         { type: String, required: true },
    matchType:       { type: String, enum: ['exact', 'contains', 'startsWith'], default: 'contains' },
    response:        { type: String, required: true },
    useV2:           { type: Boolean, default: true },
    cooldownSeconds: { type: Number, default: 10 },
    enabled:         { type: Boolean, default: true },
    createdBy:       { type: String, default: null },
  },
  { timestamps: true }
);

AutoResponderSchema.index({ guildId: 1, trigger: 1 }, { unique: true });

module.exports = mongoose.model('AutoResponder', AutoResponderSchema);
