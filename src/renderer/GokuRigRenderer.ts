import type { HeroPoseKind } from './HeroPoseArt';

type GokuBoneKey = 'leg_left' | 'leg_right' | 'torso' | 'head' | 'arm_left' | 'arm_right';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface GokuFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legLeftRot?: number;
  legRightRot?: number;
  armLeftRot?: number;
  armLeftDx?: number;
  armLeftDy?: number;
  armLeftS?: number;
  armRightRot?: number;
  armRightDx?: number;
  armRightDy?: number;
  armRightS?: number;
}

const TARGET_HEIGHT_PX = 62.5; // Heroic Terrak-style brawler stature
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 502;

const BONE_SPECS: Record<GokuBoneKey, BoneSpec> = {
  head:      { src: 'assets/goku_rig/head.png',      px: 94,  py: 152, ox: 246, oy: 166 },
  arm_left:  { src: 'assets/goku_rig/arm_left.png',  px: 101, py: 32,  ox: 182, oy: 210 },
  arm_right: { src: 'assets/goku_rig/arm_right.png', px: 18,  py: 34,  ox: 354, oy: 206 },
  leg_left:  { src: 'assets/goku_rig/leg_left.png',  px: 122, py: 22,  ox: 222, oy: 326 },
  leg_right: { src: 'assets/goku_rig/leg_right.png', px: 56,  py: 22,  ox: 306, oy: 326 },
  torso:     { src: 'assets/goku_rig/torso.png',     px: 93,  py: 110, ox: 264, oy: 256 },
};

/**
 * Spine2D-style 6-bone articulated skeletal rig renderer built from Goku's
 * redesigned Terrak-style Super Saiyan Blue Dragon Ball brawler artwork,
 * featuring real 4-hit punch-kick combos, Kamehameha beam, and Spirit Bomb VFX.
 */
export class GokuRigRenderer {
  private readonly images = new Map<GokuBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as GokuBoneKey[]) {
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
    key: GokuBoneKey,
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
      ctx.shadowColor = rimColor ?? 'rgba(6, 16, 30, 0.56)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawKiAura(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    time: number,
    alpha: number,
    colorOuter = 'rgba(14, 165, 233, 0.55)',
    colorInner = 'rgba(186, 230, 253, 0.8)',
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    // Soft glowing aura core
    const g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, colorInner);
    g.addColorStop(0.55, colorOuter);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jagged rising anime ki flames around body
    const spikes = 7;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4;
    for (let i = 0; i < spikes; i++) {
      const side = (i / (spikes - 1)) * 2 - 1;
      const sway = Math.sin(time * 16 + i * 2.1) * 14;
      const baseX = side * rx * 0.72;
      const baseY = ry * 0.55;
      const tipX = baseX * 0.92 + sway;
      const tipY = -ry * (0.65 + 0.3 * Math.abs(Math.sin(time * 14 + i)));
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(baseX + sway * 1.4, (baseY + tipY) * 0.5, tipX, tipY);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawKiGlow(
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

  private drawShockRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    alpha: number,
    width = 6,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawHierarchy(
    ctx: CanvasRenderingContext2D,
    p: GokuFKPose,
    time = 0,
    auraIntensity = 0.35,
  ): { fistLX: number; fistLY: number; fistRX: number; fistRY: number; torsoX: number; torsoY: number } {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    // Slightly elevate torso to accommodate subtly longer legs while keeping feet grounded
    const tWy = 256 - 502 - 20 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 264) * 0.95;
      const ry = (oy - 256) * 1.03;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [llX, llY] = fk(222, 326);
    const [lrX, lrY] = fk(306, 326);
    const [alX, alY] = fk(182, 210, p.armLeftDx ?? 0, p.armLeftDy ?? 0);
    const [headX, headY] = fk(246, 166);
    const [arX, arY] = fk(354, 206, p.armRightDx ?? 0, p.armRightDy ?? 0);

    const pulse = auraIntensity + Math.sin(time * 6.0) * 0.1;
    const alS = p.armLeftS ?? 1;
    const arS = p.armRightS ?? 1;

    // 2.5D layered depth: back leg -> back arm -> front leg -> gi torso -> SSJ Blue head -> foreground arm
    // Subtle heroic proportions: slightly longer/slimmer legs, leaner torso, modestly smaller head
    this.drawBoneAt(ctx, 'leg_left', llX, llY, p.legLeftRot ?? 0, 0.95, 1.11, 3);
    this.drawBoneAt(ctx, 'arm_left', alX, alY, torsoRot + (p.armLeftRot ?? 0), alS * 0.95, alS * 1.04, 6, `rgba(14, 165, 233, ${Math.min(0.85, pulse)})`);
    this.drawBoneAt(ctx, 'leg_right', lrX, lrY, p.legRightRot ?? 0, 0.95, 1.11, 4);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 0.94, 1.04, 8, `rgba(14, 165, 233, ${Math.min(0.6, pulse)})`);
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 0.92, 0.92, 9, `rgba(125, 211, 252, ${Math.min(0.9, pulse + 0.15)})`);
    this.drawBoneAt(ctx, 'arm_right', arX, arY, torsoRot + (p.armRightRot ?? 0), arS * 0.95, arS * 1.04, 11, `rgba(56, 189, 248, ${Math.min(0.92, pulse + 0.18)})`);

    const alRad = ((torsoRot + (p.armLeftRot ?? 0)) * Math.PI) / 180;
    const fistLX = alX + (-68 * alS) * Math.cos(alRad) - (78 * alS) * Math.sin(alRad);
    const fistLY = alY + (-68 * alS) * Math.sin(alRad) + (78 * alS) * Math.cos(alRad);

    const arRad = ((torsoRot + (p.armRightRot ?? 0)) * Math.PI) / 180;
    const fistRX = arX + (46 * arS) * Math.cos(arRad) - (102 * arS) * Math.sin(arRad);
    const fistRY = arY + (46 * arS) * Math.sin(arRad) + (102 * arS) * Math.cos(arRad);

    return { fistLX, fistLY, fistRX, fistRY, torsoX: tWx, torsoY: tWy };
  }

  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress = 0,
    isSuperSaiyan = false,
  ): number {
    ctx.save();
    ctx.translate(0, 14);
    // Native artwork faces LEFT -> flip horizontally so Goku faces RIGHT (+X)
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.8) * 5;
    void walkPhase;
    const auraOuter = isSuperSaiyan ? 'rgba(250, 204, 21, 0.72)' : 'rgba(14, 165, 233, 0.55)';
    const auraInner = isSuperSaiyan ? 'rgba(254, 249, 195, 0.92)' : 'rgba(186, 230, 253, 0.8)';
    const ringMain = isSuperSaiyan ? '#facc15' : '#38bdf8';

    if (pose === 'idle') {
      if (isMoving) {
        // Dragon Ball Bukujutsu (무공술) high-speed flight motion!
        const hoverBob = Math.sin(time * 9.2) * 9;
        const flare = 0.62 + Math.sin(time * 14) * 0.1;

        // Horizontal speed-line trails streaming backward (+X in flipped local space)
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = isSuperSaiyan ? '#fef08a' : '#7dd3fc';
        ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const ly = -350 + i * 82 + Math.sin(time * 12 + i * 1.9) * 14;
          const phase = (time * 3.2 + i * 0.27) % 1;
          const lx = 40 + phase * 190;
          const len = 65 + (i % 2) * 45;
          ctx.lineWidth = i % 2 === 0 ? 4.5 : 3;
          ctx.globalAlpha = (1 - phase) * 0.68;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + len, ly);
          ctx.stroke();
        }
        ctx.restore();

        // Trailing angled flight ki aura
        ctx.save();
        ctx.translate(22, -268 + hoverBob);
        ctx.rotate(-0.34);
        this.drawKiAura(
          ctx,
          0,
          0,
          isSuperSaiyan ? 225 : 200,
          isSuperSaiyan ? 305 : 280,
          time,
          flare,
          auraOuter,
          auraInner,
        );
        ctx.restore();

        this.drawHierarchy(
          ctx,
          {
            torsoDx: -10,
            torsoDy: -52 + hoverBob,
            torsoRot: -22 + Math.sin(time * 8.4) * 2.2,
            headRot: 14 + Math.cos(time * 7.6) * 2,
            legLeftRot: -30 + Math.sin(time * 10.5) * 4,
            legRightRot: -16 - Math.sin(time * 10.5) * 4,
            armLeftRot: 28 + Math.sin(time * 9.0) * 3,
            armRightRot: -34 - Math.sin(time * 9.0) * 3,
          },
          time,
          0.68,
        );
      } else {
        // Subtle animated Super Saiyan Blue (or Lv.100 Golden SSJ) aura behind Goku
        this.drawKiAura(
          ctx,
          0,
          -245,
          isSuperSaiyan ? 215 : 190,
          isSuperSaiyan ? 290 : 265,
          time,
          (isSuperSaiyan ? 0.56 : 0.36) + Math.sin(time * 7) * 0.08,
          auraOuter,
          auraInner,
        );
        this.drawHierarchy(
          ctx,
          {
            torsoDx: Math.sin(time * 2.2) * 3,
            torsoDy: breath * 0.85,
            torsoRot: Math.sin(time * 2.2) * 2.5,
            headRot: Math.cos(time * 2.4) * 2.2,
            legLeftRot: Math.sin(time * 2.0) * 1.5,
            legRightRot: -Math.sin(time * 2.0) * 1.5,
            armLeftRot: Math.sin(time * 3.0) * 5,
            armRightRot: -Math.sin(time * 3.0) * 5,
          },
          time,
          0.42,
        );
      }
    } else if (pose === 'attack') {
      // Crisp heavy Dragon Ball punch strike with cyan ki burst on fist!
      const t = effectProgress;
      const wind = t < 0.28 ? t / 0.28 : Math.max(0, 1 - (t - 0.28) / 0.4);
      const snap = t < 0.28 ? 0 : Math.sin(Math.min(1, (t - 0.28) / 0.48) * Math.PI);
      this.drawKiAura(ctx, 0, -245, 200, 275, time, 0.45 + snap * 0.3);
      const a = this.drawHierarchy(
        ctx,
        {
          torsoDx: -wind * 14 + snap * 36,
          torsoDy: snap * 6,
          torsoRot: -wind * 14 + snap * 24,
          headRot: snap * 10,
          legLeftRot: -snap * 18,
          legRightRot: snap * 16,
          armLeftRot: -wind * 32 + snap * 76,
          armLeftDx: -snap * 28,
          armLeftS: 1 + snap * 0.14,
          armRightRot: wind * 28 - snap * 36,
        },
        time,
        0.65,
      );
      if (snap > 0.15) {
        this.drawKiGlow(ctx, a.fistLX, a.fistLY, 66 * snap, 'rgba(224,242,254,0.95)', 'rgba(14,165,233,0.65)', snap);
        this.drawShockRing(ctx, a.fistLX - 18, a.fistLY, 48 * snap, 78 * snap, '#7dd3fc', snap * 0.85, 5);
      }
    } else if (pose === 'passive') {
      // 사이어인의 투지: explosive SSB power-up aura flare & ground shockwave!
      const wave = Math.sin(effectProgress * Math.PI);
      this.drawKiAura(ctx, 0, -255, 255 * (0.75 + 0.35 * wave), 320 * (0.75 + 0.35 * wave), time, 0.78 * wave, auraOuter, auraInner);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 18,
          torsoRot: -wave * 6,
          headRot: -wave * 10,
          legLeftRot: -wave * 10,
          legRightRot: wave * 10,
          armLeftRot: -wave * 32,
          armRightRot: wave * 32,
        },
        time,
        0.9,
      );
      this.drawShockRing(ctx, 0, -18, 260 * (0.35 + 0.65 * wave), 72 * (0.35 + 0.65 * wave), ringMain, wave * 0.92, 8);
    } else if (pose === 'skill1') {
      // 연속기탄: authentic 4-beat Punch → Kick → Punch → Roundhouse Kick combo!
      const t = effectProgress;
      const seg = Math.min(3, Math.floor(t * 4));
      const p = (t * 4) - seg;
      const hit = Math.sin(p * Math.PI);
      this.drawKiAura(ctx, 0, -245, 225, 285, time, 0.68);
      let fkPose: GokuFKPose = {};
      if (seg === 0) {
        // Beat 1: Left straight punch
        fkPose = { torsoDx: hit * 34, torsoRot: hit * 22, armLeftRot: hit * 84, armLeftDx: -hit * 32, armRightRot: -hit * 30, legLeftRot: -hit * 14, legRightRot: hit * 14 };
      } else if (seg === 1) {
        // Beat 2: High front kick!
        fkPose = { torsoDx: hit * 28, torsoDy: -hit * 22, torsoRot: -hit * 18, legLeftRot: hit * 72, legRightRot: -hit * 16, armLeftRot: -hit * 32, armRightRot: hit * 32 };
      } else if (seg === 2) {
        // Beat 3: Heavy cross right punch
        fkPose = { torsoDx: hit * 42, torsoRot: hit * 28, armRightRot: hit * 92, armRightDx: -hit * 36, armRightS: 1 + hit * 0.16, armLeftRot: -hit * 36, legLeftRot: -hit * 18, legRightRot: hit * 18 };
      } else {
        // Beat 4: Spinning flying roundhouse kick!
        fkPose = { torsoDx: hit * 32, torsoDy: -hit * 34, torsoRot: -hit * 26, legRightRot: hit * 86, legLeftRot: -hit * 28, armLeftRot: -hit * 44, armRightRot: hit * 44 };
      }
      const a = this.drawHierarchy(ctx, fkPose, time, 0.85);
      this.drawShockRing(ctx, -hit * 75, -240, 62 * hit, 108 * hit, '#bae6fd', hit * 0.9, 6);
      if (seg === 0 || seg === 2) {
        const fx = seg === 0 ? a.fistLX : a.fistRX;
        const fy = seg === 0 ? a.fistLY : a.fistRY;
        this.drawKiGlow(ctx, fx, fy, 74 * hit, 'rgba(255,255,255,0.95)', 'rgba(14,165,233,0.65)', hit);
      }
    } else if (pose === 'skill2') {
      // 에네르기파 (Kamehameha): charge at hip -> violent dual-hand golden-cyan beam blast!
      const t = effectProgress;
      const isCharging = t < 0.42;
      const chargeP = isCharging ? t / 0.42 : 1;
      const fireP = isCharging ? 0 : Math.sin(Math.min(1, (t - 0.42) / 0.58) * Math.PI);
      this.drawKiAura(ctx, 0, -245, 240, 300, time, isCharging ? 0.55 + chargeP * 0.35 : 0.9);
      const a = this.drawHierarchy(
        ctx,
        isCharging
          ? {
              torsoDx: chargeP * 20,
              torsoDy: chargeP * 14,
              torsoRot: -chargeP * 20,
              headRot: chargeP * 12,
              legLeftRot: -chargeP * 16,
              legRightRot: chargeP * 12,
              armLeftRot: -chargeP * 44,
              armLeftDx: chargeP * 58,
              armRightRot: -chargeP * 32,
              armRightDx: chargeP * 18,
            }
          : {
              torsoDx: -fireP * 24,
              torsoDy: fireP * 6,
              torsoRot: fireP * 26,
              headRot: fireP * 10,
              legLeftRot: -fireP * 22,
              legRightRot: fireP * 18,
              armLeftRot: fireP * 86,
              armLeftDx: -fireP * 36,
              armRightRot: fireP * 86,
              armRightDx: -fireP * 66,
            },
        time,
        0.92,
      );
      if (isCharging) {
        const chR = 26 + chargeP * 54 + Math.sin(time * 28) * 6;
        this.drawKiGlow(ctx, a.fistRX + 20, a.fistRY - 20, chR * 1.4, 'rgba(255,255,255,0.98)', 'rgba(250,204,21,0.75)', 0.95);
        this.drawShockRing(ctx, a.fistRX + 20, a.fistRY - 20, chR, chR, '#fef08a', 0.85, 5);
      } else if (fireP > 0.08) {
        const bx = a.fistLX - 20;
        const by = a.fistLY - 10;
        // Golden Kamehameha beam blasting left (which flips to RIGHT +X in world space!)
        ctx.save();
        ctx.globalAlpha = fireP * 0.95;
        const bH = 68 * fireP;
        const grad = ctx.createLinearGradient(bx, by, bx - 460, by);
        grad.addColorStop(0, 'rgba(255,255,255,0.98)');
        grad.addColorStop(0.25, 'rgba(253,224,71,0.92)');
        grad.addColorStop(0.75, 'rgba(245,158,11,0.78)');
        grad.addColorStop(1, 'rgba(14,165,233,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(bx, by - bH * 0.45);
        ctx.lineTo(bx - 460, by - bH * 0.72);
        ctx.lineTo(bx - 460, by + bH * 0.72);
        ctx.lineTo(bx, by + bH * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        this.drawKiGlow(ctx, bx, by, 84 * fireP, 'rgba(255,255,255,1)', 'rgba(250,204,21,0.75)', fireP);
      }
    } else {
      // skill3: 원기옥 (Spirit Bomb) — levitates raising both hands skyward gathering giant energy sphere!
      const lift = Math.sin(effectProgress * Math.PI);
      const grow = Math.min(1, effectProgress * 1.45);
      this.drawKiAura(ctx, 0, -265 - lift * 38, 250 * (0.75 + 0.35 * lift), 320 * (0.75 + 0.35 * lift), time, 0.85 * lift, 'rgba(56,189,248,0.65)', 'rgba(224,242,254,0.9)');
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -lift * 38,
          torsoRot: -lift * 6,
          headRot: -lift * 16,
          legLeftRot: -lift * 10 + Math.sin(time * 9) * 3 * lift,
          legRightRot: lift * 10 - Math.sin(time * 9) * 3 * lift,
          armLeftRot: 145 * lift,
          armLeftDy: -lift * 20,
          armRightRot: -145 * lift,
          armRightDy: -lift * 20,
        },
        time,
        0.95,
      );
      // Giant rising Spirit Bomb orb overhead!
      const orbR = 38 + 135 * grow;
      const orbY = -590 - lift * 52;
      this.drawKiGlow(ctx, 0, orbY, orbR * 1.45, 'rgba(255,255,255,0.98)', 'rgba(14,165,233,0.72)', lift);
      this.drawShockRing(ctx, 0, orbY, orbR, orbR, '#e0f2fe', lift * 0.9, 6);
      this.drawShockRing(ctx, 0, -20, 240 * (0.45 + 0.55 * lift), 68 * (0.45 + 0.55 * lift), '#38bdf8', lift * 0.9, 7);
    }

    ctx.restore();
    return 78;
  }
}
