const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const verificationService = require('../../services/verificationService');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verification')
    .setDescription('🛡️ Configure and manage server member verification.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)

    // 12 Direct Subcommands
    .addSubcommand(sub => sub.setName('enable').setDescription('Turn verification on.'))
    .addSubcommand(sub => sub.setName('setup_role').setDescription('Create the unverified role.'))
    .addSubcommand(sub => sub.setName('setup_channel').setDescription('Create the verification channel and panel.'))
    .addSubcommand(sub => sub.setName('disable').setDescription('Turn verification off (keeps the role and channel).'))
    .addSubcommand(sub => sub.setName('reset').setDescription('Turn verification off and delete its role and channel.'))
    .addSubcommand(sub =>
      sub
        .setName('verify')
        .setDescription('Verify a member by hand.')
        .addUserOption(opt => opt.setName('user').setDescription('Member to verify.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('verify_existing').setDescription('Mark everyone already here as verified.'))
    .addSubcommand(sub => sub.setName('verify_all').setDescription("Verify everyone who isn't verified yet."))
    .addSubcommand(sub =>
      sub
        .setName('set_verified')
        .setDescription('Give members a role after they verify.')
        .addRoleOption(opt => opt.setName('role').setDescription('Verified role to assign.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('update_role').setDescription("Re-apply the unverified role's permissions to every channel."))
    .addSubcommand(sub =>
      sub
        .setName('type')
        .setDescription('Choose how members verify.')
        .addStringOption(opt =>
          opt
            .setName('mode')
            .setDescription('Verification method.')
            .setRequired(true)
            .addChoices(
              { name: 'Button (One-click)', value: 'button' },
              { name: 'Captcha (Image code)', value: 'captcha' },
              { name: 'Passcode (Secret password)', value: 'passcode' },
              { name: 'Allowlist (Approved users only)', value: 'allowlist' },
              { name: 'Adaptive (Auto-challenge risky joins)', value: 'adaptive' },
              { name: 'Web Check (VPN & Alt protection)', value: 'webcheck' }
            )
        )
    )
    .addSubcommand(sub => sub.setName('stats').setDescription('Verification stats for this server.'))

    // Group 1: captcha
    .addSubcommandGroup(grp =>
      grp
        .setName('captcha')
        .setDescription('Customize image captcha settings.')
        .addSubcommand(sub =>
          sub
            .setName('color')
            .setDescription('Change the captcha color.')
            .addStringOption(opt => opt.setName('hex').setDescription('Hex color (e.g. #5865F2).').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('length')
            .setDescription('Change how many characters the captcha has.')
            .addIntegerOption(opt => opt.setName('count').setDescription('Character count (4-10).').setMinValue(4).setMaxValue(10).setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('lines')
            .setDescription('Change how many lines cross the captcha.')
            .addIntegerOption(opt => opt.setName('count').setDescription('Line count (0-12).').setMinValue(0).setMaxValue(12).setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('sensitive')
            .setDescription('Make the captcha case sensitive or not.')
            .addBooleanOption(opt => opt.setName('enabled').setDescription('Case sensitive?').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('numbers')
            .setDescription('Include numbers in the captcha or not.')
            .addBooleanOption(opt => opt.setName('enabled').setDescription('Include numbers?').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('timeout')
            .setDescription('How long a captcha stays valid (seconds).')
            .addIntegerOption(opt => opt.setName('seconds').setDescription('Timeout in seconds (30-600).').setMinValue(30).setMaxValue(600).setRequired(true))
        )
    )

    // Group 2: adaptive
    .addSubcommandGroup(grp =>
      grp
        .setName('adaptive')
        .setDescription('Configure Adaptive Verification.')
        .addSubcommand(sub =>
          sub
            .setName('strictness')
            .setDescription('How quickly Adaptive Verification asks for a check.')
            .addStringOption(opt =>
              opt
                .setName('level')
                .setDescription('Strictness level.')
                .setRequired(true)
                .addChoices(
                  { name: 'Low (Only brand-new default accounts)', value: 'low' },
                  { name: 'Medium (Balanced)', value: 'medium' },
                  { name: 'High (Challenge most new/unavatar accounts)', value: 'high' }
                )
            )
        )
    )

    // Group 3: webcheck
    .addSubcommandGroup(grp =>
      grp
        .setName('webcheck')
        .setDescription('Configure Web Check security policies.')
        .addSubcommand(sub =>
          sub
            .setName('vpn')
            .setDescription('Block VPNs, proxies, Tor and hosting IPs in the web check.')
            .addBooleanOption(opt => opt.setName('block').setDescription('Block VPN/Proxy/Tor?').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('alts')
            .setDescription('What to do when a device already verified another account.')
            .addStringOption(opt =>
              opt
                .setName('action')
                .setDescription('Action for alt accounts.')
                .setRequired(true)
                .addChoices(
                  { name: 'Block verification', value: 'block' },
                  { name: 'Kick alt account', value: 'kick' },
                  { name: 'Ban alt account', value: 'ban' },
                  { name: 'Log only', value: 'log' }
                )
            )
        )
    )

    // Group 4: passcode
    .addSubcommandGroup(grp =>
      grp
        .setName('passcode')
        .setDescription('Manage verification passcodes.')
        .addSubcommand(sub =>
          sub
            .setName('add')
            .setDescription('Add a passcode.')
            .addStringOption(opt => opt.setName('code').setDescription('Passcode to add.').setRequired(true).setMaxLength(64))
        )
        .addSubcommand(sub =>
          sub
            .setName('remove')
            .setDescription('Remove a passcode.')
            .addStringOption(opt => opt.setName('code').setDescription('Passcode to remove.').setRequired(true))
        )
        .addSubcommand(sub => sub.setName('list').setDescription('See the passcodes.'))
    )

    // Group 5: allowlist
    .addSubcommandGroup(grp =>
      grp
        .setName('allowlist')
        .setDescription('Manage the verification allowlist.')
        .addSubcommand(sub =>
          sub
            .setName('add')
            .setDescription('Let a user into the server on Allowlist verification.')
            .addUserOption(opt => opt.setName('user').setDescription('User to allowlist.').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('remove')
            .setDescription('Take a user off the allowlist.')
            .addUserOption(opt => opt.setName('user').setDescription('User to remove.').setRequired(true))
        )
        .addSubcommand(sub => sub.setName('list').setDescription('Show who is on the allowlist.'))
    ),

  async execute(interaction) {
    const group = interaction.options.getSubcommandGroup();
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);

    // ── Subcommand Groups ─────────────────────────────────────
    if (group) {
      if (!(await requirePremium(interaction, 'advancedVerification', 'Advanced Verification Customization'))) return;
    }

    if (group === 'captcha') {
      if (sub === 'color') {
        const hex = interaction.options.getString('hex').trim();
        if (!/^#?[0-9a-fA-F]{6}$/.test(hex)) {
          return interaction.reply({ embeds: [errorEmbed('Invalid Color', 'Provide a 6-digit hex color like `#5865F2`.')], ephemeral: true });
        }
        const normalized = hex.startsWith('#') ? hex.toUpperCase() : `#${hex.toUpperCase()}`;
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.color': normalized } });
        return interaction.reply({ embeds: [successEmbed('Captcha Color Updated', `Captcha color set to \`${normalized}\`.`)], ephemeral: true });
      }
      if (sub === 'length') {
        const count = interaction.options.getInteger('count');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.length': count } });
        return interaction.reply({ embeds: [successEmbed('Captcha Length Updated', `Captcha length set to **${count}** characters.`)], ephemeral: true });
      }
      if (sub === 'lines') {
        const count = interaction.options.getInteger('count');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.lines': count } });
        return interaction.reply({ embeds: [successEmbed('Captcha Lines Updated', `Crossing lines set to **${count}**.`)], ephemeral: true });
      }
      if (sub === 'sensitive') {
        const enabled = interaction.options.getBoolean('enabled');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.sensitive': enabled } });
        return interaction.reply({ embeds: [successEmbed('Case Sensitivity Updated', `Captcha is now **${enabled ? 'case-sensitive' : 'case-insensitive'}**.`)], ephemeral: true });
      }
      if (sub === 'numbers') {
        const enabled = interaction.options.getBoolean('enabled');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.numbers': enabled } });
        return interaction.reply({ embeds: [successEmbed('Captcha Numbers Updated', `Numbers in captcha: **${enabled ? 'Included' : 'Disabled'}**.`)], ephemeral: true });
      }
      if (sub === 'timeout') {
        const seconds = interaction.options.getInteger('seconds');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.captcha.timeoutSec': seconds } });
        return interaction.reply({ embeds: [successEmbed('Captcha Timeout Updated', `Captcha validity set to **${seconds}s**.`)], ephemeral: true });
      }
    }

    if (group === 'adaptive') {
      const level = interaction.options.getString('level');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.adaptive.strictness': level } });
      return interaction.reply({ embeds: [successEmbed('Adaptive Strictness Updated', `Adaptive strictness set to **${level}**.`)], ephemeral: true });
    }

    if (group === 'webcheck') {
      if (sub === 'vpn') {
        const block = interaction.options.getBoolean('block');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.webcheck.blockVpn': block } });
        return interaction.reply({ embeds: [successEmbed('WebCheck VPN Updated', `VPN/Proxy/Tor blocking is now **${block ? 'Enabled' : 'Disabled'}**.`)], ephemeral: true });
      }
      if (sub === 'alts') {
        const action = interaction.options.getString('action');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.webcheck.altAction': action } });
        return interaction.reply({ embeds: [successEmbed('WebCheck Alt Policy Updated', `Alt-account action set to **${action}**.`)], ephemeral: true });
      }
    }

    if (group === 'passcode') {
      if (sub === 'add') {
        const code = interaction.options.getString('code').trim();
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $addToSet: { 'verification.passcodes': code } });
        return interaction.reply({ embeds: [successEmbed('Passcode Added', `Added passcode \`${code}\`.`)], ephemeral: true });
      }
      if (sub === 'remove') {
        const code = interaction.options.getString('code').trim();
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $pull: { 'verification.passcodes': code } });
        return interaction.reply({ embeds: [successEmbed('Passcode Removed', `Removed passcode \`${code}\`.`)], ephemeral: true });
      }
      if (sub === 'list') {
        const list = (gs.verification?.passcodes || []).map(c => `• \`${c}\``).join('\n') || 'No passcodes configured.';
        return interaction.reply({ embeds: [infoEmbed('🔑 Verification Passcodes', list)], ephemeral: true });
      }
    }

    if (group === 'allowlist') {
      if (sub === 'add') {
        const user = interaction.options.getUser('user');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $addToSet: { 'verification.allowlist': user.id } });
        return interaction.reply({ embeds: [successEmbed('Allowlisted', `Added ${user} to the verification allowlist.`)], ephemeral: true });
      }
      if (sub === 'remove') {
        const user = interaction.options.getUser('user');
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $pull: { 'verification.allowlist': user.id } });
        return interaction.reply({ embeds: [successEmbed('Removed from Allowlist', `Removed ${user} from the verification allowlist.`)], ephemeral: true });
      }
      if (sub === 'list') {
        const list = (gs.verification?.allowlist || []).map(id => `• <@${id}> (\`${id}\`)`).join('\n') || 'Allowlist is empty.';
        return interaction.reply({ embeds: [infoEmbed('📋 Verification Allowlist', list)], ephemeral: true });
      }
    }

    // ── Direct Subcommands ────────────────────────────────────
    if (sub === 'enable') {
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.enabled': true } });
      return interaction.reply({ embeds: [successEmbed('Verification Enabled', 'Member verification is now **ON**.')], ephemeral: true });
    }

    if (sub === 'disable') {
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.enabled': false } });
      return interaction.reply({ embeds: [successEmbed('Verification Disabled', 'Verification is now **OFF** (role and channel kept).')], ephemeral: true });
    }

    if (sub === 'reset') {
      await interaction.deferReply({ ephemeral: true });
      await verificationService.resetVerification(interaction.guild);
      return interaction.editReply({ embeds: [successEmbed('Verification Reset', 'Verification turned **OFF** and unverified role + verify channel deleted.')] });
    }

    if (sub === 'setup_role') {
      await interaction.deferReply({ ephemeral: true });
      const { role, channelsUpdated } = await verificationService.setupUnverifiedRole(interaction.guild);
      return interaction.editReply({
        embeds: [successEmbed('Unverified Role Ready', `Created/configured ${role} and updated permissions on **${channelsUpdated}** channel(s).`)],
      });
    }

    if (sub === 'setup_channel') {
      await interaction.deferReply({ ephemeral: true });
      const { channel } = await verificationService.setupVerificationChannel(interaction.guild);
      return interaction.editReply({
        embeds: [successEmbed('Verification Channel Ready', `Configured ${channel} and posted the verification panel.`)],
      });
    }

    if (sub === 'update_role') {
      const roleId = gs.verification?.unverifiedRoleId;
      if (!roleId) {
        return interaction.reply({ embeds: [errorEmbed('No Role', 'Run `/verification setup_role` first.')], ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true });
      const updated = await verificationService.applyUnverifiedPermissions(interaction.guild, roleId, gs.verification?.channelId);
      return interaction.editReply({ embeds: [successEmbed('Permissions Updated', `Re-applied unverified permissions across **${updated}** channel(s).`)] });
    }

    if (sub === 'set_verified') {
      const role = interaction.options.getRole('role');
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.verifiedRoleId': role.id } });
      return interaction.reply({ embeds: [successEmbed('Verified Role Set', `Members will receive ${role} after verifying.`)], ephemeral: true });
    }

    if (sub === 'type') {
      const mode = interaction.options.getString('mode');
      const premiumModes = new Set(['adaptive', 'webcheck', 'passcode', 'allowlist']);
      if (premiumModes.has(mode) && !(await requirePremium(interaction, 'advancedVerification', `Verification Mode: ${mode}`))) {
        return;
      }
      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'verification.type': mode } });
      return interaction.reply({ embeds: [successEmbed('Verification Type Updated', `Verification mode set to **${mode}**.`)], ephemeral: true });
    }

    if (sub === 'verify') {
      const user = interaction.options.getUser('user');
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);
      if (!member) return interaction.reply({ embeds: [errorEmbed('Not Found', 'Member not found in this server.')], ephemeral: true });
      await verificationService.completeVerification(member);
      return interaction.reply({ embeds: [successEmbed('Member Verified', `${user} has been manually verified.`)], ephemeral: true });
    }

    if (sub === 'verify_existing' || sub === 'verify_all') {
      await interaction.deferReply({ ephemeral: true });
      await interaction.guild.members.fetch().catch(() => {});
      const unvId = gs.verification?.unverifiedRoleId;
      const verId = gs.verification?.verifiedRoleId;
      let count = 0;

      for (const m of interaction.guild.members.cache.values()) {
        if (m.user.bot) continue;
        const needsVerify = sub === 'verify_all'
          ? (unvId ? m.roles.cache.has(unvId) : true)
          : (!unvId || !m.roles.cache.has(unvId));

        if (needsVerify) {
          if (unvId && m.roles.cache.has(unvId)) await m.roles.remove(unvId).catch(() => {});
          if (verId && !m.roles.cache.has(verId)) await m.roles.add(verId).catch(() => {});
          count++;
        }
      }

      if (count > 0) {
        await GuildSettings.updateOne({ guildId: interaction.guildId }, { $inc: { 'verification.stats.totalVerified': count } });
      }

      return interaction.editReply({
        embeds: [successEmbed('Bulk Verification Complete', `Verified **${count}** member(s).`)],
      });
    }

    if (sub === 'stats') {
      const v = gs.verification || {};
      const st = v.stats || {};
      const unvCount = v.unverifiedRoleId
        ? (interaction.guild.roles.cache.get(v.unverifiedRoleId)?.members?.size ?? 0)
        : 0;

      return interaction.reply({
        embeds: [
          infoEmbed(
            `🛡️ Verification Stats — ${interaction.guild.name}`,
            `**Status:** ${v.enabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
            `**Mode:** \`${v.type || 'button'}\`\n` +
            `**Unverified Role:** ${v.unverifiedRoleId ? `<@&${v.unverifiedRoleId}>` : 'Not set'}\n` +
            `**Verified Role:** ${v.verifiedRoleId ? `<@&${v.verifiedRoleId}>` : 'None'}\n` +
            `**Verify Channel:** ${v.channelId ? `<#${v.channelId}>` : 'Not set'}\n\n` +
            `**Currently Unverified:** ${unvCount}\n` +
            `**Total Verified:** ${st.totalVerified ?? 0}\n` +
            `**Total Failed:** ${st.totalFailed ?? 0}\n` +
            `**Total Blocked:** ${st.totalBlocked ?? 0}`
          ),
        ],
      });
    }
  },
};
