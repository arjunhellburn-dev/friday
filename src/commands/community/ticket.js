const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const Ticket = require('../../models/Ticket');
const ticketService = require('../../services/ticketService');
const { getGuildLimits, requirePremium, buildUpgradePayload } = require('../../services/premiumService');
const config = require('../../config');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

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
        .addBooleanOption(opt =>
          opt.setName('require_modal').setDescription('Ask users for a topic via modal before opening? (Default: true)').setRequired(false)
        )
        .addBooleanOption(opt =>
          opt.setName('dm_transcript').setDescription('DM HTML transcript & rating prompt on close? (Default: true)').setRequired(false)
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
        .setName('category-add')
        .setDescription('Add a custom ticket category to the panel dropdown (Admin only).')
        .addStringOption(opt => opt.setName('name').setDescription('Category name (e.g. Report, Partnership).').setRequired(true).setMaxLength(50))
        .addStringOption(opt => opt.setName('emoji').setDescription('Emoji for this category (default 🎫).').setRequired(false))
        .addStringOption(opt => opt.setName('description').setDescription('Short description.').setRequired(false).setMaxLength(100))
        .addRoleOption(opt => opt.setName('support_role').setDescription('Optional category-specific support role.').setRequired(false))
        .addChannelOption(opt => opt.setName('discord_category').setDescription('Optional category folder.').addChannelTypes(ChannelType.GuildCategory).setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('category-remove')
        .setDescription('Remove a custom ticket category (Admin only).')
        .addStringOption(opt => opt.setName('name').setDescription('Category name to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('category-list').setDescription('List all configured ticket categories.'))
    .addSubcommand(sub =>
      sub
        .setName('open')
        .setDescription('Open a new support ticket.')
        .addStringOption(opt => opt.setName('topic').setDescription('Topic of your ticket.').setRequired(false).setMaxLength(200))
    )
    .addSubcommand(sub => sub.setName('close').setDescription('Close & archive the current ticket channel.'))
    .addSubcommand(sub => sub.setName('claim').setDescription('Claim the current ticket.'))
    .addSubcommand(sub =>
      sub
        .setName('priority')
        .setDescription('Set the priority level of the current ticket.')
        .addStringOption(opt =>
          opt
            .setName('level')
            .setDescription('Priority level.')
            .setRequired(true)
            .addChoices(
              { name: '🟢 Low', value: 'low' },
              { name: '🟡 Normal', value: 'normal' },
              { name: '🟠 High', value: 'high' },
              { name: '🔴 Urgent', value: 'urgent' }
            )
        )
    )
    .addSubcommand(sub => sub.setName('transcript').setDescription('Generate an HTML transcript of the current ticket.'))
    .addSubcommand(sub => sub.setName('stats').setDescription('View server ticket statistics & staff ratings.'))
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
    const adminSubs = new Set(['setup', 'panel', 'category-add', 'category-remove']);

    if (adminSubs.has(sub) && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'Administrator permission is required.')], ephemeral: true });
    }

    if (sub === 'setup') {
      const category = interaction.options.getChannel('category');
      const supportRole = interaction.options.getRole('support_role');
      const logChannel = interaction.options.getChannel('log_channel');
      const requireModal = interaction.options.getBoolean('require_modal') ?? true;
      const dmTranscript = interaction.options.getBoolean('dm_transcript') ?? true;

      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        {
          $set: {
            'tickets.enabled': true,
            'tickets.categoryId': category.id,
            'tickets.supportRoleId': supportRole.id,
            'tickets.logChannelId': logChannel?.id ?? null,
            'tickets.requireModal': requireModal,
            'tickets.dmTranscript': dmTranscript,
          },
        },
        { upsert: true }
      );

      return interaction.reply({
        embeds: [
          successEmbed(
            'Ticket System Configured',
            `**Category:** ${category}\n**Support Role:** ${supportRole}\n**Logs:** ${logChannel ?? 'Not set'}\n**Intake Modal:** ${requireModal ? 'Enabled' : 'Disabled'}\n**DM Transcript:** ${dmTranscript ? 'Enabled' : 'Disabled'}`
          ),
        ],
        ephemeral: true,
      });
    }

    if (sub === 'category-add') {
      const name = interaction.options.getString('name').trim();
      const emoji = interaction.options.getString('emoji') || '🎫';
      const description = interaction.options.getString('description') || `Open a ${name} ticket`;
      const supportRole = interaction.options.getRole('support_role');
      const discordCategory = interaction.options.getChannel('discord_category');

      const gs = await GuildSettings.forGuild(interaction.guildId);
      const limits = config.premiumCmds?.advancedTickets ? await getGuildLimits(interaction.guildId) : { maxTicketCategories: 10 };
      const cats = (gs.tickets?.categories || []).filter(c => c.name.toLowerCase() !== name.toLowerCase());
      if (cats.length >= limits.maxTicketCategories) {
        if (!limits.isPremium && config.premiumCmds?.advancedTickets) {
          return interaction.reply(buildUpgradePayload(`More than ${limits.maxTicketCategories} Ticket Category`));
        }
        return interaction.reply({ embeds: [errorEmbed('Limit Reached', `You can configure up to ${limits.maxTicketCategories} ticket categories.`)], ephemeral: true });
      }
      cats.push({
        name,
        emoji,
        description,
        supportRoleId: supportRole?.id ?? null,
        categoryId: discordCategory?.id ?? null,
      });

      await GuildSettings.updateOne({ guildId: interaction.guildId }, { $set: { 'tickets.categories': cats } });
      return interaction.reply({
        embeds: [successEmbed('Category Added', `${emoji} **${name}** added to ticket categories. Run \`/ticket panel\` to post the updated dropdown!`)],
        ephemeral: true,
      });
    }

    if (sub === 'category-remove') {
      const name = interaction.options.getString('name').trim();
      await GuildSettings.updateOne(
        { guildId: interaction.guildId },
        { $pull: { 'tickets.categories': { name } } }
      );
      return interaction.reply({ embeds: [successEmbed('Category Removed', `Removed category **${name}**.`)], ephemeral: true });
    }

    if (sub === 'category-list') {
      const gs = await GuildSettings.forGuild(interaction.guildId);
      const cats = gs.tickets?.categories || [];
      if (!cats.length) {
        return interaction.reply({ embeds: [infoEmbed('Ticket Categories', 'No custom categories configured. Use `/ticket category-add` to add some.')], ephemeral: true });
      }
      const lines = cats.map(c => `• ${c.emoji} **${c.name}** — ${c.description}`);
      return interaction.reply({ embeds: [infoEmbed('Ticket Categories', lines.join('\n'))], ephemeral: true });
    }

    if (sub === 'panel') {
      const gs = await GuildSettings.forGuild(interaction.guildId);
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const title = interaction.options.getString('title') || '🎫 Support Tickets';
      const description = interaction.options.getString('description') ||
        'Need help? Select a category or click **Open Ticket** below to start a private conversation with our staff.';

      const cats = gs.tickets?.categories || [];
      const actionRows = [];

      if (cats.length > 0) {
        const menu = new StringSelectMenuBuilder()
          .setCustomId('friday_ticketcat')
          .setPlaceholder('Select a ticket category…')
          .addOptions(
            cats.map(c =>
              new StringSelectMenuOptionBuilder()
                .setLabel(c.name.slice(0, 100))
                .setValue(c.name.slice(0, 100))
                .setDescription((c.description || 'Open ticket').slice(0, 100))
                .setEmoji(c.emoji || '🎫')
            )
          );
        actionRows.push(new ActionRowBuilder().addComponents(menu));
      } else {
        actionRows.push(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId('friday_ticket_create')
              .setLabel('Open Ticket')
              .setEmoji('🎫')
              .setStyle(ButtonStyle.Primary)
          )
        );
      }

      const payload = buildV2Card({
        title,
        body: description,
        thumbnailUrl: interaction.guild.iconURL({ size: 128 }) || null,
        footerText: 'F.R.I.D.A.Y  •  Ticket System',
        actionRows,
      });

      await channel.send(payload);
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
      await interaction.deferReply({ ephemeral: true });
      const res = await ticketService.archiveTicket(interaction.channel, interaction.user);
      if (res.error) return interaction.editReply({ embeds: [errorEmbed('Error', res.error)] });
      return interaction.editReply({ embeds: [successEmbed('Ticket Archived', 'Ticket locked and archived.')] });
    }

    if (sub === 'claim') {
      const res = await ticketService.claimTicket(interaction.channel, interaction.user);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Cannot Claim', res.error)], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed('Ticket Claimed', `Claimed by <@${interaction.user.id}>.`)] });
    }

    if (sub === 'priority') {
      if (!(await requirePremium(interaction, 'advancedTickets', 'Ticket Priority Levels'))) return;
      const level = interaction.options.getString('level');
      const res = await ticketService.setPriority(interaction.channel, level);
      if (res.error) return interaction.reply({ embeds: [errorEmbed('Error', res.error)], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed('Priority Updated', `Ticket priority set to **${res.pMeta.emoji} ${res.pMeta.label}**.`)] });
    }

    if (sub === 'transcript') {
      await interaction.deferReply();
      const ticket = await Ticket.findOne({ channelId: interaction.channelId });
      if (!ticket) return interaction.editReply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used inside a ticket channel.')] });
      const file = await ticketService.generateHtmlTranscript(interaction.channel, ticket);
      return interaction.editReply({
        embeds: [successEmbed('📄 HTML Transcript Generated', 'Download the attached `.html` file to view the full conversation.')],
        files: [file],
      });
    }

    if (sub === 'stats') {
      const [openCount, archivedCount, closedCount, rated] = await Promise.all([
        Ticket.countDocuments({ guildId: interaction.guildId, status: 'open' }),
        Ticket.countDocuments({ guildId: interaction.guildId, status: 'archived' }),
        Ticket.countDocuments({ guildId: interaction.guildId, status: 'closed' }),
        Ticket.find({ guildId: interaction.guildId, rating: { $ne: null } }).select('rating').lean(),
      ]);
      const avgRating = rated.length
        ? (rated.reduce((s, r) => s + r.rating, 0) / rated.length).toFixed(2)
        : 'N/A';

      return interaction.reply({
        embeds: [
          infoEmbed(
            '📊 Ticket Statistics',
            `**🟢 Open:** ${openCount}\n**🔒 Archived:** ${archivedCount}\n**✅ Closed:** ${closedCount}\n**⭐ Average Rating:** ${avgRating}${rated.length ? ` (${rated.length} reviews)` : ''}`
          ),
        ],
      });
    }

    const ticket = await Ticket.findOne({ channelId: interaction.channelId, status: { $in: ['open', 'archived'] } });
    if (!ticket) {
      return interaction.reply({ embeds: [errorEmbed('Not a Ticket', 'This command can only be used inside an active ticket channel.')], ephemeral: true });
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
