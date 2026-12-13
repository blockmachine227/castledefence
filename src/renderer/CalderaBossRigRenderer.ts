import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

type CalderaBoneKey =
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

interface CalderaFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legBRot?: number;
  legFRot?: number;
  armBRot?: number;
  armFRot?: number;
}

const TARGET_HEIGHT_PX = 158;
const SOURCE_CHAR_HEIGHT = 430;
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 430;
const TORSO_OX = 200;
const TORSO_OY = 276;

const BONE_SPECS: Record<CalderaBoneKey, BoneSpec> = {
  leg_back:  { src: 'assets/caldera_boss_rig/leg_back.svg',  px: 54,  py: 24,  ox: 158, oy: 288 },
  leg_front: { src: 'assets/caldera_boss_rig/leg_front.svg', px: 48,  py: 24,  ox: 242, oy: 288 },
  torso:     { src: 'assets/caldera_boss_rig/torso.svg',     px: 108, py: 152, ox: 200, oy: 276 },
  head:      { src: 'assets/caldera_boss_rig/head.svg',      px: 52,  py: 92,  ox: 212, oy: 174 },
  arm_back:  { src: 'assets/caldera_boss_rig/arm_back.svg',  px: 94,  py: 58,  ox: 130, oy: 194 },
  arm_front: { src: 'assets/caldera_boss_rig/arm_front.svg', px: 44,  py: 54,  ox: 274, oy: 192 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 6-Bone Hierarchical Forward-Kinematics skeletal rig renderer for the
 * second Volcanic Caldera boss (`caldera_colossus`), facing right (+X) with
 * colossal molten-basalt boulder fists, walk cycle, and sweeping fist smash.
 */
export class CalderaBossRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<CalderaBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as CalderaBoneKey[]) {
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
    key: CalderaBoneKey,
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

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: CalderaFKPose): void {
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

    const [lbX, lbY] = fk(BONE_SPECS.leg_back.ox, BONE_SPECS.leg_back.oy);
    const [lfX, lfY] = fk(BONE_SPECS.leg_front.ox, BONE_SPECS.leg_front.oy);
    const [hdX, hdY] = fk(BONE_SPECS.head.ox, BONE_SPECS.head.oy);
    const [abX, abY] = fk(BONE_SPECS.arm_back.ox, BONE_SPECS.arm_back.oy);
    const [afX, afY] = fk(BONE_SPECS.arm_front.ox, BONE_SPECS.arm_front.oy);

    this.drawBoneAt(ctx, 'leg_back', lbX, lbY, p.legBRot ?? 0);
    this.drawBoneAt(ctx, 'leg_front', lfX, lfY, p.legFRot ?? 0);
    this.drawBoneAt(ctx, 'arm_back', abX, abY, torsoRot + (p.armBRot ?? 0));
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'head', hdX, hdY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'arm_front', afX, afY, torsoRot + (p.armFRot ?? 0));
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
    const pose: CalderaFKPose = {
      torsoDy: breath * 1.5,
      headRot: breath * 1.8,
      armBRot: breath * 2.0,
      armFRot: -breath * 2.0,
    };

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      pose.torsoDy = -5 * wp;
      pose.torsoRot = -12 * wp;
      pose.headRot = -14 * wp;
      pose.armFRot = -54 * wp;
      pose.armBRot = -44 * wp;
    } else if (isAttacking) {
      // 1) Windup (0..0.30) -> 2) Colossal Boulder Fist Smash (0.30..0.64) -> 3) Recovery (0.64..1.0)
      if (atkP < 0.30) {
        const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
        pose.torsoDx = -5 * e;
        pose.torsoRot = -14 * e;
        pose.headRot = -6 * e;
        pose.legBRot = -8 * e;
        pose.legFRot = 10 * e;
        pose.armFRot = lerp(0, -58, e);
        pose.armBRot = lerp(0, -48, e);
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.30) / 0.34) * Math.PI * 0.5);
        pose.torsoDx = lerp(-5, 9, e);
        pose.torsoRot = lerp(-14, 22, e);
        pose.headRot = lerp(-6, 10, e);
        pose.legBRot = lerp(-8, 12, e);
        pose.legFRot = lerp(10, -14, e);
        pose.armFRot = lerp(-58, 82, e);
        pose.armBRot = lerp(-48, 68, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        pose.torsoDx = lerp(9, 0, e);
        pose.torsoRot = lerp(22, 0, e);
        pose.headRot = lerp(10, 0, e);
        pose.legBRot = lerp(12, 0, e);
        pose.legFRot = lerp(-14, 0, e);
        pose.armFRot = lerp(82, 0, e);
        pose.armBRot = lerp(68, 0, e);
      }
    } else if (isMoving) {
      const stride = Math.sin(anim.walkPhase * 1.0);
      pose.torsoDy = -Math.abs(stride) * 4.5;
      pose.torsoRot = 3 + Math.cos(anim.walkPhase * 1.0) * 4.2;
      pose.headRot = -2 + Math.sin(anim.walkPhase * 2.0) * 2.0;
      pose.legFRot = stride * 20;
      pose.legBRot = -stride * 20;
      pose.armFRot = -stride * 16;
      pose.armBRot = stride * 16;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Flipped artwork naturally faces RIGHT (+X); mirror only when facingLeft.
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Volcanic Heat Haze Backdrop Aura
    if (!isFrozen) {
      const heatPulse = 0.78 + Math.sin(time * 5.0) * 0.22;
      const heatGrad = ctx.createRadialGradient(0, -TARGET_HEIGHT_PX * 0.48, 10, 0, -TARGET_HEIGHT_PX * 0.48, 72);
      heatGrad.addColorStop(0, `rgba(251, 146, 60, ${0.42 * heatPulse})`);
      heatGrad.addColorStop(0.55, `rgba(220, 38, 38, ${0.24 * heatPulse})`);
      heatGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = heatGrad;
      ctx.beginPath();
      ctx.arc(0, -TARGET_HEIGHT_PX * 0.48, 72, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawHierarchy(ctx, pose);

    // Rising Volcanic Embers & Smoke Wisps
    if (!isFrozen) {
      for (let eIdx = 0; eIdx < 12; eIdx++) {
        const life = (time * (0.65 + (eIdx % 4) * 0.18) + eIdx * 0.27) % 1;
        const ex = Math.sin(eIdx * 2.1 + time * 2.4) * (26 + (eIdx % 3) * 10);
        const ey = -10 - life * 128;
        const eAlpha = Math.sin(life * Math.PI) * 0.92;
        ctx.fillStyle = eIdx % 3 === 0 ? `rgba(254, 240, 138, ${eAlpha})` : `rgba(249, 115, 22, ${eAlpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 + (1 - life) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let sIdx = 0; sIdx < 5; sIdx++) {
        const sLife = (time * 0.42 + sIdx * 0.2) % 1;
        const sx = -24 + (sIdx % 3) * 24 + Math.sin(time * 2.0 + sIdx * 1.7) * 7;
        const sy = -68 - sLife * 58;
        const sAlpha = Math.sin(sLife * Math.PI) * 0.34;
        ctx.fillStyle = `rgba(68, 64, 60, ${sAlpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + sLife * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Colossal Fist Smash Arc & Ground Magma Shockwave
    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      const alpha = clamp01(imp);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(24, -42, 54, -1.05, 0.72);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(34, 12, 26 + (1 - alpha) * 26, 11 + (1 - alpha) * 10, 0, 0, Math.PI * 2);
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
