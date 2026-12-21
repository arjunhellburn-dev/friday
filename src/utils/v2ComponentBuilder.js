const {
  ContainerBuilder,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
} = require('discord.js');

function parseAccentColor(hex) {
  if (typeof hex === 'number') return hex;
  if (typeof hex === 'string') {
    const cleaned = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return Number.parseInt(cleaned, 16);
    }
  }
  return 0x5865F2;
}

/**
 * Builds a Discord Components V2 card payload (`flags: MessageFlags.IsComponentsV2`).
 * Note: Components V2 messages cannot include `content` or `embeds`.
 */
function buildV2Card({
  accentColor = '#5865F2',
  title = null,
  body = '',
  thumbnailUrl = null,
  bannerUrl = null,
  footerText = null,
  actionRows = [],
}) {
  const container = new ContainerBuilder().setAccentColor(parseAccentColor(accentColor));

  const headerMarkdown = title ? `## ${title}\n${body}` : body;

  if (thumbnailUrl) {
    const section = new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(headerMarkdown || '\u200B'))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnailUrl));
    container.addSectionComponents(section);
  } else if (headerMarkdown) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(headerMarkdown));
  }

  if (bannerUrl) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(bannerUrl)
      )
    );
  }

  if (footerText) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(false)
    );
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${footerText}`)
    );
  }

  if (actionRows.length > 0) {
    for (const row of actionRows) {
      container.addActionRowComponents(row);
    }
  }

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
  };
}

module.exports = {
  parseAccentColor,
  buildV2Card,
};
