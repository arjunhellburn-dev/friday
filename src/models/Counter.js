const { Schema, model, models } = require('mongoose');

const CounterSchema = new Schema({
  guildId: { type: String, required: true, unique: true },
  lastCaseId: { type: Number, default: 0 },
});

module.exports = models.Counter ?? model('Counter', CounterSchema);
