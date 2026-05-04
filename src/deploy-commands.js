// ─────────────────────────────────────────────────────────────
//  src/deploy-commands.js  —  Slash Command Deployment Script
//
//  Run this ONCE whenever you add or edit a command:
//    npm run deploy
//
//  WHY A SEPARATE SCRIPT?
//  ───────────────────────
//  Discord's slash commands are not automatically discovered.
//  You must explicitly "register" them via the REST API before
//  they appear in the Discord client's autocomplete UI.
//  Registration is a separate HTTP PUT request — it doesn't
//  happen at bot login.
//
//  TWO DEPLOYMENT MODES:
//  ──────────────────────
//  1. GUILD-SPECIFIC (GUILD_ID is set in .env)
//     Commands appear instantly in the target guild.
//     Use this during development — fast feedback.
//
//  2. GLOBAL (GUILD_ID is blank)
//     Commands roll out to ALL guilds the bot is in.
//     Takes up to 1 hour to propagate via Discord's CDN.
//     Use this for production releases.
//
//  Discord enforces a rate limit of 200 command registrations
//  per day per application.  The PUT /commands endpoint is an
//  overwrite (not additive), so registering 10 commands counts
//  as 1 request, not 10.
//
//  The script exits with code 0 on success, non-zero on failure,
//  so it plays nicely with CI/CD pipelines.
// ─────────────────────────────────────────────────────────────

require('dotenv').config();

const { REST, Routes } = require('discord.js');
const fs    = require('fs');
const path  = require('path');
const chalk = require('chalk');

// ── Collect all command data objects ──────────────────────────
// We only need the `data` (SlashCommandBuilder) from each command
// file — we don't need (and shouldn't import) the execute function.
function collectCommandData(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectCommandData(full));
    } else if (entry.name.endsWith('.js')) {
      try {
        const cmd = require(full);
        if (cmd?.data?.toJSON) {
          results.push(cmd.data.toJSON());
          console.log(chalk.gray(`  ↳  Queued: /${cmd.data.name}`));
        }
      } catch (err) {
        console.warn(chalk.yellow(`  ⚠  Skipped ${entry.name}: ${err.message}`));
      }
    }
  }
  return results;
}

async function deploy() {
  const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

  if (!DISCORD_TOKEN || !CLIENT_ID) {
    console.error(chalk.red('  ✖  DISCORD_TOKEN and CLIENT_ID must be set in .env'));
    process.exit(1);
  }

  const commandsDir = path.join(__dirname, 'commands');
  console.log(chalk.cyan('\n  🚀  Collecting command definitions…\n'));
  const commands = collectCommandData(commandsDir);

  if (commands.length === 0) {
    console.error(chalk.red('  ✖  No valid commands found.'));
    process.exit(1);
  }

  // Create a REST client with your bot token.
  // The REST class handles rate limiting and retries automatically.
  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

  try {
    console.log(chalk.cyan(`\n  📡  Deploying ${commands.length} command(s)…`));

    let route;
    let scope;

    if (GUILD_ID) {
      // Guild-specific deployment — instant, for development.
      route = Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID);
      scope = `guild ${GUILD_ID}`;
    } else {
      // Global deployment — up to 1h propagation, for production.
      route = Routes.applicationCommands(CLIENT_ID);
      scope = 'all guilds (global)';
    }

    // PUT replaces ALL commands atomically — removed files are
    // automatically de-registered without any extra cleanup.
    const data = await rest.put(route, { body: commands });

    console.log(chalk.green(`\n  ✔  Successfully deployed ${data.length} command(s) to ${scope}.\n`));
  } catch (error) {
    console.error(chalk.red('  ✖  Deployment failed:'), error);
    process.exit(1);
  }
}

deploy();