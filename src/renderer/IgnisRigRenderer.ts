import type { HeroPoseKind } from './HeroPoseArt';

type IgnisBoneKey =
  | 'cape'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_staff'
  | 'pauldron_tome'
  | 'head'
  | 'staff_arm'
  | 'grimoire';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface IgnisFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  capeRot?: number;
  capeSx?: number;
  legFRot?: number;
  legBRot?: number;
  pauldronSRot?: number;
  pauldronTRot?: number;
  staffRot?: number;
  staffDx?: number;
  staffDy?: number;
  staffS?: number;
  tomeRot?: number;
  tomeDx?: number;
  tomeDy?: number;
  tomeS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 53.9; // 70% of 77.0
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((975 - 24) * RIG_PART_SCALE);

const BONE_SPECS: Record<IgnisBoneKey, BoneSpec> = {
  cape:           { src: 'assets/ignis_rig/cape.png',           px: 70.56,  py: 3.15,   ox: 492, oy: 358 },
  leg_front:      { src: 'assets/ignis_rig/leg_front.png',      px: 29.04,  py: 13.1,   ox: 434, oy: 704 },
  leg_back:       { src: 'assets/ignis_rig/leg_back.png',       px: 18.33,  py: 12.01,  ox: 548, oy: 704 },
  torso:          { src: 'assets/ignis_rig/torso.png',          px: 42.43,  py: 108.15, ox: 488, oy: 520 },
  pauldron_staff: { src: 'assets/ignis_rig/pauldron_staff.png', px: 19.17,  py: 35.84,  ox: 418, oy: 330 },
  pauldron_tome:  { src: 'assets/ignis_rig/pauldron_tome.png',  px: 20.1,   py: 43.4,   ox: 560, oy: 326 },
  head:           { src: 'assets/ignis_rig/head.png',           px: 46.49,  py: 76.96,  ox: 490, oy: 274 },
  staff_arm:      { src: 'assets/ignis_rig/staff_arm.png',      px: 93.32,  py: 121.42, ox: 405, oy: 385 },
  grimoire:       { src: 'assets/ignis_rig/grimoire.png',       px: 42.86,  py: 54.33,  ox: 668, oy: 505 },
};

/**
 * Spine2D-style 9-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Ignis's original high-resolution Emerald Forest Druid Archmage artwork.
 * Preserves 100% of the original painted artwork while animating floating levitation,
 * independently orbiting ancient runic grimoire, and all 6 distinct spellcasting poses!
 */
export class IgnisRigRenderer {
  private readonly images = new Map<IgnisBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IgnisBoneKey[]) {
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
    key: IgnisBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: IgnisFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (520 - 975) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 488) * RIG_PART_SCALE;
      const ry = (oy - 520) * RIG_PART_SCALE;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [capeX, capeY] = fk(492, 358);
    const [hipFX, hipFY] = fk(434, 704);
    const [hipBX, hipBY] = fk(548, 704);
    const [stX, stY] = fk(405, 385, p.staffDx ?? 0, p.staffDy ?? 0);
    const [psX, psY] = fk(418, 330);
    const [headX, headY] = fk(490, 274);
    const [ptX, ptY] = fk(560, 326);
    const [tomeX, tomeY] = fk(668, 505, p.tomeDx ?? 0, p.tomeDy ?? 0);

    const stS = p.staffS ?? 1;
    const tomeS = p.tomeS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, torsoRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0);
    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0);
    this.drawBoneAt(ctx, 'staff_arm', stX, stY, torsoRot + (p.staffRot ?? 0), stS, stS);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'pauldron_staff', psX, psY, torsoRot + (p.pauldronSRot ?? 0));
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'pauldron_tome', ptX, ptY, torsoRot + (p.pauldronTRot ?? 0));
    this.drawBoneAt(ctx, 'grimoire', tomeX, tomeY, p.tomeRot ?? 0, tomeS, tomeS);
  }

  /**
   * Renders Ignis's 9-bone articulated rig aligned strictly with his gaze direction.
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
    // Native artwork faces viewer's LEFT (gaze, boots & druid staff point LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Ignis naturally faces & casts RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.4) * 2.2;
    const capeSway = Math.sin(time * (isMoving ? 8.5 : 3.0)) * (isMoving ? 6.5 : 2.4);
    const tomeFloatY = Math.sin(time * 4.2 + 0.8) * 6.5;
    const tomeTilt = Math.cos(time * 3.1) * 4.5;

    if (pose === 'idle') {
      const glide = isMoving ? Math.sin(walkPhase) : 0;
      const bodyBob = isMoving ? -Math.abs(glide) * 4.0 + breath : breath;

      this.drawHierarchy(ctx, {
        torsoDy: bodyBob,
        torsoRot: isMoving ? -6 : 0,
        headRot: isMoving ? 5 : breath * 0.4,
        capeRot: capeSway - (isMoving ? 9 : 0),
        capeSx: isMoving ? 1.08 : 1,
        legFRot: isMoving ? 12 + glide * 10 : 0,
        legBRot: isMoving ? 10 - glide * 10 : 0,
        pauldronSRot: -glide * 3,
        pauldronTRot: glide * 3,
        staffRot: isMoving ? -10 - glide * 5 : breath * 0.8,
        tomeRot: tomeTilt - (isMoving ? 8 : 0),
        tomeDx: isMoving ? 8 : 0,
        tomeDy: tomeFloatY,
      });
    } else if (pose === 'attack') {
      // Forward gaze-direction spell cast: emerald staff thrusts forward aiming at target!
      const thrust = Math.sin(Math.min(1, effectProgress * 1.25) * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: -6 * thrust,
        torsoDy: -2,
        torsoRot: -6 * thrust,
        headRot: 4 * thrust,
        capeRot: -8 * thrust + capeSway * 0.5,
        capeSx: 1 + 0.06 * thrust,
        legFRot: 8 * thrust,
        legBRot: -8 * thrust,
        pauldronSRot: -10 * thrust,
        pauldronTRot: 4 * thrust,
        staffRot: -44 * thrust,
        staffDx: -10 * thrust,
        staffDy: -8 * thrust,
        staffS: 1 + 0.04 * thrust,
        tomeRot: -12 * thrust + tomeTilt * 0.5,
        tomeDx: -16 * thrust,
        tomeDy: tomeFloatY - 18 * thrust,
        tomeS: 1 + 0.05 * thrust,
      });
    } else if (pose === 'passive') {
      // Arcane Surge: Serene floating resonance — Ancient Runic Grimoire rises high glowing!
      const surge = 0.72 + Math.sin(time * 5.5) * 0.28;
      this.drawHierarchy(ctx, {
        torsoDy: -12 - surge * 4,
        torsoRot: 3,
        headRot: 4,
        capeRot: -4 + capeSway * 0.5,
        capeSx: 1.1,
        legFRot: -4,
        legBRot: 6,
        pauldronSRot: 4,
        pauldronTRot: -8,
        staffRot: 8,
        staffDx: 4,
        staffDy: -8,
        tomeRot: -14 + Math.sin(time * 6) * 6,
        tomeDx: -4,
        tomeDy: -48 - surge * 10,
        tomeS: 1.1,
      });
    } else if (pose === 'skill1') {
      // Chain Lightning: Aggressive forward staff lance aimed dead-level straight ahead!
      const pulse = Math.sin(effectProgress * Math.PI);
      const jitter = Math.sin(time * 42) * 2.5 * pulse;
      this.drawHierarchy(ctx, {
        torsoDx: -10,
        torsoDy: 4,
        torsoRot: -12,
        headRot: 8,
        capeRot: -16 + capeSway * 0.4,
        capeSx: 1.14,
        legFRot: 16,
        legBRot: -16,
        pauldronSRot: -14,
        pauldronTRot: -6,
        staffRot: -62 + jitter,
        staffDx: -16,
        staffDy: -12,
        staffS: 1.06,
        tomeRot: -22 - jitter,
        tomeDx: -26,
        tomeDy: -26 + tomeFloatY * 0.5,
        tomeS: 1.06,
      });
    } else if (pose === 'skill2') {
      // Meteor Strike: Skyward summoning! Staff hoisted high toward heavens & grimoire floating overhead!
      const lift = Math.sin(Math.min(1, effectProgress * 1.15) * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: 4,
        torsoDy: -10 - lift * 6,
        torsoRot: 10,
        headRot: 14,
        capeRot: -10 + capeSway * 0.5,
        capeSx: 1.12,
        legFRot: -8,
        legBRot: 10,
        pauldronSRot: 16,
        pauldronTRot: -10,
        staffRot: 24 + lift * 6,
        staffDx: 8,
        staffDy: -34 - lift * 8,
        staffS: 1.06,
        tomeRot: 18 + Math.sin(time * 8) * 6,
        tomeDx: -8,
        tomeDy: -64 - lift * 10,
        tomeS: 1.12,
      });
    } else if (pose === 'skill3') {
      // Arcane Nova: Full-power levitation burst — cloak flared wide, staff & grimoire flung open!
      const burst = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDy: -22 - burst * 8,
        torsoRot: -2,
        headRot: 6,
        capeRot: -12 + capeSway * 0.4,
        capeSx: 1.2 + burst * 0.08,
        legFRot: 12,
        legBRot: -12,
        pauldronSRot: -14,
        pauldronTRot: -14,
        staffRot: -38 - burst * 8,
        staffDx: -18 - burst * 6,
        staffDy: -20,
        staffS: 1.08,
        tomeRot: -18 - burst * 8,
        tomeDx: 22 + burst * 8,
        tomeDy: -44 - burst * 8,
        tomeS: 1.14,
      });
    }

    ctx.restore();
    return pose === 'skill3' ? 79 : 72;
  }
}
