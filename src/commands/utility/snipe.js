const { SlashCommandBuilder } = require('discord.js');
const snipeService = require('../../services/snipeService');
const { infoEmbed, COLORS } = require('../../utils/embedBuilder');
const { buildV2Card, toV2MessagePayload } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('snipe')
    .setDescription('View the most recently deleted message in this channel'),

  async execute(interaction) {
    const sniped = snipeService.getSnipe(interaction.channelId);
    if (!sniped) {
      return interaction.reply(
        toV2MessagePayload({
          embeds: [
            infoEmbed(
              'Nothing to Snipe',
              'No recently deleted messages were found in this channel.'
            ),
          ],
          ephemeral: true,
        })
      );
    }

    const deletedTs = Math.floor(sniped.deletedAt / 1000);
    const attachText = sniped.attachments?.length
      ? `\n\n**Attachments:**\n${sniped.attachments.map((u, i) => `[Attachment ${i + 1}](${u})`).join('\n')}`
      : '';

    return interaction.reply(
      buildV2Card({
        accentColor: COLORS.INFO,
        title: `Sniped Message — ${sniped.authorTag}`,
        body: `${sniped.content.slice(0, 1800)}${attachText}\n\n*Deleted <t:${deletedTs}:R>*`,
        thumbnailUrl: sniped.authorAvatar || undefined,
        footerText: sniped.authorId ? `Author ID: ${sniped.authorId}` : undefined,
      })
    );
  },
};
