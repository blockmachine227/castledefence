import type { HeroPoseKind } from './HeroPoseArt';

type ThorBoneKey =
  | 'cape'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_front'
  | 'pauldron_back'
  | 'head'
  | 'hammer_arm'
  | 'fist_arm';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface ThorFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  capeRot?: number;
  capeSx?: number;
  legFRot?: number;
  legFSy?: number;
  legFDx?: number;
  legBRot?: number;
  legBSy?: number;
  legBDx?: number;
  pauldronFRot?: number;
  pauldronBRot?: number;
  hammerRot?: number;
  hammerDx?: number;
  hammerDy?: number;
  hammerS?: number;
  fistRot?: number;
  fistDx?: number;
  fistDy?: number;
  fistS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 58.59; // 70% of 83.7
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((975 - 24) * RIG_PART_SCALE);

const BONE_SPECS: Record<ThorBoneKey, BoneSpec> = {
  cape:           { src: 'assets/thor_rig/cape.png',           px: 121.1,  py: 4.9,   ox: 505, oy: 350 },
  leg_front:      { src: 'assets/thor_rig/leg_front.png',      px: 52.15,  py: 9.1,   ox: 385, oy: 675 },
  leg_back:       { src: 'assets/thor_rig/leg_back.png',       px: 25.55,  py: 8.05,  ox: 605, oy: 675 },
  torso:          { src: 'assets/thor_rig/torso.png',          px: 66.5,   py: 98.7,  ox: 492, oy: 500 },
  pauldron_front: { src: 'assets/thor_rig/pauldron_front.png', px: 29.4,   py: 53.55, ox: 375, oy: 305 },
  pauldron_back:  { src: 'assets/thor_rig/pauldron_back.png',  px: 28.35,  py: 54.6,  ox: 620, oy: 305 },
  head:           { src: 'assets/thor_rig/head.png',           px: 57.05,  py: 76.3,  ox: 492, oy: 245 },
  hammer_arm:     { src: 'assets/thor_rig/hammer_arm.png',     px: 107.8,  py: 10.15, ox: 352, oy: 378 },
  fist_arm:       { src: 'assets/thor_rig/fist_arm.png',       px: 18.55,  py: 13.65, ox: 665, oy: 378 },
};

/**
 * Spine2D-style 9-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Thor's original high-resolution Norse Thunder God artwork.
 * Preserves 100% of the original painted artwork while animating thunderous marching,
 * gaze-direction Mjolnir smashes, hammer throws, earth-shattering slams, and sky-summons!
 */
export class ThorRigRenderer {
  private readonly images = new Map<ThorBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as ThorBoneKey[]) {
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
    key: ThorBoneKey,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];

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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: ThorFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (500 - 975) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 492) * RIG_PART_SCALE;
      const ry = (oy - 500) * RIG_PART_SCALE;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [capeX, capeY] = fk(505, 350);
    const [hipFX, hipFY] = fk(385, 675, p.legFDx ?? 0, 0);
    const [hipBX, hipBY] = fk(605, 675, p.legBDx ?? 0, 0);
    const [hmX, hmY] = fk(352, 378, p.hammerDx ?? 0, p.hammerDy ?? 0);
    const [pfX, pfY] = fk(375, 305);
    const [headX, headY] = fk(492, 245);
    const [fsX, fsY] = fk(665, 378, p.fistDx ?? 0, p.fistDy ?? 0);
    const [pbX, pbY] = fk(620, 305);

    const hmS = p.hammerS ?? 1;
    const fsS = p.fistS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, torsoRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0, 1, p.legFSy ?? 1);
    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0, 1, p.legBSy ?? 1);
    this.drawBoneAt(ctx, 'hammer_arm', hmX, hmY, torsoRot + (p.hammerRot ?? 0), hmS, hmS);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'pauldron_front', pfX, pfY, torsoRot + (p.pauldronFRot ?? 0));
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'fist_arm', fsX, fsY, torsoRot + (p.fistRot ?? 0), fsS, fsS);
    this.drawBoneAt(ctx, 'pauldron_back', pbX, pbY, torsoRot + (p.pauldronBRot ?? 0));
  }

  /**
   * Renders Thor's 9-bone articulated rig aligned strictly with his gaze direction.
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
    let jumpWorldY = 0;
    if (pose === 'skill2' && effectProgress > 0.14 && effectProgress < 0.56) {
      // Vertical leap equal to Thor's full height (~78px) before landing slam!
      const airP = (effectProgress - 0.14) / 0.42;
      jumpWorldY = -Math.sin(airP * Math.PI) * 78;
    }
    ctx.translate(0, 12 + jumpWorldY);
    // Native artwork faces viewer's LEFT (front boot & Mjolnir point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Thor naturally faces & smashes RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.1) * 2.2;
    const capeSway = Math.sin(time * (isMoving ? 9.0 : 3.2)) * (isMoving ? 7.5 : 2.6);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 17;
      const bodyBob = isMoving ? -Math.abs(stride) * 7.5 : breath;

      this.drawHierarchy(ctx, {
        torsoDy: bodyBob,
        torsoRot: isMoving ? -4 + stride * 2.5 : 0,
        headRot: isMoving ? 3 : breath * 0.4,
        capeRot: capeSway - (isMoving ? 9 : 0),
        capeSx: isMoving ? 1.08 : 1,
        legFRot: legRot,
        legFDx: -stride * 4,
        legBRot: -legRot,
        legBDx: stride * 4,
        pauldronFRot: -stride * 3,
        pauldronBRot: stride * 3,
        hammerRot: -stride * 12 + breath * 0.7,
        fistRot: stride * 12 - breath * 0.5,
      });
    } else if (pose === 'attack') {
      // Ultra-fast Mjolnir chest-front spin! Hammer whirls 3 full 360° rotations right in front of chest!
      const t = effectProgress;
      const spinRot = t * 1080; // 3 full rapid revolutions
      const pulse = Math.sin(t * Math.PI);

      this.drawHierarchy(ctx, {
        torsoDx: -6 * pulse,
        torsoDy: 5,
        torsoRot: -8 * pulse,
        headRot: 5 * pulse,
        capeRot: -12 + capeSway * 0.5,
        capeSx: 1.12,
        legFRot: 16,
        legBRot: -14,
        pauldronFRot: -8,
        pauldronBRot: -10,
        hammerRot: spinRot,
        hammerDx: -18,
        hammerDy: 10,
        hammerS: 1.08,
        fistRot: -42,
        fistDx: 8,
        fistDy: 2,
      });
    } else if (pose === 'passive') {
      // Storm Conduit: Electric overdrive roar — Mjolnir raised crackling & lightning fist flared wide!
      const pulse = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDy: -4 - pulse * 3,
        torsoRot: 6,
        headRot: 8,
        capeRot: -8 + capeSway * 0.4,
        capeSx: 1.16 + pulse * 0.06,
        legFRot: 12,
        legBRot: -12,
        pauldronFRot: 16,
        pauldronBRot: -16,
        hammerRot: 70 + pulse * 14,
        hammerDx: -6,
        hammerDy: -8,
        hammerS: 1.06,
        fistRot: -60 - pulse * 10,
        fistDx: 8,
        fistDy: -6,
        fistS: 1.08,
      });
    } else if (pose === 'skill1') {
      // Mjolnir Throw: Fast windup (t < 0.22) -> explosive forward throwing follow-through in gaze direction!
      const t = effectProgress;
      let hmRot: number;
      let hmDx: number;
      let lean: number;
      if (t < 0.22) {
        const k = t / 0.22;
        hmRot = -34 * k;
        hmDx = 8 * k;
        lean = 8 * k;
      } else {
        const k = Math.min(1, (t - 0.22) / 0.42);
        const ease = 1 - Math.pow(1 - k, 3);
        hmRot = -34 + 104 * ease; // -> +70° full forward pitch!
        hmDx = 8 - 24 * ease;
        lean = 8 - 24 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.75,
        torsoDy: 10,
        torsoRot: lean,
        headRot: -lean * 0.6,
        capeRot: -16 + capeSway * 0.4,
        capeSx: 1.2,
        legFRot: 22,
        legFSy: 0.92,
        legBRot: -20,
        legBSy: 0.92,
        pauldronFRot: 18,
        pauldronBRot: -18,
        hammerRot: hmRot,
        hammerDx: hmDx,
        hammerDy: -6,
        hammerS: 1.1,
        fistRot: -72,
        fistDx: 10,
        fistDy: -4,
      });
    } else if (pose === 'skill2') {
      // Thunderclap Slam:
      // 0.00..0.14: Crouch anticipation
      // 0.14..0.56: Full-height vertical leap with Mjolnir hoisted high overhead (+142°)
      // 0.56..1.00: Heavy landing & earth-shattering Mjolnir ground slam (-18°)
      const t = effectProgress;
      let hmRot: number;
      let torsoDy: number;
      let lean: number;
      let legSy: number;
      if (t < 0.14) {
        const k = t / 0.14;
        hmRot = 42 * k;
        torsoDy = 14 * k;
        lean = -6 * k;
        legSy = 1 - 0.14 * k;
      } else if (t < 0.56) {
        const k = (t - 0.14) / 0.42;
        const e = Math.sin(k * Math.PI * 0.5);
        hmRot = 42 + 100 * e; // hoisted high overhead (+142°)
        torsoDy = 14 - 22 * e;
        lean = -6 + 14 * e;
        legSy = 0.86 + 0.14 * e;
      } else {
        const k = Math.min(1, (t - 0.56) / 0.22);
        const ease = 1 - Math.pow(1 - k, 3);
        hmRot = 142 - 160 * ease; // crashes down into earth (-18°)
        torsoDy = -8 + 30 * ease;
        lean = 8 - 28 * ease;
        legSy = 1 - 0.15 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDx: t >= 0.56 ? -10 * Math.min(1, (t - 0.56) / 0.22) : 0,
        torsoDy,
        torsoRot: lean,
        headRot: t < 0.56 ? -6 : 8,
        capeRot: -14 + capeSway * 0.4,
        capeSx: 1.18,
        legFRot: t >= 0.56 ? 24 : 10,
        legFSy: legSy,
        legBRot: t >= 0.56 ? -22 : -10,
        legBSy: legSy,
        pauldronFRot: -14,
        pauldronBRot: -16,
        hammerRot: hmRot,
        hammerDx: -8,
        hammerDy: t < 0.56 ? -10 : 6,
        hammerS: 1.12,
        fistRot: -52,
        fistDx: 8,
        fistDy: 4,
      });
    } else if (pose === 'skill3') {
      // Ragnarok Lightning: Smoothly raise Mjolnir straight up toward the heavens (0..0.28), hold crackling skyward!
      const t = effectProgress;
      const raise = t < 0.28 ? 1 - Math.pow(1 - t / 0.28, 2) : t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1;
      const jitter = t >= 0.28 ? Math.sin(time * 48) * 2.4 * raise : 0;
      this.drawHierarchy(ctx, {
        torsoDx: 2 * raise,
        torsoDy: -8 * raise,
        torsoRot: 10 * raise,
        headRot: 16 * raise,
        capeRot: -16 * raise + capeSway * 0.4,
        capeSx: 1 + 0.26 * raise,
        legFRot: 14 * raise,
        legBRot: -14 * raise,
        pauldronFRot: 26 * raise,
        pauldronBRot: -18 * raise,
        hammerRot: 146 * raise + jitter,
        hammerDx: -6 * raise,
        hammerDy: -26 * raise,
        hammerS: 1 + 0.12 * raise,
        fistRot: -44 * raise,
        fistDx: 8 * raise,
        fistDy: -4 * raise,
        fistS: 1 + 0.08 * raise,
      });
    }

    ctx.restore();
    return pose === 'skill2' ? 70 : 76;
  }
}
