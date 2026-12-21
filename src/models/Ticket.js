const { Schema, model, models } = require('mongoose');

const TicketSchema = new Schema(
  {
    guildId:      { type: String, required: true, index: true },
    ticketNumber: { type: Number, required: true },
    channelId:    { type: String, required: true, unique: true, index: true },
    userId:       { type: String, required: true, index: true },
    claimedBy:    { type: String, default: null },
    status:       { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    topic:        { type: String, default: 'General Support' },
    closedBy:     { type: String, default: null },
    closedAt:     { type: Date,   default: null },
  },
  { timestamps: true }
);

module.exports = models.Ticket ?? model('Ticket', TicketSchema);
