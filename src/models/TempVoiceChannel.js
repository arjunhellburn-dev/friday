const { Schema, model, models } = require('mongoose');

const TempVoiceChannelSchema = new Schema(
  {
    guildId:     { type: String,  required: true, index: true },
    channelId:   { type: String,  required: true, unique: true, index: true },
    ownerId:     { type: String,  required: true, index: true },
    chatLocked:  { type: Boolean, default: false },
    waitingMode: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = models.TempVoiceChannel ?? model('TempVoiceChannel', TempVoiceChannelSchema);
