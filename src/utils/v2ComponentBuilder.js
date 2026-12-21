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
 * Omits accent color by default for a sleek, transparent-looking container.
 */
function buildV2Card({
  accentColor = null,
  title = null,
  body = '',
  thumbnailUrl = null,
  bannerUrl = null,
  footerText = null,
  actionRows = [],
  ephemeral = false,
}) {
  const container = new ContainerBuilder();
  if (accentColor !== null && accentColor !== undefined) {
    container.setAccentColor(parseAccentColor(accentColor));
  }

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
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    for (const row of actionRows) {
      container.addActionRowComponents(row);
    }
  }

  let flags = MessageFlags.IsComponentsV2;
  if (ephemeral) flags |= MessageFlags.Ephemeral;

  return {
    components: [container],
    flags,
  };
}

/**
 * Converts a classic EmbedBuilder (or raw embed JSON) into a transparent Components V2 ContainerBuilder.
 */
function embedToV2Container(embedObj, extraContent = null, actionRows = []) {
  const data = typeof embedObj?.toJSON === 'function' ? embedObj.toJSON() : (embedObj || {});
  const container = new ContainerBuilder();

  const lines = [];
  if (extraContent) lines.push(extraContent);
  if (data.author?.name) lines.push(`**${data.author.name}**`);
  if (data.title) lines.push(`### ${data.title}`);
  if (data.description) lines.push(data.description);

  if (Array.isArray(data.fields) && data.fields.length > 0) {
    for (const f of data.fields) {
      if (f.name === '\u200B' && f.value === '\u200B') continue;
      lines.push(`**${f.name}**\n${f.value}`);
    }
  }

  const mainText = lines.join('\n\n').slice(0, 3900) || '\u200B';
  const thumbUrl = data.thumbnail?.url || data.author?.icon_url || null;

  if (thumbUrl) {
    const section = new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(mainText))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbUrl));
    container.addSectionComponents(section);
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(mainText));
  }

  if (data.image?.url) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(data.image.url)
      )
    );
  }

  if (data.footer?.text) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(false)
    );
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`-# ${data.footer.text}`)
    );
  }

  if (actionRows && actionRows.length > 0) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
    );
    for (const row of actionRows) {
      container.addActionRowComponents(row);
    }
  }

  return container;
}

/**
 * Converts any standard `{ embeds, content, components, ephemeral, ... }` payload
 * into a Discord Components V2 payload while preserving attachments & allowedMentions.
 */
function toV2MessagePayload(payload) {
  if (!payload || typeof payload === 'string') {
    return typeof payload === 'string'
      ? buildV2Card({ body: payload })
      : payload;
  }

  // Already Components V2
  if (payload.flags && (payload.flags & MessageFlags.IsComponentsV2) === MessageFlags.IsComponentsV2) {
    return payload;
  }

  const embeds = Array.isArray(payload.embeds) ? payload.embeds : [];
  if (embeds.length === 0) {
    return payload;
  }

  const actionRows = Array.isArray(payload.components) ? payload.components : [];
  const containers = embeds.map((emb, idx) =>
    embedToV2Container(
      emb,
      idx === 0 ? (payload.content || null) : null,
      idx === embeds.length - 1 ? actionRows : []
    )
  );

  let flags = MessageFlags.IsComponentsV2;
  if (payload.ephemeral) flags |= MessageFlags.Ephemeral;
  if (typeof payload.flags === 'number') {
    flags |= (payload.flags & MessageFlags.Ephemeral);
  }

  const out = {
    components: containers,
    flags,
  };

  if (payload.files) out.files = payload.files;
  if (payload.allowedMentions) out.allowedMentions = payload.allowedMentions;
  if (payload.fetchReply !== undefined) out.fetchReply = payload.fetchReply;

  return out;
}

module.exports = {
  parseAccentColor,
  buildV2Card,
  embedToV2Container,
  toV2MessagePayload,
};
