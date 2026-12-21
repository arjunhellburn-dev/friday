const { SlashCommandBuilder, EmbedBuilder, version: djsVersion } = require('discord.js');
const os = require('os');
const mongoose = require('mongoose');
const { requireDeveloper } = require('../../utils/devHelper');
const { COLORS, formatDuration } = require('../../utils/embedBuilder');

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('devstats')
    .setDescription('📊 View bot runtime, memory, and database statistics (Developer only).')
    .setDefaultMemberPermissions(0),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const mem = process.memoryUsage();
    const rssMb = (mem.rss / 1024 / 1024).toFixed(1);
    const heapUsedMb = (mem.heapUsed / 1024 / 1024).toFixed(1);
    const heapTotalMb = (mem.heapTotal / 1024 / 1024).toFixed(1);

    const totalUsers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const dbStates = ['Disconnected', 'Connected', 'Connecting', 'Disconnecting'];
    const dbState = dbStates[mongoose.connection.readyState] ?? 'Unknown';

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle('📊  F.R.I.D.A.Y Developer Statistics')
      .addFields(
        { name: '⏱️ Uptime', value: formatDuration(client.uptime ?? 0), inline: true },
        { name: '📡 WS Ping', value: `${client.ws.ping} ms`, inline: true },
        { name: '🗄️ MongoDB', value: dbState, inline: true },
        { name: '🌐 Guilds', value: `${client.guilds.cache.size}`, inline: true },
        { name: '👥 Cached Users', value: `${totalUsers}`, inline: true },
        { name: '⚡ Commands', value: `${client.commands?.size ?? 0}`, inline: true },
        { name: '🧠 Memory (RSS / Heap)', value: `${rssMb} MB / ${heapUsedMb} of ${heapTotalMb} MB`, inline: true },
        { name: '🖥️ Platform / Node', value: `${os.platform()} ${os.arch()} • ${process.version}`, inline: true },
        { name: '📦 discord.js', value: `v${djsVersion}`, inline: true }
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Developer System' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
