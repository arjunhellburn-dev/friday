// ─────────────────────────────────────────────────────────────
//  src/commands/protection/antispam.js  —  /antispam command
//
//  Admin interface for the anti-spam detection system.
//  The command hierarchy is intentionally wider here than for
//  anti-nuke, because spam configuration is more nuanced —
//  there are more knobs to turn and each server's tolerance
//  for fast-typing, bot commands, and media sharing differs.
//
//  SUBCOMMAND STRUCTURE:
//    /antispam enable
//    /antispam disable
//    /antispam status
//    /antispam threshold <type> <value> [window_seconds]
//    /antispam whitelist add/remove <user>
//    /antispam exempt channel add/remove <channel>
//    /antispam exempt role add/remove <role>
//    /antispam logchannel <channel>
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
} = require('discord.js');
const ProtectionSettings = require('../../models/ProtectionSettings');
const { COLORS } = require('../../utils/embedBuilder');
const antiSpamService = require('../../services/antiSpamService');

// Threshold types that have both a count AND a time window.
const WINDOWED_THRESHOLDS = ['messageRate', 'duplicates', 'attachments'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antispam')
    .setDescription('🚫  Configure the Anti-Spam message protection system.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)

    .addSubcommand(sub => sub.setName('enable').setDescription('Enable anti-spam protection.'))
    .addSubcommand(sub => sub.setName('disable').setDescription('Disable anti-spam protection.'))
    .addSubcommand(sub => sub.setName('status').setDescription('Show the current anti-spam configuration.'))

    .addSubcommand(sub =>
      sub.setName('threshold')
         .setDescription('Tune a spam detection threshold.')
         .addStringOption(opt =>
           opt.setName('type')
              .setDescription('Which spam type to configure.')
              .setRequired(true)
              .addChoices(
                { name: 'Message Rate (msgs/window)',     value: 'messageRate'   },
                { name: 'Duplicate Messages (count/win)', value: 'duplicates'    },
                { name: 'Mentions Per Message',           value: 'mentionsPerMsg'},
                { name: 'Emoji Per Message',              value: 'emojisPerMsg'  },
                { name: 'Links Per Message',              value: 'linksPerMsg'   },
                { name: 'Newlines Per Message',           value: 'newlinesPerMsg'},
                { name: 'Character Repeat Length',        value: 'charRepeat'    },
                { name: 'Attachment Rate (count/window)', value: 'attachments'   },
              )
         )
         .addIntegerOption(opt =>
           opt.setName('value')
              .setDescription('Threshold count (e.g. 7 messages, 5 mentions).')
              .setRequired(true)
              .setMinValue(1).setMaxValue(100)
         )
         .addIntegerOption(opt =>
           opt.setName('window_seconds')
              .setDescription('Time window in seconds (only for rate-based types).')
              .setRequired(false)
              .setMinValue(1).setMaxValue(300)
         )
    )

    .addSubcommandGroup(group =>
      group.setName('whitelist').setDescription('Manage users who bypass spam checks.')
        .addSubcommand(sub =>
          sub.setName('add')
             .setDescription('Whitelist a user.')
             .addUserOption(opt => opt.setName('user').setDescription('User to trust.').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('remove')
             .setDescription('Remove a user from the whitelist.')
             .addUserOption(opt => opt.setName('user').setDescription('User to remove.').setRequired(true))
        )
    )

    .addSubcommandGroup(group =>
      group.setName('exempt').setDescription('Exempt channels or roles from spam checks.')
        .addSubcommand(sub =>
          sub.setName('channel')
             .setDescription('Toggle a channel\'s exemption.')
             .addChannelOption(opt =>
               opt.setName('channel').setDescription('Channel to toggle.').setRequired(true)
                  .addChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildForum)
             )
        )
        .addSubcommand(sub =>
          sub.setName('role')
             .setDescription('Toggle a role\'s exemption (all members with this role bypass checks).')
             .addRoleOption(opt => opt.setName('role').setDescription('Role to toggle.').setRequired(true))
        )
    )

    .addSubcommand(sub =>
      sub.setName('logchannel')
         .setDescription('Set a dedicated log channel for anti-spam actions.')
         .addChannelOption(opt =>
           opt.setName('channel').setDescription('Channel for spam logs. Leave blank for default mod-log.').setRequired(false)
         )
    )

    .addSubcommand(sub =>
      sub.setName('invites')
         .setDescription('Toggle whether Discord invite links are flagged as spam.')
         .addBooleanOption(opt =>
           opt.setName('enabled').setDescription('true = flag invites, false = allow them.').setRequired(true)
         )
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const sub   = interaction.options.getSubcommand(false);
    const group = interaction.options.getSubcommandGroup(false);
    const guildId = interaction.guildId || interaction.guild?.id;

    if (!guildId) {
      return interaction.editReply({
        embeds: [simple('❌  Server Required', 'This command can only be used inside a server where F.R.I.D.A.Y is a member.')],
      });
    }

    const settings = await ProtectionSettings.forGuild(guildId);

    // ── enable / disable / status ─────────────────────────
    if (sub === 'enable') {
      settings.antiSpam.enabled = true;
      await settings.save();
      antiSpamService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [simple('✅  Anti-Spam Enabled', 'Messages in this server are now monitored for spam.')] });
    }

    if (sub === 'disable') {
      settings.antiSpam.enabled = false;
      await settings.save();
      antiSpamService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [simple('⚠️  Anti-Spam Disabled', 'Spam monitoring has been turned off.')] });
    }

    if (sub === 'status') {
      return interaction.editReply({ embeds: [buildStatusEmbed(settings.antiSpam)] });
    }

    // ── threshold ─────────────────────────────────────────
    if (sub === 'threshold') {
      const type    = interaction.options.getString('type');
      const value   = interaction.options.getInteger('value');
      const windowS = interaction.options.getInteger('window_seconds');

      if (WINDOWED_THRESHOLDS.includes(type)) {
        // This threshold has a count + window.
        settings.set(`antiSpam.thresholds.${type}`, {
          count:  value,
          window: (windowS ?? 10) * 1000,
        });
      } else {
        // Per-message numeric threshold (no window).
        settings.set(`antiSpam.thresholds.${type}`, value);
      }

      await settings.save();
      antiSpamService.invalidateCache(guildId);
      return interaction.editReply({
        embeds: [simple(
          '✅  Threshold Updated',
          `**${type}** → ${value}${WINDOWED_THRESHOLDS.includes(type) ? ` per ${windowS ?? 10}s` : ' per message'}.`
        )],
      });
    }

    // ── whitelist add / remove ────────────────────────────
    if (group === 'whitelist') {
      const target = interaction.options.getUser('user');
      const list   = settings.antiSpam.whitelist ?? [];
      const has    = list.includes(target.id);

      if (sub === 'add') {
        if (has) return interaction.editReply({ embeds: [simple('Already Whitelisted', `<@${target.id}> is already exempt from anti-spam.`)] });
        settings.antiSpam.whitelist = [...list, target.id];
        await settings.save();
        antiSpamService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [simple('✅  Whitelisted', `<@${target.id}> will bypass anti-spam checks.`)] });
      }

      if (sub === 'remove') {
        if (!has) return interaction.editReply({ embeds: [simple('Not Found', `<@${target.id}> is not on the whitelist.`)] });
        settings.antiSpam.whitelist = list.filter(id => id !== target.id);
        await settings.save();
        antiSpamService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [simple('✅  Removed', `<@${target.id}> has been removed from the whitelist.`)] });
      }
    }

    // ── exempt channel / role (toggle) ────────────────────
    if (group === 'exempt') {
      if (sub === 'channel') {
        const channel  = interaction.options.getChannel('channel');
        const list     = settings.antiSpam.exemptChannels ?? [];
        const exists   = list.includes(channel.id);
        settings.antiSpam.exemptChannels = exists
          ? list.filter(id => id !== channel.id)
          : [...list, channel.id];
        await settings.save();
        antiSpamService.invalidateCache(guildId);
        return interaction.editReply({
          embeds: [simple(
            `✅  Channel ${exists ? 'Un-exempted' : 'Exempted'}`,
            `${channel} is ${exists ? 'no longer' : 'now'} exempt from anti-spam checks.`
          )],
        });
      }

      if (sub === 'role') {
        const role  = interaction.options.getRole('role');
        const list  = settings.antiSpam.exemptRoles ?? [];
        const exists = list.includes(role.id);
        settings.antiSpam.exemptRoles = exists
          ? list.filter(id => id !== role.id)
          : [...list, role.id];
        await settings.save();
        antiSpamService.invalidateCache(guildId);
        return interaction.editReply({
          embeds: [simple(
            `✅  Role ${exists ? 'Un-exempted' : 'Exempted'}`,
            `Members with **${role.name}** are ${exists ? 'no longer' : 'now'} exempt from spam checks.`
          )],
        });
      }
    }

    // ── logchannel ────────────────────────────────────────
    if (sub === 'logchannel') {
      const ch = interaction.options.getChannel('channel');
      settings.antiSpam.logChannelId = ch?.id ?? null;
      await settings.save();
      return interaction.editReply({
        embeds: [simple(
          '✅  Log Channel Set',
          ch ? `Anti-spam logs will post to ${ch}.` : 'Using the default mod-log channel.'
        )],
      });
    }

    // ── invites toggle ────────────────────────────────────
    if (sub === 'invites') {
      const enabled = interaction.options.getBoolean('enabled');
      settings.set('antiSpam.thresholds.inviteLinks', enabled);
      await settings.save();
      antiSpamService.invalidateCache(guildId);
      return interaction.editReply({
        embeds: [simple(
          `✅  Invite Link Detection ${enabled ? 'Enabled' : 'Disabled'}`,
          enabled
            ? 'Discord invite links in messages will now trigger anti-spam.'
            : 'Users may now post Discord invite links freely.'
        )],
      });
    }
  },
};

function simple(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY).setTitle(title).setDescription(description)
    .setTimestamp().setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Spam' });
}

function buildStatusEmbed(config) {
  const t   = config.thresholds ?? {};
  const wl  = config.whitelist ?? [];
  const ec  = config.exemptChannels ?? [];
  const er  = config.exemptRoles ?? [];

  return new EmbedBuilder()
    .setColor(config.enabled ? COLORS.SUCCESS : COLORS.DANGER)
    .setTitle(`🚫  Anti-Spam Status — ${config.enabled ? 'ENABLED' : 'DISABLED'}`)
    .addFields(
      { name: 'Message Rate',    value: `${t.messageRate?.count ?? 7} msgs / ${(t.messageRate?.window ?? 5000) / 1000}s`, inline: true },
      { name: 'Duplicates',      value: `${t.duplicates?.count ?? 3} in ${(t.duplicates?.window ?? 10000) / 1000}s`,     inline: true },
      { name: 'Mentions/Msg',    value: `${t.mentionsPerMsg ?? 5}`,                                                        inline: true },
      { name: 'Emoji/Msg',       value: `${t.emojisPerMsg ?? 15}`,                                                        inline: true },
      { name: 'Links/Msg',       value: `${t.linksPerMsg ?? 3}`,                                                          inline: true },
      { name: 'Newlines/Msg',    value: `${t.newlinesPerMsg ?? 10}`,                                                      inline: true },
      { name: 'Char Repeat',     value: `${t.charRepeat ?? 20}`,                                                          inline: true },
      { name: 'Invite Links',    value: t.inviteLinks ? '🔴 Blocked' : '🟢 Allowed',                                     inline: true },
      { name: 'Whitelist',       value: wl.length ? wl.map(id => `<@${id}>`).join(', ') : 'None',                         inline: false },
      { name: 'Exempt Channels', value: ec.length ? ec.map(id => `<#${id}>`).join(', ') : 'None',                         inline: false },
      { name: 'Exempt Roles',    value: er.length ? er.map(id => `<@&${id}>`).join(', ') : 'None',                        inline: false },
    )
    .setTimestamp().setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Spam' });
}