const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const RoleMenu = require('../../models/RoleMenu');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('✨ Manage emoji reaction roles on messages.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Bind an emoji reaction on a message to a role.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Target message ID.').setRequired(true))
        .addStringOption(opt => opt.setName('emoji').setDescription('Emoji to react with.').setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Role to assign.').setRequired(true))
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel containing the message (defaults to current).').setRequired(false))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a reaction role binding from a message.')
        .addStringOption(opt => opt.setName('message_id').setDescription('Target message ID.').setRequired(true))
        .addStringOption(opt => opt.setName('emoji').setDescription('Emoji to unbind.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('List all reaction roles configured in this server.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id').trim();
      const emoji = interaction.options.getString('emoji').trim();
      const role = interaction.options.getRole('role');
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      if (!channel?.isTextBased()) {
        return interaction.reply({ embeds: [errorEmbed('Invalid Channel', 'Target channel must be text-based.')], ephemeral: true });
      }

      const msg = await channel.messages.fetch(messageId).catch(() => null);
      if (!msg) {
        return interaction.reply({ embeds: [errorEmbed('Message Not Found', `Could not find message \`${messageId}\` in ${channel}.`)], ephemeral: true });
      }

      try {
        await msg.react(emoji);
      } catch {
        return interaction.reply({ embeds: [errorEmbed('Invalid Emoji', `Could not react with \`${emoji}\`. Ensure it is a valid Unicode or accessible custom emoji.`)], ephemeral: true });
      }

      let menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId });
      if (!menu) {
        menu = new RoleMenu({
          guildId: interaction.guildId,
          channelId: channel.id,
          messageId,
          type: 'reaction',
          items: [],
        });
      }

      menu.items = menu.items.filter(i => i.emoji !== emoji);
      menu.items.push({ roleId: role.id, emoji });
      await menu.save();

      return interaction.reply({
        embeds: [successEmbed('Reaction Role Added', `${emoji} on [this message](${msg.url}) now assigns ${role}.`)],
        ephemeral: true,
      });
    }

    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id').trim();
      const emoji = interaction.options.getString('emoji').trim();
      const menu = await RoleMenu.findOne({ guildId: interaction.guildId, messageId, type: 'reaction' });

      if (!menu) {
        return interaction.reply({ embeds: [errorEmbed('Not Found', 'No reaction roles found on that message.')], ephemeral: true });
      }

      menu.items = menu.items.filter(i => i.emoji !== emoji);
      if (menu.items.length === 0) {
        await RoleMenu.deleteOne({ _id: menu._id });
      } else {
        await menu.save();
      }

      return interaction.reply({
        embeds: [successEmbed('Reaction Role Removed', `Removed ${emoji} from message \`${messageId}\`.`)],
        ephemeral: true,
      });
    }

    if (sub === 'list') {
      const menus = await RoleMenu.find({ guildId: interaction.guildId, type: 'reaction' }).lean();
      if (menus.length === 0) {
        return interaction.reply({ embeds: [infoEmbed('Reaction Roles', 'No reaction roles are configured.')], ephemeral: true });
      }
      const lines = menus.map(m =>
        `• Message \`${m.messageId}\` (<#${m.channelId}>): ${m.items.map(i => `${i.emoji} → <@&${i.roleId}>`).join(', ')}`
      );
      return interaction.reply({ embeds: [infoEmbed('Reaction Roles', lines.join('\n'))], ephemeral: true });
    }
  },
};
