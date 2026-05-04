// ─────────────────────────────────────────────────────────────
//  src/handlers/eventHandler.js  —  Dynamic Event Loader
//
//  The event handler mirrors the command handler's philosophy:
//  scan a directory, validate a contract, register automatically.
//
//  Each file in src/events/ must export:
//    name    — the discord.js event name (e.g. 'interactionCreate')
//    once    — (optional) boolean; if true, use client.once()
//              instead of client.on() so the handler fires only
//              the first time the event occurs (useful for 'ready')
//    execute — async function that receives the event arguments
//
//  Using client.on() vs client.once():
//    client.on()   → fires every time the event occurs
//    client.once() → fires only the very first time, then detaches
//    The 'ready' event should always use once:true because the
//    bot only starts up once per process lifetime.
// ─────────────────────────────────────────────────────────────

const fs    = require('fs');
const path  = require('path');
const chalk = require('chalk');

/**
 * Loads all event files from src/events/ and registers them
 * as listeners on the Discord client.
 *
 * @param {Client} client  — The Discord client instance
 */
async function loadEvents(client) {
  const eventsDir = path.join(__dirname, '..', 'events');
  const files     = fs.readdirSync(eventsDir).filter(f => f.endsWith('.js'));

  let loaded = 0;

  for (const file of files) {
    try {
      const event = require(path.join(eventsDir, file));

      if (!event.name || !event.execute) {
        console.warn(chalk.yellow(`  ⚠  Skipping event file ${file} — missing 'name' or 'execute'.`));
        continue;
      }

      if (event.once) {
        // One-time events (like 'ready') are registered with once()
        // so they don't accumulate duplicate listeners on hot reloads.
        client.once(event.name, (...args) => event.execute(...args, client));
      } else {
        client.on(event.name, (...args) => event.execute(...args, client));
      }

      console.log(chalk.gray(`  ↳  Registered event: ${event.name}${event.once ? ' (once)' : ''}`));
      loaded++;
    } catch (error) {
      console.error(chalk.red(`  ✖  Failed to load event ${file}:`), error.message);
    }
  }

  console.log(chalk.green(`  ✔  Events loaded: ${loaded} registered.\n`));
}

module.exports = loadEvents;