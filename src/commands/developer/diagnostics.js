const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const mongoose = require('mongoose');
const { requireDeveloper } = require('../../utils/devHelper');
const { COLORS } = require('../../utils/embedBuilder');

const CRITICAL_PERMS = [
  ['ManageRoles', PermissionFlagsBits.ManageRoles],
  ['ManageChannels', PermissionFlagsBits.ManageChannels],
  ['ManageMessages', PermissionFlagsBits.ManageMessages],
  ['ModerateMembers', PermissionFlagsBits.ModerateMembers],
  ['KickMembers', PermissionFlagsBits.KickMembers],
  ['BanMembers', PermissionFlagsBits.BanMembers],
  ['EmbedLinks', PermissionFlagsBits.EmbedLinks],
];

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('diagnostics')
    .setDescription('🩺 Run live bot health, DB latency, and permission diagnostics (Developer only).')
    .setDefaultMemberPermissions(0),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const sent = await interaction.deferReply({ ephemeral: true, fetchReply: true });
    const restLatency = sent.createdTimestamp - interaction.createdTimestamp;

    let dbPing = 'Unavailable';
    if (mongoose.connection.readyState === 1) {
      const t0 = Date.now();
      await mongoose.connection.db.admin().ping().catch(() => {});
      dbPing = `${Date.now() - t0} ms`;
    }

    const missingPerms = [];
    if (interaction.guild?.members.me) {
      for (const [name, bit] of CRITICAL_PERMS) {
        if (!interaction.guild.members.me.permissions.has(bit)) {
          missingPerms.push(name);
        }
      }
    }

    const embed = new EmbedBuilder()
      .setColor(missingPerms.length === 0 ? COLORS.SUCCESS : COLORS.WARNING)
      .setTitle('🩺  F.R.I.D.A.Y System Diagnostics')
      .addFields(
        { name: '📡 WebSocket Ping', value: `${client.ws.ping} ms`, inline: true },
        { name: '⚡ REST Roundtrip', value: `${restLatency} ms`, inline: true },
        { name: '🗄️ MongoDB Ping', value: dbPing, inline: true },
        { name: '📦 Pending Actions', value: `${client.pendingActions?.size ?? 0}`, inline: true },
        { name: '📨 Cached Invites', value: `${client.inviteCache?.size ?? 0} guild(s)`, inline: true },
        { name: '⏱️ Scheduler', value: client.schedulerRunning ? '🟢 Running' : '🟡 Idle', inline: true },
        {
          name: '🔐 Current Guild Permissions',
          value: missingPerms.length === 0
            ? '✅ All critical permissions granted'
            : `⚠️ Missing: \`${missingPerms.join('`, `')}\``,
          inline: false,
        }
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Diagnostics' })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },
};
