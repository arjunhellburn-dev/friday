const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const ChatCount = require('../../models/ChatCount');
const GuildSettings = require('../../models/GuildSettings');
const { COLORS, successEmbed, errorEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('chatcount')
    .setDescription('💬 Track message counts and view the server chat leaderboard.')
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('view')
        .setDescription('View your or another member\'s message count.')
        .addUserOption(opt => opt.setName('user').setDescription('Member to check.'))
    )
    .addSubcommand(sub => sub.setName('lb').setDescription('View the server message count leaderboard.'))
    .addSubcommand(sub =>
      sub
        .setName('set')
        .setDescription('Enable or disable chat counting (Manage Server).')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable chat tracking?').setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('reset')
        .setDescription('Reset message counts for a user or the entire server (Manage Server).')
        .addUserOption(opt => opt.setName('user').setDescription('User to reset (leave blank to reset all).'))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'view') {
      const target = interaction.options.getUser('user') || interaction.user;
      const doc = await ChatCount.findOne({ guildId: interaction.guildId, userId: target.id }).lean();
      return interaction.reply({
        embeds: [infoEmbed('💬 Chat Count', `${target} has sent **${(doc?.count ?? 0).toLocaleString()}** tracked message(s) in this server.`)],
      });
    }

    if (sub === 'lb') {
      const top = await ChatCount.find({ guildId: interaction.guildId }).sort({ count: -1 }).limit(15).lean();
      const lines = top.map((d, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
        return `${medal} <@${d.userId}> — **${d.count.toLocaleString()}** messages`;
      });
      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`💬  Chat Leaderboard — ${interaction.guild.name}`)
        .setDescription(lines.join('\n') || 'No messages tracked yet.')
        .setFooter({ text: 'F.R.I.D.A.Y  •  Chat Tracker' })
        .setTimestamp();
      return interaction.reply({ embeds: [embed] });
    }

    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', 'You need `Manage Server` permission.')], ephemeral: true });
    }

    if (sub === 'set') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: { chatCountEnabled: enabled } },
        { upsert: true }
      );
      return interaction.reply({
        embeds: [successEmbed('Chat Count Updated', `Message tracking is now **${enabled ? 'Enabled' : 'Disabled'}**.`)],
        ephemeral: true,
      });
    }

    if (sub === 'reset') {
      const target = interaction.options.getUser('user');
      if (target) {
        await ChatCount.deleteOne({ guildId: interaction.guildId, userId: target.id });
        return interaction.reply({ embeds: [successEmbed('Chat Count Reset', `Reset message count for ${target}.`)], ephemeral: true });
      }
      await ChatCount.deleteMany({ guildId: interaction.guildId });
      return interaction.reply({ embeds: [successEmbed('Chat Count Reset', 'Reset all message counts in this server.')], ephemeral: true });
    }
  },
};
