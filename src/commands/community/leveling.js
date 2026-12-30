const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const GuildSettings = require('../../models/GuildSettings');
const MemberLevel = require('../../models/MemberLevel');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leveling')
    .setDescription('📈 Configure the server leveling system, role rewards, and leaderboard.')
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('lb').setDescription('View the server XP & Level leaderboard.'))
    .addSubcommand(sub =>
      sub
        .setName('setup')
        .setDescription('Configure leveling announcements, cooldown, and booster multiplier (Manage Server).')
        .addChannelOption(opt => opt.setName('announce_channel').setDescription('Channel for level-up messages (leave blank for current channel).').addChannelTypes(ChannelType.GuildText))
        .addBooleanOption(opt => opt.setName('announce_enabled').setDescription('Send level-up announcements?'))
        .addIntegerOption(opt => opt.setName('cooldown_seconds').setDescription('Seconds between XP gains (10-300).').setMinValue(10).setMaxValue(300))
        .addNumberOption(opt => opt.setName('booster_multiplier').setDescription('XP multiplier for server boosters (1.0-3.0).').setMinValue(1).setMaxValue(3))
    )
    .addSubcommand(sub =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable leveling (Manage Server).')
        .addBooleanOption(opt => opt.setName('enabled').setDescription('Enable leveling?').setRequired(true))
    )
    .addSubcommandGroup(group =>
      group
        .setName('role-reward')
        .setDescription('Manage automatic role rewards for reaching levels.')
        .addSubcommand(sub =>
          sub
            .setName('add')
            .setDescription('Add a level role reward.')
            .addIntegerOption(opt => opt.setName('level').setDescription('Level required.').setMinValue(1).setMaxValue(500).setRequired(true))
            .addRoleOption(opt => opt.setName('role').setDescription('Role to grant.').setRequired(true))
        )
        .addSubcommand(sub =>
          sub
            .setName('remove')
            .setDescription('Remove a level role reward.')
            .addIntegerOption(opt => opt.setName('level').setDescription('Level to remove reward from.').setMinValue(1).setMaxValue(500).setRequired(true))
        )
        .addSubcommand(sub => sub.setName('list').setDescription('List all configured level role rewards.'))
    )
    .addSubcommand(sub =>
      sub
        .setName('ignore-channel')
        .setDescription('Toggle whether a channel is ignored for XP gains (Manage Server).')
        .addChannelOption(opt => opt.setName('channel').setDescription('Channel to toggle.').addChannelTypes(ChannelType.GuildText).setRequired(true))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const group = interaction.options.getSubcommandGroup(false);
    const guildId = interaction.guildId || interaction.guild?.id;

    if (sub === 'lb') {
      const top = await MemberLevel.find({ guildId }).sort({ level: -1, xp: -1 }).limit(15).lean();
      const lines = top.map((d, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
        return `${medal} <@${d.userId}> — **Level ${d.level}** (\`${d.xp.toLocaleString()} XP\`)`;
      });
      return interaction.reply(buildV2Card({
        title: `🏆 XP Leaderboard — ${interaction.guild.name}`,
        body: lines.join('\n') || 'No XP tracked yet.',
        thumbnailUrl: interaction.guild.iconURL({ extension: 'png', size: 128 }) || null,
        footerText: 'F.R.I.D.A.Y  •  Leveling System',
      }));
    }

    const gs = await GuildSettings.forGuild(guildId);

    if (group === 'role-reward' && sub === 'list') {
      const rewards = [...(gs.leveling?.roleRewards || [])].sort((a, b) => a.level - b.level);
      const body = rewards.length
        ? rewards.map(r => `• **Level ${r.level}** → <@&${r.roleId}>`).join('\n')
        : 'No level role rewards configured yet.';
      return interaction.reply(buildV2Card({
        title: '🎁 Level Role Rewards',
        body,
        footerText: 'F.R.I.D.A.Y  •  Leveling System',
        ephemeral: true,
      }));
    }

    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply(buildV2Card({
        accentColor: '#e74c3c',
        title: '❌ Permission Denied',
        body: 'You need `Manage Server` permission to configure leveling.',
        ephemeral: true,
      }));
    }

    if (sub === 'setup') {
      const announceChannel = interaction.options.getChannel('announce_channel');
      const announceEnabled = interaction.options.getBoolean('announce_enabled');
      const cooldownSeconds = interaction.options.getInteger('cooldown_seconds');
      const boosterMult = interaction.options.getNumber('booster_multiplier');

      const updates = {};
      if (announceChannel) updates['leveling.announceChannel'] = announceChannel.id;
      if (announceEnabled !== null) updates['leveling.announceEnabled'] = announceEnabled;
      if (cooldownSeconds !== null) updates['leveling.cooldownSeconds'] = cooldownSeconds;
      if (boosterMult !== null) updates['leveling.boosterMult'] = boosterMult;

      if (Object.keys(updates).length > 0) {
        await GuildSettings.updateOne({ guildId }, { $set: updates });
      }
      const fresh = await GuildSettings.forGuild(guildId);
      const cfg = fresh.leveling || {};
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Leveling Updated',
        body: `**Announce Channel:** ${cfg.announceChannel ? `<#${cfg.announceChannel}>` : 'Current channel'}\n**Announcements:** ${cfg.announceEnabled !== false ? 'On' : 'Off'}\n**XP Cooldown:** ${cfg.cooldownSeconds ?? 60}s\n**Booster Multiplier:** ${cfg.boosterMult ?? 1.5}x`,
        footerText: 'F.R.I.D.A.Y  •  Leveling System',
        ephemeral: true,
      }));
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled');
      await GuildSettings.updateOne({ guildId }, { $set: { 'leveling.enabled': enabled } });
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: '✅ Leveling Toggled',
        body: `Leveling is now **${enabled ? 'Enabled' : 'Disabled'}**.`,
        ephemeral: true,
      }));
    }

    if (group === 'role-reward') {
      const level = interaction.options.getInteger('level');
      const rewards = (gs.leveling?.roleRewards || []).filter(r => r.level !== level);

      if (sub === 'add') {
        const role = interaction.options.getRole('role');
        rewards.push({ level, roleId: role.id });
        await GuildSettings.updateOne({ guildId }, { $set: { 'leveling.roleRewards': rewards } });
        return interaction.reply(buildV2Card({
          accentColor: '#2ecc71',
          title: '✅ Role Reward Added',
          body: `Members reaching **Level ${level}** will now receive ${role}.`,
          ephemeral: true,
        }));
      }

      if (sub === 'remove') {
        await GuildSettings.updateOne({ guildId }, { $set: { 'leveling.roleRewards': rewards } });
        return interaction.reply(buildV2Card({
          accentColor: '#2ecc71',
          title: '✅ Role Reward Removed',
          body: `Removed any role reward for **Level ${level}**.`,
          ephemeral: true,
        }));
      }
    }

    if (sub === 'ignore-channel') {
      const channel = interaction.options.getChannel('channel');
      const list = gs.leveling?.ignoredChannels || [];
      const exists = list.includes(channel.id);
      const next = exists ? list.filter(id => id !== channel.id) : [...list, channel.id];
      await GuildSettings.updateOne({ guildId }, { $set: { 'leveling.ignoredChannels': next } });
      return interaction.reply(buildV2Card({
        accentColor: '#2ecc71',
        title: `✅ Channel ${exists ? 'Un-ignored' : 'Ignored'}`,
        body: `${channel} will ${exists ? 'now grant' : 'no longer grant'} XP.`,
        ephemeral: true,
      }));
    }
  },
};
