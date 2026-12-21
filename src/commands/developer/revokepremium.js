const { SlashCommandBuilder } = require('discord.js');
const { requireDeveloper } = require('../../utils/devHelper');
const { revokePremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('revokepremium')
    .setDescription('🚫 Revoke premium status from a guild (Developer only).')
    .setDefaultMemberPermissions(0)
    .addStringOption(opt =>
      opt.setName('guild_id').setDescription('Target Discord Guild ID.').setRequired(true)
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const guildId = interaction.options.getString('guild_id').trim();
    const updated = await revokePremium(guildId);

    if (!updated) {
      return interaction.reply({
        embeds: [errorEmbed('Not Found', `No premium record found for guild \`${guildId}\`.`)],
        ephemeral: true,
      });
    }

    const guildName = client.guilds.cache.get(guildId)?.name ?? guildId;
    return interaction.reply({
      embeds: [successEmbed('Premium Revoked', `Premium has been revoked for **${guildName}** (\`${guildId}\`).`)],
      ephemeral: true,
    });
  },
};
