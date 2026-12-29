import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type DesertUnitId =
  | 'egypt_mummy'
  | 'egypt_anubis_guard'
  | 'egypt_sand_archer'
  | 'egypt_scarab'
  | 'egypt_thoth_priest'
  | 'egypt_bastet_runner'
  | 'egypt_horus_falcon'
  | 'egypt_pharaoh'
  | 'egypt_sphinx';

interface DesertUnitConfig {
  src: string;
  targetHeight: number;
  attackDur: number;
  walkFreq: number;
  walkBob: number;
  walkTiltDeg: number;
  motion: 'walk' | 'scuttle' | 'sprint' | 'float' | 'fly' | 'boss_float' | 'boss_stomp';
  slashColor?: string;
  glowColor?: string;
  /** Anchor y offset relative to sprite bottom (0 = bottom rests at ground) */
  footOffset?: number;
}

const DESERT_CONFIGS: Record<DesertUnitId, DesertUnitConfig> = {
  egypt_mummy: {
    src: 'assets/desert_rig/egypt_mummy.png',
    targetHeight: 68,
    attackDur: 0.30,
    walkFreq: 1.0,
    walkBob: 3.4,
    walkTiltDeg: 5.5,
    motion: 'walk',
    slashColor: '#2dd4bf',
  },
  egypt_anubis_guard: {
    src: 'assets/desert_rig/egypt_anubis_guard.png',
    targetHeight: 82,
    attackDur: 0.34,
    walkFreq: 0.9,
    walkBob: 3.6,
    walkTiltDeg: 4.5,
    motion: 'walk',
    slashColor: '#fbbf24',
  },
  egypt_sand_archer: {
    src: 'assets/desert_rig/egypt_sand_archer.png',
    targetHeight: 68,
    attackDur: 0.28,
    walkFreq: 1.1,
    walkBob: 3.0,
    walkTiltDeg: 4.0,
    motion: 'walk',
    glowColor: '#fef08a',
  },
  egypt_scarab: {
    src: 'assets/desert_rig/egypt_scarab.png',
    targetHeight: 48,
    attackDur: 0.22,
    walkFreq: 2.3,
    walkBob: 2.8,
    walkTiltDeg: 6.0,
    motion: 'scuttle',
    glowColor: '#fbbf24',
  },
  egypt_thoth_priest: {
    src: 'assets/desert_rig/egypt_thoth_priest.png',
    targetHeight: 74,
    attackDur: 0.30,
    walkFreq: 1.0,
    walkBob: 4.5,
    walkTiltDeg: 3.5,
    motion: 'float',
    glowColor: '#38bdf8',
    footOffset: 6,
  },
  egypt_bastet_runner: {
    src: 'assets/desert_rig/egypt_bastet_runner.png',
    targetHeight: 68,
    attackDur: 0.24,
    walkFreq: 1.65,
    walkBob: 5.2,
    walkTiltDeg: 8.5,
    motion: 'sprint',
    slashColor: '#facc15',
  },
  egypt_horus_falcon: {
    src: 'assets/desert_rig/egypt_horus_falcon.png',
    targetHeight: 78,
    attackDur: 0.26,
    walkFreq: 1.0,
    walkBob: 7.0,
    walkTiltDeg: 6.0,
    motion: 'fly',
    slashColor: '#38bdf8',
    glowColor: '#fef08a',
  },
  egypt_pharaoh: {
    src: 'assets/desert_rig/egypt_pharaoh.png',
    targetHeight: 146,
    attackDur: 0.48,
    walkFreq: 0.7,
    walkBob: 5.5,
    walkTiltDeg: 3.5,
    motion: 'boss_float',
    glowColor: '#fbbf24',
    footOffset: 10,
  },
  egypt_sphinx: {
    src: 'assets/desert_rig/egypt_sphinx.png',
    targetHeight: 122,
    attackDur: 0.50,
    walkFreq: 0.65,
    walkBob: 4.2,
    walkTiltDeg: 4.0,
    motion: 'boss_stomp',
    slashColor: '#f59e0b',
    glowColor: '#fef08a',
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * High-craft painterly sprite renderer with expressive procedural motion rigs
 * for all 9 Ancient Egyptian Desert Oasis enemies, matching NecropolisRigRenderer
 * in visual fidelity, hit-flash/freeze filtering, and attack/skill choreography.
 */
export class DesertRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<DesertUnitId, HTMLImageElement>();
  private readonly readyUnits = new Set<DesertUnitId>();

  constructor() {
    for (const unitId of Object.keys(DESERT_CONFIGS) as DesertUnitId[]) {
      const cfg = DESERT_CONFIGS[unitId];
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

  isReady(configId: string): configId is DesertUnitId {
    return this.readyUnits.has(configId as DesertUnitId);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const unitId = enemy.configId as DesertUnitId;
    const cfg = DESERT_CONFIGS[unitId];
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
      const flap = isFrozen ? 0 : Math.sin(time * 8.2 + phaseSeed);
      dy += flap * cfg.walkBob;
      rotDeg = isFrozen ? 0 : flap * cfg.walkTiltDeg;
      sx = 1 - flap * 0.04;
      sy = 1 + flap * 0.06;
    } else if (cfg.motion === 'float' || cfg.motion === 'boss_float') {
      const hover = isFrozen ? 0 : Math.sin(time * 3.4 + phaseSeed);
      dy += hover * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.2 + phaseSeed) * cfg.walkTiltDeg;
      sy = 1 + breath * 0.025;
      sx = 1 - breath * 0.015;
    } else if (cfg.motion === 'scuttle') {
      if (isMoving) {
        dy -= Math.abs(Math.sin(walkPhase)) * cfg.walkBob;
        rotDeg = Math.sin(walkPhase * 2) * cfg.walkTiltDeg;
        sx = 1 + Math.sin(walkPhase * 2) * 0.05;
        sy = 1 - Math.sin(walkPhase * 2) * 0.05;
      } else {
        sx = 1 + breath * 0.03;
        sy = 1 - breath * 0.03;
      }
    } else if (cfg.motion === 'sprint') {
      if (isMoving) {
        const hop = Math.abs(Math.sin(walkPhase));
        dy -= hop * cfg.walkBob;
        rotDeg = 6 + Math.sin(walkPhase) * cfg.walkTiltDeg;
        sx = 1 + (1 - hop) * 0.07;
        sy = 1 + hop * 0.07 - 0.03;
      } else {
        sy = 1 + breath * 0.03;
        sx = 1 - breath * 0.02;
      }
    } else if (cfg.motion === 'boss_stomp') {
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
        sx = 1 + (1 - step) * 0.035;
        sy = 1 - (1 - step) * 0.03;
      } else {
        sy = 1 + breath * 0.022;
        sx = 1 - breath * 0.015;
      }
    }

    // 2. Attack wind-up -> lunge/slash -> recovery choreography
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
        rotDeg -= (cfg.motion === 'walk' || cfg.motion === 'sprint' ? 14 : 9) * e;
        sx *= 1 - 0.05 * e;
        sy *= 1 + 0.06 * e;
      } else if (atkP < 0.62) {
        const e = Math.sin(((atkP - 0.30) / 0.32) * Math.PI * 0.5);
        dx += (cfg.motion === 'boss_stomp' ? 14 : 11) * e;
        rotDeg += (cfg.motion === 'sprint' ? 18 : 13) * e;
        sx *= 1 + 0.09 * e;
        sy *= 1 - 0.06 * e;
      } else {
        const e = (atkP - 0.62) / 0.38;
        dx += lerp(cfg.motion === 'boss_stomp' ? 14 : 11, 0, e);
        rotDeg += lerp(cfg.motion === 'sprint' ? 18 : 13, 0, e);
      }
    }

    const drawH = cfg.targetHeight;
    const drawW = (img.naturalWidth / img.naturalHeight) * drawH;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // All desert sprites face RIGHT natively; flip cleanly when moving left
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Subtle radiant solar halo behind Pharaoh & Thoth Priest when casting or idling
    if ((unitId === 'egypt_pharaoh' || unitId === 'egypt_thoth_priest') && !isFrozen && enemy.hitFlashTimer <= 0) {
      const pulse = 0.72 + Math.sin(time * 4.8 + phaseSeed) * 0.28;
      const haloR = unitId === 'egypt_pharaoh' ? 58 : 26;
      const haloY = -drawH * (unitId === 'egypt_pharaoh' ? 0.58 : 0.66) + dy;
      const grad = ctx.createRadialGradient(dx, haloY, 4, dx, haloY, haloR * (isSkillWindup ? 1.35 : 1));
      if (unitId === 'egypt_pharaoh') {
        grad.addColorStop(0, `rgba(254, 240, 138, ${0.42 * pulse})`);
        grad.addColorStop(0.55, `rgba(245, 158, 11, ${0.18 * pulse})`);
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      } else {
        grad.addColorStop(0, `rgba(103, 232, 249, ${0.36 * pulse})`);
        grad.addColorStop(0.6, `rgba(56, 189, 248, ${0.14 * pulse})`);
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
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

    // Attack VFX overlays (golden slash arcs / solar cast pulses)
    if (isAttacking && atkP > 0.34 && atkP < 0.80) {
      const vfxAlpha = Math.sin(((atkP - 0.34) / 0.46) * Math.PI);
      if (cfg.slashColor) {
        this.drawSlashArc(
          ctx,
          drawW * 0.24,
          -drawH * 0.46 + dy,
          unitId === 'egypt_sphinx' ? 46 : unitId === 'egypt_anubis_guard' ? 34 : 26,
          cfg.slashColor,
          unitId === 'egypt_sphinx' ? 4.2 : 3.2,
          vfxAlpha,
        );
      } else if (cfg.glowColor) {
        ctx.save();
        ctx.globalAlpha = vfxAlpha * 0.85;
        const gx = drawW * 0.34;
        const gy = -drawH * (unitId === 'egypt_scarab' ? 0.55 : 0.62) + dy;
        const gr = unitId === 'egypt_pharaoh' ? 34 : 18;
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

    // Boss skill windup expanding solar ring
    if (isSkillWindup) {
      const ringT = (time * 2.4) % 1;
      const ringR = 26 + ringT * 62;
      ctx.save();
      ctx.globalAlpha = (1 - ringT) * 0.72;
      ctx.strokeStyle = unitId === 'egypt_pharaoh' ? '#fef08a' : '#f59e0b';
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
    ctx.strokeStyle = '#fefce8';
    ctx.lineWidth = lineWidth * 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.5, -Math.PI * 0.40, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }
}
