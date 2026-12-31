const { SlashCommandBuilder } = require('discord.js');
const { isDeveloper } = require('../../utils/permissions');
const { getRecentErrors, clearErrors } = require('../../services/errorLogService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');
const { COLORS } = require('../../utils/embedBuilder');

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
    await interaction.deferReply({ ephemeral: true });

    const allowed = await isDeveloper(interaction.user, client);
    if (!allowed) {
      return interaction.editReply(buildV2Card({
        accentColor: COLORS.DANGER,
        title: '❌ Developer Only',
        body: 'This command is restricted to F.R.I.D.A.Y developers and bot owners.',
      }));
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'clear') {
      const deleted = await clearErrors();
      return interaction.editReply(buildV2Card({
        accentColor: COLORS.SUCCESS,
        title: '✅ Error Logs Cleared',
        body: `Removed **${deleted}** stored error log(s).`,
        footerText: 'F.R.I.D.A.Y  •  Error Log Viewer',
      }));
    }

    const limit = interaction.options.getInteger('limit') ?? 8;
    const errors = await getRecentErrors(limit);

    if (errors.length === 0) {
      return interaction.editReply(buildV2Card({
        accentColor: COLORS.PRIMARY,
        title: '🪵 Error Logs',
        body: '✅ No recent errors have been recorded.',
        footerText: 'F.R.I.D.A.Y  •  Error Log Viewer',
      }));
    }

    const blocks = errors.map((err, idx) => {
      const rawDate = err.createdAt ? new Date(err.createdAt).getTime() : Date.now();
      const ts = Number.isFinite(rawDate) ? Math.floor(rawDate / 1000) : Math.floor(Date.now() / 1000);
      const ctx = err.commandName ? ` • \`/${err.commandName}\`` : '';
      const msg = (err.message || 'Unknown error').slice(0, 160);
      const stackSnippet = err.stack
        ? `\n\`\`\`\n${err.stack.split('\n').slice(0, 2).join('\n').slice(0, 160)}\n\`\`\``
        : '';
      return `**#${idx + 1} ${err.source || 'unknown'}**${ctx} • <t:${ts}:R>\n${msg}${stackSnippet}`;
    });

    const body = blocks.join('\n\n').slice(0, 3600);

    return interaction.editReply(buildV2Card({
      accentColor: COLORS.DANGER,
      title: `🪵 Recent Error Logs (${errors.length})`,
      body,
      footerText: 'F.R.I.D.A.Y  •  Error Log Viewer',
    }));
  },
};
