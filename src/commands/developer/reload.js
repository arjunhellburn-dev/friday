const { SlashCommandBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { requireDeveloper } = require('../../utils/devHelper');
const loadCommands = require('../../handlers/commandHandler');
const loadEvents = require('../../handlers/eventHandler');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

function clearCacheInDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      clearCacheInDir(fullPath);
    } else if (entry.name.endsWith('.js')) {
      delete require.cache[require.resolve(fullPath)];
    }
  }
}

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('reload')
    .setDescription('♻️ Hot-reload commands or events without restarting (Developer only).')
    .setDefaultMemberPermissions(0)
    .addStringOption(opt =>
      opt
        .setName('target')
        .setDescription('What to reload.')
        .setRequired(true)
        .addChoices(
          { name: 'Commands', value: 'commands' },
          { name: 'Events', value: 'events' },
          { name: 'All (Commands + Events)', value: 'all' }
        )
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;
    await interaction.deferReply({ ephemeral: true });

    const target = interaction.options.getString('target');

    try {
      const reloaded = [];

      if (target === 'commands' || target === 'all') {
        clearCacheInDir(path.join(__dirname, '..', '..', 'commands'));
        await loadCommands(client);
        reloaded.push(`Commands (${client.commands.size})`);
      }

      if (target === 'events' || target === 'all') {
        clearCacheInDir(path.join(__dirname, '..', '..', 'events'));
        client.removeAllListeners();
        await loadEvents(client);
        reloaded.push('Events');
      }

      return interaction.editReply({
        embeds: [successEmbed('Reload Complete', `Successfully reloaded: **${reloaded.join(', ')}**.`)],
      });
    } catch (err) {
      return interaction.editReply({
        embeds: [errorEmbed('Reload Failed', `\`${err.message}\``)],
      });
    }
  },
};
