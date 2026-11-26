import type { HeroPoseKind } from './HeroPoseArt';

type KaiBoneKey =
  | 'cape'
  | 'scabbard'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_front'
  | 'pauldron_back'
  | 'head'
  | 'sword_front'
  | 'sword_back';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface KaiFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  capeRot?: number;
  capeSx?: number;
  scabbardRot?: number;
  legFRot?: number;
  legFSy?: number;
  legFDx?: number;
  legBRot?: number;
  legBSy?: number;
  legBDx?: number;
  pauldronFRot?: number;
  pauldronBRot?: number;
  swordFRot?: number;
  swordFDx?: number;
  swordFDy?: number;
  swordFS?: number;
  swordBRot?: number;
  swordBDx?: number;
  swordBDy?: number;
  swordBS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 53.9; // 70% of 77.0
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((975 - 22) * RIG_PART_SCALE);

const BONE_SPECS: Record<KaiBoneKey, BoneSpec> = {
  cape:           { src: 'assets/kai_rig/cape.png',           px: 13.65,  py: 9.1,    ox: 575, oy: 365 },
  scabbard:       { src: 'assets/kai_rig/scabbard.png',       px: 9.8,    py: 10.85,  ox: 595, oy: 535 },
  leg_front:      { src: 'assets/kai_rig/leg_front.png',      px: 42.7,   py: 17.5,   ox: 375, oy: 655 },
  leg_back:       { src: 'assets/kai_rig/leg_back.png',       px: 25.55,  py: 13.65,  ox: 595, oy: 655 },
  torso:          { src: 'assets/kai_rig/torso.png',          px: 59.5,   py: 99.05,  ox: 485, oy: 495 },
  pauldron_front: { src: 'assets/kai_rig/pauldron_front.png', px: 18.2,   py: 35.0,   ox: 385, oy: 315 },
  pauldron_back:  { src: 'assets/kai_rig/pauldron_back.png',  px: 26.25,  py: 50.05,  ox: 605, oy: 310 },
  head:           { src: 'assets/kai_rig/head.png',           px: 23.1,   py: 82.6,   ox: 488, oy: 255 },
  sword_front:    { src: 'assets/kai_rig/sword_front.png',    px: 110.25, py: 102.55, ox: 365, oy: 365 },
  sword_back:     { src: 'assets/kai_rig/sword_back.png',     px: 63.35,  py: 10.5,   ox: 655, oy: 375 },
};

/**
 * Spine2D-style 10-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Kai's original high-resolution Winged Silver Dual-Sword Knight artwork.
 * Preserves 100% of the original painted artwork while animating walking & all 6 action poses
 * with zero joint detachment and strict gaze-direction sword swings!
 */
export class KaiRigRenderer {
  private readonly images = new Map<KaiBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as KaiBoneKey[]) {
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
    key: KaiBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: KaiFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (495 - 975) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 485) * RIG_PART_SCALE;
      const ry = (oy - 495) * RIG_PART_SCALE;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [capeX, capeY] = fk(575, 365);
    const [scabX, scabY] = fk(595, 535);
    const [hipFX, hipFY] = fk(375, 655, p.legFDx ?? 0, 0);
    const [hipBX, hipBY] = fk(595, 655, p.legBDx ?? 0, 0);
    const [sfX, sfY] = fk(365, 365, p.swordFDx ?? 0, p.swordFDy ?? 0);
    const [pfX, pfY] = fk(385, 315);
    const [headX, headY] = fk(488, 255);
    const [sbX, sbY] = fk(655, 375, p.swordBDx ?? 0, p.swordBDy ?? 0);
    const [pbX, pbY] = fk(605, 310);

    const sfS = p.swordFS ?? 1;
    const sbS = p.swordBS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, torsoRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'scabbard', scabX, scabY, torsoRot + (p.scabbardRot ?? 0));
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0, 1, p.legFSy ?? 1);
    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0, 1, p.legBSy ?? 1);
    this.drawBoneAt(ctx, 'sword_front', sfX, sfY, torsoRot + (p.swordFRot ?? 0), sfS, sfS);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'pauldron_front', pfX, pfY, torsoRot + (p.pauldronFRot ?? 0));
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'sword_back', sbX, sbY, torsoRot + (p.swordBRot ?? 0), sbS, sbS);
    this.drawBoneAt(ctx, 'pauldron_back', pbX, pbY, torsoRot + (p.pauldronBRot ?? 0));
  }

  /**
   * Renders Kai's 10-bone articulated rig aligned strictly with his gaze direction.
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

    // Native artwork faces viewer's LEFT (gaze, front boot & lead sword point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Kai naturally faces & slashes RIGHT (+X)!
    let spinFlipX = 1;
    let spinStretch = 1;
    if (pose === 'skill2') {
      // Ultra-fast 3D dual-blade whirlwind cyclone spin during Blade Dance!
      const c = Math.cos(time * 54);
      spinFlipX = c >= 0 ? Math.max(0.28, c) : Math.min(-0.28, c);
      spinStretch = 1.06 + Math.abs(Math.sin(time * 54)) * 0.14;
    }

    ctx.scale(-RIG_WORLD_SCALE * spinFlipX * spinStretch, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.8) * 2.0;
    const capeSway = Math.sin(time * (isMoving ? 10.5 : 3.6)) * (isMoving ? 8.0 : 2.6);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 20;
      const bodyBob = isMoving ? -Math.abs(stride) * 8.0 : breath;

      this.drawHierarchy(ctx, {
        torsoDx: isMoving ? -stride * 3 : 0,
        torsoDy: bodyBob,
        torsoRot: isMoving ? -5 + stride * 3 : 0,
        headRot: isMoving ? 4 : breath * 0.4,
        capeRot: capeSway - (isMoving ? 8 : 0),
        capeSx: isMoving ? 1.08 : 1,
        scabbardRot: -stride * 4,
        legFRot: legRot,
        legFDx: -stride * 4,
        legBRot: -legRot,
        legBDx: stride * 4,
        pauldronFRot: -stride * 4,
        pauldronBRot: stride * 4,
        swordFRot: -stride * 12 + breath * 0.6,
        swordBRot: stride * 12 - breath * 0.5,
      });
    } else if (pose === 'attack') {
      // Crisp Twin-Blade Cross-Slash (both silver swords cross-cleave in Kai's gaze direction!):
      // 0.00..0.22 Windup: front sword cocks high (+24°), back sword coils low-wide (-34°)
      // 0.22..0.72 Cross-Slash: front sword sweeps down-forward (-74°) while back sword sweeps up-forward (+46°) -> X-cross!
      // 0.72..1.00 Follow-through settle
      const t = effectProgress;
      let sfRot: number;
      let sbRot: number;
      let sfDx: number;
      let sbDx: number;
      let lean: number;
      if (t < 0.22) {
        const k = t / 0.22;
        const e = 1 - Math.pow(1 - k, 2);
        sfRot = 24 * e;
        sbRot = -34 * e;
        sfDx = 4 * e;
        sbDx = 8 * e;
        lean = 5 * e;
      } else if (t < 0.72) {
        const k = (t - 0.22) / 0.5;
        const e = 1 - Math.pow(1 - k, 3);
        sfRot = 24 - 98 * e; // +24° -> -74° upper-to-lower slash
        sbRot = -34 + 80 * e; // -34° -> +46° lower-to-upper counter-slash (forms X!)
        sfDx = 4 - 16 * e;
        sbDx = 8 - 22 * e;
        lean = 5 - 17 * e;
      } else {
        const k = (t - 0.72) / 0.28;
        const rem = Math.pow(1 - k, 2);
        sfRot = -74 * rem;
        sbRot = 46 * rem;
        sfDx = -12 * rem;
        sbDx = -14 * rem;
        lean = -12 * rem;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.75,
        torsoDy: 6,
        torsoRot: lean,
        headRot: -lean * 0.6,
        capeRot: -12 + capeSway * 0.5,
        capeSx: 1.1,
        scabbardRot: -8,
        legFRot: 16,
        legBRot: -16,
        pauldronFRot: sfRot * 0.16,
        pauldronBRot: sbRot * 0.16,
        swordFRot: sfRot,
        swordFDx: sfDx,
        swordFDy: 2,
        swordFS: 1.07,
        swordBRot: sbRot,
        swordBDx: sbDx,
        swordBDy: -4,
        swordBS: 1.07,
      });
    } else if (pose === 'passive') {
      // Evasive Parry Counter: Front winged blade raised diagonally guarding, back blade coiled ready to riposte!
      const pulse = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: 2 - pulse * 4,
        torsoDy: 10,
        torsoRot: 4 - pulse * 4,
        headRot: -6,
        capeRot: -12 + capeSway * 0.4,
        scabbardRot: -8,
        legFRot: 16,
        legFSy: 0.93,
        legBRot: -16,
        legBSy: 0.93,
        pauldronFRot: -6,
        pauldronBRot: -14,
        swordFRot: -22 - pulse * 10,
        swordFDx: -6 - pulse * 4,
        swordFDy: -8,
        swordBRot: -48 + pulse * 16,
        swordBDx: 4,
        swordBDy: -4,
      });
    } else if (pose === 'skill1') {
      // Gale Thrust Dash: Low forward-leaning lunge with BOTH silver swords thrusting straight ahead like twin lances!
      const p = effectProgress;
      const thrust = p < 0.2 ? p / 0.2 : Math.sin(Math.min(1, (p - 0.2) / 0.8) * Math.PI * 0.5 + Math.PI * 0.5);
      const lunge = Math.sin(p * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: -14 - lunge * 12,
        torsoDy: 16,
        torsoRot: -22 - lunge * 6,
        headRot: 14,
        capeRot: -18 - lunge * 10,
        capeSx: 1.24 + lunge * 0.12,
        scabbardRot: -14,
        legFRot: 26,
        legFSy: 0.88,
        legBRot: -28,
        legBSy: 0.88,
        pauldronFRot: -16,
        pauldronBRot: -12,
        // Both blades level forward in a piercing twin-lance thrust!
        swordFRot: -72 - thrust * 10,
        swordFDx: -16 - lunge * 14,
        swordFDy: 6,
        swordFS: 1.1,
        swordBRot: -82 - thrust * 8,
        swordBDx: -12 - lunge * 14,
        swordBDy: -2,
        swordBS: 1.08,
      });
    } else if (pose === 'skill2') {
      // Blade Dance: High-speed Tornado Whirlwind — arms flung wide horizontally spinning like a cyclone!
      const flutter = Math.sin(time * 48) * 10;
      this.drawHierarchy(ctx, {
        torsoDx: 0,
        torsoDy: 2 + Math.sin(time * 28) * 3,
        torsoRot: -6 + flutter * 0.35,
        headRot: 4,
        capeRot: -18 + flutter * 1.4,
        capeSx: 1.32,
        scabbardRot: -14,
        legFRot: 16,
        legBRot: -16,
        pauldronFRot: -14,
        pauldronBRot: -24,
        swordFRot: -76 + flutter,
        swordFDx: -14,
        swordFDy: -6,
        swordFS: 1.1,
        swordBRot: 76 - flutter,
        swordBDx: 14,
        swordBDy: -8,
        swordBS: 1.1,
      });
    } else if (pose === 'skill3') {
      // Slash Wave: Twin-Blade Horizontal Cross-Sweep!
      // 0..0.28 Windup (twist back, blades drawn wide) -> 0.28..0.72 Explosive Horizontal X-Sweep -> 0.72..1.0 Settle
      const t = effectProgress;
      let sfRot: number;
      let sbRot: number;
      let sfDx: number;
      let sbDx: number;
      let sfDy: number;
      let sbDy: number;
      let lean: number;
      if (t < 0.28) {
        const k = t / 0.28;
        const e = 1 - Math.pow(1 - k, 2);
        sfRot = 36 * e;
        sbRot = -104 * e;
        sfDx = 10 * e;
        sbDx = 14 * e;
        sfDy = -8 * e;
        sbDy = 6 * e;
        lean = 8 * e;
      } else if (t < 0.72) {
        const k = (t - 0.28) / 0.44;
        const e = 1 - Math.pow(1 - k, 3);
        sfRot = 36 - 122 * e; // sweeps horizontally across to -86°
        sbRot = -104 + 178 * e; // sweeps horizontally across opposite to +74° (X-cross!)
        sfDx = 10 - 30 * e;
        sbDx = 14 - 32 * e;
        sfDy = -8 + 14 * e;
        sbDy = 6 - 12 * e;
        lean = 8 - 26 * e;
      } else {
        const k = (t - 0.72) / 0.28;
        const rem = Math.pow(1 - k, 2);
        sfRot = -86 * rem;
        sbRot = 74 * rem;
        sfDx = -20 * rem;
        sbDx = -18 * rem;
        sfDy = 6 * rem;
        sbDy = -6 * rem;
        lean = -18 * rem;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.75,
        torsoDy: 10,
        torsoRot: lean,
        headRot: -lean * 0.55,
        capeRot: -18 + capeSway * 0.4,
        capeSx: 1.24,
        scabbardRot: -12,
        legFRot: 22,
        legFSy: 0.92,
        legBRot: -22,
        legBSy: 0.92,
        pauldronFRot: -14,
        pauldronBRot: 10,
        swordFRot: sfRot,
        swordFDx: sfDx,
        swordFDy: sfDy,
        swordFS: 1.12,
        swordBRot: sbRot,
        swordBDx: sbDx,
        swordBDy: sbDy,
        swordBS: 1.12,
      });
    }

    ctx.restore();
    return pose === 'skill1' ? 63 : 70;
  }
}
