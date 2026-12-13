import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type IceWyvernBoneKey =
  | 'wing_back'
  | 'beast_body'
  | 'wing_front'
  | 'rider_torso'
  | 'rider_arm'
  | 'spear';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 104;
const SOURCE_CHAR_HEIGHT = 270;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 270;

const BONE_SPECS: Record<IceWyvernBoneKey, BoneSpec> = {
  beast_body:  { src: 'assets/ice_wyvern_rig/beast_body.svg',  px: 130, py: 96,  ox: 190, oy: 185 },
  wing_back:   { src: 'assets/ice_wyvern_rig/wing_back.svg',   px: 138, py: 104, ox: 175, oy: 158 },
  wing_front:  { src: 'assets/ice_wyvern_rig/wing_front.svg',  px: 152, py: 110, ox: 196, oy: 164 },
  rider_torso: { src: 'assets/ice_wyvern_rig/rider_torso.svg', px: 52,  py: 108, ox: 174, oy: 156 },
  rider_arm:   { src: 'assets/ice_wyvern_rig/rider_arm.svg',   px: 20,  py: 22,  ox: 168, oy: 104 },
  spear:       { src: 'assets/ice_wyvern_rig/spear.svg',       px: 92,  py: 22,  ox: 202, oy: 120 },
};

const SPEAR_HAND_DX = (BONE_SPECS.spear.ox - BONE_SPECS.rider_arm.ox) * RIG_WORLD_SCALE;
const SPEAR_HAND_DY = (BONE_SPECS.spear.oy - BONE_SPECS.rider_arm.oy) * RIG_WORLD_SCALE;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 6-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Glacier Fortress flying ranged unit (`ice_wyvern`), featuring dual-wing
 * flapping hover and a frost-elf rider spear-throwing ranged attack.
 */
export class IceWyvernRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<IceWyvernBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IceWyvernBoneKey[]) {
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
    key: IceWyvernBoneKey,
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
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.34) : 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const flap = isFrozen ? 0 : Math.sin(time * 7.8 + phaseSeed);
    const hoverDy = isFrozen ? 0 : flap * 6.5;
    const bodyTilt = isFrozen ? 0 : flap * 4.0;

    const wingFrontRot = isFrozen ? -10 : -16 + flap * 34;
    const wingFrontSy = isFrozen ? 1 : 1 - flap * 0.14;
    const wingBackRot = isFrozen ? 6 : 10 - flap * 28;
    const wingBackSy = isFrozen ? 1 : 1 - flap * 0.12;

    let riderRot = isFrozen ? 0 : -flap * 2.5;
    let riderArmRot = isFrozen ? 0 : -12 + flap * 5;
    let spearRot = 14;
    let spearAlpha = 1;

    if (isAttacking) {
      // 1) Aim & Draw Back (0..0.34) -> 2) Spear Throw (0.34..0.66) -> 3) Re-conjure Spear (0.66..1.0)
      if (atkP < 0.34) {
        const k = atkP / 0.34;
        const e = Math.sin(k * Math.PI * 0.5);
        riderRot = lerp(0, -14, e);
        riderArmRot = lerp(-12, -64, e);
        spearRot = lerp(14, -18, e);
      } else if (atkP < 0.66) {
        const k = (atkP - 0.34) / 0.32;
        const e = Math.sin(k * Math.PI * 0.5);
        riderRot = lerp(-14, 18, e);
        riderArmRot = lerp(-64, 62, e);
        spearRot = lerp(-18, 22, e);
        if (atkP > 0.52) spearAlpha = 0.2;
      } else {
        const k = (atkP - 0.66) / 0.34;
        const e = k * k * (3 - 2 * k);
        riderRot = lerp(18, 0, e);
        riderArmRot = lerp(62, -12, e);
        spearRot = lerp(22, 14, e);
        spearAlpha = lerp(0.2, 1, e);
      }
    }

    const rootX = 0;
    const rootY = (BONE_SPECS.beast_body.oy - GROUND_Y) * RIG_WORLD_SCALE + hoverDy;
    const toLocal = (key: IceWyvernBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.beast_body.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.beast_body.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((bodyTilt * Math.PI) / 180);

    // 1. Back Wing
    const wB = toLocal('wing_back');
    this.drawBoneAt(ctx, 'wing_back', wB.dx, wB.dy, wingBackRot, 1, wingBackSy);

    // 2. Winged Yeti Beast Body
    this.drawBoneAt(ctx, 'beast_body', 0, 0, 0, 1, 1);

    // 3. Frost Elf Rider Hierarchy (Rider Torso -> Throwing Arm -> Ice Spear)
    const rT = toLocal('rider_torso');
    ctx.save();
    ctx.translate(rT.dx, rT.dy);
    ctx.rotate((riderRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'rider_torso', 0, 0, 0, 1, 1);

    const armDx = (BONE_SPECS.rider_arm.ox - BONE_SPECS.rider_torso.ox) * RIG_WORLD_SCALE;
    const armDy = (BONE_SPECS.rider_arm.oy - BONE_SPECS.rider_torso.oy) * RIG_WORLD_SCALE;
    ctx.save();
    ctx.translate(armDx, armDy);
    ctx.rotate((riderArmRot * Math.PI) / 180);
    this.drawBoneAt(ctx, 'rider_arm', 0, 0, 0, 1, 1);

    ctx.save();
    ctx.globalAlpha *= spearAlpha;
    this.drawBoneAt(ctx, 'spear', SPEAR_HAND_DX, SPEAR_HAND_DY, spearRot, 1, 1);
    ctx.restore();
    ctx.restore();
    ctx.restore();

    // 4. Front Wing (sweeping over saddle)
    const wF = toLocal('wing_front');
    this.drawBoneAt(ctx, 'wing_front', wF.dx, wF.dy, wingFrontRot, 1, wingFrontSy);

    // 5. Spear Throw Flash Burst
    if (isAttacking && atkP > 0.44 && atkP < 0.72) {
      const imp = 1 - Math.abs(atkP - 0.56) / 0.16;
      ctx.save();
      ctx.globalAlpha = clamp01(imp) * 0.9;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, -26);
      ctx.lineTo(42, -16);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(14, -26, 6 * clamp01(imp), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();

    return TARGET_HEIGHT_PX - hoverDy;
  }
}
