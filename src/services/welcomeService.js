const {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');
const { parseAccentColor } = require('../utils/v2ComponentBuilder');
const { generateAnimatedWelcomeBannerWithColor } = require('../utils/welcomeBannerGenerator');

function formatWelcomeText(template, { member, guild, inviterId = null }) {
  if (!template) return '';
  return template
    .replaceAll('{user}', `<@${member.id}>`)
    .replaceAll('{user.tag}', member.user.tag)
    .replaceAll('{user.name}', member.displayName || member.user.username)
    .replaceAll('{server}', guild.name)
    .replaceAll('{memberCount}', String(guild.memberCount))
    .replaceAll('{inviter}', inviterId ? `<@${inviterId}>` : 'Unknown');
}

async function buildWelcomePayload(member, inviterId = null, guildArg = null) {
  const guild = guildArg || member.guild;
  const gs = await GuildSettings.forGuild(guild.id);
  const cfg = gs.welcome || {};

  const title = formatWelcomeText(cfg.title || 'Welcome to {server}!', { member, guild, inviterId });
  const description = formatWelcomeText(
    cfg.description || 'Glad to have you here, **{user.name}**.',
    { member, guild, inviterId }
  );

  const greetingParts = [`Hi <@${member.id}>`];
  if (cfg.pingRoleId) greetingParts.push(`<@&${cfg.pingRoleId}>`);
  const greetingText = `${greetingParts.join(' ')}!`;

  const container = new ContainerBuilder();
  let accentColor = cfg.color && cfg.color !== '#2f1c1d' ? parseAccentColor(cfg.color) : null;

  const files = [];
  let mediaUrl = cfg.bannerUrl || null;
  if (!mediaUrl) {
    try {
      const { buffer: bannerBuffer, accentColor: avatarAccent } = await generateAnimatedWelcomeBannerWithColor(member);
      const attachment = new AttachmentBuilder(bannerBuffer, { name: 'welcome-banner.gif' });
      files.push(attachment);
      mediaUrl = 'attachment://welcome-banner.gif';
      if (accentColor === null) accentColor = avatarAccent;
    } catch {
      mediaUrl = null;
    }
  }

  container.setAccentColor(accentColor ?? parseAccentColor('#2f1c1d'));

  if (mediaUrl) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(mediaUrl)
      )
    );
  }

  const joinedTimestamp = Math.floor(Date.now() / 1000);
  const cardBody = [
    `### ${title}`,
    description,
    `-# Member #${guild.memberCount} · <t:${joinedTimestamp}:F>`,
  ].filter(Boolean).join('\n');

  const thumbnailUrl = cfg.showThumbnail !== false
    ? member.user.displayAvatarURL({ extension: 'png', size: 256 })
    : null;

  if (thumbnailUrl) {
    const section = new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(cardBody))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnailUrl));
    container.addSectionComponents(section);
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(cardBody));
  }

  const payload = {
    components: [
      new TextDisplayBuilder().setContent(greetingText),
      container,
    ],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: {
      users: [member.id],
      roles: cfg.pingRoleId ? [cfg.pingRoleId] : [],
    },
  };

  if (files.length > 0) {
    payload.files = files;
  }

  return payload;
}

async function sendWelcomeMessage(member, inviterId = null) {
  const gs = await GuildSettings.findOne({ guildId: member.guild.id }).lean().catch(() => null);
  const cfg = gs?.welcome;
  if (!cfg?.enabled || !cfg.channelId) return;

  const channel = member.guild.channels.cache.get(cfg.channelId);
  if (channel?.isTextBased()) {
    const payload = await buildWelcomePayload(member, inviterId);
    await channel.send(payload).catch(() => {});
  }

  if (cfg.dmEnabled && cfg.dmMessage) {
    const dmText = formatWelcomeText(cfg.dmMessage, { member, guild: member.guild, inviterId });
    await member.send(dmText).catch(() => {});
  }
}

module.exports = {
  formatWelcomeText,
  buildWelcomePayload,
  sendWelcomeMessage,
};
