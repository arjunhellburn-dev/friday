const { ChannelType, MessageFlags, TextDisplayBuilder } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const StaffRecord = require('../models/StaffRecord');
const { getOrCreateStaffRecord } = require('./staffService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAILY_ENTRIES = 60;

function dateKey(date = new Date()) {
  const d = new Date(date);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function previousDateKey(date = new Date()) {
  return dateKey(new Date(new Date(date).getTime() - DAY_MS));
}

function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${remSec}s`;
  return `${remSec}s`;
}

async function isStaffMember(member) {
  if (!member || member.user?.bot) return false;
  const gs = await GuildSettings.findOne({ guildId: member.guild.id })
    .select('staffManagement.roles roleGiving.staffRoleId')
    .lean()
    .catch(() => null);

  const staffRoleIds = new Set((gs?.staffManagement?.roles || []).map(r => r.roleId));
  if (gs?.roleGiving?.staffRoleId) staffRoleIds.add(gs.roleGiving.staffRoleId);

  if (staffRoleIds.size > 0) {
    for (const roleId of staffRoleIds) {
      if (member.roles.cache.has(roleId)) return true;
    }
  }

  const rec = await StaffRecord.findOne({ guildId: member.guild.id, userId: member.id })
    .select('currentTier')
    .lean()
    .catch(() => null);
  return Boolean(rec?.currentTier);
}

function ensureDailyEntry(rec, key) {
  if (!Array.isArray(rec.dailyStats)) rec.dailyStats = [];
  let entry = rec.dailyStats.find(d => d.date === key);
  if (!entry) {
    entry = { date: key, messages: 0, vcSeconds: 0, shiftSeconds: 0, attended: false };
    rec.dailyStats.push(entry);
    if (rec.dailyStats.length > MAX_DAILY_ENTRIES) {
      rec.dailyStats.sort((a, b) => a.date.localeCompare(b.date));
      rec.dailyStats = rec.dailyStats.slice(-MAX_DAILY_ENTRIES);
      entry = rec.dailyStats.find(d => d.date === key);
    }
  }
  return entry;
}

function markDailyAttendance(rec, now = new Date()) {
  const today = dateKey(now);
  const entry = ensureDailyEntry(rec, today);
  entry.attended = true;

  if (!rec.attendance) {
    rec.attendance = { currentStreak: 0, longestStreak: 0, lastAttendedDate: null };
  }

  if (rec.attendance.lastAttendedDate !== today) {
    const yesterday = previousDateKey(now);
    const nextStreak = rec.attendance.lastAttendedDate === yesterday
      ? (rec.attendance.currentStreak || 0) + 1
      : 1;
    rec.attendance.currentStreak = nextStreak;
    rec.attendance.longestStreak = Math.max(rec.attendance.longestStreak || 0, nextStreak);
    rec.attendance.lastAttendedDate = today;
  }
  return entry;
}

async function trackStaffMessage(message) {
  if (!message.guild || !message.member || message.author?.bot) return;
  if (!(await isStaffMember(message.member))) return;

  const now = new Date();
  const rec = await getOrCreateStaffRecord(message.guild.id, message.author.id);
  if (!rec.activity) rec.activity = {};

  rec.activity.totalMessages = (rec.activity.totalMessages || 0) + 1;
  rec.activity.lastChatAt = now;

  const entry = markDailyAttendance(rec, now);
  entry.messages = (entry.messages || 0) + 1;

  await rec.save().catch(() => {});
}

function isEligibleVoiceState(state) {
  if (!state?.channelId) return false;
  if (state.guild?.afkChannelId && state.channelId === state.guild.afkChannelId) return false;
  if (state.selfDeaf || state.serverDeaf) return false;
  return true;
}

async function handleStaffVoiceUpdate(oldState, newState) {
  const member = newState?.member || oldState?.member;
  const guild = newState?.guild || oldState?.guild;
  if (!member || !guild || member.user?.bot) return;
  if (!(await isStaffMember(member))) return;

  const now = new Date();
  const rec = await getOrCreateStaffRecord(guild.id, member.id);
  if (!rec.activity) rec.activity = {};

  const activeSession = rec.activity.activeVcSession;
  const hasOpenSession = Boolean(activeSession?.joinedAt);
  const eligibleNow = isEligibleVoiceState(newState);
  const switchedChannel = oldState?.channelId !== newState?.channelId;

  // Close existing session if leaving, becoming ineligible (AFK/deaf), or switching channels
  if (hasOpenSession && (!eligibleNow || switchedChannel)) {
    const joinedAtMs = new Date(activeSession.joinedAt).getTime();
    const rawSec = Math.floor((now.getTime() - joinedAtMs) / 1000);
    const elapsedSec = Math.max(0, Math.min(rawSec, 86400)); // Cap at 24h per session

    if (elapsedSec > 0) {
      rec.activity.totalVcSeconds = (rec.activity.totalVcSeconds || 0) + elapsedSec;
      rec.activity.lastVcAt = now;
      const entry = ensureDailyEntry(rec, dateKey(now));
      entry.vcSeconds = (entry.vcSeconds || 0) + elapsedSec;
      if (elapsedSec >= 60) {
        markDailyAttendance(rec, now);
      }
    }
    rec.activity.activeVcSession = { channelId: null, joinedAt: null };
  }

  // Open new session if eligible now and not already open in the same channel
  if (eligibleNow && (!hasOpenSession || switchedChannel)) {
    rec.activity.activeVcSession = {
      channelId: newState.channelId,
      joinedAt: now,
    };
  }

  await rec.save().catch(() => {});
}

function getStaffStatsForPeriod(rec, days = null, nowMs = Date.now()) {
  const act = rec?.activity || {};
  const liveVcSec = act.activeVcSession?.joinedAt
    ? Math.max(0, Math.floor((nowMs - new Date(act.activeVcSession.joinedAt).getTime()) / 1000))
    : 0;
  const liveShiftSec = act.activeShift?.startedAt
    ? Math.max(0, Math.floor((nowMs - new Date(act.activeShift.startedAt).getTime()) / 1000))
    : 0;

  if (!days) {
    const attendedDays = (rec?.dailyStats || []).filter(d => d.attended).length;
    return {
      messages: act.totalMessages || 0,
      vcSeconds: (act.totalVcSeconds || 0) + liveVcSec,
      shiftSeconds: (act.totalShiftSeconds || 0) + liveShiftSec,
      attendedDays,
      liveVcSec,
      liveShiftSec,
    };
  }

  const cutoff = dateKey(new Date(nowMs - (days - 1) * DAY_MS));
  let messages = 0;
  let vcSeconds = liveVcSec;
  let shiftSeconds = liveShiftSec;
  let attendedDays = 0;

  for (const d of rec?.dailyStats || []) {
    if (d.date >= cutoff) {
      messages += d.messages || 0;
      vcSeconds += d.vcSeconds || 0;
      shiftSeconds += d.shiftSeconds || 0;
      if (d.attended) attendedDays += 1;
    }
  }

  return {
    messages,
    vcSeconds,
    shiftSeconds,
    attendedDays,
    liveVcSec,
    liveShiftSec,
  };
}

async function getInactiveStaff(guild, days = 3) {
  const now = Date.now();
  const cutoffMs = now - days * DAY_MS;

  const gs = await GuildSettings.findOne({ guildId: guild.id })
    .select('staffManagement.roles roleGiving.staffRoleId')
    .lean()
    .catch(() => null);

  const staffRoleIds = new Set((gs?.staffManagement?.roles || []).map(r => r.roleId));
  if (gs?.roleGiving?.staffRoleId) staffRoleIds.add(gs.roleGiving.staffRoleId);

  const records = await StaffRecord.find({ guildId: guild.id }).lean();
  const recordByUser = new Map(records.map(r => [r.userId, r]));
  const staffUserIds = new Set(records.filter(r => r.currentTier).map(r => r.userId));

  for (const [memberId, member] of guild.members.cache) {
    if (member.user.bot) continue;
    for (const rid of staffRoleIds) {
      if (member.roles.cache.has(rid)) {
        staffUserIds.add(memberId);
        break;
      }
    }
  }

  const inactive = [];
  for (const userId of staffUserIds) {
    const rec = recordByUser.get(userId);

    // Skip if currently on active LOA
    if (rec?.loa?.active && (!rec.loa.endsAt || new Date(rec.loa.endsAt).getTime() > now)) {
      continue;
    }
    // Skip if currently in VC or on active shift
    if (rec?.activity?.activeVcSession?.joinedAt || rec?.activity?.activeShift?.startedAt) {
      continue;
    }

    const lastChat = rec?.activity?.lastChatAt ? new Date(rec.activity.lastChatAt).getTime() : 0;
    const lastVc = rec?.activity?.lastVcAt ? new Date(rec.activity.lastVcAt).getTime() : 0;
    const lastActive = Math.max(lastChat, lastVc);

    if (lastActive === 0 || lastActive < cutoffMs) {
      inactive.push({
        userId,
        lastActiveAt: lastActive ? new Date(lastActive) : null,
        tier: rec?.currentTier || 'Staff',
      });
    }
  }

  return inactive;
}

async function processStaffInactivityReminders(client) {
  const configs = await GuildSettings.find({
    'staffManagement.enabled': true,
    'staffManagement.inactivityReminderEnabled': true,
  });

  const now = Date.now();
  for (const gs of configs) {
    const sm = gs.staffManagement;
    const lastReminder = sm.lastInactivityReminderAt ? new Date(sm.lastInactivityReminderAt).getTime() : 0;
    if (now - lastReminder < DAY_MS) continue;

    const guild = client.guilds.cache.get(gs.guildId);
    if (!guild) continue;

    const days = sm.inactivityDays ?? 3;
    const inactive = await getInactiveStaff(guild, days);
    if (inactive.length === 0) continue;

    const targetChannel =
      (sm.reminderChannelId && guild.channels.cache.get(sm.reminderChannelId)) ||
      guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name.toLowerCase() === 'staff-chat') ||
      (sm.logChannelId && guild.channels.cache.get(sm.logChannelId));

    if (!targetChannel?.isTextBased()) continue;

    const mentions = inactive.slice(0, 20).map(s => `<@${s.userId}>`);
    const lines = inactive.slice(0, 20).map(s => {
      const seen = s.lastActiveAt ? `<t:${Math.floor(s.lastActiveAt.getTime() / 1000)}:R>` : 'No tracked activity yet';
      return `• <@${s.userId}> — Last active: ${seen}`;
    });

    const card = buildV2Card({
      accentColor: '#f39c12',
      title: `⏰ Staff Inactivity Reminder (${days}+ Days)`,
      body:
        `The following staff member(s) have been inactive in **VC & Chat** for **${days}+ days**:\n\n` +
        `${lines.join('\n')}\n\n` +
        `Please stay active in chat/VC, use \`/staffmanage checkin\`, or submit an LOA with \`/staffmanage loa\`.`,
      footerText: `${guild.name}  •  Staff Attendance`,
    });

    await targetChannel.send({
      components: [
        new TextDisplayBuilder().setContent(mentions.join(' ')),
        ...card.components,
      ],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { users: inactive.slice(0, 20).map(s => s.userId) },
    }).catch(() => {});

    gs.staffManagement.lastInactivityReminderAt = new Date(now);
    await gs.save().catch(() => {});
  }
}

module.exports = {
  dateKey,
  formatDuration,
  isStaffMember,
  markDailyAttendance,
  trackStaffMessage,
  handleStaffVoiceUpdate,
  getStaffStatsForPeriod,
  getInactiveStaff,
  processStaffInactivityReminders,
};
