import type { HeroPoseKind } from './HeroPoseArt';

type WarlockBoneKey = 'legs' | 'torso' | 'head' | 'arm_off' | 'arm_staff';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface WarlockFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legsRot?: number;
  legsSy?: number;
  armOffRot?: number;
  armOffDx?: number;
  armOffDy?: number;
  armOffS?: number;
  armStaffRot?: number;
  armStaffDx?: number;
  armStaffDy?: number;
  armStaffS?: number;
}

const TARGET_HEIGHT_PX = 63.0; // Matches Baldur's heroic 2.5D stature
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 502;

const BONE_SPECS: Record<WarlockBoneKey, BoneSpec> = {
  legs:      { src: 'assets/warlock_rig/legs.png',      px: 178, py: 10,  ox: 250, oy: 282 },
  torso:     { src: 'assets/warlock_rig/torso.png',     px: 117, py: 145, ox: 250, oy: 235 },
  head:      { src: 'assets/warlock_rig/head.png',      px: 64,  py: 106, ox: 250, oy: 120 },
  arm_off:   { src: 'assets/warlock_rig/arm_off.png',   px: 126, py: 74,  ox: 162, oy: 178 },
  arm_staff: { src: 'assets/warlock_rig/arm_staff.png', px: 36,  py: 181, ox: 368, oy: 195 },
};

/**
 * Spine2D-style 5-bone Hierarchical Forward-Kinematics skeletal rig renderer built from
 * Mahad's redesigned Baldur-style Dark Mage (Warlock) artwork, complete with precision
 * spellcasting poses and emerald-violet dark magic VFX overlays.
 */
export class WarlockRigRenderer {
  private readonly images = new Map<WarlockBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as WarlockBoneKey[]) {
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
    key: WarlockBoneKey,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
    shadowDepth = 0,
    rimColor?: string,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (shadowDepth > 0) {
      ctx.shadowColor = rimColor ?? 'rgba(8, 3, 18, 0.58)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawArcaneCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    color: string,
    alpha: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.setLineDash([18, 12]);
    ctx.lineDashOffset = -angle * 45;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating arcane rune nodes
    for (let i = 0; i < 6; i++) {
      const a = angle + (i * Math.PI * 2) / 6;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOrbGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    colorA: string,
    colorB: string,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, colorA);
    g.addColorStop(0.5, colorB);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHierarchy(
    ctx: CanvasRenderingContext2D,
    p: WarlockFKPose,
    time = 0,
    orbIntensity = 0.35,
  ): [number, number, number, number] {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = 235 - 502 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - 250;
      const ry = oy - 235;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [legX, legY] = fk(250, 282);
    const [offX, offY] = fk(162, 178, p.armOffDx ?? 0, p.armOffDy ?? 0);
    const [headX, headY] = fk(250, 120);
    const [stfX, stfY] = fk(368, 195, p.armStaffDx ?? 0, p.armStaffDy ?? 0);

    const pulse = orbIntensity + Math.sin(time * 5.0) * 0.12;
    const offS = p.armOffS ?? 1;
    const stfS = p.armStaffS ?? 1;

    // 2.5D layered depth: legs/lower cape -> flame off-hand -> armored torso -> hooded head -> staff arm
    this.drawBoneAt(ctx, 'legs', legX, legY, p.legsRot ?? 0, 1, p.legsSy ?? 1, 3);
    this.drawBoneAt(
      ctx,
      'arm_off',
      offX,
      offY,
      torsoRot + (p.armOffRot ?? 0),
      offS,
      offS,
      6,
      `rgba(168, 85, 247, ${Math.min(0.85, pulse + 0.1)})`,
    );
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 1, 1, 8, 'rgba(8, 3, 18, 0.62)');
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 1.02, 1.02, 9, 'rgba(52, 211, 153, 0.25)');
    this.drawBoneAt(
      ctx,
      'arm_staff',
      stfX,
      stfY,
      torsoRot + (p.armStaffRot ?? 0),
      stfS,
      stfS,
      11,
      `rgba(52, 211, 153, ${Math.min(0.9, pulse + 0.15)})`,
    );

    // Compute approximate world positions of the staff crystal orb and off-hand flame
    const stfRad = ((torsoRot + (p.armStaffRot ?? 0)) * Math.PI) / 180;
    const orbLocalX = 48 * stfS;
    const orbLocalY = -126 * stfS;
    const orbX = stfX + orbLocalX * Math.cos(stfRad) - orbLocalY * Math.sin(stfRad);
    const orbY = stfY + orbLocalX * Math.sin(stfRad) + orbLocalY * Math.cos(stfRad);

    const offRad = ((torsoRot + (p.armOffRot ?? 0)) * Math.PI) / 180;
    const flmLocalX = -86 * offS;
    const flmLocalY = 22 * offS;
    const flmX = offX + flmLocalX * Math.cos(offRad) - flmLocalY * Math.sin(offRad);
    const flmY = offY + flmLocalX * Math.sin(offRad) + flmLocalY * Math.cos(offRad);

    return [orbX, orbY, flmX, flmY];
  }

  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress = 0,
  ): number {
    ctx.save();
    ctx.translate(0, 14);
    // Native artwork faces LEFT -> flip horizontally so Mahad naturally faces RIGHT (+X)
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.1) * 5;
    const stride = isMoving ? Math.sin(walkPhase) : 0;

    if (pose === 'idle') {
      const hover = isMoving ? -Math.abs(stride) * 10 - 6 : breath * 0.85 - 4;
      const [orbX, orbY, flmX, flmY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: isMoving ? stride * 6 : Math.sin(time * 1.9) * 3,
          torsoDy: hover,
          torsoRot: isMoving ? stride * 6 : Math.sin(time * 2.0) * 2.2,
          headRot: isMoving ? -stride * 3.5 : Math.cos(time * 2.1) * 2.5,
          legsRot: isMoving ? stride * 10 : Math.sin(time * 1.8) * 1.5,
          legsSy: isMoving ? 0.96 + Math.abs(stride) * 0.06 : 1 + breath * 0.004,
          armOffRot: isMoving ? -stride * 20 : Math.sin(time * 2.7) * 6,
          armOffDy: isMoving ? Math.abs(stride) * 5 : Math.cos(time * 2.7) * 4,
          armStaffRot: isMoving ? stride * 12 : Math.sin(time * 2.3) * 4.5,
          armStaffDy: Math.sin(time * 2.5) * 4,
          armStaffS: 1.02 + Math.sin(time * 3.4) * 0.025,
        },
        time,
        0.35,
      );
      this.drawOrbGlow(ctx, orbX, orbY, 44, 'rgba(52,211,153,0.45)', 'rgba(147,51,234,0.22)', 0.75);
      this.drawOrbGlow(ctx, flmX, flmY, 38, 'rgba(192,132,252,0.4)', 'rgba(52,211,153,0.18)', 0.7);
    } else if (pose === 'attack') {
      // Sharp pull-back windup -> forward arcane bolt thrust with orb flare!
      const t = effectProgress;
      const wind = t < 0.32 ? t / 0.32 : Math.max(0, 1 - (t - 0.32) / 0.48);
      const thrust = t < 0.32 ? 0 : Math.sin(Math.min(1, (t - 0.32) / 0.5) * Math.PI);
      const [orbX, orbY, flmX, flmY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: -wind * 10 + thrust * 24,
          torsoDy: -wind * 10 + thrust * 6,
          torsoRot: -wind * 12 + thrust * 20,
          headRot: -wind * 5 + thrust * 9,
          armOffRot: -wind * 26 + thrust * 32,
          armOffDx: -thrust * 12,
          armStaffRot: -wind * 32 + thrust * 48,
          armStaffDx: thrust * 20,
          armStaffS: 1.03 + thrust * 0.12,
        },
        time,
        0.55,
      );
      this.drawOrbGlow(ctx, orbX, orbY, 55 + thrust * 38, 'rgba(220,255,240,0.9)', 'rgba(147,51,234,0.45)', 0.4 + thrust * 0.6);
      this.drawOrbGlow(ctx, flmX, flmY, 44 + wind * 26, 'rgba(168,85,247,0.6)', 'rgba(52,211,153,0.3)', 0.55);
    } else if (pose === 'passive') {
      // 어둠의 공명: dual-hand resonance surge with orbiting emerald-violet rune ring
      const wave = Math.sin(effectProgress * Math.PI);
      const [orbX, orbY, flmX, flmY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 22,
          torsoRot: -wave * 7,
          headRot: -wave * 10,
          armOffRot: -wave * 44,
          armOffDy: -wave * 14,
          armOffS: 1 + wave * 0.08,
          armStaffRot: -wave * 48,
          armStaffDy: -wave * 16,
          armStaffS: 1 + wave * 0.12,
        },
        time,
        0.7,
      );
      this.drawArcaneCircle(ctx, 0, -210, 175 * (0.65 + 0.35 * wave), 48 * (0.65 + 0.35 * wave), time * 5.2, '#a855f7', wave * 0.85);
      this.drawOrbGlow(ctx, orbX, orbY, 68, 'rgba(52,211,153,0.85)', 'rgba(147,51,234,0.4)', wave);
      this.drawOrbGlow(ctx, flmX, flmY, 62, 'rgba(192,132,252,0.85)', 'rgba(52,211,153,0.35)', wave);
    } else if (pose === 'skill1') {
      // 흑마도: dramatic forward dark-bolt bombardment swing + expanding cast halo
      const t = effectProgress;
      const lunge = t < 0.28 ? -(t / 0.28) * 0.55 : Math.sin(Math.min(1, (t - 0.28) / 0.54) * Math.PI);
      const [orbX, orbY, flmX, flmY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: lunge * 28,
          torsoDy: -Math.abs(lunge) * 14,
          torsoRot: lunge * 20,
          headRot: lunge * 9,
          armOffRot: -lunge * 36,
          armOffS: 1.06,
          armStaffRot: lunge * 54,
          armStaffDx: lunge * 24,
          armStaffS: 1.12,
        },
        time,
        0.75,
      );
      const flare = Math.max(0, lunge);
      this.drawOrbGlow(ctx, orbX, orbY, 85 * (0.5 + 0.5 * flare), 'rgba(233,213,255,0.9)', 'rgba(126,34,206,0.55)', flare * 0.95);
      this.drawOrbGlow(ctx, flmX, flmY, 64, 'rgba(52,211,153,0.75)', 'rgba(147,51,234,0.4)', 0.45 + flare * 0.45);
      if (flare > 0.15) {
        this.drawArcaneCircle(ctx, flmX - 30, flmY, 70 * flare, 70 * flare, time * 7, '#34d399', flare * 0.7);
      }
    } else if (pose === 'skill2') {
      // 어둠의 주술진: staff ground slam conjuring a rotating dark hex circle underfoot!
      const t = effectProgress;
      const slam = t < 0.34 ? -(t / 0.34) : Math.sin(Math.min(1, (t - 0.34) / 0.5) * Math.PI);
      const circleAlpha = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.75) / 0.25);
      const [orbX, orbY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: slam < 0 ? slam * 16 : slam * 22,
          torsoRot: slam * 14,
          headRot: slam * 10,
          legsSy: slam > 0 ? 0.9 : 1,
          armOffRot: slam * 32,
          armStaffRot: slam * 28,
          armStaffDy: slam > 0 ? 22 : -18,
          armStaffS: 1.08,
        },
        time,
        0.72,
      );
      this.drawArcaneCircle(ctx, 0, -18, 225 * (0.55 + 0.45 * circleAlpha), 66 * (0.55 + 0.45 * circleAlpha), -time * 4.2, '#18181b', circleAlpha * 0.9);
      this.drawOrbGlow(ctx, orbX, orbY, 70, 'rgba(52,211,153,0.85)', 'rgba(147,51,234,0.45)', circleAlpha * 0.9);
    } else {
      // skill3: 차원의 흑마법 — high levitating ultimate cast with twin dimensional rift rings!
      const lift = Math.sin(effectProgress * Math.PI);
      const [orbX, orbY, flmX, flmY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: -lift * 36,
          torsoRot: -lift * 9,
          headRot: -lift * 14,
          legsRot: Math.sin(time * 8) * 3 * lift,
          armOffRot: -lift * 64,
          armOffDy: -lift * 20,
          armOffS: 1 + lift * 0.12,
          armStaffRot: -lift * 58,
          armStaffDy: -lift * 22,
          armStaffS: 1 + lift * 0.16,
        },
        time,
        0.9,
      );
      this.drawArcaneCircle(ctx, 0, -24, 240 * (0.5 + 0.5 * lift), 68 * (0.5 + 0.5 * lift), time * 5.8, '#34d399', lift * 0.9);
      this.drawArcaneCircle(ctx, 0, -260 - lift * 36, 185 * (0.5 + 0.5 * lift), 52 * (0.5 + 0.5 * lift), -time * 6.4, '#c084fc', lift * 0.92);
      this.drawOrbGlow(ctx, orbX, orbY, 96 * (0.5 + 0.5 * lift), 'rgba(220,255,240,0.95)', 'rgba(147,51,234,0.6)', lift);
      this.drawOrbGlow(ctx, flmX, flmY, 88 * (0.5 + 0.5 * lift), 'rgba(216,180,254,0.95)', 'rgba(16,185,129,0.55)', lift);
    }

    ctx.restore();
    return 78;
  }
}
