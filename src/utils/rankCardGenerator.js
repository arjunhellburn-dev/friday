const { createCanvas } = require('@napi-rs/canvas');
const {
  fetchAvatarImage,
  extractDominantHsl,
  buildPaletteFromHsl,
} = require('./welcomeBannerGenerator');

const CARD_WIDTH = 900;
const CARD_HEIGHT = 280;
const LEFT_WIDTH = 270;
const AVATAR_RADIUS = 86;
const AVATAR_CX = 135;
const AVATAR_CY = 140;

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Generates an avatar-color-adaptive Canvas rank card matching the welcome banner aesthetic.
 * @param {object} opts
 * @param {import('discord.js').GuildMember | { displayName?: string, user: { username?: string, displayAvatarURL?: Function } }} opts.member
 * @param {number} opts.level
 * @param {number} opts.xp
 * @param {number} opts.neededXp
 * @param {number} opts.rank
 * @param {number} opts.totalMessages
 * @returns {Promise<{ buffer: Buffer, accentColor: number }>}
 */
async function generateRankCard({ member, level, xp, neededXp, rank, totalMessages }) {
  const displayName = member?.displayName || member?.user?.username || 'Member';
  const avatarUrl = typeof member?.user?.displayAvatarURL === 'function'
    ? member.user.displayAvatarURL({ extension: 'png', size: 512 })
    : null;

  const avatarImg = await fetchAvatarImage(avatarUrl);
  const dom = extractDominantHsl(avatarImg);
  const palette = buildPaletteFromHsl(dom);

  const canvas = createCanvas(CARD_WIDTH, CARD_HEIGHT);
  const ctx = canvas.getContext('2d');

  // Left fluted panel
  const fluteCount = 15;
  const fluteWidth = LEFT_WIDTH / fluteCount;
  for (let i = 0; i < fluteCount; i++) {
    const x = i * fluteWidth;
    const grad = ctx.createLinearGradient(x, 0, x + fluteWidth, 0);
    grad.addColorStop(0, palette.fluteDark);
    grad.addColorStop(0.25, palette.fluteMid);
    grad.addColorStop(0.55, palette.fluteHighlight);
    grad.addColorStop(0.85, palette.fluteMid);
    grad.addColorStop(1, palette.fluteEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, fluteWidth + 0.5, CARD_HEIGHT);
  }

  // Right gradient panel
  const bg = ctx.createRadialGradient(LEFT_WIDTH + 180, CARD_HEIGHT * 0.4, 30, LEFT_WIDTH + 280, CARD_HEIGHT * 0.5, 480);
  bg.addColorStop(0, palette.rightCenter);
  bg.addColorStop(0.55, palette.rightMid);
  bg.addColorStop(1, palette.rightEdge);
  ctx.fillStyle = bg;
  ctx.fillRect(LEFT_WIDTH, 0, CARD_WIDTH - LEFT_WIDTH, CARD_HEIGHT);

  // Seam shadow
  const seam = ctx.createLinearGradient(LEFT_WIDTH - 2, 0, LEFT_WIDTH + 14, 0);
  seam.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  seam.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = seam;
  ctx.fillRect(LEFT_WIDTH - 2, 0, 16, CARD_HEIGHT);

  // Circular avatar with drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.arc(AVATAR_CX, AVATAR_CY, AVATAR_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = '#141416';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(AVATAR_CX, AVATAR_CY, AVATAR_RADIUS, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, AVATAR_CX - AVATAR_RADIUS, AVATAR_CY - AVATAR_RADIUS, AVATAR_RADIUS * 2, AVATAR_RADIUS * 2);
  } else {
    ctx.fillStyle = palette.rightMid;
    ctx.fillRect(AVATAR_CX - AVATAR_RADIUS, AVATAR_CY - AVATAR_RADIUS, AVATAR_RADIUS * 2, AVATAR_RADIUS * 2);
    ctx.fillStyle = '#e8e5df';
    ctx.font = '68px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((displayName || '?').trim().charAt(0).toUpperCase(), AVATAR_CX, AVATAR_CY + 4);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(AVATAR_CX, AVATAR_CY, AVATAR_RADIUS, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.avatarRing;
  ctx.stroke();
  ctx.restore();

  // Right-side typography & XP bar
  const textX = LEFT_WIDTH + 44;
  const barWidth = CARD_WIDTH - textX - 44;

  // Rank & Level header
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b5b2ac';
  ctx.font = '24px Georgia, "Times New Roman", serif';
  ctx.fillText(`RANK #${rank}  •  ${totalMessages.toLocaleString()} MSGS`, textX, 66);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2f0ec';
  ctx.font = 'bold 28px Georgia, "Times New Roman", serif';
  ctx.fillText(`LEVEL ${level}`, CARD_WIDTH - 44, 66);

  // Display name
  ctx.textAlign = 'left';
  const safeName = (displayName || 'Member').trim() || 'Member';
  let nameSize = 46;
  ctx.font = `${nameSize}px Georgia, "Times New Roman", serif`;
  while (nameSize > 24 && ctx.measureText(safeName).width > barWidth) {
    nameSize -= 2;
    ctx.font = `${nameSize}px Georgia, "Times New Roman", serif`;
  }
  ctx.fillStyle = '#f2f0ec';
  ctx.fillText(safeName, textX, 128, barWidth);

  // XP progress bar
  const barY = 168;
  const barH = 26;
  const ratio = neededXp > 0 ? Math.max(0, Math.min(1, xp / neededXp)) : 0;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  drawRoundedRect(ctx, textX, barY, barWidth, barH, 13);
  ctx.fill();

  const fillW = Math.max(barH, Math.round(barWidth * ratio));
  if (ratio > 0) {
    const barGrad = ctx.createLinearGradient(textX, barY, textX + fillW, barY);
    barGrad.addColorStop(0, palette.fluteMid);
    barGrad.addColorStop(1, palette.fluteHighlight);
    ctx.fillStyle = barGrad;
    drawRoundedRect(ctx, textX, barY, fillW, barH, 13);
    ctx.fill();
  }

  // XP label below bar
  ctx.fillStyle = '#c4c1bc';
  ctx.font = '20px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${xp.toLocaleString()} / ${neededXp.toLocaleString()} XP`, textX, 228);

  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(ratio * 100)}%`, CARD_WIDTH - 44, 228);
  ctx.restore();

  return {
    buffer: canvas.toBuffer('image/png'),
    accentColor: palette.accentInt,
  };
}

module.exports = {
  generateRankCard,
  CARD_WIDTH,
  CARD_HEIGHT,
};
