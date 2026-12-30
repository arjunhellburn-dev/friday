const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const { buildRevivePayload } = require('../../services/reviveService');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('revive')
    .setDescription('💬 Revive a quiet chat with an engaging conversation starter.')
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('now').setDescription('Post a chat-revive prompt in this channel (or configured channel).'))
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure chat reviver channel, role ping, cooldown, and auto-revive (Manage Server).')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel for chat reviver.').addChannelTypes(ChannelType.GuildText).setRequired(true))
        .addRoleOption(opt => opt.setName('role').setDescription('Optional @Reviver role to ping.'))
        .addIntegerOption(opt => opt.setName('cooldown_minutes').setDescription('Cooldown between /revive now uses (5-240 min).').setMinValue(5).setMaxValue(240))
        .addIntegerOption(opt => opt.setName('auto_inactivity_minutes').setDescription('Auto-revive after X min of silence (0 = manual only).').setMinValue(0).setMaxValue(720))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId || interaction.guild?.id;
    const gs = await GuildSettings.forGuild(guildId);

    if (sub === 'setup') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply(buildV2Card({
          accentColor: '#e74c3c',
          title: '❌ Permission Denied',
          body: 'You need `Manage Server` permission to configure chat reviver.',
          ephemeral: true,
        }));
      }
      const channel = interaction.options.getChannel('channel');
      const role = interaction.options.getRole('role');
      const cooldown = interaction.options.getInteger('cooldown_minutes') ?? gs.revive?.cooldownMinutes ?? 30;
      const autoMin = interaction.options.getInteger('auto_inactivity_minutes') ?? gs.revive?.autoInactivityMin ?? 0;

      await GuildSettings.updateOne(
        { guildId },
        {
          $set: {
            'revive.enabled': true,
            'revive.channelId': channel.id,
            'revive.roleId': role ? role.id : (gs.revive?.roleId ?? null),
            'revive.cooldownMinutes': cooldown,
            'revive.autoInactivityMin': autoMin,
          },
        }
      );

      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Chat Reviver Configured',
        body: `**Channel:** ${channel}\n**Ping Role:** ${role ? role : (gs.revive?.roleId ? `<@&${gs.revive.roleId}>` : 'None')}\n**Cooldown:** ${cooldown} min\n**Auto-Revive:** ${autoMin > 0 ? `After ${autoMin} min of inactivity` : 'Manual only'}`,
        footerText: 'F.R.I.D.A.Y  •  Chat Reviver',
        ephemeral: true,
      }));
    }

    // /revive now
    const cfg = gs.revive || {};
    const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.ManageGuild);
    const cooldownMs = (cfg.cooldownMinutes ?? 30) * 60_000;
    const lastAt = cfg.lastReviveAt ? new Date(cfg.lastReviveAt).getTime() : 0;

    if (!isAdmin && Date.now() - lastAt < cooldownMs) {
      const nextTs = Math.floor((lastAt + cooldownMs) / 1000);
      return interaction.reply(buildV2Card({
        accentColor: '#f39c12',
        title: '⏳ Cooldown Active',
        body: `Chat reviver is on cooldown. Try again <t:${nextTs}:R>.`,
        ephemeral: true,
      }));
    }

    const targetChannel = (cfg.channelId && interaction.guild.channels.cache.get(cfg.channelId)) || interaction.channel;
    const payload = buildRevivePayload({
      guild: interaction.guild,
      roleId: cfg.roleId || null,
      triggeredBy: interaction.member.displayName || interaction.user.username,
    });

    await targetChannel.send(payload);
    await GuildSettings.updateOne({ guildId }, { $set: { 'revive.lastReviveAt': new Date() } });

    return interaction.reply(buildV2Card({
      accentColor: '#2ecc71',
      title: '✅ Chat Revived',
      body: `Posted a conversation starter in ${targetChannel}.`,
      ephemeral: true,
    }));
  },
};
