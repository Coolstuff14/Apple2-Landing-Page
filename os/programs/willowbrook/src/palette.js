// Authentic Red-on-Cream English Transferware Palette & Engraving Primitives

export const PALETTE = {
  CREAM: '#F6F1E5',
  CREAM_LIGHT: '#FCF9F2',
  CREAM_SHADE: '#EDE3D0',
  INK_DARK: '#631C12',
  INK: '#8C2D1F',
  INK_MID: '#AD4E3D',
  INK_LIGHT: '#CC978B',
  INK_FAINT: 'rgba(140, 45, 31, 0.16)',
  INK_SOFT: 'rgba(140, 45, 31, 0.35)'
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draws copperplate stippled dots inside an ellipse, denser toward the bottom-right shadow edge.
 */
export function drawStippleEllipse(ctx, cx, cy, rx, ry, count, seed, color = PALETTE.INK, dotSize = 1.25, shadowBias = 0.45) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const dx = Math.cos(angle) * r;
    const dy = Math.sin(angle) * r;
    // Bias dots slightly toward lower/shadow half
    if (shadowBias > 0 && dy < -0.25 && rng() < shadowBias) continue;
    const px = cx + dx * rx;
    const py = cy + dy * ry;
    ctx.fillRect(px, py, dotSize, dotSize);
  }
  ctx.restore();
}

/**
 * Draws parallel copperplate hatching lines clipped to a rectangle.
 */
export function drawHatchRect(ctx, x, y, w, h, spacing = 4, angleDeg = -35, color = PALETTE.INK_MID, lineWidth = 0.85) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const diag = Math.hypot(w, h) + spacing * 2;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.beginPath();
  for (let d = -diag / 2; d <= diag / 2; d += spacing) {
    const px = cx + d * -sin;
    const py = cy + d * cos;
    ctx.moveTo(px - cos * diag, py - sin * diag);
    ctx.lineTo(px + cos * diag, py + sin * diag);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws cross-hatching inside a rectangular region.
 */
export function drawCrossHatchRect(ctx, x, y, w, h, spacing = 5, color = PALETTE.INK_MID, lineWidth = 0.8) {
  drawHatchRect(ctx, x, y, w, h, spacing, -38, color, lineWidth);
  drawHatchRect(ctx, x, y, w, h, spacing * 1.15, 38, color, lineWidth * 0.85);
}

/**
 * Draws a fanned grass tuft matching the foreground tufts in the transferware mug.
 */
export function drawGrassTuft(ctx, x, y, scale = 1, color = PALETTE.INK, sway = 0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1 * scale;
  ctx.lineCap = 'round';
  const blades = [-0.55, -0.28, 0, 0.25, 0.52];
  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    const h = (8 + (i % 2) * 3) * scale;
    ctx.beginPath();
    ctx.moveTo(x + b * 4 * scale, y);
    ctx.quadraticCurveTo(
      x + (b * 7 + sway * 1.5) * scale,
      y - h * 0.55,
      x + (b * 10 + sway * 2.5) * scale,
      y - h
    );
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a softly stippled cumulus cloud cluster like the mug's sky.
 */
export function drawStippleCloud(ctx, x, y, scale = 1, seed = 101) {
  const puffs = [
    { dx: 0, dy: 0, rx: 28, ry: 14, n: 95 },
    { dx: -22, dy: 4, rx: 18, ry: 11, n: 55 },
    { dx: 24, dy: 5, rx: 20, ry: 11, n: 60 },
    { dx: 8, dy: -8, rx: 17, ry: 12, n: 55 }
  ];
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    drawStippleEllipse(
      ctx,
      x + p.dx * scale,
      y + p.dy * scale,
      p.rx * scale,
      p.ry * scale,
      p.n,
      seed + i * 31,
      PALETTE.INK_LIGHT,
      1.2,
      0.25
    );
  }
}


/**
 * Creates a subtle porcelain / cotton-rag grain offscreen tile.
 */
export function createPorcelainGrainTile() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const rng = mulberry32(4242);
  ctx.fillStyle = 'rgba(140, 45, 31, 0.025)';
  for (let i = 0; i < 220; i++) {
    ctx.fillRect(rng() * 128, rng() * 128, 1.2, 1.2);
  }
  return c;
}

/**
 * Draws delicate Spode-style floral corner scrollwork.
 */
export function drawCornerScrollwork(ctx, x, y, flipX = false, flipY = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.strokeStyle = PALETTE.INK_LIGHT;
  ctx.fillStyle = PALETTE.INK_LIGHT;
  ctx.lineWidth = 1.1;

  // Sweeping acanthus vine
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.quadraticCurveTo(6, 10, 46, 0);
  ctx.moveTo(8, 36);
  ctx.quadraticCurveTo(22, 22, 36, 8);
  ctx.stroke();

  // Tiny engraved blossoms & leaves
  for (const [bx, by, r] of [[14, 14, 4.2], [28, 8, 2.6], [8, 28, 2.6]]) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws a brookside cattail / bulrush reed cluster.
 */
export function drawCattailReed(ctx, x, y, scale = 1, sway = 0) {
  ctx.save();
  ctx.strokeStyle = PALETTE.INK_DARK;
  ctx.fillStyle = PALETTE.INK_DARK;
  ctx.lineWidth = 1.1 * scale;

  // Reed blades
  for (const dx of [-4, 3]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * scale, y);
    ctx.quadraticCurveTo(x + (dx * 1.4 + sway * 2) * scale, y - 12 * scale, x + (dx * 2 + sway * 3) * scale, y - 22 * scale);
    ctx.stroke();
  }

  // Cattail stalk + head
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + sway * 1.5 * scale, y - 14 * scale, x + sway * 2.5 * scale, y - 26 * scale);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(x + sway * 2.2 * scale, y - 21 * scale, 2 * scale, 4.5 * scale, sway * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a subtle engraved English footpath with delicate stippled edges and flat flagstones.
 */
export function drawCobbledPath(ctx, points, width = 20) {
  if (points.length < 2) return;
  ctx.save();

  // Very subtle stippled warm bed
  ctx.strokeStyle = 'rgba(204, 151, 139, 0.18)';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.stroke();

  // Etched dashed outer verge lines
  const rng = mulberry32(919);
  ctx.strokeStyle = 'rgba(173, 78, 61, 0.35)';
  ctx.fillStyle = PALETTE.CREAM_LIGHT;
  ctx.lineWidth = 0.85;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.floor(dist / 22));
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const px = x1 + (x2 - x1) * t + (rng() - 0.5) * 4;
      const py = y1 + (y2 - y1) * t + (rng() - 0.5) * 3;
      const rx = 6 + rng() * 2.5;
      const ry = 2.6 + rng() * 1.1;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, (rng() - 0.5) * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
