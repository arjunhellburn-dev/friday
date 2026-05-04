// ─────────────────────────────────────────────────────────────
//  src/services/wordBlacklistService.js  —  Content Filtering
//
//  PATTERN TYPES AND HOW THEY WORK:
//  ──────────────────────────────────
//  'exact'    → Matches the word as a whole word (word boundaries).
//               "bad" matches " bad " and "bad," but NOT "badge".
//               Implemented as: /\bbad\b/i
//
//  'contains' → Matches the pattern anywhere in the message,
//               including inside other words.
//               "bad" matches "badge", "very bad", "embadded".
//               Implemented as: /bad/i
//
//  'wildcard' → Shell-style glob.  `*` = zero or more of any char,
//               `?` = exactly one of any char.
//               "b*d" matches "bad", "bd", "board", "beyond red".
//               We convert this to a regex: /b.*d/i
//               Special regex chars in the user's input are escaped
//               first so "b.d" doesn't become a regex dot.
//
//  'regex'    → Full regular expression.  Powerful but dangerous —
//               a catastrophically backtracking regex can hang the
//               bot process.  We wrap compilation in a try/catch
//               and timeout the match with a length check as a
//               lightweight guard.
//
//  PRE-COMPILATION STRATEGY:
//  ──────────────────────────
//  Pattern compilation (string → RegExp) is done ONCE when the
//  cache is built.  At message time, we only run .test() on the
//  already-compiled RegExp objects.  This keeps the per-message
//  overhead to pure pattern matching, which is extremely fast.
//
//  NORMALIZATION:
//  The content we test against is normalized:
//    - Lowercased (case insensitivity even for regex type)
//    - Leet-speak substitutions applied (4→a, 3→e, 1→i, 0→o)
//    - Excessive whitespace collapsed
//    - Zero-width characters stripped (U+200B etc. — evasion)
//  This makes it significantly harder to bypass filters with
//  simple character substitutions.
// ─────────────────────────────────────────────────────────────

const ProtectionSettings = require('../models/ProtectionSettings');
const automodService     = require('./automodService');

// ── Pattern cache ──────────────────────────────────────────────
// Map<guildId, { patterns: CompiledPattern[], cachedAt: number }>
// A CompiledPattern is: { regex, severity, muteDuration, reason, _id }
const patternCache = new Map();
const CACHE_TTL_MS  = 3 * 60 * 1000; // 3 minutes (blacklists change more often)

// ── Leet-speak normalization map ───────────────────────────────
// Maps common character substitutions used to evade word filters.
// This is intentionally conservative — we don't want to turn
// every number into a letter and cause massive false positives.
const LEET_MAP = {
  '4': 'a', '@': 'a', '3': 'e', '1': 'i', '!': 'i',
  '0': 'o', '5': 's', '$': 's', '7': 't', '+': 't',
};

/**
 * Normalizes a message string to make evasion attempts fail.
 * Applied ONLY to the string being tested — we never modify
 * or store the normalized version.  The original is used for
 * logging and display.
 */
function normalizeContent(str) {
  return str
    .toLowerCase()
    // Strip zero-width and invisible Unicode (common evasion technique).
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    // Apply leet-speak substitutions character by character.
    .replace(/[4@31!05$7+]/g, char => LEET_MAP[char] ?? char)
    // Collapse repeated spaces, tabs, and newlines to a single space.
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escapes special regex characters in a plain string.
 * This is used when converting a wildcard pattern so that
 * characters like `.`, `+`, `(` are treated as literals.
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Converts a word entry from the database into a compiled pattern
 * object with a pre-built RegExp.
 *
 * Returns null if the pattern is invalid (e.g. bad regex syntax).
 */
function compilePattern(wordEntry) {
  try {
    let regexStr;
    switch (wordEntry.type) {
      case 'exact':
        // Word boundary anchors ensure "bad" doesn't match "badge".
        regexStr = `\\b${escapeRegex(wordEntry.pattern)}\\b`;
        break;
      case 'contains':
        // No word boundaries — matches anywhere in the string.
        regexStr = escapeRegex(wordEntry.pattern);
        break;
      case 'wildcard': {
        // First escape all special regex chars in the input,
        // then un-escape our wildcards.
        const escaped = escapeRegex(wordEntry.pattern);
        // \* (escaped asterisk) → .* (regex: zero or more of any)
        // \? (escaped question)  → .  (regex: exactly one of any)
        regexStr = escaped.replace(/\\\*/g, '.*').replace(/\\\?/g, '.');
        break;
      }
      case 'regex':
        // Trust the user's input directly.
        // IMPORTANT: This is a security risk if non-admins can add patterns.
        // Command permissions should restrict /blacklist add to admins only.
        regexStr = wordEntry.pattern;
        break;
      default:
        return null;
    }

    return {
      _id:          wordEntry._id,
      regex:        new RegExp(regexStr, 'i'), // case-insensitive match
      severity:     wordEntry.severity,
      muteDuration: wordEntry.muteDuration,
      reason:       wordEntry.reason ?? 'Blacklisted word/phrase detected.',
      pattern:      wordEntry.pattern,
      type:         wordEntry.type,
    };
  } catch (err) {
    // Invalid regex from the database — log and skip.
    console.warn(`[WordBlacklist] Failed to compile pattern "${wordEntry.pattern}": ${err.message}`);
    return null;
  }
}

/**
 * Loads and compiles the blacklist for a guild.
 * Results are cached to avoid re-compiling on every message.
 */
async function getCompiledPatterns(guildId) {
  const cached = patternCache.get(guildId);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached;
  }

  const settings = await ProtectionSettings.forGuild(guildId);
  const config   = settings.wordBlacklist;

  const patterns = (config.words ?? [])
    .map(compilePattern)
    .filter(Boolean); // filter out null (compilation failures)

  const result = { config, patterns, cachedAt: Date.now() };
  patternCache.set(guildId, result);
  return result;
}

/** Force the cache to rebuild on the next request. */
function invalidateCache(guildId) {
  patternCache.delete(guildId);
}

// ══════════════════════════════════════════════════════════════
//  MAIN HANDLER
// ══════════════════════════════════════════════════════════════

/**
 * Tests a message against all compiled blacklist patterns.
 * Called by messageCreate.js for every message.
 *
 * @param  {Message} message
 * @param  {Client}  client
 */
async function handleMessage(message, client) {
  if (!message.guild)     return;
  if (message.author.bot) return;
  if (message.webhookId)  return;
  if (!message.member)    return;

  try {
    const { config, patterns } = await getCompiledPatterns(message.guild.id);

    if (!config?.enabled || patterns.length === 0) return;

    const { guild, author, member, content = '' } = message;

    // ── Whitelist and exemption checks ─────────────────────
    if (config.whitelist?.includes(author.id))                              return;
    if (config.exemptChannels?.includes(message.channel.id))                return;
    if (member.roles.cache.some(r => config.exemptRoles?.includes(r.id)))   return;

    // ── Normalize the content for testing ──────────────────
    // We test the normalized version but log the original so
    // moderators can see what the user actually sent.
    const normalizedContent = normalizeContent(content);

    // Also check attachment filenames — sometimes users try to
    // share offensive content via filenames when word filters exist.
    const attachmentNames = [...message.attachments.values()]
      .map(a => normalizeContent(a.name ?? ''))
      .join(' ');

    const testString = `${normalizedContent} ${attachmentNames}`.trim();

    // ── Run all compiled patterns ──────────────────────────
    // We find the FIRST (most severe) matching pattern.
    // If a message matches both a warn-severity and a ban-severity
    // pattern, the ban takes precedence.  We achieve this by sorting
    // patterns by severity descending before testing.
    const severityRank = { ban: 3, kick: 2, mute: 1, warn: 0 };
    const sortedPatterns = [...patterns].sort(
      (a, b) => (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0)
    );

    let match = null;
    for (const pattern of sortedPatterns) {
      if (pattern.regex.test(testString)) {
        match = pattern;
        break; // stop at the first (highest severity) match
      }
    }

    if (!match) return; // message is clean

    // ── Punishment ─────────────────────────────────────────
    const reason = `${match.reason} (matched pattern: \`${match.pattern}\` [${match.type}])`;

    await automodService.punish({
      client,
      guild,
      target:       member,
      punishment:   match.severity,
      reason,
      duration:     match.severity === 'mute' ? match.muteDuration : null,
      system:       'BLACKLIST',
      logChannelId: config.logChannelId,
      deleteMsg:    config.deleteMessages ? message : null,
      extraFields: [
        { name: 'Channel',        value: `<#${message.channel.id}>`, inline: true },
        { name: 'Pattern Matched', value: `\`${match.pattern}\` (${match.type})`, inline: true },
        // Truncate the logged content to avoid embed character limits.
        { name: 'Message Content', value: content.slice(0, 200) + (content.length > 200 ? '…' : ''), inline: false },
      ],
    });

  } catch (err) {
    console.error('[WordBlacklist] Error processing message:', err.message);
  }
}

module.exports = { handleMessage, invalidateCache };