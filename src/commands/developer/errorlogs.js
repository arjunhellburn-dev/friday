const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { requireDeveloper } = require('../../utils/devHelper');
const { getRecentErrors, clearErrors } = require('../../services/errorLogService');
const { COLORS, successEmbed, infoEmbed } = require('../../utils/embedBuilder');

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('errorlogs')
    .setDescription('🪵 View or clear recent bot error logs (Developer only).')
    .setDefaultMemberPermissions(0)
    .addSubcommand(sub =>
      sub
        .setName('view')
        .setDescription('View recent captured errors.')
        .addIntegerOption(opt =>
          opt.setName('limit').setDescription('Number of errors to show (1-15).').setMinValue(1).setMaxValue(15)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('clear')
        .setDescription('Clear all stored error logs.')
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'clear') {
      const deleted = await clearErrors();
      return interaction.reply({
        embeds: [successEmbed('Error Logs Cleared', `Removed **${deleted}** stored error log(s).`)],
        ephemeral: true,
      });
    }

    const limit = interaction.options.getInteger('limit') ?? 8;
    const errors = await getRecentErrors(limit);

    if (errors.length === 0) {
      return interaction.reply({
        embeds: [infoEmbed('No Error Logs', '✅ No recent errors have been recorded.')],
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(COLORS.DANGER)
      .setTitle(`🪵  Recent Error Logs (${errors.length})`)
      .setFooter({ text: 'F.R.I.D.A.Y  •  Error Log Viewer' })
      .setTimestamp();

    for (const err of errors) {
      const ts = Math.floor(new Date(err.createdAt).getTime() / 1000);
      const ctx = err.commandName ? ` • \`/${err.commandName}\`` : '';
      const msg = (err.message || 'Unknown error').slice(0, 180);
      const stackLine = err.stack ? `\n\`\`\`\n${err.stack.split('\n').slice(0, 3).join('\n').slice(0, 220)}\n\`\`\`` : '';
      embed.addFields({
        name: `${err.source}${ctx} • <t:${ts}:R>`,
        value: `**${msg}**${stackLine}`,
      });
    }

    return interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
