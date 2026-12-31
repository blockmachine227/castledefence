import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type FrostBoneKey =
  | 'leg_right'
  | 'leg_left'
  | 'torso'
  | 'head'
  | 'arm_right'
  | 'arm_left'
  | 'club';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 142;
const SOURCE_CHAR_HEIGHT = 485;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 495;

const BONE_SPECS: Record<FrostBoneKey, BoneSpec> = {
  leg_right: { src: 'assets/frost_emperor_rig/leg_right.png', px: 101, py: 22,  ox: 131, oy: 325 },
  leg_left:  { src: 'assets/frost_emperor_rig/leg_left.png',  px: 63,  py: 22,  ox: 271, oy: 325 },
  torso:     { src: 'assets/frost_emperor_rig/torso.png',     px: 188, py: 187, ox: 215, oy: 240 },
  head:      { src: 'assets/frost_emperor_rig/head.png',      px: 69,  py: 150, ox: 225, oy: 150 },
  arm_right: { src: 'assets/frost_emperor_rig/arm_right.png', px: 103, py: 47,  ox: 103, oy: 150 },
  arm_left:  { src: 'assets/frost_emperor_rig/arm_left.png',  px: 27,  py: 47,  ox: 300, oy: 170 },
  club:      { src: 'assets/frost_emperor_rig/club.png',      px: 59,  py: 187, ox: 351, oy: 250 },
};

// Wrist socket offset relative to arm_left shoulder pivot (in source pixels)
const CLUB_WRIST_DX = (BONE_SPECS.club.ox - BONE_SPECS.arm_left.ox) * RIG_WORLD_SCALE;
const CLUB_WRIST_DY = (BONE_SPECS.club.oy - BONE_SPECS.arm_left.oy) * RIG_WORLD_SCALE;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 7-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Glacier Fortress boss (`frost_emperor`), featuring separate leg strides,
 * torso bounce, head roar, and 2-stage shoulder+wrist club smash animation.
 */
export class FrostEmperorRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<FrostBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as FrostBoneKey[]) {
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
    key: FrostBoneKey,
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

    const breath = Math.sin(time * 2.6);
    let torsoDx = 0;
    let torsoDy = breath * 1.5;
    let torsoRot = 0;
    let headRot = breath * 2.2;
    let legRightRot = 0;
    let legLeftRot = 0;
    let armRightRot = breath * 2.5;
    let armLeftRot = -breath * 3.0;
    let clubRot = breath * 2.0;

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      torsoDy = -5 * wp;
      torsoRot = -12 * wp;
      headRot = -16 * wp + Math.sin(time * 20) * 3;
      armRightRot = 24 * wp;
      armLeftRot = -42 * wp;
      clubRot = -22 * wp + Math.sin(time * 16) * 4;
    } else if (isAttacking) {
      // 1) Overhead Windup (0..0.32) -> 2) Heavy Ice Club Smash (0.32..0.62) -> 3) Recovery (0.62..1.0)
      if (atkP < 0.32) {
        const k = atkP / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = -4 * e;
        torsoDy = -3 * e;
        torsoRot = -14 * e;
        headRot = -8 * e;
        legRightRot = -8 * e;
        legLeftRot = 10 * e;
        armRightRot = lerp(0, 26, e);
        armLeftRot = lerp(0, -48, e);
        clubRot = lerp(0, -28, e);
      } else if (atkP < 0.62) {
        const k = (atkP - 0.32) / 0.30;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-4, 7, e);
        torsoDy = lerp(-3, 5, e);
        torsoRot = lerp(-14, 22, e);
        headRot = lerp(-8, 12, e);
        legRightRot = lerp(-8, 12, e);
        legLeftRot = lerp(10, -14, e);
        armRightRot = lerp(26, -34, e);
        armLeftRot = lerp(-48, 84, e);
        clubRot = lerp(-28, 46, e);
      } else {
        const k = (atkP - 0.62) / 0.38;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(7, 0, e);
        torsoDy = lerp(5, 0, e);
        torsoRot = lerp(22, 0, e);
        headRot = lerp(12, 0, e);
        legRightRot = lerp(12, 0, e);
        legLeftRot = lerp(-14, 0, e);
        armRightRot = lerp(-34, 0, e);
        armLeftRot = lerp(84, 0, e);
        clubRot = lerp(46, 0, e);
      }
    } else if (isMoving) {
      // Heavy Yeti Stomp Walk Cycle
      const stride = Math.sin(anim.walkPhase * 1.15);
      const bounce = Math.abs(stride);
      torsoDy = -bounce * 4.4;
      torsoRot = 3 + Math.cos(anim.walkPhase * 1.15) * 4.5;
      headRot = -2 + Math.sin(anim.walkPhase * 2.3) * 2.5;
      legRightRot = stride * 24;
      legLeftRot = -stride * 24;
      armRightRot = -stride * 18;
      armLeftRot = stride * 14;
      clubRot = Math.sin(anim.walkPhase * 1.15 - 0.5) * 8;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: FrostBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Character artwork faces right/front; flip when moving left
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Legs (Hip joints attached to lower torso)
    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, 'leg_right', rootX + lR.dx, rootY + lR.dy, legRightRot, 1, 1);

    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, 'leg_left', rootX + lL.dx, rootY + lL.dy, legLeftRot, 1, 1);

    // 2. Upper Body Hierarchy (Torso -> Head, Right Arm, Left Arm -> Club)
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    // Left Arm + Ice Club (behind torso shoulder slightly)
    const aL = toLocal('arm_left');
    ctx.save();
    ctx.translate(aL.dx, aL.dy);
    ctx.rotate((armLeftRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'arm_left', 0, 0, 0, 1, 1);
    // Wrist joint -> Ice Club
    this.drawBoneAt(ctx, 'club', CLUB_WRIST_DX, CLUB_WRIST_DY, clubRot, 1, 1);
    ctx.restore();

    // Torso
    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    // Head
    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    // Right Arm (front pauldron & fist)
    const aR = toLocal('arm_right');
    this.drawBoneAt(ctx, 'arm_right', aR.dx, aR.dy, armRightRot, 1, 1);

    ctx.restore();

    // 3. Frost Smash Impact Ring & Swing Arc during Strike
    if (isAttacking && atkP > 0.44 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      // Swing arc
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(18, -36, 48, -1.1, 0.55);
      ctx.stroke();

      // Ground frost shockwave
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(28, 12, 22 + (1 - alpha) * 26, 9 + (1 - alpha) * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isSkillWindup) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.55, 16 + Math.sin(time * 20) * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
