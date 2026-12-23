import { Schema, model, models } from 'mongoose';

const RoleMenuItemSchema = new Schema(
  {
    roleId: { type: String, required: true },
    emoji: { type: String, default: null },
    label: { type: String, default: null },
    description: { type: String, default: null },
    style: { type: String, default: 'Secondary' },
  },
  { _id: false }
);

const RoleMenuSchema = new Schema(
  {
    guildId: { type: String, required: true, index: true },
    channelId: { type: String, required: true },
    messageId: { type: String, required: true, index: true },
    type: { type: String, enum: ['reaction', 'button', 'dropdown', 'panel'], required: true },
    title: { type: String, default: 'Role Selection' },
    description: { type: String, default: 'Choose your roles below.' },
    color: { type: String, default: '#5865F2' },
    items: { type: [RoleMenuItemSchema], default: [] },
  },
  { timestamps: true }
);

RoleMenuSchema.index({ guildId: 1, messageId: 1 }, { unique: true });

export const RoleMenu = models.RoleMenu ?? model('RoleMenu', RoleMenuSchema);
