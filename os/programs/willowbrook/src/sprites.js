import {
  PALETTE,
  mulberry32,
  drawStippleEllipse,
  drawHatchRect,
  drawCrossHatchRect
} from './palette.js';

const spriteCache = new Map();

function makeCanvas(w, h, scale = 2) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { canvas: c, ctx, w, h };
}

export function getSprite(key, builder) {
  if (!spriteCache.has(key)) {
    spriteCache.set(key, builder());
  }
  return spriteCache.get(key);
}

/**
 * Half-timbered Tudor cottage inspired directly by the mug's front & back views.
 */
export function getCottageSprite() {
  return getSprite('cottage', () => {
    const { canvas, ctx } = makeCanvas(240, 185);
    const { CREAM, CREAM_LIGHT, INK, INK_DARK, INK_MID, INK_LIGHT } = PALETTE;

    // Ground stone terrace / dry-stone wall base
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(18, 146, 204, 18);
    ctx.strokeRect(18, 146, 204, 18);
    // Individual stones
    for (let sx = 22; sx < 216; sx += 14) {
      ctx.strokeStyle = INK_MID;
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, 148, 11, 6);
      ctx.strokeRect(sx + 5, 155, 11, 7);
    }

    // Main cottage body (left wing)
    ctx.fillStyle = CREAM_LIGHT;
    ctx.fillRect(26, 86, 116, 60);
    drawHatchRect(ctx, 26, 86, 116, 60, 4.5, 0, 'rgba(140,45,31,0.14)', 0.7);
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(26, 86, 116, 60);

    // Gable wing (right side, half-timbered)
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.moveTo(136, 146);
    ctx.lineTo(136, 86);
    ctx.lineTo(175, 44);
    ctx.lineTo(214, 86);
    ctx.lineTo(214, 146);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawCrossHatchRect(ctx, 138, 88, 74, 58, 6, 'rgba(140,45,31,0.12)', 0.65);

    // Half-timbered gable beams (matching Photo 1 & 3!)
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(136, 86);
    ctx.lineTo(214, 86);
    ctx.moveTo(175, 46);
    ctx.lineTo(175, 86);
    ctx.moveTo(175, 86);
    ctx.lineTo(154, 65);
    ctx.moveTo(175, 86);
    ctx.lineTo(196, 65);
    // Vertical studs on gable wall
    ctx.moveTo(155, 86);
    ctx.lineTo(155, 146);
    ctx.moveTo(195, 86);
    ctx.lineTo(195, 146);
    ctx.stroke();

    // Pitched main roof
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(18, 90);
    ctx.lineTo(48, 42);
    ctx.lineTo(175, 42);
    ctx.lineTo(138, 90);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawHatchRect(ctx, 18, 42, 160, 48, 4.5, -28, INK_MID, 0.9);
    // Shingle scalloped rows
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.85;
    for (let ry = 50; ry < 88; ry += 8) {
      for (let rx = 20; rx < 170; rx += 10) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4.5, 0, Math.PI);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(18, 90);
    ctx.lineTo(48, 42);
    ctx.lineTo(175, 42);
    ctx.lineTo(138, 90);
    ctx.closePath();
    ctx.stroke();

    // Gable roof overhang
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(132, 90);
    ctx.lineTo(175, 41);
    ctx.lineTo(219, 90);
    ctx.stroke();

    // Brick Chimney
    ctx.fillStyle = CREAM;
    ctx.fillRect(166, 16, 18, 30);
    drawHatchRect(ctx, 166, 16, 18, 30, 3.5, 0, INK_MID, 0.8);
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(166, 16, 18, 30);
    // Chimney pots
    ctx.fillRect(168, 10, 5, 6);
    ctx.strokeRect(168, 10, 5, 6);
    ctx.fillRect(177, 10, 5, 6);
    ctx.strokeRect(177, 10, 5, 6);

    // Dormer window on main roof
    ctx.fillStyle = CREAM_LIGHT;
    ctx.fillRect(72, 62, 26, 22);
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(72, 62, 26, 22);
    ctx.beginPath();
    ctx.moveTo(68, 63);
    ctx.lineTo(85, 48);
    ctx.lineTo(102, 63);
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.stroke();
    drawMullionWindow(ctx, 78, 68, 14, 12);

    // Cottage Door (with dark etched wood planks & latch)
    ctx.fillStyle = INK;
    ctx.fillRect(62, 110, 18, 36);
    drawHatchRect(ctx, 62, 110, 18, 36, 3, 90, INK_DARK, 1);
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(62, 110, 18, 36);
    // Door hood
    ctx.beginPath();
    ctx.moveTo(57, 110);
    ctx.lineTo(71, 102);
    ctx.lineTo(85, 110);
    ctx.stroke();

    // Windows
    drawMullionWindow(ctx, 36, 106, 18, 18);
    drawMullionWindow(ctx, 94, 106, 18, 18);
    drawMullionWindow(ctx, 166, 104, 18, 20);

    // Climbing ivy / rose stippling near wall
    drawStippleEllipse(ctx, 29, 134, 10, 12, 35, 19, INK, 1.3);
    drawStippleEllipse(ctx, 132, 136, 9, 10, 30, 29, INK, 1.3);

    return canvas;
  });
}

function drawMullionWindow(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.CREAM_LIGHT;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.INK_DARK;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
}

/**
 * Arched stone footbridge over the brook (Photo 3).
 */
export function getBridgeSprite() {
  return getSprite('bridge', () => {
    const { canvas, ctx } = makeCanvas(128, 76);
    const { CREAM, CREAM_LIGHT, INK, INK_DARK, INK_MID } = PALETTE;

    // Arch body
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.moveTo(8, 52);
    ctx.quadraticCurveTo(64, 12, 120, 52);
    ctx.lineTo(120, 66);
    ctx.quadraticCurveTo(64, 34, 8, 66);
    ctx.closePath();
    ctx.fill();

    // Cross-hatched shadow under the arch
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(18, 66);
    ctx.quadraticCurveTo(64, 36, 110, 66);
    ctx.closePath();
    ctx.clip();
    drawCrossHatchRect(ctx, 18, 36, 92, 32, 4, INK_MID, 0.9);
    ctx.restore();

    // Bridge outline
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, 52);
    ctx.quadraticCurveTo(64, 12, 120, 52);
    ctx.moveTo(10, 65);
    ctx.quadraticCurveTo(64, 33, 118, 65);
    ctx.stroke();

    // Parapet & voussoir stones
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const x = 12 + t * 104;
      const archY = (1 - t) * (1 - t) * 52 + 2 * (1 - t) * t * 12 + t * t * 52;
      const innerY = (1 - t) * (1 - t) * 65 + 2 * (1 - t) * t * 33 + t * t * 65;
      ctx.beginPath();
      ctx.moveTo(x, archY + 3);
      ctx.lineTo(x, innerY);
      ctx.stroke();
      // Coping stone
      ctx.fillStyle = CREAM;
      ctx.fillRect(x - 4, archY - 6, 8, 6);
      ctx.strokeRect(x - 4, archY - 6, 8, 6);
    }

    return canvas;
  });
}

/**
 * English Oak, Twin Birch/Elm, and Cypress trees with stippled foliage.
 */
export function getTreeSprite(variant = 'oak') {
  return getSprite(`tree_${variant}`, () => {
    const { canvas, ctx } = makeCanvas(120, 140);
    const { CREAM, INK, INK_DARK, INK_MID } = PALETTE;

    if (variant === 'cypress') {
      // Tall slender cypress/poplar silhouettes behind cottage
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.ellipse(60, 62, 15, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.clip();
      drawCrossHatchRect(ctx, 44, 14, 32, 96, 5, INK_MID, 0.7);
      ctx.restore();
      drawStippleEllipse(ctx, 60, 62, 15, 46, 175, 501, INK_DARK, 1.35, 0.4);
      ctx.fillStyle = INK_DARK;
      ctx.fillRect(57, 104, 6, 26);
      return canvas;
    }

    if (variant === 'twin') {
      // Twin trunks like Photo 2
      ctx.strokeStyle = INK_DARK;
      ctx.fillStyle = INK;
      // Left trunk
      ctx.beginPath();
      ctx.moveTo(48, 128);
      ctx.quadraticCurveTo(50, 88, 44, 54);
      ctx.lineTo(50, 54);
      ctx.quadraticCurveTo(56, 88, 55, 128);
      ctx.closePath();
      ctx.fill();
      // Right trunk
      ctx.beginPath();
      ctx.moveTo(68, 128);
      ctx.quadraticCurveTo(66, 92, 76, 56);
      ctx.lineTo(81, 56);
      ctx.quadraticCurveTo(72, 92, 74, 128);
      ctx.closePath();
      ctx.fill();

      const clusters = [
        { x: 42, y: 46, rx: 24, ry: 18, s: 11 },
        { x: 76, y: 48, rx: 24, ry: 18, s: 22 },
        { x: 60, y: 30, rx: 26, ry: 18, s: 33 },
        { x: 26, y: 56, rx: 16, ry: 12, s: 44 }
      ];
      for (const c of clusters) {
        ctx.fillStyle = CREAM;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        drawStippleEllipse(ctx, c.x, c.y, c.rx, c.ry, 110, c.s, INK, 1.35, 0.5);
        drawStippleEllipse(ctx, c.x, c.y + 4, c.rx * 0.8, c.ry * 0.7, 55, c.s + 7, INK_DARK, 1.25, 0.65);
      }
      return canvas;
    }

    // Classic English Oak
    ctx.fillStyle = INK_DARK;
    ctx.beginPath();
    ctx.moveTo(50, 128);
    ctx.quadraticCurveTo(54, 96, 52, 68);
    ctx.lineTo(66, 68);
    ctx.quadraticCurveTo(64, 96, 70, 128);
    ctx.closePath();
    ctx.fill();
    // Branches
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(58, 74);
    ctx.lineTo(36, 52);
    ctx.moveTo(61, 74);
    ctx.lineTo(84, 52);
    ctx.stroke();

    const oakClusters = [
      { x: 60, y: 34, rx: 32, ry: 22, s: 71 },
      { x: 35, y: 50, rx: 24, ry: 18, s: 72 },
      { x: 85, y: 50, rx: 24, ry: 18, s: 73 },
      { x: 58, y: 56, rx: 28, ry: 16, s: 74 }
    ];
    for (const c of oakClusters) {
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStippleEllipse(ctx, c.x, c.y, c.rx, c.ry, 125, c.s, INK, 1.4, 0.45);
      drawStippleEllipse(ctx, c.x + 2, c.y + 5, c.rx * 0.75, c.ry * 0.65, 65, c.s + 9, INK_DARK, 1.25, 0.65);
    }

    return canvas;
  });
}

/**
 * Engraved crops at 4 stages (0=seed, 1=sprout, 2=growing, 3=ripe).
 */
export function getCropSprite(cropId, stage) {
  return getSprite(`crop_${cropId}_${stage}`, () => {
    const { canvas, ctx } = makeCanvas(48, 48);
    const { CREAM_LIGHT, INK, INK_DARK, INK_MID } = PALETTE;

    if (stage === 0) {
      // Seedlings / stippled soil mound
      drawStippleEllipse(ctx, 24, 34, 10, 4, 18, 901, INK_DARK, 1.2, 0.2);
      ctx.strokeStyle = INK_DARK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(24, 34);
      ctx.quadraticCurveTo(20, 27, 17, 25);
      ctx.moveTo(24, 34);
      ctx.quadraticCurveTo(28, 27, 31, 25);
      ctx.stroke();
      return canvas;
    }

    if (stage === 1) {
      // Leafy young shoots
      ctx.strokeStyle = INK_DARK;
      ctx.fillStyle = CREAM_LIGHT;
      ctx.lineWidth = 1.2;
      for (const dx of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.moveTo(24, 36);
        ctx.quadraticCurveTo(24 + dx, 24, 24 + dx * 1.4, 19);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(24 + dx * 1.3, 21, 4, 2.5, dx * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return canvas;
    }

    if (stage === 2) {
      // Budding foliage
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(24 + i * 2, 37);
        ctx.quadraticCurveTo(24 + i * 4, 22, 24 + i * 5, 14 + Math.abs(i) * 2);
        ctx.stroke();
        drawStippleEllipse(ctx, 24 + i * 4.5, 16 + Math.abs(i) * 2, 4, 4, 10, 30 + i, INK_DARK, 1.2, 0.2);
      }
      return canvas;
    }

    // Stage 3: Ripe, bespoke engraved illustration per crop
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.3;

    if (cropId === 'turnip') {
      // Plump hatched turnip peeking from soil with leafy top
      ctx.fillStyle = CREAM_LIGHT;
      ctx.beginPath();
      ctx.ellipse(24, 32, 9, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawStippleEllipse(ctx, 24, 34, 7, 5, 20, 12, INK, 1.1, 0.5);
      for (const a of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(24, 24);
        ctx.quadraticCurveTo(24 + a * 12, 16, 24 + a * 16, 10);
        ctx.stroke();
        drawStippleEllipse(ctx, 24 + a * 14, 13, 4, 3, 12, 40 + a * 10, INK, 1.2);
      }
    } else if (cropId === 'lavender') {
      // Tall stippled lavender spikes
      for (let i = -2; i <= 2; i++) {
        const tx = 24 + i * 4.5;
        const ty = 10 + Math.abs(i) * 2;
        ctx.beginPath();
        ctx.moveTo(24 + i * 2, 38);
        ctx.lineTo(tx, ty + 6);
        ctx.stroke();
        drawStippleEllipse(ctx, tx, ty + 3, 2.6, 6.5, 22, 100 + i, INK_DARK, 1.3, 0.2);
      }
    } else if (cropId === 'strawberry') {
      // Bushy leaves + stippled berries
      drawStippleEllipse(ctx, 24, 28, 12, 8, 28, 201, INK_MID, 1.2);
      for (const [bx, by] of [[18, 30], [29, 31], [24, 23]]) {
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(bx, by - 4);
        ctx.quadraticCurveTo(bx + 5, by, bx, by + 5);
        ctx.quadraticCurveTo(bx - 5, by, bx, by - 4);
        ctx.fill();
        ctx.stroke();
      }
    } else if (cropId === 'chamomile') {
      // Delicate daisy-like chamomile blossoms
      for (const [fx, fy] of [[16, 20], [25, 13], [32, 22]]) {
        ctx.beginPath();
        ctx.moveTo(24, 38);
        ctx.quadraticCurveTo(fx, 30, fx, fy);
        ctx.stroke();
        ctx.fillStyle = CREAM_LIGHT;
        for (let p = 0; p < 6; p++) {
          const ang = (p * Math.PI) / 3;
          ctx.beginPath();
          ctx.ellipse(fx + Math.cos(ang) * 4, fy + Math.sin(ang) * 4, 2.4, 1.4, ang, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cropId === 'wheat') {
      // Golden/engraved wheat ears
      for (let i = -2; i <= 2; i++) {
        const bx = 24 + i * 4;
        ctx.beginPath();
        ctx.moveTo(24 + i * 1.5, 39);
        ctx.quadraticCurveTo(bx, 24, bx + i * 1.5, 11);
        ctx.stroke();
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = CREAM_LIGHT;
          ctx.beginPath();
          ctx.ellipse(bx + i * 0.8, 12 + k * 3.5, 2.5, 1.5, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (cropId === 'saffron') {
      // Delicate Saffron Crocus blossoms
      for (const [cx, cy] of [[18, 22], [25, 15], [31, 23]]) {
        ctx.beginPath();
        ctx.moveTo(24, 38);
        ctx.quadraticCurveTo(cx, 30, cx, cy);
        ctx.stroke();
        ctx.fillStyle = CREAM_LIGHT;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 4);
        ctx.quadraticCurveTo(cx - 6, cy - 3, cx - 2, cy - 7);
        ctx.lineTo(cx, cy - 3);
        ctx.lineTo(cx + 2, cy - 7);
        ctx.quadraticCurveTo(cx + 6, cy - 3, cx, cy + 4);
        ctx.fill();
        ctx.stroke();
        // Crimson stigmas
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 2);
        ctx.lineTo(cx - 2, cy - 8);
        ctx.moveTo(cx, cy - 2);
        ctx.lineTo(cx + 2, cy - 8);
        ctx.stroke();
        ctx.strokeStyle = INK_DARK;
      }
    } else if (cropId === 'orchid') {
      // Victorian Conservatory Orchid
      ctx.beginPath();
      ctx.moveTo(24, 38);
      ctx.quadraticCurveTo(20, 24, 26, 11);
      ctx.stroke();
      for (const [ox, oy] of [[24, 15], [19, 23], [29, 20]]) {
        ctx.fillStyle = CREAM_LIGHT;
        ctx.beginPath();
        ctx.ellipse(ox, oy, 5, 3.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawStippleEllipse(ctx, ox, oy, 3, 2, 8, ox * 5, INK, 1.1, 0);
      }
    } else {
      // Heritage English Rose
      ctx.beginPath();
      ctx.moveTo(24, 38);
      ctx.lineTo(24, 18);
      ctx.stroke();
      for (const [rx, ry, r] of [[24, 16, 7], [17, 23, 5], [31, 22, 5]]) {
        ctx.fillStyle = CREAM_LIGHT;
        ctx.beginPath();
        ctx.arc(rx, ry, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawStippleEllipse(ctx, rx, ry, r - 1.5, r - 1.5, 16, rx * 7, INK, 1.2, 0.3);
        ctx.beginPath();
        ctx.arc(rx, ry, r * 0.45, 0, Math.PI * 1.6);
        ctx.stroke();
      }
    }

    return canvas;
  });
}

/**
 * Cotswold Sheep sprite.
 */
export function getSheepSprite() {
  return getSprite('sheep', () => {
    const { canvas, ctx } = makeCanvas(44, 36);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    // Legs
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 24);
    ctx.lineTo(15, 32);
    ctx.moveTo(20, 24);
    ctx.lineTo(20, 32);
    ctx.moveTo(27, 24);
    ctx.lineTo(27, 32);
    ctx.moveTo(31, 24);
    ctx.lineTo(31, 32);
    ctx.stroke();

    // Woolly body
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.ellipse(23, 18, 12, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawStippleEllipse(ctx, 23, 19, 10, 6.5, 28, 88, INK, 1.15, 0.55);

    // Head
    ctx.fillStyle = INK_DARK;
    ctx.beginPath();
    ctx.ellipse(10, 16, 4.5, 3.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Ear
    ctx.beginPath();
    ctx.ellipse(12, 12.5, 2.4, 1.2, 0.4, 0, Math.PI * 2);
    ctx.fill();

    return canvas;
  });
}

/**
 * Speckled Hen sprite.
 */
export function getHenSprite() {
  return getSprite('hen', () => {
    const { canvas, ctx } = makeCanvas(28, 26);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.3;
    // Legs
    ctx.beginPath();
    ctx.moveTo(12, 19);
    ctx.lineTo(12, 23);
    ctx.moveTo(16, 19);
    ctx.lineTo(16, 23);
    ctx.stroke();

    // Body
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.ellipse(14, 14, 7.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawStippleEllipse(ctx, 14, 15, 5.5, 3.5, 16, 54, INK, 1.1, 0.4);

    // Head & comb
    ctx.beginPath();
    ctx.arc(8, 10, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(6.5, 5.5, 3, 2);
    // Beak
    ctx.beginPath();
    ctx.moveTo(5, 10);
    ctx.lineTo(2.5, 11);
    ctx.lineTo(5, 12);
    ctx.fill();

    return canvas;
  });
}

/**
 * Coiled Straw Skep Beehive.
 */
export function getBeehiveSprite() {
  return getSprite('beehive', () => {
    const { canvas, ctx } = makeCanvas(44, 48);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    // Stand
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, 44);
    ctx.lineTo(12, 34);
    ctx.moveTo(32, 44);
    ctx.lineTo(32, 34);
    ctx.moveTo(8, 34);
    ctx.lineTo(36, 34);
    ctx.stroke();

    // Skep dome
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.moveTo(10, 34);
    ctx.quadraticCurveTo(10, 10, 22, 10);
    ctx.quadraticCurveTo(34, 10, 34, 34);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Straw coils
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    for (let y = 15; y <= 31; y += 4) {
      const halfW = Math.sqrt(Math.max(0, 1 - Math.pow((34 - y) / 24, 2))) * 11.5;
      ctx.beginPath();
      ctx.moveTo(22 - halfW, y);
      ctx.lineTo(22 + halfW, y);
      ctx.stroke();
    }

    // Entrance hole
    ctx.fillStyle = INK_DARK;
    ctx.beginPath();
    ctx.arc(22, 31, 2.5, Math.PI, 0);
    ctx.fill();

    return canvas;
  });
}

/**
 * Village Market Cart by the stone gate.
 */
export function getMarketCartSprite() {
  return getSprite('market_cart', () => {
    const { canvas, ctx } = makeCanvas(104, 84);
    const { CREAM, CREAM_LIGHT, INK, INK_DARK, INK_MID } = PALETTE;

    // Awning posts
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(20, 56);
    ctx.lineTo(20, 22);
    ctx.moveTo(84, 56);
    ctx.lineTo(84, 22);
    ctx.stroke();

    // Striped engraved awning
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.moveTo(12, 24);
    ctx.lineTo(22, 10);
    ctx.lineTo(82, 10);
    ctx.lineTo(92, 24);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (let sx = 24; sx < 82; sx += 12) {
      drawHatchRect(ctx, sx, 11, 6, 13, 2.5, -35, INK, 0.9);
    }

    // Cart bed
    ctx.fillStyle = CREAM;
    ctx.fillRect(16, 46, 72, 18);
    drawHatchRect(ctx, 16, 46, 72, 18, 4, 0, INK_MID, 0.8);
    ctx.strokeStyle = INK_DARK;
    ctx.strokeRect(16, 46, 72, 18);

    // Spoked wheels
    for (const wx of [30, 74]) {
      ctx.fillStyle = CREAM_LIGHT;
      ctx.beginPath();
      ctx.arc(wx, 68, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(ang) * 9, 68 - Math.sin(ang) * 9);
        ctx.lineTo(wx + Math.cos(ang) * 9, 68 + Math.sin(ang) * 9);
        ctx.stroke();
      }
    }

    return canvas;
  });
}

/**
 * Engraved English Cottager / Farmer character.
 */
export function getFarmerSprite(facingRight = true) {
  return getSprite(`farmer_${facingRight ? 'r' : 'l'}`, () => {
    const { canvas, ctx } = makeCanvas(36, 48);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    ctx.save();
    if (!facingRight) {
      ctx.translate(36, 0);
      ctx.scale(-1, 1);
    }

    // Boots
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(13, 38, 4, 6);
    ctx.fillRect(19, 38, 4, 6);

    // Coat / Apron
    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12, 20);
    ctx.lineTo(24, 20);
    ctx.lineTo(26, 39);
    ctx.lineTo(10, 39);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawHatchRect(ctx, 12, 26, 12, 12, 3.5, -30, INK, 0.8);

    // Head
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.arc(18, 14, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Eye
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(20, 13, 1.5, 1.5);

    // Wide-brimmed straw hat
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.ellipse(18, 10, 10, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(18, 9, 5.5, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    return canvas;
  });
}


/**
 * Distant Cotswold Parish Church Spire on the far hill horizon.
 */
export function getChurchSpireSprite() {
  return getSprite('church_spire', () => {
    const { canvas, ctx } = makeCanvas(64, 72);
    const { CREAM_LIGHT, INK_MID, INK_LIGHT } = PALETTE;

    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_MID;
    ctx.lineWidth = 1.1;

    // Nave
    ctx.fillRect(10, 46, 30, 18);
    ctx.strokeRect(10, 46, 30, 18);
    // Tower
    ctx.fillRect(36, 34, 14, 30);
    ctx.strokeRect(36, 34, 14, 30);
    // Spire
    ctx.beginPath();
    ctx.moveTo(35, 34);
    ctx.lineTo(43, 8);
    ctx.lineTo(51, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawStippleEllipse(ctx, 18, 56, 14, 8, 25, 311, INK_LIGHT, 1.1, 0.3);
    return canvas;
  });
}

/**
 * Classic English Pillar Postbox by the lane.
 */
export function getPostboxSprite() {
  return getSprite('postbox', () => {
    const { canvas, ctx } = makeCanvas(30, 46);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.5;

    // Pillar body
    ctx.fillRect(9, 16, 12, 24);
    ctx.strokeRect(9, 16, 12, 24);
    drawHatchRect(ctx, 10, 17, 10, 22, 3.5, -30, INK, 0.75);

    // Domed cap
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(15, 16, 7.5, 4, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Letter slot
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(11.5, 21, 7, 2);
    return canvas;
  });
}

/**
 * Wild Bramble Hedgerow with blackberries.
 */
export function getHedgerowSprite(hasBerries = true) {
  return getSprite(`hedgerow_${hasBerries}`, () => {
    const { canvas, ctx } = makeCanvas(86, 52);
    const { CREAM, INK, INK_DARK } = PALETTE;

    for (const [cx, cy, rx, ry, s] of [
      [24, 30, 20, 14, 601],
      [46, 26, 24, 16, 602],
      [66, 32, 18, 13, 603]
    ]) {
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStippleEllipse(ctx, cx, cy, rx, ry, 65, s, INK, 1.3, 0.45);
    }

    if (hasBerries) {
      ctx.fillStyle = INK_DARK;
      for (const [bx, by] of [[20, 28], [32, 24], [48, 22], [58, 30], [68, 28]]) {
        ctx.beginPath();
        ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  });
}

/**
 * Heritage Russet Apple Tree.
 */
export function getAppleTreeSprite(hasApples = true) {
  return getSprite(`apple_tree_${hasApples}`, () => {
    const { canvas, ctx } = makeCanvas(110, 130);
    const { CREAM, CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    ctx.fillStyle = INK_DARK;
    ctx.beginPath();
    ctx.moveTo(49, 120);
    ctx.quadraticCurveTo(52, 90, 50, 66);
    ctx.lineTo(60, 66);
    ctx.quadraticCurveTo(58, 90, 63, 120);
    ctx.closePath();
    ctx.fill();

    for (const [cx, cy, rx, ry, s] of [
      [55, 36, 28, 20, 811],
      [35, 48, 20, 16, 812],
      [75, 48, 20, 16, 813]
    ]) {
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      drawStippleEllipse(ctx, cx, cy, rx, ry, 95, s, INK, 1.35, 0.45);
    }

    if (hasApples) {
      ctx.strokeStyle = INK_DARK;
      ctx.lineWidth = 1.2;
      for (const [ax, ay] of [[34, 46], [52, 32], [64, 44], [76, 50], [46, 52]]) {
        ctx.fillStyle = CREAM_LIGHT;
        ctx.beginPath();
        ctx.arc(ax, ay, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    return canvas;
  });
}


/**
 * Distant Cotswold Windmill tower (sails drawn animated in world.js).
 */
export function getWindmillBodySprite() {
  return getSprite('windmill_body', () => {
    const { canvas, ctx } = makeCanvas(76, 98);
    const { CREAM_LIGHT, INK, INK_DARK, INK_MID } = PALETTE;

    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.3;

    // Tapered stone tower
    ctx.beginPath();
    ctx.moveTo(22, 92);
    ctx.lineTo(28, 30);
    ctx.lineTo(48, 30);
    ctx.lineTo(54, 92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.clip();
    drawHatchRect(ctx, 22, 30, 32, 62, 5, 0, INK_MID, 0.7);
    ctx.restore();

    // Domed cap
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(38, 30, 12, 9, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny arched door
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(34, 78, 8, 14);
    return canvas;
  });
}

/**
 * Victorian Glasshouse / Conservatory.
 */
export function getGlasshouseSprite() {
  return getSprite('glasshouse', () => {
    const { canvas, ctx } = makeCanvas(146, 118);
    const { CREAM, CREAM_LIGHT, INK, INK_DARK, INK_MID } = PALETTE;

    // Low brick plinth
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(14, 84, 118, 22);
    drawHatchRect(ctx, 14, 84, 118, 22, 4, 0, INK_MID, 0.75);
    ctx.strokeRect(14, 84, 118, 22);

    // Glazed wrought-iron frame
    ctx.fillStyle = 'rgba(252, 249, 242, 0.85)';
    ctx.beginPath();
    ctx.moveTo(16, 84);
    ctx.lineTo(16, 46);
    ctx.lineTo(73, 18);
    ctx.lineTo(130, 46);
    ctx.lineTo(130, 84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Arched iron mullions & panes
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    for (let x = 32; x <= 114; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 84);
      ctx.lineTo(x, x <= 73 ? 46 - ((x - 16) / 57) * 24 : 46 - ((130 - x) / 57) * 24);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(16, 64);
    ctx.lineTo(130, 64);
    ctx.moveTo(16, 46);
    ctx.lineTo(130, 46);
    ctx.stroke();

    // Roof ridge cresting
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(12, 47);
    ctx.lineTo(73, 17);
    ctx.lineTo(134, 47);
    ctx.stroke();

    // Potted botanicals visible inside
    drawStippleEllipse(ctx, 42, 74, 10, 8, 22, 911, INK, 1.2);
    drawStippleEllipse(ctx, 102, 74, 10, 8, 22, 912, INK, 1.2);

    // Arched door
    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(63, 56, 20, 50);
    ctx.strokeRect(63, 56, 20, 50);
    return canvas;
  });
}

/**
 * Octagonal English Dovecote on a post.
 */
export function getDovecoteSprite() {
  return getSprite('dovecote', () => {
    const { canvas, ctx } = makeCanvas(56, 86);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    // Post
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, 82);
    ctx.lineTo(28, 46);
    ctx.stroke();

    // House body
    ctx.fillStyle = CREAM_LIGHT;
    ctx.lineWidth = 1.5;
    ctx.fillRect(14, 24, 28, 24);
    ctx.strokeRect(14, 24, 28, 24);

    // Steep pointed roof
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(10, 25);
    ctx.lineTo(28, 6);
    ctx.lineTo(46, 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pigeon holes
    ctx.fillStyle = INK_DARK;
    for (const hx of [20, 28, 36]) {
      ctx.beginPath();
      ctx.arc(hx, 35, 2.2, Math.PI, 0);
      ctx.lineTo(hx + 2.2, 40);
      ctx.lineTo(hx - 2.2, 40);
      ctx.closePath();
      ctx.fill();
    }
    return canvas;
  });
}

/**
 * Brook Duck sprite.
 */
export function getDuckSprite() {
  return getSprite('duck', () => {
    const { canvas, ctx } = makeCanvas(28, 22);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;

    ctx.strokeStyle = INK_DARK;
    ctx.fillStyle = CREAM_LIGHT;
    ctx.lineWidth = 1.2;

    // Body
    ctx.beginPath();
    ctx.ellipse(14, 14, 8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawStippleEllipse(ctx, 14, 14, 6, 3, 12, 303, INK, 1, 0.4);

    // Neck & Head
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(20, 8, 3, 0, Math.PI * 2);
    ctx.fill();
    // Bill
    ctx.fillStyle = CREAM_LIGHT;
    ctx.beginPath();
    ctx.moveTo(22.5, 7.5);
    ctx.lineTo(26, 8.5);
    ctx.lineTo(22.5, 9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return canvas;
  });
}

/**
 * Garden Bench & Wheelbarrow props.
 */
export function getBenchSprite() {
  return getSprite('bench', () => {
    const { canvas, ctx } = makeCanvas(46, 30);
    const { CREAM_LIGHT, INK_DARK } = PALETTE;
    ctx.strokeStyle = INK_DARK;
    ctx.fillStyle = CREAM_LIGHT;
    ctx.lineWidth = 1.3;
    ctx.fillRect(6, 8, 34, 8);
    ctx.strokeRect(6, 8, 34, 8);
    ctx.fillRect(4, 17, 38, 5);
    ctx.strokeRect(4, 17, 38, 5);
    ctx.beginPath();
    ctx.moveTo(8, 22);
    ctx.lineTo(8, 28);
    ctx.moveTo(38, 22);
    ctx.lineTo(38, 28);
    ctx.stroke();
    return canvas;
  });
}

export function getWheelbarrowSprite() {
  return getSprite('wheelbarrow', () => {
    const { canvas, ctx } = makeCanvas(44, 30);
    const { CREAM_LIGHT, INK, INK_DARK } = PALETTE;
    ctx.strokeStyle = INK_DARK;
    ctx.fillStyle = CREAM_LIGHT;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(10, 12);
    ctx.lineTo(30, 10);
    ctx.lineTo(26, 20);
    ctx.lineTo(14, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    drawHatchRect(ctx, 13, 12, 14, 7, 3, 0, INK, 0.7);
    ctx.beginPath();
    ctx.moveTo(4, 12);
    ctx.lineTo(12, 14);
    ctx.moveTo(16, 20);
    ctx.lineTo(14, 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 22, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return canvas;
  });
}
