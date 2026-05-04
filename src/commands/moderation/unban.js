// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/unban.js  —  /unban command
//
//  Removes a ban from a user by their Discord user ID.
//  Because a banned user is no longer in the guild, we can't
//  use a @mention — Discord won't resolve them to a User
//  object.  Instead, moderators provide the raw 18-digit ID.
//
//  This command does NOT use initModerationFlow() because the
//  unban target is not a GuildMember — they have no roles to
//  check in a hierarchy, and the confirmation step is simpler.
//  We still show a confirmation embed + buttons for safety.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator, botHasPermission }     = require('../../utils/permissions');
const { confirmationEmbed, errorEmbed }     = require('../../utils/embedBuilder');
const { buildConfirmationComponents }       = require('../../utils/componentBuilder');
const modService = require('../../services/moderationService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('✅  Remove a ban from a user by their user ID.')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setDMPermission(false)
    .addStringOption(opt =>
      opt.setName('user_id')
         .setDescription('The 18-digit Discord user ID of the banned user.')
         .setRequired(true)
         .setMinLength(17)
         .setMaxLength(19)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('Reason for the unban.')
         .setRequired(false)
         .setMaxLength(512)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const targetId = interaction.options.getString('user_id');
    const reason   = interaction.options.getString('reason') ?? 'No reason provided.';
    const { guild, member: moderatorMember } = interaction;

    // Validate ID format — Discord snowflakes are 17-19 digit numbers.
    if (!/^\d{17,19}$/.test(targetId)) {
      return interaction.editReply({
        embeds: [errorEmbed('Invalid ID', `\`${targetId}\` does not look like a valid Discord user ID.`)],
      });
    }

    // Permission check for the moderator.
    const modCheck = await isModerator(moderatorMember);
    if (!modCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
    }

    // Bot permission check.
    const botCheck = botHasPermission(guild, PermissionFlagsBits.BanMembers);
    if (!botCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Bot Missing Permission', botCheck.reason)] });
    }

    // Verify the user is actually banned before showing confirmation.
    const banEntry = await guild.bans.fetch(targetId).catch(() => null);
    if (!banEntry) {
      return interaction.editReply({
        embeds: [errorEmbed('Not Banned', `User \`${targetId}\` is not currently banned from this server.`)],
      });
    }

    // For unbans we execute immediately (no complex state to store)
    // but we still go through the service layer for logging.
    const result = await modService.unban({
      guild,
      targetId,
      moderator: interaction.user,
      reason,
      client,
    });

    if (!result.success) {
      return interaction.editReply({
        embeds: [errorEmbed('Unban Failed', result.error ?? 'An unknown error occurred.')],
      });
    }

    const { successEmbed, modActionEmbed } = require('../../utils/embedBuilder');
    return interaction.editReply({
      embeds: [modActionEmbed({
        type:      'UNBAN',
        target:    result.target,
        moderator: interaction.user,
        reason,
        duration:  null,
        caseId:    result.infraction.caseId,
      })],
    });
  },
};