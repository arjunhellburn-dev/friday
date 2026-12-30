const {
  ContainerBuilder,
  MessageFlags,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');
const GuildSettings = require('../models/GuildSettings');

const REVIVE_PROMPTS = [
  'If you could teleport anywhere in the world right now for 24 hours, where are you going?',
  'What is a movie, anime, or series you can rewatch 10 times without getting bored?',
  'Unpopular opinion time: what is a food everyone loves that you secretly dislike?',
  'If you won 10 crore / \$1M today, what is the very first silly thing you would buy?',
  'Night owl or early bird — what time do you actually feel most awake?',
  'What game has stolen the most hours of your life so far?',
  'Would you rather lose all your old photos or never be able to take a new photo again?',
  'What is one skill you wish you could download into your brain instantly?',
  'Tea, coffee, or something else — what is your go-to late-night drink?',
  'Drop the last song you listened to and rate it out of 10!',
  'If your life had a theme song that played every time you entered a room, what would it be?',
  'What is the funniest or weirdest thing that happened to you this week?',
];

function pickRevivePrompt() {
  return REVIVE_PROMPTS[Math.floor(Math.random() * REVIVE_PROMPTS.length)];
}

function buildRevivePayload({ guild, roleId = null, prompt = null, triggeredBy = null }) {
  const question = prompt || pickRevivePrompt();
  const container = new ContainerBuilder().setAccentColor(0x5865f2);

  const bodyLines = [
    '### 💬 Chat Revive!',
    `> ${question}`,
    triggeredBy
      ? `-# Revived by ${triggeredBy} · Jump in and keep the chat alive!`
      : '-# Jump in and share your answer!',
  ];

  const iconUrl = guild?.iconURL({ extension: 'png', size: 128 }) || null;
  if (iconUrl) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyLines.join('\n')))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(iconUrl))
    );
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(bodyLines.join('\n')));
  }

  const components = [];
  if (roleId) {
    components.push(new TextDisplayBuilder().setContent(`<@&${roleId}>`));
  }
  components.push(container);

  return {
    components,
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: {
      roles: roleId ? [roleId] : [],
    },
  };
}

async function trackReviveActivity(message) {
  if (!message.guild || message.author.bot) return;
  const gs = await GuildSettings.findOne({ guildId: message.guild.id }).select('revive').lean().catch(() => null);
  if (!gs?.revive?.enabled || gs.revive.channelId !== message.channel.id) return;
  await GuildSettings.updateOne(
    { guildId: message.guild.id },
    { $set: { 'revive.lastActivityAt': new Date() } }
  ).catch(() => {});
}

async function processAutoRevive(client) {
  const configs = await GuildSettings.find({
    'revive.enabled': true,
    'revive.channelId': { $ne: null },
    'revive.autoInactivityMin': { $gt: 0 },
  });

  const now = Date.now();
  for (const gs of configs) {
    const r = gs.revive;
    const inactivityMs = r.autoInactivityMin * 60_000;
    const cooldownMs = (r.cooldownMinutes ?? 30) * 60_000;

    const lastActivity = r.lastActivityAt ? new Date(r.lastActivityAt).getTime() : 0;
    const lastRevive = r.lastReviveAt ? new Date(r.lastReviveAt).getTime() : 0;

    if (!lastActivity || now - lastActivity < inactivityMs) continue;
    if (now - lastRevive < Math.max(cooldownMs, inactivityMs)) continue;

    const guild = client.guilds.cache.get(gs.guildId);
    const channel = guild?.channels.cache.get(r.channelId);
    if (!channel?.isTextBased()) continue;

    const payload = buildRevivePayload({ guild, roleId: r.roleId });
    await channel.send(payload).catch(() => {});

    gs.revive.lastReviveAt = new Date(now);
    gs.revive.lastActivityAt = new Date(now);
    await gs.save().catch(() => {});
  }
}

module.exports = {
  pickRevivePrompt,
  buildRevivePayload,
  trackReviveActivity,
  processAutoRevive,
};
