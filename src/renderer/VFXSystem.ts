import type { Vec2 } from '../types';

export interface PersistentDecal {
  kind: 'crater' | 'scorch' | 'battle_mark';
  position: Vec2;
  radius: number;
  rotation: number;
  elapsed: number;
  duration: number;
  color: string;
}

export interface SlashArcEffect {
  position: Vec2;
  angle: number;
  radius: number;
  color: string;
  elapsed: number;
  duration: number;
  flip: number;
}

export interface ShockwaveRing {
  position: Vec2;
  maxRadius: number;
  color: string;
  elapsed: number;
  duration: number;
  lineWidth: number;
}

export interface FallingMeteorVfx {
  startPos: Vec2;
  targetPos: Vec2;
  radius: number;
  elapsed: number;
  duration: number;
}

export interface VfxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  elapsed: number;
  duration: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'shard';
}

/**
 * Commercial-grade VFX manager decoupled from core simulation:
 * - Persistent ground decals (scorched craters, faded battle residue)
 * - Curved melee weapon slash arcs
 * - Expanding impact shockwave rings
 * - Sky-falling meteor fireball + telegraph ring
 * - Multi-layer fire, smoke, and debris particles
 */
export class VFXSystem {
  private readonly decals: PersistentDecal[] = [];
  private readonly slashArcs: SlashArcEffect[] = [];
  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly meteors: FallingMeteorVfx[] = [];
  private readonly particles: VfxParticle[] = [];

  addCrater(position: Vec2, radius: number, isMeteor = false): void {
    if (this.decals.length > 45) {
      this.decals.shift();
    }
    this.decals.push({
      kind: isMeteor ? 'scorch' : 'crater',
      position: { ...position },
      radius: Math.max(16, radius * 0.42),
      rotation: Math.random() * Math.PI * 2,
      elapsed: 0,
      duration: isMeteor ? 22 : 16,
      color: isMeteor ? '#1c120c' : '#29221c',
    });
  }

  addBattleMark(position: Vec2, color: string, isBoss = false): void {
    if (this.decals.length > 45) {
      this.decals.shift();
    }
    this.decals.push({
      kind: 'battle_mark',
      position: { ...position },
      radius: isBoss ? 24 : 11,
      rotation: Math.random() * Math.PI * 2,
      elapsed: 0,
      duration: isBoss ? 20 : 11,
      color,
    });
  }

  addSlashArc(attackerPos: Vec2, targetPos: Vec2, color: string, isHero: boolean): void {
    const angle = Math.atan2(targetPos.y - attackerPos.y, targetPos.x - attackerPos.x);
    this.slashArcs.push({
      position: { x: attackerPos.x, y: attackerPos.y - 4 },
      angle,
      radius: isHero ? 36 : 20,
      color,
      elapsed: 0,
      duration: isHero ? 0.24 : 0.2,
      flip: Math.random() > 0.5 ? 1 : -1,
    });
  }

  addRangedCastBurst(
    attackerPos: Vec2,
    targetPos: Vec2,
    color: string,
    isMagic: boolean,
  ): void {
    const angle = Math.atan2(targetPos.y - attackerPos.y, targetPos.x - attackerPos.x);
    const origin = {
      x: attackerPos.x + Math.cos(angle) * 18,
      y: attackerPos.y - 20 + Math.sin(angle) * 14,
    };
    this.shockwaves.push({
      position: origin,
      maxRadius: isMagic ? 30 : 22,
      color,
      elapsed: 0,
      duration: 0.22,
      lineWidth: isMagic ? 3.2 : 2.4,
    });
    const count = isMagic ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * (isMagic ? 1.1 : 0.65);
      const sp = 70 + Math.random() * 115;
      this.pushParticle({
        x: origin.x,
        y: origin.y,
        vx: Math.cos(angle + spread) * sp,
        vy: Math.sin(angle + spread) * sp,
        size: isMagic ? 3.2 + Math.random() * 2.5 : 2.2 + Math.random() * 2,
        color: i % 2 === 0 ? color : '#fef08a',
        elapsed: 0,
        duration: 0.24 + Math.random() * 0.14,
        gravity: isMagic ? -25 : 40,
        kind: 'spark',
      });
    }
  }

  addSkillCastAura(heroPos: Vec2, color: string, slot: 1 | 2 | 3): void {
    const isUlt = slot === 3;
    // Inner vivid cast ring
    this.shockwaves.push({
      position: { x: heroPos.x, y: heroPos.y - 6 },
      maxRadius: isUlt ? 64 : 46,
      color: '#fef08a',
      elapsed: 0,
      duration: isUlt ? 0.44 : 0.34,
      lineWidth: isUlt ? 4.8 : 3.4,
    });
    // Outer theme-color skill burst shockwave
    this.shockwaves.push({
      position: { x: heroPos.x, y: heroPos.y + 4 },
      maxRadius: isUlt ? 98 : 70,
      color,
      elapsed: 0,
      duration: isUlt ? 0.56 : 0.42,
      lineWidth: isUlt ? 5.6 : 4.0,
    });

    const sparkCount = isUlt ? 22 : 14;
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const sp = (isUlt ? 115 : 85) + Math.random() * 95;
      this.pushParticle({
        x: heroPos.x + Math.cos(a) * 10,
        y: heroPos.y - 14 + Math.sin(a) * 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.65 - (isUlt ? 75 : 50),
        size: (isUlt ? 3.8 : 2.8) + Math.random() * 2.6,
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? color : '#fde047',
        elapsed: 0,
        duration: (isUlt ? 0.45 : 0.34) + Math.random() * 0.18,
        gravity: -40,
        kind: 'spark',
      });
    }
  }

  addExplosionJuice(position: Vec2, radius: number, isMeteor = false, isAirburst = false): void {
    if (!isAirburst) {
      this.addCrater(position, radius, isMeteor);
    }

    // Dual expanding shockwave rings
    this.shockwaves.push({
      position: { ...position },
      maxRadius: radius * 1.15,
      color: isMeteor ? '#fde047' : '#fb923c',
      elapsed: 0,
      duration: isMeteor ? 0.5 : 0.36,
      lineWidth: isMeteor ? 5 : 3.5,
    });

    if (isMeteor) {
      // Dramatic sky streak leading down into the crater
      this.meteors.push({
        startPos: { x: position.x - 190, y: position.y - 340 },
        targetPos: { ...position },
        radius,
        elapsed: 0,
        duration: 0.28,
      });
    }

    // Rising billowing dark smoke puffs
    const smokeCount = isMeteor ? 14 : 7;
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * (isMeteor ? 95 : 55);
      this.pushParticle({
        x: position.x + (Math.random() - 0.5) * 20,
        y: position.y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.5 - 38 - Math.random() * 45,
        size: (isMeteor ? 13 : 8) + Math.random() * 8,
        color: i % 2 === 0 ? 'rgba(55, 48, 44, 0.72)' : 'rgba(92, 82, 74, 0.65)',
        elapsed: 0,
        duration: 0.65 + Math.random() * 0.45,
        gravity: -28,
        kind: 'smoke',
      });
    }

    // Hot fire sparks & embers
    const sparkCount = isMeteor ? 22 : 11;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 75 + Math.random() * (isMeteor ? 220 : 145);
      this.pushParticle({
        x: position.x,
        y: position.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 55,
        size: 3 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#fb923c' : '#ef4444',
        elapsed: 0,
        duration: 0.35 + Math.random() * 0.28,
        gravity: 240,
        kind: 'spark',
      });
    }
  }

  addHitSparks(position: Vec2, color: string, isCrit: boolean): void {
    const count = isCrit ? 9 : 4;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 55 + Math.random() * (isCrit ? 150 : 90);
      this.pushParticle({
        x: position.x,
        y: position.y - 4,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        size: isCrit ? 3.5 : 2.2,
        color: isCrit ? '#fde047' : color,
        elapsed: 0,
        duration: 0.22 + Math.random() * 0.14,
        gravity: 190,
        kind: 'spark',
      });
    }
  }

  private pushParticle(p: VfxParticle): void {
    if (this.particles.length >= 260) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  update(dt: number): void {
    const d = Math.min(dt, 0.05);

    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].elapsed += d;
      if (this.decals[i].elapsed >= this.decals[i].duration) {
        this.decals.splice(i, 1);
      }
    }
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].elapsed += d;
      if (this.slashArcs[i].elapsed >= this.slashArcs[i].duration) {
        this.slashArcs.splice(i, 1);
      }
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].elapsed += d;
      if (this.shockwaves[i].elapsed >= this.shockwaves[i].duration) {
        this.shockwaves.splice(i, 1);
      }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      this.meteors[i].elapsed += d;
      if (this.meteors[i].elapsed >= this.meteors[i].duration) {
        this.meteors.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.elapsed += d;
      if (p.elapsed >= p.duration) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * d;
      p.x += p.vx * d;
      p.y += p.vy * d;
    }
  }

  /**
   * Drawn directly onto the ground plane (underneath units, towers, and shadows).
   */
  renderGroundDecals(ctx: CanvasRenderingContext2D): void {
    for (const d of this.decals) {
      const lifeRatio = 1 - d.elapsed / d.duration;
      const alpha = Math.min(1, lifeRatio * 2.2) * (d.kind === 'battle_mark' ? 0.42 : 0.72);
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(d.position.x, d.position.y);
      ctx.rotate(d.rotation);

      if (d.kind === 'crater' || d.kind === 'scorch') {
        const r = d.radius;
        const isScorch = d.kind === 'scorch';

        // 1. Irregular jagged scorched soot splatter (replaces plain outer ellipse)
        const sootG = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.32);
        sootG.addColorStop(0, isScorch ? 'rgba(16, 10, 7, 0.78)' : 'rgba(26, 20, 15, 0.68)');
        sootG.addColorStop(0.65, isScorch ? 'rgba(24, 16, 11, 0.45)' : 'rgba(36, 28, 21, 0.34)');
        sootG.addColorStop(1, 'rgba(16, 10, 7, 0)');
        ctx.fillStyle = sootG;
        ctx.beginPath();
        const lobes = 14;
        for (let i = 0; i <= lobes; i++) {
          const ang = (i / lobes) * Math.PI * 2;
          const jag = 0.88 + Math.sin(i * 3.7 + d.rotation * 5) * 0.22 + Math.cos(i * 5.3) * 0.12;
          const px = Math.cos(ang) * r * 1.24 * jag;
          const py = Math.sin(ang) * r * 0.76 * jag;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // 2. Radiating ground fracture cracks around crater
        ctx.strokeStyle = 'rgba(12, 9, 7, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.25;
          const len = r * (0.72 + (i % 2) * 0.28);
          let cx = Math.cos(ang) * r * 0.35;
          let cy = Math.sin(ang) * r * 0.22;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let s = 1; s <= 2; s++) {
            const j = Math.sin(i * 4.3 + s * 2.1 + d.rotation) * 0.32;
            cx += Math.cos(ang + j) * (len * 0.36);
            cy += Math.sin(ang + j) * (len * 0.22);
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }

        // 3. Raised earthy crater rim highlight & recessed irregular crater pit
        ctx.fillStyle = 'rgba(78, 61, 44, 0.42)';
        ctx.beginPath();
        ctx.ellipse(0, 1.5, r * 0.76, r * 0.46, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#120d0a';
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const jag = 0.88 + Math.sin(i * 4.1 + d.rotation * 3) * 0.12;
          const px = Math.cos(ang) * r * 0.62 * jag;
          const py = Math.sin(ang) * r * 0.38 * jag + 1;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // 4. Glowing hot embers along inner cracks inside fresh meteor/artillery scorch
        if (isScorch && d.elapsed < 3.5) {
          const emberAlpha = alpha * (1 - d.elapsed / 3.5);
          ctx.save();
          ctx.globalAlpha = emberAlpha;
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 1.5;
          for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2 + 0.5;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * r * 0.18, Math.sin(ang) * r * 0.11 + 1);
            ctx.lineTo(Math.cos(ang + 0.2) * r * 0.52, Math.sin(ang + 0.2) * r * 0.32 + 1);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        // Subtle battle scorch/residue mark where enemy fell
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.ellipse(0, 2, d.radius, d.radius * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(28, 25, 23, 0.45)';
        ctx.beginPath();
        ctx.arc(d.radius * 0.45, -2, d.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Drawn above entities (slash arcs, shockwave rings, meteor streaks, smoke & fire particles).
   */
  renderForegroundVfx(ctx: CanvasRenderingContext2D): void {
    // 1. Curved Melee Weapon Slash Arcs
    for (const s of this.slashArcs) {
      const t = s.elapsed / s.duration;
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.position.x, s.position.y);
      ctx.rotate(s.angle);
      ctx.scale(1, s.flip);

      const startA = -1.15 + t * 0.6;
      const endA = 1.05 + t * 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, startA, endA);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 8 * (1 - t * 0.5);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, s.radius + 2, startA + 0.15, endA);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * (1 - t * 0.5);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Expanding Impact Shockwave Rings
    for (const sw of this.shockwaves) {
      const t = sw.elapsed / sw.duration;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const r = sw.maxRadius * (0.15 + 0.85 * easeOut);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.beginPath();
      ctx.ellipse(sw.position.x, sw.position.y, r, r * 0.72, 0, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * (1 - t * 0.65);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Sky-Falling Meteor Fireball Streak
    for (const m of this.meteors) {
      const t = Math.min(1, m.elapsed / m.duration);
      const curX = m.startPos.x + (m.targetPos.x - m.startPos.x) * t;
      const curY = m.startPos.y + (m.targetPos.y - m.startPos.y) * t;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * 0.6);
      const grad = ctx.createLinearGradient(m.startPos.x, m.startPos.y, curX, curY);
      grad.addColorStop(0, 'rgba(249, 115, 22, 0)');
      grad.addColorStop(0.6, 'rgba(249, 115, 22, 0.85)');
      grad.addColorStop(1, '#fef08a');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 22 * (1 - t * 0.4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.startPos.x, m.startPos.y);
      ctx.lineTo(curX, curY);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(curX, curY, 16 * (1 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Multi-layer Smoke & Fire Spark Particles
    for (const p of this.particles) {
      const t = p.elapsed / p.duration;
      const alpha = Math.max(0, 1 - t);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'smoke') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.65 + t * 0.75), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        const s = p.size * (1 - t * 0.45);
        ctx.beginPath();
        ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
