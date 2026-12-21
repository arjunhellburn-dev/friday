const { isDeveloper } = require('./permissions');
const { errorEmbed } = require('./embedBuilder');

/**
 * Guards a developer-only interaction. Returns true if allowed;
 * otherwise sends an ephemeral error and returns false.
 */
async function requireDeveloper(interaction, client) {
  const allowed = await isDeveloper(interaction.user, client);
  if (allowed) return true;

  await interaction.reply({
    embeds: [errorEmbed('Developer Only', 'This command is restricted to F.R.I.D.A.Y developers and bot owners.')],
    ephemeral: true,
  });
  return false;
}

module.exports = { requireDeveloper };
