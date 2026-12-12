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

interface SylviaFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  capeRot?: number;
  capeSx?: number;
  quiverRot?: number;
  legFRot?: number;
  legFSy?: number;
  legFDx?: number;
  legBRot?: number;
  legBSy?: number;
  legBDx?: number;
  pauldronBowRot?: number;
  pauldronDrawRot?: number;
  bowArmRot?: number;
  bowArmDx?: number;
  bowArmDy?: number;
  bowArmS?: number;
  drawArmRot?: number;
  drawArmDx?: number;
  drawArmDy?: number;
}

const TARGET_HEIGHT_PX = 56;
const SOURCE_CHAR_HEIGHT = 490;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 510;
const TORSO_OX = 245;
const TORSO_OY = 250;

const BONE_SPECS: Record<SylviaBoneKey, BoneSpec> = {
  cape:          { src: 'assets/sylvia_rig/cape.png',          px: 160, py: 25,  ox: 255, oy: 145 },
  quiver:        { src: 'assets/sylvia_rig/quiver.png',        px: 30,  py: 89,  ox: 305, oy: 115 },
  leg_front:     { src: 'assets/sylvia_rig/leg_front.png',     px: 70,  py: 20,  ox: 205, oy: 345 },
  leg_back:      { src: 'assets/sylvia_rig/leg_back.png',      px: 47,  py: 20,  ox: 295, oy: 345 },
  torso:         { src: 'assets/sylvia_rig/torso.png',         px: 80,  py: 135, ox: 245, oy: 250 },
  pauldron_bow:  { src: 'assets/sylvia_rig/pauldron_bow.png',  px: 35,  py: 33,  ox: 190, oy: 145 },
  pauldron_draw: { src: 'assets/sylvia_rig/pauldron_draw.png', px: 42,  py: 33,  ox: 310, oy: 145 },
  head:          { src: 'assets/sylvia_rig/head.png',          px: 63,  py: 107, ox: 245, oy: 118 },
  bow_arm:       { src: 'assets/sylvia_rig/bow_arm.png',       px: 145, py: 160, ox: 188, oy: 185 },
  draw_arm:      { src: 'assets/sylvia_rig/draw_arm.png',      px: 35,  py: 20,  ox: 320, oy: 195 },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Spine2D-style 10-bone Hierarchical Forward-Kinematics skeletal rig renderer built
 * directly from Sylvia's high-resolution Cobalt-Blue & Crimson Archer PNG artwork.
 * Preserves 100% of the original painted artwork with zero joint detachment!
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

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    key: SylviaBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: SylviaFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = TORSO_OY - GROUND_Y + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - TORSO_OX;
      const ry = oy - TORSO_OY;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [capeX, capeY] = fk(BONE_SPECS.cape.ox, BONE_SPECS.cape.oy);
    const [quivX, quivY] = fk(BONE_SPECS.quiver.ox, BONE_SPECS.quiver.oy);
    const [hipFX, hipFY] = fk(BONE_SPECS.leg_front.ox, BONE_SPECS.leg_front.oy, p.legFDx ?? 0, 0);
    const [hipBX, hipBY] = fk(BONE_SPECS.leg_back.ox, BONE_SPECS.leg_back.oy, p.legBDx ?? 0, 0);
    const [baX, baY] = fk(BONE_SPECS.bow_arm.ox, BONE_SPECS.bow_arm.oy, p.bowArmDx ?? 0, p.bowArmDy ?? 0);
    const [pbX, pbY] = fk(BONE_SPECS.pauldron_bow.ox, BONE_SPECS.pauldron_bow.oy);
    const [headX, headY] = fk(BONE_SPECS.head.ox, BONE_SPECS.head.oy);
    const [daX, daY] = fk(BONE_SPECS.draw_arm.ox, BONE_SPECS.draw_arm.oy, p.drawArmDx ?? 0, p.drawArmDy ?? 0);
    const [pdX, pdY] = fk(BONE_SPECS.pauldron_draw.ox, BONE_SPECS.pauldron_draw.oy);

    const baS = p.bowArmS ?? 1;

    this.drawBoneAt(ctx, 'cape', capeX, capeY, torsoRot + (p.capeRot ?? 0), p.capeSx ?? 1, 1);
    this.drawBoneAt(ctx, 'quiver', quivX, quivY, torsoRot + (p.quiverRot ?? 0));
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0, 1, p.legFSy ?? 1);
    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0, 1, p.legBSy ?? 1);
    this.drawBoneAt(ctx, 'bow_arm', baX, baY, torsoRot + (p.bowArmRot ?? 0), baS, baS);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'pauldron_bow', pbX, pbY, torsoRot + (p.pauldronBowRot ?? 0));
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'draw_arm', daX, daY, torsoRot + (p.drawArmRot ?? 0));
    this.drawBoneAt(ctx, 'pauldron_draw', pdX, pdY, torsoRot + (p.pauldronDrawRot ?? 0));
  }

  /**
   * Renders Sylvia's 10-bone hierarchical PNG rig aligned strictly with her gaze/firing direction.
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
    // Original artwork faces viewer's LEFT; mirror horizontally once so Sylvia aims RIGHT (+X).
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.6) * 3.2;
    const capeSway = Math.sin(time * (isMoving ? 10.0 : 3.4)) * (isMoving ? 8.0 : 2.6);

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 20;
      const bodyBob = isMoving ? -Math.abs(stride) * 12.0 : breath;

      this.drawHierarchy(ctx, {
        torsoDx: isMoving ? -stride * 4.5 : 0,
        torsoDy: bodyBob,
        torsoRot: isMoving ? -4 + stride * 2.5 : 0,
        headRot: isMoving ? 3 : breath * 0.25,
        capeRot: capeSway - (isMoving ? 8 : 0),
        capeSx: isMoving ? 1.08 : 1,
        quiverRot: -stride * 3.5,
        legFRot: legRot,
        legFDx: -stride * 7,
        legBRot: -legRot,
        legBDx: stride * 7,
        pauldronBowRot: -stride * 3,
        pauldronDrawRot: stride * 3,
        bowArmRot: -stride * 6 + breath * 0.3,
        drawArmRot: stride * 12,
      });
    } else if (pose === 'attack') {
      // 3-Stage Marksman Draw -> Release Recoil -> Follow-Through
      const t = effectProgress;
      let torsoRot: number;
      let bowArmRot: number;
      let bowArmDx: number;
      let bowArmDy: number;
      let drawArmRot: number;
      let drawArmDx: number;
      let capeRot: number;

      if (t < 0.28) {
        const k = Math.sin((t / 0.28) * Math.PI * 0.5);
        torsoRot = lerp(0, 4, k);
        bowArmRot = lerp(0, 18, k);
        bowArmDx = lerp(0, -18, k);
        bowArmDy = lerp(0, -26, k);
        drawArmRot = lerp(0, 76, k);
        drawArmDx = lerp(0, -24, k);
        capeRot = lerp(0, -4, k);
      } else if (t < 0.68) {
        const k = Math.sin(((t - 0.28) / 0.40) * Math.PI * 0.5);
        torsoRot = lerp(4, -5, k);
        bowArmRot = lerp(18, 12, k);
        bowArmDx = lerp(-18, -8, k);
        bowArmDy = lerp(-26, -32, k);
        drawArmRot = lerp(76, 44, k);
        drawArmDx = lerp(-24, -8, k);
        capeRot = lerp(-4, -12, k);
      } else {
        const k = (t - 0.68) / 0.32;
        torsoRot = lerp(-5, 0, k);
        bowArmRot = lerp(12, 0, k);
        bowArmDx = lerp(-8, 0, k);
        bowArmDy = lerp(-32, 0, k);
        drawArmRot = lerp(44, 0, k);
        drawArmDx = lerp(-8, 0, k);
        capeRot = lerp(-12, 0, k);
      }

      this.drawHierarchy(ctx, {
        torsoDx: -4,
        torsoDy: 4,
        torsoRot,
        headRot: -torsoRot * 0.5,
        capeRot: capeRot + capeSway * 0.4,
        quiverRot: -3,
        legFRot: 12,
        legFDx: -10,
        legBRot: -10,
        legBDx: 10,
        pauldronBowRot: 10,
        pauldronDrawRot: -10,
        bowArmRot,
        bowArmDx,
        bowArmDy,
        drawArmRot,
        drawArmDx,
        drawArmDy: -18,
      });
    } else if (pose === 'passive') {
      // Wind Focus: draw hand reaches back-up onto quiver arrows for rapid reload
      const reach = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: -4,
        torsoDy: 4,
        torsoRot: -3,
        headRot: -2,
        capeRot: -4 + capeSway * 0.5,
        quiverRot: 5,
        legFRot: 8,
        legFDx: -8,
        legBRot: -8,
        legBDx: 8,
        pauldronBowRot: 6,
        pauldronDrawRot: -18,
        bowArmRot: 14,
        bowArmDx: -14,
        bowArmDy: -18 + breath * 0.3,
        drawArmRot: -140 - reach * 14,
        drawArmDx: -8,
        drawArmDy: -36 - reach * 8,
      });
    } else if (pose === 'skill1') {
      // Arrow Rain: Half-kneel aiming warbow steeply skyward with 3-shot pluck pulse
      const pluck = Math.abs(Math.sin(effectProgress * Math.PI * 3)) * 12;
      this.drawHierarchy(ctx, {
        torsoDx: 6,
        torsoDy: 28,
        torsoRot: 10,
        headRot: 6,
        capeRot: -10 + capeSway * 0.4,
        quiverRot: 6,
        legFRot: 22,
        legFDx: -18,
        legFSy: 0.88,
        legBRot: -20,
        legBDx: 18,
        legBSy: 0.88,
        pauldronBowRot: 18,
        pauldronDrawRot: -4,
        bowArmRot: 44,
        bowArmDx: -8,
        bowArmDy: -26 - pluck * 0.4,
        drawArmRot: 76 - pluck,
        drawArmDx: -32 + pluck,
        drawArmDy: 4,
      });
    } else if (pose === 'skill2') {
      // Piercing Shot: Low braced sniper charge (t < 0.45) -> heavy horizontal release recoil
      const kick = effectProgress > 0.45 ? Math.sin(((effectProgress - 0.45) / 0.55) * Math.PI) * 24 : 0;
      this.drawHierarchy(ctx, {
        torsoDx: -14 + kick * 0.45,
        torsoDy: 18,
        torsoRot: -10 + kick * 0.4,
        headRot: 2,
        capeRot: -12 - kick * 0.4,
        quiverRot: -6,
        legFRot: 22,
        legFDx: -24,
        legFSy: 0.92,
        legBRot: -20,
        legBDx: 24,
        legBSy: 0.92,
        pauldronBowRot: 16,
        pauldronDrawRot: -12,
        bowArmRot: 22 - kick * 0.2,
        bowArmDx: -32 + kick,
        bowArmDy: -18,
        bowArmS: 1.06,
        drawArmRot: 82 - kick * 1.1,
        drawArmDx: -38 + kick * 1.2,
        drawArmDy: -10,
      });
    } else if (pose === 'skill3') {
      // Tempest Volley: Wide dynamic sweeping volley with crimson cloak flared wide
      const sweep = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDx: -8,
        torsoDy: -6,
        torsoRot: -5,
        headRot: 6,
        capeRot: -14 - sweep * 6,
        capeSx: 1.16,
        quiverRot: -4,
        legFRot: 16,
        legFDx: -18,
        legBRot: -14,
        legBDx: 18,
        pauldronBowRot: 18,
        pauldronDrawRot: -14,
        bowArmRot: 32 - sweep * 8,
        bowArmDx: -26,
        bowArmDy: -36,
        bowArmS: 1.06,
        drawArmRot: -40 - sweep * 14,
        drawArmDx: 18 + sweep * 10,
        drawArmDy: -18,
      });
    }

    ctx.restore();
    return pose === 'skill1' ? 62 : 68;
  }
}
