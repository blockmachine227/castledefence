import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type IceMageBoneKey =
  | 'cloak'
  | 'leg_right'
  | 'leg_left'
  | 'torso'
  | 'head'
  | 'arm_left'
  | 'arm_right'
  | 'staff';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 76;
const SOURCE_CHAR_HEIGHT = 400;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 400;

const BONE_SPECS: Record<IceMageBoneKey, BoneSpec> = {
  cloak:     { src: 'assets/ice_mage_rig/cloak.svg',     px: 60, py: 26,  ox: 196, oy: 198 },
  leg_right: { src: 'assets/ice_mage_rig/leg_right.svg', px: 56, py: 18,  ox: 172, oy: 268 },
  leg_left:  { src: 'assets/ice_mage_rig/leg_left.svg',  px: 42, py: 18,  ox: 222, oy: 268 },
  torso:     { src: 'assets/ice_mage_rig/torso.svg',     px: 90, py: 128, ox: 198, oy: 266 },
  head:      { src: 'assets/ice_mage_rig/head.svg',      px: 70, py: 108, ox: 198, oy: 176 },
  arm_left:  { src: 'assets/ice_mage_rig/arm_left.svg',  px: 26, py: 36,  ox: 238, oy: 188 },
  arm_right: { src: 'assets/ice_mage_rig/arm_right.svg', px: 76, py: 36,  ox: 156, oy: 188 },
  staff:     { src: 'assets/ice_mage_rig/staff.svg',     px: 52, py: 134, ox: 102, oy: 230 },
};

const STAFF_HAND_DX = (BONE_SPECS.staff.ox - BONE_SPECS.arm_right.ox) * RIG_WORLD_SCALE;
const STAFF_HAND_DY = (BONE_SPECS.staff.oy - BONE_SPECS.arm_right.oy) * RIG_WORLD_SCALE;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 8-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Glacier Fortress frost mage unit (`ice_monolith`), featuring flowing cloak,
 * greaved march, and a sweeping frost-staff casting swing.
 */
export class IceMageRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<IceMageBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IceMageBoneKey[]) {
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
    key: IceMageBoneKey,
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

    const breath = Math.sin(time * 3.2 + enemy.distanceTraveled * 0.04);
    let torsoDx = 0;
    let torsoDy = breath * 0.9;
    let torsoRot = 0;
    let headRot = breath * 2.0;
    let cloakRot = Math.sin(time * 4.5) * 4.0;
    let legRightRot = 0;
    let legLeftRot = 0;
    let armLeftRot = breath * 3.0;
    let armRightRot = -breath * 2.0;
    let staffRot = breath * 1.5;

    if (isAttacking) {
      // 1) Staff Windup (0..0.34) -> 2) Sweeping Staff Cast (0.34..0.66) -> 3) Recovery (0.66..1.0)
      if (atkP < 0.34) {
        const k = atkP / 0.34;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = -2.5 * e;
        torsoRot = -12 * e;
        headRot = -6 * e;
        cloakRot = -14 * e;
        armLeftRot = lerp(0, 20, e);
        armRightRot = lerp(0, -54, e);
        staffRot = lerp(0, -26, e);
      } else if (atkP < 0.66) {
        const k = (atkP - 0.34) / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        torsoDx = lerp(-2.5, 4.0, e);
        torsoRot = lerp(-12, 16, e);
        headRot = lerp(-6, 8, e);
        cloakRot = lerp(-14, 18, e);
        armLeftRot = lerp(20, -24, e);
        armRightRot = lerp(-54, 72, e);
        staffRot = lerp(-26, 40, e);
      } else {
        const k = (atkP - 0.66) / 0.34;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(4.0, 0, e);
        torsoRot = lerp(16, 0, e);
        headRot = lerp(8, 0, e);
        cloakRot = lerp(18, 0, e);
        armLeftRot = lerp(-24, 0, e);
        armRightRot = lerp(72, 0, e);
        staffRot = lerp(40, 0, e);
      }
    } else if (isMoving) {
      // Measured Robed March
      const stride = Math.sin(anim.walkPhase * 1.3);
      const bounce = Math.abs(stride);
      torsoDy = -bounce * 2.8;
      torsoRot = 3 + Math.cos(anim.walkPhase * 1.3) * 3.5;
      headRot = -2 + Math.sin(anim.walkPhase * 2.6) * 2.0;
      cloakRot = 6 + Math.sin(anim.walkPhase * 1.3) * 8.0;
      legRightRot = stride * 22;
      legLeftRot = -stride * 22;
      armLeftRot = -stride * 16;
      armRightRot = stride * 12;
      staffRot = Math.sin(anim.walkPhase * 1.3 - 0.4) * 6;
    }

    const rootX = torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const toLocal = (key: IceMageBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Flowing Cloak (behind legs & torso)
    const cl = toLocal('cloak');
    this.drawBoneAt(ctx, 'cloak', rootX + cl.dx, rootY + cl.dy, cloakRot, 1, 1);

    // 2. Legs
    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, 'leg_right', rootX + lR.dx, rootY + lR.dy, legRightRot, 1, 1);

    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, 'leg_left', rootX + lL.dx, rootY + lL.dy, legLeftRot, 1, 1);

    // 3. Upper Body Hierarchy
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((torsoRot * Math.PI) / 180);

    // Left Casting Arm
    const aL = toLocal('arm_left');
    this.drawBoneAt(ctx, 'arm_left', aL.dx, aL.dy, armLeftRot, 1, 1);

    // Torso
    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1);

    // Head
    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    // Right Arm -> Frost Staff
    const aR = toLocal('arm_right');
    ctx.save();
    ctx.translate(aR.dx, aR.dy);
    ctx.rotate((armRightRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'arm_right', 0, 0, 0, 1, 1);
    this.drawBoneAt(ctx, 'staff', STAFF_HAND_DX, STAFF_HAND_DY, staffRot, 1, 1);
    ctx.restore();

    ctx.restore();

    // 4. Frost Staff Sweep Magic Arc during Cast
    if (isAttacking && atkP > 0.40 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
      ctx.save();
      ctx.globalAlpha = clamp01(imp) * 0.9;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(10, -24, 28, -1.1, 0.7);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(18, -26, 5 * clamp01(imp), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - torsoDy;
  }
}
