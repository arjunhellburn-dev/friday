// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/warnings.js  —  /warnings command
//
//  Displays the full moderation history for a user, sorted
//  from most recent to oldest.  This is a read-only command —
//  it queries the database and renders the results; it never
//  mutates any state.
//
//  Because infraction history can grow large, the embed
//  shows the 10 most recent records and the footer indicates
//  total count.  Pagination via Previous/Next buttons is
//  scaffolded in componentBuilder.js for a future update.
//
//  This is also the command that makes warnings *valuable*:
//  without a way to look up history, the data we record with
//  /warn, /mute, /ban, etc. would just sit unused in MongoDB.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator }        = require('../../utils/permissions');
const { warningsEmbed, errorEmbed } = require('../../utils/embedBuilder');
const modService             = require('../../services/moderationService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('📋  View the infraction history for a user.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member whose history to view.')
         .setRequired(true)
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const targetUser     = interaction.options.getUser('user');
    const { guild, member: moderatorMember } = interaction;

    // Even read-only commands should be gated — we don't want
    // non-staff members looking up each other's infraction history.
    const modCheck = await isModerator(moderatorMember);
    if (!modCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
    }

    // Fetch all infractions for this user in this guild.
    const infractions = await modService.getInfractions({
      guildId:  guild.id,
      targetId: targetUser.id,
    });

    return interaction.editReply({
      embeds: [warningsEmbed({ target: targetUser, infractions, guild })],
    });
  },
};