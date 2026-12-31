import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type PirateBoneKey =
  | 'coat_tail'
  | 'leg_back'
  | 'leg_front'
  | 'arm_off'
  | 'torso'
  | 'head'
  | 'arm_sword';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

const TARGET_HEIGHT_PX = 140;
const SOURCE_CHAR_HEIGHT = 484;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 494;
const TORSO_OX = 228;
const TORSO_OY = 240;

const BONE_SPECS: Record<PirateBoneKey, BoneSpec> = {
  coat_tail: { src: 'assets/boss_pirate_rig/coat_tail.png', px: 147, py: 47,  ox: 147, oy: 240 },
  leg_back:  { src: 'assets/boss_pirate_rig/leg_back.png',  px: 46,  py: 22,  ox: 276, oy: 314 },
  leg_front: { src: 'assets/boss_pirate_rig/leg_front.png', px: 112, py: 22,  ox: 171, oy: 314 },
  arm_off:   { src: 'assets/boss_pirate_rig/arm_off.png',   px: 103, py: 108, ox: 142, oy: 170 },
  torso:     { src: 'assets/boss_pirate_rig/torso.png',     px: 202, py: 236, ox: 228, oy: 240 },
  head:      { src: 'assets/boss_pirate_rig/head.png',      px: 88,  py: 125, ox: 238, oy: 125 },
  arm_sword: { src: 'assets/boss_pirate_rig/arm_sword.png', px: 21,  py: 108, ox: 299, oy: 180 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 7-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * Pirate Lord boss (`pirate_lord`), featuring tattered admiral coat sway,
 * skeletal stride, flaming spectral cutlass cleave, and glowing cyan aura VFX.
 */
export class PirateBossRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<PirateBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as PirateBoneKey[]) {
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
    key: PirateBoneKey,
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
    let headRot = breath * 2.0;
    let legBRot = 0;
    let legFRot = 0;
    let coatRot = Math.sin(time * 3.4) * 5;
    let armOffRot = -breath * 2.5;
    let armSwordRot = breath * 2.5;

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      torsoDy = -5 * wp;
      torsoRot = -11 * wp;
      headRot = -10 * wp + Math.sin(time * 18) * 3;
      coatRot = -16 * wp + Math.sin(time * 10) * 6;
      armOffRot = -36 * wp;
      armSwordRot = -52 * wp + Math.sin(time * 18) * 4;
    } else if (isAttacking) {
      // 3-phase spectral cutlass cleave: windup -> cleave -> smoothstep recovery
      if (atkP < 0.32) {
        const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
        torsoDx = -5 * e;
        torsoRot = -12 * e;
        headRot = -6 * e;
        legFRot = 10 * e;
        legBRot = -8 * e;
        coatRot = 10 * e;
        armOffRot = lerp(0, -24, e);
        armSwordRot = lerp(0, -56, e);
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.32) / 0.32) * Math.PI * 0.5);
        torsoDx = lerp(-5, 9, e);
        torsoRot = lerp(-12, 18, e);
        headRot = lerp(-6, 10, e);
        legFRot = lerp(10, -14, e);
        legBRot = lerp(-8, 14, e);
        coatRot = lerp(10, -18, e);
        armOffRot = lerp(-24, 34, e);
        armSwordRot = lerp(-56, 74, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        torsoDx = lerp(9, 0, e);
        torsoRot = lerp(18, 0, e);
        headRot = lerp(10, 0, e);
        legFRot = lerp(-14, 0, e);
        legBRot = lerp(14, 0, e);
        coatRot = lerp(-18, 0, e);
        armOffRot = lerp(34, 0, e);
        armSwordRot = lerp(74, 0, e);
      }
    } else if (isMoving) {
      const stride = Math.sin(anim.walkPhase * 1.1);
      torsoDy = -Math.abs(stride) * 4.0;
      torsoRot = 3 + Math.cos(anim.walkPhase * 1.1) * 4.0;
      headRot = -2 + Math.sin(anim.walkPhase * 2.2) * 2.2;
      legFRot = stride * 22;
      legBRot = -stride * 22;
      coatRot = -9 - Math.abs(stride) * 7;
      armOffRot = -stride * 18;
      armSwordRot = stride * 14;
    }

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

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Natively faces RIGHT (+X)
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Subtle spectral teal mist backdrop
    if (!isFrozen) {
      const p = 0.75 + Math.sin(time * 4.6) * 0.25;
      const g = ctx.createRadialGradient(0, -TARGET_HEIGHT_PX * 0.5, 8, 0, -TARGET_HEIGHT_PX * 0.5, 68);
      g.addColorStop(0, `rgba(45, 212, 191, ${0.34 * p})`);
      g.addColorStop(0.6, `rgba(14, 116, 144, ${0.18 * p})`);
      g.addColorStop(1, 'rgba(14, 116, 144, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.5, 68, 0, Math.PI * 2);
      ctx.fill();
    }

    const [ctX, ctY] = fk(BONE_SPECS.coat_tail.ox, BONE_SPECS.coat_tail.oy);
    const [lbX, lbY] = fk(BONE_SPECS.leg_back.ox, BONE_SPECS.leg_back.oy);
    const [lfX, lfY] = fk(BONE_SPECS.leg_front.ox, BONE_SPECS.leg_front.oy);
    const [aoX, aoY] = fk(BONE_SPECS.arm_off.ox, BONE_SPECS.arm_off.oy);
    const [hdX, hdY] = fk(BONE_SPECS.head.ox, BONE_SPECS.head.oy);
    const [asX, asY] = fk(BONE_SPECS.arm_sword.ox, BONE_SPECS.arm_sword.oy);

    this.drawBoneAt(ctx, 'coat_tail', ctX, ctY, torsoRot + coatRot);
    this.drawBoneAt(ctx, 'leg_back', lbX, lbY, legBRot);
    this.drawBoneAt(ctx, 'leg_front', lfX, lfY, legFRot);
    this.drawBoneAt(ctx, 'arm_off', aoX, aoY, torsoRot + armOffRot);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'head', hdX, hdY, torsoRot + headRot);
    this.drawBoneAt(ctx, 'arm_sword', asX, asY, torsoRot + armSwordRot);

    // Rising spectral soul wisps
    if (!isFrozen) {
      for (let i = 0; i < 8; i++) {
        const life = (time * (0.65 + (i % 3) * 0.2) + i * 0.29) % 1;
        const ex = Math.sin(i * 2.2 + time * 2.6) * 28;
        const ey = -12 - life * 118;
        const a = Math.sin(life * Math.PI) * 0.85;
        ctx.fillStyle = i % 2 === 0 ? `rgba(103, 232, 249, ${a})` : `rgba(45, 212, 191, ${a})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.5 + (1 - life) * 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Spectral Cyan Cutlass Slash Arc VFX
    if (isAttacking && atkP > 0.36 && atkP < 0.84) {
      const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(26, -54, 58, -1.15, 0.72);
      ctx.stroke();
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(28, -54, 55, -1.02, 0.62);
      ctx.stroke();
      ctx.restore();
    } else if (isSkillWindup) {
      const ringT = (time * 2.4) % 1;
      const ringR = 28 + ringT * 58;
      ctx.save();
      ctx.globalAlpha = (1 - ringT) * 0.72;
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, -TARGET_HEIGHT_PX * 0.44, ringR, ringR * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return TARGET_HEIGHT_PX - torsoDy;
  }
}
