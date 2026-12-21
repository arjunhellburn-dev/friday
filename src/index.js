// ─────────────────────────────────────────────────────────────
//  src/index.js  —  F.R.I.D.A.Y  Entry Point
//
//  This is the "front door" of the application.  Its only job
//  is to wire the three pillars together:
//    1. Database connection  (MongoDB via Mongoose)
//    2. Discord client       (discord.js v14)
//    3. Handler bootstrap    (commands + events)
//
//  Keeping this file thin makes it easy to reason about startup
//  order and to swap any pillar later without touching the rest.
// ─────────────────────────────────────────────────────────────

require('dotenv').config();

const { Client, GatewayIntentBits, Partials } = require('discord.js');
const chalk = require('chalk');

const connectDB          = require('./services/database');
const loadCommands       = require('./handlers/commandHandler');
const loadEvents         = require('./handlers/eventHandler');
const { captureError }   = require('./services/errorLogService');

// ── 1. Create the Discord client ───────────────────────────────
//
// Intents declare to Discord which events your bot wants to
// receive.  Only request what you genuinely need — Discord can
// throttle bots that request unnecessary high-volume intents.
//
// Partials allow the bot to receive events for objects it has
// not fully cached yet (e.g. a DM channel opened for the first
// time, or a message that was deleted before being cached).
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,                // guild create/update/delete
    GatewayIntentBits.GuildMembers,          // member join/leave/update — needed for mute, autorole, invites
    GatewayIntentBits.GuildMessages,         // messages — needed for /clear, automod
    GatewayIntentBits.GuildMessageReactions, // reactions — needed for /reactionrole, /starboard
    GatewayIntentBits.GuildInvites,          // invites — needed for /invite, /invites
    GatewayIntentBits.GuildVoiceStates,      // voice states — needed for /jointocreate
    GatewayIntentBits.GuildModeration,       // ban add/remove events
    GatewayIntentBits.MessageContent,        // read message content for /clear, automod
    GatewayIntentBits.DirectMessages,        // DM punishment notifications
  ],
  partials: [
    Partials.Channel,  // allows DMs to non-cached users
    Partials.Message,
    Partials.GuildMember,
    Partials.Reaction,
  ],
});

client.on('error', err => {
  console.error(chalk.red('  ✖  Discord client error:'), err);
  captureError('client.error', err);
});

process.on('unhandledRejection', reason => {
  console.error(chalk.red('  ✖  Unhandled rejection:'), reason);
  captureError('process.unhandledRejection', reason);
});

process.on('uncaughtException', err => {
  console.error(chalk.red('  ✖  Uncaught exception:'), err);
  captureError('process.uncaughtException', err);
});

// ── 2. Bootstrap everything, then log in ───────────────────────
//
// We use an async IIFE (Immediately Invoked Function Expression)
// so we can safely use await at the top level before Node 22's
// native top-level await becomes universal.
(async () => {
  try {
    console.log(chalk.cyan('\n  🤖  F.R.I.D.A.Y  is booting...\n'));

    // Connect to MongoDB first — commands & events may rely on
    // models being registered, so we want the connection alive.
    await connectDB();

    // Register all slash commands and attach them to client.commands
    await loadCommands(client);

    // Attach every event listener in src/events/
    await loadEvents(client);

    // Finally, authenticate with Discord
    await client.login(process.env.DISCORD_TOKEN);

  } catch (error) {
    console.error(chalk.red('  ✖  Fatal startup error:'), error);
    process.exit(1); // exit with error code so process managers auto-restart
  }
})();

// ── 3. Graceful shutdown ───────────────────────────────────────
//
// When the process receives SIGINT (Ctrl-C) or SIGTERM (Docker
// stop / pm2 reload), we destroy the Discord WebSocket cleanly
// and close the MongoDB connection before the process exits.
// This prevents "connection closed unexpectedly" errors in logs.
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function shutdown(signal) {
  console.log(chalk.yellow(`\n  ⚡  Received ${signal} — shutting down gracefully…`));
  client.destroy();
  await connectDB.closeDB();
  console.log(chalk.green('  ✔  Goodbye.\n'));
  process.exit(0);
}