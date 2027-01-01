const { createCanvas } = require('@napi-rs/canvas');
const { fetchAvatarImage } = require('./welcomeBannerGenerator');

const CARD_WIDTH = 960;
const CARD_HEIGHT = 540;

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

function drawSparkle(ctx, cx, cy, size, color = '#f6d365', alpha = 0.9) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.quadraticCurveTo(cx, cy, cx + size, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + size);
  ctx.quadraticCurveTo(cx, cy, cx - size, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStar5(ctx, cx, cy, outerR, innerR, fill = '#f8d25c', stroke = '#b87d14') {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeartIcon(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.bezierCurveTo(-34, 2, -34, -24, -15, -24);
  ctx.bezierCurveTo(-5, -24, 0, -14, 0, -10);
  ctx.bezierCurveTo(0, -14, 5, -24, 15, -24);
  ctx.bezierCurveTo(34, -24, 34, 2, 0, 22);
  ctx.closePath();

  const grad = ctx.createLinearGradient(-20, -24, 20, 24);
  grad.addColorStop(0, '#ffa3c4');
  grad.addColorStop(0.55, '#f46d9a');
  grad.addColorStop(1, '#c94474');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#3b1d2a';
  ctx.stroke();

  // Gloss highlight
  ctx.beginPath();
  ctx.ellipse(-12, -13, 6, 3.5, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fill();
  ctx.restore();
}

function drawPotionIcon(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);

  // Cork
  ctx.fillStyle = '#c4905a';
  ctx.strokeStyle = '#3b2416';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -7, -34, 14, 10, 3);
  ctx.fill();
  ctx.stroke();

  // Flask neck + body
  ctx.beginPath();
  ctx.moveTo(-8, -24);
  ctx.lineTo(8, -24);
  ctx.lineTo(8, -14);
  ctx.quadraticCurveTo(26, -4, 25, 14);
  ctx.quadraticCurveTo(24, 28, 0, 28);
  ctx.quadraticCurveTo(-24, 28, -25, 14);
  ctx.quadraticCurveTo(-26, -4, -8, -14);
  ctx.closePath();

  ctx.fillStyle = 'rgba(180, 220, 255, 0.25)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#89b4d8';
  ctx.stroke();

  // Glowing blue XP liquid
  ctx.save();
  ctx.clip();
  const liq = ctx.createLinearGradient(0, -2, 0, 28);
  liq.addColorStop(0, '#4cc9ff');
  liq.addColorStop(0.5, '#1c86ee');
  liq.addColorStop(1, '#104e9e');
  ctx.fillStyle = liq;
  ctx.fillRect(-26, -2, 52, 32);

  // Liquid surface
  ctx.beginPath();
  ctx.ellipse(0, -2, 20, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#7ee0ff';
  ctx.fill();
  ctx.restore();

  // XP tag
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  drawRoundedRect(ctx, -12, 4, 24, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#144c8a';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('XP', 0, 11);

  ctx.restore();
}

function drawRankCrestIcon(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer laurel glow
  ctx.shadowColor = 'rgba(246, 211, 101, 0.45)';
  ctx.shadowBlur = 12;

  // Laurel wings
  ctx.fillStyle = '#d98a18';
  ctx.beginPath();
  ctx.ellipse(-22, 4, 8, 20, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(22, 4, 8, 20, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  // Shield / Crest
  ctx.beginPath();
  ctx.moveTo(0, -25);
  ctx.lineTo(20, -14);
  ctx.lineTo(16, 12);
  ctx.lineTo(0, 26);
  ctx.lineTo(-16, 12);
  ctx.lineTo(-20, -14);
  ctx.closePath();

  const gold = ctx.createLinearGradient(-18, -24, 18, 24);
  gold.addColorStop(0, '#ffe985');
  gold.addColorStop(0.5, '#f5b027');
  gold.addColorStop(1, '#b8680a');
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#633404';
  ctx.stroke();

  drawStar5(ctx, 0, 1, 10, 4.5, '#fff6cc', '#b8680a');
  ctx.restore();
}

/**
 * Generates the F.R.I.D.A.Y Leveling / Rank card matching the plum-gold aesthetic.
 * @param {object} opts
 * @param {import('discord.js').GuildMember | { displayName?: string, user: { username?: string, displayAvatarURL?: Function } }} opts.member
 * @param {number} opts.level
 * @param {number} opts.xp
 * @param {number} opts.neededXp
 * @param {number} opts.rank
 * @param {string} [opts.headerText]
 * @returns {Promise<{ buffer: Buffer, accentColor: number }>}
 */
async function generateRankCard({ member, level, xp, neededXp, rank, headerText = 'LEVEL UP' }) {
  const displayName = member?.displayName || member?.user?.username || 'Member';
  const avatarUrl = typeof member?.user?.displayAvatarURL === 'function'
    ? member.user.displayAvatarURL({ extension: 'png', size: 512 })
    : null;

  const avatarImg = await fetchAvatarImage(avatarUrl);
  const canvas = createCanvas(CARD_WIDTH, CARD_HEIGHT);
  const ctx = canvas.getContext('2d');

  // Outer rounded clip + plum/mauve radial background
  drawRoundedRect(ctx, 0, 0, CARD_WIDTH, CARD_HEIGHT, 26);
  ctx.clip();

  const bg = ctx.createRadialGradient(260, 150, 40, 480, 270, 680);
  bg.addColorStop(0, '#6c4d63');
  bg.addColorStop(0.45, '#4b3448');
  bg.addColorStop(1, '#231926');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle outer gold border
  ctx.save();
  drawRoundedRect(ctx, 1.5, 1.5, CARD_WIDTH - 3, CARD_HEIGHT - 3, 25);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(232, 198, 128, 0.45)';
  ctx.stroke();
  ctx.restore();

  // Top header glow + "LEVEL UP" / "RANK CARD"
  ctx.save();
  const topGlow = ctx.createRadialGradient(CARD_WIDTH / 2, 24, 10, CARD_WIDTH / 2, 24, 210);
  topGlow.addColorStop(0, 'rgba(246, 211, 101, 0.16)');
  topGlow.addColorStop(1, 'rgba(246, 211, 101, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(CARD_WIDTH / 2 - 220, 0, 440, 70);

  ctx.strokeStyle = 'rgba(246, 211, 101, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(CARD_WIDTH / 2 - 125, 36);
  ctx.lineTo(CARD_WIDTH / 2 - 68, 36);
  ctx.moveTo(CARD_WIDTH / 2 + 68, 36);
  ctx.lineTo(CARD_WIDTH / 2 + 125, 36);
  ctx.stroke();

  ctx.fillStyle = '#f5e4b8';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(headerText, CARD_WIDTH / 2, 36);
  drawSparkle(ctx, CARD_WIDTH / 2, 12, 7, '#f6d365', 0.9);
  ctx.restore();

  // Avatar with warm golden glow ring
  const avX = 175;
  const avY = 200;
  const avR = 104;

  ctx.save();
  ctx.shadowColor = 'rgba(255, 216, 125, 0.65)';
  ctx.shadowBlur = 28;
  ctx.beginPath();
  ctx.arc(avX, avY, avR + 7, 0, Math.PI * 2);
  const ringGrad = ctx.createLinearGradient(avX - avR, avY - avR, avX + avR, avY + avR);
  ringGrad.addColorStop(0, '#fff2c2');
  ringGrad.addColorStop(0.5, '#f2c15a');
  ringGrad.addColorStop(1, '#d1922e');
  ctx.fillStyle = ringGrad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(avX, avY, avR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, avX - avR, avY - avR, avR * 2, avR * 2);
  } else {
    ctx.fillStyle = '#3b2838';
    ctx.fillRect(avX - avR, avY - avR, avR * 2, avR * 2);
    ctx.fillStyle = '#f5e4b8';
    ctx.font = 'bold 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((displayName || '?').trim().charAt(0).toUpperCase(), avX, avY + 4);
  }
  ctx.restore();

  // Cute star badge on bottom-right of avatar
  drawStar5(ctx, avX + 76, avY + 78, 22, 10, '#ffe17d', '#c4831a');

  // Sparkles flanking avatar
  drawSparkle(ctx, 50, 150, 9, '#f6d365', 0.85);
  drawSparkle(ctx, 44, 198, 7, '#f6d365', 0.7);
  drawSparkle(ctx, 54, 248, 6, '#f6d365', 0.75);
  drawSparkle(ctx, 298, 150, 9, '#f6d365', 0.85);

  // Username + star
  const rightX = 338;
  const pillW = 576;
  const safeName = (displayName || 'Member').trim() || 'Member';

  ctx.save();
  let nameSize = 44;
  ctx.font = `600 ${nameSize}px sans-serif`;
  while (nameSize > 24 && ctx.measureText(safeName).width > pillW - 44) {
    nameSize -= 2;
    ctx.font = `600 ${nameSize}px sans-serif`;
  }
  const nameGrad = ctx.createLinearGradient(rightX, 110, rightX, 158);
  nameGrad.addColorStop(0, '#fff7dc');
  nameGrad.addColorStop(1, '#efc062');
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = nameGrad;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(safeName, rightX, 148);

  const nameW = ctx.measureText(safeName).width;
  drawStar5(ctx, rightX + nameW + 16, 134, 8, 3.6, '#f6d365', null);
  ctx.restore();

  // Cream/parchment XP pill bar
  const pillY = 200;
  const pillH = 66;
  const ratio = neededXp > 0 ? Math.max(0, Math.min(1, xp / neededXp)) : 0;

  ctx.save();
  drawRoundedRect(ctx, rightX, pillY, pillW, pillH, pillH / 2);
  const pillBg = ctx.createLinearGradient(rightX, pillY, rightX, pillY + pillH);
  pillBg.addColorStop(0, '#ede4d3');
  pillBg.addColorStop(1, '#d8ccb7');
  ctx.fillStyle = pillBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#241a24';
  ctx.stroke();

  // Progress fill inside pill (subtle warm gold tint from LVL badge)
  const badgeW = 84;
  const trackW = pillW - badgeW;
  if (ratio > 0) {
    ctx.save();
    drawRoundedRect(ctx, rightX + 2, pillY + 2, pillW - 4, pillH - 4, (pillH - 4) / 2);
    ctx.clip();
    const fillGrad = ctx.createLinearGradient(rightX + badgeW, pillY, rightX + badgeW + trackW * ratio, pillY);
    fillGrad.addColorStop(0, 'rgba(242, 193, 90, 0.38)');
    fillGrad.addColorStop(1, 'rgba(242, 193, 90, 0.16)');
    ctx.fillStyle = fillGrad;
    ctx.fillRect(rightX + badgeW - 14, pillY, trackW * ratio + 14, pillH);
    ctx.restore();
  }

  // Dark brown/charcoal LVL badge on left end of pill
  drawRoundedRect(ctx, rightX + 2, pillY + 2, badgeW, pillH - 4, (pillH - 4) / 2);
  ctx.fillStyle = '#3b2c1d';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8d7b7';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('LVL', rightX + 2 + badgeW / 2, pillY + 22);

  ctx.fillStyle = '#f6d365';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(String(level), rightX + 2 + badgeW / 2, pillY + 50);

  // XP numbers right-aligned inside pill
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const totalText = ` / ${neededXp.toLocaleString()}`;
  ctx.font = '22px sans-serif';
  const totalW = ctx.measureText(totalText).width;
  ctx.fillStyle = '#7a6b58';
  ctx.fillText(totalText, rightX + pillW - 24, pillY + pillH / 2);

  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#2b5580';
  ctx.fillText(xp.toLocaleString(), rightX + pillW - 24 - totalW, pillY + pillH / 2);
  ctx.restore();

  // Bottom 3-column stats panel
  const panX = 28;
  const panY = 366;
  const panW = CARD_WIDTH - 56;
  const panH = 146;

  ctx.save();
  drawRoundedRect(ctx, panX, panY, panW, panH, 22);
  ctx.fillStyle = 'rgba(20, 14, 24, 0.56)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(232, 198, 128, 0.45)';
  ctx.stroke();

  drawRoundedRect(ctx, panX + 6, panY + 6, panW - 12, panH - 12, 17);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(232, 198, 128, 0.22)';
  ctx.stroke();

  // Vertical column dividers
  const colW = panW / 3;
  ctx.strokeStyle = 'rgba(232, 198, 128, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(panX + colW, panY + 26);
  ctx.lineTo(panX + colW, panY + panH - 26);
  ctx.moveTo(panX + colW * 2, panY + 26);
  ctx.lineTo(panX + colW * 2, panY + panH - 26);
  ctx.stroke();
  ctx.restore();

  // Column 1: LEVEL (Heart)
  drawHeartIcon(ctx, panX + 62, panY + 74);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a89ba6';
  ctx.font = '16px sans-serif';
  ctx.fillText('LEVEL', panX + 116, panY + 58);
  ctx.fillStyle = '#f6d365';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(String(level), panX + 116, panY + 102);

  // Column 2: XP (Potion)
  drawPotionIcon(ctx, panX + colW + 64, panY + 74);
  ctx.fillStyle = '#a89ba6';
  ctx.font = '16px sans-serif';
  ctx.fillText('XP', panX + colW + 114, panY + 58);

  const xpStr = xp.toLocaleString();
  ctx.font = 'bold 28px sans-serif';
  ctx.fillStyle = '#3b76b8';
  ctx.fillText(xpStr, panX + colW + 114, panY + 100);
  const xpW = ctx.measureText(xpStr).width;
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#9a8f9a';
  ctx.fillText(` / ${neededXp.toLocaleString()}`, panX + colW + 114 + xpW, panY + 100);

  // Column 3: RANK (Crest)
  drawRankCrestIcon(ctx, panX + colW * 2 + 64, panY + 74);
  ctx.fillStyle = '#a89ba6';
  ctx.font = '16px sans-serif';
  ctx.fillText('RANK', panX + colW * 2 + 114, panY + 58);
  ctx.fillStyle = '#a855f7';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(String(rank), panX + colW * 2 + 114, panY + 102);
  ctx.restore();

  // Subtle corner sparkles on bottom panel
  drawSparkle(ctx, panX + 18, panY + 18, 4, '#f6d365', 0.6);
  drawSparkle(ctx, panX + panW - 18, panY + 18, 4, '#f6d365', 0.6);
  drawSparkle(ctx, panX + panW / 2, panY + 14, 5, '#f6d365', 0.7);

  return {
    buffer: canvas.toBuffer('image/png'),
    accentColor: 0x6c4d63,
  };
}

module.exports = {
  generateRankCard,
  CARD_WIDTH,
  CARD_HEIGHT,
};
