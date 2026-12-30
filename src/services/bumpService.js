const { TextDisplayBuilder, MessageFlags } = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { buildV2Card } = require('../utils/v2ComponentBuilder');
const { addWallet, formatCoins } = require('./economyService');

const DISBOARD_BOT_ID = '302050872383242240';
const BUMP_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours

async function handleDisboardMessage(message) {
  if (!message.guild || message.author?.id !== DISBOARD_BOT_ID) return;

  const embed = message.embeds?.[0];
  const desc = (embed?.description || message.content || '').toLowerCase();
  if (!desc.includes('bump done')) return;

  const gs = await GuildSettings.findOne({ guildId: message.guild.id });
  const cfg = gs?.bump;
  if (!cfg?.enabled) return;

  const bumperId = message.interaction?.user?.id || message.interactionMetadata?.user?.id || null;
  const nextAt = new Date(Date.now() + BUMP_COOLDOWN_MS);
  const targetChannelId = cfg.channelId || message.channel.id;

  gs.bump.channelId = targetChannelId;
  gs.bump.nextReminderAt = nextAt;
  gs.bump.reminded = false;
  await gs.save().catch(() => {});

  let rewardLine = '';
  if (bumperId && cfg.cashReward > 0) {
    await addWallet(message.guild.id, bumperId, cfg.cashReward).catch(() => {});
    rewardLine = `\n🎁 ${formatCoins(cfg.cashReward)} awarded to <@${bumperId}>!`;
  }

  const nextTs = Math.floor(nextAt.getTime() / 1000);
  await message.channel.send({
    ...buildV2Card({
      accentColor: '#2ecc71',
      title: '📣 Bump Recorded!',
      body: `Thanks for bumping **${message.guild.name}**!${rewardLine}\n⏰ Next bump reminder <t:${nextTs}:R>.`,
      footerText: 'F.R.I.D.A.Y  •  Bump Reminder',
    }),
    allowedMentions: { users: bumperId ? [bumperId] : [] },
  }).catch(() => {});
}

async function processDueBumpReminders(client) {
  const due = await GuildSettings.find({
    'bump.enabled': true,
    'bump.reminded': false,
    'bump.nextReminderAt': { $ne: null, $lte: new Date() },
  });

  for (const gs of due) {
    gs.bump.reminded = true;
    await gs.save().catch(() => {});

    const guild = client.guilds.cache.get(gs.guildId);
    const channel = guild?.channels.cache.get(gs.bump.channelId);
    if (!channel?.isTextBased()) continue;

    const roleId = gs.bump.roleId;
    const card = buildV2Card({
      accentColor: '#5865f2',
      title: '⏰ Time to Bump!',
      body: `Disboard cooldown is over! Run \`/bump\` now to keep **${guild.name}** at the top.`,
      footerText: 'F.R.I.D.A.Y  •  Bump Reminder',
    });

    const components = roleId
      ? [new TextDisplayBuilder().setContent(`<@&${roleId}>`), ...card.components]
      : card.components;

    await channel.send({
      components,
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { roles: roleId ? [roleId] : [] },
    }).catch(() => {});
  }
}

module.exports = {
  DISBOARD_BOT_ID,
  handleDisboardMessage,
  processDueBumpReminders,
};
