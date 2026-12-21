const { Schema, model, models } = require('mongoose');

const StaffRecordSchema = new Schema(
  {
    guildId:     { type: String, required: true, index: true },
    userId:      { type: String, required: true, index: true },
    currentTier: { type: String, default: null },
    hiredAt:     { type: Date,   default: null },
    hiredBy:     { type: String, default: null },
    loa: {
      active: { type: Boolean, default: false },
      reason: { type: String,  default: null },
      endsAt: { type: Date,    default: null },
    },
    strikes: {
      type: [{
        reason: { type: String, required: true },
        by:     { type: String, required: true },
        at:     { type: Date,   default: Date.now },
      }],
      default: [],
    },
    notes: {
      type: [{
        content: { type: String, required: true },
        by:      { type: String, required: true },
        at:      { type: Date,   default: Date.now },
      }],
      default: [],
    },
  },
  { timestamps: true }
);

StaffRecordSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.StaffRecord ?? model('StaffRecord', StaffRecordSchema);
