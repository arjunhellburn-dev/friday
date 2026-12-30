// ─────────────────────────────────────────────────────────────
//  src/commands/protection/antilink.js  —  /antilink command
//
//  The admin interface for F.R.I.D.A.Y's URL detection system.
//
//  SUBCOMMAND TREE
//  ───────────────
//  /antilink enable                        — turn the system on
//  /antilink disable                       — turn the system off
//  /antilink status                        — show full config summary
//  /antilink mode <all|whitelist|blacklist> — choose the operating mode
//  /antilink punishment <type> [minutes]   — set action for violations
//  /antilink notify <true|false>           — toggle DMs to violators
//  /antilink embeds <true|false>           — toggle embed URL inspection
//  /antilink logchannel [channel]          — set dedicated log channel
//
//  /antilink allow add    <domain>         — add to allowed-domains list
//  /antilink allow remove <domain>         — remove from allowed list
//  /antilink allow list                    — show allowed-domains list
//
//  /antilink block add    <domain>         — add to blocked-domains list
//  /antilink block remove <domain>         — remove from blocked list
//  /antilink block list                    — show blocked-domains list
//
//  /antilink whitelist add    <user>       — whitelist a user
//  /antilink whitelist remove <user>       — un-whitelist a user
//
//  /antilink exempt channel <channel>      — toggle channel exemption
//  /antilink exempt role    <role>         — toggle role exemption
//
//  DESIGN NOTE — why separate 'allow' and 'block' subcommand groups?
//  ──────────────────────────────────────────────────────────────────
//  A single "/antilink domain add <domain> <type>" command would
//  require the moderator to remember whether they're in whitelist
//  or blacklist mode and type the mode flag every time.  The
//  separate groups make intent explicit at the command name level:
//  "/antilink allow add youtube.com" is unambiguous regardless of
//  which mode the server is currently in.  The list is stored in
//  the database for both modes simultaneously, so if an admin
//  switches from whitelist to blacklist mode, their configured
//  domains are still there.
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
} = require('discord.js');
const ProtectionSettings = require('../../models/ProtectionSettings');
const antiLinkService    = require('../../services/antiLinkService');
const { COLORS }         = require('../../utils/embedBuilder');

// ── Domain validation helper ───────────────────────────────────
// Basic check to prevent obviously malformed entries going into
// the DB.  We don't need full RFC compliance here — just catch
// common mistakes like accidentally typing "https://youtube.com"
// when the field expects "youtube.com".
function validateDomain(raw) {
  const stripped = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')  // strip accidental protocol
    .replace(/\/.*$/,         '')  // strip path
    .replace(/^www\./i,       ''); // normalise www.

  // Must contain at least one dot and only valid hostname chars.
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(stripped) || !stripped.includes('.')) {
    return { valid: false, normalised: null };
  }
  return { valid: true, normalised: stripped };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antilink')
    .setDescription('🔗  Configure the Anti-Link URL filtering system.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)

    // ── Top-level toggle / info subcommands ─────────────────
    .addSubcommand(sub =>
      sub.setName('enable').setDescription('Enable URL filtering in this server.')
    )
    .addSubcommand(sub =>
      sub.setName('disable').setDescription('Disable URL filtering in this server.')
    )
    .addSubcommand(sub =>
      sub.setName('status').setDescription('Show the current anti-link configuration.')
    )

    // ── Mode selection ────────────────────────────────────────
    .addSubcommand(sub =>
      sub.setName('mode')
         .setDescription('Choose how URLs are evaluated.')
         .addStringOption(opt =>
           opt.setName('mode')
              .setDescription('The operating mode.')
              .setRequired(true)
              .addChoices(
                { name: '🚫  all — block every link (strictest)',             value: 'all'       },
                { name: '✅  whitelist — allow only approved domains',        value: 'whitelist' },
                { name: '🔴  blacklist — block only specific domains',        value: 'blacklist' },
              )
         )
    )

    // ── Punishment ────────────────────────────────────────────
    .addSubcommand(sub =>
      sub.setName('punishment')
         .setDescription('Set what happens to a member who posts a blocked link.')
         .addStringOption(opt =>
           opt.setName('type')
              .setDescription('The action to take after deleting the message.')
              .setRequired(true)
              .addChoices(
                { name: '🗑️  delete_only — silent removal, no infraction',   value: 'delete_only' },
                { name: '⚠️  warn — delete + warning infraction',            value: 'warn'        },
                { name: '🔇  mute — delete + timeout',                       value: 'mute'        },
                { name: '👢  kick — delete + remove from server',            value: 'kick'        },
                { name: '🔨  ban — delete + permanent ban',                  value: 'ban'         },
              )
         )
         .addIntegerOption(opt =>
           opt.setName('mute_minutes')
              .setDescription('Mute duration in minutes (only applies when type is "mute").')
              .setRequired(false)
              .setMinValue(1)
              .setMaxValue(40_320) // 28 days in minutes
         )
    )

    // ── User notification toggle ──────────────────────────────
    .addSubcommand(sub =>
      sub.setName('notify')
         .setDescription('Toggle whether the bot DMs users when their link is removed.')
         .addBooleanOption(opt =>
           opt.setName('enabled')
              .setDescription('true = DM the user with an explanation, false = silent removal.')
              .setRequired(true)
         )
    )

    // ── Embed inspection toggle ───────────────────────────────
    .addSubcommand(sub =>
      sub.setName('embeds')
         .setDescription('Toggle whether Discord link-preview embeds are also inspected.')
         .addBooleanOption(opt =>
           opt.setName('enabled')
              .setDescription('true = inspect embed URLs, false = text content only.')
              .setRequired(true)
         )
    )

    // ── Log channel ───────────────────────────────────────────
    .addSubcommand(sub =>
      sub.setName('logchannel')
         .setDescription('Set a dedicated channel for anti-link logs.')
         .addChannelOption(opt =>
           opt.setName('channel')
              .setDescription('The channel for logs. Leave blank to use the server\'s default mod-log.')
              .setRequired(false)
              .addChannelTypes(ChannelType.GuildText)
         )
    )

    // ── Allow-list management ─────────────────────────────────
    .addSubcommandGroup(group =>
      group.setName('allow')
           .setDescription('Manage the list of always-permitted domains (used in whitelist mode).')
           .addSubcommand(sub =>
             sub.setName('add')
                .setDescription('Permit a domain. Subdomains are automatically included.')
                .addStringOption(opt =>
                  opt.setName('domain')
                     .setDescription('Domain to allow, e.g. "youtube.com" or "discord.com".')
                     .setRequired(true)
                )
           )
           .addSubcommand(sub =>
             sub.setName('remove')
                .setDescription('Remove a domain from the allow-list.')
                .addStringOption(opt =>
                  opt.setName('domain')
                     .setDescription('Domain to remove.')
                     .setRequired(true)
                )
           )
           .addSubcommand(sub =>
             sub.setName('list').setDescription('Show all currently allowed domains.')
           )
    )

    // ── Block-list management ─────────────────────────────────
    .addSubcommandGroup(group =>
      group.setName('block')
           .setDescription('Manage the list of always-blocked domains (used in blacklist mode).')
           .addSubcommand(sub =>
             sub.setName('add')
                .setDescription('Block a domain. Subdomains are automatically included.')
                .addStringOption(opt =>
                  opt.setName('domain')
                     .setDescription('Domain to block, e.g. "scam-site.com".')
                     .setRequired(true)
                )
           )
           .addSubcommand(sub =>
             sub.setName('remove')
                .setDescription('Remove a domain from the block-list.')
                .addStringOption(opt =>
                  opt.setName('domain')
                     .setDescription('Domain to remove.')
                     .setRequired(true)
                )
           )
           .addSubcommand(sub =>
             sub.setName('list').setDescription('Show all currently blocked domains.')
           )
    )

    // ── User whitelist ────────────────────────────────────────
    .addSubcommandGroup(group =>
      group.setName('whitelist')
           .setDescription('Manage users who are completely exempt from link filtering.')
           .addSubcommand(sub =>
             sub.setName('add')
                .setDescription('Exempt a user from link checks.')
                .addUserOption(opt =>
                  opt.setName('user').setDescription('User to trust.').setRequired(true)
                )
           )
           .addSubcommand(sub =>
             sub.setName('remove')
                .setDescription('Remove a user\'s link exemption.')
                .addUserOption(opt =>
                  opt.setName('user').setDescription('User to remove.').setRequired(true)
                )
           )
    )

    // ── Channel / role exemptions ─────────────────────────────
    .addSubcommandGroup(group =>
      group.setName('exempt')
           .setDescription('Toggle channel or role exemptions from link filtering.')
           .addSubcommand(sub =>
             sub.setName('channel')
                .setDescription('Toggle a channel\'s exemption (e.g. a #resources channel).')
                .addChannelOption(opt =>
                  opt.setName('channel')
                     .setDescription('Channel to toggle.')
                     .setRequired(true)
                     .addChannelTypes(ChannelType.GuildText, ChannelType.GuildForum)
                )
           )
           .addSubcommand(sub =>
             sub.setName('role')
                .setDescription('Toggle a role\'s exemption (all members with this role may post links).')
                .addRoleOption(opt =>
                  opt.setName('role').setDescription('Role to toggle.').setRequired(true)
                )
           )
    ),

  // ════════════════════════════════════════════════════════════
  //  EXECUTOR
  // ════════════════════════════════════════════════════════════
  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const sub   = interaction.options.getSubcommand(false);
    const group = interaction.options.getSubcommandGroup(false);
    const guild = interaction.guild;
    const guildId = interaction.guildId || guild?.id;

    if (!guildId) {
      return interaction.editReply({ embeds: [
        info('❌  Server Required', 'This command can only be used inside a server where F.R.I.D.A.Y is a member.', COLORS.ERROR),
      ] });
    }

    const settings = await ProtectionSettings.forGuild(guildId);

    // ── enable ─────────────────────────────────────────────
    if (sub === 'enable') {
      settings.antiLink.enabled = true;
      await settings.save();
      antiLinkService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [
        info('✅  Anti-Link Enabled',
          `URL filtering is now **active** in **${guild?.name || 'this server'}**.\n\n` +
          `Current mode: **${settings.antiLink.mode}**\n` +
          (settings.antiLink.mode === 'all'
            ? 'All links will be blocked. Use `/antilink mode whitelist` to allow specific domains.'
            : settings.antiLink.mode === 'whitelist'
            ? 'Only domains in `/antilink allow list` are permitted.'
            : 'Domains in `/antilink block list` are blocked; all other links are permitted.'
          )
        ),
      ]});
    }

    // ── disable ────────────────────────────────────────────
    if (sub === 'disable') {
      settings.antiLink.enabled = false;
      await settings.save();
      antiLinkService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [
        info('⚠️  Anti-Link Disabled', 'URL filtering has been turned off. All links are now permitted.'),
      ]});
    }

    // ── status ─────────────────────────────────────────────
    if (sub === 'status') {
      return interaction.editReply({ embeds: [buildStatusEmbed(settings.antiLink, guild)] });
    }

    // ── mode ───────────────────────────────────────────────
    if (sub === 'mode') {
      const mode = interaction.options.getString('mode');
      settings.antiLink.mode = mode;
      await settings.save();
      antiLinkService.invalidateCache(guildId);

      const modeExplanations = {
        all:       '**All** links will be blocked regardless of domain.',
        whitelist: 'Only links from domains in `/antilink allow list` are permitted. All others are blocked.',
        blacklist: 'Only links from domains in `/antilink block list` are blocked. All others are permitted.',
      };

      return interaction.editReply({ embeds: [
        info(`✅  Mode set to: ${mode.toUpperCase()}`, modeExplanations[mode]),
      ]});
    }

    // ── punishment ─────────────────────────────────────────
    if (sub === 'punishment') {
      const type    = interaction.options.getString('type');
      const minutes = interaction.options.getInteger('mute_minutes');

      settings.antiLink.punishment = type;
      if (type === 'mute' && minutes) {
        settings.antiLink.muteDuration = minutes * 60_000;
      }
      await settings.save();
      antiLinkService.invalidateCache(guildId);

      const punishLabels = {
        delete_only: '🗑️ Delete Only (no infraction)',
        warn:        '⚠️ Warn',
        mute:        `🔇 Mute${minutes ? ` (${minutes} minutes)` : ''}`,
        kick:        '👢 Kick',
        ban:         '🔨 Ban',
      };

      return interaction.editReply({ embeds: [
        info('✅  Punishment Updated',
          `When a blocked link is posted: **${punishLabels[type] ?? type}**.\n\n` +
          (type === 'delete_only'
            ? 'The message will be silently deleted without creating an infraction record.'
            : `The message will be deleted and the member will receive a **${type}**.`)
        ),
      ]});
    }

    // ── notify ─────────────────────────────────────────────
    if (sub === 'notify') {
      const enabled = interaction.options.getBoolean('enabled');
      settings.antiLink.notifyUser = enabled;
      await settings.save();
      antiLinkService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [
        info(
          `✅  User Notifications ${enabled ? 'Enabled' : 'Disabled'}`,
          enabled
            ? 'Members will receive a DM explaining why their message was removed and what the server policy is.'
            : 'Link removals will be silent — members will not be notified via DM.',
        ),
      ]});
    }

    // ── embeds ─────────────────────────────────────────────
    if (sub === 'embeds') {
      const enabled = interaction.options.getBoolean('enabled');
      settings.antiLink.checkEmbeds = enabled;
      await settings.save();
      antiLinkService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [
        info(
          `✅  Embed Inspection ${enabled ? 'Enabled' : 'Disabled'}`,
          enabled
            ? 'Discord link-preview cards (embeds) will also be inspected for blocked URLs.'
            : 'Only the raw message text will be scanned. Embed URLs are not checked.',
        ),
      ]});
    }

    // ── logchannel ─────────────────────────────────────────
    if (sub === 'logchannel') {
      const channel = interaction.options.getChannel('channel');
      settings.antiLink.logChannelId = channel?.id ?? null;
      await settings.save();
      return interaction.editReply({ embeds: [
        info(
          '✅  Log Channel Updated',
          channel
            ? `Anti-link violations will be logged to ${channel}.`
            : 'Anti-link violations will use the server\'s default mod-log channel.',
        ),
      ]});
    }

    // ── allow add / remove / list ─────────────────────────
    if (group === 'allow') {
      if (sub === 'add') {
        const raw = interaction.options.getString('domain');
        const { valid, normalised } = validateDomain(raw);
        if (!valid) {
          return interaction.editReply({ embeds: [err(`\`${raw}\` is not a valid domain name. Provide just the domain, e.g. \`youtube.com\` — no protocol, no path.`)] });
        }
        if (settings.antiLink.allowedDomains.includes(normalised)) {
          return interaction.editReply({ embeds: [info('Already Listed', `\`${normalised}\` is already in the allow-list.`)] });
        }
        settings.antiLink.allowedDomains.push(normalised);
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info('✅  Domain Allowed',
            `\`${normalised}\` has been added to the allow-list.\n\nSubdomains are automatically included — \`www.${normalised}\`, \`m.${normalised}\` etc. are all permitted.`
          ),
        ]});
      }

      if (sub === 'remove') {
        const raw = interaction.options.getString('domain');
        const { normalised } = validateDomain(raw);
        const before = settings.antiLink.allowedDomains.length;
        settings.antiLink.allowedDomains = settings.antiLink.allowedDomains.filter(d => d !== normalised);
        if (settings.antiLink.allowedDomains.length === before) {
          return interaction.editReply({ embeds: [err(`\`${normalised ?? raw}\` was not found in the allow-list.`)] });
        }
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [info('✅  Domain Removed', `\`${normalised}\` has been removed from the allow-list.`)] });
      }

      if (sub === 'list') {
        return interaction.editReply({ embeds: [domainListEmbed('Allowed Domains', settings.antiLink.allowedDomains, '✅', 'whitelist', 0x57F287)] });
      }
    }

    // ── block add / remove / list ─────────────────────────
    if (group === 'block') {
      if (sub === 'add') {
        const raw = interaction.options.getString('domain');
        const { valid, normalised } = validateDomain(raw);
        if (!valid) {
          return interaction.editReply({ embeds: [err(`\`${raw}\` is not a valid domain name. Provide just the domain without protocol or path.`)] });
        }
        if (settings.antiLink.blockedDomains.includes(normalised)) {
          return interaction.editReply({ embeds: [info('Already Listed', `\`${normalised}\` is already in the block-list.`)] });
        }
        settings.antiLink.blockedDomains.push(normalised);
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info('🔴  Domain Blocked',
            `\`${normalised}\` has been added to the block-list.\n\nSubdomains are automatically included — \`www.${normalised}\`, \`sub.${normalised}\` etc. are all blocked.`
          ),
        ]});
      }

      if (sub === 'remove') {
        const raw = interaction.options.getString('domain');
        const { normalised } = validateDomain(raw);
        const before = settings.antiLink.blockedDomains.length;
        settings.antiLink.blockedDomains = settings.antiLink.blockedDomains.filter(d => d !== normalised);
        if (settings.antiLink.blockedDomains.length === before) {
          return interaction.editReply({ embeds: [err(`\`${normalised ?? raw}\` was not found in the block-list.`)] });
        }
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [info('✅  Domain Unblocked', `\`${normalised}\` has been removed from the block-list.`)] });
      }

      if (sub === 'list') {
        return interaction.editReply({ embeds: [domainListEmbed('Blocked Domains', settings.antiLink.blockedDomains, '🔴', 'blacklist', 0xED4245)] });
      }
    }

    // ── whitelist add / remove ────────────────────────────
    if (group === 'whitelist') {
      const target = interaction.options.getUser('user');
      const list   = settings.antiLink.whitelist ?? [];

      if (sub === 'add') {
        if (list.includes(target.id)) {
          return interaction.editReply({ embeds: [info('Already Exempt', `<@${target.id}> is already on the anti-link whitelist.`)] });
        }
        settings.antiLink.whitelist = [...list, target.id];
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info('✅  User Whitelisted', `<@${target.id}> can now post any links without triggering the filter.`),
        ]});
      }

      if (sub === 'remove') {
        if (!list.includes(target.id)) {
          return interaction.editReply({ embeds: [err(`<@${target.id}> is not on the whitelist.`)] });
        }
        settings.antiLink.whitelist = list.filter(id => id !== target.id);
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info('✅  Whitelist Removed', `<@${target.id}> will now have their links checked.`),
        ]});
      }
    }

    // ── exempt channel / role ─────────────────────────────
    if (group === 'exempt') {
      if (sub === 'channel') {
        const channel = interaction.options.getChannel('channel');
        const list    = settings.antiLink.exemptChannels ?? [];
        const isNow   = list.includes(channel.id);
        settings.antiLink.exemptChannels = isNow
          ? list.filter(id => id !== channel.id)
          : [...list, channel.id];
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info(
            `✅  Channel ${isNow ? 'Un-exempted' : 'Exempted'}`,
            `${channel} is ${isNow ? 'no longer' : 'now'} exempt from link filtering.` +
            (!isNow ? '\n\nThis is useful for channels like `#resources` or `#links` where sharing URLs is the whole point.' : ''),
          ),
        ]});
      }

      if (sub === 'role') {
        const role  = interaction.options.getRole('role');
        const list  = settings.antiLink.exemptRoles ?? [];
        const isNow = list.includes(role.id);
        settings.antiLink.exemptRoles = isNow
          ? list.filter(id => id !== role.id)
          : [...list, role.id];
        await settings.save();
        antiLinkService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [
          info(
            `✅  Role ${isNow ? 'Un-exempted' : 'Exempted'}`,
            `Members with **${role.name}** are ${isNow ? 'no longer' : 'now'} exempt from link filtering.` +
            (!isNow ? '\n\nThis is a good way to give trusted members or verified accounts the ability to share links.' : ''),
          ),
        ]});
      }
    }
  },
};

// ══════════════════════════════════════════════════════════════
//  LOCAL EMBED BUILDERS
// ══════════════════════════════════════════════════════════════

function info(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Link' });
}

function err(description) {
  return new EmbedBuilder()
    .setColor(COLORS.DANGER)
    .setTitle('❌  Error')
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Link' });
}

function domainListEmbed(title, domains, emoji, mode, color) {
  const body = domains.length
    ? domains.map((d, i) => `\`${(i + 1).toString().padStart(2)}\`  ${emoji}  \`${d}\``).join('\n')
    : '*No domains configured yet.*';

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(`🔗  ${title}  (${domains.length} entries)`)
    .setDescription(body.slice(0, 3900)) // stay under Discord's embed limit
    .setFooter({ text: `F.R.I.D.A.Y  •  Anti-Link  •  Used in ${mode} mode` })
    .setTimestamp();
}

function buildStatusEmbed(config, guild) {
  const modeColors = { all: COLORS.DANGER, whitelist: COLORS.WARNING, blacklist: 0xEB459E };
  const modeEmojis = { all: '🚫', whitelist: '✅', blacklist: '🔴' };

  const punishLabels = {
    delete_only: '🗑️ Delete Only',
    warn:  '⚠️ Warn',
    mute:  `🔇 Mute (${Math.round((config.muteDuration ?? 600_000) / 60_000)} min)`,
    kick:  '👢 Kick',
    ban:   '🔨 Ban',
  };

  return new EmbedBuilder()
    .setColor(config.enabled ? (modeColors[config.mode] ?? COLORS.PRIMARY) : COLORS.DARK)
    .setTitle(`🔗  Anti-Link Status — ${config.enabled ? 'ENABLED' : 'DISABLED'}`)
    .addFields(
      {
        name:   '⚙️  Mode',
        value:  `${modeEmojis[config.mode] ?? '?'}  **${(config.mode ?? 'all').toUpperCase()}**\n` + {
          all:       'Every link is blocked.',
          whitelist: `Only approved domains allowed. (${config.allowedDomains?.length ?? 0} configured)`,
          blacklist: `Specific domains blocked. (${config.blockedDomains?.length ?? 0} configured)`,
        }[config.mode ?? 'all'],
        inline: false,
      },
      { name: '⚡  Punishment',       value: punishLabels[config.punishment ?? 'delete_only'] ?? config.punishment, inline: true },
      { name: '💬  Notify User',      value: config.notifyUser    ? '✅ Yes' : '❌ No', inline: true },
      { name: '🃏  Check Embeds',     value: config.checkEmbeds   ? '✅ Yes' : '❌ No', inline: true },
      { name: '📋  Log Channel',      value: config.logChannelId  ? `<#${config.logChannelId}>` : 'Default mod-log', inline: true },
      { name: '👤  User Whitelist',   value: `${config.whitelist?.length ?? 0} user(s)`,    inline: true },
      { name: '📌  Exempt Channels',  value: `${config.exemptChannels?.length ?? 0} channel(s)`, inline: true },
      { name: '🏷️  Exempt Roles',     value: `${config.exemptRoles?.length ?? 0} role(s)`, inline: true },
    )
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Link  •  /antilink allow list  •  /antilink block list' });
}