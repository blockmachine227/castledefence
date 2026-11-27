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
  grad.addColorStop(0, '#0a5e2e');
  grad.addColorStop(0.35, '#19802b');
  grad.addColorStop(0.7, '#4aa321');
  grad.addColorStop(1, '#78c61c');

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#073b1c';
  ctx.lineWidth = Math.max(0.8, baseThick * 0.35);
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
 * 3 layered writhing intertwined thorny vine bands sprouting and coiling across the snare zone.
 */
export function drawWrithingVineSnare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  time: number,
): void {
  const grow = progress < 0.22 ? progress / 0.22 : 1;
  const maxT = 0.25 + 0.75 * Math.pow(grow, 0.7);
  const fadeOut = progress > 0.8 ? Math.max(0, (1 - progress) / 0.2) : 1;
  const waveTime = time * 5.2;

  ctx.save();
  ctx.globalAlpha = fadeOut;

  // Soft emerald ground aura under the writhing vines
  const forestGrad = ctx.createRadialGradient(x, y, 4, x, y, radius);
  forestGrad.addColorStop(0, 'rgba(34, 197, 94, 0.28)');
  forestGrad.addColorStop(0.65, 'rgba(21, 128, 61, 0.16)');
  forestGrad.addColorStop(1, 'rgba(20, 83, 45, 0)');
  ctx.fillStyle = forestGrad;
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  const layers = [
    { oy: -radius * 0.26, rot: -0.14, span: radius * 0.88, amp: radius * 0.11, arch: -radius * 0.1, thick: 2.3, phase: 0.4 },
    { oy: radius * 0.02, rot: 0.06, span: radius * 1.02, amp: radius * 0.13, arch: radius * 0.04, thick: 2.8, phase: 1.7 },
    { oy: radius * 0.26, rot: 0.18, span: radius * 0.86, amp: radius * 0.1, arch: radius * 0.12, thick: 2.2, phase: 3.1 },
  ];

  for (const l of layers) {
    ctx.save();
    ctx.translate(x, y + l.oy);
    ctx.rotate(l.rot);
    drawWrithingThornyVineBand(ctx, l.span, l.amp, l.arch, l.thick, waveTime, maxT, l.phase);
    ctx.restore();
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
