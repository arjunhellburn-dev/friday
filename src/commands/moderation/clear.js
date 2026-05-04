// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/clear.js  —  /clear command
//
//  Bulk-deletes messages from the current channel.
//
//  IMPORTANT DISCORD API CONSTRAINT:
//  bulkDelete() only works on messages younger than 14 days.
//  Older messages must be deleted individually, which is
//  extremely slow and rate-limited.  Rather than silently
//  skipping old messages, we filter them out explicitly and
//  report exactly how many were deleted vs skipped, so
//  moderators know what happened.
//
//  PARAMETERS:
//    amount — Number of messages to delete (2–100).
//             Minimum of 2 because bulk-deleting 1 message
//             makes no sense (just right-click → delete).
//    user   — (Optional) Only delete messages from this user.
//             Useful for removing a single spammer's messages
//             without clearing legitimate conversation.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isModerator, botHasPermission }    = require('../../utils/permissions');
const { successEmbed, errorEmbed, EMOJI }  = require('../../utils/embedBuilder');

// 14 days in milliseconds — messages older than this cannot be
// bulk-deleted by the Discord API.
const BULK_DELETE_LIMIT_MS = 14 * 24 * 60 * 60 * 1000;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('🗑️  Bulk-delete recent messages from this channel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addIntegerOption(opt =>
      opt.setName('amount')
         .setDescription('Number of messages to delete (2–100).')
         .setRequired(true)
         .setMinValue(2)
         .setMaxValue(100)
    )
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('Only delete messages from this specific user.')
         .setRequired(false)
    ),

  async execute(interaction, client) {
    // Defer ephemerally — the confirmation message should only be
    // visible to the moderator, not the whole channel.
    await interaction.deferReply({ ephemeral: true });

    const amount = interaction.options.getInteger('amount');
    const filterUser = interaction.options.getUser('user');
    const { guild, channel, member: moderatorMember } = interaction;

    // Permission checks.
    const modCheck = await isModerator(moderatorMember);
    if (!modCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
    }

    const botCheck = botHasPermission(guild, PermissionFlagsBits.ManageMessages);
    if (!botCheck.allowed) {
      return interaction.editReply({ embeds: [errorEmbed('Bot Missing Permission', botCheck.reason)] });
    }

    // Fetch the messages.  We fetch `amount + 1` to account for the
    // deferred reply message itself which may appear in the list.
    // Discord paginates fetches at 100 per request automatically.
    let messages;
    try {
      messages = await channel.messages.fetch({ limit: amount });
    } catch {
      return interaction.editReply({
        embeds: [errorEmbed('Fetch Failed', 'Could not fetch messages. Check that I have Read Message History permission.')],
      });
    }

    // Apply user filter if specified.
    if (filterUser) {
      messages = messages.filter(m => m.author.id === filterUser.id);
    }

    // Filter out messages older than 14 days (Discord API limitation).
    const cutoff = Date.now() - BULK_DELETE_LIMIT_MS;
    const deletable = messages.filter(m => m.createdTimestamp > cutoff);
    const skipped   = messages.size - deletable.size;

    if (deletable.size === 0) {
      return interaction.editReply({
        embeds: [errorEmbed(
          'Nothing to Delete',
          'No eligible messages found. All messages may be older than 14 days, or the user has no recent messages here.'
        )],
      });
    }

    // Execute the bulk delete.
    let deleted;
    try {
      deleted = await channel.bulkDelete(deletable, true); // true = ignore already-deleted
    } catch (error) {
      return interaction.editReply({
        embeds: [errorEmbed('Delete Failed', `Discord returned an error: \`${error.message}\``)],
      });
    }

    // Build a descriptive success message.
    let description = `Successfully deleted **${deleted.size}** message${deleted.size !== 1 ? 's' : ''}`;
    if (filterUser) description += ` from <@${filterUser.id}>`;
    if (skipped > 0) description += `\n\n⚠️  **${skipped}** message${skipped !== 1 ? 's were' : ' was'} skipped because they are older than 14 days (Discord API limitation).`;

    return interaction.editReply({
      embeds: [successEmbed(`${EMOJI.CLEAR}  Messages Cleared`, description)],
    });
  },
};