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
    const [u0, v0, u1, v1] = def.rect;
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

    // 2. Apply soft elliptical/edge feathering so joint cuts blend seamlessly
    //    (skip outer edges that touch the sprite border so silhouette stays crisp)
    const featherPx = Math.max(4, Math.round((def.feather ?? 0.055) * Math.min(w, h)));
    if (def.role !== 'torso' || defs.length === 1) {
      ctx.globalCompositeOperation = 'destination-in';
      const mask = document.createElement('canvas');
      mask.width = cw;
      mask.height = ch;
      const mctx = mask.getContext('2d');
      if (mctx) {
        mctx.fillStyle = '#ffffff';
        mctx.fillRect(0, 0, cw, ch);

        const fadeEdge = (
          gx0: number, gy0: number, gx1: number, gy1: number,
          rx: number, ry: number, rw: number, rh: number,
        ) => {
          mctx.globalCompositeOperation = 'destination-in';
          const grad = mctx.createLinearGradient(gx0, gy0, gx1, gy1);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(1, 'rgba(255,255,255,1)');
          mctx.fillStyle = grad;
          mctx.fillRect(rx, ry, rw, rh);
        };

        if (x0 > 2) fadeEdge(0, 0, featherPx, 0, 0, 0, featherPx, ch);
        if (x1 < w - 2) fadeEdge(cw, 0, cw - featherPx, 0, cw - featherPx, 0, featherPx, ch);
        if (y0 > 2) fadeEdge(0, 0, 0, featherPx, 0, 0, cw, featherPx);
        if (y1 < h - 2) fadeEdge(0, ch, 0, ch - featherPx, 0, ch - featherPx, cw, featherPx);
        ctx.drawImage(mask, 0, 0);
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // Subtract each non-torso limb region (inset slightly so the joint seam
      // stays solid with overlap while eliminating ghost/double limbs!)
      ctx.globalCompositeOperation = 'destination-out';
      for (const other of defs) {
        if (other === def) continue;
        const [ou0, ov0, ou1, ov1] = other.rect;
        const inset = (other.feather ?? 0.055) * 0.65;
        const ex0 = Math.max(x0, Math.floor((ou0 + (ou0 > 0.02 ? inset : 0)) * w));
        const ey0 = Math.max(y0, Math.floor((ov0 + (ov0 > 0.02 ? inset : 0)) * h));
        const ex1 = Math.min(x1, Math.ceil((ou1 - (ou1 < 0.98 ? inset : 0)) * w));
        const ey1 = Math.min(y1, Math.ceil((ov1 - (ov1 < 0.98 ? inset : 0)) * h));
        const ew = ex1 - ex0;
        const eh = ey1 - ey0;
        if (ew <= 2 || eh <= 2) continue;

        ctx.save();
        ctx.filter = `blur(${Math.max(2, Math.round(inset * Math.min(w, h) * 0.55))}px)`;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.roundRect(ex0 - x0, ey0 - y0, ew, eh, Math.min(ew, eh) * 0.25);
        ctx.fill();
        ctx.restore();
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
    // Apply parent bone transform if present (so head/weapon follow torso!)
    if (bone.def.parent) {
      const pBone = boneMap.get(bone.def.parent);
      const pPose = poses[bone.def.parent];
      if (pBone && pPose) {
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
