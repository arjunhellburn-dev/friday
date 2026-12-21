const { Schema, model, models } = require('mongoose');

const ReminderSchema = new Schema(
  {
    guildId:   { type: String, required: true, index: true },
    channelId: { type: String, required: true },
    userId:    { type: String, required: true, index: true },
    message:   { type: String, required: true },
    remindAt:  { type: Date,   required: true, index: true },
    sent:      { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = models.Reminder ?? model('Reminder', ReminderSchema);
