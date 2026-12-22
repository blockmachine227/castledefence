/**
 * Vectorized, animated thorny briar-vine renderer modeled after the
 * intertwined dual-strand emerald-to-lime thorny vine silhouette.
 */

interface VinePoint {
  x: number;
  y: number;
  tx: number;
  ty: number;
}

const THORN_SPEC_A: ReadonlyArray<{ t: number; side: 1 | -1; len: number; tilt: number }> = [
  { t: 0.09, side: -1, len: 1.05, tilt: -0.35 },
  { t: 0.17, side: 1, len: 0.9, tilt: 0.25 },
  { t: 0.26, side: -1, len: 1.2, tilt: -0.2 },
  { t: 0.35, side: 1, len: 0.85, tilt: 0.38 },
  { t: 0.45, side: -1, len: 1.12, tilt: -0.28 },
  { t: 0.54, side: 1, len: 1.0, tilt: 0.3 },
  { t: 0.64, side: -1, len: 0.95, tilt: -0.35 },
  { t: 0.73, side: 1, len: 1.18, tilt: 0.22 },
  { t: 0.83, side: -1, len: 1.0, tilt: -0.3 },
  { t: 0.91, side: 1, len: 0.88, tilt: 0.35 },
];

const THORN_SPEC_B: ReadonlyArray<{ t: number; side: 1 | -1; len: number; tilt: number }> = [
  { t: 0.12, side: 1, len: 0.95, tilt: 0.32 },
  { t: 0.22, side: -1, len: 0.85, tilt: -0.3 },
  { t: 0.31, side: 1, len: 1.1, tilt: 0.22 },
  { t: 0.41, side: -1, len: 0.9, tilt: -0.35 },
  { t: 0.5, side: 1, len: 1.15, tilt: 0.28 },
  { t: 0.6, side: -1, len: 1.05, tilt: -0.25 },
  { t: 0.69, side: 1, len: 0.92, tilt: 0.35 },
  { t: 0.78, side: -1, len: 1.15, tilt: -0.2 },
  { t: 0.87, side: 1, len: 0.95, tilt: 0.3 },
  { t: 0.94, side: -1, len: 0.82, tilt: -0.35 },
];

function sampleVineStrand(
  halfSpan: number,
  amp: number,
  archY: number,
  phase: number,
  waveTime: number,
  maxT: number,
  steps = 28,
): VinePoint[] {
  const pts: VinePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * maxT;
    const x = -halfSpan + t * halfSpan * 2;
    const arch = Math.sin(t * Math.PI) * archY;
    const undulate =
      Math.sin(t * Math.PI * 2.5 + phase + waveTime) * amp * (0.45 + 0.55 * Math.sin(t * Math.PI));
    const y = arch + undulate;
    pts.push({ x, y, tx: 1, ty: 0 });
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    pts[i].tx = dx / len;
    pts[i].ty = dy / len;
  }
  return pts;
}

function drawThornyStrand(
  ctx: CanvasRenderingContext2D,
  pts: VinePoint[],
  baseHalfThick: number,
  maxT: number,
  thornSpec: ReadonlyArray<{ t: number; side: 1 | -1; len: number; tilt: number }>,
  waveTime: number,
): void {
  if (pts.length < 2) return;
  const n = pts.length;

  // Build tapered ribbon polygon + thorn silhouettes in one crisp vector path
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * maxT;
    const taper = Math.sin(Math.min(1, u) * Math.PI * 0.92 + 0.08);
    const w = baseHalfThick * (0.28 + 0.72 * taper);
    const nx = -pts[i].ty;
    const ny = pts[i].tx;
    const px = pts[i].x + nx * w;
    const py = pts[i].y + ny * w;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = n - 1; i >= 0; i--) {
    const u = (i / (n - 1)) * maxT;
    const taper = Math.sin(Math.min(1, u) * Math.PI * 0.92 + 0.08);
    const w = baseHalfThick * (0.28 + 0.72 * taper);
    const nx = -pts[i].ty;
    const ny = pts[i].tx;
    ctx.lineTo(pts[i].x - nx * w, pts[i].y - ny * w);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp curved briar thorns anchored to the writhing curve
  for (const th of thornSpec) {
    if (th.t > maxT - 0.03) continue;
    const fIdx = (th.t / Math.max(0.01, maxT)) * (n - 1);
    const idx = Math.min(n - 1, Math.max(0, Math.round(fIdx)));
    const p = pts[idx];
    const nx = -p.ty * th.side;
    const ny = p.tx * th.side;
    const sway = Math.sin(waveTime * 1.4 + th.t * 9) * 0.14;
    const dirAngle = Math.atan2(ny, nx) + th.tilt + sway;
    const thornLen = baseHalfThick * 3.1 * th.len;
    const baseSpread = baseHalfThick * 0.95;

    const bx1 = p.x - p.tx * baseSpread;
    const by1 = p.y - p.ty * baseSpread;
    const bx2 = p.x + p.tx * baseSpread;
    const by2 = p.y + p.ty * baseSpread;
    const tipX = p.x + Math.cos(dirAngle) * thornLen;
    const tipY = p.y + Math.sin(dirAngle) * thornLen;
    const midX = p.x + Math.cos(dirAngle - th.tilt * 0.35) * thornLen * 0.48;
    const midY = p.y + Math.sin(dirAngle - th.tilt * 0.35) * thornLen * 0.48;

    ctx.beginPath();
    ctx.moveTo(bx1, by1);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + p.tx * baseSpread * 0.35, midY + p.ty * baseSpread * 0.35, bx2, by2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * Draws an intertwined, writhing dual-strand thorny vine band matching the
 * emerald-to-lime gradient vector reference.
 */
export function drawWrithingThornyVineBand(
  ctx: CanvasRenderingContext2D,
  halfSpan: number,
  amp: number,
  archY: number,
  baseThick: number,
  waveTime: number,
  maxT = 1,
  phaseOffset = 0,
): void {
  const grad = ctx.createLinearGradient(-halfSpan, 0, halfSpan, 0);
  grad.addColorStop(0, '#2a2016');
  grad.addColorStop(0.35, '#3b3421');
  grad.addColorStop(0.7, '#4c5b2c');
  grad.addColorStop(1, '#5e6e38');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#14111a';
  ctx.lineWidth = Math.max(1.0, baseThick * 0.42);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ptsA = sampleVineStrand(halfSpan, amp, archY, phaseOffset, waveTime, maxT);
  const ptsB = sampleVineStrand(
    halfSpan,
    amp * 0.92,
    archY * 0.85,
    phaseOffset + Math.PI,
    -waveTime * 0.92,
    maxT,
  );

  drawThornyStrand(ctx, ptsB, baseThick, maxT, THORN_SPEC_B, waveTime + 1.3);
  drawThornyStrand(ctx, ptsA, baseThick * 1.06, maxT, THORN_SPEC_A, waveTime);
}

/**
 * Ranger's Wrath of the Forest / Vine Snare AoE animation:
 * 1) Vines erupt from the Ranger tower base and snake across the terrain to the target area.
 * 2) Upon arrival, thorny briar rings and crisscrossing root tendrils weave a dense snare cage.
 */
export function drawWrithingVineSnare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  time: number,
  _originX?: number,
  _originY?: number,
): void {
  const snarePhase = Math.min(1, progress / 0.24);
  const snareEase = 1 - Math.pow(1 - snarePhase, 2.2);
  const fadeOut = progress > 0.82 ? Math.max(0, (1 - progress) / 0.18) : 1;
  const waveTime = time * 4.4;

  ctx.save();
  ctx.globalAlpha = fadeOut;

  if (snareEase > 0.02) {
    const ry = radius * 0.62;

    // 1. Grounded dark soil contact shadow (blends naturally into any terrain)
    const groundGrad = ctx.createRadialGradient(x, y, 4, x, y, radius * 0.92);
    groundGrad.addColorStop(0, 'rgba(18, 14, 10, 0.36)');
    groundGrad.addColorStop(0.65, 'rgba(22, 18, 12, 0.2)');
    groundGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = groundGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 0.92 * snareEase, ry * 0.92 * snareEase, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Small inked soil/pebble clods popping up as roots burst from beneath the ground
    if (progress < 0.45) {
      const popP = progress / 0.45;
      const popAlpha = 1 - popP;
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.4;
        const distR = radius * (0.28 + (i % 3) * 0.18) * (0.4 + 0.6 * popP);
        const lift = Math.sin(popP * Math.PI) * (12 + (i % 2) * 6);
        const sx = x + Math.cos(ang) * distR;
        const sy = y + Math.sin(ang) * distR * 0.6 - lift;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + popP * 2.4);
        ctx.globalAlpha = fadeOut * popAlpha;
        ctx.fillStyle = i % 2 === 0 ? '#443627' : '#33291e';
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4, -1);
        ctx.lineTo(0, -4);
        ctx.lineTo(4, 0);
        ctx.lineTo(1, 3.5);
        ctx.lineTo(-3.5, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. 10 thorny briar stalks erupting upward from dark soil mounds (sorted back-to-front for 2.5D depth)
    const shoots = [
      { ang: -Math.PI * 0.78, dist: 0.56, h: 30, lean: 0.25, thick: 4.4, delay: 0.04 },
      { ang: -Math.PI * 0.62, dist: 0.22, h: 35, lean: 0.14, thick: 4.8, delay: 0.01 },
      { ang: -Math.PI * 0.45, dist: 0.46, h: 34, lean: -0.15, thick: 4.8, delay: 0.0 },
      { ang: -Math.PI * 0.18, dist: 0.62, h: 28, lean: -0.32, thick: 4.2, delay: 0.08 },
      { ang: Math.PI * 0.92, dist: 0.34, h: 36, lean: 0.22, thick: 5.0, delay: 0.03 },
      { ang: Math.PI * 0.08, dist: 0.36, h: 33, lean: -0.24, thick: 4.6, delay: 0.06 },
      { ang: Math.PI * 0.72, dist: 0.58, h: 31, lean: 0.28, thick: 4.5, delay: 0.05 },
      { ang: Math.PI * 0.48, dist: 0.52, h: 35, lean: -0.12, thick: 4.9, delay: 0.02 },
      { ang: Math.PI * 0.36, dist: 0.24, h: 33, lean: -0.18, thick: 4.7, delay: 0.07 },
      { ang: Math.PI * 0.22, dist: 0.6, h: 29, lean: -0.28, thick: 4.3, delay: 0.09 },
    ]
      .map((s, idx) => ({
        ...s,
        idx,
        sx: x + Math.cos(s.ang) * radius * s.dist,
        sy: y + Math.sin(s.ang) * ry * s.dist,
      }))
      .sort((a, b) => a.sy - b.sy);

    for (const s of shoots) {
      const localP = Math.max(0, Math.min(1, (snarePhase - s.delay) / Math.max(0.1, 1 - s.delay)));
      const grow = 1 - Math.pow(1 - localP, 2.1);
      if (grow <= 0.05) continue;

      const sway = Math.sin(waveTime * 0.75 + s.idx * 1.4) * 3.2 * grow;
      const tipX = s.sx + (s.lean * s.h * 0.65 + sway) * grow;
      const tipY = s.sy - s.h * grow;
      const midX = s.sx + (s.lean * s.h * 0.2 + sway * 0.4) * grow;
      const midY = s.sy - s.h * 0.52 * grow;
      const baseW = s.thick * (0.65 + 0.35 * grow);

      // Soil mound at base
      ctx.save();
      ctx.fillStyle = '#2a2118';
      ctx.strokeStyle = '#14111a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy + 1, baseW * 1.6, baseW * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tapered curved briar stalk with ink outline
      const stalkGrad = ctx.createLinearGradient(s.sx, s.sy, tipX, tipY);
      stalkGrad.addColorStop(0, '#2a2016');
      stalkGrad.addColorStop(0.5, '#3f4224');
      stalkGrad.addColorStop(1, '#5b6d35');
      ctx.fillStyle = stalkGrad;
      ctx.strokeStyle = '#14111a';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.sx - baseW * 0.5, s.sy);
      ctx.quadraticCurveTo(midX - baseW * 0.32, midY, tipX, tipY);
      ctx.quadraticCurveTo(midX + baseW * 0.32, midY, s.sx + baseW * 0.5, s.sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 4 sharp side thorns on the briar stalk
      if (grow > 0.45) {
        for (const [tf, side, tScale] of [
          [0.28, 1, 1.05],
          [0.46, -1, 0.98],
          [0.64, 1, 0.88],
          [0.8, -1, 0.75],
        ] as const) {
          const bx = s.sx + (midX - s.sx) * tf * 1.4;
          const by = s.sy + (tipY - s.sy) * tf;
          ctx.fillStyle = '#3b3421';
          ctx.strokeStyle = '#14111a';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(bx, by - 1.4);
          ctx.lineTo(bx + side * 6.4 * tScale * grow, by - 3.4 * tScale * grow);
          ctx.lineTo(bx, by + 1.6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Rooted enemy status overlay: intertwined writhing thorny vines coiled around the enemy's base.
 */
export function drawWrithingVineRoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number,
): void {
  const waveTime = time * 5.6;
  ctx.save();
  ctx.translate(x, y + r * 0.34);
  drawWrithingThornyVineBand(ctx, r * 1.15, r * 0.16, r * 0.14, Math.max(1.8, r * 0.11), waveTime, 1, 0.5);
  ctx.translate(0, -r * 0.22);
  ctx.rotate(-0.18);
  drawWrithingThornyVineBand(ctx, r * 0.95, r * 0.13, -r * 0.1, Math.max(1.5, r * 0.09), -waveTime * 0.9, 1, 2.2);
  ctx.restore();
}
