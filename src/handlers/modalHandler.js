// ─────────────────────────────────────────────────────────────
//  src/handlers/modalHandler.js  —  Modal Submit Handler
//
//  When a moderator clicks "Custom Reason" or needs to enter
//  a specific duration, F.R.I.D.A.Y presents a Discord Modal
//  (a popup text-input dialog).  When they submit it, the
//  interaction routes here.
//
//  Modals are ideal for free-form text because they:
//    • Give the user a dedicated, distraction-free input area
//    • Support multi-line input (for detailed reasons / notes)
//    • Are validated client-side before submission (min length)
//    • Don't clutter the channel with follow-up prompts
//
//  CUSTOM ID PROTOCOL
//  ──────────────────
//    friday_customreason_<pendingKey>  ← moderator typed a custom reason
//    friday_customduration_<pendingKey> ← moderator typed a custom duration
// ─────────────────────────────────────────────────────────────

const ms                          = require('ms');
const { errorEmbed, confirmationEmbed } = require('../utils/embedBuilder');
const { buildConfirmationComponents }  = require('../utils/componentBuilder');

async function handleModal(interaction, client) {
  const { customId } = interaction;
  if (!customId.startsWith('friday_')) return;

  const [, action, pendingKey] = customId.split('_');
  const pending = client.pendingActions?.get(pendingKey);

  if (!pending) {
    return interaction.reply({
      embeds:    [errorEmbed('Session Expired', 'This modal session has expired. Please run the command again.')],
      ephemeral: true,
    });
  }

  // ── Custom reason modal ───────────────────────────────────
  if (action === 'customreason') {
    const reason = interaction.fields.getTextInputValue('reason_input').trim();

    if (!reason || reason.length < 3) {
      return interaction.reply({
        embeds:    [errorEmbed('Invalid Reason', 'Please provide a reason of at least 3 characters.')],
        ephemeral: true,
      });
    }

    // Persist the user-typed reason into the pending action.
    pending.reason = reason;
    client.pendingActions.set(pendingKey, pending);

    const embed      = confirmationEmbed({ type: pending.type, target: pending.target, reason, duration: pending.duration });
    const components = buildConfirmationComponents(pendingKey);

    return interaction.update({ embeds: [embed], components });
  }

  // ── Custom duration modal ─────────────────────────────────
  if (action === 'customduration') {
    const rawDuration = interaction.fields.getTextInputValue('duration_input').trim();

    // `ms` converts "1h", "30m", "7d" etc. to milliseconds.
    // It returns undefined for unrecognised strings.
    const parsed = ms(rawDuration);
    if (!parsed || parsed <= 0) {
      return interaction.reply({
        embeds:    [errorEmbed('Invalid Duration', `\`${rawDuration}\` is not a valid duration. Use formats like \`30m\`, \`2h\`, \`7d\`.`)],
        ephemeral: true,
      });
    }

    pending.duration = parsed;
    client.pendingActions.set(pendingKey, pending);

    const embed      = confirmationEmbed({ type: pending.type, target: pending.target, reason: pending.reason, duration: parsed });
    const components = buildConfirmationComponents(pendingKey);

    return interaction.update({ embeds: [embed], components });
  }
}

module.exports = { handleModal };