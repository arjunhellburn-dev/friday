// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/unlock.js  —  /unlock command
//
//  Restores @everyone's ability to send messages in a channel
//  after a /lock.  See lock.js for a detailed explanation of
//  how Discord's permission overwrite system works.
//
//  The actual logic lives in a shared helper imported from
//  lock.js so the two commands stay perfectly in sync.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { setChannelLock } = require('./lock');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('🔓  Restore @everyone\'s ability to send messages in a channel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addChannelOption(opt =>
      opt.setName('channel')
         .setDescription('Channel to unlock. Defaults to the current channel.')
         .setRequired(false)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('Why are you unlocking this channel?')
         .setRequired(false)
         .setMaxLength(256)
    ),

  execute: (interaction, client) => setChannelLock(interaction, false),
};