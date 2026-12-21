const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { requireDeveloper } = require('../../utils/devHelper');
const { COLORS, successEmbed, errorEmbed } = require('../../utils/embedBuilder');

const PAGE_SIZE = 10;

function buildServerListPayload(client, page = 0) {
  const guilds = [...client.guilds.cache.values()].sort((a, b) => b.memberCount - a.memberCount);
  const totalPages = Math.max(1, Math.ceil(guilds.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = guilds.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const lines = slice.map((g, i) => {
    const idx = safePage * PAGE_SIZE + i + 1;
    return `**${idx}.** ${g.name} (\`${g.id}\`)\n└ Members: **${g.memberCount}** • Owner: <@${g.ownerId}> (\`${g.ownerId}\`)`;
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(`🌐  Bot Server List (${guilds.length} Guilds)`)
    .setDescription(lines.join('\n\n') || 'No guilds found.')
    .setFooter({ text: `Page ${safePage + 1} of ${totalPages} • F.R.I.D.A.Y` })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`friday_page_botservers_${safePage - 1}`)
      .setLabel('◀ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage <= 0),
    new ButtonBuilder()
      .setCustomId(`friday_page_botservers_${safePage + 1}`)
      .setLabel('Next ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safePage >= totalPages - 1)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  devOnly: true,
  buildServerListPayload,
  data: new SlashCommandBuilder()
    .setName('botservers')
    .setDescription('🌐 List all servers the bot is in or leave a server (Developer only).')
    .setDefaultMemberPermissions(0)
    .addSubcommand(sub =>
      sub
        .setName('list')
        .setDescription('View paginated list of guilds.')
        .addIntegerOption(opt => opt.setName('page').setDescription('Page number (1-based).').setMinValue(1))
    )
    .addSubcommand(sub =>
      sub
        .setName('leave')
        .setDescription('Make the bot leave a specific guild.')
        .addStringOption(opt => opt.setName('guild_id').setDescription('Guild ID to leave.').setRequired(true))
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const sub = interaction.options.getSubcommand();
    if (sub === 'leave') {
      const guildId = interaction.options.getString('guild_id');
      const guild = client.guilds.cache.get(guildId);
      if (!guild) {
        return interaction.reply({
          embeds: [errorEmbed('Guild Not Found', `No guild found with ID \`${guildId}\`.`)],
          ephemeral: true,
        });
      }
      const name = guild.name;
      await guild.leave();
      return interaction.reply({
        embeds: [successEmbed('Left Guild', `Successfully left **${name}** (\`${guildId}\`).`)],
        ephemeral: true,
      });
    }

    const page = (interaction.options.getInteger('page') ?? 1) - 1;
    const payload = buildServerListPayload(client, page);
    return interaction.reply({ ...payload, ephemeral: true });
  },
};
