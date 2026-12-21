const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const {
  RoleMenu,
  buildRoleMenuEmbed,
  refreshMenuMessage,
} = require('../../services/rolePanelService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');
const { getGuildLimits, buildUpgradePayload } = require('../../services/premiumService');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dropdownrole')
    .setDescription('📋 Create and manage dropdown (select menu) self-assignable roles.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new dropdown role menu.')
        .addStringOption(opt => opt.setName('title').setDescription('Embed title.').setRequired(true).setMaxLength(150))
        .addStringOption(opt => opt.setName('description').setDescription('Embed description.').setRequired(false).setMaxLength(1000))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to send in.').addChannelTypes(ChannelType.GuildText).setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add a role option to an existing dropdown menu.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the dropdown menu.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to include.').setRequired(true))
        .addStringOption(opt => opt.setName('label').setDescription('Option label.').setRequired(false).setMaxLength(100))
        .addStringOption(opt => opt.setName('description').setDescription('Option description.').setRequired(false).setMaxLength(100))
        .addStringOption(opt => opt.setName('emoji').setDescription('Optional emoji.').setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a role option from a dropdown menu.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the dropdown menu.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all dropdown role menus in this server.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'create') {
      if (config.premiumCmds?.unlimitedRolePanels) {
        const limits = await getGuildLimits(interaction.guildId);
        const existingCount = await RoleMenu.countDocuments({ guildId: interaction.guildId });
        if (existingCount >= limits.maxRolePanels) {
          return interaction.reply(buildUpgradePayload(`More than ${limits.maxRolePanels} Role Panels`));
        }
      }
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description') || 'Select roles from the dropdown menu below.';
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const msg = await channel.send(toV2MessagePayload({ embeds: [buildRoleMenuEmbed({ title, description, color: '#5865F2', items: [] })], components: [] }));

      await RoleMenu.create({
        guildId: interaction.guildId,
        channelId: channel.id,
        messageId: msg.id,
        type: 'dropdown',
        title,
        description,
        items: [],
      });

      return interaction.reply({
        embeds: [successEmbed('Dropdown Role Menu Created', `Created in ${channel} with Message ID \`${msg.id}\`.\nUse \`/dropdownrole add\` to add role options.`)],
        ephemeral: true,
      });
    }

    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const label = interaction.options.getString('label') || role.name;
      const description = interaction.options.getString('description') || null;
      const emoji = interaction.options.getString('emoji') || null;

      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: 'dropdown' });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Menu Not Found', `No dropdown menu found for message \`${messageId}\`.`)], ephemeral: true });
      }
      if (menu.items.length >= 25) {
        return interaction.reply({ embeds: [errorEmbed('Limit Reached', 'A dropdown menu can have at most 25 role options.')], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      menu.items.push({ roleId: role.id, label, description, emoji });
      await menu.save();
      await refreshMenuMessage(interaction.guild, menu);

      return interaction.reply({ embeds: [successEmbed('Option Added', `Added ${role} to dropdown \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: 'dropdown' });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Menu Not Found', `No dropdown menu found for message \`${messageId}\`.`)], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      await menu.save();
      await refreshMenuMessage(interaction.guild, menu);

      return interaction.reply({ embeds: [successEmbed('Option Removed', `Removed ${role} from dropdown \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const menus = await RoleMenu.find({ guildId: interaction.guildId, type: 'dropdown' }).lean();
      if (!menus.length) {
        return interaction.reply({ embeds: [infoEmbed('Dropdown Roles', 'No dropdown role menus configured.')], ephemeral: true });
      }
      const lines = menus.map(m => `• **${m.title}** (\`${m.messageId}\` in <#${m.channelId}>) — ${m.items.length} option(s)`);
      return interaction.reply({ embeds: [infoEmbed('Dropdown Role Menus', lines.join('\n'))], ephemeral: true });
    }
  },
};
