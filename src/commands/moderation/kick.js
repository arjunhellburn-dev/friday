// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/kick.js  —  /kick command
//
//  Kicks a member from the guild.  Unlike a ban, kicks do not
//  prevent the user from rejoining immediately — they are a
//  softer removal, typically used as a warning escalation step.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { initModerationFlow } = require('../../utils/commandHelper');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('👢  Kick a member from the server.')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member to kick.')
         .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('The reason for the kick.')
         .setRequired(false)
         .setMaxLength(512)
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('user');
    const reason     = interaction.options.getString('reason') ?? 'No reason provided.';

    await initModerationFlow(interaction, client, {
      type:                  'KICK',
      targetUser,
      reason,
      duration:              null,
      requiredBotPermission: PermissionFlagsBits.KickMembers,
    });
  },
};