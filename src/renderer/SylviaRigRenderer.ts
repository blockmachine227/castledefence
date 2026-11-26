import type { HeroPoseKind } from './HeroPoseArt';

type SylviaBoneKey =
  | 'cape'
  | 'quiver'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_bow'
  | 'pauldron_draw'
  | 'head'
  | 'bow_arm'
  | 'draw_arm';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 52.29; // 70% of 74.7
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((965 - 42) * RIG_PART_SCALE);

const BONE_SPECS: Record<SylviaBoneKey, BoneSpec> = {
  cape:          { src: 'assets/sylvia_rig/cape.png',          px: 116.55, py: 13.65, ox: 540, oy: 350 },
  quiver:        { src: 'assets/sylvia_rig/quiver.png',        px: 16.1,   py: 54.95, ox: 685, oy: 225 },
  leg_front:     { src: 'assets/sylvia_rig/leg_front.png',     px: 50.05,  py: 17.85, ox: 415, oy: 655 },
  leg_back:      { src: 'assets/sylvia_rig/leg_back.png',      px: 38.15,  py: 22.05, ox: 605, oy: 655 },
  torso:         { src: 'assets/sylvia_rig/torso.png',         px: 58.45,  py: 96.6,  ox: 505, oy: 475 },
  pauldron_bow:  { src: 'assets/sylvia_rig/pauldron_bow.png',  px: 17.15,  py: 29.75, ox: 390, oy: 275 },
  pauldron_draw: { src: 'assets/sylvia_rig/pauldron_draw.png', px: 37.1,   py: 35.0,  ox: 655, oy: 265 },
  head:          { src: 'assets/sylvia_rig/head.png',          px: 30.45,  py: 61.25, ox: 505, oy: 215 },
  bow_arm:       { src: 'assets/sylvia_rig/bow_arm.png',       px: 113.75, py: 116.2, ox: 385, oy: 365 },
  draw_arm:      { src: 'assets/sylvia_rig/draw_arm.png',      px: 30.8,   py: 15.05, ox: 690, oy: 355 },
};

/**
 * Spine2D-style 10-bone articulated skeletal rig renderer built directly from
 * Sylvia's original high-resolution Cobalt-Blue & Crimson Archer artwork.
 * Preserves 100% of the original painted artwork while animating walking & all 6 action poses!
 */
export class SylviaRigRenderer {
  private readonly images = new Map<SylviaBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as SylviaBoneKey[]) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.images.set(key, img);
          this.loadedCount++;
        }
      };
      img.src = BONE_SPECS[key].src;
    }
  }

  isReady(): boolean {
    return this.loadedCount === Object.keys(BONE_SPECS).length;
  }

  private drawBone(
    ctx: CanvasRenderingContext2D,
    key: SylviaBoneKey,
    ox: number,
    oy: number,
    dx = 0,
    dy = 0,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];
    const wx = (ox - 505) * RIG_PART_SCALE + dx;
    const wy = (oy - 965) * RIG_PART_SCALE + dy;

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) {
      ctx.rotate((rotDeg * Math.PI) / 180);
    }
    if (sx !== 1 || sy !== 1) {
      ctx.scale(sx, sy);
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  /**
   * Renders Sylvia's 10-bone articulated rig aligned with her gaze/firing direction.
   * Returns topOffset (in world pixels) for crisp HP bar positioning.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
  ): number {
    ctx.save();
    ctx.translate(0, 12);
    // Native artwork faces viewer's LEFT (gaze, boots & bow point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Sylvia naturally aims & faces RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.6) * 2.0;
    const capeSway = Math.sin(time * (isMoving ? 9.5 : 3.4)) * (isMoving ? 6.5 : 2.2);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 18;
      const bodyBob = isMoving ? -Math.abs(stride) * 7.5 : breath;

      this.drawBone(ctx, 'cape', 540, 350, 0, bodyBob, capeSway);
      this.drawBone(ctx, 'quiver', 685, 225, 0, bodyBob, stride * 3);
      this.drawBone(ctx, 'leg_front', 415, 655, -stride * 7, 0, legRot);
      this.drawBone(ctx, 'leg_back', 605, 655, stride * 7, 0, -legRot);
      this.drawBone(ctx, 'bow_arm', 385, 365, 0, bodyBob, -stride * 5 + breath * 0.5);
      this.drawBone(ctx, 'torso', 505, 475, 0, bodyBob, stride * 2);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, 0, bodyBob, -stride * 3);
      this.drawBone(ctx, 'head', 505, 215, 0, bodyBob, stride * 1.5);
      this.drawBone(ctx, 'draw_arm', 690, 355, 0, bodyBob, stride * 10);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, 0, bodyBob, stride * 3);
    } else if (pose === 'attack') {
      // Smooth marksman draw-and-release in exact gaze direction!
      const pull = Math.sin(Math.min(1, effectProgress * 1.4) * Math.PI);
      const recoil = effectProgress > 0.55 ? (effectProgress - 0.55) * 14 : 0;

      this.drawBone(ctx, 'cape', 540, 350, 8, 2, -6 + capeSway * 0.5);
      this.drawBone(ctx, 'quiver', 685, 225, -4, 2, -4);
      this.drawBone(ctx, 'leg_front', 415, 655, -10, 0, 12);
      this.drawBone(ctx, 'leg_back', 605, 655, 10, 0, -10);
      this.drawBone(ctx, 'bow_arm', 385, 365, -16 + recoil, -24, 20 - recoil * 0.35);
      this.drawBone(ctx, 'torso', 505, 475, -4 + recoil * 0.4, 4, -4);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, -8, 0, 12);
      this.drawBone(ctx, 'head', 505, 215, -6, 2, -2);
      this.drawBone(ctx, 'draw_arm', 670, 355, -24 + pull * 10, -18, 72 - pull * 12);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, -4, -4, -10);
    } else if (pose === 'passive') {
      // Wind Focus: draw hand reaches smoothly back-up onto quiver arrows for rapid reload!
      const reach = Math.sin(effectProgress * Math.PI);
      this.drawBone(ctx, 'cape', 540, 350, 4, 2, -4 + capeSway * 0.5);
      this.drawBone(ctx, 'quiver', 685, 225, 0, 2, 4);
      this.drawBone(ctx, 'leg_front', 415, 655, -6, 0, 8);
      this.drawBone(ctx, 'leg_back', 605, 655, 6, 0, -8);
      this.drawBone(ctx, 'bow_arm', 385, 365, -12, -14 + breath * 0.5, 14);
      this.drawBone(ctx, 'torso', 505, 475, -2, 2, -2);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, -4, 0, 6);
      this.drawBone(ctx, 'head', 505, 215, -4, 2, -3);
      this.drawBone(ctx, 'draw_arm', 680, 315, -4, -26 - reach * 6, -144 - reach * 12);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, 2, -6, -18);
    } else if (pose === 'skill1') {
      // Arrow Rain: Archer's half-kneel aiming war-bow steeply skyward with 3-shot pluck pulse!
      const pluck = Math.abs(Math.sin(effectProgress * Math.PI * 3)) * 8;
      this.drawBone(ctx, 'cape', 540, 350, 12, 20, -8 + capeSway * 0.4);
      this.drawBone(ctx, 'quiver', 685, 225, 10, 22, 14);
      this.drawBone(ctx, 'leg_front', 415, 655, -14, 14, 22, 1, 0.88);
      this.drawBone(ctx, 'leg_back', 605, 655, 14, 14, -20, 1, 0.88);
      this.drawBone(ctx, 'bow_arm', 385, 365, -4, -18 - pluck * 0.3, 56);
      this.drawBone(ctx, 'torso', 505, 475, 4, 22, 10);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, 2, 18, 28);
      this.drawBone(ctx, 'head', 505, 215, 8, 18, 16);
      this.drawBone(ctx, 'draw_arm', 665, 355, -26 + pluck, 2, 86 - pluck);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, 8, 22, 6);
    } else if (pose === 'skill2') {
      // Piercing Shot: Low braced sniper charge (t < 0.45) -> heavy horizontal release recoil!
      const kick = effectProgress > 0.45 ? Math.sin(((effectProgress - 0.45) / 0.55) * Math.PI) * 16 : 0;
      this.drawBone(ctx, 'cape', 540, 350, 16 + kick * 0.5, 12, -12 - kick * 0.4);
      this.drawBone(ctx, 'quiver', 685, 225, -8 + kick * 0.4, 12, -10);
      this.drawBone(ctx, 'leg_front', 415, 655, -18, 8, 22, 1, 0.92);
      this.drawBone(ctx, 'leg_back', 605, 655, 18, 8, -20, 1, 0.92);
      this.drawBone(ctx, 'bow_arm', 385, 365, -28 + kick, -12, 22 - kick * 0.3, 1.06, 1.06);
      this.drawBone(ctx, 'torso', 505, 475, -10 + kick * 0.45, 12, -10 + kick * 0.4);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, -16 + kick * 0.5, 8, 16);
      this.drawBone(ctx, 'head', 505, 215, -14 + kick * 0.4, 12, -8);
      this.drawBone(ctx, 'draw_arm', 660, 360, -34 + kick * 1.4, -8, 86 - kick * 1.6);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, -8 + kick * 0.5, 8, -16);
    } else if (pose === 'skill3') {
      // Tempest Volley: Wide dynamic sweeping volley with cloak flared wide & bow raised forward!
      const sweep = Math.sin(effectProgress * Math.PI);
      this.drawBone(ctx, 'cape', 540, 350, 16, -2, -14 - sweep * 6, 1.14, 1);
      this.drawBone(ctx, 'quiver', 685, 225, 0, -2, -6);
      this.drawBone(ctx, 'leg_front', 415, 655, -14, -4, 16);
      this.drawBone(ctx, 'leg_back', 605, 655, 14, -4, -14);
      this.drawBone(ctx, 'bow_arm', 385, 365, -22, -28, 32 - sweep * 8, 1.06, 1.06);
      this.drawBone(ctx, 'torso', 505, 475, -6, -4, -5);
      this.drawBone(ctx, 'pauldron_bow', 390, 275, -10, -8, 18);
      this.drawBone(ctx, 'head', 505, 215, -8, -4, 4);
      this.drawBone(ctx, 'draw_arm', 695, 355, 16 + sweep * 8, -12, -42 - sweep * 14);
      this.drawBone(ctx, 'pauldron_draw', 655, 265, 6, -8, -18);
    }

    ctx.restore();
    return pose === 'skill1' ? 62 : 68;
  }
}
