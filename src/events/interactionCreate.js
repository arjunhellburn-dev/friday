// ─────────────────────────────────────────────────────────────
//  src/events/interactionCreate.js  —  Interaction Router
//
//  Every user interaction with the bot — whether a slash command,
//  a button click, a select menu choice, or a modal submit —
//  arrives here as a single 'interactionCreate' event.
//
//  This file's job is to inspect the interaction type and route
//  it to the correct handler.  Think of it as a traffic
//  controller at a busy intersection: it doesn't do any
//  moderation work itself; it just makes sure each interaction
//  reaches the right destination.
//
//  Architecture note — why one big event vs multiple events?
//  Discord only emits 'interactionCreate' (not separate events
//  per interaction type), so a single handler with type-checks
//  is the standard and most readable pattern.
// ─────────────────────────────────────────────────────────────

const chalk = require('chalk');
const { errorEmbed } = require('../utils/embedBuilder');

// Import specialised routers for component interactions.
// Commands handle their own buttons/modals by storing pending
// state keyed to interaction IDs, but a centralised router
// here lets us add auto-mod-triggered components in the future.
const { handleButton }      = require('../handlers/buttonHandler');
const { handleSelectMenu }  = require('../handlers/selectMenuHandler');
const { handleModal }       = require('../handlers/modalHandler');

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {

    // ── Slash Commands ────────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);

      if (!command) {
        console.warn(chalk.yellow(`  ⚠  Unknown command received: /${interaction.commandName}`));
        return interaction.reply({
          embeds:    [errorEmbed('Unknown Command', `I don't know the command \`/${interaction.commandName}\`. Try re-running \`npm run deploy\` to sync commands.`)],
          ephemeral: true,
        });
      }

      try {
        await command.execute(interaction, client);
      } catch (error) {
        console.error(chalk.red(`  ✖  Error in /${interaction.commandName}:`), error);

        // If the interaction hasn't been replied to yet, send an
        // ephemeral error.  If it already has, use followUp so we
        // don't throw a "InteractionAlreadyReplied" error on top.
        const replyFn = interaction.replied || interaction.deferred
          ? interaction.followUp.bind(interaction)
          : interaction.reply.bind(interaction);

        await replyFn({
          embeds:    [errorEmbed('Unexpected Error', 'Something went wrong while running that command. Please try again or contact a server admin.')],
          ephemeral: true,
        }).catch(() => {}); // final safety net — swallow if even this fails
      }
      return;
    }

    // ── Button Interactions ───────────────────────────────────
    if (interaction.isButton()) {
      await handleButton(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  Button handler error:'), err);
      });
      return;
    }

    // ── String Select Menu Interactions ───────────────────────
    if (interaction.isStringSelectMenu()) {
      await handleSelectMenu(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  SelectMenu handler error:'), err);
      });
      return;
    }

    // ── Modal Submit Interactions ─────────────────────────────
    if (interaction.isModalSubmit()) {
      await handleModal(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  Modal handler error:'), err);
      });
      return;
    }

    // Any other interaction type (e.g. autocomplete, context menus)
    // falls through here silently — we can add handlers as needed.
  },
};