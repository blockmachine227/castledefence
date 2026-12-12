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

const TARGET_HEIGHT_PX = 58;
const SOURCE_CHAR_HEIGHT = 275;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 275;

const BONE_SPECS: Record<SylviaBoneKey, BoneSpec> = {
  cape:          { src: 'assets/sylvia_rig/cape.svg',          px: 116, py: 14,  ox: 162, oy: 74 },
  quiver:        { src: 'assets/sylvia_rig/quiver.svg',        px: 16,  py: 55,  ox: 196, oy: 72 },
  leg_front:     { src: 'assets/sylvia_rig/leg_front.svg',     px: 50,  py: 18,  ox: 132, oy: 168 },
  leg_back:      { src: 'assets/sylvia_rig/leg_back.svg',      px: 38,  py: 22,  ox: 176, oy: 168 },
  torso:         { src: 'assets/sylvia_rig/torso.svg',         px: 70,  py: 102, ox: 154, oy: 164 },
  pauldron_bow:  { src: 'assets/sylvia_rig/pauldron_bow.svg',  px: 17,  py: 30,  ox: 120, oy: 84 },
  pauldron_draw: { src: 'assets/sylvia_rig/pauldron_draw.svg', px: 37,  py: 35,  ox: 186, oy: 84 },
  head:          { src: 'assets/sylvia_rig/head.svg',          px: 44,  py: 76,  ox: 154, oy: 74 },
  bow_arm:       { src: 'assets/sylvia_rig/bow_arm.svg',       px: 114, py: 116, ox: 120, oy: 100 },
  draw_arm:      { src: 'assets/sylvia_rig/draw_arm.svg',      px: 31,  py: 15,  ox: 190, oy: 96 },
};

/**
 * 10-Bone Hierarchical Forward-Kinematics vectorized SVG skeletal rig renderer
 * for Hero Sylvia (Blue Hooded Female Archer with Crimson Cloak & Warbow).
 * Supports idle, walk, basic bow attack, passive reload, and all 3 active skills.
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
    const wx = ox - 154 + dx;
    const wy = oy - GROUND_Y + dy;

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
   * Renders Sylvia's 10-bone articulated SVG rig aligned with her gaze/firing direction.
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
    // Vector artwork faces viewer's LEFT; mirror horizontally once so Sylvia aims RIGHT (+X).
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.6) * 1.8;
    const capeSway = Math.sin(time * (isMoving ? 9.5 : 3.4)) * (isMoving ? 7.5 : 2.5);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 22;
      const bodyBob = isMoving ? -Math.abs(stride) * 6.5 : breath;

      this.drawBone(ctx, 'cape', 162, 74, 0, bodyBob, capeSway);
      this.drawBone(ctx, 'quiver', 196, 72, 0, bodyBob, stride * 3.5);
      this.drawBone(ctx, 'leg_front', 132, 168, -stride * 5, 0, legRot);
      this.drawBone(ctx, 'leg_back', 176, 168, stride * 5, 0, -legRot);
      this.drawBone(ctx, 'bow_arm', 120, 100, 0, bodyBob, -stride * 6 + breath * 0.5);
      this.drawBone(ctx, 'torso', 154, 164, 0, bodyBob, stride * 2.5);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, 0, bodyBob, -stride * 3);
      this.drawBone(ctx, 'head', 154, 74, 0, bodyBob, stride * 1.5);
      this.drawBone(ctx, 'draw_arm', 190, 96, 0, bodyBob, stride * 12);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, 0, bodyBob, stride * 3);
    } else if (pose === 'attack') {
      // Smooth marksman draw-and-release
      const pull = Math.sin(Math.min(1, effectProgress * 1.4) * Math.PI);
      const recoil = effectProgress > 0.55 ? (effectProgress - 0.55) * 14 : 0;

      this.drawBone(ctx, 'cape', 162, 74, 6, 2, -6 + capeSway * 0.5);
      this.drawBone(ctx, 'quiver', 196, 72, -3, 2, -4);
      this.drawBone(ctx, 'leg_front', 132, 168, -8, 0, 12);
      this.drawBone(ctx, 'leg_back', 176, 168, 8, 0, -10);
      this.drawBone(ctx, 'bow_arm', 120, 100, -12 + recoil * 0.6, -16, 18 - recoil * 0.35);
      this.drawBone(ctx, 'torso', 154, 164, -3 + recoil * 0.3, 3, -4);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, -6, 0, 12);
      this.drawBone(ctx, 'head', 154, 74, -4, 2, -2);
      this.drawBone(ctx, 'draw_arm', 184, 96, -18 + pull * 8, -12, 68 - pull * 14);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, -3, -3, -10);
    } else if (pose === 'passive') {
      // Wind Focus: draw hand reaches back-up onto quiver arrows for rapid reload
      const reach = Math.sin(effectProgress * Math.PI);
      this.drawBone(ctx, 'cape', 162, 74, 4, 2, -4 + capeSway * 0.5);
      this.drawBone(ctx, 'quiver', 196, 72, 0, 2, 4);
      this.drawBone(ctx, 'leg_front', 132, 168, -5, 0, 8);
      this.drawBone(ctx, 'leg_back', 176, 168, 5, 0, -8);
      this.drawBone(ctx, 'bow_arm', 120, 100, -8, -10 + breath * 0.5, 14);
      this.drawBone(ctx, 'torso', 154, 164, -2, 2, -2);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, -3, 0, 6);
      this.drawBone(ctx, 'head', 154, 74, -3, 2, -3);
      this.drawBone(ctx, 'draw_arm', 188, 86, -3, -18 - reach * 5, -142 - reach * 12);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, 2, -4, -18);
    } else if (pose === 'skill1') {
      // Arrow Rain: Archer's half-kneel aiming warbow steeply skyward
      const pluck = Math.abs(Math.sin(effectProgress * Math.PI * 3)) * 8;
      this.drawBone(ctx, 'cape', 162, 74, 10, 16, -8 + capeSway * 0.4);
      this.drawBone(ctx, 'quiver', 196, 72, 8, 16, 14);
      this.drawBone(ctx, 'leg_front', 132, 168, -10, 10, 22, 1, 0.88);
      this.drawBone(ctx, 'leg_back', 176, 168, 10, 10, -20, 1, 0.88);
      this.drawBone(ctx, 'bow_arm', 120, 100, -4, -14 - pluck * 0.3, 52);
      this.drawBone(ctx, 'torso', 154, 164, 3, 16, 10);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, 2, 14, 26);
      this.drawBone(ctx, 'head', 154, 74, 6, 14, 16);
      this.drawBone(ctx, 'draw_arm', 182, 96, -20 + pluck, 2, 84 - pluck);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, 6, 16, 6);
    } else if (pose === 'skill2') {
      // Piercing Shot: Low braced sniper charge -> heavy horizontal release recoil
      const kick = effectProgress > 0.45 ? Math.sin(((effectProgress - 0.45) / 0.55) * Math.PI) * 14 : 0;
      this.drawBone(ctx, 'cape', 162, 74, 12 + kick * 0.5, 10, -12 - kick * 0.4);
      this.drawBone(ctx, 'quiver', 196, 72, -6 + kick * 0.4, 10, -10);
      this.drawBone(ctx, 'leg_front', 132, 168, -14, 6, 22, 1, 0.92);
      this.drawBone(ctx, 'leg_back', 176, 168, 14, 6, -20, 1, 0.92);
      this.drawBone(ctx, 'bow_arm', 120, 100, -22 + kick, -10, 22 - kick * 0.3, 1.06, 1.06);
      this.drawBone(ctx, 'torso', 154, 164, -8 + kick * 0.45, 10, -10 + kick * 0.4);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, -12 + kick * 0.5, 6, 16);
      this.drawBone(ctx, 'head', 154, 74, -10 + kick * 0.4, 10, -8);
      this.drawBone(ctx, 'draw_arm', 180, 96, -26 + kick * 1.3, -6, 84 - kick * 1.5);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, -6 + kick * 0.5, 6, -16);
    } else if (pose === 'skill3') {
      // Tempest Volley: Wide dynamic sweeping volley with crimson cloak flared wide
      const sweep = Math.sin(effectProgress * Math.PI);
      this.drawBone(ctx, 'cape', 162, 74, 12, -2, -14 - sweep * 6, 1.14, 1);
      this.drawBone(ctx, 'quiver', 196, 72, 0, -2, -6);
      this.drawBone(ctx, 'leg_front', 132, 168, -10, -4, 16);
      this.drawBone(ctx, 'leg_back', 176, 168, 10, -4, -14);
      this.drawBone(ctx, 'bow_arm', 120, 100, -18, -22, 32 - sweep * 8, 1.06, 1.06);
      this.drawBone(ctx, 'torso', 154, 164, -4, -4, -5);
      this.drawBone(ctx, 'pauldron_bow', 120, 84, -8, -6, 18);
      this.drawBone(ctx, 'head', 154, 74, -6, -4, 4);
      this.drawBone(ctx, 'draw_arm', 192, 96, 12 + sweep * 6, -10, -42 - sweep * 14);
      this.drawBone(ctx, 'pauldron_draw', 186, 84, 4, -6, -18);
    }

    ctx.restore();
    return pose === 'skill1' ? 62 : 68;
  }
}
