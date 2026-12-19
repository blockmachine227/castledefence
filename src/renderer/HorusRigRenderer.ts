import type { HeroPoseKind } from './HeroPoseArt';

type HorusBoneKey =
  | 'wing_left'
  | 'wing_right'
  | 'legs'
  | 'torso'
  | 'head'
  | 'arm_left'
  | 'arm_right';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface HorusFKPose {
  torsoDx: number;
  torsoDy: number;
  torsoRot: number;
  headRot: number;
  legsRot: number;
  legsSy: number;
  wingLRot: number;
  wingRRot: number;
  wingSpread: number;
  armLRot: number;
  armRRot: number;
  armLDy: number;
  armRDy: number;
}

const TARGET_HEIGHT_PX = 62;
const SOURCE_CHAR_HEIGHT = 614; // 632 - 18
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 632;

const BONE_SPECS: Record<HorusBoneKey, BoneSpec> = {
  head:       { src: 'assets/horus_rig/head.png',       px: 72,  py: 174, ox: 342, oy: 192 },
  torso:      { src: 'assets/horus_rig/torso.png',      px: 72,  py: 131, ox: 348, oy: 306 },
  legs:       { src: 'assets/horus_rig/legs.png',       px: 96,  py: 11,  ox: 348, oy: 306 },
  arm_left:   { src: 'assets/horus_rig/arm_left.png',   px: 36,  py: 19,  ox: 264, oy: 215 },
  arm_right:  { src: 'assets/horus_rig/arm_right.png',  px: 16,  py: 18,  ox: 414, oy: 220 },
  wing_left:  { src: 'assets/horus_rig/wing_left.png',  px: 151, py: 30,  ox: 256, oy: 225 },
  wing_right: { src: 'assets/horus_rig/wing_right.png', px: 6,   py: 23,  ox: 420, oy: 228 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Spine2D-style 7-bone Hierarchical Forward-Kinematics skeletal rig renderer built
 * directly from Horus's high-resolution artwork (`hero_horus.png`).
 */
export class HorusRigRenderer {
  private readonly images = new Map<HorusBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as HorusBoneKey[]) {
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

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    key: HorusBoneKey,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
    shadowDepth = 0,
    rimColor?: string,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (shadowDepth > 0) {
      ctx.shadowColor = rimColor ?? 'rgba(18, 12, 4, 0.55)';
      ctx.shadowBlur = shadowDepth;
      ctx.shadowOffsetX = -shadowDepth * 0.35;
      ctx.shadowOffsetY = shadowDepth * 0.45;
    }
    ctx.drawImage(
      img,
      -spec.px * RIG_WORLD_SCALE,
      -spec.py * RIG_WORLD_SCALE,
      img.naturalWidth * RIG_WORLD_SCALE,
      img.naturalHeight * RIG_WORLD_SCALE,
    );
    ctx.restore();
  }

  private computeFKPose(
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
  ): HorusFKPose {
    const p = clamp01(effectProgress);
    const breath = Math.sin(time * 3.0);

    const fk: HorusFKPose = {
      torsoDx: 0,
      torsoDy: breath * 0.9,
      torsoRot: 0,
      headRot: breath * 1.5,
      legsRot: 0,
      legsSy: 1,
      wingLRot: -4 + breath * 3.5,
      wingRRot: 4 - breath * 3.5,
      wingSpread: 1.0,
      armLRot: 2 + breath * 2.5,
      armRRot: -2 - breath * 2.5,
      armLDy: 0,
      armRDy: 0,
    };

    if (isMoving && pose === 'idle') {
      // Hovering / striding wing-assisted flight motion
      const flap = Math.sin(walkPhase * 1.35);
      const stride = Math.sin(walkPhase);
      fk.torsoDy = -14.5 - Math.abs(flap) * 3.2;
      fk.torsoRot = 7 + stride * 2.5;
      fk.headRot = -4 + stride * 1.5;
      fk.legsRot = 5 + stride * 4;
      fk.legsSy = 0.96 + Math.abs(stride) * 0.04;
      fk.wingLRot = 16 + flap * 24;
      fk.wingRRot = -16 - flap * 24;
      fk.wingSpread = 1.04 + Math.max(0, flap) * 0.1;
      fk.armLRot = -stride * 18;
      fk.armRRot = stride * 18;
      return fk;
    }

    if (pose === 'attack') {
      if (p < 0.3) {
        const k = p / 0.3;
        fk.torsoDx = -2.5 * k;
        fk.torsoDy = 1.5 * k;
        fk.torsoRot = -12 * k;
        fk.headRot = 6 * k;
        fk.wingLRot = -16 * k;
        fk.wingRRot = 16 * k;
        fk.armLRot = -38 * k;
        fk.armRRot = -55 * k;
      } else if (p < 0.68) {
        const k = (p - 0.3) / 0.38;
        const e = Math.sin(k * Math.PI * 0.5);
        fk.torsoDx = lerp(-2.5, 4.5, e);
        fk.torsoDy = lerp(1.5, -2.5, e);
        fk.torsoRot = lerp(-12, 16, e);
        fk.headRot = lerp(6, -8, e);
        fk.wingLRot = lerp(-16, 28, e);
        fk.wingRRot = lerp(16, -28, e);
        fk.wingSpread = lerp(1.0, 1.15, e);
        fk.armLRot = lerp(-38, 22, e);
        fk.armRRot = lerp(-55, 68, e);
      } else {
        const k = (p - 0.68) / 0.32;
        fk.torsoDx = lerp(4.5, 0, k);
        fk.torsoDy = lerp(-2.5, 0, k);
        fk.torsoRot = lerp(16, 0, k);
        fk.headRot = lerp(-8, 0, k);
        fk.wingLRot = lerp(28, -4, k);
        fk.wingRRot = lerp(-28, 4, k);
        fk.wingSpread = lerp(1.15, 1.0, k);
        fk.armLRot = lerp(22, 2, k);
        fk.armRRot = lerp(68, -2, k);
      }
    } else if (pose === 'skill1' || pose === 'skill2') {
      const soar = Math.sin(p * Math.PI);
      fk.torsoDy = -6.5 * soar;
      fk.torsoRot = -6 * soar;
      fk.headRot = -8 * soar;
      fk.legsRot = 4 * soar;
      fk.wingLRot = 30 * soar;
      fk.wingRRot = -30 * soar;
      fk.wingSpread = 1 + 0.18 * soar;
      fk.armLRot = -65 * soar;
      fk.armRRot = 65 * soar;
      fk.armLDy = -2 * soar;
      fk.armRDy = -2 * soar;
    } else if (pose === 'skill3') {
      const soar = Math.sin(p * Math.PI);
      fk.torsoDy = -10.5 * soar;
      fk.torsoRot = -8 * soar;
      fk.headRot = -10 * soar;
      fk.legsSy = 1 - 0.05 * soar;
      fk.wingLRot = 40 * soar;
      fk.wingRRot = -40 * soar;
      fk.wingSpread = 1 + 0.3 * soar;
      fk.armLRot = -88 * soar;
      fk.armRRot = 88 * soar;
      fk.armLDy = -3 * soar;
      fk.armRDy = -3 * soar;
    }

    return fk;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
  ): number {
    const fk = this.computeFKPose(pose, time, walkPhase, isMoving, effectProgress);
    const rootX = fk.torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + 12 + fk.torsoDy;

    const toLocal = (key: HorusBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Legs rooted at pelvis
    this.drawBoneAt(ctx, 'legs', rootX, rootY, fk.legsRot, 1, fk.legsSy, 1.5);

    // 2. Hierarchical upper body (Wings -> Torso -> Head -> Arms) with 3D depth separation
    const sunPulse = 0.36 + Math.sin(time * 4.5) * 0.14;
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((fk.torsoRot * Math.PI) / 180);

    const wL = toLocal('wing_left');
    this.drawBoneAt(ctx, 'wing_left', wL.dx, wL.dy, fk.wingLRot, fk.wingSpread, 1, 2.5);

    const wR = toLocal('wing_right');
    this.drawBoneAt(ctx, 'wing_right', wR.dx, wR.dy, fk.wingRRot, fk.wingSpread, 1, 2.5);

    // Torso
    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1, 4, 'rgba(20, 12, 2, 0.55)');

    // Head (with falcon sun-disk crown)
    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, fk.headRot, 1.02, 1.02, 5, `rgba(250, 204, 21, ${sunPulse})`);

    // Arms
    const aL = toLocal('arm_left');
    this.drawBoneAt(ctx, 'arm_left', aL.dx, aL.dy + fk.armLDy, fk.armLRot, 1, 1, 4.5);

    const aR = toLocal('arm_right');
    this.drawBoneAt(ctx, 'arm_right', aR.dx, aR.dy + fk.armRDy, fk.armRRot, 1, 1, 5.5, `rgba(253, 224, 71, ${sunPulse})`);

    ctx.restore();
    ctx.restore();

    return TARGET_HEIGHT_PX - 12 - fk.torsoDy;
  }
}
