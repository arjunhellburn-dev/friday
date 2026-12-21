const { SlashCommandBuilder, PermissionFlagsBits, parseEmoji } = require('discord.js');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clone')
    .setDescription('😎 Clone a custom emoji from another server into this server.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuildExpressions)
    .setDMPermission(false)
    .addStringOption(opt =>
      opt.setName('emoji').setDescription('Custom emoji (e.g. <:name:id> or <a:name:id>) or image URL.').setRequired(true)
    )
    .addStringOption(opt =>
      opt.setName('name').setDescription('Optional name for the cloned emoji.').setRequired(false).setMaxLength(32)
    ),

  async execute(interaction) {
    const raw = interaction.options.getString('emoji').trim();
    const customName = interaction.options.getString('name')?.replace(/[^a-zA-Z0-9_]/g, '');

    let url = null;
    let emojiName = customName;

    const parsed = parseEmoji(raw);
    if (parsed?.id) {
      const ext = parsed.animated ? 'gif' : 'png';
      url = `https://cdn.discordapp.com/emojis/${parsed.id}.${ext}?quality=lossless`;
      if (!emojiName) emojiName = parsed.name || `emoji_${parsed.id}`;
    } else if (/^https?:\/\//i.test(raw)) {
      url = raw;
      if (!emojiName) emojiName = 'cloned_emoji';
    } else {
      return interaction.reply({
        embeds: [errorEmbed('Invalid Emoji', 'Provide a custom Discord emoji (not a default Unicode emoji) or a valid image URL.')],
        ephemeral: true,
      });
    }

    await interaction.deferReply();
    try {
      const created = await interaction.guild.emojis.create({
        attachment: url,
        name: emojiName.slice(0, 32),
        reason: `Cloned by ${interaction.user.tag}`,
      });
      return interaction.editReply({
        embeds: [successEmbed('Emoji Cloned', `Successfully added ${created} as \`:${created.name}:\`!`)],
      });
    } catch (err) {
      return interaction.editReply({
        embeds: [errorEmbed('Clone Failed', `Could not create emoji: \`${err.message}\``)],
      });
    }
  },
};
