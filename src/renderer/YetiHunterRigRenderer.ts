import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type YetiHunterBoneKey =
  | 'leg_back'
  | 'leg_front'
  | 'torso'
  | 'head'
  | 'arm_back'
  | 'arm_front';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 74;
const SOURCE_CHAR_HEIGHT = 410;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 410;

const BONE_SPECS: Record<YetiHunterBoneKey, BoneSpec> = {
  leg_back:  { src: 'assets/yeti_hunter_rig/leg_back.svg',  px: 52, py: 22,  ox: 176, oy: 274 },
  leg_front: { src: 'assets/yeti_hunter_rig/leg_front.svg', px: 44, py: 22,  ox: 224, oy: 274 },
  torso:     { src: 'assets/yeti_hunter_rig/torso.svg',     px: 68, py: 140, ox: 196, oy: 272 },
  head:      { src: 'assets/yeti_hunter_rig/head.svg',      px: 56, py: 108, ox: 250, oy: 192 },
  arm_back:  { src: 'assets/yeti_hunter_rig/arm_back.svg',  px: 44, py: 30,  ox: 170, oy: 204 },
  arm_front: { src: 'assets/yeti_hunter_rig/arm_front.svg', px: 38, py: 30,  ox: 244, oy: 196 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 6-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Glacier Fortress feral beast unit (`yeti_hunter`), featuring hunched beast
 * stride and fierce sweeping claw-swipe attack animations.
 */
export class YetiHunterRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<YetiHunterBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as YetiHunterBoneKey[]) {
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
    key: YetiHunterBoneKey,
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
    const isMoving = !isFrozen && !enemy.blockedById && enemy.attackSwingTimer <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    const breath = Math.sin(time * 3.8 + enemy.distanceTraveled * 0.05);
    let torsoDx = 0;
    let torsoDy = breath * 0.9;
    let torsoRot = 0;
    let headRot = breath * 2.5;
    let legBackRot = 0;
    let legFrontRot = 0;
    let armBackRot = 12 - breath * 3.0;
    let armFrontRot = -14 + breath * 3.0;

    if (isAttacking) {
      // 1) Windup (0..0.30) -> 2) Fierce Claw Swipe (0.30..0.64) -> 3) Recovery (0.64..1.0)
      if (atkP < 0.30) {
        const k = atkP / 0.30;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = -3.0 * e;
        torsoDy = -1.5 * e;
        torsoRot = -16 * e;
        headRot = -10 * e;
        legBackRot = 10 * e;
        legFrontRot = -10 * e;
        armFrontRot = lerp(-14, -74, e);
        armBackRot = lerp(12, 34, e);
      } else if (atkP < 0.64) {
        const k = (atkP - 0.30) / 0.34;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-3.0, 5.5, e);
        torsoDy = lerp(-1.5, 2.5, e);
        torsoRot = lerp(-16, 24, e);
        headRot = lerp(-10, 14, e);
        legBackRot = lerp(10, -14, e);
        legFrontRot = lerp(-10, 14, e);
        armFrontRot = lerp(-74, 72, e);
        armBackRot = lerp(34, -46, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(5.5, 0, e);
        torsoDy = lerp(2.5, 0, e);
        torsoRot = lerp(24, 0, e);
        headRot = lerp(14, 0, e);
        legBackRot = lerp(-14, 0, e);
        legFrontRot = lerp(14, 0, e);
        armFrontRot = lerp(72, -14, e);
        armBackRot = lerp(-46, 12, e);
      }
    } else if (isMoving) {
      // Feral Hunched Sprint
      const stride = Math.sin(anim.walkPhase * 1.55);
      const bounce = Math.abs(stride);
      torsoDy = -bounce * 3.4;
      torsoRot = 6 + Math.cos(anim.walkPhase * 1.55) * 5.5;
      headRot = -4 + Math.sin(anim.walkPhase * 3.1) * 3.0;
      legBackRot = -stride * 28;
      legFrontRot = stride * 28;
      armFrontRot = -12 - stride * 26;
      armBackRot = 10 + stride * 26;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: YetiHunterBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Back Leg & Back Arm (behind torso)
    const lB = toLocal('leg_back');
    this.drawBoneAt(ctx, 'leg_back', rootX + lB.dx, rootY + lB.dy, legBackRot, 1, 1);

    // 2. Front Leg
    const lF = toLocal('leg_front');
    this.drawBoneAt(ctx, 'leg_front', rootX + lF.dx, rootY + lF.dy, legFrontRot, 1, 1);

    // 3. Upper Body Hierarchy (Back Arm -> Torso -> Head -> Front Arm)
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    const aB = toLocal('arm_back');
    this.drawBoneAt(ctx, 'arm_back', aB.dx, aB.dy, armBackRot, 1, 1);

    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    const aF = toLocal('arm_front');
    this.drawBoneAt(ctx, 'arm_front', aF.dx, aF.dy, armFrontRot, 1, 1);

    ctx.restore();

    // 4. Triple Ice-Claw Slash Arc during Strike
    if (isAttacking && atkP > 0.38 && atkP < 0.84) {
      const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
      ctx.save();
      ctx.globalAlpha = clamp01(imp) * 0.9;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(14, -22 + i * 5, 24 + i * 2, -0.95, 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
