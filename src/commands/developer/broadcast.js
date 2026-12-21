const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { requireDeveloper } = require('../../utils/devHelper');
const GuildSettings = require('../../models/GuildSettings');
const { COLORS, successEmbed, errorEmbed } = require('../../utils/embedBuilder');

async function resolveTargetChannel(guild) {
  const gs = await GuildSettings.findOne({ guildId: guild.id }).lean().catch(() => null);
  const candidates = [];

  if (gs?.modLogChannelId) candidates.push(gs.modLogChannelId);
  if (guild.systemChannelId) candidates.push(guild.systemChannelId);

  for (const id of candidates) {
    const ch = guild.channels.cache.get(id);
    if (ch && ch.isTextBased() && ch.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return ch;
    }
  }

  return guild.channels.cache.find(
    ch =>
      ch.type === ChannelType.GuildText &&
      ch.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])
  ) ?? null;
}

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('broadcast')
    .setDescription('📢 Broadcast an announcement to all servers or a specific guild (Developer only).')
    .setDefaultMemberPermissions(0)
    .addStringOption(opt =>
      opt.setName('title').setDescription('Announcement title.').setRequired(true).setMaxLength(150)
    )
    .addStringOption(opt =>
      opt.setName('message').setDescription('Announcement body.').setRequired(true).setMaxLength(2000)
    )
    .addStringOption(opt =>
      opt.setName('guild_id').setDescription('Optional specific Guild ID to target.').setRequired(false)
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;
    await interaction.deferReply({ ephemeral: true });

    const title = interaction.options.getString('title');
    const message = interaction.options.getString('message');
    const targetGuildId = interaction.options.getString('guild_id');

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`📢  ${title}`)
      .setDescription(message)
      .setFooter({ text: `F.R.I.D.A.Y Developer Broadcast • Sent by ${interaction.user.tag}` })
      .setTimestamp();

    const guilds = targetGuildId
      ? [client.guilds.cache.get(targetGuildId)].filter(Boolean)
      : [...client.guilds.cache.values()];

    if (guilds.length === 0) {
      return interaction.editReply({
        embeds: [errorEmbed('No Target Guilds', 'Could not find any matching guild to broadcast to.')],
      });
    }

    let sent = 0;
    let failed = 0;

    for (const guild of guilds) {
      try {
        const ch = await resolveTargetChannel(guild);
        if (!ch) {
          failed++;
          continue;
        }
        await ch.send({ embeds: [embed] });
        sent++;
      } catch {
        failed++;
      }
    }

    return interaction.editReply({
      embeds: [
        successEmbed(
          'Broadcast Complete',
          `Delivered to **${sent}** server(s).${failed > 0 ? ` Failed/skipped: **${failed}**.` : ''}`
        ),
      ],
    });
  },
};
