const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const Infraction = require('../../models/Infraction');
const { isModerator } = require('../../utils/permissions');
const { COLORS, formatDuration, formatType, successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('case')
    .setDescription('📁 Inspect or update a moderation case by Case ID.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('view')
        .setDescription('View details of a specific moderation case.')
        .addIntegerOption(opt => opt.setName('id').setDescription('Case ID number.').setMinValue(1).setRequired(true))
    )
    .addSubcommand(sub =>
      sub
        .setName('reason')
        .setDescription('Update the reason for an existing moderation case.')
        .addIntegerOption(opt => opt.setName('id').setDescription('Case ID number.').setMinValue(1).setRequired(true))
        .addStringOption(opt => opt.setName('new_reason').setDescription('New reason text.').setRequired(true).setMaxLength(500))
    ),

  async execute(interaction) {
    const modCheck = await isModerator(interaction.member);
    if (!modCheck.allowed) {
      return interaction.reply({ embeds: [errorEmbed('Permission Denied', modCheck.reason)], ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    const caseId = interaction.options.getInteger('id');
    const inf = await Infraction.findOne({ guildId: interaction.guildId, caseId });

    if (!inf) {
      return interaction.reply({ embeds: [errorEmbed('Case Not Found', `No case **#${caseId}** exists in this server.`)], ephemeral: true });
    }

    if (sub === 'reason') {
      const newReason = interaction.options.getString('new_reason').trim();
      inf.reason = newReason;
      await inf.save();
      return interaction.reply({
        embeds: [successEmbed('Case Updated', `Updated reason for Case **#${caseId}**:\n> ${newReason}`)],
      });
    }

    const embed = new EmbedBuilder()
      .setColor(inf.active ? COLORS.WARNING : COLORS.DARK)
      .setTitle(`📁  Case #${inf.caseId} — ${formatType(inf.type)}`)
      .addFields(
        { name: 'Target', value: `<@${inf.targetId}> (\`${inf.targetTag}\`)`, inline: true },
        { name: 'Moderator', value: `<@${inf.moderatorId}> (\`${inf.moderatorTag}\`)`, inline: true },
        { name: 'Status', value: inf.active ? '🟢 Active' : '🔴 Inactive', inline: true },
        { name: 'Duration', value: formatDuration(inf.duration), inline: true },
        { name: 'Date', value: `<t:${Math.floor(new Date(inf.createdAt).getTime() / 1000)}:F>`, inline: true },
        { name: 'Reason', value: inf.reason, inline: false }
      )
      .setFooter({ text: 'F.R.I.D.A.Y  •  Case System' })
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
