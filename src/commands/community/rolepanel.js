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
    .setName('rolepanel')
    .setDescription('🎛️ Create and manage customised self-assignable role panels.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new role panel embed.')
        .addStringOption(opt => opt.setName('title').setDescription('Panel title.').setRequired(true).setMaxLength(150))
        .addStringOption(opt => opt.setName('description').setDescription('Panel description.').setRequired(false).setMaxLength(1000))
        .addStringOption(opt => opt.setName('color').setDescription('Hex color (e.g. #5865F2).').setRequired(false))
        .addChannelOption(opt => opt.setName('channel').setDescription('Target channel.').addChannelTypes(ChannelType.GuildText).setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add a role to an existing role panel.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Panel message ID.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to add.').setRequired(true))
        .addStringOption(opt => opt.setName('label').setDescription('Button label.').setRequired(false).setMaxLength(80))
        .addStringOption(opt => opt.setName('emoji').setDescription('Optional emoji.').setRequired(false))
        .addStringOption(opt => opt.setName('description').setDescription('Optional description shown in embed.').setRequired(false).setMaxLength(100))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a role from a role panel.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Panel message ID.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all role panels in this server.')),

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
      const description = interaction.options.getString('description') || 'Click the buttons below to claim or remove your roles.';
      const color = interaction.options.getString('color') || '#5865F2';
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const msg = await channel.send(toV2MessagePayload({ embeds: [buildRoleMenuEmbed({ title, description, color, items: [] })], components: [] }));

      await RoleMenu.create({
        guildId: interaction.guildId,
        channelId: channel.id,
        messageId: msg.id,
        type: 'panel',
        title,
        description,
        color,
        items: [],
      });

      return interaction.reply({
        embeds: [successEmbed('Role Panel Created', `Panel posted in ${channel} (\`${msg.id}\`).\nUse \`/rolepanel add\` to attach roles.`)],
        ephemeral: true,
      });
    }

    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const label = interaction.options.getString('label') || role.name;
      const emoji = interaction.options.getString('emoji') || null;
      const description = interaction.options.getString('description') || null;

      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: 'panel' });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Panel Not Found', `No role panel found for message \`${messageId}\`.`)], ephemeral: true });
      }
      if (menu.items.length >= 25) {
        return interaction.reply({ embeds: [errorEmbed('Limit Reached', 'A role panel can have at most 25 roles.')], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      menu.items.push({ roleId: role.id, label, emoji, description, style: 'Primary' });
      await menu.save();
      await refreshMenuMessage(interaction.guild, menu);

      return interaction.reply({ embeds: [successEmbed('Role Added to Panel', `Added ${role} to panel \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: 'panel' });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Panel Not Found', `No role panel found for message \`${messageId}\`.`)], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      await menu.save();
      await refreshMenuMessage(interaction.guild, menu);

      return interaction.reply({ embeds: [successEmbed('Role Removed', `Removed ${role} from panel \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const menus = await RoleMenu.find({ guildId: interaction.guildId, type: 'panel' }).lean();
      if (!menus.length) {
        return interaction.reply({ embeds: [infoEmbed('Role Panels', 'No role panels configured.')], ephemeral: true });
      }
      const lines = menus.map(m => `• **${m.title}** (\`${m.messageId}\` in <#${m.channelId}>) — ${m.items.length} role(s)`);
      return interaction.reply({ embeds: [infoEmbed('Role Panels', lines.join('\n'))], ephemeral: true });
    }
  },
};
