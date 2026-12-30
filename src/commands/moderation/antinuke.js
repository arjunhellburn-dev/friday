// ─────────────────────────────────────────────────────────────
//  src/commands/protection/antinuke.js  —  /antinuke command
//
//  Admin interface for the anti-nuke protection system.
//  All subcommands require Administrator permission —
//  this is intentional.  Only server owners and head admins
//  should be able to toggle and tune nuke protection.  If a
//  moderator could disable anti-nuke, a compromised mod
//  account could turn it off before launching an attack.
//
//  SUBCOMMAND STRUCTURE:
//    /antinuke enable
//    /antinuke disable
//    /antinuke status
//    /antinuke punishment <type>
//    /antinuke whitelist add <user>
//    /antinuke whitelist remove <user>
//    /antinuke threshold <action> <count> <window_seconds>
//    /antinuke logchannel <channel>
// ─────────────────────────────────────────────────────────────

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const ProtectionSettings = require('../../models/ProtectionSettings');
const { COLORS } = require('../../utils/embedBuilder');

// The action types users can configure thresholds for.
// Kept as a constant array so the choices list and the DB path
// stay in sync without duplication.
const THRESHOLD_ACTIONS = [
  { name: 'Channel Delete',         value: 'channelDelete'       },
  { name: 'Channel Create',         value: 'channelCreate'       },
  { name: 'Role Delete',            value: 'roleDelete'          },
  { name: 'Role Create',            value: 'roleCreate'          },
  { name: 'Mass Ban',               value: 'ban'                 },
  { name: 'Mass Kick',              value: 'kick'                },
  { name: 'Webhook Create',         value: 'webhookCreate'       },
  { name: 'Dangerous Permission',   value: 'dangerousPermission' },
  { name: 'Bot Add',                value: 'botAdd'              },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('antinuke')
    .setDescription('🛡️  Configure the Anti-Nuke server protection system.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)

    .addSubcommand(sub =>
      sub.setName('enable').setDescription('Enable the anti-nuke system.')
    )
    .addSubcommand(sub =>
      sub.setName('disable').setDescription('Disable the anti-nuke system.')
    )
    .addSubcommand(sub =>
      sub.setName('status').setDescription('Show the current anti-nuke configuration.')
    )
    .addSubcommand(sub =>
      sub.setName('punishment')
         .setDescription('Set what happens to a detected attacker.')
         .addStringOption(opt =>
           opt.setName('type')
              .setDescription('Punishment type.')
              .setRequired(true)
              .addChoices(
                { name: '🔨 Ban (recommended)',        value: 'ban'         },
                { name: '👢 Kick',                     value: 'kick'        },
                { name: '⚡ Strip all roles (no ban)', value: 'strip_roles' },
              )
         )
    )
    .addSubcommandGroup(group =>
      group.setName('whitelist').setDescription('Manage trusted users who bypass anti-nuke.')
        .addSubcommand(sub =>
          sub.setName('add')
             .setDescription('Add a user to the whitelist.')
             .addUserOption(opt => opt.setName('user').setDescription('User to trust.').setRequired(true))
        )
        .addSubcommand(sub =>
          sub.setName('remove')
             .setDescription('Remove a user from the whitelist.')
             .addUserOption(opt => opt.setName('user').setDescription('User to remove.').setRequired(true))
        )
    )
    .addSubcommand(sub =>
      sub.setName('threshold')
         .setDescription('Adjust how many actions in a time window trigger a response.')
         .addStringOption(opt =>
           opt.setName('action')
              .setDescription('Which action type to configure.')
              .setRequired(true)
              .addChoices(...THRESHOLD_ACTIONS)
         )
         .addIntegerOption(opt =>
           opt.setName('count')
              .setDescription('Number of actions to trigger on.')
              .setRequired(true)
              .setMinValue(1)
              .setMaxValue(50)
         )
         .addIntegerOption(opt =>
           opt.setName('window_seconds')
              .setDescription('Time window in seconds (default 10).')
              .setRequired(false)
              .setMinValue(1)
              .setMaxValue(300)
         )
    )
    .addSubcommand(sub =>
      sub.setName('logchannel')
         .setDescription('Set a dedicated channel for anti-nuke alerts.')
         .addChannelOption(opt =>
           opt.setName('channel')
              .setDescription('Text channel for alerts. Leave blank to use the server\'s mod-log.')
              .setRequired(false)
         )
    ),

  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });

    const sub   = interaction.options.getSubcommand(false);
    const group = interaction.options.getSubcommandGroup(false);
    const guildId = interaction.guildId || interaction.guild?.id;

    if (!guildId) {
      return interaction.editReply({
        embeds: [simpleEmbed('❌  Server Required', 'This command can only be used inside a server where F.R.I.D.A.Y is a member.')],
      });
    }

    // Load (or create) this guild's protection settings document.
    const settings = await ProtectionSettings.forGuild(guildId);

    // ── /antinuke enable ──────────────────────────────────
    if (sub === 'enable') {
      settings.antiNuke.enabled = true;
      await settings.save();
      return interaction.editReply({ embeds: [statusEmbed(settings.antiNuke, true, '✅  Anti-Nuke **enabled**.  The server is now protected.')] });
    }

    // ── /antinuke disable ─────────────────────────────────
    if (sub === 'disable') {
      settings.antiNuke.enabled = false;
      await settings.save();
      return interaction.editReply({ embeds: [statusEmbed(settings.antiNuke, false, '⚠️  Anti-Nuke **disabled**.  The server is no longer protected.')] });
    }

    // ── /antinuke status ──────────────────────────────────
    if (sub === 'status') {
      return interaction.editReply({ embeds: [statusEmbed(settings.antiNuke, settings.antiNuke.enabled)] });
    }

    // ── /antinuke punishment ──────────────────────────────
    if (sub === 'punishment') {
      const type = interaction.options.getString('type');
      settings.antiNuke.punishment = type;
      await settings.save();
      const labels = { ban: '🔨 Ban', kick: '👢 Kick', strip_roles: '⚡ Strip Roles' };
      return interaction.editReply({
        embeds: [simpleEmbed('✅  Punishment Updated', `Attackers will now be punished with: **${labels[type]}**`)],
      });
    }

    // ── /antinuke whitelist add/remove ────────────────────
    if (group === 'whitelist') {
      const target = interaction.options.getUser('user');
      const list   = settings.antiNuke.whitelist ?? [];

      if (sub === 'add') {
        if (list.includes(target.id)) {
          return interaction.editReply({ embeds: [simpleEmbed('Already Whitelisted', `<@${target.id}> is already on the anti-nuke whitelist.`)] });
        }
        settings.antiNuke.whitelist = [...list, target.id];
        await settings.save();
        return interaction.editReply({ embeds: [simpleEmbed('✅  Whitelisted', `<@${target.id}> will now bypass anti-nuke checks.`)] });
      }

      if (sub === 'remove') {
        if (!list.includes(target.id)) {
          return interaction.editReply({ embeds: [simpleEmbed('Not Found', `<@${target.id}> is not on the whitelist.`)] });
        }
        settings.antiNuke.whitelist = list.filter(id => id !== target.id);
        await settings.save();
        return interaction.editReply({ embeds: [simpleEmbed('✅  Removed', `<@${target.id}> has been removed from the whitelist.`)] });
      }
    }

    // ── /antinuke threshold ───────────────────────────────
    if (sub === 'threshold') {
      const action  = interaction.options.getString('action');
      const count   = interaction.options.getInteger('count');
      const windowS = interaction.options.getInteger('window_seconds') ?? 10;

      // Update the nested threshold object for the specified action.
      // We have to use Mongoose's set() for deeply nested paths to
      // ensure change tracking works correctly.
      settings.set(`antiNuke.thresholds.${action}`, {
        count,
        window: windowS * 1000,
      });
      await settings.save();

      const label = THRESHOLD_ACTIONS.find(a => a.value === action)?.name ?? action;
      return interaction.editReply({
        embeds: [simpleEmbed(
          '✅  Threshold Updated',
          `**${label}**: trigger after **${count}** action(s) within **${windowS}s**.`
        )],
      });
    }

    // ── /antinuke logchannel ──────────────────────────────
    if (sub === 'logchannel') {
      const channel = interaction.options.getChannel('channel');
      settings.antiNuke.logChannelId = channel?.id ?? null;
      await settings.save();
      return interaction.editReply({
        embeds: [simpleEmbed(
          '✅  Log Channel Updated',
          channel
            ? `Anti-nuke alerts will be posted in ${channel}.`
            : 'Anti-nuke alerts will use the server\'s default mod-log channel.'
        )],
      });
    }
  },
};

// ── Embed helpers (local to this command) ─────────────────────

function simpleEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(COLORS.PRIMARY)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Nuke' });
}

function statusEmbed(config, enabled, note = null) {
  const t = config.thresholds ?? {};
  const thresholdLines = [
    `Channel Delete:       **${t.channelDelete?.count ?? 2}** in ${(t.channelDelete?.window ?? 10000) / 1000}s`,
    `Role Delete:          **${t.roleDelete?.count ?? 2}** in ${(t.roleDelete?.window ?? 10000) / 1000}s`,
    `Mass Ban:             **${t.ban?.count ?? 5}** in ${(t.ban?.window ?? 15000) / 1000}s`,
    `Mass Kick:            **${t.kick?.count ?? 5}** in ${(t.kick?.window ?? 15000) / 1000}s`,
    `Webhook Create:       **${t.webhookCreate?.count ?? 3}** in ${(t.webhookCreate?.window ?? 15000) / 1000}s`,
    `Dangerous Permission: **${t.dangerousPermission?.count ?? 2}** in ${(t.dangerousPermission?.window ?? 10000) / 1000}s`,
    `Bot Add:              **${t.botAdd?.count ?? 2}** in ${(t.botAdd?.window ?? 60000) / 1000}s`,
  ].join('\n');

  const punishLabels = { ban: '🔨 Ban', kick: '👢 Kick', strip_roles: '⚡ Strip Roles' };

  const embed = new EmbedBuilder()
    .setColor(enabled ? COLORS.SUCCESS : COLORS.DANGER)
    .setTitle(`🛡️  Anti-Nuke Status — ${enabled ? 'ENABLED' : 'DISABLED'}`)
    .addFields(
      { name: 'Punishment',   value: punishLabels[config.punishment ?? 'ban'] ?? config.punishment, inline: true },
      { name: 'Whitelist',    value: `${(config.whitelist ?? []).length} user(s)`,                  inline: true },
      { name: 'Log Channel',  value: config.logChannelId ? `<#${config.logChannelId}>` : 'Default mod-log', inline: true },
      { name: 'Thresholds',   value: `\`\`\`${thresholdLines}\`\`\``, inline: false },
    )
    .setTimestamp()
    .setFooter({ text: 'F.R.I.D.A.Y  •  Anti-Nuke' });

  if (note) embed.setDescription(note);
  return embed;
}