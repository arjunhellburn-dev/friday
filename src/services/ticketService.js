const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const Ticket = require('../models/Ticket');
const GuildSettings = require('../models/GuildSettings');
const { COLORS } = require('../utils/embedBuilder');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');

async function createTicket(guild, user, topic = 'General Support') {
  const gs = await GuildSettings.forGuild(guild.id);
  if (!gs.tickets?.enabled) {
    return { error: 'Ticket system is not configured. Ask an admin to run `/ticket setup`.' };
  }

  const existing = await Ticket.findOne({ guildId: guild.id, userId: user.id, status: 'open' });
  if (existing) {
    return { error: `You already have an open ticket: <#${existing.channelId}>.` };
  }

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

  if (gs.tickets.supportRoleId) {
    overwrites.push({
      id: gs.tickets.supportRoleId,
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
    parent: gs.tickets.categoryId || null,
    permissionOverwrites: overwrites,
    topic: `Ticket #${padded} | Owner: ${user.tag} (${user.id})`,
  });

  const ticket = await Ticket.create({
    guildId: guild.id,
    ticketNumber,
    channelId: channel.id,
    userId: user.id,
    topic,
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`🎫  Ticket #${padded}`)
    .setDescription(`Welcome <@${user.id}>! Support staff will be with you shortly.\n\n**Topic:** ${topic}`)
    .setFooter({ text: 'F.R.I.D.A.Y  •  Ticket System' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`friday_ticket_claim_${ticket._id}`)
      .setLabel('Claim')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`friday_ticket_close_${ticket._id}`)
      .setLabel('Close Ticket')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );

  const mention = gs.tickets.supportRoleId ? `<@&${gs.tickets.supportRoleId}> ` : '';
  await channel.send(toV2MessagePayload({ content: `${mention}<@${user.id}>`, embeds: [embed], components: [row] }));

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

async function closeTicket(channel, closedByUser) {
  const ticket = await Ticket.findOne({ channelId: channel.id, status: 'open' });
  if (!ticket) return { error: 'This channel is not an open ticket.' };

  ticket.status = 'closed';
  ticket.closedBy = closedByUser.id;
  ticket.closedAt = new Date();
  await ticket.save();

  const gs = await GuildSettings.findOne({ guildId: channel.guild.id }).lean();
  if (gs?.tickets?.logChannelId) {
    const logCh = channel.guild.channels.cache.get(gs.tickets.logChannelId);
    if (logCh?.isTextBased()) {
      const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
      const lines = messages
        ? [...messages.values()]
            .reverse()
            .map(m => `[${new Date(m.createdTimestamp).toISOString()}] ${m.author?.tag ?? 'Unknown'}: ${m.content || '(embed/attachment)'}`)
        : ['(No messages fetched)'];

      const transcript = new AttachmentBuilder(Buffer.from(lines.join('\n'), 'utf8'), {
        name: `ticket-${String(ticket.ticketNumber).padStart(4, '0')}.txt`,
      });

      const logEmbed = new EmbedBuilder()
        .setColor(COLORS.DARK)
        .setTitle(`🎫  Ticket #${String(ticket.ticketNumber).padStart(4, '0')} Closed`)
        .addFields(
          { name: 'Owner', value: `<@${ticket.userId}>`, inline: true },
          { name: 'Closed By', value: `<@${closedByUser.id}>`, inline: true },
          { name: 'Claimed By', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Unclaimed', inline: true }
        )
        .setTimestamp();

      await logCh.send({ embeds: [logEmbed], files: [transcript] }).catch(() => {});
    }
  }

  setTimeout(() => {
    channel.delete(`Ticket #${ticket.ticketNumber} closed by ${closedByUser.tag}`).catch(() => {});
  }, 4000);

  return { ticket };
}

module.exports = {
  createTicket,
  claimTicket,
  closeTicket,
};
