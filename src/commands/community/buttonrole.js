const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const {
  RoleMenu,
  buildRoleMenuEmbed,
  buildButtonRows,
  refreshMenuMessage,
} = require('../../services/rolePanelService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');
const { toV2MessagePayload } = require('../../utils/v2ComponentBuilder');
const { getGuildLimits, buildUpgradePayload } = require('../../services/premiumService');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('buttonrole')
    .setDescription('🔘 Create and manage button-based self-assignable roles.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a new button role panel.')
        .addStringOption(opt => opt.setName('title').setDescription('Embed title.').setRequired(true).setMaxLength(150))
        .addStringOption(opt => opt.setName('description').setDescription('Embed description.').setRequired(false).setMaxLength(1000))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to send in.').addChannelTypes(ChannelType.GuildText).setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add a role button to an existing button role message.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the panel.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to toggle.').setRequired(true))
        .addStringOption(opt => opt.setName('label').setDescription('Button label.').setRequired(false).setMaxLength(80))
        .addStringOption(opt => opt.setName('emoji').setDescription('Optional button emoji.').setRequired(false))
        .addStringOption(opt =>
          opt
            .setName('style')
            .setDescription('Button colour.')
            .addChoices(
              { name: 'Blurple (Primary)', value: 'Primary' },
              { name: 'Grey (Secondary)', value: 'Secondary' },
              { name: 'Green (Success)', value: 'Success' },
              { name: 'Red (Danger)', value: 'Danger' }
            )
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a role button from a panel.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Message ID of the panel.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all button role panels in this server.')),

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
      const description = interaction.options.getString('description') || 'Click a button below to toggle a role.';
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const tempMenu = { title, description, color: '#5865F2', items: [] };
      const msg = await channel.send(toV2MessagePayload({ embeds: [buildRoleMenuEmbed(tempMenu)], components: [] }));

      await RoleMenu.create({
        guildId: interaction.guildId,
        channelId: channel.id,
        messageId: msg.id,
        type: 'button',
        title,
        description,
        items: [],
      });

      return interaction.reply({
        embeds: [successEmbed('Button Role Panel Created', `Created in ${channel} with Message ID \`${msg.id}\`.\nUse \`/buttonrole add\` to attach roles.`)],
        ephemeral: true,
      });
    }

    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const label = interaction.options.getString('label') || role.name;
      const emoji = interaction.options.getString('emoji') || null;
      const style = interaction.options.getString('style') || 'Secondary';

      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: { $in: ['button', 'panel'] } });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Panel Not Found', `No button role panel found for message \`${messageId}\`.`)], ephemeral: true });
      }
      if (menu.items.length >= 25) {
        return interaction.reply({ embeds: [errorEmbed('Limit Reached', 'A single message can have at most 25 role buttons.')], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      menu.items.push({ roleId: role.id, label, emoji, style });
      await menu.save();

      await refreshMenuMessage(interaction.guild, menu);
      return interaction.reply({ embeds: [successEmbed('Button Added', `Added ${role} to panel \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id').trim();
      const role = interaction.options.getRole('role');
      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: { $in: ['button', 'panel'] } });
      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Panel Not Found', `No button role panel found for message \`${messageId}\`.`)], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.roleId !== role.id);
      await menu.save();
      await refreshMenuMessage(interaction.guild, menu);

      return interaction.reply({ embeds: [successEmbed('Button Removed', `Removed ${role} from panel \`${messageId}\`.`)], ephemeral: true });
    }

    if (sub === 'list') {
      const menus = await RoleMenu.find({ guildId: interaction.guildId, type: 'button' }).lean();
      if (!menus.length) {
        return interaction.reply({ embeds: [infoEmbed('Button Roles', 'No button role panels configured.')], ephemeral: true });
      }
      const lines = menus.map(m => `• **${m.title}** (\`${m.messageId}\` in <#${m.channelId}>) — ${m.items.length} role(s)`);
      return interaction.reply({ embeds: [infoEmbed('Button Role Panels', lines.join('\n'))], ephemeral: true });
    }
  },
};
