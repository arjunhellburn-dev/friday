const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const Ticket = require('../models/Ticket');
const GuildSettings = require('../models/GuildSettings');
const { buildV2Card } = require('../utils/v2ComponentBuilder');

const PRIORITY_META = {
  low:    { label: 'Low',    emoji: '🟢' },
  normal: { label: 'Normal', emoji: '🟡' },
  high:   { label: 'High',   emoji: '🟠' },
  urgent: { label: 'Urgent', emoji: '🔴' },
};

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function generateHtmlTranscript(channel, ticket) {
  const fetched = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  const messages = fetched ? [...fetched.values()].reverse() : [];
  const padded = String(ticket.ticketNumber).padStart(4, '0');

  const rows = messages.map(m => {
    const time = new Date(m.createdTimestamp).toLocaleString('en-US', { hour12: true });
    const author = escapeHtml(m.author?.tag || 'Unknown');
    const avatar = m.author?.displayAvatarURL?.({ size: 64 }) || 'https://cdn.discordapp.com/embed/avatars/0.png';
    const content = escapeHtml(m.content || (m.embeds?.length ? '[Embed / Component]' : '[Attachment]'));
    const attachments = m.attachments?.size
      ? `<div class="att">${[...m.attachments.values()].map(a => `<a href="${escapeHtml(a.url)}" target="_blank">${escapeHtml(a.name || 'file')}</a>`).join(' ')}</div>`
      : '';
    return `
      <div class="msg">
        <img class="av" src="${escapeHtml(avatar)}" alt="" />
        <div class="body">
          <div class="meta"><span class="author">${author}</span> <span class="time">${escapeHtml(time)}</span></div>
          <div class="text">${content}</div>
          ${attachments}
        </div>
      </div>`;
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Ticket #${padded} Transcript</title>
<style>
  body { background:#1e1f22; color:#dbdee1; font-family:system-ui,-apple-system,sans-serif; margin:0; padding:24px; }
  .header { background:#2b2d31; padding:16px 20px; border-radius:10px; margin-bottom:20px; border:1px solid #3f4147; }
  .header h1 { margin:0 0 6px; font-size:20px; color:#fff; }
  .header p { margin:2px 0; font-size:13px; color:#b5bac1; }
  .msg { display:flex; gap:12px; padding:10px 12px; border-radius:8px; }
  .msg:hover { background:#2b2d31; }
  .av { width:40px; height:40px; border-radius:50%; flex-shrink:0; }
  .meta { font-size:13px; margin-bottom:4px; }
  .author { font-weight:600; color:#fff; margin-right:8px; }
  .time { font-size:11px; color:#949ba4; }
  .text { font-size:14px; line-height:1.45; white-space:pre-wrap; word-break:break-word; }
  .att a { color:#00a8fc; font-size:12px; }
</style>
</head>
<body>
  <div class="header">
    <h1>Ticket #${padded} — ${escapeHtml(ticket.categoryName || 'General Support')}</h1>
    <p>Server: ${escapeHtml(channel.guild?.name || '')} • Topic: ${escapeHtml(ticket.topic || 'None')}</p>
    <p>Owner ID: ${escapeHtml(ticket.userId)} • Priority: ${escapeHtml(ticket.priority || 'normal')}</p>
  </div>
  ${rows || '<p>No messages recorded.</p>'}
</body>
</html>`;

  return new AttachmentBuilder(Buffer.from(html, 'utf8'), {
    name: `ticket-${padded}-transcript.html`,
  });
}

function buildTicketControlCard(ticket, guild) {
  const padded = String(ticket.ticketNumber).padStart(4, '0');
  const pMeta = PRIORITY_META[ticket.priority] || PRIORITY_META.normal;

  const claimBtn = ticket.claimedBy
    ? new ButtonBuilder().setCustomId(`friday_ticket_unclaim_${ticket._id}`).setLabel('Unclaim').setEmoji('🔓').setStyle(ButtonStyle.Secondary)
    : new ButtonBuilder().setCustomId(`friday_ticket_claim_${ticket._id}`).setLabel('Claim').setEmoji('🙋').setStyle(ButtonStyle.Primary);

  const row = new ActionRowBuilder().addComponents(
    claimBtn,
    new ButtonBuilder().setCustomId(`friday_ticket_close_${ticket._id}`).setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`friday_ticket_transcript_${ticket._id}`).setLabel('Transcript').setEmoji('📄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`friday_ticket_users_${ticket._id}`).setLabel('Add/Remove User').setEmoji('👤').setStyle(ButtonStyle.Secondary)
  );

  return buildV2Card({
    title: `🎫 Ticket #${padded} — ${ticket.categoryName || 'General Support'}`,
    body:
      `Welcome <@${ticket.userId}>! Support staff will assist you shortly.\n\n` +
      `**Topic:** ${ticket.topic}\n` +
      `**Priority:** ${pMeta.emoji} ${pMeta.label}\n` +
      `**Status:** ${ticket.status === 'archived' ? '🔒 Archived' : '🟢 Open'}\n` +
      `**Claimed By:** ${ticket.claimedBy ? `<@${ticket.claimedBy}>` : '*Unclaimed*'}`,
    thumbnailUrl: guild?.iconURL({ size: 128 }) || null,
    footerText: 'F.R.I.D.A.Y  •  Ticket System',
    actionRows: [row],
  });
}

async function createTicket(guild, user, topic = 'General Support', categoryName = 'General Support') {
  const gs = await GuildSettings.forGuild(guild.id);
  if (!gs.tickets?.enabled) {
    return { error: 'Ticket system is not configured. Ask an admin to run `/ticket setup`.' };
  }

  const maxOpen = gs.tickets.maxOpenPerUser ?? 1;
  const openCount = await Ticket.countDocuments({ guildId: guild.id, userId: user.id, status: 'open' });
  if (openCount >= maxOpen) {
    const existing = await Ticket.findOne({ guildId: guild.id, userId: user.id, status: 'open' });
    return { error: `You already have the maximum (${maxOpen}) open ticket(s): <#${existing.channelId}>.` };
  }

  const catConfig = (gs.tickets.categories || []).find(
    c => c.name.toLowerCase() === String(categoryName).toLowerCase()
  );
  const supportRoleId = catConfig?.supportRoleId || gs.tickets.supportRoleId;
  const rawParentId = catConfig?.categoryId || gs.tickets.categoryId;
  const validParent = rawParentId && guild.channels.cache.get(rawParentId)?.type === ChannelType.GuildCategory
    ? rawParentId
    : null;

  const updatedGs = await GuildSettings.findOneAndUpdate(
    { guildId: guild.id },
    { $inc: { 'tickets.ticketCount': 1 } },
    { new: true }
  );
  const ticketNumber = updatedGs.tickets.ticketCount;
  const padded = String(ticketNumber).padStart(4, '0');

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ReadMessageHistory,
      ],
    },
  ];

  if (supportRoleId) {
    overwrites.push({
      id: supportRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }

  const channel = await guild.channels.create({
    name: `ticket-${padded}`,
    type: ChannelType.GuildText,
    parent: validParent,
    permissionOverwrites: overwrites,
    topic: `Ticket #${padded} | Category: ${categoryName} | Owner: ${user.tag} (${user.id})`,
  });

  const ticket = await Ticket.create({
    guildId: guild.id,
    ticketNumber,
    channelId: channel.id,
    userId: user.id,
    categoryName,
    topic,
  });

  const card = buildTicketControlCard(ticket, guild);
  card.allowedMentions = { users: [user.id], roles: supportRoleId ? [supportRoleId] : [] };
  await channel.send(card);
  if (supportRoleId) {
    await channel.send({ content: `<@&${supportRoleId}> <@${user.id}>` }).then(m => setTimeout(() => m.delete().catch(() => {}), 3000)).catch(() => {});
  }

  return { ticket, channel };
}

async function claimTicket(channel, staffUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: 'open' });
  if (!ticket) return { error: 'This channel is not an open ticket.' };
  if (ticket.claimedBy) return { error: `Already claimed by <@${ticket.claimedBy}>.` };

  ticket.claimedBy = staffUser.id;
  await ticket.save();
  return { ticket };
}

async function unclaimTicket(channel, staffUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: 'open' });
  if (!ticket) return { error: 'This channel is not an open ticket.' };
  if (!ticket.claimedBy) return { error: 'This ticket is not currently claimed.' };

  ticket.claimedBy = null;
  await ticket.save();
  return { ticket };
}

async function archiveTicket(channel, staffUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: 'open' });
  if (!ticket) return { error: 'This ticket is not currently open.' };

  ticket.status = 'archived';
  ticket.closedBy = staffUser.id;
  ticket.closedAt = new Date();
  await ticket.save();

  await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false, ViewChannel: false }).catch(() => {});

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`friday_ticket_reopen_${ticket._id}`).setLabel('Reopen').setEmoji('🔓').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`friday_ticket_transcript_${ticket._id}`).setLabel('Transcript').setEmoji('📄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`friday_ticket_delete_${ticket._id}`).setLabel('Delete').setEmoji('🗑️').setStyle(ButtonStyle.Danger)
  );

  await channel.send(buildV2Card({
    title: '🔒 Ticket Closed & Archived',
    body: `Closed by <@${staffUser.id}>.\nUse the controls below to **Reopen**, save an **HTML Transcript**, or **Delete** this channel.`,
    actionRows: [row],
  }));

  return { ticket };
}

async function reopenTicket(channel, staffUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: 'archived' });
  if (!ticket) return { error: 'This ticket is not archived.' };

  ticket.status = 'open';
  ticket.closedBy = null;
  ticket.closedAt = null;
  await ticket.save();

  await channel.permissionOverwrites.edit(ticket.userId, {
    ViewChannel: true,
    SendMessages: true,
    ReadMessageHistory: true,
    AttachFiles: true,
  }).catch(() => {});

  await channel.send(buildV2Card({
    title: '🔓 Ticket Reopened',
    body: `Reopened by <@${staffUser.id}>. <@${ticket.userId}> now has access again.`,
  }));

  return { ticket };
}

async function deleteTicket(channel, deletedByUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: { $in: ['open', 'archived'] } });
  if (!ticket) return { error: 'This channel is not an active ticket.' };

  ticket.status = 'closed';
  ticket.closedBy = deletedByUser.id;
  ticket.closedAt = new Date();
  await ticket.save();

  const gs = await GuildSettings.findOne({ guildId: channel.guild.id }).lean();
  const transcript = await generateHtmlTranscript(channel, ticket);
  const padded = String(ticket.ticketNumber).padStart(4, '0');

  if (gs?.tickets?.logChannelId) {
    const logCh = channel.guild.channels.cache.get(gs.tickets.logChannelId);
    if (logCh?.isTextBased()) {
      const logPayload = buildV2Card({
        title: `🎫 Ticket #${padded} Closed & Deleted`,
        body:
          `**Category:** ${ticket.categoryName || 'General Support'}\n` +
          `**Owner:** <@${ticket.userId}>\n` +
          `**Closed By:** <@${deletedByUser.id}>\n` +
          `**Claimed By:** ${ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Unclaimed'}`,
      });
      logPayload.files = [transcript];
      await logCh.send(logPayload).catch(() => {});
    }
  }

  // DM transcript + 1-5 star rating prompt to ticket owner
  if (gs?.tickets?.dmTranscript !== false) {
    const owner = await channel.client.users.fetch(ticket.userId).catch(() => null);
    if (owner) {
      const rateRow = new ActionRowBuilder().addComponents(
        [1, 2, 3, 4, 5].map(n =>
          new ButtonBuilder()
            .setCustomId(`friday_ticket_rate_${n}_${ticket._id}`)
            .setLabel(`${n} ⭐`)
            .setStyle(ButtonStyle.Secondary)
        )
      );
      const dmPayload = buildV2Card({
        title: `🎫 Ticket #${padded} Transcript — ${channel.guild.name}`,
        body: 'Your ticket has been closed. Attached is your HTML transcript.\nHow would you rate our support?',
        actionRows: [rateRow],
      });
      dmPayload.files = [transcript];
      await owner.send(dmPayload).catch(() => {});
    }
  }

  setTimeout(() => {
    channel.delete(`Ticket #${padded} deleted by ${deletedByUser.tag}`).catch(() => {});
  }, 4000);

  return { ticket };
}

async function setPriority(channel, priority) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: { $in: ['open', 'archived'] } });
  if (!ticket) return { error: 'This channel is not an active ticket.' };

  ticket.priority = priority;
  await ticket.save();

  const pMeta = PRIORITY_META[priority] || PRIORITY_META.normal;
  const padded = String(ticket.ticketNumber).padStart(4, '0');
  await channel.setName(`${pMeta.emoji}-ticket-${padded}`).catch(() => {});

  return { ticket, pMeta };
}

module.exports = {
  PRIORITY_META,
  generateHtmlTranscript,
  buildTicketControlCard,
  createTicket,
  claimTicket,
  unclaimTicket,
  archiveTicket,
  reopenTicket,
  deleteTicket,
  setPriority,
};
