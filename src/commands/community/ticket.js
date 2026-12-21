const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const Ticket = require('../../models/Ticket');
const ticketService = require('../../services/ticketService');
const { COLORS, successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('🎫 Manage the server ticket system.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure ticket category, support role, and log channel (Admin only).')
        .addChannelOption(opt =>
          opt.setName('category').setDescription('Category for ticket channels.').addChannelTypes(ChannelType.GuildCategory).setRequired(true)
        )
        .addRoleOption(opt =>
          opt.setName('support_role').setDescription('Support staff role.').setRequired(true)
        )
        .addChannelOption(opt =>
          opt.setName('log_channel').setDescription('Channel for ticket transcripts/logs.').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('panel')
        .setDescription('Send a ticket creation panel in a channel (Admin only).')
        .addChannelOption(opt =>
          opt.setName('channel').setDescription('Channel to post the panel in.').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addStringOption(opt => opt.setName('title').setDescription('Panel title.').setRequired(false).setMaxLength(150))
        .addStringOption(opt => opt.setName('description').setDescription('Panel description.').setRequired(false).setMaxLength(1000))
    )
    .addSubcommand(sub =>
      sub
        .setName('open')
        .setDescription('Open a new support ticket.')
        .addStringOption(opt => opt.setName('topic').setDescription('Topic of your ticket.').setRequired(false).setMaxLength(200))
    )
    .addSubcommand(sub => sub.setName('close').setDescription('Close the current ticket channel.'))
    .addSubcommand(sub => sub.setName('claim').setDescription('Claim the current ticket.'))
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add a user to the current ticket.')
        .addUserOption(opt => opt.setName('user').setDescription('User to add.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a user from the current ticket.')
        .addUserOption(opt => opt.setName('user').setDescription('User to remove.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('rename')
        .setDescription('Rename the current ticket channel.')
        .addStringOption(opt => opt.setName('name').setDescription('New channel name.').setRequired(true).setMaxLength(95))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup' || sub === 'panel') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Administrator permission is required.')], ephemeral: true });
      }
    }

    if (sub === 'setup') {
      const category = interaction.options.getChannel('category');
      const supportRole = interaction.options.getRole('support_role');
      const logChannel = interaction.options.getChannel('log_channel');

      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        {
          $set: {
            'tickets.enabled': true,
            'tickets.categoryId': category.id,
            'tickets.supportRoleId': supportRole.id,
            'tickets.logChannelId': logChannel?.id ?? null,
          },
        },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [
          successEmbed(
            'Ticket System Configured',
            `**Category:** ${category}\n**Support Role:** ${supportRole}\n**Logs:** ${logChannel ?? 'Not set'}`
          ),
        ],
        ephemeral: true,
      });
    }

    if (sub === 'panel') {
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const title = interaction.options.getString('title') || '🎫  Support Tickets';
      const description = interaction.options.getString('description') || 'Need help? Click the button below to open a private ticket with our staff team.';

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(title)
        .setDescription(description)
        .setFooter({ text: 'F.R.I.D.A.Y  •  Ticket System' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('friday_ticket_create')
          .setLabel('Open Ticket')
          .setEmoji('🎫')
          .setStyle(ButtonStyle.Primary)
      );

      await channel.send(toV2MessagePayload({ embeds: [embed], components: [row] }));
      return interaction.reply({ embeds: [successEmbed('Panel Sent', `Ticket panel posted in ${channel}.`)], ephemeral: true });
    }

    if (sub === 'open') {
      await interaction.deferReply({ ephemeral: true });
      const topic = interaction.options.getString('topic') || 'General Support';
      const res = await ticketService.createTicket(interaction.guild, interaction.user, topic);
      if (res.error) return interaction.editReply({ embeds: [errorEmbed('Ticket Error', res.error)] });
      return interaction.editReply({ embeds: [successEmbed('Ticket Created', `Opened <#${res.channel.id}>.`)] });
    }

    if (sub === 'close') {
      await interaction.reply({ embeds: [infoEmbed('Closing Ticket', 'Generating transcript and closing ticket…')] });
      const res = await ticketService.closeTicket(interaction.channel, interaction.user);
      if (res.error) return interaction.followUp({ embeds: [errorEmbed('Error', res.error)], ephemeral: true });
      return;
    }

    if (sub === 'claim') {
      const res = await ticketService.claimTicket(interaction.channel, interaction.user);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Cannot Claim', res.error)], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed('Ticket Claimed', `Claimed by <@${interaction.user.id}>.`)] });
    }

    const ticket = await Ticket.findOne({ channelId: interaction.channelId, status: 'open' });
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used inside an open ticket channel.')], ephemeral: true });
    }

    if (sub === 'add') {
      const user = interaction.options.getUser('user');
      await interaction.channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
      return interaction.reply({ embeds: [successEmbed('User Added', `Added ${user} to the ticket.`)] });
    }

    if (sub === 'remove') {
      const user = interaction.options.getUser('user');
      await interaction.channel.permissionOverwrites.delete(user.id);
      return interaction.reply({ embeds: [successEmbed('User Removed', `Removed ${user} from the ticket.`)] });
    }

    if (sub === 'rename') {
      const name = interaction.options.getString('name');
      await interaction.channel.setName(name);
      return interaction.reply({ embeds: [successEmbed('Ticket Renamed', `Channel renamed to **${name}**.`)] });
    }
  },
};
