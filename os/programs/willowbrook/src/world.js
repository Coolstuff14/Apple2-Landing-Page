import {
  PALETTE,
  drawStippleEllipse,
  drawStippleCloud,
  drawGrassTuft,
  drawHatchRect,
  drawCrossHatchRect,
  createPorcelainGrainTile,
  drawCornerScrollwork,
  drawCattailReed,
  drawCobbledPath
} from './palette.js';
import {
  getCottageSprite,
  getBridgeSprite,
  getTreeSprite,
  getCropSprite,
  getSheepSprite,
  getHenSprite,
  getBeehiveSprite,
  getMarketCartSprite,
  getFarmerSprite,
  getChurchSpireSprite,
  getPostboxSprite,
  getHedgerowSprite,
  getAppleTreeSprite,
  getWindmillBodySprite,
  getGlasshouseSprite,
  getDovecoteSprite,
  getDuckSprite,
  getBenchSprite,
  getWheelbarrowSprite
} from './sprites.js';

export const WORLD_W = 1320;
export const WORLD_H = 780;

export const PLOT_SIZE = 44;
export const PLOT_GAP = 6;

let grainPattern = null;

export function createInitialPlots() {
  const plots = [];
  // West Croft Garden: 4 cols x 4 rows in front of cottage
  const startX = 196;
  const startY = 366;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      plots.push({
        id: `w_${r}_${c}`,
        group: 'west',
        x: startX + c * (PLOT_SIZE + PLOT_GAP),
        y: startY + r * (PLOT_SIZE + PLOT_GAP),
        tilled: r === 0 && c < 2,
        watered: false,
        fertilized: false,
        crop: null,
        unlocked: true
      });
    }
  }

  // East Meadow Garden: 3 cols x 3 rows across the footbridge
  const eastX = 816;
  const eastY = 398;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      plots.push({
        id: `e_${r}_${c}`,
        group: 'east',
        x: eastX + c * (PLOT_SIZE + PLOT_GAP),
        y: eastY + r * (PLOT_SIZE + PLOT_GAP),
        tilled: false,
        watered: false,
        fertilized: false,
        crop: null,
        unlocked: false
      });
    }
  }

  // Victorian Glasshouse Conservatory Beds: 3 plots
  const glassX = 1044;
  const glassY = 352;
  for (let c = 0; c < 3; c++) {
    plots.push({
      id: `g_0_${c}`,
      group: 'glasshouse',
      x: glassX + c * (PLOT_SIZE + PLOT_GAP),
      y: glassY,
      tilled: true,
      watered: false,
      fertilized: false,
      crop: null,
      unlocked: false
    });
  }

  return plots;
}

export function createInitialAnimals() {
  return {
    hens: [
      { id: 'hen_1', x: 446, y: 326, homeX: 450, homeY: 328, vx: 0, vy: 0, timer: 1.5, hasEgg: true },
      { id: 'hen_2', x: 482, y: 342, homeX: 478, homeY: 340, vx: 0, vy: 0, timer: 2.8, hasEgg: true }
    ],
    sheep: [
      { id: 'sheep_1', x: 910, y: 292, homeX: 915, homeY: 294, vx: 0, vy: 0, timer: 2.0, hasWool: true, unlocked: true },
      { id: 'sheep_2', x: 985, y: 316, homeX: 980, homeY: 314, vx: 0, vy: 0, timer: 3.1, hasWool: true, unlocked: false }
    ],
    hives: [
      { id: 'hive_1', x: 1142, y: 244, hasHoney: true, unlocked: true },
      { id: 'hive_2', x: 1196, y: 256, hasHoney: true, unlocked: false }
    ]
  };
}

export const LANDMARKS = {
  cottageDoor: { x: 266, y: 296, r: 44, label: 'Cottage Door (Pantry / Rest)' },
  marketCart: { x: 96, y: 506, r: 54, label: 'Village Market Cart' },
  postbox: { x: 132, y: 404, r: 34, label: 'Village Postbox' },
  dovecote: { x: 472, y: 246, r: 38, label: 'Stone Dovecote' },
  hedgerow: { x: 874, y: 632, r: 50, label: 'Bramble Hedgerow' },
  orchardTree: { x: 1098, y: 470, r: 52, label: 'Russet Apple Tree' },
  bridge: { x: 660, y: 388, r: 64, label: 'Stone Footbridge' },
  brookPoint: { x: 640, y: 485, r: 48, label: 'Willow Brook (Refill / Angle)' }
};

export function isPointInBrook(x, y) {
  if (y < 190) return false;
  const brookCenterX = 656 + Math.sin((y - 200) * 0.01) * 38;
  // Bridge spans y = 348..422
  if (y >= 348 && y <= 422) return false;
  return Math.abs(x - brookCenterX) < 36;
}

export function renderWorld(ctx, state, time) {
  const { CREAM, CREAM_LIGHT, INK, INK_DARK, INK_MID, INK_LIGHT } = PALETTE;

  // 1. Porcelain Cream Sky & Ground Base + Subtle Grain
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  if (!grainPattern) {
    grainPattern = ctx.createPattern(createPorcelainGrainTile(), 'repeat');
  }
  if (grainPattern) {
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // Subtle horizontal copperplate sky lines
  ctx.strokeStyle = 'rgba(173, 78, 61, 0.075)';
  ctx.lineWidth = 1;
  for (let y = 26; y < 185; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_W, y);
    ctx.stroke();
  }

  // 2. Drifting Stippled Clouds
  const clouds = [
    { baseX: 160, y: 70, s: 1.1, speed: 5.5, seed: 11 },
    { baseX: 500, y: 52, s: 1.35, speed: 4.2, seed: 23 },
    { baseX: 860, y: 74, s: 1.0, speed: 5.0, seed: 37 },
    { baseX: 1160, y: 60, s: 1.15, speed: 3.8, seed: 51 }
  ];
  for (const c of clouds) {
    const cx = ((c.baseX + time * c.speed) % (WORLD_W + 240)) - 120;
    drawStippleCloud(ctx, cx, c.y, c.s, c.seed);
  }

  // 3. Distant Horizon Landmarks: Windmill (open ridge) & Parish Church Spire (right)
  const windmill = getWindmillBodySprite();
  ctx.drawImage(windmill, 496, 90, 76, 98);
  drawWindmillSails(ctx, 534, 124, time * 0.45);

  const church = getChurchSpireSprite();
  ctx.drawImage(church, 968, 108, 64, 72);

  // Flying swallows
  for (let s = 0; s < 4; s++) {
    const sx = ((240 + s * 95 + time * 19) % (WORLD_W + 120)) - 60;
    const sy = 72 + Math.sin(time * 2.1 + s) * 9 + (s % 2) * 14;
    const flap = Math.sin(time * 8.5 + s * 2) * 3;
    ctx.strokeStyle = INK_MID;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - flap);
    ctx.quadraticCurveTo(sx - 2, sy - 3, sx, sy);
    ctx.quadraticCurveTo(sx + 2, sy - 3, sx + 6, sy - flap);
    ctx.stroke();
  }

  // 4. Rolling Cotswold Hills
  ctx.fillStyle = CREAM_LIGHT;
  ctx.beginPath();
  ctx.moveTo(0, 196);
  ctx.quadraticCurveTo(240, 146, 510, 184);
  ctx.quadraticCurveTo(790, 218, 1060, 162);
  ctx.quadraticCurveTo(1200, 140, WORLD_W, 178);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = INK_MID;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 196);
  ctx.quadraticCurveTo(240, 146, 510, 184);
  ctx.quadraticCurveTo(790, 218, 1060, 162);
  ctx.quadraticCurveTo(1200, 140, WORLD_W, 178);
  ctx.stroke();

  drawStippleEllipse(ctx, 290, 182, 180, 18, 135, 401, INK_LIGHT, 1.2, 0.2);
  drawStippleEllipse(ctx, 1030, 178, 195, 20, 150, 402, INK_LIGHT, 1.2, 0.2);

  // Midground meadow ridge
  ctx.strokeStyle = INK_LIGHT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 254);
  ctx.quadraticCurveTo(360, 234, 624, 250);
  ctx.moveTo(695, 248);
  ctx.quadraticCurveTo(980, 224, WORLD_W, 250);
  ctx.stroke();

  // 5. Winding Brook + Paddling Ducks + Cattail Reeds
  drawWindingBrook(ctx, time, state.weather.id === 'drizzle');

  // 6. Cobbled Flagstone Footpath (cleanly routed around walls & plots)
  drawCobbledPath(ctx, [
    [266, 306],
    [266, 336],
    [438, 336],
    [594, 386]
  ], 18);
  drawCobbledPath(ctx, [
    [728, 386],
    [820, 366],
    [1018, 366]
  ], 18);

  // 7. Distant Trees & Woodland Framing
  const cypress = getTreeSprite('cypress');
  const twin = getTreeSprite('twin');
  const oak = getTreeSprite('oak');

  ctx.drawImage(cypress, 142, 92, 120, 140);
  ctx.drawImage(cypress, 172, 98, 108, 126);
  ctx.drawImage(oak, 18, 126, 120, 140);
  ctx.drawImage(twin, 760, 114, 120, 140);
  ctx.drawImage(oak, 1130, 96, 128, 148);

  // 8. Half-Timbered Tudor Cottage + Porch Candlelight + Yard Props
  const cottage = getCottageSprite();
  ctx.drawImage(cottage, 192, 134, 240, 185);
  drawChimneySmoke(ctx, 367, 140, time);

  if (state.timeOfDay > 0.62) {
    const glowAlpha = Math.min(0.68, (state.timeOfDay - 0.62) * 1.8);
    ctx.save();
    ctx.fillStyle = `rgba(235, 185, 105, ${glowAlpha})`;
    for (const [wx, wy, ww, wh] of [
      [228, 240, 18, 18],
      [286, 240, 18, 18],
      [358, 238, 18, 20],
      [270, 202, 14, 12]
    ]) {
      ctx.fillRect(wx, wy, ww, wh);
    }
    ctx.restore();
  }

  ctx.drawImage(getBenchSprite(), 396, 294, 46, 30);
  ctx.drawImage(getWheelbarrowSprite(), 148, 308, 44, 30);

  // Stone Dovecote
  if (state.upgrades.dovecote) {
    ctx.drawImage(getDovecoteSprite(), 444, 180, 56, 86);
    if (state.forage.feathersReady) {
      drawReadyBadge(ctx, 472, 174, 'Quill', time);
    }
    // Orbiting doves
    for (let d = 0; d < 2; d++) {
      const ang = time * 1.6 + d * Math.PI;
      const dx = 472 + Math.cos(ang) * 28;
      const dy = 190 + Math.sin(ang * 1.4) * 10;
      ctx.strokeStyle = INK_DARK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(dx - 4, dy - 2);
      ctx.quadraticCurveTo(dx, dy + 2, dx + 4, dy - 2);
      ctx.stroke();
    }
  }

  // Cottage Garden Dry-Stone Border (with gate gap for the footpath)
  drawStoneWall(ctx, 180, 349, 64);
  drawStoneWall(ctx, 290, 349, 130);
  drawStoneWall(ctx, 180, 578, 240);

  // 9. Arched Stone Footbridge
  const bridge = getBridgeSprite();
  ctx.drawImage(bridge, 594, 346, 134, 80);

  // 10. Victorian Glasshouse Conservatory (if unlocked) or faint foundation
  if (state.upgrades.glasshouse) {
    ctx.drawImage(getGlasshouseSprite(), 1044, 224, 146, 118);
  }

  // 11. Garden Plots (West, East, Glasshouse)
  for (const plot of state.plots) {
    if (!plot.unlocked) {
      ctx.save();
      ctx.strokeStyle = INK_LIGHT;
      ctx.setLineDash([3, 4]);
      ctx.strokeRect(plot.x, plot.y, PLOT_SIZE, PLOT_SIZE);
      ctx.restore();
      continue;
    }
    drawPlot(ctx, plot, time, state.hoveredPlotId === plot.id);
  }

  // 12. Beehives
  for (const hive of state.animals.hives) {
    if (!hive.unlocked) continue;
    ctx.drawImage(getBeehiveSprite(), hive.x - 22, hive.y - 38, 44, 48);
    if (hive.hasHoney) {
      drawReadyBadge(ctx, hive.x, hive.y - 44, 'Honey', time);
    }
    for (let b = 0; b < 3; b++) {
      const ang = time * 2.5 + b * 2.1;
      const bx = hive.x + Math.cos(ang) * 18;
      const by = hive.y - 20 + Math.sin(ang * 1.6) * 8;
      ctx.fillStyle = INK_DARK;
      ctx.fillRect(bx, by, 2, 2);
    }
  }

  // 13. Market Cart, Postbox, Hedgerow & Russet Apple Tree
  ctx.drawImage(getMarketCartSprite(), 44, 460, 104, 84);
  ctx.drawImage(getPostboxSprite(), 117, 364, 30, 46);
  if (state.letter && !state.letter.claimed) {
    drawReadyBadge(ctx, 132, 358, 'Mail', time);
  }

  ctx.drawImage(getHedgerowSprite(state.forage.hedgerowReady), 832, 598, 86, 52);
  if (state.forage.hedgerowReady) {
    drawReadyBadge(ctx, 875, 592, 'Berries', time);
  }

  if (state.upgrades.apple_orchard) {
    ctx.drawImage(getAppleTreeSprite(state.forage.applesReady), 1043, 354, 110, 130);
    if (state.forage.applesReady) {
      drawReadyBadge(ctx, 1098, 364, 'Apples', time);
    }
  }

  // 14. Brookside Cattails & Meadow Grass Tufts
  const reeds = [
    [608, 255], [704, 305], [602, 468], [712, 520], [592, 635], [685, 690]
  ];
  for (let i = 0; i < reeds.length; i++) {
    const [rx, ry] = reeds[i];
    drawCattailReed(ctx, rx, ry, 1, Math.sin(time * 1.6 + i) * 0.9);
  }

  const tufts = [
    [76, 400], [115, 635], [270, 628], [415, 645], [530, 585],
    [555, 295], [750, 545], [790, 650], [970, 610], [1160, 560],
    [1220, 380], [840, 310], [740, 280], [505, 455]
  ];
  for (let i = 0; i < tufts.length; i++) {
    const [tx, ty] = tufts[i];
    drawGrassTuft(ctx, tx, ty, 1.05, INK, Math.sin(time * 1.8 + i * 0.9) * 0.8);
  }

  // Foreground Oak Tree frame (bottom-right)
  ctx.drawImage(oak, 1172, 555, 136, 158);

  // 15. Butterflies fluttering over open meadows (clear of plot borders)
  const butterflyCenters = [
    [136, 560],
    [764, 520],
    [1040, 520]
  ];
  for (let b = 0; b < butterflyCenters.length; b++) {
    const [cx, cy] = butterflyCenters[b];
    const bx = cx + Math.sin(time * 1.1 + b * 2) * 28;
    const by = cy + Math.cos(time * 1.5 + b) * 16;
    const wing = 3.2 + Math.abs(Math.sin(time * 9 + b)) * 2.2;
    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(bx - 2.6, by - 0.5, wing, 2.2, -0.45, 0, Math.PI * 2);
    ctx.ellipse(bx + 2.6, by - 0.5, wing, 2.2, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny antennae body
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(bx - 0.6, by - 2.2, 1.2, 4.4);
  }

  // 16. Depth-sorted Entities (Hens, Sheep, Farmer)
  const entities = [];

  for (const hen of state.animals.hens) {
    entities.push({
      y: hen.y,
      draw: () => {
        const s = getHenSprite();
        ctx.save();
        ctx.translate(hen.x, hen.y);
        if (hen.vx > 0.5) ctx.scale(-1, 1);
        ctx.drawImage(s, -14, -22, 28, 26);
        ctx.restore();
        if (hen.hasEgg) drawReadyBadge(ctx, hen.x, hen.y - 28, 'Egg', time);
      }
    });
  }

  for (const sheep of state.animals.sheep) {
    if (!sheep.unlocked) continue;
    entities.push({
      y: sheep.y,
      draw: () => {
        const s = getSheepSprite();
        ctx.save();
        ctx.translate(sheep.x, sheep.y);
        if (sheep.vx > 0.5) ctx.scale(-1, 1);
        ctx.drawImage(s, -22, -30, 44, 36);
        ctx.restore();
        if (sheep.hasWool) drawReadyBadge(ctx, sheep.x, sheep.y - 36, 'Wool', time);
      }
    });
  }

  entities.push({
    y: state.player.y,
    draw: () => {
      const p = state.player;
      const bob = p.moving ? Math.abs(Math.sin(time * 12)) * 2.5 : 0;
      const sprite = getFarmerSprite(p.facingRight);
      drawStippleEllipse(ctx, p.x, p.y + 2, 10, 4, 14, 777, INK_MID, 1.1, 0);
      ctx.drawImage(sprite, p.x - 18, p.y - 44 - bob, 36, 48);
    }
  });

  entities.sort((a, b) => a.y - b.y);
  for (const e of entities) e.draw();

  // 17. Active Angling Line & Bobber
  if (state.fishing && state.fishing.active) {
    const f = state.fishing;
    ctx.save();
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(state.player.x + (state.player.facingRight ? 10 : -10), state.player.y - 26);
    ctx.quadraticCurveTo(
      (state.player.x + f.bobberX) / 2,
      Math.min(state.player.y - 34, f.bobberY - 22),
      f.bobberX,
      f.bobberY
    );
    ctx.stroke();

    const bobY = f.bobberY + (f.bite ? Math.sin(time * 22) * 3.5 : Math.sin(time * 3) * 1.2);
    ctx.strokeStyle = f.bite ? INK_DARK : INK_MID;
    ctx.beginPath();
    ctx.ellipse(f.bobberX, f.bobberY + 2, f.bite ? 12 : 7, f.bite ? 5 : 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = f.bite ? INK_DARK : CREAM_LIGHT;
    ctx.beginPath();
    ctx.arc(f.bobberX, bobY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (f.bite) drawReadyBadge(ctx, f.bobberX, f.bobberY - 16, 'Pull!', time);
    ctx.restore();
  }

  // 18. Soft English Drizzle
  if (state.weather.id === 'drizzle') {
    ctx.strokeStyle = 'rgba(140, 45, 31, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 80; i++) {
      const rx = (i * 97 + time * 90) % WORLD_W;
      const ry = (i * 61 + time * 320) % WORLD_H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 12);
    }
    ctx.stroke();
  }

  // 19. Dusk Warmth & Fireflies
  if (state.timeOfDay > 0.55) {
    const dusk = Math.min(0.24, (state.timeOfDay - 0.55) * 0.52);
    ctx.save();
    ctx.fillStyle = `rgba(99, 36, 22, ${dusk})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    if (state.timeOfDay > 0.7) {
      ctx.fillStyle = 'rgba(255, 240, 175, 0.85)';
      for (let i = 0; i < 11; i++) {
        const fx = 560 + Math.sin(time * 0.9 + i * 2.1) * 150 + (i % 3) * 40;
        const fy = 290 + Math.cos(time * 1.1 + i * 1.7) * 120 + 70;
        ctx.beginPath();
        ctx.arc(fx, fy, 1.8 + Math.sin(time * 4 + i) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 20. Spode Corner Scrollwork Flourishes
  drawCornerScrollwork(ctx, 18, 18, false, false);
  drawCornerScrollwork(ctx, WORLD_W - 18, 18, true, false);
  drawCornerScrollwork(ctx, 18, WORLD_H - 18, false, true);
  drawCornerScrollwork(ctx, WORLD_W - 18, WORLD_H - 18, true, true);

  // 21. Particles & Floating Labels
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = INK_DARK;
    ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    ctx.restore();
  }

  for (const fl of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = 'italic 600 14px "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = CREAM_LIGHT;
    ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
    ctx.fillStyle = INK_DARK;
    ctx.fillText(fl.text, fl.x, fl.y);
    ctx.restore();
  }
}

function drawWindmillSails(ctx, cx, cy, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = PALETTE.INK_DARK;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.stroke();
    // Lattice sail frame
    ctx.strokeStyle = PALETTE.INK_MID;
    ctx.lineWidth = 0.85;
    ctx.strokeRect(0, -32, 8, 22);
    for (let y = -28; y <= -12; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(8, y);
      ctx.stroke();
    }
    ctx.strokeStyle = PALETTE.INK_DARK;
    ctx.lineWidth = 1.4;
  }
  ctx.restore();
}

function drawWindingBrook(ctx, time, isRain) {
  const { CREAM_LIGHT, INK_DARK, INK_MID } = PALETTE;

  ctx.save();
  ctx.fillStyle = CREAM_LIGHT;
  ctx.beginPath();
  for (let y = 195; y <= WORLD_H; y += 12) {
    const cx = 656 + Math.sin((y - 200) * 0.01) * 38;
    const halfW = 25 + (y - 195) * 0.035;
    if (y === 195) ctx.moveTo(cx - halfW, y);
    else ctx.lineTo(cx - halfW, y);
  }
  for (let y = WORLD_H; y >= 195; y -= 12) {
    const cx = 656 + Math.sin((y - 200) * 0.01) * 38;
    const halfW = 25 + (y - 195) * 0.035;
    ctx.lineTo(cx + halfW, y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = INK_DARK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let y = 195; y <= WORLD_H; y += 12) {
    const cx = 656 + Math.sin((y - 200) * 0.01) * 38;
    const halfW = 25 + (y - 195) * 0.035;
    if (y === 195) ctx.moveTo(cx - halfW, y);
    else ctx.lineTo(cx - halfW, y);
  }
  ctx.stroke();

  ctx.beginPath();
  for (let y = 195; y <= WORLD_H; y += 12) {
    const cx = 656 + Math.sin((y - 200) * 0.01) * 38;
    const halfW = 25 + (y - 195) * 0.035;
    if (y === 195) ctx.moveTo(cx + halfW, y);
    else ctx.lineTo(cx + halfW, y);
  }
  ctx.stroke();

  // Animated hatched horizontal water ripples
  ctx.strokeStyle = INK_MID;
  ctx.lineWidth = 1;
  for (let y = 212; y < WORLD_H - 10; y += 13) {
    if (y > 352 && y < 416) continue;
    const cx = 656 + Math.sin((y - 200) * 0.01) * 38;
    const drift = Math.sin(time * (isRain ? 2.8 : 1.7) + y * 0.1) * 6;
    const len = 10 + (y % 3) * 5;
    ctx.beginPath();
    ctx.moveTo(cx - len + drift, y);
    ctx.lineTo(cx + len + drift, y);
    ctx.stroke();
  }

  // Stepping stones
  for (const [sx, sy, rx, ry] of [[644, 465, 9, 4], [668, 502, 11, 4.5], [634, 595, 10, 4]]) {
    ctx.fillStyle = CREAM_LIGHT;
    ctx.strokeStyle = INK_DARK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Paddling Duck in open upper brook with delicate wake ripples
  const duckY = 266 + Math.sin(time * 0.45) * 28;
  const duckX = 656 + Math.sin((duckY - 200) * 0.01) * 38;
  const dir = Math.cos(time * 0.45) >= 0 ? 1 : -1;
  ctx.strokeStyle = INK_MID;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(duckX - 10, duckY + 6 * -dir);
  ctx.lineTo(duckX, duckY + 2 * -dir);
  ctx.lineTo(duckX + 10, duckY + 6 * -dir);
  ctx.stroke();

  const duck = getDuckSprite();
  ctx.save();
  ctx.translate(duckX, duckY);
  if (dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(duck, -14, -11, 28, 22);
  ctx.restore();

  ctx.restore();
}

function drawChimneySmoke(ctx, x, y, time) {
  for (let i = 0; i < 4; i++) {
    const phase = (time * 0.45 + i * 0.25) % 1;
    const px = x + Math.sin(phase * 5 + i) * 7 + phase * 10;
    const py = y - phase * 44;
    const r = 4 + phase * 7;
    ctx.save();
    ctx.globalAlpha = (1 - phase) * 0.55;
    drawStippleEllipse(ctx, px, py, r, r * 0.7, 14, 700 + i, PALETTE.INK_MID, 1.15, 0);
    ctx.restore();
  }
}

function drawStoneWall(ctx, x, y, w) {
  ctx.save();
  // Continuous dry-stone foundation fill
  ctx.fillStyle = PALETTE.CREAM_LIGHT;
  ctx.strokeStyle = PALETTE.INK_DARK;
  ctx.lineWidth = 1.1;
  ctx.fillRect(x, y, w, 10);
  ctx.strokeRect(x, y, w, 10);

  // Interlocking coursed stones
  ctx.strokeStyle = PALETTE.INK_MID;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, y + 5);
  ctx.lineTo(x + w, y + 5);
  for (let sx = x + 12; sx < x + w; sx += 14) {
    ctx.moveTo(sx, y);
    ctx.lineTo(sx, y + 5);
  }
  for (let sx = x + 6; sx < x + w; sx += 14) {
    ctx.moveTo(sx, y + 5);
    ctx.lineTo(sx, y + 10);
  }
  ctx.stroke();
  ctx.restore();
}

function drawPlot(ctx, plot, time, hovered) {
  const { CREAM_SHADE, INK, INK_DARK, INK_MID, INK_LIGHT } = PALETTE;
  const { x, y, tilled, watered, crop } = plot;

  ctx.save();
  if (tilled) {
    ctx.fillStyle = watered ? '#DFCFC0' : CREAM_SHADE;
    ctx.fillRect(x, y, PLOT_SIZE, PLOT_SIZE);
    drawHatchRect(
      ctx,
      x + 2,
      y + 2,
      PLOT_SIZE - 4,
      PLOT_SIZE - 4,
      watered ? 4 : 6,
      0,
      watered ? INK : INK_MID,
      watered ? 1.1 : 0.8
    );
    if (watered) {
      drawCrossHatchRect(ctx, x + 2, y + 2, PLOT_SIZE - 4, PLOT_SIZE - 4, 8, 'rgba(140,45,31,0.22)', 0.7);
    }
    ctx.strokeStyle = hovered ? INK_DARK : INK_MID;
    ctx.lineWidth = hovered ? 2 : 1.2;
    ctx.strokeRect(x, y, PLOT_SIZE, PLOT_SIZE);
  } else {
    ctx.strokeStyle = hovered ? INK : INK_LIGHT;
    ctx.lineWidth = hovered ? 1.8 : 1;
    ctx.strokeRect(x + 2, y + 2, PLOT_SIZE - 4, PLOT_SIZE - 4);
  }

  if (plot.fertilized) {
    ctx.fillStyle = INK_DARK;
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 4);
    ctx.lineTo(x + 10, y + 7);
    ctx.lineTo(x + 7, y + 10);
    ctx.lineTo(x + 4, y + 7);
    ctx.closePath();
    ctx.fill();
  }

  if (crop) {
    const sprite = getCropSprite(crop.id, crop.stage);
    const sway = crop.stage >= 2 ? Math.sin(time * 2.2 + x * 0.1) * 1.2 : 0;
    ctx.drawImage(sprite, x - 2 + sway, y - 6, 48, 48);
    if (crop.stage === 3) {
      const pulse = 0.6 + Math.sin(time * 4 + x) * 0.4;
      ctx.fillStyle = `rgba(99, 28, 18, ${pulse})`;
      ctx.beginPath();
      ctx.arc(x + PLOT_SIZE - 6, y + 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawReadyBadge(ctx, x, y, text, time) {
  const bob = Math.sin(time * 3.5) * 2;
  ctx.save();
  ctx.font = 'italic 700 12px "Cormorant Garamond", Georgia, serif';
  const w = ctx.measureText(text).width + 10;
  ctx.fillStyle = PALETTE.CREAM_LIGHT;
  ctx.strokeStyle = PALETTE.INK_DARK;
  ctx.lineWidth = 1;
  ctx.fillRect(x - w / 2, y - 9 + bob, w, 15);
  ctx.strokeRect(x - w / 2, y - 9 + bob, w, 15);
  ctx.fillStyle = PALETTE.INK_DARK;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y + 2 + bob);
  ctx.restore();
}
