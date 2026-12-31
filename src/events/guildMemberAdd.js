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
const GuildSettings = require('../models/GuildSettings');
const { handleMemberJoin } = require('../services/inviteService');
const { sendWelcomeMessage } = require('../services/welcomeService');
const { evaluateAdaptiveRisk, completeVerification } = require('../services/verificationService');
const { logMemberJoin } = require('../services/auditLogService');

module.exports = {
  name:  'guildMemberAdd',
  once:  false,

  async execute(member, client) {
    console.log(chalk.gray(`  ↳  Member joined: ${member.user.tag} in ${member.guild.name}`));

    // 1. Auto-Role assignment (separate lists for humans vs bots)
    const gs = await GuildSettings.findOne({ guildId: member.guild.id }).lean().catch(() => null);
    if (gs?.autoRole?.enabled) {
      const roleIds = member.user.bot
        ? (gs.autoRole.botRoleIds || [])
        : (gs.autoRole.humanRoleIds || []);

      for (const roleId of roleIds) {
        const role = member.guild.roles.cache.get(roleId);
        if (role && member.guild.members.me?.roles.highest.position > role.position) {
          await member.roles.add(role, 'Auto-Role on join').catch(() => {});
        }
      }
    }

    // 2. Verification Gate (for non-bot members)
    const v = gs?.verification;
    if (v?.enabled && !member.user.bot) {
      let autoPass = false;
      if (v.type === 'allowlist' && (v.allowlist || []).includes(member.id)) {
        autoPass = true;
      } else if (v.type === 'adaptive' && !evaluateAdaptiveRisk(member, v.adaptive?.strictness || 'medium')) {
        autoPass = true;
      }

      if (autoPass) {
        await completeVerification(member).catch(() => {});
      } else if (v.unverifiedRoleId) {
        const unvRole = member.guild.roles.cache.get(v.unverifiedRoleId);
        if (unvRole) await member.roles.add(unvRole, 'Verification required').catch(() => {});
      }
    }

    // 2. Invite Tracker attribution
    const inviteInfo = await handleMemberJoin(member, client).catch(() => null);

    // 3. Welcome Message (Embed or Components V2)
    await sendWelcomeMessage(member, inviteInfo?.inviterId ?? null).catch(() => {});

    // 4. Audit Log (Member Join)
    await logMemberJoin(member).catch(() => {});
  },
};