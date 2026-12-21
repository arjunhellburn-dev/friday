const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const StaffRecord = require('../../models/StaffRecord');
const { COLORS, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stafflist')
    .setDescription('📋 View the live community server staff roster grouped by rank.')
    .setDMPermission(false),

  async execute(interaction) {
    await interaction.deferReply();
    const gs = await GuildSettings.forGuild(interaction.guildId);
    const roles = [...(gs.staffManagement?.roles || [])].sort((a, b) => b.level - a.level);

    if (roles.length === 0) {
      return interaction.editReply({
        embeds: [errorEmbed('Not Configured', 'Staff roles are not set up yet. Ask an admin to run `/staffsetup all`.')],
      });
    }

    await interaction.guild.members.fetch().catch(() => {});
    const loaRecords = await StaffRecord.find({ guildId: interaction.guildId, 'loa.active': true }).lean();
    const loaSet = new Set(loaRecords.map(r => r.userId));

    const seenMembers = new Set();
    const sections = [];

    for (const sr of roles) {
      const role = interaction.guild.roles.cache.get(sr.roleId);
      if (!role) continue;

      const members = [...role.members.values()].filter(m => {
        if (m.user.bot || seenMembers.has(m.id)) return false;
        seenMembers.add(m.id);
        return true;
      });

      const list = members.length
        ? members.map(m => `> <@${m.id}>${loaSet.has(m.id) ? ' *(LOA 🌙)*' : ''}`).join('\n')
        : '> *No members*';

      sections.push(`**<@&${role.id}> (${members.length})**\n${list}`);
    }

    const embed = new EmbedBuilder()
      .setColor(COLORS.PRIMARY)
      .setTitle(`🛡️  ${interaction.guild.name} — Staff Roster (${seenMembers.size} Total)`)
      .setDescription(sections.join('\n\n') || 'No staff roles found.')
      .setThumbnail(interaction.guild.iconURL({ size: 128 }) || null)
      .setFooter({ text: 'F.R.I.D.A.Y  •  Staff Management' })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },
};
