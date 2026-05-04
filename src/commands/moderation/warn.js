// ─────────────────────────────────────────────────────────────
//  src/commands/moderation/warn.js  —  /warn command
//
//  Issues a formal warning to a member.  Unlike kick or ban,
//  a warning has no Discord-side effect on the target's ability
//  to participate in the server.  Its value is:
//    1. Creating a paper trail in the database (visible via /warnings).
//    2. Optionally DMing the target so they know they've been warned.
//    3. Posting a log entry to the mod-log channel.
//
//  Warnings are typically step 1 in an escalating disciplinary
//  ladder: warn → mute → kick → ban.  Having them in the DB
//  means future moderators can see history and escalate
//  appropriately rather than starting from scratch.
// ─────────────────────────────────────────────────────────────

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { initModerationFlow } = require('../../utils/commandHelper');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('⚠️  Issue a formal warning to a member.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(opt =>
      opt.setName('user')
         .setDescription('The member to warn.')
         .setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('reason')
         .setDescription('The reason for the warning.')
         .setRequired(true)   // a warn without a reason is meaningless
         .setMaxLength(512)
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('user');
    const reason     = interaction.options.getString('reason');

    // Warnings don't require a special bot permission beyond
    // ModerateMembers (it signals "this person is staff").
    await initModerationFlow(interaction, client, {
      type:       'WARN',
      targetUser,
      reason,
      duration:   null,
    });
  },
};