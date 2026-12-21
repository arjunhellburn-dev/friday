const { InviteStats, InviteAttribution } = require('../models/InviteRecord');

async function cacheGuildInvites(guild, client) {
  if (!client.inviteCache) client.inviteCache = new Map();
  try {
    const invites = await guild.invites.fetch();
    const map = new Map();
    for (const inv of invites.values()) {
      map.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId ?? null });
    }
    client.inviteCache.set(guild.id, map);
  } catch {
    // Missing ManageGuild permission or invites disabled
  }
}

async function cacheAllGuilds(client) {
  if (!client.inviteCache) client.inviteCache = new Map();
  for (const guild of client.guilds.cache.values()) {
    await cacheGuildInvites(guild, client);
  }
}

async function handleMemberJoin(member, client) {
  const guild = member.guild;
  if (!client.inviteCache) client.inviteCache = new Map();

  const oldMap = client.inviteCache.get(guild.id) || new Map();
  let usedInvite = null;

  try {
    const newInvites = await guild.invites.fetch();
    const newMap = new Map();
    for (const inv of newInvites.values()) {
      const prev = oldMap.get(inv.code);
      if (prev && inv.uses > prev.uses) {
        usedInvite = inv;
      } else if (!prev && inv.uses > 0) {
        usedInvite = inv;
      }
      newMap.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId ?? null });
    }
    client.inviteCache.set(guild.id, newMap);
  } catch {
    return null;
  }

  if (!usedInvite?.inviterId) return null;

  const inviterId = usedInvite.inviterId;
  const accountAgeMs = Date.now() - member.user.createdTimestamp;
  const isFake = accountAgeMs < 7 * 24 * 60 * 60 * 1000; // account younger than 7 days

  await InviteAttribution.findOneAndUpdate(
    { guildId: guild.id, memberId: member.id },
    {
      $set: {
        inviterId,
        inviteCode: usedInvite.code,
        isFake,
        leftServer: false,
      },
    },
    { upsert: true }
  );

  const incField = isFake ? { fake: 1 } : { regular: 1 };
  await InviteStats.findOneAndUpdate(
    { guildId: guild.id, userId: inviterId },
    { $inc: incField },
    { upsert: true }
  );

  return { inviterId, code: usedInvite.code, isFake };
}

async function handleMemberLeave(member) {
  const attr = await InviteAttribution.findOne({
    guildId: member.guild.id,
    memberId: member.id,
    leftServer: false,
  });

  if (!attr || !attr.inviterId) return;

  attr.leftServer = true;
  await attr.save();

  await InviteStats.findOneAndUpdate(
    { guildId: member.guild.id, userId: attr.inviterId },
    { $inc: { left: 1 } },
    { upsert: true }
  );
}

async function getUserInviteStats(guildId, userId) {
  const stats = await InviteStats.findOne({ guildId, userId }).lean();
  const attr = await InviteAttribution.findOne({ guildId, memberId: userId }).lean();

  const regular = stats?.regular ?? 0;
  const left = stats?.left ?? 0;
  const fake = stats?.fake ?? 0;
  const bonus = stats?.bonus ?? 0;
  const total = Math.max(0, regular - left + bonus);

  return {
    regular,
    left,
    fake,
    bonus,
    total,
    invitedBy: attr?.inviterId ?? null,
  };
}

async function getLeaderboard(guildId, limit = 50) {
  const docs = await InviteStats.find({ guildId }).lean();
  return docs
    .map(d => ({
      userId: d.userId,
      regular: d.regular ?? 0,
      left: d.left ?? 0,
      fake: d.fake ?? 0,
      bonus: d.bonus ?? 0,
      total: Math.max(0, (d.regular ?? 0) - (d.left ?? 0) + (d.bonus ?? 0)),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

module.exports = {
  cacheGuildInvites,
  cacheAllGuilds,
  handleMemberJoin,
  handleMemberLeave,
  getUserInviteStats,
  getLeaderboard,
};
