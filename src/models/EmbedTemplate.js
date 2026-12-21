const { Schema, model, models } = require('mongoose');

const EmbedTemplateSchema = new Schema(
  {
    guildId:       { type: String, required: true, index: true },
    name:          { type: String, required: true },
    title:         { type: String, default: null },
    description:   { type: String, default: null },
    color:         { type: String, default: '#5865F2' },
    imageUrl:      { type: String, default: null },
    thumbnailUrl:  { type: String, default: null },
    footerText:    { type: String, default: null },
    authorName:    { type: String, default: null },
    authorIconUrl: { type: String, default: null },
    createdBy:     { type: String, default: null },
  },
  { timestamps: true }
);

EmbedTemplateSchema.index({ guildId: 1, name: 1 }, { unique: true });

module.exports = models.EmbedTemplate ?? model('EmbedTemplate', EmbedTemplateSchema);
