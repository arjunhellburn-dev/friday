const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const AutoResponder = require('../../models/AutoResponder');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autoresponder')
    .setDescription('🤖 Configure custom keyword auto-responses for this server.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Add or update an autoresponder trigger.')
        .addStringOption(opt => opt.setName('trigger').setDescription('Trigger word or phrase.').setMaxLength(100).setRequired(true))
        .addStringOption(opt => opt.setName('response').setDescription('Response text ({user}, {user.name}, {server}).').setMaxLength(1500).setRequired(true))
        .addStringOption(opt =>
          opt
            .setName('match_type')
            .setDescription('How the trigger matches messages.')
            .addChoices(
              { name: 'Contains', value: 'contains' },
              { name: 'Exact match', value: 'exact' },
              { name: 'Starts with', value: 'startsWith' }
            )
        )
        .addBooleanOption(opt => opt.setName('use_v2').setDescription('Reply inside a Components V2 card? (Default: true)'))
        .addIntegerOption(opt => opt.setName('cooldown_seconds').setDescription('Cooldown in seconds (0-300).').setMinValue(0).setMaxValue(300))
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove an autoresponder trigger.')
        .addStringOption(opt => opt.setName('trigger').setDescription('Trigger to remove.').setRequired(true))
    )
    .addSubcommand(sub => sub.setName('list').setDescription('List all configured autoresponders.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId || interaction.guild?.id;

    if (sub === 'add') {
      const trigger = interaction.options.getString('trigger').trim().toLowerCase();
      const response = interaction.options.getString('response');
      const matchType = interaction.options.getString('match_type') || 'contains';
      const useV2 = interaction.options.getBoolean('use_v2') ?? true;
      const cooldownSeconds = interaction.options.getInteger('cooldown_seconds') ?? 10;

      await AutoResponder.findOneAndUpdate(
        { guildId, trigger },
        {
          $set: {
            response,
            matchType,
            useV2,
            cooldownSeconds,
            enabled: true,
            createdBy: interaction.user.id,
          },
        },
        { upsert: true }
      );

      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Autoresponder Saved',
        body: `**Trigger:** \`${trigger}\` (${matchType})\n**Cooldown:** ${cooldownSeconds}s\n**Layout:** ${useV2 ? 'Components V2' : 'Plain Text'}`,
        ephemeral: true,
      }));
    }

    if (sub === 'remove') {
      const trigger = interaction.options.getString('trigger').trim().toLowerCase();
      const res = await AutoResponder.deleteOne({ guildId, trigger });
      return interaction.reply(buildV2Card({
        accentColor: res.deletedCount ? '#2ecc71' : '#e74c3c',
        title: res.deletedCount ? '✅ Autoresponder Removed' : '❌ Not Found',
        body: res.deletedCount ? `Removed trigger \`${trigger}\`.` : `No trigger \`${trigger}\` found.`,
        ephemeral: true,
      }));
    }

    const rules = await AutoResponder.find({ guildId }).lean();
    const body = rules.length
      ? rules.map(r => `• \`${r.trigger}\` (${r.matchType}, ${r.cooldownSeconds}s) → ${r.response.slice(0, 60)}${r.response.length > 60 ? '…' : ''}`).join('\n')
      : 'No autoresponders configured yet.';

    return interaction.reply(buildV2Card({
      title: `🤖 Autoresponders (${rules.length})`,
      body,
      footerText: 'F.R.I.D.A.Y  •  Autoresponder',
      ephemeral: true,
    }));
  },
};
