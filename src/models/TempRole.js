const { Schema, model, models } = require('mongoose');

const TempRoleSchema = new Schema(
  {
    guildId:     { type: String, required: true, index: true },
    userId:      { type: String, required: true, index: true },
    roleId:      { type: String, required: true },
    moderatorId: { type: String, required: true },
    reason:      { type: String, default: 'Temporary role assignment' },
    expiresAt:   { type: Date,   required: true, index: true },
    active:      { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

module.exports = models.TempRole ?? model('TempRole', TempRoleSchema);
