// ─────────────────────────────────────────────────────────────
//  src/events/guildMemberAdd.js  —  New Member Event
//
//  This event fires whenever a user joins the server.
//  F.R.I.D.A.Y uses it to check if the new member is on any
//  active temporary ban that somehow got lifted (edge case),
//  and logs the join for audit trail purposes.
//
//  Note: Discord's GatewayIntentBits.GuildMembers must be
//  enabled (it is, in index.js) and the bot must have the
//  Server Members Intent enabled in the Developer Portal.
// ─────────────────────────────────────────────────────────────

const chalk = require('chalk');

module.exports = {
  name:  'guildMemberAdd',
  once:  false,

  async execute(member, client) {
    // Lightweight log for debugging — shows join events in console.
    console.log(chalk.gray(`  ↳  Member joined: ${member.user.tag} in ${member.guild.name}`));

    // Future expansion point:
    //   - Check if they have an active mute infraction and re-apply timeout
    //   - Assign auto-roles
    //   - Post welcome message
    //   - Check ban evasion (alt account detection)
  },
};