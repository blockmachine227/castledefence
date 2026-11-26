import type { HeroPoseKind } from './HeroPoseArt';

type BaldurBoneKey =
  | 'cape'
  | 'leg_back'
  | 'leg_front'
  | 'torso'
  | 'pauldron_back'
  | 'pauldron_front'
  | 'head'
  | 'sword_arm'
  | 'shield';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 63.35; // 70% of 90.5
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((965 - 48) * RIG_PART_SCALE);

const BONE_SPECS: Record<BaldurBoneKey, BoneSpec> = {
  cape:           { src: 'assets/baldur_rig/cape.png',           px: 99.05, py: 11.9,  ox: 500, oy: 390 },
  leg_back:       { src: 'assets/baldur_rig/leg_back.png',       px: 44.1,  py: 8.4,   ox: 375, oy: 670 },
  leg_front:      { src: 'assets/baldur_rig/leg_front.png',      px: 26.6,  py: 8.4,   ox: 605, oy: 670 },
  torso:          { src: 'assets/baldur_rig/torso.png',          px: 68.6,  py: 101.5, ox: 500, oy: 500 },
  pauldron_back:  { src: 'assets/baldur_rig/pauldron_back.png',  px: 33.25, py: 42.35, ox: 370, oy: 275 },
  pauldron_front: { src: 'assets/baldur_rig/pauldron_front.png', px: 31.5,  py: 44.8,  ox: 640, oy: 275 },
  head:           { src: 'assets/baldur_rig/head.png',           px: 29.4,  py: 63.0,  ox: 500, oy: 225 },
  sword_arm:      { src: 'assets/baldur_rig/sword_arm.png',      px: 114.95, py: 109.75, ox: 325, oy: 385 },
  shield:         { src: 'assets/baldur_rig/shield.png',         px: 27.65, py: 58.45, ox: 720, oy: 480 },
};

/**
 * Spine2D-style 9-bone articulated skeletal rig renderer built directly from
 * Baldur's original high-resolution Cobalt-Blue & Gold Paladin artwork.
 * Preserves 100% of the original painted lineart, gold filigree, chainmail,
 * broadsword, and T-cross kite shield while animating walking & all 6 action poses!
 */
export class BaldurRigRenderer {
  private readonly images = new Map<BaldurBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as BaldurBoneKey[]) {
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
    key: BaldurBoneKey,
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
    const wx = (ox - 500) * RIG_PART_SCALE + dx;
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
   * Renders Baldur's 9-bone articulated rig for the active pose.
   * Returns topOffset (in world pixels) for clean HP bar alignment.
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
    // Native uploaded artwork faces viewer's LEFT (gaze, boots & sword point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Baldur naturally faces RIGHT (+X),
    // aligning his gaze, stride, sword swing, and shield bash with facingDir!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.4) * 2.2;
    const capeSway = Math.sin(time * (isMoving ? 8.5 : 3.2)) * (isMoving ? 5.5 : 2.0);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 17;
      const bodyBob = isMoving ? -Math.abs(stride) * 7 : breath;

      this.drawBone(ctx, 'cape', 500, 390, 0, bodyBob, capeSway);
      this.drawBone(ctx, 'leg_back', 375, 670, -stride * 7, 0, legRot);
      this.drawBone(ctx, 'leg_front', 605, 670, stride * 7, 0, -legRot);
      this.drawBone(ctx, 'sword_arm', 325, 385, 0, bodyBob, -stride * 6 + breath * 0.6);
      this.drawBone(ctx, 'torso', 500, 500, 0, bodyBob, stride * 2);
      this.drawBone(ctx, 'pauldron_back', 370, 275, 0, bodyBob, -stride * 3);
      this.drawBone(ctx, 'pauldron_front', 640, 275, 0, bodyBob, stride * 3);
      this.drawBone(ctx, 'head', 500, 225, 0, bodyBob, stride * 1.5);
      this.drawBone(ctx, 'shield', 720, 480, 0, bodyBob, stride * 4 - breath * 0.5);
    } else if (pose === 'attack') {
      // Planted in-place GRAND overhead warhammer swing (feet never advance):
      // 0..0.32 heave hammer high behind head (+78 deg, torso arches back) ->
      // 0.32..1 crushing downward arc (-128 deg) with full-body forward lean & settle.
      const p = effectProgress;
      let hamRot: number;
      let hamDx: number;
      let hamDy: number;
      let hamScale: number;
      let torsoRot: number;
      let torsoDy: number;
      let headRot: number;
      if (p < 0.32) {
        const k = p / 0.32;
        const e = 1 - Math.pow(1 - k, 2);
        hamRot = 78 * e;
        hamDx = 10 * e;
        hamDy = -46 * e;
        hamScale = 1 + 0.1 * e;
        torsoRot = 9 * e;
        torsoDy = -6 * e;
        headRot = 5 * e;
      } else {
        const k = Math.min(1, (p - 0.32) / 0.68);
        const e = 1 - Math.pow(1 - k, 3);
        hamRot = 78 - 206 * e;
        hamDx = 10 - 46 * e;
        hamDy = -46 + 86 * e;
        hamScale = 1.1 + 0.08 * Math.sin(k * Math.PI);
        torsoRot = 9 - 27 * e;
        torsoDy = -6 + 16 * e;
        headRot = 5 - 16 * e;
      }
      const slam = Math.sin(p * Math.PI);

      this.drawBone(ctx, 'cape', 500, 390, 8 - slam * 8, 2 + slam * 4, -4 + torsoRot * 0.8 + capeSway * 0.4);
      this.drawBone(ctx, 'leg_back', 375, 670, 0, 0, -slam * 4);
      this.drawBone(ctx, 'leg_front', 605, 670, 0, 0, slam * 5);
      this.drawBone(ctx, 'torso', 500, 500, -torsoRot * 0.9, torsoDy, torsoRot);
      this.drawBone(ctx, 'sword_arm', 325, 385, hamDx - torsoRot * 0.6, hamDy + torsoDy, hamRot, hamScale, hamScale);
      this.drawBone(ctx, 'pauldron_back', 370, 275, -torsoRot * 0.9, torsoDy, torsoRot * 1.3);
      this.drawBone(ctx, 'pauldron_front', 640, 275, -torsoRot * 0.9, torsoDy, torsoRot);
      this.drawBone(ctx, 'head', 500, 225, -torsoRot * 1.1, torsoDy, headRot);
      this.drawBone(ctx, 'shield', 720, 480, -torsoRot * 0.9, torsoDy + slam * 4, -slam * 4 + torsoRot * 0.6, 1.0, 1.0);
    } else if (pose === 'passive') {
      // Aegis Bulwark: Massive T-cross shield swings forward protecting gaze side, sword raised ready!
      this.drawBone(ctx, 'cape', 500, 390, 4, 4, -4 + capeSway * 0.5);
      this.drawBone(ctx, 'leg_back', 375, 670, -10, 2, 10);
      this.drawBone(ctx, 'leg_front', 605, 670, 10, 2, -10);
      this.drawBone(ctx, 'sword_arm', 325, 385, -4, -10 + breath, 18);
      this.drawBone(ctx, 'torso', 500, 500, 2, 6 + breath * 0.6, 2);
      this.drawBone(ctx, 'pauldron_back', 370, 275, 2, 6 + breath * 0.6, 4);
      this.drawBone(ctx, 'pauldron_front', 640, 275, -4, 4 + breath * 0.6, 4);
      this.drawBone(ctx, 'head', 500, 225, 2, 6 + breath * 0.6, 2);
      this.drawBone(ctx, 'shield', 625, 455, -24, -12 + breath * 0.5, 4, 1.1, 1.1);
    } else if (pose === 'skill1') {
      // Shield Slam: hoist the T-cross shield high overhead, then SMASH it down into the ground!
      const p = effectProgress;
      let shDx: number;
      let shDy: number;
      let shRot: number;
      let lean: number;
      let drop: number;
      if (p < 0.38) {
        const k = p / 0.38;
        const e = 1 - Math.pow(1 - k, 2);
        shDx = -150 * e;
        shDy = -150 * e;
        shRot = 38 * e;
        lean = 8 * e;
        drop = -8 * e;
      } else {
        const k = Math.min(1, (p - 0.38) / 0.62);
        const e = 1 - Math.pow(1 - k, 4);
        shDx = -150 - 70 * e;
        shDy = -150 + 232 * e; // crashes down to ground level
        shRot = 38 - 118 * e;
        lean = 8 - 34 * e;
        drop = -8 + 30 * e;
      }
      const impact = p > 0.38 ? Math.sin(Math.min(1, (p - 0.38) / 0.3) * Math.PI) : 0;
      this.drawBone(ctx, 'cape', 500, 390, 14 + lean * -0.6, 4 + drop * 0.3, -10 + lean * 0.7);
      this.drawBone(ctx, 'leg_back', 375, 670, -20, 2 + impact * 3, 20);
      this.drawBone(ctx, 'leg_front', 605, 670, 14, 2 + impact * 3, -16);
      this.drawBone(ctx, 'sword_arm', 345, 395, -lean * 0.8, 10 + drop, 30 - lean);
      this.drawBone(ctx, 'torso', 500, 500, -lean * 0.8, drop, lean);
      this.drawBone(ctx, 'pauldron_back', 370, 275, -lean * 0.8, drop, lean * 1.2);
      this.drawBone(ctx, 'pauldron_front', 640, 275, -lean * 0.8, drop, lean);
      this.drawBone(ctx, 'head', 500, 225, -lean * 1.0, drop, lean * 0.7);
      this.drawBone(ctx, 'shield', 720, 480, shDx - lean, shDy + drop, shRot, 1.22 + impact * 0.08, 1.22 + impact * 0.08);
    } else if (pose === 'skill2') {
      // Unyielding Shout: spread arms wide (hammer out/up, shield out/back), then CLASH hammer
      // against shield in front of his chest -- a deafening war-gong crash (repeated twice)!
      const p = effectProgress;
      // 0 = arms spread wide, 1 = hammer & shield slammed together
      let clash: number;
      if (p < 0.28) clash = -Math.sin((p / 0.28) * (Math.PI / 2)); // pull apart (-1)
      else if (p < 0.42) clash = -1 + 2 * Math.pow((p - 0.28) / 0.14, 2); // 1st crash
      else if (p < 0.6) clash = 1 - 1.8 * ((p - 0.42) / 0.18); // rebound apart
      else if (p < 0.72) clash = -0.8 + 1.8 * Math.pow((p - 0.6) / 0.12, 2); // 2nd, bigger crash
      else clash = 1 - Math.min(1, (p - 0.72) / 0.28) * 1.0; // settle
      const c01 = (clash + 1) / 2; // 0 apart .. 1 together
      const shake = (p > 0.38 && p < 0.5) || (p > 0.68 && p < 0.8) ? Math.sin(p * 220) * 3 : 0;
      this.drawBone(ctx, 'cape', 500, 390, 6 + c01 * 6, -2, -6 - c01 * 8, 1.1, 1);
      this.drawBone(ctx, 'leg_back', 375, 670, -14, 0, 14);
      this.drawBone(ctx, 'leg_front', 605, 670, 14, 0, -14);
      this.drawBone(ctx, 'sword_arm', 325, 385, -c01 * 22 + 14 + shake, -18 - (1 - c01) * 34, 38 - c01 * 118, 1.08, 1.08);
      this.drawBone(ctx, 'torso', 500, 500, c01 * -6, -2 - c01 * 4, 4 - c01 * 8 + shake * 0.4);
      this.drawBone(ctx, 'pauldron_back', 370, 275, c01 * -6, -2 - c01 * 4, 10 - c01 * 8);
      this.drawBone(ctx, 'pauldron_front', 640, 275, c01 * -6, -2 - c01 * 4, 4 - c01 * 6);
      this.drawBone(ctx, 'head', 500, 225, c01 * -8, -4 - c01 * 6, 10 - c01 * 14);
      this.drawBone(ctx, 'shield', 720, 480, -c01 * 190 + 30 + shake, -8 - c01 * 20, -6 + c01 * 22, 1.1 + c01 * 0.12, 1.1 + c01 * 0.12);
    } else if (pose === 'skill3') {
      // Sacred Bastion: drop onto one knee, plant the warhammer head-down before him, lower the
      // shield, bow the helm in a solemn oath, then rise.
      const p = effectProgress;
      const smooth = (v: number): number => {
        const c = Math.max(0, Math.min(1, v));
        return c * c * (3 - 2 * c);
      };
      const kneel = smooth(p / 0.3) * (1 - smooth((p - 0.84) / 0.16));
      const bow = smooth((p - 0.22) / 0.2) * (1 - smooth((p - 0.8) / 0.14)); // head bows after kneeling
      const breatheOath = Math.sin(time * 2.2) * 1.4 * kneel;

      this.drawBone(ctx, 'cape', 500, 390, 4 * kneel, 34 * kneel, -4 + capeSway * 0.3 + 10 * kneel);
      // Back leg folds under: knee on the ground; front leg bent as support
      this.drawBone(ctx, 'leg_back', 375, 670, -26 * kneel, 22 * kneel, 64 * kneel, 1, 1 - 0.18 * kneel);
      this.drawBone(ctx, 'leg_front', 605, 670, 30 * kneel, 6 * kneel, -38 * kneel, 1, 1 - 0.08 * kneel);
      this.drawBone(ctx, 'torso', 500, 500, -8 * kneel - bow * 6, 40 * kneel + breatheOath, -6 * kneel - bow * 10);
      this.drawBone(ctx, 'pauldron_back', 370, 275, -10 * kneel - bow * 6, 40 * kneel + breatheOath, -8 * kneel - bow * 10);
      this.drawBone(ctx, 'pauldron_front', 640, 275, -6 * kneel - bow * 6, 40 * kneel + breatheOath, -4 * kneel - bow * 8);
      this.drawBone(ctx, 'head', 500, 225, -12 * kneel - bow * 14, 44 * kneel + bow * 8 + breatheOath, -8 * kneel - bow * 26);
      this.drawBone(ctx, 'shield', 720, 480, -8 * kneel, 52 * kneel, 18 * kneel, 1.04, 1.04);
      // Warhammer stabbed head-down into earth, gripped with both hands like an oath-sword
      this.drawBone(ctx, 'sword_arm', 325, 385, -26 * kneel, 56 * kneel, -156 * kneel, 1.06, 1.06);
    }

    ctx.restore();
    return pose === 'skill3' ? 75 : 81;
  }
}
