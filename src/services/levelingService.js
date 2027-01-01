const {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require('discord.js');
const MemberLevel = require('../models/MemberLevel');
const GuildSettings = require('../models/GuildSettings');
const { generateRankCard } = require('../utils/rankCardGenerator');

const xpCooldowns = new Map();

function xpForNextLevel(level) {
  return 5 * level * level + 50 * level + 100;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function applyRoleRewards(member, newLevel, roleRewards = []) {
  if (!member || !Array.isArray(roleRewards) || roleRewards.length === 0) return [];
  const added = [];
  const botHighest = member.guild.members.me?.roles.highest.position ?? 0;

  for (const reward of roleRewards) {
    if (reward.level <= newLevel && !member.roles.cache.has(reward.roleId)) {
      const role = member.guild.roles.cache.get(reward.roleId);
      if (role && botHighest > role.position) {
        await member.roles.add(role, `Level ${newLevel} reward`).catch(() => {});
        added.push(role);
      }
    }
  }
  return added;
}

async function awardMessageXp(message) {
  if (!message.guild || !message.member || message.author.bot) return;

  const gs = await GuildSettings.findOne({ guildId: message.guild.id }).select('leveling').lean().catch(() => null);
  const cfg = gs?.leveling;
  if (cfg && cfg.enabled === false) return;
  if ((cfg?.ignoredChannels || []).includes(message.channel.id)) return;

  const cooldownMs = ((cfg?.cooldownSeconds ?? 60) * 1000);
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const lastAt = xpCooldowns.get(key) || 0;
  if (now - lastAt < cooldownMs) {
    await MemberLevel.findOneAndUpdate(
      { guildId: message.guild.id, userId: message.author.id },
      { $inc: { totalMessages: 1 } },
      { upsert: true }
    ).catch(() => {});
    return;
  }
  xpCooldowns.set(key, now);

  const minXp = cfg?.minXp ?? 15;
  const maxXp = Math.max(minXp, cfg?.maxXp ?? 25);
  let gained = randomInt(minXp, maxXp);
  if (message.member.premiumSince && (cfg?.boosterMult ?? 1.5) > 1) {
    gained = Math.round(gained * (cfg?.boosterMult ?? 1.5));
  }

  let doc = await MemberLevel.findOneAndUpdate(
    { guildId: message.guild.id, userId: message.author.id },
    {
      $inc: { xp: gained, totalMessages: 1 },
      $set: { lastXpAt: new Date() },
    },
    { upsert: true, new: true }
  );

  let leveledUp = false;
  while (doc.xp >= xpForNextLevel(doc.level)) {
    doc.xp -= xpForNextLevel(doc.level);
    doc.level += 1;
    leveledUp = true;
  }

  if (!leveledUp) return;
  await doc.save().catch(() => {});

  const addedRoles = await applyRoleRewards(message.member, doc.level, cfg?.roleRewards || []);

  if (cfg?.announceEnabled === false) return;
  const targetChannel = (cfg?.announceChannel && message.guild.channels.cache.get(cfg.announceChannel)) || message.channel;
  if (!targetChannel?.isTextBased()) return;

  const roleText = addedRoles.length > 0
    ? `\n🎁 Unlocked role${addedRoles.length > 1 ? 's' : ''}: ${addedRoles.map(r => `<@&${r.id}>`).join(', ')}`
    : '';

  const stats = await getUserRankData(message.guild.id, message.author.id);
  const { buffer, accentColor } = await generateRankCard({
    member: message.member,
    ...stats,
    headerText: 'LEVEL UP',
  });

  const attachment = new AttachmentBuilder(buffer, { name: 'level-up.png' });
  const container = new ContainerBuilder()
    .setAccentColor(accentColor)
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL('attachment://level-up.png')
      )
    );
  if (roleText) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(roleText.trim()));
  }

  await targetChannel.send({
    components: [
      new TextDisplayBuilder().setContent(`GG <@${message.author.id}>!`),
      container,
    ],
    files: [attachment],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { users: [message.author.id] },
  }).catch(() => {});
}

async function getUserRankData(guildId, userId) {
  const doc = await MemberLevel.findOne({ guildId, userId }).lean();
  const level = doc?.level ?? 0;
  const xp = doc?.xp ?? 0;
  const totalMessages = doc?.totalMessages ?? 0;
  const neededXp = xpForNextLevel(level);

  const aheadCount = await MemberLevel.countDocuments({
    guildId,
    $or: [
      { level: { $gt: level } },
      { level, xp: { $gt: xp } },
    ],
  });

  return {
    level,
    xp,
    neededXp,
    totalMessages,
    rank: aheadCount + 1,
  };
}

module.exports = {
  xpForNextLevel,
  awardMessageXp,
  getUserRankData,
};
