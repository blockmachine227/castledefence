import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type IgnisBossBoneKey =
  | 'cloak'
  | 'leg_right'
  | 'leg_left'
  | 'torso'
  | 'head'
  | 'arm_left'
  | 'arm_right'
  | 'censer';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface IgnisFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  cloakRot?: number;
  legRRot?: number;
  legLRot?: number;
  armLRot?: number;
  armRRot?: number;
  censerRot?: number;
}

const TARGET_HEIGHT_PX = 154;
const SOURCE_CHAR_HEIGHT = 430;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 430;
const TORSO_OX = 200;
const TORSO_OY = 290;

const BONE_SPECS: Record<IgnisBossBoneKey, BoneSpec> = {
  cloak:     { src: 'assets/ignis_boss_rig/cloak.svg',     px: 60,  py: 30,  ox: 200, oy: 196 },
  leg_right: { src: 'assets/ignis_boss_rig/leg_right.svg', px: 50,  py: 16,  ox: 174, oy: 294 },
  leg_left:  { src: 'assets/ignis_boss_rig/leg_left.svg',  px: 38,  py: 16,  ox: 226, oy: 294 },
  torso:     { src: 'assets/ignis_boss_rig/torso.svg',     px: 105, py: 134, ox: 200, oy: 290 },
  head:      { src: 'assets/ignis_boss_rig/head.svg',      px: 75,  py: 112, ox: 200, oy: 186 },
  arm_left:  { src: 'assets/ignis_boss_rig/arm_left.svg',  px: 26,  py: 52,  ox: 254, oy: 202 },
  arm_right: { src: 'assets/ignis_boss_rig/arm_right.svg', px: 72,  py: 42,  ox: 146, oy: 202 },
  censer:    { src: 'assets/ignis_boss_rig/censer.svg',    px: 75,  py: 28,  ox: 98,  oy: 262 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 8-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Volcanic Caldera boss (`ignis_colossus`), featuring pendulum-chained
 * molten censer mace swings and obsidian-armored march animations.
 */
export class IgnisBossRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<IgnisBossBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as IgnisBossBoneKey[]) {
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
    key: IgnisBossBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: IgnisFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (TORSO_OY - GROUND_Y) * RIG_WORLD_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number): [number, number] => {
      const rx = (ox - TORSO_OX) * RIG_WORLD_SCALE;
      const ry = (oy - TORSO_OY) * RIG_WORLD_SCALE;
      return [tWx + rx * cosT - ry * sinT, tWy + rx * sinT + ry * cosT];
    };

    const [clX, clY] = fk(BONE_SPECS.cloak.ox, BONE_SPECS.cloak.oy);
    const [lrX, lrY] = fk(BONE_SPECS.leg_right.ox, BONE_SPECS.leg_right.oy);
    const [llX, llY] = fk(BONE_SPECS.leg_left.ox, BONE_SPECS.leg_left.oy);
    const [hdX, hdY] = fk(BONE_SPECS.head.ox, BONE_SPECS.head.oy);
    const [alX, alY] = fk(BONE_SPECS.arm_left.ox, BONE_SPECS.arm_left.oy);
    const [arX, arY] = fk(BONE_SPECS.arm_right.ox, BONE_SPECS.arm_right.oy);

    // 1. Cloak & Legs
    this.drawBoneAt(ctx, 'cloak', clX, clY, torsoRot + (p.cloakRot ?? 0));
    this.drawBoneAt(ctx, 'leg_right', lrX, lrY, p.legRRot ?? 0);
    this.drawBoneAt(ctx, 'leg_left', llX, llY, p.legLRot ?? 0);

    // 2. Right Arm -> Chained Molten Censer Mace (2-stage hierarchy)
    const armTotalRot = torsoRot + (p.armRRot ?? 0);
    const armRad = (armTotalRot * Math.PI) / 180;
    const cDx = (BONE_SPECS.censer.ox - BONE_SPECS.arm_right.ox) * RIG_WORLD_SCALE;
    const cDy = (BONE_SPECS.censer.oy - BONE_SPECS.arm_right.oy) * RIG_WORLD_SCALE;
    const cWx = arX + cDx * Math.cos(armRad) - cDy * Math.sin(armRad);
    const cWy = arY + cDx * Math.sin(armRad) + cDy * Math.cos(armRad);

    this.drawBoneAt(ctx, 'arm_right', arX, arY, armTotalRot);
    this.drawBoneAt(ctx, 'censer', cWx, cWy, armTotalRot + (p.censerRot ?? 0));

    // 3. Torso, Head & Left Flame-Casting Arm
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'head', hdX, hdY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'arm_left', alX, alY, torsoRot + (p.armLRot ?? 0));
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
    const censerIdle = Math.sin(time * 2.4) * 5.0;

    const pose: IgnisFKPose = {
      torsoDy: breath * 1.4,
      headRot: breath * 2.0,
      cloakRot: Math.sin(time * 3.4) * 4.0,
      armLRot: breath * 2.5,
      armRRot: -breath * 2.0,
      censerRot: censerIdle,
    };

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      pose.torsoDy = -5 * wp;
      pose.torsoRot = 12 * wp;
      pose.headRot = 14 * wp;
      pose.armLRot = 48 * wp;
      pose.armRRot = 42 * wp;
      pose.censerRot = 26 * wp + Math.sin(time * 18) * 6;
    } else if (isAttacking) {
      // 1) Backswing (0..0.30) -> 2) Molten Censer Sweep Forward (0.30..0.64) -> 3) Recovery (0.64..1.0)
      if (atkP < 0.30) {
        const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
        pose.torsoDx = 5 * e;
        pose.torsoRot = 14 * e;
        pose.headRot = 6 * e;
        pose.legRRot = 8 * e;
        pose.legLRot = -10 * e;
        pose.armLRot = lerp(0, -24, e);
        pose.armRRot = lerp(0, 58, e);
        pose.censerRot = lerp(0, 36, e);
        pose.cloakRot = 12 * e;
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.30) / 0.34) * Math.PI * 0.5);
        pose.torsoDx = lerp(5, -8, e);
        pose.torsoRot = lerp(14, -22, e);
        pose.headRot = lerp(6, -10, e);
        pose.legRRot = lerp(8, -12, e);
        pose.legLRot = lerp(-10, 14, e);
        pose.armLRot = lerp(-24, 30, e);
        pose.armRRot = lerp(58, -84, e);
        pose.censerRot = lerp(36, -44, e);
        pose.cloakRot = lerp(12, -18, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        pose.torsoDx = lerp(-8, 0, e);
        pose.torsoRot = lerp(-22, 0, e);
        pose.headRot = lerp(-10, 0, e);
        pose.legRRot = lerp(-12, 0, e);
        pose.legLRot = lerp(14, 0, e);
        pose.armLRot = lerp(30, 0, e);
        pose.armRRot = lerp(-84, 0, e);
        pose.censerRot = lerp(-44, 0, e);
        pose.cloakRot = lerp(-18, 0, e);
      }
    } else if (isMoving) {
      const stride = Math.sin(anim.walkPhase * 1.05);
      pose.torsoDy = -Math.abs(stride) * 4.5;
      pose.torsoRot = -3 + Math.cos(anim.walkPhase * 1.05) * 4.0;
      pose.headRot = 2 + Math.sin(anim.walkPhase * 2.1) * 2.0;
      pose.legRRot = stride * 22;
      pose.legLRot = -stride * 22;
      pose.armLRot = -stride * 18;
      pose.armRRot = stride * 14;
      pose.censerRot = Math.sin(anim.walkPhase * 1.05 - 0.6) * 14;
      pose.cloakRot = -6 + stride * 8;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Native artwork holds the censer on viewer's LEFT (-X); mirror horizontally once so
    // the censer faces & swings FORWARD (+X) when moving right (facingLeft = false).
    ctx.scale(anim.facingLeft ? 1 : -1, 1);

    // Volcanic Heat Haze Backdrop Aura behind boss body
    if (!isFrozen) {
      const heatPulse = 0.78 + Math.sin(time * 5.2) * 0.22;
      const heatGrad = ctx.createRadialGradient(0, -TARGET_HEIGHT_PX * 0.48, 8, 0, -TARGET_HEIGHT_PX * 0.48, 68);
      heatGrad.addColorStop(0, `rgba(251, 146, 60, ${0.42 * heatPulse})`);
      heatGrad.addColorStop(0.55, `rgba(220, 38, 38, ${0.24 * heatPulse})`);
      heatGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = heatGrad;
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.48, 68, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawHierarchy(ctx, pose);

    // Rising Volcanic Embers & Ash Smoke Wisps around boss & censer
    if (!isFrozen) {
      for (let eIdx = 0; eIdx < 12; eIdx++) {
        const life = (time * (0.65 + (eIdx % 4) * 0.18) + eIdx * 0.27) % 1;
        const ex = Math.sin(eIdx * 2.1 + time * 2.4) * (24 + (eIdx % 3) * 10) - (eIdx % 2 === 0 ? 16 : 0);
        const ey = -10 - life * 125;
        const eAlpha = Math.sin(life * Math.PI) * 0.92;
        ctx.fillStyle = eIdx % 3 === 0 ? `rgba(254, 240, 138, ${eAlpha})` : `rgba(249, 115, 22, ${eAlpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 + (1 - life) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const sLife = (time * 0.45 + sIdx * 0.25) % 1;
        const sx = -32 + Math.sin(time * 2.0 + sIdx * 1.7) * 8;
        const sy = -42 - sLife * 65;
        const sAlpha = Math.sin(sLife * Math.PI) * 0.36;
        ctx.fillStyle = `rgba(41, 37, 36, ${sAlpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + sLife * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Molten Censer Sweep Flame Arc & Ground Magma Shockwave (in forward -X local space)
    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-20, -44, 52, Math.PI - 0.72, Math.PI + 1.05);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(-30, 12, 24 + (1 - alpha) * 26, 10 + (1 - alpha) * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isSkillWindup) {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.55, 16 + Math.sin(time * 20) * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return TARGET_HEIGHT_PX - (pose.torsoDy ?? 0);
  }
}
