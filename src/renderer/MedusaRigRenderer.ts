import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type MedusaBoneKey = 'tail' | 'skirt_legs' | 'torso' | 'head' | 'arm_bow' | 'arm_left';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 132;
const SOURCE_CHAR_HEIGHT = 434; // 439 - 5
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 439;

const BONE_SPECS: Record<MedusaBoneKey, BoneSpec> = {
  head:       { src: 'assets/medusa_rig/head.png',       px: 95,  py: 103, ox: 160, oy: 108 },
  torso:      { src: 'assets/medusa_rig/torso.png',      px: 43,  py: 100, ox: 158, oy: 198 },
  skirt_legs: { src: 'assets/medusa_rig/skirt_legs.png', px: 88,  py: 15,  ox: 158, oy: 205 },
  tail:       { src: 'assets/medusa_rig/tail.png',       px: 138, py: 20,  ox: 158, oy: 265 },
  arm_bow:    { src: 'assets/medusa_rig/arm_bow.png',    px: 104, py: 36,  ox: 122, oy: 128 },
  arm_left:   { src: 'assets/medusa_rig/arm_left.png',   px: 8,   py: 13,  ox: 198, oy: 128 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 6-Bone Hierarchical Forward-Kinematics skeletal rig renderer built
 * directly from Medusa's high-resolution artwork (`boss_medusa.png`).
 */
export class MedusaRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<MedusaBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as MedusaBoneKey[]) {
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
    key: MedusaBoneKey,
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
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(
      getFilteredSprite(img, this.filterMode),
      -spec.px * RIG_WORLD_SCALE,
      -spec.py * RIG_WORLD_SCALE,
      img.naturalWidth * RIG_WORLD_SCALE,
      img.naturalHeight * RIG_WORLD_SCALE,
    );
    ctx.restore();
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.48) : 0;
    const isSkillWindup = enemy.bossSkillWindup > 0;

    const breath = Math.sin(time * 2.8);
    let torsoDx = 0;
    let torsoDy = breath * 1.4;
    let torsoRot = 0;
    let headRot = Math.sin(time * 2.2) * 2.5;
    let skirtRot = 0;
    let tailRot = Math.sin(time * 3.1) * 5;
    let tailSx = 1;
    let armBowRot = breath * 2;
    let armLeftRot = -breath * 2;

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      torsoDy = -4 * wp;
      torsoRot = -8 * wp;
      headRot = -12 * wp + Math.sin(time * 18) * 3;
      armBowRot = -26 * wp;
      armLeftRot = 28 * wp;
      tailRot = Math.sin(time * 12) * 10;
    } else if (isAttacking) {
      // Bow Draw (0..0.38) -> Release Shot Recoil (0.38..0.75) -> Recovery (0.75..1.0)
      if (atkP < 0.38) {
        const k = atkP / 0.38;
        torsoDx = -3 * k;
        torsoRot = -10 * k;
        headRot = 4 * k;
        armBowRot = lerp(0, 52, k); // Raise golden bow forward!
        armLeftRot = lerp(0, -68, k); // Draw bowstring back!
        tailRot = -8 * k;
      } else if (atkP < 0.75) {
        const k = (atkP - 0.38) / 0.37;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-3, 4, e);
        torsoRot = lerp(-10, 8, e);
        headRot = lerp(4, -4, e);
        armBowRot = lerp(52, 22, e);
        armLeftRot = lerp(-68, 22, e); // Release recoil!
        tailRot = lerp(-8, 10, e);
      } else {
        const k = (atkP - 0.75) / 0.25;
        torsoDx = lerp(4, 0, k);
        torsoRot = lerp(8, 0, k);
        armBowRot = lerp(22, 0, k);
        armLeftRot = lerp(22, 0, k);
        tailRot = lerp(10, 0, k);
      }
    } else if (isMoving) {
      // Serpentine slither + graceful glide
      const slither = Math.sin(anim.walkPhase * 1.25);
      const stride = Math.cos(anim.walkPhase * 1.25);
      torsoDy = -Math.abs(slither) * 2.8;
      torsoRot = 5 + slither * 3.5;
      headRot = -3 + stride * 2.5;
      skirtRot = slither * 5;
      tailRot = slither * 15;
      tailSx = 1 + stride * 0.08;
      armBowRot = -6 + stride * 8;
      armLeftRot = 8 - stride * 10;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: MedusaBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Serpentine Tail (behind body)
    const tl = toLocal('tail');
    this.drawBoneAt(ctx, 'tail', rootX + tl.dx, rootY + tl.dy, tailRot, tailSx, 1);

    // 2. Skirt & Legs
    const sk = toLocal('skirt_legs');
    this.drawBoneAt(ctx, 'skirt_legs', rootX + sk.dx, rootY + sk.dy, skirtRot, 1, 1);

    // 3. Upper Body Hierarchy (Torso -> Head -> Arms)
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    const aB = toLocal('arm_bow');
    this.drawBoneAt(ctx, 'arm_bow', aB.dx, aB.dy, armBowRot, 1, 1);

    const aL = toLocal('arm_left');
    this.drawBoneAt(ctx, 'arm_left', aL.dx, aL.dy, armLeftRot, 1, 1);

    // Bowstring & Petrifying Gaze glow during attack / skill windup
    if (isSkillWindup) {
      ctx.fillStyle = 'rgba(110, 231, 183, 0.72)';
      ctx.beginPath();
      ctx.arc(hd.dx, hd.dy - 14, 10 + Math.sin(time * 22) * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
