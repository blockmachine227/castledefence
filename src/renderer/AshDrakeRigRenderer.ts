import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type AshDrakeBoneKey =
  | 'wing_back'
  | 'legs'
  | 'body'
  | 'head'
  | 'wing_front';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface AshDrakeFKPose {
  bodyDy?: number;
  bodyRot?: number;
  headRot?: number;
  legsRot?: number;
  wingFrontRot?: number;
  wingFrontSy?: number;
  wingBackRot?: number;
  wingBackSy?: number;
}

const TARGET_HEIGHT_PX = 88;
const SOURCE_CHAR_HEIGHT = 250;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 250;
const BODY_OX = 148;
const BODY_OY = 144;

const BONE_SPECS: Record<AshDrakeBoneKey, BoneSpec> = {
  wing_back:  { src: 'assets/ash_drake_rig/wing_back.svg',  px: 26,  py: 98,  ox: 174, oy: 126 },
  legs:       { src: 'assets/ash_drake_rig/legs.svg',       px: 56,  py: 18,  ox: 132, oy: 174 },
  body:       { src: 'assets/ash_drake_rig/body.svg',       px: 82,  py: 78,  ox: 148, oy: 144 },
  head:       { src: 'assets/ash_drake_rig/head.svg',       px: 38,  py: 66,  ox: 184, oy: 142 },
  wing_front: { src: 'assets/ash_drake_rig/wing_front.svg', px: 154, py: 108, ox: 136, oy: 124 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 5-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Volcanic Caldera flying unit (`ash_drake`), facing right (+X) with
 * dual lava-veined bat-wing flapping, dangling clawed legs, and fire breath.
 */
export class AshDrakeRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<AshDrakeBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as AshDrakeBoneKey[]) {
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
    key: AshDrakeBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: AshDrakeFKPose): void {
    const bodyDy = p.bodyDy ?? 0;
    const bodyRot = p.bodyRot ?? 0;

    const bWx = 0;
    const bWy = (BODY_OY - GROUND_Y) * RIG_WORLD_SCALE + bodyDy;
    const rad = (bodyRot * Math.PI) / 180;
    const cosB = Math.cos(rad);
    const sinB = Math.sin(rad);

    const fk = (ox: number, oy: number): [number, number] => {
      const rx = (ox - BODY_OX) * RIG_WORLD_SCALE;
      const ry = (oy - BODY_OY) * RIG_WORLD_SCALE;
      return [bWx + rx * cosB - ry * sinB, bWy + rx * sinB + ry * cosB];
    };

    const [wbX, wbY] = fk(BONE_SPECS.wing_back.ox, BONE_SPECS.wing_back.oy);
    const [lgX, lgY] = fk(BONE_SPECS.legs.ox, BONE_SPECS.legs.oy);
    const [hdX, hdY] = fk(BONE_SPECS.head.ox, BONE_SPECS.head.oy);
    const [wfX, wfY] = fk(BONE_SPECS.wing_front.ox, BONE_SPECS.wing_front.oy);

    this.drawBoneAt(ctx, 'wing_back', wbX, wbY, bodyRot + (p.wingBackRot ?? 0), 1, p.wingBackSy ?? 1);
    this.drawBoneAt(ctx, 'legs', lgX, lgY, bodyRot + (p.legsRot ?? 0));
    this.drawBoneAt(ctx, 'body', bWx, bWy, bodyRot);
    this.drawBoneAt(ctx, 'head', hdX, hdY, bodyRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'wing_front', wfX, wfY, bodyRot + (p.wingFrontRot ?? 0), 1, p.wingFrontSy ?? 1);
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
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const flap = isFrozen ? 0 : Math.sin(time * 8.4 + phaseSeed);

    const pose: AshDrakeFKPose = {
      bodyDy: isFrozen ? 0 : flap * 6.5,
      bodyRot: isFrozen ? 0 : flap * 4.5,
      headRot: isFrozen ? 0 : -flap * 3.0,
      legsRot: isFrozen ? 0 : -flap * 10.0,
      wingFrontRot: isFrozen ? -10 : -14 + flap * 36,
      wingFrontSy: isFrozen ? 1 : 1 - flap * 0.14,
      wingBackRot: isFrozen ? 8 : 12 - flap * 32,
      wingBackSy: isFrozen ? 1 : 1 - flap * 0.12,
    };

    if (isAttacking) {
      if (atkP < 0.35) {
        const e = Math.sin((atkP / 0.35) * Math.PI * 0.5);
        pose.bodyRot = (pose.bodyRot ?? 0) - 10 * e;
        pose.headRot = (pose.headRot ?? 0) - 14 * e;
      } else if (atkP < 0.68) {
        const e = Math.sin(((atkP - 0.35) / 0.33) * Math.PI * 0.5);
        pose.bodyRot = (pose.bodyRot ?? 0) + lerp(-10, 14, e);
        pose.headRot = (pose.headRot ?? 0) + lerp(-14, 18, e);
      } else {
        const e = (atkP - 0.68) / 0.32;
        pose.bodyRot = (pose.bodyRot ?? 0) + lerp(14, 0, e);
        pose.headRot = (pose.headRot ?? 0) + lerp(18, 0, e);
      }
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Flipped artwork faces RIGHT (+X); mirror only when facingLeft.
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Volcanic Heat Aura
    if (!isFrozen) {
      const heatGrad = ctx.createRadialGradient(0, -TARGET_HEIGHT_PX * 0.45, 4, 0, -TARGET_HEIGHT_PX * 0.45, 42);
      heatGrad.addColorStop(0, 'rgba(251, 146, 60, 0.36)');
      heatGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = heatGrad;
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.45, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawHierarchy(ctx, pose);

    // Rising Embers & Smoke Wisps
    if (!isFrozen) {
      for (let eIdx = 0; eIdx < 7; eIdx++) {
        const life = (time * (0.7 + (eIdx % 3) * 0.2) + eIdx * 0.31) % 1;
        const ex = Math.sin(eIdx * 2.3 + time * 3.0) * 18;
        const ey = -12 - life * 68;
        const eAlpha = Math.sin(life * Math.PI) * 0.9;
        ctx.fillStyle = eIdx % 2 === 0 ? `rgba(254, 240, 138, ${eAlpha})` : `rgba(249, 115, 22, ${eAlpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.4 + (1 - life) * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Fire Breath Burst during Attack
    if (isAttacking && atkP > 0.38 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(16, -24);
      ctx.lineTo(44, -32);
      ctx.lineTo(44, -14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(22, -24, 5 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return TARGET_HEIGHT_PX - (pose.bodyDy ?? 0);
  }
}
