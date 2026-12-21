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
const { errorEmbed, infoEmbed } = require('../utils/embedBuilder');
const { isDeveloper }           = require('../utils/permissions');
const { getMaintenanceState }   = require('../services/maintenanceService');
const { captureError }          = require('../services/errorLogService');

// Import specialised routers for component interactions.
// Commands handle their own buttons/modals by storing pending
// state keyed to interaction IDs, but a centralised router
// here lets us add auto-mod-triggered components in the future.
const { handleButton }      = require('../handlers/buttonHandler');
const { handleSelectMenu, handleUserSelectMenu } = require('../handlers/selectMenuHandler');
const { handleModal }       = require('../handlers/modalHandler');
const { toV2MessagePayload } = require('../utils/v2ComponentBuilder');

function wrapInteractionV2(interaction) {
  for (const method of ['reply', 'editReply', 'update', 'followUp']) {
    if (typeof interaction[method] === 'function') {
      const orig = interaction[method].bind(interaction);
      interaction[method] = (payload) => orig(toV2MessagePayload(payload));
    }
  }
}

module.exports = {
  name: 'interactionCreate',

  async execute(interaction, client) {
    wrapInteractionV2(interaction);

    // ── Autocomplete Interactions ─────────────────────────────
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (command?.autocomplete) {
        await command.autocomplete(interaction, client).catch(() => {});
      }
      return;
    }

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

      // Check global maintenance mode (developers bypass it)
      const maintenance = await getMaintenanceState().catch(() => ({ enabled: false }));
      if (maintenance.enabled && !command.devOnly) {
        const isDev = await isDeveloper(interaction.user, client);
        if (!isDev) {
          return interaction.reply({
            embeds:    [infoEmbed('Maintenance Mode', maintenance.reason)],
            ephemeral: true,
          });
        }
      }

      try {
        await command.execute(interaction, client);
      } catch (error) {
        console.error(chalk.red(`  ✖  Error in /${interaction.commandName}:`), error);
        captureError('slashCommand', error, {
          guildId: interaction.guildId,
          userId: interaction.user?.id,
          commandName: interaction.commandName,
        });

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
        captureError('buttonHandler', err, {
          guildId: interaction.guildId,
          userId: interaction.user?.id,
        });
      });
      return;
    }

    // ── String Select Menu Interactions ───────────────────────
    if (interaction.isStringSelectMenu()) {
      await handleSelectMenu(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  SelectMenu handler error:'), err);
        captureError('selectMenuHandler', err, {
          guildId: interaction.guildId,
          userId: interaction.user?.id,
        });
      });
      return;
    }

    // ── User Select Menu Interactions ─────────────────────────
    if (interaction.isUserSelectMenu()) {
      await handleUserSelectMenu(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  UserSelectMenu handler error:'), err);
        captureError('userSelectMenuHandler', err, {
          guildId: interaction.guildId,
          userId: interaction.user?.id,
        });
      });
      return;
    }

    // ── Modal Submit Interactions ─────────────────────────────
    if (interaction.isModalSubmit()) {
      await handleModal(interaction, client).catch(err => {
        console.error(chalk.red('  ✖  Modal handler error:'), err);
        captureError('modalHandler', err, {
          guildId: interaction.guildId,
          userId: interaction.user?.id,
        });
      });
      return;
    }

    // Any other interaction type (e.g. autocomplete, context menus)
    // falls through here silently — we can add handlers as needed.
  },
};