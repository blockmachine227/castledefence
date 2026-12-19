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

function sampleCurvedPath(
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  bend: number,
  amp: number,
  phase: number,
  waveTime: number,
  maxT: number,
  steps = 26,
): VinePoint[] {
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const pts: VinePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * maxT;
    const arch = Math.sin(t * Math.PI) * bend;
    const wave =
      Math.sin(t * Math.PI * 3.2 + phase + waveTime) * amp * Math.sin(t * Math.PI * 0.92 + 0.08);
    const offset = arch + wave;
    pts.push({
      x: sx + dx * t + px * offset,
      y: sy + dy * t + py * offset,
      tx: ux,
      ty: uy,
    });
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    pts[i].tx = tx / tLen;
    pts[i].ty = ty / tLen;
  }
  return pts;
}

function drawSproutingLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  unfurl: number,
): void {
  if (unfurl <= 0.05) return;
  const s = size * Math.min(1, unfurl);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#4ade80';
  ctx.strokeStyle = '#064e24';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.55, -s * 0.48, s, 0);
  ctx.quadraticCurveTo(s * 0.55, s * 0.48, 0, 0);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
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
  originX?: number,
  originY?: number,
): void {
  const hasOrigin =
    originX !== undefined &&
    originY !== undefined &&
    Math.hypot(x - originX, y - originY) > 12;

  const travelPhase = hasOrigin ? Math.min(1, progress / 0.26) : 1;
  const travelEase = 1 - Math.pow(1 - travelPhase, 2.2);
  const snarePhase = hasOrigin
    ? Math.max(0, Math.min(1, (progress - 0.16) / 0.2))
    : Math.min(1, progress / 0.22);
  const snareEase = 1 - Math.pow(1 - snarePhase, 2);
  const fadeOut = progress > 0.85 ? Math.max(0, (1 - progress) / 0.15) : 1;
  const waveTime = time * 4.8;

  ctx.save();
  ctx.globalAlpha = fadeOut;

  // 1. Growing root conduits snaking from Ranger tower -> target zone
  if (hasOrigin && originX !== undefined && originY !== undefined) {
    const dx = x - originX;
    const dy = y - originY;
    const distLen = Math.hypot(dx, dy) || 1;
    const px = -dy / distLen;
    const py = dx / distLen;

    const tendrils = [
      { bend: 16, amp: 8, thick: 2.6, phase: 0.2, endOffX: 0, endOffY: 0 },
      { bend: -22, amp: 10, thick: 2.1, phase: 2.1, endOffX: px * radius * 0.48, endOffY: py * radius * 0.34 },
      { bend: 24, amp: 9, thick: 2.0, phase: 4.0, endOffX: -px * radius * 0.48, endOffY: -py * radius * 0.34 },
    ];

    for (let tIdx = 0; tIdx < tendrils.length; tIdx++) {
      const td = tendrils[tIdx];
      const ex = x + td.endOffX;
      const ey = y + td.endOffY;
      const pts = sampleCurvedPath(
        originX,
        originY,
        ex,
        ey,
        td.bend,
        td.amp,
        td.phase,
        waveTime * 0.65,
        travelEase,
        24,
      );

      // Subtle dark root-furrow shadow on ground
      if (pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(10, 32, 16, 0.48)';
        ctx.lineWidth = td.thick * 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y + 2);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y + 2);
        }
        ctx.stroke();
        ctx.restore();
      }

      const grad = ctx.createLinearGradient(originX, originY, ex, ey);
      grad.addColorStop(0, '#064e24');
      grad.addColorStop(0.45, '#15803d');
      grad.addColorStop(0.85, '#4ade80');
      grad.addColorStop(1, '#bef264');

      ctx.fillStyle = grad;
      ctx.strokeStyle = '#073b1c';
      ctx.lineWidth = 1.0;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      drawThornyStrand(
        ctx,
        pts,
        td.thick,
        travelEase,
        tIdx === 0 ? THORN_SPEC_A : THORN_SPEC_B,
        waveTime + tIdx,
      );

      // Unfurling leaves along the growing root
      if (pts.length > 4) {
        for (let k = 1; k <= 3; k++) {
          const frac = k * 0.25;
          if (travelEase < frac) continue;
          const pIdx = Math.min(pts.length - 1, Math.round((frac / Math.max(0.05, travelEase)) * (pts.length - 1)));
          const pt = pts[pIdx];
          const side = (k + tIdx) % 2 === 0 ? 1 : -1;
          const leafAngle = Math.atan2(pt.ty, pt.tx) + side * 0.85 + Math.sin(waveTime + k) * 0.12;
          drawSproutingLeaf(ctx, pt.x, pt.y, leafAngle, 7.5, (travelEase - frac) * 5);
        }
      }

      // Sap pulse traveling from tower to snare zone
      if (pts.length >= 2) {
        const pulseT = ((time * 1.35 + tIdx * 0.33) % 1) * travelEase;
        const pIdx = Math.min(pts.length - 1, Math.round((pulseT / Math.max(0.01, travelEase)) * (pts.length - 1)));
        const p = pts[pIdx];
        ctx.fillStyle = 'rgba(190, 242, 100, 0.85)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Target area snare cage (emerges as the vines arrive)
  if (snareEase > 0.02) {
    const ry = radius * 0.68;

    // Soft emerald ground aura under the writhing vines
    const forestGrad = ctx.createRadialGradient(x, y, 4, x, y, radius);
    forestGrad.addColorStop(0, 'rgba(34, 197, 94, 0.3)');
    forestGrad.addColorStop(0.65, 'rgba(21, 128, 61, 0.18)');
    forestGrad.addColorStop(1, 'rgba(20, 83, 45, 0)');
    ctx.fillStyle = forestGrad;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * snareEase, ry * snareEase, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer & inner elliptical briar snare rings with perimeter thorns
    const rings = [
      { rScale: 0.96, dir: 1, thick: 2.3, color: '#16a34a' },
      { rScale: 0.64, dir: -1, thick: 1.9, color: '#4ade80' },
    ];
    for (const ring of rings) {
      const rxR = radius * ring.rScale * snareEase;
      const ryR = ry * ring.rScale * snareEase;
      ctx.save();
      ctx.strokeStyle = '#073b1c';
      ctx.lineWidth = ring.thick + 1.8;
      ctx.beginPath();
      ctx.ellipse(x, y, rxR, ryR, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.thick;
      ctx.stroke();

      // Perimeter briar spikes & sprouting leaves around the snare ellipse
      const spikeCount = 12;
      for (let s = 0; s < spikeCount; s++) {
        const a = (s / spikeCount) * Math.PI * 2 + waveTime * 0.08 * ring.dir;
        const sx = x + Math.cos(a) * rxR;
        const sy = y + Math.sin(a) * ryR;
        const outAngle = a + Math.sin(waveTime + s) * 0.14;
        const spikeLen = 7 * snareEase;
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#073b1c';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - Math.sin(a) * 2.5, sy + Math.cos(a) * 2.5);
        ctx.lineTo(sx + Math.cos(outAngle) * spikeLen, sy + Math.sin(outAngle) * spikeLen);
        ctx.lineTo(sx + Math.sin(a) * 2.5, sy - Math.cos(a) * 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (s % 3 === 0) {
          drawSproutingLeaf(ctx, sx, sy, outAngle + 0.5, 6.5, snareEase);
        }
      }
      ctx.restore();
    }

    // Crisscrossing writhing thorny vine bands binding the snare interior
    const maxT = 0.2 + 0.8 * snareEase;
    const layers = [
      { oy: -radius * 0.24, rot: -0.18, span: radius * 0.86, amp: radius * 0.11, arch: -radius * 0.1, thick: 2.3, phase: 0.4 },
      { oy: radius * 0.02, rot: 0.08, span: radius * 0.98, amp: radius * 0.13, arch: radius * 0.04, thick: 2.7, phase: 1.7 },
      { oy: radius * 0.24, rot: 0.2, span: radius * 0.84, amp: radius * 0.1, arch: radius * 0.11, thick: 2.2, phase: 3.1 },
    ];

    for (const l of layers) {
      ctx.save();
      ctx.translate(x, y + l.oy);
      ctx.rotate(l.rot);
      drawWrithingThornyVineBand(ctx, l.span, l.amp, l.arch, l.thick, waveTime, maxT, l.phase);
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
