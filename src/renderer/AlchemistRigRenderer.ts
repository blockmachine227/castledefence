import type { HeroPoseKind } from './HeroPoseArt';

type AlchemistBoneKey = 'legs' | 'torso' | 'head' | 'arm_off' | 'arm_staff';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface AlchemistFKPose {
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

const TARGET_HEIGHT_PX = 61.5; // Matches Baldur's chunky heroic 2.5D stature
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 502;

const BONE_SPECS: Record<AlchemistBoneKey, BoneSpec> = {
  legs:      { src: 'assets/alchemist_rig/legs.png',      px: 150, py: 10,  ox: 258, oy: 292 },
  torso:     { src: 'assets/alchemist_rig/torso.png',     px: 127, py: 139, ox: 258, oy: 245 },
  head:      { src: 'assets/alchemist_rig/head.png',      px: 78,  py: 128, ox: 265, oy: 142 },
  arm_off:   { src: 'assets/alchemist_rig/arm_off.png',   px: 48,  py: 24,  ox: 348, oy: 204 },
  arm_staff: { src: 'assets/alchemist_rig/arm_staff.png', px: 119, py: 143, ox: 162, oy: 214 },
};

/**
 * Spine2D-style 5-bone Hierarchical Forward-Kinematics skeletal rig renderer built from
 * Bron's redesigned Baldur-style Arcane Wizard / Alchemist artwork, complete with
 * precision spellcasting/flask poses and emerald-gold alchemy VFX overlays.
 */
export class AlchemistRigRenderer {
  private readonly images = new Map<AlchemistBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as AlchemistBoneKey[]) {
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
    key: AlchemistBoneKey,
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
      ctx.shadowColor = rimColor ?? 'rgba(6, 16, 10, 0.58)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawAlchemyCircle(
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
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = angle * 40;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.74, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating alchemy triangles/nodes
    for (let i = 0; i < 6; i++) {
      const a = angle + (i * Math.PI * 2) / 6;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#facc15';
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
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
    g.addColorStop(0.52, colorB);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHierarchy(
    ctx: CanvasRenderingContext2D,
    p: AlchemistFKPose,
    time = 0,
    orbIntensity = 0.34,
  ): [number, number, number, number] {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = 245 - 502 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - 258;
      const ry = oy - 245;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [legX, legY] = fk(258, 292);
    const [offX, offY] = fk(348, 204, p.armOffDx ?? 0, p.armOffDy ?? 0);
    const [headX, headY] = fk(265, 142);
    const [stfX, stfY] = fk(162, 214, p.armStaffDx ?? 0, p.armStaffDy ?? 0);

    const pulse = orbIntensity + Math.sin(time * 4.8) * 0.12;
    const offS = p.armOffS ?? 1;
    const stfS = p.armStaffS ?? 1;

    // 2.5D layered depth: legs/lower robe -> flask arm -> wizard torso -> hat/head -> foreground astrolabe staff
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
      `rgba(74, 222, 128, ${Math.min(0.85, pulse + 0.1)})`,
    );
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 1, 1, 8, 'rgba(6, 16, 10, 0.62)');
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 1.02, 1.02, 9, 'rgba(250, 204, 21, 0.22)');
    this.drawBoneAt(
      ctx,
      'arm_staff',
      stfX,
      stfY,
      torsoRot + (p.armStaffRot ?? 0),
      stfS,
      stfS,
      11,
      `rgba(250, 204, 21, ${Math.min(0.88, pulse + 0.12)})`,
    );

    // Approximate world positions of astrolabe staff orb and alchemy flask
    const stfRad = ((torsoRot + (p.armStaffRot ?? 0)) * Math.PI) / 180;
    const orbLocalX = -72 * stfS;
    const orbLocalY = -88 * stfS;
    const orbX = stfX + orbLocalX * Math.cos(stfRad) - orbLocalY * Math.sin(stfRad);
    const orbY = stfY + orbLocalX * Math.sin(stfRad) + orbLocalY * Math.cos(stfRad);

    const offRad = ((torsoRot + (p.armOffRot ?? 0)) * Math.PI) / 180;
    const flkLocalX = -10 * offS;
    const flkLocalY = 82 * offS;
    const flkX = offX + flkLocalX * Math.cos(offRad) - flkLocalY * Math.sin(offRad);
    const flkY = offY + flkLocalX * Math.sin(offRad) + flkLocalY * Math.cos(offRad);

    return [orbX, orbY, flkX, flkY];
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
    // Native artwork faces LEFT -> flip horizontally so Bron naturally faces RIGHT (+X)
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.0) * 4.8;
    const stride = isMoving ? Math.sin(walkPhase) : 0;

    if (pose === 'idle') {
      const [orbX, orbY, flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: isMoving ? stride * 6 : Math.sin(time * 1.8) * 2.5,
          torsoDy: isMoving ? -Math.abs(stride) * 10 : breath * 0.72,
          torsoRot: isMoving ? stride * 5.8 : Math.sin(time * 2.0) * 2.2,
          headRot: isMoving ? -stride * 3.5 : Math.cos(time * 2.1) * 2.4,
          legsRot: isMoving ? stride * 10 : Math.sin(time * 1.7) * 1.5,
          legsSy: isMoving ? 0.96 + Math.abs(stride) * 0.06 : 1 + breath * 0.004,
          armOffRot: isMoving ? -stride * 18 : Math.sin(time * 2.6) * 5.5,
          armOffDy: isMoving ? Math.abs(stride) * 5 : Math.cos(time * 2.6) * 3,
          armStaffRot: isMoving ? stride * 13 : Math.sin(time * 2.2) * 4.4,
          armStaffDy: Math.sin(time * 2.4) * 3.8,
          armStaffS: 1.02 + Math.sin(time * 3.2) * 0.022,
        },
        time,
        0.34,
      );
      this.drawOrbGlow(ctx, orbX, orbY, 44, 'rgba(254,240,138,0.45)', 'rgba(74,222,128,0.22)', 0.78);
      this.drawOrbGlow(ctx, flkX, flkY, 34, 'rgba(134,239,172,0.42)', 'rgba(34,197,94,0.18)', 0.72);
    } else if (pose === 'attack') {
      // Crisp forward wizard staff flick + flask counterbalance launching emerald-gold arcane bolt
      const t = effectProgress;
      const wind = t < 0.32 ? t / 0.32 : Math.max(0, 1 - (t - 0.32) / 0.5);
      const cast = t < 0.32 ? 0 : Math.sin(Math.min(1, (t - 0.32) / 0.48) * Math.PI);
      const [orbX, orbY, flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: -wind * 8 + cast * 22,
          torsoDy: -wind * 8 + cast * 6,
          torsoRot: -wind * 10 + cast * 18,
          headRot: cast * 8,
          armOffRot: -wind * 32 + cast * 48,
          armStaffRot: -wind * 28 + cast * 44,
          armStaffDx: cast * 18,
          armStaffS: 1.02 + cast * 0.1,
        },
        time,
        0.55,
      );
      this.drawOrbGlow(ctx, orbX, orbY, 56 + cast * 36, 'rgba(254,249,195,0.9)', 'rgba(34,197,94,0.45)', 0.4 + cast * 0.6);
      this.drawOrbGlow(ctx, flkX, flkY, 40, 'rgba(134,239,172,0.55)', 'rgba(22,163,74,0.28)', 0.55);
    } else if (pose === 'passive') {
      // 강산 부식: bubbling emerald corrosion aura around flask & staff
      const wave = Math.sin(effectProgress * Math.PI);
      const [orbX, orbY, flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 14,
          torsoRot: -wave * 6,
          headRot: -wave * 6,
          armOffRot: -wave * 38,
          armOffS: 1 + wave * 0.08,
          armStaffRot: -wave * 28,
          armStaffS: 1 + wave * 0.1,
        },
        time,
        0.68,
      );
      this.drawAlchemyCircle(ctx, 0, -24, 165 * (0.65 + 0.35 * wave), 46 * (0.65 + 0.35 * wave), time * 4.6, '#22c55e', wave * 0.8);
      this.drawOrbGlow(ctx, orbX, orbY, 64, 'rgba(187,247,208,0.85)', 'rgba(34,197,94,0.4)', wave);
      this.drawOrbGlow(ctx, flkX, flkY, 58, 'rgba(134,239,172,0.9)', 'rgba(250,204,21,0.35)', wave);
    } else if (pose === 'skill1') {
      // 독성 플라스크: heavy overhead windup & sidearm throw of the glowing emerald flask with dripping acid trail!
      const t = effectProgress;
      const throwP = t < 0.3 ? -(t / 0.3) * 0.65 : Math.sin(Math.min(1, (t - 0.3) / 0.52) * Math.PI);
      const [, , flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDx: throwP * 24,
          torsoDy: -Math.abs(throwP) * 10,
          torsoRot: throwP * 18,
          headRot: throwP * 8,
          armOffRot: throwP * 82,
          armOffDx: throwP * 18,
          armOffS: 1.08,
          armStaffRot: -throwP * 22,
        },
        time,
        0.62,
      );
      const flare = Math.max(0, throwP);
      this.drawOrbGlow(ctx, flkX, flkY, 76 * (0.5 + 0.5 * flare), 'rgba(187,247,208,0.92)', 'rgba(22,163,74,0.58)', 0.48 + flare * 0.52);
      // Trailing / dripping emerald acid droplets arcing off the flask hand
      ctx.save();
      for (let d = 0; d < 7; d++) {
        const dp = (t * 2.2 + d * 0.14) % 1;
        const dx = flkX - (d - 2) * 14 - throwP * 28 * dp;
        const dy = flkY + dp * 88 - Math.sin(dp * Math.PI) * 32;
        const dr = (7.5 - dp * 4.2) * (0.65 + 0.35 * Math.sin(d * 2.1));
        ctx.globalAlpha = (1 - dp) * (0.45 + flare * 0.5);
        const dg = ctx.createRadialGradient(dx - dr * 0.25, dy - dr * 0.25, 1, dx, dy, dr * 1.3);
        dg.addColorStop(0, '#ecfccb');
        dg.addColorStop(0.55, d % 2 === 0 ? '#4ade80' : '#a3e635');
        dg.addColorStop(1, 'rgba(21,128,61,0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(dx, dy, dr * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (pose === 'skill2') {
      // 활력의 비약: tilts back & raises golden-emerald elixir aloft, emitting healing wave & ascending rays!
      const t = effectProgress;
      const drink = t < 0.24 ? t / 0.24 : t < 0.72 ? 1.0 : Math.max(0, 1 - (t - 0.72) / 0.28);
      const [orbX, orbY, flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: -drink * 14,
          torsoRot: -drink * 11,
          headRot: -drink * 18,
          armOffRot: -drink * 118,
          armOffDy: -drink * 28,
          armOffS: 1 + drink * 0.1,
          armStaffRot: -drink * 20,
          armStaffS: 1 + drink * 0.08,
        },
        time,
        0.75,
      );
      this.drawAlchemyCircle(ctx, 0, -20, 210 * (0.5 + 0.5 * drink), 60 * (0.5 + 0.5 * drink), time * 3.8, '#facc15', drink * 0.88);
      // Golden ascending healing rays radiating behind/around the uplifted elixir flask
      ctx.save();
      ctx.globalAlpha = drink * 0.75;
      for (let rIdx = 0; rIdx < 6; rIdx++) {
        const ang = -Math.PI * 0.85 + (rIdx / 5) * Math.PI * 0.7;
        const rayLen = 135 + Math.sin(time * 9 + rIdx * 1.7) * 24;
        const rx = flkX + Math.cos(ang) * rayLen;
        const ry = flkY + Math.sin(ang) * rayLen;
        const rg = ctx.createLinearGradient(flkX, flkY, rx, ry);
        rg.addColorStop(0, 'rgba(254,249,195,0.9)');
        rg.addColorStop(0.55, rIdx % 2 === 0 ? 'rgba(250,204,21,0.52)' : 'rgba(134,239,172,0.45)');
        rg.addColorStop(1, 'rgba(250,204,21,0)');
        ctx.strokeStyle = rg;
        ctx.lineWidth = 10 + (rIdx % 2) * 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(flkX, flkY);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }
      ctx.restore();
      this.drawOrbGlow(ctx, flkX, flkY, 82, 'rgba(254,249,195,0.96)', 'rgba(74,222,128,0.58)', drink);
      this.drawOrbGlow(ctx, orbX, orbY, 68, 'rgba(254,240,138,0.88)', 'rgba(34,197,94,0.42)', drink * 0.85);
    } else {
      // skill3: 대연금 폭발 — levitating ultimate slam erupting double-layered emerald-gold alchemical starburst!
      const t = effectProgress;
      const slam = t < 0.34 ? -(t / 0.34) : Math.sin(Math.min(1, (t - 0.34) / 0.52) * Math.PI);
      const novaAlpha = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.72) / 0.28);
      const [orbX, orbY, flkX, flkY] = this.drawHierarchy(
        ctx,
        {
          torsoDy: slam < 0 ? slam * 26 : slam * 20,
          torsoRot: slam * 16,
          headRot: slam * 10,
          legsSy: slam > 0 ? 0.9 : 1,
          armOffRot: slam * 40,
          armOffS: 1.08,
          armStaffRot: slam * 38,
          armStaffDy: slam > 0 ? 22 : -18,
          armStaffS: 1.14,
        },
        time,
        0.88,
      );
      this.drawAlchemyCircle(ctx, 0, -24, 245 * (0.55 + 0.45 * novaAlpha), 70 * (0.55 + 0.45 * novaAlpha), time * 5.2, '#4ade80', novaAlpha * 0.86);
      this.drawAlchemyCircle(ctx, 0, -24, 175 * (0.6 + 0.4 * novaAlpha), 50 * (0.6 + 0.4 * novaAlpha), -time * 6.4, '#facc15', novaAlpha * 0.82);
      // Radiant double-layered starburst & swirling emerald-gold energy ribbons around orb & flask
      ctx.save();
      ctx.globalAlpha = novaAlpha * 0.85;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + time * 4.5;
        const innerR = 26;
        const outerR = (i % 2 === 0 ? 150 : 108) * (0.65 + 0.35 * novaAlpha);
        const sg = ctx.createLinearGradient(
          orbX + Math.cos(ang) * innerR,
          orbY + Math.sin(ang) * innerR,
          orbX + Math.cos(ang) * outerR,
          orbY + Math.sin(ang) * outerR,
        );
        sg.addColorStop(0, '#fef9c3');
        sg.addColorStop(0.5, i % 2 === 0 ? 'rgba(74,222,128,0.85)' : 'rgba(250,204,21,0.85)');
        sg.addColorStop(1, 'rgba(34,197,94,0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = i % 2 === 0 ? 11 : 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(orbX + Math.cos(ang) * innerR, orbY + Math.sin(ang) * innerR);
        ctx.lineTo(orbX + Math.cos(ang) * outerR, orbY + Math.sin(ang) * outerR);
        ctx.stroke();
      }
      // Swirling orbs orbiting the staff-flask resonance core
      for (let o = 0; o < 4; o++) {
        const oa = time * 7.5 + (o * Math.PI) / 2;
        const ox = orbX + Math.cos(oa) * 86;
        const oy = orbY + Math.sin(oa) * 52;
        ctx.fillStyle = o % 2 === 0 ? '#fef08a' : '#86efac';
        ctx.beginPath();
        ctx.arc(ox, oy, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      this.drawOrbGlow(ctx, orbX, orbY, 108, 'rgba(254,249,195,0.96)', 'rgba(34,197,94,0.62)', novaAlpha);
      this.drawOrbGlow(ctx, flkX, flkY, 84, 'rgba(134,239,172,0.92)', 'rgba(250,204,21,0.52)', novaAlpha);
      this.drawOrbGlow(ctx, 0, -24, 165 * (0.5 + 0.5 * novaAlpha), 'rgba(254,240,138,0.46)', 'rgba(34,197,94,0.24)', novaAlpha * 0.88);
    }

    ctx.restore();
    return 78;
  }
}
