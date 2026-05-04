// ─────────────────────────────────────────────────────────────
//  src/services/antiLinkService.js  —  URL Detection & Filtering
//
//  WHY URL DETECTION IS HARDER THAN IT LOOKS
//  ──────────────────────────────────────────
//  A naive approach ("does the message contain http://") fails for
//  several common evasion patterns that real users apply:
//
//    • Bare domains:      "check out example.com" — no protocol
//    • IP addresses:      "visit 192.168.1.1/malware" — no hostname
//    • Zero-width chars:  "exam​ple.com" — invisible U+200B splits word
//    • Backtick wrapping: "`http://example.com`" — code formatting
//    • Embed-only URLs:   message has no text but Discord renders
//                         a link preview card from a deleted URL
//
//  We address each of these with a layered strategy:
//
//  LAYER 1 — String normalisation
//    Strip zero-width and invisible Unicode characters, then
//    collapse extra whitespace.  This defeats the most common
//    "add invisible chars to break the regex" evasion.
//
//  LAYER 2 — Multi-pass regex extraction
//    Pass A: Full URLs with explicit protocol (http/https/ftp).
//             These are unambiguous — if we see "https://" it is
//             categorically a link.
//    Pass B: Bare domains.  We require the pattern to have at
//             least one dot, a valid TLD (from a curated list of
//             the ~50 most common ones), and to NOT look like a
//             version number or file extension.  This controls
//             false positives while still catching real domains.
//    Pass C: IP-address URLs.  Four octets in 0–255 range,
//             optionally followed by a port and path.
//    Pass D: Discord invite shortlinks (discord.gg/...) — these
//             are a category of bare domain that's common enough
//             to warrant their own dedicated pattern.
//
//  LAYER 3 — Domain normalisation for whitelist/blacklist matching
//    We strip "www." (and "m.") prefixes and lowercase everything
//    before comparing to the configured domain lists.  Then we
//    check whether the extracted domain IS or IS A SUBDOMAIN OF
//    a listed domain, so adding "youtube.com" also covers
//    "music.youtube.com" and "studio.youtube.com".
//
//  LAYER 4 — Embed inspection
//    After text analysis, if checkEmbeds is enabled, we scan
//    message.embeds for any URL that isn't already covered by
//    the text pass.  This catches the case where a user sends a
//    raw URL that Discord auto-embeds and then edits the message
//    to remove the text, or where another bot already deleted
//    the text but the embed lingers.
//
//  PERFORMANCE
//  ───────────
//  Settings are cached per-guild with a 5-minute TTL so the DB
//  is not touched on every message.  The regex operations are
//  all linear-time.  The TLD Set lookup is O(1).  Even on very
//  busy servers this adds negligible overhead to the message path.
// ─────────────────────────────────────────────────────────────

const ProtectionSettings = require('../models/ProtectionSettings');
const automodService     = require('./automodService');

// ── Settings cache ─────────────────────────────────────────────
// Key: guildId  →  Value: { data: ProtectionSettings, cachedAt: number }
const settingsCache = new Map();
const CACHE_TTL_MS  = 5 * 60_000; // 5 minutes

async function getSettings(guildId) {
  const hit = settingsCache.get(guildId);
  if (hit && Date.now() - hit.cachedAt < CACHE_TTL_MS) return hit.data;
  const fresh = await ProtectionSettings.forGuild(guildId);
  settingsCache.set(guildId, { data: fresh, cachedAt: Date.now() });
  return fresh;
}

function invalidateCache(guildId) {
  settingsCache.delete(guildId);
}

// ══════════════════════════════════════════════════════════════
//  URL DETECTION UTILITIES
// ══════════════════════════════════════════════════════════════

// ── Invisible / zero-width Unicode characters ──────────────────
// These ranges cover zero-width space (U+200B), zero-width non-
// joiner (U+200C), zero-width joiner (U+200D), word-joiner
// (U+2060), and the BOM (U+FEFF).  They are invisible to the
// human eye but break naive regex URL matching.
const INVISIBLE_CHARS_RE = /[\u200B-\u200D\u2060\uFEFF]/g;

// ── Pass A — Protocol URLs ─────────────────────────────────────
// Matches http://, https://, ftp://, ftps:// followed by any
// non-whitespace, non-bracket characters.  The character class
// at the end is the RFC-3986 "unreserved + pct-encoded + sub-
// delimiters" set minus characters that are clearly punctuation
// ending a sentence rather than part of the URL.
const PROTOCOL_URL_RE = /(?:https?|ftps?):\/\/[^\s<>"'{}|\\^`[\]()]{2,}/gi;

// ── Pass B — Bare domains ──────────────────────────────────────
// This regex is carefully constrained to reduce false positives:
//   • Requires at least one label before the dot (no leading dot)
//   • Labels can contain hyphens but not start/end with them
//   • TLD is validated separately against COMMON_TLDS below
//   • We use a word-boundary (\b) before and after to avoid
//     matching inside longer words like "package.json.lock"
//     when "json" is not a real TLD
//
// The regex captures the whole domain-like string; we then test
// the TLD in a secondary JS check for precision.
const BARE_DOMAIN_RE = /\b((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,})\b/gi;

// ── Pass C — IP address URLs ───────────────────────────────────
// Matches IPv4 addresses with optional port and path.
// We validate each octet is 0–255 in a post-match JS check.
const IP_URL_RE = /\b(\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?(?:\/\S*)?\b/g;

// ── Pass D — Discord invites ───────────────────────────────────
// Covers discord.gg/code, discord.com/invite/code, and the
// legacy discordapp.com/invite/code format.
const DISCORD_INVITE_RE = /discord(?:app)?\.(?:gg|com\/invite)\/[a-z0-9-]+/gi;

// ── Common TLDs ────────────────────────────────────────────────
// We validate bare-domain TLDs against this Set.  It is not
// exhaustive (IANA has thousands of TLDs) but covers the vast
// majority of real-world links while filtering out false-positive
// file extensions and version strings like ".js", ".py", "1.0".
//
// The strategy: if someone is posting a link on a TLD we don't
// recognise, they're probably posting on an obscure domain that
// a would-be scammer is less likely to use.  False negatives on
// exotic TLDs are preferable to false positives on everyday text.
const COMMON_TLDS = new Set([
  // Generic
  'com', 'net', 'org', 'edu', 'gov', 'mil', 'int',
  'info', 'biz', 'name', 'pro', 'coop', 'aero', 'museum',
  'mobi', 'travel', 'tel', 'cat', 'jobs', 'post',
  // New generic
  'io', 'app', 'dev', 'web', 'site', 'online', 'store',
  'tech', 'media', 'news', 'blog', 'cloud', 'ai', 'fun',
  'live', 'shop', 'digital', 'social', 'email', 'team',
  'game', 'games', 'studio', 'world', 'zone', 'space',
  'today', 'life', 'chat', 'link', 'click', 'video',
  // Country codes (most-trafficked)
  'uk', 'us', 'ca', 'au', 'de', 'fr', 'jp', 'cn', 'ru',
  'br', 'in', 'mx', 'es', 'it', 'nl', 'se', 'no', 'dk',
  'fi', 'pl', 'cz', 'hu', 'ro', 'gr', 'pt', 'be', 'ch',
  'at', 'nz', 'sg', 'hk', 'kr', 'tw', 'th', 'id', 'my',
  'ph', 'vn', 'za', 'eg', 'ng', 'ke', 'gg', 'ly', 'to',
  'me', 'tv', 'co', 'cc', 'fm', 'am', 'is', 'gl', 'sh',
  'im', 'je', 'gg',
]);

// ── File-extension false-positive list ────────────────────────
// These look like TLDs in code but are overwhelmingly file
// extensions when seen in chat.  We explicitly exclude them from
// bare-domain detection to avoid false positives like "index.js",
// "config.ts", "report.pdf".
const FALSE_POSITIVE_EXTS = new Set([
  'js', 'ts', 'py', 'rb', 'go', 'rs', 'cs', 'cpp', 'c', 'h',
  'java', 'kt', 'swift', 'php', 'sh', 'bat', 'cmd', 'ps1',
  'json', 'yaml', 'yml', 'toml', 'xml', 'html', 'css', 'scss',
  'md', 'txt', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt',
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'mp4', 'mp3',
  'zip', 'tar', 'gz', 'rar', '7z', 'exe', 'dmg', 'iso',
  'log', 'csv', 'sql', 'db', 'env', 'lock', 'min',
]);

/**
 * Normalises a message string to defeat common evasion techniques.
 * We operate on a copy — the original content is preserved for logging.
 *
 * @param   {string} str  Raw message content
 * @returns {string}      Normalised string safe for regex matching
 */
function normalise(str) {
  return str
    .replace(INVISIBLE_CHARS_RE, '')   // strip invisible Unicode
    .replace(/\s+/g, ' ')              // collapse whitespace
    .trim();
}

/**
 * Extracts every URL-like string found in a piece of text.
 * Returns an array of raw URL strings (with protocol or bare).
 *
 * @param   {string}   text   Normalised message content
 * @returns {string[]}        All detected URL strings, deduplicated
 */
function extractUrls(text) {
  const found = new Set();

  // Pass A: full protocol URLs — these are unambiguous.
  for (const match of text.matchAll(PROTOCOL_URL_RE)) {
    found.add(match[0].toLowerCase());
  }

  // Pass D: Discord invites — check before Pass B so they're
  // caught even when COMMON_TLDS doesn't include 'gg'.
  for (const match of text.matchAll(DISCORD_INVITE_RE)) {
    found.add(match[0].toLowerCase());
  }

  // Pass B: bare domains — apply TLD and false-positive validation.
  for (const match of text.matchAll(BARE_DOMAIN_RE)) {
    const candidate = match[0].toLowerCase();
    const tld       = candidate.split('.').pop();

    // Skip if TLD is not in our known list, or is a known file extension.
    if (!COMMON_TLDS.has(tld) || FALSE_POSITIVE_EXTS.has(tld)) continue;

    // Skip pure numeric patterns like "1.0.0" (version strings).
    if (/^\d+(\.\d+)+$/.test(candidate)) continue;

    // Skip if the candidate was already captured by Pass A
    // (protocol URLs also contain the bare domain, so we'd double-count).
    const alreadyCaptured = [...found].some(u => u.includes(candidate));
    if (!alreadyCaptured) found.add(candidate);
  }

  // Pass C: IP addresses — validate octets are in 0–255 range.
  for (const match of text.matchAll(IP_URL_RE)) {
    const parts = match[0].split(/[.:/]/);
    const octets = [parts[0], parts[1], parts[2], parts[3]].map(Number);
    const validOctets = octets.every(o => !isNaN(o) && o >= 0 && o <= 255);
    // Skip private/loopback ranges — these are overwhelmingly false
    // positives in tech communities where people discuss networking.
    const isPrivate = (
      (octets[0] === 10) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 127)
    );
    if (validOctets && !isPrivate) found.add(match[0].toLowerCase());
  }

  return [...found];
}

/**
 * Extracts the normalised "registered domain" from a URL string.
 * This is what we compare against allowedDomains / blockedDomains.
 *
 * Examples:
 *   "https://www.youtube.com/watch?v=abc" → "youtube.com"
 *   "m.reddit.com/r/gaming"               → "reddit.com"
 *   "discord.gg/myserver"                 → "discord.gg"
 *   "192.168.1.1:8080/path"               → "192.168.1.1"
 *
 * We implement a simplified "public suffix" extraction — strip common
 * sub-prefixes (www, m, mobile, cdn, static) and return the last two
 * labels of the hostname.  For two-part ccTLD second-levels like
 * "co.uk" we keep the last three labels.  This covers ~99% of
 * real-world link-filter use cases without requiring a full
 * public-suffix-list database.
 *
 * @param   {string} rawUrl  A URL string from extractUrls()
 * @returns {string}         Normalised domain for comparison
 */
function extractDomain(rawUrl) {
  // Ensure we have a parseable URL by adding a protocol if missing.
  let parseTarget = rawUrl;
  if (!/^[a-z]+:\/\//i.test(parseTarget)) {
    parseTarget = 'https://' + parseTarget;
  }

  let hostname;
  try {
    hostname = new URL(parseTarget).hostname.toLowerCase();
  } catch {
    // If URL() can't parse it, treat the whole raw string as the domain.
    hostname = rawUrl.toLowerCase().split('/')[0].split('?')[0].split(':')[0];
  }

  // Strip common sub-prefixes that don't affect site identity.
  hostname = hostname.replace(/^(www\.|m\.|mobile\.|cdn\.|static\.|img\.|assets\.)/i, '');

  // Detect two-part ccTLD second-levels: co.uk, com.au, org.uk, etc.
  const labels = hostname.split('.');
  const TWO_PART_SECOND_LEVELS = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'me']);
  if (
    labels.length >= 3 &&
    labels[labels.length - 1].length === 2 &&        // two-char ccTLD
    TWO_PART_SECOND_LEVELS.has(labels[labels.length - 2])
  ) {
    // e.g. ['bbc', 'co', 'uk'] → 'bbc.co.uk'
    return labels.slice(-3).join('.');
  }

  // Standard case: return the last two labels.
  return labels.slice(-2).join('.');
}

/**
 * Checks whether a given domain matches or is a subdomain of any
 * entry in a domain list.
 *
 * "youtube.com" is in ['youtube.com']             → true
 * "music.youtube.com" against ['youtube.com']     → true  (subdomain)
 * "evil-youtube.com" against ['youtube.com']      → false (not a subdomain)
 *
 * @param   {string}   domain      Normalised domain from extractDomain()
 * @param   {string[]} domainList  Array of domains from config
 * @returns {boolean}
 */
function domainMatchesList(domain, domainList) {
  for (const listed of domainList) {
    const norm = listed.toLowerCase().replace(/^(www\.|m\.)/i, '');
    // Exact match, or `domain` ends with `.${norm}` (subdomain).
    if (domain === norm || domain.endsWith(`.${norm}`)) return true;
  }
  return false;
}

// ══════════════════════════════════════════════════════════════
//  THREE-MODE DECISION LOGIC
// ══════════════════════════════════════════════════════════════

/**
 * Given a URL and the current config, decides whether this URL
 * should trigger an action.
 *
 * Returns an object: { blocked: boolean, reason: string|null }
 *
 * @param {string} url     Normalised URL string
 * @param {Object} config  The antiLink config block from DB
 */
function shouldBlock(url, config) {
  const domain = extractDomain(url);

  if (config.mode === 'all') {
    // Block everything unconditionally.
    return { blocked: true, reason: `All links are disabled in this server.` };
  }

  if (config.mode === 'whitelist') {
    // Block unless the domain is explicitly allowed.
    const allowed = domainMatchesList(domain, config.allowedDomains ?? []);
    return allowed
      ? { blocked: false, reason: null }
      : { blocked: true,  reason: `Links from **${domain}** are not permitted. Only approved domains are allowed.` };
  }

  if (config.mode === 'blacklist') {
    // Allow unless the domain is explicitly blocked.
    const blocked = domainMatchesList(domain, config.blockedDomains ?? []);
    return blocked
      ? { blocked: true,  reason: `Links from **${domain}** are blocked in this server.` }
      : { blocked: false, reason: null };
  }

  return { blocked: false, reason: null };
}

// ══════════════════════════════════════════════════════════════
//  MAIN MESSAGE HANDLER
// ══════════════════════════════════════════════════════════════

/**
 * Called by messageCreate.js for every guild message.
 * Analyses the message for URLs and acts if the config demands it.
 *
 * @param {Message} message
 * @param {Client}  client
 */
async function handleMessage(message, client) {
  // ── Absolute early exits ──────────────────────────────────
  if (!message.guild)     return;
  if (message.author.bot) return;
  if (message.webhookId)  return;
  if (!message.member)    return;

  let config;
  try {
    const settings = await getSettings(message.guild.id);
    config = settings.antiLink;
  } catch (err) {
    console.error('[AntiLink] Failed to load settings:', err.message);
    return;
  }

  if (!config?.enabled) return;

  const { guild, author, member, content = '' } = message;

  // ── Exemption checks ──────────────────────────────────────
  if (config.whitelist?.includes(author.id))                              return;
  if (config.exemptChannels?.includes(message.channel.id))                return;
  if (member.roles.cache.some(r => config.exemptRoles?.includes(r.id)))   return;

  // ── Extract and evaluate all URLs in the message text ─────
  const normalisedContent = normalise(content);
  const detectedUrls      = extractUrls(normalisedContent);

  // Find the first URL that the current mode says should be blocked.
  // We use the first blocked URL for the log message; all URLs in a
  // rule-breaking message are removed by deleting the whole message.
  let triggerUrl    = null;
  let triggerReason = null;

  for (const url of detectedUrls) {
    const { blocked, reason } = shouldBlock(url, config);
    if (blocked) {
      triggerUrl    = url;
      triggerReason = reason;
      break;
    }
  }

  // ── Embed URL inspection (if enabled and text pass was clean) ──
  // Discord auto-generates embed cards for URLs.  Even if the text
  // pass found nothing (e.g. the message only has an embed from a
  // prior edit), check the embed URLs here.
  if (!triggerUrl && config.checkEmbeds && message.embeds.length > 0) {
    for (const embed of message.embeds) {
      const embedUrl = embed.url ?? embed.thumbnail?.url ?? embed.image?.url;
      if (!embedUrl) continue;

      // Only check non-CDN embeds (Discord's own CDN generates embeds
      // for inline images and attachments which are not "links" in the
      // user-intent sense we're filtering).
      if (embedUrl.includes('cdn.discordapp.com') || embedUrl.includes('media.discordapp.net')) continue;

      const urls = extractUrls(normalise(embedUrl));
      for (const url of urls) {
        const { blocked, reason } = shouldBlock(url, config);
        if (blocked) {
          triggerUrl    = url;
          triggerReason = reason;
          break;
        }
      }
      if (triggerUrl) break;
    }
  }

  // ── Nothing blocked ───────────────────────────────────────
  if (!triggerUrl) return;

  // ── Notify the user via DM (best-effort, before deletion) ─
  // We DM before deleting so we can still identify the message
  // context for the user.  DM failure is silently swallowed.
  if (config.notifyUser) {
    const modeDescriptions = {
      all:       'This server does not permit any links.',
      whitelist: 'This server only permits links from specific approved domains.',
      blacklist: 'The link you posted is from a blocked domain.',
    };

    await author.send({
      embeds: [{
        color:  0xED4245,
        title:  '🔗  Link Removed',
        description: `Your message in **${guild.name}** was removed because it contained a link.\n\n**Reason:** ${triggerReason}`,
        fields: [
          { name: 'Server Policy', value: modeDescriptions[config.mode] ?? 'Links are restricted.', inline: false },
          ...(config.punishment !== 'delete_only'
            ? [{ name: 'Action Taken', value: `You have received a **${config.punishment}** for this violation.`, inline: false }]
            : []
          ),
        ],
        footer: { text: 'F.R.I.D.A.Y  •  Anti-Link  •  Contact a moderator if you believe this is an error' },
        timestamp: new Date().toISOString(),
      }],
    }).catch(() => {}); // user has DMs off — carry on
  }

  // ── Apply punishment (or delete-only) ─────────────────────
  const logReason = `Posted a blocked link (${triggerUrl}) — ${triggerReason}`;

  if (config.punishment === 'delete_only') {
    // Silent delete.  We still post to the mod-log but create
    // no infraction record — this keeps /warnings clean for
    // users who post a link by accident.
    if (message.deletable) await message.delete().catch(() => {});
    await postLinkLog({ guild, client, author, member, triggerUrl, reason: logReason, punishment: 'delete_only', config });
  } else {
    // For all other punishments, route through automodService.
    // It handles the delete, the infraction record, the DM, and the log.
    await automodService.punish({
      client,
      guild,
      target:       member,
      punishment:   config.punishment,
      reason:       logReason,
      duration:     config.punishment === 'mute' ? (config.muteDuration ?? 600_000) : null,
      system:       'ANTILINK',
      logChannelId: config.logChannelId,
      deleteMsg:    message,
      extraFields: [
        { name: '🔗  Blocked URL', value: `\`${triggerUrl.slice(0, 100)}\``, inline: false },
        { name: '📌  Channel',     value: `<#${message.channel.id}>`,         inline: true  },
        { name: '⚙️  Mode',        value: config.mode,                         inline: true  },
      ],
    });
  }
}

// ── Lightweight log poster for delete-only mode ────────────────
// automodService.postAutomodLog() requires a punishment that
// isn't 'delete_only', so we have a local version for that case.
async function postLinkLog({ guild, client, author, member, triggerUrl, reason, config }) {
  try {
    const GuildSettings = require('../models/GuildSettings');
    const settings      = await GuildSettings.forGuild(guild.id);
    const channelId     = config.logChannelId || settings.modLogChannelId || process.env.MOD_LOG_CHANNEL_ID;
    if (!channelId) return;

    const channel = await guild.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    await channel.send({
      embeds: [{
        color:  0x2B2D31,
        author: { name: `🔗  Link Removed  —  ${author.tag}`, icon_url: member.displayAvatarURL({ size: 64 }) },
        fields: [
          { name: 'User',        value: `<@${author.id}>\n\`${author.id}\``,                 inline: true  },
          { name: 'Channel',     value: `<#${guild.channels.cache.get(channel.id)?.id ?? '?'}>`, inline: true },
          { name: 'Action',      value: '🗑️ Message deleted (no further punishment)',          inline: false },
          { name: 'Blocked URL', value: `\`${triggerUrl.slice(0, 200)}\``,                   inline: false },
          { name: 'Reason',      value: reason.slice(0, 300),                                 inline: false },
        ],
        thumbnail: { url: member.displayAvatarURL({ size: 64 }) },
        timestamp: new Date().toISOString(),
        footer: { text: 'F.R.I.D.A.Y  •  Anti-Link' },
      }],
    });
  } catch (err) {
    console.error('[AntiLink] Failed to post delete-only log:', err.message);
  }
}

module.exports = { handleMessage, invalidateCache };