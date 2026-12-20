import type { HeroId, HeroInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { BaldurRigRenderer } from './BaldurRigRenderer';
import { type HeroPoseKind, drawHeroPoseVector } from './HeroPoseArt';
import { IgnisRigRenderer } from './IgnisRigRenderer';
import { KaiRigRenderer } from './KaiRigRenderer';
import { MordredRigRenderer } from './MordredRigRenderer';
import { SylviaRigRenderer } from './SylviaRigRenderer';
import { AlchemistRigRenderer } from './AlchemistRigRenderer';
import { GokuRigRenderer } from './GokuRigRenderer';
import { HorusRigRenderer } from './HorusRigRenderer';
import { TerrakRigRenderer } from './TerrakRigRenderer';
import { ThorRigRenderer } from './ThorRigRenderer';
import { VulcanRigRenderer } from './VulcanRigRenderer';
import { WarlockRigRenderer } from './WarlockRigRenderer';

interface HeroAfterimage {
  x: number;
  y: number;
  facingLeft: boolean;
  life: number;
  maxLife: number;
  color: string;
}

interface HeroMoveMote {
  kind: 'dust' | 'wind' | 'rune' | 'ember' | 'footprint' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  angle: number;
  life: number;
  maxLife: number;
}

export interface HeroRenderBounds {
  drawX: number;
  topY: number;
  bottomY: number;
}

/**
 * Clean two-layer Hero Renderer:
 *   Layer A — Character Pose Art (`HeroPoseArt.ts`): 5 Heroes x 6 bespoke vector poses
 *             (`idle`, `attack`, `passive`, `skill1`, `skill2`, `skill3`), rendered cleanly
 *             without whole-sprite jumping, tilting, or distortion tricks.
 *   Layer B — Separate VFX Layer (this file): Ground magic circles, movement trails & afterimages,
 *             attack slashes/flashes, passive proc auras, and active skill elemental bursts.
 */
export class HeroArtRenderer {
  private readonly baldurRig = new BaldurRigRenderer();
  private readonly sylviaRig = new SylviaRigRenderer();
  private readonly kaiRig = new KaiRigRenderer();
  private readonly ignisRig = new IgnisRigRenderer();
  private readonly vulcanRig = new VulcanRigRenderer();
  private readonly thorRig = new ThorRigRenderer();
  private readonly mordredRig = new MordredRigRenderer();
  private readonly terrakRig = new TerrakRigRenderer();
  private readonly warlockRig = new WarlockRigRenderer();
  private readonly alchemistRig = new AlchemistRigRenderer();
  private readonly horusRig = new HorusRigRenderer();
  private readonly gokuRig = new GokuRigRenderer();
  private readonly afterimages: HeroAfterimage[] = [];
  private readonly motes: HeroMoveMote[] = [];
  private readonly terrakWallImg = new Image();
  private lastAfterimageTime = 0;
  private lastMoteTime = 0;
  private lastTime = 0;

  constructor() {
    this.terrakWallImg.src = 'assets/vfx/terrak_last_bastion.png';
  }

  drawHero(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    isSelected: boolean,
    time: number,
    originalSprite?: HTMLImageElement | null,
  ): HeroRenderBounds {
    const dt = this.lastTime > 0 ? Math.min(0.05, Math.max(0, time - this.lastTime)) : 0.016;
    this.lastTime = time;

    // All heroes hold their ground position during basic attacks (no forward lunge drift)
    const x = hero.position.x;
    const y = hero.position.y;

    // 1. Resolve which of the 6 dedicated vector poses is active
    const isKaiSpin = hero.configId === 'kai' && hero.bladeDanceTimer > 0;
    let activePose: HeroPoseKind = 'idle';
    let effectProgress = 0; // 0 -> 1 across active action
    let effectIntensity = 0;

    if (isKaiSpin) {
      activePose = 'skill2';
      effectProgress = (time * 1.6) % 1;
      effectIntensity = 0.92;
    } else if (anim.skillCastTimer > 0 && anim.skillCastSlot >= 1) {
      activePose = `skill${anim.skillCastSlot}` as HeroPoseKind;
      const dur = Math.max(0.1, anim.skillCastDuration || (anim.skillCastSlot === 3 ? 1.04 : 0.84));
      effectProgress = Math.max(0, Math.min(1, 1 - anim.skillCastTimer / dur));
      effectIntensity = Math.sin(effectProgress * Math.PI);
    } else if (anim.swingTimer > 0) {
      activePose = 'attack';
      effectProgress = Math.max(0, Math.min(1, 1 - anim.swingTimer / 0.28));
      effectIntensity = Math.sin(effectProgress * Math.PI);
    } else if (
      anim.passivePoseTimer > 0 ||
      (hero.configId === 'ignis' && hero.passiveBuffTimer > 0) ||
      (hero.configId === 'baldur' && hero.damageReductionTimer > 0)
    ) {
      activePose = 'passive';
      if (anim.passivePoseTimer > 0) {
        const pDur = Math.max(0.1, anim.passivePoseDuration || 0.62);
        effectProgress = Math.max(0, Math.min(1, 1 - anim.passivePoseTimer / pDur));
        effectIntensity = Math.sin(effectProgress * Math.PI);
      } else {
        effectProgress = (time * 1.2) % 1;
        effectIntensity = 0.72 + Math.sin(time * 6) * 0.18;
      }
    }

    // 2. Separate VFX Layer (Behind): Hero-specific movement trails & afterimages
    this.updateAndDrawMovementVfx(ctx, hero, anim, x, y, time, dt);

    const isTerrakWall = hero.configId === 'terrak' && hero.terrakWallTimer > 0;
    const floatLift = 0;
    const facingDir = isTerrakWall ? 1 : anim.facingLeft ? -1 : 1;

    ctx.save();
    ctx.translate(x, y);

    // 3. Separate VFX Layer (Ground): Class Magic Circle / Aura
    this.drawGroundAura(ctx, hero, isSelected, time, activePose, effectIntensity);

    // 4. Separate VFX Layer (Back Aura): Skill / Passive Radiance behind character
    if (activePose !== 'idle' && activePose !== 'attack' && effectIntensity > 0.04) {
      this.drawBackAuraVfx(ctx, hero.configId, activePose, effectIntensity, time);
    }

    // 5. Crisp Ground Drop Shadow
    const shadowBase =
      hero.configId === 'mordred'
        ? 33
        : hero.configId === 'terrak'
          ? 28
          : hero.configId === 'baldur'
            ? 23
            : hero.configId === 'vulcan'
              ? 21
              : hero.configId === 'thor'
                ? 20
                : hero.configId === 'kai' || hero.configId === 'ignis'
                  ? 17.5
                  : 16.5;
    ctx.fillStyle = 'rgba(10, 16, 8, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 12, shadowBase, shadowBase * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // 6. PURE CHARACTER LAYER:
    //    - Baldur uses his 9-bone articulated Spine2D-style rig built directly from the original artwork!
    //    - Other heroes use their 6-pose vector art (or originalSprite fallback)
    ctx.save();
    ctx.translate(0, -floatLift);
    ctx.scale(facingDir, 1);
    let topOffset: number;
    if (hero.configId === 'baldur' && this.baldurRig.isReady()) {
      topOffset = this.baldurRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'sylvia' && this.sylviaRig.isReady()) {
      topOffset = this.sylviaRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'kai' && this.kaiRig.isReady()) {
      topOffset = this.kaiRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'ignis' && this.ignisRig.isReady()) {
      topOffset = this.ignisRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'vulcan' && this.vulcanRig.isReady()) {
      topOffset = this.vulcanRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'thor' && this.thorRig.isReady()) {
      topOffset = this.thorRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'mordred' && this.mordredRig.isReady()) {
      topOffset = this.mordredRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'terrak' && hero.terrakWallTimer > 0) {
      // 🧱 LAST BASTION: Terrak's High-Detail Regenerated Granite-Slate & Amethyst Fortress Wall
      const pulse = 0.78 + Math.sin(time * 5.2) * 0.22;
      const ratio = Math.min(1, hero.terrakWallTimer / 10.0);
      const wallImg = this.terrakWallImg;
      if (wallImg.complete && wallImg.naturalWidth > 0) {
        const drawW = 122;
        const drawH = drawW * (wallImg.naturalHeight / wallImg.naturalWidth);
        ctx.save();
        // Ground contact shadow ellipse
        ctx.fillStyle = 'rgba(10, 8, 16, 0.62)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 58, 18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pulsing perspective-tilted amethyst ground rune glow
        ctx.save();
        ctx.scale(1, 0.62);
        const glowG = ctx.createRadialGradient(0, 20, 8, 0, 20, 68);
        glowG.addColorStop(0, `rgba(232, 121, 249, ${0.42 * pulse})`);
        glowG.addColorStop(0.55, `rgba(168, 85, 247, ${0.22 * pulse})`);
        glowG.addColorStop(1, 'rgba(126, 34, 206, 0)');
        ctx.fillStyle = glowG;
        ctx.beginPath();
        ctx.arc(0, 20, 68, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // High-detail Last Bastion wall sprite (bottom-anchored at y = 16)
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(wallImg, -drawW * 0.5, 16 - drawH, drawW, drawH);

        // 6 rising violet crystal energy motes
        for (let m = 0; m < 6; m++) {
          const mp = (time * 0.9 + m * 0.17) % 1;
          const mx = Math.sin(time * 2.1 + m * 2.4) * 44;
          const my = 10 - mp * (drawH + 14);
          const mr = (2.2 + (m % 2) * 1.1) * (1 - mp * 0.4);
          ctx.fillStyle = m % 2 === 0
            ? `rgba(245, 208, 254, ${(0.88 * Math.sin(mp * Math.PI)).toFixed(3)})`
            : `rgba(192, 132, 252, ${(0.82 * Math.sin(mp * Math.PI)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx, my, mr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Shimmering 90%-armor fortress barrier dome arc
        ctx.strokeStyle = `rgba(216, 180, 254, ${0.52 * pulse})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, -drawH * 0.34, 62, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();

        // Remaining wall duration bar
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(-38, 16, 76, 5);
        ctx.fillStyle = '#e879f9';
        ctx.fillRect(-38, 16, 76 * ratio, 5);
        ctx.restore();
        topOffset = Math.round(drawH + 6);
      } else {
        ctx.save();
        // Wide ground shadow & scattered rock rubble around the monolith base
        ctx.fillStyle = 'rgba(10, 8, 16, 0.65)';
        ctx.beginPath();
        ctx.ellipse(0, 14, 62, 18, 0, 0, Math.PI * 2);
        ctx.fill();

      // Rear amethyst crystal clusters erupting from rock sockets behind the wall
      for (const [sx, sw, sh, tilt] of [
        [-42, 13, 66, -0.24],
        [-20, 15, 76, -0.1],
        [0, 18, 84, 0],
        [20, 15, 76, 0.1],
        [42, 13, 66, 0.24],
      ]) {
        ctx.save();
        ctx.translate(sx, 2);
        ctx.rotate(tilt);
        const cg = ctx.createLinearGradient(0, 0, 0, -sh);
        cg.addColorStop(0, '#581c87');
        cg.addColorStop(0.55, '#a855f7');
        cg.addColorStop(1, '#f5d0fe');
        ctx.fillStyle = cg;
        ctx.strokeStyle = '#14111a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-sw * 0.5, 0);
        ctx.lineTo(-sw * 0.36, -sh * 0.72);
        ctx.lineTo(0, -sh);
        ctx.lineTo(sw * 0.36, -sh * 0.72);
        ctx.lineTo(sw * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crisp crystal facet highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.moveTo(-sw * 0.1, -sh * 0.12);
        ctx.lineTo(0, -sh * 0.94);
        ctx.lineTo(sw * 0.28, -sh * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Inner glowing amethyst-magenta magma core visible through seams between rock plates
      const seamGrad = ctx.createRadialGradient(0, -26, 6, 0, -26, 62);
      seamGrad.addColorStop(0, `rgba(253, 244, 255, ${0.95 * pulse})`);
      seamGrad.addColorStop(0.45, `rgba(232, 121, 249, ${0.92 * pulse})`);
      seamGrad.addColorStop(1, `rgba(126, 34, 206, ${0.85 * pulse})`);
      ctx.fillStyle = seamGrad;
      ctx.strokeStyle = '#120f18';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-54, 12);
      ctx.lineTo(-58, -30);
      ctx.lineTo(-42, -56);
      ctx.lineTo(-18, -52);
      ctx.lineTo(0, -64);
      ctx.lineTo(18, -52);
      ctx.lineTo(42, -56);
      ctx.lineTo(58, -30);
      ctx.lineTo(54, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Helper to render chiseled granite-slate stone slabs with Terrak's authentic rock texture
      const drawStonePlate = (
        pts: ReadonlyArray<readonly [number, number]>,
        cracks: ReadonlyArray<ReadonlyArray<readonly [number, number]>>,
        topShade = '#5b5665',
        midShade = '#3f3b48',
        botShade = '#26232d',
      ) => {
        let minY = Infinity;
        let maxY = -Infinity;
        for (const [, py] of pts) {
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        const sg = ctx.createLinearGradient(0, minY, 0, maxY);
        sg.addColorStop(0, topShade);
        sg.addColorStop(0.52, midShade);
        sg.addColorStop(1, botShade);

        ctx.save();
        ctx.beginPath();
        pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.fillStyle = sg;
        ctx.fill();

        // Clip inside slab for chiseled bevels, stone strata, and rock pitting
        ctx.clip();
        // Top-left sunlit chiseled bevel highlight
        ctx.strokeStyle = 'rgba(138, 132, 152, 0.55)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        for (let i = 0; i < Math.min(3, pts.length); i++) {
          const [px, py] = pts[i];
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Bottom-right deep shadow bevel
        ctx.strokeStyle = 'rgba(16, 14, 22, 0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = Math.max(0, pts.length - 3); i < pts.length; i++) {
          const [px, py] = pts[i];
          if (i === Math.max(0, pts.length - 3)) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Hairline rock fractures with subtle rim highlight
        for (const crack of cracks) {
          ctx.strokeStyle = 'rgba(128, 122, 142, 0.42)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          crack.forEach(([cx, cy], i) => (i === 0 ? ctx.moveTo(cx + 1, cy + 1) : ctx.lineTo(cx + 1, cy + 1)));
          ctx.stroke();

          ctx.strokeStyle = '#17141d';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          crack.forEach(([cx, cy], i) => (i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy)));
          ctx.stroke();
        }
        ctx.restore();

        // Thick comic-ink stone plate outline
        ctx.strokeStyle = '#120f18';
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.stroke();
      };

      // Left & Right heavy granite shoulder bastions
      drawStonePlate(
        [[-52, 8], [-55, -26], [-41, -51], [-23, -45], [-21, -12], [-33, 10]],
        [[[-48, -22], [-37, -18], [-32, -8]], [[-42, -38], [-31, -33]]],
      );
      drawStonePlate(
        [[33, 10], [21, -12], [23, -45], [41, -51], [55, -26], [52, 8]],
        [[[48, -22], [37, -18], [32, -8]], [[42, -38], [31, -33]]],
      );

      // Upper-center crown monolith slab
      drawStonePlate(
        [[-22, -44], [-14, -54], [0, -62], [14, -54], [22, -44], [12, -37], [-12, -37]],
        [[[-8, -52], [-2, -45]], [[9, -50], [4, -44]]],
        '#645f70',
        '#464250',
        '#2b2833',
      );

      // Lower-left & lower-right anchor rock blocks
      drawStonePlate(
        [[-36, 12], [-24, -8], [-6, -5], [-4, 12]],
        [[[-25, 2], [-15, 5]]],
        '#4b4755',
        '#35313d',
        '#1f1c25',
      );
      drawStonePlate(
        [[4, 12], [6, -5], [24, -8], [36, 12]],
        [[[25, 2], [15, 5]]],
        '#4b4755',
        '#35313d',
        '#1f1c25',
      );

      // Massive central chest-monolith slab (mirrors Terrak's chest armor plate!)
      drawStonePlate(
        [[-21, -35], [0, -39], [21, -35], [24, -13], [14, -3], [-14, -3], [-24, -13]],
        [[[-17, -28], [-10, -23]], [[17, -28], [10, -23]], [[-12, -10], [-6, -15]], [[12, -10], [6, -15]]],
        '#605b6b',
        '#433f4d',
        '#28242f',
      );

      // Terrak's signature glowing chest-rune etched into the central rock plate
      ctx.save();
      ctx.strokeStyle = `rgba(232, 121, 249, ${0.9 * pulse})`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, -24);
      ctx.lineTo(-9, -21);
      ctx.lineTo(-5, -25);
      ctx.moveTo(15, -24);
      ctx.lineTo(9, -21);
      ctx.lineTo(5, -25);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, -14);
      ctx.stroke();

      ctx.fillStyle = '#f5d0fe';
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -31);
      ctx.lineTo(8, -21);
      ctx.lineTo(0, -12);
      ctx.lineTo(-8, -21);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Base rubble stones along the ground line
      for (const [rx, ry, rw, rh] of [
        [-48, 11, 10, 6],
        [-22, 13, 12, 6],
        [0, 14, 14, 7],
        [23, 13, 12, 6],
        [48, 11, 10, 6],
      ]) {
        ctx.fillStyle = '#3c3844';
        ctx.strokeStyle = '#120f18';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx - rw * 0.5, ry + rh * 0.4);
        ctx.lineTo(rx - rw * 0.35, ry - rh * 0.5);
        ctx.lineTo(rx + rw * 0.25, ry - rh * 0.6);
        ctx.lineTo(rx + rw * 0.5, ry + rh * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Shimmering 90%-armor fortress barrier dome arc
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.55 * pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -24, 62, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();

      // Remaining wall duration bar
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(-38, 16, 76, 5);
      ctx.fillStyle = '#e879f9';
      ctx.fillRect(-38, 16, 76 * ratio, 5);
      ctx.restore();
      topOffset = 94;
      }
    } else if (hero.configId === 'terrak' && this.terrakRig.isReady()) {
      topOffset = this.terrakRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'warlock' && this.warlockRig.isReady()) {
      topOffset = this.warlockRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'alchemist' && this.alchemistRig.isReady()) {
      topOffset = this.alchemistRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'horus' && this.horusRig.isReady()) {
      topOffset = this.horusRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
      );
    } else if (hero.configId === 'goku' && this.gokuRig.isReady()) {
      topOffset = this.gokuRig.draw(
        ctx,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
        effectProgress,
        hero.level >= 100,
      );
    } else if (originalSprite) {
      const sz =
        hero.configId === 'mordred'
          ? 72.87
          : hero.configId === 'terrak'
            ? 68.11
            : hero.configId === 'baldur'
              ? 63.35
              : hero.configId === 'vulcan'
                ? 60.2
                : hero.configId === 'warlock'
                  ? 74.13
                  : hero.configId === 'thor'
                    ? 58.59
                  : hero.configId === 'kai' || hero.configId === 'ignis' || hero.configId === 'alchemist'
                    ? 53.9
                    : 52.29;
      const walkBob = anim.isMoving ? Math.abs(Math.sin(anim.walkPhase)) * 3.2 : 0;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(originalSprite, -sz / 2, -sz + 14 - walkBob, sz, sz);
      topOffset = sz - 12 + walkBob;
    } else {
      topOffset = drawHeroPoseVector(
        ctx,
        hero.configId,
        activePose,
        time,
        anim.walkPhase,
        anim.isMoving,
      );
    }
    ctx.restore();

    // 7. SEPARATE FOREGROUND ACTION VFX LAYER (Independent from pose art!)
    ctx.save();
    ctx.translate(0, -floatLift);
    ctx.scale(facingDir, 1);
    if (activePose !== 'idle' && activePose !== 'attack' && effectIntensity > 0.03) {
      this.drawForegroundActionVfx(
        ctx,
        hero.configId,
        activePose,
        effectProgress,
        effectIntensity,
        time,
      );
    }
    ctx.restore();

    // 8. Ambient Class Particles (Sylvia wind leaves, Vulcan rising embers, Ignis motes)
    if (hero.configId === 'sylvia') {
      this.drawSylviaWindLeaves(ctx, time, anim.isMoving || activePose === 'skill3');
    } else if (hero.configId === 'vulcan') {
      this.drawVulcanAmbientEmbers(ctx, time, activePose === 'skill3' ? 14 : 7);
    } else if (hero.configId === 'ignis') {
      this.drawIgnisOrbitingSparks(ctx, time, activePose !== 'idle');
    } else if (hero.configId === 'thor') {
      this.drawThorAmbientSparks(ctx, time, activePose !== 'idle');
    } else if (hero.configId === 'mordred') {
      this.drawMordredHoofFlames(ctx, time, anim.isMoving || activePose !== 'idle');
    }

    ctx.restore();

    return {
      drawX: x,
      topY: y - floatLift - topOffset,
      bottomY: y + 14,
    };
  }

  // =========================================================================
  // SEPARATE VFX LAYER 1: MOVEMENT TRAILS & AFTERIMAGES
  // =========================================================================
  private updateAndDrawMovementVfx(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    x: number,
    y: number,
    time: number,
    dt: number,
  ): void {
    const dir = anim.facingLeft ? 1 : -1;

    if (anim.isMoving || (hero.configId === 'kai' && hero.bladeDanceTimer > 0)) {
      if (hero.configId === 'kai' && time - this.lastAfterimageTime >= 0.05) {
        this.lastAfterimageTime = time;
        this.afterimages.push({
          x,
          y,
          facingLeft: anim.facingLeft,
          life: 0,
          maxLife: hero.bladeDanceTimer > 0 ? 0.34 : 0.24,
          color: hero.bladeDanceTimer > 0 ? '#facc15' : '#38bdf8',
        });
      }

      const moteInterval =
        hero.configId === 'baldur' ? 0.12 : hero.configId === 'vulcan' ? 0.075 : 0.068;
      if (time - this.lastMoteTime >= moteInterval) {
        this.lastMoteTime = time;
        if (hero.configId === 'baldur') {
          this.motes.push({
            kind: 'dust',
            x: x + dir * 8 + (Math.random() - 0.5) * 8,
            y: y + 10,
            vx: dir * (18 + Math.random() * 20),
            vy: -10 - Math.random() * 14,
            size: 5 + Math.random() * 4,
            color: '#d6c7a1',
            angle: 0,
            life: 0,
            maxLife: 0.42,
          });
          this.motes.push({
            kind: 'spark',
            x: x + dir * 6,
            y: y + 11,
            vx: dir * (28 + Math.random() * 22),
            vy: -22 - Math.random() * 18,
            size: 2.5,
            color: '#fde047',
            angle: 0,
            life: 0,
            maxLife: 0.3,
          });
        } else if (hero.configId === 'sylvia') {
          this.motes.push({
            kind: 'wind',
            x: x + dir * 9,
            y: y - 12 + (Math.random() - 0.5) * 20,
            vx: dir * (55 + Math.random() * 32),
            vy: (Math.random() - 0.5) * 14,
            size: 12 + Math.random() * 8,
            color: Math.random() > 0.45 ? '#60a5fa' : '#4ade80',
            angle: anim.facingLeft ? 0 : Math.PI,
            life: 0,
            maxLife: 0.34,
          });
        } else if (hero.configId === 'ignis') {
          this.motes.push({
            kind: 'rune',
            x: x + (Math.random() - 0.5) * 16,
            y: y + 4 + (Math.random() - 0.5) * 8,
            vx: dir * 14,
            vy: -22 - Math.random() * 16,
            size: 3.8 + Math.random() * 2.2,
            color: Math.random() > 0.4 ? '#38bdf8' : '#c084fc',
            angle: Math.random() * Math.PI,
            life: 0,
            maxLife: 0.5,
          });
        } else if (hero.configId === 'kai') {
          this.motes.push({
            kind: 'wind',
            x: x + dir * 8,
            y: y - 18 + (Math.random() - 0.5) * 26,
            vx: dir * (68 + Math.random() * 38),
            vy: (Math.random() - 0.5) * 10,
            size: 15 + Math.random() * 9,
            color: hero.bladeDanceTimer > 0 ? '#fde047' : '#7dd3fc',
            angle: anim.facingLeft ? 0 : Math.PI,
            life: 0,
            maxLife: 0.28,
          });
        } else if (hero.configId === 'vulcan') {
          this.motes.push({
            kind: 'footprint',
            x: x + dir * 4 + (Math.random() - 0.5) * 6,
            y: y + 11,
            vx: 0,
            vy: 0,
            size: 9.2,
            color: '#f97316',
            angle: 0,
            life: 0,
            maxLife: 0.65,
          });
          this.motes.push({
            kind: 'ember',
            x: x + dir * 8 + (Math.random() - 0.5) * 12,
            y: y - 24 + (Math.random() - 0.5) * 24,
            vx: dir * (22 + Math.random() * 24),
            vy: -36 - Math.random() * 28,
            size: 3.2 + Math.random() * 2.2,
            color: Math.random() > 0.4 ? '#fb923c' : '#fde047',
            angle: 0,
            life: 0,
            maxLife: 0.46,
          });
        } else if (hero.configId === 'thor') {
          this.motes.push({
            kind: 'spark',
            x: x + dir * 6 + (Math.random() - 0.5) * 14,
            y: y - 16 + (Math.random() - 0.5) * 28,
            vx: dir * (28 + Math.random() * 30),
            vy: -24 - Math.random() * 24,
            size: 3.0 + Math.random() * 2.0,
            color: Math.random() > 0.35 ? '#38bdf8' : '#e0f2fe',
            angle: 0,
            life: 0,
            maxLife: 0.36,
          });
          this.motes.push({
            kind: 'dust',
            x: x + dir * 7,
            y: y + 11,
            vx: dir * (16 + Math.random() * 18),
            vy: -8 - Math.random() * 10,
            size: 4.5 + Math.random() * 3.5,
            color: '#93c5fd',
            angle: 0,
            life: 0,
            maxLife: 0.34,
          });
        } else if (hero.configId === 'mordred') {
          // Billowing violet hell-smoke & fel-green hoof fire trailing behind Nightmare Steed!
          this.motes.push({
            kind: 'dust',
            x: x + dir * 14 + (Math.random() - 0.5) * 14,
            y: y + 10,
            vx: dir * (24 + Math.random() * 24),
            vy: -14 - Math.random() * 14,
            size: 7.5 + Math.random() * 5,
            color: '#7e22ce',
            angle: 0,
            life: 0,
            maxLife: 0.52,
          });
          this.motes.push({
            kind: 'ember',
            x: x + dir * 10 + (Math.random() - 0.5) * 16,
            y: y + 8,
            vx: dir * (28 + Math.random() * 26),
            vy: -32 - Math.random() * 24,
            size: 3.4 + Math.random() * 2.2,
            color: Math.random() > 0.35 ? '#4ade80' : '#a855f7',
            angle: 0,
            life: 0,
            maxLife: 0.44,
          });
        }
      }
    }

    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life += dt;
      if (m.life >= m.maxLife) {
        this.motes.splice(i, 1);
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const t = m.life / m.maxLife;
      const alpha = (1 - t) * 0.85;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (m.kind === 'dust') {
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * (0.7 + t * 0.9), 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'footprint') {
        const g = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, m.size);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.55, '#f97316');
        g.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.size, m.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'wind') {
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 2.4 * (1 - t * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + Math.cos(m.angle) * m.size, m.y + Math.sin(m.angle) * m.size * 0.3);
        ctx.stroke();
      } else if (m.kind === 'rune') {
        ctx.translate(m.x, m.y);
        ctx.rotate(m.angle + t * 2.4);
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -m.size);
        ctx.lineTo(m.size, 0);
        ctx.lineTo(0, m.size);
        ctx.lineTo(-m.size, 0);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * (1 - t * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const img = this.afterimages[i];
      img.life += dt;
      if (img.life >= img.maxLife) {
        this.afterimages.splice(i, 1);
        continue;
      }
      const alpha = (1 - img.life / img.maxLife) * 0.4;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(img.x, img.y);
      ctx.scale(img.facingLeft ? -1 : 1, 1);
      ctx.fillStyle = img.color;
      ctx.beginPath();
      ctx.moveTo(-7, -34);
      ctx.lineTo(7, -34);
      ctx.lineTo(9, 8);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -45, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-22, -26);
      ctx.lineTo(28, -16);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // SEPARATE VFX LAYER 2: GROUND MAGIC CIRCLE / AURA
  // =========================================================================
  private drawGroundAura(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    isSelected: boolean,
    time: number,
    pose: HeroPoseKind,
    intensity: number,
  ): void {
    ctx.save();
    ctx.translate(0, 11);
    ctx.scale(1, 0.54);

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, 0, hero.configId === 'baldur' ? 35 : 29, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    const boostR = pose !== 'idle' && pose !== 'attack' ? intensity * (pose === 'skill3' ? 15 : 8) : 0;

    if (hero.configId === 'baldur') {
      const active = pose !== 'idle' && pose !== 'attack';
      const r = (active ? 36 : 29) + boostR;
      const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, r);
      grad.addColorStop(0, active ? 'rgba(250, 204, 21, 0.56)' : 'rgba(250, 204, 21, 0.24)');
      grad.addColorStop(0.65, active ? 'rgba(59, 130, 246, 0.24)' : 'rgba(59, 130, 246, 0.1)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 0.75);
      ctx.strokeStyle = active ? '#fef08a' : 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = active ? 2.6 : 1.7;
      ctx.setLineDash([9, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hero.configId === 'sylvia') {
      const active = pose !== 'idle' && pose !== 'attack';
      const r = 23 + boostR;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(0, active ? 'rgba(74, 222, 128, 0.48)' : 'rgba(96, 165, 250, 0.26)');
      grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (hero.configId === 'ignis') {
      const active = pose !== 'idle' && pose !== 'attack';
      const isMeteor = pose === 'skill2';
      const r = (active ? 31 : 24) + boostR;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(
        0,
        isMeteor
          ? 'rgba(249, 115, 22, 0.55)'
          : active
            ? 'rgba(192, 132, 252, 0.5)'
            : 'rgba(56, 189, 248, 0.32)',
      );
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * (active ? 2.2 : 1.2));
      ctx.strokeStyle = isMeteor ? '#fb923c' : active ? '#e879f9' : 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.3;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
          const px = Math.cos(a) * (r - 6);
          const py = Math.sin(a) * (r - 6);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    } else if (hero.configId === 'kai') {
      const active = pose !== 'idle' && pose !== 'attack';
      const r = (active ? 33 : 25) + boostR;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(
        0,
        active ? 'rgba(250, 204, 21, 0.5)' : 'rgba(56, 189, 248, 0.26)',
      );
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (hero.configId === 'vulcan') {
      const pulse = 0.72 + Math.sin(time * 5.2) * 0.28;
      const r = 32 + boostR;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(0, `rgba(254, 215, 170, ${0.46 * pulse})`);
      grad.addColorStop(0.55, `rgba(249, 115, 22, ${0.36 * pulse})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(-time * 1.25);
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.88 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hero.configId === 'thor') {
      const pulse = 0.72 + Math.sin(time * 6.0) * 0.28;
      const r = 34 + boostR;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      grad.addColorStop(0, `rgba(224, 242, 254, ${0.44 * pulse})`);
      grad.addColorStop(0.55, `rgba(56, 189, 248, ${0.34 * pulse})`);
      grad.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 1.4);
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.9 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hero.configId === 'mordred') {
      const pulse = 0.72 + Math.sin(time * 4.8) * 0.28;
      const r = 38 + boostR;
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
      grad.addColorStop(0, `rgba(74, 222, 128, ${0.42 * pulse})`);
      grad.addColorStop(0.55, `rgba(147, 51, 234, ${0.38 * pulse})`);
      grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(-time * 1.15);
      ctx.strokeStyle = `rgba(74, 222, 128, ${0.84 * pulse})`;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([9, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hero.configId === 'terrak') {
      // Amethyst Crystal Golem hex-rune aura
      const pulse = 0.72 + Math.sin(time * 3.8) * 0.28;
      const r = 34 + boostR;
      const grad = ctx.createRadialGradient(0, 0, 5, 0, 0, r);
      grad.addColorStop(0, `rgba(216, 180, 254, ${0.42 * pulse})`);
      grad.addColorStop(0.55, `rgba(168, 85, 247, ${0.36 * pulse})`);
      grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 0.7);
      ctx.strokeStyle = `rgba(192, 132, 252, ${0.84 * pulse})`;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * (r - 5);
        const hy = Math.sin(a) * (r - 5);
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // SEPARATE VFX LAYER 3: BACK AURA BURST (BEHIND CHARACTER POSE)
  // =========================================================================
  private drawBackAuraVfx(
    ctx: CanvasRenderingContext2D,
    heroId: HeroId,
    pose: HeroPoseKind,
    intensity: number,
    time: number,
  ): void {
    const rgb =
      heroId === 'baldur'
        ? pose === 'skill1'
          ? '96, 165, 250'
          : '250, 204, 21'
        : heroId === 'sylvia'
          ? pose === 'skill2'
            ? '56, 189, 248'
            : '74, 222, 128'
          : heroId === 'ignis'
            ? pose === 'skill3'
              ? '217, 70, 239'
              : pose === 'skill2'
                ? '34, 197, 94'
                : '74, 222, 128'
            : heroId === 'kai'
              ? pose === 'skill2'
                ? '250, 204, 21'
                : pose === 'passive'
                  ? '56, 189, 248'
                  : '248, 113, 113'
              : heroId === 'thor'
                ? pose === 'skill3'
                  ? '224, 242, 254'
                  : '56, 189, 248'
                : heroId === 'mordred'
                  ? pose === 'skill3'
                    ? '168, 85, 247'
                    : '74, 222, 128'
                  : heroId === 'terrak'
                    ? pose === 'skill2'
                      ? '232, 121, 249'
                      : '168, 85, 247'
                    : pose === 'skill3'
                      ? '250, 204, 21'
                      : '249, 115, 22';

    const r = pose === 'skill3' ? 56 : pose === 'passive' ? 36 : 44;
    ctx.save();
    ctx.translate(0, -32);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
    g.addColorStop(0, `rgba(255, 255, 240, ${0.62 * intensity})`);
    g.addColorStop(0.5, `rgba(${rgb}, ${0.42 * intensity})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Baldur S3: Radiant Golden Wings of Light behind character
    if (heroId === 'baldur' && pose === 'skill3') {
      ctx.globalAlpha = intensity * 0.85;
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(side * 10, -4);
        ctx.quadraticCurveTo(side * 38, -28, side * 50, 2);
        ctx.quadraticCurveTo(side * 32, 6, side * 12, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Ultimate rotating sunburst rays (Slot 3)
    if (pose === 'skill3') {
      ctx.rotate(time * 1.8);
      ctx.strokeStyle = `rgba(254, 249, 195, ${0.68 * intensity})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
        ctx.lineTo(Math.cos(a) * (r * 0.96), Math.sin(a) * (r * 0.96));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // =========================================================================
  // SEPARATE VFX LAYER 4: FOREGROUND ATTACK / PASSIVE / SKILL 1-3 EFFECTS
  // (100% decoupled from the character pose vector drawing!)
  // =========================================================================
  private drawForegroundActionVfx(
    ctx: CanvasRenderingContext2D,
    heroId: HeroId,
    pose: HeroPoseKind,
    t: number,
    intensity: number,
    time: number,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (heroId === 'baldur') {
      if (pose === 'passive') {
        // Golden Aegis Shield shimmer hexagon/arc in front of shield
        ctx.strokeStyle = `rgba(147, 197, 253, ${intensity * 0.85})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(18, -24, 24, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${intensity * 0.9})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(18, -24, 29, -Math.PI * 0.38, Math.PI * 0.38);
        ctx.stroke();
      } else if (pose === 'skill1') {
        // Shield Slam: shield crushes the ground -- radial cracks, flung debris & blue-gold shockwave
        const hit = t > 0.38 ? (t - 0.38) / 0.62 : 0;
        if (hit > 0) {
          const a = Math.max(0, 1 - hit * 0.85);
          const cx = 34;
          const cy = 4;
          const rr = 10 + hit * 62;
          ctx.strokeStyle = `rgba(250, 204, 21, ${a})`;
          ctx.lineWidth = 5 * (1 - hit * 0.5);
          ctx.beginPath();
          ctx.ellipse(cx, cy, rr, rr * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgba(96, 165, 250, ${a})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rr * 0.66, rr * 0.33, 0, 0, Math.PI * 2);
          ctx.stroke();
          // jagged ground cracks
          ctx.strokeStyle = `rgba(30, 20, 12, ${a * 0.95})`;
          ctx.lineWidth = 2.4;
          for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2 + 0.3;
            const len = (18 + (i % 3) * 8) * Math.min(1, hit * 2.2) + 8;
            let px = cx;
            let py = cy;
            ctx.beginPath();
            ctx.moveTo(px, py);
            for (let s = 1; s <= 3; s++) {
              px += Math.cos(ang + Math.sin(i * 5 + s) * 0.35) * (len / 3);
              py += Math.sin(ang + Math.sin(i * 5 + s) * 0.35) * (len / 3) * 0.5;
              ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
          // flying rock debris
          ctx.fillStyle = `rgba(120, 90, 60, ${a})`;
          for (let i = 0; i < 9; i++) {
            const ang = i * 0.7 + 0.4;
            const d = hit * (22 + (i % 4) * 12);
            const lift = Math.sin(Math.min(1, hit * 1.3) * Math.PI) * (16 + (i % 3) * 8);
            ctx.beginPath();
            ctx.rect(cx + Math.cos(ang) * d - 2, cy + Math.sin(ang) * d * 0.4 - lift - 2, 4, 4);
            ctx.fill();
          }
        }
      } else if (pose === 'skill2') {
        // Unyielding Shout: hammer-on-shield CLASH -- starburst flash & sonic gong rings at chest
        const clashPulse = (a0: number, a1: number): number =>
          t >= a0 && t <= a1 ? 1 - (t - a0) / (a1 - a0) : 0;
        const f1 = clashPulse(0.4, 0.62);
        const f2 = clashPulse(0.7, 1.0);
        for (const [f, scale] of [[f1, 1], [f2, 1.4]] as Array<[number, number]>) {
          if (f <= 0) continue;
          const px = 20;
          const py = -34;
          const grow = 1 - f;
          // white-gold flash
          const g = ctx.createRadialGradient(px, py, 0, px, py, 26 * scale);
          g.addColorStop(0, `rgba(255, 255, 255, ${f})`);
          g.addColorStop(0.5, `rgba(253, 224, 71, ${f * 0.7})`);
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, 26 * scale, 0, Math.PI * 2);
          ctx.fill();
          // spark spikes
          ctx.strokeStyle = `rgba(254, 249, 195, ${f})`;
          ctx.lineWidth = 2.4;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2 + 0.2;
            const r0 = 6 + grow * 10;
            const r1 = (18 + (i % 2) * 12) * scale * (0.6 + grow);
            ctx.beginPath();
            ctx.moveTo(px + Math.cos(ang) * r0, py + Math.sin(ang) * r0);
            ctx.lineTo(px + Math.cos(ang) * r1, py + Math.sin(ang) * r1);
            ctx.stroke();
          }
          // expanding sonic gong rings
          for (let k = 0; k < 3; k++) {
            const rp = Math.min(1, grow * 1.4 + k * 0.1);
            ctx.strokeStyle = `rgba(250, 204, 21, ${f * (1 - k * 0.25)})`;
            ctx.lineWidth = 3.4 * (1 - rp * 0.5);
            ctx.beginPath();
            ctx.arc(px, py, (12 + rp * 54 + k * 12) * scale, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (pose === 'skill3') {
        // Sacred Oath: pillar of holy light & rising golden motes over the kneeling paladin
        const hold = Math.min(1, t / 0.3) * (t > 0.84 ? 1 - (t - 0.84) / 0.16 : 1);
        const beamG = ctx.createLinearGradient(0, -110, 0, 4);
        beamG.addColorStop(0, 'rgba(254, 249, 195, 0)');
        beamG.addColorStop(0.55, `rgba(254, 240, 138, ${0.34 * hold})`);
        beamG.addColorStop(1, `rgba(250, 204, 21, ${0.5 * hold})`);
        ctx.fillStyle = beamG;
        ctx.beginPath();
        ctx.moveTo(-18, 4);
        ctx.lineTo(-10, -110);
        ctx.lineTo(10, -110);
        ctx.lineTo(18, 4);
        ctx.closePath();
        ctx.fill();
        // ground sigil
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.9 * hold})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(8, 8, 46, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(147, 197, 253, ${0.8 * hold})`;
        ctx.beginPath();
        ctx.ellipse(8, 8, 30, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        // rising motes
        for (let i = 0; i < 12; i++) {
          const cyc = (time * 0.9 + i * 0.083) % 1;
          ctx.fillStyle = `rgba(254, 240, 138, ${Math.sin(cyc * Math.PI) * hold})`;
          ctx.beginPath();
          ctx.arc(Math.cos(i * 2.3) * 34 + 8, 6 - cyc * 90, 2 + (i % 2), 0, Math.PI * 2);
          ctx.fill();
        }
        // shimmering sanctuary dome
        const domeG = ctx.createRadialGradient(0, -14, 6, 0, -14, 54);
        domeG.addColorStop(0, `rgba(254, 249, 195, ${0.22 * hold})`);
        domeG.addColorStop(0.7, `rgba(250, 204, 21, ${0.2 * hold})`);
        domeG.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = domeG;
        ctx.beginPath();
        ctx.arc(0, -8, 54, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      }
    } else if (heroId === 'sylvia') {
      if (pose === 'attack') {
        const g = ctx.createRadialGradient(28, -27, 1, 28, -27, 16);
        g.addColorStop(0, `rgba(224, 242, 254, ${intensity})`);
        g.addColorStop(0.55, `rgba(96, 165, 250, ${intensity * 0.78})`);
        g.addColorStop(1, 'rgba(96, 165, 250, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(28, -27, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(191, 219, 254, ${intensity})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(20, -37);
        ctx.lineTo(36, -27);
        ctx.lineTo(20, -17);
        ctx.stroke();
      } else if (pose === 'passive') {
        // Wind Focus: rotating emerald targeting reticle & focus wind-ring
        ctx.save();
        ctx.translate(22, -28);
        ctx.rotate(time * 5);
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity * 0.92})`;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      } else if (pose === 'skill1') {
        // Arrow Rain: 3 emerald-gold upward arrow streaks soaring skyward
        for (let i = 0; i < 3; i++) {
          const sp = (t * 2.4 + i * 0.33) % 1;
          ctx.save();
          ctx.translate(16, -34);
          ctx.rotate(-1.02 + (i - 1) * 0.14);
          ctx.strokeStyle = `rgba(134, 239, 172, ${(1 - sp) * 0.95})`;
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(14 + sp * 26, 0);
          ctx.lineTo(32 + sp * 40, 0);
          ctx.stroke();
          ctx.restore();
        }
      } else if (pose === 'skill2') {
        // Piercing Shot: cyan sniper charge -> rail-beam release + sonic rings
        if (t < 0.4) {
          const cp = t / 0.4;
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + cp * 0.6})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(32, -23, 20 * (1 - cp) + 4, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const rp = (t - 0.4) / 0.6;
          const a = Math.max(0, 1 - rp);
          ctx.strokeStyle = `rgba(56, 189, 248, ${a * 0.96})`;
          ctx.lineWidth = 10 * a;
          ctx.beginPath();
          ctx.moveTo(22, -23);
          ctx.lineTo(78, -23);
          ctx.stroke();
          ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
          ctx.lineWidth = 3.8 * a;
          ctx.stroke();
          ctx.strokeStyle = `rgba(186, 230, 253, ${a * 0.9})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(34 + rp * 14, -23, 4, 13 + rp * 10, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (pose === 'skill3') {
        // Tempest Volley: emerald fan cyclone & 5 glowing arrow streaks
        ctx.save();
        ctx.translate(18, -26);
        ctx.rotate(time * 14);
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity * 0.88})`;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }
    } else if (heroId === 'ignis') {
      if (pose === 'attack') {
        const orbX = 42;
        const orbY = -42;
        ctx.strokeStyle = `rgba(217, 249, 157, ${intensity})`;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(orbX, orbY);
        ctx.lineTo(orbX + 24, orbY + 4);
        ctx.stroke();
      } else if (pose === 'passive') {
        // Rangers Treehouse Resonance: carved oak-bark sigil ring with glowing amber runes & emerald leaf shingles
        ctx.save();
        ctx.translate(0, -26);
        ctx.rotate(time * 3.5);
        ctx.strokeStyle = `rgba(146, 64, 14, ${intensity * 0.92})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(0, 0, 25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(253, 224, 71, ${intensity * 0.95})`;
        ctx.lineWidth = 2.0;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, 25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          ctx.fillStyle = `rgba(34, 197, 94, ${intensity})`;
          ctx.strokeStyle = `rgba(20, 17, 15, ${intensity})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 25, Math.sin(a) * 25, 5, 2.6, a, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      } else if (pose === 'skill1') {
        // Rangers Leaf-Shingle & Golden-Filigree Cyclone: whirling emerald roof-shingle leaves + amber elven blades!
        ctx.save();
        ctx.translate(42, -30);
        ctx.rotate(time * 16);
        ctx.strokeStyle = `rgba(22, 163, 74, ${intensity * 0.95})`;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(0, 0, 18 + t * 14, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.strokeStyle = `rgba(250, 204, 21, ${intensity * 0.85})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, 14 + t * 11, 0.5, Math.PI * 1.7);
        ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? `rgba(34, 197, 94, ${intensity})` : `rgba(245, 158, 11, ${intensity})`;
          ctx.strokeStyle = `rgba(20, 17, 15, ${intensity})`;
          ctx.lineWidth = 1.2;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.ellipse(22 + t * 10, 0, 7.5, 3.0, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (pose === 'skill2') {
        // Rangers Gnarled Oak Roots & Emerald Vines with glowing trunk runes!
        for (const vx of [-18, 0, 18]) {
          ctx.strokeStyle = `rgba(20, 17, 15, ${intensity * 0.95})`;
          ctx.lineWidth = 6.2;
          ctx.beginPath();
          ctx.moveTo(vx + 8, 12);
          ctx.quadraticCurveTo(vx - 6, -18 * intensity, vx + 12, -52 * intensity);
          ctx.stroke();
          ctx.strokeStyle = `rgba(146, 64, 14, ${intensity * 0.95})`;
          ctx.lineWidth = 3.8;
          ctx.stroke();
          ctx.strokeStyle = `rgba(34, 197, 94, ${intensity * 0.9})`;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(vx + 4, 10);
          ctx.quadraticCurveTo(vx + 10, -20 * intensity, vx + 8, -48 * intensity);
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(253, 224, 71, ${intensity * 0.92})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(8, 10, 32 + t * 16, 11 + t * 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill3') {
        // Rangers Sacred Grove Mandala: carved oak-bark ring, glowing golden runes & emerald-gold leaf-shingle petals!
        const expand = 0.8 + t * 0.6;
        ctx.save();
        ctx.translate(0, -28);
        ctx.rotate(time * 3.2);
        ctx.strokeStyle = `rgba(120, 53, 15, ${intensity * 0.95})`;
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.arc(0, 0, 30 * expand, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(253, 224, 71, ${intensity * 0.94})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? `rgba(34, 197, 94, ${intensity * 0.92})` : `rgba(245, 158, 11, ${intensity * 0.92})`;
          ctx.strokeStyle = `rgba(20, 17, 15, ${intensity * 0.95})`;
          ctx.lineWidth = 1.4;
          ctx.save();
          ctx.rotate(a);
          ctx.beginPath();
          ctx.ellipse(25 * expand, 0, 9.5, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
    } else if (heroId === 'kai') {
      if (pose === 'attack') {
        // Twin-Blade Cross-Slash VFX: two crisp intersecting cyan-gold-white blade arcs forming an X!
        ctx.save();
        ctx.translate(22, -24);
        ctx.strokeStyle = `rgba(56, 189, 248, ${intensity * 0.95})`;
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 34, 15, 0.48, -Math.PI * 0.55, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${intensity})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.strokeStyle = `rgba(250, 204, 21, ${intensity * 0.92})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 32, 14, -0.48, -Math.PI * 0.48, Math.PI * 0.55);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 249, 195, ${intensity})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      } else if (pose === 'passive') {
        // Parry Counter: razor-sharp cyan-white defensive cross-spark flash!
        ctx.save();
        ctx.translate(16, -26);
        ctx.strokeStyle = `rgba(125, 211, 252, ${intensity * 0.98})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-16, -18);
        ctx.lineTo(18, 16);
        ctx.moveTo(18, -18);
        ctx.lineTo(-16, 16);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${intensity})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
      } else if (pose === 'skill1') {
        // Gale Thrust Dash: minimal, razor-thin twin-lance wind-pierce needles (keeps swords visible!)
        ctx.strokeStyle = `rgba(186, 230, 253, ${intensity * 0.88})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(6, -31);
        ctx.lineTo(54, -29);
        ctx.moveTo(8, -19);
        ctx.lineTo(52, -21);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.95})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(28, -37);
        ctx.lineTo(56, -25);
        ctx.lineTo(28, -13);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Blade Dance: ultra-fast 3D Tornado Whirlwind Vortex around Kai!
        ctx.save();
        for (let tier = 0; tier < 4; tier++) {
          const ty = 4 - tier * 16;
          const tr = 24 + tier * 7.5;
          const rot = time * (32 + tier * 6) + tier * 1.4;
          ctx.save();
          ctx.translate(0, ty);
          ctx.scale(1, 0.42);
          ctx.rotate(rot);
          ctx.strokeStyle = tier % 2 === 0 ? 'rgba(250, 204, 21, 0.92)' : 'rgba(248, 113, 113, 0.88)';
          ctx.lineWidth = 4.4 - tier * 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, tr, 0, Math.PI * 1.35);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, tr * 0.88, Math.PI * 0.8, Math.PI * 1.75);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (pose === 'skill3') {
        // Slash Wave: Horizontal Twin-Blade X-Cross Crescent Shockwave!
        const a = Math.max(0, 1 - t * 0.72);
        const xOff = 18 + t * 24;
        ctx.save();
        ctx.translate(xOff, -24);
        ctx.scale(1, 0.48); // Wide horizontal sweep!
        ctx.strokeStyle = `rgba(239, 68, 68, ${a * 0.95})`;
        ctx.lineWidth = 8.5 * (1 - t * 0.3);
        ctx.beginPath();
        ctx.arc(0, 0, 38 + t * 18, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${a})`;
        ctx.lineWidth = 3.6 * (1 - t * 0.25);
        ctx.beginPath();
        ctx.arc(4, 0, 34 + t * 16, -Math.PI * 0.38, Math.PI * 0.38);
        ctx.stroke();
        ctx.restore();
      }
    } else if (heroId === 'vulcan') {
      if (pose === 'attack') {
        // Overhead-to-Below-Waist Vertical Flame Chop Arc!
        const a = Math.max(0, 1 - t * 0.68);
        ctx.strokeStyle = `rgba(249, 115, 22, ${a * 0.96})`;
        ctx.lineWidth = 8.4 * (1 - t * 0.3);
        ctx.beginPath();
        ctx.arc(10, -24, 44, -Math.PI * 0.84, Math.PI * 0.36);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${a * 0.98})`;
        ctx.lineWidth = 3.4 * (1 - t * 0.25);
        ctx.beginPath();
        ctx.arc(10, -24, 43, -Math.PI * 0.74, Math.PI * 0.28);
        ctx.stroke();
      } else if (pose === 'passive') {
        // Inferno Aura: surging molten heatwave ring & blazing core flare
        ctx.strokeStyle = `rgba(249, 115, 22, ${intensity * 0.92})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.ellipse(0, 6, 26 + t * 22, 11 + t * 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${intensity * 0.85})`;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(0, -30, 14 + t * 12, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill1') {
        // Flame Thrust: blazing overhead-to-forward piercing fire lance!
        const thrustT = t > 0.24 ? Math.min(1, (t - 0.24) / 0.5) : 0;
        if (thrustT > 0) {
          const alpha = (1 - thrustT * 0.55) * intensity;
          const x0 = 6;
          const y0 = -44;
          const x1 = 22 + thrustT * 52;
          const y1 = -24 + thrustT * 4;
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.95})`;
          ctx.lineWidth = 10 * (1 - thrustT * 0.35);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
          ctx.strokeStyle = `rgba(254, 240, 138, ${alpha})`;
          ctx.lineWidth = 4.0 * (1 - thrustT * 0.3);
          ctx.stroke();
          // Piercing fiery lance chevron at tip
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(x1 - 14, y1 - 12);
          ctx.lineTo(x1 + 6, y1);
          ctx.lineTo(x1 - 14, y1 + 12);
          ctx.stroke();
        }
      } else if (pose === 'skill2') {
        // Magma Eruption: cracking lava ground ring + twin volcanic fire-pillars
        ctx.strokeStyle = `rgba(251, 146, 60, ${intensity * 0.95})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(10, 10, 34 * intensity + 10, 13 * intensity + 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (const px of [-26, 28]) {
          const h = 58 * intensity;
          const pg = ctx.createLinearGradient(px, 10, px, 10 - h);
          pg.addColorStop(0, 'rgba(239, 68, 68, 0.94)');
          pg.addColorStop(0.5, 'rgba(249, 115, 22, 0.88)');
          pg.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(px - 9, 10);
          ctx.lineTo(px, 10 - h);
          ctx.lineTo(px + 9, 10);
          ctx.closePath();
          ctx.fill();
        }
      } else if (pose === 'skill3') {
        // Supernova Burst: 12 rotating solar-gold supernova beams + expanding corona ring
        ctx.save();
        ctx.translate(0, -30);
        ctx.rotate(time * 2.8);
        ctx.strokeStyle = `rgba(254, 240, 138, ${intensity * 0.95})`;
        ctx.lineWidth = 3.4;
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
          ctx.lineTo(Math.cos(a) * (36 + t * 34), Math.sin(a) * (36 + t * 34));
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(249, 115, 22, ${intensity * 0.9})`;
        ctx.lineWidth = 5 * (1 - t * 0.4);
        ctx.beginPath();
        ctx.arc(0, 0, 22 + t * 38, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    } else if (heroId === 'thor') {
      if (pose === 'attack') {
        // Rapid chest-front Mjolnir spin vortex rings + crackling sparks!
        ctx.save();
        ctx.translate(16, -28);
        ctx.rotate(time * 32);
        ctx.strokeStyle = `rgba(56, 189, 248, ${intensity * 0.94})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.strokeStyle = `rgba(224, 242, 254, ${intensity})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 15, Math.PI * 0.8, Math.PI * 2.1);
        ctx.stroke();
        ctx.restore();
      } else if (pose === 'passive') {
        // Storm Conduit: crackling twin electric discharge rings
        ctx.strokeStyle = `rgba(56, 189, 248, ${intensity * 0.94})`;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(0, -32, 22 + t * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(224, 242, 254, ${intensity})`;
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 6; i++) {
          const a = time * 5 + (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 14, -32 + Math.sin(a) * 14);
          ctx.lineTo(Math.cos(a + 0.2) * 26, -32 + Math.sin(a + 0.2) * 26);
          ctx.lineTo(Math.cos(a) * 38, -32 + Math.sin(a) * 38);
          ctx.stroke();
        }
      } else if (pose === 'skill1') {
        // Mjolnir Throw: crisp electric snap at throwing hand
        ctx.strokeStyle = `rgba(125, 211, 252, ${intensity * 0.9})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(20, -28, 14 + t * 14, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Thunderclap Slam: ground lightning shockwave triggers upon landing (t >= 0.52)!
        if (t >= 0.52) {
          const landP = (t - 0.52) / 0.48;
          const a = Math.max(0, 1 - landP * 0.85);
          ctx.strokeStyle = `rgba(56, 189, 248, ${a * 0.96})`;
          ctx.lineWidth = 4.6 * (1 - landP * 0.35);
          ctx.beginPath();
          ctx.ellipse(10, 10, 18 + landP * 48, 7 + landP * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgba(224, 242, 254, ${a})`;
          ctx.lineWidth = 2.8;
          for (const bx of [-22, 26]) {
            ctx.beginPath();
            ctx.moveTo(bx, 10);
            ctx.lineTo(bx + (bx > 0 ? 8 : -8), -18 * (1 - landP * 0.4));
            ctx.lineTo(bx, -38 * (1 - landP * 0.4));
            ctx.lineTo(bx + (bx > 0 ? 10 : -10), -58 * (1 - landP * 0.4));
            ctx.stroke();
          }
        }
      } else if (pose === 'skill3') {
        // Ragnarok Lightning: electric storm halo crackling around skyward-raised Mjolnir!
        const hold = Math.min(1, t / 0.28) * (t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1);
        ctx.save();
        ctx.translate(6, -72);
        const hGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
        hGlow.addColorStop(0, `rgba(224, 242, 254, ${0.88 * hold})`);
        hGlow.addColorStop(0.6, `rgba(56, 189, 248, ${0.48 * hold})`);
        hGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = hGlow;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${hold})`;
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 6; i++) {
          const a = time * 8 + (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
          ctx.lineTo(Math.cos(a + 0.25) * 18, Math.sin(a + 0.25) * 18);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (heroId === 'mordred') {
      if (pose === 'attack') {
        // Fel-green & violet soul-scythe crescent cleave in gaze direction
        ctx.strokeStyle = `rgba(168, 85, 247, ${intensity * 0.94})`;
        ctx.lineWidth = 9.0;
        ctx.beginPath();
        ctx.arc(20, -34, 46, -Math.PI * 0.72, Math.PI * 0.36);
        ctx.stroke();
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity})`;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(22, -34, 45, -Math.PI * 0.62, Math.PI * 0.28);
        ctx.stroke();
      } else if (pose === 'passive') {
        // Soul Harvest: orbiting ghostly fel-green soul wisps spiraling into Mordred
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity * 0.92})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, -34, 34 - t * 16, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = time * 5.2 + (i * Math.PI) / 2;
          const r = 34 - t * 20;
          ctx.fillStyle = i % 2 === 0 ? `rgba(74, 222, 128, ${intensity})` : `rgba(192, 132, 252, ${intensity})`;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r, -34 + Math.sin(a) * r * 0.6, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pose === 'skill1') {
        // Reaper Charge: sleek spectral hoof-dust & scythe glint (no straight laser bar!)
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity * 0.85})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(18, -22, 18 + t * 14, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Soul Scythe: 1.5x larger (r = 75) fel-green & violet spinning scythe ring!
        ctx.save();
        ctx.translate(0, -26);
        ctx.rotate(time * 12);
        ctx.strokeStyle = `rgba(168, 85, 247, ${intensity * 0.92})`;
        ctx.lineWidth = 7.5 * intensity;
        ctx.beginPath();
        ctx.arc(0, 0, 75, 0, Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity})`;
        ctx.lineWidth = 3.2 * intensity;
        ctx.beginPath();
        ctx.arc(0, 0, 72, Math.PI * 0.25, Math.PI * 1.75);
        ctx.stroke();
        ctx.restore();
      } else if (pose === 'skill3') {
        // Hellgate Stampede: erupting demonic violet-green hellfire portal beneath rearing steed!
        ctx.strokeStyle = `rgba(168, 85, 247, ${intensity * 0.96})`;
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.ellipse(0, 10, 42 + t * 28, 16 + t * 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(74, 222, 128, ${intensity})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(0, 10, 30 + t * 20, 11 + t * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (const fx of [-28, 0, 28]) {
          const fh = 64 * intensity;
          const fg = ctx.createLinearGradient(fx, 10, fx, 10 - fh);
          fg.addColorStop(0, 'rgba(147, 51, 234, 0.92)');
          fg.addColorStop(0.5, 'rgba(74, 222, 128, 0.85)');
          fg.addColorStop(1, 'rgba(187, 247, 208, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(fx - 10, 10);
          ctx.lineTo(fx, 10 - fh);
          ctx.lineTo(fx + 10, 10);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (heroId === 'terrak') {
      if (pose === 'passive') {
        // Crystal Growth: orbiting violet amethyst shards spiraling into Terrak
        for (let i = 0; i < 4; i++) {
          const a = time * 4.6 + (i * Math.PI) / 2;
          const r = 38 - t * 18;
          ctx.fillStyle = i % 2 === 0 ? `rgba(192, 132, 252, ${intensity})` : `rgba(232, 121, 249, ${intensity})`;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r, -36 + Math.sin(a) * r * 0.55 - 7);
          ctx.lineTo(Math.cos(a) * r + 5, -36 + Math.sin(a) * r * 0.55);
          ctx.lineTo(Math.cos(a) * r, -36 + Math.sin(a) * r * 0.55 + 7);
          ctx.lineTo(Math.cos(a) * r - 5, -36 + Math.sin(a) * r * 0.55);
          ctx.closePath();
          ctx.fill();
        }
      } else if (pose === 'skill1') {
        // Crystal Surge: ground slam radiating spreading crystal shockwave ripples!
        for (let ring = 0; ring < 2; ring++) {
          const rProg = Math.min(1, t + ring * 0.25);
          ctx.strokeStyle = `rgba(192, 132, 252, ${intensity * (1 - ring * 0.3)})`;
          ctx.lineWidth = 3.8 - ring;
          ctx.beginPath();
          ctx.ellipse(8, 10, 20 + rProg * 48, 8 + rProg * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (pose === 'skill2') {
        // Shatter Burst: gather energy overhead -> violent double-fist ground impact -> fissures & crystal shrapnel!
        if (t < 0.38) {
          const charge = t / 0.38;
          ctx.strokeStyle = `rgba(232, 121, 249, ${0.55 * charge})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, -48, 32 * (1 - charge * 0.55), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const imp = Math.min(1, (t - 0.38) / 0.62);
          const fade = Math.max(0, 1 - imp * 0.92);

          // Dual fist-impact craters & radiating ground fissure cracks
          for (const fx of [-19, 19]) {
            ctx.fillStyle = `rgba(20, 16, 28, ${fade * 0.72})`;
            ctx.beginPath();
            ctx.ellipse(fx, 13, 14 + imp * 8, 5.5 + imp * 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = `rgba(240, 171, 252, ${fade * 0.95})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(fx, 13, 10 + imp * 14, 4 + imp * 5, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Radiating jagged earth cracks
          for (let c = 0; c < 6; c++) {
            const ca = (c / 6) * Math.PI * 2 + 0.2;
            const len = 16 + imp * 46;
            const mx = Math.cos(ca) * (len * 0.55);
            const my = 12 + Math.sin(ca) * (len * 0.55) * 0.38;
            const ex = Math.cos(ca + 0.12) * len;
            const ey = 12 + Math.sin(ca + 0.12) * len * 0.38;
            ctx.strokeStyle = `rgba(18, 14, 24, ${fade * 0.9})`;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.moveTo(0, 12);
            ctx.lineTo(mx, my);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.strokeStyle = `rgba(232, 121, 249, ${fade * 0.85})`;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }

          // Expanding seismic shockwave ring
          ctx.strokeStyle = `rgba(232, 121, 249, ${fade * 0.95})`;
          ctx.lineWidth = 4.5 * (1 - imp * 0.5);
          ctx.beginPath();
          ctx.ellipse(0, 12, 24 + imp * 62, 9 + imp * 22, 0, 0, Math.PI * 2);
          ctx.stroke();

          // 12 flying rock chunks & razor amethyst crystal shrapnel
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.14;
            const distR = 14 + imp * (56 + (i % 3) * 14);
            const sx = Math.cos(a) * distR;
            const sy = 10 + Math.sin(a) * distR * 0.4 - Math.sin(imp * Math.PI) * (20 + (i % 3) * 8);
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(a + imp * (i % 2 === 0 ? 4.5 : -4.5));
            if (i % 3 === 0) {
              // Jagged dark granite chunk
              ctx.fillStyle = `rgba(68, 63, 78, ${fade})`;
              ctx.strokeStyle = `rgba(18, 15, 24, ${fade})`;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(-5, -3);
              ctx.lineTo(3, -5);
              ctx.lineTo(6, 2);
              ctx.lineTo(-2, 5);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else {
              // Razor amethyst crystal shard
              ctx.fillStyle = i % 2 === 0 ? `rgba(232, 121, 249, ${fade})` : `rgba(192, 132, 252, ${fade})`;
              ctx.strokeStyle = `rgba(253, 244, 255, ${fade * 0.85})`;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(0, -8);
              ctx.lineTo(4.5, 0);
              ctx.lineTo(0, 6);
              ctx.lineTo(-4.5, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      } else if (pose === 'skill3') {
        // Arcane Boulder: glowing obsidian-amethyst boulder hoisted high overhead before throwing!
        if (t < 0.58) {
          const lift = Math.min(1, t / 0.42);
          const throwShift = t > 0.42 ? ((t - 0.42) / 0.16) * 34 : 0;
          const rockX = 4 + throwShift;
          const rockY = -56 - lift * 30 + (t > 0.42 ? 12 : 0);
          ctx.fillStyle = '#3b2d4a';
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(rockX - 16, rockY);
          ctx.lineTo(rockX - 8, rockY - 15);
          ctx.lineTo(rockX + 10, rockY - 14);
          ctx.lineTo(rockX + 17, rockY + 2);
          ctx.lineTo(rockX + 6, rockY + 15);
          ctx.lineTo(rockX - 11, rockY + 12);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Glowing purple crystal spikes on the boulder
          ctx.fillStyle = '#c084fc';
          ctx.beginPath();
          ctx.moveTo(rockX - 5, rockY - 10);
          ctx.lineTo(rockX, rockY - 22);
          ctx.lineTo(rockX + 5, rockY - 10);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (heroId === 'warlock') {
      if (pose === 'passive') {
        // Dark Resonance: orbiting emerald-violet arcane glyphs
        for (let i = 0; i < 3; i++) {
          const a = time * 5.4 + (i * Math.PI * 2) / 3;
          const rx = Math.cos(a) * (26 - t * 6);
          const ry = -32 + Math.sin(a) * 14;
          ctx.fillStyle = i % 2 === 0 ? `rgba(52, 211, 153, ${intensity})` : `rgba(192, 132, 252, ${intensity})`;
          ctx.beginPath();
          ctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pose === 'skill1') {
        // Dark Magic Attack: forward emerald-violet arcane shockwave ring
        ctx.strokeStyle = `rgba(168, 85, 247, ${intensity})`;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.ellipse(34 + t * 18, -32, 8 + t * 10, 18 + t * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Shadow Binding Circle: glowing violet hexagram under Mahad
        ctx.strokeStyle = `rgba(192, 132, 252, ${intensity * 0.95})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 10, 34 + t * 16, 13 + t * 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill3') {
        // Dimension Obliterate: towering violet-emerald rift pillars
        ctx.strokeStyle = `rgba(232, 121, 249, ${intensity})`;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.ellipse(0, -40, 28 + t * 24, 14 + t * 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (heroId === 'alchemist') {
      if (pose === 'attack' || pose === 'skill1') {
        // Arcing green acid splash droplets ahead
        for (let i = 0; i < 5; i++) {
          const px = 22 + t * 26 + i * 4;
          const py = -32 - Math.sin(t * Math.PI) * 16 + (i % 3) * 5;
          ctx.fillStyle = i % 2 === 0 ? `rgba(74, 222, 128, ${intensity})` : `rgba(190, 242, 100, ${intensity})`;
          ctx.beginPath();
          ctx.arc(px, py, 3.2 - t * 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pose === 'skill2') {
        // Vitality Elixir: hero drinks glowing golden-yellow potion while golden aura & sparkles expand!
        const drinkP = t < 0.25 ? t / 0.25 : t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);
        // Golden-yellow flask tilted at hero's mouth
        ctx.save();
        ctx.translate(10, -44 - drinkP * 4);
        ctx.rotate(-0.85 * drinkP);
        ctx.fillStyle = `rgba(250, 204, 21, ${intensity})`;
        ctx.strokeStyle = `rgba(20, 17, 15, ${intensity})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 4, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = `rgba(254, 249, 195, ${intensity})`;
        ctx.fillRect(-1.8, -4.5, 3.6, 5);
        ctx.strokeRect(-1.8, -4.5, 3.6, 5);
        ctx.restore();

        // Expanding golden-yellow vitality aura rings
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const rp = (t + rIdx * 0.25) % 1;
          ctx.strokeStyle = rIdx === 0 ? `rgba(250, 204, 21, ${(1 - rp) * 0.95})` : `rgba(253, 224, 71, ${(1 - rp) * 0.85})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.ellipse(0, 6, 22 + rp * 44, 9 + rp * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (pose === 'skill3') {
        // Transmutation Nova: soft golden-emerald burst & rising sparks (no range circle!)
        ctx.save();
        ctx.translate(0, 6);
        const g = ctx.createRadialGradient(0, -10, 4, 0, -10, 36 + t * 24);
        g.addColorStop(0, `rgba(254, 249, 195, ${0.55 * intensity})`);
        g.addColorStop(0.55, `rgba(74, 222, 128, ${0.32 * intensity})`);
        g.addColorStop(1, 'rgba(34, 197, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -10, 36 + t * 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (heroId === 'horus') {
      if (pose === 'skill1') {
        // Solar Dive: golden sunbeam lance descending with radiant ring
        ctx.strokeStyle = `rgba(250, 204, 21, ${intensity})`;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(14, -85 + t * 40);
        ctx.lineTo(14, -10);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(14, -4, 16 + t * 22, 7 + t * 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Eye of Ra: floating solar disc above Horus
        ctx.strokeStyle = `rgba(250, 204, 21, ${intensity})`;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(0, -68, 12 + t * 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pose === 'skill3') {
        // Wings of Horus: expanding twin golden solar shockwaves
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const rp = (t + rIdx * 0.25) % 1;
          ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - rp) * 0.95})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.ellipse(0, 2, 24 + rp * 54, 10 + rp * 22, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (heroId === 'goku') {
      if (pose === 'skill1') {
        // 4-hit Rush Combo sparks (Punch -> Kick -> Punch -> Kick)
        const stage = Math.min(3, Math.floor(t * 4));
        const sp = (t * 4) % 1;
        const strike = Math.sin(sp * Math.PI);
        const hitY = stage % 2 === 1 ? -22 : -36;
        const hitX = 24 + stage * 4;
        ctx.strokeStyle = `rgba(56, 189, 248, ${strike * 0.95})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(hitX, hitY, 10 + sp * 12, -0.9, 0.9);
        ctx.stroke();
      } else if (pose === 'skill2') {
        // Golden Kamehameha: gather at chest (0..0.38) -> blast golden beam forward (0.38..1.0)
        if (t < 0.38) {
          const cp = t / 0.38;
          ctx.fillStyle = `rgba(250, 204, 21, ${0.85 * cp + 0.15})`;
          ctx.beginPath();
          ctx.arc(8, -36, 4 + cp * 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(254, 249, 195, ${intensity})`;
          ctx.beginPath();
          ctx.arc(8, -36, 2 + cp * 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const bp = (t - 0.38) / 0.62;
          const beamLen = 20 + bp * 125;
          ctx.strokeStyle = `rgba(250, 204, 21, ${intensity})`;
          ctx.lineWidth = 12 * (1 - bp * 0.45);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(16, -34);
          ctx.lineTo(16 + beamLen, -34);
          ctx.stroke();
          ctx.strokeStyle = `rgba(254, 249, 195, ${intensity})`;
          ctx.lineWidth = 5 * (1 - bp * 0.4);
          ctx.stroke();
        }
      } else if (pose === 'skill3') {
        // Spirit Bomb: charge overhead (0..0.58) -> huge energy burst (0.58..1.0)
        if (t < 0.58) {
          const cp = t / 0.58;
          ctx.fillStyle = `rgba(56, 189, 248, ${0.88})`;
          ctx.beginPath();
          ctx.arc(0, -86, 6 + cp * 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(224, 242, 254, ${0.95})`;
          ctx.beginPath();
          ctx.arc(0, -86, 3 + cp * 8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const bp = (t - 0.58) / 0.42;
          ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - bp) * 0.95})`;
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.ellipse(0, 2, 24 + bp * 72, 10 + bp * 30, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - bp) * 0.85})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(0, 2, 14 + bp * 54, 6 + bp * 22, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // AMBIENT CLASS PARTICLES
  // =========================================================================
  private drawSylviaWindLeaves(
    ctx: CanvasRenderingContext2D,
    time: number,
    isMoving: boolean,
  ): void {
    const speed = isMoving ? 4.2 : 2.3;
    for (let i = 0; i < 4; i++) {
      const a = time * speed + (i * Math.PI) / 2;
      const lx = Math.cos(a) * 23;
      const ly = -20 + Math.sin(a * 1.4) * 11;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + 0.8);
      ctx.fillStyle = i % 2 === 0 ? '#93c5fd' : '#4ade80';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.0, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawVulcanAmbientEmbers(
    ctx: CanvasRenderingContext2D,
    time: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const phase = (time * 1.45 + i / count) % 1;
      const angle = i * 1.3 + time * 2.0;
      const ex = Math.cos(angle) * (16 + phase * 12);
      const ey = 4 - phase * 62;
      ctx.save();
      ctx.globalAlpha = (1 - phase) * 0.92;
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.arc(ex, ey, 2.5 * (1 - phase * 0.45), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawIgnisOrbitingSparks(
    ctx: CanvasRenderingContext2D,
    time: number,
    boosted: boolean,
  ): void {
    const count = boosted ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const a = time * (boosted ? 4.4 : 2.6) + (i * Math.PI * 2) / count;
      const sx = Math.cos(a) * 22;
      const sy = -26 + Math.sin(a) * 9;
      ctx.save();
      ctx.fillStyle = boosted ? '#e879f9' : '#7dd3fc';
      ctx.beginPath();
      ctx.arc(sx, sy, boosted ? 2.6 : 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawThorAmbientSparks(
    ctx: CanvasRenderingContext2D,
    time: number,
    boosted: boolean,
  ): void {
    const count = boosted ? 6 : 3;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const a = time * (boosted ? 6.2 : 3.4) + (i * Math.PI * 2) / count;
      const rx = Math.cos(a) * (boosted ? 27 : 22);
      const ry = -32 + Math.sin(a * 1.6) * 18;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(125, 211, 252, 0.92)' : 'rgba(224, 242, 254, 0.96)';
      ctx.lineWidth = boosted ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry - 3);
      ctx.lineTo(rx + 1, ry);
      ctx.lineTo(rx - 2, ry + 3);
      ctx.lineTo(rx + 5, ry + 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMordredHoofFlames(
    ctx: CanvasRenderingContext2D,
    time: number,
    boosted: boolean,
  ): void {
    // Live flickering violet hell-smoke & fel-green hoof flames beneath the Nightmare Steed!
    const count = boosted ? 9 : 6;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const phase = (time * (boosted ? 1.9 : 1.25) + i / count) % 1;
      const spreadX = ((i % 5) - 2) * 11 + Math.sin(time * 4 + i) * 4;
      const ey = 12 - phase * (boosted ? 36 : 24);
      ctx.globalAlpha = (1 - phase) * 0.82;
      ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#9333ea';
      ctx.beginPath();
      ctx.arc(spreadX, ey, (i % 2 === 0 ? 3.2 : 5.2) * (1 - phase * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
