const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getGuildLimits } = require('../../services/premiumService');
const config = require('../../config');
const { buildV2Card } = require('../../utils/v2ComponentBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('premium')
    .setDescription('💎 View your server\'s Premium status and unlocked perks.')
    .setDMPermission(false)
    .addSubcommand(sub => sub.setName('status').setDescription('Check this server\'s current Premium tier & limits.'))
    .addSubcommand(sub => sub.setName('perks').setDescription('Compare Free vs. Premium features.')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const limits = await getGuildLimits(interaction.guildId);
    const e = config.emoji;
    const gem = e.premium || '💎';

    const actionRows = [];
    if (config.supportGuildLink) {
      actionRows.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setLabel(limits.isPremium ? 'Support Server' : 'Upgrade to Premium')
            .setEmoji(gem)
            .setStyle(ButtonStyle.Link)
            .setURL(config.supportGuildLink)
        )
      );
    }

    if (sub === 'status') {
      const tierLabel = limits.isPremium ? `${gem} **${limits.tier.toUpperCase()}**` : `${e.free || '🆓'} **FREE**`;
      const expiry = limits.isPremium
        ? (limits.expiresAt ? `<t:${Math.floor(new Date(limits.expiresAt).getTime() / 1000)}:R>` : 'Never (Lifetime)')
        : 'N/A';

      return interaction.reply(buildV2Card({
        title: `${gem} Server Premium Status — ${interaction.guild.name}`,
        body:
          `**Tier:** ${tierLabel}\n` +
          `**Expires:** ${expiry}\n\n` +
          `**Active Server Limits:**\n` +
          `• Role Panels / Menus: **${limits.isPremium ? 'Unlimited' : limits.maxRolePanels}**\n` +
          `• Ticket Categories: **${limits.maxTicketCategories}**\n` +
          `• Auto-Roles: **${limits.isPremium ? 'Unlimited (Humans + Bots)' : `${limits.maxAutoRoles} Human`}**\n` +
          `• Embed Templates: **${limits.isPremium ? 'Unlimited' : limits.maxEmbedTemplates}**\n` +
          `• Daily Economy Multiplier: **${limits.dailyMultiplier}x**`,
        thumbnailUrl: interaction.guild.iconURL({ size: 128 }) || null,
        footerText: 'F.R.I.D.A.Y  •  Premium System',
        actionRows,
      }));
    }

    return interaction.reply(buildV2Card({
      title: `${gem} F.R.I.D.A.Y Premium Perks`,
      body:
        `**Free Tier (Included for Everyone):**\n` +
        `• Full Moderation, Anti-Nuke, Anti-Spam, Anti-Link, Word Blacklist\n` +
        `• Tickets (1 category), Welcome Cards, Poll, Giveaway, Starboard, Birthdays\n` +
        `• Up to 2 Role Panels, 1 Auto-Role, 2 Embed Templates, Economy & Games\n\n` +
        `**${gem} Premium Unlocks:**\n` +
        `• ${e.backup || '💾'} **Server Backups & Restore** (\`/backup\` — Wick-style role & channel snapshots)\n` +
        `• ${e.autopurge || '🧹'} **Scheduled Auto-Purge** (\`/autopurge\` — Dyno-style automatic channel cleanup)\n` +
        `• ${e.sticky || '📌'} **Sticky Messages** (\`/sticky\` — always-at-bottom Components V2 notices)\n` +
        `• ${e.verification || e.mod || '🛡️'} **Advanced Verification** (\`/verification\` — Adaptive, WebCheck VPN/Alts, Passcode, Allowlist & custom Captcha)\n` +
        `• ${e.staff || '👥'} **Staff HR Suite** (\`/staffmanage loa\`, \`note\`, \`strike\`)\n` +
        `• ${e.branding || '🎨'} **Custom Server Branding** (\`/branding logo\`, \`banner\`, \`color\`, \`footer\`)\n` +
        `• ${e.ticket || '🎫'} **Advanced Ticketing** (up to 10 categories, priority levels, on-demand HTML transcripts)\n` +
        `• ${e.roles || e.catRoles || '🎭'} **Unlimited Role Panels & Auto-Roles** (human + bot auto-roles)\n` +
        `• ${e.prefix || '⌨️'} **Custom Prefix, Skip-Prefix & Aliases** (\`/prefix\`, \`/skipprefix\`, \`/setalias\`)\n` +
        `• ${e.embed || '📝'} **Unlimited Embed Templates** (\`/embed save-template\`)\n` +
        `• ${e.coin || '🪙'} **1.5x–2x Daily Economy Coin Multiplier** (\`/daily\`)`,
      thumbnailUrl: interaction.guild.iconURL({ size: 128 }) || null,
      footerText: 'F.R.I.D.A.Y  •  Premium System',
      actionRows,
    }));
  },
};
