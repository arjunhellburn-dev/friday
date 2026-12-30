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
    activity: {
      totalMessages:     { type: Number, default: 0 },
      totalVcSeconds:    { type: Number, default: 0 },
      totalShiftSeconds: { type: Number, default: 0 },
      lastChatAt:        { type: Date,   default: null },
      lastVcAt:          { type: Date,   default: null },
      activeVcSession: {
        channelId: { type: String, default: null },
        joinedAt:  { type: Date,   default: null },
      },
      activeShift: {
        startedAt: { type: Date,   default: null },
        note:      { type: String, default: null },
      },
    },
    attendance: {
      currentStreak:    { type: Number, default: 0 },
      longestStreak:    { type: Number, default: 0 },
      lastAttendedDate: { type: String, default: null },
    },
    dailyStats: {
      type: [{
        date:         { type: String, required: true },
        messages:     { type: Number, default: 0 },
        vcSeconds:    { type: Number, default: 0 },
        shiftSeconds: { type: Number, default: 0 },
        attended:     { type: Boolean, default: false },
      }],
      default: [],
    },
  },
  { timestamps: true }
);

StaffRecordSchema.index({ guildId: 1, userId: 1 }, { unique: true });

module.exports = models.StaffRecord ?? model('StaffRecord', StaffRecordSchema);
