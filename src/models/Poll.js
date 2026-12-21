const { Schema, model, models } = require('mongoose');

const PollOptionSchema = new Schema(
  {
    label: { type: String, required: true },
    votes: { type: [String], default: [] },
  },
  { _id: false }
);

const PollSchema = new Schema(
  {
    guildId:       { type: String, required: true, index: true },
    channelId:     { type: String, required: true },
    messageId:     { type: String, required: true, unique: true, index: true },
    authorId:      { type: String, required: true },
    question:      { type: String, required: true },
    options:       { type: [PollOptionSchema], required: true },
    allowMultiple: { type: Boolean, default: false },
    endsAt:        { type: Date,    default: null, index: true },
    ended:         { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = models.Poll ?? model('Poll', PollSchema);
