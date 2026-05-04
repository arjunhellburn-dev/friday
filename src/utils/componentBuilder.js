// ─────────────────────────────────────────────────────────────
//  src/utils/componentBuilder.js  —  UI Component Factory
//
//  Discord Component V2 introduces a richer set of interactive
//  elements: buttons, select menus, text inputs (modals), and
//  action rows.  This file is the single place where all of
//  those are constructed.
//
//  WHY centralise component building?
//  ───────────────────────────────────
//  If button customIds are defined in five different command
//  files, a typo in one place silently breaks just that command.
//  Putting all components here means:
//    • CustomId strings exist in exactly one place.
//    • The handler files (buttonHandler, etc.) and this file
//      use the same protocol — no drift possible.
//    • Future style changes (e.g. button colours) update
//      every flow simultaneously.
//
//  Component Layout Rules (Discord limits):
//    • Max 5 ActionRows per message.
//    • Max 5 Buttons per ActionRow.
//    • Max 1 SelectMenu per ActionRow.
//    • Max 25 options in a SelectMenu.
//    • Max 5 TextInput components per Modal.
// ─────────────────────────────────────────────────────────────

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');

// ── Confirmation flow components ──────────────────────────────
//
// buildConfirmationComponents returns the two action rows shown
// during the confirmation step of every moderation command:
//   Row 1: ✅ Confirm  |  ❌ Cancel
// The pendingKey ties these buttons back to the correct entry
// in client.pendingActions so the buttonHandler knows what to do.
function buildConfirmationComponents(pendingKey) {
  const confirmButton = new ButtonBuilder()
    .setCustomId(`friday_confirm_${pendingKey}`)
    .setLabel('Confirm Action')
    .setEmoji('✅')
    .setStyle(ButtonStyle.Success);

  const cancelButton = new ButtonBuilder()
    .setCustomId(`friday_cancel_${pendingKey}`)
    .setLabel('Cancel')
    .setEmoji('❌')
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder().addComponents(confirmButton, cancelButton);
  return [row];
}

// ── Reason preset select menu ─────────────────────────────────
//
// Used in multi-step flows where the moderator can pick a
// reason from the guild's configured presets instead of typing.
// Pass `presets` from GuildSettings.reasonPresets.
function buildReasonSelectMenu(pendingKey, presets = []) {
  const options = presets.map(preset =>
    new StringSelectMenuOptionBuilder()
      .setLabel(preset)
      .setValue(preset)
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`friday_reason_${pendingKey}`)
    .setPlaceholder('Choose a preset reason…')
    .addOptions(options);

  return new ActionRowBuilder().addComponents(menu);
}

// ── Custom reason modal ───────────────────────────────────────
//
// Discord Modals are the only way to collect free-form text
// from users after an initial slash command.  They appear as
// a popup dialog with a title and one or more text inputs.
function buildReasonModal(pendingKey) {
  const modal = new ModalBuilder()
    .setCustomId(`friday_customreason_${pendingKey}`)
    .setTitle('Enter a Custom Reason');

  const reasonInput = new TextInputBuilder()
    .setCustomId('reason_input')
    .setLabel('Reason for this action')
    .setStyle(TextInputStyle.Paragraph)       // multi-line
    .setMinLength(3)
    .setMaxLength(512)
    .setPlaceholder('Describe the reason clearly…')
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
  return modal;
}

// ── Custom duration modal ─────────────────────────────────────
//
// Lets moderators enter a duration like "1h", "2d 12h", "30m"
// rather than selecting from a fixed list.
function buildDurationModal(pendingKey) {
  const modal = new ModalBuilder()
    .setCustomId(`friday_customduration_${pendingKey}`)
    .setTitle('Enter a Custom Duration');

  const durationInput = new TextInputBuilder()
    .setCustomId('duration_input')
    .setLabel('Duration (e.g. 30m, 2h, 7d)')
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(20)
    .setPlaceholder('e.g. 1h, 2d, 30m')
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(durationInput));
  return modal;
}

// ── Post-action appeal button ─────────────────────────────────
//
// Added to the DM notification sent to punished users so they
// have a clear, immediate way to appeal.
function buildAppealComponents(pendingKey) {
  const appealButton = new ButtonBuilder()
    .setCustomId(`friday_appeal_${pendingKey}`)
    .setLabel('Appeal this Decision')
    .setEmoji('📩')
    .setStyle(ButtonStyle.Primary);

  return [new ActionRowBuilder().addComponents(appealButton)];
}

// ── Warning list navigation (future pagination) ───────────────
function buildWarningNavComponents(targetId, currentPage, totalPages) {
  const prev = new ButtonBuilder()
    .setCustomId(`friday_warnprev_${targetId}_${currentPage}`)
    .setLabel('← Previous')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(currentPage <= 1);

  const pageIndicator = new ButtonBuilder()
    .setCustomId('friday_pagelabel')
    .setLabel(`Page ${currentPage} / ${totalPages}`)
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(true);  // disabled buttons act as labels

  const next = new ButtonBuilder()
    .setCustomId(`friday_warnnext_${targetId}_${currentPage}`)
    .setLabel('Next →')
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(currentPage >= totalPages);

  return [new ActionRowBuilder().addComponents(prev, pageIndicator, next)];
}

module.exports = {
  buildConfirmationComponents,
  buildReasonSelectMenu,
  buildReasonModal,
  buildDurationModal,
  buildAppealComponents,
  buildWarningNavComponents,
};