// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/lock.js  —  /lock and /unlock commands
//
//  These two commands control whether @everyone can send
//  messages in a channel by manipulating Discord's permission
//  overwrites system.
//
//  HOW DISCORD PERMISSION OVERWRITES WORK:
//  ─────────────────────────────────────────
//  Every channel has a list of "permission overwrites" — rules
//  that override the base role permissions for that specific
//  channel.  An overwrite has three states for each permission:
//    ALLOW (true)  — force-grant regardless of role
//    DENY  (false) — force-deny regardless of role
//    NEUTRAL (null) — inherit from the role's base permissions
//
//  To "lock" a channel, we set the SEND_MESSAGES permission to
//  DENY for the @everyone role in that channel's overwrites.
//  To "unlock", we return it to NEUTRAL (remove the explicit deny)
//  so the default role setting applies again.
//
//  We use NEUTRAL (null) for unlock rather than ALLOW (true)
//  because forcing ALLOW could accidentally grant send permission
//  to a channel that was intentionally read-only before locking.
//
//  Both commands are defined in the same file because they are
//  inversions of the same operation — keeping them together
//  makes the symmetry obvious and maintenance easier.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits, PermissionOverwrites } = require('discord.js');
const { isModerator, botHasPermission } = require('../../utils/permissions');
const { successEmbed, errorEmbed, EMOJI } = require('../../utils/embedBuilder');

// ── Shared implementation ─────────────────────────────────────
// Both /lock and /unlock call this function with `lock: true/false`.
async function setChannelLock(interaction, lock) {
  await interaction.deferReply({ ephemeral: true });

  const { guild, channel, member: moderatorMember } = interaction;
  const targetChannel = interaction.options.getChannel('channel') ?? channel;
  const reason        = interaction.options.getString('reason') ?? (lock ? 'Channel locked by moderator.' : 'Channel unlocked by moderator.');

  // Permission gates.
  const modCheck = await isModerator(moderatorMember);
  if (!modCheck.allowed) {
    return interaction.editReply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)] });
  }

  const botCheck = botHasPermission(guild, PermissionFlagsBits.ManageChannels);
  if (!botCheck.allowed) {
    return interaction.editReply({ embeds: [errorEmbed('Bot Missing Permission', botCheck.reason)] });
  }

  if (!targetChannel.isTextBased()) {
    return interaction.editReply({ embeds: [errorEmbed('Invalid Channel', 'This command only works on text-based channels.')] });
  }

  // Fetch the @everyone role — it always has the same ID as the guild.
  const everyoneRole = guild.roles.everyone;

  try {
    await targetChannel.permissionOverwrites.edit(everyoneRole, {
      // Setting to false = DENY.  Setting to null = NEUTRAL (remove overwrite).
      SendMessages: lock ? false : null,
    }, { reason: `[${lock ? 'Lock' : 'Unlock'} by ${interaction.user.tag}] ${reason}` });

    const action = lock ? 'Locked' : 'Unlocked';
    const emoji  = lock ? EMOJI.LOCK : EMOJI.UNLOCK;

    return interaction.editReply({
      embeds: [successEmbed(
        `${emoji}  Channel ${action}`,
        `${targetChannel} has been **${action.toLowerCase()}**.\n**Reason:** ${reason}`
      )],
    });
  } catch (error) {
    return interaction.editReply({
      embeds: [errorEmbed(`${lock ? 'Lock' : 'Unlock'} Failed`, `Discord returned: \`${error.message}\``)],
    });
  }
}

// ── /lock ─────────────────────────────────────────────────────
const lockCommand = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('🔒  Prevent @everyone from sending messages in a channel.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addChannelOption(opt =>
      opt.setName('channel')
         .setDescription('Channel to lock. Defaults to the current channel.')
         .setRequired(false)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('Why are you locking this channel?')
         .setRequired(false)
         .setMaxLength(256)
    ),

  execute: (interaction, client) => setChannelLock(interaction, true),
};

// Export the command object as the primary export.
// We also attach the helper function to it so /unlock can
// reuse the implementation without duplication.
lockCommand.setChannelLock = setChannelLock;
module.exports = lockCommand;