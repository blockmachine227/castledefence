import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type FrostTitanBoneKey =
  | 'leg_right'
  | 'leg_left'
  | 'torso'
  | 'head'
  | 'arm_right'
  | 'arm_left'
  | 'shield';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 148;
const SOURCE_CHAR_HEIGHT = 430;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 430;

const BONE_SPECS: Record<FrostTitanBoneKey, BoneSpec> = {
  leg_right: { src: 'assets/frost_titan_rig/leg_right.svg', px: 64,  py: 22,  ox: 164, oy: 294 },
  leg_left:  { src: 'assets/frost_titan_rig/leg_left.svg',  px: 48,  py: 22,  ox: 236, oy: 294 },
  torso:     { src: 'assets/frost_titan_rig/torso.svg',     px: 105, py: 148, ox: 200, oy: 288 },
  head:      { src: 'assets/frost_titan_rig/head.svg',      px: 68,  py: 108, ox: 200, oy: 194 },
  arm_right: { src: 'assets/frost_titan_rig/arm_right.svg', px: 82,  py: 46,  ox: 144, oy: 204 },
  arm_left:  { src: 'assets/frost_titan_rig/arm_left.svg',  px: 24,  py: 44,  ox: 254, oy: 204 },
  shield:    { src: 'assets/frost_titan_rig/shield.svg',    px: 46,  py: 120, ox: 302, oy: 236 },
};

const SHIELD_WRIST_DX = (BONE_SPECS.shield.ox - BONE_SPECS.arm_left.ox) * RIG_WORLD_SCALE;
const SHIELD_WRIST_DY = (BONE_SPECS.shield.oy - BONE_SPECS.arm_left.oy) * RIG_WORLD_SCALE;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 7-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * second Glacier Fortress boss (`frost_titan`), featuring heavy leg strides
 * and a sweeping ice-shield bash attack animation.
 */
export class FrostTitanRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<FrostTitanBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as FrostTitanBoneKey[]) {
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
    key: FrostTitanBoneKey,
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

    const breath = Math.sin(time * 2.5);
    let torsoDx = 0;
    let torsoDy = breath * 1.4;
    let torsoRot = 0;
    let headRot = breath * 2.0;
    let legRightRot = 0;
    let legLeftRot = 0;
    let armRightRot = breath * 2.2;
    let armLeftRot = -breath * 2.0;
    let shieldRot = breath * 1.5;

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      torsoDy = -4 * wp;
      torsoRot = -10 * wp;
      headRot = -12 * wp + Math.sin(time * 18) * 2.5;
      armRightRot = 22 * wp;
      armLeftRot = -28 * wp;
      shieldRot = -18 * wp + Math.sin(time * 14) * 3;
    } else if (isAttacking) {
      // 1) Shield Windup (0..0.30) -> 2) Sweeping Shield Bash (0.30..0.62) -> 3) Recovery (0.62..1.0)
      if (atkP < 0.30) {
        const k = atkP / 0.30;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = -5 * e;
        torsoDy = -2 * e;
        torsoRot = -16 * e;
        headRot = -6 * e;
        legRightRot = -8 * e;
        legLeftRot = 10 * e;
        armRightRot = lerp(0, 24, e);
        armLeftRot = lerp(0, -36, e);
        shieldRot = lerp(0, -26, e);
      } else if (atkP < 0.62) {
        const k = (atkP - 0.30) / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-5, 9, e);
        torsoDy = lerp(-2, 4, e);
        torsoRot = lerp(-16, 22, e);
        headRot = lerp(-6, 10, e);
        legRightRot = lerp(-8, 12, e);
        legLeftRot = lerp(10, -14, e);
        armRightRot = lerp(24, -28, e);
        armLeftRot = lerp(-36, 70, e);
        shieldRot = lerp(-26, 34, e);
      } else {
        const k = (atkP - 0.62) / 0.38;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(9, 0, e);
        torsoDy = lerp(4, 0, e);
        torsoRot = lerp(22, 0, e);
        headRot = lerp(10, 0, e);
        legRightRot = lerp(12, 0, e);
        legLeftRot = lerp(-14, 0, e);
        armRightRot = lerp(-28, 0, e);
        armLeftRot = lerp(70, 0, e);
        shieldRot = lerp(34, 0, e);
      }
    } else if (isMoving) {
      // Heavy Glacial Titan March
      const stride = Math.sin(anim.walkPhase * 1.1);
      const bounce = Math.abs(stride);
      torsoDy = -bounce * 4.0;
      torsoRot = 3 + Math.cos(anim.walkPhase * 1.1) * 4.2;
      headRot = -2 + Math.sin(anim.walkPhase * 2.2) * 2.0;
      legRightRot = stride * 22;
      legLeftRot = -stride * 22;
      armRightRot = -stride * 16;
      armLeftRot = stride * 12;
      shieldRot = Math.sin(anim.walkPhase * 1.1 - 0.4) * 6;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: FrostTitanBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Legs
    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, 'leg_right', rootX + lR.dx, rootY + lR.dy, legRightRot, 1, 1);

    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, 'leg_left', rootX + lL.dx, rootY + lL.dy, legLeftRot, 1, 1);

    // 2. Upper Body Hierarchy (Torso -> Head, Right Gauntlet Arm, Left Arm -> Ice Shield)
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    const aR = toLocal('arm_right');
    this.drawBoneAt(ctx, 'arm_right', aR.dx, aR.dy, armRightRot, 1, 1);

    // Left Arm + Giant Ice Shield
    const aL = toLocal('arm_left');
    ctx.save();
    ctx.translate(aL.dx, aL.dy);
    ctx.rotate((armLeftRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'arm_left', 0, 0, 0, 1, 1);
    this.drawBoneAt(ctx, 'shield', SHIELD_WRIST_DX, SHIELD_WRIST_DY, shieldRot, 1, 1);
    ctx.restore();

    ctx.restore();

    // 3. Shield Bash Sweep Arc & Frost Shockwave during Strike
    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.88;
      // Sweeping Shield Arc
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(24, -42, 52, -0.95, 0.75);
      ctx.stroke();

      // Frost Impact Wave
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(32, 10, 20 + (1 - alpha) * 26, 9 + (1 - alpha) * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isSkillWindup) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.52, 16 + Math.sin(time * 20) * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
