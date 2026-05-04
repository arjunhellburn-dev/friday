// ─────────────────────────────────────────────────────────────
//  src/events/ready.js  —  Bot Ready Event
//
//  The 'ready' event fires once after the Discord WebSocket
//  connection is established and the client's internal cache
//  has been populated.  It is the earliest safe moment to
//  interact with guilds, channels, and members.
//
//  We set once:true so this fires exactly once per process
//  lifetime, even if the bot temporarily disconnects and
//  reconnects (which triggers 'ready' again on some gateway
//  resume events in older discord.js versions).
// ─────────────────────────────────────────────────────────────

const chalk = require('chalk');
const { ActivityType } = require('discord.js');

module.exports = {
  name:  'ready',
  once:  true,

  execute(client) {
    console.log(chalk.green.bold(`\n  ✔  F.R.I.D.A.Y is online as ${client.user.tag}`));
    console.log(chalk.cyan(`  ↳  Watching ${client.guilds.cache.size} guild(s)\n`));

    // Set a rotating presence so the bot looks alive in the
    // member list.  We cycle through a few statuses every 30s.
    const activities = [
      { name: 'Bot is on duty 🕒',     type: ActivityType.Watching },
      { name: 'Moderators',  type: ActivityType.Listening },
      { name: 'Over your safety 🛡️', type: ActivityType.Watching },
    ];

    let idx = 0;
    const setActivity = () => {
      client.user.setActivity(activities[idx]);
      idx = (idx + 1) % activities.length;
    };

    setActivity();                            // set immediately on startup
    setInterval(setActivity, 30_000);         // rotate every 30 seconds
  },
};