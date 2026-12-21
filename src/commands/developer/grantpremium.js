const { SlashCommandBuilder } = require('discord.js');
const ms = require('ms');
const { requireDeveloper } = require('../../utils/devHelper');
const { grantPremium } = require('../../services/premiumService');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  devOnly: true,
  data: new SlashCommandBuilder()
    .setName('grantpremium')
    .setDescription('💎 Grant premium status to a guild (Developer only).')
    .setDefaultMemberPermissions(0)
    .addStringOption(opt =>
      opt.setName('guild_id').setDescription('Target Discord Guild ID.').setRequired(true)
    )
    .addStringOption(opt =>
      opt
        .setName('tier')
        .setDescription('Premium tier.')
        .setRequired(false)
        .addChoices(
          { name: 'Basic', value: 'basic' },
          { name: 'Pro', value: 'pro' },
          { name: 'Lifetime', value: 'lifetime' }
        )
    )
    .addStringOption(opt =>
      opt.setName('duration').setDescription('Duration (e.g. 30d, 365d). Leave blank for lifetime.').setRequired(false)
    )
    .addStringOption(opt =>
      opt.setName('notes').setDescription('Optional admin note.').setRequired(false).setMaxLength(200)
    ),

  async execute(interaction, client) {
    if (!(await requireDeveloper(interaction, client))) return;

    const guildId = interaction.options.getString('guild_id').trim();
    const tier = interaction.options.getString('tier') || 'pro';
    const rawDuration = interaction.options.getString('duration');
    const notes = interaction.options.getString('notes') || null;

    let expiresAt = null;
    if (rawDuration && tier !== 'lifetime') {
      const parsed = ms(rawDuration);
      if (!parsed || parsed <= 0) {
        return interaction.reply({
          embeds: [errorEmbed('Invalid Duration', `\`${rawDuration}\` is not a valid duration (e.g. \`30d\`, \`12h\`).`)],
          ephemeral: true,
        });
      }
      expiresAt = new Date(Date.now() + parsed);
    }

    await grantPremium({
      targetId: guildId,
      targetType: 'guild',
      tier,
      grantedBy: interaction.user.id,
      expiresAt,
      notes,
    });

    const guildName = client.guilds.cache.get(guildId)?.name ?? guildId;
    const expiryText = expiresAt ? `<t:${Math.floor(expiresAt.getTime() / 1000)}:R>` : 'Never (Lifetime)';

    return interaction.reply({
      embeds: [
        successEmbed(
          'Premium Granted',
          `**Guild:** ${guildName} (\`${guildId}\`)\n**Tier:** \`${tier.toUpperCase()}\`\n**Expires:** ${expiryText}`
        ),
      ],
      ephemeral: true,
    });
  },
};
