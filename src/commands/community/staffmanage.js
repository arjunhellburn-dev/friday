const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const GuildSettings = require('../../models/GuildSettings');
const Infraction = require('../../models/Infraction');
const Ticket = require('../../models/Ticket');
const {
  STAFF_TIERS,
  logStaffAction,
  getMemberStaffTier,
  getOrCreateStaffRecord,
} = require('../../services/staffService');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('staffmanage')
    .setDescription('👥 Manage staff hiring, promotions, demotions, LOAs, notes, and profiles.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('hire')
        .setDescription('Hire a member into a staff tier (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Member to hire.').setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('tier')
            .setDescription('Starting staff tier.')
            .setRequired(true)
            .addChoices(...STAFF_TIERS.map(t => ({ name: t.name, value: t.key })))
        )
        .addStringOption(opt => opt.setName('reason').setDescription('Reason or note.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('promote')
        .setDescription('Promote a staff member to the next tier (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for promotion.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('demote')
        .setDescription('Demote a staff member down one tier (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for demotion.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('fire')
        .setDescription('Remove all staff roles from a member (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for removal.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('loa')
        .setDescription('Set or end your Leave of Absence (LOA).')
        .addStringOption(opt => opt.setName('duration').setDescription('LOA duration (e.g. 3d, 1w) or "end" to cancel.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Reason for LOA.').setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('note')
        .setDescription('Add an internal staff note (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member.').setRequired(true))
        .addStringOption(opt => opt.setName('text').setDescription('Note content.').setRequired(true).setMaxLength(400))
    )
    .addSubcommand(sub =>
      sub
        .setName('strike')
        .setDescription('Issue an internal staff strike/warning (Admin only).')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member.').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Strike reason.').setRequired(true).setMaxLength(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('profile')
        .setDescription('View a staff member\'s rank, LOA, mod actions, tickets, and notes.')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member (defaults to you).'))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gs = await GuildSettings.forGuild(interaction.guildId);
    const roles = [...(gs.staffManagement?.roles || [])].sort((a, b) => a.level - b.level);

    const adminOnly = new Set(['hire', 'promote', 'demote', 'fire', 'note', 'strike']);
    if (adminOnly.has(sub) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Administrator permission is required.')], ephemeral: true });
    }

    if (sub === 'loa') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (LOA)'))) return;
      const raw = interaction.options.getString('duration').trim().toLowerCase();
      const reason = interaction.options.getString('reason') || 'Personal leave';
      const rec = await getOrCreateStaffRecord(interaction.guildId, interaction.user.id);

      if (raw === 'end' || raw === 'cancel') {
        rec.loa = { active: false, reason: null, endsAt: null };
        await rec.save();
        await logStaffAction(interaction.guild, '📅 Staff LOA Ended', `<@${interaction.user.id}> ended their Leave of Absence early.`);
        return interaction.reply({ embeds: [successEmbed('LOA Ended', 'Welcome back! Your LOA status has been cleared.')], ephemeral: true });
      }

      const durationMs = ms(raw);
      if (!durationMs || durationMs < 60_000) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Duration', 'Use a duration like `1d`, `3d`, `7d`, or `end` to cancel.')], ephemeral: true });
      }

      const endsAt = new Date(Date.now() + durationMs);
      rec.loa = { active: true, reason, endsAt };
      await rec.save();

      const ts = Math.floor(endsAt.getTime() / 1000);
      await logStaffAction(interaction.guild, '🌙 Staff LOA Started', `<@${interaction.user.id}> is on LOA until <t:${ts}:F>.\n**Reason:** ${reason}`);
      return interaction.reply({ embeds: [successEmbed('LOA Recorded', `Your LOA is active until <t:${ts}:R>.`)], ephemeral: true });
    }

    if (sub === 'profile') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      const tier = member ? await getMemberStaffTier(member, roles) : null;
      const rec = await getOrCreateStaffRecord(interaction.guildId, targetUser.id);
      const [modActions, ticketsClaimed] = await Promise.all([
        Infraction.countDocuments({ guildId: interaction.guildId, moderatorId: targetUser.id }),
        Ticket.countDocuments({ guildId: interaction.guildId, claimedBy: targetUser.id }),
      ]);

      const loaText = rec.loa?.active && rec.loa.endsAt
        ? `🌙 Active until <t:${Math.floor(new Date(rec.loa.endsAt).getTime() / 1000)}:R> (${rec.loa.reason})`
        : '🟢 Active Duty';

      const notesText = rec.notes?.slice(-3).map(n => `• ${n.content} *(by <@${n.by}>)*`).join('\n') || '*None*';

      return interaction.reply({
        embeds: [
          infoEmbed(
            `🛡️ Staff Profile — ${targetUser.tag}`,
            `**Rank:** ${tier ? `<@&${tier.roleId}>` : (rec.currentTier || 'Not a staff member')}\n` +
            `**Status:** ${loaText}\n` +
            `**Hired:** ${rec.hiredAt ? `<t:${Math.floor(new Date(rec.hiredAt).getTime() / 1000)}:R>` : 'N/A'}\n` +
            `**Mod Actions Handled:** ${modActions}\n` +
            `**Tickets Claimed:** ${ticketsClaimed}\n` +
            `**Internal Strikes:** ${rec.strikes?.length ?? 0}\n\n` +
            `**Recent Notes:**\n${notesText}`
          ),
        ],
      });
    }

    const targetUser = interaction.options.getUser('user');
    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      return interaction.reply({ embeds: [errorEmbed('Not Found', 'Member is not in this server.')], ephemeral: true });
    }

    if (sub === 'note') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (Notes)'))) return;
      const text = interaction.options.getString('text');
      const rec = await getOrCreateStaffRecord(interaction.guildId, targetUser.id);
      rec.notes.push({ content: text, by: interaction.user.id });
      await rec.save();
      await logStaffAction(interaction.guild, '📝 Staff Note Added', `**Staff:** ${targetUser}\n**By:** <@${interaction.user.id}>\n**Note:** ${text}`);
      return interaction.reply({ embeds: [successEmbed('Note Saved', `Added internal note for ${targetUser}.`)], ephemeral: true });
    }

    if (sub === 'strike') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (Strikes)'))) return;
      const reason = interaction.options.getString('reason');
      const rec = await getOrCreateStaffRecord(interaction.guildId, targetUser.id);
      rec.strikes.push({ reason, by: interaction.user.id });
      await rec.save();
      await logStaffAction(interaction.guild, '⚠️ Staff Strike Issued', `**Staff:** ${targetUser}\n**By:** <@${interaction.user.id}>\n**Strike #${rec.strikes.length}:** ${reason}`);
      await targetUser.send(`⚠️ You received a staff strike (#${rec.strikes.length}) in **${interaction.guild.name}**: ${reason}`).catch(() => {});
      return interaction.reply({ embeds: [successEmbed('Strike Issued', `${targetUser} now has **${rec.strikes.length}** staff strike(s).`)], ephemeral: true });
    }

    if (roles.length === 0) {
      return interaction.reply({ embeds: [errorEmbed('Not Configured', 'Run `/staffsetup all` first to create staff roles.')], ephemeral: true });
    }

    const reason = interaction.options.getString('reason') || 'No reason specified';
    const current = await getMemberStaffTier(targetMember, roles);
    const rec = await getOrCreateStaffRecord(interaction.guildId, targetUser.id);

    if (sub === 'hire') {
      const tierKey = interaction.options.getString('tier');
      const targetTier = roles.find(r => r.key === tierKey);
      if (!targetTier) return interaction.reply({ embeds: [errorEmbed('Tier Not Found', 'Configured tier role missing.')], ephemeral: true });

      await targetMember.roles.add(targetTier.roleId, `Hired by ${interaction.user.tag}: ${reason}`);
      rec.currentTier = targetTier.name;
      rec.hiredAt = rec.hiredAt || new Date();
      rec.hiredBy = rec.hiredBy || interaction.user.id;
      await rec.save();

      await logStaffAction(interaction.guild, '🎉 Staff Hired', `**Member:** ${targetUser}\n**Rank:** <@&${targetTier.roleId}>\n**By:** <@${interaction.user.id}>\n**Reason:** ${reason}`);
      await targetUser.send(`🎉 Congratulations! You have been hired as **${targetTier.name}** in **${interaction.guild.name}**!`).catch(() => {});
      return interaction.reply({ embeds: [successEmbed('Staff Hired', `${targetUser} is now <@&${targetTier.roleId}>.`)] });
    }

    if (sub === 'promote') {
      const idx = current ? roles.findIndex(r => r.key === current.key) : -1;
      const nextTier = roles[idx + 1];
      if (!nextTier) {
        return interaction.reply({ embeds: [errorEmbed('Max Rank', `${targetUser} is already at the highest configured staff rank.`)], ephemeral: true });
      }
      if (current) await targetMember.roles.remove(current.roleId, `Promoted by ${interaction.user.tag}`).catch(() => {});
      await targetMember.roles.add(nextTier.roleId, `Promoted by ${interaction.user.tag}: ${reason}`);
      rec.currentTier = nextTier.name;
      if (!rec.hiredAt) { rec.hiredAt = new Date(); rec.hiredBy = interaction.user.id; }
      await rec.save();

      await logStaffAction(interaction.guild, '⬆️ Staff Promoted', `**Member:** ${targetUser}\n**New Rank:** <@&${nextTier.roleId}>\n**By:** <@${interaction.user.id}>\n**Reason:** ${reason}`);
      await targetUser.send(`⬆️ You have been promoted to **${nextTier.name}** in **${interaction.guild.name}**!`).catch(() => {});
      return interaction.reply({ embeds: [successEmbed('Staff Promoted', `${targetUser} promoted to <@&${nextTier.roleId}>!`)] });
    }

    if (sub === 'demote') {
      if (!current) return interaction.reply({ embeds: [errorEmbed('Not Staff', `${targetUser} does not hold any configured staff role.`)], ephemeral: true });
      const idx = roles.findIndex(r => r.key === current.key);
      const prevTier = idx > 0 ? roles[idx - 1] : null;
      await targetMember.roles.remove(current.roleId, `Demoted by ${interaction.user.tag}: ${reason}`).catch(() => {});
      if (prevTier) {
        await targetMember.roles.add(prevTier.roleId, `Demoted by ${interaction.user.tag}`);
      }
      rec.currentTier = prevTier ? prevTier.name : null;
      await rec.save();

      const newRankText = prevTier ? `<@&${prevTier.roleId}>` : 'Removed from Staff';
      await logStaffAction(interaction.guild, '⬇️ Staff Demoted', `**Member:** ${targetUser}\n**New Rank:** ${newRankText}\n**By:** <@${interaction.user.id}>\n**Reason:** ${reason}`);
      return interaction.reply({ embeds: [successEmbed('Staff Demoted', `${targetUser} → ${newRankText}.`)] });
    }

    if (sub === 'fire') {
      for (const r of roles) {
        if (targetMember.roles.cache.has(r.roleId)) {
          await targetMember.roles.remove(r.roleId, `Removed from staff by ${interaction.user.tag}: ${reason}`).catch(() => {});
        }
      }
      rec.currentTier = null;
      rec.loa = { active: false, reason: null, endsAt: null };
      await rec.save();

      await logStaffAction(interaction.guild, '🚪 Staff Removed', `**Member:** ${targetUser}\n**By:** <@${interaction.user.id}>\n**Reason:** ${reason}`);
      return interaction.reply({ embeds: [successEmbed('Staff Removed', `Removed all staff roles from ${targetUser}.`)] });
    }
  },
};
