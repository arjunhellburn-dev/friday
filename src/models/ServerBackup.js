const { Schema, model, models } = require('mongoose');

const ServerBackupSchema = new Schema(
  {
    guildId:   { type: String, required: true, index: true },
    name:      { type: String, required: true },
    createdBy: { type: String, required: true },
    roles: {
      type: [{
        name:        String,
        color:       Number,
        hoist:       Boolean,
        mentionable: Boolean,
        permissions: String,
        position:    Number,
      }],
      default: [],
    },
    channels: {
      type: [{
        name:       String,
        type:       Number,
        parentName: String,
        topic:      String,
        nsfw:       Boolean,
        userLimit:  Number,
        position:   Number,
      }],
      default: [],
    },
  },
  { timestamps: true }
);

ServerBackupSchema.index({ guildId: 1, name: 1 }, { unique: true });

module.exports = models.ServerBackup ?? model('ServerBackup', ServerBackupSchema);
