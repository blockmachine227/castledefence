import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type IceRamBoneKey =
  | 'leg_back_hind'
  | 'leg_back_fore'
  | 'body'
  | 'leg_front_hind'
  | 'leg_front_fore'
  | 'head';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 84;
const SOURCE_CHAR_HEIGHT = 250;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 250;

const BONE_SPECS: Record<IceRamBoneKey, BoneSpec> = {
  leg_back_hind:  { src: 'assets/ice_ram_rig/leg_back_hind.svg',  px: 54,  py: 20,  ox: 110, oy: 150 },
  leg_back_fore:  { src: 'assets/ice_ram_rig/leg_back_fore.svg',  px: 46,  py: 20,  ox: 206, oy: 152 },
  body:           { src: 'assets/ice_ram_rig/body.svg',           px: 130, py: 86,  ox: 158, oy: 128 },
  leg_front_hind: { src: 'assets/ice_ram_rig/leg_front_hind.svg', px: 44,  py: 20,  ox: 92,  oy: 152 },
  leg_front_fore: { src: 'assets/ice_ram_rig/leg_front_fore.svg', px: 44,  py: 20,  ox: 184, oy: 154 },
  head:           { src: 'assets/ice_ram_rig/head.svg',           px: 56,  py: 108, ox: 222, oy: 112 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 6-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Glacier Fortress armored unit (`yeti_guardian` / Ice Ram), featuring
 * 4-leg quadruped trot and heavy horn-ramming headbutt attack animations.
 */
export class IceRamRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<IceRamBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IceRamBoneKey[]) {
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
    key: IceRamBoneKey,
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
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.30) : 0;

    const breath = Math.sin(time * 3.0 + enemy.distanceTraveled * 0.04);
    let bodyDx = 0;
    let bodyDy = breath * 0.9;
    let bodyRot = 0;
    let headRot = breath * 2.2;
    let legFFRot = 0;
    let legFHRot = 0;
    let legBFRot = 0;
    let legBHRot = 0;

    if (isAttacking) {
      // 1) Rear Up & Aim Horns (0..0.32) -> 2) Heavy Horn Ram (0.32..0.64) -> 3) Recovery (0.64..1.0)
      if (atkP < 0.32) {
        const k = atkP / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        bodyDx = -3.5 * e;
        bodyDy = -2.5 * e;
        bodyRot = -12 * e;
        headRot = -18 * e;
        legFFRot = -26 * e;
        legBFRot = -20 * e;
        legFHRot = 10 * e;
        legBHRot = 10 * e;
      } else if (atkP < 0.64) {
        const k = (atkP - 0.32) / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        bodyDx = lerp(-3.5, 6.5, e);
        bodyDy = lerp(-2.5, 2.0, e);
        bodyRot = lerp(-12, 14, e);
        headRot = lerp(-18, 32, e);
        legFFRot = lerp(-26, 22, e);
        legBFRot = lerp(-20, 18, e);
        legFHRot = lerp(10, -16, e);
        legBHRot = lerp(10, -16, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        bodyDx = lerp(6.5, 0, e);
        bodyDy = lerp(2.0, 0, e);
        bodyRot = lerp(14, 0, e);
        headRot = lerp(32, 0, e);
        legFFRot = lerp(22, 0, e);
        legBFRot = lerp(18, 0, e);
        legFHRot = lerp(-16, 0, e);
        legBHRot = lerp(-16, 0, e);
      }
    } else if (isMoving) {
      // Armored Quadruped Trot
      const stride = Math.sin(anim.walkPhase * 1.25);
      const bounce = Math.abs(stride);
      bodyDy = -bounce * 3.0;
      bodyRot = Math.cos(anim.walkPhase * 1.25) * 3.8;
      headRot = -2 + Math.sin(anim.walkPhase * 2.5) * 4.5;
      legFFRot = stride * 24;
      legBHRot = stride * 24;
      legBFRot = -stride * 24;
      legFHRot = -stride * 24;
    }

    const rootX = bodyDx;
    const rootY = (BONE_SPECS.body.oy - GROUND_Y) * RIG_WORLD_SCALE + bodyDy;
    const toLocal = (key: IceRamBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.body.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.body.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Far Legs
    const lBH = toLocal('leg_back_hind');
    this.drawBoneAt(ctx, 'leg_back_hind', rootX + lBH.dx, rootY + lBH.dy, legBHRot, 1, 1);

    const lBF = toLocal('leg_back_fore');
    this.drawBoneAt(ctx, 'leg_back_fore', rootX + lBF.dx, rootY + lBF.dy, legBFRot, 1, 1);

    // 2. Armored Body + Head
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((bodyRot * Math.PI) / 180);

    this.drawBoneAt(ctx, 'body', 0, 0, 0, 1, 1);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, headRot, 1, 1);

    ctx.restore();

    // 3. Near Legs
    const lFH = toLocal('leg_front_hind');
    this.drawBoneAt(ctx, 'leg_front_hind', rootX + lFH.dx, rootY + lFH.dy, legFHRot, 1, 1);

    const lFF = toLocal('leg_front_fore');
    this.drawBoneAt(ctx, 'leg_front_fore', rootX + lFF.dx, rootY + lFF.dy, legFFRot, 1, 1);

    // 4. Horn Ram Impact Shockwave
    if (isAttacking && atkP > 0.44 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(32, -26, 16 + (1 - alpha) * 18, -1.0, 1.0);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(36, -26, 5 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    return TARGET_HEIGHT_PX - bodyDy;
  }
}
