const { ChannelType, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ms = require('ms');
const GuildSettings = require('../../models/GuildSettings');
const StaffRecord = require('../../models/StaffRecord');
const Infraction = require('../../models/Infraction');
const Ticket = require('../../models/Ticket');
const {
  STAFF_TIERS,
  logStaffAction,
  getMemberStaffTier,
  getOrCreateStaffRecord,
} = require('../../services/staffService');
const {
  dateKey,
  formatDuration,
  isStaffMember,
  markDailyAttendance,
  getStaffStatsForPeriod,
  getInactiveStaff,
} = require('../../services/staffActivityService');
const { requirePremium } = require('../../services/premiumService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

const PERIOD_CHOICES = [
  { name: 'Today', value: '1' },
  { name: 'Last 7 Days', value: '7' },
  { name: 'Last 30 Days', value: '30' },
  { name: 'All-Time', value: 'all' },
];

const METRIC_CHOICES = [
  { name: 'Combined Activity', value: 'score' },
  { name: 'VC Time', value: 'vc' },
  { name: 'Chat Messages', value: 'messages' },
  { name: 'Days Attended', value: 'days' },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('staffmanage')
    .setDescription('👥 Manage staff hiring, promotions, attendance, VC/chat activity, and reminders.')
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
        .setDescription('View a staff member\'s rank, attendance, VC/chat stats, LOA, and notes.')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member (defaults to you).'))
    )
    .addSubcommand(sub =>
      sub
        .setName('activity')
        .setDescription('View detailed VC, chat, and shift attendance stats for a staff member.')
        .addUserOption(opt => opt.setName('user').setDescription('Staff member (defaults to you).'))
        .addStringOption(opt =>
          opt.setName('period').setDescription('Time window (default: Last 7 Days).').addChoices(...PERIOD_CHOICES)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('leaderboard')
        .setDescription('View the staff VC & chat activity leaderboard.')
        .addStringOption(opt =>
          opt.setName('period').setDescription('Time window (default: Last 7 Days).').addChoices(...PERIOD_CHOICES)
        )
        .addStringOption(opt =>
          opt.setName('metric').setDescription('Sort metric (default: Combined Activity).').addChoices(...METRIC_CHOICES)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('checkin')
        .setDescription('Clock in for your staff shift & mark today\'s attendance.')
        .addStringOption(opt => opt.setName('note').setDescription('Optional shift focus/note.').setMaxLength(200))
    )
    .addSubcommand(sub =>
      sub
        .setName('checkout')
        .setDescription('Clock out from your current staff shift.')
    )
    .addSubcommand(sub =>
      sub
        .setName('inactive')
        .setDescription('List staff members with no chat or VC activity for N days (Admin only).')
        .addIntegerOption(opt => opt.setName('days').setDescription('Inactivity threshold in days (default: 3).').setMinValue(1).setMaxValue(60))
    )
    .addSubcommand(sub =>
      sub
        .setName('reminder')
        .setDescription('Configure automatic staff inactivity reminders in staff-chat (Admin only).')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable automatic reminders?').setRequired(true))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to post reminders in (default: staff-chat).').addChannelTypes(ChannelType.GuildText))
        .addIntegerOption(opt => opt.setName('days').setDescription('Days of inactivity before reminding (default: 3).').setMinValue(1).setMaxValue(30))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId || interaction.guild?.id;
    const gs = await GuildSettings.forGuild(guildId);
    const roles = [...(gs.staffManagement?.roles || [])].sort((a, b) => a.level - b.level);

    const adminOnly = new Set(['hire', 'promote', 'demote', 'fire', 'note', 'strike', 'inactive', 'reminder']);
    if (adminOnly.has(sub) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply(buildV2Card({
        accentColor: '#e74c3c',
        title: '❌ Permission Denied',
        body: 'Administrator permission is required.',
        ephemeral: true,
      }));
    }

    if (sub === 'checkin') {
      if (!(await isStaffMember(interaction.member))) {
        return interaction.reply(buildV2Card({
          accentColor: '#e74c3c',
          title: '❌ Not Staff',
          body: 'Only configured staff members can check in.',
          ephemeral: true,
        }));
      }
      const note = interaction.options.getString('note') || 'General duty';
      const rec = await getOrCreateStaffRecord(guildId, interaction.user.id);
      if (!rec.activity) rec.activity = {};

      if (rec.activity.activeShift?.startedAt) {
        const sinceTs = Math.floor(new Date(rec.activity.activeShift.startedAt).getTime() / 1000);
        return interaction.reply(buildV2Card({
          accentColor: '#f39c12',
          title: '⏱️ Already Checked In',
          body: `You are already on shift since <t:${sinceTs}:R> (**${rec.activity.activeShift.note || 'General duty'}**).\nUse \`/staffmanage checkout\` when finished.`,
          ephemeral: true,
        }));
      }

      const now = new Date();
      rec.activity.activeShift = { startedAt: now, note };
      markDailyAttendance(rec, now);
      await rec.save();

      await logStaffAction(interaction.guild, '🟢 Staff Checked In', `<@${interaction.user.id}> clocked in.\n**Note:** ${note}`);
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '🟢 Shift Checked In',
        body: `You are now **On Duty**!\n**Note:** ${note}\n**Attendance Streak:** ${rec.attendance?.currentStreak || 1} day(s)`,
        footerText: 'F.R.I.D.A.Y  •  Staff Attendance',
        ephemeral: true,
      }));
    }

    if (sub === 'checkout') {
      const rec = await getOrCreateStaffRecord(guildId, interaction.user.id);
      if (!rec.activity?.activeShift?.startedAt) {
        return interaction.reply(buildV2Card({
          accentColor: '#e74c3c',
          title: '❌ Not Checked In',
          body: 'You do not have an active shift. Use `/staffmanage checkin` first.',
          ephemeral: true,
        }));
      }

      const now = new Date();
      const startedMs = new Date(rec.activity.activeShift.startedAt).getTime();
      const elapsedSec = Math.max(0, Math.floor((now.getTime() - startedMs) / 1000));
      const shiftNote = rec.activity.activeShift.note || 'General duty';

      rec.activity.totalShiftSeconds = (rec.activity.totalShiftSeconds || 0) + elapsedSec;
      const entry = markDailyAttendance(rec, now);
      entry.shiftSeconds = (entry.shiftSeconds || 0) + elapsedSec;
      rec.activity.activeShift = { startedAt: null, note: null };
      await rec.save();

      await logStaffAction(
        interaction.guild,
        '🔴 Staff Checked Out',
        `<@${interaction.user.id}> clocked out after **${formatDuration(elapsedSec)}**.\n**Note:** ${shiftNote}`
      );
      return interaction.reply(buildV2Card({
        accentColor: '#3498db',
        title: '🔴 Shift Checked Out',
        body: `Shift completed! Duration logged: **${formatDuration(elapsedSec)}**.`,
        footerText: 'F.R.I.D.A.Y  •  Staff Attendance',
        ephemeral: true,
      }));
    }

    if (sub === 'activity') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const periodRaw = interaction.options.getString('period') || '7';
      const days = periodRaw === 'all' ? null : Number(periodRaw);
      const periodLabel = PERIOD_CHOICES.find(p => p.value === periodRaw)?.name || 'Last 7 Days';

      const rec = await getOrCreateStaffRecord(guildId, targetUser.id);
      const stats = getStaffStatsForPeriod(rec, days);

      const liveParts = [];
      if (rec.activity?.activeVcSession?.channelId) {
        liveParts.push(`🔊 In <#${rec.activity.activeVcSession.channelId}> (${formatDuration(stats.liveVcSec)})`);
      }
      if (rec.activity?.activeShift?.startedAt) {
        liveParts.push(`🟢 On Shift (${formatDuration(stats.liveShiftSec)})`);
      }

      const lastChat = rec.activity?.lastChatAt ? `<t:${Math.floor(new Date(rec.activity.lastChatAt).getTime() / 1000)}:R>` : 'Never';
      const lastVc = rec.activity?.lastVcAt ? `<t:${Math.floor(new Date(rec.activity.lastVcAt).getTime() / 1000)}:R>` : 'Never';

      return interaction.reply(buildV2Card({
        title: `📊 Staff Activity — ${targetUser.username} (${periodLabel})`,
        body:
          `${liveParts.length ? `**Live Status:** ${liveParts.join(' · ')}\n\n` : ''}` +
          `**💬 Chat Messages:** ${stats.messages.toLocaleString()}\n` +
          `**🔊 Voice Time:** ${formatDuration(stats.vcSeconds)}\n` +
          `**⏱️ Shift Time:** ${formatDuration(stats.shiftSeconds)}\n` +
          `**📅 Days Attended:** ${stats.attendedDays}${days ? ` / ${days}` : ''}\n` +
          `**🔥 Streak:** ${rec.attendance?.currentStreak || 0} day(s) *(Best: ${rec.attendance?.longestStreak || 0})*\n\n` +
          `**Last Chat:** ${lastChat}  •  **Last VC:** ${lastVc}`,
        thumbnailUrl: targetUser.displayAvatarURL({ extension: 'png', size: 128 }),
        footerText: `${interaction.guild.name}  •  Staff Activity`,
      }));
    }

    if (sub === 'leaderboard') {
      const periodRaw = interaction.options.getString('period') || '7';
      const metric = interaction.options.getString('metric') || 'score';
      const days = periodRaw === 'all' ? null : Number(periodRaw);
      const periodLabel = PERIOD_CHOICES.find(p => p.value === periodRaw)?.name || 'Last 7 Days';
      const metricLabel = METRIC_CHOICES.find(m => m.value === metric)?.name || 'Combined Activity';

      const records = await StaffRecord.find({ guildId }).lean();
      const rows = records
        .map(rec => {
          const s = getStaffStatsForPeriod(rec, days);
          const score = s.messages * 2 + Math.floor(s.vcSeconds / 60) * 3 + s.attendedDays * 20;
          return { userId: rec.userId, ...s, score };
        })
        .filter(r => r.messages > 0 || r.vcSeconds > 0 || r.attendedDays > 0);

      rows.sort((a, b) => {
        if (metric === 'vc') return b.vcSeconds - a.vcSeconds;
        if (metric === 'messages') return b.messages - a.messages;
        if (metric === 'days') return b.attendedDays - a.attendedDays;
        return b.score - a.score;
      });

      const lines = rows.slice(0, 15).map((r, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
        return `${medal} <@${r.userId}> — 🔊 **${formatDuration(r.vcSeconds)}** · 💬 **${r.messages}** msgs · 📅 **${r.attendedDays}d**`;
      });

      return interaction.reply(buildV2Card({
        title: `🏆 Staff Leaderboard — ${metricLabel} (${periodLabel})`,
        body: lines.join('\n') || 'No staff VC or chat activity recorded for this period yet.',
        thumbnailUrl: interaction.guild.iconURL({ extension: 'png', size: 128 }) || null,
        footerText: `${interaction.guild.name}  •  Staff Activity`,
      }));
    }

    if (sub === 'inactive') {
      const days = interaction.options.getInteger('days') ?? 3;
      const inactive = await getInactiveStaff(interaction.guild, days);
      const lines = inactive.slice(0, 25).map(s => {
        const seen = s.lastActiveAt ? `<t:${Math.floor(s.lastActiveAt.getTime() / 1000)}:R>` : 'No activity yet';
        return `• <@${s.userId}> (${s.tier}) — Last active: ${seen}`;
      });

      return interaction.reply(buildV2Card({
        accentColor: inactive.length ? '#f39c12' : '#2ecc71',
        title: `📋 Inactive Staff (${days}+ Days)`,
        body: lines.join('\n') || `All active-duty staff have been active within the last **${days}** day(s)!`,
        footerText: 'Excludes staff on active LOA or currently in VC/shift',
        ephemeral: true,
      }));
    }

    if (sub === 'reminder') {
      const enabled = interaction.options.getBoolean('enabled');
      const channel = interaction.options.getChannel('channel');
      const days = interaction.options.getInteger('days') ?? gs.staffManagement?.inactivityDays ?? 3;
      const channelId = channel ? channel.id : (gs.staffManagement?.reminderChannelId ?? null);

      await GuildSettings.updateOne(
        { guildId },
        {
          $set: {
            'staffManagement.enabled': true,
            'staffManagement.inactivityReminderEnabled': enabled,
            'staffManagement.inactivityDays': days,
            'staffManagement.reminderChannelId': channelId,
          },
        }
      );

      return interaction.reply(buildV2Card({
        accentColor: enabled ? '#2ecc71' : '#f39c12',
        title: '⏰ Staff Inactivity Reminder Updated',
        body: `**Status:** ${enabled ? '🟢 Enabled' : '🔴 Disabled'}\n**Channel:** ${channelId ? `<#${channelId}>` : 'Auto (`#staff-chat`)'}\n**Threshold:** ${days} day(s) of no chat/VC activity`,
        footerText: 'F.R.I.D.A.Y  •  Staff Attendance',
        ephemeral: true,
      }));
    }

    if (sub === 'loa') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (LOA)'))) return;
      const raw = interaction.options.getString('duration').trim().toLowerCase();
      const reason = interaction.options.getString('reason') || 'Personal leave';
      const rec = await getOrCreateStaffRecord(guildId, interaction.user.id);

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
      const rec = await getOrCreateStaffRecord(guildId, targetUser.id);
      const [modActions, ticketsClaimed] = await Promise.all([
        Infraction.countDocuments({ guildId, moderatorId: targetUser.id }),
        Ticket.countDocuments({ guildId, claimedBy: targetUser.id }),
      ]);

      const todayStats = getStaffStatsForPeriod(rec, 1);
      const weekStats = getStaffStatsForPeriod(rec, 7);
      const allStats = getStaffStatsForPeriod(rec, null);

      const loaText = rec.loa?.active && rec.loa.endsAt
        ? `🌙 LOA until <t:${Math.floor(new Date(rec.loa.endsAt).getTime() / 1000)}:R> (${rec.loa.reason})`
        : (rec.activity?.activeShift?.startedAt ? '🟢 On Shift' : '🟢 Active Duty');

      const notesText = rec.notes?.slice(-3).map(n => `• ${n.content} *(by <@${n.by}>)*`).join('\n') || '*None*';

      return interaction.reply(buildV2Card({
        title: `🛡️ Staff Profile — ${targetUser.tag}`,
        body:
          `**Rank:** ${tier ? `<@&${tier.roleId}>` : (rec.currentTier || 'Not a staff member')}\n` +
          `**Status:** ${loaText}\n` +
          `**Hired:** ${rec.hiredAt ? `<t:${Math.floor(new Date(rec.hiredAt).getTime() / 1000)}:R>` : 'N/A'}\n` +
          `**Attendance Streak:** 🔥 ${rec.attendance?.currentStreak || 0} day(s)\n\n` +
          `**Today:** 💬 ${todayStats.messages} msgs · 🔊 ${formatDuration(todayStats.vcSeconds)}\n` +
          `**7 Days:** 💬 ${weekStats.messages} msgs · 🔊 ${formatDuration(weekStats.vcSeconds)} · 📅 ${weekStats.attendedDays}/7 days\n` +
          `**All-Time:** 💬 ${allStats.messages} msgs · 🔊 ${formatDuration(allStats.vcSeconds)} · 🔨 ${modActions} mod · 🎫 ${ticketsClaimed} tickets\n` +
          `**Internal Strikes:** ${rec.strikes?.length ?? 0}\n\n` +
          `**Recent Notes:**\n${notesText}`,
        thumbnailUrl: targetUser.displayAvatarURL({ extension: 'png', size: 128 }),
        footerText: `${interaction.guild.name}  •  Staff Management`,
      }));
    }

    const targetUser = interaction.options.getUser('user');
    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      return interaction.reply({ embeds: [errorEmbed('Not Found', 'Member is not in this server.')], ephemeral: true });
    }

    if (sub === 'note') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (Notes)'))) return;
      const text = interaction.options.getString('text');
      const rec = await getOrCreateStaffRecord(guildId, targetUser.id);
      rec.notes.push({ content: text, by: interaction.user.id });
      await rec.save();
      await logStaffAction(interaction.guild, '📝 Staff Note Added', `**Staff:** ${targetUser}\n**By:** <@${interaction.user.id}>\n**Note:** ${text}`);
      return interaction.reply({ embeds: [successEmbed('Note Saved', `Added internal note for ${targetUser}.`)], ephemeral: true });
    }

    if (sub === 'strike') {
      if (!(await requirePremium(interaction, 'advancedStaff', 'Staff HR Tools (Strikes)'))) return;
      const reason = interaction.options.getString('reason');
      const rec = await getOrCreateStaffRecord(guildId, targetUser.id);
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
    const rec = await getOrCreateStaffRecord(guildId, targetUser.id);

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
