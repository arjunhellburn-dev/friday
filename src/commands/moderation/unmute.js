// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/unmute.js  —  /unmute command
//
//  Removes a Discord timeout from a member, restoring their
//  ability to send messages, react, and join voice channels.
//
//  Because this is a "positive" action (restoring permissions),
//  we skip the multi-step confirmation flow and execute
//  immediately.  This mirrors how real moderation teams work:
//  unmuting an innocent person fast is more important than an
//  extra confirmation click.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator, canActOn, botHasPermission } = require('../../utils/permissions');
const { modActionEmbed, errorEmbed }              = require('../../utils/embedBuilder');
const modService                                  = require('../../services/moderationService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('🔊  Remove a timeout from a member.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member to unmute.')
         .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('The reason for removing the timeout.')
         .setRequired(false)
         .setMaxLength(512)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const targetUser = interaction.options.getUser('user');
    const reason     = interaction.options.getString('reason') ?? 'No reason provided.';
    const { guild, member: moderatorMember } = interaction;

    const modCheck = await isModerator(moderatorMember);
    if (!modCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      return interaction.editReply({ embeds: [errorEmbed('Not Found', `<@${targetUser.id}> is not in this server.`)] });
    }

    if (!targetMember.isCommunicationDisabled()) {
      return interaction.editReply({ embeds: [errorEmbed('Not Muted', `<@${targetUser.id}> is not currently timed out.`)] });
    }

    const hierarchyCheck = canActOn(moderatorMember, targetMember, client);
    if (!hierarchyCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Hierarchy Error', hierarchyCheck.reason)] });
    }

    const result = await modService.unmute({ guild, target: targetUser, moderator: interaction.user, reason, client });

    if (!result.success) {
      return interaction.editReply({ embeds: [errorEmbed('Unmute Failed', result.error)] });
    }

    return interaction.editReply({
      embeds: [modActionEmbed({
        type: 'UNMUTE', target: targetMember, moderator: interaction.user,
        reason, duration: null, caseId: result.infraction.caseId,
      })],
    });
  },
};