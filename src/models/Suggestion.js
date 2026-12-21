const { Schema, model, models } = require('mongoose');

const SuggestionSchema = new Schema(
  {
    guildId:      { type: String, required: true, index: true },
    suggestionId: { type: Number, required: true },
    channelId:    { type: String, required: true },
    messageId:    { type: String, required: true, unique: true, index: true },
    authorId:     { type: String, required: true },
    content:      { type: String, required: true },
    status:       { type: String, enum: ['pending', 'approved', 'denied', 'considered'], default: 'pending' },
    upvotes:      { type: [String], default: [] },
    downvotes:    { type: [String], default: [] },
    staffId:      { type: String, default: null },
    staffReason:  { type: String, default: null },
  },
  { timestamps: true }
);

SuggestionSchema.index({ guildId: 1, suggestionId: 1 }, { unique: true });

module.exports = models.Suggestion ?? model('Suggestion', SuggestionSchema);
