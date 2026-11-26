import { projectPointToSegment } from '../core/math';
import type { MapConfig, Vec2 } from '../types';
import type { BakedMapProp } from './MapArtBaker';

const INK = '#13110e';

interface BakedTreeSprite {
  canvas: HTMLCanvasElement;
  image: HTMLImageElement;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
}

const TREE_SPRITE_W = 224;
const TREE_SPRITE_H = 256;
// 4x supersampled pixel ratio: 224x256px sprite renders at ~56x64 world px (at scale 1.0)
const TREE_WORLD_W = 58;
const TREE_WORLD_H = 66;
const ANCHOR_X = TREE_SPRITE_W * 0.5;
const ANCHOR_Y = TREE_SPRITE_H * 0.84;

let cachedTreeSprites: BakedTreeSprite[] | null = null;

function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeTreeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = TREE_SPRITE_W;
  canvas.height = TREE_SPRITE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { canvas, ctx };
}

function finalizeSprite(canvas: HTMLCanvasElement): BakedTreeSprite {
  const image = new Image();
  try {
    image.src = canvas.toDataURL('image/png');
  } catch {
    // Canvas fallback stays available
  }
  return {
    canvas,
    image,
    w: TREE_SPRITE_W,
    h: TREE_SPRITE_H,
    anchorX: ANCHOR_X,
    anchorY: ANCHOR_Y,
  };
}

/** Draws a textured, root-flared, inked bark trunk with bark grain & moss accents. */
function drawDetailedTrunk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  topY: number,
  baseHalfW: number,
  topHalfW: number,
  forked = false,
): void {
  ctx.save();
  // Soft root-ground contact occlusion
  const ao = ctx.createRadialGradient(cx, baseY + 6, 4, cx, baseY + 6, baseHalfW * 2.2);
  ao.addColorStop(0, 'rgba(8, 13, 8, 0.55)');
  ao.addColorStop(1, 'rgba(8, 13, 8, 0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 6, baseHalfW * 2.2, baseHalfW * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main trunk silhouette with flared roots
  const trunkGrad = ctx.createLinearGradient(cx - baseHalfW, baseY, cx + baseHalfW, baseY);
  trunkGrad.addColorStop(0, '#785638');
  trunkGrad.addColorStop(0.35, '#593d26');
  trunkGrad.addColorStop(0.75, '#3b2617');
  trunkGrad.addColorStop(1, '#26180f');

  ctx.fillStyle = trunkGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(cx - baseHalfW * 1.45, baseY + 8);
  ctx.quadraticCurveTo(cx - baseHalfW * 0.9, baseY - 12, cx - topHalfW, topY);
  if (forked) {
    ctx.lineTo(cx - topHalfW * 2.0, topY - 26);
    ctx.lineTo(cx - topHalfW * 0.65, topY - 24);
    ctx.lineTo(cx, topY - 6);
    ctx.lineTo(cx + topHalfW * 0.75, topY - 26);
    ctx.lineTo(cx + topHalfW * 2.1, topY - 22);
  }
  ctx.lineTo(cx + topHalfW, topY);
  ctx.quadraticCurveTo(cx + baseHalfW * 0.85, baseY - 10, cx + baseHalfW * 1.42, baseY + 8);
  ctx.quadraticCurveTo(cx + baseHalfW * 0.45, baseY + 2, cx, baseY + 11);
  ctx.quadraticCurveTo(cx - baseHalfW * 0.5, baseY + 3, cx - baseHalfW * 1.45, baseY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm sunlit left bark ridge highlight
  ctx.fillStyle = 'rgba(168, 126, 82, 0.45)';
  ctx.beginPath();
  ctx.moveTo(cx - baseHalfW * 1.0, baseY + 2);
  ctx.quadraticCurveTo(cx - baseHalfW * 0.58, (baseY + topY) * 0.5, cx - topHalfW * 0.65, topY + 4);
  ctx.lineTo(cx - topHalfW * 0.12, topY + 4);
  ctx.quadraticCurveTo(cx - baseHalfW * 0.2, (baseY + topY) * 0.5, cx - baseHalfW * 0.3, baseY + 4);
  ctx.closePath();
  ctx.fill();

  // Crisp vertical bark fissures & grain strokes
  ctx.strokeStyle = 'rgba(20, 12, 8, 0.72)';
  ctx.lineWidth = 2.6;
  for (const frac of [-0.45, -0.05, 0.35]) {
    ctx.beginPath();
    ctx.moveTo(cx + baseHalfW * frac * 1.1, baseY + 2);
    ctx.quadraticCurveTo(
      cx + baseHalfW * frac * 0.7,
      (baseY + topY) * 0.52,
      cx + topHalfW * frac * 0.9,
      topY + 10,
    );
    ctx.stroke();
  }

  // Moss cushion clinging to root base
  ctx.fillStyle = '#4c6d31';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx - baseHalfW * 0.85, baseY + 5, baseHalfW * 0.46, 7, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7ea644';
  ctx.beginPath();
  ctx.ellipse(cx - baseHalfW * 0.92, baseY + 3, baseHalfW * 0.24, 3.6, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Draws a hand-inked scalloped organic foliage cluster (NOT a plain circle!). */
function traceScallopedLobe(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  bumps: number,
  seedOffset: number,
): void {
  const steps = bumps * 6;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wave =
      1 +
      Math.sin(a * bumps + seedOffset) * 0.11 +
      Math.cos(a * (bumps * 2 - 1) - seedOffset * 1.3) * 0.045;
    const px = cx + Math.cos(a) * rx * wave;
    const py = cy + Math.sin(a) * ry * wave;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Sprinkles crisp painted leaf tufts & sunlit dapple spots across a foliage cluster. */
function drawLeafDetailTufts(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  count: number,
  rand: () => number,
  highlightCol: string,
  shadowCol: string,
): void {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 0.78;
    const lx = cx + Math.cos(a) * rx * r;
    const ly = cy + Math.sin(a) * ry * r;
    const isLit = lx < cx + rx * 0.18 && ly < cy + ry * 0.15;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((rand() - 0.5) * 1.4);
    ctx.fillStyle = isLit ? highlightCol : shadowCol;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2 + rand() * 4.5, 2.8 + rand() * 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Variant 0: Ancient Gnarled Highland Oak — dense 4-tone scalloped emerald canopy! */
function bakeOakSprite(): BakedTreeSprite {
  const { canvas, ctx } = makeTreeCanvas();
  const rand = createSeededRand(1001);
  const cx = ANCHOR_X;
  const baseY = ANCHOR_Y;

  drawDetailedTrunk(ctx, cx, baseY, baseY - 72, 18, 12, true);

  const clusters = [
    { x: cx - 44, y: baseY - 82, rx: 46, ry: 38, b: 6, s: 0.4 },
    { x: cx + 44, y: baseY - 78, rx: 44, ry: 36, b: 6, s: 1.7 },
    { x: cx - 26, y: baseY - 122, rx: 48, ry: 40, b: 7, s: 2.3 },
    { x: cx + 28, y: baseY - 118, rx: 46, ry: 38, b: 6, s: 3.1 },
    { x: cx, y: baseY - 142, rx: 52, ry: 42, b: 7, s: 0.9 },
    { x: cx - 4, y: baseY - 94, rx: 48, ry: 36, b: 6, s: 4.0 },
  ];

  // 1. Bold outer ink silhouette pass
  ctx.fillStyle = INK;
  for (const c of clusters) {
    traceScallopedLobe(ctx, c.x, c.y, c.rx + 7, c.ry + 7, c.b, c.s);
    ctx.fill();
  }

  // 2. Deep teal-turquoise canopy shadow base (matching 2.5D reference trees)
  for (const c of clusters) {
    ctx.fillStyle = '#0a4a50';
    traceScallopedLobe(ctx, c.x, c.y, c.rx, c.ry, c.b, c.s);
    ctx.fill();
  }

  // 3. Vibrant teal-cyan foliage clusters with crisp inner ink notches
  for (const c of clusters) {
    const grad = ctx.createRadialGradient(
      c.x - c.rx * 0.28,
      c.y - c.ry * 0.34,
      4,
      c.x,
      c.y + c.ry * 0.15,
      c.rx * 1.05,
    );
    grad.addColorStop(0, '#2dd4bf');
    grad.addColorStop(0.58, '#0d9488');
    grad.addColorStop(1, '#0b5359');
    ctx.fillStyle = grad;
    traceScallopedLobe(ctx, c.x - 3, c.y - 4, c.rx * 0.9, c.ry * 0.88, c.b, c.s + 0.3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 38, 40, 0.58)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // 4. Bright sunlit cyan-aqua top-left crown highlights + individual painted leaves
  const sunlitCrowns = [
    { x: cx - 10, y: baseY - 154, rx: 34, ry: 23, b: 6, s: 1.2 },
    { x: cx - 44, y: baseY - 96, rx: 28, ry: 20, b: 5, s: 2.1 },
    { x: cx - 26, y: baseY - 130, rx: 30, ry: 21, b: 6, s: 0.5 },
    { x: cx + 16, y: baseY - 128, rx: 24, ry: 17, b: 5, s: 3.4 },
    { x: cx - 12, y: baseY - 102, rx: 28, ry: 18, b: 5, s: 2.8 },
  ];
  for (const s of sunlitCrowns) {
    const hg = ctx.createRadialGradient(s.x - 6, s.y - 6, 2, s.x, s.y, s.rx);
    hg.addColorStop(0, '#67e8f9');
    hg.addColorStop(0.55, '#2dd4bf');
    hg.addColorStop(1, 'rgba(20, 184, 166, 0)');
    ctx.fillStyle = hg;
    traceScallopedLobe(ctx, s.x, s.y, s.rx, s.ry, s.b, s.s);
    ctx.fill();
  }

  for (const c of clusters) {
    drawLeafDetailTufts(
      ctx,
      c.x,
      c.y,
      c.rx * 0.85,
      c.ry * 0.8,
      10,
      rand,
      'rgba(153, 246, 228, 0.68)',
      'rgba(9, 64, 68, 0.45)',
    );
  }

  return finalizeSprite(canvas);
}

/** Draws a jagged, curved, drooping conifer bough tier (replaces flat triangles!). */
function traceConiferTier(
  ctx: CanvasRenderingContext2D,
  cx: number,
  apexY: number,
  bottomY: number,
  halfW: number,
  scallops: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, apexY);
  // Sweeping right bough edge with needle notches
  ctx.quadraticCurveTo(cx + halfW * 0.58, apexY + (bottomY - apexY) * 0.58, cx + halfW, bottomY - 4);
  // Jagged drooping bottom needle fringe right -> left
  for (let i = 0; i <= scallops; i++) {
    const t = i / scallops;
    const x = cx + halfW - t * halfW * 2;
    const arch = Math.sin(t * Math.PI) * 10;
    const jagged = i % 2 === 0 ? 7 : -5;
    ctx.lineTo(x, bottomY + arch + jagged);
  }
  // Sweeping left bough edge back to apex
  ctx.quadraticCurveTo(cx - halfW * 0.58, apexY + (bottomY - apexY) * 0.58, cx, apexY);
  ctx.closePath();
}

/** Variant 1: Towering Alpine Spruce / Highland Pine — 5 scalloped serrated bough tiers! */
function bakePineSprite(): BakedTreeSprite {
  const { canvas, ctx } = makeTreeCanvas();
  const rand = createSeededRand(2002);
  const cx = ANCHOR_X;
  const baseY = ANCHOR_Y;

  drawDetailedTrunk(ctx, cx, baseY, baseY - 62, 16, 10, false);

  const tiers = [
    { apex: baseY - 102, bot: baseY - 34, hw: 72, sc: 10 },
    { apex: baseY - 134, bot: baseY - 68, hw: 62, sc: 10 },
    { apex: baseY - 164, bot: baseY - 102, hw: 52, sc: 8 },
    { apex: baseY - 190, bot: baseY - 134, hw: 40, sc: 8 },
    { apex: baseY - 216, bot: baseY - 166, hw: 26, sc: 6 },
  ];

  for (const tier of tiers) {
    // Vibrant teal-cyan pine bough fill + crisp dark ink outline
    const g = ctx.createLinearGradient(cx - tier.hw, tier.apex, cx + tier.hw, tier.bot);
    g.addColorStop(0, '#2dd4bf');
    g.addColorStop(0.42, '#0d9488');
    g.addColorStop(0.75, '#0f6b6e');
    g.addColorStop(1, '#0a464a');

    ctx.fillStyle = g;
    ctx.strokeStyle = '#0d2626';
    ctx.lineWidth = 5.4;
    traceConiferTier(ctx, cx, tier.apex, tier.bot, tier.hw, tier.sc);
    ctx.fill();
    ctx.stroke();

    // Sunlit left pine-bough bright aqua-cyan highlight spray
    ctx.save();
    traceConiferTier(ctx, cx, tier.apex, tier.bot, tier.hw, tier.sc);
    ctx.clip();

    const lit = ctx.createLinearGradient(cx - tier.hw, tier.apex, cx + tier.hw * 0.25, tier.bot);
    lit.addColorStop(0, '#67e8f9');
    lit.addColorStop(0.5, '#2dd4bf');
    lit.addColorStop(1, 'rgba(13, 148, 136, 0)');
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.moveTo(cx, tier.apex);
    ctx.lineTo(cx - tier.hw * 1.05, tier.bot + 10);
    ctx.lineTo(cx + tier.hw * 0.14, tier.bot + 4);
    ctx.closePath();
    ctx.fill();

    // Individual painted pine-needle radiating strokes for ultra-sharp texture
    for (let n = 0; n < 16; n++) {
      const f = (n / 15) * 2 - 1;
      const sx = cx + f * tier.hw * 0.16;
      const sy = tier.apex + 10 + rand() * 14;
      const ex = cx + f * tier.hw * 0.88;
      const ey = tier.bot - 2 + Math.abs(f) * 4;
      ctx.strokeStyle = f < 0.05 ? 'rgba(165, 243, 252, 0.56)' : 'rgba(8, 52, 54, 0.48)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  return finalizeSprite(canvas);
}

/** Variant 2: Golden-Moss Ancient Elm — warm sunlit olive-gold highland foliage for forest variety! */
function bakeGoldenElmSprite(): BakedTreeSprite {
  const { canvas, ctx } = makeTreeCanvas();
  const rand = createSeededRand(3003);
  const cx = ANCHOR_X;
  const baseY = ANCHOR_Y;

  drawDetailedTrunk(ctx, cx, baseY, baseY - 76, 19, 13, true);

  const clusters = [
    { x: cx - 48, y: baseY - 90, rx: 46, ry: 36, b: 6, s: 1.1 },
    { x: cx + 46, y: baseY - 86, rx: 45, ry: 35, b: 6, s: 2.6 },
    { x: cx - 22, y: baseY - 134, rx: 50, ry: 40, b: 7, s: 0.7 },
    { x: cx + 26, y: baseY - 128, rx: 47, ry: 37, b: 6, s: 3.3 },
    { x: cx + 2, y: baseY - 152, rx: 46, ry: 36, b: 7, s: 1.9 },
    { x: cx, y: baseY - 100, rx: 50, ry: 36, b: 6, s: 4.5 },
  ];

  ctx.fillStyle = INK;
  for (const c of clusters) {
    traceScallopedLobe(ctx, c.x, c.y, c.rx + 7, c.ry + 7, c.b, c.s);
    ctx.fill();
  }

  for (const c of clusters) {
    ctx.fillStyle = '#0c5258';
    traceScallopedLobe(ctx, c.x, c.y, c.rx, c.ry, c.b, c.s);
    ctx.fill();
  }

  for (const c of clusters) {
    const grad = ctx.createRadialGradient(
      c.x - c.rx * 0.25,
      c.y - c.ry * 0.35,
      4,
      c.x,
      c.y + c.ry * 0.15,
      c.rx * 1.05,
    );
    grad.addColorStop(0, '#38e0ca');
    grad.addColorStop(0.55, '#12a396');
    grad.addColorStop(1, '#0b5a60');
    ctx.fillStyle = grad;
    traceScallopedLobe(ctx, c.x - 3, c.y - 4, c.rx * 0.9, c.ry * 0.88, c.b, c.s + 0.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 42, 44, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  const crowns = [
    { x: cx - 8, y: baseY - 160, rx: 32, ry: 22, b: 6, s: 0.8 },
    { x: cx - 44, y: baseY - 104, rx: 28, ry: 19, b: 5, s: 2.3 },
    { x: cx - 24, y: baseY - 138, rx: 30, ry: 21, b: 6, s: 1.4 },
    { x: cx + 18, y: baseY - 134, rx: 25, ry: 17, b: 5, s: 3.1 },
  ];
  for (const s of crowns) {
    const hg = ctx.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, s.rx);
    hg.addColorStop(0, '#8ff7ff');
    hg.addColorStop(0.58, '#2dd4bf');
    hg.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = hg;
    traceScallopedLobe(ctx, s.x, s.y, s.rx, s.ry, s.b, s.s);
    ctx.fill();
  }

  for (const c of clusters) {
    drawLeafDetailTufts(
      ctx,
      c.x,
      c.y,
      c.rx * 0.85,
      c.ry * 0.8,
      11,
      rand,
      'rgba(165, 243, 252, 0.72)',
      'rgba(10, 66, 70, 0.42)',
    );
  }

  return finalizeSprite(canvas);
}

/** Variant 3: Elder Dark-Fantasy Cedar — wide sweeping tiered boughs with hanging moss wisps! */
function bakeElderCedarSprite(): BakedTreeSprite {
  const { canvas, ctx } = makeTreeCanvas();
  const rand = createSeededRand(4004);
  const cx = ANCHOR_X;
  const baseY = ANCHOR_Y;

  drawDetailedTrunk(ctx, cx, baseY, baseY - 82, 20, 12, false);

  const boughs = [
    { x: cx - 6, y: baseY - 62, rx: 78, ry: 26, b: 8, s: 0.5 },
    { x: cx + 8, y: baseY - 102, rx: 68, ry: 24, b: 7, s: 1.8 },
    { x: cx - 4, y: baseY - 140, rx: 56, ry: 22, b: 7, s: 2.9 },
    { x: cx + 2, y: baseY - 174, rx: 40, ry: 20, b: 6, s: 0.9 },
    { x: cx, y: baseY - 198, rx: 24, ry: 16, b: 5, s: 2.1 },
  ];

  // Delicate hanging lichen/moss wisps beneath wide cedar boughs
  ctx.strokeStyle = '#5d7c42';
  ctx.lineWidth = 3.2;
  for (const b of boughs.slice(0, 3)) {
    for (const fx of [-0.62, -0.25, 0.32, 0.65]) {
      const mx = b.x + b.rx * fx;
      const my = b.y + b.ry * 0.65;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(mx - 3, my + 12, mx + 2, my + 20 + rand() * 8);
      ctx.stroke();
    }
  }

  for (const b of boughs) {
    ctx.fillStyle = INK;
    traceScallopedLobe(ctx, b.x, b.y, b.rx + 6.5, b.ry + 6.5, b.b, b.s);
    ctx.fill();

    const grad = ctx.createLinearGradient(b.x - b.rx, b.y - b.ry, b.x + b.rx, b.y + b.ry);
    grad.addColorStop(0, '#2dd4bf');
    grad.addColorStop(0.45, '#0d9488');
    grad.addColorStop(0.8, '#0d6666');
    grad.addColorStop(1, '#084145');
    ctx.fillStyle = grad;
    traceScallopedLobe(ctx, b.x, b.y, b.rx, b.ry, b.b, b.s);
    ctx.fill();

    // Sunlit upper ridge along each sweeping teal cedar tier
    const hi = ctx.createRadialGradient(b.x - b.rx * 0.35, b.y - b.ry * 0.45, 2, b.x - b.rx * 0.2, b.y - b.ry * 0.2, b.rx * 0.68);
    hi.addColorStop(0, '#67e8f9');
    hi.addColorStop(0.6, '#2dd4bf');
    hi.addColorStop(1, 'rgba(13, 148, 136, 0)');
    ctx.fillStyle = hi;
    traceScallopedLobe(ctx, b.x - b.rx * 0.12, b.y - b.ry * 0.22, b.rx * 0.72, b.ry * 0.62, b.b, b.s + 0.6);
    ctx.fill();

    drawLeafDetailTufts(
      ctx,
      b.x,
      b.y,
      b.rx * 0.82,
      b.ry * 0.72,
      8,
      rand,
      'rgba(153, 246, 228, 0.66)',
      'rgba(10, 56, 58, 0.48)',
    );
  }

  return finalizeSprite(canvas);
}

function getTreeSprites(): BakedTreeSprite[] {
  if (!cachedTreeSprites) {
    cachedTreeSprites = [
      bakeOakSprite(),
      bakePineSprite(),
      bakeGoldenElmSprite(),
      bakeElderCedarSprite(),
    ];
  }
  return cachedTreeSprites;
}

/**
 * Draws a 4x-supersampled hand-inked forest tree sprite with smooth wind sway & ground shadow.
 */
export function drawHighResForestTree(
  ctx: CanvasRenderingContext2D,
  prop: BakedMapProp,
  time: number,
): void {
  const sprites = getTreeSprites();
  const sprite = sprites[((prop.variant % sprites.length) + sprites.length) % sprites.length];
  const s = prop.scale;
  const flipX = prop.rotation < 0 ? -1 : 1;
  const swayRad = Math.sin(time * 1.9 + prop.swayPhase) * 0.032;

  ctx.save();
  ctx.translate(prop.x, prop.y + 11 * s);

  // Soft dark-olive cast shadow anchored at roots on meadow grass
  const shGrad = ctx.createRadialGradient(8 * s, 3 * s, 2, 8 * s, 3 * s, 25 * s);
  shGrad.addColorStop(0, 'rgba(18, 38, 8, 0.48)');
  shGrad.addColorStop(0.65, 'rgba(18, 38, 8, 0.22)');
  shGrad.addColorStop(1, 'rgba(18, 38, 8, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(7 * s, 2 * s, 24 * s, 10.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle wind sway pivoting from the base of the trunk
  ctx.rotate(swayRad);
  ctx.scale(flipX, 1);

  const dw = TREE_WORLD_W * s;
  const dh = TREE_WORLD_H * s;
  const dx = -(sprite.anchorX / sprite.w) * dw;
  const dy = -(sprite.anchorY / sprite.h) * dh;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (sprite.image.complete && sprite.image.naturalWidth > 0) {
    ctx.drawImage(sprite.image, dx, dy, dw, dh);
  } else {
    ctx.drawImage(sprite.canvas, dx, dy, dw, dh);
  }

  ctx.restore();
}

function minDistToRoads(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const path of map.paths) {
    for (let i = 0; i < path.waypoints.length - 1; i++) {
      const proj = projectPointToSegment(p, path.waypoints[i], path.waypoints[i + 1]);
      if (proj.distance < minD) minD = proj.distance;
    }
  }
  return minD;
}

function minDistToRivers(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const river of map.rivers) {
    for (let i = 0; i < river.points.length - 1; i++) {
      const proj = projectPointToSegment(p, river.points[i], river.points[i + 1]);
      if (proj.distance < minD) minD = proj.distance;
    }
  }
  return minD;
}

/**
 * Paints dense high-resolution forest-floor undergrowth (woodland ferns, inked mossy berry bushes,
 * dappled canopy shade, and woodland mushrooms) into the 2x baked terrain beneath border & grove forests!
 */
export function drawForestFloorUndergrowth(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // 1. Lush bright sunlit emerald grass meadow belts under border forests
  ctx.save();
  const belts: Array<[number, number, number, number]> = [
    [0, 0, width, 68],
    [0, height - 68, width, 68],
    [0, 0, 74, height],
  ];
  for (const [bx, by, bw, bh] of belts) {
    const g =
      bw > bh
        ? ctx.createLinearGradient(0, by === 0 ? 0 : height, 0, by === 0 ? bh : height - bh)
        : ctx.createLinearGradient(0, 0, bw, 0);
    g.addColorStop(0, 'rgba(78, 166, 36, 0.55)');
    g.addColorStop(0.65, 'rgba(110, 196, 48, 0.26)');
    g.addColorStop(1, 'rgba(110, 196, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw, bh);
  }
  ctx.restore();

  // 2. Detailed inked mossy bushes & woodland ferns scattered around forest edges & interior clearings
  const bushSpots: Vec2[] = [];
  for (let x = 16; x <= width - 16; x += 26) {
    for (const yBase of [14, 52, height - 52, height - 14]) {
      bushSpots.push({ x: x + (rand() - 0.5) * 18, y: yBase + (rand() - 0.5) * 14 });
    }
  }
  for (let y = 90; y <= height - 90; y += 30) {
    bushSpots.push({ x: 18 + rand() * 44, y: y + (rand() - 0.5) * 16 });
  }
  for (const obs of map.obstacles) {
    if (obs.kind !== 'trees') continue;
    for (let i = 0; i < 6; i++) {
      bushSpots.push({
        x: obs.position.x + (rand() - 0.5) * obs.radiusX * 1.8,
        y: obs.position.y + (rand() - 0.5) * obs.radiusY * 1.6,
      });
    }
  }

  for (const pt of bushSpots) {
    if (minDistToRoads(pt, map) < map.roadWidth * 0.82) continue;
    if (minDistToRivers(pt, map) < 42) continue;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    if (rand() < 0.52) {
      // Multi-frond woodland fern rosette (7 crisp curved inked fronds)
      const scale = 0.78 + rand() * 0.48;
      ctx.scale(scale, scale);
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2 + rand() * 0.3;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = f % 2 === 0 ? '#5cc428' : '#32911d';
        ctx.strokeStyle = '#143810';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(5, -3.2, 11.5, 0);
        ctx.quadraticCurveTo(5, 3.2, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#a8f042';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Hand-inked lush olive-meadow shrub cluster
      const r = 6.5 + rand() * 4.5;
      ctx.fillStyle = 'rgba(18, 38, 8, 0.34)';
      ctx.beginPath();
      ctx.ellipse(2, 3, r * 1.25, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2d5c16';
      ctx.strokeStyle = '#142c0c';
      ctx.lineWidth = 1.5;
      traceScallopedLobe(ctx, 0, 0, r * 1.15, r * 0.82, 5, rand() * 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5e9c28';
      traceScallopedLobe(ctx, -1.5, -1.6, r * 0.85, r * 0.6, 5, rand() * 6);
      ctx.fill();

      ctx.fillStyle = '#9cd448';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.34, 0, Math.PI * 2);
      ctx.fill();

      if (rand() < 0.28) {
        ctx.fillStyle = rand() > 0.45 ? '#ef4444' : '#facc15';
        for (let b = 0; b < 3; b++) {
          ctx.beginPath();
          ctx.arc((rand() - 0.5) * r, (rand() - 0.5) * r * 0.7, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }
}
