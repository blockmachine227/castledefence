import type { HeroPoseKind } from './HeroPoseArt';

type MordredBoneKey =
  | 'cape'
  | 'steed_tail'
  | 'steed_leg_fl'
  | 'steed_leg_bl'
  | 'steed_body'
  | 'steed_leg_fr'
  | 'steed_leg_br'
  | 'steed_head'
  | 'rider_torso'
  | 'rider_head'
  | 'scythe_arm';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface MordredFKPose {
  steedDx?: number;
  steedDy?: number;
  steedRot?: number;
  steedHeadRot?: number;
  tailRot?: number;
  legFLRot?: number;
  legFRRot?: number;
  legBLRot?: number;
  legBRRot?: number;
  riderRot?: number;
  riderHeadRot?: number;
  capeRot?: number;
  capeSx?: number;
  scytheRot?: number;
  scytheDx?: number;
  scytheDy?: number;
  scytheS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 72.87; // 70% of 104.1
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((982 - 22) * RIG_PART_SCALE);

const BONE_SPECS: Record<MordredBoneKey, BoneSpec> = {
  cape:         { src: 'assets/mordred_rig/cape.png',         px: 12.6,   py: 9.45,   ox: 575, oy: 360 },
  steed_tail:   { src: 'assets/mordred_rig/steed_tail.png',   px: 10.15,  py: 12.6,   ox: 715, oy: 550 },
  steed_leg_fl: { src: 'assets/mordred_rig/steed_leg_fl.png', px: 35.7,   py: 10.5,   ox: 218, oy: 678 },
  steed_leg_bl: { src: 'assets/mordred_rig/steed_leg_bl.png', px: 31.15,  py: 6.65,   ox: 525, oy: 725 },
  steed_body:   { src: 'assets/mordred_rig/steed_body.png',   px: 105.35, py: 68.95,  ox: 475, oy: 620 },
  steed_leg_fr: { src: 'assets/mordred_rig/steed_leg_fr.png', px: 50.05,  py: 8.05,   ox: 342, oy: 685 },
  steed_leg_br: { src: 'assets/mordred_rig/steed_leg_br.png', px: 26.6,   py: 12.6,   ox: 675, oy: 705 },
  steed_head:   { src: 'assets/mordred_rig/steed_head.png',   px: 74.9,   py: 115.85, ox: 265, oy: 480 },
  rider_torso:  { src: 'assets/mordred_rig/rider_torso.png',  px: 62.65,  py: 105.7,  ox: 485, oy: 445 },
  rider_head:   { src: 'assets/mordred_rig/rider_head.png',   px: 35.0,   py: 75.25,  ox: 492, oy: 238 },
  scythe_arm:   { src: 'assets/mordred_rig/scythe_arm.png',   px: 14.7,   py: 98.35,  ox: 618, oy: 345 },
};

/**
 * Spine2D-style 11-bone Two-Tier Hierarchical Forward-Kinematics Cavalry Rig Renderer
 * built directly from Mordred's original high-resolution Mounted Nightmare Death Knight artwork.
 * Animates authentic 4-leg nightmare steed galloping, rearing skyward, and gaze-direction
 * chained soul-scythe sweeps while keeping Mordred's flaming skull face 100% unobstructed!
 */
export class MordredRigRenderer {
  private readonly images = new Map<MordredBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as MordredBoneKey[]) {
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
    key: MordredBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: MordredFKPose): void {
    const steedDx = p.steedDx ?? 0;
    const steedDy = p.steedDy ?? 0;
    const steedRot = p.steedRot ?? 0;

    const sWx = steedDx;
    const sWy = (620 - 975) * RIG_PART_SCALE + steedDy;
    const sRad = (steedRot * Math.PI) / 180;
    const cs = Math.cos(sRad);
    const ss = Math.sin(sRad);

    const fkSteed = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 475) * RIG_PART_SCALE;
      const ry = (oy - 620) * RIG_PART_SCALE;
      return [sWx + rx * cs - ry * ss + edx, sWy + rx * ss + ry * cs + edy];
    };

    const [rWx, rWy] = fkSteed(485, 445);
    const totalRRot = steedRot + (p.riderRot ?? 0);
    const rRad = (totalRRot * Math.PI) / 180;
    const cr = Math.cos(rRad);
    const sr = Math.sin(rRad);

    const fkRider = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 485) * RIG_PART_SCALE;
      const ry = (oy - 445) * RIG_PART_SCALE;
      return [rWx + rx * cr - ry * sr + edx, rWy + rx * sr + ry * cr + edy];
    };

    const [capeX, capeY] = fkRider(575, 360);
    const [tailX, tailY] = fkSteed(715, 550);
    const [flX, flY] = fkSteed(218, 678);
    const [blX, blY] = fkSteed(525, 725);
    const [frX, frY] = fkSteed(342, 685);
    const [brX, brY] = fkSteed(675, 705);
    const [shX, shY] = fkSteed(265, 480);
    const [rhX, rhY] = fkRider(492, 238);
    const [scX, scY] = fkRider(618, 345, p.scytheDx ?? 0, p.scytheDy ?? 0);
    const scS = p.scytheS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, totalRRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'steed_tail', tailX, tailY, steedRot + (p.tailRot ?? 0));
    this.drawBoneAt(ctx, 'steed_leg_fl', flX, flY, steedRot + (p.legFLRot ?? 0));
    this.drawBoneAt(ctx, 'steed_leg_bl', blX, blY, steedRot + (p.legBLRot ?? 0));
    this.drawBoneAt(ctx, 'steed_body', sWx, sWy, steedRot);
    this.drawBoneAt(ctx, 'steed_leg_fr', frX, frY, steedRot + (p.legFRRot ?? 0));
    this.drawBoneAt(ctx, 'steed_leg_br', brX, brY, steedRot + (p.legBRRot ?? 0));
    this.drawBoneAt(ctx, 'steed_head', shX, shY, steedRot + (p.steedHeadRot ?? 0));
    this.drawBoneAt(ctx, 'rider_torso', rWx, rWy, totalRRot);
    // Scythe drawn cleanly behind flaming skull head so Mordred's face is NEVER occluded!
    this.drawBoneAt(ctx, 'scythe_arm', scX, scY, totalRRot + (p.scytheRot ?? 0), scS, scS);
    this.drawBoneAt(ctx, 'rider_head', rhX, rhY, totalRRot + (p.riderHeadRot ?? 0));
  }

  /**
   * Renders Mordred & his Nightmare Steed aligned strictly with his gaze direction.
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
    // Native artwork faces viewer's LEFT (nightmare steed & Mordred gaze LEFT).
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Mordred gallops & reaps RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.0) * 2.2;
    const capeSway = Math.sin(time * (isMoving ? 10.5 : 3.4)) * (isMoving ? 9.0 : 3.2);
    const tailWhip = Math.sin(time * (isMoving ? 11.5 : 4.2)) * (isMoving ? 14.0 : 5.5);

    if (pose === 'idle') {
      // Authentic 4-beat nightmare cavalry gallop when moving!
      const gF = isMoving ? Math.sin(walkPhase * 1.25) : 0;
      const gB = isMoving ? Math.sin(walkPhase * 1.25 + 2.2) : 0;
      const gallopRock = isMoving ? Math.cos(walkPhase * 1.25) * 6.5 : 0;
      const bodyBob = isMoving ? -Math.abs(gF) * 9.0 : breath;

      this.drawHierarchy(ctx, {
        steedDy: bodyBob,
        steedRot: gallopRock,
        steedHeadRot: isMoving ? -gallopRock * 0.9 - 4 : Math.sin(time * 2.4) * 3.0,
        tailRot: tailWhip - (isMoving ? 14 : 0),
        legFLRot: isMoving ? gF * 28 + 10 : Math.sin(time * 2.4) * 4,
        legFRRot: isMoving ? -gF * 24 + 4 : 0,
        legBLRot: isMoving ? gB * 24 : 0,
        legBRRot: isMoving ? -gB * 26 : 0,
        riderRot: isMoving ? -8 - gallopRock * 0.4 : 0,
        riderHeadRot: isMoving ? 6 : breath * 0.4,
        capeRot: capeSway - (isMoving ? 12 : 0),
        capeSx: isMoving ? 1.12 : 1,
        scytheRot: isMoving ? -14 - gF * 8 : breath * 0.8,
      });
    } else if (pose === 'attack') {
      // Gaze-direction overhead-forward scythe cleave!
      // Windup (0..0.24): cocks back slightly (+12°), then sweeps overhead-forward (-88°) ahead of steed!
      const t = effectProgress;
      let scRot: number;
      let rLean: number;
      if (t < 0.24) {
        const k = t / 0.24;
        scRot = 12 * k;
        rLean = 6 * k;
      } else {
        const k = Math.min(1, (t - 0.24) / 0.5);
        const ease = 1 - Math.pow(1 - k, 3);
        scRot = 12 - 100 * ease; // +12° -> -88° sweeping overhead-forward cleanly!
        rLean = 6 - 20 * ease;
      }

      this.drawHierarchy(ctx, {
        steedDx: -6,
        steedDy: -2,
        steedRot: 4,
        steedHeadRot: -8,
        tailRot: -12 + tailWhip * 0.5,
        legFLRot: 18,
        legFRRot: 8,
        legBLRot: -8,
        legBRRot: -10,
        riderRot: rLean,
        riderHeadRot: -rLean * 0.65,
        capeRot: -14 + capeSway * 0.4,
        capeSx: 1.1,
        scytheRot: scRot,
        scytheDx: -8,
        scytheDy: -20,
        scytheS: 1.06,
      });
    } else if (pose === 'passive') {
      // Soul Harvest: Nightmare steed rears slightly while Mordred raises chained scythe draining green souls!
      const pulse = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        steedDx: 2,
        steedDy: -8 - pulse * 6,
        steedRot: 10 + pulse * 5,
        steedHeadRot: 8,
        tailRot: -16 + tailWhip * 0.5,
        legFLRot: 24 + pulse * 8,
        legFRRot: 16 + pulse * 6,
        legBLRot: -14,
        legBRRot: -16,
        riderRot: -4,
        riderHeadRot: 6,
        capeRot: -12 + capeSway * 0.4,
        capeSx: 1.16,
        scytheRot: -44 - pulse * 10,
        scytheDx: -4,
        scytheDy: -16,
        scytheS: 1.06,
      });
    } else if (pose === 'skill1') {
      // Reaper Charge: Full furious low cavalry gallop with scythe sweeping low-forward slicing path!
      const gallop = Math.sin(effectProgress * Math.PI * 3);
      this.drawHierarchy(ctx, {
        steedDx: -14,
        steedDy: 4 - Math.abs(gallop) * 5,
        steedRot: -8 + gallop * 3,
        steedHeadRot: -14,
        tailRot: -28 + gallop * 8,
        legFLRot: 32 + gallop * 14,
        legFRRot: 22 - gallop * 12,
        legBLRot: -24 - gallop * 12,
        legBRRot: -28 + gallop * 14,
        riderRot: -16,
        riderHeadRot: 14,
        capeRot: -22 + capeSway * 0.4,
        capeSx: 1.22,
        scytheRot: -104,
        scytheDx: -12,
        scytheDy: 12,
        scytheS: 1.08,
      });
    } else if (pose === 'skill2') {
      // Soul Scythe: Huge 360° reaping arc — windup -> thunderous overhead-forward execution sweep!
      const t = effectProgress;
      const ease = 1 - Math.pow(1 - Math.min(1, t * 1.4), 3);
      const scRot = 18 - 114 * ease; // +18° -> -96° massive reap!
      this.drawHierarchy(ctx, {
        steedDx: -8,
        steedDy: 4,
        steedRot: -4,
        steedHeadRot: -10,
        tailRot: -22 + tailWhip * 0.4,
        legFLRot: 22,
        legFRRot: -12,
        legBLRot: 14,
        legBRRot: -18,
        riderRot: -18,
        riderHeadRot: 16,
        capeRot: -18 + capeSway * 0.4,
        capeSx: 1.2,
        scytheRot: scRot,
        scytheDx: -18,
        scytheDy: -24,
        scytheS: 1.12,
      });
    } else if (pose === 'skill3') {
      // Hellgate Stampede: ICONIC FULL REARING NIGHTMARE STEED summoning Hellgate from below!
      const rear = Math.sin(Math.min(1, effectProgress * 1.2) * Math.PI);
      this.drawHierarchy(ctx, {
        steedDx: 4,
        steedDy: -16 - rear * 10,
        steedRot: 18 + rear * 8,
        steedHeadRot: 12 + rear * 4,
        tailRot: -24 + tailWhip * 0.5,
        legFLRot: 32 + rear * 12,
        legFRRot: 28 + rear * 10,
        legBLRot: -20,
        legBRRot: -22,
        riderRot: -12,
        riderHeadRot: 8,
        capeRot: -18 + capeSway * 0.4,
        capeSx: 1.24,
        scytheRot: -58 - rear * 12,
        scytheDx: -8,
        scytheDy: -22 - rear * 6,
        scytheS: 1.12,
      });
    }

    ctx.restore();
    return pose === 'skill3' ? 100 : 92;
  }
}
