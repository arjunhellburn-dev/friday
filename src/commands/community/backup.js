const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const ServerBackup = require('../../models/ServerBackup');
const { requirePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('backup')
    .setDescription('💾 Create and restore full server structure backups (Premium).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('create')
        .setDescription('Create a snapshot of roles, categories, and channels.')
        .addStringOption(opt => opt.setName('name').setDescription('Backup name (e.g. main-v1).').setRequired(true).setMaxLength(40))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List saved backups for this server.'))
    .addSubcommand(sub =>
      sub
        .setName('load')
        .setDescription('Restore missing roles & channels from a saved backup.')
        .addStringOption(opt => opt.setName('name').setDescription('Backup name to restore.').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('delete')
        .setDescription('Delete a saved backup.')
        .addStringOption(opt => opt.setName('name').setDescription('Backup name to delete.').setRequired(true).setAutocomplete(true))
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().toLowerCase();
    const list = await ServerBackup.find({ guildId: interaction.guildId }).select('name').lean();
    const choices = list
      .filter(b => b.name.includes(focused))
      .slice(0, 25)
      .map(b => ({ name: b.name, value: b.name }));
    await interaction.respond(choices);
  },

  async execute(interaction) {
    if (!(await requirePremium(interaction, 'serverBackups', 'Server Backups & Restore'))) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'create') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const count = await ServerBackup.countDocuments({ guildId: interaction.guildId });
      const existing = await ServerBackup.findOne({ guildId: interaction.guildId, name }).lean();
      if (!existing && count >= 5) {
        return interaction.reply({ embeds: [errorEmbed('Limit Reached', 'You can store up to **5** backups per server. Delete an old one first.')], ephemeral: true });
      }

      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;

      const roles = [...guild.roles.cache.values()]
        .filter(r => r.id !== guild.roles.everyone.id && !r.managed)
        .sort((a, b) => a.position - b.position)
        .map(r => ({
          name: r.name,
          color: r.color,
          hoist: r.hoist,
          mentionable: r.mentionable,
          permissions: r.permissions.bitfield.toString(),
          position: r.position,
        }));

      const channels = [...guild.channels.cache.values()]
        .sort((a, b) => a.position - b.position)
        .map(c => ({
          name: c.name,
          type: c.type,
          parentName: c.parent?.name ?? null,
          topic: c.topic ?? null,
          nsfw: Boolean(c.nsfw),
          userLimit: c.userLimit ?? 0,
          position: c.position,
        }));

      await ServerBackup.findOneAndUpdate(
        { guildId: guild.id, name },
        { $set: { createdBy: interaction.user.id, roles, channels } },
        { upsert: true }
      );

      return interaction.editReply({
        embeds: [successEmbed('💾 Backup Created', `Saved snapshot \`${name}\` (**${roles.length}** roles, **${channels.length}** channels).`)],
      });
    }

    if (sub === 'list') {
      const list = await ServerBackup.find({ guildId: interaction.guildId }).sort({ updatedAt: -1 }).lean();
      if (!list.length) {
        return interaction.reply({ embeds: [infoEmbed('Server Backups', 'No backups saved yet. Use `/backup create`.')], ephemeral: true });
      }
      const lines = list.map(b =>
        `• \`${b.name}\` — ${b.roles.length} roles, ${b.channels.length} channels • <t:${Math.floor(new Date(b.updatedAt).getTime() / 1000)}:R>`
      );
      return interaction.reply({ embeds: [infoEmbed('💾 Saved Server Backups', lines.join('\n'))], ephemeral: true });
    }

    if (sub === 'delete') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const deleted = await ServerBackup.findOneAndDelete({ guildId: interaction.guildId, name });
      if (!deleted) return interaction.reply({ embeds: [errorEmbed('Not Found', `Backup \`${name}\` not found.`)], ephemeral: true });
      return interaction.reply({ embeds: [successEmbed('Backup Deleted', `Deleted backup \`${name}\`.`)], ephemeral: true });
    }

    if (sub === 'load') {
      const name = interaction.options.getString('name').toLowerCase().trim();
      const backup = await ServerBackup.findOne({ guildId: interaction.guildId, name }).lean();
      if (!backup) return interaction.reply({ embeds: [errorEmbed('Not Found', `Backup \`${name}\` not found.`)], ephemeral: true });

      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      let restoredRoles = 0;
      let restoredChannels = 0;

      for (const r of backup.roles) {
        const exists = guild.roles.cache.find(x => x.name === r.name);
        if (!exists) {
          await guild.roles.create({
            name: r.name,
            color: r.color,
            hoist: r.hoist,
            mentionable: r.mentionable,
            permissions: BigInt(r.permissions || '0'),
            reason: `Backup restore (${name})`,
          }).catch(() => {});
          restoredRoles++;
        }
      }

      // Restore categories first
      const categories = backup.channels.filter(c => c.type === ChannelType.GuildCategory);
      for (const c of categories) {
        const exists = guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === c.name);
        if (!exists) {
          await guild.channels.create({ name: c.name, type: ChannelType.GuildCategory }).catch(() => {});
          restoredChannels++;
        }
      }

      // Restore text/voice channels
      const others = backup.channels.filter(c => c.type !== ChannelType.GuildCategory);
      for (const c of others) {
        const parent = c.parentName
          ? guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === c.parentName)
          : null;
        const exists = guild.channels.cache.find(x => x.name === c.name && x.type === c.type);
        if (!exists) {
          await guild.channels.create({
            name: c.name,
            type: c.type,
            parent: parent?.id ?? null,
            topic: c.topic ?? undefined,
            nsfw: c.nsfw,
            userLimit: c.userLimit || undefined,
          }).catch(() => {});
          restoredChannels++;
        }
      }

      return interaction.editReply({
        embeds: [successEmbed('💾 Backup Restored', `Restored **${restoredRoles}** missing role(s) and **${restoredChannels}** missing channel(s) from \`${name}\`.`)],
      });
    }
  },
};
