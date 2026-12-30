const {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SlashCommandBuilder,
} = require('discord.js');
const { getUserRankData } = require('../../services/levelingService');
const { generateRankCard } = require('../../utils/rankCardGenerator');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('🏆 View your or another member\'s level and XP rank card.')
    .setDMPermission(false)
    .addUserOption(opt => opt.setName('user').setDescription('Member to check.')),

  async execute(interaction) {
    await interaction.deferReply();
    const guildId = interaction.guildId || interaction.guild?.id;
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    const memberOrUser = member || { displayName: targetUser.username, user: targetUser };

    const stats = await getUserRankData(guildId, targetUser.id);
    const { buffer, accentColor } = await generateRankCard({
      member: memberOrUser,
      ...stats,
    });

    const attachment = new AttachmentBuilder(buffer, { name: 'rank-card.png' });
    const container = new ContainerBuilder()
      .setAccentColor(accentColor)
      .addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(
          new MediaGalleryItemBuilder().setURL('attachment://rank-card.png')
        )
      );

    return interaction.editReply({
      components: [container],
      files: [attachment],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
