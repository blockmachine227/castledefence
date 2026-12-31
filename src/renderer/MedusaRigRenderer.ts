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

const TARGET_HEIGHT_PX = 138;
const SOURCE_CHAR_HEIGHT = 479;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 489;

const BONE_SPECS: Record<MedusaBoneKey, BoneSpec> = {
  head:       { src: 'assets/medusa_rig/head.png',       px: 88,  py: 104, ox: 139, oy: 135 },
  torso:      { src: 'assets/medusa_rig/torso.png',      px: 154, py: 220, ox: 154, oy: 220 },
  skirt_legs: { src: 'assets/medusa_rig/skirt_legs.png', px: 124, py: 27,  ox: 147, oy: 269 },
  tail:       { src: 'assets/medusa_rig/tail.png',       px: 164, py: 27,  ox: 170, oy: 339 },
  arm_bow:    { src: 'assets/medusa_rig/arm_bow.png',    px: 21,  py: 158, ox: 201, oy: 160 },
  arm_left:   { src: 'assets/medusa_rig/arm_left.png',   px: 123, py: 48,  ox: 131, oy: 160 },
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
      // Right-facing art: negative rotDeg lifts bow arm upward, positive tilts downward
      if (atkP < 0.38) {
        const k = Math.sin((atkP / 0.38) * Math.PI * 0.5);
        torsoDx = -3.5 * k;
        torsoRot = -7 * k;
        headRot = 2 * k;
        armBowRot = lerp(0, -14, k); // Raise golden bow slightly to aim level
        armLeftRot = lerp(0, 16, k); // Pull venom arrow string hand back cleanly
        tailRot = -8 * k;
      } else if (atkP < 0.75) {
        const k = (atkP - 0.38) / 0.37;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-3.5, 4, e);
        torsoRot = lerp(-7, 6, e);
        headRot = lerp(2, -3, e);
        armBowRot = lerp(-14, -22, e); // Slight upward recoil on release
        armLeftRot = lerp(16, -20, e); // Release snap follow-through
        tailRot = lerp(-8, 10, e);
      } else {
        const t = (atkP - 0.75) / 0.25;
        const k = t * t * (3 - 2 * t);
        torsoDx = lerp(4, 0, k);
        torsoRot = lerp(6, 0, k);
        headRot = lerp(-3, 0, k);
        armBowRot = lerp(-22, 0, k);
        armLeftRot = lerp(-20, 0, k);
        tailRot = lerp(10, 0, k);
      }
    } else if (isMoving) {
      // Serpentine slither + graceful glide
      const slither = Math.sin(anim.walkPhase * 1.25);
      const stride = Math.cos(anim.walkPhase * 1.25);
      torsoDy = -Math.abs(slither) * 2.8;
      torsoRot = 4 + slither * 3.5;
      headRot = -2.5 + stride * 2.5;
      skirtRot = slither * 5;
      tailRot = slither * 15;
      tailSx = 1 + stride * 0.08;
      armBowRot = -4 + stride * 6;
      armLeftRot = 6 - stride * 8;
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

    // Emerald venom arrow release flare VFX right around the arrowhead on the bow
    if (isAttacking && atkP > 0.38 && atkP < 0.78 && !isFrozen) {
      const fT = (atkP - 0.38) / 0.40;
      const flareAlpha = Math.sin(fT * Math.PI);
      const rad = (armBowRot * Math.PI) / 180;
      // Arrowhead sits ~178px right and ~18px above arm_bow pivot (21, 158) in source space
      const tipLocalX = 178 * RIG_WORLD_SCALE;
      const tipLocalY = -18 * RIG_WORLD_SCALE;
      const fx = aB.dx + tipLocalX * Math.cos(rad) - tipLocalY * Math.sin(rad);
      const fy = aB.dy + tipLocalX * Math.sin(rad) + tipLocalY * Math.cos(rad);

      ctx.save();
      ctx.globalAlpha = flareAlpha * 0.92;
      const burstR = 16 + fT * 18;
      const grad = ctx.createRadialGradient(fx, fy, 1, fx, fy, burstR);
      grad.addColorStop(0, '#ecfdf5');
      grad.addColorStop(0.35, 'rgba(110, 231, 183, 0.95)');
      grad.addColorStop(0.7, 'rgba(16, 185, 129, 0.45)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx, fy, burstR, 0, Math.PI * 2);
      ctx.fill();

      // Sharp directional venom streak forward from arrowhead
      ctx.strokeStyle = 'rgba(209, 250, 229, 0.9)';
      ctx.lineWidth = 2.4 * (1 - fT * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx - 10, fy);
      ctx.lineTo(fx + 14 + fT * 26, fy);
      ctx.stroke();

      // Crisp emerald shock ring
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.lineWidth = 2.0 * (1 - fT * 0.6);
      ctx.beginPath();
      ctx.ellipse(fx, fy, 4 + fT * 8, 9 + fT * 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const aL = toLocal('arm_left');
    this.drawBoneAt(ctx, 'arm_left', aL.dx, aL.dy, armLeftRot, 1, 1);

    // Petrifying Gaze glow during skill windup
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
