import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type AbyssalUnitId =
  | 'abyss_murloc'
  | 'abyss_coral_golem'
  | 'abyss_nautilus_archer'
  | 'abyss_piranha'
  | 'abyss_siren_mage'
  | 'abyss_jelly_dasher'
  | 'abyss_manta_ray'
  | 'abyss_kraken'
  | 'abyss_leviathan';

interface AbyssalUnitConfig {
  src: string;
  targetHeight: number;
  attackDur: number;
  walkFreq: number;
  walkBob: number;
  walkTiltDeg: number;
  motion: 'walk' | 'stomp' | 'float' | 'dart' | 'glide' | 'fly' | 'boss_writhe' | 'boss_stomp';
  slashColor?: string;
  glowColor?: string;
  footOffset?: number;
}

const ABYSSAL_CONFIGS: Record<AbyssalUnitId, AbyssalUnitConfig> = {
  abyss_murloc: {
    src: 'assets/abyssal_rig/abyss_murloc.png',
    targetHeight: 68,
    attackDur: 0.28,
    walkFreq: 1.15,
    walkBob: 3.8,
    walkTiltDeg: 6.0,
    motion: 'walk',
    slashColor: '#fb7185',
  },
  abyss_coral_golem: {
    src: 'assets/abyssal_rig/abyss_coral_golem.png',
    targetHeight: 84,
    attackDur: 0.36,
    walkFreq: 0.85,
    walkBob: 3.8,
    walkTiltDeg: 4.5,
    motion: 'stomp',
    slashColor: '#22d3ee',
  },
  abyss_nautilus_archer: {
    src: 'assets/abyssal_rig/abyss_nautilus_archer.png',
    targetHeight: 68,
    attackDur: 0.28,
    walkFreq: 1.0,
    walkBob: 4.2,
    walkTiltDeg: 4.0,
    motion: 'float',
    glowColor: '#67e8f9',
    footOffset: 6,
  },
  abyss_piranha: {
    src: 'assets/abyssal_rig/abyss_piranha.png',
    targetHeight: 54,
    attackDur: 0.22,
    walkFreq: 2.2,
    walkBob: 4.2,
    walkTiltDeg: 7.5,
    motion: 'dart',
    slashColor: '#f43f5e',
    footOffset: 8,
  },
  abyss_siren_mage: {
    src: 'assets/abyssal_rig/abyss_siren_mage.png',
    targetHeight: 78,
    attackDur: 0.30,
    walkFreq: 1.0,
    walkBob: 5.0,
    walkTiltDeg: 3.5,
    motion: 'float',
    glowColor: '#22d3ee',
    footOffset: 8,
  },
  abyss_jelly_dasher: {
    src: 'assets/abyssal_rig/abyss_jelly_dasher.png',
    targetHeight: 68,
    attackDur: 0.24,
    walkFreq: 1.6,
    walkBob: 5.4,
    walkTiltDeg: 6.5,
    motion: 'glide',
    glowColor: '#a78bfa',
    footOffset: 8,
  },
  abyss_manta_ray: {
    src: 'assets/abyssal_rig/abyss_manta_ray.png',
    targetHeight: 76,
    attackDur: 0.26,
    walkFreq: 1.0,
    walkBob: 7.2,
    walkTiltDeg: 6.0,
    motion: 'fly',
    slashColor: '#38bdf8',
    glowColor: '#67e8f9',
  },
  abyss_kraken: {
    src: 'assets/abyssal_rig/abyss_kraken.png',
    targetHeight: 148,
    attackDur: 0.48,
    walkFreq: 0.75,
    walkBob: 5.5,
    walkTiltDeg: 4.0,
    motion: 'boss_writhe',
    slashColor: '#22d3ee',
    glowColor: '#818cf8',
    footOffset: 6,
  },
  abyss_leviathan: {
    src: 'assets/abyssal_rig/abyss_leviathan.png',
    targetHeight: 132,
    attackDur: 0.50,
    walkFreq: 0.68,
    walkBob: 4.5,
    walkTiltDeg: 4.2,
    motion: 'boss_stomp',
    slashColor: '#fb7185',
    glowColor: '#22d3ee',
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * High-craft painterly sprite renderer with expressive underwater/abyssal motion
 * rigs for all 9 Abyssal Coral Temple enemies, matching Volcanic & Necropolis quality.
 */
export class AbyssalRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<AbyssalUnitId, HTMLImageElement>();
  private readonly readyUnits = new Set<AbyssalUnitId>();

  constructor() {
    for (const unitId of Object.keys(ABYSSAL_CONFIGS) as AbyssalUnitId[]) {
      const cfg = ABYSSAL_CONFIGS[unitId];
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.images.set(unitId, img);
          this.readyUnits.add(unitId);
        }
      };
      img.src = cfg.src;
    }
  }

  isReady(configId: string): configId is AbyssalUnitId {
    return this.readyUnits.has(configId as AbyssalUnitId);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const unitId = enemy.configId as AbyssalUnitId;
    const cfg = ABYSSAL_CONFIGS[unitId];
    const img = this.images.get(unitId);
    if (!img || img.naturalHeight <= 0) return cfg.targetHeight;

    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / cfg.attackDur) : 0;
    const isSkillWindup = enemy.bossSkillWindup > 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const breath = isFrozen ? 0 : Math.sin(time * 3.2 + phaseSeed);
    const walkPhase = anim.walkPhase * cfg.walkFreq;

    let dx = 0;
    let dy = -(cfg.footOffset ?? 0);
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;

    // 1. Motion archetype choreography
    if (cfg.motion === 'fly') {
      const flap = isFrozen ? 0 : Math.sin(time * 7.8 + phaseSeed);
      dy += flap * cfg.walkBob;
      rotDeg = isFrozen ? 0 : flap * cfg.walkTiltDeg;
      sx = 1 - flap * 0.04;
      sy = 1 + flap * 0.06;
    } else if (cfg.motion === 'float') {
      const hover = isFrozen ? 0 : Math.sin(time * 3.6 + phaseSeed);
      dy += hover * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.4 + phaseSeed) * cfg.walkTiltDeg;
      sy = 1 + breath * 0.028;
      sx = 1 - breath * 0.015;
    } else if (cfg.motion === 'glide') {
      // Jellyfish rhythmic bell propulsion pulse
      const bell = isFrozen ? 0 : Math.sin(time * 6.5 + phaseSeed);
      dy += bell * cfg.walkBob;
      rotDeg = isFrozen ? 0 : 8 + Math.sin(time * 3.2 + phaseSeed) * cfg.walkTiltDeg;
      sx = 1 + bell * 0.08;
      sy = 1 - bell * 0.07;
    } else if (cfg.motion === 'dart') {
      if (isMoving) {
        dy += Math.sin(walkPhase * 1.4) * cfg.walkBob;
        rotDeg = Math.sin(walkPhase * 1.8) * cfg.walkTiltDeg;
        sx = 1 + Math.sin(walkPhase * 2) * 0.05;
        sy = 1 - Math.sin(walkPhase * 2) * 0.05;
      } else {
        sx = 1 + breath * 0.03;
        sy = 1 - breath * 0.03;
      }
    } else if (cfg.motion === 'boss_writhe') {
      const writhe = isFrozen ? 0 : Math.sin(time * 4.2 + phaseSeed);
      dy += writhe * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.4 + phaseSeed) * cfg.walkTiltDeg;
      sx = 1 + writhe * 0.04;
      sy = 1 - writhe * 0.035;
    } else if (cfg.motion === 'stomp' || cfg.motion === 'boss_stomp') {
      if (isMoving) {
        const step = Math.abs(Math.sin(walkPhase));
        dy -= step * cfg.walkBob;
        rotDeg = Math.sin(walkPhase) * cfg.walkTiltDeg;
        sx = 1 + (1 - step) * 0.04;
        sy = 1 - (1 - step) * 0.035;
      } else {
        sy = 1 + breath * 0.02;
        sx = 1 - breath * 0.015;
      }
    } else {
      // Standard walk
      if (isMoving) {
        const step = Math.abs(Math.sin(walkPhase));
        dy -= step * cfg.walkBob;
        rotDeg = Math.sin(walkPhase) * cfg.walkTiltDeg;
        sx = 1 + (1 - step) * 0.038;
        sy = 1 - (1 - step) * 0.032;
      } else {
        sy = 1 + breath * 0.025;
        sx = 1 - breath * 0.015;
      }
    }

    // 2. Attack wind-up -> lunge/strike -> recovery choreography
    if (isSkillWindup) {
      const pulse = Math.sin(time * 16) * 0.5 + 0.5;
      dy -= 6 + pulse * 4;
      rotDeg -= 8;
      sx *= 1.04 + pulse * 0.04;
      sy *= 1.06 + pulse * 0.04;
    } else if (isAttacking) {
      if (atkP < 0.30) {
        const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
        dx -= 5 * e;
        rotDeg -= (cfg.motion === 'walk' || cfg.motion === 'dart' ? 14 : 9) * e;
        sx *= 1 - 0.05 * e;
        sy *= 1 + 0.06 * e;
      } else if (atkP < 0.62) {
        const e = Math.sin(((atkP - 0.30) / 0.32) * Math.PI * 0.5);
        dx += (cfg.motion === 'boss_stomp' ? 14 : 11) * e;
        rotDeg += (cfg.motion === 'dart' ? 16 : 12) * e;
        sx *= 1 + 0.09 * e;
        sy *= 1 - 0.06 * e;
      } else {
        const e = (atkP - 0.62) / 0.38;
        dx += lerp(cfg.motion === 'boss_stomp' ? 14 : 11, 0, e);
        rotDeg += lerp(cfg.motion === 'dart' ? 16 : 12, 0, e);
      }
    }

    const drawH = cfg.targetHeight;
    const drawW = (img.naturalWidth / img.naturalHeight) * drawH;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // All abyssal sprites face RIGHT natively; flip cleanly when moving left
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Subtle bioluminescent halo behind Siren, Jellyfish, and Kraken
    if (
      (unitId === 'abyss_siren_mage' ||
        unitId === 'abyss_jelly_dasher' ||
        unitId === 'abyss_kraken') &&
      !isFrozen &&
      enemy.hitFlashTimer <= 0
    ) {
      const pulse = 0.72 + Math.sin(time * 4.8 + phaseSeed) * 0.28;
      const haloR = unitId === 'abyss_kraken' ? 62 : 28;
      const haloY = -drawH * (unitId === 'abyss_kraken' ? 0.56 : 0.62) + dy;
      const grad = ctx.createRadialGradient(dx, haloY, 4, dx, haloY, haloR * (isSkillWindup ? 1.35 : 1));
      if (unitId === 'abyss_jelly_dasher') {
        grad.addColorStop(0, `rgba(167, 139, 250, ${0.40 * pulse})`);
        grad.addColorStop(0.55, `rgba(34, 211, 238, ${0.18 * pulse})`);
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        grad.addColorStop(0, `rgba(103, 232, 249, ${0.38 * pulse})`);
        grad.addColorStop(0.55, `rgba(6, 182, 212, ${0.16 * pulse})`);
        grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, haloY, haloR * (isSkillWindup ? 1.35 : 1), 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw sprite anchored at feet (0, 0)
    ctx.save();
    ctx.translate(dx, dy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.scale(sx * anim.scaleX, sy * anim.scaleY);
    ctx.drawImage(
      getFilteredSprite(img, this.filterMode),
      -drawW / 2,
      -drawH,
      drawW,
      drawH,
    );
    ctx.restore();

    // Attack VFX overlays (coral/aqua slash arcs & bioluminescent pulses)
    if (isAttacking && atkP > 0.34 && atkP < 0.80) {
      const vfxAlpha = Math.sin(((atkP - 0.34) / 0.46) * Math.PI);
      if (cfg.slashColor) {
        this.drawSlashArc(
          ctx,
          drawW * 0.24,
          -drawH * 0.46 + dy,
          unitId === 'abyss_leviathan' || unitId === 'abyss_kraken' ? 46 : unitId === 'abyss_coral_golem' ? 34 : 26,
          cfg.slashColor,
          unitId === 'abyss_leviathan' || unitId === 'abyss_kraken' ? 4.2 : 3.2,
          vfxAlpha,
        );
      } else if (cfg.glowColor) {
        ctx.save();
        ctx.globalAlpha = vfxAlpha * 0.85;
        const gx = drawW * 0.34;
        const gy = -drawH * 0.58 + dy;
        const gr = 20;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, cfg.glowColor);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Boss skill windup expanding abyssal ring
    if (isSkillWindup) {
      const ringT = (time * 2.4) % 1;
      const ringR = 26 + ringT * 64;
      ctx.save();
      ctx.globalAlpha = (1 - ringT) * 0.74;
      ctx.strokeStyle = unitId === 'abyss_kraken' ? '#22d3ee' : '#fb7185';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.42 + dy, ringR, ringR * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return cfg.targetHeight - dy;
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    lineWidth: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp01(alpha) * 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.48, Math.PI * 0.36);
    ctx.stroke();
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = lineWidth * 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.5, -Math.PI * 0.40, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }
}
