import type { SpriteFilterMode } from './SpriteFilterCache';

export type BoneRole =
  | 'torso'
  | 'head'
  | 'leg_back'
  | 'leg_front'
  | 'arm_back'
  | 'arm_front'
  | 'wing_back'
  | 'wing_front'
  | 'tail'
  | 'tentacle'
  | 'tentacle_right'
  | 'cloak'
  | 'orb';

export interface BoneDef {
  id: string;
  role: BoneRole;
  /** Normalized bounding region [u0, v0, u1, v1] inside the cropped sprite */
  rect: readonly [number, number, number, number];
  /** Optional normalized polygon mask [[u, v], ...] inside the cropped sprite for diagonal limbs/weapons/wings */
  poly?: readonly (readonly [number, number])[];
  /** Normalized joint pivot [pu, pv] inside the cropped sprite */
  pivot: readonly [number, number];
  /** Draw order (lower drawn first / behind) */
  z: number;
  /** Feather radius in normalized fraction for soft seamless joint blending */
  feather?: number;
  /** Optional parent bone id (transform inherits parent rotation & offset) */
  parent?: string;
}

export interface CompiledBone {
  def: BoneDef;
  canvas: HTMLCanvasElement;
  hitCanvas: HTMLCanvasElement;
  freezeCanvas: HTMLCanvasElement;
  /** Offset of bone canvas top-left relative to its pivot, in sprite pixel coords */
  px: number;
  py: number;
  /** Pivot position in normalized sprite coordinates */
  pu: number;
  pv: number;
}

export interface BonePose {
  rotDeg?: number;
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
}

function tracePoly(
  ctx: CanvasRenderingContext2D,
  poly: readonly (readonly [number, number])[],
  w: number,
  h: number,
  ox: number,
  oy: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const x = poly[i][0] * w - ox;
    const y = poly[i][1] * h - oy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function getPolyBounds(
  poly: readonly (readonly [number, number])[],
): [number, number, number, number] {
  let u0 = 1;
  let v0 = 1;
  let u1 = 0;
  let v1 = 0;
  for (const [u, v] of poly) {
    if (u < u0) u0 = u;
    if (v < v0) v0 = v;
    if (u > u1) u1 = u;
    if (v > v1) v1 = v;
  }
  return [u0, v0, u1, v1];
}

function insetPoly(
  poly: readonly (readonly [number, number])[],
  insetPx: number,
  w: number,
  h: number,
  pivot?: readonly [number, number],
): [number, number][] {
  let cx = 0;
  let cy = 0;
  for (const [u, v] of poly) {
    cx += u * w;
    cy += v * h;
  }
  cx /= poly.length;
  cy /= poly.length;
  const seamRadius = 0.24 * Math.min(w, h);
  return poly.map(([u, v]) => {
    const px = u * w;
    const py = v * h;
    const vx = px - cx;
    const vy = py - cy;
    const len = Math.hypot(vx, vy);
    if (len < 1e-3) return [u, v];
    let localInset = insetPx;
    if (pivot) {
      const distToPivot = Math.hypot(px - pivot[0] * w, py - pivot[1] * h);
      const t = Math.max(0, 1 - distToPivot / seamRadius);
      localInset = insetPx * t;
    }
    const shrink = Math.min(len * 0.45, localInset);
    const nx = u <= 0.02 || u >= 0.98 ? u : (px - (vx / len) * shrink) / w;
    const ny = v <= 0.02 || v >= 0.98 ? v : (py - (vy / len) * shrink) / h;
    return [nx, ny];
  });
}

/**
 * Compiles a single approved painterly PNG sprite into a cached set of
 * soft-feathered anatomical bone canvases so walking, flying, slithering,
 * and attack motions articulate real joints (hips, shoulders, neck, wings,
 * tail, tentacles) while keeping 100% of the approved artwork intact.
 */
export function compileArticulatedBones(
  img: HTMLImageElement,
  defs: readonly BoneDef[],
): CompiledBone[] {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return [];

  // Pre-build a soft feathered mask for each bone canvas
  const sortedByZ = [...defs].sort((a, b) => a.z - b.z);
  const compiled: CompiledBone[] = [];

  for (const def of sortedByZ) {
    const [u0, v0, u1, v1] = def.poly ? getPolyBounds(def.poly) : def.rect;
    const x0 = Math.max(0, Math.floor(u0 * w));
    const y0 = Math.max(0, Math.floor(v0 * h));
    const x1 = Math.min(w, Math.ceil(u1 * w));
    const y1 = Math.min(h, Math.ceil(v1 * h));
    const cw = Math.max(1, x1 - x0);
    const ch = Math.max(1, y1 - y0);

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // 1. Copy sprite sub-region
    ctx.drawImage(img, x0, y0, cw, ch, 0, 0, cw, ch);

    // 2. Apply soft edge/polygon feathering (always `destination-out` on mask, NEVER `destination-in`)
    const featherPx = Math.max(4, Math.round((def.feather ?? 0.055) * Math.min(w, h)));
    if (def.role !== 'torso' || defs.length === 1) {
      const mask = document.createElement('canvas');
      mask.width = cw;
      mask.height = ch;
      const mctx = mask.getContext('2d');
      if (mctx) {
        if (def.poly) {
          // Soft multi-pass concentric polygon alpha mask (pivot seam feathered, distal tips crisp)
          const polyPasses = [
            { inset: 0, alpha: 0.25 },
            { inset: featherPx * 0.25, alpha: 0.40 },
            { inset: featherPx * 0.50, alpha: 0.62 },
            { inset: featherPx * 0.75, alpha: 1.0 },
          ];
          for (const p of polyPasses) {
            const pts = p.inset > 0 ? insetPoly(def.poly, p.inset, w, h, def.pivot) : def.poly;
            mctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
            tracePoly(mctx, pts, w, h, x0, y0);
            mctx.fill();
          }
        } else {
          mctx.fillStyle = '#ffffff';
          mctx.fillRect(0, 0, cw, ch);

          const fadeEdge = (
            gx0: number, gy0: number, gx1: number, gy1: number,
            rx: number, ry: number, rw: number, rh: number,
          ) => {
            mctx.globalCompositeOperation = 'destination-out';
            const grad = mctx.createLinearGradient(gx0, gy0, gx1, gy1);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            mctx.fillStyle = grad;
            mctx.fillRect(rx, ry, rw, rh);
          };

          if (x0 > 2) fadeEdge(0, 0, featherPx, 0, 0, 0, featherPx, ch);
          if (x1 < w - 2) fadeEdge(cw, 0, cw - featherPx, 0, cw - featherPx, 0, featherPx, ch);
          if (y0 > 2) fadeEdge(0, 0, 0, featherPx, 0, 0, cw, featherPx);
          if (y1 < h - 2) fadeEdge(0, ch, 0, ch - featherPx, 0, ch - featherPx, cw, featherPx);
        }
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(mask, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
      // Subtract higher-z polygon bones (weapons/shields) from lower-z non-torso bones (legs/tails)
      ctx.globalCompositeOperation = 'destination-out';
      for (const other of defs) {
        if (other === def || other.role === 'torso' || !other.poly || other.z <= def.z) continue;
        const otherFeatherPx = Math.max(4, Math.round((other.feather ?? 0.055) * Math.min(w, h)));
        const polySubPasses = [
          { insetFactor: 0.55, alpha: 1.0 },
          { insetFactor: 0.25, alpha: 0.55 },
          { insetFactor: 0.0, alpha: 0.25 },
        ];
        for (const p of polySubPasses) {
          const pts = p.insetFactor > 0
            ? insetPoly(other.poly, otherFeatherPx * p.insetFactor, w, h, other.pivot)
            : other.poly;
          ctx.fillStyle = `rgba(0,0,0,${p.alpha})`;
          tracePoly(ctx, pts, w, h, x0, y0);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // Subtract each non-torso limb region using pure Canvas2D multi-pass concentric
      // `destination-out` inset shapes (Safari/WebKit-safe, no ctx.filter blur!)
      ctx.globalCompositeOperation = 'destination-out';
      for (const other of defs) {
        if (other === def) continue;
        const otherFeatherPx = Math.max(4, Math.round((other.feather ?? 0.055) * Math.min(w, h)));
        if (other.poly) {
          const polySubPasses = [
            { insetFactor: 0.55, alpha: 1.0 },
            { insetFactor: 0.25, alpha: 0.55 },
            { insetFactor: 0.0, alpha: 0.25 },
          ];
          for (const p of polySubPasses) {
            const pts = p.insetFactor > 0
              ? insetPoly(other.poly, otherFeatherPx * p.insetFactor, w, h, other.pivot)
              : other.poly;
            ctx.fillStyle = `rgba(0,0,0,${p.alpha})`;
            tracePoly(ctx, pts, w, h, x0, y0);
            ctx.fill();
          }
        } else {
          const passes = [
            { insetFactor: 0.95, alpha: 1.0 },
            { insetFactor: 0.65, alpha: 0.55 },
            { insetFactor: 0.35, alpha: 0.25 },
          ];
          const [ou0, ov0, ou1, ov1] = other.rect;
          for (const p of passes) {
            const inset = (other.feather ?? 0.055) * 0.72 * p.insetFactor;
            const ex0 = Math.max(x0, Math.floor((ou0 + (ou0 > 0.02 ? inset : 0)) * w));
            const ey0 = Math.max(y0, Math.floor((ov0 + (ov0 > 0.02 ? inset : 0)) * h));
            const ex1 = Math.min(x1, Math.ceil((ou1 - (ou1 < 0.98 ? inset : 0)) * w));
            const ey1 = Math.min(y1, Math.ceil((ov1 - (ov1 < 0.98 ? inset : 0)) * h));
            const ew = ex1 - ex0;
            const eh = ey1 - ey0;
            if (ew <= 2 || eh <= 2) continue;

            ctx.fillStyle = `rgba(0,0,0,${p.alpha})`;
            ctx.beginPath();
            ctx.roundRect(ex0 - x0, ey0 - y0, ew, eh, Math.min(ew, eh) * 0.25);
            ctx.fill();
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    const pu = def.pivot[0];
    const pv = def.pivot[1];

    // Pre-build hit-flash (pure white) and freeze (icy blue) tinted bone caches
    const hitCanvas = makeTintedCanvas(canvas, 'hit');
    const freezeCanvas = makeTintedCanvas(canvas, 'freeze');

    compiled.push({
      def,
      canvas,
      hitCanvas,
      freezeCanvas,
      px: x0 - pu * w,
      py: y0 - pv * h,
      pu,
      pv,
    });
  }

  return compiled;
}

function makeTintedCanvas(src: HTMLCanvasElement, mode: 'hit' | 'freeze'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  if (mode === 'hit') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  } else {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.56)';
  }
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

function applyBoneParentChain(
  ctx: CanvasRenderingContext2D,
  bone: CompiledBone,
  boneMap: Map<string, CompiledBone>,
  poses: Record<string, BonePose>,
  drawW: number,
  drawH: number,
): void {
  const chain: CompiledBone[] = [];
  let cur: CompiledBone | undefined = bone.def.parent ? boneMap.get(bone.def.parent) : undefined;
  let guard = 0;
  while (cur && guard++ < 8) {
    chain.push(cur);
    cur = cur.def.parent ? boneMap.get(cur.def.parent) : undefined;
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    const pBone = chain[i];
    const pPose = poses[pBone.def.id];
    if (!pPose) continue;
    const ppX = pBone.pu * drawW - drawW / 2;
    const ppY = pBone.pv * drawH - drawH;
    ctx.translate(ppX + (pPose.dx ?? 0), ppY + (pPose.dy ?? 0));
    if (pPose.rotDeg) ctx.rotate((pPose.rotDeg * Math.PI) / 180);
    if (pPose.sx !== undefined || pPose.sy !== undefined) {
      ctx.scale(pPose.sx ?? 1, pPose.sy ?? 1);
    }
    ctx.translate(-ppX, -ppY);
  }
}

/**
 * Draws a compiled articulated bone hierarchy anchored at feet (0, 0),
 * with smooth parent-child transform propagation and hit/freeze tinting.
 */
export function drawArticulatedBones(
  ctx: CanvasRenderingContext2D,
  bones: readonly CompiledBone[],
  imgW: number,
  imgH: number,
  drawH: number,
  filterMode: SpriteFilterMode,
  poses: Record<string, BonePose>,
  rootOffset: { dx: number; dy: number; rotDeg: number; sx: number; sy: number },
): void {
  const scale = drawH / imgH;
  const drawW = imgW * scale;

  ctx.save();
  ctx.translate(rootOffset.dx, rootOffset.dy);
  if (rootOffset.rotDeg !== 0) {
    ctx.rotate((rootOffset.rotDeg * Math.PI) / 180);
  }
  ctx.scale(rootOffset.sx, rootOffset.sy);

  // Map each bone to its local pivot relative to feet center (0, 0)
  const boneMap = new Map<string, CompiledBone>();
  for (const b of bones) boneMap.set(b.def.id, b);

  for (const bone of bones) {
    const pose = poses[bone.def.id] ?? {};
    const imgToDraw =
      filterMode === 'hit'
        ? bone.hitCanvas
        : filterMode === 'freeze'
          ? bone.freezeCanvas
          : bone.canvas;

    const pivotX = bone.pu * drawW - drawW / 2;
    const pivotY = bone.pv * drawH - drawH;

    ctx.save();
    // Apply ancestor bone transforms cleanly (head/arms/wings/cloak follow torso!)
    applyBoneParentChain(ctx, bone, boneMap, poses, drawW, drawH);

    ctx.translate(pivotX + (pose.dx ?? 0), pivotY + (pose.dy ?? 0));
    if (pose.rotDeg) ctx.rotate((pose.rotDeg * Math.PI) / 180);
    if (pose.sx !== undefined || pose.sy !== undefined) {
      ctx.scale(pose.sx ?? 1, pose.sy ?? 1);
    }

    ctx.drawImage(
      imgToDraw,
      bone.px * scale,
      bone.py * scale,
      bone.canvas.width * scale,
      bone.canvas.height * scale,
    );
    ctx.restore();
  }

  ctx.restore();
}
