// ─────────────────────────────────────────────────────────────
//  src/models/Infraction.js  —  Infraction Schema
//
//  Every moderation action (ban, kick, mute, warn) creates one
//  Infraction document.  Think of this collection as the bot's
//  "paper trail" — it is the source of truth for /warnings,
//  mod-log embeds, the case ID system, and appeal handling.
//
//  Schema design decisions worth noting:
//    • guildId is stored on every document so a single Atlas
//      cluster can serve multiple guilds without ambiguity.
//    • caseId is a monotonically increasing integer scoped to
//      each guild (guild 1 has cases 1, 2, 3 … independently
//      of guild 2).  This mirrors how real ticketing systems
//      work and makes logs easy to read.
//    • expiresAt is nullable — a null value means permanent.
//    • active reflects whether a time-limited punishment is
//      currently being enforced (lets us skip expired records
//      in queries without deleting them, preserving history).
// ─────────────────────────────────────────────────────────────

const { Schema, model, models } = require('mongoose');
const Counter = require('./Counter');

const InfractionSchema = new Schema(
  {
    // ── Identification ────────────────────────────────────────
    caseId: {
      type:     Number,
      required: true,
    },
    guildId: {
      type:     String,
      required: true,
      index:    true,   // queried on nearly every operation
    },

    // ── Users involved ────────────────────────────────────────
    targetId: {
      type:     String,
      required: true,
      index:    true,   // /warnings <user> queries by this field
    },
    targetTag: {
      type:     String, // stored for display even after user leaves
      required: true,
    },
    moderatorId: {
      type:     String,
      required: true,
    },
    moderatorTag: {
      type:     String,
      required: true,
    },

    // ── Action details ────────────────────────────────────────
    type: {
      type:     String,
      required: true,
      enum:     ['BAN', 'TEMPBAN', 'KICK', 'MUTE', 'UNMUTE', 'UNBAN', 'WARN'],
    },
    reason: {
      type:    String,
      default: 'No reason provided.',
    },

    // ── Time bounding ─────────────────────────────────────────
    duration: {
      type:    Number,   // duration in milliseconds; null = permanent
      default: null,
    },
    expiresAt: {
      type:    Date,     // computed: createdAt + duration
      default: null,
    },
    active: {
      type:    Boolean,  // false once expired / manually lifted
      default: true,
    },
  },
  {
    // Mongoose automatically adds createdAt and updatedAt fields.
    // createdAt doubles as the "punished at" timestamp in logs.
    timestamps: true,
  }
);

// ── Compound index ────────────────────────────────────────────
// The most common query pattern is "all infractions for user X
// in guild Y", so a compound index eliminates full-collection
// scans for that path.
InfractionSchema.index({ guildId: 1, targetId: 1 });

// Also index by (guildId, caseId) so case-lookup by number is fast.
InfractionSchema.index({ guildId: 1, caseId: 1 }, { unique: true });

// ── Static helper: next case ID for a guild ───────────────────
// Mongoose statics are methods on the Model class (not instances).
// We call this before creating every infraction so each guild
// gets its own auto-incrementing case counter.
InfractionSchema.statics.nextCaseId = async function (guildId) {
  // 1. Try to find the counter first.
  let counter = await Counter.findOne({ guildId });

  // 2. If it doesn't exist, we need to initialize it from existing infractions.
  if (!counter) {
    const latestInfraction = await this.findOne({ guildId })
      .sort({ caseId: -1 })
      .select('caseId')
      .lean();

    const startId = latestInfraction ? latestInfraction.caseId : 0;

    // Use upsert to avoid race conditions during initialization.
    // If another process created it in the meantime, this will just return it.
    counter = await Counter.findOneAndUpdate(
      { guildId },
      { $setOnInsert: { lastCaseId: startId } },
      { upsert: true, new: true }
    );
  }

  // 3. Atomically increment and return the new ID.
  counter = await Counter.findOneAndUpdate(
    { guildId },
    { $inc: { lastCaseId: 1 } },
    { new: true }
  );

  return counter.lastCaseId;
};

// Prevent "Cannot overwrite model once compiled" error when the
// file is re-required in a hot-reload dev environment.
module.exports = models.Infraction ?? model('Infraction', InfractionSchema);