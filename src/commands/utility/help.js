const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { getGuildBranding } = require('../../services/brandingService');
const { getPrefix } = require('../../services/prefixService');
const { isDeveloper } = require('../../utils/permissions');
const { parseAccentColor } = require('../../utils/v2ComponentBuilder');
const { errorEmbed } = require('../../utils/embedBuilder');
const config = require('../../config');

const CATEGORY_META = {
  overview:   { label: 'Overview',              emoji: config.emoji.catOverview,   description: 'Bot summary, prefix info, and category guide' },
  economy:    { label: 'Economy',               emoji: config.emoji.catEconomy,    description: 'Profile, cash, daily, transfer, coinflip, slots & rules' },
  community:  { label: 'Community Management',  emoji: config.emoji.catCommunity,  description: 'Tickets, verification, staff, logs, backups, giveaways & branding' },
  moderation: { label: 'Moderation',            emoji: config.emoji.catModeration, description: 'Ban, kick, mute, warn, case, slowmode, lockdown, antinuke & antispam' },
  protection: { label: 'Protection',            emoji: config.emoji.catProtection, description: 'Anti-link and server protection filters' },
  roles:      { label: 'Role Config',           emoji: config.emoji.catRoles,      description: 'Configure staff/VIP/friend/guest/girl shorthand roles' },
  utility:    { label: 'Extras & Utilities',    emoji: config.emoji.catUtility,    description: 'Help, afk, snipe, clone, chatcount, reminder, server & aliases' },
  developer:  { label: 'Developer & Owner',     emoji: config.emoji.catDeveloper,  description: 'Bot maintenance, reload, broadcast, premium & diagnostics' },
};

function getCommandsByCategory(client, includeDev) {
  const groups = {};
  for (const cmd of client.commands.values()) {
    const cat = cmd.category || 'utility';
    if (cat === 'developer' && !includeDev) continue;
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(cmd);
  }
  for (const arr of Object.values(groups)) {
    arr.sort((a, b) => a.data.name.localeCompare(b.data.name));
  }
  return groups;
}

function formatCommandList(cmds) {
  return cmds
    .map(cmd => {
      const json = cmd.data.toJSON();
      const subs = (json.options || [])
        .filter(o => o.type === 1)
        .map(o => `\`${o.name}\``);
      const subText = subs.length ? `\n└ Subcommands: ${subs.join(', ')}` : '';
      return `**/${json.name}** — ${json.description}${subText}`;
    })
    .join('\n\n')
    .slice(0, 4000);
}

async function buildHelpPayload({ client, guild, user, categoryKey = 'overview' }) {
  const includeDev = await isDeveloper(user, client);
  const groups = getCommandsByCategory(client, includeDev);
  const branding = guild ? await getGuildBranding(guild.id) : { accentColor: '#5865F2', footerText: 'F.R.I.D.A.Y' };
  const prefix = guild ? await getPrefix(guild.id) : '!';

  const availableCats = ['overview', ...Object.keys(groups).sort()];
  const activeKey = availableCats.includes(categoryKey) ? categoryKey : 'overview';
  const meta = CATEGORY_META[activeKey] || { label: activeKey, emoji: '📁', description: '' };

  const embed = new EmbedBuilder()
    .setColor(parseAccentColor(branding.accentColor))
    .setThumbnail(branding.logoUrl || client.user?.displayAvatarURL({ size: 256 }) || null)
    .setFooter({
      text: `${branding.footerText || 'F.R.I.D.A.Y'} • Use /help command:<name> for details`,
      iconURL: branding.logoUrl || client.user?.displayAvatarURL() || undefined,
    })
    .setTimestamp();

  if (branding.bannerUrl && activeKey === 'overview') {
    embed.setImage(branding.bannerUrl);
  }

  if (activeKey === 'overview') {
    const totalVisible = Object.values(groups).reduce((sum, list) => sum + list.length, 0);
    embed.setTitle('🤖  F.R.I.D.A.Y — Command Help');
    embed.setDescription(
      `Welcome <@${user.id}>! Use the dropdown menu below to browse commands by category.\n\n` +
      `⚡ **Slash Commands:** \`${totalVisible}\` available\n` +
      `${config.emoji.prefix || '⌨️'} **Server Prefix:** \`${prefix}\` (try \`${prefix}help\`, \`${prefix}ping\`, \`${prefix}serverinfo\`)\n` +
      `🔍 **Command Details:** \`/help command:<name>\``
    );

    for (const [cat, cmds] of Object.entries(groups).sort()) {
      const m = CATEGORY_META[cat] || { label: cat, emoji: '📁', description: '' };
      embed.addFields({
        name: `${m.emoji}  ${m.label} (${cmds.length})`,
        value: cmds.slice(0, 28).map(c => `\`/${c.data.name}\``).join(', ') + (cmds.length > 28 ? ` *+${cmds.length - 28} more*` : ''),
        inline: false,
      });
    }
  } else {
    const cmds = groups[activeKey] || [];
    embed.setTitle(`${meta.emoji}  ${meta.label} (${cmds.length} commands)`);
    embed.setDescription(formatCommandList(cmds) || 'No commands in this category.');
  }

  const options = availableCats.map(key => {
    const m = CATEGORY_META[key] || { label: key, emoji: '📁', description: `View ${key} commands` };
    const countSuffix = key === 'overview' ? '' : ` (${(groups[key] || []).length})`;
    return new StringSelectMenuOptionBuilder()
      .setLabel(`${m.label}${countSuffix}`.slice(0, 100))
      .setDescription((m.description || `Browse ${m.label}`).slice(0, 100))
      .setValue(key)
      .setEmoji(m.emoji)
      .setDefault(key === activeKey);
  });

  const select = new StringSelectMenuBuilder()
    .setCustomId(`friday_help_${user.id}`)
    .setPlaceholder('Select a command category…')
    .addOptions(options);

  const row = new ActionRowBuilder().addComponents(select);
  return { embeds: [embed], components: [row] };
}

module.exports = {
  CATEGORY_META,
  buildHelpPayload,
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('📖 Browse all F.R.I.D.A.Y commands by category or inspect a specific command.')
    .addStringOption(opt =>
      opt.setName('command').setDescription('Optional command name to inspect in detail.').setRequired(false).setAutocomplete(true)
    ),

  async autocomplete(interaction, client) {
    const focused = interaction.options.getFocused().toLowerCase();
    const isDev = await isDeveloper(interaction.user, client);
    const choices = [...client.commands.values()]
      .filter(c => (c.category !== 'developer' || isDev) && c.data.name.includes(focused))
      .slice(0, 25)
      .map(c => ({ name: `/${c.data.name}`, value: c.data.name }));
    await interaction.respond(choices);
  },

  async execute(interaction, client) {
    const query = interaction.options.getString('command')?.toLowerCase().replace(/^\//, '').trim();

    if (query) {
      const cmd = client.commands.get(query);
      if (!cmd || (cmd.category === 'developer' && !(await isDeveloper(interaction.user, client)))) {
        return interaction.reply({
          embeds: [errorEmbed('Command Not Found', `No command named \`/${query}\` was found. Run \`/help\` to browse all categories.`)],
          ephemeral: true,
        });
      }

      const json = cmd.data.toJSON();
      const branding = interaction.guild ? await getGuildBranding(interaction.guildId) : { accentColor: '#5865F2' };
      const embed = new EmbedBuilder()
        .setColor(parseAccentColor(branding.accentColor))
        .setTitle(`📖  /${json.name}`)
        .setDescription(json.description || 'No description.')
        .setFooter({ text: `Category: ${CATEGORY_META[cmd.category]?.label || cmd.category || 'General'} • F.R.I.D.A.Y` })
        .setTimestamp();

      const opts = json.options || [];
      const subs = opts.filter(o => o.type === 1);
      const direct = opts.filter(o => o.type !== 1);

      if (direct.length) {
        embed.addFields({
          name: 'Options',
          value: direct.map(o => `• \`${o.name}\` (${o.required ? 'required' : 'optional'}) — ${o.description}`).join('\n').slice(0, 1024),
        });
      }
      if (subs.length) {
        embed.addFields({
          name: 'Subcommands',
          value: subs.map(s => `• \`/${json.name} ${s.name}\` — ${s.description}`).join('\n').slice(0, 1024),
        });
      }

      return interaction.reply({ embeds: [embed] });
    }

    const payload = await buildHelpPayload({
      client,
      guild: interaction.guild,
      user: interaction.user,
      categoryKey: 'overview',
    });

    return interaction.reply(payload);
  },
};
