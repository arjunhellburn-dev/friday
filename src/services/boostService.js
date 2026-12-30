const {
  ContainerBuilder,
  MessageFlags,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { parseAccentColor } = require('../utils/v2ComponentBuilder');
const { addWallet, formatCoins } = require('./economyService');

function formatBoostText(template, { member, guild }) {
  return (template || 'Thank you {user} for boosting **{server}**! We now have **{boostCount}** boosts!')
    .replaceAll('{user}', `<@${member.id}>`)
    .replaceAll('{user.name}', member.displayName || member.user.username)
    .replaceAll('{server}', guild.name)
    .replaceAll('{boostCount}', String(guild.premiumSubscriptionCount ?? 0))
    .replaceAll('{boostTier}', String(guild.premiumTier ?? 0));
}

function buildBoostPayload({ member, guild, cfg }) {
  const accent = parseAccentColor(cfg?.color || '#f47fff');
  const messageText = formatBoostText(cfg?.message, { member, guild });
  const reward = cfg?.cashReward ?? 0;

  const lines = [
    '### 🚀 New Server Boost!',
    messageText,
    reward > 0 ? `🎁 Rewarded ${formatCoins(reward)}!` : null,
    `-# Boost #${guild.premiumSubscriptionCount ?? 0} · Level ${guild.premiumTier ?? 0} · <t:${Math.floor(Date.now() / 1000)}:F>`,
  ].filter(Boolean);

  const container = new ContainerBuilder().setAccentColor(accent);
  const avatarUrl = member.user.displayAvatarURL({ extension: 'png', size: 256 });

  container.addSectionComponents(
    new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatarUrl))
  );

  return {
    components: [
      new TextDisplayBuilder().setContent(`💜 <@${member.id}> just boosted the server!`),
      container,
    ],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { users: [member.id] },
  };
}

async function handleMemberBoost(member) {
  const gs = await GuildSettings.findOne({ guildId: member.guild.id }).lean().catch(() => null);
  const cfg = gs?.boost;
  if (!cfg?.enabled || !cfg.channelId) return;

  const channel = member.guild.channels.cache.get(cfg.channelId);
  if (!channel?.isTextBased()) return;

  if (cfg.cashReward > 0) {
    await addWallet(member.guild.id, member.id, cfg.cashReward).catch(() => {});
  }

  const payload = buildBoostPayload({ member, guild: member.guild, cfg });
  await channel.send(payload).catch(() => {});
}

module.exports = {
  buildBoostPayload,
  handleMemberBoost,
};
