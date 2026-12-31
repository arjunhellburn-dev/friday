// ─────────────────────────────────────────────────────────────
//  src/commands/protection/blacklist.js  —  /blacklist command
//
//  Admin interface for the word blacklist system.  This command
//  is the most content-rich of the three protection commands
//  because the blacklist is an open-ended list that grows over
//  time — moderators need good add/remove/list ergonomics.
//
//  IMPORTANT — Security consideration for 'regex' type:
//  Regular expressions are computationally powerful tools, and
//  a malformed one (e.g. /(a+)+$/) can cause catastrophic
//  backtracking that hangs the Node.js process.  This command
//  restricts 'regex' type to Administrator-only by design.
//  If you ever build a web dashboard that lets non-admins add
//  patterns, use only 'exact', 'contains', and 'wildcard' types
//  for their submissions, or run the regex in a worker thread
//  with a timeout.
//
//  SUBCOMMAND STRUCTURE:
//    /blacklist enable
//    /blacklist disable
//    /blacklist status
//    /blacklist add <pattern> [type] [severity] [mute_minutes]
//    /blacklist remove <pattern_id>
//    /blacklist list [page]
//    /blacklist whitelist add/remove <user>
//    /blacklist exempt channel/role <target>
//    /blacklist logchannel <channel>
//    /blacklist deletemessages <true|false>
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
} = require('discord.js');
const ProtectionSettings  = require('../../models/ProtectionSettings');
const { COLORS }          = require('../../utils/embedBuilder');
const wordBlacklistService = require('../../services/wordBlacklistService');

// Items per page for /blacklist list pagination.
const PAGE_SIZE = 8;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('🔇  Configure the Word Blacklist content filter.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)

    .addSubcommand(sub => sub.setName('enable').setDescription('Enable the word blacklist filter.'))
    .addSubcommand(sub => sub.setName('disable').setDescription('Disable the word blacklist filter.'))
    .addSubcommand(sub => sub.setName('status').setDescription('Show the blacklist configuration summary.'))

    .addSubcommand(sub =>
      sub.setName('add')
         .setDescription('Add a word or pattern to the blacklist.')
         .addStringOption(opt =>
           opt.setName('pattern')
              .setDescription('The word, phrase, wildcard (*/?), or regex to block.')
              .setRequired(true)
              .setMaxLength(200)
         )
         .addStringOption(opt =>
           opt.setName('type')
              .setDescription('How the pattern is matched (default: contains).')
              .setRequired(false)
              .addChoices(
                { name: 'contains — matches anywhere (default)',  value: 'contains' },
                { name: 'exact — whole word match only',          value: 'exact'    },
                { name: 'wildcard — use * and ? globs',           value: 'wildcard' },
                { name: 'regex — full regular expression',        value: 'regex'    },
              )
         )
         .addStringOption(opt =>
           opt.setName('severity')
              .setDescription('What punishment to apply when the pattern is matched (default: warn).')
              .setRequired(false)
              .addChoices(
                { name: '⚠️  warn',  value: 'warn' },
                { name: '🔇 mute',  value: 'mute' },
                { name: '👢 kick',  value: 'kick' },
                { name: '🔨 ban',   value: 'ban'  },
              )
         )
         .addIntegerOption(opt =>
           opt.setName('mute_minutes')
              .setDescription('Duration of the mute (only applies when severity = mute). Default: 10 min.')
              .setRequired(false)
              .setMinValue(1)
              .setMaxValue(40320) // 28 days in minutes
         )
         .addStringOption(opt =>
           opt.setName('reason')
              .setDescription('Custom reason to log when this pattern is matched.')
              .setRequired(false)
              .setMaxLength(200)
         )
    )

    .addSubcommand(sub =>
      sub.setName('remove')
         .setDescription('Remove a pattern from the blacklist by its ID.')
         .addStringOption(opt =>
           opt.setName('id')
              .setDescription('The MongoDB _id shown in /blacklist list.')
              .setRequired(true)
         )
    )

    .addSubcommand(sub =>
      sub.setName('list')
         .setDescription('View all blacklisted patterns.')
         .addIntegerOption(opt =>
           opt.setName('page')
              .setDescription('Page number (default: 1).')
              .setRequired(false)
              .setMinValue(1)
         )
    )

    .addSubcommandGroup(group =>
      group.setName('whitelist').setDescription('Users who bypass the word blacklist.')
        .addSubcommand(sub =>
          sub.setName('add')
             .addUserOption(opt => opt.setName('user').setDescription('User to whitelist.').setRequired(true))
             .setDescription('Whitelist a user.')
        )
        .addSubcommand(sub =>
          sub.setName('remove')
             .addUserOption(opt => opt.setName('user').setDescription('User to remove.').setRequired(true))
             .setDescription('Remove a user from the whitelist.')
        )
    )

    .addSubcommandGroup(group =>
      group.setName('exempt').setDescription('Channels/roles exempt from word filter.')
        .addSubcommand(sub =>
          sub.setName('channel')
             .setDescription('Toggle a channel exemption.')
             .addChannelOption(opt =>
               opt.setName('channel').setDescription('Channel to toggle.').setRequired(true)
                  .addChannelTypes(ChannelType.GuildText, ChannelType.GuildForum)
             )
        )
        .addSubcommand(sub =>
          sub.setName('role')
             .setDescription('Toggle a role exemption.')
             .addRoleOption(opt => opt.setName('role').setDescription('Role to toggle.').setRequired(true))
        )
    )

    .addSubcommand(sub =>
      sub.setName('logchannel')
         .setDescription('Set a dedicated log channel for blacklist violations.')
         .addChannelOption(opt =>
           opt.setName('channel').setDescription('Log channel. Leave blank for default mod-log.').setRequired(false)
         )
    )

    .addSubcommand(sub =>
      sub.setName('deletemessages')
         .setDescription('Toggle whether matching messages are automatically deleted.')
         .addBooleanOption(opt =>
           opt.setName('enabled').setDescription('true = delete, false = keep message.').setRequired(true)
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
      settings.wordBlacklist.enabled = true;
      await settings.save();
      wordBlacklistService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [simple('✅  Word Blacklist Enabled', `The content filter is now active. ${settings.wordBlacklist.words.length} pattern(s) loaded.`)] });
    }

    if (sub === 'disable') {
      settings.wordBlacklist.enabled = false;
      await settings.save();
      wordBlacklistService.invalidateCache(guildId);
      return interaction.editReply({ embeds: [simple('⚠️  Word Blacklist Disabled', 'The content filter has been turned off.')] });
    }

    if (sub === 'status') {
      return interaction.editReply({ embeds: [buildStatusEmbed(settings.wordBlacklist)] });
    }

    // ── /blacklist add ────────────────────────────────────
    if (sub === 'add' && !group) {
      const pattern     = interaction.options.getString('pattern');
      const type        = interaction.options.getString('type')        ?? 'contains';
      const severity    = interaction.options.getString('severity')    ?? 'warn';
      const muteMins    = interaction.options.getInteger('mute_minutes') ?? 10;
      const reason      = interaction.options.getString('reason')      ?? null;

      // Validate regex patterns before saving — a bad regex should
      // fail here with a clear error rather than silently crashing
      // the detection service on the next message.
      if (type === 'regex') {
        // Only Administrators can add regex patterns (declared in
        // permission checks above, but we double-check here).
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.editReply({
            embeds: [simple('Permission Denied', 'Only Administrators can add `regex` type patterns due to their power and potential for harm.')],
          });
        }
        try {
          new RegExp(pattern); // throws on invalid regex
        } catch (err) {
          return interaction.editReply({
            embeds: [simple('Invalid Regex', `The pattern \`${pattern}\` is not valid regex:\n\`${err.message}\``)],
          });
        }
      }

      // Check for duplicate pattern (same pattern + type combination).
      const alreadyExists = settings.wordBlacklist.words.some(
        w => w.pattern === pattern && w.type === type
      );
      if (alreadyExists) {
        return interaction.editReply({
          embeds: [simple('Already Exists', `A \`${type}\` pattern for \`${pattern}\` is already in the blacklist.`)],
        });
      }

      // Add the new pattern entry.
      settings.wordBlacklist.words.push({
        pattern,
        type,
        severity,
        muteDuration: muteMins * 60_000,
        reason,
        addedBy:  interaction.user.id,
      });

      await settings.save();
      wordBlacklistService.invalidateCache(guildId);

      const severityEmoji = { warn: '⚠️', mute: '🔇', kick: '👢', ban: '🔨' };

      return interaction.editReply({
        embeds: [new EmbedBuilder()
          .setColor(COLORS.SUCCESS)
          .setTitle('✅  Pattern Added')
          .addFields(
            { name: 'Pattern',  value: `\`${pattern}\``,                                       inline: true },
            { name: 'Type',     value: type,                                                    inline: true },
            { name: 'Severity', value: `${severityEmoji[severity] ?? ''} ${severity}`,          inline: true },
            ...(severity === 'mute' ? [{ name: 'Mute Duration', value: `${muteMins} min`, inline: true }] : []),
            ...(reason ? [{ name: 'Reason', value: reason, inline: false }] : []),
          )
          .setTimestamp().setFooter({ text: 'F.R.I.D.A.Y  •  Word Blacklist' })],
      });
    }

    // ── /blacklist remove ─────────────────────────────────
    if (sub === 'remove' && !group) {
      const targetId = interaction.options.getString('id');
      const words    = settings.wordBlacklist.words;
      const entry    = words.find(w => w._id.toString() === targetId);

      if (!entry) {
        return interaction.editReply({
          embeds: [simple('Not Found', `No blacklist entry found with ID \`${targetId}\`.\nUse \`/blacklist list\` to see all entry IDs.`)],
        });
      }

      // Mongoose subdocument removal.
      entry.remove(); // marks the subdoc for deletion
      await settings.save();
      wordBlacklistService.invalidateCache(guildId);

      return interaction.editReply({
        embeds: [simple('✅  Pattern Removed', `The pattern \`${entry.pattern}\` (${entry.type}) has been removed from the blacklist.`)],
      });
    }

    // ── /blacklist list ───────────────────────────────────
    if (sub === 'list' && !group) {
      const page     = (interaction.options.getInteger('page') ?? 1) - 1;
      const words    = settings.wordBlacklist.words;
      const total    = words.length;
      const totalPgs = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const pageClamped = Math.min(page, totalPgs - 1);
      const slice    = words.slice(pageClamped * PAGE_SIZE, (pageClamped + 1) * PAGE_SIZE);

      if (total === 0) {
        return interaction.editReply({
          embeds: [simple('📋  Blacklist is Empty', 'No patterns have been added yet. Use `/blacklist add` to add one.')],
        });
      }

      const severityEmoji = { warn: '⚠️', mute: '🔇', kick: '👢', ban: '🔨' };

      const embed = new EmbedBuilder()
        .setColor(COLORS.PRIMARY)
        .setTitle(`🔇  Word Blacklist — Page ${pageClamped + 1} / ${totalPgs}  (${total} total)`)
        .setDescription(
          slice.map((w, i) => {
            const num = pageClamped * PAGE_SIZE + i + 1;
            return `**${num}.** \`${w.pattern}\`  [${w.type}]  ${severityEmoji[w.severity] ?? ''} ${w.severity}\nID: \`${w._id}\``;
          }).join('\n\n')
        )
        .setTimestamp()
        .setFooter({ text: `F.R.I.D.A.Y  •  Word Blacklist  |  Use /blacklist remove <ID> to remove` });

      return interaction.editReply({ embeds: [embed] });
    }

    // ── whitelist add / remove ────────────────────────────
    if (group === 'whitelist') {
      const target = interaction.options.getUser('user');
      const list   = settings.wordBlacklist.whitelist ?? [];
      const has    = list.includes(target.id);

      if (sub === 'add') {
        if (has) return interaction.editReply({ embeds: [simple('Already Whitelisted', `<@${target.id}> is already exempt.`)] });
        settings.wordBlacklist.whitelist = [...list, target.id];
        await settings.save();
        wordBlacklistService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [simple('✅  Whitelisted', `<@${target.id}> can now send any content without triggering the word filter.`)] });
      }

      if (sub === 'remove') {
        if (!has) return interaction.editReply({ embeds: [simple('Not Found', `<@${target.id}> is not on the whitelist.`)] });
        settings.wordBlacklist.whitelist = list.filter(id => id !== target.id);
        await settings.save();
        wordBlacklistService.invalidateCache(guildId);
        return interaction.editReply({ embeds: [simple('✅  Removed', `<@${target.id}> is no longer exempt from the word filter.`)] });
      }
    }

    // ── exempt channel / role ─────────────────────────────
    if (group === 'exempt') {
      if (sub === 'channel') {
        const channel = interaction.options.getChannel('channel');
        const list    = settings.wordBlacklist.exemptChannels ?? [];
        const exists  = list.includes(channel.id);
        settings.wordBlacklist.exemptChannels = exists
          ? list.filter(id => id !== channel.id)
          : [...list, channel.id];
        await settings.save();
        wordBlacklistService.invalidateCache(guildId);
        return interaction.editReply({
          embeds: [simple(
            `✅  Channel ${exists ? 'Un-exempted' : 'Exempted'}`,
            `${channel} is ${exists ? 'no longer' : 'now'} exempt from the word filter.`
          )],
        });
      }

      if (sub === 'role') {
        const role   = interaction.options.getRole('role');
        const list   = settings.wordBlacklist.exemptRoles ?? [];
        const exists = list.includes(role.id);
        settings.wordBlacklist.exemptRoles = exists
          ? list.filter(id => id !== role.id)
          : [...list, role.id];
        await settings.save();
        wordBlacklistService.invalidateCache(guildId);
        return interaction.editReply({
          embeds: [simple(
            `✅  Role ${exists ? 'Un-exempted' : 'Exempted'}`,
            `Members with **${role.name}** are ${exists ? 'no longer' : 'now'} exempt from the word filter.`
          )],
        });
      }
    }

    // ── logchannel ────────────────────────────────────────
    if (sub === 'logchannel') {
      const ch = interaction.options.getChannel('channel');
      settings.wordBlacklist.logChannelId = ch?.id ?? null;
      await settings.save();
      return interaction.editReply({
        embeds: [simple('✅  Log Channel Set', ch ? `Blacklist violations will log to ${ch}.` : 'Using the default mod-log channel.')],
      });
    }

    // ── deletemessages toggle ─────────────────────────────
    if (sub === 'deletemessages') {
      const enabled = interaction.options.getBoolean('enabled');
      settings.wordBlacklist.deleteMessages = enabled;
      await settings.save();
      wordBlacklistService.invalidateCache(guildId);
      return interaction.editReply({
        embeds: [simple(
          `✅  Message Deletion ${enabled ? 'Enabled' : 'Disabled'}`,
          enabled
            ? 'Matching messages will now be automatically deleted.'
            : 'Matching messages will be logged but not deleted.'
        )],
      });
    }
  },
};

function simple(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY).setTitle(title).setDescription(description)
    .setTimestamp().setFooter({ text: 'F.R.I.D.A.Y  •  Word Blacklist' });
}

function buildStatusEmbed(config) {
  const totalWords = config.words?.length ?? 0;
  const bySeverity = { warn: 0, mute: 0, kick: 0, ban: 0 };
  for (const w of config.words ?? []) {
    bySeverity[w.severity] = (bySeverity[w.severity] ?? 0) + 1;
  }

  return new EmbedBuilder()
    .setColor(config.enabled ? COLORS.SUCCESS : COLORS.DANGER)
    .setTitle(`🔇  Word Blacklist Status — ${config.enabled ? 'ENABLED' : 'DISABLED'}`)
    .addFields(
      { name: 'Total Patterns',    value: `${totalWords}`,                                                                   inline: true  },
      { name: 'Delete Messages',   value: config.deleteMessages ? '✅ Yes' : '❌ No',                                        inline: true  },
      { name: 'Log Channel',       value: config.logChannelId ? `<#${config.logChannelId}>` : 'Default mod-log',             inline: true  },
      { name: 'By Severity',       value: `⚠️ Warn: **${bySeverity.warn}**  🔇 Mute: **${bySeverity.mute}**  👢 Kick: **${bySeverity.kick}**  🔨 Ban: **${bySeverity.ban}**`, inline: false },
      { name: 'Whitelist',         value: (config.whitelist ?? []).length ? (config.whitelist).map(id => `<@${id}>`).join(', ') : 'None', inline: false },
      { name: 'Exempt Channels',   value: (config.exemptChannels ?? []).length ? (config.exemptChannels).map(id => `<#${id}>`).join(', ') : 'None', inline: false },
      { name: 'Exempt Roles',      value: (config.exemptRoles ?? []).length ? (config.exemptRoles).map(id => `<@&${id}>`).join(', ') : 'None', inline: false },
    )
    .setTimestamp().setFooter({ text: 'F.R.I.D.A.Y  •  Word Blacklist  |  Use /blacklist list to see all patterns' });
}