// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/ban.js  —  /ban command
//
//  Bans a user from the guild, with an optional time limit.
//
//  The command itself is deliberately thin.  Its only jobs are:
//    1. Declare the slash command's parameters to Discord.
//    2. Parse those parameters from the interaction.
//    3. Call initModerationFlow() to handle all the rest.
//
//  All permission checking, confirmation UI, DB persistence,
//  mod-log posting, and DM notification live in the service
//  and utility layers — not here.  This makes the command file
//  easy to read and the business logic easy to test.
//
//  PARAMETERS:
//    user     — The target (required).  Discord resolves this to
//               a User object automatically from the mention.
//    reason   — Why they're being banned (optional, text).
//    duration — How long the ban lasts (optional, e.g. "7d").
//               Omit for a permanent ban.
//    delete_messages — Days of messages to delete (0–7, optional).
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const { initModerationFlow } = require('../../utils/commandHelper');

module.exports = {
  // ── Slash command definition ─────────────────────────────
  // SlashCommandBuilder generates the JSON payload that Discord
  // uses to show autocomplete, parameter descriptions, and
  // required vs optional labels in the UI.
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('🔨  Ban a member from the server.')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers) // Discord-side guard
    .setDMPermission(false) // mod commands only make sense in guilds
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member to ban.')
         .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('The reason for the ban (shown in mod log and DM).')
         .setRequired(false)
         .setMaxLength(512)
    )
    .addStringOption(opt =>
      opt.setName('duration')
         .setDescription('Ban duration, e.g. 1h, 2d, 1w. Leave blank for permanent.')
         .setRequired(false)
    )
    .addIntegerOption(opt =>
      opt.setName('delete_messages')
         .setDescription('Days of message history to purge (0–7). Default: 0.')
         .setRequired(false)
         .setMinValue(0)
         .setMaxValue(7)
    ),

  // ── Command executor ─────────────────────────────────────
  async execute(interaction, client) {
    const targetUser    = interaction.options.getUser('user');
    const reason        = interaction.options.getString('reason') ?? 'No reason provided.';
    const rawDuration   = interaction.options.getString('duration');
    const deleteMessages = interaction.options.getInteger('delete_messages') ?? 0;

    // Parse the human-readable duration string ("7d", "1h") into
    // milliseconds.  `ms` returns undefined for invalid strings.
    let duration = null;
    if (rawDuration) {
      duration = ms(rawDuration);
      if (!duration || duration <= 0) {
        return interaction.reply({
          content: `⚠️  \`${rawDuration}\` is not a valid duration. Try formats like \`1h\`, \`7d\`, \`30m\`.`,
          ephemeral: true,
        });
      }
    }

    // Hand off to the shared flow: permissions → confirmation → execute.
    await initModerationFlow(interaction, client, {
      type:                 duration ? 'TEMPBAN' : 'BAN',
      targetUser,
      reason,
      duration,
      deleteMessages,
      requiredBotPermission: PermissionFlagsBits.BanMembers,
    });
  },
};