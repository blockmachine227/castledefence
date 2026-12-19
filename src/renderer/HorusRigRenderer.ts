import type { HeroPoseKind } from './HeroPoseArt';

type HorusBoneKey =
  | 'wing_left'
  | 'wing_right'
  | 'legs'
  | 'torso'
  | 'head'
  | 'arm_left'
  | 'arm_right';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface HorusFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legsRot?: number;
  legsSy?: number;
  wingLeftRot?: number;
  wingRightRot?: number;
  wingScaleX?: number;
  wingScaleY?: number;
  armLeftRot?: number;
  armLeftDx?: number;
  armLeftDy?: number;
  armLeftS?: number;
  armRightRot?: number;
  armRightDx?: number;
  armRightDy?: number;
  armRightS?: number;
}

const TARGET_HEIGHT_PX = 64.5; // Heroic winged Sun God stature matching Baldur
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 502;

const BONE_SPECS: Record<HorusBoneKey, BoneSpec> = {
  wing_left:  { src: 'assets/horus_rig/wing_left.png',  px: 164, py: 141, ox: 178, oy: 162 },
  wing_right: { src: 'assets/horus_rig/wing_right.png', px: 9,   py: 144, ox: 325, oy: 165 },
  head:       { src: 'assets/horus_rig/head.png',       px: 57,  py: 138, ox: 246, oy: 152 },
  arm_left:   { src: 'assets/horus_rig/arm_left.png',   px: 112, py: 66,  ox: 162, oy: 202 },
  arm_right:  { src: 'assets/horus_rig/arm_right.png',  px: 16,  py: 193, ox: 358, oy: 212 },
  legs:       { src: 'assets/horus_rig/legs.png',       px: 145, py: 12,  ox: 248, oy: 298 },
  torso:      { src: 'assets/horus_rig/torso.png',      px: 97,  py: 112, ox: 248, oy: 238 },
};

/**
 * Spine2D-style 7-bone articulated skeletal rig renderer built from
 * Horus's redesigned Baldur-style Sun God artwork, complete with flapping
 * falcon wings, blazing solar crown halo, Sun-Spear dives, and Eye of Ra VFX.
 */
export class HorusRigRenderer {
  private readonly images = new Map<HorusBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as HorusBoneKey[]) {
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
    key: HorusBoneKey,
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
      ctx.shadowColor = rimColor ?? 'rgba(18, 12, 4, 0.56)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawSolarGlow(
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

  private drawSolarRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    color: string,
    alpha: number,
    rays = 8,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -angle * 48;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < rays; i++) {
      const a = angle + (i * Math.PI * 2) / rays;
      const x1 = Math.cos(a) * rx * 0.9;
      const y1 = Math.sin(a) * ry * 0.9;
      const x2 = Math.cos(a) * rx * 1.16;
      const y2 = Math.sin(a) * ry * 1.16;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHierarchy(
    ctx: CanvasRenderingContext2D,
    p: HorusFKPose,
    time = 0,
    solarIntensity = 0.36,
  ): { orbX: number; orbY: number; spearX: number; spearY: number; crownX: number; crownY: number } {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = 238 - 502 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - 248;
      const ry = oy - 238;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [wlX, wlY] = fk(178, 162);
    const [wrX, wrY] = fk(325, 165);
    const [legX, legY] = fk(248, 298);
    const [alX, alY] = fk(162, 202, p.armLeftDx ?? 0, p.armLeftDy ?? 0);
    const [headX, headY] = fk(246, 152);
    const [arX, arY] = fk(358, 212, p.armRightDx ?? 0, p.armRightDy ?? 0);

    const pulse = solarIntensity + Math.sin(time * 5.0) * 0.12;
    const wSx = p.wingScaleX ?? 1;
    const wSy = p.wingScaleY ?? 1;
    const alS = p.armLeftS ?? 1;
    const arS = p.armRightS ?? 1;

    // 2.5D depth layering: back wings -> legs/kilt -> solar-orb arm -> armor torso -> crowned falcon head -> Sun-Spear arm
    this.drawBoneAt(ctx, 'wing_left', wlX, wlY, torsoRot + (p.wingLeftRot ?? 0), wSx, wSy, 5, `rgba(250, 204, 21, ${Math.min(0.65, pulse)})`);
    this.drawBoneAt(ctx, 'wing_right', wrX, wrY, torsoRot + (p.wingRightRot ?? 0), wSx, wSy, 5, `rgba(250, 204, 21, ${Math.min(0.65, pulse)})`);
    this.drawBoneAt(ctx, 'legs', legX, legY, p.legsRot ?? 0, 1, p.legsSy ?? 1, 3);
    this.drawBoneAt(ctx, 'arm_left', alX, alY, torsoRot + (p.armLeftRot ?? 0), alS, alS, 6, `rgba(253, 224, 71, ${Math.min(0.85, pulse + 0.1)})`);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 1, 1, 8, 'rgba(20, 12, 4, 0.58)');
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 1.02, 1.02, 9, `rgba(250, 204, 21, ${Math.min(0.8, pulse)})`);
    this.drawBoneAt(ctx, 'arm_right', arX, arY, torsoRot + (p.armRightRot ?? 0), arS, arS, 11, `rgba(251, 146, 60, ${Math.min(0.9, pulse + 0.15)})`);

    // Compute world coordinates of key glowing VFX anchors
    const alRad = ((torsoRot + (p.armLeftRot ?? 0)) * Math.PI) / 180;
    const orbX = alX + (-56 * alS) * Math.cos(alRad) - (-4 * alS) * Math.sin(alRad);
    const orbY = alY + (-56 * alS) * Math.sin(alRad) + (-4 * alS) * Math.cos(alRad);

    const arRad = ((torsoRot + (p.armRightRot ?? 0)) * Math.PI) / 180;
    const spearX = arX + (56 * arS) * Math.cos(arRad) - (-96 * arS) * Math.sin(arRad);
    const spearY = arY + (56 * arS) * Math.sin(arRad) + (-96 * arS) * Math.cos(arRad);

    const hRad = ((torsoRot + (p.headRot ?? 0)) * Math.PI) / 180;
    const crownX = headX + 8 * Math.cos(hRad) - (-106) * Math.sin(hRad);
    const crownY = headY + 8 * Math.sin(hRad) + (-106) * Math.cos(hRad);

    return { orbX, orbY, spearX, spearY, crownX, crownY };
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
    // Native artwork faces LEFT -> flip horizontally so Horus faces RIGHT (+X)
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.0) * 5;
    const stride = isMoving ? Math.sin(walkPhase) : 0;
    const wingBeat = Math.sin(time * (isMoving ? 9.5 : 3.8));

    if (pose === 'idle') {
      const hover = isMoving ? -Math.abs(stride) * 12 - 8 : breath * 0.8 - 6;
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDx: isMoving ? stride * 6 : Math.sin(time * 1.8) * 2.5,
          torsoDy: hover,
          torsoRot: isMoving ? stride * 5.8 : Math.sin(time * 1.9) * 2.0,
          headRot: isMoving ? -stride * 3.5 : Math.cos(time * 2.0) * 2.2,
          legsRot: isMoving ? stride * 10 : Math.sin(time * 1.7) * 1.5,
          legsSy: isMoving ? 0.96 + Math.abs(stride) * 0.06 : 1 + breath * 0.004,
          wingLeftRot: wingBeat * (isMoving ? 15 : 8),
          wingRightRot: -wingBeat * (isMoving ? 15 : 8),
          wingScaleX: 1 + wingBeat * (isMoving ? 0.08 : 0.03),
          armLeftRot: isMoving ? -stride * 18 : Math.sin(time * 2.6) * 5,
          armRightRot: isMoving ? stride * 12 : Math.sin(time * 2.2) * 4,
          armRightS: 1.02 + Math.sin(time * 3.2) * 0.02,
        },
        time,
        0.36,
      );
      this.drawSolarGlow(ctx, anchors.crownX, anchors.crownY, 58, 'rgba(254,249,195,0.45)', 'rgba(234,179,8,0.2)', 0.65);
      this.drawSolarGlow(ctx, anchors.orbX, anchors.orbY, 44, 'rgba(254,240,138,0.5)', 'rgba(249,115,22,0.25)', 0.78);
      this.drawSolarGlow(ctx, anchors.spearX, anchors.spearY, 40, 'rgba(254,249,195,0.45)', 'rgba(234,179,8,0.22)', 0.7);
    } else if (pose === 'attack') {
      // Sharp solar spear lunge + radiant fire orb flare!
      const t = effectProgress;
      const wind = t < 0.32 ? t / 0.32 : Math.max(0, 1 - (t - 0.32) / 0.48);
      const thrust = t < 0.32 ? 0 : Math.sin(Math.min(1, (t - 0.32) / 0.5) * Math.PI);
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDx: -wind * 10 + thrust * 24,
          torsoDy: -wind * 12 + thrust * 6,
          torsoRot: -wind * 12 + thrust * 20,
          headRot: -wind * 4 + thrust * 9,
          wingLeftRot: -wind * 20 + thrust * 22,
          wingRightRot: wind * 20 - thrust * 22,
          wingScaleX: 1.04 + thrust * 0.08,
          armLeftRot: -wind * 28 + thrust * 38,
          armRightRot: -wind * 32 + thrust * 52,
          armRightDx: thrust * 22,
          armRightS: 1.03 + thrust * 0.12,
        },
        time,
        0.62,
      );
      this.drawSolarGlow(ctx, anchors.spearX, anchors.spearY, 64 + thrust * 40, 'rgba(255,255,224,0.95)', 'rgba(249,115,22,0.55)', 0.45 + thrust * 0.55);
      this.drawSolarGlow(ctx, anchors.orbX, anchors.orbY, 48 + wind * 20, 'rgba(254,240,138,0.75)', 'rgba(234,179,8,0.38)', 0.6);
    } else if (pose === 'passive') {
      // 태양 원반의 가호: radiant Sun Disc crown flare + golden halo ring!
      const wave = Math.sin(effectProgress * Math.PI);
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 18,
          torsoRot: -wave * 6,
          wingLeftRot: -wave * 16,
          wingRightRot: wave * 16,
          wingScaleX: 1 + wave * 0.1,
          armLeftRot: -wave * 32,
          armLeftS: 1 + wave * 0.08,
          armRightRot: -wave * 26,
          armRightS: 1 + wave * 0.1,
        },
        time,
        0.78,
      );
      this.drawSolarRing(ctx, anchors.crownX, anchors.crownY, 92 * (0.6 + 0.4 * wave), 92 * (0.6 + 0.4 * wave), time * 4.8, '#facc15', wave * 0.9, 10);
      this.drawSolarGlow(ctx, anchors.crownX, anchors.crownY, 95, 'rgba(255,255,224,0.95)', 'rgba(234,179,8,0.5)', wave);
    } else if (pose === 'skill1') {
      // 태양의 심판: soaring wing-flap ascent followed by fierce downward Sun-Spear plunge!
      const t = effectProgress;
      const soar = t < 0.36 ? t / 0.36 : Math.max(0, 1 - (t - 0.36) / 0.25);
      const plunge = t < 0.36 ? 0 : Math.sin(Math.min(1, (t - 0.36) / 0.48) * Math.PI);
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDx: plunge * 24,
          torsoDy: -soar * 38 + plunge * 20,
          torsoRot: -soar * 12 + plunge * 22,
          headRot: plunge * 10,
          wingLeftRot: -soar * 26 + plunge * 28,
          wingRightRot: soar * 26 - plunge * 28,
          wingScaleX: 1.05 + soar * 0.12,
          armLeftRot: -soar * 30 + plunge * 32,
          armRightRot: -soar * 48 + plunge * 58,
          armRightDy: -soar * 18 + plunge * 24,
          armRightS: 1.12,
        },
        time,
        0.82,
      );
      this.drawSolarRing(ctx, 0, -18, 220 * (0.4 + 0.6 * plunge), 62 * (0.4 + 0.6 * plunge), time * 6, '#f97316', plunge * 0.92, 8);
      this.drawSolarGlow(ctx, anchors.spearX, anchors.spearY, 88 * (0.5 + 0.5 * plunge), 'rgba(255,255,224,0.95)', 'rgba(249,115,22,0.6)', 0.4 + plunge * 0.6);
    } else if (pose === 'skill2') {
      // 라의 눈: majestic spread wings summoning the blazing Eye of Ra solar circle!
      const t = effectProgress;
      const cast = Math.sin(t * Math.PI);
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDy: -cast * 24,
          torsoRot: -cast * 8,
          headRot: -cast * 10,
          wingLeftRot: -cast * 24,
          wingRightRot: cast * 24,
          wingScaleX: 1 + cast * 0.14,
          armLeftRot: -cast * 56,
          armLeftDy: -cast * 18,
          armLeftS: 1 + cast * 0.14,
          armRightRot: -cast * 28,
          armRightS: 1.08,
        },
        time,
        0.85,
      );
      this.drawSolarRing(ctx, 0, -24, 235 * (0.5 + 0.5 * cast), 66 * (0.5 + 0.5 * cast), -time * 4.5, '#eab308', cast * 0.92, 12);
      this.drawSolarGlow(ctx, anchors.orbX, anchors.orbY, 92, 'rgba(255,255,224,0.98)', 'rgba(249,115,22,0.6)', cast);
      this.drawSolarGlow(ctx, anchors.crownX, anchors.crownY, 80, 'rgba(254,249,195,0.9)', 'rgba(234,179,8,0.45)', cast * 0.9);
    } else {
      // skill3: 천공의 날개 — supreme celestial levitation, grand expanded wings & twin solar halos!
      const lift = Math.sin(effectProgress * Math.PI);
      const anchors = this.drawHierarchy(
        ctx,
        {
          torsoDy: -lift * 42,
          torsoRot: -lift * 8,
          headRot: -lift * 12,
          legsRot: Math.sin(time * 8) * 3 * lift,
          wingLeftRot: -lift * 30 + Math.sin(time * 10) * 6 * lift,
          wingRightRot: lift * 30 - Math.sin(time * 10) * 6 * lift,
          wingScaleX: 1 + lift * 0.22,
          wingScaleY: 1 + lift * 0.16,
          armLeftRot: -lift * 64,
          armLeftDy: -lift * 18,
          armLeftS: 1 + lift * 0.14,
          armRightRot: -lift * 54,
          armRightDy: -lift * 20,
          armRightS: 1 + lift * 0.16,
        },
        time,
        0.95,
      );
      this.drawSolarRing(ctx, 0, -24, 255 * (0.48 + 0.52 * lift), 72 * (0.48 + 0.52 * lift), time * 5.2, '#facc15', lift * 0.95, 12);
      this.drawSolarRing(ctx, anchors.crownX, anchors.crownY, 125 * (0.5 + 0.5 * lift), 125 * (0.5 + 0.5 * lift), -time * 6.0, '#fb923c', lift * 0.88, 12);
      this.drawSolarGlow(ctx, anchors.crownX, anchors.crownY, 115, 'rgba(255,255,224,0.98)', 'rgba(250,204,21,0.62)', lift);
      this.drawSolarGlow(ctx, anchors.orbX, anchors.orbY, 88, 'rgba(254,249,195,0.95)', 'rgba(249,115,22,0.58)', lift);
      this.drawSolarGlow(ctx, anchors.spearX, anchors.spearY, 88, 'rgba(254,249,195,0.95)', 'rgba(249,115,22,0.58)', lift);
    }

    ctx.restore();
    return 82;
  }
}
