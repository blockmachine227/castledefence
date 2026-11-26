import type { HeroPoseKind } from './HeroPoseArt';

type VulcanBoneKey =
  | 'cape'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_front'
  | 'pauldron_back'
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

interface VulcanFKPose {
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
  swordRot?: number;
  swordDx?: number;
  swordDy?: number;
  swordS?: number;
  shieldRot?: number;
  shieldDx?: number;
  shieldDy?: number;
  shieldS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 60.2; // 70% of 86
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((975 - 18) * RIG_PART_SCALE);

const BONE_SPECS: Record<VulcanBoneKey, BoneSpec> = {
  cape:           { src: 'assets/vulcan_rig/cape.png',           px: 140.7,  py: 3.15,   ox: 495, oy: 360 },
  leg_front:      { src: 'assets/vulcan_rig/leg_front.png',      px: 44.1,   py: 8.4,    ox: 385, oy: 670 },
  leg_back:       { src: 'assets/vulcan_rig/leg_back.png',       px: 30.45,  py: 7.35,   ox: 605, oy: 670 },
  torso:          { src: 'assets/vulcan_rig/torso.png',          px: 63.7,   py: 104.65, ox: 488, oy: 510 },
  pauldron_front: { src: 'assets/vulcan_rig/pauldron_front.png', px: 28.0,   py: 47.6,   ox: 385, oy: 310 },
  pauldron_back:  { src: 'assets/vulcan_rig/pauldron_back.png',  px: 31.15,  py: 50.75,  ox: 615, oy: 310 },
  head:           { src: 'assets/vulcan_rig/head.png',           px: 29.05,  py: 84.0,   ox: 492, oy: 255 },
  sword_arm:      { src: 'assets/vulcan_rig/sword_arm.png',      px: 106.4,  py: 129.85, ox: 355, oy: 395 },
  shield:         { src: 'assets/vulcan_rig/shield.png',         px: 52.15,  py: 89.95,  ox: 755, oy: 515 },
};

/**
 * Spine2D-style 9-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Vulcan's original high-resolution Infernal Obsidian Flame Knight artwork.
 * Preserves 100% of the original painted artwork while animating armored marching,
 * gaze-direction flaming greatsword slashes, earth-shattering slams, and phoenix shield poses!
 */
export class VulcanRigRenderer {
  private readonly images = new Map<VulcanBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as VulcanBoneKey[]) {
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
    key: VulcanBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: VulcanFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (510 - 975) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 488) * RIG_PART_SCALE;
      const ry = (oy - 510) * RIG_PART_SCALE;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [capeX, capeY] = fk(495, 360);
    const [hipFX, hipFY] = fk(385, 670, p.legFDx ?? 0, 0);
    const [hipBX, hipBY] = fk(605, 670, p.legBDx ?? 0, 0);
    const [swX, swY] = fk(355, 395, p.swordDx ?? 0, p.swordDy ?? 0);
    const [pfX, pfY] = fk(385, 310);
    const [headX, headY] = fk(492, 255);
    const [pbX, pbY] = fk(615, 310);
    const [shX, shY] = fk(755, 515, p.shieldDx ?? 0, p.shieldDy ?? 0);

    const swS = p.swordS ?? 1;
    const shS = p.shieldS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, torsoRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0, 1, p.legFSy ?? 1);
    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0, 1, p.legBSy ?? 1);
    this.drawBoneAt(ctx, 'sword_arm', swX, swY, torsoRot + (p.swordRot ?? 0), swS, swS);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'pauldron_front', pfX, pfY, torsoRot + (p.pauldronFRot ?? 0));
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'pauldron_back', pbX, pbY, torsoRot + (p.pauldronBRot ?? 0));
    this.drawBoneAt(ctx, 'shield', shX, shY, torsoRot + (p.shieldRot ?? 0), shS, shS);
  }

  /**
   * Renders Vulcan's 9-bone articulated rig aligned strictly with his gaze direction.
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
    // Native artwork faces viewer's LEFT (gaze, front boot & flaming greatsword point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Vulcan naturally faces & cleaves RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.2) * 2.2;
    const capeSway = Math.sin(time * (isMoving ? 9.0 : 3.2)) * (isMoving ? 7.5 : 2.6);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 17;
      const bodyBob = isMoving ? -Math.abs(stride) * 7.0 : breath;

      this.drawHierarchy(ctx, {
        torsoDy: bodyBob,
        torsoRot: isMoving ? -4 + stride * 2.5 : 0,
        headRot: isMoving ? 3 : breath * 0.4,
        capeRot: capeSway - (isMoving ? 8 : 0),
        capeSx: isMoving ? 1.08 : 1,
        legFRot: legRot,
        legFDx: -stride * 4,
        legBRot: -legRot,
        legBDx: stride * 4,
        pauldronFRot: -stride * 3,
        pauldronBRot: stride * 3,
        swordRot: -stride * 10 + breath * 0.6,
        shieldRot: stride * 6,
      });
    } else if (pose === 'attack') {
      // Heavy Overhead-to-Below-Waist Flaming Greatsword Chop:
      // 0.00..0.34: Hoist greatsword high overhead (+64°, swordDy: -44)
      // 0.34..0.76: Crushing downward slam below waist (+64° -> -128°, swordDy: -44 -> +32)
      // 0.76..1.00: Follow-through settle
      const t = effectProgress;
      let swRot: number;
      let swDx: number;
      let swDy: number;
      let lean: number;
      let torsoDy: number;
      if (t < 0.34) {
        const k = t / 0.34;
        const e = 1 - Math.pow(1 - k, 2);
        swRot = 64 * e;
        swDx = 8 * e;
        swDy = -44 * e;
        lean = 10 * e;
        torsoDy = -6 * e;
      } else if (t < 0.76) {
        const k = (t - 0.34) / 0.42;
        const e = 1 - Math.pow(1 - k, 3);
        swRot = 64 - 192 * e; // +64° high overhead -> -128° below waist!
        swDx = 8 - 28 * e;
        swDy = -44 + 76 * e; // -> +32 below waist
        lean = 10 - 34 * e;
        torsoDy = -6 + 20 * e;
      } else {
        const k = (t - 0.76) / 0.24;
        const rem = Math.pow(1 - k, 2);
        swRot = -128 * rem;
        swDx = -20 * rem;
        swDy = 32 * rem;
        lean = -24 * rem;
        torsoDy = 14 * rem;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.75,
        torsoDy,
        torsoRot: lean,
        headRot: -lean * 0.6,
        capeRot: -10 + capeSway * 0.5,
        capeSx: 1.1,
        legFRot: 16,
        legBRot: -14,
        pauldronFRot: swRot * 0.14,
        pauldronBRot: 10,
        swordRot: swRot,
        swordDx: swDx,
        swordDy: swDy,
        swordS: 1.08,
        shieldRot: 14,
        shieldDx: 10,
        shieldDy: 4 + torsoDy * 0.4,
      });
    } else if (pose === 'passive') {
      // Inferno Aura: Volcanic roar & blazing magma pulse — sword raised, phoenix shield braced wide!
      const pulse = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: 2,
        torsoDy: -4 - pulse * 3,
        torsoRot: 6,
        headRot: 8,
        capeRot: -8 + capeSway * 0.4,
        capeSx: 1.16 + pulse * 0.06,
        legFRot: 10,
        legBRot: -10,
        pauldronFRot: 8,
        pauldronBRot: -8,
        swordRot: 18 + pulse * 8,
        swordDx: 4,
        swordDy: -10,
        swordS: 1.05,
        shieldRot: -12 - pulse * 6,
        shieldDx: 10,
        shieldDy: -10,
        shieldS: 1.06,
      });
    } else if (pose === 'skill1') {
      // Flame Thrust: Raise greatsword overhead (0..0.28) -> Pierce violently forward from above (0.28..0.74)!
      const t = effectProgress;
      let swRot: number;
      let swDx: number;
      let swDy: number;
      let lean: number;
      let torsoDx: number;
      let torsoDy: number;
      if (t < 0.28) {
        const k = t / 0.28;
        const e = 1 - Math.pow(1 - k, 2);
        swRot = 48 * e;
        swDx = 8 * e;
        swDy = -38 * e;
        lean = 10 * e;
        torsoDx = 6 * e;
        torsoDy = -8 * e;
      } else if (t < 0.74) {
        const k = (t - 0.28) / 0.46;
        const e = 1 - Math.pow(1 - k, 3);
        swRot = 48 - 122 * e; // +48° overhead -> -74° forward piercing thrust!
        swDx = 8 - 44 * e; // drives way forward!
        swDy = -38 + 32 * e; // stays high-chest level thrusting forward
        lean = 10 - 32 * e;
        torsoDx = 6 - 24 * e;
        torsoDy = -8 + 16 * e;
      } else {
        const k = (t - 0.74) / 0.26;
        const rem = Math.pow(1 - k, 2);
        swRot = -74 * rem;
        swDx = -36 * rem;
        swDy = -6 * rem;
        lean = -22 * rem;
        torsoDx = -18 * rem;
        torsoDy = 8 * rem;
      }

      this.drawHierarchy(ctx, {
        torsoDx,
        torsoDy,
        torsoRot: lean,
        headRot: -lean * 0.55,
        capeRot: -18 + capeSway * 0.4,
        capeSx: 1.22,
        legFRot: 24,
        legFSy: 0.9,
        legBRot: -24,
        legBSy: 0.9,
        pauldronFRot: swRot * 0.16,
        pauldronBRot: 12,
        swordRot: swRot,
        swordDx: swDx,
        swordDy: swDy,
        swordS: 1.12,
        shieldRot: 22,
        shieldDx: 16,
        shieldDy: 6,
      });
    } else if (pose === 'skill2') {
      // Magma Eruption: High overhead lift (t < 0.32) -> ground-shattering volcanic earth-slam!
      const t = effectProgress;
      let swRot: number;
      let torsoDy: number;
      let lean: number;
      let legSy: number;
      if (t < 0.32) {
        const k = t / 0.32;
        swRot = 36 * k;
        torsoDy = -10 * k;
        lean = 8 * k;
        legSy = 1;
      } else {
        const k = Math.min(1, (t - 0.32) / 0.34);
        const ease = 1 - Math.pow(1 - k, 3);
        swRot = 36 - 156 * ease; // +36° -> -120° plunged fiercely down into earth!
        torsoDy = -10 + 32 * ease;
        lean = 8 - 26 * ease;
        legSy = 1 - 0.12 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDx: -10 * Math.max(0, (t - 0.32) / 0.34),
        torsoDy,
        torsoRot: lean,
        headRot: 6,
        capeRot: -12 + capeSway * 0.4,
        capeSx: 1.16,
        legFRot: 24,
        legFSy: legSy,
        legBRot: -22,
        legBSy: legSy,
        pauldronFRot: -20,
        pauldronBRot: 10,
        swordRot: swRot,
        swordDx: -12,
        swordDy: 14,
        swordS: 1.08,
        shieldRot: 18,
        shieldDx: 8,
        shieldDy: 12,
      });
    } else if (pose === 'skill3') {
      // Supernova Burst: Triumphant skyward overdrive — flaming greatsword hoisted high, phoenix shield flared!
      const burst = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: 2,
        torsoDy: -6 - burst * 6,
        torsoRot: 8,
        headRot: 12,
        capeRot: -14 + capeSway * 0.4,
        capeSx: 1.2 + burst * 0.08,
        legFRot: 14,
        legBRot: -14,
        pauldronFRot: 18,
        pauldronBRot: -16,
        swordRot: 34 + burst * 8,
        swordDx: 6,
        swordDy: -24 - burst * 8,
        swordS: 1.1,
        shieldRot: -18 - burst * 8,
        shieldDx: 18 + burst * 6,
        shieldDy: -18 - burst * 6,
        shieldS: 1.08,
      });
    }

    ctx.restore();
    return pose === 'skill2' ? 72 : 78;
  }
}
