// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/mute.js  —  /mute command
//
//  Applies Discord's native "timeout" feature to a member,
//  preventing them from sending messages, reacting, or joining
//  voice channels for the specified duration.
//
//  Discord's timeout API has a hard ceiling of 28 days.  We
//  clamp the input in the service layer, but we also communicate
//  this limit in the option description so moderators aren't
//  surprised when their "30 day" mute gets capped.
//
//  Duration is REQUIRED for mute — a mute with no end date
//  would effectively be a communication ban, which should be
//  a ban instead.  This design choice prevents accidental
//  permanent silences from missing inputs.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const { initModerationFlow } = require('../../utils/commandHelper');
const { errorEmbed }         = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('🔇  Timeout (mute) a member for a specified duration (max 28 days).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member to mute.')
         .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('duration')
         .setDescription('How long to mute them, e.g. 30m, 2h, 7d. Maximum 28d.')
         .setRequired(true)   // duration is mandatory for mutes
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('The reason for the mute.')
         .setRequired(false)
         .setMaxLength(512)
    ),

  async execute(interaction, client) {
    const targetUser  = interaction.options.getUser('user');
    const rawDuration = interaction.options.getString('duration');
    const reason      = interaction.options.getString('reason') ?? 'No reason provided.';

    // Validate duration early so we can show a clear error before
    // deferring the interaction (deferring and then rejecting looks
    // confusing to users — they see the "thinking" indicator then
    // immediately an error).
    const duration = ms(rawDuration);
    if (!duration || duration <= 0) {
      return interaction.reply({
        embeds:    [errorEmbed('Invalid Duration', `\`${rawDuration}\` is not a valid duration. Try \`30m\`, \`2h\`, \`7d\`, etc.`)],
        ephemeral: true,
      });
    }

    await initModerationFlow(interaction, client, {
      type:                  'MUTE',
      targetUser,
      reason,
      duration,
      requiredBotPermission: PermissionFlagsBits.ModerateMembers,
    });
  },
};