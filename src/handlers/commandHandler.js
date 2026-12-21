// ─────────────────────────────────────────────────────────────
//  src/handlers/commandHandler.js  —  Dynamic Command Loader
//
//  This handler uses Node's `fs` module to scan the commands
//  directory at startup and load every file automatically.
//
//  The key architectural insight here is "convention over
//  configuration": instead of maintaining a manual registry
//  list, we agree that every .js file inside src/commands/**
//  exports an object with { data, execute }.  The handler
//  enforces that contract and skips files that don't meet it.
//
//  This pattern means adding a new command is as simple as
//  dropping a new file in the right folder — no imports, no
//  registration arrays to update.  F.R.I.D.A.Y will pick it
//  up on the next restart automatically.
// ─────────────────────────────────────────────────────────────

const fs     = require('fs');
const path   = require('path');
const { Collection } = require('discord.js');
const chalk  = require('chalk');

/**
 * Recursively collects all .js file paths under a directory.
 * This lets us organise commands into sub-folders (e.g. /moderation,
 * /utility, /config) without changing the loader.
 *
 * @param  {string} dir  — Absolute path to scan
 * @returns {string[]}   — Array of absolute file paths
 */
function collectFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath));  // recurse
    } else if (entry.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Loads all commands from src/commands/ into client.commands.
 *
 * client.commands is a discord.js Collection (a Map with extra
 * utility methods).  The key is the command name (string), and
 * the value is the exported command module object.
 *
 * @param {Client} client  — The Discord client instance
 */
async function loadCommands(client) {
  // Attach the commands Collection directly to the client so
  // the interactionCreate event handler can access it without
  // any additional imports.
  client.commands = new Collection();

  const commandsDir = path.join(__dirname, '..', 'commands');
  const files       = collectFiles(commandsDir);

  let loaded = 0;
  let skipped = 0;

  for (const file of files) {
    try {
      const command = require(file);

      // Contract validation: every command needs at minimum
      // a SlashCommandBuilder in `data` and an async `execute`.
      if (!command.data || !command.execute) {
        console.warn(chalk.yellow(`  ⚠  Skipping ${path.basename(file)} — missing 'data' or 'execute' export.`));
        skipped++;
        continue;
      }

      if (!command.category) {
        command.category = path.basename(path.dirname(file));
      }

      client.commands.set(command.data.name, command);
      console.log(chalk.gray(`  ↳  Loaded command: /${command.data.name}`));
      loaded++;
    } catch (error) {
      console.error(chalk.red(`  ✖  Failed to load ${path.basename(file)}:`), error.message);
      skipped++;
    }
  }

  console.log(chalk.green(`\n  ✔  Commands loaded: ${loaded} ready, ${skipped} skipped.\n`));
}

module.exports = loadCommands;