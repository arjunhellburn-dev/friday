const { addWallet, formatCoins } = require('./economyService');
const { successEmbed } = require('../utils/embedBuilder');

// Map<channelId, { target, min, max, attempts, reward, startedBy }>
const activeGames = new Map();

function startGame(channelId, { min = 1, max = 100, reward = 150, startedBy }) {
  if (activeGames.has(channelId)) {
    return { error: 'A number guessing game is already running in this channel!' };
  }
  const target = Math.floor(Math.random() * (max - min + 1)) + min;
  const game = { target, min, max, attempts: 0, reward, startedBy };
  activeGames.set(channelId, game);
  return { game };
}

function stopGame(channelId) {
  const game = activeGames.get(channelId);
  if (!game) return null;
  activeGames.delete(channelId);
  return game;
}

async function handleGuessMessage(message) {
  if (!message.guild || message.author?.bot) return;
  const game = activeGames.get(message.channel.id);
  if (!game) return;

  const trimmed = message.content?.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) return;

  const guess = Number.parseInt(trimmed, 10);
  if (guess < game.min || guess > game.max) return;

  game.attempts += 1;

  if (guess === game.target) {
    activeGames.delete(message.channel.id);
    if (game.reward > 0) {
      await addWallet(message.guild.id, message.author.id, game.reward).catch(() => {});
    }
    const rewardLine = game.reward > 0 ? `\nReward: ${formatCoins(game.reward)}` : '';
    await message.reply({
      embeds: [
        successEmbed(
          '🎉 Correct Guess!',
          `<@${message.author.id}> guessed the number **${game.target}** in **${game.attempts}** attempt(s)!${rewardLine}`
        ),
      ],
    }).catch(() => {});
    return;
  }

  const hint = guess < game.target ? '📈 Higher!' : '📉 Lower!';
  await message.react(guess < game.target ? '⬆️' : '⬇️').catch(() => {});
  if (game.attempts % 3 === 0) {
    await message.reply({ content: `${hint} (Attempt #${game.attempts})`, allowedMentions: { repliedUser: false } }).catch(() => {});
  }
}

module.exports = {
  activeGames,
  startGame,
  stopGame,
  handleGuessMessage,
};
