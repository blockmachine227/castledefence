import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type IceGruntBoneKey =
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

const TARGET_HEIGHT_PX = 68;
const SOURCE_CHAR_HEIGHT = 430;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 430;

const BONE_SPECS: Record<IceGruntBoneKey, BoneSpec> = {
  leg_right: { src: 'assets/ice_grunt_rig/leg_right.svg', px: 64,  py: 20,  ox: 164, oy: 294 },
  leg_left:  { src: 'assets/ice_grunt_rig/leg_left.svg',  px: 48,  py: 20,  ox: 236, oy: 294 },
  torso:     { src: 'assets/ice_grunt_rig/torso.svg',     px: 105, py: 145, ox: 200, oy: 288 },
  head:      { src: 'assets/ice_grunt_rig/head.svg',      px: 90,  py: 120, ox: 200, oy: 196 },
  arm_right: { src: 'assets/ice_grunt_rig/arm_right.svg', px: 84,  py: 54,  ox: 144, oy: 206 },
  arm_left:  { src: 'assets/ice_grunt_rig/arm_left.svg',  px: 26,  py: 72,  ox: 256, oy: 204 },
  club:      { src: 'assets/ice_grunt_rig/club.svg',      px: 172, py: 118, ox: 302, oy: 156 },
};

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
 * Glacier Fortress basic enemy (`ice_elemental`), featuring cloven-hoofed
 * march and overhead ice-hammer/club swing animations.
 */
export class IceGruntRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<IceGruntBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IceGruntBoneKey[]) {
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
    key: IceGruntBoneKey,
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

    const breath = Math.sin(time * 3.4 + enemy.distanceTraveled * 0.04);
    let torsoDx = 0;
    let torsoDy = breath * 0.8;
    let torsoRot = 0;
    let headRot = breath * 2.0;
    let legRightRot = 0;
    let legLeftRot = 0;
    let armRightRot = breath * 2.5;
    let armLeftRot = -breath * 2.5;
    let clubRot = breath * 2.0;

    if (isAttacking) {
      // 1) Backswing (0..0.32) -> 2) Club Smash (0.32..0.64) -> 3) Recovery (0.64..1.0)
      if (atkP < 0.32) {
        const k = atkP / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = -2.5 * e;
        torsoDy = -1.5 * e;
        torsoRot = -14 * e;
        headRot = -8 * e;
        legRightRot = -8 * e;
        legLeftRot = 10 * e;
        armRightRot = lerp(0, 26, e);
        armLeftRot = lerp(0, -50, e);
        clubRot = lerp(0, -28, e);
      } else if (atkP < 0.64) {
        const k = (atkP - 0.32) / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-2.5, 4.5, e);
        torsoDy = lerp(-1.5, 2.5, e);
        torsoRot = lerp(-14, 22, e);
        headRot = lerp(-8, 12, e);
        legRightRot = lerp(-8, 12, e);
        legLeftRot = lerp(10, -14, e);
        armRightRot = lerp(26, -32, e);
        armLeftRot = lerp(-50, 84, e);
        clubRot = lerp(-28, 46, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(4.5, 0, e);
        torsoDy = lerp(2.5, 0, e);
        torsoRot = lerp(22, 0, e);
        headRot = lerp(12, 0, e);
        legRightRot = lerp(12, 0, e);
        legLeftRot = lerp(-14, 0, e);
        armRightRot = lerp(-32, 0, e);
        armLeftRot = lerp(84, 0, e);
        clubRot = lerp(46, 0, e);
      }
    } else if (isMoving) {
      // Energetic Hoofed March
      const stride = Math.sin(anim.walkPhase * 1.4);
      const bounce = Math.abs(stride);
      torsoDy = -bounce * 3.0;
      torsoRot = 4 + Math.cos(anim.walkPhase * 1.4) * 5.0;
      headRot = -2 + Math.sin(anim.walkPhase * 2.8) * 2.5;
      legRightRot = stride * 26;
      legLeftRot = -stride * 26;
      armRightRot = -stride * 20;
      armLeftRot = stride * 15;
      clubRot = Math.sin(anim.walkPhase * 1.4 - 0.5) * 9;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: IceGruntBoneKey) => ({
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

    // 2. Upper Body Hierarchy (Torso -> Head, Right Arm, Left Arm -> Club)
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    const aL = toLocal('arm_left');
    ctx.save();
    ctx.translate(aL.dx, aL.dy);
    ctx.rotate((armLeftRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'arm_left', 0, 0, 0, 1, 1);
    this.drawBoneAt(ctx, 'club', CLUB_WRIST_DX, CLUB_WRIST_DY, clubRot, 1, 1);
    ctx.restore();

    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    const aR = toLocal('arm_right');
    this.drawBoneAt(ctx, 'arm_right', aR.dx, aR.dy, armRightRot, 1, 1);

    ctx.restore();

    // 3. Ice Hammer Swing Arc
    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      ctx.save();
      ctx.globalAlpha = clamp01(imp) * 0.85;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(10, -20, 26, -1.05, 0.65);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
