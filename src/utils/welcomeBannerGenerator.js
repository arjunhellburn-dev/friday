const { createCanvas, loadImage } = require('@napi-rs/canvas');

const BANNER_WIDTH = 900;
const BANNER_HEIGHT = 360;
const LEFT_PANEL_WIDTH = 350;
const AVATAR_RADIUS = 108;
const AVATAR_CX = 175;
const AVATAR_CY = 180;

/**
 * Loads an image from URL using global fetch (Node 18+).
 * @param {string} url
 * @returns {Promise<import('@napi-rs/canvas').Image|null>}
 */
async function fetchAvatarImage(url) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    return await loadImage(Buffer.from(arrayBuf));
  } catch {
    return null;
  }
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  switch (max) {
    case r: h = (g - b) / d + (g < b ? 6 : 0); break;
    case g: h = (b - r) / d + 2; break;
    default: h = (r - g) / d + 4; break;
  }
  return { h: (h / 6) * 360, s, l };
}

function hslToCss(h, s, l) {
  return `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function hslToInt(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }

  const ri = Math.round((r + m) * 255);
  const gi = Math.round((g + m) * 255);
  const bi = Math.round((b + m) * 255);
  return (ri << 16) | (gi << 8) | bi;
}

/**
 * Extracts the dominant hue & saturation from an avatar image using a 32x32 sample.
 * Prioritizes vibrant pixels while falling back cleanly for monochrome avatars.
 * @param {import('@napi-rs/canvas').Image|null} avatarImg
 * @returns {{ h: number, s: number, l: number }}
 */
function extractDominantHsl(avatarImg) {
  if (!avatarImg) return { h: 28, s: 0.08, l: 0.25 };

  const sampleSize = 32;
  const sampleCanvas = createCanvas(sampleSize, sampleSize);
  const sCtx = sampleCanvas.getContext('2d');
  sCtx.drawImage(avatarImg, 0, 0, sampleSize, sampleSize);

  const { data } = sCtx.getImageData(0, 0, sampleSize, sampleSize);
  const hueBuckets = new Array(24).fill(0);
  const bucketSat = new Array(24).fill(0);
  let totalWeight = 0;
  let satSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;

    const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    // Down-weight near-black and near-white pixels
    const lumWeight = l < 0.07 || l > 0.93 ? 0.15 : 1.0;
    const weight = lumWeight * (0.15 + s * 3.0);

    const bucket = Math.floor((h % 360) / 15);
    hueBuckets[bucket] += weight;
    bucketSat[bucket] += s * weight;
    totalWeight += weight;
    satSum += s * weight;
  }

  if (totalWeight === 0) return { h: 28, s: 0.08, l: 0.25 };

  let bestBucket = 0;
  for (let b = 1; b < hueBuckets.length; b++) {
    if (hueBuckets[b] > hueBuckets[bestBucket]) bestBucket = b;
  }

  const dominantHue = bestBucket * 15 + 7.5;
  const avgSat = hueBuckets[bestBucket] > 0 ? bucketSat[bestBucket] / hueBuckets[bestBucket] : satSum / totalWeight;
  return { h: dominantHue, s: avgSat, l: 0.35 };
}

/**
 * Builds a dark, high-contrast banner color palette from the avatar's dominant HSL.
 * @param {{ h: number, s: number, l: number }} dom
 */
function buildPaletteFromHsl(dom) {
  const isMonochrome = dom.s < 0.08;
  const h = isMonochrome ? 28 : dom.h;
  const s = isMonochrome ? 0.07 : Math.min(0.55, Math.max(0.22, dom.s * 0.72));

  return {
    fluteDark: hslToCss(h, s * 0.85, 0.11),
    fluteMid: hslToCss(h, s * 0.9, 0.22),
    fluteHighlight: hslToCss(h, s * 0.75, 0.40),
    fluteEdge: hslToCss(h, s * 0.85, 0.10),
    rightCenter: hslToCss(h, s * 0.85, 0.22),
    rightMid: hslToCss(h, s * 0.85, 0.15),
    rightEdge: hslToCss(h, s * 0.9, 0.09),
    avatarRing: hslToCss(h, s * 0.8, 0.08),
    accentInt: hslToInt(h, Math.min(0.65, s * 1.1), 0.32),
  };
}

/**
 * Draws the vertical fluted/ribbed background on the left panel using the avatar palette.
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {ReturnType<typeof buildPaletteFromHsl>} palette
 */
function drawFlutedPanel(ctx, palette) {
  const fluteCount = 19;
  const fluteWidth = LEFT_PANEL_WIDTH / fluteCount;

  for (let i = 0; i < fluteCount; i++) {
    const x = i * fluteWidth;
    const grad = ctx.createLinearGradient(x, 0, x + fluteWidth, 0);
    grad.addColorStop(0, palette.fluteDark);
    grad.addColorStop(0.25, palette.fluteMid);
    grad.addColorStop(0.55, palette.fluteHighlight);
    grad.addColorStop(0.85, palette.fluteMid);
    grad.addColorStop(1, palette.fluteEdge);

    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, fluteWidth + 0.5, BANNER_HEIGHT);
  }

  const vignette = ctx.createLinearGradient(0, 0, 0, BANNER_HEIGHT);
  vignette.addColorStop(0, 'rgba(10, 10, 12, 0.38)');
  vignette.addColorStop(0.25, 'rgba(10, 10, 12, 0)');
  vignette.addColorStop(0.75, 'rgba(10, 10, 12, 0)');
  vignette.addColorStop(1, 'rgba(10, 10, 12, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, LEFT_PANEL_WIDTH, BANNER_HEIGHT);
}

/**
 * Draws the smooth gradient on the right panel using the avatar palette.
 * @param {import('@napi-rs/canvas').SKRSContext2D} ctx
 * @param {ReturnType<typeof buildPaletteFromHsl>} palette
 */
function drawRightPanel(ctx, palette) {
  const bg = ctx.createRadialGradient(
    LEFT_PANEL_WIDTH + 150,
    BANNER_HEIGHT * 0.42,
    30,
    LEFT_PANEL_WIDTH + 240,
    BANNER_HEIGHT * 0.5,
    460
  );
  bg.addColorStop(0, palette.rightCenter);
  bg.addColorStop(0.55, palette.rightMid);
  bg.addColorStop(1, palette.rightEdge);

  ctx.fillStyle = bg;
  ctx.fillRect(LEFT_PANEL_WIDTH, 0, BANNER_WIDTH - LEFT_PANEL_WIDTH, BANNER_HEIGHT);

  const seam = ctx.createLinearGradient(LEFT_PANEL_WIDTH - 2, 0, LEFT_PANEL_WIDTH + 14, 0);
  seam.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  seam.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = seam;
  ctx.fillRect(LEFT_PANEL_WIDTH - 2, 0, 16, BANNER_HEIGHT);
}

/**
 * Draws the circular member avatar with drop shadow and subtle border ring.
 */
function drawCircularAvatar(ctx, avatarImg, displayName, palette) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 6;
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
    ctx.drawImage(
      avatarImg,
      AVATAR_CX - AVATAR_RADIUS,
      AVATAR_CY - AVATAR_RADIUS,
      AVATAR_RADIUS * 2,
      AVATAR_RADIUS * 2
    );
  } else {
    ctx.fillStyle = palette.rightMid;
    ctx.fillRect(
      AVATAR_CX - AVATAR_RADIUS,
      AVATAR_CY - AVATAR_RADIUS,
      AVATAR_RADIUS * 2,
      AVATAR_RADIUS * 2
    );
    const initial = (displayName || '?').trim().charAt(0).toUpperCase();
    ctx.fillStyle = '#e8e5df';
    ctx.font = '84px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial, AVATAR_CX, AVATAR_CY + 4);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(AVATAR_CX, AVATAR_CY, AVATAR_RADIUS, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = palette.avatarRing;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(AVATAR_CX, AVATAR_CY, AVATAR_RADIUS - 1.5, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the "Welcome" label and member display name in serif typography.
 */
function drawWelcomeText(ctx, displayName) {
  const textX = LEFT_PANEL_WIDTH + 48;
  const maxWidth = BANNER_WIDTH - textX - 36;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#c4c1bc';
  ctx.font = '36px Georgia, "Times New Roman", serif';
  ctx.fillText('Welcome', textX, 148);

  const safeName = (displayName || 'Member').trim() || 'Member';
  let fontSize = 62;
  ctx.font = `${fontSize}px Georgia, "Times New Roman", serif`;
  while (fontSize > 26 && ctx.measureText(safeName).width > maxWidth) {
    fontSize -= 2;
    ctx.font = `${fontSize}px Georgia, "Times New Roman", serif`;
  }

  ctx.fillStyle = '#f2f0ec';
  ctx.fillText(safeName, textX, 222, maxWidth);
  ctx.restore();
}

/**
 * Generates a PNG welcome banner buffer colored according to the member's profile picture.
 * @param {import('discord.js').GuildMember | { displayName?: string, user: { username?: string, displayAvatarURL?: Function } }} member
 * @returns {Promise<{ buffer: Buffer, accentColor: number }>}
 */
async function generateWelcomeBannerWithColor(member) {
  const displayName = member?.displayName || member?.user?.username || 'Member';
  const avatarUrl = typeof member?.user?.displayAvatarURL === 'function'
    ? member.user.displayAvatarURL({ extension: 'png', size: 512 })
    : null;

  const avatarImg = await fetchAvatarImage(avatarUrl);
  const dominantHsl = extractDominantHsl(avatarImg);
  const palette = buildPaletteFromHsl(dominantHsl);

  const canvas = createCanvas(BANNER_WIDTH, BANNER_HEIGHT);
  const ctx = canvas.getContext('2d');

  drawFlutedPanel(ctx, palette);
  drawRightPanel(ctx, palette);
  drawCircularAvatar(ctx, avatarImg, displayName, palette);
  drawWelcomeText(ctx, displayName);

  return {
    buffer: canvas.toBuffer('image/png'),
    accentColor: palette.accentInt,
  };
}

/**
 * Backwards-compatible wrapper returning just the PNG buffer.
 */
async function generateWelcomeBanner(member) {
  const { buffer } = await generateWelcomeBannerWithColor(member);
  return buffer;
}

module.exports = {
  generateWelcomeBanner,
  generateWelcomeBannerWithColor,
  fetchAvatarImage,
  extractDominantHsl,
  buildPaletteFromHsl,
  BANNER_WIDTH,
  BANNER_HEIGHT,
};
