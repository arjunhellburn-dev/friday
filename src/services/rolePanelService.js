const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  EmbedBuilder,
} = require('discord.js');
const RoleMenu = require('../models/RoleMenu');
const { COLORS } = require('../utils/embedBuilder');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');

const STYLE_MAP = {
  Primary: ButtonStyle.Primary,
  Secondary: ButtonStyle.Secondary,
  Success: ButtonStyle.Success,
  Danger: ButtonStyle.Danger,
};

function buildRoleMenuEmbed(menuDoc) {
  const embed = new EmbedBuilder()
    .setColor(menuDoc.color || COLORS.PRIMARY)
    .setTitle(menuDoc.title || 'Role Selection')
    .setFooter({ text: 'F.R.I.D.A.Y  •  Role System' });

  const lines = menuDoc.items.map(item => {
    const icon = item.emoji ? `${item.emoji} ` : '• ';
    const desc = item.description ? ` — ${item.description}` : '';
    return `${icon}<@&${item.roleId}>${desc}`;
  });

  embed.setDescription(
    `${menuDoc.description || 'Select roles below.'}\n\n${lines.join('\n') || '*No roles configured yet.*'}`
  );
  return embed;
}

function buildButtonRows(menuDoc) {
  const rows = [];
  const items = menuDoc.items.slice(0, 25);

  for (let i = 0; i < items.length; i += 5) {
    const slice = items.slice(i, i + 5);
    const row = new ActionRowBuilder();
    for (const item of slice) {
      const btn = new ButtonBuilder()
        .setCustomId(`friday_rolebtn_${menuDoc.messageId}_${item.roleId}`)
        .setLabel(item.label || 'Role')
        .setStyle(STYLE_MAP[item.style] || ButtonStyle.Secondary);
      if (item.emoji) btn.setEmoji(item.emoji);
      row.addComponents(btn);
    }
    rows.push(row);
  }
  return rows;
}

function buildDropdownRow(menuDoc) {
  if (!menuDoc.items.length) return [];
  const options = menuDoc.items.slice(0, 25).map(item => {
    const opt = new StringSelectMenuOptionBuilder()
      .setLabel(item.label || 'Role')
      .setValue(item.roleId);
    if (item.description) opt.setDescription(item.description.slice(0, 100));
    if (item.emoji) opt.setEmoji(item.emoji);
    return opt;
  });

  const select = new StringSelectMenuBuilder()
    .setCustomId(`friday_roledrop_${menuDoc.messageId}`)
    .setPlaceholder('Select roles to toggle…')
    .setMinValues(0)
    .setMaxValues(options.length)
    .addOptions(options);

  return [new ActionRowBuilder().addComponents(select)];
}

async function refreshMenuMessage(guild, menuDoc) {
  const channel = guild.channels.cache.get(menuDoc.channelId);
  if (!channel?.isTextBased()) return false;

  const msg = await channel.messages.fetch(menuDoc.messageId).catch(() => null);
  if (!msg) return false;

  const embed = buildRoleMenuEmbed(menuDoc);
  let components = [];
  if (menuDoc.type === 'button' || menuDoc.type === 'panel') {
    components = buildButtonRows(menuDoc);
  } else if (menuDoc.type === 'dropdown') {
    components = buildDropdownRow(menuDoc);
  }

  await msg.edit(toV2MessagePayload({ embeds: [embed], components }));
  return true;
}

async function toggleRoleForMember(member, roleId) {
  const role = member.guild.roles.cache.get(roleId);
  if (!role) return { error: 'That role no longer exists in this server.' };

  const botMember = member.guild.members.me;
  if (!botMember || role.position >= botMember.roles.highest.position) {
    return { error: `I cannot manage **${role.name}** because it is above or equal to my highest role.` };
  }

  if (member.roles.cache.has(roleId)) {
    await member.roles.remove(roleId, 'Self-assignable role removed');
    return { added: false, role };
  }

  await member.roles.add(roleId, 'Self-assignable role added');
  return { added: true, role };
}

module.exports = {
  RoleMenu,
  buildRoleMenuEmbed,
  buildButtonRows,
  buildDropdownRow,
  refreshMenuMessage,
  toggleRoleForMember,
};
