const TempRole = require('../models/TempRole');
const Infraction = require('../models/Infraction');
const Giveaway = require('../models/Giveaway');
const Poll = require('../models/Poll');
const Birthday = require('../models/Birthday');
const Reminder = require('../models/Reminder');
const StaffRecord = require('../models/StaffRecord');
const AutoPurge = require('../models/AutoPurge');
const GuildSettings = require('../models/GuildSettings');
const { endGiveaway } = require('./giveawayService');
const { closePoll } = require('./pollService');
const { processAutoRevive } = require('./reviveService');
const { processDueBumpReminders } = require('./bumpService');
const { processStaffInactivityReminders } = require('./staffActivityService');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { EmbedBuilder } = require('discord.js');
const { COLORS } = require('../utils/embedBuilder');

let intervalHandle = null;

async function processExpiredTempRoles(client) {
  const expired = await TempRole.find({ active: true, expiresAt: { $lte: new Date() } }).limit(50);
  for (const doc of expired) {
    doc.active = false;
    await doc.save().catch(() => {});

    const guild = client.guilds.cache.get(doc.guildId);
    if (!guild) continue;
    const member = await guild.members.fetch(doc.userId).catch(() => null);
    if (member && member.roles.cache.has(doc.roleId)) {
      await member.roles.remove(doc.roleId, 'Temporary role expired').catch(() => {});
    }
  }
}

async function processExpiredGiveaways(client) {
  const due = await Giveaway.find({ ended: false, endsAt: { $lte: new Date() } }).limit(25);
  for (const g of due) {
    await endGiveaway(g, client).catch(() => {});
  }
}

async function processExpiredPolls(client) {
  const due = await Poll.find({ ended: false, endsAt: { $ne: null, $lte: new Date() } }).limit(25);
  for (const p of due) {
    await closePoll(p, client).catch(() => {});
  }
}

async function processBirthdays(client) {
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const todayKey = `${now.getFullYear()}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const configs = await GuildSettings.find({
    'birthdays.enabled': true,
    'birthdays.channelId': { $ne: null },
    'birthdays.lastCheckedDate': { $ne: todayKey },
  });

  for (const gs of configs) {
    gs.birthdays.lastCheckedDate = todayKey;
    await gs.save().catch(() => {});

    const guild = client.guilds.cache.get(gs.guildId);
    if (!guild) continue;

    const channel = guild.channels.cache.get(gs.birthdays.channelId);
    if (!channel?.isTextBased()) continue;

    const matches = await Birthday.find({ guildId: gs.guildId, month, day }).lean();
    if (matches.length === 0) continue;

    const mentions = matches.map(b => `<@${b.userId}>`).join(', ');
    const embed = new EmbedBuilder()
      .setColor(COLORS.INFO)
      .setTitle('🎂  Happy Birthday!')
      .setDescription(`Wish a very happy birthday to ${mentions}! 🎉`)
      .setFooter({ text: 'F.R.I.D.A.Y  •  Birthday System' })
      .setTimestamp();

    await channel.send({ content: mentions, embeds: [embed] }).catch(() => {});

    if (gs.birthdays.roleId) {
      for (const b of matches) {
        const member = await guild.members.fetch(b.userId).catch(() => null);
        if (member) {
          await member.roles.add(gs.birthdays.roleId, 'Birthday role').catch(() => {});
        }
      }
    }
  }
}

async function processDueReminders(client) {
  const due = await Reminder.find({ sent: false, remindAt: { $lte: new Date() } }).limit(30);
  for (const r of due) {
    r.sent = true;
    await r.save().catch(() => {});

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle('⏰  Reminder')
      .setDescription(r.message)
      .setFooter({ text: 'F.R.I.D.A.Y  •  Reminder System' })
      .setTimestamp();

    const channel = await client.channels.fetch(r.channelId).catch(() => null);
    if (channel?.isTextBased()) {
      await channel.send({ content: `<@${r.userId}>`, embeds: [embed] }).catch(() => {});
    } else {
      const user = await client.users.fetch(r.userId).catch(() => null);
      if (user) await user.send({ embeds: [embed] }).catch(() => {});
    }
  }
}

async function processExpiredLOAs(client) {
  const expired = await StaffRecord.find({
    'loa.active': true,
    'loa.endsAt': { $ne: null, $lte: new Date() },
  }).limit(30);

  for (const rec of expired) {
    rec.loa.active = false;
    await rec.save().catch(() => {});

    const guild = client.guilds.cache.get(rec.guildId);
    if (!guild) continue;
    const gs = await GuildSettings.findOne({ guildId: guild.id }).select('staffManagement.logChannelId').lean().catch(() => null);
    const logCh = gs?.staffManagement?.logChannelId && guild.channels.cache.get(gs.staffManagement.logChannelId);
    if (logCh?.isTextBased()) {
      await logCh.send(buildV2Card({
        title: '📅 Staff LOA Ended',
        body: `<@${rec.userId}>'s Leave of Absence has ended. Welcome back!`,
        footerText: 'F.R.I.D.A.Y  •  Staff Management',
      })).catch(() => {});
    }
  }
}

async function processAutoPurges(client) {
  const jobs = await AutoPurge.find({ enabled: true });
  const now = Date.now();
  const maxAgeMs = 14 * 24 * 60 * 60 * 1000;

  for (const job of jobs) {
    if (now - new Date(job.lastRunAt).getTime() < job.intervalMs) continue;
    job.lastRunAt = new Date(now);
    await job.save().catch(() => {});

    const guild = client.guilds.cache.get(job.guildId);
    const channel = guild?.channels.cache.get(job.channelId);
    if (!channel?.isTextBased()) continue;

    const fetched = await channel.messages.fetch({ limit: 100 }).catch(() => null);
    if (!fetched) continue;

    const deletable = fetched.filter(m => !m.pinned && (now - m.createdTimestamp) < maxAgeMs);
    if (deletable.size > 0) {
      await channel.bulkDelete(deletable, true).catch(() => {});
    }
  }
}

async function processExpiredTempBans(client) {
  const due = await Infraction.find({
    type: 'TEMPBAN',
    active: true,
    expiresAt: { $ne: null, $lte: new Date() },
  }).limit(30);

  for (const inf of due) {
    inf.active = false;
    await inf.save().catch(() => {});

    const guild = client.guilds.cache.get(inf.guildId);
    if (!guild) continue;
    await guild.bans.remove(inf.targetId, `Temp-ban expired (Case #${inf.caseId})`).catch(() => {});
  }
}

function start(client) {
  if (intervalHandle) return;
  client.schedulerRunning = true;

  const tick = async () => {
    await processExpiredTempRoles(client).catch(() => {});
    await processExpiredTempBans(client).catch(() => {});
    await processExpiredGiveaways(client).catch(() => {});
    await processExpiredPolls(client).catch(() => {});
    await processDueReminders(client).catch(() => {});
    await processExpiredLOAs(client).catch(() => {});
    await processAutoPurges(client).catch(() => {});
    await processBirthdays(client).catch(() => {});
    await processAutoRevive(client).catch(() => {});
    await processDueBumpReminders(client).catch(() => {});
    await processStaffInactivityReminders(client).catch(() => {});
  };

  tick();
  intervalHandle = setInterval(tick, 30_000);
}

function stop(client) {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  if (client) client.schedulerRunning = false;
}

module.exports = { start, stop };
