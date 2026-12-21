const { SlashCommandBuilder } = require('discord.js');
const { successEmbed } = require('../../utils/embedBuilder');

// In-memory AFK map: Map<`${guildId}:${userId}`, { reason, since }>
const afkMap = new Map();

module.exports = {
  afkMap,
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('💤 Set your AFK status so members who ping you are notified.')
    .setDMPermission(false)
    .addStringOption(opt =>
      opt.setName('reason').setDescription('Why are you AFK?').setMaxLength(200)
    ),

  async execute(interaction) {
    const reason = interaction.options.getString('reason') || 'AFK';
    const key = `${interaction.guildId}:${interaction.user.id}`;
    afkMap.set(key, { reason, since: Date.now() });

    return interaction.reply({
      embeds: [successEmbed('💤 AFK Enabled', `You are now AFK: **${reason}**`)],
      ephemeral: true,
    });
  },
};
